/**
 * Seller deadline (SLA) reminder timings: pure helpers for the SLA reminders screen
 * (components/sla-reminders-view.tsx), tested in __tests__/sla-rules.test.ts.
 *
 * Contract (backend src/modules/admin/notifications: AdminSlaRemindersController, SaveSlaReminderDto):
 * - GET  /admin/notifications/sla-reminders → data.settings: one row per delivery type
 *   (STANDARD, SAME_DAY) with acceptLeadMinutes / packLeadMinutes / dispatchLeadMinutes
 *   (whole minutes 1–4320, or null = that reminder is off) and updatedAt.
 * - PUT  /admin/notifications/sla-reminders/:deliveryType with only the fields that change;
 *   a field left out keeps its value, null switches it off.
 * The deadlines themselves (acceptBy, packBy) belong to each package; nothing here computes them,
 * and no timing is assumed when the API does not send one.
 */

import type { SlaLeadField, SlaReminderSetting } from "@/types/notifications";

/** Backend MAX_LEAD_MINUTES: three days. */
export const MIN_LEAD_MINUTES = 1;
export const MAX_LEAD_MINUTES = 4320;

export const SLA_LEAD_FIELDS: readonly SlaLeadField[] = [
  "acceptLeadMinutes",
  "packLeadMinutes",
  "dispatchLeadMinutes",
];

/** Which package deadline each reminder counts back from. */
export const SLA_FIELD_DEADLINE: Record<SlaLeadField, "acceptBy" | "packBy"> = {
  acceptLeadMinutes: "acceptBy",
  packLeadMinutes: "packBy",
  dispatchLeadMinutes: "packBy",
};

/** The automation trigger each timing feeds. */
export const SLA_FIELD_TRIGGER: Record<SlaLeadField, string> = {
  acceptLeadMinutes: "SELLER_ORDER_ACCEPTANCE_REMINDER",
  packLeadMinutes: "SELLER_PACKING_REMINDER",
  dispatchLeadMinutes: "SELLER_DISPATCH_REMINDER",
};

/** Delivery types shown as cards, in this order. Others the API may add follow. */
export const SLA_DELIVERY_ORDER = ["STANDARD", "SAME_DAY"] as const;

export type LeadProblem = "not_whole" | "zero" | "out_of_range";

export type LeadParse = { ok: true; value: number | null } | { ok: false; problem: LeadProblem };

/**
 * One minute field as typed. Empty (or spaces) = off (null). Only whole numbers 1–4320 are
 * accepted: 0, negatives, fractions, exponents and words are refused.
 */
export function parseLeadMinutes(text: string | null | undefined): LeadParse {
  const value = (text ?? "").trim();
  if (value === "") return { ok: true, value: null };
  if (!/^\d+$/.test(value)) return { ok: false, problem: "not_whole" };
  const n = Number(value);
  if (n === 0) return { ok: false, problem: "zero" };
  if (n < MIN_LEAD_MINUTES || n > MAX_LEAD_MINUTES) return { ok: false, problem: "out_of_range" };
  return { ok: true, value: n };
}

export type SlaFormValues = Record<SlaLeadField, string>;

/** The form for one saved row: null shows as empty (off). */
export function slaFormFromSetting(setting: Pick<SlaReminderSetting, SlaLeadField>): SlaFormValues {
  return {
    acceptLeadMinutes: setting.acceptLeadMinutes == null ? "" : String(setting.acceptLeadMinutes),
    packLeadMinutes: setting.packLeadMinutes == null ? "" : String(setting.packLeadMinutes),
    dispatchLeadMinutes:
      setting.dispatchLeadMinutes == null ? "" : String(setting.dispatchLeadMinutes),
  };
}

export type SlaPatch = Partial<Record<SlaLeadField, number | null>>;

export type SlaPatchResult =
  | { ok: true; patch: SlaPatch; changed: SlaLeadField[] }
  | { ok: false; errors: Partial<Record<SlaLeadField, LeadProblem>> };

/**
 * The PUT body for one delivery type: only the fields whose value differs from the saved row,
 * with null for "off". Any invalid field blocks the whole save.
 */
export function buildSlaPatch(
  saved: Pick<SlaReminderSetting, SlaLeadField>,
  form: SlaFormValues
): SlaPatchResult {
  const errors: Partial<Record<SlaLeadField, LeadProblem>> = {};
  const patch: SlaPatch = {};
  const changed: SlaLeadField[] = [];
  for (const field of SLA_LEAD_FIELDS) {
    const parsed = parseLeadMinutes(form[field]);
    if (!parsed.ok) {
      errors[field] = parsed.problem;
      continue;
    }
    const before = saved[field] ?? null;
    if (parsed.value !== before) {
      patch[field] = parsed.value;
      changed.push(field);
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, patch, changed };
}

/** Is the typed form different from the saved row (dirty)? Invalid text counts as a change. */
export function isSlaFormDirty(
  saved: Pick<SlaReminderSetting, SlaLeadField>,
  form: SlaFormValues
): boolean {
  const result = buildSlaPatch(saved, form);
  return !result.ok || result.changed.length > 0;
}

/** Cards in a stable order: STANDARD, SAME_DAY, then anything new the API sends. */
export function orderSlaSettings<T extends { deliveryType: string }>(settings: readonly T[]): T[] {
  const rank = (t: string) => {
    const i = (SLA_DELIVERY_ORDER as readonly string[]).indexOf(t);
    return i === -1 ? SLA_DELIVERY_ORDER.length : i;
  };
  return [...settings].sort((a, b) => rank(a.deliveryType) - rank(b.deliveryType));
}

/** The delivery types the screen expects but the API did not return (shown as missing). */
export function missingDeliveryTypes(settings: readonly { deliveryType: string }[]): string[] {
  return SLA_DELIVERY_ORDER.filter((t) => !settings.some((s) => s.deliveryType === t));
}
