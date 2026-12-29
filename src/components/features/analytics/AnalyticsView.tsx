"use client";

import * as React from "react";
import { AnalyticsDTO } from "@/types";
import { OverviewCharts } from "./OverviewCharts";
import { TaskAnalyticsCard } from "./TaskAnalyticsCard";
import { HabitAnalyticsCard } from "./HabitAnalyticsCard";
import { ActivityAnalyticsCard } from "./ActivityAnalyticsCard";
import { GoalAnalyticsCard } from "./GoalAnalyticsCard";
import { PageHeader } from "@/components/navigation/PageHeader";
import { useTodayFormatted } from "@/components/ui/ClientTime";
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Flame,
  Repeat2,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface AnalyticsViewProps {
  analytics: AnalyticsDTO;
}

function formatMinutes(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

function daysText(n: number): string {
  return n === 1 ? "1 day" : `${n} days`;
}

export function AnalyticsView({ analytics }: AnalyticsViewProps) {
  const {
    weeklyOverview,
    monthlyOverview,
    taskStats,
    habitStats,
    streakStats,
    activityStats,
    goalStats,
    activeDaysStats,
  } = analytics;

  const [range, setRange] = React.useState<"7d" | "30d">("7d");
  const [showDetailed, setShowDetailed] = React.useState(false);

  const todayFormatted = useTodayFormatted();

  const barItems = React.useMemo(() => {
    if (range === "7d") {
      return weeklyOverview.days.map((d) => ({
        key: d.date,
        label: d.isToday ? "Today" : d.dayLabel,
        minutes: d.activityMinutes,
        isCurrent: d.isToday,
      }));
    }
    return monthlyOverview.weekTrends.map((w, idx, arr) => ({
      key: `${w.weekLabel}-${w.startDate}`,
      label: w.weekLabel,
      minutes: w.focusMinutes,
      isCurrent: idx === arr.length - 1,
    }));
  }, [range, weeklyOverview.days, monthlyOverview.weekTrends]);

  const totalRangeMinutes = barItems.reduce((sum, b) => sum + b.minutes, 0);
  const maxBarMinutes = Math.max(1, ...barItems.map((b) => b.minutes));

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      <PageHeader
        title="Analytics"
        subtitle={todayFormatted}
        primaryLabel="Log time"
        onPrimary={() => window.dispatchEvent(new CustomEvent("open-quick-add"))}
      />

      {/* Slim 3-Column Summary Strip */}
      <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px] min-w-0">
          <CalendarDays className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[900px]:hidden" aria-hidden="true" />
          <span className="leading-tight text-center max-[760px]:text-[11px] min-[761px]:text-left">Consistency (30d)</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {activeDaysStats.consistencyScore}%
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <Timer className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Total logged</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {formatMinutes(activityStats.totalDurationMinutesAllTime)}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <Flame className="w-5 h-5 text-[var(--primary-bright)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Best streak</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {streakStats.bestCurrentStreak}d
          </b>
        </div>
      </div>

      {/* Reference-styled Logged Time Bar Chart */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] tabular-nums max-[760px]:text-[17px]">
            Logged time &middot; {formatMinutes(totalRangeMinutes)}
          </h2>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRange("7d")}
              className={cn(
                "px-3 min-h-[34px] rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer",
                range === "7d"
                  ? "bg-[var(--secondary)] text-white font-semibold"
                  : "bg-[var(--surface-sub)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              7 days
            </button>
            <button
              type="button"
              onClick={() => setRange("30d")}
              className={cn(
                "px-3 min-h-[34px] rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer",
                range === "30d"
                  ? "bg-[var(--secondary)] text-white font-semibold"
                  : "bg-[var(--surface-sub)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              4 weeks
            </button>
          </div>
        </div>

        <div className="h-[190px] flex items-stretch justify-around gap-2 max-[600px]:gap-1 pt-5">
          {barItems.map((bar) => {
            const heightPct =
              bar.minutes > 0 ? Math.max(4, Math.round((bar.minutes / maxBarMinutes) * 72)) : 2;
            return (
              <div
                key={bar.key}
                className="flex-1 min-w-0 flex flex-col justify-end items-center gap-1.5 text-[13px] max-[600px]:text-[11px] text-[var(--muted-foreground)]"
              >
                <span className="tabular-nums truncate max-w-full">
                  {formatMinutes(bar.minutes)}
                </span>
                <i
                  className={cn(
                    "w-[55%] max-w-[50px] rounded-[6px] min-h-[3px] transition-[height] duration-300",
                    bar.isCurrent ? "bg-[var(--primary-bright)]" : "bg-[#90c2af] dark:bg-[#498774]"
                  )}
                  style={{ height: `${heightPct}%` }}
                />
                <span className="truncate max-w-full">{bar.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Breakdown 2-Column Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-[20px] max-[760px]:gap-3.5">
        {/* Tasks Completed by Section */}
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5">
          <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] mb-2 max-[760px]:text-[17px]">
            Tasks by section
          </h2>
          {taskStats.sectionBreakdown.length === 0 ? (
            <p className="py-5 border-t border-[var(--border)] text-[14px] text-[var(--muted-foreground)]">
              No section data yet.
            </p>
          ) : (
            <div>
              {taskStats.sectionBreakdown.map((sec) => (
                <div
                  key={sec.sectionId}
                  className="flex items-center gap-3 py-3 border-t border-[var(--border)]"
                >
                  <i
                    className="inline-block w-[10px] h-[10px] rounded-[4px] shrink-0"
                    style={{ backgroundColor: sec.color || "#e78525" }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 min-w-0 text-[15px] text-[var(--foreground)] truncate">
                    {sec.sectionName}
                  </span>
                  <b className="text-[14px] font-bold text-[var(--foreground)] tabular-nums shrink-0">
                    {sec.tasksCompleted} done
                  </b>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Current Streaks */}
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5">
          <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] mb-2 max-[760px]:text-[17px]">
            Current streaks
          </h2>
          {habitStats.habitsPerformance.length === 0 ? (
            <p className="py-5 border-t border-[var(--border)] text-[14px] text-[var(--muted-foreground)]">
              No active habits yet.
            </p>
          ) : (
            <div>
              {habitStats.habitsPerformance.slice(0, 6).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center gap-3 py-3 border-t border-[var(--border)]"
                >
                  <Repeat2 className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                  <span className="flex-1 min-w-0 text-[15px] text-[var(--foreground)] truncate">
                    {h.title}
                  </span>
                  <b className="text-[14px] font-bold text-[var(--foreground)] tabular-nums shrink-0">
                    {daysText(h.currentStreak)}
                  </b>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Expandable Full Domain Breakdown */}
      <div>
        <button
          type="button"
          onClick={() => setShowDetailed((prev) => !prev)}
          aria-expanded={showDetailed}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] px-3 py-2 rounded-[10px] hover:bg-[var(--surface)] border border-transparent hover:border-[var(--border)] transition-colors cursor-pointer"
        >
          <span>
            {showDetailed
              ? "Hide detailed domain breakdown"
              : "Show detailed breakdown (tasks, habits, activity & goals)"}
          </span>
          {showDetailed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showDetailed && (
          <div className="mt-4 space-y-5 animate-enter-fade">
            <OverviewCharts
              weeklyOverview={weeklyOverview}
              monthlyOverview={monthlyOverview}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <TaskAnalyticsCard taskStats={taskStats} />
              <HabitAnalyticsCard habitStats={habitStats} streakStats={streakStats} />
              <ActivityAnalyticsCard activityStats={activityStats} />
              <GoalAnalyticsCard goalStats={goalStats} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
