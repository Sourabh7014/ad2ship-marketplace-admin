"use client";

import { useState } from "react";
import { Activity, AlertCircle, Clock3, Timer } from "lucide-react";
import { SectionCard } from "@/components/admin/detail-kit";
import { bucketLabel, failureRate, refreshedAt, type TrafficReport } from "../api-monitoring";

const count = (n: number) => n.toLocaleString("en-IN");

export function TrafficSummary({ report }: { report: TrafficReport }) {
  const { summary, slowMs, timeline, period } = report;
  const cards = [
    { title: "Requests", value: count(summary.requests), icon: Activity,
      hint: period === "DAY" ? "24 hours including this hour" : "Last 7 days including today" },
    { title: "Failures", value: count(summary.failed), icon: AlertCircle,
      hint: failureRate(summary) + " · " + count(summary.clientErrors) + " client · " + count(summary.serverErrors) + " server" },
    { title: "Average latency", value: count(summary.avgMs) + " ms", icon: Clock3,
      hint: count(summary.maxMs) + " ms maximum" },
    { title: "Slow requests", value: count(summary.slow), icon: Timer,
      hint: "At least " + count(slowMs) + " ms" },
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(({ title, value, icon: Icon, hint }) => (
          <article key={title} className="rounded-xl border bg-card p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              {title}<Icon className="size-4 shrink-0" aria-hidden />
            </div>
            <p className="my-1 break-words text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </article>
        ))}
      </div>
      {summary.requests > 0 && timeline.length > 0 && <TrafficTrend report={report} />}
    </>
  );
}

function TrafficTrend({ report }: { report: TrafficReport }) {
  const { period, timeline } = report;
  const [selected, setSelected] = useState<string>();
  const active = timeline.find(b => b.startsAt === selected) ?? timeline[timeline.length - 1];
  const peak = Math.max(1, ...timeline.map(b => b.requests));
  return (
    <SectionCard
      title="Request volume"
      description={period === "DAY" ? "Hourly in IST, including the current hour" : "Daily in IST, including today"}
      actions={
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-2 rounded-full bg-primary" />Requests
          <span className="ml-2 size-2 rounded-full bg-rose-500" />Failures
        </div>
      }
    >
      <div role="group" aria-label="Request volume by time in India" className="flex gap-2 text-[11px] text-muted-foreground">
        <div className="flex h-32 flex-col justify-between text-right tabular-nums">
          <span>{count(peak)}</span><span>0</span>
        </div>
        <div className="flex flex-1 gap-0.5 sm:gap-1">
          {timeline.map((bucket, index) => {
            const label = bucketLabel(bucket.startsAt, period);
            const height = (bucket.requests / peak) * 100;
            const description = refreshedAt(bucket.startsAt) + ", " + count(bucket.requests) + " requests, " + count(bucket.failed) + " failures";
            return (
              <button
                key={bucket.startsAt}
                type="button"
                className="group relative min-w-0 flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                aria-label={description}
                aria-pressed={active === bucket}
                onClick={() => setSelected(bucket.startsAt)}
                onMouseEnter={() => setSelected(bucket.startsAt)}
                onFocus={() => setSelected(bucket.startsAt)}
              >
                <span className="flex h-32 items-end justify-center border-y border-border bg-muted/40">
                  <span
                    className="flex w-full max-w-14 items-end overflow-hidden rounded-t-sm bg-primary/75 group-hover:bg-primary group-aria-pressed:bg-primary"
                    style={{ height: height + "%", minHeight: bucket.requests ? 2 : 0 }}
                  >
                    {bucket.failed > 0 && <span className="w-full min-h-px bg-rose-500" style={{ height: 100 * bucket.failed / bucket.requests + "%" }} />}
                  </span>
                </span>
                <span className="relative block h-6">
                  {(period === "WEEK" || index % 4 === 0) && (
                    <span className="absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap text-[10px] sm:text-xs">{label}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs tabular-nums text-muted-foreground">
        {refreshedAt(active.startsAt)} · {count(active.requests)} requests · {count(active.failed)} failures · {count(active.avgMs)} ms average
      </p>
    </SectionCard>
  );
}
