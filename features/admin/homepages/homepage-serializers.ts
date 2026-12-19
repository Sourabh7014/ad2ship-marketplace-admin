import type { DeliveryType } from "@/types/admin";
import type {
  CollectionRule,
  CollectionType,
  CreateBannerInput,
  CreateCampaignInput,
  CreateCollectionInput,
  CreateHomeItemInput,
  CreateHomeSectionInput,
  HomeActionInput,
  HomeBannerDetail,
  HomeBannerRow,
  HomeCampaignDetail,
  HomeCollectionDetail,
  HomeDraftGroupItem,
  HomeDraftItem,
  HomeDraftSection,
  HomeFillSource,
  HomeLink,
  HomePlatform,
  HomeSectionType,
  HomeSectionTypeRule,
  HomeSlot,
  HomeValidContentSource,
  ProductSort,
  SaveDeliverySettingItemInput,
  SaveTabItemInput,
  UpdateBannerInput,
  UpdateCampaignInput,
  UpdateCollectionInput,
  UpdateHomeItemInput,
  UpdateHomeSectionInput,
} from "@/types/homepages";
import {
  cleanActionFilters,
  cleanCollectionRule,
  parseRupeeAmountInput,
  resolveItemKindForSection,
  type DeliverySettingFormRow,
  type EditableTabRow,
  type ItemDraftFormInput,
  type SectionDraftFormInput,
} from "./homepage-rules";

const trimOrNull = (v: string): string | null => {
  const t = v.trim();
  return t ? t : null;
};

const normalizeOptionalInt = (v: string): number | null => {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) ? n : null;
};

export function linkToActionInput(link: HomeLink | null | undefined): HomeActionInput | null {
  if (!link) return null;
  return {
    type: link.type,
    targetId: link.targetId ?? null,
    sectionKey: link.sectionKey ?? null,
    url: link.url ?? null,
    filters: cleanActionFilters(link.filters),
  };
}

/**
 * Strips incompatible fields when an action type changes, ensuring clean DTO payloads.
 * Returns null if `action` is null/undefined (which clears optional links when sent in PATCH).
 */
export function buildActionPayload(action: HomeActionInput | null | undefined): HomeActionInput | null {
  if (!action) return null;
  const type = action.type;
  const targetTypes = new Set(["PRODUCT", "CATEGORY", "COLLECTION", "BRAND", "SELLER", "COUPON"]);
  const filterTypes = new Set(["CATEGORY", "BRAND", "SELLER", "SEARCH"]);

  const out: HomeActionInput = { type };
  if (targetTypes.has(type)) {
    out.targetId = action.targetId?.trim() || null;
  }
  if (type === "HOME_SECTION") {
    out.sectionKey = action.sectionKey?.trim() || null;
  }
  if (type === "EXTERNAL_URL") {
    out.url = action.url?.trim() || null;
  }
  if (filterTypes.has(type)) {
    const cleaned = cleanActionFilters(action.filters);
    if (cleaned) out.filters = cleaned;
  }
  return out;
}

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

// ── Section mapping & serialization ─────────────────────────────────────────

export function sectionToFormState(section: HomeDraftSection): SectionDraftFormInput {
  return {
    type: section.type,
    key: section.key,
    source: section.source,
    fillSource: section.fillSource ?? null,
    title: section.title ?? "",
    subtitle: section.subtitle ?? "",
    tabId: section.tab?.id ?? null,
    deliveryType: section.deliveryType ?? null,
    collectionId: section.collection?.id ?? null,
    campaignId: section.campaign?.id ?? null,
    itemLimit: section.itemLimit !== null && section.itemLimit !== undefined ? String(section.itemLimit) : "",
    isVisible: section.isVisible,
    startsAt: section.startsAt ?? null,
    endsAt: section.endsAt ?? null,
  };
}

