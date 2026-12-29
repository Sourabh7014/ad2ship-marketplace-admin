"use client";

import * as React from "react";
import { toast } from "sonner";
import { RotateCcw, Save } from "lucide-react";
import { SectionCard } from "@/components/admin/detail-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { settingsAdminService } from "@/features/admin/settings/api.service";
import { getFieldErrorsMap, notifyAdminApiError } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import type { CacheArea, CacheAreaKind, CacheAreaSettings, CacheSettings } from "@/types/cache";
import {
  durationText,
  toDuration,
  toSeconds,
  unitsBetween,
  type DurationUnit,
} from "./cache-shared";

const GROUPS: { kind: CacheAreaKind; title: string; hint: string }[] = [
  {
    kind: "SERVER",
    title: "On our servers",
    hint: "A change saved in a panel refreshes them at once; open apps and browsers follow within 5 minutes. Prices and stock on the product page, in the cart and at checkout are never stored.",
  },
  {
    kind: "FILE",
    title: "Pictures",
    hint: "Kept by browsers and the app.",
  },
  {
    kind: "HISTORY",
    title: "On the customer’s phone",
    hint: "Kept by the app, so it also works offline. Switched off, the app keeps nothing.",
  },
];

const COVERS: Record<CacheArea, string> = {
  HOMEPAGE: "The homepage of the app and the website.",
  CATEGORIES: "Departments and categories.",
  BRANDS: "Brands and product types that the search box suggests.",
  PRODUCT_LIST: "Category pages, search results, filters and collections.",
  PRODUCT_DETAIL: "Texts and list of pictures of a product page.",
  RECOMMENDATIONS: "Which products suit a customer.",
  PRODUCT_IMAGES: "A changed picture gets a new address, so an old one is never shown.",
  RECENTLY_VIEWED: "Products the customer opened.",
  SEARCH_HISTORY: "What the customer searched for.",
};

interface Field {
  isEnabled: boolean;
  amount: string;
  unit: DurationUnit;
}
type Edits = Partial<Record<CacheArea, Field>>;

function toField({ isEnabled, seconds }: CacheAreaSettings): Field {
  const { amount, unit } = toDuration(seconds);
  return { isEnabled, amount: String(amount), unit };
}

const secondsOf = ({ amount, unit }: Field) => toSeconds({ amount: Number(amount), unit });
const rangeText = (area: CacheAreaSettings) =>
  `${durationText(area.minSeconds)} to ${durationText(area.maxSeconds)}`;

function problemOf(area: CacheAreaSettings, field: Field): string | undefined {
  const seconds = secondsOf(field);
  return /^\d+$/.test(field.amount.trim()) &&
    seconds >= area.minSeconds &&
    seconds <= area.maxSeconds
    ? undefined
    : `Enter a whole number: ${rangeText(area)}.`;
}

