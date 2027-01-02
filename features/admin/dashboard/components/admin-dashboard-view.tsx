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
import {
  CatalogQueueScaleBar,
  KpiComparisonBars,
  ProductsActiveRing,
  WorkloadDonutChart,
} from "./dashboard-charts";
import { WarehouseStock } from "./warehouse-stock";
import { OrderPerformance } from "./order-performance";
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
      rawCount: number | null;
      href: string;
      barClass: string;
      dotClass: string;
      strokeClass: string;
    }> = [];

    if (canKycRead) {
      const rawCount = data?.submittedSellersCount ?? null;
      items.push({
        id: "kyc",
        label: "KYC Submitted",
        count: rawCount ?? 0,
        rawCount,
        href: "/admin/sellers?onboardingStatus=SUBMITTED",
        barClass: "bg-[#0369A1] dark:bg-[#38BDF8]",
        dotClass: "bg-[#0369A1] dark:bg-[#38BDF8]",
        strokeClass: "text-[#0369A1] dark:text-[#38BDF8]",
      });
    }
    if (canWarehouse) {
      const rawCount = data?.pendingWarehousesCount ?? null;
      items.push({
        id: "same-day",
        label: "Same-Day Queue",
        count: rawCount ?? 0,
        rawCount,
        href: "/admin/warehouses?sameDayStatus=REQUESTED",
        barClass: "bg-[#C27803] dark:bg-[#FBBF24]",
        dotClass: "bg-[#C27803] dark:bg-[#FBBF24]",
        strokeClass: "text-[#C27803] dark:text-[#FBBF24]",
      });
    }
    if (canCatalogQc) {
      const accessRaw = data?.brandAccessCount ?? null;
      const brandReqRaw = data?.brandReqCount ?? null;
      const categoryReqRaw = data?.categoryReqCount ?? null;
      items.push(
        {
          id: "brand-access",
          label: "Brand Access",
          count: accessRaw ?? 0,
          rawCount: accessRaw,
          href: "/admin/catalog/brand-access?status=PENDING",
          barClass: "bg-[#7C3AED] dark:bg-[#A78BFA]",
          dotClass: "bg-[#7C3AED] dark:bg-[#A78BFA]",
          strokeClass: "text-[#7C3AED] dark:text-[#A78BFA]",
        },
        {
          id: "brand-requests",
          label: "New Brands",
          count: brandReqRaw ?? 0,
          rawCount: brandReqRaw,
          href: "/admin/catalog/brand-requests?status=PENDING",
          barClass: "bg-[#2A6CA5] dark:bg-[#62B7DF]",
          dotClass: "bg-[#2A6CA5] dark:bg-[#62B7DF]",
          strokeClass: "text-[#2A6CA5] dark:text-[#62B7DF]",
        },
        {
          id: "category-requests",
          label: "Categories",
          count: categoryReqRaw ?? 0,
          rawCount: categoryReqRaw,
          href: "/admin/catalog/category-requests?status=PENDING",
          barClass: "bg-[#0891B2] dark:bg-[#22D3EE]",
          dotClass: "bg-[#0891B2] dark:bg-[#22D3EE]",
          strokeClass: "text-[#0891B2] dark:text-[#22D3EE]",
        }
      );
    }

    if (canOrders) {
      const rawCount = data?.returnsRequestedCount ?? null;
      items.push({
        id: "returns",
        label: "Returns to Review",
        count: rawCount ?? 0,
        rawCount,
        href: "/admin/returns?status=REQUESTED",
        barClass: "bg-[#EA580C] dark:bg-[#FB923C]",
        dotClass: "bg-[#EA580C] dark:bg-[#FB923C]",
        strokeClass: "text-[#EA580C] dark:text-[#FB923C]",
      });
    }
    if (canRefunds) {
      const rawCount = data?.refundsPendingCount ?? null;
      items.push({
        id: "refunds",
        label: "Refunds to Approve",
        count: rawCount ?? 0,
        rawCount,
        href: "/admin/refunds?status=PENDING",
        barClass: "bg-[#B91C1C] dark:bg-[#F87171]",
        dotClass: "bg-[#B91C1C] dark:bg-[#F87171]",
        strokeClass: "text-[#B91C1C] dark:text-[#F87171]",
      });
    }
    if (canPayouts) {
      const rawCount = data?.payoutsPendingCount ?? null;
      items.push({
        id: "payouts",
        label: "Payouts Pending",
        count: rawCount ?? 0,
        rawCount,
        href: "/admin/payouts?status=PENDING",
        barClass: "bg-[#146C36] dark:bg-[#34D399]",
        dotClass: "bg-[#146C36] dark:bg-[#34D399]",
        strokeClass: "text-[#146C36] dark:text-[#34D399]",
      });
    }

    return items;
  }, [canKycRead, canWarehouse, canCatalogQc, canOrders, canRefunds, canPayouts, data]);

  const totalPendingQueue = workloadItems.reduce((sum, item) => sum + item.count, 0);
  const hasMissingWorkloadInput =
    !loading && workloadItems.some((item) => item.rawCount === null);
  const positiveWorkloadItems = hasMissingWorkloadInput
    ? []
    : workloadItems.filter((item) => item.count > 0);
  const showDonutChart =
    !loading &&
    !hasMissingWorkloadInput &&
    totalPendingQueue > 0 &&
    positiveWorkloadItems.length >= 2 &&
    positiveWorkloadItems.length <= 5;
  const maxWorkloadCount = hasMissingWorkloadInput
    ? 0
    : Math.max(0, ...workloadItems.map((item) => item.count));

  const catalogPendingValues = [
    data?.brandAccessCount ?? null,
    data?.brandReqCount ?? null,
    data?.categoryReqCount ?? null,
  ];
  const validCatalogPendingValues = catalogPendingValues.filter(
    (v): v is number => v !== null && Number.isFinite(v) && v >= 0
  );
  const hasComparableCatalogCounts =
    validCatalogPendingValues.length === catalogPendingValues.length;
  const catalogPendingPeak = hasComparableCatalogCounts
    ? Math.max(...validCatalogPendingValues)
    : 0;

  const visibleKpiCount =
    (canKycRead ? 1 : 0) + (canWarehouse ? 1 : 0) + (canCatalogQc ? 4 : 0);
  const kpiGridClass =
    visibleKpiCount === 1
      ? "grid-cols-1 max-w-md"
      : visibleKpiCount === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : visibleKpiCount === 4
          ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="p-3 sm:p-5 lg:p-6 space-y-5 max-w-[1600px] mx-auto">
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
            className="h-9 px-3 gap-2 rounded-lg text-[13px] font-medium bg-card hover:bg-muted"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            Refresh Queues
          </Button>
        }
      />

      {canKycRead && <WarehouseStock refresh={refreshTick} />}
      {canOrders && <OrderPerformance refresh={refreshTick} finance={canPayouts} />}

      {data?.error && <ErrorBanner error={data.error} onRetry={reload} />}

      {!loading && !hasAnyQueue && (
        <Card className="border-border bg-card">
          <CardContent className="py-10 text-center space-y-1">
            <p className="text-sm font-semibold text-foreground">
              No operation queues assigned to your role
            </p>
            <p className="text-[13px] text-muted-foreground">
              Contact a super admin if you need KYC, warehouse, or catalog review access.
            </p>
          </CardContent>
        </Card>
      )}

      {(canKycRead || canWarehouse || canCatalogQc) && (
        <div className={`grid gap-4 ${kpiGridClass}`}>
          {canKycRead && (
            <Link
              href="/admin/sellers?onboardingStatus=SUBMITTED"
              className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full min-w-0 border-border bg-card py-4 sm:py-5 transition-[border-color,box-shadow] duration-200 group-hover:border-primary/45 group-hover:shadow-[0_4px_12px_rgb(16_24_20/7%)] dark:group-hover:shadow-[0_4px_12px_rgb(0_0_0/30%)]">
                <CardContent className="px-4 sm:px-5 h-full flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[var(--admin-body,var(--muted-foreground))]">
                      KYC Submitted
                    </span>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--admin-info-border)] bg-[var(--admin-info-bg)] text-[var(--admin-info-fg)]">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="space-y-3">
                    <div className="text-[28px] sm:text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                      {loading ? (
                        <Skeleton className="h-7 w-14" />
                      ) : (
                        (data?.submittedSellersCount ?? 0)
                      )}
                    </div>
                    {loading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-full" />
                      </div>
                    ) : (
                      <KpiComparisonBars
                        items={[
                          {
                            key: "submitted",
                            label: "Submitted",
                            value: data?.submittedSellersCount ?? null,
                            barClass: "bg-[#0369A1] dark:bg-[#38BDF8]",
                          },
                          {
                            key: "under-review",
                            label: "Under review",
                            value: data?.underReviewCount ?? null,
                            barClass: "bg-[#D97706] dark:bg-[#FBBF24]",
                          },
                          {
                            key: "needs-correction",
                            label: "Fix",
                            value: data?.needsCorrectionCount ?? null,
                            barClass: "bg-[#B91C1C] dark:bg-[#F87171]",
                          },
                        ]}
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          )}

          {canWarehouse && (
            <Link
              href="/admin/warehouses?sameDayStatus=REQUESTED"
              className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="h-full min-w-0 border-border bg-card py-4 sm:py-5 transition-[border-color,box-shadow] duration-200 group-hover:border-primary/45 group-hover:shadow-[0_4px_12px_rgb(16_24_20/7%)] dark:group-hover:shadow-[0_4px_12px_rgb(0_0_0/30%)]">
                <CardContent className="px-4 sm:px-5 h-full flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] font-medium text-[var(--admin-body,var(--muted-foreground))]">
                      Same-Day Queue
                    </span>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] text-[var(--admin-warning-fg)]">
                      <Warehouse className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="space-y-3">
                    <div className="text-[28px] sm:text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                      {loading ? (
                        <Skeleton className="h-7 w-14" />
                      ) : (
                        (data?.pendingWarehousesCount ?? 0)
                      )}
                    </div>
                    {loading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-full" />
                      </div>
                    ) : (
                      <KpiComparisonBars
                        items={[
                          {
                            key: "requested",
                            label: "Requested",
                            value: data?.pendingWarehousesCount ?? null,
                            barClass: "bg-[#C27803] dark:bg-[#FBBF24]",
                          },
                          {
                            key: "active-same-day",
                            label: "Active same-day",
                            value: data?.approvedWarehousesCount ?? null,
                            barClass: "bg-[#146C36] dark:bg-[#34D399]",
                          },
                        ]}
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          )}

          {canCatalogQc && (
            <>
              <Link
                href="/admin/catalog/products"
                className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full min-w-0 border-border bg-card py-4 sm:py-5 transition-[border-color,box-shadow] duration-200 group-hover:border-primary/45 group-hover:shadow-[0_4px_12px_rgb(16_24_20/7%)] dark:group-hover:shadow-[0_4px_12px_rgb(0_0_0/30%)]">
                  <CardContent className="px-4 sm:px-5 h-full flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--admin-body,var(--muted-foreground))]">
                        Products
                      </span>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-fg)]">
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                      <div className="space-y-2 min-w-0">
                        <div className="text-[28px] sm:text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                          {loading ? (
                            <Skeleton className="h-7 w-14" />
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
                      </div>
                      {loading ? (
                        <Skeleton className="size-16 rounded-full shrink-0" />
                      ) : (
                        <ProductsActiveRing
                          total={data?.productsCount ?? null}
                          active={data?.activeProductsCount ?? null}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link
                href="/admin/catalog/brand-access?status=PENDING"
                className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full min-w-0 border-border bg-card py-4 sm:py-5 transition-[border-color,box-shadow] duration-200 group-hover:border-primary/45 group-hover:shadow-[0_4px_12px_rgb(16_24_20/7%)] dark:group-hover:shadow-[0_4px_12px_rgb(0_0_0/30%)]">
                  <CardContent className="px-4 sm:px-5 h-full flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--admin-body,var(--muted-foreground))]">
                        Brand Access
                      </span>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--admin-accent-border)] bg-[var(--admin-accent-bg)] text-[var(--admin-accent-fg)]">
                        <Award className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <div className="space-y-1.5">
                        <div className="text-[28px] sm:text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                          {loading ? (
                            <Skeleton className="h-7 w-14" />
                          ) : (
                            (data?.brandAccessCount ?? 0)
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">Authorization requests</p>
                      </div>
                      {loading ? (
                        <Skeleton className="h-4 w-full" />
                      ) : (
                        <CatalogQueueScaleBar
                          value={data?.brandAccessCount ?? null}
                          sharedMax={catalogPendingPeak}
                          hasComparableInputs={hasComparableCatalogCounts}
                          barClass="bg-[#7C3AED] dark:bg-[#A78BFA]"
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link
                href="/admin/catalog/brand-requests?status=PENDING"
                className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full min-w-0 border-border bg-card py-4 sm:py-5 transition-[border-color,box-shadow] duration-200 group-hover:border-primary/45 group-hover:shadow-[0_4px_12px_rgb(16_24_20/7%)] dark:group-hover:shadow-[0_4px_12px_rgb(0_0_0/30%)]">
                  <CardContent className="px-4 sm:px-5 h-full flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--admin-body,var(--muted-foreground))]">
                        New Brands
                      </span>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--admin-info-border)] bg-[var(--admin-info-bg)] text-primary">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <div className="space-y-1.5">
                        <div className="text-[28px] sm:text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                          {loading ? (
                            <Skeleton className="h-7 w-14" />
                          ) : (
                            (data?.brandReqCount ?? 0)
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">New brand proposals</p>
                      </div>
                      {loading ? (
                        <Skeleton className="h-4 w-full" />
                      ) : (
                        <CatalogQueueScaleBar
                          value={data?.brandReqCount ?? null}
                          sharedMax={catalogPendingPeak}
                          hasComparableInputs={hasComparableCatalogCounts}
                          barClass="bg-[#2A6CA5] dark:bg-[#62B7DF]"
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link
                href="/admin/catalog/category-requests?status=PENDING"
                className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full min-w-0 border-border bg-card py-4 sm:py-5 transition-[border-color,box-shadow] duration-200 group-hover:border-primary/45 group-hover:shadow-[0_4px_12px_rgb(16_24_20/7%)] dark:group-hover:shadow-[0_4px_12px_rgb(0_0_0/30%)]">
                  <CardContent className="px-4 sm:px-5 h-full flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[var(--admin-body,var(--muted-foreground))]">
                        Categories
                      </span>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-cyan-600/20 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">
                        <FolderTree className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <div className="space-y-1.5">
                        <div className="text-[28px] sm:text-[30px] font-semibold leading-none tracking-tight tabular-nums text-foreground">
                          {loading ? (
                            <Skeleton className="h-7 w-14" />
                          ) : (
                            (data?.categoryReqCount ?? 0)
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">Category proposals</p>
                      </div>
                      {loading ? (
                        <Skeleton className="h-4 w-full" />
                      ) : (
                        <CatalogQueueScaleBar
                          value={data?.categoryReqCount ?? null}
                          sharedMax={catalogPendingPeak}
                          hasComparableInputs={hasComparableCatalogCounts}
                          barClass="bg-[#0891B2] dark:bg-[#22D3EE]"
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </>
          )}
        </div>
      )}

      {workloadItems.length > 0 && (
        <Card className="min-w-0 border-border bg-card py-4 sm:py-5">
          <CardHeader className="px-4 sm:px-5 pb-3 border-b border-border flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5 min-w-0">
              <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
                <Activity className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                Queue Workload Distribution
              </CardTitle>
              <CardDescription className="text-[13px] text-muted-foreground">
                Real-time backlog share across your active moderation queues.
              </CardDescription>
            </div>
            {!showDonutChart && (
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground shrink-0">
                <span>Total open reviews:</span>
                {loading ? (
                  <Skeleton className="h-6 w-10 rounded-full" />
                ) : (
                  <span className="inline-flex items-center rounded-full border border-border bg-[var(--admin-surface-subtle)] px-2.5 py-0.5 font-semibold text-foreground tabular-nums">
                    {totalPendingQueue}
                  </span>
                )}
              </div>
            )}
          </CardHeader>
          <CardContent className="px-4 sm:px-5 pt-4 space-y-3">
            {loading ? (
              <div className="space-y-2.5">
                {workloadItems.map((item) => (
                  <Skeleton key={item.id} className="h-11 w-full rounded-lg" />
                ))}
              </div>
            ) : (
              <>
                {hasMissingWorkloadInput && (
                  <p className="text-xs font-medium text-[var(--admin-warning-fg)]">
                    Some queue counts could not be loaded — comparison bars and share percentages are paused until all queues respond.
                  </p>
                )}

                <div
                  className={
                    showDonutChart
                      ? "grid grid-cols-1 md:grid-cols-[200px_1fr] lg:grid-cols-[220px_1fr] gap-5 items-center"
                      : "w-full"
                  }
                >
                  {showDonutChart && (
                    <WorkloadDonutChart
                      slices={positiveWorkloadItems.map((item) => ({
                        id: item.id,
                        label: item.label,
                        count: item.count,
                        strokeClass: item.strokeClass,
                      }))}
                      total={totalPendingQueue}
                    />
                  )}

                  <div className="space-y-2 min-w-0">
                    {workloadItems.map((item) => {
                      const isAvailable =
                        item.rawCount !== null &&
                        Number.isFinite(item.rawCount) &&
                        item.rawCount >= 0;
                      const barPct =
                        !hasMissingWorkloadInput &&
                        isAvailable &&
                        item.count > 0 &&
                        maxWorkloadCount > 0
                          ? Math.min(100, Math.max(0, (item.count / maxWorkloadCount) * 100))
                          : 0;
                      const share =
                        !hasMissingWorkloadInput && isAvailable && totalPendingQueue > 0
                          ? Math.round((item.count / totalPendingQueue) * 100)
                          : 0;

                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          className="group min-w-0 flex flex-col gap-2 sm:grid sm:grid-cols-[minmax(160px,1.1fr)_minmax(110px,1.5fr)_auto] sm:items-center sm:gap-4 rounded-lg border border-border bg-card px-3.5 py-2.5 transition-colors hover:bg-[var(--admin-surface-subtle)]/75 hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`size-2.5 shrink-0 rounded-full ${item.dotClass}`}
                                aria-hidden="true"
                              />
                              <span className="text-[13px] font-medium text-foreground break-words">
                                {item.label}
                              </span>
                            </div>
                            <div className="flex items-baseline gap-2 shrink-0 sm:hidden tabular-nums">
                              <span className="text-sm font-semibold text-foreground">
                                {item.count}
                              </span>
                              <span className="text-xs font-medium text-muted-foreground min-w-[2.25rem] text-right">
                                {hasMissingWorkloadInput ? "—" : `${share}%`}
                              </span>
                            </div>
                          </div>

                          <div
                            aria-hidden="true"
                            className="h-2 w-full rounded-full bg-[var(--admin-surface-subtle)] border border-border/50 overflow-hidden pointer-events-none"
                          >
                            {barPct > 0 && (
                              <div
                                className={`h-full rounded-full admin-chart-bar motion-reduce:animate-none motion-reduce:transition-none ${item.barClass}`}
                                style={{ width: `${barPct}%` }}
                              />
                            )}
                          </div>

                          <div className="hidden sm:flex items-baseline justify-end gap-2.5 shrink-0 tabular-nums">
                            <span className="min-w-[2.25rem] text-right text-sm font-semibold text-foreground">
                              {item.count}
                            </span>
                            <span className="min-w-[2.75rem] text-right text-xs font-medium text-muted-foreground">
                              {hasMissingWorkloadInput ? "—" : `${share}%`}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:gap-5 grid-cols-1 lg:grid-cols-2">
        {canKycRead && (
          <Card className="min-w-0 border-border bg-card py-4 sm:py-5 overflow-hidden">
            <CardHeader className="px-4 sm:px-5 pb-3 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold text-foreground">
                Oldest Submitted Sellers
              </CardTitle>
              <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8 px-2.5 text-primary hover:text-primary shrink-0">
                <Link href="/admin/sellers?onboardingStatus=SUBMITTED">
                  View Queue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="px-4 sm:px-5 pt-2">
              {loading ? (
                <div className="space-y-2.5 py-2">
                  <Skeleton className="h-12 w-full rounded-lg" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ) : (data?.submittedSellers.length ?? 0) === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                  <CheckCircle2
                    className="h-5 w-5 text-[var(--admin-success-fg)]"
                    aria-hidden="true"
                  />
                  <p className="text-[13px] font-medium text-muted-foreground">
                    No newly submitted sellers in the queue.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {data?.submittedSellers.map((s) => (
                    <Link
                      key={s.id}
                      href={`/admin/sellers/${s.id}`}
                      className="flex min-w-0 items-start sm:items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-lg hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-medium text-foreground break-words">
                          {s.displayName}
                        </p>
                        <p className="text-xs text-muted-foreground break-words tabular-nums">
                          {s.legalName} ·{" "}
                          {formatDateTime(s.submittedAt || s.createdAt)}
                        </p>
                      </div>
                      <StatusBadge
                        label={s.onboardingStatusLabel}
                        tone={getOnboardingTone(s.onboardingStatus)}
                        className="shrink-0"
                      />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {canWarehouse && (
          <Card className="min-w-0 border-border bg-card py-4 sm:py-5 overflow-hidden">
            <CardHeader className="px-4 sm:px-5 pb-3 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold text-foreground">
                Pending Same-Day Warehouses
              </CardTitle>
              <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8 px-2.5 text-primary hover:text-primary shrink-0">
                <Link href="/admin/warehouses?sameDayStatus=REQUESTED">
                  View Queue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="px-4 sm:px-5 pt-2">
              {loading ? (
                <div className="space-y-2.5 py-2">
                  <Skeleton className="h-12 w-full rounded-lg" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ) : (data?.pendingWarehouses.length ?? 0) === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                  <CheckCircle2
                    className="h-5 w-5 text-[var(--admin-success-fg)]"
                    aria-hidden="true"
                  />
                  <p className="text-[13px] font-medium text-muted-foreground">
                    No warehouses awaiting same-day review.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {data?.pendingWarehouses.map((wh) => (
                    <Link
                      key={wh.id}
                      href="/admin/warehouses?sameDayStatus=REQUESTED"
                      className="flex min-w-0 items-start sm:items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-lg hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-medium text-foreground break-words">
                          {wh.warehouseName} ({wh.code})
                        </p>
                        <p className="text-xs text-muted-foreground break-words">
                          {wh.seller?.displayName || "—"} · {wh.city}, {wh.state}
                        </p>
                      </div>
                      <StatusBadge
                        label={wh.sameDay.statusLabel}
                        tone={getSameDayTone(wh.sameDay.status)}
                        className="shrink-0"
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
            <Card className="min-w-0 border-border bg-card py-4 sm:py-5 overflow-hidden">
              <CardHeader className="px-4 sm:px-5 pb-3 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-semibold text-foreground">
                  Latest Products
                </CardTitle>
                <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8 px-2.5 text-primary hover:text-primary shrink-0">
                  <Link href="/admin/catalog/products">
                    View All <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="px-4 sm:px-5 pt-2">
                {loading ? (
                  <div className="space-y-2.5 py-2">
                    <Skeleton className="h-12 w-full rounded-lg" />
                    <Skeleton className="h-12 w-full rounded-lg" />
                  </div>
                ) : (data?.latestProducts.length ?? 0) === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                    <PackageCheck
                      className="h-5 w-5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <p className="text-[13px] font-medium text-muted-foreground">
                      No products yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {data?.latestProducts.map((p) => (
                      <Link
                        key={p.id}
                        href={`/admin/catalog/products/${p.id}`}
                        className="flex min-w-0 items-start sm:items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-lg hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm font-medium text-foreground break-words">
                            {p.title}
                          </p>
                          <p className="text-xs text-muted-foreground break-words">
                            {p.brand.name} · {p.category.name} ·{" "}
                            {p.seller?.displayName || "—"}
                          </p>
                        </div>
                        <StatusBadge {...getCatalogStatusBadge(p)} className="shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0 border-border bg-card py-4 sm:py-5 overflow-hidden">
              <CardHeader className="px-4 sm:px-5 pb-3 border-b border-border flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base font-semibold text-foreground">
                  Pending Brand &amp; Category Requests
                </CardTitle>
                <Button asChild size="sm" variant="ghost" className="gap-1 text-xs h-8 px-2.5 text-primary hover:text-primary shrink-0">
                  <Link href="/admin/catalog/brand-access">
                    Open Catalog <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="px-4 sm:px-5 pt-3 space-y-2 text-[13px]">
                {loading ? (
                  <Skeleton className="h-24 w-full rounded-lg" />
                ) : (data?.brandAccessList.length ?? 0) === 0 &&
                  (data?.brandReqList.length ?? 0) === 0 &&
                  (data?.categoryReqList.length ?? 0) === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
                    <CheckCircle2
                      className="h-5 w-5 text-[var(--admin-success-fg)]"
                      aria-hidden="true"
                    />
                    <p className="text-[13px] font-medium text-muted-foreground">
                      No pending brand or category requests.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data?.brandAccessList.slice(0, 2).map((ba) => (
                      <Link
                        key={ba.id}
                        href="/admin/catalog/brand-access"
                        className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1 break-words font-medium text-foreground">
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
                        className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1 break-words font-medium text-foreground">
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
                        className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0 flex-1 break-words font-medium text-foreground">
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
