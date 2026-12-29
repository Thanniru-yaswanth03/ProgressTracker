import {
  authenticateExtensionRequest,
  extensionJsonResponse,
  extensionOptionsResponse,
} from "@/server/auth/extensionAuth";
import { dashboardService } from "@/server/services/dashboard.service";
import { sectionService } from "@/server/services/section.service";
import { focusTimerService } from "@/server/services/focusTimer.service";
import { getDayOfWeek } from "@/server/services/streak.service";

export function OPTIONS(req: Request) {
  return extensionOptionsResponse(req);
}

/**
 * Returns the exact same Today tasks, active habits, streaks, sections, and daily progress
 * calculations used by the ProgressTracker web dashboard.
 */
export async function GET(req: Request) {
  const auth = await authenticateExtensionRequest(req);
  if (!auth.ok) {
    return extensionJsonResponse(
      req,
      { error: auth.error, code: auth.code },
      { status: auth.status }
    );
  }

  try {
    const [dashboard, sections, timerSnapshot] = await Promise.all([
      dashboardService.getDashboardData(auth.user.id),
      sectionService.getSections(auth.user.id),
      focusTimerService.getTimer(auth.user.id),
    ]);

    const todayDow = getDayOfWeek(dashboard.todayDate);
    const habits = dashboard.activeHabits.map((h) => ({
      ...h,
      isScheduledToday:
        h.frequency === "daily" || h.targetDays.includes(todayDow),
    }));

    return extensionJsonResponse(req, {
      data: {
        todayDate: dashboard.todayDate,
        dailyCompletionRate: dashboard.dailyCompletionRate,
        todayTasksTotal: dashboard.todayTasksTotal,
        todayTasksCompleted: dashboard.todayTasksCompleted,
        todayHabitsTotal: dashboard.todayHabitsTotal,
        todayHabitsCompleted: dashboard.todayHabitsCompleted,
        todayActivitiesMinutes: dashboard.todayActivitiesMinutes,
        tasks: dashboard.todayTasks,
        habits,
        sections,
        focusTimer: timerSnapshot.timer,
        serverNow: timerSnapshot.serverNow,
        syncedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("GET /api/extension/today error:", err);
    return extensionJsonResponse(
      req,
      { error: "Temporarily unable to load today's data.", code: "service_unavailable" },
      { status: 503 }
    );
  }
}
