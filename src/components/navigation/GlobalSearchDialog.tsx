"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import {
  ActivityDTO,
  GoalDTO,
  HabitDTO,
  SectionDTO,
  TaskDTO,
} from "@/types";
import {
  Search,
  SquareCheckBig,
  Repeat2,
  Target,
  Layers3,
  NotebookPen,
  Loader2,
  AlertCircle,
} from "lucide-react";

interface SearchResultItem {
  id: string;
  title: string;
  kind: "Task" | "Habit" | "Goal" | "Section" | "Activity";
  href: string;
  meta?: string;
}

export interface GlobalSearchDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sections: SectionDTO[];
}

export function GlobalSearchDialog({
  isOpen,
  onClose,
  sections,
}: GlobalSearchDialogProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<SearchResultItem[]>([]);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const loadIndex = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [tasksRes, habitsRes, goalsRes, activitiesRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/habits"),
        fetch("/api/goals"),
        fetch("/api/activities?limit=50"),
      ]);

      if (!tasksRes.ok || !habitsRes.ok || !goalsRes.ok || !activitiesRes.ok) {
        throw new Error("Could not load search results.");
      }

      const [tasksJson, habitsJson, goalsJson, activitiesJson] = await Promise.all([
        tasksRes.json(),
        habitsRes.json(),
        goalsRes.json(),
        activitiesRes.json(),
      ]);

      const tasks: TaskDTO[] = Array.isArray(tasksJson.data)
        ? tasksJson.data
        : Array.isArray(tasksJson)
        ? tasksJson
        : [];
      const habits: HabitDTO[] = Array.isArray(habitsJson.data)
        ? habitsJson.data
        : Array.isArray(habitsJson)
        ? habitsJson
        : [];
      const goals: GoalDTO[] = Array.isArray(goalsJson.data)
        ? goalsJson.data
        : Array.isArray(goalsJson)
        ? goalsJson
        : [];
      const activities: ActivityDTO[] = Array.isArray(activitiesJson.data)
        ? activitiesJson.data
        : Array.isArray(activitiesJson)
        ? activitiesJson
        : [];

      const indexed: SearchResultItem[] = [
        ...tasks.map((t) => ({
          id: `task-${t.id}`,
          title: t.title,
          kind: "Task" as const,
          href: "/tasks",
          meta: t.status === "completed" ? "Done" : t.priority,
        })),
        ...habits.map((h) => ({
          id: `habit-${h.id}`,
          title: h.title,
          kind: "Habit" as const,
          href: "/habits",
          meta: h.archived ? "Archived" : `${h.streak.currentStreak}d streak`,
        })),
        ...goals.map((g) => ({
          id: `goal-${g.id}`,
          title: g.title,
          kind: "Goal" as const,
          href: "/goals",
          meta: `${g.currentValue}/${g.targetValue} ${g.unit}`,
        })),
        ...sections.map((s) => ({
          id: `section-${s.id}`,
          title: s.name,
          kind: "Section" as const,
          href: `/sections/${s.id}`,
        })),
        ...activities.map((a) => ({
          id: `activity-${a.id}`,
          title: a.title,
          kind: "Activity" as const,
          href: "/activities",
          meta: a.duration ? `${a.duration}m` : undefined,
        })),
      ];

      setItems(indexed);
    } catch (err) {
      console.error("Global search fetch failed:", err);
      setError("Unable to search your records right now. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [sections]);

  React.useEffect(() => {
    if (isOpen) {
      setQuery("");
      loadIndex();
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen, loadIndex]);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    if (!normalizedQuery) return items.slice(0, 12);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(normalizedQuery) ||
          item.kind.toLowerCase().includes(normalizedQuery) ||
          (item.meta && item.meta.toLowerCase().includes(normalizedQuery))
      )
      .slice(0, 20);
  }, [items, normalizedQuery]);

  const getIcon = (kind: SearchResultItem["kind"]) => {
    switch (kind) {
      case "Task":
        return <SquareCheckBig className="w-4 h-4 text-[var(--secondary)] shrink-0" />;
      case "Habit":
        return <Repeat2 className="w-4 h-4 text-[var(--primary-bright)] shrink-0" />;
      case "Goal":
        return <Target className="w-4 h-4 text-[var(--primary)] shrink-0" />;
      case "Section":
        return <Layers3 className="w-4 h-4 text-[var(--info)] shrink-0" />;
      case "Activity":
        return <NotebookPen className="w-4 h-4 text-[var(--muted-foreground)] shrink-0" />;
    }
  };

  const handleSelect = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Search" maxWidth="md">
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tasks, habits, goals, sections, and activity"
            aria-label="Search workspace"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-[9px] border border-[var(--border)] bg-[var(--input)] text-[15px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ring)]"
          />
        </div>

        <div className="max-h-[52dvh] overflow-y-auto -mx-1 px-1 space-y-0.5">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--muted-foreground)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching your workspace…</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-[12px] bg-[var(--danger-soft)] text-[var(--danger)] text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={loadIndex}
                  className="mt-2 text-xs font-semibold underline cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
              No matches found{normalizedQuery ? ` for “${query.trim()}”` : ""}.
            </p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.href)}
                className="w-full flex items-center gap-3 min-h-[46px] px-2.5 py-2 rounded-[9px] text-left hover:bg-[var(--surface-sub)] transition-colors cursor-pointer"
              >
                {getIcon(item.kind)}
                <span className="flex-1 min-w-0 text-[15px] text-[var(--foreground)] truncate">
                  {item.title}
                </span>
                <span className="text-[12px] text-[var(--muted-foreground)] shrink-0">
                  {item.meta ? `${item.kind} · ${item.meta}` : item.kind}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
