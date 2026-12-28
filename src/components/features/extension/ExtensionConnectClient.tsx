"use client";

import * as React from "react";
import Link from "next/link";
import { BrandMark } from "@/components/navigation/BrandMark";
import { Button } from "@/components/ui/Button";
import {
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  SquareCheckBig,
  Repeat2,
  Timer,
} from "lucide-react";

export interface ExtensionConnectClientProps {
  user: { id: string; name: string; email: string };
  extensionId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  validationError: string | null;
}

export function ExtensionConnectClient({
  user,
  extensionId,
  redirectUri,
  codeChallenge,
  state,
  validationError,
}: ExtensionConnectClientProps) {
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(validationError);
  const [approved, setApproved] = React.useState(false);

  const handleApprove = async () => {
    if (isSubmitting || validationError) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/extension/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          extensionId,
          redirectUri,
          codeChallenge,
          codeChallengeMethod: "S256",
          state,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data?.redirectUrl) {
        setError(json?.error || "Could not authorize the extension. Please try again.");
        setIsSubmitting(false);
        return;
      }

      setApproved(true);
      window.location.assign(json.data.redirectUrl);
    } catch {
      setError("Network error while connecting. Please check your connection and retry.");
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (redirectUri && !validationError) {
      try {
        const target = new URL(redirectUri);
        target.searchParams.set("error", "access_denied");
        if (state) target.searchParams.set("state", state);
        window.location.assign(target.toString());
        return;
      } catch {
        // Fallback to dashboard
      }
    }
    window.location.assign("/dashboard");
  };

  return (
    <div className="max-w-[460px] mx-auto py-8 max-[760px]:py-4 animate-enter-fade">
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[20px] p-6 sm:p-7 shadow-[var(--shadow-card)] space-y-5">
        {/* Header */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <BrandMark size={44} />
          <h1 className="text-[24px] font-bold tracking-[-0.045em] text-[var(--foreground)]">
            Connect Chrome Extension
          </h1>
          <p className="text-[14px] text-[var(--muted-foreground)] leading-relaxed">
            Allow the ProgressTracker browser extension to connect using your account.
          </p>
        </div>

        {/* Account Badge */}
        <div className="p-3.5 rounded-[12px] bg-[var(--surface-sub)] border border-[var(--border)] flex items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-[#d9eae4] text-[#1b584b] grid place-items-center font-bold text-[14px] shrink-0">
            {(user.name || user.email).slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold text-[var(--foreground)] truncate">
              {user.name}
            </p>
            <p className="text-[12px] text-[var(--muted-foreground)] truncate">
              {user.email}
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[var(--secondary)] shrink-0" />
        </div>

        {error ? (
          <div
            role="alert"
            className="p-3.5 rounded-[12px] bg-[var(--danger-soft)] text-[var(--danger)] text-[13px] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <p className="leading-snug">{error}</p>
          </div>
        ) : approved ? (
          <div className="p-4 rounded-[12px] bg-[var(--success-soft)] text-[var(--success-foreground)] text-[14px] flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Approved! Returning to the ProgressTracker extension&hellip;</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
              Requested permissions
            </p>
            <ul className="space-y-2 text-[14px] text-[var(--foreground)]">
              <li className="flex items-center gap-2.5">
                <SquareCheckBig className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                <span>View and update Today&rsquo;s tasks</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Repeat2 className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                <span>Check in and manage daily habits</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Timer className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                <span>Sync and log focus timer sessions</span>
              </li>
            </ul>
            <p className="text-[12px] text-[var(--muted-foreground)] pt-2 border-t border-[var(--border)]">
              Your password and website cookies are never shared with the extension. Signing out on this website revokes extension access automatically.
            </p>
            <p className="text-[11px] font-mono text-[var(--muted-foreground)] break-all">
              Extension ID: {extensionId}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          {validationError ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center rounded-[10px] bg-[var(--surface-sub)] hover:bg-[var(--surface-hover)] text-[var(--foreground)] font-semibold text-[14px] px-4 min-h-[42px]"
            >
              Back to dashboard
            </Link>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isSubmitting || approved}
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleApprove}
                isLoading={isSubmitting}
                disabled={approved}
              >
                Approve &amp; Connect
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
