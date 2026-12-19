"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { clientValidationError } from "@/lib/admin-api";
import { GENDER_OPTIONS } from "@/lib/admin-format";
import type { Gender } from "@/types/admin";
import type {
  CollectionRule,
  CollectionType,
  HomeCollectionDetail,
  HomeItemProduct,
  HomeMedia,
  HomeOption,
  ProductSort,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import {
  MAX_COLLECTION_PINNED_PRODUCTS,
  MAX_PRICE_FILTER,
  PRODUCT_SORTS,
  cleanCollectionRule,
  validateCollectionClient,
} from "../homepage-rules";
import {
  buildCreateCollectionPayload,
  buildUpdateCollectionPatch,
  collectionToFormState,
  type CollectionFormState,
} from "../homepage-serializers";
import {
  HomepageImageField,
  HomepageMediaThumb,
  HomepageOptionPicker,
  HomepageUsagePanel,
} from "./homepage-shared";

interface PinnedProductMeta {
  id: string;
  title: string;
  imageUrl: string | null;
  isAvailable: boolean;
}

export function CollectionFormDialog({
  collection,
  onClose,
  onSaved,
}: {
  collection: HomeCollectionDetail | null;
  onClose: () => void;
  onSaved: (saved: HomeCollectionDetail) => void;
}) {
  const editing = collection !== null;

  const [form, setForm] = React.useState<CollectionFormState>(() => {
    if (collection) return collectionToFormState(collection);
    return {
      title: "",
      slug: "",
      subtitle: "",
      type: "MANUAL",
      sort: "NEWEST",
      imageId: null,
      productIds: [],
      rule: null,
      isActive: true,
    };
  });

  const [imageMedia, setImageMedia] = React.useState<HomeMedia | null>(
    () => collection?.image ?? null
  );
  const [pinnedProducts, setPinnedProducts] = React.useState<PinnedProductMeta[]>(() =>
    (collection?.products ?? []).map((p: HomeItemProduct) => ({
      id: p.id,
      title: p.title,
      imageUrl: p.imageUrl,
      isAvailable: p.isAvailable,
    }))
  );
  const [categoryLabelMap, setCategoryLabelMap] = React.useState<Record<string, string>>({});
  const [brandLabelMap, setBrandLabelMap] = React.useState<Record<string, string>>({});

  // Attribute entry inputs for rule.attributes
  const [attrCodeInput, setAttrCodeInput] = React.useState("");
  const [attrValuesInput, setAttrValuesInput] = React.useState("");

  // Type switch confirmation when data would be discarded
  const [pendingTypeSwitch, setPendingTypeSwitch] = React.useState<CollectionType | null>(null);

  const hasLiveUsage = Boolean(
    collection?.usedBy?.some((u) => u.state === "LIVE" || u.state === "SCHEDULED")
  );
  const showsPins = form.type !== "RULE";
  const showsRule = form.type !== "MANUAL";

  const applyTypeSwitch = (nextType: CollectionType) => {
    setForm((prev) => ({
      ...prev,
      type: nextType,
      productIds: nextType === "RULE" ? [] : prev.productIds,
      rule: nextType === "MANUAL" ? null : prev.rule,
    }));
    if (nextType === "RULE") {
      setPinnedProducts([]);
    }
  };

  const handleTypeSelect = (nextType: CollectionType) => {
    if (nextType === form.type) return;
    const losingPins = nextType === "RULE" && pinnedProducts.length > 0;
    const losingRule = nextType === "MANUAL" && cleanCollectionRule(form.rule) !== null;
    if (losingPins || losingRule) {
      setPendingTypeSwitch(nextType);
      return;
    }
    applyTypeSwitch(nextType);
  };

  const updateRule = (patch: Partial<CollectionRule>) => {
    setForm((prev) => ({
      ...prev,
      rule: { ...(prev.rule ?? {}), ...patch },
    }));
  };

  const movePinnedProduct = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pinnedProducts.length) return;
    const next = [...pinnedProducts];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setPinnedProducts(next);
    setForm((prev) => ({ ...prev, productIds: next.map((p) => p.id) }));
  };

  const removePinnedProduct = (id: string) => {
    const next = pinnedProducts.filter((p) => p.id !== id);
    setPinnedProducts(next);
    setForm((prev) => ({ ...prev, productIds: next.map((p) => p.id) }));
  };

  const addPinnedProduct = (opt: HomeOption | null) => {
    if (!opt) return;
    if (pinnedProducts.some((p) => p.id === opt.id)) {
      toast.info(`"${opt.label}" is already in this collection.`);
      return;
    }
    if (pinnedProducts.length >= MAX_COLLECTION_PINNED_PRODUCTS) {
      toast.error(`A collection can hold at most ${MAX_COLLECTION_PINNED_PRODUCTS} pinned products.`);
      return;
    }
    const next = [
      ...pinnedProducts,
      { id: opt.id, title: opt.label, imageUrl: opt.imageUrl, isAvailable: true },
    ];
    setPinnedProducts(next);
    setForm((prev) => ({ ...prev, productIds: next.map((p) => p.id) }));
  };

  const addRuleAttribute = () => {
    const code = attrCodeInput.trim().toLowerCase();
    const values = attrValuesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
    if (!/^[a-z0-9_]{1,60}$/.test(code)) {
      toast.error("Attribute code must use lowercase letters, digits and underscores (max 60).");
      return;
    }
    if (values.length === 0) {
      toast.error("Enter at least one comma-separated attribute value.");
      return;
    }
    updateRule({
      attributes: {
        ...(form.rule?.attributes ?? {}),
        [code]: values,
      },
    });
    setAttrCodeInput("");
    setAttrValuesInput("");
  };

  return (
    <>
      <FormDialog
        open
        onOpenChange={(v) => !v && onClose()}
        title={editing ? `Edit Collection: ${collection.title}` : "New Homepage Collection"}
        description="Collections power product rails, collection grids, and homepage campaigns across both App and Website."
        submitLabel={editing ? "Save Collection" : "Create Collection"}
        size="xl"
        notice={
          editing && collection.usedBy.length > 0 ? (
            <div className="space-y-1">
              <p className="font-semibold">
                {hasLiveUsage
                  ? "Live impact warning: Changes to this collection apply immediately on live pages."
                  : "Used in active drafts or schedules."}
              </p>
              <p>
                {collection.usedBy.map((u) => `${u.platform} (${u.state}) · ${u.sectionKey}`).join(", ")}
              </p>
            </div>
          ) : undefined
        }
        onSubmit={async () => {
          const nextState: CollectionFormState = {
            ...form,
            imageId: imageMedia?.id ?? null,
            productIds: showsPins ? pinnedProducts.map((p) => p.id) : [],
            rule: showsRule ? cleanCollectionRule(form.rule) : null,
          };

          const errors = validateCollectionClient(nextState);
          if (Object.keys(errors).length > 0) {
            throw clientValidationError(errors);
          }

          if (editing && collection) {
            const patch = buildUpdateCollectionPatch(collection, nextState);
            if (Object.keys(patch).length === 0) {
              toast.info("No changes to save.");
              return;
            }
            const res = await homepagesAdminService.updateCollection(collection.id, patch);
            toast.success(res.message || "Collection updated.");
            onSaved(res.data);
          } else {
            const body = buildCreateCollectionPayload(nextState);
            const res = await homepagesAdminService.createCollection(body);
            toast.success(res.message || "Collection created.");
            onSaved(res.data);
          }
        }}
      >
        <div className="space-y-5">
          {editing && collection && collection.usedBy.length > 0 && (
            <HomepageUsagePanel usedBy={collection.usedBy} entityLabel="collection" />
          )}

          {/* Core Identity */}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Title" name="title" required hint="2 to 120 characters.">
              <Input
                id="title"
                value={form.title}
                maxLength={120}
                placeholder="e.g. Festive Kurtas Edit"
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              />
            </FormField>

            <FormField
              label="Web Slug (Optional)"
              name="slug"
              hint="Used in storefront collection URLs. Leave blank on create to auto-generate."
            >
              <Input
                id="slug"
                value={form.slug}
                maxLength={140}
                placeholder="festive-kurtas-edit"
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }))
                }
                className="font-mono text-xs"
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Collection Type" name="type" required>
              <Select
                value={form.type}
                onValueChange={(v) => handleTypeSelect(v as CollectionType)}
              >
                <SelectTrigger id="type" className="h-9 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[70]">
                  <SelectItem value="MANUAL">MANUAL (Chosen products)</SelectItem>
                  <SelectItem value="RULE">RULE (Dynamic filter rule)</SelectItem>
                  <SelectItem value="HYBRID">HYBRID (Pinned first + Rule)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Rule Product Sort" name="sort" hint="Applies to RULE and HYBRID fill products.">
              <Select
                value={form.sort}
                onValueChange={(v) => setForm((prev) => ({ ...prev, sort: v as ProductSort }))}
              >
                <SelectTrigger id="sort" className="h-9 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[70]">
                  {PRODUCT_SORTS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Subtitle (Optional)" name="subtitle" hint="Max 200 characters.">
              <Textarea
                id="subtitle"
                value={form.subtitle}
                maxLength={200}
                rows={1}
                onChange={(e) => setForm((prev) => ({ ...prev, subtitle: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField label="" name="imageId">
            <HomepageImageField
              label="Collection Cover Image (Optional)"
              value={imageMedia}
              initialMedia={collection?.image ?? null}
              onChange={(media) => {
                setImageMedia(media);
                setForm((prev) => ({ ...prev, imageId: media?.id ?? null }));
              }}
              hint="Fallback artwork when used as a tile image."
            />
          </FormField>

          {/* Pinned Products (MANUAL / HYBRID) */}
          {showsPins && (
            <FormField
              label={`Pinned Products (${pinnedProducts.length} / ${MAX_COLLECTION_PINNED_PRODUCTS})`}
              name="productIds"
              required
              hint={
                form.type === "HYBRID"
                  ? "Pinned products appear first in this exact order, followed by rule matches."
                  : "Ordered list of products shown in this collection. Saving replaces the full pinned list."
              }
            >
              <div className="space-y-3 rounded-xl border border-border/80 bg-muted/15 p-3">
                <HomepageOptionPicker
                  optionType="product"
                  value={null}
                  clearable={false}
                  placeholder="Search active products to pin..."
                  searchPlaceholder="Search product title or brand..."
                  onChange={addPinnedProduct}
                />

                {pinnedProducts.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    No products pinned yet. Search above to add products in display order.
                  </p>
                ) : (
                  <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {pinnedProducts.map((p, idx) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[11px] font-mono text-muted-foreground w-5 shrink-0">
                            {idx + 1}.
                          </span>
                          <HomepageMediaThumb
                            srcPath={p.imageUrl}
                            alt={p.title}
                            className="h-8 w-8 rounded object-cover shrink-0 border border-border"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-foreground truncate">{p.title}</p>
                            {!p.isAvailable && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                Off sale / archived — shoppers won&apos;t see this product
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === 0}
                            aria-label={`Move ${p.title} up`}
                            onClick={() => movePinnedProduct(idx, -1)}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === pinnedProducts.length - 1}
                            aria-label={`Move ${p.title} down`}
                            onClick={() => movePinnedProduct(idx, 1)}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove ${p.title}`}
                            onClick={() => removePinnedProduct(p.id)}
                            className="h-7 w-7 p-0 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </FormField>
          )}

          {/* Visual Rule Builder (RULE / HYBRID) */}
          {showsRule && (
            <FormField
              label="Dynamic Matching Rule"
              name="rule"
              required
              hint="Every product matching ALL specified conditions is included dynamically by the server."
            >
              <div className="space-y-4 rounded-xl border border-border/80 bg-muted/15 p-3.5">
                {/* Genders */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Genders (max 5)</Label>
                  <div className="flex flex-wrap gap-3">
                    {GENDER_OPTIONS.map((g) => {
                      const checked = form.rule?.genders?.includes(g.value) ?? false;
                      return (
                        <label
                          key={g.value}
                          className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(on) => {
                              const curr = form.rule?.genders ?? [];
                              const next: Gender[] =
                                on === true
                                  ? [...curr, g.value]
                                  : curr.filter((v) => v !== g.value);
                              updateRule({ genders: next });
                            }}
                          />
                          {g.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Categories & Brands */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Categories (max 20 · includes sub-categories)
                    </Label>
                    <HomepageOptionPicker
                      optionType="category"
                      value={null}
                      clearable={false}
                      placeholder="Add category..."
                      onChange={(opt) => {
                        if (!opt) return;
                        const curr = form.rule?.categoryIds ?? [];
                        if (curr.includes(opt.id) || curr.length >= 20) return;
                        setCategoryLabelMap((m) => ({ ...m, [opt.id]: opt.label }));
                        updateRule({ categoryIds: [...curr, opt.id] });
                      }}
                    />
                    {(form.rule?.categoryIds?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {form.rule!.categoryIds!.map((id) => (
                          <Badge key={id} variant="outline" className="gap-1 text-[11px] font-normal">
                            {categoryLabelMap[id] || `${id.slice(0, 8)}…`}
                            <button
                              type="button"
                              aria-label="Remove category"
                              onClick={() =>
                                updateRule({
                                  categoryIds: form.rule!.categoryIds!.filter((c) => c !== id),
                                })
                              }
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Brands (max 50)</Label>
                    <HomepageOptionPicker
                      optionType="brand"
                      value={null}
                      clearable={false}
                      placeholder="Add brand..."
                      onChange={(opt) => {
                        if (!opt) return;
                        const curr = form.rule?.brandIds ?? [];
                        if (curr.includes(opt.id) || curr.length >= 50) return;
                        setBrandLabelMap((m) => ({ ...m, [opt.id]: opt.label }));
                        updateRule({ brandIds: [...curr, opt.id] });
                      }}
                    />
                    {(form.rule?.brandIds?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {form.rule!.brandIds!.map((id) => (
                          <Badge key={id} variant="outline" className="gap-1 text-[11px] font-normal">
                            {brandLabelMap[id] || `${id.slice(0, 8)}…`}
                            <button
                              type="button"
                              aria-label="Remove brand"
                              onClick={() =>
                                updateRule({
                                  brandIds: form.rule!.brandIds!.filter((b) => b !== id),
                                })
                              }
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Prices & Min Discount */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField label="Min Price (₹)" name="rule.minPrice">
                    <Input
                      id="rule.minPrice"
                      type="number"
                      min={0}
                      max={MAX_PRICE_FILTER}
                      step={1}
                      value={form.rule?.minPrice ?? ""}
                      onChange={(e) =>
                        updateRule({
                          minPrice: e.target.value === "" ? undefined : Number(e.target.value),
                        })
                      }
                    />
                  </FormField>
                  <FormField label="Max Price (₹)" name="rule.maxPrice">
                    <Input
                      id="rule.maxPrice"
                      type="number"
                      min={0}
                      max={MAX_PRICE_FILTER}
                      step={1}
                      value={form.rule?.maxPrice ?? ""}
                      onChange={(e) =>
                        updateRule({
                          maxPrice: e.target.value === "" ? undefined : Number(e.target.value),
                        })
                      }
                    />
                  </FormField>
                  <FormField label="Min Discount (%)" name="rule.minDiscount" hint="1 to 99">
                    <Input
                      id="rule.minDiscount"
                      type="number"
                      min={1}
                      max={99}
                      step={1}
                      value={form.rule?.minDiscount ?? ""}
                      onChange={(e) =>
                        updateRule({
                          minDiscount: e.target.value === "" ? undefined : Number(e.target.value),
                        })
                      }
                    />
                  </FormField>
                </div>

                {/* Product Attributes */}
                <div className="space-y-2 border-t border-border/60 pt-3">
                  <Label className="text-xs font-semibold">
                    Product Attributes (e.g. code <code className="font-mono">occasion</code> → <code className="font-mono">Party, Wedding</code>)
                  </Label>
                  <div className="grid gap-2 sm:grid-cols-[160px_1fr_auto]">
                    <Input
                      value={attrCodeInput}
                      maxLength={60}
                      placeholder="attribute_code"
                      onChange={(e) => setAttrCodeInput(e.target.value.toLowerCase())}
                      className="h-8 text-xs font-mono"
                    />
                    <Input
                      value={attrValuesInput}
                      placeholder="Comma-separated values (max 30)"
                      onChange={(e) => setAttrValuesInput(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={addRuleAttribute}
                      className="h-8 gap-1 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                  {form.rule?.attributes && Object.keys(form.rule.attributes).length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {Object.entries(form.rule.attributes).map(([code, vals]) => (
                        <div
                          key={code}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0">
                            <code className="font-mono font-semibold text-primary">{code}</code>
                            <span className="text-muted-foreground"> = {vals.join(", ")}</span>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove attribute ${code}`}
                            onClick={() => {
                              const nextAttrs = { ...(form.rule?.attributes ?? {}) };
                              delete nextAttrs[code];
                              updateRule({ attributes: nextAttrs });
                            }}
                            className="text-muted-foreground hover:text-[var(--admin-danger-fg)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </FormField>
          )}

          <SwitchField
            label="Active"
            description="Turning a collection off removes its products from live sections immediately."
            name="isActive"
            checked={form.isActive}
            onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))}
          />
        </div>
      </FormDialog>

      {/* Type switch confirmation */}
      <AlertDialog
        open={Boolean(pendingTypeSwitch)}
        onOpenChange={(v) => !v && setPendingTypeSwitch(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch collection type to {pendingTypeSwitch}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingTypeSwitch === "RULE"
                ? `Switching to RULE will clear the ${pinnedProducts.length} pinned product(s) from this form.`
                : "Switching to MANUAL will clear the dynamic rule filters from this form."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Current Type</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingTypeSwitch) applyTypeSwitch(pendingTypeSwitch);
                setPendingTypeSwitch(null);
              }}
            >
              Confirm Switch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
