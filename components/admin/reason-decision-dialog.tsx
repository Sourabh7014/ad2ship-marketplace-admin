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
      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
      : variant === "warning"
        ? "bg-amber-600 hover:bg-amber-700 text-white"
        : "bg-rose-600 hover:bg-rose-700 text-white";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {apiError && <ErrorBanner error={apiError} />}

      {notice && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-300">
          {notice}
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="decision-reason" className="text-xs font-semibold">
            {reasonLabel}{" "}
            {reasonRequired ? (
              <span className="text-rose-500">*</span>
            ) : (
              <span className="text-zinc-400 font-normal">(Optional)</span>
            )}
          </Label>
          <span className="text-[11px] text-zinc-400">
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
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {fieldError}
          </p>
        )}
      </div>

      <DialogFooter className="gap-2">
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
