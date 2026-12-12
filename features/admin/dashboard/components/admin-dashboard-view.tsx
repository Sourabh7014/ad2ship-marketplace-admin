"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Award,
  CheckCircle2,
  FolderTree,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDateTime,
  getCatalogStatusBadge,
  getOnboardingTone,
  getSameDayTone,
} from "@/lib/admin-format";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import { warehouseAdminService } from "@/features/admin/warehouses/api.service";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import {
  refundsAdminService,
  returnsAdminService,
} from "@/features/admin/orders/api.service";
import { payoutsAdminService } from "@/features/admin/payouts/api.service";
import type {
  AdminWarehouse,
  BrandAccess,
  BrandRequest,
  CategoryRequest,
  AdminProductListItem,
  SellerListItem,
} from "@/types/admin";

interface DashboardSnapshot {
  key: string;
  submittedSellers: SellerListItem[];
  submittedSellersCount: number | null;
  underReviewCount: number | null;
  needsCorrectionCount: number | null;
  pendingWarehouses: AdminWarehouse[];
  pendingWarehousesCount: number | null;
  approvedWarehousesCount: number | null;
  latestProducts: AdminProductListItem[];
  productsCount: number | null;
  activeProductsCount: number | null;
  brandAccessList: BrandAccess[];
  brandAccessCount: number | null;
  brandReqList: BrandRequest[];
  brandReqCount: number | null;
  categoryReqList: CategoryRequest[];
  categoryReqCount: number | null;
  returnsRequestedCount: number | null;
  refundsPendingCount: number | null;
  payoutsPendingCount: number | null;
  error: AdminApiError | null;
}

