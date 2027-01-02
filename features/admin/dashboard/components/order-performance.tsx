"use client";

import { useState } from "react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { formatMoney } from "@/lib/admin-format";
import { ordersAdminService } from "@/features/admin/orders/api.service";

const indiaDate = (daysAgo: number) =>
  new Date(Date.now() + 19800000 - daysAgo * 86400000).toISOString().slice(0, 10);
const rate = (count: number, total: number) =>
  total ? `${(count * 100 / total).toFixed(1)}%` : "—";

type Report = Awaited<ReturnType<typeof ordersAdminService.metrics>>["data"];
type Metric = [string, string | number | null, "INR"?];

function metrics(data: Report, finance: boolean): Metric[] {
  return [
    ["Orders", data.orders],
    ["Quick only", data.quick],
    ["Standard only", data.standard],
    ["Mixed delivery", data.mixed],
    ["Cancelled orders", rate(data.cancelled, data.orders)],
    ["Merchandise sales", data.sales, "INR"],
    ["Delivery charges", data.deliveryCharges, "INR"],
    ["Returned units", rate(data.returnedUnits, data.deliveredUnits)],
    ["Return to origin", rate(data.rto, data.rto + data.delivered)],
    ["Gross merchandise value", data.gmv, "INR"],
    ["Average merchandise value", data.averageOrder, "INR"],
    ["Collected", data.collected, "INR"],
    ["COD collected", data.codCollected, "INR"],
    ["Prepaid collected", data.prepaidCollected, "INR"],
    ["Pending refunds", data.pendingRefunds, "INR"],
    ["Refunded", data.refunds, "INR"],
    ["Net collections", data.netCollected, "INR"],
    ["Active customers", data.customers],
    ["Active sellers", data.sellers],
    ["Delivered packages", data.delivered],
    ["On-time delivery", rate(data.onTime, data.timed)],
    ...(finance ? [["Recorded fees", data.bookedFees, "INR"] as Metric] : []),
  ];
}

const show = (value: Metric[1], unit: Metric[2]) =>
  unit === "INR" ? formatMoney(value as number | null) : value;

function priorRange(from: string, to: string) {
  const first = Date.parse(from);
  const last = Date.parse(to);
  if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) return null;
  const start = new Date(first - (last - first) - 86400000);
  if (start.getUTCFullYear() < 1) return null;
  return [start.toISOString().slice(0, 10), new Date(first - 86400000).toISOString().slice(0, 10)];
}