export function buildCreateSectionPayload(
  platform: HomePlatform,
  revision: number,
  form: SectionDraftFormInput,
  rule: HomeSectionTypeRule | null
): CreateHomeSectionInput {
  const needsCollection = form.source === "COLLECTION" || form.fillSource === "COLLECTION";
  const allowCampaign = form.source === "CAMPAIGN" || form.type === "CATEGORY_DEAL_GRID";
  const itemLimit = rule?.maxItemLimit ? normalizeOptionalInt(form.itemLimit) : null;

  const payload: CreateHomeSectionInput = {
    revision,
    type: form.type as HomeSectionType,
    source: form.source as HomeValidContentSource,
    isVisible: form.isVisible,
  };

  if (form.key?.trim()) payload.key = form.key.trim();
  if (form.title.trim()) payload.title = form.title.trim();
  if (form.subtitle.trim()) payload.subtitle = form.subtitle.trim();
  if (form.source === "HYBRID" && form.fillSource) {
    payload.fillSource = form.fillSource as HomeFillSource;
  }
  if (platform === "APP" && form.tabId) payload.tabId = form.tabId;
  if (form.deliveryType) payload.deliveryType = form.deliveryType;
  if (needsCollection && form.collectionId) payload.collectionId = form.collectionId;
  if (allowCampaign && form.campaignId) payload.campaignId = form.campaignId;
  if (itemLimit !== null) payload.itemLimit = itemLimit;
  if (form.startsAt) payload.startsAt = form.startsAt;
  if (form.endsAt) payload.endsAt = form.endsAt;

  return payload;
}

/**
 * Diff-only PATCH payload for UpdateHomeSectionDto:
 * - Never sends `type` or `key` (immutable) or child `items`.
 * - Explicitly sends `null` for cleared nullable fields, omits untouched fields.
 */
export function buildUpdateSectionPatch(
  platform: HomePlatform,
  original: HomeDraftSection,
  next: SectionDraftFormInput,
  revision: number,
  rule: HomeSectionTypeRule | null
): UpdateHomeSectionInput {
  const orig = sectionToFormState(original);
  const patch: UpdateHomeSectionInput = { revision };

  if (next.source !== orig.source) {
    patch.source = next.source as HomeValidContentSource;
  }

  const nextFill = next.source === "HYBRID" ? (next.fillSource as HomeFillSource | null) : null;
  if (nextFill !== orig.fillSource) {
    patch.fillSource = nextFill;
  }

  const nextTitle = trimOrNull(next.title);
  if (nextTitle !== trimOrNull(orig.title)) patch.title = nextTitle;

  const nextSubtitle = trimOrNull(next.subtitle);
  if (nextSubtitle !== trimOrNull(orig.subtitle)) patch.subtitle = nextSubtitle;

  if (platform === "APP" && next.tabId !== orig.tabId) {
    patch.tabId = next.tabId;
  }

  if (next.deliveryType !== orig.deliveryType) {
    patch.deliveryType = next.deliveryType;
  }

  const needsCollection = next.source === "COLLECTION" || nextFill === "COLLECTION";
  const nextCollectionId = needsCollection ? next.collectionId : null;
  if (nextCollectionId !== orig.collectionId) {
    patch.collectionId = nextCollectionId;
  }

  const allowCampaign = next.source === "CAMPAIGN" || original.type === "CATEGORY_DEAL_GRID";
  const nextCampaignId = allowCampaign ? next.campaignId : null;
  if (nextCampaignId !== orig.campaignId) {
    patch.campaignId = nextCampaignId;
  }

  const nextLimit = rule?.maxItemLimit ? normalizeOptionalInt(next.itemLimit) : null;
  const origLimit = normalizeOptionalInt(orig.itemLimit);
  if (nextLimit !== origLimit) {
    patch.itemLimit = nextLimit;
  }

  if (next.isVisible !== orig.isVisible) {
    patch.isVisible = next.isVisible;
  }

  if (!stableEqual(next.startsAt, orig.startsAt)) {
    patch.startsAt = next.startsAt;
  }
  if (!stableEqual(next.endsAt, orig.endsAt)) {
    patch.endsAt = next.endsAt;
  }

  return patch;
}

