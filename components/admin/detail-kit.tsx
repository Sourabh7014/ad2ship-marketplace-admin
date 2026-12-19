"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, humanizeEnum } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { AuditLog } from "@/types/admin";

export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
  contentClassName,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <Card className={cn("border-border bg-card py-4 sm:py-5 gap-4", className)}>
      <CardHeader className="px-4 sm:px-5 flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="space-y-1 min-w-0">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground">{title}</CardTitle>
          {description && (
            <p className="text-[13px] text-muted-foreground leading-relaxed">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </CardHeader>
      <CardContent className={cn("px-4 sm:px-5", contentClassName)}>{children}</CardContent>
    </Card>
  );
}

export interface DetailItem {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  /** Take the full row. */
  wide?: boolean;
}

export function DetailGrid({
  items,
  columns = 2,
}: {
  items: (DetailItem | false | "" | 0 | null | undefined)[];
  columns?: 2 | 3 | 4;
}) {
  const visible = items.filter(Boolean) as DetailItem[];
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-3.5 grid-cols-1 sm:grid-cols-2",
        columns === 3 && "lg:grid-cols-3",
        columns === 4 && "lg:grid-cols-4"
      )}
    >
      {visible.map((item) => (
        <div
          key={item.label}
          className={cn("min-w-0 space-y-0.5", item.wide && "sm:col-span-full")}
        >
          <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
          <dd
            className={cn(
              "text-sm font-medium text-foreground wrap-anywhere",
              item.mono && "font-mono text-[13px] font-normal"
            )}
          >
            {item.value === null || item.value === undefined || item.value === ""
              ? "—"
              : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ChangesPreview({ changes }: { changes: unknown }) {
  if (changes === null || changes === undefined) return null;
  if (typeof changes === "object" && Object.keys(changes as object).length === 0) return null;
  return (
    <details className="text-[11px]">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
        Changes
      </summary>
      <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-muted/60 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap wrap-anywhere">
        {JSON.stringify(changes, null, 2)}
      </pre>
    </details>
  );
}

/** Newest-first audit trail: who did what, when, and why. */
export function AuditLogList({
  logs,
  emptyText = "No history yet.",
}: {
  logs: AuditLog[];
  emptyText?: string;
}) {
  if (logs.length === 0) {
    return <p className="text-xs text-muted-foreground py-2">{emptyText}</p>;
  }
  return (
    <ol className="relative space-y-4 border-l border-border pl-5">
      {logs.map((log) => (
        <li key={log.id} className="relative space-y-1">
          <span
            aria-hidden="true"
            className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary"
          />
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-foreground">
              {humanizeEnum(log.action.replace(/[.\-]/g, "_"))}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {formatDateTime(log.createdAt)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {log.admin ? (
              <>
                by <span className="font-medium text-foreground">{log.admin.name}</span>
                {log.admin.email ? ` (${log.admin.email})` : ""}
              </>
            ) : (
              "by system"
            )}
            {log.entityType ? ` · ${humanizeEnum(log.entityType)}` : ""}
          </p>
          {log.reason && (
            <p className="text-xs text-foreground/90 bg-muted/40 rounded-md px-2 py-1 wrap-anywhere">
              {log.reason}
            </p>
          )}
          <ChangesPreview changes={log.changes} />
        </li>
      ))}
    </ol>
  );
}

export function HistoryCard({ logs }: { logs: AuditLog[] }) {
  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          History ({logs.length})
        </span>
      }
    >
      <AuditLogList logs={logs} />
    </SectionCard>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-[13px] font-medium">
      <Link href={href}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );
}

export function DetailSkeleton() {
  return (
    <div className="p-4 sm:p-6 max-w-[1500px] mx-auto space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-32 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}

export function InvalidIdCard({
  backHref,
  backLabel,
  what,
}: {
  backHref: string;
  backLabel: string;
  what: string;
}) {
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <BackLink href={backHref} label={backLabel} />
      <Card className="border-[var(--admin-danger-border)]">
        <CardContent className="py-10 text-center space-y-2">
          <AlertTriangle className="h-8 w-8 text-[var(--admin-danger-fg)] mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold">Invalid {what} ID</h2>
          <p className="text-[13px] text-muted-foreground">The ID in the link is not a valid UUID.</p>
        </CardContent>
      </Card>
    </div>
  );
}
