import type { DeliveryType, Gender, Id, IsoDate } from "@/types/admin";

export type HomePlatform = "APP" | "WEB";
export type HomePlatformPath = "app" | "web";

export type HomeVersionState = "DRAFT" | "SCHEDULED" | "LIVE" | "PAST";

export type HomeSectionType =
  | "CATEGORY_NAV"
  | "BANNER_SLIDER"
  | "BUDGET_GRID"
  | "PROMO_STRIP"
  | "CATEGORY_GRID"
  | "PRODUCT_CAROUSEL"
  | "HERO_WITH_SIDE_BANNERS"
  | "TRUST_STRIP"
  | "CATEGORY_DEAL_GRID"
  | "COLLECTION_GROUPS"
  | "DEPARTMENT_BANNERS"
  | "TRENDING_CATEGORIES"
  | "OCCASION_GRID"
  | "COLLECTION_GRID"
  | "FULL_WIDTH_BANNER"
  | "LOOK_COLLECTION"
  | "FEATURED_BRANDS"
  | "FEATURED_SELLERS"
  | "COUPON_STRIP";

export type HomeContentSource =
  | "MANUAL"
  | "COLLECTION"
  | "CAMPAIGN"
  | "NEW_ARRALS_UNUSED"
  | "NEW_ARRIVALS"
  | "TRENDING_PRODUCTS"
  | "TRENDING_CATEGORIES"
  | "HYBRID";

export type HomeValidContentSource = Exclude<HomeContentSource, "NEW_ARRALS_UNUSED">;

export type HomeFillSource = "NEW_ARRIVALS" | "TRENDING_PRODUCTS" | "COLLECTION";

export type HomeSlot =
  | "MAIN"
  | "TOP_LEFT"
  | "TOP_RIGHT"
  | "BOTTOM_LEFT"
  | "BOTTOM_RIGHT"
  | "SIDE";

export type HomeItemKind =
  | "BANNER"
  | "TILE"
  | "BUDGET"
  | "PROMO"
  | "TRUST"
  | "PRODUCT"
  | "GROUP"
  | "BRAND"
  | "SELLER"
  | "COUPON";

export type HomeActionType =
  | "PRODUCT"
  | "CATEGORY"
  | "COLLECTION"
  | "BRAND"
  | "SELLER"
  | "SEARCH"
  | "HOME_SECTION"
  | "EXTERNAL_URL"
  | "COUPON";

export type CollectionType = "MANUAL" | "RULE" | "HYBRID";
export type ProductSort = "NEWEST" | "PRICE_ASC" | "PRICE_DESC" | "DISCOUNT";
export type SpanStatus = "ACTIVE" | "INACTIVE" | "SCHEDULED" | "EXPIRED";
export type TrustIcon = "TRUCK" | "RETURN" | "SHIELD" | "CARD" | "GIFT";
export type BannerTheme = "maroon" | "cream" | "pink" | "blush" | "crimson" | "ink";
export type HomeOptionType =
  | "product"
  | "category"
  | "brand"
  | "seller"
  | "collection"
  | "campaign"
  | "banner"
  | "coupon";

export type DeliveryStatus = "AVAILABLE" | "UNAVAILABLE" | "UNKNOWN";
export type DeliveryReason =
  | "PINCODE_REQUIRED"
  | "TURNED_OFF"
  | "PINCODE_NOT_SERVED"
  | "CLOSED_TODAY"
  | "CUTOFF_PASSED"
  | "NO_CAPACITY";

export interface HomeAdminRef {
  id: Id;
  name: string;
}

export interface HomeRef {
  id: Id;
  name: string;
}

export interface HomeMedia {
  id: Id;
  fileUrl: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
}

export interface HomeActionFilters {
  q?: string;
  categoryId?: Id;
  gender?: Gender[];
  brandId?: Id[];
  size?: string[];
  colour?: string[];
  minPrice?: number;
  maxPrice?: number;
  minDiscount?: number;
  inStock?: boolean;
  listingSellerId?: Id;
  sort?: ProductSort;
}

export interface HomeLink {
  type: HomeActionType;
  targetId: Id | null;
  sectionKey: string | null;
  url: string | null;
  filters: HomeActionFilters | null;
}

export interface HomeActionInput {
  type: HomeActionType;
  targetId?: Id | null;
  sectionKey?: string | null;
  url?: string | null;
  filters?: HomeActionFilters | null;
}

