"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Award,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  ShieldOff,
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
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDate,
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
  BrandAccess,
  PaginationLink,
  PaginationMeta,
} from "@/types/admin";
import { cn } from "@/lib/utils";

const STATUS_TABS: { value: ApprovalStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

export function BrandAccessView() {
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
  const [brandIdFilter, setBrandIdFilter] = React.useState(
    searchParams?.get("brandId") || ""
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
  const invalidBrandUuid =
    brandIdFilter.trim().length > 0 && !isValidUuid(brandIdFilter);

  const requestKey = `${canQc}:${statusFilter}:${sellerIdFilter.trim()}:${brandIdFilter.trim()}:${page}:${limit}:${refreshTick}`;
  const [settled, setSettled] = React.useState<{
    key: string;
    items: BrandAccess[];
    meta: PaginationMeta;
    link: PaginationLink;
    error: AdminApiError | null;
  } | null>(null);

  const [previewFile, setPreviewFile] = React.useState<{
    path: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const [decisionTarget, setDecisionTarget] = React.useState<{
    item: BrandAccess;
    mode: "APPROVED" | "REJECTED";
  } | null>(null);
  const [validUntil, setValidUntil] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [modalError, setModalError] = React.useState<AdminApiError | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [revokeTarget, setRevokeTarget] = React.useState<BrandAccess | null>(null);

  const reload = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!canQc || invalidSellerUuid || invalidBrandUuid) return;
    let active = true;

    catalogAdminService
      .listBrandAccess({
        status: statusFilter,
        sellerId: sellerIdFilter.trim() || undefined,
        brandId: brandIdFilter.trim() || undefined,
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
  }, [
    canQc,
    invalidSellerUuid,
    invalidBrandUuid,
    statusFilter,
    sellerIdFilter,
    brandIdFilter,
    page,
    limit,
    requestKey,
  ]);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "PENDING") params.set("status", statusFilter);
    if (sellerIdFilter.trim()) params.set("sellerId", sellerIdFilter.trim());
    if (brandIdFilter.trim()) params.set("brandId", brandIdFilter.trim());
    if (page > 1) params.set("page", String(page));
    if (limit !== 20) params.set("limit", String(limit));
    const qs = params.toString();
    router.replace(
      qs ? `/admin/catalog/brand-access?${qs}` : "/admin/catalog/brand-access",
      { scroll: false }
    );
  }, [statusFilter, sellerIdFilter, brandIdFilter, page, limit, router]);

  const openDecisionModal = (
    item: BrandAccess,
    mode: "APPROVED" | "REJECTED"
  ) => {
    setDecisionTarget({ item, mode });
    setValidUntil("");
    setReason("");
    setFieldErrors({});
    setModalError(null);
  };

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;

    const isReject = decisionTarget.mode === "REJECTED";
    const trimmedReason = reason.trim();
    const trimmedDate = validUntil.trim();
    const nextErrors: Record<string, string> = {};

    if (isReject && !trimmedReason) {
      nextErrors.reason = "Rejection reason is required.";
    } else if (trimmedReason.length > 1000) {
      nextErrors.reason = "Reason cannot exceed 1000 characters.";
    }

    if (!isReject && trimmedDate && !/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      nextErrors.validUntil = "Use YYYY-MM-DD date format.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await catalogAdminService.decideBrandAccess(
        decisionTarget.item.id,
        {
          status: decisionTarget.mode,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
          ...(!isReject && trimmedDate ? { validUntil: trimmedDate } : {}),
        }
      );
      toast.success(res.message || "Brand access request updated.");
      setDecisionTarget(null);
      reload();
    } catch (err) {
      const parsed = notifyAdminApiError(err);
      if (isAdminApiError(err)) {
        setFieldErrors(getFieldErrorsMap(err));
      }
      setModalError(parsed);
      if (
        parsed.code === "REQUEST_ALREADY_DECIDED" ||
        parsed.code === "STATUS_CHANGED"
      ) {
        setDecisionTarget(null);
        reload();
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (user && !canQc) {
    return (
      <PermissionRequiredCard
        permission="catalog.qc"
        description="You need catalog.qc to review brand access requests."
      />
    );
  }

  const loading =
    canQc && !invalidSellerUuid && !invalidBrandUuid && settled?.key !== requestKey;
  const requests = settled?.items ?? [];
  const meta: PaginationMeta = settled?.meta ?? {
    total_pages: 1,
    total_items: 0,
    current_page: 1,
    per_page: limit,
  };
  const link: PaginationLink = settled?.link ?? { next: false, prev: false };
  const error = settled?.key === requestKey ? settled.error : null;
  const hasFilters =
    statusFilter !== "PENDING" ||
    sellerIdFilter.trim().length > 0 ||
    brandIdFilter.trim().length > 0;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Catalog Moderation"
        title="Brand Access Requests"
        description="Verify seller trademark certificates and authorization letters to grant access to existing brands."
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
              ariaLabel="Filter brand access requests by status"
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
                    setBrandIdFilter("");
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

          <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
            <div>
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
            <div>
              <Input
                value={brandIdFilter}
                onChange={(e) => {
                  setBrandIdFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by Brand UUID"
                placeholder="Filter by Brand UUID (optional)"
                className="rounded-lg font-mono text-xs"
                aria-invalid={invalidBrandUuid}
              />
              {invalidBrandUuid && (
                <p className="text-[11px] text-destructive mt-1">Invalid UUID</p>
              )}
            </div>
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
                <Award className="h-5 w-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No brand access requests</EmptyTitle>
              <EmptyDescription>
                No brand authorization requests match the current filter.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Brand</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Proof Documents</TableHead>
                    <TableHead>Status &amp; Validity</TableHead>
                    <TableHead>Requested / Decided</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>
                        <div className="font-semibold text-foreground">
                          {req.brand.name}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {req.brand.id}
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
                        {req.proofDocuments.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            None attached
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {req.proofDocuments.map((doc) => (
                              <div
                                key={doc.id}
                                className="flex items-center gap-2 text-xs"
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setPreviewFile({
                                      path:
                                        doc.fileUrl ||
                                        catalogAdminService.getBrandAccessDocumentFilePath(
                                          req.id,
                                          doc.id
                                        ),
                                      title: `${req.brand.name} · ${doc.documentTypeLabel}`,
                                      subtitle: `${req.seller.displayName}${doc.expiryDate ? ` · Expires ${formatDate(doc.expiryDate)}` : ""}`,
                                    })
                                  }
                                  className="h-7 px-2.5 rounded-lg gap-1 text-xs"
                                >
                                  <Eye className="h-3 w-3" aria-hidden="true" />
                                  {doc.documentTypeLabel}
                                </Button>
                                {doc.expiryDate && (
                                  <span className="text-[11px] text-muted-foreground tabular-nums">
                                    Exp: {formatDate(doc.expiryDate)}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1">
                          <StatusBadge
                            label={req.approvalStatusLabel}
                            tone={getVerificationTone(req.approvalStatus)}
                            pulse={req.approvalStatus === "PENDING"}
                          />
                          {req.validUntil && (
                            <div className="text-xs text-muted-foreground tabular-nums">
                              Valid until:{" "}
                              <strong className="text-foreground">
                                {formatDate(req.validUntil)}
                              </strong>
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
                        {req.approvalStatus === "PENDING" ? (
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
                          req.approvalStatus === "APPROVED" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setRevokeTarget(req)}
                              className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                            >
                              <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Revoke
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">Decided</span>
                          )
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
                        {req.brand.name}
                      </p>
                      <Link
                        href={`/admin/sellers/${req.seller.id}`}
                        className="text-xs font-semibold text-primary hover:underline block truncate"
                      >
                        {req.seller.displayName}
                      </Link>
                    </div>
                    <StatusBadge
                      label={req.approvalStatusLabel}
                      tone={getVerificationTone(req.approvalStatus)}
                      pulse={req.approvalStatus === "PENDING"}
                    />
                  </div>

                  {req.proofDocuments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {req.proofDocuments.map((doc) => (
                        <Button
                          key={doc.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setPreviewFile({
                              path:
                                doc.fileUrl ||
                                catalogAdminService.getBrandAccessDocumentFilePath(
                                  req.id,
                                  doc.id
                                ),
                              title: `${req.brand.name} · ${doc.documentTypeLabel}`,
                              subtitle: `${req.seller.displayName}${doc.expiryDate ? ` · Expires ${formatDate(doc.expiryDate)}` : ""}`,
                            })
                          }
                          className="h-7 px-2.5 rounded-lg gap-1 text-xs"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          {doc.documentTypeLabel}
                        </Button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>Req: {formatDateTime(req.createdAt)}</span>
                    {req.validUntil && (
                      <span>Valid until: {formatDate(req.validUntil)}</span>
                    )}
                  </div>

                  {req.decisionReason && (
                    <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-2.5 py-1.5 wrap-anywhere">
                      {req.decisionReason}
                    </p>
                  )}

                  {req.approvalStatus === "PENDING" && (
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

                  {req.approvalStatus === "APPROVED" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setRevokeTarget(req)}
                        className="rounded-lg gap-1 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30"
                      >
                        <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Revoke access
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
        open={Boolean(previewFile)}
        onOpenChange={(v) => !v && setPreviewFile(null)}
        title={previewFile?.title || "Proof Document"}
        subtitle={previewFile?.subtitle}
        filePath={previewFile?.path || null}
      />

      <Dialog
        open={Boolean(decisionTarget)}
        onOpenChange={(v) => !submitting && !v && setDecisionTarget(null)}
      >
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.mode === "REJECTED"
                ? "Reject Brand Access"
                : "Approve Brand Access"}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget
                ? `${decisionTarget.item.brand.name} for ${decisionTarget.item.seller.displayName}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDecisionSubmit} className="space-y-4">
            {modalError && <ErrorBanner error={modalError} />}

            <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2">
              <FileText className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                The seller&apos;s current proof documents for this brand will be{" "}
                {decisionTarget?.mode === "REJECTED" ? "rejected" : "verified"}{" "}
                together with this decision.
              </span>
            </div>

            {decisionTarget?.mode === "APPROVED" && (
              <div className="space-y-1.5">
                <Label htmlFor="ba-valid-until" className="text-xs font-semibold">
                  Valid Until{" "}
                  <span className="text-muted-foreground font-normal">
                    (Optional YYYY-MM-DD)
                  </span>
                </Label>
                <Input
                  id="ba-valid-until"
                  type="date"
                  value={validUntil}
                  onChange={(e) => {
                    setValidUntil(e.target.value);
                    setFieldErrors((p) => ({ ...p, validUntil: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.validUntil)}
                />
                <p className="text-xs text-muted-foreground">
                  Leave empty to use the latest expiry date among proof documents (or no end date).
                </p>
                {fieldErrors.validUntil && (
                  <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                    {fieldErrors.validUntil}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="ba-reason" className="text-xs font-semibold">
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
                id="ba-reason"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setFieldErrors((p) => ({ ...p, reason: "" }));
                }}
                maxLength={1000}
                rows={3}
                placeholder={
                  decisionTarget?.mode === "REJECTED"
                    ? "Explain why authorization proof was rejected..."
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

      <ReasonDecisionDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(v) => !v && setRevokeTarget(null)}
        title="Revoke brand access"
        description={
          revokeTarget
            ? `${revokeTarget.brand.name} for ${revokeTarget.seller.displayName}`
            : ""
        }
        confirmLabel="Revoke access"
        variant="reject"
        reasonLabel="Reason"
        reasonPlaceholder="Why is this seller losing access to the brand?"
        reasonRequired
        maxLength={1000}
        notice="The access moves to Rejected with this reason, and the seller's live listings of this brand are paused."
        onSubmit={async (reason) => {
          if (!revokeTarget) return;
          try {
            const res = await catalogAdminService.revokeBrandAccess(revokeTarget.id, {
              reason,
            });
            toast.success(res.message || "Brand access revoked.");
            reload();
          } catch (err) {
            const parsed = parseAdminApiError(err);
            if (
              parsed.code === "BRAND_ACCESS_NOT_APPROVED" ||
              parsed.code === "BRAND_ACCESS_NOT_FOUND"
            ) {
              reload();
            }
            throw parsed;
          }
        }}
      />
    </div>
  );
}
