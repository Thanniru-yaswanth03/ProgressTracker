"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { HabitDTO, SectionDTO } from "@/types";
import { HabitModal } from "./HabitModal";
import { DeleteHabitDialog } from "./DeleteHabitDialog";
import { HabitEmptyState } from "./HabitEmptyState";
import { PageHeader } from "@/components/navigation/PageHeader";
import { FeatureGuideModal } from "@/components/ui/FeatureGuideModal";
import { useTodayFormatted } from "@/components/ui/ClientTime";
import { broadcastDataChange, useCrossTabSync } from "@/lib/crossTabSync";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { toggleHabitLogAction, archiveHabitAction } from "@/server/actions/habit.actions";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Archive,
  ArchiveRestore,
  Check,
  Flame,
  Pencil,
  Plus,
  Repeat2,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface HabitListProps {
  initialHabits: HabitDTO[];
  sections: SectionDTO[];
  defaultSectionId?: string | null;
  hideStats?: boolean;
}

function daysText(n: number): string {
  return n === 1 ? "1 day" : `${n} days`;
}

export function HabitList({
  initialHabits,
  sections,
  defaultSectionId,
  hideStats = false,
}: HabitListProps) {
  const router = useRouter();
  const toast = useToast();
  const [habits, setHabits] = React.useState<HabitDTO[]>(initialHabits);

  // Filters
  const [tab, setTab] = React.useState<"active" | "archived">("active");
  const [sectionFilter, setSectionFilter] = React.useState<string>(defaultSectionId || "all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Async flags
  const [togglingKey, setTogglingKey] = React.useState<string | null>(null);
  const [archivingId, setArchivingId] = React.useState<string | null>(null);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [editingHabit, setEditingHabit] = React.useState<HabitDTO | null>(null);
  const [deletingHabit, setDeletingHabit] = React.useState<HabitDTO | null>(null);

  React.useEffect(() => {
    setHabits(initialHabits);
  }, [initialHabits]);

  // PT-06: Cross-tab sync + focus revalidation
  useCrossTabSync(["habits", "sections"], () => {
    router.refresh();
  });

  // PT-05: Deep-link highlight & auto-switch to archived tab when needed
  const highlightedId = useHighlightTarget({
    entityLabel: "habit",
    hasRecord: (id) => habits.some((h) => h.id === id),
    onReveal: (id, tabParam) => {
      const target = habits.find((h) => h.id === id);
      if (tabParam === "archived" || target?.archived) {
        setTab("archived");
      } else {
        setTab("active");
      }
      if (!defaultSectionId) setSectionFilter("all");
      setSearchQuery("");
    },
  });

  const activeHabits = habits.filter((h) => !h.archived);
  const archivedCount = habits.length - activeHabits.length;
  const todayDayOfWeek = new Date().getDay();
  const scheduledToday = activeHabits.filter(
    (h) => h.frequency === "daily" || h.targetDays.includes(todayDayOfWeek)
  );
  const checkedToday = scheduledToday.filter((h) => h.streak.isCompletedToday).length;
  const bestStreak = Math.max(0, ...activeHabits.map((h) => h.streak.currentStreak || 0));

  const filteredHabits = React.useMemo(() => {
    return habits.filter((h) => {
      if (tab === "active" && h.archived) return false;
      if (tab === "archived" && !h.archived) return false;

      if (sectionFilter !== "all") {
        if (sectionFilter === "none" && h.sectionId) return false;
        if (sectionFilter !== "none" && h.sectionId !== sectionFilter) return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchTitle = h.title.toLowerCase().includes(query);
        const matchDesc = h.description?.toLowerCase().includes(query);
        const matchSection = h.section?.name.toLowerCase().includes(query);
        if (!matchTitle && !matchDesc && !matchSection) return false;
      }

      return true;
    });
  }, [habits, tab, sectionFilter, searchQuery]);

  const headerDays = React.useMemo(() => {
    const sample = activeHabits[0]?.weekHistory;
    if (sample && sample.length === 7) return sample;
    const now = new Date();
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (6 - idx));
      return {
        date: d.toLocaleDateString("sv-SE"),
        dayLabel: d.toLocaleDateString("en-US", { weekday: "narrow" }),
        dayNumber: d.getDate(),
        isToday: idx === 6,
      };
    });
  }, [activeHabits]);

  const handleToggleDay = async (habit: HabitDTO, dateStr: string, isToday: boolean) => {
    const opKey = `${habit.id}:${dateStr}`;
    if (togglingKey === opKey || habit.archived) return;
    setTogglingKey(opKey);

    const targetDay = habit.weekHistory.find((d) => d.date === dateStr);
    const nextCompleted = !targetDay?.completed;

    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habit.id) return h;
        return {
          ...h,
          weekHistory: h.weekHistory.map((d) =>
            d.date === dateStr ? { ...d, completed: nextCompleted } : d
          ),
          streak: {
            ...h.streak,
            isCompletedToday: isToday ? nextCompleted : h.streak.isCompletedToday,
            currentStreak: isToday
              ? nextCompleted
                ? h.streak.currentStreak + 1
                : Math.max(0, h.streak.currentStreak - 1)
              : h.streak.currentStreak,
          },
        };
      })
    );

    try {
      const res = await toggleHabitLogAction(habit.id, dateStr);
      if (!res.success || !res.data) {
        setHabits((prev) => prev.map((h) => (h.id === habit.id ? habit : h)));
        toast.error("Failed to log habit", res.error || "Please try again.");
      } else {
        setHabits((prev) =>
          prev.map((h) => (h.id === habit.id ? res.data!.habit : h))
        );
        toast.success(
          res.data.completed ? `${habit.title} checked` : `${habit.title} unchecked`
        );
        broadcastDataChange("habits", "log", habit.id);
        router.refresh();
      }
    } catch {
      setHabits((prev) => prev.map((h) => (h.id === habit.id ? habit : h)));
      toast.error("Failed to log habit", "An unexpected error occurred.");
    } finally {
      setTogglingKey(null);
    }
  };

  const handleToggleArchive = async (habit: HabitDTO) => {
    if (archivingId) return;
    setArchivingId(habit.id);
    const willArchive = !habit.archived;
    try {
      const res = await archiveHabitAction(habit.id, willArchive);
      if (res.success && res.data) {
        setHabits((prev) => prev.map((h) => (h.id === habit.id ? res.data! : h)));
        toast.success(
          willArchive ? "Habit archived" : "Habit restored",
          `"${habit.title}"`
        );
        broadcastDataChange("habits", willArchive ? "archive" : "restore", habit.id);
        router.refresh();
      } else {
        toast.error("Failed to update habit", res.error || "Please try again.");
      }
    } catch {
      toast.error("Failed to update habit", "An unexpected error occurred.");
    } finally {
      setArchivingId(null);
    }
  };

  const handleMutationSuccess = () => {
    router.refresh();
  };

  const todayFormatted = useTodayFormatted();

  const activeMatrixHabits = tab === "active" ? filteredHabits : [];

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      {!defaultSectionId && (
        <PageHeader
          title="Habits"
          subtitle={todayFormatted}
          primaryLabel="Add habit"
          onPrimary={() => setIsCreateOpen(true)}
          secondaryActions={
            <div className="hidden min-[761px]:block">
              <FeatureGuideModal
                featureName="Habits"
                title="How Habits & Streaks Work"
                subtitle="Build lasting routines with deterministic streak calculation and weekly schedules."
                steps={[
                  {
                    title: "Choose Daily or Weekly",
                    description: "Daily habits track every day. Weekly habits let you pick target days (e.g. Mon/Wed/Fri).",
                    example: "Daily Meditation or Mon/Wed/Fri Gym Workout",
                  },
                  {
                    title: "Check In Daily",
                    description: "Click any day cell in the 7-day grid to log or uncheck your completion.",
                  },
                  {
                    title: "Consecutive Streak Progression",
                    description: "Streaks count consecutive scheduled days completed, respecting rest days.",
                  },
                  {
                    title: "Archive & Restore",
                    description: "Archive paused routines anytime without losing historical check-ins or best streak records.",
                  },
                ]}
                tip="Rest days are marked with a dash (–) and never break your streak."
              />
            </div>
          }
        />
      )}

      {/* Slim 3-Column Summary Strip */}
      {!hideStats && (
        <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <Repeat2 className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Active habits</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {activeHabits.length}
            </b>
          </div>

          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <Check className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Checked today</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {checkedToday}/{scheduledToday.length}
            </b>
          </div>

          <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
            <Flame className="w-5 h-5 text-[var(--primary-bright)] shrink-0 max-[760px]:hidden" />
            <span className="truncate">Best streak</span>
            <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
              {bestStreak}d
            </b>
          </div>
        </div>
      )}

      {/* 7-Day Matrix Panel (Active tab) */}
      {tab === "active" && activeMatrixHabits.length > 0 && (
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5">
          <div className="flex items-center justify-between gap-2 min-h-[36px]">
            <h2 className="flex items-center gap-[9px] text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] max-[760px]:text-[17px]">
              <span>Last 7 days</span>
              <span className="text-[13px] font-normal text-[var(--muted-foreground)] bg-[var(--surface-sub)] rounded-[8px] px-[7px] py-[3px] tabular-nums">
                {checkedToday}/{scheduledToday.length} today
              </span>
            </h2>

            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              aria-label="Add habit"
              title="Add habit"
              className="w-9 h-[34px] max-[760px]:w-[40px] max-[760px]:h-[38px] rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] grid place-items-center transition-colors cursor-pointer"
            >
              <Plus className="w-[19px] h-[19px]" />
            </button>
          </div>

          <div className="pt-week-grid mt-3 pt-[18px] border-t border-[var(--border)] max-[760px]:mt-2.5 max-[760px]:pt-2.5">
            <span className="text-[13px] max-[760px]:text-[12px] text-[var(--muted-foreground)]">
              Habit
            </span>
            {headerDays.map((day) => (
              <small
                key={day.date}
                className={cn(
                  "text-center text-[12px] leading-[1.4] mb-1.5",
                  day.isToday
                    ? "text-[var(--primary-text)] font-bold"
                    : "text-[var(--muted-foreground)]"
                )}
              >
                <span className="block">{day.dayLabel.slice(0, 1)}</span>
                <b
                  className={cn(
                    "block mt-1 text-[14px] tabular-nums",
                    day.isToday ? "text-[var(--primary-text)]" : "text-[var(--foreground)]"
                  )}
                >
                  {day.dayNumber}
                </b>
              </small>
            ))}

            {activeMatrixHabits.map((habit) => (
              <React.Fragment key={habit.id}>
                <button
                  type="button"
                  onClick={() => setEditingHabit(habit)}
                  className="flex items-center justify-start gap-2 text-left text-[14px] max-[360px]:text-[13px] font-semibold leading-[1.2] min-h-[54px] max-[760px]:min-h-[44px] break-words text-[var(--foreground)] hover:text-[var(--primary-text)] transition-colors cursor-pointer"
                >
                  <Repeat2 className="w-4 h-4 text-[var(--secondary)] shrink-0 max-[1030px]:hidden" />
                  <span className="truncate">{habit.title}</span>
                </button>

                {habit.weekHistory.map((day) => {
                  const isRest = !day.isTargetDay && !day.completed;
                  if (isRest) {
                    return (
                      <span
                        key={day.date}
                        title="Rest day"
                        className="text-center opacity-35 text-[var(--muted-foreground)] select-none"
                      >
                        &ndash;
                      </span>
                    );
                  }

                  const opKey = `${habit.id}:${day.date}`;
                  const busy = togglingKey === opKey;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleDay(habit, day.date, day.isToday)}
                      aria-label={`${day.completed ? "Uncheck" : "Check"} ${habit.title} · ${
                        day.isToday ? "Today" : day.date
                      }`}
                      className="w-full h-[48px] max-[760px]:h-[43px] grid place-items-center cursor-pointer disabled:opacity-60 group"
                    >
                      <span
                        className={cn(
                          "grid place-items-center w-[min(100%,35px)] max-[760px]:w-[min(100%,32px)] aspect-square rounded-[9px] max-[760px]:rounded-[7px] transition-all",
                          day.completed
                            ? "bg-[var(--success-fill)] text-white"
                            : day.isToday
                            ? "border-[1.5px] border-dashed border-[var(--primary-bright)] bg-[var(--primary-soft)] text-transparent"
                            : "bg-[var(--surface-sub)] text-transparent",
                          "group-hover:shadow-[0_0_0_2px_var(--dim-foreground)]"
                        )}
                      >
                        <Check className="w-[15px] h-[15px] stroke-[2.5]" />
                      </span>
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-[var(--border)] flex items-center gap-2 text-[14px] text-[var(--muted-foreground)]">
            <Flame className="w-[18px] h-[18px] text-[var(--primary-bright)] shrink-0" />
            <span>
              <b className="text-[var(--foreground)] font-bold">{daysText(bestStreak)}</b> best current streak
            </span>
          </div>
        </section>
      )}

      {/* Manage Habits Divided Panel */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] mr-1 max-[760px]:text-[17px]">
              Manage habits
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTab("active")}
                className={cn(
                  "px-3 min-h-[34px] rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap",
                  tab === "active"
                    ? "bg-[var(--secondary)] text-white font-semibold"
                    : "bg-[var(--surface-sub)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                Active ({activeHabits.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("archived")}
                className={cn(
                  "px-3 min-h-[34px] rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap",
                  tab === "archived"
                    ? "bg-[var(--secondary)] text-white font-semibold"
                    : "bg-[var(--surface-sub)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                Archived ({archivedCount})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-[160px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)] pointer-events-none" />
              <input
                type="search"
                aria-label="Search habits"
                placeholder="Search habits…"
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

            {defaultSectionId && (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[9px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold text-[13px] px-3 min-h-[38px] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add habit</span>
              </button>
            )}
          </div>
        </div>

        {filteredHabits.length === 0 ? (
          <div className="border-t border-[var(--border)] pt-2">
            <HabitEmptyState
              filtered={
                tab === "archived"
                  ? archivedCount > 0 && searchQuery.trim().length > 0
                  : (!defaultSectionId && sectionFilter !== "all") ||
                    searchQuery.trim().length > 0
              }
              onCreate={() => setIsCreateOpen(true)}
              onClearFilters={() => {
                setTab("active");
                if (!defaultSectionId) setSectionFilter("all");
                setSearchQuery("");
              }}
            />
          </div>
        ) : (
          <div>
            {filteredHabits.map((habit) => {
              const daysPerWeek =
                habit.frequency === "daily" ? 7 : habit.targetDays.length;
              return (
                <div
                  key={habit.id}
                  data-record-id={habit.id}
                  tabIndex={-1}
                  className={cn(
                    "flex items-center gap-3 min-h-[64px] border-t border-[var(--border)] py-2 max-[760px]:gap-2 rounded-[10px] transition-all duration-300 focus:outline-none",
                    habit.archived && "opacity-75",
                    highlightedId === habit.id &&
                      "ring-2 ring-[var(--ring)] bg-[var(--primary-soft)]/50 px-2 -mx-2"
                  )}
                >
                  <Repeat2 className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[15px] font-semibold text-[var(--foreground)] truncate">
                        {habit.title}
                      </span>
                      {habit.section && (
                        <span
                          className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-medium"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${habit.section.color || "#64707b"} 11%, var(--surface))`,
                            color: `color-mix(in srgb, ${habit.section.color || "#64707b"} 65%, var(--foreground))`,
                          }}
                        >
                          {habit.section.name}
                        </span>
                      )}
                    </div>
                    <small className="block text-[12px] text-[var(--muted-foreground)] mt-0.5">
                      {habit.archived
                        ? "Archived"
                        : `${daysText(habit.streak.currentStreak)} streak · best ${daysText(
                            habit.streak.longestStreak
                          )} · ${daysPerWeek} days/week`}
                    </small>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleArchive(habit)}
                    disabled={archivingId === habit.id}
                    className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-[8px] text-[13px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-sub)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {habit.archived ? (
                      <>
                        <ArchiveRestore className="w-4 h-4" />
                        <span className="hidden sm:inline">Restore</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-4 h-4" />
                        <span className="hidden sm:inline">Archive</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingHabit(habit)}
                    aria-label={`Edit ${habit.title}`}
                    title={`Edit ${habit.title}`}
                    className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingHabit(habit)}
                    aria-label={`Delete ${habit.title}`}
                    title={`Delete ${habit.title}`}
                    className="w-9 h-9 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <HabitModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        sections={sections}
        defaultSectionId={defaultSectionId}
        onSuccess={(savedHabit) => {
          setIsCreateOpen(false);
          setHabits((prev) => [savedHabit, ...prev.filter((h) => h.id !== savedHabit.id)]);
          broadcastDataChange("habits", "create", savedHabit.id);
          handleMutationSuccess();
        }}
      />

      <HabitModal
        isOpen={!!editingHabit}
        onClose={() => setEditingHabit(null)}
        habit={editingHabit}
        sections={sections}
        onSuccess={(savedHabit) => {
          setEditingHabit(null);
          setHabits((prev) => prev.map((h) => (h.id === savedHabit.id ? savedHabit : h)));
          broadcastDataChange("habits", "edit", savedHabit.id);
          handleMutationSuccess();
        }}
      />

      <DeleteHabitDialog
        isOpen={!!deletingHabit}
        habit={deletingHabit}
        onClose={() => setDeletingHabit(null)}
        onSuccess={(deletedHabitId) => {
          const idToRemove = deletedHabitId || deletingHabit?.id;
          if (idToRemove) {
            setHabits((prev) => prev.filter((h) => h.id !== idToRemove));
          }
          setDeletingHabit(null);
          broadcastDataChange("habits", "delete", idToRemove);
          handleMutationSuccess();
        }}
      />
    </div>
  );
}
