"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { AlertTriangle, RotateCcw, Save } from "lucide-react";
import { SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, SwitchField } from "@/components/admin/form-dialog";
import { ListSkeleton } from "@/components/admin/list-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { quickDropService } from "@/features/admin/delivery/api.service";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { getFieldErrorsMap, notifyAdminApiError, parseAdminApiError } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/admin-format";
import type { QuickDropLimits, QuickDropSettings } from "@/types/delivery";

const CoveragePreview = dynamic(() => import("./coverage-preview"), { ssr: false });

type NumberKey = Exclude<keyof QuickDropLimits, "isEtaEnabled" | "nearbyOnly">;

interface LimitField {
  key: NumberKey;
  label: string;
  unit: string;
  min: number;
  max: number;
  decimals?: boolean;
  hint: string;
}

/** The same ranges as the API. */
const GROUPS: { title: string; fields: LimitField[] }[] = [
  {
    title: "What customers are offered",
    fields: [
      {
        key: "maxDeliveryMinutes",
        label: "Maximum delivery time",
        unit: "min",
        min: 5,
        max: 240,
        hint: "The longest time shown, buffer included. Above it, Quick Drop is not offered.",
      },
      {
        key: "maxDistanceKm",
        label: "Maximum distance",
        unit: "km",
        min: 0.5,
        max: 50,
        decimals: true,
        hint: "From the store to the customer, in a straight line.",
      },
      {
        key: "bufferMinutes",
        label: "Buffer",
        unit: "min",
        min: 0,
        max: 60,
        hint: "Added once per order. Customers only see the total.",
      },
    ],
  },
  {
    title: "How the time is worked out",
    fields: [
      {
        key: "minutesPerKm",
        label: "Riding time per km",
        unit: "min",
        min: 0.5,
        max: 30,
        decimals: true,
        hint: "Distances are straight lines, so allow for road bends here.",
      },
      {
        key: "pickupMinutes",
        label: "Pickup at the store",
        unit: "min",
        min: 0,
        max: 60,
        hint: "Taking the parcel, after it is packed.",
      },
      {
        key: "handoverMinutes",
        label: "Handover to the customer",
        unit: "min",
        min: 0,
        max: 60,
        hint: "Delivery code and cash at the door.",
      },
    ],
  },
  {
    title: "Riders",
    fields: [
      {
        key: "maxPickupsPerTrip",
        label: "Stores per delivery",
        unit: "stores",
        min: 1,
        max: 4,
        hint: "How many stores one rider may collect from for one order.",
      },
      {
        key: "locationValidSeconds",
        label: "Rider location valid for",
        unit: "sec",
        min: 15,
        max: 900,
        hint: "A rider whose last location is older gets no new orders.",
      },
    ],
  },
];
const FIELDS = GROUPS.flatMap((g) => g.fields);

type Form = { isEtaEnabled: boolean; nearbyOnly: boolean } & Record<NumberKey, string>;

const toForm = (s: QuickDropSettings): Form => ({
  isEtaEnabled: s.isEtaEnabled,
  nearbyOnly: s.nearbyOnly ?? false,
  ...(Object.fromEntries(FIELDS.map((f) => [f.key, String(s[f.key])])) as Record<
    NumberKey,
    string
  >),
});

function validate(form: Form): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of FIELDS) {
    const text = form[f.key].trim();
    const value = Number(text);
    if (!text || !Number.isFinite(value) || value < f.min || value > f.max)
      errors[f.key] = `Enter a number from ${f.min} to ${f.max}.`;
    else if (!f.decimals && !Number.isInteger(value)) errors[f.key] = "Enter a whole number.";
    else if (f.decimals && !/^\d+(\.\d{1,2})?$/.test(text))
      errors[f.key] = "Use at most 2 digits after the point.";
  }
  if (
    !errors.bufferMinutes &&
    !errors.maxDeliveryMinutes &&
    Number(form.bufferMinutes) >= Number(form.maxDeliveryMinutes)
  )
    errors.bufferMinutes = "The buffer must be shorter than the maximum delivery time.";
  return errors;
}

/** Rider 2 km from the store, customer 3 km from it, 5 minutes of packing. */
function example(form: Form): number {
  const n = (key: NumberKey) => Number(form[key]);
  return (
    Math.ceil(
      Math.max(5, 2 * n("minutesPerKm")) +
        n("pickupMinutes") +
        3 * n("minutesPerKm") +
        n("handoverMinutes")
    ) + n("bufferMinutes")
  );
}

