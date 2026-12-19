"use client";

import * as React from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/admin/status-badge";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { formatDate, todayInIndia, type BadgeTone } from "@/lib/admin-format";
import type { RuleState } from "@/types/admin";

const STATE_TONE: Record<RuleState, BadgeTone> = {
  ACTIVE: "success",
  UPCOMING: "info",
  ENDED: "neutral",
};

export function RuleStateBadge({ state }: { state: RuleState }) {
  return (
    <StatusBadge
      label={state.charAt(0) + state.slice(1).toLowerCase()}
      tone={STATE_TONE[state] ?? "neutral"}
    />
  );
}

/** "1 Apr 2027 – open" style validity text. */
export function formatValidity(from: string | null, to: string | null): string {
  return `${formatDate(from)} – ${to ? formatDate(to) : "open"}`;
}

export const RULE_STATE_TABS: { value: "ALL" | RuleState; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "ENDED", label: "Ended" },
  { value: "ALL", label: "All" },
];

/** End a running rule: it stops applying after the chosen date (default: now / today). */
export function EndRuleDialog({
  title,
  description,
  fieldLabel = "Ends on",
  defaultHint,
  onClose,
  onEnd,
}: {
  title: string;
  description?: string;
  /** Commission rules stop at the start of the date; GST rules include it as the last day. */
  fieldLabel?: string;
  defaultHint: string;
  onClose: () => void;
  onEnd: (effectiveTo: string | undefined) => Promise<{ message: string }>;
}) {
  const [effectiveTo, setEffectiveTo] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={title}
      description={description}
      submitLabel="End rule"
      tone="warning"
      size="sm"
      notice="A rule that has started cannot be edited. End it, then create a new rule with the new values."
      onSubmit={async () => {
        const res = await onEnd(effectiveTo || undefined);
        toast.success(res.message || "Rule ended.");
      }}
    >
      <FormField label={fieldLabel} name="effectiveTo" hint={defaultHint}>
        <Input
          id="effectiveTo"
          type="date"
          min={todayInIndia()}
          value={effectiveTo}
          onChange={(e) => setEffectiveTo(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}
