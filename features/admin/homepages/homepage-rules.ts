import type { DeliveryType, Gender } from "@/types/admin";
import type {
  BannerTheme,
  CollectionRule,
  CollectionType,
  HomeActionFilters,
  HomeActionInput,
  HomeCouponView,
  HomeActionType,
  HomeDraftItem,
  HomeDraftSection,
  HomeFillSource,
  HomeItemKind,
  HomePlatform,
  HomePlatformPath,
  HomeRange,
  HomeSectionType,
  HomeSectionTypeRule,
  HomeSlot,
  HomeValidContentSource,
  ProductSort,
  TrustIcon,
} from "@/types/homepages";
import { isEndAfterStart } from "./homepage-dates";

export const MAX_HOME_SECTIONS = 40;
export const MAX_PRICE_FILTER = 10_000_000;
export const MAX_DELIVERY_AMOUNT = 1_000_000;
export const MAX_TABS = 12;
export const MAX_COLLECTION_PINNED_PRODUCTS = 500;

export const BANNER_THEMES: readonly BannerTheme[] = [
  "maroon",
  "cream",
  "pink",
  "blush",
  "crimson",
  "ink",
];

export const TRUST_ICONS: readonly TrustIcon[] = [
  "TRUCK",
  "RETURN",
  "SHIELD",
  "CARD",
  "GIFT",
];

export const PRODUCT_SORTS: readonly { value: ProductSort; label: string }[] = [
  { value: "NEWEST", label: "Newest first" },
  { value: "PRICE_ASC", label: "Price: Low to High" },
  { value: "PRICE_DESC", label: "Price: High to Low" },
  { value: "DISCOUNT", label: "Highest discount" },
];

export const VALID_FILL_SOURCES: readonly {
  value: HomeFillSource;
  label: string;
  description: string;
}[] = [
  {
    value: "NEW_ARRIVALS",
    label: "New Arrivals",
    description: "Fill remaining slots with newly published in-stock products.",
  },
  {
    value: "TRENDING_PRODUCTS",
    label: "Trending Products",
    description: "Fill remaining slots using popularity scores across wishlists, carts & orders.",
  },
  {
    value: "COLLECTION",
    label: "Collection",
    description: "Fill remaining slots from a chosen collection.",
  },
];

export const CONTENT_SOURCE_META: Record<
  HomeValidContentSource,
  { label: string; description: string }
> = {
  MANUAL: {
    label: "Manual picks",
    description: "Admins manually pick and order every item in this section.",
  },
  COLLECTION: {
    label: "Collection",
    description: "Automatically populated from a selected collection (no manual pins).",
  },
  CAMPAIGN: {
    label: "Campaign",
    description: "Shows products from a chosen campaign or auto-picks the highest-priority running campaign.",
  },
  NEW_ARRIVALS: {
    label: "New Arrivals",
    description: "Automatically populated with newly published products.",
  },
  TRENDING_PRODUCTS: {
    label: "Trending Products",
    description: "Automatically populated with currently trending products.",
  },
  TRENDING_CATEGORIES: {
    label: "Trending Categories",
    description: "Automatically populated with trending shopper categories.",
  },
  HYBRID: {
    label: "Pinned + Fill Source",
    description: "Shows your pinned products first, followed by a selected fill source.",
  },
};

export interface SectionUiMeta {
  type: HomeSectionType;
  label: string;
  purpose: string;
  thumbnailKind:
    | "nav"
    | "slider"
    | "budget"
    | "promo"
    | "grid"
    | "carousel"
    | "hero-side"
    | "trust"
    | "groups"
    | "banners-4"
    | "occasion"
    | "full-banner"
    | "look"
    | "brands"
    | "sellers"
    | "coupons";
  capacitySummary: string;
  /** True only for sections where `campaignId` can be attached on non-CAMPAIGN sources (e.g. CATEGORY_DEAL_GRID). */
  allowsCampaignBadge?: boolean;
}

