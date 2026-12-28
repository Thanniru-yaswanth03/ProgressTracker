import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { analyticsService } from "@/server/services/analytics.service";
import { AnalyticsView } from "@/components/features/analytics/AnalyticsView";

export const metadata = {
  title: "Analytics — ProgressTracker",
  description: "Explore real-time productivity analytics, velocity trends, completion rates, and streak records.",
};

export default async function AnalyticsPage() {
  const user = await requireUser();
  const analytics = await analyticsService.getAnalytics(user.id);

  return (
    <div className="animate-enter-fade">
      <AnalyticsView analytics={analytics} />
    </div>
  );
}