// Only fixed metric names, ISO dates and numeric values go into the export.
function downloadTotals(from: string, to: string, totals: Metric[], prior: string[] | null, previous: Metric[]) {
  const rows = [
    ["Metric", "Unit", from + " to " + to, ...(prior ? [prior.join(" to ")] : [])],
    ...totals.map(([label, value, unit], index) => [
      label, unit ?? (typeof value === "string" ? "Rate" : "Count"), value,
      ...(prior ? [previous[index][1]] : []),
    ]),
  ];
  const csv = rows.map(row => row.map(v => v == null || v === "—" ? "" : String(v)).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], {type: "text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "order-performance-" + from + "-" + to + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OrderPerformance({ refresh, finance }: { refresh: number; finance: boolean }) {
  const [from, setFrom] = useState(() => indiaDate(29));
  const [to, setTo] = useState(() => indiaDate(0));
  const [page, setPage] = useState(1);
  const [compare, setCompare] = useState(false);
  const valid = from && to && from <= to;
  const { data, error, loading, reload } = useAdminQuery(
    valid ? `orders:${from}:${to}:${finance}:${refresh}:${page}` : null,
    () => ordersAdminService.metrics(from, to, page).then(r => r.data),
  );

  const prior = compare && valid ? priorRange(from, to) : null;
  const baseline = useAdminQuery(
    prior ? ["previous", ...prior, finance, refresh].join(":") : null,
    async () => (await ordersAdminService.metrics(prior![0], prior![1])).data,
  );
  const totals = data ? metrics(data, finance) : [];
  const previous = baseline.data && prior && !baseline.error ? metrics(baseline.data, finance) : [];

  return (
    <Card className="gap-3">
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Order performance</h2>
            <p className="text-xs text-muted-foreground">Orders placed in India time, excluding sandbox payments and simulated deliveries</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <label>From<Input type="date" className="mt-1" value={from} max={to} onChange={e => { setFrom(e.target.value); setPage(1); }} /></label>
            <label>To<Input type="date" className="mt-1" value={to} min={from} onChange={e => { setTo(e.target.value); setPage(1); }} /></label>
          </div>
        </div>
        {!valid && <p role="alert">Select a valid date range.</p>}
        {error && <ErrorBanner error={error} onRetry={reload} />}
        {loading && valid && <p role="status">Loading order totals…</p>}
        {data && valid && !error && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} />
                Compare with previous period {prior && "(" + prior.join(" to ") + ")"}
              </label>
              <Button size="sm" variant="outline" disabled={loading || (compare && !previous.length)}
                onClick={() => downloadTotals(from, to, totals, prior, previous)}>Export totals CSV</Button>
            </div>
            {compare && !prior && <p role="alert">Choose a later start date to compare.</p>}
            {prior && baseline.loading && <p role="status">Loading previous period…</p>}
            {prior && baseline.error && <ErrorBanner error={baseline.error} onRetry={baseline.reload} />}
            <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-5">
              {totals.map(([label, value, unit], i) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{show(value, unit)}</dd>
                  {previous[i] && <dd className="text-xs text-muted-foreground">Previous {show(previous[i][1], unit)}</dd>}
                </div>
              ))}
            </dl>
            <details className="text-xs leading-5 text-muted-foreground">
              <summary className="cursor-pointer">How these totals are calculated</summary>
              <p>Gross and average merchandise values use item totals before coupon discounts and delivery fees, including later cancellations. Customers and sellers are counted once. A cancelled order has all its packages cancelled.</p>
              <p>Merchandise sales include order lines after discounts, excluding cancellations and returns to origin, before refunds. Delivery charges are the original shipping fees on orders that were not fully cancelled. Active customers and sellers participated in placed orders during the selected period.</p>
              <p>Returned units count customer returns that passed inspection divided by delivered units. Return to origin counts completed returns to origin divided by delivered packages plus completed returns to origin. A dash means there is no denominator.</p>
              <p>Collections include captured payments and collected COD. Net collections deduct processed refunds. Pending and processing refunds appear separately. Duplicate captures and their refunds are excluded. On-time delivery compares packages with both delivery and promise times.</p>
              {finance && <p>Recorded fees are order-linked commissions, fixed, collection and shipping fees from the seller ledger, less credits in those categories. A dash means no entries. Fees exclude taxes and do not measure profit.</p>}
            </details>
            {(data.sellers > 0 || page > 1) && (
              <section className="space-y-3 border-t pt-4" aria-label="Seller performance">
                <h3 className="font-semibold">Seller performance</h3>
                <div className="overflow-x-auto">
                  <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
                    <thead className="text-xs text-muted-foreground">
                      <tr>{["Seller", "Sales", "Packages", "Cancelled", "Packed on time", "Returned units"].map(h =>
                        <th key={h} className="px-3 pb-2 first:pl-0 first:text-left">{h}</th>)}</tr>
                    </thead>
                    <tbody>{data.sellerPerformance.map(s =>
                      <tr key={s.id} className="border-t">
                        <th scope="row" className="py-2 pr-3 text-left font-medium">{s.seller}</th>
                        <td className="px-3">{formatMoney(s.sales)}</td>
                        <td className="px-3">{s.packages}</td>
                        <td className="px-3">{rate(s.cancelled, s.packages)}</td>
                        <td className="px-3">{rate(s.onTime, s.packed)}</td>
                        <td className="px-3">{rate(s.returnedUnits, s.deliveredUnits)}</td>
                      </tr>
                    )}</tbody>
                  </table>
                </div>
                {(page > 1 || data.sellers > 10) && (
                  <div className="flex items-center justify-end gap-3 text-xs">
                    <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                    Page {page}
                    <Button size="sm" variant="outline" disabled={page * 10 >= data.sellers} onClick={() => setPage(page + 1)}>Next</Button>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