export const SECTION_UI_META: Record<HomeSectionType, SectionUiMeta> = {
  CATEGORY_NAV: {
    type: "CATEGORY_NAV",
    label: "Category Navigation",
    purpose: "Horizontal icon/thumbnail rail for top shopping categories.",
    thumbnailKind: "nav",
    capacitySummary: "App & Web · 1–20 category/link tiles",
  },
  BANNER_SLIDER: {
    type: "BANNER_SLIDER",
    label: "Banner Slider",
    purpose: "Swipeable hero/promo banner carousel for the Flutter app.",
    thumbnailKind: "slider",
    capacitySummary: "App only · 1–10 banners",
  },
  BUDGET_GRID: {
    type: "BUDGET_GRID",
    label: "Shop by Budget",
    purpose: "Price-bracket cards (e.g. Under ₹499) with live buyable counts.",
    thumbnailKind: "budget",
    capacitySummary: "App: exactly 4 cards · Web: 3–6 cards",
  },
  PROMO_STRIP: {
    type: "PROMO_STRIP",
    label: "Promo Strip",
    purpose: "Compact text announcement or offer callout strips for the app.",
    thumbnailKind: "promo",
    capacitySummary: "App only · 1–2 promo items",
  },
  CATEGORY_GRID: {
    type: "CATEGORY_GRID",
    label: "Category Grid",
    purpose: "Multi-column category & collection tile grid on the app.",
    thumbnailKind: "grid",
    capacitySummary: "App only · 1–12 tiles",
  },
  PRODUCT_CAROUSEL: {
    type: "PRODUCT_CAROUSEL",
    label: "Product Carousel",
    purpose: "Scrollable product rail from manual pins, collections, campaigns, new arrivals, trending, or hybrid.",
    thumbnailKind: "carousel",
    capacitySummary: "App & Web · Pin 1–30 (manual/hybrid), display up to 20",
  },
  HERO_WITH_SIDE_BANNERS: {
    type: "HERO_WITH_SIDE_BANNERS",
    label: "Hero + 4 Side Banners",
    purpose: "Website hero slider flanked by 4 dedicated corner banners.",
    thumbnailKind: "hero-side",
    capacitySummary: "Web only · MAIN 1–8 + 4 corner slots (1 each)",
  },
  TRUST_STRIP: {
    type: "TRUST_STRIP",
    label: "Trust Strip",
    purpose: "Reassurance bar (free shipping, easy returns, secure payment, gift wrap).",
    thumbnailKind: "trust",
    capacitySummary: "Web only · 1–6 trust badges",
  },
  CATEGORY_DEAL_GRID: {
    type: "CATEGORY_DEAL_GRID",
    label: "Category Deal Grid",
    purpose: "Deal tiles optionally bound to a running homepage campaign window.",
    thumbnailKind: "grid",
    capacitySummary: "Web only · 1–10 tiles · Optional campaign",
    allowsCampaignBadge: true,
  },
  COLLECTION_GROUPS: {
    type: "COLLECTION_GROUPS",
    label: "Collection Groups (3×4)",
    purpose: "Three themed showcase groups, each holding 4 curated category/collection tiles.",
    thumbnailKind: "groups",
    capacitySummary: "Web only · Exactly 3 groups × 4 child tiles",
  },
  DEPARTMENT_BANNERS: {
    type: "DEPARTMENT_BANNERS",
    label: "Department Banners",
    purpose: "Four-up visual department spotlight banners on the website.",
    thumbnailKind: "banners-4",
    capacitySummary: "Web only · Exactly 4 banners",
  },
  TRENDING_CATEGORIES: {
    type: "TRENDING_CATEGORIES",
    label: "Trending Categories",
    purpose: "Dynamic trending categories from shopper activity or manually picked tiles.",
    thumbnailKind: "grid",
    capacitySummary: "Web only · Dynamic (0 pins) or Manual 1–10 tiles",
  },
  OCCASION_GRID: {
    type: "OCCASION_GRID",
    label: "Occasion Grid",
    purpose: "Curated occasion tiles paired with an optional side feature banner.",
    thumbnailKind: "occasion",
    capacitySummary: "Web only · MAIN 1–8 tiles + SIDE 0–1 banner",
  },
  COLLECTION_GRID: {
    type: "COLLECTION_GRID",
    label: "Seasonal Collection Grid",
    purpose: "Themed collection tiles (summer, monsoon, winter, festive).",
    thumbnailKind: "grid",
    capacitySummary: "Web only · 1–12 themed tiles",
  },
  FULL_WIDTH_BANNER: {
    type: "FULL_WIDTH_BANNER",
    label: "Full-Width Banner",
    purpose: "Single edge-to-edge editorial or campaign banner on the website.",
    thumbnailKind: "full-banner",
    capacitySummary: "Web only · Exactly 1 banner",
  },
  LOOK_COLLECTION: {
    type: "LOOK_COLLECTION",
    label: "Shop the Look",
    purpose: "Editorial product showcase powered by manual picks or a collection.",
    thumbnailKind: "look",
    capacitySummary: "Web only · Manual 1–30 or Collection (0 pins), display up to 20",
  },
  FEATURED_BRANDS: {
    type: "FEATURED_BRANDS",
    label: "Featured Brands",
    purpose: "Spotlight brand cards with optional custom artwork and title.",
    thumbnailKind: "brands",
    capacitySummary: "App & Web · 1–20 brands",
  },
  FEATURED_SELLERS: {
    type: "FEATURED_SELLERS",
    label: "Featured Sellers",
    purpose: "Spotlight boutique & seller storefront cards.",
    thumbnailKind: "sellers",
    capacitySummary: "App & Web · 1–20 sellers",
  },
  COUPON_STRIP: {
    type: "COUPON_STRIP",
    label: "Coupon Strip",
    purpose: "Public running offer cards shoppers can tap or copy.",
    thumbnailKind: "coupons",
    capacitySummary: "App & Web · 1–10 public coupons",
  },
};

export const ITEM_KIND_LABEL: Record<HomeItemKind, string> = {
  BANNER: "Banner",
  TILE: "Tile",
  BUDGET: "Budget card",
  PROMO: "Promo message",
  TRUST: "Trust badge",
  PRODUCT: "Product",
  GROUP: "Collection group",
  BRAND: "Brand",
  SELLER: "Seller",
  COUPON: "Coupon offer",
};

export const SLOT_LABELS: Record<HomeSlot, string> = {
  MAIN: "Main Carousel / Tiles",
  TOP_LEFT: "Top Left",
  TOP_RIGHT: "Top Right",
  BOTTOM_LEFT: "Bottom Left",
  BOTTOM_RIGHT: "Bottom Right",
  SIDE: "Side Banner",
};

