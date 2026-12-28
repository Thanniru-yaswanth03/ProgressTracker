import crypto from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import connectDB from "@/lib/db";
import { FocusTimer, FocusTimerSource, FocusTimerStatus, IFocusTimerDocument } from "@/models/FocusTimer";
import { Activity } from "@/models/Activity";
import { formatDateKey } from "@/server/services/streak.service";
import { ValidationError } from "@/lib/errors";

export const DEFAULT_SPAN_SECONDS = 25 * 60;
const COMPLETE_SKEW_TOLERANCE_MS = 2000; // Allow 2s client/server clock skew

export interface FocusTimerDTO {
  status: FocusTimerStatus;
  spanSeconds: number;
  leftSeconds: number;
  endAt: number | null; // Epoch ms for exact timestamp-based countdowns
  sessionId: string | null;
  lastCompletedSessionId: string | null;
  version: number;
  updatedBy: FocusTimerSource;
  updatedAt: string;
}

export interface FocusTimerSnapshot {
  timer: FocusTimerDTO;
  todayMinutes: number;
  serverNow: number;
}

export interface FocusTimerActionResult extends FocusTimerSnapshot {
  applied: boolean;
  conflict?: boolean;
  logged?: boolean;
  duplicate?: boolean;
  durationMinutes?: number;
}

export const FocusTimerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    expectedVersion: z.number().int().min(0).optional(),
    sessionId: z.string().min(8).max(120).optional(),
  }),
  z.object({
    action: z.literal("pause"),
    expectedVersion: z.number().int().min(0).optional(),
  }),
  z.object({
    action: z.literal("resume"),
    expectedVersion: z.number().int().min(0).optional(),
  }),
  z.object({
    action: z.literal("reset"),
    expectedVersion: z.number().int().min(0).optional(),
  }),
  z.object({
    action: z.literal("set_duration"),
    minutes: z.number().min(1).max(180),
    expectedVersion: z.number().int().min(0).optional(),
  }),
  z.object({
    action: z.literal("complete"),
    sessionId: z.string().min(1).max(120),
    expectedVersion: z.number().int().min(0).optional(),
  }),
]);

export type FocusTimerActionInput = z.infer<typeof FocusTimerActionSchema>;

