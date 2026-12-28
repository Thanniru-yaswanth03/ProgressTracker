"use client";

import * as React from "react";
import { Search, Plus, Sparkles } from "lucide-react";

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  primaryLabel?: string;
  onPrimary?: () => void;
  primaryIcon?: React.ReactNode;
  secondaryActions?: React.ReactNode;
  showSearch?: boolean;
  leading?: React.ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  primaryLabel,
  onPrimary,
  primaryIcon,
  secondaryActions,
  showSearch = true,
  leading,
}: PageHeaderProps) {
  const openSearch = () => {
    window.dispatchEvent(new CustomEvent("open-global-search"));
  };

  const openAssistant = () => {
    window.dispatchEvent(new CustomEvent("open-ai-assistant"));
  };

  return (
    <header className="flex items-start sm:items-center justify-between gap-3 mb-6 max-[760px]:mb-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5 min-w-0">
          {leading}
          <h1 className="text-[32px] max-[760px]:text-[27px] font-bold tracking-[-0.055em] leading-[1.17] text-[var(--foreground)] break-words">
            {title}
          </h1>
        </div>
        {subtitle && (
          <p className="text-[14px] max-[760px]:text-[13px] text-[var(--muted-foreground)] mt-[5px] max-[760px]:mt-1">
            {subtitle}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5 max-[760px]:gap-1 shrink-0">
        {secondaryActions}

        {showSearch && (
          <button
            type="button"
            onClick={openSearch}
            className="hidden min-[761px]:inline-flex items-center gap-2 border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-sub)] text-[var(--muted-foreground)] rounded-[10px] min-h-[42px] px-3 text-[14px] transition-colors cursor-pointer"
          >
            <Search className="w-[17px] h-[17px] shrink-0" />
            <span>Search</span>
            <kbd className="ml-6 text-[12px] border border-[var(--border)] rounded-[5px] min-w-[18px] px-1 text-center font-sans">
              /
            </kbd>
          </button>
        )}

        {primaryLabel && onPrimary && (
          <button
            type="button"
            onClick={onPrimary}
            className="hidden min-[761px]:inline-flex items-center gap-2 rounded-[10px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold text-[14px] px-[15px] min-h-[42px] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_4px_rgba(216,100,24,0.15)] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
          >
            {primaryIcon ?? <Plus className="w-[19px] h-[19px] stroke-[2]" />}
            <span>{primaryLabel}</span>
          </button>
        )}

        {/* Mobile Header Icons */}
        {primaryLabel && onPrimary && (
          <button
            type="button"
            onClick={onPrimary}
            aria-label={primaryLabel}
            title={primaryLabel}
            className="hidden max-[760px]:inline-flex items-center justify-center w-[40px] h-[40px] rounded-[10px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white transition-colors cursor-pointer active:scale-[0.97]"
          >
            {primaryIcon ?? <Plus className="w-[20px] h-[20px] stroke-[2]" />}
          </button>
        )}

        {showSearch && (
          <button
            type="button"
            onClick={openSearch}
            aria-label="Search"
            title="Search"
            className="hidden max-[760px]:inline-flex items-center justify-center w-[40px] h-[40px] max-[360px]:w-[36px] rounded-[9px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <Search className="w-[20px] h-[20px] stroke-[1.8]" />
          </button>
        )}

        <button
          type="button"
          onClick={openAssistant}
          aria-label="Assistant"
          title="Assistant"
          className="hidden max-[760px]:inline-flex items-center justify-center w-[40px] h-[40px] max-[360px]:w-[36px] rounded-[9px] bg-[var(--primary-soft)] text-[var(--primary-text)] hover:opacity-90 transition-opacity cursor-pointer"
        >
          <Sparkles className="w-[20px] h-[20px] stroke-[1.8]" />
        </button>
      </div>
    </header>
  );
}
