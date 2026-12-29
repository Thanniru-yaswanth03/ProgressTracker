"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Sparkles,
  X,
  Send,
  Square,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Zap,
  Target,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AIChatMessage, AIPriorityItem, AIResponseDTO } from "@/types";

export interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrompt?: string | null;
}

const SUGGESTED_PROMPTS = [
  "Plan my day",
  "Habit streaks",
  "Goal progress",
  "Focus this week",
  "Overdue tasks",
];

const WELCOME_TEXT =
  "Hi! What would you like to work on today? Ask about your tasks, habit streaks, goals, or focus time.";

export function AiAssistantDrawer({
  isOpen,
  onClose,
  initialPrompt,
}: AiAssistantDrawerProps) {
  const [mounted, setMounted] = React.useState(false);
  const [messages, setMessages] = React.useState<AIChatMessage[]>([
    {
      id: "welcome-msg",
      role: "assistant",
      content: WELCOME_TEXT,
      createdAt: new Date().toISOString(),
    },
  ]);

  const [input, setInput] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = React.useState<string | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const panelRef = React.useRef<HTMLElement>(null);
  const launcherRef = React.useRef<HTMLElement | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const [isMobileModal, setIsMobileModal] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  // Broadcast loading state so the sidebar can show a live dot even if drawer is closed
  React.useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("ai-assistant-status", { detail: { isLoading } })
    );
  }, [isLoading]);

  // Live elapsed timer while AI generates
  React.useEffect(() => {
    if (!isLoading) {
      setElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLoading]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  React.useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen, messages, isLoading]);

  // PT-10: Capture launcher focus on open & restore on close; trap focus & mark background inert ONLY on mobile
  React.useEffect(() => {
    if (!isOpen) return;
    launcherRef.current = document.activeElement as HTMLElement | null;

    const mql = window.matchMedia("(max-width: 760px)");
    const modifiedSiblings: HTMLElement[] = [];

    const setBackgroundInert = (inertOn: boolean) => {
      modifiedSiblings.forEach((el) => {
        el.inert = false;
      });
      modifiedSiblings.length = 0;

      if (!inertOn) return;
      Array.from(document.body.children).forEach((child) => {
        if (!(child instanceof HTMLElement)) return;
        if (child.contains(panelRef.current)) return;
        if (child.dataset.aiOverlay === "true") return;
        if (!child.inert) {
          child.inert = true;
          modifiedSiblings.push(child);
        }
      });
    };

    const syncLock = () => {
      setIsMobileModal(mql.matches);
      if (mql.matches) {
        document.body.style.overflow = "hidden";
        // Defer so portal has mounted
        window.requestAnimationFrame(() => setBackgroundInert(true));
      } else {
        document.body.style.overflow = "";
        setBackgroundInert(false);
      }
    };

    syncLock();
    mql.addEventListener("change", syncLock);

    return () => {
      mql.removeEventListener("change", syncLock);
      document.body.style.overflow = "";
      setBackgroundInert(false);
      // Restore focus to launching control when closed
      const toRestore = launcherRef.current;
      if (toRestore && typeof toRestore.focus === "function" && document.body.contains(toRestore)) {
        window.setTimeout(() => toRestore.focus(), 0);
      }
    };
  }, [isOpen]);

  // Handle Escape dismissal + mobile modal Tab focus trap
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const modalOpen = document.querySelector('[role="dialog"]:not([aria-label="Progress Assistant"])');
        if (modalOpen) return;
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key === "Tab" && window.matchMedia("(max-width: 760px)").matches && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!panelRef.current.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsLoading(false);
  };

  const handleSendMessage = React.useCallback(
    async (userText: string) => {
      const text = userText.trim();
      if (!text || isLoading) return;

      setError(null);
      setLastPrompt(text);
      setInput("");

      const userMessage: AIChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: text,
        createdAt: new Date().toISOString(),
      };

      const nextMessages = [...messages, userMessage];
      setMessages(nextMessages);
      setIsLoading(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const payload = {
          messages: nextMessages
            .filter((m) => m.id !== "welcome-msg" && !m.id.startsWith("welcome-"))
            .map((m) => ({
              role: m.role,
              content: m.content,
            })),
        };

        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        let json: { data?: AIResponseDTO; error?: string } = {};
        try {
          json = await res.json();
        } catch {
          json = {};
        }

        if (!res.ok || !json.data) {
          throw new Error(
            json.error ||
              "The assistant endpoint is unavailable right now. Please try again later."
          );
        }

        const structuredData = json.data;

        const assistantMessage: AIChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: structuredData.answer,
          structuredData,
          createdAt: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return; // User cancelled intentionally
        }
        console.error("AI Chat error:", err);
        const errMsg =
          err instanceof Error
            ? err.message
            : "The assistant could not respond. Please try again.";
        setError(errMsg);
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsLoading(false);
      }
    },
    [isLoading, messages]
  );

  // Trigger initialPrompt once when opened with one
  const lastInitialRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (isOpen && initialPrompt && initialPrompt !== lastInitialRef.current) {
      lastInitialRef.current = initialPrompt;
      handleSendMessage(initialPrompt);
    }
    if (!isOpen) {
      lastInitialRef.current = null;
    }
  }, [initialPrompt, isOpen, handleSendMessage]);

  const handleReset = () => {
    handleStop();
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "assistant",
        content: WELCOME_TEXT,
        createdAt: new Date().toISOString(),
      },
    ]);
    setError(null);
    setLastPrompt(null);
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <>
      {/* Mobile-only backdrop so desktop remains 100% interactive while AI responds */}
      <div
        data-ai-overlay="true"
        className="hidden max-[760px]:block fixed inset-0 z-[900] bg-[#0c1f2d]/40 dark:bg-black/60 animate-enter-fade"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Non-blocking docked panel on desktop, modal full-screen dialog on mobile */}
      <aside
        ref={panelRef}
        data-ai-overlay="true"
        role={isMobileModal ? "dialog" : "complementary"}
        aria-modal={isMobileModal ? "true" : undefined}
        aria-label="Progress Assistant"
        className="fixed top-0 right-0 z-[910] flex flex-col gap-3.5 max-[760px]:gap-2.5 h-[100dvh] max-h-[100dvh] w-[min(100vw,410px)] max-[760px]:w-full bg-[var(--surface-elevated)] text-[var(--foreground)] border-l border-[var(--border)] max-[760px]:border-l-0 rounded-l-[18px] max-[760px]:rounded-none p-5 max-[760px]:px-4 max-[760px]:pt-[calc(10px+env(safe-area-inset-top))] max-[760px]:pb-[calc(14px+env(safe-area-inset-bottom))] shadow-[-12px_0_40px_rgba(11,29,41,0.12)] dark:shadow-[-12px_0_40px_rgba(0,0,0,0.45)] overflow-hidden animate-drawer-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5 shrink-0">
          <h2 className="flex items-center gap-2 text-[19px] font-bold tracking-[-0.04em] text-[var(--foreground)]">
            <Sparkles className="w-[22px] h-[22px] text-[var(--primary-bright)] shrink-0" />
            <span>Progress Assistant</span>
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title={isLoading ? "Minimize (keeps generating in background)" : "Close"}
            className="w-[40px] h-[40px] -mr-2 rounded-[9px] grid place-items-center text-[var(--muted-foreground)] hover:bg-[var(--surface-sub)] hover:text-[var(--foreground)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Line + New Chat */}
        <div className="flex items-center justify-between gap-2 min-h-[34px] pb-2.5 border-b border-[var(--border)] text-[13px] max-[760px]:text-[12px] text-[var(--muted-foreground)] shrink-0">
          <span className="truncate flex items-center gap-1.5">
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary-bright)] shrink-0" />}
            <span>
              {error
                ? "Assistant unavailable"
                : isLoading
                ? "Generating · feel free to browse"
                : "Live AI · Grounded in your data"}
            </span>
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="text-[var(--primary-text)] hover:underline whitespace-nowrap font-medium cursor-pointer"
          >
            New chat
          </button>
        </div>

        {/* Message Log */}
        <div
          role="log"
          aria-live="polite"
          className="flex-1 overflow-y-auto min-h-[50px] flex flex-col gap-3.5 py-1 pb-3"
        >
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={cn(
                  "text-[15px] leading-[1.45] whitespace-pre-line break-words px-[15px] py-[13px] max-w-[93%]",
                  isUser
                    ? "self-end bg-[#185745] text-white rounded-[16px_16px_4px_16px]"
                    : "self-start bg-[var(--surface-sub)] text-[var(--foreground)] rounded-[16px_16px_16px_4px]"
                )}
              >
                {msg.structuredData ? (
                  <StructuredAIResponseView data={msg.structuredData} />
                ) : (
                  msg.content
                )}
              </div>
            );
          })}

          {isLoading && (
            <div className="self-start bg-[var(--surface-sub)] text-[var(--muted-foreground)] rounded-[16px_16px_16px_4px] px-[15px] py-[13px] text-[14px] space-y-1 max-w-[93%]">
              <div className="flex items-center gap-2 text-[var(--foreground)] font-medium">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--primary-bright)] shrink-0" />
                <span>Thinking&hellip;{elapsedSeconds > 0 ? ` (${elapsedSeconds}s)` : ""}</span>
              </div>
              <p className="text-[12px] text-[var(--muted-foreground)]">
                You can keep using Today, Tasks, Habits, or Analytics while I finish.
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="self-start max-w-[95%] rounded-[14px] px-4 py-3 bg-[var(--danger-soft)] text-[var(--danger)] text-[14px] space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="leading-snug">{error}</p>
              </div>
              {lastPrompt && (
                <button
                  type="button"
                  onClick={() => handleSendMessage(lastPrompt)}
                  className="text-[13px] font-semibold underline cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Prompts */}
        <div className="flex gap-1.5 flex-wrap max-[760px]:flex-nowrap max-[760px]:overflow-x-auto max-[760px]:whitespace-nowrap no-scrollbar shrink-0">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => handleSendMessage(prompt)}
              className="border border-[var(--border)] rounded-[20px] px-3 py-2 text-[14px] text-[var(--foreground)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Composer Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isLoading) {
              handleStop();
            } else {
              handleSendMessage(input);
            }
          }}
          className="flex items-center gap-1.5 shrink-0"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            autoComplete="off"
            aria-label="Message"
            placeholder={isLoading ? "Generating response…" : "Ask about your day…"}
            required={!isLoading}
            disabled={isLoading}
            className="flex-1 min-w-0 px-3 py-[11px] border border-[var(--border)] bg-[var(--input)] rounded-[9px] text-[16px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ring)] disabled:opacity-60"
          />
          {isLoading ? (
            <button
              type="submit"
              aria-label="Stop generating"
              title="Stop generating"
              className="inline-flex items-center justify-center rounded-[10px] bg-[var(--danger-soft)] hover:opacity-90 text-[var(--danger)] min-h-[44px] min-w-[50px] px-3.5 active:scale-[0.97] transition-all cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send"
              className="inline-flex items-center justify-center rounded-[10px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white min-h-[44px] min-w-[50px] px-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_4px_rgba(216,100,24,0.15)] active:scale-[0.97] transition-all cursor-pointer disabled:opacity-55 shrink-0"
            >
              <Send className="w-5 h-5" />
            </button>
          )}
        </form>
      </aside>
    </>,
    document.body
  );
}