export function AdminDashboardView() {
  const { user } = useUser();

  const canKycRead = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
  const canWarehouse = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE
  );
  const canCatalogQc = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);
  const canOrders = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const canRefunds = hasAdminPermission(user, ADMIN_PERMISSIONS.REFUND_APPROVE);
  const canPayouts = hasAdminPermission(user, ADMIN_PERMISSIONS.PAYOUT_RELEASE);
  const hasUser = Boolean(user);
  const hasAnyQueue =
    canKycRead || canWarehouse || canCatalogQc || canOrders || canRefunds || canPayouts;

  const [refreshTick, setRefreshTick] = React.useState(0);
  const requestKey = `${hasUser}:${canKycRead}:${canWarehouse}:${canCatalogQc}:${canOrders}:${canRefunds}:${canPayouts}:${refreshTick}`;
  const [settled, setSettled] = React.useState<DashboardSnapshot | null>(null);

  const reload = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!hasUser) return;
    let active = true;

    const draft: DashboardSnapshot = {
      key: requestKey,
      submittedSellers: [],
      submittedSellersCount: null,
      underReviewCount: null,
      needsCorrectionCount: null,
      pendingWarehouses: [],
      pendingWarehousesCount: null,
      approvedWarehousesCount: null,
      latestProducts: [],
      productsCount: null,
      activeProductsCount: null,
      brandAccessList: [],
      brandAccessCount: null,
      brandReqList: [],
      brandReqCount: null,
      categoryReqList: [],
      categoryReqCount: null,
      returnsRequestedCount: null,
      refundsPendingCount: null,
      payoutsPendingCount: null,
      error: null,
    };

    const tasks: Promise<void>[] = [];

    if (canKycRead) {
      tasks.push(
        sellerKycService
          .listSellers({ onboardingStatus: "SUBMITTED", limit: 5 })
          .then((r) => {
            draft.submittedSellers = r.items;
            draft.submittedSellersCount = r.meta.total_items;
          }),
        sellerKycService
          .listSellers({ onboardingStatus: "UNDER_REVIEW", limit: 1 })
          .then((r) => {
            draft.underReviewCount = r.meta.total_items;
          }),
        sellerKycService
          .listSellers({ onboardingStatus: "NEEDS_CORRECTION", limit: 1 })
          .then((r) => {
            draft.needsCorrectionCount = r.meta.total_items;
          })
      );
    }

    if (canWarehouse) {
      tasks.push(
        warehouseAdminService
          .listWarehouses({ sameDayStatus: "REQUESTED", limit: 5 })
          .then((r) => {
            draft.pendingWarehouses = r.items;
            draft.pendingWarehousesCount = r.meta.total_items;
          }),
        warehouseAdminService
          .listWarehouses({ sameDayStatus: "APPROVED", limit: 1 })
          .then((r) => {
            draft.approvedWarehousesCount = r.meta.total_items;
          })
      );
    }

    if (canCatalogQc) {
      tasks.push(
        // No product QC queue any more: show the newest products and counts.
        catalogAdminService.listProducts({ limit: 5 }).then((r) => {
          draft.latestProducts = r.items;
          draft.productsCount = r.meta.total_items;
        }),
        catalogAdminService
          .listProducts({ status: "ACTIVE", limit: 1 })
          .then((r) => {
            draft.activeProductsCount = r.meta.total_items;
          }),
        catalogAdminService
          .listBrandAccess({ status: "PENDING", limit: 5 })
          .then((r) => {
            draft.brandAccessList = r.items;
            draft.brandAccessCount = r.meta.total_items;
          }),
        catalogAdminService
          .listBrandRequests({ status: "PENDING", limit: 5 })
          .then((r) => {
            draft.brandReqList = r.items;
            draft.brandReqCount = r.meta.total_items;
          }),
        catalogAdminService
          .listCategoryRequests({ status: "PENDING", limit: 5 })
          .then((r) => {
            draft.categoryReqList = r.items;
            draft.categoryReqCount = r.meta.total_items;
          })
      );
    }

    // Order and finance queues: a failure here leaves the count empty instead of failing
    // the whole dashboard.
    if (canOrders) {
      tasks.push(
        returnsAdminService
          .list({ status: "REQUESTED", limit: 1 })
          .then((r) => {
            draft.returnsRequestedCount = r.meta.total_items;
          })
          .catch(() => {})
      );
    }
    if (canRefunds) {
      tasks.push(
        refundsAdminService
          .list({ status: "PENDING", limit: 1 })
          .then((r) => {
            draft.refundsPendingCount = r.meta.total_items;
          })
          .catch(() => {})
      );
    }
    if (canPayouts) {
      tasks.push(
        payoutsAdminService
          .list({ status: "PENDING", limit: 1 })
          .then((r) => {
            draft.payoutsPendingCount = r.meta.total_items;
          })
          .catch(() => {})
      );
    }

    Promise.all(tasks)
      .then(() => {
        if (!active) return;
        setSettled(draft);
      })
      .catch((err) => {
        if (!active) return;
        setSettled({
          ...draft,
          error: parseAdminApiError(err),
        });
      });

    return () => {
      active = false;
    };
  }, [hasUser, canKycRead, canWarehouse, canCatalogQc, canOrders, canRefunds, canPayouts, requestKey]);

  const loading = !hasUser || settled?.key !== requestKey;
  const data = settled?.key === requestKey ? settled : null;

  const workloadItems = React.useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      count: number;
      href: string;
      barClass: string;
      dotClass: string;
    }> = [];

    if (canKycRead) {
      items.push({
        id: "kyc",
        label: "KYC Submitted",
        count: data?.submittedSellersCount ?? 0,
        href: "/admin/sellers?onboardingStatus=SUBMITTED",
        barClass: "bg-sky-500",
        dotClass: "bg-sky-500",
      });
    }
    if (canWarehouse) {
      items.push({
        id: "same-day",
        label: "Same-Day Queue",
        count: data?.pendingWarehousesCount ?? 0,
        href: "/admin/warehouses?sameDayStatus=REQUESTED",
        barClass: "bg-amber-500",
        dotClass: "bg-amber-500",
      });
    }
    if (canCatalogQc) {
      items.push(
        {
          id: "brand-access",
          label: "Brand Access",
          count: data?.brandAccessCount ?? 0,
          href: "/admin/catalog/brand-access?status=PENDING",
          barClass: "bg-fuchsia-500",
          dotClass: "bg-fuchsia-500",
        },
        {
          id: "brand-requests",
          label: "New Brands",
          count: data?.brandReqCount ?? 0,
          href: "/admin/catalog/brand-requests?status=PENDING",
          barClass: "bg-primary",
          dotClass: "bg-primary",
        },
        {
          id: "category-requests",
          label: "Categories",
          count: data?.categoryReqCount ?? 0,
          href: "/admin/catalog/category-requests?status=PENDING",
          barClass: "bg-cyan-500",
          dotClass: "bg-cyan-500",
        }
      );
    }

    if (canOrders) {
      items.push({
        id: "returns",
        label: "Returns to Review",
        count: data?.returnsRequestedCount ?? 0,
        href: "/admin/returns?status=REQUESTED",
        barClass: "bg-orange-500",
        dotClass: "bg-orange-500",
      });
    }
    if (canRefunds) {
      items.push({
        id: "refunds",
        label: "Refunds to Approve",
        count: data?.refundsPendingCount ?? 0,
        href: "/admin/refunds?status=PENDING",
        barClass: "bg-rose-500",
        dotClass: "bg-rose-500",
      });
    }
    if (canPayouts) {
      items.push({
        id: "payouts",
        label: "Payouts Pending",
        count: data?.payoutsPendingCount ?? 0,
        href: "/admin/payouts?status=PENDING",
        barClass: "bg-emerald-500",
        dotClass: "bg-emerald-500",
      });
    }

    return items;
  }, [canKycRead, canWarehouse, canCatalogQc, canOrders, canRefunds, canPayouts, data]);

  const totalPendingQueue = workloadItems.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Command Center"
        title="Operations Overview"
        description="Live queues for seller KYC, same-day approvals, catalog requests, returns, refunds and payouts."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={reload}
            disabled={loading}
            className="gap-2 rounded-lg border-border bg-card hover:bg-muted/70"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            Refresh Queues
          </Button>
        }
      />

      {data?.error && <ErrorBanner error={data.error} onRetry={reload} />}

      {!loading && !hasAnyQueue && (
        <Card className="border-border/80 bg-card shadow-xs">
          <CardContent className="py-10 text-center space-y-1">
            <p className="text-sm font-semibold text-foreground">
              No operation queues assigned to your role
            </p>
            <p className="text-xs text-muted-foreground">
              Contact a super admin if you need KYC, warehouse, or catalog review access.
            </p>
          </CardContent>
        </Card>
      )}

      {(canKycRead || canWarehouse || canCatalogQc) && (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {canKycRead && (
            <Link
              href="/admin/sellers?onboardingStatus=SUBMITTED"
              className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full border-border/80 bg-card py-5 shadow-xs transition-all group-hover:border-sky-500/40 group-hover:shadow-sm">
                <CardContent className="px-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      KYC Submitted
                    </span>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                    {loading ? (
                      <Skeleton className="h-9 w-14" />
                    ) : (
                      (data?.submittedSellersCount ?? 0)
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Under review:{" "}
                    <strong className="font-semibold text-foreground tabular-nums">
                      {data?.underReviewCount ?? 0}
                    </strong>{" "}
                    · Fix:{" "}
                    <strong className="font-semibold text-foreground tabular-nums">
                      {data?.needsCorrectionCount ?? 0}
                    </strong>
                  </p>
                </CardContent>
              </Card>
            </Link>
          )}

          {canWarehouse && (
            <Link
              href="/admin/warehouses?sameDayStatus=REQUESTED"
              className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full border-border/80 bg-card py-5 shadow-xs transition-all group-hover:border-amber-500/40 group-hover:shadow-sm">
                <CardContent className="px-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Same-Day Queue
                    </span>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Warehouse className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                    {loading ? (
                      <Skeleton className="h-9 w-14" />
                    ) : (
                      (data?.pendingWarehousesCount ?? 0)
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Active same-day:{" "}
                    <strong className="font-semibold text-foreground tabular-nums">
                      {data?.approvedWarehousesCount ?? 0}
                    </strong>
                  </p>
                </CardContent>
              </Card>
            </Link>
          )}

          {canCatalogQc && (
            <>
              <Link
                href="/admin/catalog/products"
                className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full border-border/80 bg-card py-5 shadow-xs transition-all group-hover:border-emerald-500/40 group-hover:shadow-sm">
                  <CardContent className="px-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Products
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                      {loading ? (
                        <Skeleton className="h-9 w-14" />
                      ) : (
                        (data?.productsCount ?? 0)
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Active:{" "}
                      <strong className="font-semibold text-foreground tabular-nums">
                        {data?.activeProductsCount ?? 0}
                      </strong>
                    </p>
                  </CardContent>
                </Card>
              </Link>

              <Link
                href="/admin/catalog/brand-access?status=PENDING"
                className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full border-border/80 bg-card py-5 shadow-xs transition-all group-hover:border-fuchsia-500/40 group-hover:shadow-sm">
                  <CardContent className="px-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Brand Access
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400">
                        <Award className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                      {loading ? (
                        <Skeleton className="h-9 w-14" />
                      ) : (
                        (data?.brandAccessCount ?? 0)
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">Authorization requests</p>
                  </CardContent>
                </Card>
              </Link>

              <Link
                href="/admin/catalog/brand-requests?status=PENDING"
                className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full border-border/80 bg-card py-5 shadow-xs transition-all group-hover:border-primary/40 group-hover:shadow-sm">
                  <CardContent className="px-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        New Brands
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                      {loading ? (
                        <Skeleton className="h-9 w-14" />
                      ) : (
                        (data?.brandReqCount ?? 0)
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">New brand proposals</p>
                  </CardContent>
                </Card>
              </Link>

              <Link
                href="/admin/catalog/category-requests?status=PENDING"
                className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full border-border/80 bg-card py-5 shadow-xs transition-all group-hover:border-cyan-500/40 group-hover:shadow-sm">
                  <CardContent className="px-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Categories
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                        <FolderTree className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                      {loading ? (
                        <Skeleton className="h-9 w-14" />
                      ) : (
                        (data?.categoryReqCount ?? 0)
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">Category proposals</p>
                  </CardContent>
                </Card>
              </Link>
            </>
          )}
        </div>
      )}

      {workloadItems.length > 0 && (
        <Card className="border-border/80 bg-card py-5 shadow-xs">
          <CardHeader className="px-5 pb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                Queue Workload Distribution
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time backlog share across your active moderation queues.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Total open reviews:</span>
              {loading ? (
                <Skeleton className="h-5 w-10" />
              ) : (
                <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-semibold text-foreground tabular-nums">
                  {totalPendingQueue}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="px-5 space-y-4">
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-3 w-full rounded-full" />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {workloadItems.map((item) => (
                    <Skeleton key={item.id} className="h-14 rounded-lg" />
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div
                  className="h-3 w-full overflow-hidden rounded-full bg-muted flex gap-0.5 p-0.5"
                  role="img"
                  aria-label={`Open queue breakdown totaling ${totalPendingQueue} pending reviews`}
                >
                  {totalPendingQueue === 0 ? (
                    <div className="h-full w-full rounded-full bg-emerald-500/25" />
                  ) : (
                    workloadItems
                      .filter((item) => item.count > 0)
                      .map((item) => {
                        const pct = (item.count / totalPendingQueue) * 100;
                        return (
                          <div
                            key={item.id}
                            className={`h-full first:rounded-l-full last:rounded-r-full transition-all ${item.barClass}`}
                            style={{ width: `${Math.max(pct, 3)}%` }}
                            title={`${item.label}: ${item.count} (${Math.round(pct)}%)`}
                          />
                        );
                      })
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
                  {workloadItems.map((item) => {
                    const share =
                      totalPendingQueue > 0
                        ? Math.round((item.count / totalPendingQueue) * 100)
                        : 0;
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="flex flex-col justify-between gap-1.5 rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5 transition-colors hover:bg-muted/70 hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`size-2 shrink-0 rounded-full ${item.dotClass}`}
                            aria-hidden="true"
                          />
                          <span className="text-[11px] font-medium text-muted-foreground truncate">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-base font-bold tabular-nums text-foreground">
                            {item.count}
                          </span>
                          <span className="text-[11px] tabular-nums text-muted-foreground">
                            {share}%
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {canKycRead && (
          <Card className="border-border/80 bg-card py-5 shadow-xs">
            <CardHeader className="px-5 pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold">
                Oldest Submitted Sellers
              </CardTitle>
              <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8">
                <Link href="/admin/sellers?onboardingStatus=SUBMITTED">
                  View Queue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="px-5 pt-3">
              {loading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-12 w-full rounded-lg" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ) : (data?.submittedSellers.length ?? 0) === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                  <CheckCircle2
                    className="h-5 w-5 text-emerald-500/80"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-medium text-muted-foreground">
                    No newly submitted sellers in the queue.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {data?.submittedSellers.map((s) => (
                    <Link
                      key={s.id}
                      href={`/admin/sellers/${s.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-lg hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {s.displayName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {s.legalName} ·{" "}
                          {formatDateTime(s.submittedAt || s.createdAt)}
                        </p>
                      </div>
                      <StatusBadge
                        label={s.onboardingStatusLabel}
                        tone={getOnboardingTone(s.onboardingStatus)}
                      />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {canWarehouse && (
          <Card className="border-border/80 bg-card py-5 shadow-xs">
            <CardHeader className="px-5 pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
              <CardTitle className="text-base font-semibold">
                Pending Same-Day Warehouses
              </CardTitle>
              <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8">
                <Link href="/admin/warehouses?sameDayStatus=REQUESTED">
                  View Queue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="px-5 pt-3">
              {loading ? (
                <div className="space-y-2.5">
                  <Skeleton className="h-12 w-full rounded-lg" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ) : (data?.pendingWarehouses.length ?? 0) === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                  <CheckCircle2
                    className="h-5 w-5 text-emerald-500/80"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-medium text-muted-foreground">
                    No warehouses awaiting same-day review.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {data?.pendingWarehouses.map((wh) => (
                    <Link
                      key={wh.id}
                      href="/admin/warehouses?sameDayStatus=REQUESTED"
                      className="flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-lg hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {wh.warehouseName} ({wh.code})
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {wh.seller?.displayName || "—"} · {wh.city}, {wh.state}
                        </p>
                      </div>
                      <StatusBadge
                        label={wh.sameDay.statusLabel}
                        tone={getSameDayTone(wh.sameDay.status)}
                      />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {canCatalogQc && (
          <>
            <Card className="border-border/80 bg-card py-5 shadow-xs">
              <CardHeader className="px-5 pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
                <CardTitle className="text-base font-semibold">
                  Latest Products
                </CardTitle>
                <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8">
                  <Link href="/admin/catalog/products">
                    View All <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="px-5 pt-3">
                {loading ? (
                  <div className="space-y-2.5">
                    <Skeleton className="h-12 w-full rounded-lg" />
                    <Skeleton className="h-12 w-full rounded-lg" />
                  </div>
                ) : (data?.latestProducts.length ?? 0) === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                    <PackageCheck
                      className="h-5 w-5 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-medium text-muted-foreground">
                      No products yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/60">
                    {data?.latestProducts.map((p) => (
                      <Link
                        key={p.id}
                        href={`/admin/catalog/products/${p.id}`}
                        className="flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-lg hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {p.title}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {p.brand.name} · {p.category.name} ·{" "}
                            {p.seller?.displayName || "—"}
                          </p>
                        </div>
                        <StatusBadge {...getCatalogStatusBadge(p)} />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/80 bg-card py-5 shadow-xs">
              <CardHeader className="px-5 pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
                <CardTitle className="text-base font-semibold">
                  Pending Brand &amp; Category Requests
                </CardTitle>
                <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8">
                  <Link href="/admin/catalog/brand-access">
                    Open Catalog <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="px-5 pt-3 space-y-2 text-xs">
                {loading ? (
                  <Skeleton className="h-24 w-full rounded-lg" />
                ) : (data?.brandAccessList.length ?? 0) === 0 &&
                  (data?.brandReqList.length ?? 0) === 0 &&
                  (data?.categoryReqList.length ?? 0) === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                    <CheckCircle2
                      className="h-5 w-5 text-emerald-500/80"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-medium text-muted-foreground">
                      No pending brand or category requests.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data?.brandAccessList.slice(0, 2).map((ba) => (
                      <Link
                        key={ba.id}
                        href="/admin/catalog/brand-access"
                        className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border/70 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="truncate font-medium text-foreground">
                          <span className="text-muted-foreground">Brand Access: </span>
                          {ba.brand.name} ({ba.seller.displayName})
                        </span>
                        <StatusBadge label="Pending" tone="warning" className="shrink-0" />
                      </Link>
                    ))}
                    {data?.brandReqList.slice(0, 2).map((br) => (
                      <Link
                        key={br.id}
                        href="/admin/catalog/brand-requests"
                        className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border/70 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="truncate font-medium text-foreground">
                          <span className="text-muted-foreground">New Brand: </span>
                          {br.proposedBrandName} ({br.seller.displayName})
                        </span>
                        <StatusBadge label="Pending" tone="warning" className="shrink-0" />
                      </Link>
                    ))}
                    {data?.categoryReqList.slice(0, 2).map((cr) => (
                      <Link
                        key={cr.id}
                        href="/admin/catalog/category-requests"
                        className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border/70 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="truncate font-medium text-foreground">
                          <span className="text-muted-foreground">Category: </span>
                          {cr.proposedName} ({cr.seller.displayName})
                        </span>
                        <StatusBadge label="Pending" tone="warning" className="shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
