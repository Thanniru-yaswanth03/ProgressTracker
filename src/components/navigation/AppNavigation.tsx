"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/providers/ThemeProvider";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Modal } from "@/components/ui/Modal";
import { BrandMark } from "./BrandMark";
import { GlobalSearchDialog } from "./GlobalSearchDialog";
import { QuickAddDialog } from "./QuickAddDialog";
import {
  House,
  SquareCheckBig,
  Repeat2,
  Target,
  NotebookPen,
  CalendarDays,
  Layers3,
  ChartNoAxesCombined,
  Sparkles,
  Sun,
  Moon,
  Settings2,
  Plus,
  Menu,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NavigationCountsDTO, SectionDTO } from "@/types";

interface AppNavigationProps {
  user: {
    id: string;
    name?: string | null;
    email?: string | null;
  };
  counts?: NavigationCountsDTO;
  sections?: SectionDTO[];
}

const NAV_ITEMS = [
  { label: "Today", href: "/dashboard", icon: House },
  { label: "Tasks", href: "/tasks", icon: SquareCheckBig },
  { label: "Habits", href: "/habits", icon: Repeat2 },
  { label: "Goals", href: "/goals", icon: Target },
  { label: "Activity", href: "/activities", icon: NotebookPen },
  { label: "History", href: "/history", icon: CalendarDays },
  { label: "Sections", href: "/sections", icon: Layers3 },
  { label: "Analytics", href: "/analytics", icon: ChartNoAxesCombined },
];

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AppNavigation({
  user,
  counts,
  sections = [],
}: AppNavigationProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const [moreOpen, setMoreOpen] = React.useState(false);
  const [accountOpen, setAccountOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [aiBusy, setAiBusy] = React.useState(false);

  // Track background AI generation status
  React.useEffect(() => {
    const onAiStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ isLoading?: boolean }>).detail;
      setAiBusy(Boolean(detail?.isLoading));
    };
    window.addEventListener("ai-assistant-status", onAiStatus);
    return () => window.removeEventListener("ai-assistant-status", onAiStatus);
  }, []);

  // Close menus on route change
  React.useEffect(() => {
    setMoreOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  // Listen for global shell events and "/" search shortcut
  React.useEffect(() => {
    const onOpenSearch = () => setSearchOpen(true);
    const onOpenAdd = () => setAddOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (
        !isEditable &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key === "/"
      ) {
        const anyDialogOpen = document.querySelector('[role="dialog"]');
        if (!anyDialogOpen) {
          e.preventDefault();
          setSearchOpen(true);
        }
      }
    };

    window.addEventListener("open-global-search", onOpenSearch);
    window.addEventListener("open-quick-add", onOpenAdd);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("open-global-search", onOpenSearch);
      window.removeEventListener("open-quick-add", onOpenAdd);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const openAssistant = () => {
    setMoreOpen(false);
    window.dispatchEvent(new CustomEvent("open-ai-assistant"));
  };

  const isActiveRoute = (href: string) => {
    if (href === "/dashboard") {
      return pathname === "/dashboard" || pathname === "/";
    }
    return pathname.startsWith(href);
  };

  const isMoreActive =
    !isActiveRoute("/dashboard") &&
    !isActiveRoute("/tasks") &&
    !isActiveRoute("/habits");

  const initials = getInitials(user.name, user.email);
  const displayName = user.name?.trim() || "Account";

  return (
    <>
      {/* ─── Desktop & Tablet Fixed Left Rail ─── */}
      <aside
        aria-label="Primary navigation"
        className="hidden min-[761px]:flex flex-col fixed inset-y-0 left-0 z-30 bg-[var(--surface)] border-r border-[var(--border)] overflow-y-auto no-scrollbar transition-[width] duration-150
          w-[var(--pt-rail)]
          pt-[30px] pb-5 px-[18px]
          max-[1240px]:pt-[26px] max-[1240px]:px-3
          max-[1030px]:pt-[28px] max-[1030px]:px-2.5"
      >
        {/* Brand Header */}
        <Link
          href="/dashboard"
          aria-label="ProgressTracker Home"
          className="flex items-center gap-[9px] font-bold text-[18px] tracking-[-0.055em] text-[var(--foreground)] px-1.5 pb-[34px] shrink-0
            max-[1240px]:text-[16px]
            max-[1030px]:justify-center max-[1030px]:px-0"
        >
          <BrandMark size={33} />
          <span className="max-[1030px]:hidden truncate">ProgressTracker</span>
        </Link>

        {/* Primary Nav Links */}
        <nav className="flex flex-col gap-[2px] shrink-0" aria-label="Workspace">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActiveRoute(item.href);
            const isTasks = item.href === "/tasks";
            const taskCount = isTasks && typeof counts?.tasks === "number" ? counts.tasks : undefined;

            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] transition-colors shrink-0",
                  "max-[1030px]:justify-center max-[1030px]:px-0",
                  active
                    ? "bg-[var(--primary-soft)] text-[var(--primary-text)] font-bold"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)]"
                )}
              >
                <Icon
                  className={cn(
                    "w-[19px] h-[19px] shrink-0 stroke-[1.8]",
                    active ? "text-[var(--primary-text)]" : "text-current"
                  )}
                />
                <span className="truncate max-[1030px]:hidden">{item.label}</span>
                {taskCount !== undefined && (
                  <span
                    className={cn(
                      "ml-auto min-w-[22px] text-center rounded-[6px] text-[12px] px-[5px] py-[1px] tabular-nums max-[1030px]:hidden",
                      active
                        ? "bg-[#f96a32]/15 text-[var(--primary-text)]"
                        : "bg-[var(--surface-sub)] text-[var(--muted-foreground)]"
                    )}
                  >
                    {taskCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Assistant Trigger in Rail */}
        <button
          type="button"
          onClick={openAssistant}
          title={aiBusy ? "Assistant is generating…" : "Assistant (Ctrl+J)"}
          aria-label="Open Assistant"
          className="flex items-center gap-[14px] w-full min-h-[44px] px-[14px] mt-[2px] rounded-[10px] text-[15px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer shrink-0 relative
            max-[1030px]:justify-center max-[1030px]:px-0"
        >
          <Sparkles className="w-[19px] h-[19px] shrink-0 stroke-[1.8] text-[var(--primary-bright)]" />
          <span className="truncate max-[1030px]:hidden">Assistant</span>
          {aiBusy && (
            <span
              className="ml-auto w-2 h-2 rounded-full bg-[var(--primary-bright)] animate-pulse max-[1030px]:ml-0 max-[1030px]:absolute max-[1030px]:top-2 max-[1030px]:right-2"
              aria-label="Generating"
            />
          )}
        </button>

        {/* Quick Access Sections */}
        {sections.length > 0 && (
          <div className="shrink-0">
            <div className="text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--muted-foreground)] mt-[30px] mb-[12px] mx-[14px] max-[1030px]:hidden">
              Quick access
            </div>
            <div className="flex flex-col gap-[2px] max-[1030px]:mt-5">
              {sections.map((sec) => {
                const href = `/sections/${sec.id}`;
                const active = pathname === href;
                return (
                  <Link
                    key={sec.id}
                    href={href}
                    title={sec.name}
                    aria-label={`Section: ${sec.name}`}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] transition-colors shrink-0",
                      "max-[1030px]:justify-center max-[1030px]:px-0",
                      active
                        ? "bg-[var(--primary-soft)] text-[var(--primary-text)] font-bold"
                        : "text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)]"
                    )}
                  >
                    <i
                      className="inline-block w-[10px] h-[10px] rounded-[4px] mx-1 shrink-0"
                      style={{ backgroundColor: sec.color || "#e78525" }}
                      aria-hidden="true"
                    />
                    <span className="truncate max-[1030px]:hidden">{sec.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Controls: Theme + Profile */}
        <div className="mt-auto pt-[26px] shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={isDark ? "Light mode" : "Dark mode"}
            className="flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer
              max-[1030px]:justify-center max-[1030px]:px-0"
          >
            {isDark ? (
              <Sun className="w-[19px] h-[19px] shrink-0 stroke-[1.8]" />
            ) : (
              <Moon className="w-[19px] h-[19px] shrink-0 stroke-[1.8]" />
            )}
            <span className="truncate max-[1030px]:hidden">
              {isDark ? "Light mode" : "Dark mode"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            title="Account & settings"
            aria-label="Account and settings"
            className="mt-[14px] pt-[20px] px-[5px] border-t border-[var(--border)] flex items-center gap-[10px] text-left w-full hover:opacity-90 transition-opacity cursor-pointer
              max-[1030px]:justify-center max-[1030px]:px-0"
          >
            <span className="w-9 h-9 rounded-full bg-[#d9eae4] text-[#1b584b] grid place-items-center font-bold text-[14px] shrink-0">
              {initials}
            </span>
            <span className="flex-1 min-w-0 max-[1030px]:hidden">
              <b className="block text-[14px] font-bold text-[var(--foreground)] truncate leading-snug">
                {displayName}
              </b>
              <small className="block text-[12px] text-[var(--muted-foreground)] truncate leading-snug">
                {user.email || "Signed in"}
              </small>
            </span>
            <Settings2 className="w-[17px] h-[17px] text-[var(--muted-foreground)] shrink-0 max-[1030px]:hidden" />
          </button>
        </div>
      </aside>

      {/* ─── Mobile Fixed Bottom Navigation Bar (≤760px) ─── */}
      <nav
        aria-label="Main"
        className="hidden max-[760px]:flex fixed bottom-0 left-0 right-0 z-40 items-center justify-around bg-[var(--surface)] border-t border-[var(--border)] shadow-[0_-3px_20px_rgba(14,32,52,0.03)] px-0.5 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))]"
      >
        <Link
          href="/dashboard"
          aria-current={isActiveRoute("/dashboard") ? "page" : undefined}
          className={cn(
            "flex flex-col items-center justify-center gap-1 min-h-[50px] flex-1 text-[12px] transition-colors",
            isActiveRoute("/dashboard")
              ? "text-[var(--primary-text)] font-bold"
              : "text-[var(--muted-foreground)]"
          )}
        >
          <House className="w-[21px] h-[21px] stroke-[1.8]" />
          <span>Today</span>
        </Link>

        <Link
          href="/tasks"
          aria-current={isActiveRoute("/tasks") ? "page" : undefined}
          className={cn(
            "flex flex-col items-center justify-center gap-1 min-h-[50px] flex-1 text-[12px] transition-colors",
            isActiveRoute("/tasks")
              ? "text-[var(--primary-text)] font-bold"
              : "text-[var(--muted-foreground)]"
          )}
        >
          <SquareCheckBig className="w-[21px] h-[21px] stroke-[1.8]" />
          <span>Tasks</span>
        </Link>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          aria-label="Add"
          className="flex items-center justify-center min-h-[46px] max-w-[48px] flex-1 mx-1 rounded-[15px] bg-[var(--primary)] text-white shadow-[0_3px_9px_rgba(212,84,19,0.17)] active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-[26px] h-[26px] stroke-[2]" />
        </button>

        <Link
          href="/habits"
          aria-current={isActiveRoute("/habits") ? "page" : undefined}
          className={cn(
            "flex flex-col items-center justify-center gap-1 min-h-[50px] flex-1 text-[12px] transition-colors",
            isActiveRoute("/habits")
              ? "text-[var(--primary-text)] font-bold"
              : "text-[var(--muted-foreground)]"
          )}
        >
          <Repeat2 className="w-[21px] h-[21px] stroke-[1.8]" />
          <span>Habits</span>
        </Link>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More navigation"
          className={cn(
            "flex flex-col items-center justify-center gap-1 min-h-[50px] flex-1 text-[12px] transition-colors cursor-pointer",
            isMoreActive
              ? "text-[var(--primary-text)] font-bold"
              : "text-[var(--muted-foreground)]"
          )}
        >
          <Menu className="w-[21px] h-[21px] stroke-[1.8]" />
          <span>More</span>
        </button>
      </nav>

      {/* ─── Mobile "More" Sheet ─── */}
      <Modal
        isOpen={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Menu"
        maxWidth="sm"
      >
        <div className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActiveRoute(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] transition-colors",
                  active
                    ? "bg-[var(--primary-soft)] text-[var(--primary-text)] font-bold"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)]"
                )}
              >
                <Icon className="w-[19px] h-[19px] shrink-0 stroke-[1.8]" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={openAssistant}
            className="flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <Sparkles className="w-[19px] h-[19px] shrink-0 stroke-[1.8] text-[var(--primary-bright)]" />
            <span>Assistant</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[19px] h-[19px] shrink-0 stroke-[1.8]" />
            ) : (
              <Moon className="w-[19px] h-[19px] shrink-0 stroke-[1.8]" />
            )}
            <span>{isDark ? "Light mode" : "Dark mode"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setAccountOpen(true);
            }}
            className="flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <Settings2 className="w-[19px] h-[19px] shrink-0 stroke-[1.8]" />
            <span>Account &amp; sign out</span>
          </button>

          {sections.length > 0 && (
            <div className="pt-4 mt-3 border-t border-[var(--border)]">
              <div className="text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--muted-foreground)] px-[14px] pb-2">
                Quick access
              </div>
              {sections.map((sec) => (
                <Link
                  key={sec.id}
                  href={`/sections/${sec.id}`}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-[14px] w-full min-h-[44px] px-[14px] rounded-[10px] text-[15px] text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors"
                >
                  <i
                    className="inline-block w-[10px] h-[10px] rounded-[4px] mx-1 shrink-0"
                    style={{ backgroundColor: sec.color || "#e78525" }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{sec.name}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* ─── Account & Settings Dialog ─── */}
      <Modal
        isOpen={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="Account"
        description="Session and workspace preferences"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3.5 rounded-[12px] bg-[var(--surface-sub)] border border-[var(--border)]">
            <span className="w-10 h-10 rounded-full bg-[#d9eae4] text-[#1b584b] grid place-items-center font-bold text-[15px] shrink-0">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-[var(--foreground)] truncate">
                {displayName}
              </p>
              <p className="text-[13px] text-[var(--muted-foreground)] truncate">
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[13px] text-[var(--muted-foreground)] px-1">
            <Shield className="w-4 h-4 text-[var(--secondary)] shrink-0" />
            <span>Authenticated session isolated to your account</span>
          </div>

          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-[10px] bg-[var(--surface-sub)] text-[14px] font-medium text-[var(--foreground)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? "Light mode" : "Dark mode"}</span>
            </button>
            <LogoutButton />
          </div>
        </div>
      </Modal>

      {/* ─── Global Search Dialog ─── */}
      <GlobalSearchDialog
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        sections={sections}
      />

      {/* ─── Quick Add Dialog ─── */}
      <QuickAddDialog
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        sections={sections}
      />
    </>
  );
}
