"use client";

import * as React from "react";

export type SyncEntity = "tasks" | "habits" | "goals" | "activities" | "sections";

export interface SyncMessage {
  entity: SyncEntity;
  action: string;
  id?: string;
  sourceTabId: string;
  timestamp: number;
}

const CHANNEL_NAME = "progresstracker-sync-v1";
const STORAGE_FALLBACK_KEY = "progresstracker_sync_event_v1";

const TAB_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

/**
 * Broadcasts a domain mutation to all other open ProgressTracker tabs on the same origin.
 * Never echoes back to the originating tab and never triggers polling loops.
 */
export function broadcastDataChange(
  entity: SyncEntity,
  action: string,
  id?: string
): void {
  if (typeof window === "undefined") return;
  const msg: SyncMessage = {
    entity,
    action,
    id,
    sourceTabId: TAB_ID,
    timestamp: Date.now(),
  };

  const ch = getChannel();
  if (ch) {
    try {
      ch.postMessage(msg);
    } catch {
      // Fallback below
    }
  }

  try {
    localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(msg));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

/**
 * Subscribes a view to cross-tab mutations for the given entities plus lightweight
 * focus/visibility/online revalidation (throttled so it never spams APIs).
 */
export function useCrossTabSync(
  entities: SyncEntity[],
  onRevalidate: () => void,
  throttleMs = 1500
): void {
  const entitiesKey = entities.join(",");
  const onRevalidateRef = React.useRef(onRevalidate);
  const lastRunRef = React.useRef<number>(0);

  React.useEffect(() => {
    onRevalidateRef.current = onRevalidate;
  }, [onRevalidate]);

  React.useEffect(() => {
    const entitySet = new Set(entitiesKey.split(",").filter(Boolean) as SyncEntity[]);

    const trigger = (force = false) => {
      const now = Date.now();
      if (!force && now - lastRunRef.current < throttleMs) return;
      lastRunRef.current = now;
      onRevalidateRef.current();
    };

    const handleMessage = (raw: unknown) => {
      if (!raw || typeof raw !== "object") return;
      const msg = raw as Partial<SyncMessage>;
      if (msg.sourceTabId === TAB_ID) return;
      if (!msg.entity || !entitySet.has(msg.entity)) return;
      trigger(true);
    };

    const ch = getChannel();
    const onChannelMessage = (e: MessageEvent) => handleMessage(e.data);
    if (ch) ch.addEventListener("message", onChannelMessage);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_FALLBACK_KEY || !e.newValue) return;
      try {
        handleMessage(JSON.parse(e.newValue));
      } catch {
        // Ignore malformed event
      }
    };

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        trigger(false);
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocusOrVisible);
    window.addEventListener("online", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      if (ch) ch.removeEventListener("message", onChannelMessage);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocusOrVisible);
      window.removeEventListener("online", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [entitiesKey, throttleMs]);
}