export const DELIVERY_REASON_TEXT: Record<string, string> = {
  PINCODE_REQUIRED: "Enter a 6-digit Indian pincode to check delivery availability.",
  TURNED_OFF: "Quick delivery is switched off in Settings.",
  PINCODE_NOT_SERVED: "This pincode is not currently served for this delivery type.",
  CLOSED_TODAY: "Serving warehouses are closed today.",
  CUTOFF_PASSED: "It is too late to pack an order before the warehouse closes today.",
  NO_CAPACITY: "Same-day warehouse capacity is full for today.",
};

export const ACTION_TYPE_META: Record<
  HomeActionType,
  { label: string; description: string }
> = {
  PRODUCT: { label: "Product", description: "Open a specific product detail page." },
  CATEGORY: { label: "Category", description: "Open a category listing with optional filters." },
  COLLECTION: { label: "Collection", description: "Open a curated or rule-based collection." },
  BRAND: { label: "Brand", description: "Open a brand storefront with optional filters." },
  SELLER: { label: "Seller", description: "Open a seller storefront with optional filters." },
  SEARCH: { label: "Filtered Search", description: "Open a filtered product search (requires ≥ 1 filter)." },
  HOME_SECTION: { label: "Homepage Section", description: "Open 'See all' for a product section on this homepage." },
  EXTERNAL_URL: { label: "External Website", description: "Open an approved HTTPS link." },
  COUPON: { label: "Public Coupon", description: "Link to a running public coupon offer." },
};

export function platformToEnum(path: HomePlatformPath): HomePlatform {
  return path === "app" ? "APP" : "WEB";
}

export function platformToPath(platform: HomePlatform): HomePlatformPath {
  return platform === "APP" ? "app" : "web";
}

export function rewardHeadline(
  offer: Pick<HomeCouponView, "title" | "buyQuantity" | "rewardQuantity" | "repeatLimit">
): string {
  const { buyQuantity, rewardQuantity, repeatLimit } = offer;
  if (!buyQuantity || !rewardQuantity) return offer.title;
  const limit = repeatLimit == null ? "" : ` · Up to ${repeatLimit} per order`;
  return `Buy ${buyQuantity} Get ${rewardQuantity}${limit}`;
}

export function isKnownSectionType(type: string): type is HomeSectionType {
  return Object.prototype.hasOwnProperty.call(SECTION_UI_META, type);
}

export function getSectionUiMeta(type: string): SectionUiMeta | null {
  return isKnownSectionType(type) ? SECTION_UI_META[type] : null;
}

export function findSectionRule(
  rules: HomeSectionTypeRule[],
  platform: HomePlatform,
  type: string
): HomeSectionTypeRule | null {
  return rules.find((r) => r.platform === platform && r.type === type) ?? null;
}

export function getRulesForPlatform(
  rules: HomeSectionTypeRule[],
  platform: HomePlatform
): HomeSectionTypeRule[] {
  return rules.filter((r) => r.platform === platform);
}

export function isPinnedSource(source: string): boolean {
  return source === "MANUAL" || source === "HYBRID";
}

export function isProductSectionType(type: string): boolean {
  return type === "PRODUCT_CAROUSEL" || type === "LOOK_COLLECTION";
}

/**
 * Matches backend `sectionSettingProblems`:
 * `CATEGORY_DEAL_GRID` allows an optional campaign even with `source === "MANUAL"`,
 * whereas `PRODUCT_CAROUSEL` allows `campaignId` only when `source === "CAMPAIGN"`.
 */
export function allowsSectionCampaign(
  sectionType: string,
  source: string,
  rule: HomeSectionTypeRule | null
): boolean {
  if (rule && !rule.campaign) return false;
  if (source === "CAMPAIGN") return true;
  if (sectionType === "CATEGORY_DEAL_GRID") return true;
  return false;
}

export function resolveItemKindForSection(
  rule: HomeSectionTypeRule | null,
  slot: HomeSlot | null | undefined,
  inGroup: boolean
): HomeItemKind | string {
  if (!rule) return "TILE";
  if (rule.itemKind === "GROUP" && inGroup) return "TILE";
  if (slot && rule.slots.length > 0) {
    const slotRule = rule.slots.find((s) => s.slot === slot);
    if (slotRule) return slotRule.itemKind;
  }
  return rule.itemKind;
}

export function formatRangeSummary(range: HomeRange, singular: string, plural = `${singular}s`): string {
  if (range.min === range.max) {
    return `${range.min} ${range.min === 1 ? singular : plural}`;
  }
  if (range.min === 0) return `up to ${range.max} ${plural}`;
  return `${range.min}–${range.max} ${plural}`;
}

export function isValidSectionKey(key: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) && key.length <= 60;
}

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9]\d{5}$/.test(pincode.trim());
}

export function isValidExternalHttpsUrl(raw: string): { ok: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Enter an HTTPS web address." };
  if (trimmed.length > 500) return { ok: false, error: "URL cannot exceed 500 characters." };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a valid HTTPS URL (e.g. https://ad2ship.com/sale)." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only HTTPS URLs are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URLs cannot contain embedded credentials." };
  }
  return { ok: true };
}

