"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import {
  getFieldErrorsMap,
  isAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type {
  BankAccount,
  Document,
  GstRegistration,
  SellerCategory,
} from "@/types/admin";

interface VerifyDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: Document | null;
  mode: "VERIFIED" | "REJECTED";
  onSubmit: (body: {
    status: "VERIFIED" | "REJECTED";
    reason?: string;
  }) => Promise<void>;
}

function VerifyDocumentForm({
  mode,
  onSubmit,
  onClose,
  submitting,
  setSubmitting,
}: {
  mode: "VERIFIED" | "REJECTED";
  onSubmit: VerifyDocumentDialogProps["onSubmit"];
  onClose: () => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [reason, setReason] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);
  const isReject = mode === "REJECTED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    const nextErrors: Record<string, string> = {};
    if (isReject && !trimmed) {
      nextErrors.reason = "Rejection reason is required.";
    } else if (trimmed.length > 500) {
      nextErrors.reason = "Reason cannot exceed 500 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setApiError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        status: mode,
        ...(trimmed ? { reason: trimmed } : {}),
      });
      onClose();
    } catch (err) {
      if (isAdminApiError(err)) {
        setFieldErrors(getFieldErrorsMap(err));
        setApiError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && <ErrorBanner error={apiError} />}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="doc-reason" className="text-[13px] font-medium text-foreground">
            {isReject ? "Rejection Reason" : "Verification Note"}{" "}
            {isReject ? (
              <span className="text-[var(--admin-danger-fg)]">*</span>
            ) : (
              <span className="text-muted-foreground font-normal">(Optional)</span>
            )}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">{reason.length}/500</span>
        </div>
        <Textarea
          id="doc-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldErrors((p) => ({ ...p, reason: "" }));
          }}
          maxLength={500}
          rows={3}
          placeholder={
            isReject
              ? "e.g., PAN card photo is blurred. Please upload a clear scan."
              : "Optional internal or seller-facing note"
          }
          aria-invalid={Boolean(fieldErrors.reason)}
        />
        {fieldErrors.reason && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
            {fieldErrors.reason}
          </p>
        )}
        {isReject && (
          <p className="text-xs text-muted-foreground">
            The seller will see this rejection reason when re-uploading.
          </p>
        )}
      </div>

      <DialogFooter className="gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className={
            isReject
              ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
              : "bg-[#146C36] hover:bg-[#10572B] text-white"
          }
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isReject ? "Confirm Reject" : "Confirm Verify"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function VerifyDocumentDialog({
  open,
  onOpenChange,
  document,
  mode,
  onSubmit,
}: VerifyDocumentDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "REJECTED" ? "Reject Document" : "Verify Document"}
          </DialogTitle>
          <DialogDescription>
            {document
              ? `${document.documentTypeLabel}${document.documentNumber ? ` (${document.documentNumber})` : ""} · Version ${document.version}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {open && document && (
          <VerifyDocumentForm
            key={`${document.id}-${mode}`}
            mode={mode}
            onSubmit={onSubmit}
            onClose={() => onOpenChange(false)}
            submitting={submitting}
            setSubmitting={setSubmitting}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface VerifyBankDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bankAccount: BankAccount | null;
  mode: "VERIFIED" | "REJECTED";
  onSubmit: (body: {
    status: "VERIFIED" | "REJECTED";
    reason?: string;
    nameAtBank?: string;
  }) => Promise<void>;
}

function VerifyBankForm({
  bankAccount,
  mode,
  onSubmit,
  onClose,
  submitting,
  setSubmitting,
}: {
  bankAccount: BankAccount;
  mode: "VERIFIED" | "REJECTED";
  onSubmit: VerifyBankDialogProps["onSubmit"];
  onClose: () => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [nameAtBank, setNameAtBank] = React.useState(
    bankAccount.nameAtBank || ""
  );
  const [reason, setReason] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);
  const isReject = mode === "REJECTED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReason = reason.trim();
    const trimmedName = nameAtBank.trim();
    const nextErrors: Record<string, string> = {};

    if (trimmedName.length > 200) {
      nextErrors.nameAtBank = "Name at bank cannot exceed 200 characters.";
    }
    if (isReject && !trimmedReason) {
      nextErrors.reason = "Rejection reason is required.";
    } else if (trimmedReason.length > 500) {
      nextErrors.reason = "Reason cannot exceed 500 characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setApiError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        status: mode,
        ...(trimmedName ? { nameAtBank: trimmedName } : {}),
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
      onClose();
    } catch (err) {
      if (isAdminApiError(err)) {
        setFieldErrors(getFieldErrorsMap(err));
        setApiError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && <ErrorBanner error={apiError} />}

      {!isReject && (
        <div className="rounded-xl border border-[var(--admin-info-border)] bg-[var(--admin-info-bg)] px-3.5 py-2.5 text-xs text-[var(--admin-info-fg)]">
          Verifying makes this the seller&apos;s primary payout account. If it replaces an earlier primary account, a safety cooling-off period (default 48 hours) applies before payouts move.
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="bank-name-at-bank" className="text-[13px] font-medium text-foreground">
            Account Holder Name at Bank{" "}
            <span className="text-muted-foreground font-normal">(Optional)</span>
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {nameAtBank.length}/200
          </span>
        </div>
        <Input
          id="bank-name-at-bank"
          value={nameAtBank}
          onChange={(e) => {
            setNameAtBank(e.target.value);
            setFieldErrors((p) => ({ ...p, nameAtBank: "" }));
          }}
          maxLength={200}
          placeholder="Name from penny-drop or cancelled cheque"
          aria-invalid={Boolean(fieldErrors.nameAtBank)}
        />
        {fieldErrors.nameAtBank && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
            {fieldErrors.nameAtBank}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="bank-reason" className="text-[13px] font-medium text-foreground">
            {isReject ? "Rejection Reason" : "Verification Note"}{" "}
            {isReject ? (
              <span className="text-[var(--admin-danger-fg)]">*</span>
            ) : (
              <span className="text-muted-foreground font-normal">(Optional)</span>
            )}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">{reason.length}/500</span>
        </div>
        <Textarea
          id="bank-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldErrors((p) => ({ ...p, reason: "" }));
          }}
          maxLength={500}
          rows={3}
          placeholder={
            isReject
              ? "Explain why this bank account was rejected..."
              : "Optional note"
          }
          aria-invalid={Boolean(fieldErrors.reason)}
        />
        {fieldErrors.reason && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
            {fieldErrors.reason}
          </p>
        )}
      </div>

      <DialogFooter className="gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className={
            isReject
              ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
              : "bg-[#146C36] hover:bg-[#10572B] text-white"
          }
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isReject ? "Confirm Reject" : "Confirm Verify"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function VerifyBankDialog({
  open,
  onOpenChange,
  bankAccount,
  mode,
  onSubmit,
}: VerifyBankDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "REJECTED"
              ? "Reject Bank Account"
              : "Verify Bank Account"}
          </DialogTitle>
          <DialogDescription>
            {bankAccount
              ? `${bankAccount.bankName} · ${bankAccount.accountNumberMasked} (${bankAccount.ifscCode})`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {open && bankAccount && (
          <VerifyBankForm
            key={`${bankAccount.id}-${mode}`}
            bankAccount={bankAccount}
            mode={mode}
            onSubmit={onSubmit}
            onClose={() => onOpenChange(false)}
            submitting={submitting}
            setSubmitting={setSubmitting}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface VerifyGstDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gst: GstRegistration | null;
  mode: "VERIFIED" | "REJECTED";
  onSubmit: (body: {
    status: "VERIFIED" | "REJECTED";
    reason?: string;
    legalNameAsPerGst?: string;
  }) => Promise<void>;
}

function VerifyGstForm({
  gst,
  mode,
  onSubmit,
  onClose,
  submitting,
  setSubmitting,
}: {
  gst: GstRegistration;
  mode: "VERIFIED" | "REJECTED";
  onSubmit: VerifyGstDialogProps["onSubmit"];
  onClose: () => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [legalNameAsPerGst, setLegalNameAsPerGst] = React.useState(
    gst.legalNameAsPerGst || ""
  );
  const [reason, setReason] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);
  const isReject = mode === "REJECTED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReason = reason.trim();
    const trimmedLegalName = legalNameAsPerGst.trim();
    const nextErrors: Record<string, string> = {};

    if (trimmedLegalName.length > 200) {
      nextErrors.legalNameAsPerGst =
        "Legal name as per GST cannot exceed 200 characters.";
    }
    if (isReject && !trimmedReason) {
      nextErrors.reason = "Rejection reason is required.";
    } else if (trimmedReason.length > 500) {
      nextErrors.reason = "Reason cannot exceed 500 characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setApiError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        status: mode,
        ...(trimmedLegalName ? { legalNameAsPerGst: trimmedLegalName } : {}),
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
      onClose();
    } catch (err) {
      if (isAdminApiError(err)) {
        setFieldErrors(getFieldErrorsMap(err));
        setApiError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && <ErrorBanner error={apiError} />}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="gst-legal-name" className="text-[13px] font-medium text-foreground">
            Legal Name as per GST Portal{" "}
            <span className="text-muted-foreground font-normal">(Optional)</span>
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {legalNameAsPerGst.length}/200
          </span>
        </div>
        <Input
          id="gst-legal-name"
          value={legalNameAsPerGst}
          onChange={(e) => {
            setLegalNameAsPerGst(e.target.value);
            setFieldErrors((p) => ({ ...p, legalNameAsPerGst: "" }));
          }}
          maxLength={200}
          placeholder="Legal name verified on GST portal"
          aria-invalid={Boolean(fieldErrors.legalNameAsPerGst)}
        />
        <p className="text-xs text-muted-foreground">
          When sent, this replaces the saved legal name on this GST record.
        </p>
        {fieldErrors.legalNameAsPerGst && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
            {fieldErrors.legalNameAsPerGst}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="gst-reason" className="text-[13px] font-medium text-foreground">
            {isReject ? "Rejection Reason" : "Verification Note"}{" "}
            {isReject ? (
              <span className="text-[var(--admin-danger-fg)]">*</span>
            ) : (
              <span className="text-muted-foreground font-normal">(Optional)</span>
            )}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">{reason.length}/500</span>
        </div>
        <Textarea
          id="gst-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldErrors((p) => ({ ...p, reason: "" }));
          }}
          maxLength={500}
          rows={3}
          placeholder={
            isReject
              ? "Explain why this GST registration was rejected..."
              : "Optional note"
          }
          aria-invalid={Boolean(fieldErrors.reason)}
        />
        {fieldErrors.reason && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
            {fieldErrors.reason}
          </p>
        )}
      </div>

      <DialogFooter className="gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className={
            isReject
              ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
              : "bg-[#146C36] hover:bg-[#10572B] text-white"
          }
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isReject ? "Confirm Reject" : "Confirm Verify"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function VerifyGstDialog({
  open,
  onOpenChange,
  gst,
  mode,
  onSubmit,
}: VerifyGstDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "REJECTED"
              ? "Reject GST Registration"
              : "Verify GST Registration"}
          </DialogTitle>
          <DialogDescription>
            {gst
              ? `${gst.typeLabel} · ${gst.gstin || gst.enrolmentId || "No ID"} (${gst.stateName || gst.stateCode})`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {open && gst && (
          <VerifyGstForm
            key={`${gst.id}-${mode}`}
            gst={gst}
            mode={mode}
            onSubmit={onSubmit}
            onClose={() => onOpenChange(false)}
            submitting={submitting}
            setSubmitting={setSubmitting}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface DecideCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: SellerCategory | null;
  mode: "APPROVED" | "REJECTED";
  onSubmit: (body: {
    status: "APPROVED" | "REJECTED";
    reason?: string;
  }) => Promise<void>;
}

function DecideCategoryForm({
  mode,
  onSubmit,
  onClose,
  submitting,
  setSubmitting,
}: {
  mode: "APPROVED" | "REJECTED";
  onSubmit: DecideCategoryDialogProps["onSubmit"];
  onClose: () => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [reason, setReason] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);
  const isReject = mode === "REJECTED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    const nextErrors: Record<string, string> = {};
    if (isReject && !trimmed) {
      nextErrors.reason = "Rejection reason is required.";
    } else if (trimmed.length > 500) {
      nextErrors.reason = "Reason cannot exceed 500 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setApiError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        status: mode,
        ...(trimmed ? { reason: trimmed } : {}),
      });
      onClose();
    } catch (err) {
      if (isAdminApiError(err)) {
        setFieldErrors(getFieldErrorsMap(err));
        setApiError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && <ErrorBanner error={apiError} />}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="cat-reason" className="text-[13px] font-medium text-foreground">
            {isReject ? "Rejection Reason" : "Approval Note"}{" "}
            {isReject ? (
              <span className="text-[var(--admin-danger-fg)]">*</span>
            ) : (
              <span className="text-muted-foreground font-normal">(Optional)</span>
            )}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">{reason.length}/500</span>
        </div>
        <Textarea
          id="cat-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldErrors((p) => ({ ...p, reason: "" }));
          }}
          maxLength={500}
          rows={3}
          placeholder={
            isReject
              ? "Explain why this category request was rejected..."
              : "Optional note"
          }
          aria-invalid={Boolean(fieldErrors.reason)}
        />
        {fieldErrors.reason && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
            {fieldErrors.reason}
          </p>
        )}
      </div>

      <DialogFooter className="gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className={
            isReject
              ? "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
              : "bg-[#146C36] hover:bg-[#10572B] text-white"
          }
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isReject ? "Confirm Reject" : "Confirm Approve"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DecideCategoryDialog({
  open,
  onOpenChange,
  category,
  mode,
  onSubmit,
}: DecideCategoryDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "REJECTED"
              ? "Reject Seller Category"
              : "Approve Seller Category"}
          </DialogTitle>
          <DialogDescription>
            {category ? `${category.name} (${category.level})` : ""}
          </DialogDescription>
        </DialogHeader>
        {open && category && (
          <DecideCategoryForm
            key={`${category.id}-${mode}`}
            mode={mode}
            onSubmit={onSubmit}
            onClose={() => onOpenChange(false)}
            submitting={submitting}
            setSubmitting={setSubmitting}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
