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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import {
  getFieldErrorsMap,
  isAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { ErrorBanner } from "./error-banner";

interface ReasonDecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: "approve" | "reject" | "warning";
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonRequired?: boolean;
  maxLength?: number;
  notice?: string;
  onSubmit: (reason: string) => Promise<void>;
}

function ReasonDecisionForm({
  onCancel,
  onSuccess,
  confirmLabel,
  variant = "reject",
  reasonLabel = "Reason",
  reasonPlaceholder = "Enter clear, actionable feedback...",
  reasonRequired = true,
  maxLength = 1000,
  notice,
  onSubmit,
  submitting,
  setSubmitting,
}: {
  onCancel: () => void;
  onSuccess: () => void;
  confirmLabel: string;
  variant?: "approve" | "reject" | "warning";
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonRequired?: boolean;
  maxLength?: number;
  notice?: string;
  onSubmit: (reason: string) => Promise<void>;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [reason, setReason] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();

    if (reasonRequired && !trimmed) {
      setFieldError("Reason is required.");
      return;
    }
    if (trimmed.length > maxLength) {
      setFieldError(`Reason cannot exceed ${maxLength} characters.`);
      return;
    }

    setFieldError(null);
    setApiError(null);
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
      onSuccess();
    } catch (err) {
      if (isAdminApiError(err)) {
        const fields = getFieldErrorsMap(err);
        if (fields.reason) setFieldError(fields.reason);
        setApiError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const buttonClass =
    variant === "approve"
      ? "bg-[#146C36] hover:bg-[#10572B] text-white"
      : variant === "warning"
        ? "bg-[#8A5300] hover:bg-[#6E4200] text-white"
        : "bg-[#B91C1C] hover:bg-[#991B1B] text-white";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && <ErrorBanner error={apiError} />}

      {notice && (
        <div className="rounded-xl border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] px-3.5 py-2.5 text-xs text-[var(--admin-info-fg,#0369A1)]">
          {notice}
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="decision-reason" className="text-[13px] font-medium text-foreground">
            {reasonLabel}{" "}
            {reasonRequired ? (
              <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
            ) : (
              <span className="text-muted-foreground font-normal">(Optional)</span>
            )}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {reason.length}/{maxLength}
          </span>
        </div>
        <Textarea
          id="decision-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (fieldError) setFieldError(null);
          }}
          maxLength={maxLength}
          rows={4}
          placeholder={reasonPlaceholder}
          aria-invalid={Boolean(fieldError)}
        />
        {fieldError && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">
            {fieldError}
          </p>
        )}
      </div>

      <DialogFooter className="gap-2 pt-3 border-t border-border">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={submitting} className={buttonClass}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ReasonDecisionDialog({
  open,
  onOpenChange,
  title,
  description,
  ...formProps
}: ReasonDecisionDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <ReasonDecisionForm
            key={title}
            {...formProps}
            submitting={submitting}
            setSubmitting={setSubmitting}
            onCancel={() => onOpenChange(false)}
            onSuccess={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
