"use client";

import * as React from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import type { PickerOption } from "@/components/admin/pickers";
import { useUser } from "@/context/UserContext";
import { clientValidationError } from "@/lib/admin-api";
import { toIndianDateInput, todayInIndia } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { couponsAdminService, type CouponInput } from "@/features/admin/coupons/api.service";
import { MultiPicker, readNumber } from "./coupon-shared";
import type {
  Coupon,
  CouponDeliveryType,
  CouponDiscountType,
  CouponFunding,
  CouponPaymentMethod,
  NamedRef,
} from "@/types/coupons";

const DISCOUNT_TYPES: { value: CouponDiscountType; label: string }[] = [
  { value: "FIXED", label: "Amount off (₹)" },
  { value: "PERCENT", label: "Percentage off" },
  { value: "BUY_X_GET_Y", label: "Buy X Get Y" },
  { value: "FREE_SHIPPING", label: "Off the delivery fee" },
];

const FUNDING: { value: CouponFunding; label: string; hint: string }[] = [
  { value: "PLATFORM", label: "Ad2Ship", hint: "Ad2Ship pays the whole discount. Sellers keep their full price." },
  { value: "SELLER", label: "One seller", hint: "One seller pays it, for its own items only, after it has agreed." },
  { value: "SHARED", label: "Sellers and Ad2Ship", hint: "Each seller pays its share on its own items after it has agreed. Ad2Ship pays the rest." },
];

const text = (value: number | string | null | undefined) =>
  value === null || value === undefined ? "" : String(value);
const options = (refs: NamedRef[] | undefined): PickerOption[] =>
  (refs ?? []).map((r) => ({ id: r.id, label: r.name }));

function useText(initial: number | string | null | undefined) {
  const [value, setValue] = React.useState(text(initial));
  return {
    value,
    input: {
      value,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(e.target.value),
    },
  };
}

