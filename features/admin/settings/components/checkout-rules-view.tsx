"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Calculator, Loader2, Pencil, Plus, Receipt, StopCircle, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { DetailGrid, SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { useUser } from "@/context/UserContext";
import { checkoutRulesService, type CheckoutRuleInput } from "@/features/admin/coupons/api.service";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { clientValidationError, parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import {
  formatMoney,
  formatPercent,
  toAmount,
  toIndianDateInput,
  todayInIndia,
} from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { EndRuleDialog, RULE_STATE_TABS, RuleStateBadge, formatValidity } from "./settings-shared";
import type { RuleState } from "@/types/admin";
import type { CheckoutRule, CheckoutRulePreview, CouponPaymentMethod } from "@/types/coupons";

const yesNo = (value: boolean | null) => (value === null ? "Not decided" : value ? "Yes" : "No");
const fee = (value: number | null) =>
  value === null ? "Cannot be ordered" : value === 0 ? "Free" : formatMoney(value);

export function CheckoutRulesView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.CHECKOUT_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.CHECKOUT_MANAGE);
  const canViewHomepage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const [state, setState] = React.useState<"ALL" | RuleState>(() => {
    const v = (searchParams?.get("state") || "").toUpperCase();
    return RULE_STATE_TABS.some((t) => t.value === v) ? (v as RuleState) : "ALL";
  });
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [dialog, setDialog] = React.useState<
    { kind: "create"; from: CheckoutRule | null } | { kind: "edit" | "end"; rule: CheckoutRule } | null
  >(null);

  useUrlQuerySync("/admin/settings/checkout", {
    state: state === "ALL" ? null : state,
    page: page > 1 ? page : null,
  });

  const list = useAdminList(canView ? [state, page, limit].join("|") : null, () =>
    checkoutRulesService.list({ state: state === "ALL" ? undefined : state, page, limit })
  );

  if (user && !canView)
    return <PermissionRequiredCard permission="checkout.read" description="to view checkout fees." />;

  const running = list.items.find((r) => r.state === "ACTIVE") ?? null;
  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Settings"
        title="Checkout Fees"
        description="Delivery and cash-on-delivery fees, and how GST is worked out. One rule applies at a time; without one, nothing can be ordered. Minimum order and free delivery are part of the homepage delivery settings."
        actions={
          <>
            {canViewHomepage && (
              <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
                <Link href="/admin/homepages/delivery-settings">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  Delivery settings
                </Link>
              </Button>
            )}
            <RefreshButton loading={list.loading} onClick={list.reload} />
            {canManage && (
              <Button
                type="button"
                size="sm"
                onClick={() => setDialog({ kind: "create", from: running })}
                className="gap-1.5 rounded-lg"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New rule
              </Button>
            )}
          </>
        }
      />

      <PreviewCard />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5">
          <FilterTabGroup
            options={RULE_STATE_TABS}
            value={state}
            onChange={(next) => {
              setState(next);
              setPage(1);
            }}
            ariaLabel="Filter rules by state"
          />
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      {list.loading && !list.data ? (
        <ListSkeleton rows={3} />
      ) : list.items.length === 0 ? (
        !list.error && (
          <ListEmpty
            icon={Receipt}
            title="No rules"
            description="Customers cannot place orders until a rule is running."
          />
        )
      ) : (
        list.items.map((r) => (
          <SectionCard
            key={r.id}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {r.name}
                <RuleStateBadge state={r.state} />
              </span>
            }
            description={`${formatValidity(r.effectiveFrom, r.effectiveTo)}${r.note ? ` · ${r.note}` : ""}`}
            actions={
              canManage && (
                <>
                  {r.state === "UPCOMING" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDialog({ kind: "edit", rule: r })}
                      className="h-8 rounded-lg gap-1 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                  )}
                  {r.state !== "ENDED" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDialog({ kind: "end", rule: r })}
                      className="h-8 rounded-lg gap-1 text-xs"
                    >
                      <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {r.state === "UPCOMING" ? "Call off" : "End"}
                    </Button>
                  )}
                </>
              )
            }
          >
            <DetailGrid
              columns={4}
              items={[
                { label: "Standard delivery", value: fee(r.standardDeliveryFee) },
                { label: "Same-day delivery", value: fee(r.sameDayDeliveryFee) },
                { label: "Cash on delivery", value: r.codEnabled ? `Yes, fee ${formatMoney(r.codFee)}` : "Off" },
                {
                  label: "COD order value",
                  value:
                    r.codMinOrderValue === null && r.codMaxOrderValue === null
                      ? "Any"
                      : `${formatMoney(r.codMinOrderValue ?? 0)} to ${r.codMaxOrderValue === null ? "any" : formatMoney(r.codMaxOrderValue)}`,
                },
                { label: "Online payment", value: r.prepaidEnabled ? "On, once a gateway is connected" : "Off" },
                { label: "Unpaid orders hold stock for", value: `${r.reservationMinutes} minutes` },
                { label: "GST in the fees", value: formatPercent(r.feeGstPercent) },
                { label: "Prices include GST", value: yesNo(r.pricesIncludeGst) },
                { label: "Seller discounts lower GST", value: yesNo(r.sellerDiscountReducesTax) },
                { label: "Ad2Ship discounts lower GST", value: yesNo(r.platformDiscountReducesTax) },
                { label: "Brand discounts lower GST", value: yesNo(r.brandDiscountReducesTax) },
                { label: "Bank discounts lower GST", value: yesNo(r.bankDiscountReducesTax) },
                { label: "Sellers without regular GST", value: r.allowNonGstSellers ? "May sell in their own state" : "Cannot sell" },
                { label: "Delivery limits look at", value: r.limitsAfterCoupon ? "The order after the coupon" : "The order before the coupon" },
                { label: "Cancelled package", value: r.refundFeesOnPartialCancel ? "Its fees are given back" : "Its fees are kept" },
                { label: "Best coupon applied by itself", value: yesNo(r.autoApplyCoupons) },
              ]}
            />
          </SectionCard>
        ))
      )}

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="rules"
        />
      )}

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <RuleDialog
          rule={dialog.kind === "edit" ? dialog.rule : null}
          template={dialog.kind === "create" ? dialog.from : dialog.rule}
          onClose={() => setDialog(null)}
          onSaved={list.reload}
        />
      )}
      {dialog?.kind === "end" &&
        (dialog.rule.state === "UPCOMING" ? (
          <FormDialog
            open
            onOpenChange={(v) => !v && setDialog(null)}
            title={`Call off ${dialog.rule.name}?`}
            submitLabel="Call off"
            tone="warning"
            size="sm"
            notice="The rule has not started. It stays in the list and never applies."
            onSubmit={async () => {
              const res = await checkoutRulesService.end(dialog.rule.id);
              toast.success(res.message);
              list.reload();
            }}
          />
        ) : (
          <EndRuleDialog
            title={`End ${dialog.rule.name}`}
            description="Customers cannot order until another rule is running."
            fieldLabel="Stops from"
            defaultHint="The rule no longer applies from the start of this date. Empty: ends now."
            onClose={() => setDialog(null)}
            onEnd={async (effectiveTo) => {
              const res = await checkoutRulesService.end(dialog.rule.id, effectiveTo);
              list.reload();
              return res;
            }}
          />
        ))}
    </div>
  );
}

