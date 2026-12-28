"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GoalDTO, SectionDTO } from "@/types";
import { Target, Plus, Pencil } from "lucide-react";
import { QuickProgressModal } from "@/components/features/goals/QuickProgressModal";
import { GoalFormModal } from "@/components/features/goals/GoalFormModal";

export interface DashboardHeroProps {
  goal: GoalDTO | null;
  sections: SectionDTO[];
}

export function DashboardHero({ goal, sections }: DashboardHeroProps) {
  const router = useRouter();
  const [progressOpen, setProgressOpen] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);

  const handleSuccess = () => {
    router.refresh();
  };

  if (!goal) {
    return (
      <>
        <section
          aria-label="Pinned goal"
          className="pt-hero h-full flex flex-col items-start justify-center px-[30px] py-[25px] min-h-[168px] max-[1240px]:p-[22px] max-[1030px]:p-4 max-[760px]:px-[17px] max-[760px]:py-4 max-[360px]:p-3.5"
        >
          <div className="flex items-center gap-[7px] text-[12px] uppercase tracking-[0.09em] font-bold text-[#974022] max-[760px]:tracking-[0.055em]">
            <Target className="w-4 h-4 stroke-[2]" />
            <span>Pinned goal</span>
          </div>

          <h2 className="font-bold tracking-[-0.052em] leading-[1.2] text-[#1c2926] mt-2.5 mb-2 text-[clamp(23px,2vw,31px)] max-[1240px]:text-[23px] max-[1030px]:text-[20px] max-[760px]:text-[21px] max-[360px]:text-[18px]">
            Set your first goal
          </h2>

          <p className="text-[14px] text-[#4e4d41] max-w-[340px] max-[760px]:text-[13px]">
            Pin a measurable target here to track your daily momentum.
          </p>

          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="mt-[17px] inline-flex items-center gap-2 rounded-[9px] bg-[#1c302c] hover:bg-[#2b5447] text-white font-semibold text-[14px] px-[15px] min-h-[36px] max-[760px]:min-h-[40px] max-[760px]:text-[13px] max-[760px]:rounded-[10px] active:scale-[0.97] transition-all cursor-pointer"
          >
            <Plus className="w-[17px] h-[17px]" />
            <span>Create goal</span>
          </button>
        </section>

        <GoalFormModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          sections={sections}
          initialGoal={null}
          onSuccess={handleSuccess}
        />
      </>
    );
  }

  const pct = Math.max(0, Math.min(100, Math.round(goal.progressPercentage)));

  return (
    <>
      <section
        aria-label={`Pinned goal: ${goal.title}`}
        className="pt-hero h-full flex flex-col items-start justify-center px-[30px] py-[25px] min-h-[168px] max-[1240px]:p-[22px] max-[1030px]:p-4 max-[760px]:px-[17px] max-[760px]:py-4 max-[360px]:p-3.5"
      >
        <div className="flex items-center gap-[7px] text-[12px] uppercase tracking-[0.09em] font-bold text-[#974022] max-[760px]:tracking-[0.055em]">
          <Target className="w-4 h-4 stroke-[2]" />
          <span>Pinned goal</span>
        </div>

        <h2 className="font-bold tracking-[-0.052em] leading-[1.2] text-[#1c2926] mt-2.5 mb-3 text-[clamp(23px,2vw,31px)] max-[1240px]:text-[23px] max-[1030px]:text-[20px] max-[760px]:text-[21px] max-[760px]:max-w-[90%] max-[360px]:text-[18px]">
          {goal.title}
        </h2>

        <div className="flex items-center gap-2 text-[14px] text-[#4e4d41] mb-[9px] max-[760px]:text-[13px] max-[760px]:gap-[5px] max-[760px]:mb-2 max-[380px]:text-[12px]">
          <b className="text-[#152921] font-bold tabular-nums">
            {goal.currentValue} / {goal.targetValue}
          </b>
          <span>{goal.unit}</span>
          <strong className="text-[13px] text-[#a63d14] ml-1.5 max-[760px]:ml-[3px] tabular-nums">
            {pct}%
          </strong>
        </div>

        <div className="h-[8px] max-[760px]:h-[6px] w-[48%] max-[1030px]:w-[55%] max-[760px]:w-[53%] rounded-[6px] overflow-hidden bg-[#523516]/15 max-[360px]:bg-[#523516]/25">
          <div
            className="h-full rounded-[6px] bg-[var(--primary-bright)] transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        <button
          type="button"
          onClick={() => setProgressOpen(true)}
          className="mt-[17px] max-[760px]:mt-3.5 inline-flex items-center gap-2 rounded-[9px] bg-[#1c302c] hover:bg-[#2b5447] text-white font-semibold text-[14px] px-[15px] min-h-[36px] max-[760px]:min-h-[40px] max-[760px]:text-[13px] max-[760px]:rounded-[10px] active:scale-[0.97] transition-all cursor-pointer"
        >
          <Plus className="w-[17px] h-[17px]" />
          <span>Log progress</span>
        </button>

        <button
          type="button"
          onClick={() => setEditOpen(true)}
          aria-label="Edit goal"
          title="Edit goal"
          className="absolute bottom-[19px] right-5 max-[760px]:bottom-2.5 max-[760px]:right-[11px] w-9 h-9 rounded-[10px] bg-[#fff7ea]/90 hover:bg-[#fff7ea] text-[#463525] inline-flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer"
        >
          <Pencil className="w-4 h-4" />
        </button>
      </section>

      <QuickProgressModal
        isOpen={progressOpen}
        onClose={() => setProgressOpen(false)}
        goal={goal}
        onSuccess={handleSuccess}
      />

      <GoalFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        sections={sections}
        initialGoal={goal}
        onSuccess={handleSuccess}
      />
    </>
  );
}
