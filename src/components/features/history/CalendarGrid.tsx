"use client";

import * as React from "react";
import { MonthHistoryDTO } from "@/types";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface CalendarGridProps {
  monthData: MonthHistoryDTO;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  isLoadingMonth?: boolean;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function CalendarGrid({
  monthData,
  selectedDate,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onToday,
  isLoadingMonth = false,
}: CalendarGridProps) {
  const firstDayOfMonth = React.useMemo(() => {
    const [year, month] = monthData.yearMonth.split("-").map(Number);
    return new Date(year, month - 1, 1).getDay();
  }, [monthData.yearMonth]);

  return (
    <section
      aria-label="Calendar"
      className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-[20px_22px] shadow-[var(--shadow-card)] max-[760px]:rounded-[16px] max-[760px]:p-3.5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)] flex items-center gap-2 max-[760px]:text-[17px]">
          <span>{monthData.monthName}</span>
          {isLoadingMonth && (
            <span className="w-2 h-2 rounded-full bg-[var(--primary-bright)] animate-ping" />
          )}
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Previous month"
            title="Previous month"
            className="w-9 h-9 rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] grid place-items-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onToday}
            className="px-3 min-h-[36px] rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[14px] text-[var(--foreground)] font-medium transition-colors cursor-pointer"
          >
            Today
          </button>

          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Next month"
            title="Next month"
            className="w-9 h-9 rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] grid place-items-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Month Grid */}
      <div className="grid grid-cols-7 gap-[5px] max-[600px]:gap-[2px] text-center my-3.5">
        {WEEKDAYS.map((wd, idx) => (
          <small
            key={`${wd}-${idx}`}
            className="text-[12px] text-[var(--muted-foreground)] font-medium py-1"
          >
            {wd}
          </small>
        ))}

        {Array.from({ length: firstDayOfMonth }).map((_, i) => (
          <i key={`empty-${i}`} aria-hidden="true" />
        ))}

        {monthData.days.map((day) => {
          const isSelected = day.date === selectedDate;
          const isToday = day.isToday;
          const hasActivity = day.hasActivity;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate(day.date)}
              aria-label={day.date}
              aria-pressed={isSelected}
              className={cn(
                "relative min-h-[44px] max-[600px]:min-h-[41px] rounded-[10px] text-[15px] tabular-nums inline-flex items-center justify-center transition-colors cursor-pointer",
                isSelected
                  ? "bg-[var(--secondary)] text-white font-bold"
                  : isToday
                  ? "bg-[var(--primary-soft)] text-[var(--primary-text)] font-bold"
                  : "text-[var(--foreground)] hover:bg-[var(--surface-sub)]"
              )}
            >
              <span>{day.dayNumber}</span>
              {hasActivity && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute bottom-[4px] w-[5px] h-[5px] rounded-full",
                    isSelected ? "bg-current" : "bg-[var(--primary-bright)]"
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      <small className="text-[13px] text-[var(--muted-foreground)]">
        Dots mark days with activity
      </small>
    </section>
  );
}
