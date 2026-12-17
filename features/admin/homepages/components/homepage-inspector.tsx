"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ExternalLink,
  Info,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { SwitchField } from "@/components/admin/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getFieldErrorsMap, notifyAdminApiError, parseAdminApiError } from "@/lib/admin-api";
import type { DeliveryType } from "@/types/admin";
import type {
  CreateHomeItemInput,
  HomeDraft,
  HomeDraftGroupItem,
  HomeDraftItem,
  HomeDraftSection,
  HomeDraftTab,
  HomeMedia,
  HomeOption,
  HomeSectionTypeRule,
  HomeSlot,
  UpdateHomeItemInput,
  UpdateHomeSectionInput,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import {
  fromIstDateTimeLocalInput,
  preserveOrBuildIstIso,
  toIstDateTimeLocalInput,
} from "../homepage-dates";
import {
  allowsSectionCampaign,
  CONTENT_SOURCE_META,
  findSectionRule,
  getSectionUiMeta,
  getSectionValidationSummary,
  isPinnedSource,
  ITEM_KIND_LABEL,
  resolveItemKindForSection,
  SLOT_LABELS,
  TRUST_ICONS,
  VALID_FILL_SOURCES,
  validateItemClient,
  validateSectionClient,
  type ItemDraftFormInput,
  type SectionDraftFormInput,
} from "../homepage-rules";
import {
  buildCreateItemPayload,
  buildUpdateItemPatch,
  buildUpdateSectionPatch,
  itemToFormState,
  sectionToFormState,
} from "../homepage-serializers";
import { HomeActionBuilder } from "./home-action-builder";
import type { EditorSelection } from "./homepage-canvas";
import {
  HomepageImageField,
  HomepageMediaThumb,
  HomepageOptionPicker,
  InspectorField,
} from "./homepage-shared";

const NO_FILTER_VALUE = "__all__";
const NO_THEME = "__none__";

export interface InspectorConflictState {
  targetKey: string;
  sectionId: string;
  kind: "section" | "item" | "new-item";
  summary: string;
}

interface HomepageInspectorProps {
  draft: HomeDraft;
  sectionRules: HomeSectionTypeRule[];
  tabs: HomeDraftTab[];
  selection: EditorSelection | null;
  canManage: boolean;
  canManageContent: boolean;
  mutationBusy: boolean;
  couponOptionsById: Record<string, HomeOption>;
  onSaveSection: (sectionId: string, patch: UpdateHomeSectionInput) => Promise<void>;
  onCreateItem: (sectionId: string, payload: CreateHomeItemInput) => Promise<void>;
  onSaveItem: (
    sectionId: string,
    itemId: string,
    patch: UpdateHomeItemInput
  ) => Promise<void>;
  onDeleteSection: (section: HomeDraftSection) => void;
  onDeleteItem: (sectionId: string, item: HomeDraftItem | HomeDraftGroupItem, isGroupChild?: boolean) => void;
  onDirtyChange: (dirtyTargetKey: string | null) => void;
  onCancelNewItem: (sectionId: string) => void;
}

export function HomepageInspector({
  draft,
  sectionRules,
  tabs,
  selection,
  canManage,
  canManageContent,
  mutationBusy,
  couponOptionsById,
  onSaveSection,
  onCreateItem,
  onSaveItem,
  onDeleteSection,
  onDeleteItem,
  onDirtyChange,
  onCancelNewItem,
}: HomepageInspectorProps) {
  if (!selection) {
    return (
      <div className="p-5 text-center space-y-2 text-xs text-muted-foreground">
        <Info className="h-6 w-6 mx-auto text-muted-foreground/60" aria-hidden="true" />
        <p className="font-semibold text-foreground">Nothing selected</p>
        <p>Select any section or item from the outline or canvas to edit its properties.</p>
      </div>
    );
  }

  const section = draft.sections.find((s) => s.id === selection.sectionId);
  if (!section) {
    return (
      <div className="p-5 text-xs text-muted-foreground">
        Selected section is no longer in this draft.
      </div>
    );
  }

  const rule = findSectionRule(sectionRules, draft.platform, section.type);

  if (selection.kind === "section") {
    return (
      <SectionInspectorForm
        key={`sec-${section.id}-${draft.revision}`}
        draft={draft}
        section={section}
        rule={rule}
        tabs={tabs}
        canManage={canManage}
        mutationBusy={mutationBusy}
        onSave={onSaveSection}
        onDelete={() => onDeleteSection(section)}
        onDirtyChange={(dirty) => onDirtyChange(dirty ? `section:${section.id}` : null)}
      />
    );
  }

  if (selection.kind === "new-item") {
    const targetSlot = selection.slot ?? (rule?.slots[0]?.slot ?? null);
    return (
      <ItemInspectorForm
        key={`new-${section.id}-${targetSlot ?? "main"}-${selection.parentGroupId ?? "top"}`}
        mode="create"
        draft={draft}
        section={section}
        rule={rule}
        existingItem={null}
        initialSlot={targetSlot}
        parentGroupId={selection.parentGroupId}
        canManage={canManage}
        canManageContent={canManageContent}
        mutationBusy={mutationBusy}
        couponOptionsById={couponOptionsById}
        onCreate={(payload) => onCreateItem(section.id, payload)}
        onCancelCreate={() => {
          onDirtyChange(null);
          onCancelNewItem(section.id);
        }}
        onDirtyChange={(dirty) =>
          onDirtyChange(
            dirty
              ? `new:${section.id}:${targetSlot ?? ""}:${selection.parentGroupId ?? ""}`
              : null
          )
        }
      />
    );
  }

  const topItem = section.items.find((i) => i.id === selection.itemId) ?? null;
  let foundChild: HomeDraftGroupItem | null = null;
  if (!topItem && selection.parentGroupId) {
    const parent = section.items.find((i) => i.id === selection.parentGroupId);
    foundChild = parent?.children.find((c) => c.id === selection.itemId) ?? null;
  } else if (!topItem) {
    for (const grp of section.items) {
      const ch = grp.children.find((c) => c.id === selection.itemId);
      if (ch) {
        foundChild = ch;
        break;
      }
    }
  }

  const targetItem = topItem ?? foundChild;
  if (!targetItem) {
    return (
      <div className="p-5 text-xs text-muted-foreground">
        Selected item is no longer in this section.
      </div>
    );
  }

  const inGroup = Boolean(foundChild);

  return (
    <ItemInspectorForm
      key={`item-${targetItem.id}-${draft.revision}`}
      mode="edit"
      draft={draft}
      section={section}
      rule={rule}
      existingItem={targetItem}
      initialSlot={targetItem.slot}
      parentGroupId={selection.parentGroupId}
      inGroup={inGroup}
      canManage={canManage}
      canManageContent={canManageContent}
      mutationBusy={mutationBusy}
      couponOptionsById={couponOptionsById}
      onSave={(patch) => onSaveItem(section.id, targetItem.id, patch)}
      onDelete={() => onDeleteItem(section.id, targetItem, inGroup)}
      onDirtyChange={(dirty) => onDirtyChange(dirty ? `item:${targetItem.id}` : null)}
    />
  );
}

// ── Section Settings Form ───────────────────────────────────────────────────

function SectionInspectorForm({
  draft,
  section,
  rule,
  tabs,
  canManage,
  mutationBusy,
  onSave,
  onDelete,
  onDirtyChange,
}: {
  draft: HomeDraft;
  section: HomeDraftSection;
  rule: HomeSectionTypeRule | null;
  tabs: HomeDraftTab[];
  canManage: boolean;
  mutationBusy: boolean;
  onSave: (sectionId: string, patch: UpdateHomeSectionInput) => Promise<void>;
  onDelete: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [form, setForm] = React.useState<SectionDraftFormInput>(() => sectionToFormState(section));
  const [startsLocal, setStartsLocal] = React.useState(() =>
    toIstDateTimeLocalInput(section.startsAt)
  );
  const [endsLocal, setEndsLocal] = React.useState(() => toIstDateTimeLocalInput(section.endsAt));
  const [collectionOption, setCollectionOption] = React.useState<HomeOption | null>(() =>
    section.collection
      ? { id: section.collection.id, label: section.collection.name, sublabel: null, imageUrl: null }
      : null
  );
  const [campaignOption, setCampaignOption] = React.useState<HomeOption | null>(() =>
    section.campaign
      ? { id: section.campaign.id, label: section.campaign.name, sublabel: null, imageUrl: null }
      : null
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  const nextStartsAt = preserveOrBuildIstIso(section.startsAt, startsLocal);
  const nextEndsAt = preserveOrBuildIstIso(section.endsAt, endsLocal);

  const nextFormWithDates: SectionDraftFormInput = React.useMemo(
    () => ({ ...form, startsAt: nextStartsAt, endsAt: nextEndsAt }),
    [form, nextStartsAt, nextEndsAt]
  );

  const pendingPatch = React.useMemo(
    () => buildUpdateSectionPatch(draft.platform, section, nextFormWithDates, draft.revision, rule),
    [draft.platform, draft.revision, section, nextFormWithDates, rule]
  );

  const isDirty = Object.keys(pendingPatch).length > 1; // >1 because `revision` is always present

  React.useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const uiMeta = getSectionUiMeta(section.type);
  const summary = getSectionValidationSummary(draft.platform, section, draft.sections, rule);
  const needsCollection = form.source === "COLLECTION" || form.fillSource === "COLLECTION";
  const allowCampaign = allowsSectionCampaign(section.type, form.source, rule);
  const switchingToAutoWithPins =
    !isPinnedSource(form.source) && section.items.length > 0 && rule && rule.slots.length === 0;

  const handleReset = () => {
    setForm(sectionToFormState(section));
    setStartsLocal(toIstDateTimeLocalInput(section.startsAt));
    setEndsLocal(toIstDateTimeLocalInput(section.endsAt));
    setCollectionOption(
      section.collection
        ? { id: section.collection.id, label: section.collection.name, sublabel: null, imageUrl: null }
        : null
    );
    setCampaignOption(
      section.campaign
        ? { id: section.campaign.id, label: section.campaign.name, sublabel: null, imageUrl: null }
        : null
    );
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !rule || saving || mutationBusy) return;

    const valErrors = validateSectionClient(draft.platform, nextFormWithDates, rule);
    setErrors(valErrors);
    if (Object.keys(valErrors).length > 0) {
      toast.error("Fix the highlighted section errors.");
      return;
    }

    if (!isDirty) {
      toast.info("No section changes to save.");
      return;
    }

    setSaving(true);
    try {
      await onSave(section.id, pendingPatch);
      setErrors({});
    } catch (err) {
      const parsed = parseAdminApiError(err);
      const mapped = getFieldErrorsMap(parsed);
      if (Object.keys(mapped).length > 0) setErrors(mapped);
      notifyAdminApiError(parsed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-4">
      <div className="space-y-1 border-b border-border/80 pb-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">{uiMeta?.label ?? section.type}</p>
          {isDirty && <Badge variant="warning" className="text-[10px]">Unsaved edits</Badge>}
        </div>
        <p className="text-[11px] text-muted-foreground font-mono">
          type: {section.type} · key: {section.key} (immutable)
        </p>
        <p className="text-[11px] text-muted-foreground">
          {uiMeta?.capacitySummary ?? "Custom server section rule"} · Pinned items:{" "}
          {section.items.length}
        </p>
      </div>

      {!rule && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          Unknown section rule on {draft.platform}. Editing is disabled to avoid corrupting server data.
        </div>
      )}

      {summary.errors.length > 0 && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1">
          <p className="font-semibold">Publish requirements remaining:</p>
          {summary.errors.map((err, i) => (
            <p key={i}>• {err}</p>
          ))}
        </div>
      )}

      <InspectorField label="Section Title" name="edit-sec-title" error={errors.title}>
        <Input
          id="edit-sec-title"
          value={form.title}
          maxLength={120}
          disabled={!canManage || !rule}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="Optional title (max 120 chars)"
        />
      </InspectorField>

      <InspectorField label="Subtitle" name="edit-sec-subtitle" error={errors.subtitle}>
        <Input
          id="edit-sec-subtitle"
          value={form.subtitle}
          maxLength={200}
          disabled={!canManage || !rule}
          onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
          placeholder="Optional subtitle (max 200 chars)"
        />
      </InspectorField>

      {rule && rule.sources.length > 1 && (
        <InspectorField label="Content Source" name="edit-sec-source" error={errors.source}>
          <Select
            disabled={!canManage}
            value={form.source}
            onValueChange={(nextSource) => {
              setForm((f) => ({
                ...f,
                source: nextSource,
                fillSource: nextSource === "HYBRID" ? f.fillSource || "NEW_ARRIVALS" : null,
                collectionId:
                  nextSource === "COLLECTION" ||
                  (nextSource === "HYBRID" && f.fillSource === "COLLECTION")
                    ? f.collectionId
                    : null,
                campaignId: allowsSectionCampaign(section.type, nextSource, rule)
                  ? f.campaignId
                  : null,
              }));
              if (nextSource !== "COLLECTION" && nextSource !== "HYBRID") {
                setCollectionOption(null);
              }
              if (!allowsSectionCampaign(section.type, nextSource, rule)) {
                setCampaignOption(null);
              }
            }}
          >
            <SelectTrigger id="edit-sec-source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {rule.sources.map((src) => (
                <SelectItem key={src} value={src}>
                  {CONTENT_SOURCE_META[src as keyof typeof CONTENT_SOURCE_META]?.label ?? src}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InspectorField>
      )}

      {switchingToAutoWithPins && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Switching to <strong>{form.source}</strong> does not automatically delete your{" "}
            {section.items.length} pinned item(s), but releasing requires 0 pinned items on
            automatic sources. Remove them from the canvas after saving if you proceed.
          </span>
        </div>
      )}

      {form.source === "HYBRID" && (
        <InspectorField label="Fill Source" name="edit-sec-fill" required error={errors.fillSource}>
          <Select
            disabled={!canManage}
            value={form.fillSource ?? "NEW_ARRIVALS"}
            onValueChange={(v) => {
              setForm((f) => ({
                ...f,
                fillSource: v,
                collectionId: v === "COLLECTION" ? f.collectionId : null,
              }));
              if (v !== "COLLECTION") setCollectionOption(null);
            }}
          >
            <SelectTrigger id="edit-sec-fill">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VALID_FILL_SOURCES.map((fs) => (
                <SelectItem key={fs.value} value={fs.value}>
                  {fs.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InspectorField>
      )}

      {needsCollection && (
        <InspectorField label="Collection" name="edit-sec-collection" required error={errors.collectionId}>
          <HomepageOptionPicker
            optionType="collection"
            disabled={!canManage}
            value={collectionOption}
            onChange={(opt) => {
              setCollectionOption(opt);
              setForm((f) => ({ ...f, collectionId: opt?.id ?? null }));
            }}
            placeholder="Select collection..."
          />
        </InspectorField>
      )}

      {allowCampaign && (
        <InspectorField
          label="Homepage Campaign"
          name="edit-sec-campaign"
          error={errors.campaignId}
          hint={
            form.source === "CAMPAIGN"
              ? "Leave empty to let the backend choose the highest-priority active campaign."
              : "Optional merchandising campaign highlight."
          }
        >
          <HomepageOptionPicker
            optionType="campaign"
            disabled={!canManage}
            value={campaignOption}
            onChange={(opt) => {
              setCampaignOption(opt);
              setForm((f) => ({ ...f, campaignId: opt?.id ?? null }));
            }}
            placeholder="Auto-select highest priority"
          />
        </InspectorField>
      )}

      {rule && rule.maxItemLimit !== null && (
        <InspectorField
          label={`Shopper Display Limit (1–${rule.maxItemLimit})`}
          name="edit-sec-limit"
          error={errors.itemLimit}
          hint={`Shows up to this many total items to shoppers (currently ${section.items.length} manually pinned).`}
        >
          <Input
            id="edit-sec-limit"
            type="number"
            min={1}
            max={rule.maxItemLimit}
            disabled={!canManage}
            value={form.itemLimit}
            onChange={(e) => setForm((f) => ({ ...f, itemLimit: e.target.value }))}
            placeholder="Server default (10)"
          />
        </InspectorField>
      )}

      <InspectorField label="Delivery Type Scope" name="edit-sec-delivery">
        <Select
          disabled={!canManage || !rule}
          value={form.deliveryType ?? NO_FILTER_VALUE}
          onValueChange={(v) =>
            setForm((f) => ({
              ...f,
              deliveryType: v === NO_FILTER_VALUE ? null : (v as DeliveryType),
            }))
          }
        >
          <SelectTrigger id="edit-sec-delivery">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_FILTER_VALUE}>All Delivery Modes (Standard + Same-day)</SelectItem>
            <SelectItem value="STANDARD">Standard Only</SelectItem>
            <SelectItem value="SAME_DAY">Same-day / Quick Drop Only</SelectItem>
          </SelectContent>
        </Select>
      </InspectorField>

      {draft.platform === "APP" && (
        <InspectorField label="App Tab Filter" name="edit-sec-tab">
          <Select
            disabled={!canManage || !rule}
            value={form.tabId ?? NO_FILTER_VALUE}
            onValueChange={(v) =>
              setForm((f) => ({ ...f, tabId: v === NO_FILTER_VALUE ? null : v }))
            }
          >
            <SelectTrigger id="edit-sec-tab">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_FILTER_VALUE}>All App Tabs</SelectItem>
              {tabs.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.label} ({t.key})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InspectorField>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <InspectorField label="Starts (IST)" name="edit-sec-starts">
          <Input
            id="edit-sec-starts"
            type="datetime-local"
            disabled={!canManage || !rule}
            value={startsLocal}
            onChange={(e) => {
              setStartsLocal(e.target.value);
              setForm((f) => ({ ...f, startsAt: fromIstDateTimeLocalInput(e.target.value) }));
            }}
          />
        </InspectorField>

        <InspectorField label="Ends (IST)" name="edit-sec-ends" error={errors.endsAt}>
          <Input
            id="edit-sec-ends"
            type="datetime-local"
            disabled={!canManage || !rule}
            value={endsLocal}
            onChange={(e) => {
              setEndsLocal(e.target.value);
              setForm((f) => ({ ...f, endsAt: fromIstDateTimeLocalInput(e.target.value) }));
            }}
          />
        </InspectorField>
      </div>

      <SwitchField
        label="Section visible to shoppers"
        description="Hidden sections stay saved in draft without counting toward publish checks."
        checked={form.isVisible}
        disabled={!canManage || !rule}
        onCheckedChange={(checked) => setForm((f) => ({ ...f, isVisible: checked }))}
      />

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border/80">
          {rule && (
            <>
              <Button
                type="submit"
                size="sm"
                disabled={!isDirty || saving || mutationBusy}
                className="gap-1.5"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Save Section
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!isDirty || saving}
                onClick={handleReset}
                className="gap-1"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={saving || mutationBusy}
            onClick={onDelete}
            className="gap-1 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)] ml-auto"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove Section
          </Button>
        </div>
      )}
    </form>
  );
}

// ── Item Form (All 10 Kinds + Create/Edit) ──────────────────────────────────

function emptyItemForm(slot: HomeSlot | null, kind: string): ItemDraftFormInput {
  return {
    slot,
    title: "",
    subtitle: "",
    icon: kind === "TRUST" ? "TRUCK" : "",
    theme: "",
    minPrice: "",
    maxPrice: "",
    imageId: null,
    bannerId: null,
    productId: null,
    categoryId: null,
    brandId: null,
    sellerId: null,
    collectionId: null,
    action: kind === "COUPON" ? { type: "COUPON", targetId: null } : null,
  };
}

function ItemInspectorForm({
  mode,
  draft,
  section,
  rule,
  existingItem,
  initialSlot,
  parentGroupId,
  inGroup = false,
  canManage,
  canManageContent,
  mutationBusy,
  couponOptionsById,
  onCreate,
  onSave,
  onDelete,
  onCancelCreate,
  onDirtyChange,
}: {
  mode: "create" | "edit";
  draft: HomeDraft;
  section: HomeDraftSection;
  rule: HomeSectionTypeRule | null;
  existingItem: HomeDraftItem | HomeDraftGroupItem | null;
  initialSlot: HomeSlot | null;
  parentGroupId?: string;
  inGroup?: boolean;
  canManage: boolean;
  canManageContent: boolean;
  mutationBusy: boolean;
  couponOptionsById: Record<string, HomeOption>;
  onCreate?: (payload: CreateHomeItemInput) => Promise<void>;
  onSave?: (patch: UpdateHomeItemInput) => Promise<void>;
  onDelete?: () => void;
  onCancelCreate?: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const initialInGroup = inGroup || (mode === "create" && Boolean(parentGroupId));
  const initialKind = resolveItemKindForSection(rule, initialSlot, initialInGroup);

  const [form, setForm] = React.useState<ItemDraftFormInput>(() =>
    existingItem ? itemToFormState(existingItem) : emptyItemForm(initialSlot, initialKind)
  );
  const kind = resolveItemKindForSection(rule, form.slot, initialInGroup);

  const [itemMedia, setItemMedia] = React.useState<HomeMedia | null>(() => existingItem?.image ?? null);
  const [bannerOption, setBannerOption] = React.useState<HomeOption | null>(() =>
    existingItem?.banner
      ? {
          id: existingItem.banner.id,
          label: existingItem.banner.name,
          sublabel: existingItem.banner.title,
          imageUrl: existingItem.banner.image.fileUrl,
        }
      : null
  );
  const [productOption, setProductOption] = React.useState<HomeOption | null>(() =>
    existingItem?.product
      ? {
          id: existingItem.product.id,
          label: existingItem.product.title,
          sublabel: existingItem.product.isAvailable ? null : "Currently off sale",
          imageUrl: existingItem.product.imageUrl,
        }
      : null
  );
  const [categoryOption, setCategoryOption] = React.useState<HomeOption | null>(() =>
    existingItem?.category
      ? { id: existingItem.category.id, label: existingItem.category.name, sublabel: null, imageUrl: null }
      : null
  );
  const [brandOption, setBrandOption] = React.useState<HomeOption | null>(() =>
    existingItem?.brand
      ? { id: existingItem.brand.id, label: existingItem.brand.name, sublabel: null, imageUrl: null }
      : null
  );
  const [sellerOption, setSellerOption] = React.useState<HomeOption | null>(() =>
    existingItem?.seller
      ? { id: existingItem.seller.id, label: existingItem.seller.name, sublabel: null, imageUrl: null }
      : null
  );
  const [collectionOption, setCollectionOption] = React.useState<HomeOption | null>(() =>
    existingItem?.collection
      ? { id: existingItem.collection.id, label: existingItem.collection.name, sublabel: null, imageUrl: null }
      : null
  );

  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  const pendingPatch = React.useMemo(() => {
    if (mode !== "edit" || !existingItem) return null;
    return buildUpdateItemPatch(rule, initialInGroup, existingItem, form, draft.revision);
  }, [mode, existingItem, rule, initialInGroup, form, draft.revision]);

  const isDirty =
    mode === "create"
      ? true
      : Boolean(pendingPatch && Object.keys(pendingPatch).length > 1);

  React.useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const resetEditForm = () => {
    if (!existingItem) return;
    setForm(itemToFormState(existingItem));
    setItemMedia(existingItem.image ?? null);
    setBannerOption(
      existingItem.banner
        ? {
            id: existingItem.banner.id,
            label: existingItem.banner.name,
            sublabel: existingItem.banner.title,
            imageUrl: existingItem.banner.image.fileUrl,
          }
        : null
    );
    setProductOption(
      existingItem.product
        ? {
            id: existingItem.product.id,
            label: existingItem.product.title,
            sublabel: existingItem.product.isAvailable ? null : "Currently off sale",
            imageUrl: existingItem.product.imageUrl,
          }
        : null
    );
    setCategoryOption(
      existingItem.category
        ? { id: existingItem.category.id, label: existingItem.category.name, sublabel: null, imageUrl: null }
        : null
    );
    setBrandOption(
      existingItem.brand
        ? { id: existingItem.brand.id, label: existingItem.brand.name, sublabel: null, imageUrl: null }
        : null
    );
    setSellerOption(
      existingItem.seller
        ? { id: existingItem.seller.id, label: existingItem.seller.name, sublabel: null, imageUrl: null }
        : null
    );
    setCollectionOption(
      existingItem.collection
        ? { id: existingItem.collection.id, label: existingItem.collection.name, sublabel: null, imageUrl: null }
        : null
    );
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !rule || saving || mutationBusy) return;

    const productSectionKeys = draft.sections
      .filter((s) => s.type === "PRODUCT_CAROUSEL" || s.type === "LOOK_COLLECTION")
      .map((s) => s.key);

    const valErrors = validateItemClient(
      section.type,
      rule,
      initialInGroup,
      form,
      productSectionKeys
    );
    setErrors(valErrors);
    if (Object.keys(valErrors).length > 0) {
      toast.error("Fix the highlighted item fields.");
      return;
    }

    setSaving(true);
    try {
      if (mode === "create" && onCreate) {
        const payload = buildCreateItemPayload(
          rule,
          initialInGroup,
          form,
          draft.revision,
          parentGroupId
        );
        await onCreate(payload);
        onDirtyChange(false);
      } else if (mode === "edit" && onSave && pendingPatch) {
        if (Object.keys(pendingPatch).length <= 1) {
          toast.info("No item changes to save.");
          return;
        }
        await onSave(pendingPatch);
      }
      setErrors({});
    } catch (err) {
      const parsed = parseAdminApiError(err);
      const mapped = getFieldErrorsMap(parsed);
      if (Object.keys(mapped).length > 0) setErrors(mapped);
      notifyAdminApiError(parsed);
    } finally {
      setSaving(false);
    }
  };

  const allowedThemes = initialInGroup ? [] : rule?.themes ?? [];
  const existingCouponOption =
    form.action?.type === "COUPON" && form.action.targetId
      ? couponOptionsById[form.action.targetId] ?? null
      : null;

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-4">
      <div className="space-y-1 border-b border-border/80 pb-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            {mode === "create"
              ? `Add ${ITEM_KIND_LABEL[kind as keyof typeof ITEM_KIND_LABEL] ?? kind}`
              : `Edit ${ITEM_KIND_LABEL[kind as keyof typeof ITEM_KIND_LABEL] ?? kind}`}
          </p>
          {mode === "edit" && isDirty && (
            <Badge variant="warning" className="text-[10px]">
              Unsaved edits
            </Badge>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Section: {section.title || section.key}
          {initialInGroup ? " · Child tile of group" : ""}
        </p>
      </div>

      {/* Named Slot selector (HERO_WITH_SIDE_BANNERS / OCCASION_GRID) */}
      {rule && rule.slots.length > 0 && !initialInGroup && (
        <InspectorField
          label="Section Slot"
          name="item-slot"
          required
          error={errors.slot}
          hint="Moving an item to another slot submits an item update before slot ordering."
        >
          <Select
            disabled={!canManage}
            value={form.slot ?? rule.slots[0].slot}
            onValueChange={(nextSlot) => {
              const newKind = resolveItemKindForSection(rule, nextSlot as HomeSlot, false);
              setForm((f) => ({
                ...f,
                slot: nextSlot as HomeSlot,
                ...(newKind !== kind ? { bannerId: null, categoryId: null, collectionId: null } : {}),
              }));
            }}
          >
            <SelectTrigger id="item-slot">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {rule.slots.map((s) => (
                <SelectItem key={s.slot} value={s.slot}>
                  {SLOT_LABELS[s.slot]} ({s.itemKind})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InspectorField>
      )}

      {/* Kind-specific pickers */}
      {kind === "BANNER" && (
        <div className="space-y-3">
          <InspectorField
            label={`${draft.platform === "APP" ? "App" : "Website"} Banner`}
            name="item-banner"
            required
            error={errors.bannerId}
          >
            <HomepageOptionPicker
              optionType="banner"
              platform={draft.platform}
              disabled={!canManage}
              value={bannerOption}
              onChange={(opt) => {
                setBannerOption(opt);
                setForm((f) => ({ ...f, bannerId: opt?.id ?? null }));
              }}
              placeholder={`Search ${draft.platform} banners...`}
            />
          </InspectorField>

          {existingItem?.banner && existingItem.banner.id === form.bannerId && (
            <div className="rounded-lg border border-border/80 bg-muted/20 p-2.5 flex items-center gap-3">
              <HomepageMediaThumb
                srcPath={
                  existingItem.banner.image.fileUrl ||
                  homepagesAdminService.getMediaFilePath(existingItem.banner.image.id)
                }
                alt={existingItem.banner.name}
                className="h-12 w-20 rounded object-cover border border-border shrink-0"
              />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold truncate">{existingItem.banner.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {existingItem.banner.isActive ? "Active" : "Inactive"}
                </p>
              </div>
            </div>
          )}

          {canManageContent && (
            <Button type="button" variant="outline" size="sm" asChild className="w-full gap-1.5 text-xs">
              <Link href={`/admin/homepages/banners?platform=${draft.platform}`}>
                Manage or upload {draft.platform} banners
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      )}

      {kind === "PRODUCT" && (
        <div className="space-y-2">
          <InspectorField
            label="Pinned Product"
            name="item-product"
            required
            error={errors.productId}
            hint="Prices and stock come live from the product catalog and are never overridden here."
          >
            <HomepageOptionPicker
              optionType="product"
              disabled={!canManage}
              value={productOption}
              onChange={(opt) => {
                setProductOption(opt);
                setForm((f) => ({ ...f, productId: opt?.id ?? null }));
              }}
              placeholder="Search live catalog products..."
            />
          </InspectorField>
          {existingItem?.product && !existingItem.product.isAvailable && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-200">
              This product is currently off sale. Shoppers will not see it until re-activated.
            </div>
          )}
        </div>
      )}

      {kind === "BRAND" && (
        <InspectorField label="Brand" name="item-brand" required error={errors.brandId}>
          <HomepageOptionPicker
            optionType="brand"
            disabled={!canManage}
            value={brandOption}
            onChange={(opt) => {
              setBrandOption(opt);
              setForm((f) => ({ ...f, brandId: opt?.id ?? null }));
            }}
            placeholder="Search brands..."
          />
        </InspectorField>
      )}

      {kind === "SELLER" && (
        <InspectorField label="Seller" name="item-seller" required error={errors.sellerId}>
          <HomepageOptionPicker
            optionType="seller"
            disabled={!canManage}
            value={sellerOption}
            onChange={(opt) => {
              setSellerOption(opt);
              setForm((f) => ({ ...f, sellerId: opt?.id ?? null }));
            }}
            placeholder="Search approved sellers..."
          />
        </InspectorField>
      )}

      {kind === "TILE" && (
        <div className="space-y-3 rounded-lg border border-border/80 bg-muted/20 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Choose Category OR Collection (mutually exclusive), or leave both blank and provide a
            Title + Destination Link.
          </p>
          <InspectorField label="Category Target" name="item-cat" error={errors.categoryId}>
            <HomepageOptionPicker
              optionType="category"
              disabled={!canManage}
              value={categoryOption}
              onChange={(opt) => {
                setCategoryOption(opt);
                setCollectionOption(opt ? null : collectionOption);
                setForm((f) => ({
                  ...f,
                  categoryId: opt?.id ?? null,
                  collectionId: opt ? null : f.collectionId,
                }));
              }}
              placeholder="Optional category..."
            />
          </InspectorField>

          <InspectorField label="Collection Target" name="item-tile-col" error={errors.collectionId}>
            <HomepageOptionPicker
              optionType="collection"
              disabled={!canManage}
              value={collectionOption}
              onChange={(opt) => {
                setCollectionOption(opt);
                setCategoryOption(opt ? null : categoryOption);
                setForm((f) => ({
                  ...f,
                  collectionId: opt?.id ?? null,
                  categoryId: opt ? null : f.categoryId,
                }));
              }}
              placeholder="Optional collection..."
            />
          </InspectorField>
        </div>
      )}

      {kind === "GROUP" && (
        <InspectorField
          label="Collection Target"
          name="item-group-col"
          error={errors.collectionId}
          hint="Provide a collection or configure a Destination Link below for the group header."
        >
          <HomepageOptionPicker
            optionType="collection"
            disabled={!canManage}
            value={collectionOption}
            onChange={(opt) => {
              setCollectionOption(opt);
              setForm((f) => ({ ...f, collectionId: opt?.id ?? null }));
            }}
            placeholder="Optional collection..."
          />
        </InspectorField>
      )}

      {kind === "TRUST" && (
        <InspectorField label="Trust Icon" name="item-trust-icon" required error={errors.icon}>
          <Select
            disabled={!canManage}
            value={form.icon || "TRUCK"}
            onValueChange={(v) => setForm((f) => ({ ...f, icon: v }))}
          >
            <SelectTrigger id="item-trust-icon">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRUST_ICONS.map((ic) => (
                <SelectItem key={ic} value={ic}>
                  {ic}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InspectorField>
      )}

      {kind === "BUDGET" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <InspectorField
            label="Min Price (INR)"
            name="item-min-price"
            error={errors.minPrice}
            hint="Whole rupees (0 allowed)."
          >
            <Input
              id="item-min-price"
              type="number"
              min={0}
              step={1}
              disabled={!canManage}
              value={form.minPrice}
              onChange={(e) => setForm((f) => ({ ...f, minPrice: e.target.value }))}
              placeholder="Optional e.g. 0"
            />
          </InspectorField>

          <InspectorField
            label="Max Price (INR)"
            name="item-max-price"
            error={errors.maxPrice}
            hint="Must be positive if set."
          >
            <Input
              id="item-max-price"
              type="number"
              min={1}
              step={1}
              disabled={!canManage}
              value={form.maxPrice}
              onChange={(e) => setForm((f) => ({ ...f, maxPrice: e.target.value }))}
              placeholder="e.g. 999"
            />
          </InspectorField>
        </div>
      )}

      {["TILE", "BUDGET", "PROMO", "TRUST", "GROUP", "BRAND", "SELLER", "COUPON"].includes(kind) && (
        <InspectorField
          label={
            kind === "PROMO" || kind === "TRUST" || kind === "GROUP"
              ? "Title *"
              : "Title Override (optional)"
          }
          name="item-title"
          error={errors.title}
        >
          <Input
            id="item-title"
            value={form.title}
            maxLength={120}
            disabled={!canManage}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder={
              kind === "BRAND" || kind === "SELLER"
                ? "Leave empty to use catalog name"
                : "Max 120 characters"
            }
          />
        </InspectorField>
      )}

      {["TILE", "BUDGET", "PROMO", "TRUST", "GROUP", "COUPON"].includes(kind) && (
        <InspectorField label="Subtitle (optional)" name="item-subtitle" error={errors.subtitle}>
          <Input
            id="item-subtitle"
            value={form.subtitle}
            maxLength={200}
            disabled={!canManage}
            onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
            placeholder="Supporting copy (max 200 chars)"
          />
        </InspectorField>
      )}

      {allowedThemes.length > 0 && (
        <InspectorField label="Visual Theme" name="item-theme" error={errors.theme}>
          <Select
            disabled={!canManage}
            value={form.theme || NO_THEME}
            onValueChange={(v) => setForm((f) => ({ ...f, theme: v === NO_THEME ? "" : v }))}
          >
            <SelectTrigger id="item-theme">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_THEME}>Default theme</SelectItem>
              {allowedThemes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </InspectorField>
      )}

      {["TILE", "BRAND", "SELLER"].includes(kind) && (
        <HomepageImageField
          label={kind === "TILE" ? "Tile Image (optional)" : "Custom Logo/Image Override"}
          value={itemMedia}
          initialMedia={existingItem?.image ?? null}
          disabled={!canManage}
          onChange={(media) => {
            setItemMedia(media);
            setForm((f) => ({ ...f, imageId: media?.id ?? null }));
          }}
          hint={
            canManageContent
              ? "JPG, PNG or WebP up to 5 MiB."
              : "Image upload requires homepage.content.manage permission; existing assets stay intact."
          }
        />
      )}

      {["TILE", "PROMO", "GROUP", "COUPON"].includes(kind) && (
        <HomeActionBuilder
          value={form.action}
          onChange={(nextAction) => setForm((f) => ({ ...f, action: nextAction }))}
          sections={draft.sections}
          required={kind === "COUPON"}
          allowedTypes={kind === "COUPON" ? ["COUPON"] : undefined}
          initialTargetOption={existingCouponOption}
          disabled={!canManage}
          fieldErrors={errors}
          label={kind === "COUPON" ? "Public Coupon Offer" : "Destination Link"}
        />
      )}

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border/80">
          <Button
            type="submit"
            size="sm"
            disabled={saving || mutationBusy || (mode === "edit" && !isDirty)}
            className="gap-1.5"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {mode === "create" ? "Add Item" : "Save Item"}
          </Button>
          {mode === "create" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={onCancelCreate}
            >
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!isDirty || saving}
              onClick={resetEditForm}
              className="gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
          )}
          {mode === "edit" && onDelete && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving || mutationBusy}
              onClick={onDelete}
              className="gap-1 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)] ml-auto"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