// ── Item mapping & serialization ────────────────────────────────────────────

export function itemToFormState(item: HomeDraftItem | HomeDraftGroupItem): ItemDraftFormInput {
  return {
    slot: item.slot ?? null,
    title: item.title ?? "",
    subtitle: item.subtitle ?? "",
    icon: item.icon ?? "",
    theme: item.theme ?? "",
    minPrice: item.minPrice !== null && item.minPrice !== undefined ? String(item.minPrice) : "",
    maxPrice: item.maxPrice !== null && item.maxPrice !== undefined ? String(item.maxPrice) : "",
    imageId: item.image?.id ?? null,
    bannerId: item.banner?.id ?? null,
    productId: item.product?.id ?? null,
    categoryId: item.category?.id ?? null,
    brandId: item.brand?.id ?? null,
    sellerId: item.seller?.id ?? null,
    collectionId: item.collection?.id ?? null,
    action: linkToActionInput(item.action),
  };
}

function getAllowedItemFieldSet(
  rule: HomeSectionTypeRule | null,
  slot: HomeSlot | null,
  inGroup: boolean
): Set<string> {
  const kind = resolveItemKindForSection(rule, slot, inGroup);
  const fieldsByKind: Record<string, string[]> = {
    BANNER: ["bannerId"],
    TILE: ["title", "subtitle", "imageId", "categoryId", "collectionId", "action", "theme"],
    BUDGET: ["title", "subtitle", "minPrice", "maxPrice", "theme"],
    PROMO: ["title", "subtitle", "action"],
    TRUST: ["icon", "title", "subtitle"],
    PRODUCT: ["productId"],
    GROUP: ["title", "subtitle", "collectionId", "action", "theme"],
    BRAND: ["brandId", "title", "imageId"],
    SELLER: ["sellerId", "title", "imageId"],
    COUPON: ["action", "title", "subtitle"],
  };
  const set = new Set(fieldsByKind[kind] ?? []);
  if (inGroup || !rule?.themes.length) {
    set.delete("theme");
  }
  return set;
}

export function buildCreateItemPayload(
  rule: HomeSectionTypeRule | null,
  inGroup: boolean,
  form: ItemDraftFormInput,
  revision: number,
  parentId?: string
): CreateHomeItemInput {
  const payload: CreateHomeItemInput = { revision };
  if (parentId) payload.parentId = parentId;
  if (rule?.slots.length && form.slot) payload.slot = form.slot;

  const allowed = getAllowedItemFieldSet(rule, form.slot, inGroup);
  if (allowed.has("title") && form.title.trim()) payload.title = form.title.trim();
  if (allowed.has("subtitle") && form.subtitle.trim()) payload.subtitle = form.subtitle.trim();
  if (allowed.has("icon") && form.icon.trim()) payload.icon = form.icon.trim();
  if (allowed.has("theme") && form.theme.trim()) payload.theme = form.theme.trim();
  if (allowed.has("minPrice")) {
    const min = normalizeOptionalInt(form.minPrice);
    if (min !== null) payload.minPrice = min;
  }
  if (allowed.has("maxPrice")) {
    const max = normalizeOptionalInt(form.maxPrice);
    if (max !== null) payload.maxPrice = max;
  }
  if (allowed.has("imageId") && form.imageId) payload.imageId = form.imageId;
  if (allowed.has("bannerId") && form.bannerId) payload.bannerId = form.bannerId;
  if (allowed.has("productId") && form.productId) payload.productId = form.productId;
  if (allowed.has("categoryId") && form.categoryId) payload.categoryId = form.categoryId;
  if (allowed.has("brandId") && form.brandId) payload.brandId = form.brandId;
  if (allowed.has("sellerId") && form.sellerId) payload.sellerId = form.sellerId;
  if (allowed.has("collectionId") && form.collectionId) payload.collectionId = form.collectionId;
  if (allowed.has("action") && form.action) {
    payload.action = buildActionPayload(form.action);
  }

  return payload;
}

