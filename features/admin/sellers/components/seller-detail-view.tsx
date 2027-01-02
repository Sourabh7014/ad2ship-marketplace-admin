"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Boxes,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  History,
  Landmark,
  Layers,
  Loader2,
  MapPin,
  Package,
  Play,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Warehouse as WarehouseIcon,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { FilePreviewDialog } from "@/components/admin/authenticated-media";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
import {
  DecideCategoryDialog,
  VerifyBankDialog,
  VerifyDocumentDialog,
  VerifyGstDialog,
} from "@/features/admin/sellers/components/seller-action-dialogs";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import { SellerAccountActions } from "@/features/admin/sellers/components/seller-account-actions";
import { SellerListingsTab } from "@/features/admin/sellers/components/seller-listings-tab";
import { SellerInventoryTab } from "@/features/admin/sellers/components/seller-inventory-tab";
import { SellerLedgerTab } from "@/features/admin/sellers/components/seller-ledger-tab";
import { ApproveWarehouseDialog } from "@/features/admin/warehouses/components/approve-warehouse-dialog";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  formatWeeklyOffDays,
  getAccountStatusTone,
  getOnboardingTone,
  getSameDayTone,
  getVerificationTone,
  getWarehouseStatusTone,
  isValidUuid,
} from "@/lib/admin-format";
import {
  isAdminApiError,
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type {
  BankAccount,
  Document,
  GstRegistration,
  RevealedBankAccount,
  SellerCategory,
  SellerDetail,
  Warehouse,
} from "@/types/admin";

interface SellerDetailViewProps {
  sellerId: string;
}

export function SellerDetailView({ sellerId }: SellerDetailViewProps) {
  const { user } = useUser();
  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
  const canReview = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_REVIEW);
  const canApprove = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_APPROVE);
  const canManageWarehouses = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE
  );
  const canManageSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_MANAGE);
  const canSeeLedger = hasAdminPermission(user, ADMIN_PERMISSIONS.PAYOUT_RELEASE);

  const validId = isValidUuid(sellerId);
  const [refreshTick, setRefreshTick] = React.useState(0);
  const requestKey = `${sellerId}:${canRead}:${refreshTick}`;

  const [settled, setSettled] = React.useState<{
    key: string;
    detail: SellerDetail | null;
    error: AdminApiError | null;
  } | null>(null);
  const [startingReview, setStartingReview] = React.useState(false);

  const [previewDoc, setPreviewDoc] = React.useState<Document | null>(null);

  const [revealedState, setRevealedState] = React.useState<{
    sellerId: string;
    byBankId: Record<string, RevealedBankAccount>;
  }>({ sellerId, byBankId: {} });
  const [revealingBankId, setRevealingBankId] = React.useState<string | null>(
    null
  );

  const [docModal, setDocModal] = React.useState<{
    doc: Document;
    mode: "VERIFIED" | "REJECTED";
  } | null>(null);
  const [bankModal, setBankModal] = React.useState<{
    bank: BankAccount;
    mode: "VERIFIED" | "REJECTED";
  } | null>(null);
  const [gstModal, setGstModal] = React.useState<{
    gst: GstRegistration;
    mode: "VERIFIED" | "REJECTED";
  } | null>(null);
  const [categoryModal, setCategoryModal] = React.useState<{
    category: SellerCategory;
    mode: "APPROVED" | "REJECTED";
  } | null>(null);

  const [correctionOpen, setCorrectionOpen] = React.useState(false);
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [approveWarehouse, setApproveWarehouse] = React.useState<Warehouse | null>(null);
  const [rejectOpen, setRejectOpen] = React.useState(false);

  const reloadSeller = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!validId || !canRead) return;
    let active = true;

    sellerKycService
      .getSeller(sellerId)
      .then((res) => {
        if (!active) return;
        setSettled({ key: requestKey, detail: res.data, error: null });
      })
      .catch((err) => {
        if (!active) return;
        setSettled((prev) => ({
          key: requestKey,
          detail: prev?.detail?.seller.id === sellerId ? prev.detail : null,
          error: parseAdminApiError(err),
        }));
      });

    return () => {
      active = false;
    };
  }, [sellerId, validId, canRead, requestKey]);

  const revealedBanks =
    revealedState.sellerId === sellerId ? revealedState.byBankId : {};

  const handleActionError = (err: unknown) => {
    const parsed = notifyAdminApiError(err);
    if (
      parsed.code === "STATUS_CHANGED" ||
      parsed.code === "DOCUMENT_NOT_LATEST" ||
      parsed.code === "BANK_ACCOUNT_ALREADY_REVIEWED" ||
      parsed.code === "BANK_ACCOUNT_REPLACED" ||
      parsed.code === "SELLER_STATUS_NOT_ALLOWED" ||
      parsed.code === "APPROVAL_BLOCKED" ||
      parsed.code === "REVIEW_NOT_STARTED"
    ) {
      reloadSeller();
    }
    throw parsed;
  };

  const handleStartReview = async () => {
    setStartingReview(true);
    try {
      const res = await sellerKycService.startReview(sellerId);
      toast.success(res.message || "Review started.");
      reloadSeller();
    } catch (err) {
      notifyAdminApiError(err);
      if (isAdminApiError(err) && err.code === "STATUS_CHANGED") {
        reloadSeller();
      }
    } finally {
      setStartingReview(false);
    }
  };

  const handleRevealBank = async (bankAccountId: string) => {
    if (revealedBanks[bankAccountId]) {
      setRevealedState((prev) => {
        const current = prev.sellerId === sellerId ? { ...prev.byBankId } : {};
        delete current[bankAccountId];
        return { sellerId, byBankId: current };
      });
      return;
    }

    setRevealingBankId(bankAccountId);
    try {
      const res = await sellerKycService.revealBankAccount(
        sellerId,
        bankAccountId
      );
      setRevealedState((prev) => ({
        sellerId,
        byBankId: {
          ...(prev.sellerId === sellerId ? prev.byBankId : {}),
          [bankAccountId]: res.data,
        },
      }));
      toast.success(
        res.message || "Bank account number revealed (logged in history)."
      );
      reloadSeller();
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setRevealingBankId(null);
    }
  };

  if (!validId) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
          <Link href="/admin/sellers">
            <ArrowLeft className="h-4 w-4" /> Back to Sellers
          </Link>
        </Button>
        <Card className="border-rose-200 dark:border-rose-900/50">
          <CardContent className="py-10 text-center space-y-2">
            <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto" />
            <h2 className="text-base font-bold">Invalid Seller ID</h2>
            <p className="text-xs text-muted-foreground">
              The seller ID must be a valid UUID.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission="seller.kyc.read"
        description="You need seller.kyc.read to inspect seller KYC details."
      />
    );
  }

  const loading = canRead && settled?.key !== requestKey;
  const detail =
    settled?.detail?.seller.id === sellerId ? settled.detail : null;
  const error = settled?.key === requestKey ? settled.error : null;

  if (loading && !detail) {
    return (
      <div className="p-6 max-w-[1500px] mx-auto space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
          <Link href="/admin/sellers">
            <ArrowLeft className="h-4 w-4" /> Back to Sellers
          </Link>
        </Button>
        <ErrorBanner error={error} onRetry={reloadSeller} />
      </div>
    );
  }

  if (!detail) return null;

  const {
    seller,
    owner,
    checklist,
    steps,
    missingDocuments,
    approvalBlockers,
    gstRegistrations,
    documents,
    bankAccounts,
    warehouses,
    categories,
    agreements,
    events,
  } = detail;

  const status = seller.onboardingStatus;
  const isDocAndGstOpen = status === "SUBMITTED" || status === "UNDER_REVIEW";
  const isSellerActionOpen = status === "SUBMITTED" || status === "UNDER_REVIEW";
  const canClickApprove =
    canApprove && status === "UNDER_REVIEW" && approvalBlockers.length === 0;

  const completedSteps = steps.filter((s) => s.done).length;
  const progressPct =
    steps.length > 0 ? Math.round((completedSteps / steps.length) * 100) : 0;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
          <Link href="/admin/sellers">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Sellers
          </Link>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={reloadSeller}
          disabled={loading}
          className="gap-2 rounded-lg"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden="true"
          />
          Reload
        </Button>
      </div>

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground wrap-anywhere">
                  {seller.displayName}
                </h1>
                <StatusBadge
                  label={seller.onboardingStatusLabel}
                  tone={getOnboardingTone(status)}
                  pulse={status === "SUBMITTED" || status === "UNDER_REVIEW"}
                />
                <StatusBadge
                  label={`Account: ${seller.accountStatusLabel || seller.accountStatus}`}
                  tone={getAccountStatusTone(seller.accountStatus)}
                />
                <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  Risk: {seller.riskLevel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <span>
                  Legal Name:{" "}
                  <strong className="text-foreground">{seller.legalName}</strong>
                </span>
                <span>Slug: {seller.slug}</span>
                <span className="wrap-anywhere">Email: {seller.email}</span>
                <span className="tabular-nums">Phone: {seller.phone}</span>
                {seller.pan && (
                  <span className="font-mono">PAN: {seller.pan}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground/80 tabular-nums">
                <span>Created: {formatDateTime(seller.createdAt)}</span>
                {seller.submittedAt && (
                  <span>Submitted: {formatDateTime(seller.submittedAt)}</span>
                )}
                {seller.approvedAt && (
                  <span>Approved: {formatDateTime(seller.approvedAt)}</span>
                )}
                {seller.decidedAt && (
                  <span>Decided: {formatDateTime(seller.decidedAt)}</span>
                )}
              </div>

              {seller.decisionReason && (
                <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-xs text-foreground/90 wrap-anywhere">
                  <span className="font-semibold">Decision Note: </span>
                  {seller.decisionReason}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canManageSeller && (
                <SellerAccountActions
                  sellerId={sellerId}
                  sellerName={seller.displayName}
                  accountStatus={seller.accountStatus}
                  onChanged={reloadSeller}
                />
              )}
              {canReview && status === "SUBMITTED" && (
                <Button
                  type="button"
                  onClick={handleStartReview}
                  disabled={startingReview}
                  className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg gap-1.5"
                >
                  {startingReview ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  )}
                  Start Review
                </Button>
              )}

              {canReview && isSellerActionOpen && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCorrectionOpen(true)}
                  className="border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/30 rounded-lg gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Request Correction
                </Button>
              )}

              {canApprove && isSellerActionOpen && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setRejectOpen(true)}
                    className="border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    disabled={!canClickApprove}
                    onClick={() => setApproveOpen(true)}
                    title={
                      status === "SUBMITTED"
                        ? "Start review before approving"
                        : approvalBlockers.length > 0
                          ? `Resolve ${approvalBlockers.length} blocker(s) before approving`
                          : "Approve seller"
                    }
                    className="bg-[#146C36] hover:bg-[#10572B] text-white rounded-lg gap-1.5"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Approve Seller
                  </Button>
                </>
              )}
            </div>
          </div>

          {(approvalBlockers.length > 0 ||
            missingDocuments.length > 0 ||
            (canApprove && status === "SUBMITTED")) && (
            <div className="grid gap-3 md:grid-cols-2">
              {(approvalBlockers.length > 0 ||
                (canApprove && status === "SUBMITTED")) && (
                <div className="rounded-xl border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] p-3.5 space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--admin-warning-fg)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Approval Blockers ({approvalBlockers.length})
                  </div>
                  {status === "SUBMITTED" && (
                    <p className="text-xs text-[var(--admin-warning-fg)]">
                      Click <strong>Start Review</strong> before final approval.
                    </p>
                  )}
                  {approvalBlockers.length > 0 && (
                    <ul className="list-disc list-inside text-xs text-[var(--admin-warning-fg)] space-y-0.5 wrap-anywhere">
                      {approvalBlockers.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {missingDocuments.length > 0 && (
                <div className="rounded-xl border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-3.5 space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--admin-danger-fg)]">
                    <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Missing / Rejected Required Documents ({missingDocuments.length})
                  </div>
                  <ul className="space-y-1 text-xs text-[var(--admin-danger-fg)] wrap-anywhere">
                    {missingDocuments.map((md, i) => (
                      <li key={`${md.documentType}-${i}`}>
                        <span className="font-semibold">{md.label}:</span>{" "}
                        {md.message}
                        {md.rejectionReason ? ` (Reason: ${md.rejectionReason})` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="documents" className="space-y-4">
        <TabsList className="flex w-full justify-start gap-1 overflow-x-auto scrollbar-none h-auto bg-card border border-border p-1.5 rounded-xl shadow-[var(--admin-card-shadow)]">
          <TabsTrigger value="overview" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="documents" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            Documents ({documents.current.length})
          </TabsTrigger>
          <TabsTrigger value="gst" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
            GST ({gstRegistrations.length})
          </TabsTrigger>
          <TabsTrigger value="bank" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
            Bank Accounts ({bankAccounts.length})
          </TabsTrigger>
          <TabsTrigger value="categories" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Categories ({categories.length})
          </TabsTrigger>
          <TabsTrigger value="warehouses" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <WarehouseIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Warehouses ({warehouses.length})
          </TabsTrigger>
          <TabsTrigger value="listings" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <Package className="h-3.5 w-3.5" aria-hidden="true" />
            Listings
          </TabsTrigger>
          <TabsTrigger value="inventory" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
            Inventory
          </TabsTrigger>
          {canSeeLedger && (
            <TabsTrigger value="ledger" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Ledger
            </TabsTrigger>
          )}
          <TabsTrigger value="events" className="shrink-0 rounded-lg text-xs font-semibold gap-1.5">
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            History ({events.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2 border-border/80 bg-card py-5 shadow-xs">
              <CardHeader className="px-5">
                <CardTitle className="text-base font-semibold">
                  Business &amp; Registered Address
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5 grid gap-4 sm:grid-cols-2 text-sm">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Legal Name</p>
                  <p className="font-semibold wrap-anywhere">{seller.legalName}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Display Name</p>
                  <p className="font-semibold wrap-anywhere">{seller.displayName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Business Type</p>
                  <p className="font-semibold">
                    {seller.businessTypeLabel || seller.businessType || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">GST Type</p>
                  <p className="font-semibold">
                    {seller.gstTypeLabel || seller.gstType || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">PAN</p>
                  <p className="font-mono font-semibold">{seller.pan || "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Owner</p>
                  {owner ? (
                    <p className="font-semibold wrap-anywhere">
                      {owner.name} ({owner.email}
                      {owner.phone ? ` · ${owner.phone}` : ""})
                    </p>
                  ) : (
                    <p className="text-muted-foreground">—</p>
                  )}
                </div>
                <div className="sm:col-span-2 min-w-0">
                  <p className="text-xs text-muted-foreground">Registered Address</p>
                  {seller.registeredAddress ? (
                    <p className="font-medium wrap-anywhere">
                      {seller.registeredAddress.addressLine1}
                      {seller.registeredAddress.addressLine2
                        ? `, ${seller.registeredAddress.addressLine2}`
                        : ""}
                      , {seller.registeredAddress.city}, {seller.registeredAddress.state}{" "}
                      - {seller.registeredAddress.pincode}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      No registered address provided
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80 bg-card py-5 shadow-xs">
              <CardHeader className="px-5 pb-2">
                <CardTitle className="text-base font-semibold flex items-center justify-between">
                  <span>Onboarding Checklist</span>
                  <span className="text-xs font-semibold text-primary tabular-nums">
                    {completedSteps}/{steps.length}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5 space-y-4">
                <Progress value={progressPct} className="h-2" />
                <div className="space-y-2">
                  {steps.map((step) => (
                    <div
                      key={step.key}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-border/60 last:border-b-0"
                    >
                      <span className="font-medium text-foreground/90">
                        {step.label}
                      </span>
                      {step.done ? (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-500 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock
                          className="h-4 w-4 text-amber-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-xs pt-1 font-semibold">
                    <span>Ready to Submit</span>
                    <span>{checklist.readyToSubmit ? "Yes" : "No"}</span>
                  </div>
                </div>

                {agreements.length > 0 && (
                  <div className="pt-2 border-t border-border/60 space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Agreements
                    </p>
                    {agreements.map((ag) => (
                      <div key={ag.id} className="text-xs text-muted-foreground tabular-nums">
                        Version{" "}
                        <strong className="text-foreground">
                          {ag.agreementVersion}
                        </strong>{" "}
                        · Accepted {formatDateTime(ag.acceptedAt)}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="documents" className="space-y-5">
          {!isDocAndGstOpen && canReview && (
            <div className="rounded-xl border border-border bg-[var(--admin-surface-subtle)] px-4 py-2.5 text-xs text-muted-foreground">
              Document verification is open only while the seller is <strong>SUBMITTED</strong> or <strong>UNDER_REVIEW</strong>.
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Current Documents ({documents.current.length})
            </h2>
            {documents.current.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No documents uploaded yet.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {documents.current.map((doc) => {
                  const canAct = canReview && doc.isCurrent && isDocAndGstOpen;
                  return (
                    <Card key={doc.id} className="py-4">
                      <CardContent className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-semibold text-foreground">
                                {doc.documentTypeLabel}
                              </h3>
                              <span className="text-xs font-mono text-muted-foreground">
                                v{doc.version}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground font-mono break-all">
                              {doc.documentNumber || doc.documentType}
                            </p>
                          </div>
                          <StatusBadge
                            label={doc.verificationStatusLabel}
                            tone={getVerificationTone(doc.verificationStatus)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                          <span>MIME: {doc.fileMime || "—"}</span>
                          <span>Size: {formatFileSize(doc.fileSizeBytes)}</span>
                          <span>Uploaded: {formatDate(doc.createdAt)}</span>
                          <span>
                            Expiry: {doc.expiryDate ? formatDate(doc.expiryDate) : "—"}
                          </span>
                        </div>

                        {doc.rejectionReason && (
                          <div className="rounded-lg bg-[var(--admin-danger-bg)] border border-[var(--admin-danger-border)] px-3 py-2 text-xs text-[var(--admin-danger-fg)]">
                            <strong>Rejection Reason:</strong> {doc.rejectionReason}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setPreviewDoc(doc)}
                            className="rounded-lg gap-1.5 text-xs"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View File
                          </Button>

                          {canReview && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                disabled={!canAct}
                                onClick={() =>
                                  setDocModal({ doc, mode: "VERIFIED" })
                                }
                                className="rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Verify
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!canAct}
                                onClick={() =>
                                  setDocModal({ doc, mode: "REJECTED" })
                                }
                                className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {documents.history.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Previous Document Versions ({documents.history.length} · Read-Only)
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {documents.history.map((doc) => (
                  <Card key={doc.id} className="py-3 opacity-90">
                    <CardContent className="flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-foreground">
                          {doc.documentTypeLabel} · v{doc.version} (Superseded)
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(doc.createdAt)} · {doc.verificationStatusLabel}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewDoc(doc)}
                        className="rounded-lg gap-1 text-xs shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="gst" className="space-y-4">
          {!isDocAndGstOpen && canReview && (
            <div className="rounded-xl border border-border bg-[var(--admin-surface-subtle)] px-4 py-2.5 text-xs text-muted-foreground">
              GST checks are open only while the seller is <strong>SUBMITTED</strong> or <strong>UNDER_REVIEW</strong>.
            </div>
          )}

          {gstRegistrations.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No GST registrations submitted.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {gstRegistrations.map((gst) => (
                <Card key={gst.id} className="py-4">
                  <CardContent className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-foreground">{gst.typeLabel}</h3>
                        <p className="text-xs font-mono text-muted-foreground mt-0.5 break-all">
                          {gst.gstin
                            ? `GSTIN: ${gst.gstin}`
                            : gst.enrolmentId
                              ? `Enrolment ID: ${gst.enrolmentId}`
                              : "No identifier"}
                        </p>
                      </div>
                      <StatusBadge
                        label={gst.verificationStatusLabel}
                        tone={getVerificationTone(gst.verificationStatus)}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="text-muted-foreground block">State</span>
                        <span className="font-medium text-foreground">
                          {gst.stateName || gst.stateCode} ({gst.stateCode})
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-muted-foreground block">Verified At</span>
                        <span className="font-medium text-foreground">
                          {formatDateTime(gst.verifiedAt)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-muted-foreground block">Legal Name (GST)</span>
                        <span className="font-medium text-foreground break-words">
                          {gst.legalNameAsPerGst || "—"}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-muted-foreground block">Trade Name</span>
                        <span className="font-medium text-foreground break-words">{gst.tradeName || "—"}</span>
                      </div>
                    </div>

                    {gst.rejectionReason && (
                      <div className="rounded-lg bg-[var(--admin-danger-bg)] border border-[var(--admin-danger-border)] px-3 py-2 text-xs text-[var(--admin-danger-fg)]">
                        <strong>Rejection Reason:</strong> {gst.rejectionReason}
                      </div>
                    )}

                    {canReview && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          disabled={!isDocAndGstOpen}
                          onClick={() => setGstModal({ gst, mode: "VERIFIED" })}
                          className="rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify GST
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!isDocAndGstOpen}
                          onClick={() => setGstModal({ gst, mode: "REJECTED" })}
                          className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="bank" className="space-y-4">
          {bankAccounts.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No bank accounts added.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {bankAccounts.map((bank) => {
                const revealed = revealedBanks[bank.id];
                const isReplaced = Boolean(bank.supersededAt);
                const isPending = bank.verificationStatus === "PENDING";
                const canVerifyBank = canReview && isPending && !isReplaced;

                return (
                  <Card key={bank.id} className="py-4">
                    <CardContent className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-semibold text-foreground">{bank.bankName}</h3>
                            {bank.isPrimary && (
                              <span className="rounded-full bg-[var(--admin-info-bg)] text-[var(--admin-info-fg)] border border-[var(--admin-info-border)] px-2 py-0.5 text-[11px] font-semibold">
                                Primary
                              </span>
                            )}
                            {isReplaced && (
                              <span className="rounded-full bg-[var(--admin-neutral-bg)] text-[var(--admin-neutral-fg)] border border-[var(--admin-neutral-border)] px-2 py-0.5 text-[11px] font-semibold">
                                Replaced
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {bank.beneficiaryName} · {bank.accountTypeLabel}
                          </p>
                        </div>
                        <StatusBadge
                          label={bank.verificationStatusLabel}
                          tone={getVerificationTone(bank.verificationStatus)}
                        />
                      </div>

                      {bank.sameAccountUsedBySellerIds.length > 0 && (
                        <div className="rounded-xl border border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] p-3 text-xs text-[var(--admin-warning-fg)] space-y-1">
                          <p className="font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 text-[var(--admin-warning-fg)] shrink-0" />
                            Duplicate Bank Account Detected
                          </p>
                          <p>
                            This account is also used by{" "}
                            {bank.sameAccountUsedBySellerIds.map((otherId, idx) => (
                              <React.Fragment key={otherId}>
                                {idx > 0 && ", "}
                                <Link
                                  href={`/admin/sellers/${otherId}`}
                                  className="underline font-mono font-semibold"
                                >
                                  {otherId.slice(0, 8)}...
                                </Link>
                              </React.Fragment>
                            ))}
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="min-w-0">
                          <span className="text-muted-foreground block">Account Number</span>
                          <span className="font-mono font-semibold text-foreground break-all">
                            {revealed ? revealed.accountNumber : bank.accountNumberMasked}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-muted-foreground block">IFSC Code</span>
                          <span className="font-mono font-semibold text-foreground">
                            {revealed ? revealed.ifscCode : bank.ifscCode}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-muted-foreground block">Name at Bank</span>
                          <span className="font-medium text-foreground break-words">
                            {bank.nameAtBank || "—"}
                            {bank.nameMatchScore !== null
                              ? ` (Match: ${bank.nameMatchScore}%)`
                              : ""}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-muted-foreground block">Payouts Enabled From</span>
                          <span className="font-medium text-foreground">
                            {bank.payoutsEnabledFrom
                              ? formatDateTime(bank.payoutsEnabledFrom)
                              : "Immediate / N/A"}
                          </span>
                        </div>
                      </div>

                      {revealed && (
                        <div className="rounded-lg border border-[var(--admin-info-border)] bg-[var(--admin-info-bg)] px-3 py-2 text-xs text-[var(--admin-info-fg)]">
                          Full account revealed for <strong>{revealed.beneficiaryName}</strong>. This access has been recorded in the audit history.
                        </div>
                      )}

                      {bank.rejectionReason && (
                        <div className="rounded-lg bg-[var(--admin-danger-bg)] border border-[var(--admin-danger-border)] px-3 py-2 text-xs text-[var(--admin-danger-fg)]">
                          <strong>Rejection Reason:</strong> {bank.rejectionReason}
                        </div>
                      )}

                      {canReview && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={revealingBankId === bank.id}
                            onClick={() => handleRevealBank(bank.id)}
                            className="rounded-lg gap-1.5 text-xs"
                          >
                            {revealingBankId === bank.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : revealed ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                            {revealed ? "Hide Number" : "Reveal Account Number"}
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            disabled={!canVerifyBank}
                            onClick={() =>
                              setBankModal({ bank, mode: "VERIFIED" })
                            }
                            className="rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verify
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!canVerifyBank}
                            onClick={() =>
                              setBankModal({ bank, mode: "REJECTED" })
                            }
                            className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="categories" className="space-y-4">
          {categories.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No seller categories requested.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <Card key={cat.id} className="py-4">
                  <CardContent className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-foreground break-words">{cat.name}</h3>
                        <p className="text-xs text-muted-foreground break-all">
                          {cat.level} · {cat.slug}
                        </p>
                      </div>
                      <StatusBadge
                        label={cat.approvalStatusLabel}
                        tone={getVerificationTone(cat.approvalStatus)}
                      />
                    </div>

                    {cat.decisionReason && (
                      <p className="text-xs text-muted-foreground break-words">
                        <strong>Reason:</strong> {cat.decisionReason}
                      </p>
                    )}

                    {canReview && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            setCategoryModal({ category: cat, mode: "APPROVED" })
                          }
                          className="rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setCategoryModal({ category: cat, mode: "REJECTED" })
                          }
                          className="rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="warehouses" className="space-y-4">
          {warehouses.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No warehouses configured by this seller.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {warehouses.map((wh) => (
                <Card key={wh.id} className="py-4">
                  <CardContent className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-foreground">{wh.warehouseName}</h3>
                          {wh.isDefault && (
                            <span className="rounded-full bg-[var(--admin-neutral-bg)] text-[var(--admin-neutral-fg)] border border-[var(--admin-neutral-border)] px-2 py-0.5 text-[11px] font-semibold">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-muted-foreground">
                          {wh.code} · {wh.typeLabel}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <StatusBadge
                          label={wh.statusLabel}
                          tone={getWarehouseStatusTone(wh.status)}
                        />
                        <StatusBadge
                          label={`Same-day: ${wh.sameDay.statusLabel}`}
                          tone={getSameDayTone(wh.sameDay.status)}
                        />
                      </div>
                    </div>

                    <div className="text-xs text-muted-foreground space-y-1">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground" />
                        <span className="break-words">
                          {wh.addressLine1}
                          {wh.addressLine2 ? `, ${wh.addressLine2}` : ""}, {wh.city},{" "}
                          {wh.state} - {wh.pincode}
                        </span>
                      </p>
                      <p>
                        Contact: <strong className="text-foreground">{wh.contactPerson}</strong> ({wh.contactPhone})
                      </p>
                      <p>
                        Hours: {wh.openTime} – {wh.closeTime} · Off days:{" "}
                        {formatWeeklyOffDays(wh.weeklyOffDays)} · Handling:{" "}
                        {wh.handlingDays}d
                      </p>
                      <p>
                        Coords:{" "}
                        {wh.latitude !== null && wh.longitude !== null
                          ? `${wh.latitude}, ${wh.longitude}`
                          : "Missing lat/lng"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {canApprove &&
                        wh.status === "PENDING_VERIFICATION" &&
                        seller.onboardingStatus === "APPROVED" && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setApproveWarehouse(wh)}
                            className="rounded-lg gap-1.5 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Approve
                          </Button>
                        )}
                      {canManageWarehouses && (
                        <Button asChild size="sm" variant="outline" className="rounded-lg text-xs">
                          <Link href="/admin/warehouses">
                            Manage Same-Day &amp; Service Areas
                          </Link>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="listings" className="space-y-4">
          <SellerListingsTab sellerId={sellerId} canManage={canManageSeller} />
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          <SellerInventoryTab
            canCorrect={hasAdminPermission(user, ADMIN_PERMISSIONS.INVENTORY_CORRECT)}
            sellerId={sellerId}
            warehouses={warehouses.map((w) => ({
              id: w.id,
              name: w.warehouseName,
              code: w.code,
            }))}
          />
        </TabsContent>

        {canSeeLedger && (
          <TabsContent value="ledger" className="space-y-4">
            <SellerLedgerTab sellerId={sellerId} />
          </TabsContent>
        )}

        <TabsContent value="events" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Audit History (Newest 50)</CardTitle>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No events recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-border p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-foreground">
                            {ev.eventLabel}
                          </span>
                          <span className="text-xs font-mono text-muted-foreground">
                            {ev.eventType}
                          </span>
                          {(ev.fromStatus || ev.toStatus) && (
                            <span className="text-xs bg-[var(--admin-neutral-bg)] text-[var(--admin-neutral-fg)] border border-[var(--admin-neutral-border)] px-2 py-0.5 rounded-full font-medium">
                              {ev.fromStatus || "—"} → {ev.toStatus || "—"}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      {ev.reason && (
                        <p className="text-xs text-muted-foreground break-words">
                          Reason: {ev.reason}
                        </p>
                      )}
                      {ev.actorId && (
                        <p className="text-xs font-mono text-muted-foreground break-all">
                          Actor: {ev.actorId}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {approveWarehouse && (
        <ApproveWarehouseDialog
          warehouse={approveWarehouse}
          onClose={() => setApproveWarehouse(null)}
          onChanged={reloadSeller}
        />
      )}

      <FilePreviewDialog
        open={Boolean(previewDoc)}
        onOpenChange={(v) => !v && setPreviewDoc(null)}
        title={previewDoc?.documentTypeLabel || "Document Preview"}
        subtitle={
          previewDoc
            ? `Version ${previewDoc.version}${previewDoc.documentNumber ? ` · ${previewDoc.documentNumber}` : ""}`
            : undefined
        }
        filePath={
          previewDoc
            ? sellerKycService.getDocumentFilePath(sellerId, previewDoc.id)
            : null
        }
      />

      <VerifyDocumentDialog
        open={Boolean(docModal)}
        onOpenChange={(v) => !v && setDocModal(null)}
        document={docModal?.doc ?? null}
        mode={docModal?.mode ?? "VERIFIED"}
        onSubmit={async (body) => {
          if (!docModal) return;
          try {
            const res = await sellerKycService.verifyDocument(
              sellerId,
              docModal.doc.id,
              body
            );
            toast.success(res.message || "Document updated.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />

      <VerifyBankDialog
        open={Boolean(bankModal)}
        onOpenChange={(v) => !v && setBankModal(null)}
        bankAccount={bankModal?.bank ?? null}
        mode={bankModal?.mode ?? "VERIFIED"}
        onSubmit={async (body) => {
          if (!bankModal) return;
          try {
            const res = await sellerKycService.verifyBankAccount(
              sellerId,
              bankModal.bank.id,
              body
            );
            toast.success(res.message || "Bank account updated.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />

      <VerifyGstDialog
        open={Boolean(gstModal)}
        onOpenChange={(v) => !v && setGstModal(null)}
        gst={gstModal?.gst ?? null}
        mode={gstModal?.mode ?? "VERIFIED"}
        onSubmit={async (body) => {
          if (!gstModal) return;
          try {
            const res = await sellerKycService.verifyGstRegistration(
              sellerId,
              gstModal.gst.id,
              body
            );
            toast.success(res.message || "GST registration updated.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />

      <DecideCategoryDialog
        open={Boolean(categoryModal)}
        onOpenChange={(v) => !v && setCategoryModal(null)}
        category={categoryModal?.category ?? null}
        mode={categoryModal?.mode ?? "APPROVED"}
        onSubmit={async (body) => {
          if (!categoryModal) return;
          try {
            const res = await sellerKycService.decideSellerCategory(
              sellerId,
              categoryModal.category.id,
              body
            );
            toast.success(res.message || "Category decision saved.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />

      <ReasonDecisionDialog
        open={correctionOpen}
        onOpenChange={setCorrectionOpen}
        title="Request Correction"
        description="Send this seller back to Needs Correction with clear instructions on what to fix."
        confirmLabel="Send for Correction"
        variant="warning"
        reasonLabel="Correction Instructions"
        reasonPlaceholder="Specify the exact documents or profile details the seller must fix..."
        reasonRequired={true}
        maxLength={1000}
        notice="The seller will see this reason and can edit and resubmit their application."
        onSubmit={async (reason) => {
          try {
            const res = await sellerKycService.requestCorrection(sellerId, {
              reason,
            });
            toast.success(res.message || "Correction requested.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />

      <ReasonDecisionDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title="Approve Seller KYC"
        description={`Approve ${seller.displayName} (${seller.legalName}) to begin selling on Ad2Ship.`}
        confirmLabel="Approve Seller"
        variant="approve"
        reasonLabel="Approval Note"
        reasonPlaceholder="Optional internal or seller-facing approval note..."
        reasonRequired={false}
        maxLength={1000}
        notice="Approving this seller also activates their pickup warehouses."
        onSubmit={async (reason) => {
          try {
            const res = await sellerKycService.approveSeller(
              sellerId,
              reason ? { reason } : undefined
            );
            toast.success(res.message || "Seller approved.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />

      <ReasonDecisionDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject Seller Application"
        description={`Reject ${seller.displayName}'s onboarding application.`}
        confirmLabel="Reject Seller"
        variant="reject"
        reasonLabel="Rejection Reason"
        reasonPlaceholder="Explain why this seller onboarding application is rejected..."
        reasonRequired={true}
        maxLength={1000}
        notice="The seller will see this rejection reason."
        onSubmit={async (reason) => {
          try {
            const res = await sellerKycService.rejectSeller(sellerId, {
              reason,
            });
            toast.success(res.message || "Seller rejected.");
            reloadSeller();
          } catch (err) {
            handleActionError(err);
          }
        }}
      />
    </div>
  );
}
