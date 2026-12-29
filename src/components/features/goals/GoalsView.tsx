"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GoalDTO, SectionDTO } from "@/types";
import { GoalFormModal } from "./GoalFormModal";
import { QuickProgressModal } from "./QuickProgressModal";
import { DeleteGoalDialog } from "./DeleteGoalDialog";
import { PageHeader } from "@/components/navigation/PageHeader";
import { FeatureGuideModal } from "@/components/ui/FeatureGuideModal";
import { DashboardHero } from "@/components/features/dashboard/DashboardHero";
import { useTodayFormatted } from "@/components/ui/ClientTime";
import { broadcastDataChange, useCrossTabSync } from "@/lib/crossTabSync";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import {
  updateGoalProgressAction,
  toggleGoalPauseAction,
  completeGoalAction,
} from "@/server/actions/goal.actions";
import { useToast } from "@/components/providers/ToastProvider";
import {
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface GoalsViewProps {
  initialGoals: GoalDTO[];
  sections: SectionDTO[];
}

type TabType = "all" | "active" | "paused" | "completed";

export function GoalsView({ initialGoals, sections }: GoalsViewProps) {
  const router = useRouter();
  const toast = useToast();
  const [goals, setGoals] = React.useState<GoalDTO[]>(initialGoals);

  const [activeTab, setActiveTab] = React.useState<TabType>("all");
  const [selectedSection, setSelectedSection] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [isFormModalOpen, setIsFormModalOpen] = React.useState(false);
  const [editingGoal, setEditingGoal] = React.useState<GoalDTO | null>(null);
  const [quickProgressGoal, setQuickProgressGoal] = React.useState<GoalDTO | null>(null);
  const [deletingGoal, setDeletingGoal] = React.useState<GoalDTO | null>(null);

  React.useEffect(() => {
    setGoals(initialGoals);
  }, [initialGoals]);

  // PT-06: Cross-tab sync + focus revalidation
  useCrossTabSync(["goals", "sections"], () => {
    router.refresh();
  });

  // PT-05: Deep-link highlight reveals paused/completed goals below the fold
  const highlightedId = useHighlightTarget({
    entityLabel: "goal",
    hasRecord: (id) => goals.some((g) => g.id === id),
    onReveal: () => {
      setActiveTab("all");
      setSelectedSection("all");
      setSearchQuery("");
    },
  });

  const activeCount = goals.filter((g) => g.status === "in_progress").length;
  const completedCount = goals.filter((g) => g.status === "completed").length;
  const pausedCount = goals.filter((g) => g.status === "paused").length;
  const avgProgress =
    goals.length > 0
      ? Math.round(goals.reduce((sum, g) => sum + g.progressPercentage, 0) / goals.length)
      : 0;

  const pinnedGoal = goals.find((g) => g.status === "in_progress") || null;

  const filteredGoals = React.useMemo(() => {
    return goals.filter((g) => {
      if (activeTab === "active" && g.status !== "in_progress") return false;
      if (activeTab === "completed" && g.status !== "completed") return false;
      if (activeTab === "paused" && g.status !== "paused") return false;
      if (selectedSection !== "all" && g.sectionId !== selectedSection) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hit =
          g.title.toLowerCase().includes(q) ||
          g.description?.toLowerCase().includes(q) ||
          g.unit.toLowerCase().includes(q) ||
          g.section?.name.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [goals, activeTab, selectedSection, searchQuery]);

  const handleOpenCreate = () => {
    setEditingGoal(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (goal: GoalDTO) => {
    setEditingGoal(goal);
    setIsFormModalOpen(true);
  };

  const handleQuickBump = async (goal: GoalDTO, delta: number) => {
    if (busyId) return;
    const nextVal = Math.min(goal.targetValue, goal.currentValue + delta);
    if (nextVal === goal.currentValue) return;
    setBusyId(goal.id);
    try {
      const res = await updateGoalProgressAction(goal.id, nextVal);
      if (res.success && res.data) {
        setGoals((prev) => prev.map((g) => (g.id === goal.id ? res.data! : g)));
        toast.success(
          nextVal >= goal.targetValue ? "Goal completed" : "Progress updated",
          `${nextVal} / ${goal.targetValue} ${goal.unit}`
        );
        broadcastDataChange("goals", "progress", goal.id);
        router.refresh();
      } else {
        toast.error("Failed to update progress", res.error || "Please try again.");
      }
    } catch {
      toast.error("Failed to update progress", "An unexpected error occurred.");
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePause = async (goal: GoalDTO) => {
    if (busyId) return;
    setBusyId(goal.id);
    try {
      const res = await toggleGoalPauseAction(goal.id);
      if (res.success && res.data) {
        setGoals((prev) => prev.map((g) => (g.id === goal.id ? res.data! : g)));
        toast.success(
          res.data.status === "paused" ? "Goal paused" : "Goal resumed",
          `"${goal.title}"`
        );
        broadcastDataChange("goals", "pause", goal.id);
        router.refresh();
      } else {
        toast.error("Failed to update status", res.error || "Please try again.");
      }
    } catch {
      toast.error("Failed to update status", "An unexpected error occurred.");
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = async (goal: GoalDTO) => {
    if (busyId) return;
    setBusyId(goal.id);
    try {
      const res = await completeGoalAction(goal.id);
      if (res.success && res.data) {
        setGoals((prev) => prev.map((g) => (g.id === goal.id ? res.data! : g)));
        toast.success("Goal completed", `"${goal.title}"`);
        broadcastDataChange("goals", "complete", goal.id);
        router.refresh();
      } else {
        toast.error("Failed to complete goal", res.error || "Please try again.");
      }
    } catch {
      toast.error("Failed to complete goal", "An unexpected error occurred.");
    } finally {
      setBusyId(null);
    }
  };

  const todayFormatted = useTodayFormatted();

  const statusLabel: Record<GoalDTO["status"], string> = {
    in_progress: "Active",
    paused: "Paused",
    completed: "Completed",
    cancelled: "Cancelled",
  };

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      <PageHeader
        title="Goals"
        subtitle={todayFormatted}
        primaryLabel="New goal"
        onPrimary={handleOpenCreate}
        secondaryActions={
          <div className="hidden min-[761px]:block">
            <FeatureGuideModal
              featureName="Goals"
              title="How Goals Work"
              subtitle="Set measurable targets and track long-term progress."
              steps={[
                {
                  title: "Target Value & Unit",
                  description: "Define a target number and unit such as problems, hours, books, or pages.",
                  example: "Target: 100 | Unit: problems",
                },
                {
                  title: "Quick Progress Updates",
                  description: "Use +1 directly on a goal row or open Log progress to add custom increments.",
                },
                {
                  title: "Pause & Resume",
                  description: "Pause goals anytime without losing recorded progress.",
                },
                {
                  title: "Completion",
                  description: "Reaching 100% automatically marks the goal completed.",
                },
              ]}
            />
          </div>
        }
      />

      {/* Pinned Goal Hero Banner */}
      <DashboardHero goal={pinnedGoal} sections={sections} />

      {/* Slim 3-Column Summary Strip */}
      <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <Target className="w-5 h-5 text-[var(--primary-bright)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Active</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {activeCount}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <CheckCircle2 className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Completed</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {completedCount}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <TrendingUp className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Avg progress</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {avgProgress}%
          </b>
        </div>
      </div>

      {/* All Goals Divided Panel */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] mr-1 max-[760px]:text-[17px]">
              All goals
            </h2>

            <div className="flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: "all", label: `All (${goals.length})` },
                  { id: "active", label: `Active (${activeCount})` },
                  { id: "paused", label: `Paused (${pausedCount})` },
                  { id: "completed", label: `Completed (${completedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "px-3 min-h-[34px] max-[760px]:min-h-[38px] rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap",
                    activeTab === tab.id
                      ? "bg-[var(--secondary)] text-white font-semibold"
                      : "bg-[var(--surface-sub)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-[160px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)] pointer-events-none" />
              <input
                type="search"
                aria-label="Search goals"
                placeholder="Search goals…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-[9px] bg-[var(--input)] border border-[var(--border)] pl-9 pr-3 min-h-[38px] text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ring)]"
              />
            </div>

            {sections.length > 0 && (
              <select
                aria-label="Filter by section"
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="rounded-[9px] bg-[var(--input)] border border-[var(--border)] px-3 min-h-[38px] text-[14px] text-[var(--foreground)] focus:outline-none focus:border-[var(--ring)] cursor-pointer"
              >
                <option value="all">All sections</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {filteredGoals.length === 0 ? (
          <div className="border-t border-[var(--border)] py-10 text-center space-y-3">
            <p className="text-[15px] text-[var(--muted-foreground)]">
              {goals.length === 0 ? "No goals yet. Create your first target to track progress." : "No goals match this view."}
            </p>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold text-[14px] px-4 min-h-[40px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New goal</span>
            </button>
          </div>
        ) : (
          <div>
            {filteredGoals.map((goal) => {
              const isCompleted = goal.status === "completed";
              const isPaused = goal.status === "paused";
              const isBusy = busyId === goal.id;
              const pct = Math.max(0, Math.min(100, Math.round(goal.progressPercentage)));
              const deadline = goal.targetDate ? goal.targetDate.slice(0, 10) : null;

              return (
                <div
                  key={goal.id}
                  data-record-id={goal.id}
                  tabIndex={-1}
                  className={cn(
                    "py-4 border-t border-[var(--border)] space-y-2.5 rounded-[12px] transition-all duration-300 focus:outline-none",
                    isPaused && "opacity-80",
                    highlightedId === goal.id &&
                      "ring-2 ring-[var(--ring)] bg-[var(--primary-soft)]/50 px-3 -mx-3"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[16px] font-semibold text-[var(--foreground)] break-words">
                          {goal.title}
                        </h3>
                        {goal.section && (
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-medium"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${goal.section.color || "#64707b"} 11%, var(--surface))`,
                              color: `color-mix(in srgb, ${goal.section.color || "#64707b"} 65%, var(--foreground))`,
                            }}
                          >
                            {goal.section.name}
                          </span>
                        )}
                      </div>
                      {goal.description && (
                        <p className="text-[13px] text-[var(--muted-foreground)] mt-0.5 line-clamp-2">
                          {goal.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(goal)}
                        aria-label={`Edit ${goal.title}`}
                        title={`Edit ${goal.title}`}
                        className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingGoal(goal)}
                        aria-label={`Delete ${goal.title}`}
                        title={`Delete ${goal.title}`}
                        className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-[8px] rounded-[6px] overflow-hidden bg-[var(--surface-sub)]">
                    <div
                      className={cn(
                        "h-full rounded-[6px] transition-[width] duration-300",
                        isCompleted ? "bg-[var(--success-fill)]" : "bg-[var(--primary-bright)]"
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Meta & Action Row */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <small className="text-[13px] text-[var(--muted-foreground)] tabular-nums">
                      <b className="text-[var(--foreground)] font-semibold">
                        {goal.currentValue} / {goal.targetValue}
                      </b>{" "}
                      {goal.unit} &middot; {pct}% &middot; {statusLabel[goal.status]}
                      {deadline ? ` · Due ${deadline}` : ""}
                    </small>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {!isCompleted && !isPaused && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy || goal.currentValue >= goal.targetValue}
                            onClick={() => handleQuickBump(goal, 1)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-[8px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[13px] font-semibold text-[var(--foreground)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />1
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setQuickProgressGoal(goal)}
                            className="inline-flex items-center px-3 min-h-[34px] rounded-[8px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[13px] font-semibold text-[var(--foreground)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePause(goal)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-[8px] text-[13px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleComplete(goal)}
                            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-[8px] text-[13px] text-[var(--secondary)] hover:bg-[var(--success-soft)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Done</span>
                          </button>
                        </>
                      )}

                      {isPaused && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTogglePause(goal)}
                          className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-[8px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[13px] font-semibold text-[var(--foreground)] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <GoalFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        initialGoal={editingGoal}
        sections={sections}
        onSuccess={(savedGoal) => {
          setIsFormModalOpen(false);
          setGoals((prev) => [
            savedGoal,
            ...prev.filter((g) => g.id !== savedGoal.id),
          ]);
          broadcastDataChange("goals", editingGoal ? "edit" : "create", savedGoal.id);
          router.refresh();
        }}
      />

      <QuickProgressModal
        isOpen={!!quickProgressGoal}
        onClose={() => setQuickProgressGoal(null)}
        goal={quickProgressGoal}
        onSuccess={(updatedGoal) => {
          setQuickProgressGoal(null);
          setGoals((prev) =>
            prev.map((g) => (g.id === updatedGoal.id ? updatedGoal : g))
          );
          broadcastDataChange("goals", "progress", updatedGoal.id);
          router.refresh();
        }}
      />

      <DeleteGoalDialog
        isOpen={!!deletingGoal}
        goal={deletingGoal}
        onClose={() => setDeletingGoal(null)}
        onSuccess={(deletedGoalId) => {
          const idToRemove = deletedGoalId || deletingGoal?.id;
          if (idToRemove) {
            setGoals((prev) => prev.filter((g) => g.id !== idToRemove));
          }
          setDeletingGoal(null);
          broadcastDataChange("goals", "delete", idToRemove);
          router.refresh();
        }}
      />
    </div>
  );
}
