"use client";

import * as React from "react";
import { MonthHistoryDTO, DayHistoryDTO } from "@/types";
import { CalendarGrid } from "./CalendarGrid";
import { DayHistoryDetail } from "./DayHistoryDetail";
import { PageHeader } from "@/components/navigation/PageHeader";
import { formatDateKey } from "@/server/services/streak.service";
import { useTodayFormatted } from "@/components/ui/ClientTime";
import { CalendarDays, CheckSquare, Timer } from "lucide-react";

interface HistoryViewProps {
  initialMonthData: MonthHistoryDTO;
  initialDayHistory: DayHistoryDTO;
}

function formatMinutes(mins: number): string {
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

export function HistoryView({
  initialMonthData,
  initialDayHistory,
}: HistoryViewProps) {
  const [selectedDate, setSelectedDate] = React.useState<string>(initialDayHistory.date);
  const [currentMonth, setCurrentMonth] = React.useState<string>(initialMonthData.yearMonth);
  const [monthData, setMonthData] = React.useState<MonthHistoryDTO>(initialMonthData);
  const [dayHistory, setDayHistory] = React.useState<DayHistoryDTO | null>(initialDayHistory);
  const [isLoadingDay, setIsLoadingDay] = React.useState(false);
  const [isLoadingMonth, setIsLoadingMonth] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSelectDate = async (dateStr: string) => {
    setSelectedDate(dateStr);
    setIsLoadingDay(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/history/day?date=${dateStr}`);
      if (!res.ok) throw new Error("Failed to load day history");
      const json = await res.json();
      setDayHistory(json.data);
    } catch {
      setErrorMsg("Could not load records for that day. Please try again.");
    } finally {
      setIsLoadingDay(false);
    }
  };

  const loadMonth = async (yearMonthStr: string) => {
    setCurrentMonth(yearMonthStr);
    setIsLoadingMonth(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/history/month?month=${yearMonthStr}`);
      if (!res.ok) throw new Error("Failed to load month history");
      const json = await res.json();
      setMonthData(json.data);
    } catch {
      setErrorMsg("Could not load calendar month. Please try again.");
    } finally {
      setIsLoadingMonth(false);
    }
  };

  const handlePrevMonth = () => {
    const [year, month] = currentMonth.split("-").map(Number);
    const prevDate = new Date(year, month - 2, 1);
    loadMonth(`${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleNextMonth = () => {
    const [year, month] = currentMonth.split("-").map(Number);
    const nextDate = new Date(year, month, 1);
    loadMonth(`${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleToday = () => {
    const todayStr = formatDateKey(new Date());
    const todayMonth = todayStr.slice(0, 7);
    if (todayMonth !== currentMonth) {
      loadMonth(todayMonth);
    }
    handleSelectDate(todayStr);
  };

  const todayFormatted = useTodayFormatted(initialDayHistory.date);

  return (
    <div className="space-y-5 max-[760px]:space-y-3.5">
      <PageHeader
        title="History"
        subtitle={todayFormatted}
        primaryLabel="Log time"
        onPrimary={() => window.dispatchEvent(new CustomEvent("open-quick-add"))}
      />

      {/* Slim 3-Column Summary Strip */}
      <div className="grid grid-cols-3 border border-[var(--border)] bg-[var(--surface)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <Timer className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Month logged</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {formatMinutes(monthData.totalFocusMinutes)}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <CalendarDays className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Active days</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {monthData.activeDaysCount}
          </b>
        </div>

        <div className="flex items-center gap-3 px-[22px] py-[18px] text-[14px] text-[var(--muted-foreground)] border-l border-[var(--border)] max-[760px]:flex-col max-[760px]:gap-[3px] max-[760px]:py-3.5 max-[760px]:px-2 max-[760px]:text-[12px]">
          <CheckSquare className="w-5 h-5 text-[var(--secondary)] shrink-0 max-[760px]:hidden" />
          <span className="truncate">Tasks done</span>
          <b className="ml-auto text-[19px] font-bold text-[var(--foreground)] tabular-nums max-[760px]:ml-0 max-[760px]:text-[17px]">
            {monthData.totalTasksCompleted}
          </b>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[12px] bg-[var(--danger-soft)] text-[var(--danger)] text-[14px]"
        >
          {errorMsg}
        </div>
      )}

      {/* Calendar + Selected Day Detail */}
      <div className="grid grid-cols-1 min-[1120px]:grid-cols-[1.1fr_1fr] gap-[18px] items-start">
        <CalendarGrid
          monthData={monthData}
          selectedDate={selectedDate}
          onSelectDate={handleSelectDate}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onToday={handleToday}
          isLoadingMonth={isLoadingMonth}
        />

        <DayHistoryDetail dayHistory={dayHistory} isLoading={isLoadingDay} />
      </div>
    </div>
  );
}