export function cleanActionFilters(filters?: HomeActionFilters | null): HomeActionFilters | null {
  if (!filters) return null;
  const out: HomeActionFilters = {};
  if (filters.q?.trim()) out.q = filters.q.trim().slice(0, 100);
  if (filters.categoryId?.trim()) out.categoryId = filters.categoryId.trim();
  if (filters.gender && filters.gender.length > 0) out.gender = [...new Set(filters.gender)];
  if (filters.brandId && filters.brandId.length > 0) out.brandId = [...new Set(filters.brandId)];
  if (filters.size && filters.size.length > 0) {
    const cleaned = filters.size.map((s) => s.trim()).filter(Boolean).slice(0, 30);
    if (cleaned.length > 0) out.size = cleaned;
  }
  if (filters.colour && filters.colour.length > 0) {
    const cleaned = filters.colour.map((c) => c.trim()).filter(Boolean).slice(0, 30);
    if (cleaned.length > 0) out.colour = cleaned;
  }
  if (typeof filters.minPrice === "number" && Number.isFinite(filters.minPrice)) {
    out.minPrice = filters.minPrice;
  }
  if (typeof filters.maxPrice === "number" && Number.isFinite(filters.maxPrice)) {
    out.maxPrice = filters.maxPrice;
  }
  if (typeof filters.minDiscount === "number" && Number.isFinite(filters.minDiscount)) {
    out.minDiscount = filters.minDiscount;
  }
  if (typeof filters.inStock === "boolean") {
    out.inStock = filters.inStock;
  }
  if (filters.listingSellerId?.trim()) out.listingSellerId = filters.listingSellerId.trim();
  if (filters.sort) out.sort = filters.sort;
  return Object.keys(out).length > 0 ? out : null;
}

export function validateActionClient(
  action: HomeActionInput | null | undefined,
  options?: { productSectionKeys?: string[]; requireCoupon?: boolean }
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!action) {
    if (options?.requireCoupon) {
      errors["action.targetId"] = "Choose a public coupon.";
    }
    return errors;
  }

  if (options?.requireCoupon && action.type !== "COUPON") {
    errors["action.type"] = "Coupon strip items must use a COUPON action.";
    return errors;
  }

  const targetTypes: HomeActionType[] = [
    "PRODUCT",
    "CATEGORY",
    "COLLECTION",
    "BRAND",
    "SELLER",
    "COUPON",
  ];
  if (targetTypes.includes(action.type) && !action.targetId?.trim()) {
    errors["action.targetId"] = "Choose what this link opens.";
  }

  if (action.type === "HOME_SECTION") {
    if (!action.sectionKey?.trim()) {
      errors["action.sectionKey"] = "Choose the product section this link opens.";
    } else if (
      options?.productSectionKeys &&
      !options.productSectionKeys.includes(action.sectionKey.trim())
    ) {
      errors["action.sectionKey"] =
        "Target section key is missing or not a product section on this homepage.";
    }
  }

  if (action.type === "EXTERNAL_URL") {
    const check = isValidExternalHttpsUrl(action.url ?? "");
    if (!check.ok && check.error) {
      errors["action.url"] = check.error;
    }
  }

  const filterTypes: HomeActionType[] = ["CATEGORY", "BRAND", "SELLER", "SEARCH"];
  if (filterTypes.includes(action.type)) {
    const cleaned = cleanActionFilters(action.filters);
    if (action.type === "SEARCH" && !cleaned) {
      errors["action.filters"] = "Add at least one search word or filter.";
    }
    if (cleaned) {
      if (cleaned.minPrice !== undefined && (cleaned.minPrice < 0 || !Number.isInteger(cleaned.minPrice) || cleaned.minPrice > MAX_PRICE_FILTER)) {
        errors["action.filters.minPrice"] = `Minimum price must be a whole number from 0 to ${MAX_PRICE_FILTER.toLocaleString("en-IN")}.`;
      }
      if (cleaned.maxPrice !== undefined && (cleaned.maxPrice < 0 || !Number.isInteger(cleaned.maxPrice) || cleaned.maxPrice > MAX_PRICE_FILTER)) {
        errors["action.filters.maxPrice"] = `Maximum price must be a whole number from 0 to ${MAX_PRICE_FILTER.toLocaleString("en-IN")}.`;
      }
      if (
        cleaned.minPrice !== undefined &&
        cleaned.maxPrice !== undefined &&
        cleaned.minPrice > cleaned.maxPrice
      ) {
        errors["action.filters.maxPrice"] = "Maximum price must not be below minimum price.";
      }
      if (
        cleaned.minDiscount !== undefined &&
        (!Number.isInteger(cleaned.minDiscount) || cleaned.minDiscount < 1 || cleaned.minDiscount > 99)
      ) {
        errors["action.filters.minDiscount"] = "Minimum discount must be 1 to 99%.";
      }
      if (cleaned.size?.some((s) => s.length > 20)) {
        errors["action.filters.size"] = "Each size filter can be at most 20 characters.";
      }
      if (cleaned.colour?.some((c) => c.length > 40)) {
        errors["action.filters.colour"] = "Each colour filter can be at most 40 characters.";
      }
    }
  }

  return errors;
}

export interface SectionDraftFormInput {
  type: string;
  key?: string;
  source: string;
  fillSource: string | null;
  title: string;
  subtitle: string;
  tabId: string | null;
  deliveryType: DeliveryType | null;
  collectionId: string | null;
  campaignId: string | null;
  itemLimit: string;
  isVisible: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export function validateSectionClient(
  platform: HomePlatform,
  form: SectionDraftFormInput,
  rule: HomeSectionTypeRule | null,
  options?: { isCreate?: boolean; existingKeys?: string[] }
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!rule) {
    errors.type = "This section type is not supported on this platform.";
    return errors;
  }

