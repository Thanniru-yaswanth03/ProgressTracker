import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { activityService } from "@/server/services/activity.service";
import { sectionService } from "@/server/services/section.service";
import { ActivityTimeline } from "@/components/features/activities/ActivityTimeline";

export const metadata = {
  title: "Activity — ProgressTracker",
  description: "Track focus sessions, log deep work, and celebrate automated accomplishments.",
};

export default async function ActivitiesPage() {
  const user = await requireUser();
  const [activities, sections] = await Promise.all([
    activityService.getActivities(user.id),
    sectionService.getSections(user.id),
  ]);

  return (
    <div className="animate-enter-fade">
      <ActivityTimeline initialActivities={activities} sections={sections} />
    </div>
  );
}
