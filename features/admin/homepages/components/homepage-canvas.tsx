"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  EyeOff,
  GripVertical,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  TicketPercent,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  HomeDraft,
  HomeDraftGroupItem,
  HomeDraftItem,
  HomeDraftSection,
  HomeOption,
  HomeSectionTypeRule,
  HomeSlot,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import {
  CONTENT_SOURCE_META,
  findSectionRule,
  formatRangeSummary,
  getSectionUiMeta,
  getSectionValidationSummary,
  isPinnedSource,
  SLOT_LABELS,
} from "../homepage-rules";
import { mergeReorderedSlotItems } from "../homepage-serializers";
import { describeActionPreview } from "./home-action-builder";
import { HomepageMediaThumb } from "./homepage-shared";
import { SectionTypeIcon } from "./section-thumbnails";

export type EditorSelection =
  | { kind: "section"; sectionId: string }
  | { kind: "item"; sectionId: string; itemId: string; parentGroupId?: string }
  | { kind: "new-item"; sectionId: string; slot?: HomeSlot; parentGroupId?: string };

interface DragMeta {
  sectionId: string;
  slotKey: string;
  parentGroupId: string | null;
  itemId: string;
}

interface HomepageCanvasProps {
  draft: HomeDraft;
  sectionRules: HomeSectionTypeRule[];
  selection: EditorSelection | null;
  dirtyTargetKey: string | null;
  canManage: boolean;
  mutationBusy: boolean;
  couponOptionsById: Record<string, HomeOption>;
  sectionRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  onSelect: (sel: EditorSelection) => void;
  onReorderItems: (sectionId: string, orderedIds: string[]) => Promise<void>;
  onDeleteItem: (sectionId: string, item: HomeDraftItem | HomeDraftGroupItem, isGroupChild?: boolean) => void;
}

function getItemPrimaryTitle(
  item: HomeDraftItem | HomeDraftGroupItem,
  couponOptionsById: Record<string, HomeOption>
): string {
  if (item.banner) return item.banner.title || item.banner.name;
  if (item.product) return item.product.title;
  if (item.brand) return item.title || item.brand.name;
  if (item.seller) return item.title || item.seller.name;
  if (item.category) return item.title || item.category.name;
  if (item.collection) return item.title || item.collection.name;
  if (item.action?.type === "COUPON" && item.action.targetId) {
    const opt = couponOptionsById[item.action.targetId];
    return item.title || opt?.label || `Coupon ${item.action.targetId.slice(0, 8)}`;
  }
  if (item.minPrice !== null || item.maxPrice !== null) {
    const lo = item.minPrice !== null ? `₹${item.minPrice}` : "";
    const hi = item.maxPrice !== null ? `₹${item.maxPrice}` : "";
    const auto =
      lo && hi ? `${lo} – ${hi}` : hi ? `Under ${hi}` : `${lo}+`;
    return item.title || auto;
  }
  return item.title || "Untitled item";
}

function getItemImageSrc(item: HomeDraftItem | HomeDraftGroupItem): string | null {
  if (item.banner?.image) {
    return item.banner.image.fileUrl || homepagesAdminService.getMediaFilePath(item.banner.image.id);
  }
  if (item.image) {
    return item.image.fileUrl || homepagesAdminService.getMediaFilePath(item.image.id);
  }
  if (item.product?.imageUrl) {
    return item.product.imageUrl;
  }
  return null;
}

