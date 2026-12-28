"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HabitDTO, SectionDTO } from "@/types";
import { toggleHabitLogAction } from "@/server/actions/habit.actions";
import { HabitModal } from "@/components/features/habits/HabitModal";
import { useToast } from "@/components/providers/ToastProvider";
import { Check, Flame, Plus, Repeat2 } from "lucide-react";
import { cn } from "@/lib/utils";

function daysText(n: number): string {
  return n === 1 ? "1 day" : `${n} days`;
}

export interface TodayHabitsWidgetProps {
  habits: HabitDTO[];
  sections: SectionDTO[];
}

export function TodayHabitsWidget({
  habits: initialHabits,
  sections,
}: TodayHabitsWidgetProps) {
  const router = useRouter();
  const toast = useToast();

  const [habits, setHabits] = React.useState<HabitDTO[]>(initialHabits);
  const [togglingKey, setTogglingKey] = React.useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [editingHabit, setEditingHabit] = React.useState<HabitDTO | null>(null);

  React.useEffect(() => {
    setHabits(initialHabits);
  }, [initialHabits]);

  const activeHabits = habits.filter((h) => !h.archived);
  const todayDayOfWeek = new Date().getDay();
  const scheduledToday = activeHabits.filter(
    (h) => h.frequency === "daily" || h.targetDays.includes(todayDayOfWeek)
  );
  const loggedToday = scheduledToday.filter((h) => h.streak.isCompletedToday).length;
  const bestStreak = Math.max(
    0,
    ...activeHabits.map((h) => h.streak.currentStreak || 0)
  );

  // Use the first habit's 7-day headers, or compute fallback 7-day headers when empty
  const headerDays = React.useMemo(() => {
    const sample = activeHabits[0]?.weekHistory;
    if (sample && sample.length === 7) return sample;
    const now = new Date();
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (6 - idx));
      return {
        date: d.toLocaleDateString("sv-SE"),
        dayLabel: d.toLocaleDateString("en-US", { weekday: "narrow" }),
        dayNumber: d.getDate(),
        isToday: idx === 6,
      };
    });
  }, [activeHabits]);

  const handleToggleDay = async (habit: HabitDTO, dateStr: string, isToday: boolean) => {
    const opKey = `${habit.id}:${dateStr}`;
    if (togglingKey === opKey) return;
    setTogglingKey(opKey);

    const targetDay = habit.weekHistory.find((d) => d.date === dateStr);
    const wasCompleted = Boolean(targetDay?.completed);
    const nextCompleted = !wasCompleted;

    // Optimistic update
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habit.id) return h;
        const nextHistory = h.weekHistory.map((d) =>
          d.date === dateStr ? { ...d, completed: nextCompleted } : d
        );
        return {
          ...h,
          weekHistory: nextHistory,
          streak: {
            ...h.streak,
            isCompletedToday: isToday ? nextCompleted : h.streak.isCompletedToday,
            currentStreak: isToday
              ? nextCompleted
                ? h.streak.currentStreak + 1
                : Math.max(0, h.streak.currentStreak - 1)
              : h.streak.currentStreak,
          },
        };
      })
    );

    try {
      const res = await toggleHabitLogAction(habit.id, dateStr);
      if (!res.success || !res.data) {
        // Rollback
        setHabits((prev) => prev.map((h) => (h.id === habit.id ? habit : h)));
        toast.error("Failed to log habit", res.error || "Please try again.");
      } else {
        setHabits((prev) =>
          prev.map((h) => (h.id === habit.id ? res.data!.habit : h))
        );
        toast.success(
          res.data.completed ? `${habit.title} checked` : `${habit.title} unchecked`
        );
        router.refresh();
      }
    } catch {
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? habit : h)));
      toast.error("Failed to log habit", "An unexpected error occurred.");
    } finally {
      setTogglingKey(null);
    }
  };

  return (
    <section
      aria-label="Habits"
      className="pt-workspace-habits flex flex-col min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[1240px]:p-4 max-[760px]:rounded-[16px] max-[760px]:p-3.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 min-h-[36px]">
        <h2 className="flex items-center gap-[9px] text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] max-[760px]:text-[17px] max-[360px]:text-[15px]">
          <span>Habits</span>
          <span className="text-[13px] font-normal text-[var(--muted-foreground)] bg-[var(--surface-sub)] rounded-[8px] px-[7px] py-[3px] tracking-[-0.01em] tabular-nums max-[360px]:text-[12px] max-[360px]:px-1.5">
            {loggedToday}/{scheduledToday.length} today
          </span>
        </h2>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          aria-label="Add habit"
          title="Add habit"
          className="w-9 h-[34px] max-[760px]:w-[42px] max-[760px]:h-[38px] rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] grid place-items-center transition-colors cursor-pointer"
        >
          <Plus className="w-[19px] h-[19px]" />
        </button>
      </div>

      {/* 7-day Habit Matrix */}
      {activeHabits.length === 0 ? (
        <p className="py-6 mt-3 border-t border-[var(--border)] text-[15px] text-[var(--muted-foreground)] leading-relaxed">
          Add your first habit to start tracking.
        </p>
      ) : (
        <div className="pt-week-grid mt-3 mb-[18px] pt-[18px] border-t border-[var(--border)] max-[760px]:my-2.5 max-[760px]:pt-2.5">
          {/* Column Headers */}
          <span className="text-[13px] max-[760px]:text-[12px] text-[var(--muted-foreground)]">
            Last 7 days
          </span>
          {headerDays.map((day) => (
            <small
              key={day.date}
              className={cn(
                "text-center text-[12px] leading-[1.4] mb-1.5",
                day.isToday
                  ? "text-[var(--primary-text)] font-bold"
                  : "text-[var(--muted-foreground)]"
              )}
            >
              <span className="block">{day.dayLabel.slice(0, 1)}</span>
              <b
                className={cn(
                  "block mt-1 text-[14px] tabular-nums",
                  day.isToday
                    ? "text-[var(--primary-text)]"
                    : "text-[var(--foreground)]"
                )}
              >
                {day.dayNumber}
              </b>
            </small>
          ))}

          {/* Habit Rows */}
          {activeHabits.map((habit) => (
            <React.Fragment key={habit.id}>
              <button
                type="button"
                onClick={() => setEditingHabit(habit)}
                title={`Edit ${habit.title}`}
                className="flex items-center justify-start gap-2 text-left text-[14px] max-[360px]:text-[13px] font-semibold leading-[1.2] min-h-[58px] max-[760px]:min-h-[44px] break-words text-[var(--foreground)] hover:text-[var(--primary-text)] transition-colors cursor-pointer"
              >
                <Repeat2 className="w-4 h-4 text-[var(--secondary)] shrink-0 max-[1030px]:hidden" />
                <span className="truncate">{habit.title}</span>
              </button>

              {habit.weekHistory.map((day) => {
                const isRest = !day.isTargetDay && !day.completed;
                if (isRest) {
                  return (
                    <span
                      key={day.date}
                      title="Rest day"
                      className="text-center opacity-35 text-[var(--muted-foreground)] select-none"
                    >
                      &ndash;
                    </span>
                  );
                }

                const opKey = `${habit.id}:${day.date}`;
                const busy = togglingKey === opKey;

                return (
                  <button
                    key={day.date}
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleDay(habit, day.date, day.isToday)}
                    aria-label={`${day.completed ? "Uncheck" : "Check"} ${habit.title} · ${
                      day.isToday ? "Today" : day.date
                    }`}
                    className="w-full h-[49px] max-[760px]:h-[43px] grid place-items-center cursor-pointer disabled:opacity-60 group"
                  >
                    <span
                      className={cn(
                        "grid place-items-center w-[min(100%,35px)] max-[1240px]:w-[min(100%,32px)] max-[760px]:w-[min(100%,32px)] aspect-square rounded-[9px] max-[1240px]:rounded-[7px] transition-all",
                        day.completed
                          ? "bg-[var(--success-fill)] text-white"
                          : day.isToday
                          ? "border-[1.5px] border-dashed border-[var(--primary-bright)] bg-[var(--primary-soft)] text-transparent"
                          : "bg-[var(--surface-sub)] text-transparent",
                        "group-hover:shadow-[0_0_0_2px_var(--dim-foreground)]"
                      )}
                    >
                      <Check className="w-[15px] h-[15px] stroke-[2.5]" />
                    </span>
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Footer */}
      {activeHabits.length > 0 && (
        <div className="mt-auto pt-4 min-h-[38px] max-[760px]:min-h-0 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[14px] text-[var(--muted-foreground)]">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-[18px] h-[18px] text-[var(--primary-bright)] shrink-0" />
            <span className="truncate">
              <b className="text-[var(--foreground)] font-bold">
                {daysText(bestStreak)}
              </b>{" "}
              best current streak
            </span>
          </div>
          <Link
            href="/habits"
            className="text-[14px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors shrink-0"
          >
            Details
          </Link>
        </div>
      )}

      <HabitModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        sections={sections}
        onSuccess={() => router.refresh()}
      />

      <HabitModal
        isOpen={!!editingHabit}
        onClose={() => setEditingHabit(null)}
        habit={editingHabit}
        sections={sections}
        onSuccess={() => router.refresh()}
      />
    </section>
  );
}
