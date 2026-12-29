"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useToast } from "@/components/providers/ToastProvider";

export interface UseHighlightTargetOptions {
  /** Called immediately when a highlight ID is present so conflicting filters are cleared */
  onReveal?: (id: string, tab: string | null) => void;
  /** Checks whether the record exists in the loaded collection */
  hasRecord?: (id: string) => boolean;
  /** Human-readable entity name for missing-record notice */
  entityLabel?: string;
}

/**
 * PT-05: Deep-link target reveal, scroll, focus, and brief highlight for global search results.
 * Uses stable record IDs (?highlight=<id>) and preserves browser Back navigation cleanly.
 */
export function useHighlightTarget({
  onReveal,
  hasRecord,
  entityLabel = "item",
}: UseHighlightTargetOptions) {
  const searchParams = useSearchParams();
  const toast = useToast();
  const [highlightedId, setHighlightedId] = React.useState<string | null>(null);
  const handledKeyRef = React.useRef<string | null>(null);
  const onRevealRef = React.useRef(onReveal);
  const hasRecordRef = React.useRef(hasRecord);

  React.useEffect(() => {
    onRevealRef.current = onReveal;
    hasRecordRef.current = hasRecord;
  }, [onReveal, hasRecord]);

  React.useEffect(() => {
    const targetId = searchParams.get("highlight");
    const tab = searchParams.get("tab");
    if (!targetId) {
      handledKeyRef.current = null;
      return;
    }

    const opKey = `${targetId}:${tab || ""}`;
    if (handledKeyRef.current === opKey) return;
    handledKeyRef.current = opKey;

    if (onRevealRef.current) {
      onRevealRef.current(targetId, tab);
    }

    // Check existence after revealing filters
    const exists = hasRecordRef.current ? hasRecordRef.current(targetId) : true;
    if (!exists) {
      toast.info(
        `${entityLabel.charAt(0).toUpperCase() + entityLabel.slice(1)} not found`,
        "It may have been deleted or archived."
      );
      return;
    }

    setHighlightedId(targetId);

    // Wait for React to commit revealed filters & DOM before scrolling/focusing
    let attempts = 0;
    let timerId: number | null = null;
    let clearHighlightId: number | null = null;

    const locate = () => {
      attempts += 1;
      const el = document.querySelector(
        `[data-record-id="${CSS.escape(targetId)}"]`
      ) as HTMLElement | null;

      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        if (!el.hasAttribute("tabindex")) {
          el.setAttribute("tabindex", "-1");
        }
        el.focus({ preventScroll: true });
        clearHighlightId = window.setTimeout(() => {
          setHighlightedId((curr) => (curr === targetId ? null : curr));
        }, 2600);
        return;
      }

      if (attempts < 10) {
        timerId = window.setTimeout(locate, 80);
      }
    };

    timerId = window.setTimeout(locate, 60);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      if (clearHighlightId !== null) window.clearTimeout(clearHighlightId);
    };
  }, [searchParams, entityLabel, toast]);

  return highlightedId;
}