  if (options?.isCreate && form.key?.trim()) {
    const trimmedKey = form.key.trim();
    if (!/^[a-z0-9-]+$/.test(trimmedKey) || trimmedKey.length > 60) {
      errors.key = "Use lowercase letters, digits and hyphens (max 60 characters).";
    } else if (options.existingKeys?.includes(trimmedKey)) {
      errors.key = `Section key "${trimmedKey}" is already used in this draft.`;
    }
  }

  if (form.title.trim().length > 120) {
    errors.title = "Title can be at most 120 characters.";
  }
  if (form.subtitle.trim().length > 200) {
    errors.subtitle = "Subtitle can be at most 200 characters.";
  }

  if (!rule.sources.includes(form.source)) {
    errors.source = `Choose a valid source: ${rule.sources.join(", ")}.`;
  }

  if (form.source === "HYBRID") {
    if (!form.fillSource || !["NEW_ARRIVALS", "TRENDING_PRODUCTS", "COLLECTION"].includes(form.fillSource)) {
      errors.fillSource = "Choose what fills the rest of this section.";
    }
  } else if (form.fillSource) {
    errors.fillSource = "Only HYBRID sections use a fill source.";
  }

  const needsCollection = form.source === "COLLECTION" || form.fillSource === "COLLECTION";
  if (needsCollection && !form.collectionId) {
    errors.collectionId = "Choose a collection.";
  }

  if (form.campaignId && !allowsSectionCampaign(form.type, form.source, rule)) {
    errors.campaignId = "This source does not accept a campaign.";
  }

  if (form.itemLimit.trim()) {
    const num = Number(form.itemLimit.trim());
    if (!rule.maxItemLimit) {
      errors.itemLimit = "This section displays all of its items and does not take an item limit.";
    } else if (!Number.isInteger(num) || num < 1 || num > rule.maxItemLimit) {
      errors.itemLimit = `Enter a whole number between 1 and ${rule.maxItemLimit}.`;
    }
  }

  if (form.tabId && platform !== "APP") {
    errors.tabId = "Only the App homepage supports tabs.";
  }

  if (form.startsAt && form.endsAt && !isEndAfterStart(form.startsAt, form.endsAt)) {
    errors.endsAt = "End time must be after start time.";
  }

  return errors;
}

export interface ItemDraftFormInput {
  slot: HomeSlot | null;
  title: string;
  subtitle: string;
  icon: string;
  theme: string;
  minPrice: string;
  maxPrice: string;
  imageId: string | null;
  bannerId: string | null;
  productId: string | null;
  categoryId: string | null;
  brandId: string | null;
  sellerId: string | null;
  collectionId: string | null;
  action: HomeActionInput | null;
}

export function validateItemClient(
  sectionType: string,
  rule: HomeSectionTypeRule | null,
  inGroup: boolean,
  form: ItemDraftFormInput,
  productSectionKeys?: string[]
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!rule) {
    errors.type = "Unsupported section type.";
    return errors;
  }

  if (rule.slots.length > 0) {
    if (!form.slot || !rule.slots.some((s) => s.slot === form.slot)) {
      errors.slot = `Choose a slot: ${rule.slots.map((s) => s.slot).join(", ")}.`;
    }
  } else if (form.slot) {
    errors.slot = "This section does not use named slots.";
  }

  const kind = resolveItemKindForSection(rule, form.slot, inGroup);
  if (form.title.trim().length > 120) errors.title = "Title can be at most 120 characters.";
  if (form.subtitle.trim().length > 200) errors.subtitle = "Subtitle can be at most 200 characters.";

  if (form.theme.trim()) {
    const allowedThemes = inGroup ? [] : rule.themes;
    if (allowedThemes.length === 0) {
      errors.theme = "Themes are not supported here.";
    } else if (!allowedThemes.includes(form.theme.trim())) {
      errors.theme = `Choose one of: ${allowedThemes.join(", ")}.`;
    }
  }

  switch (kind) {
    case "BANNER": {
      if (!form.bannerId) errors.bannerId = "Choose a banner.";
      break;
    }
    case "PRODUCT": {
      if (!form.productId) errors.productId = "Choose a product.";
      break;
    }
    case "BRAND": {
      if (!form.brandId) errors.brandId = "Choose a brand.";
      break;
    }
    case "SELLER": {
      if (!form.sellerId) errors.sellerId = "Choose a seller.";
      break;
    }
    case "PROMO": {
      if (!form.title.trim()) errors.title = "Title is required.";
      Object.assign(errors, validateActionClient(form.action, { productSectionKeys }));
      break;
    }
    case "TRUST": {
      if (!form.title.trim()) errors.title = "Title is required.";
      if (!form.icon || !TRUST_ICONS.includes(form.icon as TrustIcon)) {
        errors.icon = `Choose an icon: ${TRUST_ICONS.join(", ")}.`;
      }
      break;
    }
    case "BUDGET": {
      const hasMin = form.minPrice.trim() !== "";
      const hasMax = form.maxPrice.trim() !== "";
      const minVal = hasMin ? Number(form.minPrice.trim()) : null;
      const maxVal = hasMax ? Number(form.maxPrice.trim()) : null;
      if (!hasMin && !hasMax) {
        errors.maxPrice = "Enter a minimum price, a maximum price, or both.";
      }
      if (hasMin && (minVal === null || !Number.isInteger(minVal) || minVal < 0 || minVal > MAX_PRICE_FILTER)) {
        errors.minPrice = `Minimum price must be a whole number from 0 to ${MAX_PRICE_FILTER.toLocaleString("en-IN")}.`;
      }
      if (hasMax && (maxVal === null || !Number.isInteger(maxVal) || maxVal < 1 || maxVal > MAX_PRICE_FILTER)) {
        errors.maxPrice = `Maximum price must be a whole number from 1 to ${MAX_PRICE_FILTER.toLocaleString("en-IN")}.`;
      }
      if (
        minVal !== null &&
        maxVal !== null &&
        Number.isInteger(minVal) &&
        Number.isInteger(maxVal) &&
        minVal > maxVal
      ) {
        errors.maxPrice = "Maximum price must not be below minimum price.";
      }
      break;
    }
    case "TILE": {
      if (form.categoryId && form.collectionId) {
        errors.collectionId = "Choose either a category or a collection, not both.";
      }
      const linked = Boolean(form.categoryId || form.collectionId);
      if (!linked && !form.action) {
        errors.categoryId = "Choose a category, a collection, or a custom link.";
      }
      if (!linked && !form.title.trim()) {
        errors.title = "Title is required when no category or collection is selected.";
      }
      Object.assign(errors, validateActionClient(form.action, { productSectionKeys }));
      break;
    }
    case "GROUP": {
      if (!form.title.trim()) errors.title = "Group title is required.";
      if (!form.collectionId && !form.action) {
        errors.collectionId = "Choose a collection or a link for this group.";
      }
      Object.assign(errors, validateActionClient(form.action, { productSectionKeys }));
      break;
    }
    case "COUPON": {
      Object.assign(
        errors,
        validateActionClient(form.action, { productSectionKeys, requireCoupon: true })
      );
      break;
    }
    default:
      break;
  }

  return errors;
}

