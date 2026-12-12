"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  FolderTree,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import { ApproveCategoryRequestDialog } from "@/features/admin/catalog/components/approve-category-request-dialog";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDateTime,
  getVerificationTone,
  isValidUuid,
} from "@/lib/admin-format";
import {
  isAdminApiError,
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type {
  ApprovalStatus,
  CategoryRequest,
  PaginationLink,
  PaginationMeta,
} from "@/types/admin";
import { cn } from "@/lib/utils";

const STATUS_TABS: { value: ApprovalStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

export function CategoryRequestsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canQc = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);
  const canPickParent = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);

  const initialStatus = (searchParams?.get("status") || "PENDING").toUpperCase();
  const validInitial = STATUS_TABS.some((t) => t.value === initialStatus)
    ? (initialStatus as ApprovalStatus)
    : "PENDING";

  const [statusFilter, setStatusFilter] =
    React.useState<ApprovalStatus>(validInitial);
  const [sellerIdFilter, setSellerIdFilter] = React.useState(
    searchParams?.get("sellerId") || ""
  );
  const [page, setPage] = React.useState<number>(
    Math.max(1, Number(searchParams?.get("page") || 1) || 1)
  );
  const [limit, setLimit] = React.useState<number>(
    Math.min(100, Math.max(1, Number(searchParams?.get("limit") || 20) || 20))
  );
  const [refreshTick, setRefreshTick] = React.useState(0);

  const invalidSellerUuid =
    sellerIdFilter.trim().length > 0 && !isValidUuid(sellerIdFilter);

  const requestKey = `${canQc}:${statusFilter}:${sellerIdFilter.trim()}:${page}:${limit}:${refreshTick}`;
  const [settled, setSettled] = React.useState<{
    key: string;
    items: CategoryRequest[];
    meta: PaginationMeta;
    link: PaginationLink;
    error: AdminApiError | null;
  } | null>(null);

  const [decisionTarget, setDecisionTarget] = React.useState<{
    item: CategoryRequest;
    mode: "APPROVED" | "REJECTED";
  } | null>(null);

  const reload = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!canQc || invalidSellerUuid) return;
    let active = true;

    catalogAdminService
      .listCategoryRequests({
        status: statusFilter,
        sellerId: sellerIdFilter.trim() || undefined,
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
  }, [canQc, invalidSellerUuid, statusFilter, sellerIdFilter, page, limit, requestKey]);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "PENDING") params.set("status", statusFilter);
    if (sellerIdFilter.trim()) params.set("sellerId", sellerIdFilter.trim());
    if (page > 1) params.set("page", String(page));
    if (limit !== 20) params.set("limit", String(limit));
    const qs = params.toString();
    router.replace(
      qs
        ? `/admin/catalog/category-requests?${qs}`
        : "/admin/catalog/category-requests",
      { scroll: false }
    );
  }, [statusFilter, sellerIdFilter, page, limit, router]);

  if (user && !canQc) {
    return (
      <PermissionRequiredCard
        permission="catalog.qc"
        description="You need catalog.qc to review category requests."
      />
    );
  }

  const loading = canQc && !invalidSellerUuid && settled?.key !== requestKey;
  const requests = settled?.items ?? [];
  const meta: PaginationMeta = settled?.meta ?? {
    total_pages: 1,
    total_items: 0,
    current_page: 1,
    per_page: limit,
  };
  const link: PaginationLink = settled?.link ?? { next: false, prev: false };
  const error = settled?.key === requestKey ? settled.error : null;
  const hasFilters = statusFilter !== "PENDING" || sellerIdFilter.trim().length > 0;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Catalog Moderation"
        title="Category Requests"
        description="Review seller proposals for new marketplace categories. Approving records the decision; the taxonomy team adds the category."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={reload}
            disabled={loading}
            className="gap-2 rounded-lg"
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

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterTabGroup
              options={STATUS_TABS}
              value={statusFilter}
              onChange={(next) => {
                setStatusFilter(next);
                setPage(1);
              }}
              ariaLabel="Filter category requests by status"
            />
            <div className="flex items-center gap-3 text-xs text-muted-foreground font-medium">
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStatusFilter("PENDING");
                    setSellerIdFilter("");
                    setPage(1);
                  }}
                  className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Clear filters
                </Button>
              )}
              <span>
                Total matching:{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {meta.total_items}
                </span>
              </span>
            </div>
          </div>

          <div className="max-w-sm">
            <Input
              value={sellerIdFilter}
              onChange={(e) => {
                setSellerIdFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Seller UUID"
              placeholder="Filter by Seller UUID (optional)"
              className="rounded-lg font-mono text-xs"
              aria-invalid={invalidSellerUuid}
            />
            {invalidSellerUuid && (
              <p className="text-[11px] text-destructive mt-1">Invalid UUID</p>
            )}
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner error={error} onRetry={reload} />}

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : requests.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderTree className="h-5 w-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No category requests</EmptyTitle>
              <EmptyDescription>
                No new category proposals match the current filter.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proposed Category</TableHead>
                    <TableHead>Parent Category</TableHead>
                    <TableHead>Rationale</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested / Decided</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell className="font-semibold text-foreground">
                        {req.proposedName}
                      </TableCell>

                      <TableCell>
                        {req.parentCategoryName ? (
                          <div className="text-xs">
                            <div className="font-semibold text-foreground">
                              {req.parentCategoryName}
                            </div>
                            {req.parentCategoryId && (
                              <div className="text-[11px] font-mono text-muted-foreground">
                                {req.parentCategoryId}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Root / Unspecified
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="max-w-[260px] whitespace-normal text-xs text-muted-foreground">
                        {req.rationale || "—"}
                      </TableCell>

                      <TableCell>
                        <Link
                          href={`/admin/sellers/${req.seller.id}`}
                          className="font-semibold text-xs text-primary hover:underline block"
                        >
                          {req.seller.displayName}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {req.seller.legalName}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1">
                          <StatusBadge
                            label={req.requestStatusLabel}
                            tone={getVerificationTone(req.requestStatus)}
                            pulse={req.requestStatus === "PENDING"}
                          />
                          {req.decisionReason && (
                            <div
                              className="text-xs text-muted-foreground max-w-[200px] truncate"
                              title={req.decisionReason}
                            >
                              {req.decisionReason}
                            </div>
                          )}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="text-xs space-y-0.5 text-muted-foreground tabular-nums">
                          <div>Req: {formatDateTime(req.createdAt)}</div>
                          {req.decidedAt && (
                            <div>Dec: {formatDateTime(req.decidedAt)}</div>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right">
                        {req.requestStatus === "PENDING" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                setDecisionTarget({ item: req, mode: "APPROVED" })
                              }
                              className="rounded-lg gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setDecisionTarget({ item: req, mode: "REJECTED" })
                              }
                              className="rounded-lg gap-1 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Decided</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="lg:hidden divide-y divide-border/70">
              {requests.map((req) => (
                <div key={req.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-foreground wrap-anywhere">
                        {req.proposedName}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Parent:{" "}
                        <span className="text-foreground font-medium">
                          {req.parentCategoryName || "Root / Unspecified"}
                        </span>
                      </p>
                    </div>
                    <StatusBadge
                      label={req.requestStatusLabel}
                      tone={getVerificationTone(req.requestStatus)}
                      pulse={req.requestStatus === "PENDING"}
                    />
                  </div>

                  {req.rationale && (
                    <p className="text-xs text-muted-foreground wrap-anywhere">
                      {req.rationale}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <Link
                      href={`/admin/sellers/${req.seller.id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {req.seller.displayName}
                    </Link>
                    <span className="tabular-nums">
                      Req: {formatDateTime(req.createdAt)}
                    </span>
                  </div>

                  {req.decisionReason && (
                    <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-2.5 py-1.5 wrap-anywhere">
                      Note: {req.decisionReason}
                    </p>
                  )}

                  {req.requestStatus === "PENDING" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          setDecisionTarget({ item: req, mode: "APPROVED" })
                        }
                        className="rounded-lg gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDecisionTarget({ item: req, mode: "REJECTED" })
                        }
                        className="rounded-lg gap-1 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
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
          itemLabel="requests"
        />
      )}

      {decisionTarget?.mode === "APPROVED" && (
        <ApproveCategoryRequestDialog
          request={decisionTarget.item}
          canPickParent={canPickParent}
          onClose={() => setDecisionTarget(null)}
          onDone={reload}
        />
      )}

      <ReasonDecisionDialog
        open={decisionTarget?.mode === "REJECTED"}
        onOpenChange={(v) => !v && setDecisionTarget(null)}
        title={
          decisionTarget?.mode === "REJECTED"
            ? "Reject Category Request"
            : "Approve Category Request"
        }
        description={
          decisionTarget
            ? `Proposed category "${decisionTarget.item.proposedName}" by ${decisionTarget.item.seller.displayName}`
            : ""
        }
        confirmLabel={
          decisionTarget?.mode === "REJECTED"
            ? "Confirm Reject"
            : "Confirm Approve"
        }
        variant={decisionTarget?.mode === "REJECTED" ? "reject" : "approve"}
        reasonLabel={
          decisionTarget?.mode === "REJECTED"
            ? "Rejection Reason"
            : "Approval Note"
        }
        reasonPlaceholder={
          decisionTarget?.mode === "REJECTED"
            ? "Explain why this category proposal was rejected..."
            : "Optional note for the seller or taxonomy team..."
        }
        reasonRequired={decisionTarget?.mode === "REJECTED"}
        maxLength={1000}
        notice="The seller will see this rejection reason."
        onSubmit={async (reason) => {
          if (!decisionTarget) return;
          try {
            const res = await catalogAdminService.decideCategoryRequest(
              decisionTarget.item.id,
              {
                status: decisionTarget.mode,
                ...(reason ? { reason } : {}),
              }
            );
            toast.success(res.message || "Category request updated.");
            reload();
          } catch (err) {
            const parsed = notifyAdminApiError(err);
            if (
              isAdminApiError(err) &&
              (parsed.code === "REQUEST_ALREADY_DECIDED" ||
                parsed.code === "STATUS_CHANGED")
            ) {
              setDecisionTarget(null);
              reload();
            }
            throw parsed;
          }
        }}
      />
    </div>
  );
}
