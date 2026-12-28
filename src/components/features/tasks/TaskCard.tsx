"use client";

import * as React from "react";
import { TaskDTO } from "@/types";
import { toggleTaskAction } from "@/server/actions/task.actions";
import { Check, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

export interface TaskCardProps {
  task: TaskDTO;
  onEdit: (task: TaskDTO) => void;
  onDelete: (task: TaskDTO) => void;
  onToggleSuccess?: (updatedTask: TaskDTO) => void;
}

const PRIORITY_LABEL: Record<string, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export function TaskCard({
  task,
  onEdit,
  onDelete,
  onToggleSuccess,
}: TaskCardProps) {
  const toast = useToast();
  const [isCompleted, setIsCompleted] = React.useState(task.status === "completed");
  const [isToggling, setIsToggling] = React.useState(false);

  React.useEffect(() => {
    setIsCompleted(task.status === "completed");
  }, [task.status]);

  const handleToggle = async () => {
    if (isToggling) return;
    const nextState = !isCompleted;
    setIsCompleted(nextState);
    setIsToggling(true);

    try {
      const res = await toggleTaskAction(
        task.id,
        nextState ? "completed" : "pending"
      );
      if (!res.success) {
        setIsCompleted(!nextState);
        toast.error("Failed to update task", res.error || "Please try again.");
      } else {
        toast.success(
          nextState ? "Task completed" : "Task reopened",
          `"${task.title}"`
        );
        if (res.data && onToggleSuccess) {
          onToggleSuccess(res.data);
        }
      }
    } catch {
      setIsCompleted(!nextState);
      toast.error("Failed to update task", "An unexpected error occurred.");
    } finally {
      setIsToggling(false);
    }
  };

  const getDueText = (): { text: string; isOverdue: boolean } | null => {
    if (!task.dueDate) return null;
    const datePart = task.dueDate.slice(0, 10);
    const [y, m, d] = datePart.split("-").map(Number);
    const dueDay = new Date(y, (m || 1) - 1, d || 1);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.round((dueDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (isCompleted) return { text: datePart, isOverdue: false };
    if (diffDays < 0) return { text: `Overdue · ${datePart}`, isOverdue: true };
    if (diffDays === 0) return { text: "Today", isOverdue: false };
    if (diffDays === 1) return { text: "Tomorrow", isOverdue: false };
    return { text: datePart, isOverdue: false };
  };

  const dueInfo = getDueText();
  const tone = task.section?.color || "#64707b";

  return (
    <div
      className={cn(
        "group flex items-center gap-2.5 min-h-[64px] border-t border-[var(--border)] py-2 max-[760px]:gap-1.5",
        isCompleted && "opacity-90"
      )}
    >
      <button
        type="button"
        onClick={handleToggle}
        disabled={isToggling}
        aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
        className="w-9 h-[42px] -ml-[7px] -mr-[2px] max-[760px]:w-10 max-[760px]:h-[44px] grid place-items-center shrink-0 cursor-pointer disabled:opacity-60"
      >
        <i
          className={cn(
            "grid place-items-center w-[22px] h-[22px] rounded-[7px] border-[1.75px] transition-all",
            isCompleted
              ? "bg-[var(--success-fill)] border-transparent text-white animate-check-pop"
              : "border-[#b9c1c8] dark:border-[#4c5a57] text-transparent group-hover:border-[var(--success)]"
          )}
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </i>
      </button>

      <button
        type="button"
        onClick={() => onEdit(task)}
        className="flex-1 min-w-0 text-left py-1 cursor-pointer"
      >
        <span
          className={cn(
            "block text-[15px] max-[760px]:text-[14px] leading-[1.4] break-words transition-colors",
            isCompleted
              ? "text-[var(--dim-foreground)] line-through"
              : "text-[var(--foreground)] group-hover:text-[var(--primary-text)]"
          )}
        >
          {task.title}
        </span>
        <span className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[12px] text-[var(--muted-foreground)] mt-[2px]">
          <span
            className={cn(
              task.priority === "urgent" && !isCompleted && "text-[var(--danger)] font-semibold",
              task.priority === "high" && !isCompleted && "text-[var(--primary-text)] font-medium"
            )}
          >
            {PRIORITY_LABEL[task.priority] || "Medium"}
          </span>
          {dueInfo && (
            <>
              <span>&middot;</span>
              <span className={cn(dueInfo.isOverdue && "text-[var(--danger)] font-semibold")}>
                {dueInfo.text}
              </span>
            </>
          )}
          {task.description && (
            <>
              <span className="hidden sm:inline">&middot;</span>
              <span className="hidden sm:inline truncate max-w-[300px]">
                {task.description}
              </span>
            </>
          )}
        </span>
      </button>

      {task.section && (
        <span
          className="hidden sm:inline-flex items-center px-[9px] py-1 rounded-[6px] text-[12px] font-medium max-w-[28%] shrink-0"
          style={{
            backgroundColor: `color-mix(in srgb, ${tone} 11%, var(--surface))`,
            color: `color-mix(in srgb, ${tone} 65%, var(--foreground))`,
          }}
        >
          <span className="truncate">{task.section.name}</span>
        </span>
      )}

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onEdit(task)}
          aria-label={`Edit ${task.title}`}
          title={`Edit ${task.title}`}
          className="w-9 h-9 max-[760px]:w-10 max-[760px]:h-10 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
        >
          <Pencil className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(task)}
          aria-label={`Delete ${task.title}`}
          title={`Delete ${task.title}`}
          className="w-9 h-9 max-[760px]:w-10 max-[760px]:h-10 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
