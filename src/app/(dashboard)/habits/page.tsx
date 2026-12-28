import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { habitService } from "@/server/services/habit.service";
import { sectionService } from "@/server/services/section.service";
import { HabitList } from "@/components/features/habits/HabitList";

export const metadata = {
  title: "Habits — ProgressTracker",
  description: "Build lasting routines, track daily streaks, and maintain consistency.",
};

export default async function HabitsPage() {
  const user = await requireUser();
  const [activeHabits, archivedHabits, sections] = await Promise.all([
    habitService.getHabits(user.id, { archived: false }),
    habitService.getHabits(user.id, { archived: true }),
    sectionService.getSections(user.id),
  ]);

  const allHabits = [...activeHabits, ...archivedHabits];

  return (
    <div className="animate-enter-fade">
      <HabitList initialHabits={allHabits} sections={sections} />
    </div>
  );
}