// ── Overview, rules & versions ──────────────────────────────────────────────

export interface HomeVersion {
  id: Id;
  platform: HomePlatform;
  number: number;
  state: HomeVersionState;
  revision: number;
  publishAt: IsoDate | null;
  note: string | null;
  createdBy: HomeAdminRef | null;
  publishedBy: HomeAdminRef | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface HomepageSummary {
  platform: HomePlatform;
  live: HomeVersion | null;
  draft: HomeVersion | null;
  scheduled: HomeVersion | null;
}

export interface HomeRange {
  min: number;
  max: number;
}

export interface HomeSlotRule {
  slot: HomeSlot;
  itemKind: HomeItemKind | string;
  count: HomeRange;
}

export interface HomeSectionTypeRule {
  type: HomeSectionType | string;
  platform: HomePlatform;
  sources: (HomeValidContentSource | string)[];
  itemKind: HomeItemKind | string;
  items: HomeRange;
  slots: HomeSlotRule[];
  children: HomeRange | null;
  themes: string[];
  campaign: boolean;
  maxItemLimit: number | null;
}

export interface HomeItemKindMeta {
  kind: HomeItemKind | string;
  required: string[];
  optional: string[];
}

export interface HomepagesOverviewResponse {
  homepages: HomepageSummary[];
  sectionTypes: HomeSectionTypeRule[];
  itemKinds: HomeItemKindMeta[];
}

// ── Draft structure ─────────────────────────────────────────────────────────

export interface HomeItemBanner {
  id: Id;
  name: string;
  title: string | null;
  isActive: boolean;
  startsAt: IsoDate | null;
  endsAt: IsoDate | null;
  image: HomeMedia;
}

export interface HomeItemProduct {
  id: Id;
  title: string;
  imageUrl: string | null;
  isAvailable: boolean;
}

export interface HomeDraftGroupItem {
  id: Id;
  slot: HomeSlot | null;
  sortOrder: number;
  title: string | null;
  subtitle: string | null;
  icon: string | null;
  theme: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  image: HomeMedia | null;
  banner: HomeItemBanner | null;
  product: HomeItemProduct | null;
  category: HomeRef | null;
  brand: HomeRef | null;
  seller: HomeRef | null;
  collection: HomeRef | null;
  action: HomeLink | null;
}

export interface HomeDraftItem extends HomeDraftGroupItem {
  children: HomeDraftGroupItem[];
}

export interface HomeDraftTab {
  id: Id;
  key: string;
  label: string;
}

export interface HomeDraftSection {
  id: Id;
  key: string;
  type: HomeSectionType | string;
  source: HomeValidContentSource | string;
  fillSource: HomeValidContentSource | string | null;
  title: string | null;
  subtitle: string | null;
  tab: HomeDraftTab | null;
  deliveryType: DeliveryType | null;
  collection: HomeRef | null;
  campaign: HomeRef | null;
  itemLimit: number | null;
  sortOrder: number;
  isVisible: boolean;
  startsAt: IsoDate | null;
  endsAt: IsoDate | null;
  items: HomeDraftItem[];
}

export interface HomeDraft {
  id: Id;
  platform: HomePlatform;
  number: number;
  revision: number;
  updatedAt: IsoDate;
  sections: HomeDraftSection[];
}

// ── Options & shared library ────────────────────────────────────────────────

export interface HomeOption {
  id: Id;
  label: string;
  sublabel: string | null;
  imageUrl: string | null;
}

export interface HomeUsage {
  platform: HomePlatform;
  state: "LIVE" | "SCHEDULED" | "DRAFT";
  sectionKey: string;
  sectionTitle: string | null;
}

export interface HomeBannerRow {
  id: Id;
  platform: HomePlatform;
  name: string;
  tag: string | null;
  offerPrefix: string | null;
  title: string | null;
  highlight: string | null;
  subtitle: string | null;
  ctaLabel: string | null;
  theme: string | null;
  altText: string | null;
  image: HomeMedia;
  mobileImage: HomeMedia | null;
  campaign: HomeRef | null;
  action: HomeLink | null;
  startsAt: IsoDate | null;
  endsAt: IsoDate | null;
  isActive: boolean;
  status: SpanStatus;
  isLive: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface HomeBannerDetail extends HomeBannerRow {
  usedBy: HomeUsage[];
}

export interface CollectionRule {
  genders?: Gender[];
  categoryIds?: Id[];
  brandIds?: Id[];
  minPrice?: number;
  maxPrice?: number;
  minDiscount?: number;
  attributes?: Record<string, string[]>;
}

export interface HomeCollectionRow {
  id: Id;
  title: string;
  slug: string;
  subtitle: string | null;
  type: CollectionType;
  rule: CollectionRule | null;
  sort: ProductSort;
  image: HomeMedia | null;
  productCount: number;
  isActive: boolean;
  isLive: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface HomeCollectionDetail extends HomeCollectionRow {
  products: HomeItemProduct[];
  usedBy: HomeUsage[];
}

export interface HomeCampaignRow {
  id: Id;
  name: string;
  collection: HomeRef;
  startsAt: IsoDate;
  endsAt: IsoDate;
  deliveryTypes: DeliveryType[];
  minDiscountPercent: number | null;
  priority: number;
  isActive: boolean;
  status: SpanStatus;
  isLive: boolean;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface HomeCampaignDetail extends HomeCampaignRow {
  usedBy: HomeUsage[];
}

// ── Tabs & delivery settings ────────────────────────────────────────────────

export interface HomeTabSetting {
  id: Id;
  key: string;
  label: string;
  genders: Gender[];
  categories: HomeRef[];
  isActive: boolean;
  sortOrder: number;
}

export interface HomeDeliverySetting {
  deliveryType: DeliveryType;
  minOrderValue: number | string | null;
  freeDeliveryAbove: number | string | null;
  message: string | null;
  updatedAt: IsoDate | null;
}

// ── Preview & shopper homepage views ────────────────────────────────────────

export interface HomeIssue {
  level: "ERROR" | "WARNING";
  sectionKey: string | null;
  message: string;
}

export interface HomeActionView {
  type: HomeActionType;
  targetId: Id | null;
  slug: string | null;
  title: string | null;
  sectionKey: string | null;
  url: string | null;
  filters: HomeActionFilters | null;
  couponCode: string | null;
}

export interface HomeBannerView {
  id: Id;
  tag: string | null;
  offerPrefix: string | null;
  title: string | null;
  highlight: string | null;
  subtitle: string | null;
  ctaLabel: string | null;
  theme: string | null;
  altText: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  action: HomeActionView | null;
}

export interface HomeTileView {
  id: Id;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  theme: string | null;
  startingPrice: number | null;
  discountPercent: number | null;
  action: HomeActionView | null;
}

export interface HomeBudgetView {
  id: Id;
  label: string;
  subtitle: string | null;
  theme: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  productCount: number;
  action: HomeActionView;
}

export interface HomePromoView {
  id: Id;
  title: string;
  subtitle: string | null;
  action: HomeActionView | null;
}

export interface HomeTrustView {
  id: Id;
  icon: string;
  title: string;
  text: string | null;
}

export interface HomeCouponView {
  id: Id;
  couponId: Id;
  code: string;
  title: string;
  description: string | null;
  discountType: "FIXED" | "PERCENT" | "FREE_SHIPPING" | "BUY_X_GET_Y";
  buyQuantity?: number | null;
  rewardQuantity?: number | null;
  repeatLimit?: number | null;
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  endsAt: IsoDate | null;
  paymentMethods: ("PREPAID" | "COD")[];
  deliveryTypes: DeliveryType[];
  firstOrderOnly: boolean;
  scope: "SELLER" | "PLATFORM";
  seller: { id: Id; name: string } | null;
  needsLogin: boolean;
  action: HomeActionView;
}

export interface HomeGroupView {
  id: Id;
  title: string;
  subtitle: string | null;
  theme: string | null;
  action: HomeActionView | null;
  items: HomeTileView[];
}

export interface HomeSideBannersView {
  topLeft: HomeBannerView | null;
  topRight: HomeBannerView | null;
  bottomLeft: HomeBannerView | null;
  bottomRight: HomeBannerView | null;
}

export interface HomeProductTileView {
  id: Id;
  title: string;
  brand: { id: Id; name: string };
  baseColour: string;
  gender: Gender;
  imageUrl: string | null;
  isAvailable: boolean;
  price: { mrp: number; sellingPrice: number; discountPercent: number } | null;
  inStock: boolean;
  sizes: string[];
}

export interface HomePreviewSection {
  id: Id;
  key: string;
  type: HomeSectionType | string;
  title: string | null;
  subtitle: string | null;
  sortOrder: number;
  seeAll: HomeActionView | null;
  campaign: { id: Id; startsAt: IsoDate; endsAt: IsoDate } | null;
  items?: (
    | HomeBannerView
    | HomeTileView
    | HomeBudgetView
    | HomePromoView
    | HomeTrustView
    | HomeCouponView
    | HomeProductTileView
  )[];
  groups?: HomeGroupView[];
  banner?: HomeBannerView;
  mainSlides?: HomeBannerView[];
  sideBanners?: HomeSideBannersView;
  sideBanner?: HomeBannerView | null;
}

export interface HomeDeliveryView {
  type: DeliveryType;
  status: DeliveryStatus;
  reason: DeliveryReason | null;
  message: string | null;
  promiseBy: IsoDate | null;
  minOrderValue: number | string | null;
  freeDeliveryAbove: number | string | null;
}

export interface HomeTabView {
  key: string;
  label: string;
}

export interface PublicWebHomeResponse {
  platform: HomePlatform;
  version: number;
  serverTime: IsoDate;
  delivery: HomeDeliveryView;
  sections: HomePreviewSection[];
}

export interface PublicAppHomeResponse extends PublicWebHomeResponse {
  selectedTab: string;
  tabs: HomeTabView[];
}

export interface HomePreviewResponse {
  homepage: PublicAppHomeResponse;
  issues: HomeIssue[];
}

// ── Request DTO shapes ──────────────────────────────────────────────────────

export interface UpdateHomeSectionInput {
  revision: number;
  source?: HomeValidContentSource;
  fillSource?: HomeFillSource | null;
  title?: string | null;
  subtitle?: string | null;
  tabId?: Id | null;
  deliveryType?: DeliveryType | null;
  collectionId?: Id | null;
  campaignId?: Id | null;
  itemLimit?: number | null;
  isVisible?: boolean;
  startsAt?: IsoDate | null;
  endsAt?: IsoDate | null;
}

export interface CreateHomeSectionInput extends UpdateHomeSectionInput {
  type: HomeSectionType;
  key?: string;
}

export interface UpdateHomeItemInput {
  revision: number;
  slot?: HomeSlot | null;
  title?: string | null;
  subtitle?: string | null;
  icon?: string | null;
  theme?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  imageId?: Id | null;
  bannerId?: Id | null;
  productId?: Id | null;
  categoryId?: Id | null;
  brandId?: Id | null;
  sellerId?: Id | null;
  collectionId?: Id | null;
  action?: HomeActionInput | null;
}

export interface CreateHomeItemInput extends UpdateHomeItemInput {
  parentId?: Id;
}

export interface CreateBannerInput {
  platform: HomePlatform;
  name: string;
  imageId: Id;
  tag?: string | null;
  offerPrefix?: string | null;
  title?: string | null;
  highlight?: string | null;
  subtitle?: string | null;
  ctaLabel?: string | null;
  theme?: string | null;
  altText?: string | null;
  mobileImageId?: Id | null;
  campaignId?: Id | null;
  action?: HomeActionInput | null;
  startsAt?: IsoDate | null;
  endsAt?: IsoDate | null;
  isActive?: boolean;
}

export type UpdateBannerInput = Partial<Omit<CreateBannerInput, "platform">>;

export interface CreateCollectionInput {
  title: string;
  type: CollectionType;
  slug?: string;
  subtitle?: string | null;
  rule?: CollectionRule | null;
  sort?: ProductSort;
  productIds?: Id[];
  imageId?: Id | null;
  isActive?: boolean;
}

export type UpdateCollectionInput = Partial<CreateCollectionInput>;

export interface CreateCampaignInput {
  name: string;
  collectionId: Id;
  startsAt: IsoDate;
  endsAt: IsoDate;
  deliveryTypes?: DeliveryType[];
  minDiscountPercent?: number | null;
  priority?: number;
  isActive?: boolean;
}

export type UpdateCampaignInput = Partial<CreateCampaignInput>;

export interface SaveTabItemInput {
  key: string;
  label: string;
  genders?: Gender[];
  categoryIds?: Id[];
  isActive?: boolean;
}

export interface SaveDeliverySettingItemInput {
  deliveryType: DeliveryType;
  minOrderValue?: number | null;
  freeDeliveryAbove?: number | null;
  message?: string | null;
}
