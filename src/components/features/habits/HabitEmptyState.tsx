"use client";

import * as React from "react";
import { Button } from "@/components/ui/Button";
import { Flame, Plus } from "lucide-react";

export interface HabitEmptyStateProps {
  onCreate: () => void;
  filtered?: boolean;
  onClearFilters?: () => void;
}

export function HabitEmptyState({
  onCreate,
  filtered = false,
  onClearFilters,
}: HabitEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center my-2">
      <div className="relative mb-3.5">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <Flame className="w-6 h-6" aria-hidden="true" />
        </div>
      </div>

      <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] tracking-tight mb-1">
        {filtered ? "No habits match your filters" : "No habits here yet"}
      </h3>
      <p className="text-xs sm:text-sm text-[var(--muted-foreground)] max-w-sm mb-5 leading-relaxed">
        {filtered
          ? "Try selecting a different section or clearing your search to see your routines."
          : "Consistency builds momentum. Add your first daily or weekly habit routine here."}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {filtered && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters} size="md">
            Clear filters
          </Button>
        ) : (
          <Button onClick={onCreate} size="md" className="gap-2">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create New Habit</span>
          </Button>
        )}
      </div>
    </div>
  );
}
