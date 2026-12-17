"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, Plus, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { useUser } from "@/context/UserContext";
import { couponsAdminService } from "@/features/admin/coupons/api.service";
import { formatValidity } from "@/features/admin/settings/components/settings-shared";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { formatMoney } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { CouponFormDialog } from "./coupon-form-dialog";
import {
  COUPON_STATES,
  CouponStateBadge,
  FUNDING_LABEL,
  discountText,
  fundingText,
} from "./coupon-shared";
import type { CouponFunding, CouponState } from "@/types/coupons";

export function CouponsListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.COUPON_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.COUPON_MANAGE);

  const [state, setState] = React.useState<"ALL" | CouponState>(() => {
    const v = (searchParams?.get("state") || "").toUpperCase();
    return COUPON_STATES.some((s) => s.value === v) ? (v as CouponState) : "ALL";
  });
  const [fundedBy, setFundedBy] = React.useState<CouponFunding | "">(() => {
    const v = (searchParams?.get("fundedBy") || "").toUpperCase();
    return v in FUNDING_LABEL ? (v as CouponFunding) : "";
  });
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const q = useDebounce(search.trim(), 350);
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [creating, setCreating] = React.useState(false);

  useUrlQuerySync("/admin/coupons", {
    q,
    state: state === "ALL" ? null : state,
    fundedBy,
    page: page > 1 ? page : null,
  });

  const list = useAdminList(canView ? [q, state, fundedBy, page, limit].join("|") : null, () =>
    couponsAdminService.list({
      q: q || undefined,
      state: state === "ALL" ? undefined : state,
      fundedBy: fundedBy || undefined,
      page,
      limit,
    })
  );
  const alerts = useAdminList(canView ? "new-alerts" : null, () =>
    couponsAdminService.alerts({ seen: false, limit: 1 })
  );

  if (user && !canView)
    return <PermissionRequiredCard permission="coupon.read" description="to view coupons." />;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Marketing"
        title="Coupons"
        description="One order takes one coupon. Sellers who pay for a coupon have to agree first."
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
              <Link href="/admin/coupon-reports">
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                Reports
              </Link>
            </Button>
            <RefreshButton loading={list.loading} onClick={list.reload} />
            {canManage && (
              <Button type="button" size="sm" onClick={() => setCreating(true)} className="gap-1.5 rounded-lg">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New coupon
              </Button>
            )}
          </>
        }
      />

      {alerts.meta.total_items > 0 && (
        <Link
          href="/admin/coupon-reports#alerts"
          className="block rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300 hover:bg-amber-500/15"
        >
          {alerts.meta.total_items === 1
            ? "1 new budget alert. View it"
            : `${alerts.meta.total_items} new budget alerts. View them`}
        </Link>
      )}

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-col lg:flex-row lg:items-center gap-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search code or title"
          />
          <FilterTabGroup
            options={COUPON_STATES}
            value={state}
            onChange={(next) => {
              setState(next);
              setPage(1);
            }}
            ariaLabel="Filter coupons by state"
          />
          <FilterSelect
            value={fundedBy}
            onChange={(v) => {
              setFundedBy(v as CouponFunding | "");
              setPage(1);
            }}
            options={Object.entries(FUNDING_LABEL).map(([value, label]) => ({ value, label }))}
            allLabel="Paid by anyone"
            ariaLabel="Filter coupons by who pays"
          />
          <div className="lg:ml-auto">
            {list.data && !list.error && <TotalCount total={list.meta.total_items} label="Coupons" />}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}
        {!list.data || (list.error && list.items.length === 0) ? (
          list.loading && <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={TicketPercent} title="No coupons" description="No coupon matches this filter." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Coupon</TableHead>
                  <TableHead>Discount</TableHead>
                  <TableHead>Paid by</TableHead>
                  <TableHead className="text-right">Uses</TableHead>
                  <TableHead className="text-right">Budget</TableHead>
                  <TableHead>Valid</TableHead>
                  <TableHead>State</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((c) => (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/admin/coupons/${c.id}`)}
                  >
                    <TableCell className="max-w-[280px]">
                      <Link
                        href={`/admin/coupons/${c.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-sm font-semibold hover:underline"
                      >
                        {c.code}
                      </Link>
                      <div className="text-xs text-muted-foreground whitespace-normal">
                        {c.title}
                        {c.review && <div className="font-medium text-foreground">{c.suspended ? "Suspended" : c.review.replaceAll("_", " ")}</div>}
                        {c.isListed ? "" : " · private"}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {discountText(c)}
                      {c.minOrderValue !== null && (
                        <div className="text-xs text-muted-foreground">from {formatMoney(c.minOrderValue)}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{fundingText(c)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.usedCount}
                      {c.usageLimit !== null && <span className="text-muted-foreground"> / {c.usageLimit}</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.totalBudget === null ? "No limit" : formatMoney(c.totalBudget)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {formatValidity(c.startsAt, c.endsAt)}
                    </TableCell>
                    <TableCell>
                      <CouponStateBadge state={c.state} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="coupons"
        />
      )}

      {creating && (
        <CouponFormDialog
          coupon={null}
          onClose={() => setCreating(false)}
          onSaved={(c) => router.push(`/admin/coupons/${c.id}`)}
        />
      )}
    </div>
  );
}
