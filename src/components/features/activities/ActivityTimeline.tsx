"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ActivityDTO, SectionDTO } from "@/types";
import { ActivityModal } from "./ActivityModal";
import { DeleteActivityDialog } from "./DeleteActivityDialog";
import { ActivityEmptyState } from "./ActivityEmptyState";
import { PageHeader } from "@/components/navigation/PageHeader";
import { FeatureGuideModal } from "@/components/ui/FeatureGuideModal";
import { LocalTime, useIsHydrated, useTodayFormatted } from "@/components/ui/ClientTime";
import { broadcastDataChange, useCrossTabSync } from "@/lib/crossTabSync";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { cn } from "@/lib/utils";
import {
  CircleCheck,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Timer,
  Trash2,
} from "lucide-react";

export interface ActivityTimelineProps {
  initialActivities: ActivityDTO[];
  sections: SectionDTO[];
  defaultSectionId?: string | null;
  hideStats?: boolean;
}

function formatMinutes(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

export function ActivityTimeline({
  initialActivities,
  sections,
  defaultSectionId,
  hideStats = false,
}: ActivityTimelineProps) {
  const router = useRouter();
  const [activities, setActivities] = React.useState<ActivityDTO[]>(initialActivities);

  const [sectionFilter, setSectionFilter] = React.useState<string>(defaultSectionId || "all");
  const [tagFilter, setTagFilter] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  const [isLogOpen, setIsLogOpen] = React.useState(false);
  const [editingActivity, setEditingActivity] = React.useState<ActivityDTO | null>(null);
  const [deletingActivity, setDeletingActivity] = React.useState<ActivityDTO | null>(null);

  React.useEffect(() => {
    setActivities(initialActivities);
  }, [initialActivities]);

  // PT-06: Cross-tab sync + focus revalidation
  useCrossTabSync(["activities", "tasks", "habits", "sections"], () => {
    router.refresh();
  });

  // PT-05: Deep-link highlight for Activity search results
  const highlightedId = useHighlightTarget({
    entityLabel: "activity",
    hasRecord: (id) => activities.some((a) => a.id === id),
    onReveal: () => {
      if (!defaultSectionId) setSectionFilter("all");
      setTagFilter("all");
      setSearchQuery("");
    },
  });

  const allTags = React.useMemo(() => {
    const tags = new Set<string>();
    activities.forEach((a) => a.tags?.forEach((t) => tags.add(t)));
    return Array.from(tags).sort();
  }, [activities]);

  const filteredActivities = React.useMemo(() => {
    return activities.filter((act) => {
      if (sectionFilter !== "all") {
        if (sectionFilter === "none" && act.sectionId) return false;
        if (sectionFilter !== "none" && act.sectionId !== sectionFilter) return false;
      }

      if (tagFilter !== "all" && !act.tags?.includes(tagFilter)) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchTitle = act.title.toLowerCase().includes(query);
        const matchDesc = act.description?.toLowerCase().includes(query);
        const matchSection = act.section?.name.toLowerCase().includes(query);
        const matchTag = act.tags?.some((t) => t.toLowerCase().includes(query));
        if (!matchTitle && !matchDesc && !matchSection && !matchTag) return false;
      }

      return true;
    });
  }, [activities, sectionFilter, tagFilter, searchQuery]);

  const hydrated = useIsHydrated();
  const totalMinutes = activities.reduce((n, a) => n + (a.duration || 0), 0);
  const todayKey = hydrated ? new Date().toLocaleDateString("sv-SE") : "";
  const todayMinutes = hydrated
    ? activities
        .filter((a) => new Date(a.occurredAt).toLocaleDateString("sv-SE") === todayKey)
        .reduce((n, a) => n + (a.duration || 0), 0)
    : 0;

  const groupedActivities = React.useMemo(() => {
    const groups: { label: string; date: string; items: ActivityDTO[]; totalMins: number }[] = [];
    const map = new Map<string, ActivityDTO[]>();
    const todayStr = hydrated ? new Date().toDateString() : "";
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = hydrated ? yesterday.toDateString() : "";

    filteredActivities.forEach((act) => {
      const dateKey = hydrated
        ? new Date(act.occurredAt).toLocaleDateString("sv-SE")
        : act.occurredAt.slice(0, 10);
      if (!map.has(dateKey)) map.set(dateKey, []);
      map.get(dateKey)!.push(act);
    });

    Array.from(map.keys())
      .sort((a, b) => b.localeCompare(a))
      .forEach((key) => {
        const items = map.get(key)!;
        const [y, m, d] = key.split("-").map(Number);
        const dateObj = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
        let label = dateObj.toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });
        if (hydrated) {
          const localDateObj = new Date(`${key}T12:00:00`);
          if (localDateObj.toDateString() === todayStr) label = "Today";
          else if (localDateObj.toDateString() === yesterdayStr) label = "Yesterday";
        }
        groups.push({
          label,
          date: key,
          items,
          totalMins: items.reduce((s, a) => s + (a.duration || 0), 0),
        });
      });

    return groups;
  }, [filteredActivities, hydrated]);

  const todayFormatted = useTodayFormatted();

  const handleMutationSuccess = () => router.refresh();
  // PT-12: Inside a section detail page, defaultSectionId is the page scope, not a filter
  const isFiltered =
    (!defaultSectionId && sectionFilter !== "all") ||
    tagFilter !== "all" ||
    searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    if (!defaultSectionId) setSectionFilter("all");
    setTagFilter("all");
    setSearchQuery("");
  };

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      {!hideStats && !defaultSectionId && (
        <PageHeader
          title="Activity"
          subtitle={todayFormatted}
          primaryLabel="Log time"
          onPrimary={() => setIsLogOpen(true)}
          secondaryActions={
            <div className="hidden min-[761px]:block">
              <FeatureGuideModal
                featureName="Activities"
                title="How Activity Logging Works"
                subtitle="Track focus sessions and see automatic logs from tasks and habits."
                steps={[
                  {
                    title: "Manual Focus Logs",
                    description: "Record deep work blocks, reading, or workouts with duration in minutes.",
                    example: "Focus session · 45m · #focus",
                  },
                  {
                    title: "Automatic Sync",
                    description: "Completed tasks and checked habits appear here automatically without duplicate entries.",
                  },
                  {
                    title: "Tags & Sections",
                    description: "Organize logs by section or tag to filter your timeline and power analytics.",
                  },
                ]}
                tip="Editing the timeline does not alter task or habit checkmarks."
              />
            </div>
          }
        />
      )}

      {/* Slim 3-Column Summary Strip */}
      {!hideStats && (
        <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <NotebookPen className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Entries</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {activities.length}
            </b>
          </div>

          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <Timer className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Logged today</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {formatMinutes(todayMinutes)}
            </b>
          </div>

          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <CircleCheck className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Total logged</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {formatMinutes(totalMinutes)}
            </b>
          </div>
        </div>
      )}

      {/* Main Activity Log Panel */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] max-[760px]:text-[17px]">
              Activity log
            </h2>
            <p className="text-[13px] text-[var(--muted-foreground)] mt-0.5 tabular-nums">
              {filteredActivities.length} {filteredActivities.length === 1 ? "entry" : "entries"} &middot;{" "}
              {formatMinutes(filteredActivities.reduce((n, a) => n + (a.duration || 0), 0))}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-[160px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)] pointer-events-none" />
              <input
                type="search"
                aria-label="Search activities"
                placeholder="Search or filter…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-[9px] bg-[var(--input)] border border-[var(--border)] pl-9 pr-3 min-h-[38px] text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ring)]"
              />
            </div>

            {!defaultSectionId && sections.length > 0 && (
              <select
                aria-label="Filter by section"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="rounded-[9px] bg-[var(--input)] border border-[var(--border)] px-3 min-h-[38px] text-[14px] text-[var(--foreground)] focus:outline-none focus:border-[var(--ring)] cursor-pointer"
              >
                <option value="all">All sections</option>
                <option value="none">Unassigned</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {allTags.length > 0 && (
              <select
                aria-label="Filter by tag"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="rounded-[9px] bg-[var(--input)] border border-[var(--border)] px-3 min-h-[38px] text-[14px] text-[var(--foreground)] focus:outline-none focus:border-[var(--ring)] cursor-pointer"
              >
                <option value="all">All tags</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
              </select>
            )}

            {(hideStats || defaultSectionId) && (
              <button
                type="button"
                onClick={() => setIsLogOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-sub)] text-[var(--foreground)] font-semibold text-[13px] px-3 min-h-[38px] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Log time</span>
              </button>
            )}
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <div className="border-t border-[var(--border)] pt-2">
            <ActivityEmptyState
              filtered={isFiltered}
              onLog={() => setIsLogOpen(true)}
              onClearFilters={handleClearFilters}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {groupedActivities.map((group) => (
              <div key={group.date}>
                <div className="flex items-center justify-between gap-2 pb-1.5 pt-1 text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
                  <span>{group.label}</span>
                  {group.totalMins > 0 && (
                    <span className="tabular-nums font-medium">{formatMinutes(group.totalMins)}</span>
                  )}
                </div>

                <div>
                  {group.items.map((act) => {
                    const hasDuration = typeof act.duration === "number" && act.duration > 0;

                    return (
                      <div
                        key={act.id}
                        data-record-id={act.id}
                        tabIndex={-1}
                        className={cn(
                          "flex items-center gap-3.5 max-[760px]:gap-2 py-3.5 border-t border-[var(--border)] rounded-[10px] transition-all duration-300 focus:outline-none",
                          highlightedId === act.id &&
                            "ring-2 ring-[var(--ring)] bg-[var(--primary-soft)]/50 px-2 -mx-2"
                        )}
                      >
                        {hasDuration ? (
                          <Timer className="w-[19px] h-[19px] text-[var(--secondary)] shrink-0" />
                        ) : (
                          <CircleCheck className="w-[19px] h-[19px] text-[var(--secondary)] shrink-0" />
                        )}

                        <div className="flex-1 min-w-0">
                          <span className="block text-[15px] max-[760px]:text-[14px] text-[var(--foreground)] break-words">
                            {act.title}
                          </span>
                          <small className="block text-[12px] text-[var(--muted-foreground)] mt-0.5 break-words">
                            <LocalTime iso={act.occurredAt} />
                            {act.section ? ` · ${act.section.name}` : ""}
                            {act.tags?.length ? ` · ${act.tags.map((t) => `#${t}`).join(" ")}` : ""}
                          </small>
                        </div>

                        {hasDuration && (
                          <small className="text-[14px] font-semibold text-[var(--foreground)] tabular-nums whitespace-nowrap shrink-0">
                            {formatMinutes(act.duration!)}
                          </small>
                        )}

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingActivity(act)}
                            aria-label={`Edit ${act.title}`}
                            title={`Edit ${act.title}`}
                            className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingActivity(act)}
                            aria-label={`Delete ${act.title}`}
                            title={`Delete ${act.title}`}
                            className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ActivityModal
        isOpen={isLogOpen}
        onClose={() => setIsLogOpen(false)}
        sections={sections}
        defaultSectionId={defaultSectionId}
        onSuccess={(savedActivity) => {
          setIsLogOpen(false);
          setActivities((prev) => [
            savedActivity,
            ...prev.filter((a) => a.id !== savedActivity.id),
          ]);
          broadcastDataChange("activities", "create", savedActivity.id);
          handleMutationSuccess();
        }}
      />

      <ActivityModal
        isOpen={!!editingActivity}
        onClose={() => setEditingActivity(null)}
        activity={editingActivity}
        sections={sections}
        onSuccess={(savedActivity) => {
          setEditingActivity(null);
          setActivities((prev) =>
            prev.map((a) => (a.id === savedActivity.id ? savedActivity : a))
          );
          broadcastDataChange("activities", "edit", savedActivity.id);
          handleMutationSuccess();
        }}
      />

      <DeleteActivityDialog
        isOpen={!!deletingActivity}
        activity={deletingActivity}
        onClose={() => setDeletingActivity(null)}
        onSuccess={(deletedActivityId) => {
          const idToRemove = deletedActivityId || deletingActivity?.id;
          if (idToRemove) {
            setActivities((prev) => prev.filter((a) => a.id !== idToRemove));
          }
          setDeletingActivity(null);
          broadcastDataChange("activities", "delete", idToRemove);
          handleMutationSuccess();
        }}
      />
    </div>
  );
}
