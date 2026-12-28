"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { TaskDTO, SectionDTO, TaskPriority } from "@/types";
import { Modal } from "@/components/ui/Modal";
import { toggleTaskAction } from "@/server/actions/task.actions";
import { TaskModal } from "@/components/features/tasks/TaskModal";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Check,
  ListFilter,
  ChevronDown,
  Ellipsis,
  Plus,
  Flag,
} from "lucide-react";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "pending" | "completed";
type PriorityFilter = "all" | TaskPriority;

const PRIORITY_OPTIONS: { value: PriorityFilter; label: string }[] = [
  { value: "all", label: "Any" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

function formatDueMeta(dueDate: string | null | undefined, todayKey: string): string | null {
  if (!dueDate) return null;
  const datePart = dueDate.slice(0, 10);
  if (datePart === todayKey) return "Today";
  return datePart;
}

export interface TodayTasksWidgetProps {
  tasks: TaskDTO[];
  sections: SectionDTO[];
  todayDate: string;
}

export function TodayTasksWidget({
  tasks: initialTasks,
  sections,
  todayDate,
}: TodayTasksWidgetProps) {
  const router = useRouter();
  const toast = useToast();

  const [tasks, setTasks] = React.useState<TaskDTO[]>(initialTasks);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [priorityFilter, setPriorityFilter] = React.useState<PriorityFilter>("all");
  const [filterOpen, setFilterOpen] = React.useState(false);

  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<TaskDTO | null>(null);

  React.useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  const doneCount = tasks.filter((t) => t.status === "completed").length;

  const visibleTasks = React.useMemo(() => {
    return tasks.filter((t) => {
      const statusOk = statusFilter === "all" || t.status === statusFilter;
      const priorityOk = priorityFilter === "all" || t.priority === priorityFilter;
      return statusOk && priorityOk;
    });
  }, [tasks, statusFilter, priorityFilter]);

  const filterLabel =
    priorityFilter !== "all"
      ? PRIORITY_LABEL[priorityFilter]
      : statusFilter === "all"
      ? "All tasks"
      : statusFilter === "pending"
      ? "Pending"
      : "Done";

  const handleToggle = async (task: TaskDTO) => {
    if (togglingId) return;
    setTogglingId(task.id);

    const nextStatus = task.status === "completed" ? "pending" : "completed";
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: nextStatus,
              completedAt:
                nextStatus === "completed" ? new Date().toISOString() : null,
            }
          : t
      )
    );

    try {
      const res = await toggleTaskAction(task.id, nextStatus);
      if (!res.success) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? { ...t, status: task.status, completedAt: task.completedAt }
              : t
          )
        );
        toast.error("Failed to update task", res.error || "Please try again.");
      } else {
        toast.success(
          nextStatus === "completed" ? "Task completed" : "Task reopened",
          `"${task.title}"`
        );
        router.refresh();
      }
    } catch {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? { ...t, status: task.status, completedAt: task.completedAt }
            : t
        )
      );
      toast.error("Failed to update task", "An unexpected error occurred.");
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <section
      aria-label="Today’s tasks"
      className="pt-workspace-tasks flex flex-col min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[1240px]:p-4 max-[760px]:rounded-[16px] max-[760px]:p-3.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 min-h-[36px] flex-wrap">
        <h2 className="flex items-center gap-[9px] text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] max-[760px]:text-[17px] max-[360px]:text-[15px]">
          <span>Today&rsquo;s tasks</span>
          <span className="text-[13px] font-normal text-[var(--muted-foreground)] bg-[var(--surface-sub)] rounded-[8px] px-[7px] py-[3px] tracking-[-0.01em] tabular-nums max-[360px]:text-[12px] max-[360px]:px-1.5">
            {doneCount}/{tasks.length}
          </span>
        </h2>

        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className="inline-flex items-center gap-2 text-[14px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] rounded-[10px] px-2.5 min-h-[34px] max-[760px]:min-h-[40px] max-[760px]:px-2 max-[360px]:text-[13px] max-[360px]:px-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ListFilter className="w-4 h-4 shrink-0 max-[360px]:hidden" />
          <span>{filterLabel}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      {/* Task rows */}
      <div className="mt-3 mb-1.5 max-[760px]:mt-2 max-[760px]:mb-0">
        {visibleTasks.length === 0 ? (
          <div className="py-6 text-[15px] text-[var(--muted-foreground)] leading-relaxed border-t border-[var(--border)]">
            {tasks.length === 0 ? "No tasks yet." : "No matching tasks."}
          </div>
        ) : (
          visibleTasks.map((task) => {
            const isDone = task.status === "completed";
            const isToggling = togglingId === task.id;
            const dueMeta = formatDueMeta(task.dueDate, todayDate);
            const tone = task.section?.color || "#64707b";

            return (
              <div
                key={task.id}
                className={cn(
                  "flex items-center gap-2.5 min-h-[63px] border-t border-[var(--border)] py-1.5 max-[1240px]:gap-1.5 max-[760px]:min-h-[60px] max-[760px]:gap-[5px] max-[760px]:py-[5px]",
                  isDone && "opacity-90"
                )}
              >
                <button
                  type="button"
                  onClick={() => handleToggle(task)}
                  disabled={isToggling}
                  aria-label={`${isDone ? "Reopen" : "Complete"} ${task.title}`}
                  className="w-9 h-[42px] -ml-[7px] -mr-[3px] max-[760px]:w-10 max-[760px]:h-[44px] grid place-items-center shrink-0 cursor-pointer disabled:opacity-60 group"
                >
                  <i
                    className={cn(
                      "grid place-items-center w-[22px] h-[22px] rounded-[7px] border-[1.75px] transition-all",
                      isDone
                        ? "bg-[var(--success-fill)] border-transparent text-white animate-check-pop"
                        : "border-[#b9c1c8] dark:border-[#4c5a57] text-transparent group-hover:border-[var(--success)] group-hover:text-[var(--success)]"
                    )}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </i>
                </button>

                <button
                  type="button"
                  onClick={() => setEditingTask(task)}
                  className="flex-1 min-w-0 text-left py-2 cursor-pointer group"
                >
                  <span
                    className={cn(
                      "block text-[15px] max-[760px]:text-[14px] leading-[1.4] break-words transition-colors",
                      isDone
                        ? "text-[var(--dim-foreground)] line-through"
                        : "text-[var(--foreground)] group-hover:text-[var(--primary-text)]"
                    )}
                  >
                    {task.title}
                  </span>
                  <small className="block text-[12px] text-[var(--muted-foreground)] font-normal mt-[3px]">
                    {PRIORITY_LABEL[task.priority]}
                    {dueMeta ? ` · ${dueMeta}` : ""}
                  </small>
                </button>

                {task.section && (
                  <span
                    className="inline-flex items-center px-[9px] py-1 rounded-[6px] text-[12px] font-medium max-w-[35%] max-[1030px]:hidden break-words shrink-0"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${tone} 11%, var(--surface))`,
                      color: `color-mix(in srgb, ${tone} 65%, var(--foreground))`,
                    }}
                  >
                    <span className="truncate">{task.section.name}</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setEditingTask(task)}
                  aria-label={`Edit ${task.title}`}
                  title={`Edit ${task.title}`}
                  className="w-9 h-9 -mr-2 max-[760px]:h-[44px] rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors shrink-0 cursor-pointer"
                >
                  <Ellipsis className="w-[18px] h-[18px]" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Add task line */}
      <button
        type="button"
        onClick={() => setIsCreateOpen(true)}
        className="mt-auto border-t border-[var(--border)] w-full flex items-center justify-start gap-2 pt-4 pb-0.5 px-[3px] min-h-[44px] text-[14px] text-[var(--muted-foreground)] hover:text-[var(--primary-text)] transition-colors cursor-pointer"
      >
        <Plus className="w-[18px] h-[18px]" />
        <span>Add a task</span>
      </button>

      {/* Filter Modal */}
      <Modal
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Show tasks"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <div className="space-y-1">
            {(
              [
                { value: "all", label: "All" },
                { value: "pending", label: "Pending" },
                { value: "completed", label: "Done" },
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setFilterOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-3 min-h-[44px] px-3.5 rounded-[10px] text-[15px] transition-colors cursor-pointer",
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--primary-text)] font-bold"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)]"
                  )}
                >
                  {active ? (
                    <Check className="w-[18px] h-[18px]" />
                  ) : (
                    <ListFilter className="w-[18px] h-[18px]" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[var(--border)] space-y-1">
            <p className="text-[13px] font-medium text-[var(--muted-foreground)] px-3.5 pb-1">
              Priority
            </p>
            {PRIORITY_OPTIONS.map((opt) => {
              const active = priorityFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setPriorityFilter(opt.value);
                    setFilterOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-3 min-h-[44px] px-3.5 rounded-[10px] text-[15px] transition-colors cursor-pointer",
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--primary-text)] font-bold"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)]"
                  )}
                >
                  {active ? (
                    <Check className="w-[18px] h-[18px]" />
                  ) : (
                    <Flag className="w-[18px] h-[18px]" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Create / Edit Task Modals */}
      <TaskModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        sections={sections}
        onSuccess={() => router.refresh()}
      />

      <TaskModal
        isOpen={!!editingTask}
        onClose={() => setEditingTask(null)}
        task={editingTask}
        sections={sections}
        onSuccess={() => router.refresh()}
      />
    </section>
  );
}