/** `coupon` = edit. A used coupon keeps its code, discount, funding and targets. */
export function CouponFormDialog({
  coupon,
  onClose,
  onSaved,
}: {
  coupon: Coupon | null;
  onClose: () => void;
  onSaved: (coupon: Coupon) => void;
}) {
  const { user } = useUser();
  const canPickTaxonomy = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
  const editing = coupon !== null;
  const funder = (type: "PLATFORM" | "SELLER") => coupon?.funders.find((f) => f.type === type);

  const code = useText(coupon?.code);
  const title = useText(coupon?.title);
  const description = useText(coupon?.description);
  const [discountType, setDiscountType] = React.useState<CouponDiscountType>(coupon?.discountType ?? "FIXED");
  const buy = useText(coupon?.buyQuantity);
  const reward = useText(coupon?.rewardQuantity);
  const repeats = useText(coupon?.repeatLimit);
  const productIds = useText(coupon?.productIds?.join(", "));
  const variantIds = useText(coupon?.variantIds?.join(", "));
  const listingIds = useText(coupon?.listingIds?.join(", "));
  const collectionIds = useText(coupon?.collectionIds?.join(", "));
  const excludedProductIds = useText(coupon?.excludedProductIds?.join(", "));
  const excludedListingIds = useText(coupon?.excludedListingIds?.join(", "));
  const discountValue = useText(coupon?.discountValue);
  const maxDiscount = useText(coupon?.maxDiscount);
  const minOrderValue = useText(coupon?.minOrderValue);
  const [fundedBy, setFundedBy] = React.useState<CouponFunding>(coupon?.fundedBy ?? "PLATFORM");
  const sellerShare = useText(coupon?.fundedBy === "SHARED" ? funder("SELLER")?.sharePercent : "");
  const [sellers, setSellers] = React.useState<PickerOption[]>(options(coupon?.sellers));
  const [brands, setBrands] = React.useState<PickerOption[]>(options(coupon?.brands));
  const [categories, setCategories] = React.useState<PickerOption[]>(options(coupon?.categories));
  const totalBudget = useText(coupon?.totalBudget);
  const dailyBudget = useText(coupon?.dailyBudget);
  const platformBudget = useText(funder("PLATFORM")?.budget);
  const sellerBudget = useText(funder("SELLER")?.budget);
  const alertPercents = useText((coupon?.alertPercents ?? [50, 75, 90, 100]).join(", "));
  const usageLimit = useText(coupon?.usageLimit);
  const perCustomer = useText(coupon ? coupon.usageLimitPerCustomer : 1);
  const customerSaving = useText(coupon?.maxDiscountPerCustomer);
  const restoreLimit = useText(coupon?.restoreLimitPerCustomer);
  const startsOn = useText(coupon ? toIndianDateInput(coupon.startsAt) : todayInIndia());
  const endsOn = useText(toIndianDateInput(coupon?.endsAt));
  const [payment, setPayment] = React.useState<CouponPaymentMethod[]>(coupon?.paymentMethods ?? []);
  const [delivery, setDelivery] = React.useState<CouponDeliveryType[]>(coupon?.deliveryTypes ?? []);
  const [firstOrderOnly, setFirstOrderOnly] = React.useState(coupon?.firstOrderOnly ?? false);
  const [restoreOnCancel, setRestoreOnCancel] = React.useState(coupon?.restoreOnCancel ?? true);
  const [isListed, setIsListed] = React.useState(coupon?.isListed ?? true);

  const used = (coupon?.usedCount ?? 0) > 0;
  const sellersPay = fundedBy !== "PLATFORM";

  const submit = async () => {
    const errors: Record<string, string> = {};
    /** Empty clears the limit when editing and leaves it out when creating. */
    const number = (field: string, value: string, whole = false) => {
      const n = readNumber(value);
      if (n === null || (typeof n === "number" && (n < 0 || (whole && !Number.isInteger(n)))))
        errors[field] = whole ? "Enter a whole number." : "Enter an amount.";
      return n ?? (editing ? null : undefined);
    };
    if (code.value.trim().length < 3) errors.code = "Enter at least 3 characters.";
    if (!title.value.trim()) errors.title = "Title is required.";
    const worth = readNumber(discountValue.value);
    if (!worth || worth <= 0) errors.discountValue = "Enter the discount.";
    else if (discountType !== "FIXED" && worth > 100) errors.discountValue = "Enter 100 or less.";
    if (discountType === "FREE_SHIPPING" && fundedBy !== "PLATFORM")
      errors.fundedBy = "Only Ad2Ship can pay for delivery.";
    if (fundedBy === "SELLER" && sellers.length !== 1) errors.sellerIds = "Choose exactly one seller.";
    if (fundedBy === "SHARED" && sellers.length === 0) errors.sellerIds = "Choose at least one seller.";
    const share = readNumber(sellerShare.value);
    if (fundedBy === "SHARED" && (!share || share <= 0 || share >= 100))
      errors.sellerSharePercent = "Enter more than 0 and less than 100.";
    if (!startsOn.value) errors.startsAt = "Start date is required.";
    if (endsOn.value && endsOn.value <= startsOn.value) errors.endsAt = "End must be after the start.";
    const percents = alertPercents.value.split(",").map((p) => p.trim()).filter(Boolean).map(Number);
    if (percents.some((p) => !Number.isInteger(p) || p < 1 || p > 100))
      errors.alertPercents = "Whole numbers from 1 to 100, separated by commas.";

    const targets = (name: string, value: string) => {
      if (!value.trim()) {
        if (coupon?.[name as keyof Coupon] instanceof Array && (coupon[name as keyof Coupon] as string[]).length)
          errors[name] = "Keep at least one selection in a restricted group.";
        return undefined;
      }
      const ids = value.split(",").map((v) => v.trim());
      if (ids.some((v) => !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(v))) errors[name] = "Enter valid IDs.";
      return ids;
    };
    const body: CouponInput = {
      ...(discountType === "BUY_X_GET_Y" ? {
        buyQuantity: number("buyQuantity", buy.value, true) ?? undefined,
        rewardQuantity: number("rewardQuantity", reward.value, true) ?? undefined,
        repeatLimit: number("repeatLimit", repeats.value, true),
      } : {}),
      productIds: targets("productIds", productIds.value),
      variantIds: targets("variantIds", variantIds.value),
      listingIds: targets("listingIds", listingIds.value),
      collectionIds: targets("collectionIds", collectionIds.value),
      excludedProductIds: targets("excludedProductIds", excludedProductIds.value),
      excludedListingIds: targets("excludedListingIds", excludedListingIds.value),
      code: code.value.trim(),
      title: title.value.trim(),
      description: description.value.trim() || (editing ? null : undefined),
      discountType,
      discountValue: worth ?? undefined,
      maxDiscount: discountType === "FIXED" ? undefined : number("maxDiscount", maxDiscount.value),
      minOrderValue: number("minOrderValue", minOrderValue.value),
      fundedBy,
      sellerSharePercent: fundedBy === "SHARED" ? (share ?? undefined) : undefined,
      totalBudget: number("totalBudget", totalBudget.value),
      dailyBudget: number("dailyBudget", dailyBudget.value),
      platformBudget: fundedBy === "SELLER" ? undefined : number("platformBudget", platformBudget.value),
      sellerBudget: sellersPay ? number("sellerBudget", sellerBudget.value) : undefined,
      alertPercents: percents,
      sellerIds: sellers.map((s) => s.id),
      brandIds: brands.map((b) => b.id),
      categoryIds: categories.map((c) => c.id),
      usageLimit: number("usageLimit", usageLimit.value, true),
      usageLimitPerCustomer: number("usageLimitPerCustomer", perCustomer.value, true),
      maxDiscountPerCustomer: number("maxDiscountPerCustomer", customerSaving.value),
      restoreLimitPerCustomer: number("restoreLimitPerCustomer", restoreLimit.value, true),
      startsAt: dateUnchanged(coupon?.startsAt, startsOn.value) ?? `${startsOn.value}T00:00:00+05:30`,
      endsAt: endsOn.value
        ? (dateUnchanged(coupon?.endsAt, endsOn.value) ?? `${endsOn.value}T00:00:00+05:30`)
        : editing
          ? null
          : undefined,
      firstOrderOnly,
      paymentMethods: payment,
      deliveryTypes: delivery,
      restoreOnCancel,
      isListed,
    };
    if (Object.keys(errors).length) throw clientValidationError(errors);

    const res = editing
      ? await couponsAdminService.update(coupon.id, body)
      : await couponsAdminService.create(body);
    toast.success(res.message || "Coupon saved.");
    onSaved(res.data);
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${coupon.code}` : "New coupon"}
      submitLabel={editing ? "Save changes" : "Create coupon"}
      size="xl"
      notice={
        used
          ? "Customers have used this coupon: its code, discount, funding and targets are fixed."
          : editing && sellersPay
            ? "If you change the terms, sellers have to agree again before the coupon works on their items."
            : "A new coupon is off until you turn it on. One order takes one coupon."
      }
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Code" name="code" required hint="Letters, digits, dashes. Saved in capitals.">
          <Input id="code" {...code.input} disabled={used} maxLength={40} className="uppercase" />
        </FormField>
        <FormField label="Title" name="title" required hint="Shoppers see it." className="sm:col-span-2">
          <Input id="title" {...title.input} maxLength={120} />
        </FormField>
        <FormField label="Description" name="description" className="sm:col-span-3">
          <Textarea id="description" {...description.input} maxLength={500} rows={2} />
        </FormField>

        <FormField label="Discount" name="discountType" required>
          <Select value={discountType} onValueChange={(v) => setDiscountType(v as CouponDiscountType)} disabled={used}>
            <SelectTrigger id="discountType" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DISCOUNT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField
          label={discountType === "FIXED" ? "Amount (₹)" : "Percent"}
          name="discountValue"
          required
          hint={discountType === "FREE_SHIPPING" ? "100 makes delivery free." : undefined}
        >
          <Input id="discountValue" inputMode="decimal" {...discountValue.input} disabled={used} />
        </FormField>
        {discountType === "BUY_X_GET_Y" && (
          <>
            <FormField label="Buy units" name="buyQuantity" required><Input id="buyQuantity" type="number" min="1" disabled={used} {...buy.input} /></FormField>
            <FormField label="Reward units" name="rewardQuantity" required><Input id="rewardQuantity" type="number" min="1" disabled={used} {...reward.input} /></FormField>
            <FormField label="Max groups per order" name="repeatLimit"><Input id="repeatLimit" type="number" min="1" disabled={used} {...repeats.input} /></FormField>
          </>
        )}
        {discountType === "FIXED" ? (
          <div />
        ) : (
          <FormField label="At most per order (₹)" name="maxDiscount" hint="Empty: no limit.">
            <Input id="maxDiscount" inputMode="decimal" {...maxDiscount.input} disabled={used} />
          </FormField>
        )}
      </div>

      <Group title="Who pays" hint={FUNDING.find((f) => f.value === fundedBy)?.hint}>
        <FormField label="Paid by" name="fundedBy" required>
          <Select value={fundedBy} onValueChange={(v) => setFundedBy(v as CouponFunding)} disabled={used}>
            <SelectTrigger id="fundedBy" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FUNDING.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        {fundedBy === "SHARED" && (
          <FormField label="Sellers pay (%)" name="sellerSharePercent" required hint="Of the discount on their items.">
            <Input id="sellerSharePercent" inputMode="decimal" {...sellerShare.input} disabled={used} />
          </FormField>
        )}
        <FormField
          label="Sellers"
          name="sellerIds"
          required={sellersPay}
          hint={sellersPay ? "They are invited when you save." : "Empty: items of every seller."}
          className={fundedBy === "SHARED" ? "" : "sm:col-span-2"}
        >
          <MultiPicker
            kind="seller"
            id="sellerIds"
            value={sellers}
            onChange={setSellers}
            disabled={used}
            missingPermission={canPickSeller ? null : ADMIN_PERMISSIONS.SELLER_KYC_READ}
          />
        </FormField>
      </Group>

      <Group title="What it applies to" hint="Items have to match a brand and a category when both are set.">
        <FormField label="Brands" name="brandIds" hint="Empty: every brand.">
          <MultiPicker
            kind="brand"
            id="brandIds"
            value={brands}
            onChange={setBrands}
            disabled={used}
            missingPermission={canPickTaxonomy ? null : ADMIN_PERMISSIONS.TAXONOMY_MANAGE}
          />
        </FormField>
        <details className="col-span-full space-y-3">
          <summary className="cursor-pointer text-sm font-medium">Product filters and exclusions</summary>
          <p className="text-xs text-muted-foreground">Separate IDs by commas. Items must match every selected group. Exclusions always win.</p>
          <FormField label="product IDs" name="productIds"><Input id="productIds" disabled={used} {...productIds.input} /></FormField>
          <FormField label="variant IDs" name="variantIds"><Input id="variantIds" disabled={used} {...variantIds.input} /></FormField>
          <FormField label="listing IDs" name="listingIds"><Input id="listingIds" disabled={used} {...listingIds.input} /></FormField>
          <FormField label="collection IDs" name="collectionIds"><Input id="collectionIds" disabled={used} {...collectionIds.input} /></FormField>
          <FormField label="Excluded Product IDs" name="excludedProductIds"><Input id="excludedProductIds" disabled={used} {...excludedProductIds.input} /></FormField>
          <FormField label="Excluded Listing IDs" name="excludedListingIds"><Input id="excludedListingIds" disabled={used} {...excludedListingIds.input} /></FormField>
        </details>
        <FormField label="Categories" name="categoryIds" hint="With everything below them. Empty: all.">
          <MultiPicker
            kind="category"
            id="categoryIds"
            value={categories}
            onChange={setCategories}
            disabled={used}
            missingPermission={canPickTaxonomy ? null : ADMIN_PERMISSIONS.TAXONOMY_MANAGE}
          />
        </FormField>
        <FormField label="Smallest order (₹)" name="minOrderValue" hint="Of the items it applies to.">
          <Input id="minOrderValue" inputMode="decimal" {...minOrderValue.input} />
        </FormField>
        <Choices
          label="Delivery"
          hint="None ticked: both."
          options={[
            { value: "STANDARD", label: "Standard" },
            { value: "SAME_DAY", label: "Same-day" },
          ]}
          value={delivery}
          onChange={setDelivery}
        />
        <Choices
          label="Payment"
          hint="None ticked: both."
          options={[
            { value: "PREPAID", label: "Online" },
            { value: "COD", label: "Cash on delivery" },
          ]}
          value={payment}
          onChange={setPayment}
        />
      </Group>

      <Group title="Budget" hint="In rupees. An order that would go over a limit does not get the coupon.">
        <FormField label="Whole campaign" name="totalBudget" hint="Empty: no limit.">
          <Input id="totalBudget" inputMode="decimal" {...totalBudget.input} />
        </FormField>
        <FormField label="Per day" name="dailyBudget" hint="Indian day.">
          <Input id="dailyBudget" inputMode="decimal" {...dailyBudget.input} />
        </FormField>
        <FormField label="Alert at (%)" name="alertPercents">
          <Input id="alertPercents" {...alertPercents.input} />
        </FormField>
        {fundedBy !== "SELLER" && (
          <FormField label="Ad2Ship pays at most" name="platformBudget">
            <Input id="platformBudget" inputMode="decimal" {...platformBudget.input} />
          </FormField>
        )}
        {sellersPay && (
          <FormField label="Sellers pay at most, together" name="sellerBudget" hint="Each seller also sets its own limit.">
            <Input id="sellerBudget" inputMode="decimal" {...sellerBudget.input} />
          </FormField>
        )}
      </Group>

      <Group title="Dates and limits">
        <FormField label="Starts on" name="startsAt" required hint="Start of the day in India.">
          <Input id="startsAt" type="date" {...startsOn.input} />
        </FormField>
        <FormField label="Stops from" name="endsAt" hint="No longer works from this date. Empty: no end.">
          <Input id="endsAt" type="date" min={startsOn.value || undefined} {...endsOn.input} />
        </FormField>
        <FormField label="Uses altogether" name="usageLimit" hint="Orders. Empty: no limit.">
          <Input id="usageLimit" inputMode="numeric" {...usageLimit.input} />
        </FormField>
        <FormField label="Uses per customer" name="usageLimitPerCustomer">
          <Input id="usageLimitPerCustomer" inputMode="numeric" {...perCustomer.input} />
        </FormField>
        <FormField label="Saving per customer (₹)" name="maxDiscountPerCustomer" hint="Over all of their orders.">
          <Input id="maxDiscountPerCustomer" inputMode="decimal" {...customerSaving.input} />
        </FormField>
        {restoreOnCancel && (
          <FormField label="Given back at most" name="restoreLimitPerCustomer" hint="Times per customer. Empty: always.">
            <Input id="restoreLimitPerCustomer" inputMode="numeric" {...restoreLimit.input} />
          </FormField>
        )}
      </Group>

      <div className="grid gap-3 sm:grid-cols-3">
        <SwitchField
          label="First order only"
          name="firstOrderOnly"
          checked={firstOrderOnly}
          onCheckedChange={setFirstOrderOnly}
        />
        <SwitchField
          label="Give back when cancelled"
          description="Cancelling the whole order lets the customer use it again."
          name="restoreOnCancel"
          checked={restoreOnCancel}
          onCheckedChange={setRestoreOnCancel}
        />
        <SwitchField
          label="Show to shoppers"
          description="Off: it only works when the code is typed."
          name="isListed"
          checked={isListed}
          onCheckedChange={setIsListed}
        />
      </div>
    </FormDialog>
  );
}

/** A date that was not touched keeps its exact time, so saving does not change the terms. */
const dateUnchanged = (stored: string | null | undefined, day: string) =>
  stored && toIndianDateInput(stored) === day ? stored : undefined;

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3 border-t border-border pt-4">
      <legend className="sr-only">{title}</legend>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">{children}</div>
    </fieldset>
  );
}

function Choices<T extends string>({
  label,
  hint,
  options: list,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (next: T[]) => void;
}) {
  const id = React.useId();
  return (
    <div className="space-y-1.5" role="group" aria-label={label}>
      <p className="text-xs font-semibold">{label}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2 min-h-9 items-center">
        {list.map((o) => (
          <div key={o.value} className="flex items-center gap-2">
            <Checkbox
              id={`${id}-${o.value}`}
              checked={value.includes(o.value)}
              onCheckedChange={(on) =>
                onChange(on === true ? [...value, o.value] : value.filter((v) => v !== o.value))
              }
            />
            <Label htmlFor={`${id}-${o.value}`} className="text-xs font-normal">
              {o.label}
            </Label>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}
