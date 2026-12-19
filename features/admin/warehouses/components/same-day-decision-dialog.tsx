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
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import {
  getFieldErrorsMap,
  isAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type { AdminWarehouse, SameDayDecision } from "@/types/admin";

interface SameDayDecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouse: AdminWarehouse | null;
  initialDecision: SameDayDecision;
  onSubmit: (
    warehouseId: string,
    body: {
      decision: SameDayDecision;
      cutoff?: string;
      dailyCapacity?: number;
      handlingMinutes?: number;
      reason?: string;
    }
  ) => Promise<void>;
}

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function SameDayDecisionForm({
  warehouse,
  initialDecision,
  onSubmit,
  onClose,
  submitting,
  setSubmitting,
}: {
  warehouse: AdminWarehouse;
  initialDecision: SameDayDecision;
  onSubmit: SameDayDecisionDialogProps["onSubmit"];
  onClose: () => void;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
}) {
  const [decision, setDecision] = React.useState<SameDayDecision>(initialDecision);
  const [cutoff, setCutoff] = React.useState(warehouse.sameDay.cutoff || "");
  const [dailyCapacity, setDailyCapacity] = React.useState(
    warehouse.sameDay.dailyCapacity !== null
      ? String(warehouse.sameDay.dailyCapacity)
      : ""
  );
  const [handlingMinutes, setHandlingMinutes] = React.useState(
    warehouse.sameDay.handlingMinutes !== null &&
      warehouse.sameDay.handlingMinutes !== undefined
      ? String(warehouse.sameDay.handlingMinutes)
      : ""
  );
  const [reason, setReason] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);

  const canApproveStatus =
    warehouse.sameDay.status === "REQUESTED" ||
    warehouse.sameDay.status === "SUSPENDED";
  const canRejectStatus = warehouse.sameDay.status === "REQUESTED";
  const canSuspendStatus = warehouse.sameDay.status === "APPROVED";

  const hasCoords =
    warehouse.latitude !== null && warehouse.longitude !== null;
  const isWarehouseActive = warehouse.status === "ACTIVE";
  const isSellerApproved = warehouse.seller?.onboardingStatus === "APPROVED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const trimmedCutoff = cutoff.trim();
    const trimmedCapacity = dailyCapacity.trim();
    const trimmedHandling = handlingMinutes.trim();
    const trimmedReason = reason.trim();

    if (decision === "APPROVE") {
      if (trimmedCutoff) {
        if (!TIME_24H_REGEX.test(trimmedCutoff)) {
          nextErrors.cutoff = "Use 24-hour HH:MM format (e.g., 14:30).";
        } else if (
          trimmedCutoff < warehouse.openTime ||
          trimmedCutoff > warehouse.closeTime
        ) {
          nextErrors.cutoff = `Cutoff must fall between ${warehouse.openTime} and ${warehouse.closeTime}.`;
        }
      } else if (!warehouse.sameDay.cutoff) {
        nextErrors.cutoff = `Cutoff is required (${warehouse.openTime}–${warehouse.closeTime}).`;
      }

      if (trimmedCapacity) {
        const cap = Number(trimmedCapacity);
        if (!Number.isInteger(cap) || cap < 1 || cap > 10000) {
          nextErrors.dailyCapacity =
            "Daily capacity must be an integer from 1 to 10000.";
        }
      } else if (warehouse.sameDay.dailyCapacity === null) {
        nextErrors.dailyCapacity = "Daily capacity is required (1–10000).";
      }

      if (trimmedHandling) {
        const mins = Number(trimmedHandling);
        if (!Number.isInteger(mins) || mins < 15 || mins > 480) {
          nextErrors.handlingMinutes =
            "Handling minutes must be an integer from 15 to 480.";
        }
      }
    }

    if ((decision === "REJECT" || decision === "SUSPEND") && !trimmedReason) {
      nextErrors.reason = "Reason is required for Reject or Suspend.";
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
      await onSubmit(warehouse.id, {
        decision,
        ...(decision === "APPROVE" && trimmedCutoff
          ? { cutoff: trimmedCutoff }
          : {}),
        ...(decision === "APPROVE" && trimmedCapacity
          ? { dailyCapacity: Number(trimmedCapacity) }
          : {}),
        ...(decision === "APPROVE" && trimmedHandling
          ? { handlingMinutes: Number(trimmedHandling) }
          : {}),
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
        <Label className="text-[13px] font-medium text-foreground">Decision</Label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                value: "APPROVE",
                label: "Approve",
                allowed: canApproveStatus,
                activeClass: "bg-[#146C36] text-white border-[#146C36]",
              },
              {
                value: "REJECT",
                label: "Reject",
                allowed: canRejectStatus,
                activeClass: "bg-[#B91C1C] text-white border-[#B91C1C]",
              },
              {
                value: "SUSPEND",
                label: "Suspend",
                allowed: canSuspendStatus,
                activeClass: "bg-[#8A5300] text-white border-[#8A5300]",
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={!opt.allowed}
              onClick={() => {
                setDecision(opt.value);
                setFieldErrors({});
                setApiError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                decision === opt.value
                  ? opt.activeClass
                  : "bg-[var(--admin-surface-subtle)] border-input/75 text-foreground hover:bg-muted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {decision === "APPROVE" && (
        <>
          <div className="rounded-xl border border-border bg-[var(--admin-surface-subtle)] p-3 space-y-1.5 text-xs">
            <p className="font-semibold text-foreground">
              Approval Preconditions
            </p>
            <div className="grid sm:grid-cols-2 gap-1.5">
              <div className="flex items-center gap-1.5">
                {isWarehouseActive ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--admin-success-fg)] shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--admin-danger-fg)] shrink-0" />
                )}
                <span>Warehouse Status: {warehouse.statusLabel}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {isSellerApproved ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--admin-success-fg)] shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--admin-danger-fg)] shrink-0" />
                )}
                <span>
                  Seller: {warehouse.seller?.onboardingStatusLabel || "Unknown"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {hasCoords ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--admin-success-fg)] shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--admin-danger-fg)] shrink-0" />
                )}
                <span>
                  Location: {hasCoords ? "Coordinates set" : "Missing lat/lng"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  Hours: {warehouse.openTime} – {warehouse.closeTime}
                </span>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sd-cutoff" className="text-[13px] font-medium text-foreground">
                Cutoff (HH:MM)
              </Label>
              <Input
                id="sd-cutoff"
                value={cutoff}
                onChange={(e) => {
                  setCutoff(e.target.value);
                  setFieldErrors((p) => ({ ...p, cutoff: "" }));
                }}
                placeholder={warehouse.sameDay.cutoff || "14:00"}
                aria-invalid={Boolean(fieldErrors.cutoff)}
              />
              <p className="text-xs text-muted-foreground">
                Between {warehouse.openTime} &amp; {warehouse.closeTime}
              </p>
              {fieldErrors.cutoff && (
                <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                  {fieldErrors.cutoff}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sd-capacity" className="text-[13px] font-medium text-foreground">
                Daily Capacity
              </Label>
              <Input
                id="sd-capacity"
                type="number"
                min={1}
                max={10000}
                value={dailyCapacity}
                onChange={(e) => {
                  setDailyCapacity(e.target.value);
                  setFieldErrors((p) => ({ ...p, dailyCapacity: "" }));
                }}
                placeholder="1 - 10000"
                aria-invalid={Boolean(fieldErrors.dailyCapacity)}
              />
              <p className="text-xs text-muted-foreground">Orders per day</p>
              {fieldErrors.dailyCapacity && (
                <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                  {fieldErrors.dailyCapacity}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sd-handling" className="text-[13px] font-medium text-foreground">
                Handling (mins)
              </Label>
              <Input
                id="sd-handling"
                type="number"
                min={15}
                max={480}
                value={handlingMinutes}
                onChange={(e) => {
                  setHandlingMinutes(e.target.value);
                  setFieldErrors((p) => ({ ...p, handlingMinutes: "" }));
                }}
                placeholder="15 - 480"
                aria-invalid={Boolean(fieldErrors.handlingMinutes)}
              />
              <p className="text-xs text-muted-foreground">Packing time</p>
              {fieldErrors.handlingMinutes && (
                <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                  {fieldErrors.handlingMinutes}
                </p>
              )}
            </div>
          </div>
        </>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="sd-reason" className="text-[13px] font-medium text-foreground">
            Reason{" "}
            {decision === "APPROVE" ? (
              <span className="text-muted-foreground font-normal">(Optional note)</span>
            ) : (
              <span className="text-[var(--admin-danger-fg)]">*</span>
            )}
          </Label>
          <span className="text-xs text-muted-foreground tabular-nums">{reason.length}/500</span>
        </div>
        <Textarea
          id="sd-reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldErrors((p) => ({ ...p, reason: "" }));
          }}
          maxLength={500}
          rows={3}
          placeholder={
            decision === "APPROVE"
              ? "Optional approval note..."
              : "Required reason (visible to seller)..."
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
            decision === "APPROVE"
              ? "bg-[#146C36] hover:bg-[#10572B] text-white"
              : decision === "SUSPEND"
                ? "bg-[#8A5300] hover:bg-[#6E4200] text-white"
                : "bg-[#B91C1C] hover:bg-[#991B1B] text-white"
          }
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {decision === "APPROVE"
            ? "Approve Same-Day"
            : decision === "SUSPEND"
              ? "Suspend Same-Day"
              : "Reject Request"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SameDayDecisionDialog({
  open,
  onOpenChange,
  warehouse,
  initialDecision,
  onSubmit,
}: SameDayDecisionDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Same-Day Delivery Decision</DialogTitle>
          <DialogDescription>
            {warehouse
              ? `${warehouse.warehouseName} (${warehouse.code}) · ${warehouse.city}, ${warehouse.state}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {open && warehouse && (
          <SameDayDecisionForm
            key={`${warehouse.id}-${initialDecision}`}
            warehouse={warehouse}
            initialDecision={initialDecision}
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
