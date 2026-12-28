import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { taskService } from "@/server/services/task.service";
import { sectionService } from "@/server/services/section.service";
import { TaskList } from "@/components/features/tasks/TaskList";

export const metadata = {
  title: "Tasks — ProgressTracker",
  description: "Manage, prioritize, and track your daily tasks and action items.",
};

export default async function TasksPage() {
  const user = await requireUser();
  const [tasks, sections] = await Promise.all([
    taskService.getTasks(user.id),
    sectionService.getSections(user.id),
  ]);

  return (
    <div className="animate-enter-fade">
      <TaskList initialTasks={tasks} sections={sections} />
    </div>
  );
}
