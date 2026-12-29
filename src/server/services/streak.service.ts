import { HabitDayStatus, HabitFrequency, StreakInfo } from "@/types";

/**
 * Default user-facing calendar timezone.
 * ProgressTracker defaults to Asia/Kolkata (IST) so server-side grouping on UTC hosts
 * (such as Vercel) agrees with user-local daily boundaries across Activity, History,
 * Today, Analytics, Habits, and Chrome extension sync.
 */
export const DEFAULT_TIME_ZONE =
  process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Kolkata";

const dateKeyFormatters = new Map<string, Intl.DateTimeFormat>();

function getDateKeyFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateKeyFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dateKeyFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * Pure date utility to convert a Date instant to YYYY-MM-DD in the user's calendar timezone.
 * Defaults to DEFAULT_TIME_ZONE (Asia/Kolkata).
 */
export function formatDateKey(date: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const parts = getDateKeyFormatter(timeZone).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (year && month && day) {
    return `${year}-${month}-${day}`;
  }
  // Safe fallback
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns the hour (0-23) for a Date instant in the user's calendar timezone.
 */
export function getHourInTimeZone(date: Date, timeZone: string = DEFAULT_TIME_ZONE): number {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hour12: false,
  }).format(date);
  const parsed = Number(hourStr);
  return parsed === 24 ? 0 : parsed;
}

/**
 * Adds or subtracts calendar days from a YYYY-MM-DD date string using pure UTC arithmetic
 * (immune to server timezone and DST shifts).
 */
export function shiftDate(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Gets day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday) for a YYYY-MM-DD date string
 * using pure UTC calendar arithmetic.
 */
