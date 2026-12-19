"use client";

import * as React from "react";
import { X } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  BrandPicker,
  CategoryPicker,
  SellerPicker,
  type PickerOption,
} from "@/components/admin/pickers";
import { Input } from "@/components/ui/input";
import { formatMoney, formatPercent, toAmount, type BadgeTone } from "@/lib/admin-format";
import type {
  AgreementStatus,
  Coupon,
  CouponFunding,
  CouponSpending,
  CouponState,
  FunderType,
} from "@/types/coupons";

export const COUPON_STATES: { value: "ALL" | CouponState; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "INACTIVE", label: "Off" },
  { value: "EXPIRED", label: "Expired" },
];

const STATE_TONE: Record<CouponState, BadgeTone> = {
  ACTIVE: "success",
  UPCOMING: "info",
  INACTIVE: "neutral",
  EXPIRED: "warning",
};

export function CouponStateBadge({ state }: { state: CouponState }) {
  const label = COUPON_STATES.find((s) => s.value === state)?.label ?? state;
  return <StatusBadge label={label} tone={STATE_TONE[state] ?? "neutral"} />;
}

export const FUNDING_LABEL: Record<CouponFunding, string> = {
  PLATFORM: "Ad2Ship",
  SELLER: "One seller",
  SHARED: "Shared",
};

export const FUNDER_LABEL: Record<FunderType, string> = {
  PLATFORM: "Ad2Ship",
  SELLER: "Sellers",
  BRAND: "Brand",
  BANK: "Bank",
};

export const AGREEMENT_TONE: Record<AgreementStatus, BadgeTone> = {
  INVITED: "warning",
  ACCEPTED: "success",
  DECLINED: "danger",
  ENDED: "neutral",
};

/** "20% off, up to ₹150", "₹100 off", "Free delivery". */
export function discountText(c: Pick<Coupon, "discountType" | "discountValue" | "maxDiscount"> & Partial<Pick<Coupon,"buyQuantity"|"rewardQuantity"|"repeatLimit">>): string {
  const cap = c.maxDiscount === null ? "" : `, up to ${formatMoney(c.maxDiscount)}`;
  if (c.discountType === "BUY_X_GET_Y")
    return `Buy ${c.buyQuantity}, get ${c.rewardQuantity} at ${formatPercent(c.discountValue)} off${cap}${c.repeatLimit ? ' · up to '+c.repeatLimit+' groups' : ''}`;
  if (c.discountType === "FIXED") return `${formatMoney(c.discountValue)} off`;
  if (c.discountType === "PERCENT") return `${formatPercent(c.discountValue)} off${cap}`;
  return c.discountValue >= 100
    ? `Free delivery${cap}`
    : `${formatPercent(c.discountValue)} off delivery${cap}`;
}

/** "Sellers 60% · Ad2Ship 40%" */
export const fundingText = (c: Pick<Coupon, "funders">) =>
  c.funders.map((f) => `${FUNDER_LABEL[f.type]} ${formatPercent(f.sharePercent)}`).join(" · ");

/** A number field's text: undefined when empty, null when it is not a number. */
export function readNumber(text: string): number | null | undefined {
  return text.trim() ? toAmount(text.trim()) : undefined;
}

export function SpendingBar({ spending }: { spending: CouponSpending }) {
  const { limit, usedPercent } = spending;
  if (limit === null || usedPercent === null)
    return (
      <p className="text-xs text-muted-foreground tabular-nums">
        {formatMoney(spending.net + spending.reserved)} spent · no limit
      </p>
    );
  const tone = usedPercent >= 90 ? "bg-rose-500" : usedPercent >= 75 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="space-y-1 min-w-[160px]">
      <div
        className="h-1.5 w-full rounded-full bg-muted overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, usedPercent)}
        aria-label="Budget used"
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, usedPercent)}%` }} />
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {formatMoney(spending.remaining)} left of {formatMoney(limit)} ({usedPercent}% used)
      </p>
    </div>
  );
}

/** Several sellers, brands or categories: pick one at a time, remove with the cross. */
export function MultiPicker({
  kind,
  id,
  value,
  onChange,
  disabled,
  missingPermission,
}: {
  kind: "seller" | "brand" | "category";
  id: string;
  value: PickerOption[];
  onChange: (next: PickerOption[]) => void;
  disabled?: boolean;
  /** The permission the picker's search needs and this admin does not have. */
  missingPermission?: string | null;
}) {
  const Picker = kind === "seller" ? SellerPicker : kind === "brand" ? BrandPicker : CategoryPicker;
  return (
    <div className="space-y-2">
      {missingPermission ? (
        <Input id={id} disabled value={`Needs ${missingPermission}`} />
      ) : (
        <Picker
          id={id}
          value={null}
          disabled={disabled}
          placeholder={`Add a ${kind}`}
          onChange={(next) => {
            if (next && !value.some((v) => v.id === next.id)) onChange([...value, next]);
          }}
        />
      )}
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <li
              key={v.id}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs"
            >
              {v.label}
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove ${v.label}`}
                  onClick={() => onChange(value.filter((x) => x.id !== v.id))}
                  className="rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
