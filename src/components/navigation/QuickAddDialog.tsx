"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { SectionDTO } from "@/types";
import { broadcastDataChange } from "@/lib/crossTabSync";
import { TaskModal } from "@/components/features/tasks/TaskModal";
import { HabitModal } from "@/components/features/habits/HabitModal";
import { GoalFormModal } from "@/components/features/goals/GoalFormModal";
import { SectionModal } from "@/components/features/sections/SectionModal";
import { ActivityModal } from "@/components/features/activities/ActivityModal";
import {
  SquareCheckBig,
  Repeat2,
  Target,
  Layers3,
  Timer,
} from "lucide-react";

export interface QuickAddDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sections: SectionDTO[];
}

export function QuickAddDialog({ isOpen, onClose, sections }: QuickAddDialogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [activeModal, setActiveModal] = React.useState<
    "task" | "habit" | "goal" | "section" | "activity" | null
  >(null);

  // PT-04: Inherit the currently viewed section on /sections/[id];
  // outside section pages explicitly default to unassigned (null).
  const activeSectionId = React.useMemo(() => {
    const match = pathname?.match(/^\/sections\/([a-f0-9]{24})(?:\/|$)/i);
    if (!match) return null;
    const candidate = match[1];
    return sections.some((s) => s.id === candidate) ? candidate : null;
  }, [pathname, sections]);

  const openEntity = (entity: "task" | "habit" | "goal" | "section" | "activity") => {
    onClose();
    setActiveModal(entity);
  };

  const handleSuccess = (entity: "tasks" | "habits" | "goals" | "sections" | "activities", id?: string) => {
    broadcastDataChange(entity, "create", id);
    router.refresh();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title="Add" maxWidth="sm">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => openEntity("task")}
            className="w-full flex items-center gap-3.5 min-h-[46px] px-3.5 rounded-[10px] text-[15px] text-[var(--foreground)] hover:bg-[var(--surface-sub)] transition-colors cursor-pointer"
          >
            <SquareCheckBig className="w-[19px] h-[19px] text-[var(--muted-foreground)]" />
            <span>Task</span>
          </button>
          <button
            type="button"
            onClick={() => openEntity("habit")}
            className="w-full flex items-center gap-3.5 min-h-[46px] px-3.5 rounded-[10px] text-[15px] text-[var(--foreground)] hover:bg-[var(--surface-sub)] transition-colors cursor-pointer"
          >
            <Repeat2 className="w-[19px] h-[19px] text-[var(--muted-foreground)]" />
            <span>Habit</span>
          </button>
          <button
            type="button"
            onClick={() => openEntity("goal")}
            className="w-full flex items-center gap-3.5 min-h-[46px] px-3.5 rounded-[10px] text-[15px] text-[var(--foreground)] hover:bg-[var(--surface-sub)] transition-colors cursor-pointer"
          >
            <Target className="w-[19px] h-[19px] text-[var(--muted-foreground)]" />
            <span>New goal</span>
          </button>
          <button
            type="button"
            onClick={() => openEntity("section")}
            className="w-full flex items-center gap-3.5 min-h-[46px] px-3.5 rounded-[10px] text-[15px] text-[var(--foreground)] hover:bg-[var(--surface-sub)] transition-colors cursor-pointer"
          >
            <Layers3 className="w-[19px] h-[19px] text-[var(--muted-foreground)]" />
            <span>Section</span>
          </button>
          <button
            type="button"
            onClick={() => openEntity("activity")}
            className="w-full flex items-center gap-3.5 min-h-[46px] px-3.5 rounded-[10px] text-[15px] text-[var(--foreground)] hover:bg-[var(--surface-sub)] transition-colors cursor-pointer"
          >
            <Timer className="w-[19px] h-[19px] text-[var(--muted-foreground)]" />
            <span>Focus time</span>
          </button>
        </div>
      </Modal>

      <TaskModal
        isOpen={activeModal === "task"}
        onClose={() => setActiveModal(null)}
        sections={sections}
        defaultSectionId={activeSectionId}
        onSuccess={(saved) => handleSuccess("tasks", saved?.id)}
      />

      <HabitModal
        isOpen={activeModal === "habit"}
        onClose={() => setActiveModal(null)}
        sections={sections}
        defaultSectionId={activeSectionId}
        onSuccess={(saved) => handleSuccess("habits", saved?.id)}
      />

      <GoalFormModal
        isOpen={activeModal === "goal"}
        onClose={() => setActiveModal(null)}
        sections={sections}
        defaultSectionId={activeSectionId}
        onSuccess={(saved) => handleSuccess("goals", saved?.id)}
      />

      <SectionModal
        isOpen={activeModal === "section"}
        onClose={() => setActiveModal(null)}
        onSuccess={(saved) => handleSuccess("sections", saved?.id)}
      />

      <ActivityModal
        isOpen={activeModal === "activity"}
        onClose={() => setActiveModal(null)}
        sections={sections}
        defaultSectionId={activeSectionId}
        onSuccess={(saved) => handleSuccess("activities", saved?.id)}
      />
    </>
  );
}
