import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { historyService } from "@/server/services/history.service";
import { HistoryView } from "@/components/features/history/HistoryView";
import { formatDateKey } from "@/server/services/streak.service";

export const metadata = {
  title: "History — ProgressTracker",
  description: "Explore your chronological productivity timeline, calendar, and focus history.",
};

export default async function HistoryPage() {
  const user = await requireUser();

  const todayStr = formatDateKey(new Date());
  const currentMonthStr = todayStr.slice(0, 7);

  const [monthData, dayHistory] = await Promise.all([
    historyService.getMonthHistory(user.id, currentMonthStr),
    historyService.getDayHistory(user.id, todayStr),
  ]);

  return (
    <div className="animate-enter-fade">
      <HistoryView
        initialMonthData={monthData}
        initialDayHistory={dayHistory}
      />
    </div>
  );
}