export function HomepageCanvas({
  draft,
  sectionRules,
  selection,
  dirtyTargetKey,
  canManage,
  mutationBusy,
  couponOptionsById,
  sectionRefs,
  onSelect,
  onReorderItems,
  onDeleteItem,
}: HomepageCanvasProps) {
  const [dragMeta, setDragMeta] = React.useState<DragMeta | null>(null);
  const [hoverItemId, setHoverItemId] = React.useState<string | null>(null);

  if (draft.sections.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/70 p-10 text-center space-y-2">
        <Layers className="h-8 w-8 mx-auto text-muted-foreground/60" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground">This draft has no sections yet</p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          Use &ldquo;Add Section&rdquo; in the outline or toolbar to place banners, category tiles,
          product carousels, budget grids or coupon strips.
        </p>
      </div>
    );
  }

  const moveWithinList = (
    section: HomeDraftSection,
    list: (HomeDraftItem | HomeDraftGroupItem)[],
    index: number,
    delta: -1 | 1,
    slot: HomeSlot | null
  ) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= list.length || mutationBusy) return;
    const ids = list.map((x) => x.id);
    const [picked] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, picked);
    const finalIds = slot ? mergeReorderedSlotItems(section.items, slot, ids) : ids;
    void onReorderItems(section.id, finalIds);
  };

  const handleDropOnItem = (
    section: HomeDraftSection,
    list: (HomeDraftItem | HomeDraftGroupItem)[],
    targetItem: HomeDraftItem | HomeDraftGroupItem,
    slot: HomeSlot | null,
    parentGroupId: string | null
  ) => {
    const source = dragMeta;
    setDragMeta(null);
    setHoverItemId(null);
    if (!source || mutationBusy) return;
    const expectedSlotKey = slot ?? "__default__";
    if (
      source.sectionId !== section.id ||
      source.slotKey !== expectedSlotKey ||
      source.parentGroupId !== parentGroupId ||
      source.itemId === targetItem.id
    ) {
      return;
    }
    const ids = list.map((x) => x.id);
    const fromIdx = ids.indexOf(source.itemId);
    const toIdx = ids.indexOf(targetItem.id);
    if (fromIdx < 0 || toIdx < 0) return;
    const [picked] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, picked);
    const finalIds = slot ? mergeReorderedSlotItems(section.items, slot, ids) : ids;
    void onReorderItems(section.id, finalIds);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span>
          <strong className="text-foreground">Saved Draft Layout</strong> — click any section or
          item to edit settings on the right. Switch to the <strong className="text-foreground">Server Preview</strong> tab to verify live resolved storefront items.
        </span>
        {dirtyTargetKey && (
          <Badge variant="warning" className="text-[11px]">
            Unsaved edits in inspector
          </Badge>
        )}
      </div>

      {draft.sections.map((section, sectionIndex) => {
        const rule = findSectionRule(sectionRules, draft.platform, section.type);
        const uiMeta = getSectionUiMeta(section.type);
        const summary = getSectionValidationSummary(
          draft.platform,
          section,
          draft.sections,
          rule
        );
        const isSectionSelected =
          selection?.kind === "section" && selection.sectionId === section.id;
        const sourceMeta =
          CONTENT_SOURCE_META[section.source as keyof typeof CONTENT_SOURCE_META];
        const pinned = isPinnedSource(section.source);
        const hasNamedSlots = (rule?.slots.length ?? 0) > 0;
        const maxItems = rule?.items.max ?? 0;
        const canAddTopLevel =
          Boolean(rule) &&
          canManage &&
          pinned &&
          !hasNamedSlots &&
          section.items.length < maxItems;

        return (
          <div
            key={section.id}
            ref={(el) => {
              sectionRefs.current[section.id] = el;
            }}
            className={cn(
              "rounded-xl border bg-card transition-all shadow-xs",
              isSectionSelected
                ? "border-primary ring-2 ring-primary/20"
                : summary.errors.length > 0
                  ? "border-rose-500/40"
                  : "border-border/80 hover:border-border",
              !section.isVisible && "opacity-75 bg-muted/20"
            )}
          >
            {/* Section Card Header */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => onSelect({ kind: "section", sectionId: section.id })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect({ kind: "section", sectionId: section.id });
                }
              }}
              className="w-full text-left flex flex-wrap items-start justify-between gap-2 px-4 py-3 border-b border-border/70 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-t-xl"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-muted text-[11px] font-semibold text-muted-foreground">
                    {sectionIndex + 1}
                  </span>
                  <SectionTypeIcon type={section.type} className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold text-foreground">
                    {section.title || uiMeta?.label || section.type}
                  </span>
                  <Badge variant="secondary" className="text-[10px] font-mono">
                    {section.type}
                  </Badge>
                  {!section.isVisible && (
                    <Badge variant="secondary" className="text-[10px] gap-1">
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      Hidden
                    </Badge>
                  )}
                  {section.deliveryType && (
                    <Badge variant="outline" className="text-[10px]">
                      {section.deliveryType === "SAME_DAY" ? "Same-day only" : "Standard only"}
                    </Badge>
                  )}
                  {draft.platform === "APP" && section.tab && (
                    <Badge variant="outline" className="text-[10px]">
                      Tab: {section.tab.label}
                    </Badge>
                  )}
                  {!rule && (
                    <Badge variant="warning" className="text-[10px]">
                      Unsupported on {draft.platform}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span className="font-mono">key: {section.key}</span>
                  <span>Source: {sourceMeta?.label ?? section.source}</span>
                  {section.fillSource && <span>Fill: {section.fillSource}</span>}
                  {section.collection && <span>Collection: {section.collection.name}</span>}
                  {section.campaign && <span>Campaign: {section.campaign.name}</span>}
                  {section.itemLimit !== null && <span>Shopper limit: {section.itemLimit}</span>}
                  {(section.startsAt || section.endsAt) && (
                    <span>
                      Window: {formatIstDateTime(section.startsAt, false)} –{" "}
                      {formatIstDateTime(section.endsAt, false)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                {summary.errors.length > 0 && (
                  <Badge variant="destructive" className="text-[10px]">
                    {summary.errors.length} blocker{summary.errors.length === 1 ? "" : "s"}
                  </Badge>
                )}
                {summary.errors.length === 0 && summary.warnings.length > 0 && (
                  <Badge variant="warning" className="text-[10px]">
                    {summary.warnings.length} warning{summary.warnings.length === 1 ? "" : "s"}
                  </Badge>
                )}
                {canAddTopLevel && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={mutationBusy}
                    onClick={() => onSelect({ kind: "new-item", sectionId: section.id })}
                    className="h-7 text-xs gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add {rule?.itemKind.toLowerCase()}
                  </Button>
                )}
              </div>
            </div>

            {/* Section Body: Named Slots / Groups / Dynamic Source / Item Cards */}
            <div className="p-4 space-y-3">
              {!rule ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                  This section uses an unfamiliar server type ({section.type}). Preserved read-only
                  so no server data is altered blindly.
                </div>
              ) : hasNamedSlots ? (
                <NamedSlotsGrid
                  section={section}
                  rule={rule}
                  selection={selection}
                  canManage={canManage}
                  mutationBusy={mutationBusy}
                  couponOptionsById={couponOptionsById}
                  hoverItemId={hoverItemId}
                  onDragStart={(slot, itemId) =>
                    setDragMeta({
                      sectionId: section.id,
                      slotKey: slot,
                      parentGroupId: null,
                      itemId,
                    })
                  }
                  onDragOverItem={(itemId) => setHoverItemId(itemId)}
                  onDragEnd={() => {
                    setDragMeta(null);
                    setHoverItemId(null);
                  }}
                  onDropItem={(list, target, slot) =>
                    handleDropOnItem(section, list, target, slot, null)
                  }
                  onMove={(list, idx, delta, slot) =>
                    moveWithinList(section, list, idx, delta, slot)
                  }
                  onSelect={onSelect}
                  onDeleteItem={(item) => onDeleteItem(section.id, item, false)}
                />
              ) : rule.children ? (
                <CollectionGroupsGrid
                  section={section}
                  rule={rule}
                  selection={selection}
                  canManage={canManage}
                  mutationBusy={mutationBusy}
                  couponOptionsById={couponOptionsById}
                  hoverItemId={hoverItemId}
                  onDragStart={(parentGroupId, itemId) =>
                    setDragMeta({
                      sectionId: section.id,
                      slotKey: "__default__",
                      parentGroupId,
                      itemId,
                    })
                  }
                  onDragOverItem={(itemId) => setHoverItemId(itemId)}
                  onDragEnd={() => {
                    setDragMeta(null);
                    setHoverItemId(null);
                  }}
                  onDropItem={(list, target, parentGroupId) =>
                    handleDropOnItem(section, list, target, null, parentGroupId)
                  }
                  onMove={(list, idx, delta) => moveWithinList(section, list, idx, delta, null)}
                  onSelect={onSelect}
                  onDeleteItem={(item, isChild) => onDeleteItem(section.id, item, isChild)}
                />
              ) : !pinned && section.items.length === 0 ? (
                <DynamicSectionPlaceholder section={section} />
              ) : (
                <div className="space-y-2.5">
                  {!pinned && section.items.length > 0 && (
                    <div className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] p-2.5 text-xs text-[var(--admin-danger-fg)] flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Source <strong>{section.source}</strong> resolves products automatically
                        and does not allow manually pinned items before publishing. Remove these{" "}
                        {section.items.length} pinned item(s) or switch back to MANUAL / HYBRID.
                      </span>
                    </div>
                  )}

                  {section.items.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                      No items pinned yet ({formatRangeSummary(rule.items, "item")} required).
                    </div>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
                      {section.items.map((item, idx) => (
                        <ItemVisualCard
                          key={item.id}
                          item={item}
                          index={idx}
                          total={section.items.length}
                          selected={
                            selection?.kind === "item" &&
                            selection.sectionId === section.id &&
                            selection.itemId === item.id
                          }
                          isDragOver={hoverItemId === item.id}
                          canManage={canManage}
                          mutationBusy={mutationBusy}
                          couponOptionsById={couponOptionsById}
                          sectionType={section.type}
                          onSelect={() =>
                            onSelect({ kind: "item", sectionId: section.id, itemId: item.id })
                          }
                          onMoveUp={() => moveWithinList(section, section.items, idx, -1, null)}
                          onMoveDown={() => moveWithinList(section, section.items, idx, 1, null)}
                          onDelete={() => onDeleteItem(section.id, item, false)}
                          onDragStart={() =>
                            setDragMeta({
                              sectionId: section.id,
                              slotKey: "__default__",
                              parentGroupId: null,
                              itemId: item.id,
                            })
                          }
                          onDragOver={(e) => {
                            if (
                              dragMeta &&
                              dragMeta.sectionId === section.id &&
                              dragMeta.slotKey === "__default__" &&
                              dragMeta.parentGroupId === null &&
                              dragMeta.itemId !== item.id
                            ) {
                              e.preventDefault();
                              setHoverItemId(item.id);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleDropOnItem(section, section.items, item, null, null);
                          }}
                          onDragEnd={() => {
                            setDragMeta(null);
                            setHoverItemId(null);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {summary.errors.length > 0 && (
                <div className="rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-3 py-2 text-xs text-[var(--admin-danger-fg)] space-y-0.5">
                  {summary.errors.map((err, idx) => (
                    <p key={idx}>• {err}</p>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DynamicSectionPlaceholder({ section }: { section: HomeDraftSection }) {
  const label =
    CONTENT_SOURCE_META[section.source as keyof typeof CONTENT_SOURCE_META]?.label ??
    section.source;
  return (
    <div className="rounded-lg border border-dashed border-border/90 bg-muted/20 p-4 text-xs text-muted-foreground space-y-1">
      <p className="font-medium text-foreground">
        Populated dynamically from {label}
      </p>
      <p>
        {section.source === "COLLECTION" && section.collection
          ? `Renders products from collection "${section.collection.name}".`
          : section.source === "CAMPAIGN"
            ? section.campaign
              ? `Uses campaign "${section.campaign.name}" while active.`
              : "Server auto-picks the highest-priority running campaign when rendered."
            : "Products or categories are resolved dynamically on Server Preview and live storefronts."}
      </p>
    </div>
  );
}

function NamedSlotsGrid({
  section,
  rule,
  selection,
  canManage,
  mutationBusy,
  couponOptionsById,
  hoverItemId,
  onDragStart,
  onDragOverItem,
  onDragEnd,
  onDropItem,
  onMove,
  onSelect,
  onDeleteItem,
}: {
  section: HomeDraftSection;
  rule: HomeSectionTypeRule;
  selection: EditorSelection | null;
  canManage: boolean;
  mutationBusy: boolean;
  couponOptionsById: Record<string, HomeOption>;
  hoverItemId: string | null;
  onDragStart: (slot: HomeSlot, itemId: string) => void;
  onDragOverItem: (itemId: string) => void;
  onDragEnd: () => void;
  onDropItem: (list: HomeDraftItem[], target: HomeDraftItem, slot: HomeSlot) => void;
  onMove: (list: HomeDraftItem[], idx: number, delta: -1 | 1, slot: HomeSlot) => void;
  onSelect: (sel: EditorSelection) => void;
  onDeleteItem: (item: HomeDraftItem) => void;
}) {
  const isHero = section.type === "HERO_WITH_SIDE_BANNERS";

  return (
    <div className={cn("grid gap-3", isHero ? "md:grid-cols-2 xl:grid-cols-1" : "md:grid-cols-2 xl:grid-cols-1")}>
      {rule.slots.map((slotRule) => {
        const slotItems = section.items.filter((i) => i.slot === slotRule.slot);
        const canAddSlot = canManage && slotItems.length < slotRule.count.max;
        const missingMin = slotItems.length < slotRule.count.min;

        return (
          <div
            key={slotRule.slot}
            className={cn(
              "rounded-lg border p-2.5 space-y-2 min-w-0",
              missingMin ? "border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)]" : "border-border bg-[var(--admin-surface-subtle)]",
              isHero && slotRule.slot === "MAIN" && "md:col-span-2 xl:col-span-1",
              !isHero && slotRule.slot === "MAIN" && "md:col-span-2 xl:col-span-1"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">
                  {SLOT_LABELS[slotRule.slot]}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {slotRule.itemKind} · {slotItems.length}/{slotRule.count.max} (min{" "}
                  {slotRule.count.min})
                </p>
              </div>
              {canAddSlot && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={mutationBusy}
                  className="h-7 text-[11px] px-2 gap-1"
                  onClick={() =>
                    onSelect({
                      kind: "new-item",
                      sectionId: section.id,
                      slot: slotRule.slot,
                    })
                  }
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add
                </Button>
              )}
            </div>

            {slotItems.length === 0 ? (
              <div className="rounded border border-dashed border-border px-2 py-4 text-center text-[11px] text-muted-foreground">
                {missingMin
                  ? `Missing required ${slotRule.itemKind.toLowerCase()} in ${SLOT_LABELS[slotRule.slot]}`
                  : "Optional slot is empty"}
              </div>
            ) : (
              <div className="space-y-2">
                {slotItems.map((item, idx) => (
                  <ItemVisualCard
                    key={item.id}
                    item={item}
                    index={idx}
                    total={slotItems.length}
                    selected={
                      selection?.kind === "item" &&
                      selection.sectionId === section.id &&
                      selection.itemId === item.id
                    }
                    isDragOver={hoverItemId === item.id}
                    canManage={canManage}
                    mutationBusy={mutationBusy}
                    couponOptionsById={couponOptionsById}
                    sectionType={section.type}
                    compact
                    onSelect={() =>
                      onSelect({ kind: "item", sectionId: section.id, itemId: item.id })
                    }
                    onMoveUp={() => onMove(slotItems, idx, -1, slotRule.slot)}
                    onMoveDown={() => onMove(slotItems, idx, 1, slotRule.slot)}
                    onDelete={() => onDeleteItem(item)}
                    onDragStart={() => onDragStart(slotRule.slot, item.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      onDragOverItem(item.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      onDropItem(slotItems, item, slotRule.slot);
                    }}
                    onDragEnd={onDragEnd}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CollectionGroupsGrid({
  section,
  rule,
  selection,
  canManage,
  mutationBusy,
  couponOptionsById,
  hoverItemId,
  onDragStart,
  onDragOverItem,
  onDragEnd,
  onDropItem,
  onMove,
  onSelect,
  onDeleteItem,
}: {
  section: HomeDraftSection;
  rule: HomeSectionTypeRule;
  selection: EditorSelection | null;
  canManage: boolean;
  mutationBusy: boolean;
  couponOptionsById: Record<string, HomeOption>;
  hoverItemId: string | null;
  onDragStart: (parentGroupId: string | null, itemId: string) => void;
  onDragOverItem: (itemId: string) => void;
  onDragEnd: () => void;
  onDropItem: (
    list: (HomeDraftItem | HomeDraftGroupItem)[],
    target: HomeDraftItem | HomeDraftGroupItem,
    parentGroupId: string | null
  ) => void;
  onMove: (list: (HomeDraftItem | HomeDraftGroupItem)[], idx: number, delta: -1 | 1) => void;
  onSelect: (sel: EditorSelection) => void;
  onDeleteItem: (item: HomeDraftItem | HomeDraftGroupItem, isChild: boolean) => void;
}) {
  const childRange = rule.children!;

  return (
    <div className="space-y-3">
      {section.items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
          Add {formatRangeSummary(rule.items, "group")} — each group holds{" "}
          {formatRangeSummary(childRange, "tile")}.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {section.items.map((group, gIdx) => {
            const isGroupSelected =
              selection?.kind === "item" &&
              selection.sectionId === section.id &&
              selection.itemId === group.id;
            const childCountOk =
              group.children.length >= childRange.min &&
              group.children.length <= childRange.max;
            const canAddChild = canManage && group.children.length < childRange.max;

            return (
              <div
                key={group.id}
                className={cn(
                  "rounded-lg border p-3 space-y-2.5",
                  isGroupSelected ? "border-primary bg-primary/5" : "border-border/80 bg-muted/20"
                )}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    onSelect({ kind: "item", sectionId: section.id, itemId: group.id })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect({ kind: "item", sectionId: section.id, itemId: group.id });
                    }
                  }}
                  className="flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      Group {gIdx + 1}: {group.title || "Untitled"}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {group.collection?.name || describeActionPreview(group.action)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {group.theme && (
                      <Badge variant="secondary" className="text-[10px]">
                        {group.theme}
                      </Badge>
                    )}
                    {canManage && (
                      <>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          disabled={gIdx === 0 || mutationBusy}
                          onClick={() => onMove(section.items, gIdx, -1)}
                          aria-label={`Move group ${gIdx + 1} up`}
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          disabled={gIdx === section.items.length - 1 || mutationBusy}
                          onClick={() => onMove(section.items, gIdx, 1)}
                          aria-label={`Move group ${gIdx + 1} down`}
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                          disabled={mutationBusy}
                          onClick={() => onDeleteItem(group, false)}
                          aria-label={`Delete group ${group.title || gIdx + 1}`}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className={cn(!childCountOk && "text-[var(--admin-danger-fg)] font-medium")}>
                    Tiles: {group.children.length}/{childRange.max}
                  </span>
                  {canAddChild && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={mutationBusy}
                      className="h-6 px-2 text-[11px] gap-1"
                      onClick={() =>
                        onSelect({
                          kind: "new-item",
                          sectionId: section.id,
                          parentGroupId: group.id,
                        })
                      }
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add tile
                    </Button>
                  )}
                </div>

                <div className="space-y-1.5">
                  {group.children.map((child, cIdx) => (
                    <ItemVisualCard
                      key={child.id}
                      item={child}
                      index={cIdx}
                      total={group.children.length}
                      selected={
                        selection?.kind === "item" &&
                        selection.sectionId === section.id &&
                        selection.itemId === child.id
                      }
                      isDragOver={hoverItemId === child.id}
                      canManage={canManage}
                      mutationBusy={mutationBusy}
                      couponOptionsById={couponOptionsById}
                      sectionType={section.type}
                      compact
                      onSelect={() =>
                        onSelect({
                          kind: "item",
                          sectionId: section.id,
                          itemId: child.id,
                          parentGroupId: group.id,
                        })
                      }
                      onMoveUp={() => onMove(group.children, cIdx, -1)}
                      onMoveDown={() => onMove(group.children, cIdx, 1)}
                      onDelete={() => onDeleteItem(child, true)}
                      onDragStart={() => onDragStart(group.id, child.id)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        onDragOverItem(child.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        onDropItem(group.children, child, group.id);
                      }}
                      onDragEnd={onDragEnd}
                    />
                  ))}
                  {group.children.length === 0 && (
                    <p className="rounded border border-dashed border-border p-2 text-center text-[11px] text-muted-foreground">
                      No child tiles yet
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ItemVisualCard({
  item,
  index,
  total,
  selected,
  isDragOver,
  canManage,
  mutationBusy,
  couponOptionsById,
  sectionType,
  compact,
  onSelect,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  item: HomeDraftItem | HomeDraftGroupItem;
  index: number;
  total: number;
  selected: boolean;
  isDragOver: boolean;
  canManage: boolean;
  mutationBusy: boolean;
  couponOptionsById: Record<string, HomeOption>;
  sectionType: string;
  compact?: boolean;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}) {
  const title = getItemPrimaryTitle(item, couponOptionsById);
  const imgSrc = getItemImageSrc(item);
  const couponOpt =
    item.action?.type === "COUPON" && item.action.targetId
      ? couponOptionsById[item.action.targetId]
      : null;

  return (
    <div
      draggable={canManage && !mutationBusy}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "group rounded-lg border bg-card p-2 flex items-center gap-2.5 min-w-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-primary ring-1 ring-primary/40" : "border-border hover:border-foreground/30",
        isDragOver && "border-primary border-dashed bg-primary/5"
      )}
    >
      {canManage && (
        <GripVertical
          className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0 cursor-grab"
          aria-hidden="true"
        />
      )}

      {imgSrc ? (
        <HomepageMediaThumb
          srcPath={imgSrc}
          alt={title}
          className={cn(
            "rounded object-cover shrink-0 border border-border bg-muted",
            compact ? "h-9 w-9" : "h-11 w-11"
          )}
        />
      ) : (
        <div
          className={cn(
            "rounded shrink-0 border border-border bg-muted/60 flex items-center justify-center text-muted-foreground",
            compact ? "h-9 w-9" : "h-11 w-11"
          )}
        >
          {sectionType === "COUPON_STRIP" ? (
            <TicketPercent className="h-4 w-4 text-[var(--admin-success-fg)]" aria-hidden="true" />
          ) : sectionType === "TRUST_STRIP" ? (
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : sectionType === "FEATURED_SELLERS" ? (
            <Store className="h-4 w-4" aria-hidden="true" />
          ) : sectionType === "FEATURED_BRANDS" ? (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Tag className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="text-xs font-semibold text-foreground truncate">{title}</p>
          {item.banner && !item.banner.isActive && (
            <Badge variant="warning" className="text-[9px] px-1 py-0">
              Off
            </Badge>
          )}
          {item.product && !item.product.isAvailable && (
            <Badge variant="warning" className="text-[9px] px-1 py-0">
              Off sale
            </Badge>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground truncate">
          {couponOpt
            ? `${couponOpt.label}${couponOpt.sublabel ? ` · ${couponOpt.sublabel}` : ""}`
            : item.subtitle ||
              (item.icon ? `Icon: ${item.icon}` : null) ||
              (item.theme ? `Theme: ${item.theme}` : null) ||
              (item.action ? describeActionPreview(item.action) : "—")}
        </p>
      </div>

      {canManage && (
        <div
          className="flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            disabled={index === 0 || mutationBusy}
            onClick={onMoveUp}
            aria-label={`Move ${title} earlier`}
          >
            <ArrowUp className="h-3 w-3" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            disabled={index === total - 1 || mutationBusy}
            onClick={onMoveDown}
            aria-label={`Move ${title} later`}
          >
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-6 w-6 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
            disabled={mutationBusy}
            onClick={onDelete}
            aria-label={`Remove ${title}`}
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
