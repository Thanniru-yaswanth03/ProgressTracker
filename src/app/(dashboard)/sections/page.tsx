import * as React from "react";
import { requireUser } from "@/server/auth/session";
import { sectionService } from "@/server/services/section.service";
import { SectionList } from "@/components/features/sections/SectionList";

export const metadata = {
  title: "Sections — ProgressTracker",
  description: "Organize your life domains, tasks, and habits with custom sections.",
};

export default async function SectionsPage() {
  const user = await requireUser();
  const sections = await sectionService.getSections(user.id);

  return (
    <div className="animate-enter-fade">
      <SectionList initialSections={sections} />
    </div>
  );
}
