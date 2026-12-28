"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SectionDTO } from "@/types";
import { SectionModal } from "./SectionModal";
import { DeleteSectionDialog } from "./DeleteSectionDialog";
import { SectionEmptyState } from "./SectionEmptyState";
import { PageHeader } from "@/components/navigation/PageHeader";
import { FeatureGuideModal } from "@/components/ui/FeatureGuideModal";
import { ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";

export interface SectionListProps {
  initialSections: SectionDTO[];
}

export function SectionList({ initialSections }: SectionListProps) {
  const router = useRouter();
  const [sections, setSections] = React.useState<SectionDTO[]>(initialSections);
  const [searchQuery, setSearchQuery] = React.useState("");

  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [editingSection, setEditingSection] = React.useState<SectionDTO | null>(null);
  const [deletingSection, setDeletingSection] = React.useState<SectionDTO | null>(null);

  React.useEffect(() => {
    setSections(initialSections);
  }, [initialSections]);

  const filteredSections = React.useMemo(() => {
    if (!searchQuery.trim()) return sections;
    const query = searchQuery.toLowerCase().trim();
    return sections.filter(
      (s) =>
        s.name.toLowerCase().includes(query) ||
        (s.description && s.description.toLowerCase().includes(query))
    );
  }, [sections, searchQuery]);

  const handleMutationSuccess = () => {
    router.refresh();
  };

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      <PageHeader
        title="Sections"
        subtitle="Group tasks, habits, goals, and activity by focus area"
        primaryLabel="New section"
        onPrimary={() => setIsCreateOpen(true)}
        secondaryActions={
          <div className="hidden min-[761px]:block">
            <FeatureGuideModal
              featureName="Sections"
              title="How Sections Work"
              subtitle="Organize your workspace into clear domains."
              steps={[
                {
                  title: "Create Focus Areas",
                  description: "Group work into buckets like LeetCode, Development, or Personal.",
                  example: "LeetCode · Development · Personal",
                },
                {
                  title: "Color Coding",
                  description: "Each section color appears as a dot in Quick Access and as subtle tags on tasks.",
                },
                {
                  title: "Dedicated Detail View",
                  description: "Click any section to view its tasks, habits, and activity together.",
                },
                {
                  title: "Safe Deletion",
                  description: "Deleting a section preserves your existing tasks and habits per your backend rules.",
                },
              ]}
            />
          </div>
        }
      />

      {/* Clean Divided Panel */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="flex items-center gap-[9px] text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] max-[760px]:text-[17px]">
            <span>Your sections</span>
            <span className="text-[13px] font-normal text-[var(--muted-foreground)] bg-[var(--surface-sub)] rounded-[8px] px-[7px] py-[3px] tabular-nums">
              {sections.length}
            </span>
          </h2>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)] pointer-events-none" />
              <input
                type="search"
                aria-label="Search sections"
                placeholder="Search sections…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-[9px] bg-[var(--input)] border border-[var(--border)] pl-9 pr-3 min-h-[38px] text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ring)]"
              />
            </div>

            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              aria-label="New section"
              title="New section"
              className="w-9 h-[38px] rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] grid place-items-center transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-[19px] h-[19px]" />
            </button>
          </div>
        </div>

        {sections.length === 0 ? (
          <div className="border-t border-[var(--border)] pt-2">
            <SectionEmptyState onCreate={() => setIsCreateOpen(true)} />
          </div>
        ) : filteredSections.length === 0 ? (
          <p className="py-8 border-t border-[var(--border)] text-center text-[15px] text-[var(--muted-foreground)]">
            No sections match &ldquo;{searchQuery}&rdquo;
          </p>
        ) : (
          <div>
            {filteredSections.map((section) => (
              <div
                key={section.id}
                className="flex items-center gap-3.5 py-3.5 border-t border-[var(--border)] group"
              >
                <i
                  className="inline-block w-[12px] h-[12px] rounded-[4px] shrink-0"
                  style={{ backgroundColor: section.color || "#e78525" }}
                  aria-hidden="true"
                />

                <Link
                  href={`/sections/${section.id}`}
                  className="flex-1 min-w-0 py-0.5 hover:text-[var(--primary-text)] transition-colors"
                >
                  <span className="block text-[15px] font-semibold text-[var(--foreground)] group-hover:text-[var(--primary-text)] truncate">
                    {section.name}
                  </span>
                  {section.description && (
                    <small className="block text-[12px] text-[var(--muted-foreground)] truncate mt-0.5">
                      {section.description}
                    </small>
                  )}
                </Link>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingSection(section)}
                    aria-label={`Edit ${section.name}`}
                    title={`Edit ${section.name}`}
                    className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingSection(section)}
                    aria-label={`Delete ${section.name}`}
                    title={`Delete ${section.name}`}
                    className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <Link
                    href={`/sections/${section.id}`}
                    aria-label={`Open ${section.name}`}
                    className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <SectionModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(savedSection) => {
          setIsCreateOpen(false);
          setSections((prev) => [savedSection, ...prev.filter((s) => s.id !== savedSection.id)]);
          handleMutationSuccess();
        }}
      />

      <SectionModal
        isOpen={!!editingSection}
        onClose={() => setEditingSection(null)}
        section={editingSection}
        onSuccess={(savedSection) => {
          setEditingSection(null);
          setSections((prev) => prev.map((s) => (s.id === savedSection.id ? savedSection : s)));
          handleMutationSuccess();
        }}
      />

      <DeleteSectionDialog
        isOpen={!!deletingSection}
        section={deletingSection}
        onClose={() => setDeletingSection(null)}
        onSuccess={(deletedSectionId) => {
          const idToRemove = deletedSectionId || deletingSection?.id;
          if (idToRemove) {
            setSections((prev) => prev.filter((s) => s.id !== idToRemove));
          }
          setDeletingSection(null);
          handleMutationSuccess();
        }}
      />
    </div>
  );
}