export function buildUpdateItemPatch(
  rule: HomeSectionTypeRule | null,
  inGroup: boolean,
  original: HomeDraftItem | HomeDraftGroupItem,
  next: ItemDraftFormInput,
  revision: number
): UpdateHomeItemInput {
  const orig = itemToFormState(original);
  const patch: UpdateHomeItemInput = { revision };
  const allowed = getAllowedItemFieldSet(rule, next.slot, inGroup);

  if (rule?.slots.length && next.slot !== orig.slot) {
    patch.slot = next.slot;
  }

  const nextTitle = allowed.has("title") ? trimOrNull(next.title) : null;
  if (nextTitle !== trimOrNull(orig.title)) patch.title = nextTitle;

  const nextSubtitle = allowed.has("subtitle") ? trimOrNull(next.subtitle) : null;
  if (nextSubtitle !== trimOrNull(orig.subtitle)) patch.subtitle = nextSubtitle;

  const nextIcon = allowed.has("icon") ? trimOrNull(next.icon) : null;
  if (nextIcon !== trimOrNull(orig.icon)) patch.icon = nextIcon;

  const nextTheme = allowed.has("theme") ? trimOrNull(next.theme) : null;
  if (nextTheme !== trimOrNull(orig.theme)) patch.theme = nextTheme;

  const nextMinPrice = allowed.has("minPrice") ? normalizeOptionalInt(next.minPrice) : null;
  if (nextMinPrice !== normalizeOptionalInt(orig.minPrice)) patch.minPrice = nextMinPrice;

  const nextMaxPrice = allowed.has("maxPrice") ? normalizeOptionalInt(next.maxPrice) : null;
  if (nextMaxPrice !== normalizeOptionalInt(orig.maxPrice)) patch.maxPrice = nextMaxPrice;

  const nextImageId = allowed.has("imageId") ? next.imageId : null;
  if (nextImageId !== orig.imageId) patch.imageId = nextImageId;

  const nextBannerId = allowed.has("bannerId") ? next.bannerId : null;
  if (nextBannerId !== orig.bannerId) patch.bannerId = nextBannerId;

  const nextProductId = allowed.has("productId") ? next.productId : null;
  if (nextProductId !== orig.productId) patch.productId = nextProductId;

  const nextCategoryId = allowed.has("categoryId") ? next.categoryId : null;
  if (nextCategoryId !== orig.categoryId) patch.categoryId = nextCategoryId;

  const nextBrandId = allowed.has("brandId") ? next.brandId : null;
  if (nextBrandId !== orig.brandId) patch.brandId = nextBrandId;

  const nextSellerId = allowed.has("sellerId") ? next.sellerId : null;
  if (nextSellerId !== orig.sellerId) patch.sellerId = nextSellerId;

  const nextCollectionId = allowed.has("collectionId") ? next.collectionId : null;
  if (nextCollectionId !== orig.collectionId) patch.collectionId = nextCollectionId;

  const nextAction = allowed.has("action") ? buildActionPayload(next.action) : null;
  const origAction = buildActionPayload(orig.action);
  if (!stableEqual(nextAction, origAction)) {
    patch.action = nextAction;
  }

  return patch;
}

/**
 * Merges a reordered subset of items belonging to `targetSlot` back into the full
 * ordered top-level item ID list without dropping items in other slots.
 */
export function mergeReorderedSlotItems(
  allItems: HomeDraftItem[],
  targetSlot: HomeSlot,
  reorderedSlotIds: string[]
): string[] {
  let cursor = 0;
  return allItems.map((item) => {
    if (item.slot === targetSlot) {
      const replacement = reorderedSlotIds[cursor];
      cursor += 1;
      return replacement ?? item.id;
    }
    return item.id;
  });
}

