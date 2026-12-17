"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  MapPin,
  MapPinned,
  RefreshCw,
  SlidersHorizontal,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { AdminPageHeader } from "@/components/admin/page-header";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { ApproveWarehouseDialog } from "./approve-warehouse-dialog";
import { SameDayDecisionDialog } from "./same-day-decision-dialog";
import { ServiceAreasDialog } from "./service-areas-dialog";
import { warehouseAdminService } from "@/features/admin/warehouses/api.service";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatWeeklyOffDays,
  getOnboardingTone,
  getSameDayTone,
  getWarehouseStatusTone,
} from "@/lib/admin-format";
import {
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type {
  AdminWarehouse,
  PaginationLink,
  PaginationMeta,
  SameDayDecision,
  SameDayStatus,
} from "@/types/admin";
import { cn } from "@/lib/utils";

const SAME_DAY_TABS: { value: "ALL" | SameDayStatus; label: string }[] = [
  { value: "REQUESTED", label: "Same-Day Queue" },
  { value: "APPROVED", label: "Approved" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "REJECTED", label: "Rejected" },
  { value: "NOT_REQUESTED", label: "Not Requested" },
  { value: "ALL", label: "All Warehouses" },
];

export function WarehousesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canManage = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE
  );
  const canApprove = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_APPROVE);
  /** Before the seller is approved, approving the seller activates their warehouses. */
  const isApprovable = (wh: AdminWarehouse) =>
    canApprove &&
    wh.status === "PENDING_VERIFICATION" &&
    (!wh.seller || wh.seller.onboardingStatus === "APPROVED");

  const initialStatus = (
    searchParams?.get("sameDayStatus") || "REQUESTED"
  ).toUpperCase();
  const validInitial = SAME_DAY_TABS.some((t) => t.value === initialStatus)
    ? (initialStatus as "ALL" | SameDayStatus)
    : "REQUESTED";

  const [sameDayFilter, setSameDayFilter] = React.useState<
    "ALL" | SameDayStatus
  >(validInitial);
  const [page, setPage] = React.useState<number>(
    Math.max(1, Number(searchParams?.get("page") || 1) || 1)
  );
  const [limit, setLimit] = React.useState<number>(
    Math.min(100, Math.max(1, Number(searchParams?.get("limit") || 20) || 20))
  );
  const [refreshTick, setRefreshTick] = React.useState(0);

  const requestKey = `${canManage}:${sameDayFilter}:${page}:${limit}:${refreshTick}`;
  const [settled, setSettled] = React.useState<{
    key: string;
    items: AdminWarehouse[];
    meta: PaginationMeta;
    link: PaginationLink;
    error: AdminApiError | null;
  } | null>(null);

  const [decisionModal, setDecisionModal] = React.useState<{
    warehouse: AdminWarehouse;
    initialDecision: SameDayDecision;
  } | null>(null);

  const [approveTarget, setApproveTarget] =
    React.useState<AdminWarehouse | null>(null);

  const [areasModalWarehouse, setAreasModalWarehouse] =
    React.useState<AdminWarehouse | null>(null);

  const reload = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!canManage) return;
    let active = true;

    warehouseAdminService
      .listWarehouses({
        sameDayStatus: sameDayFilter === "ALL" ? undefined : sameDayFilter,
        page,
        limit,
      })
      .then((res) => {
        if (!active) return;
        setSettled({
          key: requestKey,
          items: res.items,
          meta: res.meta,
          link: res.link,
          error: null,
        });
      })
      .catch((err) => {
        if (!active) return;
        setSettled((prev) => ({
          key: requestKey,
          items: prev?.items ?? [],
          meta: prev?.meta ?? {
            total_pages: 1,
            total_items: 0,
            current_page: 1,
            per_page: limit,
          },
          link: prev?.link ?? { next: false, prev: false },
          error: parseAdminApiError(err),
        }));
      });

    return () => {
      active = false;
    };
  }, [canManage, sameDayFilter, page, limit, requestKey]);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (sameDayFilter !== "REQUESTED") params.set("sameDayStatus", sameDayFilter);
    if (page > 1) params.set("page", String(page));
    if (limit !== 20) params.set("limit", String(limit));
    const qs = params.toString();
    router.replace(qs ? `/admin/warehouses?${qs}` : "/admin/warehouses", {
      scroll: false,
    });
  }, [sameDayFilter, page, limit, router]);

  if (user && !canManage) {
    return (
      <PermissionRequiredCard
        permission="warehouse.same_day.manage"
        description="You need warehouse.same_day.manage permission to review warehouses, same-day requests, and service areas."
      />
    );
  }

  const loading = canManage && settled?.key !== requestKey;
  const warehouses = settled?.items ?? [];
  const meta: PaginationMeta = settled?.meta ?? {
    total_pages: 1,
    total_items: 0,
    current_page: 1,
    per_page: limit,
  };
  const link: PaginationLink = settled?.link ?? { next: false, prev: false };
  const error = settled?.key === requestKey ? settled.error : null;

  return (
    <div className="p-3 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Fulfillment"
        title="Warehouses & Same-Day Delivery"
        description="Review seller same-day delivery applications, set cutoff/capacity rules, and configure serviceable pincodes."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={reload}
            disabled={loading}
            className="h-9 px-3 gap-2 rounded-lg text-[13px] font-medium"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                loading && "animate-spin motion-reduce:animate-none"
              )}
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <FilterTabGroup
            options={SAME_DAY_TABS}
            value={sameDayFilter}
            onChange={(next) => {
              setSameDayFilter(next);
              setPage(1);
            }}
            ariaLabel="Filter warehouses by same-day status"
          />
          <div className="text-[13px] text-muted-foreground font-medium whitespace-nowrap">
            Total matching:{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {meta.total_items}
            </span>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner error={error} onRetry={reload} />}

      <Card className="border-border bg-card py-0 overflow-hidden">
        {loading ? (
          <div className="divide-y divide-border" aria-busy="true">
            <div className="px-4 py-2.5 bg-[var(--admin-surface-subtle)]">
              <Skeleton className="h-4 w-2/3 rounded-md" />
            </div>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="px-4 py-3.5 flex items-center gap-4">
                <Skeleton className="h-4 w-36 rounded-md shrink-0" />
                <Skeleton className="h-4 flex-1 rounded-md" />
                <Skeleton className="h-5 w-24 rounded-full shrink-0" />
              </div>
            ))}
          </div>
        ) : warehouses.length === 0 ? (
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <WarehouseIcon className="h-5 w-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No warehouses found</EmptyTitle>
              <EmptyDescription>
                {sameDayFilter === "REQUESTED"
                  ? "No pending same-day delivery requests right now."
                  : "No warehouses match the selected status filter."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Location &amp; Hours</TableHead>
                    <TableHead>Warehouse Status</TableHead>
                    <TableHead>Same-Day Status &amp; Rules</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {warehouses.map((wh) => {
                    const hasAction =
                      wh.sameDay.status === "REQUESTED" ||
                      wh.sameDay.status === "SUSPENDED" ||
                      wh.sameDay.status === "APPROVED";
                    const defaultDecision: SameDayDecision =
                      wh.sameDay.status === "APPROVED" ? "SUSPEND" : "APPROVE";

                    return (
                      <TableRow key={wh.id}>
                        <TableCell className="min-w-[160px] max-w-[230px] whitespace-normal">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-foreground break-words">
                              {wh.warehouseName}
                            </div>
                            <div className="text-xs font-mono text-muted-foreground">
                              {wh.code} · {wh.typeLabel}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="min-w-[150px] max-w-[220px] whitespace-normal">
                          {wh.seller ? (
                            <div className="space-y-1">
                              <Link
                                href={`/admin/sellers/${wh.seller.id}`}
                                className="font-semibold text-xs text-primary hover:underline block break-words"
                              >
                                {wh.seller.displayName}
                              </Link>
                              <StatusBadge
                                label={wh.seller.onboardingStatusLabel}
                                tone={getOnboardingTone(wh.seller.onboardingStatus)}
                              />
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="space-y-0.5 text-xs">
                            <div className="flex items-center gap-1.5 text-foreground">
                              <MapPin
                                className="h-3 w-3 text-muted-foreground shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                {wh.city}, {wh.state} ({wh.pincode})
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                              <Clock
                                className="h-3 w-3 text-muted-foreground shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                {wh.openTime}–{wh.closeTime} · Off:{" "}
                                {formatWeeklyOffDays(wh.weeklyOffDays)}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono tabular-nums">
                              {wh.latitude !== null && wh.longitude !== null
                                ? `${wh.latitude.toFixed(4)}, ${wh.longitude.toFixed(4)}`
                                : "No lat/lng"}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell>
                          <StatusBadge
                            label={wh.statusLabel}
                            tone={getWarehouseStatusTone(wh.status)}
                          />
                        </TableCell>

                        <TableCell>
                          <div className="space-y-1">
                            <StatusBadge
                              label={wh.sameDay.statusLabel}
                              tone={getSameDayTone(wh.sameDay.status)}
                              pulse={wh.sameDay.status === "REQUESTED"}
                            />
                            <div className="text-xs text-muted-foreground tabular-nums">
                              Cutoff:{" "}
                              <strong className="text-foreground">
                                {wh.sameDay.cutoff || "—"}
                              </strong>{" "}
                              · Cap:{" "}
                              <strong className="text-foreground">
                                {wh.sameDay.dailyCapacity ?? "—"}
                              </strong>{" "}
                              · Pack:{" "}
                              <strong className="text-foreground">
                                {wh.sameDay.handlingMinutes}m
                              </strong>
                            </div>
                            {wh.sameDay.decisionReason && (
                              <div
                                className="text-xs text-muted-foreground max-w-[240px] truncate"
                                title={wh.sameDay.decisionReason}
                              >
                                Note: {wh.sameDay.decisionReason}
                              </div>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {isApprovable(wh) && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setApproveTarget(wh)}
                                className="h-8 rounded-lg gap-1.5 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </Button>
                            )}
                            {hasAction && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setDecisionModal({
                                    warehouse: wh,
                                    initialDecision: defaultDecision,
                                  })
                                }
                                className="rounded-lg gap-1.5 text-xs"
                              >
                                <SlidersHorizontal
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Same-Day
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setAreasModalWarehouse(wh)}
                              className="rounded-lg gap-1.5 text-xs"
                            >
                              <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />
                              Service Areas
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="lg:hidden divide-y divide-border">
              {warehouses.map((wh) => {
                const hasAction =
                  wh.sameDay.status === "REQUESTED" ||
                  wh.sameDay.status === "SUSPENDED" ||
                  wh.sameDay.status === "APPROVED";
                const defaultDecision: SameDayDecision =
                  wh.sameDay.status === "APPROVED" ? "SUSPEND" : "APPROVE";

                return (
                  <div key={wh.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-foreground truncate">
                          {wh.warehouseName}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">
                          {wh.code} · {wh.city}, {wh.state} ({wh.pincode})
                        </p>
                      </div>
                      <StatusBadge
                        label={wh.sameDay.statusLabel}
                        tone={getSameDayTone(wh.sameDay.status)}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <StatusBadge
                        label={wh.statusLabel}
                        tone={getWarehouseStatusTone(wh.status)}
                      />
                      {wh.seller && (
                        <Link
                          href={`/admin/sellers/${wh.seller.id}`}
                          className="text-primary font-semibold hover:underline"
                        >
                          {wh.seller.displayName}
                        </Link>
                      )}
                    </div>

                    <div className="text-xs text-muted-foreground tabular-nums">
                      Hours: {wh.openTime}–{wh.closeTime} · Cutoff:{" "}
                      {wh.sameDay.cutoff || "—"} · Cap:{" "}
                      {wh.sameDay.dailyCapacity ?? "—"}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {isApprovable(wh) && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setApproveTarget(wh)}
                          className="h-8 rounded-lg gap-1.5 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Approve
                        </Button>
                      )}
                      {hasAction && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDecisionModal({
                              warehouse: wh,
                              initialDecision: defaultDecision,
                            })
                          }
                          className="rounded-lg gap-1.5 text-xs"
                        >
                          <SlidersHorizontal
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Same-Day
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setAreasModalWarehouse(wh)}
                        className="rounded-lg gap-1.5 text-xs"
                      >
                        <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />
                        Service Areas
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {!loading && meta.total_items > 0 && (
        <AdminPaginationBar
          meta={meta}
          link={link}
          onPageChange={setPage}
          onPageSizeChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="warehouses"
        />
      )}

      {approveTarget && (
        <ApproveWarehouseDialog
          warehouse={approveTarget}
          onClose={() => setApproveTarget(null)}
          onChanged={reload}
        />
      )}

      <SameDayDecisionDialog
        open={Boolean(decisionModal)}
        onOpenChange={(v) => !v && setDecisionModal(null)}
        warehouse={decisionModal?.warehouse ?? null}
        initialDecision={decisionModal?.initialDecision ?? "APPROVE"}
        onSubmit={async (warehouseId, body) => {
          try {
            const res = await warehouseAdminService.decideSameDay(
              warehouseId,
              body
            );
            toast.success(res.message || "Warehouse updated.");
            reload();
          } catch (err) {
            const parsed = notifyAdminApiError(err);
            if (parsed.code === "STATUS_CHANGED") {
              reload();
            }
            throw parsed;
          }
        }}
      />

      <ServiceAreasDialog
        open={Boolean(areasModalWarehouse)}
        onOpenChange={(v) => !v && setAreasModalWarehouse(null)}
        warehouse={areasModalWarehouse}
      />
    </div>
  );
}
