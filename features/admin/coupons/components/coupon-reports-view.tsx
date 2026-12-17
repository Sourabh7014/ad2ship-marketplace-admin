"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BarChart3, BellRing, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterSelect, ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { useUser } from "@/context/UserContext";
import { couponsAdminService } from "@/features/admin/coupons/api.service";
import { useAdminList, useAdminQuery, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { fetchAdminFileBlob, notifyAdminApiError } from "@/lib/admin-api";
import { formatDate, formatDateTime, formatMoney } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { FUNDING_LABEL } from "./coupon-shared";
import type { CouponFunding, CouponReportTotals } from "@/types/coupons";

export function CouponReportsView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.COUPON_READ);
  const [from, setFrom] = React.useState(searchParams?.get("from") || "");
  const [to, setTo] = React.useState(searchParams?.get("to") || "");
  const [fundedBy, setFundedBy] = React.useState<CouponFunding | "">(() => {
    const v = (searchParams?.get("fundedBy") || "").toUpperCase();
    return v in FUNDING_LABEL ? (v as CouponFunding) : "";
  });
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [exporting, setExporting] = React.useState(false);

  useUrlQuerySync("/admin/coupon-reports", { from, to, fundedBy, page: page > 1 ? page : null });

  const filter = {
    from: from || undefined,
    to: to || undefined,
    fundedBy: fundedBy || undefined,
  };
  const filterKey = [from, to, fundedBy].join("|");
  const report = useAdminQuery(canView ? [filterKey, page, limit].join("|") : null, () =>
    couponsAdminService.report({ ...filter, page, limit })
  );
  const days = useAdminQuery(canView ? `days|${filterKey}` : null, () => couponsAdminService.reportDays(filter));

  if (user && !canView)
    return <PermissionRequiredCard permission="coupon.read" description="to view coupon reports." />;

  const download = async () => {
    setExporting(true);
    try {
      const { objectUrl } = await fetchAdminFileBlob(couponsAdminService.exportPath(filter));
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "coupon-report.csv";
      link.click();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setExporting(false);
    }
  };

  const totals = report.data?.data.totals;
  const rows = report.data?.data.coupons ?? [];
  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        backHref="/admin/coupons"
        backLabel="Coupons"
        title="Coupon reports"
        description="Recorded amounts of confirmed orders. These are not settlement amounts."
        actions={
          <>
            <RefreshButton loading={report.loading} onClick={report.reload} />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={download}
              disabled={exporting}
              className="gap-1.5 rounded-lg"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Export CSV
            </Button>
          </>
        }
      />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="report-from" className="text-[11px] text-muted-foreground">
              From
            </Label>
            <Input
              id="report-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className="h-9"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-to" className="text-[11px] text-muted-foreground">
              To
            </Label>
            <Input
              id="report-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className="h-9"
            />
          </div>
          <FilterSelect
            value={fundedBy}
            onChange={(v) => {
              setFundedBy(v as CouponFunding | "");
              setPage(1);
            }}
            options={Object.entries(FUNDING_LABEL).map(([value, label]) => ({ value, label }))}
            allLabel="Paid by anyone"
            ariaLabel="Filter by who pays"
          />
        </CardContent>
      </Card>

      {totals && !report.error && <Totals totals={totals} />}

      <SectionCard title="By coupon">
        {report.error && <ErrorBanner error={report.error} onRetry={report.reload} />}
        {!report.data || (report.error && rows.length === 0) ? (
          report.loading && <ListSkeleton />
        ) : rows.length === 0 ? (
          <ListEmpty icon={BarChart3} title="No coupon was used" description="Try other dates." />
        ) : (
          <div className="space-y-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Coupon</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Customers</TableHead>
                    <TableHead className="text-right">Eligible sales</TableHead>
                    <TableHead className="text-right">Gross discount</TableHead>
                    <TableHead className="text-right">Sellers paid</TableHead>
                    <TableHead className="text-right">Ad2Ship paid</TableHead>
                    <TableHead className="text-right">Given back</TableHead>
                    <TableHead className="text-right">Net discount</TableHead>
                    <TableHead className="text-right">Budget left</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.couponId}>
                      <TableCell className="max-w-[240px] whitespace-normal">
                        <Link href={`/admin/coupons/${r.couponId}`} className="font-mono text-sm font-semibold text-foreground hover:text-primary hover:underline">
                          {r.code}
                        </Link>
                        <div className="text-xs text-muted-foreground whitespace-normal">{r.title}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.orders}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.customers}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.eligibleSales)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.grossDiscount)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.sellerFunded)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.platformFunded)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.reversed)}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">{formatMoney(r.netDiscount)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.remainingBudget === null ? "No limit" : formatMoney(r.remainingBudget)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            <AdminPaginationBar
              meta={report.data!.meta}
              link={report.data!.link}
              onPageChange={setPage}
              onPageSizeChange={setLimit}
              itemLabel="coupons"
            />
          </div>
        )}
      </SectionCard>

      <SectionCard title="By day" description="Indian days, newest first.">
        {days.error && <ErrorBanner error={days.error} onRetry={days.reload} />}
        {!days.data || (days.error && days.data.data.days.length === 0) ? (
          days.loading && <ListSkeleton rows={3} />
        ) : days.data.data.days.length === 0 ? (
          <p className="text-sm text-muted-foreground">No coupon was used on these days.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Eligible sales</TableHead>
                  <TableHead className="text-right">Gross discount</TableHead>
                  <TableHead className="text-right">Given back</TableHead>
                  <TableHead className="text-right">Net discount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {days.data.data.days.map((d) => (
                  <TableRow key={d.day}>
                    <TableCell className="tabular-nums">{formatDate(d.day)}</TableCell>
                    <TableCell className="text-right tabular-nums">{d.orders}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(d.eligibleSales)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(d.grossDiscount)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(d.reversed)}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">{formatMoney(d.netDiscount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      {canView && <AlertsCard />}
    </div>
  );
}

function Totals({ totals }: { totals: CouponReportTotals }) {
  const items: { label: string; value: string; note?: string }[] = [
    { label: "Orders", value: String(totals.orders), note: `${totals.customers} customers` },
    { label: "Eligible sales", value: formatMoney(totals.eligibleSales) },
    {
      label: "Gross discount",
      value: formatMoney(totals.grossDiscount),
      note: totals.shippingDiscount ? `${formatMoney(totals.shippingDiscount)} of it on delivery` : undefined,
    },
    { label: "Sellers paid", value: formatMoney(totals.sellerFunded) },
    { label: "Ad2Ship paid", value: formatMoney(totals.platformFunded) },
    { label: "Given back", value: formatMoney(totals.reversed) },
    { label: "Net discount", value: formatMoney(totals.netDiscount) },
  ];
  return (
    <div className="space-y-2">
      <dl className="grid gap-3 grid-cols-2 sm:grid-cols-4 xl:grid-cols-7">
        {items.map((i) => (
          <div key={i.label} className="rounded-xl border border-border bg-card px-4 py-3 shadow-[var(--admin-card-shadow)] min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">{i.label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums wrap-anywhere text-foreground">{i.value}</dd>
            {i.note && <dd className="text-xs text-muted-foreground">{i.note}</dd>}
          </div>
        ))}
      </dl>
      {!totals.isBalanced && (
        <p className="text-sm font-medium text-[var(--admin-danger-fg)]">
          The funders&apos; parts do not add up to the discounts. Please tell the engineering team before using these numbers.
        </p>
      )}
    </div>
  );
}

function AlertsCard() {
  const [page, setPage] = React.useState(1);
  const [busy, setBusy] = React.useState<string | null>(null);
  const list = useAdminList(`alerts|${page}`, () => couponsAdminService.alerts({ page, limit: 10 }));

  const seen = async (id: string) => {
    setBusy(id);
    try {
      await couponsAdminService.markAlertSeen(id);
      list.reload();
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div id="alerts">
      <SectionCard title="Budget alerts" description="Raised once when a budget reaches one of the coupon's percentages.">
        {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}
        {!list.data || (list.error && list.items.length === 0) ? (
          list.loading && <ListSkeleton rows={3} />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={BellRing} title="No alerts" />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-border">
              {list.items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm">
                      <Link href={`/admin/coupons/${a.coupon.id}`} className="font-mono font-semibold hover:underline">
                        {a.coupon.code}
                      </Link>{" "}
                      has used {a.percent}% of: {a.budgetLabel}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatMoney(a.usedAmount)} of {formatMoney(a.limitAmount)} · {formatDateTime(a.createdAt)}
                    </p>
                  </div>
                  {a.seenAt ? (
                    <span className="text-xs text-muted-foreground">Seen</span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy === a.id}
                      onClick={() => seen(a.id)}
                      className="h-8 rounded-lg text-xs"
                    >
                      Mark as seen
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <AdminPaginationBar meta={list.meta} link={list.link} onPageChange={setPage} itemLabel="alerts" />
          </div>
        )}
      </SectionCard>
    </div>
  );
}