export interface SectionValidationSummary {
  errors: string[];
  warnings: string[];
}

export function getSectionValidationSummary(
  platform: HomePlatform,
  section: HomeDraftSection,
  allSections: HomeDraftSection[],
  rule: HomeSectionTypeRule | null
): SectionValidationSummary {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!rule) {
    warnings.push(`Unsupported section type "${section.type}" — preserved read-only.`);
    return { errors, warnings };
  }

  // Slot counts vs single-list counts
  if (rule.slots.length > 0) {
    for (const slotRule of rule.slots) {
      const count = section.items.filter((i) => i.slot === slotRule.slot).length;
      if (count < slotRule.count.min || count > slotRule.count.max) {
        errors.push(
          `${SLOT_LABELS[slotRule.slot]} needs ${formatRangeSummary(slotRule.count, "item")} (has ${count}).`
        );
      }
    }
  } else {
    const pinned = isPinnedSource(section.source);
    const min = pinned ? Math.max(1, rule.items.min) : 0;
    const max = pinned ? rule.items.max : 0;
    const count = section.items.length;
    if (pinned && (count < min || count > max)) {
      errors.push(
        `Needs ${formatRangeSummary({ min, max }, "item")} (has ${count}).`
      );
    }
    if (!pinned && count > 0) {
      errors.push(
        `Source "${section.source}" populates items automatically and cannot have ${count} pinned item${count === 1 ? "" : "s"}. Remove them before release.`
      );
    }
  }

  if (rule.children) {
    section.items.forEach((group, idx) => {
      const count = group.children.length;
      if (count < rule.children!.min || count > rule.children!.max) {
        errors.push(
          `Group ${idx + 1} (${group.title || "Untitled"}) needs ${formatRangeSummary(rule.children!, "tile")} (has ${count}).`
        );
      }
    });
  }

  if ((section.source === "COLLECTION" || section.fillSource === "COLLECTION") && !section.collection) {
    errors.push("Select a collection for this section source.");
  }
  if (section.source === "HYBRID" && !section.fillSource) {
    errors.push("Select a fill source for HYBRID.");
  }
  if (section.startsAt && section.endsAt && !isEndAfterStart(section.startsAt, section.endsAt)) {
    errors.push("Section end date must be after start date.");
  }

  // Helpful client warnings for HOME_SECTION links & disabled items
  const visibleProductKeys = new Set(
    allSections
      .filter((s) => s.isVisible && isProductSectionType(s.type))
      .map((s) => s.key)
  );
  const flatItems: HomeDraftItem[] = section.items.flatMap((item) => [
    item,
    ...(item.children ?? []).map((c) => ({ ...c, children: [] })),
  ]);
  for (const item of flatItems) {
    if (item.banner && !item.banner.isActive) {
      warnings.push(`Banner "${item.banner.name}" is inactive.`);
    }
    if (item.product && !item.product.isAvailable) {
      warnings.push(`Product "${item.product.title}" is currently off sale.`);
    }
    if (item.action?.type === "HOME_SECTION") {
      if (!item.action.sectionKey || !visibleProductKeys.has(item.action.sectionKey)) {
        warnings.push(
          `Item link points to section "${item.action.sectionKey || "unknown"}", which is missing, hidden, or not a product list.`
        );
      }
    }
  }

  if (!section.isVisible) {
    warnings.push("Section is hidden from shoppers and excluded from publish checks.");
  }
  if (platform === "APP" && section.tab) {
    // Informational only — no error
  }

  return { errors, warnings };
}

