"use client";

import * as React from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Link2, Plus, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { GENDER_OPTIONS } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { Gender } from "@/types/admin";
import type {
  HomeActionFilters,
  HomeActionInput,
  HomeActionType,
  HomeDraftSection,
  HomeOption,
  HomeOptionType,
  ProductSort,
} from "@/types/homepages";
import {
  ACTION_TYPE_META,
  PRODUCT_SORTS,
  isProductSectionType,
} from "../homepage-rules";
import { HomepageOptionPicker } from "./homepage-shared";

const CLEAR_VALUE = "__none__";

const ALL_ACTION_TYPES: HomeActionType[] = [
  "PRODUCT",
  "CATEGORY",
  "COLLECTION",
  "BRAND",
  "SELLER",
  "COUPON",
  "SEARCH",
  "HOME_SECTION",
  "EXTERNAL_URL",
];

const TARGET_OPTION_TYPE: Partial<Record<HomeActionType, HomeOptionType>> = {
  PRODUCT: "product",
  CATEGORY: "category",
  COLLECTION: "collection",
  BRAND: "brand",
  SELLER: "seller",
  COUPON: "coupon",
};

const FILTER_ACTION_TYPES = new Set<HomeActionType>(["CATEGORY", "BRAND", "SELLER", "SEARCH"]);

interface HomeActionBuilderProps {
  value: HomeActionInput | null;
  onChange: (next: HomeActionInput | null) => void;
  /** Available product sections on the current homepage for HOME_SECTION links. */
  sections?: HomeDraftSection[];
  /** Existing target label from server resource or picker cache so selected option displays nicely. */
  initialTargetOption?: HomeOption | null;
  /** Disables clearing to null (e.g. COUPON_STRIP requires an action). */
  required?: boolean;
  /** Restricts action types (e.g. ["COUPON"] for COUPON_STRIP). */
  allowedTypes?: HomeActionType[];
  disabled?: boolean;
  fieldErrors?: Record<string, string>;
  label?: string;
}

export function describeActionPreview(
  action: HomeActionInput | null,
  targetLabel?: string | null
): string {
  if (!action) return "No custom link (uses item's default target if applicable).";
  switch (action.type) {
    case "PRODUCT":
      return `Opens Product: ${targetLabel || action.targetId || "not selected"}`;
    case "CATEGORY":
      return `Opens Category: ${targetLabel || action.targetId || "not selected"}${action.filters ? " (with filters)" : ""}`;
    case "COLLECTION":
      return `Opens Collection: ${targetLabel || action.targetId || "not selected"}`;
    case "BRAND":
      return `Opens Brand: ${targetLabel || action.targetId || "not selected"}${action.filters ? " (with filters)" : ""}`;
    case "SELLER":
      return `Opens Seller: ${targetLabel || action.targetId || "not selected"}${action.filters ? " (with filters)" : ""}`;
    case "COUPON":
      return `Applies / opens public offer: ${targetLabel || action.targetId || "not selected"}`;
    case "HOME_SECTION":
      return `Opens Homepage Section: ${action.sectionKey || "not selected"}`;
    case "EXTERNAL_URL":
      return `Opens approved HTTPS URL: ${action.url || "not entered"}`;
    case "SEARCH":
      return `Opens Filtered Product Search${action.filters?.q ? ` ("${action.filters.q}")` : ""}`;
    default:
      return "Custom link configured";
  }
}

