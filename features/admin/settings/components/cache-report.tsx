"use client";

import * as React from "react";
import { BarChart3 } from "lucide-react";
import { SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { ListEmpty, ListSkeleton } from "@/components/admin/list-kit";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminApiError } from "@/lib/admin-api";
import { formatCount, formatPercent } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { CacheHits, CacheReport, CacheReportPeriod } from "@/types/cache";
import { Meter } from "./cache-shared";

const PERIODS: { value: CacheReportPeriod; label: string }[] = [
  { value: "DAY", label: "Last 24 hours" },
  { value: "WEEK", label: "Last 7 days" },
];

const HOUR_MS = 3_600_000;
const IST_MS = 5.5 * HOUR_MS;

/** The API counts by the Indian clock, wherever the admin is. */
function indianTime(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "Asia/Kolkata" });
  return (time: number) => format.format(time);
}
const hourText = indianTime({ hour: "numeric", hour12: true });
const dayText = indianTime({ weekday: "short", day: "numeric", month: "short" });
const shortDayText = indianTime({ weekday: "short", day: "numeric" });

const totalOf = ({ hits, misses }: CacheHits) => hits + misses;

/** Cut off, not rounded: 100% only when nothing was missed. */
function hitRateText(counts: CacheHits): string {
  const total = totalOf(counts);
  return total ? formatPercent(Math.floor((counts.hits / total) * 1000) / 10) : "—";
}

const HITS = "bg-primary dark:bg-[#4a9bdc]";
const MISSES = "bg-[#979389] dark:bg-[#5f6b65]";

/** How many requests the cache answered. Both periods come along, so switching is instant. */
export function CacheReportCard({
  reports,
  error,
  onRetry,
  isOneServer,
}: {
  reports: Record<CacheReportPeriod, CacheReport> | null;
  error: AdminApiError | null;
  onRetry: () => void;
  /** Without Redis every server counts for itself. */
  isOneServer: boolean;
}) {
  const [period, setPeriod] = React.useState<CacheReportPeriod>("DAY");
  const report = reports?.[period];

  return (
    <SectionCard
      title="Hits and misses"
      description={`A hit is answered from the cache. A miss has to ask the database first.${
        isOneServer ? " Without Redis these are the numbers of one server, since it started." : ""
      }`}
      actions={
        <FilterTabGroup
          options={PERIODS}
          value={period}
          onChange={setPeriod}
          ariaLabel="Period of the report"
        />
      }
      contentClassName="space-y-6"
    >
      {error && <ErrorBanner error={error} onRetry={onRetry} />}
      {!report ? (
        !error && <ListSkeleton rows={3} />
      ) : report.timeline.every((slot) => totalOf(slot) === 0) ? (
        <ListEmpty
          icon={BarChart3}
          title="Nothing was counted yet"
          description="Open the shop once, then refresh this page."
        />
      ) : (
        <>
          <Totals report={report} />
          <HitsChart key={period} timeline={report.timeline} period={period} />
          <AreaRates areas={report.areas} />
        </>
      )}
    </SectionCard>
  );
}

