"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
import { FilePreviewDialog } from "@/components/admin/authenticated-media";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDateTime,
  getVerificationTone,
  isValidUuid,
} from "@/lib/admin-format";
import {
  getFieldErrorsMap,
  isAdminApiError,
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type {
  ApprovalStatus,
  BrandRequest,
  PaginationLink,
  PaginationMeta,
} from "@/types/admin";
import { cn } from "@/lib/utils";

const STATUS_TABS: { value: ApprovalStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

export function BrandRequestsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canQc = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);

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
    items: BrandRequest[];
    meta: PaginationMeta;
    link: PaginationLink;
    error: AdminApiError | null;
  } | null>(null);

  const [previewEvidence, setPreviewEvidence] =
    React.useState<BrandRequest | null>(null);

  const [decisionTarget, setDecisionTarget] = React.useState<{
    item: BrandRequest;
    mode: "APPROVED" | "REJECTED";
  } | null>(null);
  const [brandName, setBrandName] = React.useState("");
  const [brandId, setBrandId] = React.useState("");
  const [privateLabel, setPrivateLabel] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [takenBrandId, setTakenBrandId] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [modalError, setModalError] = React.useState<AdminApiError | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const reload = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!canQc || invalidSellerUuid) return;
    let active = true;

    catalogAdminService
      .listBrandRequests({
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
      qs ? `/admin/catalog/brand-requests?${qs}` : "/admin/catalog/brand-requests",
      { scroll: false }
    );
  }, [statusFilter, sellerIdFilter, page, limit, router]);

  const openDecisionModal = (
    item: BrandRequest,
    mode: "APPROVED" | "REJECTED"
  ) => {
    setDecisionTarget({ item, mode });
    setBrandName(item.proposedBrandName);
    setBrandId("");
    setPrivateLabel(false);
    setReason("");
    setTakenBrandId(null);
    setFieldErrors({});
    setModalError(null);
  };

  const submitDecision = async (overrideBrandId?: string) => {
    if (!decisionTarget) return;

    const isReject = decisionTarget.mode === "REJECTED";
    const trimmedReason = reason.trim();
    const trimmedBrandName = brandName.trim();
    const effectiveBrandId = (overrideBrandId ?? brandId).trim();
    const nextErrors: Record<string, string> = {};

    if (isReject && !trimmedReason) {
      nextErrors.reason = "Rejection reason is required.";
    } else if (trimmedReason.length > 1000) {
      nextErrors.reason = "Reason cannot exceed 1000 characters.";
    }

    if (!isReject) {
      if (effectiveBrandId && !isValidUuid(effectiveBrandId)) {
        nextErrors.brandId = "Brand ID must be a valid UUID.";
      }
      if (
        !effectiveBrandId &&
        trimmedBrandName &&
        (trimmedBrandName.length < 2 || trimmedBrandName.length > 150)
      ) {
        nextErrors.brandName = "Brand name must be between 2 and 150 characters.";
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setModalError(null);
    setTakenBrandId(null);
    setSubmitting(true);
    try {
      const sendBrandName =
        !isReject &&
        !effectiveBrandId &&
        trimmedBrandName &&
        trimmedBrandName !== decisionTarget.item.proposedBrandName
          ? trimmedBrandName
          : undefined;

      const res = await catalogAdminService.decideBrandRequest(
        decisionTarget.item.id,
        {
          status: decisionTarget.mode,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
          ...(sendBrandName ? { brandName: sendBrandName } : {}),
          ...(!isReject && effectiveBrandId
            ? { brandId: effectiveBrandId }
            : {}),
          ...(!isReject ? { privateLabel } : {}),
        }
      );
      toast.success(res.message || "Brand request decided.");
      setDecisionTarget(null);
      reload();
    } catch (err) {
      const parsed = parseAdminApiError(err);
      if (parsed.code === "BRAND_NAME_TAKEN" && parsed.details?.brandId) {
        setTakenBrandId(String(parsed.details.brandId));
        setModalError(parsed);
        toast.warning(parsed.message);
      } else {
        notifyAdminApiError(parsed);
        if (isAdminApiError(err)) {
          const fe = getFieldErrorsMap(err);
          if (parsed.code === "BRAND_NOT_FOUND" && !fe.brandId) {
            fe.brandId = parsed.message;
          }
          setFieldErrors(fe);
        }
        setModalError(parsed);
        if (
          parsed.code === "REQUEST_ALREADY_DECIDED" ||
          parsed.code === "STATUS_CHANGED"
        ) {
          setDecisionTarget(null);
          reload();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (user && !canQc) {
    return (
      <PermissionRequiredCard
        permission="catalog.qc"
        description="You need catalog.qc to review new brand requests."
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
        title="New Brand Requests"
        description="Create new brands, normalize proposed brand spellings, or link requests to existing active brands."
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
              ariaLabel="Filter new brand requests by status"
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
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No brand requests</EmptyTitle>
              <EmptyDescription>
                No new brand requests match the current filter.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proposed Brand</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Evidence</TableHead>
                    <TableHead>Status &amp; Result</TableHead>
                    <TableHead>Requested / Decided</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>
                        <div className="font-semibold text-foreground">
                          {req.proposedBrandName}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          Req ID: {req.id.slice(0, 8)}...
                        </div>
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
                        {req.evidenceUrl ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setPreviewEvidence(req)}
                            className="h-7 px-2.5 rounded-lg gap-1 text-xs"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            View Evidence
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            No evidence
                          </span>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1">
                          <StatusBadge
                            label={req.requestStatusLabel}
                            tone={getVerificationTone(req.requestStatus)}
                            pulse={req.requestStatus === "PENDING"}
                          />
                          {req.createdBrandId && (
                            <div className="text-[11px] font-mono text-muted-foreground">
                              Brand ID: {req.createdBrandId}
                            </div>
                          )}
                          {req.decisionReason && (
                            <div
                              className="text-xs text-muted-foreground max-w-[220px] truncate"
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
                              onClick={() => openDecisionModal(req, "APPROVED")}
                              className="rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openDecisionModal(req, "REJECTED")}
                              className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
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
                      <p className="font-semibold text-sm text-foreground truncate">
                        {req.proposedBrandName}
                      </p>
                      <Link
                        href={`/admin/sellers/${req.seller.id}`}
                        className="text-xs font-semibold text-primary hover:underline block truncate"
                      >
                        {req.seller.displayName}
                      </Link>
                    </div>
                    <StatusBadge
                      label={req.requestStatusLabel}
                      tone={getVerificationTone(req.requestStatus)}
                      pulse={req.requestStatus === "PENDING"}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>Req: {formatDateTime(req.createdAt)}</span>
                    {req.evidenceUrl ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewEvidence(req)}
                        className="h-7 px-2.5 rounded-lg gap-1 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        View Evidence
                      </Button>
                    ) : (
                      <span>No evidence</span>
                    )}
                  </div>

                  {req.createdBrandId && (
                    <p className="text-[11px] font-mono text-muted-foreground">
                      Brand ID: {req.createdBrandId}
                    </p>
                  )}

                  {req.decisionReason && (
                    <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-2.5 py-1.5 wrap-anywhere">
                      {req.decisionReason}
                    </p>
                  )}

                  {req.requestStatus === "PENDING" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openDecisionModal(req, "APPROVED")}
                        className="rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openDecisionModal(req, "REJECTED")}
                        className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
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

      <FilePreviewDialog
        open={Boolean(previewEvidence)}
        onOpenChange={(v) => !v && setPreviewEvidence(null)}
        title={
          previewEvidence
            ? `${previewEvidence.proposedBrandName} · Evidence`
            : "Brand Evidence"
        }
        subtitle={previewEvidence?.seller.displayName}
        filePath={
          previewEvidence
            ? previewEvidence.evidenceUrl ||
              catalogAdminService.getBrandRequestEvidencePath(previewEvidence.id)
            : null
        }
      />

      <Dialog
        open={Boolean(decisionTarget)}
        onOpenChange={(v) => !submitting && !v && setDecisionTarget(null)}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.mode === "REJECTED"
                ? "Reject Brand Request"
                : "Approve Brand Request"}
            </DialogTitle>
            <DialogDescription>
              Proposed: <strong>{decisionTarget?.item.proposedBrandName}</strong> by{" "}
              {decisionTarget?.item.seller.displayName}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitDecision();
            }}
            className="space-y-4"
          >
            {modalError && <ErrorBanner error={modalError} />}

            {takenBrandId && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Existing Brand Conflict Found</p>
                    <p className="mt-0.5">
                      An existing brand matches this name/slug (ID:{" "}
                      <code className="font-mono font-semibold">
                        {takenBrandId}
                      </code>
                      ). You can link this request directly to that existing brand.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={() => {
                    setBrandId(takenBrandId);
                    submitDecision(takenBrandId);
                  }}
                  className="bg-[#8A5300] hover:bg-[#6E4200] text-white rounded-lg gap-1.5 text-xs"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Link Existing Brand ({takenBrandId.slice(0, 8)}...) &amp; Approve
                </Button>
              </div>
            )}

            {decisionTarget?.mode === "APPROVED" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="br-name" className="text-xs font-semibold">
                    Approved Brand Spelling{" "}
                    <span className="text-muted-foreground font-normal">(2–150 chars)</span>
                  </Label>
                  <Input
                    id="br-name"
                    value={brandName}
                    onChange={(e) => {
                      setBrandName(e.target.value);
                      setFieldErrors((p) => ({ ...p, brandName: "" }));
                    }}
                    maxLength={150}
                    disabled={Boolean(brandId.trim())}
                    placeholder={decisionTarget.item.proposedBrandName}
                    aria-invalid={Boolean(fieldErrors.brandName)}
                  />
                  {fieldErrors.brandName && (
                    <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                      {fieldErrors.brandName}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="br-id" className="text-xs font-semibold">
                    Link to Existing Active Brand UUID{" "}
                    <span className="text-muted-foreground font-normal">(Optional)</span>
                  </Label>
                  <Input
                    id="br-id"
                    value={brandId}
                    onChange={(e) => {
                      setBrandId(e.target.value);
                      setFieldErrors((p) => ({ ...p, brandId: "" }));
                    }}
                    placeholder="Optional UUID — overrides creating a new brand"
                    className="font-mono text-xs"
                    aria-invalid={Boolean(fieldErrors.brandId)}
                  />
                  {fieldErrors.brandId && (
                    <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{fieldErrors.brandId}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Private Label Brand</p>
                    <p className="text-xs text-muted-foreground">
                      Makes this seller the exclusive owner; other sellers cannot request access.
                    </p>
                  </div>
                  <Switch
                    checked={privateLabel}
                    onCheckedChange={setPrivateLabel}
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="br-reason" className="text-xs font-semibold">
                  {decisionTarget?.mode === "REJECTED"
                    ? "Rejection Reason"
                    : "Approval Note"}{" "}
                  {decisionTarget?.mode === "REJECTED" ? (
                    <span className="text-[var(--admin-danger-fg)]">*</span>
                  ) : (
                    <span className="text-muted-foreground font-normal">(Optional)</span>
                  )}
                </Label>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {reason.length}/1000
                </span>
              </div>
              <Textarea
                id="br-reason"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setFieldErrors((p) => ({ ...p, reason: "" }));
                }}
                maxLength={1000}
                rows={3}
                placeholder={
                  decisionTarget?.mode === "REJECTED"
                    ? "Explain why this brand request was rejected..."
                    : "Optional note"
                }
                aria-invalid={Boolean(fieldErrors.reason)}
              />
              {fieldErrors.reason && (
                <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{fieldErrors.reason}</p>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setDecisionTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className={
                  decisionTarget?.mode === "REJECTED"
                    ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
                    : "bg-[#146C36] hover:bg-[#10572B] text-white"
                }
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {decisionTarget?.mode === "REJECTED"
                  ? "Confirm Reject"
                  : "Confirm Approve"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