export function HomeActionBuilder({
  value,
  onChange,
  sections = [],
  initialTargetOption,
  required = false,
  allowedTypes = ALL_ACTION_TYPES,
  disabled = false,
  fieldErrors = {},
  label = "Destination Link",
}: HomeActionBuilderProps) {
  const [targetCache, setTargetCache] = React.useState<Record<string, HomeOption>>({});
  const [filterCategoryOption, setFilterCategoryOption] = React.useState<HomeOption | null>(null);
  const [filterSellerOption, setFilterSellerOption] = React.useState<HomeOption | null>(null);
  const [filterBrandOptions, setFilterBrandOptions] = React.useState<HomeOption[]>([]);
  const [showFilters, setShowFilters] = React.useState(Boolean(value?.filters));
  const [sizeInput, setSizeInput] = React.useState("");
  const [colourInput, setColourInput] = React.useState("");

  const currentType = value?.type ?? null;
  const targetOptionType = currentType ? TARGET_OPTION_TYPE[currentType] : undefined;
  const selectedTargetOption: HomeOption | null =
    value?.targetId
      ? targetCache[value.targetId] ??
        (initialTargetOption?.id === value.targetId ? initialTargetOption : null) ?? {
          id: value.targetId,
          label: `Selected ID (${value.targetId.slice(0, 8)}…)`,
          sublabel: "Saved reference",
          imageUrl: null,
        }
      : null;

  const productSections = React.useMemo(
    () => sections.filter((s) => isProductSectionType(s.type)),
    [sections]
  );

  const handleTypeChange = (raw: string) => {
    if (raw === CLEAR_VALUE) {
      onChange(null);
      setShowFilters(false);
      return;
    }
    const nextType = raw as HomeActionType;
    if (nextType === currentType) return;

    // Cleanly reset incompatible fields when changing link type
    const next: HomeActionInput = { type: nextType };
    if (nextType === "SEARCH") {
      next.filters = { inStock: true };
      setShowFilters(true);
    } else if (!FILTER_ACTION_TYPES.has(nextType)) {
      setShowFilters(false);
    }
    onChange(next);
  };

  const updateFilters = (patch: Partial<HomeActionFilters>) => {
    if (!value) return;
    const nextFilters: HomeActionFilters = { ...(value.filters ?? {}), ...patch };
    onChange({ ...value, filters: nextFilters });
  };

  const addTag = (field: "size" | "colour", raw: string, maxLen: number) => {
    const trimmed = raw.trim().slice(0, maxLen);
    if (!trimmed || !value) return;
    const existing = value.filters?.[field] ?? [];
    if (existing.length >= 30 || existing.includes(trimmed)) return;
    updateFilters({ [field]: [...existing, trimmed] });
    if (field === "size") setSizeInput("");
    else setColourInput("");
  };

  const removeTag = (field: "size" | "colour", target: string) => {
    if (!value) return;
    const existing = value.filters?.[field] ?? [];
    updateFilters({ [field]: existing.filter((v) => v !== target) });
  };

  const isTargetType = Boolean(targetOptionType);
  const supportsFilters = currentType ? FILTER_ACTION_TYPES.has(currentType) : false;

  const missingSectionWarning =
    currentType === "HOME_SECTION" &&
    value?.sectionKey &&
    sections.length > 0 &&
    !productSections.some((s) => s.key === value.sectionKey && s.isVisible);

  const actionError =
    fieldErrors.action ||
    fieldErrors["action.type"] ||
    fieldErrors["action.targetId"] ||
    fieldErrors["action.sectionKey"] ||
    fieldErrors["action.url"] ||
    fieldErrors["action.filters"];

  return (
    <div className="rounded-xl border border-border/80 bg-muted/15 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold flex items-center gap-1.5">
          <Link2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          {label}
          {required && <span className="text-rose-500">*</span>}
        </Label>
        {!required && value && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleTypeChange(CLEAR_VALUE)}
            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive"
          >
            Clear link
          </Button>
        )}
      </div>

      <div className="space-y-1.5">
        <Select
          value={currentType ?? CLEAR_VALUE}
          onValueChange={handleTypeChange}
          disabled={disabled || (required && allowedTypes.length === 1 && currentType === allowedTypes[0])}
        >
          <SelectTrigger aria-label="Link destination type" className="h-9 rounded-lg text-xs">
            <SelectValue placeholder="Choose destination..." />
          </SelectTrigger>
          <SelectContent className="z-[70]">
            {!required && (
              <SelectItem value={CLEAR_VALUE}>No custom link (default)</SelectItem>
            )}
            {allowedTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {ACTION_TYPE_META[type].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {currentType && (
          <p className="text-[11px] text-muted-foreground">
            {ACTION_TYPE_META[currentType].description}
          </p>
        )}
      </div>

      {/* Target entity picker */}
      {isTargetType && targetOptionType && (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">
            {ACTION_TYPE_META[currentType!].label} target{" "}
            <span className="text-rose-500">*</span>
          </Label>
          <HomepageOptionPicker
            optionType={targetOptionType}
            value={selectedTargetOption}
            disabled={disabled}
            placeholder={`Choose ${ACTION_TYPE_META[currentType!].label.toLowerCase()}...`}
            searchPlaceholder={
              currentType === "COUPON"
                ? "Search public coupon code or title..."
                : `Search ${ACTION_TYPE_META[currentType!].label.toLowerCase()}...`
            }
            emptyText={
              currentType === "COUPON"
                ? "No running public coupons match. Only active public offers are eligible."
                : "No matching options found."
            }
            onChange={(opt) => {
              if (!value) return;
              if (opt) {
                setTargetCache((prev) => ({ ...prev, [opt.id]: opt }));
              }
              onChange({ ...value, targetId: opt?.id ?? null });
            }}
          />
          {currentType === "COUPON" && (
            <p className="text-[11px] text-muted-foreground">
              Only public running offers appear here. Private coupon codes are never exposed.
            </p>
          )}
          {fieldErrors["action.targetId"] && (
            <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
              {fieldErrors["action.targetId"]}
            </p>
          )}
        </div>
      )}

      {/* HOME_SECTION picker */}
      {currentType === "HOME_SECTION" && (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">
            Product Section <span className="text-[var(--admin-danger-fg)]">*</span>
          </Label>
          {productSections.length > 0 ? (
            <Select
              value={value?.sectionKey || ""}
              onValueChange={(nextKey) =>
                value && onChange({ ...value, sectionKey: nextKey })
              }
              disabled={disabled}
            >
              <SelectTrigger aria-label="Target product section" className="h-9 rounded-lg text-xs">
                <SelectValue placeholder="Choose a product carousel or look section..." />
              </SelectTrigger>
              <SelectContent className="z-[70]">
                {value?.sectionKey &&
                  !productSections.some((s) => s.key === value.sectionKey) && (
                    <SelectItem value={value.sectionKey}>
                      {value.sectionKey} (missing / not in draft)
                    </SelectItem>
                  )}
                {productSections.map((sec) => (
                  <SelectItem key={sec.id} value={sec.key}>
                    {sec.title || sec.key} ({sec.key})
                    {!sec.isVisible ? " · Hidden" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={value?.sectionKey ?? ""}
              maxLength={60}
              disabled={disabled}
              placeholder="e.g. trending-this-week"
              onChange={(e) =>
                value && onChange({ ...value, sectionKey: e.target.value.toLowerCase() })
              }
              className="h-9 font-mono text-xs rounded-lg"
            />
          )}
          {missingSectionWarning && (
            <p className="flex items-start gap-1.5 text-xs text-[var(--admin-warning-fg)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              This section key is missing or hidden on this homepage; publishing may block if shoppers cannot reach it.
            </p>
          )}
          {fieldErrors["action.sectionKey"] && (
            <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
              {fieldErrors["action.sectionKey"]}
            </p>
          )}
        </div>
      )}

      {/* EXTERNAL_URL input */}
      {currentType === "EXTERNAL_URL" && (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">
            Approved HTTPS URL <span className="text-[var(--admin-danger-fg)]">*</span>
          </Label>
          <Input
            type="url"
            value={value?.url ?? ""}
            maxLength={500}
            disabled={disabled}
            placeholder="https://ad2ship.com/festive-edit"
            onChange={(e) => value && onChange({ ...value, url: e.target.value })}
            className="h-9 text-xs font-mono rounded-lg"
          />
          <p className="text-xs text-muted-foreground flex items-start gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground" aria-hidden="true" />
            HTTPS only, without credentials. Backend validates approved domains (HOME_LINK_HOSTS).
          </p>
          {fieldErrors["action.url"] && (
            <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
              {fieldErrors["action.url"]}
            </p>
          )}
        </div>
      )}

      {/* Optional or required Search/Product Filters */}
      {supportsFilters && value && (
        <div className="space-y-2.5 pt-1 border-t border-border/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Product Listing Filters {currentType === "SEARCH" ? "(at least 1 required)" : "(optional)"}
            </span>
            {currentType !== "SEARCH" && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowFilters((s) => !s)}
                className="h-6 px-2 text-[11px] gap-1"
              >
                {showFilters ? (
                  <>
                    Hide <ChevronUp className="h-3 w-3" />
                  </>
                ) : (
                  <>
                    Configure <ChevronDown className="h-3 w-3" />
                  </>
                )}
              </Button>
            )}
          </div>

          {(showFilters || currentType === "SEARCH") && (
            <div className="space-y-3 rounded-lg border border-border/70 bg-background p-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Search keywords</Label>
                  <Input
                    value={value.filters?.q ?? ""}
                    maxLength={100}
                    disabled={disabled}
                    placeholder="e.g. silk kurta"
                    onChange={(e) => updateFilters({ q: e.target.value })}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Sort order</Label>
                  <Select
                    value={value.filters?.sort ?? CLEAR_VALUE}
                    onValueChange={(v) =>
                      updateFilters({ sort: v === CLEAR_VALUE ? undefined : (v as ProductSort) })
                    }
                    disabled={disabled}
                  >
                    <SelectTrigger className="h-8 text-xs rounded-md">
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent className="z-[70]">
                      <SelectItem value={CLEAR_VALUE}>Default (Newest)</SelectItem>
                      {PRODUCT_SORTS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Min Price (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    disabled={disabled}
                    value={value.filters?.minPrice ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      updateFilters({
                        minPrice: raw === "" ? undefined : Number(raw),
                      });
                    }}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Max Price (₹)</Label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    disabled={disabled}
                    value={value.filters?.maxPrice ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      updateFilters({
                        maxPrice: raw === "" ? undefined : Number(raw),
                      });
                    }}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Min Discount (%)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={99}
                    step={1}
                    disabled={disabled}
                    value={value.filters?.minDiscount ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      updateFilters({
                        minDiscount: raw === "" ? undefined : Number(raw),
                      });
                    }}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">Genders</Label>
                <div className="flex flex-wrap gap-3">
                  {GENDER_OPTIONS.map((g) => {
                    const checked = value.filters?.gender?.includes(g.value) ?? false;
                    return (
                      <label key={g.value} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                        <Checkbox
                          disabled={disabled}
                          checked={checked}
                          onCheckedChange={(on) => {
                            const curr = value.filters?.gender ?? [];
                            const next: Gender[] =
                              on === true
                                ? [...curr, g.value]
                                : curr.filter((x) => x !== g.value);
                            updateFilters({ gender: next });
                          }}
                        />
                        {g.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {currentType !== "CATEGORY" && (
                <div className="space-y-1">
                  <Label className="text-[11px]">Narrow by Category</Label>
                  <HomepageOptionPicker
                    optionType="category"
                    disabled={disabled}
                    placeholder="Any category"
                    value={
                      value.filters?.categoryId
                        ? filterCategoryOption?.id === value.filters.categoryId
                          ? filterCategoryOption
                          : {
                              id: value.filters.categoryId,
                              label: `Category (${value.filters.categoryId.slice(0, 8)}…)`,
                              sublabel: null,
                              imageUrl: null,
                            }
                        : null
                    }
                    onChange={(opt) => {
                      setFilterCategoryOption(opt);
                      updateFilters({ categoryId: opt?.id ?? undefined });
                    }}
                  />
                </div>
              )}

              {currentType !== "BRAND" && (
                <div className="space-y-1">
                  <Label className="text-[11px]">Filter by Brands</Label>
                  <HomepageOptionPicker
                    optionType="brand"
                    disabled={disabled}
                    value={null}
                    clearable={false}
                    placeholder="Add brand filter..."
                    onChange={(opt) => {
                      if (!opt) return;
                      const curr = value.filters?.brandId ?? [];
                      if (!curr.includes(opt.id) && curr.length < 50) {
                        setFilterBrandOptions((prev) =>
                          prev.some((b) => b.id === opt.id) ? prev : [...prev, opt]
                        );
                        updateFilters({ brandId: [...curr, opt.id] });
                      }
                    }}
                  />
                  {(value.filters?.brandId?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {value.filters!.brandId!.map((id) => {
                        const opt = filterBrandOptions.find((b) => b.id === id);
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px]"
                          >
                            {opt?.label || id.slice(0, 8)}
                            {!disabled && (
                              <button
                                type="button"
                                aria-label="Remove brand filter"
                                onClick={() =>
                                  updateFilters({
                                    brandId: value.filters!.brandId!.filter((b) => b !== id),
                                  })
                                }
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {currentType !== "SELLER" && (
                <div className="space-y-1">
                  <Label className="text-[11px]">Filter by Seller</Label>
                  <HomepageOptionPicker
                    optionType="seller"
                    disabled={disabled}
                    placeholder="Any seller"
                    value={
                      value.filters?.listingSellerId
                        ? filterSellerOption?.id === value.filters.listingSellerId
                          ? filterSellerOption
                          : {
                              id: value.filters.listingSellerId,
                              label: `Seller (${value.filters.listingSellerId.slice(0, 8)}…)`,
                              sublabel: null,
                              imageUrl: null,
                            }
                        : null
                    }
                    onChange={(opt) => {
                      setFilterSellerOption(opt);
                      updateFilters({ listingSellerId: opt?.id ?? undefined });
                    }}
                  />
                </div>
              )}

              {/* Sizes & Colours */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Sizes (e.g. M, UK 8)</Label>
                  <div className="flex gap-1">
                    <Input
                      value={sizeInput}
                      maxLength={20}
                      disabled={disabled}
                      placeholder="Add size"
                      onChange={(e) => setSizeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addTag("size", sizeInput, 20);
                        }
                      }}
                      className="h-8 text-xs rounded-md"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={disabled || !sizeInput.trim()}
                      onClick={() => addTag("size", sizeInput, 20)}
                      className="h-8 px-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {(value.filters?.size?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {value.filters!.size!.map((s) => (
                        <span
                          key={s}
                          className="inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px]"
                        >
                          {s}
                          {!disabled && (
                            <button type="button" onClick={() => removeTag("size", s)}>
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px]">Colours (e.g. Red, Navy)</Label>
                  <div className="flex gap-1">
                    <Input
                      value={colourInput}
                      maxLength={40}
                      disabled={disabled}
                      placeholder="Add colour"
                      onChange={(e) => setColourInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addTag("colour", colourInput, 40);
                        }
                      }}
                      className="h-8 text-xs rounded-md"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={disabled || !colourInput.trim()}
                      onClick={() => addTag("colour", colourInput, 40)}
                      className="h-8 px-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {(value.filters?.colour?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {value.filters!.colour!.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-2 py-0.5 text-[11px]"
                        >
                          {c}
                          {!disabled && (
                            <button type="button" onClick={() => removeTag("colour", c)}>
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <Label className="text-[11px]">Only show in-stock products</Label>
                <Switch
                  disabled={disabled}
                  checked={Boolean(value.filters?.inStock)}
                  onCheckedChange={(checked) => updateFilters({ inStock: checked })}
                />
              </div>
            </div>
          )}

          {fieldErrors["action.filters.maxPrice"] && (
            <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
              {fieldErrors["action.filters.maxPrice"]}
            </p>
          )}
          {fieldErrors["action.filters.minDiscount"] && (
            <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
              {fieldErrors["action.filters.minDiscount"]}
            </p>
          )}
        </div>
      )}

      {actionError && (
        <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
          {actionError}
        </p>
      )}

      <p
        className={cn(
          "rounded-lg border border-border/60 bg-background px-2.5 py-1.5 text-[11px] text-muted-foreground break-words",
          value && "text-foreground"
        )}
      >
        {describeActionPreview(value, selectedTargetOption?.label)}
      </p>
    </div>
  );
}
