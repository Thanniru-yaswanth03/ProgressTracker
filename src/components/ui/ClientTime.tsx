"use client";

import * as React from "react";

const subscribe = () => () => {};

/**
 * Returns true only after client hydration completes.
 * Guarantees identical SSR and initial client render without suppressHydrationWarning.
 */
export function useIsHydrated(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}

/**
 * Renders a localized clock time (e.g. "8:24 PM") strictly on the client
 * to prevent SSR/client timezone hydration mismatches.
 */
export function LocalTime({ iso }: { iso: string }) {
  const hydrated = useIsHydrated();
  if (!hydrated) {
    return <span className="inline-block min-w-[42px]">&nbsp;</span>;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return (
    <>
      {d.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })}
    </>
  );
}

/**
 * Renders a localized date string (e.g. "Dec 24, 2026") strictly on the client.
 */
export function LocalDate({
  iso,
  options,
}: {
  iso: string;
  options?: Intl.DateTimeFormatOptions;
}) {
  const hydrated = useIsHydrated();
  if (!hydrated) {
    const part = iso.slice(0, 10);
    return <>{part}</>;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return (
    <>
      {d.toLocaleDateString(
        "en-US",
        options || { month: "short", day: "numeric", year: "numeric" }
      )}
    </>
  );
}

/**
 * Renders today's localized weekday/month/day string cleanly without hydration mismatches.
 */
export function useTodayFormatted(
  initialDateKey?: string
): string {
  const hydrated = useIsHydrated();
  return React.useMemo(() => {
    if (!hydrated) {
      if (initialDateKey && /^\d{4}-\d{2}-\d{2}$/.test(initialDateKey)) {
        const [y, m, d] = initialDateKey.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        return dt.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        });
      }
      return "\u00A0";
    }
    return new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }, [hydrated, initialDateKey]);
}