/** How long each area is kept: PUT /admin/settings/cache with only what was changed. */
export function CacheDurationsCard({
  cache,
  onSaved,
}: {
  cache: CacheSettings;
  onSaved: (next: CacheSettings) => void;
}) {
  const [edits, setEdits] = React.useState<Edits>({});
  const [errors, setErrors] = React.useState<Partial<Record<CacheArea, string>>>({});
  const [saving, setSaving] = React.useState(false);

  const fieldOf = (area: CacheAreaSettings) => edits[area.area] ?? toField(area);
  const changed = cache.areas.filter((area) => {
    const field = fieldOf(area);
    return field.isEnabled !== area.isEnabled || secondsOf(field) !== area.seconds;
  });

  const reset = () => {
    setEdits({});
    setErrors({});
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = Object.fromEntries(
      changed.flatMap((area) => {
        const problem = problemOf(area, fieldOf(area));
        return problem ? [[area.area, problem]] : [];
      })
    );
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const res = await settingsAdminService.saveCache({
        areas: changed.map((area) => {
          const field = fieldOf(area);
          return { area: area.area, isEnabled: field.isEnabled, seconds: secondsOf(field) };
        }),
      });
      onSaved(res.data);
      reset();
      toast.success(res.message);
    } catch (err) {
      const byField = getFieldErrorsMap(notifyAdminApiError(err));
      setErrors(
        Object.fromEntries(
          changed.map((area, i) => [area.area, byField[`areas.${i}.seconds`]])
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <SectionCard
        title="How long it is kept"
        description="Longer is faster, shorter is fresher. What was stored in a changed area is dropped."
        actions={
          <>
            {Object.keys(edits).length > 0 && (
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
              disabled={changed.length === 0 || saving}
              className="h-9 gap-1.5 rounded-lg"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving…" : "Save"}
            </Button>
          </>
        }
        contentClassName="space-y-6"
      >
        {!cache.isEnabled && (
          <p className="text-xs text-muted-foreground">
            Caching is switched off above. Until it is on again, only the lists on the
            customer’s phone follow these settings.
          </p>
        )}
        {GROUPS.map((group) => (
          <fieldset key={group.kind} disabled={saving} className="min-w-0 space-y-2">
            <legend className="text-[13px] font-semibold text-foreground">{group.title}</legend>
            <p className="text-xs leading-relaxed text-muted-foreground">{group.hint}</p>
            <ul className="divide-y divide-border">
              {cache.areas
                .filter((area) => area.kind === group.kind)
                .map((area) => (
                  <AreaRow
                    key={area.area}
                    area={area}
                    field={fieldOf(area)}
                    error={errors[area.area]}
                    onChange={(field) => {
                      setEdits((prev) => ({ ...prev, [area.area]: field }));
                      setErrors((prev) => ({ ...prev, [area.area]: undefined }));
                    }}
                  />
                ))}
            </ul>
          </fieldset>
        ))}
      </SectionCard>
    </form>
  );
}

function AreaRow({
  area,
  field,
  error,
  onChange,
}: {
  area: CacheAreaSettings;
  field: Field;
  error?: string;
  onChange: (next: Field) => void;
}) {
  const id = React.useId();
  const units = unitsBetween(area.minSeconds, area.maxSeconds);
  if (!units.includes(field.unit)) units.unshift(field.unit);

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2.5 py-3.5">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <Switch
          id={`${id}-on`}
          className="mt-0.5"
          checked={field.isEnabled}
          // Off also takes back a duration that was not saved: it cannot be edited then.
          onCheckedChange={(isEnabled) =>
            onChange({ ...(isEnabled ? field : toField(area)), isEnabled })
          }
        />
        <div className="min-w-0 space-y-0.5">
          <label htmlFor={`${id}-on`} className="text-[13px] font-medium text-foreground">
            {area.label}
          </label>
          <p className="text-xs leading-relaxed text-muted-foreground">{COVERS[area.area]}</p>
        </div>
      </div>

      <div className="w-72 space-y-1.5">
        <div className="flex gap-2">
          <Input
            aria-label={`How long: ${area.label}`}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-hint`}
            inputMode="numeric"
            autoComplete="off"
            value={field.amount}
            disabled={!field.isEnabled}
            onChange={(e) => onChange({ ...field, amount: e.target.value })}
            className="h-9 rounded-lg tabular-nums"
          />
          {units.length === 1 ? (
            <span className="flex w-28 shrink-0 items-center px-3 text-sm text-muted-foreground">
              {field.unit}
            </span>
          ) : (
            <Select
              value={field.unit}
              disabled={!field.isEnabled}
              onValueChange={(unit) => onChange({ ...field, unit: unit as DurationUnit })}
            >
              <SelectTrigger
                aria-label={`Unit: ${area.label}`}
                className="h-9 w-28 shrink-0 rounded-lg"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {units.map((unit) => (
                  <SelectItem key={unit} value={unit}>
                    {unit}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <p
          id={`${id}-hint`}
          className={cn(
            "text-xs leading-relaxed",
            error
              ? "font-medium text-[var(--admin-danger-fg,#B91C1C)]"
              : "text-muted-foreground"
          )}
        >
          {error ?? `${rangeText(area)}. Normally ${durationText(area.defaultSeconds)}.`}
        </p>
      </div>
    </li>
  );
}