export function getDayOfWeek(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/**
 * Pure deterministic calculation of habit streaks based solely on HabitLog date records.
 *
 * Handles:
 * - Consecutive days
 * - Missed days
 * - Today vs Yesterday active grace period
 * - Future dates filtering
 * - Deduplication
 * - Weekly scheduled target days
 */
export function calculateHabitStreak(
  logDates: string[],
  options?: {
    today?: string;
    frequency?: HabitFrequency;
    targetDays?: number[];
  }
): StreakInfo {
  const todayStr = options?.today || formatDateKey(new Date());
  const frequency = options?.frequency || "daily";
  const targetDays = options?.targetDays && options.targetDays.length > 0
    ? options.targetDays
    : [0, 1, 2, 3, 4, 5, 6];

  // Filter out any future dates and deduplicate
  const validDates = Array.from(
    new Set(
      logDates
        .filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .filter((d) => d <= todayStr)
    )
  ).sort();

  const totalCompletions = validDates.length;
  const isCompletedToday = validDates.includes(todayStr);

  if (totalCompletions === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      isCompletedToday: false,
      totalCompletions: 0,
      completionRate: 0,
    };
  }

  const dateSet = new Set(validDates);

  // --- 1. Longest Streak Calculation (Lifetime) ---
  let longestStreak = 0;
  if (frequency === "daily") {
    let currentRun = 0;
    let prevDateStr: string | null = null;

    for (const d of validDates) {
      if (prevDateStr === null) {
        currentRun = 1;
      } else {
        const expectedNext = shiftDate(prevDateStr, 1);
        if (d === expectedNext) {
          currentRun += 1;
        } else {
          currentRun = 1;
        }
      }
      if (currentRun > longestStreak) {
        longestStreak = currentRun;
      }
      prevDateStr = d;
    }
  } else {
    // Weekly target days longest streak
    let currentRun = 0;
    let prevTargetDate: string | null = null;

    for (const d of validDates) {
      const dayOfWeek = getDayOfWeek(d);
      if (!targetDays.includes(dayOfWeek)) continue;

      if (prevTargetDate === null) {
        currentRun = 1;
      } else {
        // Find if d is the immediate next target day after prevTargetDate
        let cursor = shiftDate(prevTargetDate, 1);
        let wasNextScheduledDay = false;
        while (cursor <= d) {
          if (targetDays.includes(getDayOfWeek(cursor))) {
            if (cursor === d) wasNextScheduledDay = true;
            break;
          }
          cursor = shiftDate(cursor, 1);
        }

        if (wasNextScheduledDay) {
          currentRun += 1;
        } else {
          currentRun = 1;
        }
      }
      if (currentRun > longestStreak) {
        longestStreak = currentRun;
      }
      prevTargetDate = d;
    }
  }

  // --- 2. Current Streak Calculation ---
  let currentStreak = 0;

  if (frequency === "daily") {
    const yesterdayStr = shiftDate(todayStr, -1);

    if (dateSet.has(todayStr)) {
      // Completed today -> count back from today
      currentStreak = 1;
      let cursor = shiftDate(todayStr, -1);
      while (dateSet.has(cursor)) {
        currentStreak += 1;
        cursor = shiftDate(cursor, -1);
      }
    } else if (dateSet.has(yesterdayStr)) {
      // Not completed today, but done yesterday -> active streak grace period
      currentStreak = 1;
      let cursor = shiftDate(yesterdayStr, -1);
      while (dateSet.has(cursor)) {
        currentStreak += 1;
        cursor = shiftDate(cursor, -1);
      }
    } else {
      // Missed yesterday and not done today -> streak broken
      currentStreak = 0;
    }
  } else {
    // Weekly frequency
    const isTodayTarget = targetDays.includes(getDayOfWeek(todayStr));

    if (isTodayTarget && dateSet.has(todayStr)) {
      currentStreak = 1;
      let cursor = shiftDate(todayStr, -1);
      while (true) {
        // Find previous scheduled day
        while (!targetDays.includes(getDayOfWeek(cursor))) {
          cursor = shiftDate(cursor, -1);
        }
        if (dateSet.has(cursor)) {
          currentStreak += 1;
          cursor = shiftDate(cursor, -1);
        } else {
          break;
        }
      }
    } else {
      // Find the most recent scheduled target day prior to today
      let lastScheduledDay = shiftDate(todayStr, isTodayTarget ? 0 : -1);
      if (isTodayTarget) {
        // Since today is not completed, check the target day before today
        lastScheduledDay = shiftDate(todayStr, -1);
      }
      while (!targetDays.includes(getDayOfWeek(lastScheduledDay))) {
        lastScheduledDay = shiftDate(lastScheduledDay, -1);
      }

      if (dateSet.has(lastScheduledDay)) {
        // Active streak grace period for weekly target
        currentStreak = 1;
        let cursor = shiftDate(lastScheduledDay, -1);
        while (true) {
          while (!targetDays.includes(getDayOfWeek(cursor))) {
            cursor = shiftDate(cursor, -1);
          }
          if (dateSet.has(cursor)) {
            currentStreak += 1;
            cursor = shiftDate(cursor, -1);
          } else {
            break;
          }
        }
      } else {
        currentStreak = 0;
      }
    }
  }

  // Calculate 30-day completion rate
  let targetDaysInPast30 = 0;
  let completionsInPast30 = 0;
  for (let i = 0; i < 30; i++) {
    const d = shiftDate(todayStr, -i);
    const dayOfWeek = getDayOfWeek(d);
    if (frequency === "daily" || targetDays.includes(dayOfWeek)) {
      targetDaysInPast30++;
      if (dateSet.has(d)) {
        completionsInPast30++;
      }
    }
  }
  const completionRate =
    targetDaysInPast30 > 0
      ? Math.round((completionsInPast30 / targetDaysInPast30) * 100)
      : 0;

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    isCompletedToday,
    totalCompletions,
    completionRate,
  };
}

/**
 * Builds rolling 7-day completion history for UI week view
 */
export function buildWeekHistory(
  logDates: string[],
  options?: {
    today?: string;
    targetDays?: number[];
  }
): HabitDayStatus[] {
  const todayStr = options?.today || formatDateKey(new Date());
  const targetDays = options?.targetDays || [0, 1, 2, 3, 4, 5, 6];
  const dateSet = new Set(logDates);

  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const week: HabitDayStatus[] = [];

  // Generate 7 days ending with today (i.e. -6, -5, ..., 0)
  for (let i = 6; i >= 0; i--) {
    const d = shiftDate(todayStr, -i);
    const [, , dayNum] = d.split("-").map(Number);
    const dayOfWeek = getDayOfWeek(d);

    week.push({
      date: d,
      dayLabel: dayLabels[dayOfWeek],
      dayNumber: dayNum,
      isToday: d === todayStr,
      isTargetDay: targetDays.includes(dayOfWeek),
      completed: dateSet.has(d),
    });
  }

  return week;
}
