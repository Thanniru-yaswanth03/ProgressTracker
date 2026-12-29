"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DashboardDataDTO, SectionDTO } from "@/types";
import { DashboardHero } from "./DashboardHero";
import { FocusTimer } from "./FocusTimer";
import { TodayTasksWidget } from "./TodayTasksWidget";
import { TodayHabitsWidget } from "./TodayHabitsWidget";
import { AiInsightsWidget } from "@/components/features/ai/AiInsightsWidget";
import { QuickStartGuide } from "./QuickStartGuide";
import { WeeklyActivityChart } from "./WeeklyActivityChart";
import { GoalsWidget } from "./GoalsWidget";
import { ActivityTimeline } from "@/components/features/activities/ActivityTimeline";
import { TaskModal } from "@/components/features/tasks/TaskModal";
import { BrandMark } from "@/components/navigation/BrandMark";
import { useTodayFormatted } from "@/components/ui/ClientTime";
import { useCrossTabSync } from "@/lib/crossTabSync";
import {
  Search,
  Plus,
  Timer,
  Sparkles,
  SquareCheckBig,
  CalendarDays,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

function formatMinutes(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

export interface DashboardViewProps {
  userName: string;
  data: DashboardDataDTO;
  sections: SectionDTO[];
}

export function DashboardView({ data, sections }: DashboardViewProps) {
  const router = useRouter();
  const [createTaskOpen, setCreateTaskOpen] = React.useState(false);
  const [showMore, setShowMore] = React.useState(false);

  // PT-06: Revalidate dashboard when another tab mutates any domain record or on focus
  useCrossTabSync(["tasks", "habits", "goals", "activities", "sections"], () => {
    router.refresh();
  });

  const todayFormatted = useTodayFormatted(data.todayDate);

  // Pick the first active goal (in_progress) as the pinned goal, or null for empty state
  const pinnedGoal = data.goals.find((g) => g.status === "in_progress") || data.goals[0] || null;

  const activeDaysLast7 = data.weeklyMetrics.filter(
    (d) => d.activityMinutes > 0 || d.tasksCompleted > 0 || d.habitsCompleted > 0
  ).length;

  const totalDailyItems = data.todayTasksTotal + data.todayHabitsTotal;
  const dailyProgressText = totalDailyItems > 0 ? `${data.dailyCompletionRate}%` : "—";

  const openSearch = () => {
    window.dispatchEvent(new CustomEvent("open-global-search"));
  };

  const openAssistant = () => {
    window.dispatchEvent(new CustomEvent("open-ai-assistant"));
  };

  const scrollToTimer = () => {
    document
      .getElementById("focus-timer-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="space-y-5 max-[1240px]:space-y-4 max-[760px]:space-y-3.5 animate-enter-fade">
      {/* ─── Reference Top Page Header ─── */}
      <header className="flex items-center justify-between gap-2.5 mb-6 max-[760px]:mb-4 max-[760px]:mx-0.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="hidden max-[760px]:inline-flex shrink-0">
              <BrandMark size={28} />
            </span>
            <h1 className="text-[32px] max-[760px]:text-[27px] font-bold tracking-[-0.055em] leading-[1.17] text-[var(--foreground)] break-words">
              Today
            </h1>
          </div>
          <p className="text-[14px] max-[760px]:text-[13px] text-[var(--muted-foreground)] mt-[5px] max-[760px]:mt-1">
            {todayFormatted}
          </p>
        </div>

        <div className="flex items-center gap-2.5 max-[760px]:gap-0.5 shrink-0">
          {/* Desktop Search + Primary Add task */}
          <button
            type="button"
            onClick={openSearch}
            className="hidden min-[761px]:inline-flex items-center gap-2 border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-sub)] text-[var(--muted-foreground)] rounded-[10px] min-h-[42px] px-3 text-[14px] transition-colors cursor-pointer"
          >
            <Search className="w-[17px] h-[17px] shrink-0" />
            <span>Search</span>
            <kbd className="ml-7 text-[12px] border border-[var(--border)] rounded-[5px] min-w-[18px] px-1 text-center font-sans">
              /
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setCreateTaskOpen(true)}
            className="hidden min-[761px]:inline-flex items-center gap-2 rounded-[10px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold text-[14px] px-[15px] min-h-[42px] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_4px_rgba(216,100,24,0.15)] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-[19px] h-[19px] stroke-[2]" />
            <span>Add task</span>
          </button>

          {/* Mobile Header Icon Buttons (Timer, Search, Assistant) */}
          <button
            type="button"
            onClick={scrollToTimer}
            aria-label="Focus timer"
            title="Focus timer"
            className="hidden max-[760px]:inline-flex items-center justify-center w-[40px] h-[42px] max-[360px]:w-[36px] rounded-[9px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <Timer className="w-[21px] h-[21px] stroke-[1.8]" />
          </button>

          <button
            type="button"
            onClick={openSearch}
            aria-label="Search"
            title="Search"
            className="hidden max-[760px]:inline-flex items-center justify-center w-[40px] h-[42px] max-[360px]:w-[36px] rounded-[9px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <Search className="w-[21px] h-[21px] stroke-[1.8]" />
          </button>

          <button
            type="button"
            onClick={openAssistant}
            aria-label="Assistant"
            title="Assistant"
            className="hidden max-[760px]:inline-flex items-center justify-center w-[40px] h-[42px] max-[360px]:w-[36px] rounded-[9px] bg-[var(--primary-soft)] text-[var(--primary-text)] hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Sparkles className="w-[21px] h-[21px] stroke-[1.8]" />
          </button>
        </div>
      </header>

      {/* ─── Reference Workspace Grid (Goal + Timer / Tasks + Habits) ─── */}
      <div className="pt-workspace">
        <div className="pt-workspace-goal flex flex-col">
          <DashboardHero goal={pinnedGoal} sections={sections} />
        </div>

        <div className="pt-workspace-timer flex flex-col">
          <FocusTimer todayMinutes={data.todayActivitiesMinutes} />
        </div>

        <TodayTasksWidget
          tasks={data.todayTasks}
          sections={sections}
          todayDate={data.todayDate}
        />

        <TodayHabitsWidget habits={data.activeHabits} sections={sections} />
      </div>

      {/* ─── Reference Slim 3-Column Summary Strip ─── */}
      <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
        <Link
          href="/tasks"
          className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] transition-colors max-[1000px]:flex-col max-[1000px]:gap-[3px] max-[1000px]:py-3.5 max-[1000px]:px-1 max-[1000px]:text-[12px] max-[600px]:text-[11px]"
        >
          <SquareCheckBig className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[1000px]:hidden" />
          <span className="truncate">Daily progress</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[1000px]:ml-0 max-[600px]:text-[17px]">
            {dailyProgressText}
          </b>
        </Link>

        <Link
          href="/activities"
          className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] hover:bg-[var(--surface-sub)] transition-colors max-[1000px]:flex-col max-[1000px]:gap-[3px] max-[1000px]:py-3.5 max-[1000px]:px-1 max-[1000px]:text-[12px] max-[600px]:text-[11px]"
        >
          <Timer className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[1000px]:hidden" />
          <span className="truncate">Logged today</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[1000px]:ml-0 max-[600px]:text-[17px]">
            {formatMinutes(data.todayActivitiesMinutes)}
          </b>
        </Link>

        <Link
          href="/history"
          className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] hover:bg-[var(--surface-sub)] transition-colors max-[1000px]:flex-col max-[1000px]:gap-[3px] max-[1000px]:py-3.5 max-[1000px]:px-1 max-[1000px]:text-[12px] max-[600px]:text-[11px]"
        >
          <CalendarDays className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[1000px]:hidden" />
          <span className="truncate">Active days</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[1000px]:ml-0 max-[600px]:text-[17px]">
            {activeDaysLast7}/7
          </b>
        </Link>
      </div>

      {/* ─── Secondary Dashboard Features (Preserved via Toggle) ─── */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowMore((prev) => !prev)}
          aria-expanded={showMore}
          className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] px-3 py-2 rounded-[10px] hover:bg-[var(--surface)] border border-transparent hover:border-[var(--border)] transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--primary-bright)]" />
          <span>
            {showMore
              ? "Hide insights, guide & recent activity"
              : "Show insights, quick-start guide & recent activity"}
          </span>
          {showMore ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showMore && (
          <div className="mt-4 space-y-5 animate-enter-fade">
            <AiInsightsWidget />

            <QuickStartGuide
              sectionsCount={sections.length}
              tasksCount={data.todayTasks.length}
              habitsCount={data.activeHabits.length}
              goalsCount={data.goals.length}
              activitiesCount={data.recentActivities.length}
            />

            <WeeklyActivityChart metrics={data.weeklyMetrics} />

            {data.goals.length > 1 && (
              <GoalsWidget goals={data.goals} sections={sections} />
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <h2 className="text-[17px] font-bold text-[var(--foreground)] tracking-[-0.04em]">
                  Recent activity
                </h2>
                <Link
                  href="/activities"
                  className="text-[13px] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  View all
                </Link>
              </div>
              <ActivityTimeline
                initialActivities={data.recentActivities}
                sections={sections}
                hideStats
              />
            </div>
          </div>
        )}
      </div>

      <TaskModal
        isOpen={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        sections={sections}
        onSuccess={() => router.refresh()}
      />
    </div>
  );
}
