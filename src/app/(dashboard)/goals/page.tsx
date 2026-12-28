import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { goalService } from "@/server/services/goal.service";
import { sectionService } from "@/server/services/section.service";
import { GoalsView } from "@/components/features/goals/GoalsView";

export const metadata = {
  title: "Goals — ProgressTracker",
  description: "Set measurable targets, track progress milestones, and celebrate achievements.",
};

export default async function GoalsPage() {
  const user = await requireUser();
  const [goals, sections] = await Promise.all([
    goalService.getGoals(user.id),
    sectionService.getSections(user.id),
  ]);

  return (
    <div className="animate-enter-fade">
      <GoalsView initialGoals={goals} sections={sections} />
    </div>
  );
}