export function validateCollectionRuleClient(rule: CollectionRule | null): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!rule) return errors;
  if (rule.genders && rule.genders.length > 5) {
    errors["rule.genders"] = "Select at most 5 genders.";
  }
  if (rule.categoryIds && rule.categoryIds.length > 20) {
    errors["rule.categoryIds"] = "Select at most 20 categories.";
  }
  if (rule.brandIds && rule.brandIds.length > 50) {
    errors["rule.brandIds"] = "Select at most 50 brands.";
  }
  if (
    rule.minPrice !== undefined &&
    (!Number.isInteger(rule.minPrice) || rule.minPrice < 0 || rule.minPrice > MAX_PRICE_FILTER)
  ) {
    errors["rule.minPrice"] = `Minimum price must be 0 to ${MAX_PRICE_FILTER.toLocaleString("en-IN")}.`;
  }
  if (
    rule.maxPrice !== undefined &&
    (!Number.isInteger(rule.maxPrice) || rule.maxPrice < 0 || rule.maxPrice > MAX_PRICE_FILTER)
  ) {
    errors["rule.maxPrice"] = `Maximum price must be 0 to ${MAX_PRICE_FILTER.toLocaleString("en-IN")}.`;
  }
  if (
    rule.minPrice !== undefined &&
    rule.maxPrice !== undefined &&
    rule.minPrice > rule.maxPrice
  ) {
    errors["rule.maxPrice"] = "Maximum price must not be below minimum price.";
  }
  if (
    rule.minDiscount !== undefined &&
    (!Number.isInteger(rule.minDiscount) || rule.minDiscount < 1 || rule.minDiscount > 99)
  ) {
    errors["rule.minDiscount"] = "Discount must be 1 to 99%.";
  }
  for (const [code, values] of Object.entries(rule.attributes ?? {})) {
    if (!/^[a-z0-9_]{1,60}$/.test(code)) {
      errors["rule.attributes"] = `Attribute code "${code}" must use lowercase letters, digits and underscores (max 60).`;
      break;
    }
    if (!Array.isArray(values) || values.length === 0 || values.length > 30 || values.some((v) => !v.trim() || v.length > 100)) {
      errors["rule.attributes"] = `Attribute "${code}" needs 1–30 values (max 100 chars each).`;
      break;
    }
  }
  return errors;
}

