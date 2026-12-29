"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SectionDTO, TaskDTO, TaskPriority, TaskStatus } from "@/types";
import { TaskCard } from "./TaskCard";
import { TaskModal } from "./TaskModal";
import { DeleteTaskDialog } from "./DeleteTaskDialog";
import { DeleteAllTasksDialog } from "./DeleteAllTasksDialog";
import { TaskEmptyState } from "./TaskEmptyState";
import { PageHeader } from "@/components/navigation/PageHeader";
import { FeatureGuideModal } from "@/components/ui/FeatureGuideModal";
import { useTodayFormatted } from "@/components/ui/ClientTime";
import { broadcastDataChange, useCrossTabSync } from "@/lib/crossTabSync";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { Plus, Search, Trash2, CheckSquare, Clock, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TaskListProps {
  initialTasks: TaskDTO[];
  sections: SectionDTO[];
  defaultSectionId?: string | null;
  hideStats?: boolean;
}

export function TaskList({
  initialTasks,
  sections,
  defaultSectionId,
  hideStats = false,
}: TaskListProps) {
  const router = useRouter();
  const [tasks, setTasks] = React.useState<TaskDTO[]>(initialTasks);

  // Filters
  const [statusFilter, setStatusFilter] = React.useState<TaskStatus | "all">("all");
  const [sectionFilter, setSectionFilter] = React.useState<string>(defaultSectionId || "all");
  const [priorityFilter, setPriorityFilter] = React.useState<TaskPriority | "all">("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Modals
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<TaskDTO | null>(null);
  const [deletingTask, setDeletingTask] = React.useState<TaskDTO | null>(null);

  React.useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  // PT-06: Cross-tab sync + focus revalidation (zero polling; protects open modal forms)
  useCrossTabSync(["tasks", "sections"], () => {
    router.refresh();
  });

  // PT-05: Reveal, scroll, focus, and briefly highlight exact search result
  const highlightedId = useHighlightTarget({
    entityLabel: "task",
    hasRecord: (id) => tasks.some((t) => t.id === id),
    onReveal: () => {
      setStatusFilter("all");
      setPriorityFilter("all");
      if (!defaultSectionId) setSectionFilter("all");
      setSearchQuery("");
    },
  });

  const filteredTasks = React.useMemo(() => {
    return tasks.filter((task) => {
      if (statusFilter !== "all" && task.status !== statusFilter) return false;

      if (sectionFilter !== "all") {
        if (sectionFilter === "none" && task.sectionId) return false;
        if (sectionFilter !== "none" && task.sectionId !== sectionFilter) return false;
      }

      if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchTitle = task.title.toLowerCase().includes(query);
        const matchDesc = task.description?.toLowerCase().includes(query);
        const matchSection = task.section?.name.toLowerCase().includes(query);
        if (!matchTitle && !matchDesc && !matchSection) return false;
      }

      return true;
    });
  }, [tasks, statusFilter, sectionFilter, priorityFilter, searchQuery]);

  const handleEdit = (task: TaskDTO) => setEditingTask(task);
  const handleDelete = (task: TaskDTO) => setDeletingTask(task);

  const handleMutationSuccess = (action = "update", id?: string) => {
    broadcastDataChange("tasks", action, id);
    router.refresh();
  };

  const pendingCount = tasks.filter((t) => t.status === "pending").length;
  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const completionPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const currentSectionName = React.useMemo(() => {
    if (defaultSectionId) {
      return sections.find((s) => s.id === defaultSectionId)?.name || null;
    }
    return null;
  }, [defaultSectionId, sections]);

  const targetTasksCount = defaultSectionId
    ? tasks.filter((t) => t.sectionId === defaultSectionId).length
    : tasks.length;

  // PT-12: Distinguish genuine empty section/collection from active user filters
  const isFiltered =
    statusFilter !== "all" ||
    (!defaultSectionId && sectionFilter !== "all") ||
    priorityFilter !== "all" ||
    searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    setStatusFilter("all");
    if (!defaultSectionId) setSectionFilter("all");
    setPriorityFilter("all");
    setSearchQuery("");
  };

  const todayFormatted = useTodayFormatted();

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      {!defaultSectionId && (
        <PageHeader
          title="Tasks"
          subtitle={todayFormatted}
          primaryLabel="Add task"
          onPrimary={() => setIsCreateOpen(true)}
          secondaryActions={
            <div className="hidden min-[761px]:block">
              <FeatureGuideModal
                featureName="Tasks"
                title="How Tasks Work"
                subtitle="Plan, organize, and complete daily actions with automatic activity synchronization."
                steps={[
                  {
                    title: "Create an Action Item",
                    description: "Give your task a clear, descriptive title representing a concrete outcome.",
                    example: "Deploy ProgressTracker to Vercel",
                  },
                  {
                    title: "Set Priority & Due Date",
                    description: "Assign Urgent for must-do today items, High for this week, or Medium/Low for backlog items.",
                  },
                  {
                    title: "Organize into Sections",
                    description: "Group tasks into specific buckets like 'LeetCode', 'Development', or 'Personal' for focused filtering.",
                  },
                  {
                    title: "Automatic Activity Logging",
                    description: "Checking off a task marks it completed and logs an activity entry in your timeline and history.",
                  },
                ]}
                tip="If you reopen a completed task, its auto-activity entry is cleanly removed so your history stays accurate."
              />
            </div>
          }
        />
      )}

      {/* Slim 3-Column Summary Strip */}
      {!hideStats && (
        <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <CheckSquare className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Total tasks</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {tasks.length}
            </b>
          </div>

          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <Clock className="w-5 h-5 text-[var(--primary-bright)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Open</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {pendingCount}
            </b>
          </div>

          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <CheckCircle2 className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Done</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {completionPct}%
            </b>
          </div>
        </div>
      )}

      {/* Main Clean Task List Panel */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5 space-y-4">
        {/* Panel Title + Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] mr-1 max-[760px]:text-[17px]">
              {defaultSectionId ? "Section tasks" : "Task list"}
            </h2>
            <span className="text-[13px] font-normal text-[var(--muted-foreground)] bg-[var(--surface-sub)] rounded-[8px] px-[7px] py-[3px] tabular-nums">
              {completedCount}/{tasks.length}
            </span>

            {/* Status filter pills */}
            <div className="flex items-center gap-1 ml-1 max-[760px]:ml-0 max-[760px]:w-full max-[760px]:pt-1">
              {(
                [
                  { value: "all", label: `All (${tasks.length})` },
                  { value: "pending", label: `Pending (${pendingCount})` },
                  { value: "completed", label: `Done (${completedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={cn(
                    "px-3 min-h-[34px] max-[760px]:min-h-[38px] rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap",
                    statusFilter === tab.value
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
            {/* Search input */}
            <div className="relative flex-1 sm:flex-initial min-w-[160px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)] pointer-events-none" />
              <input
                type="search"
                aria-label="Filter tasks"
                placeholder="Filter tasks…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-[9px] bg-[var(--input)] border border-[var(--border)] pl-9 pr-3 min-h-[38px] text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ring)]"
              />
            </div>

            {/* Section filter */}
            {!defaultSectionId && sections.length > 0 && (
              <select
                aria-label="Filter by section"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="rounded-[9px] bg-[var(--input)] border border-[var(--border)] px-3 min-h-[38px] text-[14px] text-[var(--foreground)] focus:outline-none focus:border-[var(--ring)] cursor-pointer"
              >
                <option value="all">All sections</option>
                <option value="none">Unassigned</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {/* Priority filter */}
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | "all")}
              className="rounded-[9px] bg-[var(--input)] border border-[var(--border)] px-3 min-h-[38px] text-[14px] text-[var(--foreground)] focus:outline-none focus:border-[var(--ring)] cursor-pointer"
            >
              <option value="all">Any priority</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            {defaultSectionId && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold text-[13px] px-3 min-h-[38px] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add task</span>
              </button>
            )}
          </div>
        </div>

        {/* Divided List of Task Rows */}
        {filteredTasks.length === 0 ? (
          <div className="border-t border-[var(--border)] pt-2">
            <TaskEmptyState
              filtered={isFiltered}
              onCreate={() => setIsCreateOpen(true)}
              onClearFilters={handleClearFilters}
            />
          </div>
        ) : (
          <div>
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                data-record-id={task.id}
                tabIndex={-1}
                className={cn(
                  "rounded-[10px] transition-all duration-300 focus:outline-none",
                  highlightedId === task.id &&
                    "ring-2 ring-[var(--ring)] bg-[var(--primary-soft)]/50 px-1.5 -mx-1.5"
                )}
              >
                <TaskCard
                  task={task}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onToggleSuccess={(updatedTask) => {
                    setTasks((prev) =>
                      prev.map((t) => (t.id === updatedTask.id ? updatedTask : t))
                    );
                    handleMutationSuccess("toggle", updatedTask.id);
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {/* Footer Add Row */}
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="border-t border-[var(--border)] w-full flex items-center justify-start gap-2 pt-3.5 pb-0.5 px-[3px] min-h-[44px] text-[14px] text-[var(--muted-foreground)] hover:text-[var(--primary-text)] transition-colors cursor-pointer"
        >
          <Plus className="w-[18px] h-[18px]" />
          <span>Add a task</span>
        </button>
      </section>

      {/* Clearly Separated Bulk Action Footer */}
      {targetTasksCount > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] text-[13px] text-[var(--muted-foreground)]">
          <span>
            Bulk actions apply to all {targetTasksCount} task
            {targetTasksCount === 1 ? "" : "s"}
            {currentSectionName ? ` in ${currentSectionName}` : ""}.
          </span>
          <button
            type="button"
            onClick={() => setIsDeleteAllOpen(true)}
            className="inline-flex items-center gap-1.5 text-[var(--danger)] hover:underline font-semibold whitespace-nowrap cursor-pointer min-h-[36px] px-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete all</span>
          </button>
        </div>
      )}

      {/* Create Task Modal */}
      <TaskModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        sections={sections}
        defaultSectionId={defaultSectionId}
        onSuccess={(savedTask) => {
          setIsCreateOpen(false);
          setTasks((prev) => [savedTask, ...prev.filter((t) => t.id !== savedTask.id)]);
          handleMutationSuccess("create", savedTask.id);
        }}
      />

      {/* Edit Task Modal */}
      <TaskModal
        isOpen={!!editingTask}
        onClose={() => setEditingTask(null)}
        task={editingTask}
        sections={sections}
        onSuccess={(savedTask) => {
          setEditingTask(null);
          setTasks((prev) => prev.map((t) => (t.id === savedTask.id ? savedTask : t)));
          handleMutationSuccess("edit", savedTask.id);
        }}
      />

      {/* Delete Single Task Confirmation Dialog */}
      <DeleteTaskDialog
        isOpen={!!deletingTask}
        task={deletingTask}
        onClose={() => setDeletingTask(null)}
        onSuccess={(deletedTaskId) => {
          const idToRemove = deletedTaskId || deletingTask?.id;
          if (idToRemove) {
            setTasks((prev) => prev.filter((t) => t.id !== idToRemove));
          }
          setDeletingTask(null);
          handleMutationSuccess("delete", idToRemove);
        }}
      />

      {/* Delete All Tasks Confirmation Dialog */}
      <DeleteAllTasksDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        sectionId={defaultSectionId}
        sectionName={currentSectionName}
        taskCount={targetTasksCount}
        onSuccess={() => {
          if (defaultSectionId) {
            setTasks((prev) => prev.filter((t) => t.sectionId !== defaultSectionId));
          } else {
            setTasks([]);
          }
          setIsDeleteAllOpen(false);
          handleMutationSuccess("bulk-delete");
        }}
      />
    </div>
  );
}