function toDTO(doc: IFocusTimerDocument): FocusTimerDTO {
  return {
    status: doc.status,
    spanSeconds: doc.spanSeconds,
    leftSeconds: doc.leftSeconds,
    endAt: doc.endAt ? doc.endAt.getTime() : null,
    sessionId: doc.sessionId || null,
    lastCompletedSessionId: doc.lastCompletedSessionId || null,
    version: doc.version,
    updatedBy: doc.updatedBy,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function defaultDTO(): FocusTimerDTO {
  return {
    status: "idle",
    spanSeconds: DEFAULT_SPAN_SECONDS,
    leftSeconds: DEFAULT_SPAN_SECONDS,
    endAt: null,
    sessionId: null,
    lastCompletedSessionId: null,
    version: 0,
    updatedBy: "system",
    updatedAt: new Date().toISOString(),
  };
}

async function computeTodayMinutes(userObjectId: mongoose.Types.ObjectId): Promise<number> {
  const todayDate = formatDateKey(new Date());
  const startOfDay = new Date(`${todayDate}T00:00:00.000Z`);
  const endOfDay = new Date(`${todayDate}T23:59:59.999Z`);
  const agg = await Activity.aggregate<{ total: number }>([
    {
      $match: {
        userId: userObjectId,
        occurredAt: { $gte: startOfDay, $lte: endOfDay },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: { $ifNull: ["$duration", 0] } },
      },
    },
  ]);
  return agg[0]?.total || 0;
}

/**
 * Ensures a FocusTimer document exists for this user without racing on unique userId index.
 */
async function ensureTimerDoc(userObjectId: mongoose.Types.ObjectId): Promise<IFocusTimerDocument> {
  const existing = await FocusTimer.findOne({ userId: userObjectId }).exec();
  if (existing) return existing;

  try {
    return await FocusTimer.create({
      userId: userObjectId,
      status: "idle",
      spanSeconds: DEFAULT_SPAN_SECONDS,
      leftSeconds: DEFAULT_SPAN_SECONDS,
      endAt: null,
      sessionId: null,
      lastCompletedSessionId: null,
      version: 1,
      updatedBy: "system",
    });
  } catch (err: unknown) {
    if ((err as { code?: number })?.code === 11000) {
      const createdByRace = await FocusTimer.findOne({ userId: userObjectId }).exec();
      if (createdByRace) return createdByRace;
    }
    throw err;
  }
}

/**
 * Logs a completed FocusTimer session into Activity with a strict MongoDB unique partial
 * index on (userId, focusSessionId) so duplicates are physically impossible.
 */
async function insertActivityIdempotent(
  userObjectId: mongoose.Types.ObjectId,
  sessionId: string,
  spanSeconds: number
): Promise<{ logged: boolean; duplicate: boolean; durationMinutes: number }> {
  const durationMinutes = Math.max(1, Math.round(spanSeconds / 60));

  try {
    await Activity.create({
      userId: userObjectId,
      type: "manual_entry",
      refId: null,
      focusSessionId: sessionId,
      sectionId: null,
      title: "Focus session",
      description: `Completed ${durationMinutes}-minute focus timer session.`,
      duration: durationMinutes,
      tags: ["focus"],
      occurredAt: new Date(),
    });
    return { logged: true, duplicate: false, durationMinutes };
  } catch (err: unknown) {
    if ((err as { code?: number })?.code === 11000) {
      return { logged: false, duplicate: true, durationMinutes };
    }
    throw err;
  }
}

/**
 * Atomically transitions a running, elapsed session to idle and writes its Activity log once.
 */
async function completeInternal(
  userObjectId: mongoose.Types.ObjectId,
  sessionId: string,
  source: FocusTimerSource
): Promise<FocusTimerActionResult> {
  const doc = await FocusTimer.findOne({ userId: userObjectId }).exec();
  if (!doc) {
    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: defaultDTO(),
      todayMinutes,
      serverNow: Date.now(),
      applied: false,
      logged: false,
      duplicate: false,
    };
  }

  // Already completed by another tab / extension / background alarm
  if (doc.lastCompletedSessionId === sessionId) {
    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: toDTO(doc),
      todayMinutes,
      serverNow: Date.now(),
      applied: false,
      logged: false,
      duplicate: true,
      durationMinutes: Math.max(1, Math.round(doc.spanSeconds / 60)),
    };
  }

  // Session no longer matches (e.g., reset or duration changed)
  if (doc.status !== "running" || doc.sessionId !== sessionId || !doc.endAt) {
    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: toDTO(doc),
      todayMinutes,
      serverNow: Date.now(),
      applied: false,
      conflict: true,
      logged: false,
      duplicate: false,
    };
  }

  const nowMs = Date.now();
  if (doc.endAt.getTime() > nowMs + COMPLETE_SKEW_TOLERANCE_MS) {
    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: toDTO(doc),
      todayMinutes,
      serverNow: nowMs,
      applied: false,
      logged: false,
      duplicate: false,
    };
  }

  const completedSpan = doc.spanSeconds;
  const updated = await FocusTimer.findOneAndUpdate(
    {
      _id: doc._id,
      status: "running",
      sessionId,
      version: doc.version,
    },
    {
      $set: {
        status: "idle",
        leftSeconds: completedSpan,
        endAt: null,
        sessionId: null,
        lastCompletedSessionId: sessionId,
        updatedBy: source,
      },
      $inc: { version: 1 },
    },
    { returnDocument: "after" }
  ).exec();

  if (!updated) {
    // Lost the atomic race — re-read authoritative state
    const fresh = await FocusTimer.findOne({ userId: userObjectId }).exec();
    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: fresh ? toDTO(fresh) : defaultDTO(),
      todayMinutes,
      serverNow: Date.now(),
      applied: false,
      logged: false,
      duplicate: fresh?.lastCompletedSessionId === sessionId,
    };
  }

  // Winner writes the Activity log (backed by unique partial index)
  const insertRes = await insertActivityIdempotent(userObjectId, sessionId, completedSpan);
  const todayMinutes = await computeTodayMinutes(userObjectId);

  return {
    timer: toDTO(updated),
    todayMinutes,
    serverNow: Date.now(),
    applied: true,
    logged: insertRes.logged,
    duplicate: insertRes.duplicate,
    durationMinutes: insertRes.durationMinutes,
  };
}

