"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { BadgeTone } from "@/lib/admin-format";

interface StatusBadgeProps {
  label: string;
  tone: BadgeTone;
  className?: string;
  pulse?: boolean;
}

const TONE_SURFACE: Record<BadgeTone, string> = {
  success:
    "bg-[var(--admin-success-bg,#ECF8F0)] text-[var(--admin-success-fg,#146C36)] border-[var(--admin-success-border,#B7DFC5)]",
  warning:
    "bg-[var(--admin-warning-bg,#FEF6E6)] text-[var(--admin-warning-fg,#8A5300)] border-[var(--admin-warning-border,#EDD095)]",
  danger:
    "bg-[var(--admin-danger-bg,#FEF2F2)] text-[var(--admin-danger-fg,#B91C1C)] border-[var(--admin-danger-border,#F5BCBC)]",
  info:
    "bg-[var(--admin-info-bg,#F0F7FC)] text-[var(--admin-info-fg,#0369A1)] border-[var(--admin-info-border,#B8D9EE)]",
  purple:
    "bg-[var(--admin-accent-bg,#F5F3FF)] text-[var(--admin-accent-fg,#6D28D9)] border-[var(--admin-accent-border,#D8CEFC)]",
  neutral:
    "bg-[var(--admin-neutral-bg,#F2F0EB)] text-[var(--admin-neutral-fg,#3B4A44)] border-[var(--admin-neutral-border,#DCD9D0)]",
};

const DOT_COLOR: Record<BadgeTone, string> = {
  success: "bg-[var(--admin-success-fg,#146C36)]",
  warning: "bg-[var(--admin-warning-fg,#8A5300)]",
  danger: "bg-[var(--admin-danger-fg,#B91C1C)]",
  info: "bg-[var(--admin-info-fg,#0369A1)]",
  purple: "bg-[var(--admin-accent-fg,#6D28D9)]",
  neutral: "bg-[var(--admin-neutral-fg,#56645F)]",
};

export function StatusBadge({
  label,
  tone,
  className,
  pulse = false,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-4 whitespace-nowrap",
        TONE_SURFACE[tone],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full shrink-0",
          DOT_COLOR[tone],
          pulse && "animate-pulse motion-reduce:animate-none"
        )}
      />
      {label}
    </span>
  );
}
