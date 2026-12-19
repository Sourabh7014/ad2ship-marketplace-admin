"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AdminPageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}

/** Consistent top header for admin dashboard pages with single semantic h1 and responsive actions. */
export function AdminPageHeader({
  title,
  description,
  eyebrow,
  backHref,
  backLabel = "Back",
  actions,
  className,
}: AdminPageHeaderProps) {
  return (
    <div className={cn("space-y-2.5", className)}>
      {backHref && (
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 px-2 gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <Link href={backHref}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {backLabel}
          </Link>
        </Button>
      )}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          {eyebrow && (
            <p className="text-xs font-semibold text-primary tracking-tight">
              {eyebrow}
            </p>
          )}
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-[-0.015em] leading-tight text-foreground text-balance">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-[var(--admin-body,var(--muted-foreground))] max-w-3xl leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
