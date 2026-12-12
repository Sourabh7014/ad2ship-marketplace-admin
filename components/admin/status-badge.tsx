"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { getToneClasses, type BadgeTone } from "@/lib/admin-format";

interface StatusBadgeProps {
  label: string;
  tone: BadgeTone;
  className?: string;
  pulse?: boolean;
}

export function StatusBadge({
  label,
  tone,
  className,
  pulse = false,
}: StatusBadgeProps) {
  const dotColor: Record<BadgeTone, string> = {
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-rose-500",
    info: "bg-sky-500",
    purple: "bg-fuchsia-500",
    neutral: "bg-muted-foreground",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        getToneClasses(tone),
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 rounded-full shrink-0",
          dotColor[tone],
          pulse && "animate-pulse motion-reduce:animate-none"
        )}
      />
      {label}
    </span>
  );
}