function Totals({ report }: { report: CacheReport }) {
  const sum = (of: keyof CacheHits) => report.areas.reduce((n, area) => n + area[of], 0);
  const total = { hits: sum("hits"), misses: sum("misses") };
  const items = [
    { label: "Hit rate", value: hitRateText(total), note: "Higher is faster" },
    { label: "Hits", value: formatCount(total.hits), note: "From the cache" },
    { label: "Misses", value: formatCount(total.misses), note: "From the database" },
    {
      label: "Automatic refreshes",
      value: formatCount(report.refreshes),
      note: "After a product, price, stock or category was changed",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="min-w-0 rounded-xl border border-border px-4 py-3">
          <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 text-xl font-semibold text-foreground wrap-anywhere">{item.value}</dd>
          <dd className="text-xs text-muted-foreground">{item.note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Round steps from 0 to at least `highest`: at most four, never a fraction of a request. */
function axisTicks(highest: number): number[] {
  const rough = Math.max(1, highest / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, i) => i * step);
}

/** One column per hour or day, misses on top of hits. Reads with mouse, touch or arrow keys. */
function HitsChart({
  timeline,
  period,
}: {
  timeline: CacheReport["timeline"];
  period: CacheReportPeriod;
}) {
  const [active, setActive] = React.useState<number | null>(null);
  const isDay = period === "DAY";
  const slots = timeline.map(({ startsAt, hits, misses }) => {
    const start = Date.parse(startsAt);
    return {
      start,
      hits,
      misses,
      name: isDay
        ? `${dayText(start)}, ${hourText(start)} – ${hourText(start + HOUR_MS)}`
        : dayText(start),
      axisLabel: !isDay
        ? shortDayText(start)
        : ((start + IST_MS) / HOUR_MS) % 4 === 0
          ? hourText(start)
          : null,
    };
  });
  const ticks = axisTicks(Math.max(...slots.map(totalOf)));
  const top = ticks[ticks.length - 1];
  const shown = active === null ? null : slots[active];

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = slots.length - 1;
    const next = {
      ArrowLeft: Math.max(0, (active ?? slots.length) - 1),
      ArrowRight: Math.min(last, (active ?? -1) + 1),
      Home: 0,
      End: last,
      Escape: null,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
  };

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <LegendItem color={HITS} label="Hits" />
        <LegendItem color={MISSES} label="Misses" />
      </ul>

      <div className="grid grid-cols-[auto_1fr] gap-x-3 pt-2 text-[11px] leading-4 text-muted-foreground">
        <div
          aria-hidden="true"
          className="-my-2 flex flex-col-reverse justify-between text-right tabular-nums"
        >
          {ticks.map((tick) => (
            <span key={tick}>{formatCount(tick)}</span>
          ))}
        </div>

        <div
          role="group"
          tabIndex={0}
          aria-label={`Hits and misses per ${isDay ? "hour" : "day"}. The arrow keys go through them.`}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="relative h-44 min-w-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          {ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 border-t border-border"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {slots.map((slot, i) => (
              <div
                key={slot.start}
                onPointerEnter={() => setActive(i)}
                className={cn(
                  "flex h-full min-w-0 flex-1 items-end justify-center",
                  active === i && "bg-foreground/5"
                )}
              >
                {totalOf(slot) > 0 && (
                  <div
                    className="flex w-3/4 max-w-6 flex-col gap-0.5"
                    style={{ height: `${(totalOf(slot) / top) * 100}%` }}
                  >
                    {slot.misses > 0 && (
                      <div
                        className={cn("min-h-0.5 rounded-t-[4px]", MISSES)}
                        style={{ flexGrow: slot.misses }}
                      />
                    )}
                    {slot.hits > 0 && (
                      <div
                        className={cn("min-h-0.5", HITS, slot.misses === 0 && "rounded-t-[4px]")}
                        style={{ flexGrow: slot.hits }}
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {active !== null && shown && (
            <Tooltip
              slot={shown}
              at={((active + 0.5) / slots.length) * 100}
              above={(totalOf(shown) / top) * 100}
            />
          )}
        </div>

        <div aria-hidden="true" className="col-start-2 mt-1.5 flex min-w-0">
          {slots.map((slot) => (
            <span key={slot.start} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
              {slot.axisLabel}
            </span>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {shown &&
          `${shown.name}: ${formatCount(shown.hits)} hits, ${formatCount(shown.misses)} misses.`}
      </p>

      <details className="text-xs">
        <summary className="w-fit cursor-pointer select-none rounded text-muted-foreground hover:text-foreground">
          Show as a table
        </summary>
        <div className="mt-2 max-h-96 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isDay ? "Hour" : "Day"}</TableHead>
                <TableHead className="text-right">Hits</TableHead>
                <TableHead className="text-right">Misses</TableHead>
                <TableHead className="text-right">Hit rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...slots].reverse().map((slot) => (
                <TableRow key={slot.start}>
                  <TableCell className="tabular-nums">{slot.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(slot.hits)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCount(slot.misses)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{hitRateText(slot)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </details>
    </div>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("size-2.5 rounded-[3px]", color)} />
      {label}
    </li>
  );
}

/** `at` and `above` are percentages of the plot. It leans inwards at both ends, so it always fits. */
function Tooltip({
  slot,
  at,
  above,
}: {
  slot: CacheHits & { name: string };
  at: number;
  above: number;
}) {
  const rows = [
    { label: "Hits", value: formatCount(slot.hits), color: HITS },
    { label: "Misses", value: formatCount(slot.misses), color: MISSES },
    { label: "Hit rate", value: hitRateText(slot) },
  ];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-10 w-max space-y-1 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
      style={{
        left: `${at}%`,
        bottom: `calc(${above}% + 8px)`,
        transform: `translateX(-${at}%)`,
      }}
    >
      <p className="font-semibold">{slot.name}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn("size-2 rounded-[2px]", row.color)} />
          <span className="text-muted-foreground">{row.label}</span>
          <span className="ml-auto pl-4 font-semibold tabular-nums">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

function AreaRates({ areas }: { areas: CacheReport["areas"] }) {
  return (
    <div className="space-y-3">
      <h3 className="text-[13px] font-semibold text-foreground">Hit rate of each area</h3>
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {areas.map((area) => {
          const total = totalOf(area);
          return (
            <li key={area.area} className="min-w-0 space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="font-medium text-foreground">{area.label}</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {hitRateText(area)}
                </span>
              </div>
              <Meter share={total ? area.hits / total : 0} label={`${area.label}: hit rate`} />
              <p className="text-xs tabular-nums text-muted-foreground">
                {total
                  ? `${formatCount(area.hits)} of ${formatCount(total)} from the cache`
                  : "Not asked for in this time"}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
