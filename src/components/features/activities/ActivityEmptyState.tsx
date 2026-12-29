"use client";

import * as React from "react";
import { Button } from "@/components/ui/Button";
import { Plus, Sparkles } from "lucide-react";

export interface ActivityEmptyStateProps {
  onLog: () => void;
  filtered?: boolean;
  onClearFilters?: () => void;
}

export function ActivityEmptyState({
  onLog,
  filtered = false,
  onClearFilters,
}: ActivityEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center my-2">
      <div className="relative mb-3.5">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
          <Sparkles className="w-6 h-6" aria-hidden="true" />
        </div>
      </div>

      <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] tracking-tight mb-1">
        {filtered ? "No activities match your filters" : "No activity logged yet"}
      </h3>
      <p className="text-xs sm:text-sm text-[var(--muted-foreground)] max-w-sm mb-5 leading-relaxed">
        {filtered
          ? "Try clearing your search, tag, or section filters to see recorded momentum items."
          : "Log deep work sessions, study time, or accomplishments to capture your progress."}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {filtered && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters} size="md">
            Clear filters
          </Button>
        ) : (
          <Button onClick={onLog} size="md" className="gap-2">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Log First Activity</span>
          </Button>
        )}
      </div>
    </div>
  );
}
