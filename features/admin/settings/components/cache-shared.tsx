"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const UNITS = [
  { value: "days", size: 86_400 },
  { value: "hours", size: 3_600 },
  { value: "minutes", size: 60 },
  { value: "seconds", size: 1 },
] as const;

export type DurationUnit = (typeof UNITS)[number]["value"];

export interface Duration {
  amount: number;
  unit: DurationUnit;
}

/** 1800 → 30 minutes: the biggest unit that gives a whole number. */
export function toDuration(seconds: number): Duration {
  const unit = UNITS.find((u) => seconds >= u.size && seconds % u.size === 0) ?? UNITS[3];
  return { amount: seconds / unit.size, unit: unit.value };
}

export function toSeconds({ amount, unit }: Duration): number {
  return amount * UNITS.find((u) => u.value === unit)!.size;
}

export function durationText(seconds: number): string {
  const { amount, unit } = toDuration(seconds);
  return `${amount} ${amount === 1 ? unit.slice(0, -1) : unit}`;
}

/** 273456 → "3 days". */
export function roughDurationText(seconds: number): string {
  const unit = UNITS.find((u) => seconds >= u.size) ?? UNITS[3];
  return durationText(seconds - (seconds % unit.size));
}

/** The units somebody would write a duration between `min` and `max` in, smallest first. */
export function unitsBetween(min: number, max: number): DurationUnit[] {
  return UNITS.filter((u, i) => u.size <= max && (UNITS[i - 1]?.size ?? Infinity) > min)
    .map((u) => u.value)
    .reverse();
}

const METER_TONES = {
  accent: "text-primary dark:text-[#4a9bdc]",
  warning: "text-[var(--admin-warning-fg)]",
  danger: "text-[var(--admin-danger-fg)]",
};

/** A share from 0 to 1 as a bar. The text beside it has to say the number too. */
export function Meter({
  share,
  label,
  tone = "accent",
}: {
  share: number;
  label: string;
  tone?: keyof typeof METER_TONES;
}) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-current/20", METER_TONES[tone])}
    >
      <div
        className="admin-chart-bar h-full rounded-full bg-current"
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}
