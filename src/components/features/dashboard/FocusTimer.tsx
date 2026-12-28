"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/providers/ToastProvider";
import { Timer, ChevronDown, Play, Pause, RotateCcw } from "lucide-react";

const TIMER_STORAGE_KEY = "progresstracker_focus_timer_v2";
const TIMER_LOGGED_KEY = "progresstracker_focus_timer_logged_ids_v1";

type TimerStatus = "idle" | "running" | "paused";

interface TimerState {
  status: TimerStatus;
  spanSeconds: number;
  leftSeconds: number;
  endAt: number | null;
  sessionId: string | null;
  lastCompletedSessionId: string | null;
  version: number;
}

interface TimerActionResponse {
  data?: {
    timer: TimerState;
    todayMinutes: number;
    serverNow: number;
    applied?: boolean;
    conflict?: boolean;
    logged?: boolean;
    duplicate?: boolean;
    durationMinutes?: number;
  };
  error?: string;
}

const DEFAULT_TIMER: TimerState = {
  status: "idle",
  spanSeconds: 25 * 60,
  leftSeconds: 25 * 60,
  endAt: null,
  sessionId: null,
  lastCompletedSessionId: null,
  version: 0,
};

function formatMinutesLabel(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function computeRemaining(state: TimerState, clockOffsetMs: number): number {
  if (state.status !== "running" || state.endAt === null) {
    return Math.max(0, state.leftSeconds);
  }
  const serverNow = Date.now() + clockOffsetMs;
  return Math.max(0, Math.ceil((state.endAt - serverNow) / 1000));
}

function normalizeTimer(raw: Partial<TimerState> | null | undefined): TimerState {
  if (!raw || typeof raw !== "object") return DEFAULT_TIMER;
  const spanSeconds =
    typeof raw.spanSeconds === "number" && raw.spanSeconds >= 60 && raw.spanSeconds <= 10800
      ? raw.spanSeconds
      : DEFAULT_TIMER.spanSeconds;
  const leftSeconds =
    typeof raw.leftSeconds === "number" && raw.leftSeconds >= 0 && raw.leftSeconds <= 10800
      ? raw.leftSeconds
      : spanSeconds;
  const endAt = typeof raw.endAt === "number" ? raw.endAt : null;
  const status: TimerStatus =
    raw.status === "running" && endAt !== null
      ? "running"
      : raw.status === "paused"
      ? "paused"
      : "idle";
  return {
    status,
    spanSeconds,
    leftSeconds,
    endAt: status === "running" ? endAt : null,
    sessionId: typeof raw.sessionId === "string" ? raw.sessionId : null,
    lastCompletedSessionId:
      typeof raw.lastCompletedSessionId === "string" ? raw.lastCompletedSessionId : null,
    version: typeof raw.version === "number" ? raw.version : 0,
  };
}

export interface FocusTimerProps {
  todayMinutes: number;
}

const TICK_INDICES = Array.from({ length: 60 }, (_, i) => i);

export function FocusTimer({ todayMinutes }: FocusTimerProps) {
  const router = useRouter();
  const toast = useToast();

  const [timer, setTimer] = React.useState<TimerState>(DEFAULT_TIMER);
  const [displaySeconds, setDisplaySeconds] = React.useState<number>(DEFAULT_TIMER.leftSeconds);
  const [liveTodayMinutes, setLiveTodayMinutes] = React.useState<number>(todayMinutes);
  const [hydrated, setHydrated] = React.useState(false);

  const [durationOpen, setDurationOpen] = React.useState(false);
  const [draftMinutes, setDraftMinutes] = React.useState(25);
  const [isSyncing, setIsSyncing] = React.useState(false);

  const timerRef = React.useRef<TimerState>(DEFAULT_TIMER);
  const clockOffsetRef = React.useRef<number>(0);
  const loggedSessionIdsRef = React.useRef<Set<string>>(new Set());
  const actionInFlightRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    setLiveTodayMinutes(todayMinutes);
  }, [todayMinutes]);

  const persistLocal = React.useCallback((next: TimerState) => {
    try {
      localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const applyAuthoritative = React.useCallback(
    (rawTimer: TimerState, serverNow?: number, nextTodayMinutes?: number, broadcast = true) => {
      const normalized = normalizeTimer(rawTimer);
      if (typeof serverNow === "number" && Number.isFinite(serverNow)) {
        clockOffsetRef.current = serverNow - Date.now();
      }
      timerRef.current = normalized;
      setTimer(normalized);
      setDisplaySeconds(computeRemaining(normalized, clockOffsetRef.current));
      setDraftMinutes(Math.max(1, Math.round(normalized.spanSeconds / 60)));
      if (typeof nextTodayMinutes === "number" && Number.isFinite(nextTodayMinutes)) {
        setLiveTodayMinutes(nextTodayMinutes);
      }
      if (broadcast) {
        persistLocal(normalized);
      }
    },
    [persistLocal]
  );

  const claimSessionLog = React.useCallback(async (sessionId: string): Promise<boolean> => {
    const attemptClaim = () => {
      if (loggedSessionIdsRef.current.has(sessionId)) return false;
      try {
        const storedRaw = localStorage.getItem(TIMER_LOGGED_KEY);
        const stored: string[] = storedRaw ? JSON.parse(storedRaw) : [];
        if (stored.includes(sessionId)) {
          loggedSessionIdsRef.current.add(sessionId);
          return false;
        }
        const nextStored = [...stored.slice(-19), sessionId];
        localStorage.setItem(TIMER_LOGGED_KEY, JSON.stringify(nextStored));
      } catch {
        // Proceed with in-memory + server idempotency guard
      }
      loggedSessionIdsRef.current.add(sessionId);
      return true;
    };

    if (typeof navigator !== "undefined" && "locks" in navigator && navigator.locks?.request) {
      return navigator.locks.request(
        "progresstracker-focus-timer-log",
        { mode: "exclusive" },
        async () => attemptClaim()
      );
    }

    return attemptClaim();
  }, []);

  const releaseSessionLogClaim = React.useCallback((sessionId: string) => {
    loggedSessionIdsRef.current.delete(sessionId);
    try {
      const storedRaw = localStorage.getItem(TIMER_LOGGED_KEY);
      const stored: string[] = storedRaw ? JSON.parse(storedRaw) : [];
      localStorage.setItem(
        TIMER_LOGGED_KEY,
        JSON.stringify(stored.filter((id) => id !== sessionId))
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchServerTimer = React.useCallback(async () => {
    try {
      const res = await fetch("/api/focus-timer", {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as TimerActionResponse;
      if (!json.data?.timer) return;

      const prevVersion = timerRef.current.version;
      const serverTimer = json.data.timer;

      // Only adopt server state if newer or equal version (never regress on stale response)
      if (serverTimer.version >= prevVersion || prevVersion === 0) {
        const hadActiveSession = timerRef.current.status === "running" && timerRef.current.sessionId;
        const autoCompleted =
          hadActiveSession &&
          serverTimer.lastCompletedSessionId === timerRef.current.sessionId &&
          serverTimer.status === "idle";

        applyAuthoritative(serverTimer, json.data.serverNow, json.data.todayMinutes);

        if (autoCompleted) {
          router.refresh();
        }
      }
    } catch {
      // Keep local view intact during temporary network hiccups
    }
  }, [applyAuthoritative, router]);

  const sendAction = React.useCallback(
    async (payload: Record<string, unknown>, optimistic?: TimerState) => {
      if (actionInFlightRef.current) return null;
      actionInFlightRef.current = true;
      setIsSyncing(true);

      const previous = timerRef.current;
      if (optimistic) {
        timerRef.current = optimistic;
        setTimer(optimistic);
        setDisplaySeconds(computeRemaining(optimistic, clockOffsetRef.current));
        persistLocal(optimistic);
      }

      try {
        const res = await fetch("/api/focus-timer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as TimerActionResponse;

        if (!res.ok || !json.data?.timer) {
          applyAuthoritative(previous);
          toast.error(
            "Timer sync failed",
            json.error || "Could not reach the server. Please retry."
          );
          return null;
        }

        applyAuthoritative(json.data.timer, json.data.serverNow, json.data.todayMinutes);
        return json.data;
      } catch {
        applyAuthoritative(previous);
        toast.error("Timer sync failed", "Network error while updating your timer.");
        return null;
      } finally {
        actionInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [applyAuthoritative, persistLocal, toast]
  );

  const completeSession = React.useCallback(
    async (sessionId: string) => {
      const claimed = await claimSessionLog(sessionId);
      if (!claimed) {
        // Still refresh local state from server in case another tab finished it
        await fetchServerTimer();
        return;
      }

      setIsSyncing(true);
      try {
        const res = await fetch("/api/focus-timer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "complete", sessionId }),
        });
        const json = (await res.json().catch(() => ({}))) as TimerActionResponse;

        if (!res.ok || !json.data?.timer) {
          releaseSessionLogClaim(sessionId);
          toast.error(
            "Could not log focus session",
            json.error || "Please try again or log it manually in Activity."
          );
          return;
        }

        applyAuthoritative(json.data.timer, json.data.serverNow, json.data.todayMinutes);

        if (json.data.logged && json.data.durationMinutes) {
          toast.success(
            "Focus time logged",
            `${formatMinutesLabel(json.data.durationMinutes)} recorded to your activity log.`
          );
          router.refresh();
        } else if (json.data.duplicate) {
          // Completed by another surface (second tab or extension) — silently sync
          router.refresh();
        }
      } catch {
        releaseSessionLogClaim(sessionId);
        toast.error(
          "Could not log focus session",
          "Network error while saving your session."
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [applyAuthoritative, claimSessionLog, fetchServerTimer, releaseSessionLogClaim, router, toast]
  );

  // Instant cross-tab sync via localStorage storage events
  React.useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== TIMER_STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = normalizeTimer(JSON.parse(e.newValue) as Partial<TimerState>);
        if (parsed.version >= timerRef.current.version || parsed.status !== timerRef.current.status) {
          applyAuthoritative(parsed, undefined, undefined, false);
        }
      } catch {
        // Ignore malformed storage events
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [applyAuthoritative]);

  // Initial hydration (fast local preview -> authoritative server fetch)
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(TIMER_STORAGE_KEY);
      if (raw) {
        const parsed = normalizeTimer(JSON.parse(raw) as Partial<TimerState>);
        timerRef.current = parsed;
        setTimer(parsed);
        setDisplaySeconds(computeRemaining(parsed, 0));
        setDraftMinutes(Math.max(1, Math.round(parsed.spanSeconds / 60)));
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setHydrated(true);
    }

    fetchServerTimer();
  }, [fetchServerTimer]);

  // Re-sync cleanly when tab becomes visible, window focuses, or connection returns (no continuous polling)
  React.useEffect(() => {
    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        fetchServerTimer();
      }
    };
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [fetchServerTimer]);

  // Timestamp-based countdown tick loop — ONLY active while tab is visible & timer is running
  React.useEffect(() => {
    if (!hydrated || timer.status !== "running" || timer.endAt === null) return;

    let timeoutId: number | null = null;
    let cancelled = false;

    const scheduleTick = () => {
      if (cancelled) return;
      const current = timerRef.current;
      if (current.status !== "running" || current.endAt === null) return;

      const serverNow = Date.now() + clockOffsetRef.current;
      const remainingMs = current.endAt - serverNow;
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setDisplaySeconds(remainingSec);

      if (remainingSec === 0) {
        if (current.sessionId) {
          completeSession(current.sessionId);
        } else {
          fetchServerTimer();
        }
        return;
      }

      // Sleep precisely until next second boundary (zero wasted ticks)
      const msToNextSecond = remainingMs % 1000;
      const delay = document.visibilityState === "hidden"
        ? Math.max(1000, remainingMs)
        : msToNextSecond > 0
        ? Math.min(1000, msToNextSecond + 15)
        : 1000;

      timeoutId = window.setTimeout(scheduleTick, delay);
    };

    scheduleTick();
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [hydrated, timer.status, timer.endAt, timer.sessionId, completeSession, fetchServerTimer]);

  const handleTogglePlay = async () => {
    const current = timerRef.current;
    if (current.status === "running") {
      const rem = computeRemaining(current, clockOffsetRef.current);
      const optimistic: TimerState = {
        ...current,
        status: "paused",
        leftSeconds: rem,
        endAt: null,
      };
      await sendAction({ action: "pause", expectedVersion: current.version }, optimistic);
    } else {
      const baseLeft = current.leftSeconds > 0 ? current.leftSeconds : current.spanSeconds;
      const action = current.status === "paused" && current.sessionId ? "resume" : "start";
      const localSessionId =
        action === "resume" && current.sessionId
          ? current.sessionId
          : `focus-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
      const optimistic: TimerState = {
        ...current,
        status: "running",
        leftSeconds: baseLeft,
        endAt: Date.now() + clockOffsetRef.current + baseLeft * 1000,
        sessionId: localSessionId,
      };
      await sendAction(
        {
          action,
          expectedVersion: current.version,
          ...(action === "start" ? { sessionId: localSessionId } : {}),
        },
        optimistic
      );
    }
  };

  const handleReset = async () => {
    const current = timerRef.current;
    const optimistic: TimerState = {
      ...current,
      status: "idle",
      leftSeconds: current.spanSeconds,
      endAt: null,
      sessionId: null,
    };
    await sendAction({ action: "reset", expectedVersion: current.version }, optimistic);
  };

  const handleOpenDuration = () => {
    setDraftMinutes(Math.max(1, Math.round(timerRef.current.spanSeconds / 60)));
    setDurationOpen(true);
  };

  const handleSaveDuration = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(180, Math.round(Number(draftMinutes) || 25)));
    const nextSpan = mins * 60;
    const current = timerRef.current;
    const optimistic: TimerState = {
      ...current,
      status: "idle",
      spanSeconds: nextSpan,
      leftSeconds: nextSpan,
      endAt: null,
      sessionId: null,
    };
    setDurationOpen(false);
    await sendAction(
      { action: "set_duration", minutes: mins, expectedVersion: current.version },
      optimistic
    );
  };

  const isRunning = timer.status === "running" && timer.endAt !== null;
  const isPaused = timer.status === "paused";
  const fraction = timer.spanSeconds > 0 ? displaySeconds / timer.spanSeconds : 1;
  const dashOffset = Math.max(0, Math.min(100, 100 - 100 * fraction));

  return (
    <>
      <section
        id="focus-timer-panel"
        aria-label="Focus timer"
        className="pt-timer h-full flex items-center justify-between gap-[15px] px-[26px] py-[24px] max-[1240px]:p-5 max-[1030px]:p-4 max-[760px]:px-5 max-[760px]:py-[18px] max-[360px]:p-3.5"
      >
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={handleOpenDuration}
            className="inline-flex items-center gap-2 text-[15px] text-[#dfede7] hover:text-white transition-colors cursor-pointer max-[360px]:text-[14px]"
          >
            <Timer className="w-[17px] h-[17px] shrink-0" />
            <span>{isPaused ? "Focus timer · Paused" : "Focus timer"}</span>
            <ChevronDown className="w-[14px] h-[14px] shrink-0" />
          </button>

          <div
            className="font-semibold tabular-nums tracking-[-0.06em] leading-[1.25] my-2 mb-3.5 text-white text-[clamp(38px,3.6vw,54px)] max-[1030px]:text-[35px] max-[760px]:text-[34px]"
            aria-live="off"
          >
            {formatClock(displaySeconds)}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isSyncing}
              className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#f4faf7] hover:bg-[#d4e8e2] text-[#163931] font-semibold text-[14px] w-[103px] min-h-[38px] max-[1030px]:w-[84px] max-[760px]:w-[96px] max-[760px]:min-h-[40px] max-[360px]:w-[80px] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-60"
            >
              {isRunning ? (
                <>
                  <Pause className="w-[15px] h-[15px] shrink-0" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-[15px] h-[15px] shrink-0" />
                  <span>{isPaused ? "Resume" : "Start"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={isSyncing}
              aria-label="Reset timer"
              title="Reset timer"
              className="inline-flex items-center justify-center rounded-[10px] bg-white/10 hover:bg-white/20 text-[#eefff9] w-[38px] h-[38px] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-[17px] h-[17px]" />
            </button>
          </div>
        </div>

        {/* Radial Tick Dial */}
        <div className="relative w-[42%] max-w-[168px] max-[760px]:max-w-[133px] aspect-square grid place-items-center shrink-0">
          <svg
            viewBox="0 0 140 140"
            width="100%"
            height="100%"
            aria-hidden="true"
            className="block"
          >
            {TICK_INDICES.map((i) => (
              <path
                key={i}
                d={`M70 ${i % 5 === 0 ? 3 : 5}v${i % 5 === 0 ? 10 : 5}`}
                stroke={i % 5 === 0 ? "#c2ddd2" : "#66877c"}
                strokeWidth="2"
                transform={`rotate(${i * 6} 70 70)`}
              />
            ))}
            <circle
              cx="70"
              cy="70"
              r="49"
              fill="none"
              stroke="#3a544e"
              strokeWidth="7"
            />
            <circle
              cx="70"
              cy="70"
              r="49"
              fill="none"
              stroke="#ff945c"
              strokeLinecap="round"
              strokeWidth="7"
              pathLength={100}
              strokeDasharray={100}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 70 70)"
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="absolute text-center grid pointer-events-none">
            <b className="text-[clamp(16px,1.6vw,22px)] font-bold tracking-[-0.05em] text-[#f8fbfa] leading-tight">
              {formatMinutesLabel(liveTodayMinutes)}
            </b>
            <small className="text-[13px] max-[360px]:text-[12px] text-[#b2c5be]">
              today
            </small>
          </div>
        </div>
      </section>

      <Modal
        isOpen={durationOpen}
        onClose={() => setDurationOpen(false)}
        title="Set timer"
        maxWidth="sm"
      >
        <form onSubmit={handleSaveDuration} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="focus-duration-minutes"
              className="block text-[14px] font-medium text-[var(--foreground)]"
            >
              Minutes
            </label>
            <input
              id="focus-duration-minutes"
              type="number"
              min={1}
              max={180}
              required
              value={draftMinutes}
              onChange={(e) => setDraftMinutes(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-[9px] border border-[var(--border)] bg-[var(--input)] text-[16px] text-[var(--foreground)] focus:outline-none focus:border-[var(--ring)]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[15, 25, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDraftMinutes(m)}
                className="px-3 py-1.5 rounded-[8px] text-[13px] font-semibold bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--foreground)] border border-[var(--border)] transition-colors cursor-pointer"
              >
                {m} min
              </button>
            ))}
          </div>

          <p className="text-[13px] text-[var(--muted-foreground)]">
            Saving restarts the countdown in a paused state without logging an activity.
          </p>

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDurationOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Set duration
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
