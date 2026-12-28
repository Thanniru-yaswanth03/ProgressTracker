import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { dashboardService } from "@/server/services/dashboard.service";
import { sectionService } from "@/server/services/section.service";
import { AppNavigation } from "@/components/navigation/AppNavigation";
import { AiAssistantTrigger } from "@/components/features/ai/AiAssistantTrigger";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const [counts, sections] = await Promise.all([
    dashboardService.getNavigationCounts(user.id),
    sectionService.getSections(user.id),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--foreground)] transition-colors duration-150">
      {/* Sidebar & Mobile Bottom Navigation Shell */}
      <AppNavigation user={user} counts={counts} sections={sections} />

      {/* Main Content Area offset by fixed rail */}
      <div className="flex flex-col flex-1 min-h-screen min-[761px]:ml-[var(--pt-rail)] transition-[margin] duration-150">
        <main className="flex-1 w-full px-[clamp(24px,3.8vw,68px)] pt-8 pb-[50px] max-[1030px]:px-5 max-[1030px]:pt-[26px] max-[760px]:px-[14px] max-[760px]:pt-[calc(16px+env(safe-area-inset-top))] max-[760px]:pb-[calc(105px+env(safe-area-inset-bottom))]">
          <div className="max-w-[1250px] mx-auto w-full">{children}</div>
        </main>

        {/* Global AI Assistant Drawer & Ctrl+J shortcut listener */}
        <AiAssistantTrigger />
      </div>
    </div>
  );
}
