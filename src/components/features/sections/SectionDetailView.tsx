"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActivityDTO, HabitDTO, SectionDTO, TaskDTO } from "@/types";
import { SectionModal } from "./SectionModal";
import { DeleteSectionDialog } from "./DeleteSectionDialog";
import { TaskList } from "@/components/features/tasks/TaskList";
import { HabitList } from "@/components/features/habits/HabitList";
import { ActivityTimeline } from "@/components/features/activities/ActivityTimeline";
import { PageHeader } from "@/components/navigation/PageHeader";
import {
  ArrowLeft,
  NotebookPen,
  Pencil,
  Repeat2,
  SquareCheckBig,
  Trash2,
} from "lucide-react";

export interface SectionDetailViewProps {
  section: SectionDTO;
  tasks?: TaskDTO[];
  habits?: HabitDTO[];
  activities?: ActivityDTO[];
  allSections?: SectionDTO[];
}

export function SectionDetailView({
  section: initialSection,
  tasks = [],
  habits = [],
  activities = [],
  allSections = [],
}: SectionDetailViewProps) {
  const router = useRouter();
  const [section, setSection] = React.useState<SectionDTO>(initialSection);
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false);

  React.useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const handleEditSuccess = (updated: SectionDTO) => {
    setSection(updated);
    router.refresh();
  };

  const handleDeleteSuccess = () => {
    router.push("/sections");
    router.refresh();
  };

  const openTasks = tasks.filter((t) => t.status === "pending").length;
  const activeHabits = habits.filter((h) => !h.archived).length;

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5 animate-enter-fade">
      {/* Back breadcrumb */}
      <Link
        href="/sections"
        className="inline-flex items-center gap-1.5 text-[14px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>All sections</span>
      </Link>

      <PageHeader
        title={section.name}
        subtitle={section.description || "Tasks, habits, and activity in this section"}
        showSearch={false}
        leading={
          <i
            className="inline-block w-[14px] h-[14px] rounded-[5px] shrink-0"
            style={{ backgroundColor: section.color || "#e78525" }}
            aria-hidden="true"
          />
        }
        secondaryActions={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              aria-label="Edit section"
              title="Edit section"
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-sub)] text-[14px] font-medium text-[var(--foreground)] transition-colors cursor-pointer"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDeleteOpen(true)}
              aria-label="Delete section"
              title="Delete section"
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] hover:opacity-90 text-[14px] font-semibold transition-opacity cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        }
      />

      {/* Slim 3-Column Summary Strip */}
      <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <SquareCheckBig className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Open tasks</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {openTasks}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <Repeat2 className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Habits</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {activeHabits}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <NotebookPen className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Entries</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {activities.length}
          </b>
        </div>
      </div>

      {/* Tasks scoped to this section */}
      <TaskList
        initialTasks={tasks}
        sections={allSections.length > 0 ? allSections : [section]}
        defaultSectionId={section.id}
        hideStats
      />

      {/* Habits scoped to this section */}
      <HabitList
        initialHabits={habits}
        sections={allSections.length > 0 ? allSections : [section]}
        defaultSectionId={section.id}
        hideStats
      />

      {/* Activities scoped to this section */}
      <ActivityTimeline
        initialActivities={activities}
        sections={allSections.length > 0 ? allSections : [section]}
        defaultSectionId={section.id}
        hideStats
      />

      <SectionModal
        isOpen={isEditOpen}
        section={section}
        onClose={() => setIsEditOpen(false)}
        onSuccess={handleEditSuccess}
      />

      <DeleteSectionDialog
        isOpen={isDeleteOpen}
        section={section}
        onClose={() => setIsDeleteOpen(false)}
        onSuccess={handleDeleteSuccess}
      />
    </div>
  );
}