/** The limits of Quick Drop: PUT /admin/settings/quick-drop. New orders follow them at once. */
export function QuickDropLimitsCard({
  isDeliveryOn,
  onSaved,
}: {
  isDeliveryOn: boolean;
  onSaved?: () => void;
}) {
  const query = useAdminQuery("settings:quick-drop", () =>
    quickDropService.get().then((r) => r.data)
  );
  const [preview, setPreview] = React.useState(false);
  const [edited, setEdited] = React.useState<Form | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [confirmOn, setConfirmOn] = React.useState(false);

  if (!query.data) {
    return query.error ? (
      <ErrorBanner error={query.error} onRetry={query.reload} />
    ) : (
      <ListSkeleton rows={4} />
    );
  }

  const saved = query.data;
  const form = edited ?? toForm(saved);
  const change = (patch: Partial<Form>) => setEdited({ ...form, ...patch });
  const reset = () => {
    setEdited(null);
    setErrors({});
  };

  const save = async () => {
    const limits = {
      isEtaEnabled: form.isEtaEnabled,
      nearbyOnly: form.nearbyOnly,
      ...Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key])])),
    } as QuickDropLimits;
    const res = await quickDropService.save(limits);
    query.setData(() => res.data);
    onSaved?.();
    reset();
    toast.success(res.message);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (form.isEtaEnabled && !saved.isEtaEnabled) {
      setConfirmOn(true);
      return;
    }
    setSaving(true);
    try {
      await save();
    } catch (err) {
      setErrors(getFieldErrorsMap(notifyAdminApiError(err)));
    } finally {
      setSaving(false);
    }
  };

  const valid = Object.keys(validate(form)).length === 0;
  const minutes = valid ? example(form) : null;
  const tooLong = minutes !== null && minutes > Number(form.maxDeliveryMinutes);

  return (
    <>
      <form onSubmit={submit} noValidate>
        <SectionCard
          title="Delivery time and limits"
          description={`Changes count for new orders only. Last saved ${formatDateTime(saved.updatedAt)}.`}
          actions={
            <>
              {edited && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={reset}
                  className="h-9 gap-1.5 rounded-lg"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={!edited || saving}
                className="h-9 gap-1.5 rounded-lg"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Saving…" : "Save"}
              </Button>
            </>
          }
          contentClassName="space-y-6"
        >
          <SwitchField
            label="Nearby only"
            description="Require a mapped address within the warehouse radius at checkout, even when the time check is off."
            checked={form.nearbyOnly}
            disabled={saving}
            onCheckedChange={(nearbyOnly) => change({ nearbyOnly })}
          />
          <SwitchField
            label="Delivery time check"
            description={
              form.isEtaEnabled
                ? "A rider must be able to deliver in time at checkout. Customers can browse stock in their city while riders are offline."
                : "Checkout uses warehouse hours and capacity. Customers can browse stock in their city regardless of rider availability."
            }
            checked={form.isEtaEnabled}
            disabled={saving}
            onCheckedChange={(isEtaEnabled) => change({ isEtaEnabled })}
          />

          {!isDeliveryOn && (
            <p className="text-xs text-muted-foreground">
              Quick delivery is switched off above, so these limits have no effect right now.
            </p>
          )}

          {saved.warnings.length > 0 && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-3.5 py-3 text-xs text-[var(--admin-warning-fg,#8A5300)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1.5">
                <p className="font-semibold">Quick Drop checkout may be unavailable</p>
                <ul className="list-disc space-y-1 pl-4 leading-relaxed">
                  {saved.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {GROUPS.map((group) => (
            <fieldset key={group.title} disabled={saving} className="space-y-3">
              <legend className="text-[13px] font-semibold text-foreground">{group.title}</legend>
              <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.fields.map((f) => (
                  <div key={f.key} className="min-w-0 space-y-1.5">
                    <Label htmlFor={f.key} className="text-[13px] font-medium">
                      {f.label}
                    </Label>
                    <div className="relative">
                      <Input
                        id={f.key}
                        inputMode={f.decimals ? "decimal" : "numeric"}
                        autoComplete="off"
                        value={form[f.key]}
                        onChange={(e) => change({ [f.key]: e.target.value })}
                        aria-invalid={Boolean(errors[f.key])}
                        aria-describedby={`${f.key}-hint`}
                        className="h-9 rounded-lg pr-16 tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        {f.unit}
                      </span>
                    </div>
                    <p
                      id={`${f.key}-hint`}
                      className={
                        errors[f.key]
                          ? "text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]"
                          : "text-xs leading-relaxed text-muted-foreground"
                      }
                    >
                      {errors[f.key] ?? f.hint}
                    </p>
                  </div>
                ))}
              </div>
            </fieldset>
          ))}

          <Button type="button" variant="outline" aria-expanded={preview} onClick={() => setPreview(!preview)}>
            {preview ? "Hide coverage map" : "Preview coverage map"}
          </Button>
          {preview && (
            <fieldset disabled={saving}>
              <CoveragePreview km={Number(form.maxDistanceKm)} change={(maxDistanceKm) => change({ maxDistanceKm })} />
            </fieldset>
          )}

          {minutes !== null && (
            <p className="rounded-lg bg-muted/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
              Example: rider 2 km from the store, customer 3 km from it, 5 minutes of packing. The
              customer sees{" "}
              <strong className="font-semibold text-foreground tabular-nums">
                {tooLong ? "no Quick Drop" : `${minutes} min`}
              </strong>
              {tooLong && `, because ${minutes} min is over the limit`}.
            </p>
          )}
        </SectionCard>
      </form>

      {confirmOn && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmOn(false)}
          title="Switch the delivery time check on?"
          description="This takes effect at once, for everybody."
          submitLabel="Switch on and save"
          tone="warning"
          size="sm"
          onSubmit={async () => {
            try {
              await save();
            } catch (err) {
              const parsed = parseAdminApiError(err);
              setErrors(getFieldErrorsMap(parsed));
              throw parsed;
            }
          }}
        >
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
            <li>Customers can browse stock in their city. Placing an order requires an on-duty rider with a fresh location.</li>
            <li>An order needs an address with a pin on the map, near the store.</li>
            <li>Quick Drop can only be paid in cash.</li>
            <li>The rider is booked together with the order.</li>
          </ul>
        </FormDialog>
      )}
    </>
  );
}