// ── Banners ─────────────────────────────────────────────────────────────────

export interface BannerFormState {
  platform: HomePlatform;
  name: string;
  tag: string;
  offerPrefix: string;
  title: string;
  highlight: string;
  subtitle: string;
  ctaLabel: string;
  theme: string;
  altText: string;
  imageId: string | null;
  mobileImageId: string | null;
  campaignId: string | null;
  action: HomeActionInput | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export function bannerToFormState(banner: HomeBannerRow | HomeBannerDetail): BannerFormState {
  return {
    platform: banner.platform,
    name: banner.name,
    tag: banner.tag ?? "",
    offerPrefix: banner.offerPrefix ?? "",
    title: banner.title ?? "",
    highlight: banner.highlight ?? "",
    subtitle: banner.subtitle ?? "",
    ctaLabel: banner.ctaLabel ?? "",
    theme: banner.platform === "WEB" ? (banner.theme ?? "") : "",
    altText: banner.altText ?? "",
    imageId: banner.image.id,
    mobileImageId: banner.platform === "WEB" ? (banner.mobileImage?.id ?? null) : null,
    campaignId: banner.campaign?.id ?? null,
    action: linkToActionInput(banner.action),
    startsAt: banner.startsAt ?? null,
    endsAt: banner.endsAt ?? null,
    isActive: banner.isActive,
  };
}

export function buildCreateBannerPayload(form: BannerFormState): CreateBannerInput {
  const payload: CreateBannerInput = {
    platform: form.platform,
    name: form.name.trim(),
    imageId: form.imageId!,
    isActive: form.isActive,
  };
  if (form.tag.trim()) payload.tag = form.tag.trim();
  if (form.offerPrefix.trim()) payload.offerPrefix = form.offerPrefix.trim();
  if (form.title.trim()) payload.title = form.title.trim();
  if (form.highlight.trim()) payload.highlight = form.highlight.trim();
  if (form.subtitle.trim()) payload.subtitle = form.subtitle.trim();
  if (form.ctaLabel.trim()) payload.ctaLabel = form.ctaLabel.trim();
  if (form.altText.trim()) payload.altText = form.altText.trim();
  if (form.platform === "WEB") {
    if (form.theme.trim()) payload.theme = form.theme.trim();
    if (form.mobileImageId) payload.mobileImageId = form.mobileImageId;
  }
  if (form.campaignId) payload.campaignId = form.campaignId;
  if (form.action) payload.action = buildActionPayload(form.action);
  if (form.startsAt) payload.startsAt = form.startsAt;
  if (form.endsAt) payload.endsAt = form.endsAt;
  return payload;
}

export function buildUpdateBannerPatch(
  original: HomeBannerRow | HomeBannerDetail,
  next: BannerFormState
): UpdateBannerInput {
  const orig = bannerToFormState(original);
  const patch: UpdateBannerInput = {};

  if (next.name.trim() !== orig.name.trim()) patch.name = next.name.trim();
  if (trimOrNull(next.tag) !== trimOrNull(orig.tag)) patch.tag = trimOrNull(next.tag);
  if (trimOrNull(next.offerPrefix) !== trimOrNull(orig.offerPrefix)) patch.offerPrefix = trimOrNull(next.offerPrefix);
  if (trimOrNull(next.title) !== trimOrNull(orig.title)) patch.title = trimOrNull(next.title);
  if (trimOrNull(next.highlight) !== trimOrNull(orig.highlight)) patch.highlight = trimOrNull(next.highlight);
  if (trimOrNull(next.subtitle) !== trimOrNull(orig.subtitle)) patch.subtitle = trimOrNull(next.subtitle);
  if (trimOrNull(next.ctaLabel) !== trimOrNull(orig.ctaLabel)) patch.ctaLabel = trimOrNull(next.ctaLabel);
  if (trimOrNull(next.altText) !== trimOrNull(orig.altText)) patch.altText = trimOrNull(next.altText);

  if (next.imageId && next.imageId !== orig.imageId) patch.imageId = next.imageId;

  if (original.platform === "WEB") {
    if (trimOrNull(next.theme) !== trimOrNull(orig.theme)) patch.theme = trimOrNull(next.theme);
    if (next.mobileImageId !== orig.mobileImageId) patch.mobileImageId = next.mobileImageId;
  }

  if (next.campaignId !== orig.campaignId) patch.campaignId = next.campaignId;

  const nextAction = buildActionPayload(next.action);
  const origAction = buildActionPayload(orig.action);
  if (!stableEqual(nextAction, origAction)) patch.action = nextAction;

  if (!stableEqual(next.startsAt, orig.startsAt)) patch.startsAt = next.startsAt;
  if (!stableEqual(next.endsAt, orig.endsAt)) patch.endsAt = next.endsAt;
  if (next.isActive !== orig.isActive) patch.isActive = next.isActive;

  return patch;
}

// ── Collections ─────────────────────────────────────────────────────────────

export interface CollectionFormState {
  title: string;
  slug: string;
  subtitle: string;
  type: CollectionType;
  sort: ProductSort;
  imageId: string | null;
  productIds: string[];
  rule: CollectionRule | null;
  isActive: boolean;
}

export function collectionToFormState(detail: HomeCollectionDetail): CollectionFormState {
  return {
    title: detail.title,
    slug: detail.slug,
    subtitle: detail.subtitle ?? "",
    type: detail.type,
    sort: detail.sort,
    imageId: detail.image?.id ?? null,
    productIds: detail.products.map((p) => p.id),
    rule: cleanCollectionRule(detail.rule),
    isActive: detail.isActive,
  };
}

export function buildCreateCollectionPayload(form: CollectionFormState): CreateCollectionInput {
  const payload: CreateCollectionInput = {
    title: form.title.trim(),
    type: form.type,
    sort: form.sort,
    isActive: form.isActive,
  };
  if (form.slug.trim()) payload.slug = form.slug.trim();
  if (form.subtitle.trim()) payload.subtitle = form.subtitle.trim();
  if (form.imageId) payload.imageId = form.imageId;
  if (form.type !== "RULE" && form.productIds.length > 0) {
    payload.productIds = form.productIds;
  }
  if (form.type !== "MANUAL") {
    const cleaned = cleanCollectionRule(form.rule);
    if (cleaned) payload.rule = cleaned;
  }
  return payload;
}

export function buildUpdateCollectionPatch(
  original: HomeCollectionDetail,
  next: CollectionFormState
): UpdateCollectionInput {
  const orig = collectionToFormState(original);
  const patch: UpdateCollectionInput = {};

  if (next.title.trim() !== orig.title.trim()) patch.title = next.title.trim();
  if (next.slug.trim() && next.slug.trim() !== orig.slug.trim()) patch.slug = next.slug.trim();
  if (trimOrNull(next.subtitle) !== trimOrNull(orig.subtitle)) patch.subtitle = trimOrNull(next.subtitle);
  if (next.type !== orig.type) patch.type = next.type;
  if (next.sort !== orig.sort) patch.sort = next.sort;
  if (next.imageId !== orig.imageId) patch.imageId = next.imageId;
  if (next.isActive !== orig.isActive) patch.isActive = next.isActive;

  const nextPins = next.type === "RULE" ? [] : next.productIds;
  if (!stableEqual(nextPins, orig.productIds)) {
    patch.productIds = nextPins;
  }

  const nextRule = next.type === "MANUAL" ? null : cleanCollectionRule(next.rule);
  const origRule = orig.type === "MANUAL" ? null : cleanCollectionRule(orig.rule);
  if (!stableEqual(nextRule, origRule)) {
    patch.rule = nextRule;
  }

  return patch;
}

// ── Campaigns ───────────────────────────────────────────────────────────────

export interface CampaignFormState {
  name: string;
  collectionId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  deliveryTypes: DeliveryType[];
  minDiscountPercent: string;
  priority: string;
  isActive: boolean;
}

export function campaignToFormState(detail: HomeCampaignDetail): CampaignFormState {
  return {
    name: detail.name,
    collectionId: detail.collection.id,
    startsAt: detail.startsAt,
    endsAt: detail.endsAt,
    deliveryTypes: detail.deliveryTypes ?? [],
    minDiscountPercent:
      detail.minDiscountPercent !== null && detail.minDiscountPercent !== undefined
        ? String(detail.minDiscountPercent)
        : "",
    priority: String(detail.priority ?? 0),
    isActive: detail.isActive,
  };
}

export function buildCreateCampaignPayload(form: CampaignFormState): CreateCampaignInput {
  const minDiscount = normalizeOptionalInt(form.minDiscountPercent);
  const priority = normalizeOptionalInt(form.priority);
  const payload: CreateCampaignInput = {
    name: form.name.trim(),
    collectionId: form.collectionId!,
    startsAt: form.startsAt!,
    endsAt: form.endsAt!,
    deliveryTypes: [...form.deliveryTypes],
    priority: priority ?? 0,
    isActive: form.isActive,
  };
  if (minDiscount !== null) payload.minDiscountPercent = minDiscount;
  return payload;
}

export function buildUpdateCampaignPatch(
  original: HomeCampaignDetail,
  next: CampaignFormState
): UpdateCampaignInput {
  const orig = campaignToFormState(original);
  const patch: UpdateCampaignInput = {};

  if (next.name.trim() !== orig.name.trim()) patch.name = next.name.trim();
  if (next.collectionId && next.collectionId !== orig.collectionId) patch.collectionId = next.collectionId;
  if (next.startsAt && next.startsAt !== orig.startsAt) patch.startsAt = next.startsAt;
  if (next.endsAt && next.endsAt !== orig.endsAt) patch.endsAt = next.endsAt;

  const sortedNextTypes = [...next.deliveryTypes].sort();
  const sortedOrigTypes = [...orig.deliveryTypes].sort();
  if (!stableEqual(sortedNextTypes, sortedOrigTypes)) {
    patch.deliveryTypes = next.deliveryTypes;
  }

  const nextMinDisc = normalizeOptionalInt(next.minDiscountPercent);
  const origMinDisc = normalizeOptionalInt(orig.minDiscountPercent);
  if (nextMinDisc !== origMinDisc) patch.minDiscountPercent = nextMinDisc;

  const nextPrio = normalizeOptionalInt(next.priority) ?? 0;
  const origPrio = normalizeOptionalInt(orig.priority) ?? 0;
  if (nextPrio !== origPrio) patch.priority = nextPrio;

  if (next.isActive !== orig.isActive) patch.isActive = next.isActive;

  return patch;
}

// ── Tabs & delivery settings ────────────────────────────────────────────────

export function buildSaveTabsPayload(rows: EditableTabRow[]): SaveTabItemInput[] {
  return rows.map((row) => ({
    key: row.key.trim().toUpperCase(),
    label: row.label.trim(),
    genders: row.key.trim().toUpperCase() === "ALL" ? [] : [...row.genders],
    categoryIds:
      row.key.trim().toUpperCase() === "ALL"
        ? []
        : row.categoryId
          ? [row.categoryId]
          : [],
    isActive: row.key.trim().toUpperCase() === "ALL" ? true : row.isActive,
  }));
}

export function buildSaveDeliverySettingsPayload(
  rows: DeliverySettingFormRow[]
): SaveDeliverySettingItemInput[] {
  return rows.map((row) => {
    const min = parseRupeeAmountInput(row.minOrderValue);
    const free = parseRupeeAmountInput(row.freeDeliveryAbove);
    const msg = row.message.trim();
    return {
      deliveryType: row.deliveryType,
      minOrderValue: min.value,
      freeDeliveryAbove: free.value,
      message: msg ? msg : null,
    };
  });
}