function StructuredAIResponseView({ data }: { data: AIResponseDTO }) {
  const priorityTone = {
    critical: { label: "Critical", icon: Flame, cls: "text-[var(--danger)]" },
    high: { label: "High", icon: Clock, cls: "text-[var(--primary-text)]" },
    medium: { label: "Medium", icon: ChevronRight, cls: "text-[var(--info)]" },
    low: { label: "Low", icon: CheckCircle2, cls: "text-[var(--muted-foreground)]" },
  };

  return (
    <div className="space-y-3 text-[14px]">
      {data.summary && (
        <div className="p-2.5 rounded-[10px] bg-[var(--primary-soft)] text-[var(--foreground)] text-[13px] font-medium flex items-start gap-2">
          <Zap className="w-4 h-4 text-[var(--primary-bright)] shrink-0 mt-0.5" />
          <span>{data.summary}</span>
        </div>
      )}

      <div className="whitespace-pre-wrap leading-[1.5] text-[15px]">
        {data.answer}
      </div>

      {data.priorities && data.priorities.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
          <p className="text-[12px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Priorities
          </p>
          {data.priorities.map((item: AIPriorityItem, idx: number) => {
            const cfg = priorityTone[item.priority] || priorityTone.medium;
            const Icon = cfg.icon;
            return (
              <div
                key={idx}
                className="p-2.5 rounded-[10px] bg-[var(--surface)] border border-[var(--border)] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[13px] text-[var(--foreground)]">
                    {item.taskTitle}
                  </span>
                  <span className={cn("inline-flex items-center gap-1 text-[11px] font-bold shrink-0", cfg.cls)}>
                    <Icon className="w-3 h-3" />
                    {cfg.label}
                  </span>
                </div>
                <p className="text-[12px] text-[var(--muted-foreground)]">{item.reason}</p>
              </div>
            );
          })}
        </div>
      )}

      {data.insights && data.insights.length > 0 && (
        <div className="p-2.5 rounded-[10px] bg-[var(--success-soft)] text-[var(--success-foreground)] text-[12px] space-y-1">
          <p className="font-bold">Insights</p>
          <ul className="list-disc list-inside space-y-0.5">
            {data.insights.map((ins, i) => (
              <li key={i}>{ins}</li>
            ))}
          </ul>
        </div>
      )}

      {data.warnings && data.warnings.length > 0 && (
        <div className="p-2.5 rounded-[10px] bg-[var(--warning-soft)] text-[var(--warning-foreground)] text-[12px] space-y-1">
          <p className="font-bold">Attention</p>
          <ul className="list-disc list-inside space-y-0.5">
            {data.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {data.suggestedActions && data.suggestedActions.length > 0 && (
        <div className="space-y-1 text-[12px] text-[var(--muted-foreground)]">
          <p className="font-bold text-[var(--foreground)] flex items-center gap-1">
            <Target className="w-3.5 h-3.5 text-[var(--secondary)]" />
            <span>Next actions</span>
          </p>
          <ul className="space-y-0.5 pl-1">
            {data.suggestedActions.map((act, i) => (
              <li key={i}>&bull; {act}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
