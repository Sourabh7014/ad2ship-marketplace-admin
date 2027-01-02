"use client";

import { useState } from "react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { formatMoney } from "@/lib/admin-format";
import { ordersAdminService } from "@/features/admin/orders/api.service";

const indiaDate = (daysAgo: number) =>
  new Date(Date.now() + 19800000 - daysAgo * 86400000).toISOString().slice(0, 10);
const rate = (count: number, total: number) =>
  total ? `${(count * 100 / total).toFixed(1)}%` : "—";

export function OrderPerformance({ refresh, finance }: { refresh: number; finance: boolean }) {
  const [from, setFrom] = useState(() => indiaDate(29));
  const [to, setTo] = useState(() => indiaDate(0));
  const valid = from && to && from <= to;
  const { data, error, loading, reload } = useAdminQuery(
    valid ? `orders:${from}:${to}:${finance}:${refresh}` : null,
    () => ordersAdminService.metrics(from, to).then(r => r.data),
  );

  return (
    <Card className="gap-3">
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Order performance</h2>
            <p className="text-xs text-muted-foreground">Orders placed in India time, excluding sandbox payments and simulated deliveries</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <label>From<Input type="date" className="mt-1" value={from} max={to} onChange={e => setFrom(e.target.value)} /></label>
            <label>To<Input type="date" className="mt-1" value={to} min={from} onChange={e => setTo(e.target.value)} /></label>
          </div>
        </div>
        {!valid && <p role="alert">Select a valid date range.</p>}
        {error && <ErrorBanner error={error} onRetry={reload} />}
        {loading && valid && <p role="status">Loading order totals…</p>}
        {data && valid && !error && (
          <>
            <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-5">
              {[
                ["Orders", data.orders],
                ["Quick only", data.quick],
                ["Standard only", data.standard],
                ["Mixed delivery", data.mixed],
                ["Cancelled orders", rate(data.cancelled, data.orders)],
                ["Gross merchandise value", formatMoney(data.gmv)],
                ["Average merchandise value", formatMoney(data.averageOrder)],
                ["Collected", formatMoney(data.collected)],
                ["COD collected", formatMoney(data.codCollected)],
                ["Prepaid collected", formatMoney(data.prepaidCollected)],
                ["Pending refunds", formatMoney(data.pendingRefunds)],
                ["Refunded", formatMoney(data.refunds)],
                ["Net collections", formatMoney(data.netCollected)],
                ["Customers", data.customers],
                ["Sellers", data.sellers],
                ["Delivered packages", data.delivered],
                ["On-time delivery", rate(data.onTime, data.timed)],
                ...(finance ? [["Recorded fees", formatMoney(data.bookedFees)]] : []),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <details className="text-xs leading-5 text-muted-foreground">
              <summary className="cursor-pointer">How these totals are calculated</summary>
              <p>Gross and average merchandise values use item totals before coupon discounts and delivery fees, including later cancellations. Customers and sellers are counted once. A cancelled order has all its packages cancelled.</p>
              <p>Collections include captured payments and collected COD. Net collections deduct processed refunds. Pending and processing refunds appear separately. Duplicate captures and their refunds are excluded. On-time delivery compares packages with both delivery and promise times.</p>
              {finance && <p>Recorded fees are order-linked commissions, fixed, collection and shipping fees from the seller ledger, less credits in those categories. A dash means no entries. Fees exclude taxes and do not measure profit.</p>}
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}
