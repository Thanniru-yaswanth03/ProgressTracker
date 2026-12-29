"use client";

import * as React from "react";
import { DayHistoryDTO } from "@/types";
import { CircleCheck, Flame, Target, Timer } from "lucide-react";
import { LocalTime } from "@/components/ui/ClientTime";

interface DayHistoryDetailProps {
  dayHistory: DayHistoryDTO | null;
  isLoading?: boolean;
}

function formatMinutes(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

export function DayHistoryDetail({
  dayHistory,
  isLoading = false,
}: DayHistoryDetailProps) {
  if (isLoading) {
    return (
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] animate-pulse space-y-4">
        <div className="h-6 w-48 bg-[var(--surface-sub)] rounded-[8px]" />
        <div className="h-14 bg-[var(--surface-sub)] rounded-[10px]" />
        <div className="h-14 bg-[var(--surface-sub)] rounded-[10px]" />
      </section>
    );
  }

  if (!dayHistory) {
    return (
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] text-center py-10 text-[var(--muted-foreground)]">
        <p className="text-[15px]">Select a date to view its activity.</p>
      </section>
    );
  }

  const [year, month, day] = dayHistory.date.split("-").map(Number);
  const dateObj = new Date(year, month - 1, day);
  const shortTitle = dateObj.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  // PT-02: Deduplicate completed tasks and habits against their linked Activity log
  // rows using stable source ID (refId), preserving distinct same-title items.
  const loggedTaskIds = new Set(
    dayHistory.activities
      .filter((a) => a.type === "task_completed" && Boolean(a.refId))
      .map((a) => a.refId as string)
  );
  const loggedHabitIds = new Set(
    dayHistory.activities
      .filter((a) => a.type === "habit_completed" && Boolean(a.refId))
      .map((a) => a.refId as string)
  );

  const unlinkedTasksCompleted = dayHistory.tasksCompleted.filter(
    (t) => !loggedTaskIds.has(t.id)
  );
  const unlinkedHabitsCompleted = dayHistory.habitsCompleted.filter(
    (h) => !loggedHabitIds.has(h.id)
  );

  const totalEntries =
    dayHistory.activities.length +
    unlinkedTasksCompleted.length +
    unlinkedHabitsCompleted.length +
    dayHistory.goalsUpdated.length;

  return (
    <section
      aria-label={`Activity for ${shortTitle}`}
      className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5 space-y-3"
    >
      <div>
        <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] flex items-center gap-2 max-[760px]:text-[17px]">
          <span>{shortTitle}</span>
          {dayHistory.isToday && (
            <span className="text-[12px] font-semibold px-2 py-0.5 rounded-[7px] bg-[var(--primary-soft)] text-[var(--primary-text)]">
              Today
            </span>
          )}
        </h2>
        <p className="text-[14px] text-[var(--muted-foreground)] mt-1 tabular-nums">
          {totalEntries} {totalEntries === 1 ? "entry" : "entries"} &middot;{" "}
          {formatMinutes(dayHistory.totalFocusMinutes)} logged &middot;{" "}
          {dayHistory.dailyCompletionRate}% completion
        </p>
      </div>

      {totalEntries === 0 ? (
        <p className="py-6 border-t border-[var(--border)] text-[15px] text-[var(--muted-foreground)]">
          No activity recorded on this day.
        </p>
      ) : (
        <div>
          {dayHistory.activities.map((act) => {
            const hasDur = typeof act.duration === "number" && act.duration > 0;
            return (
              <div
                key={`act-${act.id}`}
                className="flex items-center gap-3.5 py-3.5 border-t border-[var(--border)]"
              >
                {hasDur ? (
                  <Timer className="w-[18px] h-[18px] text-[var(--secondary)] shrink-0" />
                ) : (
                  <CircleCheck className="w-[18px] h-[18px] text-[var(--secondary)] shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <span className="block text-[15px] text-[var(--foreground)] break-words">
                    {act.title}
                  </span>
                  <small className="block text-[12px] text-[var(--muted-foreground)] mt-0.5">
                    <LocalTime iso={act.occurredAt} />
                    {act.section ? ` · ${act.section.name}` : ""}
                  </small>
                </div>
                {hasDur && (
                  <small className="text-[14px] font-semibold text-[var(--foreground)] tabular-nums whitespace-nowrap">
                    {formatMinutes(act.duration!)}
                  </small>
                )}
              </div>
            );
          })}

          {unlinkedTasksCompleted.map((task) => (
            <div
              key={`task-${task.id}`}
              className="flex items-center gap-3.5 py-3.5 border-t border-[var(--border)]"
            >
              <CircleCheck className="w-[18px] h-[18px] text-[var(--secondary)] shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="block text-[15px] text-[var(--foreground)] break-words">
                  {task.title}
                </span>
                <small className="block text-[12px] text-[var(--muted-foreground)] mt-0.5">
                  Task completed{task.section ? ` · ${task.section.name}` : ""}
                </small>
              </div>
            </div>
          ))}

          {unlinkedHabitsCompleted.map((habit) => (
            <div
              key={`habit-${habit.id}`}
              className="flex items-center gap-3.5 py-3.5 border-t border-[var(--border)]"
            >
              <Flame className="w-[18px] h-[18px] text-[var(--primary-bright)] shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="block text-[15px] text-[var(--foreground)] break-words">
                  {habit.title}
                </span>
                <small className="block text-[12px] text-[var(--muted-foreground)] mt-0.5">
                  Habit checked &middot; {habit.streak.currentStreak}d streak
                </small>
              </div>
            </div>
          ))}

          {dayHistory.goalsUpdated.map((goal) => (
            <div
              key={`goal-${goal.id}`}
              className="flex items-center gap-3.5 py-3.5 border-t border-[var(--border)]"
            >
              <Target className="w-[18px] h-[18px] text-[var(--primary-bright)] shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="block text-[15px] text-[var(--foreground)] break-words">
                  {goal.title}
                </span>
                <small className="block text-[12px] text-[var(--muted-foreground)] mt-0.5 tabular-nums">
                  {goal.currentValue} / {goal.targetValue} {goal.unit} ({goal.progressPercentage}%)
                </small>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