export const focusTimerService = {
  /**
   * Returns the authoritative FocusTimer snapshot.
   * Performs lazy server-side completion if a running timer elapsed while no surface was open
   * (e.g., browser restart or system sleep).
   */
  async getTimer(userId: string): Promise<FocusTimerSnapshot> {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError("Invalid user ID");
    }

    await connectDB();
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const doc = await FocusTimer.findOne({ userId: userObjectId }).exec();

    if (!doc) {
      const todayMinutes = await computeTodayMinutes(userObjectId);
      return {
        timer: defaultDTO(),
        todayMinutes,
        serverNow: Date.now(),
      };
    }

    // Auto-complete elapsed running session cleanly
    if (
      doc.status === "running" &&
      doc.endAt &&
      doc.sessionId &&
      doc.endAt.getTime() <= Date.now()
    ) {
      const res = await completeInternal(userObjectId, doc.sessionId, "system");
      return {
        timer: res.timer,
        todayMinutes: res.todayMinutes,
        serverNow: res.serverNow,
      };
    }

    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: toDTO(doc),
      todayMinutes,
      serverNow: Date.now(),
    };
  },

  /**
   * Applies a serialized, version-checked action to the user's shared FocusTimer.
   */
  async applyAction(
    userId: string,
    rawInput: FocusTimerActionInput,
    source: FocusTimerSource
  ): Promise<FocusTimerActionResult> {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      throw new ValidationError("Invalid user ID");
    }

    const input = FocusTimerActionSchema.parse(rawInput);
    await connectDB();
    const userObjectId = new mongoose.Types.ObjectId(userId);

    if (input.action === "complete") {
      return completeInternal(userObjectId, input.sessionId, source);
    }

    const doc = await ensureTimerDoc(userObjectId);

    // Optimistic concurrency guard: reject stale simultaneous commands cleanly
    if (
      typeof input.expectedVersion === "number" &&
      input.expectedVersion > 0 &&
      doc.version !== input.expectedVersion
    ) {
      // If a running session has already elapsed, auto-complete it first
      if (
        doc.status === "running" &&
        doc.endAt &&
        doc.sessionId &&
        doc.endAt.getTime() <= Date.now()
      ) {
        const completed = await completeInternal(userObjectId, doc.sessionId, "system");
        return { ...completed, conflict: true };
      }

      const todayMinutes = await computeTodayMinutes(userObjectId);
      return {
        timer: toDTO(doc),
        todayMinutes,
        serverNow: Date.now(),
        applied: false,
        conflict: true,
      };
    }

    const nowMs = Date.now();
    let setFields: Partial<IFocusTimerDocument>;

    if (input.action === "start" || input.action === "resume") {
      // Idempotent if already actively running with remaining time
      if (doc.status === "running" && doc.endAt && doc.endAt.getTime() > nowMs) {
        const todayMinutes = await computeTodayMinutes(userObjectId);
        return {
          timer: toDTO(doc),
          todayMinutes,
          serverNow: nowMs,
          applied: false,
        };
      }

      // If previous running session elapsed, complete it before starting a fresh one
      if (doc.status === "running" && doc.endAt && doc.sessionId && doc.endAt.getTime() <= nowMs) {
        const completed = await completeInternal(userObjectId, doc.sessionId, "system");
        return { ...completed, conflict: true };
      }

      const baseLeft = doc.leftSeconds > 0 ? doc.leftSeconds : doc.spanSeconds;
      const nextSessionId =
        doc.status === "paused" && doc.sessionId
          ? doc.sessionId
          : input.action === "start" && input.sessionId
          ? input.sessionId
          : `focus-${crypto.randomUUID()}`;

      setFields = {
        status: "running",
        leftSeconds: baseLeft,
        endAt: new Date(nowMs + baseLeft * 1000),
        sessionId: nextSessionId,
        updatedBy: source,
      };
    } else if (input.action === "pause") {
      if (doc.status !== "running" || !doc.endAt) {
        const todayMinutes = await computeTodayMinutes(userObjectId);
        return {
          timer: toDTO(doc),
          todayMinutes,
          serverNow: nowMs,
          applied: false,
        };
      }

      const remaining = Math.max(0, Math.ceil((doc.endAt.getTime() - nowMs) / 1000));
      if (remaining === 0 && doc.sessionId) {
        return completeInternal(userObjectId, doc.sessionId, source);
      }

      setFields = {
        status: "paused",
        leftSeconds: remaining,
        endAt: null,
        updatedBy: source,
      };
    } else if (input.action === "reset") {
      setFields = {
        status: "idle",
        leftSeconds: doc.spanSeconds,
        endAt: null,
        sessionId: null,
        updatedBy: source,
      };
    } else {
      // set_duration
      const mins = Math.max(1, Math.min(180, Math.round(input.minutes)));
      const nextSpan = mins * 60;
      setFields = {
        status: "idle",
        spanSeconds: nextSpan,
        leftSeconds: nextSpan,
        endAt: null,
        sessionId: null,
        updatedBy: source,
      };
    }

    const updated = await FocusTimer.findOneAndUpdate(
      { _id: doc._id, version: doc.version },
      { $set: setFields, $inc: { version: 1 } },
      { returnDocument: "after" }
    ).exec();

    if (!updated) {
      // Another surface won the concurrent write — return authoritative state
      const fresh = await FocusTimer.findOne({ userId: userObjectId }).exec();
      const todayMinutes = await computeTodayMinutes(userObjectId);
      return {
        timer: fresh ? toDTO(fresh) : defaultDTO(),
        todayMinutes,
        serverNow: Date.now(),
        applied: false,
        conflict: true,
      };
    }

    const todayMinutes = await computeTodayMinutes(userObjectId);
    return {
      timer: toDTO(updated),
      todayMinutes,
      serverNow: Date.now(),
      applied: true,
    };
  },
};