export function cleanCollectionRule(rule: CollectionRule | null | undefined): CollectionRule | null {
  if (!rule) return null;
  const out: CollectionRule = {};
  if (rule.genders && rule.genders.length > 0) out.genders = [...new Set(rule.genders)];
  if (rule.categoryIds && rule.categoryIds.length > 0) out.categoryIds = [...new Set(rule.categoryIds)];
  if (rule.brandIds && rule.brandIds.length > 0) out.brandIds = [...new Set(rule.brandIds)];
  if (typeof rule.minPrice === "number" && Number.isFinite(rule.minPrice)) out.minPrice = rule.minPrice;
  if (typeof rule.maxPrice === "number" && Number.isFinite(rule.maxPrice)) out.maxPrice = rule.maxPrice;
  if (typeof rule.minDiscount === "number" && Number.isFinite(rule.minDiscount)) out.minDiscount = rule.minDiscount;
  if (rule.attributes) {
    const attrs: Record<string, string[]> = {};
    for (const [k, vals] of Object.entries(rule.attributes)) {
      const code = k.trim();
      const cleanedVals = vals.map((v) => v.trim()).filter(Boolean);
      if (code && cleanedVals.length > 0) attrs[code] = cleanedVals;
    }
    if (Object.keys(attrs).length > 0) out.attributes = attrs;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function validateCollectionClient(input: {
  title: string;
  slug?: string;
  subtitle?: string;
  type: CollectionType;
  productIds: string[];
  rule: CollectionRule | null;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  if (title.length < 2 || title.length > 120) {
    errors.title = "Title must be 2 to 120 characters.";
  }
  if (input.slug && input.slug.trim().length > 140) {
    errors.slug = "Web slug can be at most 140 characters.";
  }
  if (input.subtitle && input.subtitle.trim().length > 200) {
    errors.subtitle = "Subtitle can be at most 200 characters.";
  }
  if (input.productIds.length > MAX_COLLECTION_PINNED_PRODUCTS) {
    errors.productIds = `At most ${MAX_COLLECTION_PINNED_PRODUCTS} pinned products are allowed.`;
  }
  if (input.type !== "RULE" && input.productIds.length === 0) {
    errors.productIds = "Choose at least one product.";
  }
  const cleanedRule = cleanCollectionRule(input.rule);
  if (input.type !== "MANUAL" && !cleanedRule) {
    errors.rule = "Add at least one rule condition.";
  }
  if (input.type !== "MANUAL" && cleanedRule) {
    Object.assign(errors, validateCollectionRuleClient(cleanedRule));
  }
  return errors;
}

export function validateBannerClient(input: {
  platform: HomePlatform;
  name: string;
  imageId: string | null;
  mobileImageId?: string | null;
  theme?: string | null;
  title?: string;
  altText?: string;
  tag?: string;
  offerPrefix?: string;
  highlight?: string;
  subtitle?: string;
  ctaLabel?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  action?: HomeActionInput | null;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    errors.name = "Banner name must be 2 to 120 characters.";
  }
  if (!input.imageId) {
    errors.imageId = "Upload a banner image.";
  }
  if (!input.title?.trim() && !input.altText?.trim()) {
    errors.altText = "Add a title or an image description (alt text).";
  }
  if (input.tag && input.tag.trim().length > 40) errors.tag = "Tag can be at most 40 characters.";
  if (input.offerPrefix && input.offerPrefix.trim().length > 20) errors.offerPrefix = "Offer prefix can be at most 20 characters.";
  if (input.title && input.title.trim().length > 120) errors.title = "Title can be at most 120 characters.";
  if (input.highlight && input.highlight.trim().length > 40) errors.highlight = "Highlight can be at most 40 characters.";
  if (input.subtitle && input.subtitle.trim().length > 200) errors.subtitle = "Subtitle can be at most 200 characters.";
  if (input.ctaLabel && input.ctaLabel.trim().length > 40) errors.ctaLabel = "Button text can be at most 40 characters.";
  if (input.altText && input.altText.trim().length > 200) errors.altText = "Image description can be at most 200 characters.";

  if (input.platform === "APP") {
    if (input.theme) errors.theme = "App banners do not support themes.";
    if (input.mobileImageId) errors.mobileImageId = "Only Website banners use a mobile image.";
  } else if (input.theme && !BANNER_THEMES.includes(input.theme as BannerTheme)) {
    errors.theme = `Choose one of: ${BANNER_THEMES.join(", ")}.`;
  }

  if (input.startsAt && input.endsAt && !isEndAfterStart(input.startsAt, input.endsAt)) {
    errors.endsAt = "End time must be after start time.";
  }

  Object.assign(errors, validateActionClient(input.action));
  return errors;
}

export function validateCampaignClient(input: {
  name: string;
  collectionId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  minDiscountPercent: string;
  priority: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    errors.name = "Campaign name must be 2 to 120 characters.";
  }
  if (!input.collectionId) {
    errors.collectionId = "Choose a collection.";
  }
  if (!input.startsAt) {
    errors.startsAt = "Start time is required.";
  }
  if (!input.endsAt) {
    errors.endsAt = "End time is required.";
  }
  if (input.startsAt && input.endsAt && !isEndAfterStart(input.startsAt, input.endsAt)) {
    errors.endsAt = "End time must be after start time.";
  }
  if (input.minDiscountPercent.trim()) {
    const pct = Number(input.minDiscountPercent.trim());
    if (!Number.isInteger(pct) || pct < 1 || pct > 99) {
      errors.minDiscountPercent = "Minimum discount must be 1 to 99%.";
    }
  }
  if (input.priority.trim()) {
    const prio = Number(input.priority.trim());
    if (!Number.isInteger(prio) || prio < 0 || prio > 1000) {
      errors.priority = "Priority must be a whole number from 0 to 1000.";
    }
  }
  return errors;
}

export interface EditableTabRow {
  key: string;
  label: string;
  genders: Gender[];
  categoryId: string | null;
  categoryLabel?: string;
  isActive: boolean;
  isExisting?: boolean;
}

export function validateTabsClient(tabs: EditableTabRow[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (tabs.length === 0 || tabs.length > MAX_TABS) {
    errors.tabs = `You can configure 1 to ${MAX_TABS} tabs.`;
    return errors;
  }

  const seen = new Set<string>();
  let hasAll = false;

  tabs.forEach((tab, idx) => {
    const key = tab.key.trim().toUpperCase();
    const label = tab.label.trim();

    if (!key) {
      errors[`tabs.${idx}.key`] = "Tab key is required.";
    } else if (key.length > 30 || !/^[A-Z][A-Z0-9_]*$/.test(key)) {
      errors[`tabs.${idx}.key`] = "Start with a letter and use uppercase letters, digits or underscores (max 30).";
    } else if (seen.has(key)) {
      errors[`tabs.${idx}.key`] = `Duplicate key "${key}".`;
    }
    seen.add(key);

    if (!label || label.length > 40) {
      errors[`tabs.${idx}.label`] = "Tab label must be 1 to 40 characters.";
    }

    const hasFilters = tab.genders.length > 0 || Boolean(tab.categoryId);
    if (key === "ALL") {
      hasAll = true;
      if (!tab.isActive || hasFilters) {
        errors[`tabs.${idx}.key`] = "The ALL tab must remain active with no gender or category filters.";
      }
    } else if (tab.isActive && !hasFilters) {
      errors[`tabs.${idx}.genders`] = "Active tabs (other than ALL) require at least one gender or a category.";
    }
  });

  if (!hasAll) {
    errors.tabs = "The ALL tab is required and cannot be removed.";
  }

  return errors;
}

export interface DeliverySettingFormRow {
  deliveryType: DeliveryType;
  minOrderValue: string;
  freeDeliveryAbove: string;
  message: string;
}

export function parseRupeeAmountInput(raw: string): { valid: boolean; value: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: null };
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return { valid: false, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > MAX_DELIVERY_AMOUNT) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

export function validateDeliverySettingsClient(rows: DeliverySettingFormRow[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const row of rows) {
    const prefix = row.deliveryType;
    const minCheck = parseRupeeAmountInput(row.minOrderValue);
    if (!minCheck.valid) {
      errors[`${prefix}.minOrderValue`] = `Enter 0 to ${MAX_DELIVERY_AMOUNT.toLocaleString("en-IN")} with up to 2 decimals, or leave blank.`;
    }
    const freeCheck = parseRupeeAmountInput(row.freeDeliveryAbove);
    if (!freeCheck.valid) {
      errors[`${prefix}.freeDeliveryAbove`] = `Enter 0 to ${MAX_DELIVERY_AMOUNT.toLocaleString("en-IN")} with up to 2 decimals, or leave blank.`;
    }
    if (row.message.trim().length > 120) {
      errors[`${prefix}.message`] = "Message can be at most 120 characters.";
    }
  }
  return errors;
}
