"use client";

import * as React from "react";
import { Button } from "@/components/ui/Button";
import { CheckSquare, Plus } from "lucide-react";

export interface TaskEmptyStateProps {
  onCreate: () => void;
  filtered?: boolean;
  onClearFilters?: () => void;
}

export function TaskEmptyState({
  onCreate,
  filtered = false,
  onClearFilters,
}: TaskEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center my-2">
      <div className="relative mb-3.5">
        <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] border border-[var(--primary-soft-border)] flex items-center justify-center text-[var(--primary)]">
          <CheckSquare className="w-6 h-6" aria-hidden="true" />
        </div>
      </div>

      <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] tracking-tight mb-1">
        {filtered ? "No tasks match your filters" : "No tasks here yet"}
      </h3>
      <p className="text-xs sm:text-sm text-[var(--muted-foreground)] max-w-sm mb-5 leading-relaxed">
        {filtered
          ? "Try adjusting your search query, status, priority, or section filters to see more tasks."
          : "Add actionable items here to prioritize your work and track daily accomplishments."}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {filtered && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters} size="md">
            Clear filters
          </Button>
        ) : (
          <Button onClick={onCreate} size="md" className="gap-2">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create New Task</span>
          </Button>
        )}
      </div>
    </div>
  );
}