type Decision = "" | "YES" | "NO";
const decided = (value: boolean | null | undefined): Decision =>
  value === null || value === undefined ? "" : value ? "YES" : "NO";

/** Tax and money choices start empty in the first rule: finance decides them, not the form. */
function RuleDialog({
  rule,
  template,
  onClose,
  onSaved,
}: {
  rule: CheckoutRule | null;
  /** Values to start from: the rule itself, or the running one. */
  template: CheckoutRule | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const [text, setText] = React.useState({
    name: str(rule?.name),
    standardDeliveryFee: str(template?.standardDeliveryFee),
    sameDayDeliveryFee: str(template?.sameDayDeliveryFee),
    feeGstPercent: str(template?.feeGstPercent),
    codFee: str(template?.codFee),
    codMinOrderValue: str(template?.codMinOrderValue),
    codMaxOrderValue: str(template?.codMaxOrderValue),
    reservationMinutes: str(template?.reservationMinutes),
    note: str(rule?.note),
    effectiveFrom: rule ? toIndianDateInput(rule.effectiveFrom) : todayInIndia(),
    effectiveTo: rule ? toIndianDateInput(rule.effectiveTo) : "",
  });
  const [choice, setChoice] = React.useState<Record<ChoiceKey, Decision>>(() => ({
    pricesIncludeGst: decided(template?.pricesIncludeGst),
    sellerDiscountReducesTax: decided(template?.sellerDiscountReducesTax),
    platformDiscountReducesTax: decided(template?.platformDiscountReducesTax),
    brandDiscountReducesTax: decided(template?.brandDiscountReducesTax),
    bankDiscountReducesTax: decided(template?.bankDiscountReducesTax),
    allowNonGstSellers: decided(template?.allowNonGstSellers),
    limitsAfterCoupon: decided(template?.limitsAfterCoupon),
    refundFeesOnPartialCancel: decided(template?.refundFeesOnPartialCancel),
  }));
  const [codEnabled, setCodEnabled] = React.useState(template?.codEnabled ?? false);
  const [prepaidEnabled, setPrepaidEnabled] = React.useState(template?.prepaidEnabled ?? false);
  const [autoApply, setAutoApply] = React.useState(template?.autoApplyCoupons ?? false);

  const bind = (key: keyof typeof text) => ({
    id: key,
    value: text[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setText((prev) => ({ ...prev, [key]: e.target.value })),
  });

  const submit = async () => {
    const errors: Record<string, string> = {};
    const amount = (key: keyof typeof text, required = false) => {
      const raw = text[key].trim();
      if (!raw) {
        if (required) errors[key] = "This is required.";
        return rule ? null : undefined;
      }
      const n = toAmount(raw);
      if (n === null || n < 0) errors[key] = "Enter an amount.";
      return n;
    };
    if (!text.name.trim()) errors.name = "Name is required.";
    const answers: Partial<Record<ChoiceKey, boolean | null>> = {};
    for (const c of CHOICES) {
      if (!choice[c.key] && !c.optional) errors[c.key] = "Choose one.";
      answers[c.key] = choice[c.key] ? choice[c.key] === "YES" : rule ? null : undefined;
    }
    const minutes = Number(text.reservationMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
      errors.reservationMinutes = "Enter 1 to 1440 minutes.";
    if (text.effectiveTo && text.effectiveTo <= text.effectiveFrom)
      errors.effectiveTo = "End must be after the start.";

    const body: CheckoutRuleInput = {
      name: text.name.trim(),
      standardDeliveryFee: amount("standardDeliveryFee"),
      sameDayDeliveryFee: amount("sameDayDeliveryFee"),
      feeGstPercent: amount("feeGstPercent", true) ?? undefined,
      ...(answers as Partial<CheckoutRuleInput>),
      codEnabled,
      codFee: codEnabled ? (amount("codFee", true) ?? undefined) : 0,
      codMinOrderValue: amount("codMinOrderValue"),
      codMaxOrderValue: amount("codMaxOrderValue"),
      prepaidEnabled,
      reservationMinutes: minutes,
      autoApplyCoupons: autoApply,
      note: text.note.trim() || (rule ? null : undefined),
      // Today means now: a rule cannot start in the past.
      effectiveFrom: text.effectiveFrom === todayInIndia() ? undefined : text.effectiveFrom,
      effectiveTo: text.effectiveTo || (rule ? null : undefined),
    };
    if (Object.keys(errors).length) throw clientValidationError(errors);
    const res = rule
      ? await checkoutRulesService.update(rule.id, body)
      : await checkoutRulesService.create(body);
    toast.success(res.message);
    onSaved();
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={rule ? "Edit upcoming rule" : "New checkout rule"}
      submitLabel={rule ? "Save changes" : "Create rule"}
      size="xl"
      notice={
        rule
          ? "Only a rule that has not started can be edited."
          : template
            ? "Started from the running rule. End that one first, or start this one when it ends."
            : "Ask finance for the tax choices and the fees. Nothing is filled in for you."
      }
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Name" name="name" required className="sm:col-span-3">
          <Input {...bind("name")} maxLength={120} />
        </FormField>
        <FormField label="Standard delivery fee (₹)" name="standardDeliveryFee" hint="0 is free. Empty: cannot be ordered.">
          <Input inputMode="decimal" {...bind("standardDeliveryFee")} />
        </FormField>
        <FormField label="Same-day delivery fee (₹)" name="sameDayDeliveryFee" hint="0 is free. Empty: cannot be ordered.">
          <Input inputMode="decimal" {...bind("sameDayDeliveryFee")} />
        </FormField>
        <FormField label="GST in the fees (%)" name="feeGstPercent" required>
          <Input inputMode="decimal" {...bind("feeGstPercent")} />
        </FormField>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <SwitchField label="Cash on delivery" name="codEnabled" checked={codEnabled} onCheckedChange={setCodEnabled} />
        <SwitchField
          label="Online payment"
          description="Has no effect until a payment gateway is connected."
          name="prepaidEnabled"
          checked={prepaidEnabled}
          onCheckedChange={setPrepaidEnabled}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        {codEnabled && (
          <>
            <FormField label="COD fee (₹)" name="codFee" required>
              <Input inputMode="decimal" {...bind("codFee")} />
            </FormField>
            <FormField label="Smallest COD order (₹)" name="codMinOrderValue">
              <Input inputMode="decimal" {...bind("codMinOrderValue")} />
            </FormField>
            <FormField label="Largest COD order (₹)" name="codMaxOrderValue">
              <Input inputMode="decimal" {...bind("codMaxOrderValue")} />
            </FormField>
          </>
        )}
        <FormField label="Hold stock for (minutes)" name="reservationMinutes" required hint="While an order is unpaid.">
          <Input inputMode="numeric" {...bind("reservationMinutes")} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {CHOICES.map((c) => (
          <FormField key={c.key} label={c.label} name={c.key} required={!c.optional} hint={c.hint}>
            <Select
              value={choice[c.key]}
              onValueChange={(v) => setChoice((prev) => ({ ...prev, [c.key]: v as Decision }))}
            >
              <SelectTrigger id={c.key} className="w-full">
                <SelectValue placeholder="Not decided" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="YES">{c.yes}</SelectItem>
                <SelectItem value="NO">{c.no}</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        ))}
      </div>

      <SwitchField
        label="Apply the best coupon by itself"
        description="For apps that ask for it, and only while the shopper has not chosen a coupon."
        name="autoApplyCoupons"
        checked={autoApply}
        onCheckedChange={setAutoApply}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Starts on" name="effectiveFrom" required hint="Today: starts now.">
          <Input type="date" min={todayInIndia()} {...bind("effectiveFrom")} />
        </FormField>
        <FormField label="Stops from" name="effectiveTo" hint="Empty: no end.">
          <Input type="date" min={text.effectiveFrom || undefined} {...bind("effectiveTo")} />
        </FormField>
        <FormField label="Note" name="note" hint="For example, who approved it.">
          <Input {...bind("note")} maxLength={500} />
        </FormField>
      </div>
    </FormDialog>
  );
}

type ChoiceKey =
  | "pricesIncludeGst"
  | "sellerDiscountReducesTax"
  | "platformDiscountReducesTax"
  | "brandDiscountReducesTax"
  | "bankDiscountReducesTax"
  | "allowNonGstSellers"
  | "limitsAfterCoupon"
  | "refundFeesOnPartialCancel";

const LOWERS = { yes: "GST on the price after the discount", no: "GST on the price before the discount" };
const CHOICES: { key: ChoiceKey; label: string; yes: string; no: string; hint?: string; optional?: boolean }[] = [
  { key: "pricesIncludeGst", label: "Selling prices", yes: "Include GST", no: "GST is added at checkout" },
  {
    key: "allowNonGstSellers",
    label: "Sellers without regular GST",
    yes: "May sell inside their own state",
    no: "Cannot sell",
  },
  { key: "sellerDiscountReducesTax", label: "Discounts paid by sellers", ...LOWERS },
  { key: "platformDiscountReducesTax", label: "Discounts paid by Ad2Ship", ...LOWERS },
  {
    key: "brandDiscountReducesTax",
    label: "Discounts paid by a brand",
    ...LOWERS,
    optional: true,
    hint: "Until decided, such coupons cannot be used.",
  },
  {
    key: "bankDiscountReducesTax",
    label: "Discounts paid by a bank",
    ...LOWERS,
    optional: true,
    hint: "Until decided, such coupons cannot be used.",
  },
  {
    key: "limitsAfterCoupon",
    label: "Minimum order and free delivery",
    yes: "Compare the order after the coupon",
    no: "Compare the order before the coupon",
  },
  {
    key: "refundFeesOnPartialCancel",
    label: "Fees of a cancelled package",
    yes: "Give them back",
    no: "Keep them",
  },
];

function PreviewCard() {
  const [standard, setStandard] = React.useState("");
  const [sameDay, setSameDay] = React.useState("");
  const [gst, setGst] = React.useState("");
  const [coupon, setCoupon] = React.useState("");
  const [method, setMethod] = React.useState<CouponPaymentMethod>("COD");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<CheckoutRulePreview | null>(null);
  const [error, setError] = React.useState<AdminApiError | null>(null);
  const ready = (toAmount(standard) || toAmount(sameDay)) && toAmount(gst) !== null;

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const res = await checkoutRulesService.preview({
        standardItemsTotal: toAmount(standard) ?? undefined,
        sameDayItemsTotal: toAmount(sameDay) ?? undefined,
        gstPercent: toAmount(gst)!,
        couponDiscount: toAmount(coupon) || undefined,
        paymentMethod: method,
      });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(parseAdminApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void, placeholder?: string) => (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-[11px] text-muted-foreground">
        {label}
      </Label>
      <Input id={id} inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder} />
    </div>
  );

  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Try an order
        </span>
      }
      description="What the running rule charges for it. Nothing is saved."
    >
      <form onSubmit={run} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-start">
          {field("try-standard", "Standard items (₹)", standard, setStandard, "998")}
          {field("try-same-day", "Same-day items (₹)", sameDay, setSameDay)}
          {field("try-gst", "GST of the items (%) *", gst, setGst)}
          {field("try-coupon", "Coupon (₹)", coupon, setCoupon)}
          <div className="space-y-1">
            <Label htmlFor="try-method" className="text-[11px] text-muted-foreground">
              Payment
            </Label>
            <Select value={method} onValueChange={(v) => setMethod(v as CouponPaymentMethod)}>
              <SelectTrigger id="try-method" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="COD">Cash on delivery</SelectItem>
                <SelectItem value="PREPAID">Online</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button type="submit" size="sm" disabled={busy || !ready} className="gap-1.5 rounded-lg">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          Calculate
        </Button>
        {error && <ErrorBanner error={error} />}
        {result && (
          <DetailGrid
            columns={4}
            items={[
              { label: "Items", value: formatMoney(result.itemsTotal) },
              { label: "Coupon", value: formatMoney(result.couponDiscount) },
              { label: "Delivery", value: formatMoney(result.shippingFee) },
              { label: "COD fee", value: formatMoney(result.codFee) },
              { label: "GST in the total", value: formatMoney(result.taxTotal) },
              { label: "Customer pays", value: <strong>{formatMoney(result.grandTotal)}</strong> },
              result.charges.some((c) => c.isBelowMinimum) && {
                label: "Not allowed",
                value: "Below the smallest order for this delivery",
              },
              method === "COD" && result.codProblem && {
                label: "Cash on delivery",
                value:
                  result.codProblem === "COD_DISABLED"
                    ? "Off in this rule"
                    : result.codProblem === "COD_MIN_ORDER_VALUE"
                      ? "Order too small"
                      : "Order too large",
              },
            ]}
          />
        )}
      </form>
    </SectionCard>
  );
}
