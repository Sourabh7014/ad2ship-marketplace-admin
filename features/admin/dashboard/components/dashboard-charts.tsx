"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ComparisonBarItem {
  key: string;
  label: string;
  value: number | null;
  barClass: string;
}

/**
 * Slim directly labelled horizontal comparison bars drawn on a shared zero-based scale.
 * Missing (null) values preserve the numeric fallback while suppressing bar fills.
 */
export function KpiComparisonBars({ items }: { items: ComparisonBarItem[] }) {
  const validValues = items
    .map((item) => item.value)
    .filter((val): val is number => val !== null && Number.isFinite(val) && val >= 0);
  const allAvailable = validValues.length === items.length;
  const maxValue = allAvailable && validValues.length > 0 ? Math.max(...validValues) : 0;

  return (
    <div className="space-y-1.5 min-w-0">
      {items.map((item) => {
        const isAvailable =
          item.value !== null && Number.isFinite(item.value) && item.value >= 0;
        const pct =
          allAvailable && isAvailable && item.value !== null && item.value > 0 && maxValue > 0
            ? Math.min(100, Math.max(0, (item.value / maxValue) * 100))
            : 0;

        return (
          <div key={item.key} className="flex items-center gap-2 text-xs min-w-0">
            <div className="flex items-center gap-1.5 w-[104px] shrink-0 min-w-0">
              <span
                aria-hidden="true"
                className={cn("size-1.5 shrink-0 rounded-full", item.barClass)}
              />
              <span className="text-muted-foreground font-medium truncate">
                {item.label}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="flex-1 min-w-0 h-1.5 rounded-full bg-[var(--admin-surface-subtle)] border border-border/50 overflow-hidden pointer-events-none"
            >
              {pct > 0 && (
                <div
                  className={cn(
                    "h-full rounded-full admin-chart-bar motion-reduce:animate-none motion-reduce:transition-none",
                    item.barClass
                  )}
                  style={{ width: `${pct}%` }}
                />
              )}
            </div>
            <span className="min-w-[2.25rem] text-right font-semibold tabular-nums text-foreground shrink-0">
              {isAvailable ? item.value : 0}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Compact circular ring showing Active Products / Total Products share.
 * Suppresses percentage text when total is 0, missing, or active exceeds total.
 */
export function ProductsActiveRing({
  total,
  active,
}: {
  total: number | null;
  active: number | null;
}) {
  const hasValidShare =
    total !== null &&
    active !== null &&
    Number.isFinite(total) &&
    Number.isFinite(active) &&
    total > 0 &&
    active >= 0 &&
    active <= total;

  const size = 64;
  const strokeWidth = 6;
  const center = size / 2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const ratio = hasValidShare ? active / total : 0;
  const dashOffset = hasValidShare ? circumference * (1 - ratio) : circumference;
  const displayPct = hasValidShare ? Math.round(ratio * 100) : null;

  return (
    <div className="relative size-16 shrink-0 select-none pointer-events-none">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="size-16 pointer-events-none"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[var(--admin-neutral-border)] dark:text-[#2a3630]"
        />
        {hasValidShare && active > 0 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${center} ${center})`}
            className="text-[#146C36] dark:text-[#34D399] admin-chart-ring motion-reduce:transition-none"
          />
        )}
      </svg>
      {displayPct !== null && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xs font-semibold tabular-nums text-foreground">
            {displayPct}%
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Single zero-based comparison bar shared across Brand Access, New Brands, and Categories.
 * Never normalises a lone non-null count to itself.
 */
export function CatalogQueueScaleBar({
  value,
  sharedMax,
  hasComparableInputs,
  barClass,
}: {
  value: number | null;
  sharedMax: number;
  hasComparableInputs: boolean;
  barClass: string;
}) {
  const isAvailable =
    value !== null && Number.isFinite(value) && value >= 0;
  const pct =
    hasComparableInputs && isAvailable && value !== null && value > 0 && sharedMax > 0
      ? Math.min(100, Math.max(0, (value / sharedMax) * 100))
      : 0;

  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
        <span>Catalog pending scale</span>
        <span>
          {hasComparableInputs ? `Peak: ${sharedMax}` : "Partial data"}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="h-1.5 w-full rounded-full bg-[var(--admin-surface-subtle)] border border-border/50 overflow-hidden pointer-events-none"
      >
        {pct > 0 && (
          <div
            className={cn(
              "h-full rounded-full admin-chart-bar motion-reduce:animate-none motion-reduce:transition-none",
              barClass
            )}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export interface WorkloadSlice {
  id: string;
  label: string;
  count: number;
  strokeClass: string;
}

/**
 * 168px SVG donut chart for 2 to 5 active positive queues with centered pending total.
 * Uses exact unrounded shares with zero artificial minimum widths.
 */
export function WorkloadDonutChart({
  slices,
  total,
}: {
  slices: WorkloadSlice[];
  total: number;
}) {
  const size = 168;
  const strokeWidth = 18;
  const center = size / 2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const positiveSlices = slices.filter(
    (s) => Number.isFinite(s.count) && s.count > 0
  );

  const segments = positiveSlices.reduce<
    Array<WorkloadSlice & { length: number; angleDeg: number; nextFraction: number }>
  >((acc, slice) => {
    const prevFraction = acc.length > 0 ? acc[acc.length - 1].nextFraction : 0;
    const fraction = total > 0 ? slice.count / total : 0;
    const nextFraction = Math.min(1, prevFraction + fraction);
    acc.push({
      ...slice,
      length: fraction * circumference,
      angleDeg: -90 + prevFraction * 360,
      nextFraction,
    });
    return acc;
  }, []);

  return (
    <div className="relative size-[168px] shrink-0 mx-auto md:mx-0 select-none pointer-events-none">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="size-[168px] pointer-events-none"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[var(--admin-surface-subtle)]"
        />
        {segments.map((seg) => (
          <circle
            key={seg.id}
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeDasharray={`${seg.length} ${circumference}`}
            transform={`rotate(${seg.angleDeg} ${center} ${center})`}
            className={cn(seg.strokeClass, "admin-chart-ring motion-reduce:transition-none")}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-5">
        <span className="text-[26px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
          {total}
        </span>
        <span className="text-[11px] font-medium text-muted-foreground mt-1.5">
          Open reviews
        </span>
      </div>
    </div>
  );
}
