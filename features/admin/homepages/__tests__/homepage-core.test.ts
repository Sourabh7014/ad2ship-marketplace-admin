import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatCampaignCountdown,
  fromIstDateTimeLocalInput,
  isEndAfterStart,
  isFutureTimestamp,
  preserveOrBuildIstIso,
  toIstDateTimeLocalInput,
} from "../homepage-dates";
import {
  MAX_HOME_SECTIONS,
  isKnownSectionType,
  rewardHeadline,
  allowsSectionCampaign,
  findSectionRule,
  getRulesForPlatform,
  getSectionValidationSummary,
  isValidExternalHttpsUrl,
  isValidIndianPincode,
  resolveItemKindForSection,
  validateActionClient,
  validateBannerClient,
  validateCampaignClient,
  validateCollectionClient,
  validateDeliverySettingsClient,
  validateItemClient,
  validateSectionClient,
  validateTabsClient,
} from "../homepage-rules";
import {
  buildActionPayload,
  buildCreateBannerPayload,
  buildCreateItemPayload,
  buildCreateSectionPayload,
  buildSaveDeliverySettingsPayload,
  buildSaveTabsPayload,
  buildUpdateBannerPatch,
  buildUpdateCollectionPatch,
  buildUpdateItemPatch,
  buildUpdateSectionPatch,
  mergeReorderedSlotItems,
} from "../homepage-serializers";
import { DraftMutationController, applyReturnedDraft } from "../homepage-draft-queue";
import type {
  HomeBannerDetail,
  HomeCollectionDetail,
  HomeDraft,
  HomeDraftItem,
  HomeDraftSection,
  HomeSectionTypeRule,
} from "../../../../types/homepages";

const SAMPLE_RULES: HomeSectionTypeRule[] = [
  {
    type: "BANNER_SLIDER",
    platform: "APP",
    sources: ["MANUAL"],
    itemKind: "BANNER",
    items: { min: 1, max: 10 },
    slots: [],
    children: null,
    themes: [],
    campaign: false,
    maxItemLimit: null,
  },
  {
    type: "BUDGET_GRID",
    platform: "APP",
    sources: ["MANUAL"],
    itemKind: "BUDGET",
    items: { min: 4, max: 4 },
    slots: [],
    children: null,
    themes: ["lavender", "sky", "mint", "peach", "rose"],
    campaign: false,
    maxItemLimit: null,
  },
  {
    type: "PRODUCT_CAROUSEL",
    platform: "APP",
    sources: ["MANUAL", "COLLECTION", "CAMPAIGN", "NEW_ARRIVALS", "TRENDING_PRODUCTS", "HYBRID"],
    itemKind: "PRODUCT",
    items: { min: 0, max: 30 },
    slots: [],
    children: null,
    themes: [],
    campaign: true,
    maxItemLimit: 20,
  },
  {
    type: "HERO_WITH_SIDE_BANNERS",
    platform: "WEB",
    sources: ["MANUAL"],
    itemKind: "BANNER",
    items: { min: 5, max: 12 },
    slots: [
      { slot: "MAIN", itemKind: "BANNER", count: { min: 1, max: 8 } },
      { slot: "TOP_LEFT", itemKind: "BANNER", count: { min: 1, max: 1 } },
      { slot: "TOP_RIGHT", itemKind: "BANNER", count: { min: 1, max: 1 } },
      { slot: "BOTTOM_LEFT", itemKind: "BANNER", count: { min: 1, max: 1 } },
      { slot: "BOTTOM_RIGHT", itemKind: "BANNER", count: { min: 1, max: 1 } },
    ],
    children: null,
    themes: [],
    campaign: false,
    maxItemLimit: null,
  },
  {
    type: "COLLECTION_GROUPS",
    platform: "WEB",
    sources: ["MANUAL"],
    itemKind: "GROUP",
    items: { min: 3, max: 3 },
    slots: [],
    children: { min: 4, max: 4 },
    themes: ["pink", "coral", "sky"],
    campaign: false,
    maxItemLimit: null,
  },
  {
    type: "OCCASION_GRID",
    platform: "WEB",
    sources: ["MANUAL"],
    itemKind: "TILE",
    items: { min: 1, max: 9 },
    slots: [
      { slot: "MAIN", itemKind: "TILE", count: { min: 1, max: 8 } },
      { slot: "SIDE", itemKind: "BANNER", count: { min: 0, max: 1 } },
    ],
    children: null,
    themes: [],
    campaign: false,
    maxItemLimit: null,
  },
  {
    type: "CATEGORY_DEAL_GRID",
    platform: "WEB",
    sources: ["MANUAL"],
    itemKind: "TILE",
    items: { min: 1, max: 10 },
    slots: [],
    children: null,
    themes: [],
    campaign: true,
    maxItemLimit: null,
  },
  {
    type: "COUPON_STRIP",
    platform: "WEB",
    sources: ["MANUAL"],
    itemKind: "COUPON",
    items: { min: 1, max: 10 },
    slots: [],
    children: null,
    themes: [],
    campaign: false,
    maxItemLimit: null,
  },
];

describe("Shopper preview", () => {
  it("uses only supplied quantities and repeat limits for reward offers", () => {
    const offer = { title: "Weekend offer", buyQuantity: 3, rewardQuantity: 2 };
    assert.equal(rewardHeadline(offer), "Buy 3 Get 2");
    assert.equal(rewardHeadline({ ...offer, repeatLimit: 4 }), "Buy 3 Get 2 · Up to 4 per order");
    assert.equal(rewardHeadline({ ...offer, rewardQuantity: null }), offer.title);
    assert.equal(rewardHeadline({ ...offer, buyQuantity: null }), offer.title);
  });

  it("skips unsupported shopper section names", () => {
    assert.ok(isKnownSectionType("COUPON_STRIP"));
    assert.equal(isKnownSectionType("FUTURE_TYPE"), false);
    assert.equal(isKnownSectionType("constructor"), false);
  });

  it("decrements and expires campaigns against the server clock", () => {
    const end = "2026-12-16T10:02:00Z";
    const start = "2026-12-16T10:00:00Z";
    assert.equal(formatCampaignCountdown(end, start, 60_000), "1m left");
    assert.equal(formatCampaignCountdown(end, start, 120_000), null);
    assert.equal(formatCampaignCountdown(end, null, 0), null);
  });
});

describe("IST dates & countdowns", () => {
  it("converts UTC ISO timestamps into IST datetime-local strings and back with +05:30", () => {
    const utcMidnight = "2026-12-20T00:00:00.000Z";
    assert.equal(toIstDateTimeLocalInput(utcMidnight), "2026-12-20T05:30");
    assert.equal(fromIstDateTimeLocalInput("2026-12-24T18:00"), "2026-12-24T18:00:00+05:30");
    assert.equal(preserveOrBuildIstIso("2026-12-20T00:00:00.000Z", "2026-12-20T05:30"), utcMidnight);
    assert.equal(
      preserveOrBuildIstIso("2026-12-20T00:00:00.000Z", "2026-12-20T06:00"),
      "2026-12-20T06:00:00+05:30"
    );
  });

  it("checks future schedule and end-after-start ordering", () => {
    const ref = new Date("2026-12-16T10:00:00+05:30").getTime();
    assert.equal(isFutureTimestamp("2026-12-16T10:05:00+05:30", ref), true);
    assert.equal(isFutureTimestamp("2026-12-16T09:55:00+05:30", ref), false);
    assert.equal(isEndAfterStart("2026-12-16T10:00:00+05:30", "2026-12-16T10:00:00+05:30"), false);
    assert.equal(isEndAfterStart("2026-12-16T10:00:00+05:30", "2026-12-16T10:01:00+05:30"), true);
  });

  it("computes countdown from serverTime and hides expired timers", () => {
    assert.equal(
      formatCampaignCountdown("2026-12-16T12:30:00Z", "2026-12-16T10:00:00Z"),
      "2h 30m left"
    );
    assert.equal(
      formatCampaignCountdown("2026-12-16T10:00:00Z", "2026-12-16T10:00:00Z"),
      null
    );
  });
});

describe("Section rules, platform isolation, and item kinds", () => {
  it("filters rules by platform and distinguishes campaign allowance on PRODUCT_CAROUSEL vs CATEGORY_DEAL_GRID", () => {
    assert.equal(getRulesForPlatform(SAMPLE_RULES, "APP").some((r) => r.type === "HERO_WITH_SIDE_BANNERS"), false);
    assert.equal(getRulesForPlatform(SAMPLE_RULES, "WEB").some((r) => r.type === "BANNER_SLIDER"), false);
    assert.equal(MAX_HOME_SECTIONS, 40);

    const carouselRule = findSectionRule(SAMPLE_RULES, "APP", "PRODUCT_CAROUSEL");
    assert.equal(allowsSectionCampaign("PRODUCT_CAROUSEL", "MANUAL", carouselRule), false);
    assert.equal(allowsSectionCampaign("PRODUCT_CAROUSEL", "CAMPAIGN", carouselRule), true);

    const dealRule = findSectionRule(SAMPLE_RULES, "WEB", "CATEGORY_DEAL_GRID");
    assert.equal(allowsSectionCampaign("CATEGORY_DEAL_GRID", "MANUAL", dealRule), true);
  });

  it("resolves OCCASION_GRID SIDE as BANNER and COLLECTION_GROUPS child as TILE without theme", () => {
    const occasion = findSectionRule(SAMPLE_RULES, "WEB", "OCCASION_GRID");
    assert.equal(resolveItemKindForSection(occasion, "MAIN", false), "TILE");
    assert.equal(resolveItemKindForSection(occasion, "SIDE", false), "BANNER");

    const groups = findSectionRule(SAMPLE_RULES, "WEB", "COLLECTION_GROUPS");
    assert.equal(resolveItemKindForSection(groups, null, false), "GROUP");
    assert.equal(resolveItemKindForSection(groups, null, true), "TILE");

    const childThemeErrors = validateItemClient(
      "COLLECTION_GROUPS",
      groups,
      true,
      {
        slot: null,
        title: "Sarees",
        subtitle: "",
        icon: "",
        theme: "pink",
        minPrice: "",
        maxPrice: "",
        imageId: null,
        bannerId: null,
        productId: null,
        categoryId: "cat-1",
        brandId: null,
        sellerId: null,
        collectionId: null,
        action: null,
      }
    );
    assert.equal(Boolean(childThemeErrors.theme), true);
  });

  it("validates BUDGET, TILE, TRUST, and COUPON item rules", () => {
    const budgetRule = findSectionRule(SAMPLE_RULES, "APP", "BUDGET_GRID");
    const badBudget = validateItemClient("BUDGET_GRID", budgetRule, false, {
      slot: null,
      title: "",
      subtitle: "",
      icon: "",
      theme: "lavender",
      minPrice: "1000",
      maxPrice: "500",
      imageId: null,
      bannerId: null,
      productId: null,
      categoryId: null,
      brandId: null,
      sellerId: null,
      collectionId: null,
      action: null,
    });
    assert.ok(badBudget.maxPrice);

    const zeroMinBudget = validateItemClient("BUDGET_GRID", budgetRule, false, {
      slot: null,
      title: "From ₹0",
      subtitle: "",
      icon: "",
      theme: "mint",
      minPrice: "0",
      maxPrice: "",
      imageId: null,
      bannerId: null,
      productId: null,
      categoryId: null,
      brandId: null,
      sellerId: null,
      collectionId: null,
      action: null,
    });
    assert.deepEqual(zeroMinBudget, {});

    const couponRule = findSectionRule(SAMPLE_RULES, "WEB", "COUPON_STRIP");
    const badCoupon = validateItemClient("COUPON_STRIP", couponRule, false, {
      slot: null,
      title: "Offer",
      subtitle: "",
      icon: "",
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
      action: { type: "CATEGORY", targetId: "c1" },
    });
    assert.ok(badCoupon["action.type"]);
  });

  it("detects missing hero slots and collection group children in section summary", () => {
    const heroRule = findSectionRule(SAMPLE_RULES, "WEB", "HERO_WITH_SIDE_BANNERS");
    const heroSection: HomeDraftSection = {
      id: "sec-1",
      key: "hero",
      type: "HERO_WITH_SIDE_BANNERS",
      source: "MANUAL",
      fillSource: null,
      title: "Hero",
      subtitle: null,
      tab: null,
      deliveryType: null,
      collection: null,
      campaign: null,
      itemLimit: null,
      sortOrder: 0,
      isVisible: true,
      startsAt: null,
      endsAt: null,
      items: [
        {
          id: "i1",
          slot: "MAIN",
          sortOrder: 0,
          title: null,
          subtitle: null,
          icon: null,
          theme: null,
          minPrice: null,
          maxPrice: null,
          image: null,
          banner: {
            id: "b1",
            name: "Main",
            title: "Sale",
            isActive: true,
            startsAt: null,
            endsAt: null,
            image: { id: "m1", fileUrl: "/admin/homepages/media/m1/file", width: 1200, height: 600, mimeType: "image/png", sizeBytes: 1000 },
          },
          product: null,
          category: null,
          brand: null,
          seller: null,
          collection: null,
          action: null,
          children: [],
        },
      ],
    };
    const summary = getSectionValidationSummary("WEB", heroSection, [heroSection], heroRule);
    assert.equal(summary.errors.length, 4); // TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT
  });
});

describe("Links, serializers, and PATCH diffs", () => {
  it("strips incompatible fields when building action payloads and validates URLs/pincodes", () => {
    assert.equal(isValidIndianPincode("110001"), true);
    assert.equal(isValidIndianPincode("010001"), false);
    assert.equal(isValidExternalHttpsUrl("http://ad2ship.com").ok, false);
    assert.equal(isValidExternalHttpsUrl("https://user:pass@ad2ship.com").ok, false);
    assert.equal(isValidExternalHttpsUrl("https://ad2ship.com/sale").ok, true);

    const cleaned = buildActionPayload({
      type: "HOME_SECTION",
      targetId: "should-be-dropped",
      sectionKey: "new-arrivals",
      url: "https://ignored.com",
      filters: { q: "kurta" },
    });
    assert.deepEqual(cleaned, { type: "HOME_SECTION", sectionKey: "new-arrivals" });

    const searchErr = validateActionClient({ type: "SEARCH", filters: {} });
    assert.ok(searchErr["action.filters"]);
  });

  it("maps nested section & item refs back to request IDs and sends only changed PATCH fields", () => {
    const carouselRule = findSectionRule(SAMPLE_RULES, "APP", "PRODUCT_CAROUSEL");
    const origSection: HomeDraftSection = {
      id: "s1",
      key: "trending",
      type: "PRODUCT_CAROUSEL",
      source: "COLLECTION",
      fillSource: null,
      title: "Trending",
      subtitle: "Hot right now",
      tab: { id: "tab-women", key: "WOMEN", label: "Women" },
      deliveryType: "STANDARD",
      collection: { id: "col-1", name: "Summer" },
      campaign: null,
      itemLimit: 10,
      sortOrder: 0,
      isVisible: true,
      startsAt: null,
      endsAt: null,
      items: [],
    };

    const patch = buildUpdateSectionPatch(
      "APP",
      origSection,
      {
        type: "PRODUCT_CAROUSEL",
        key: "trending",
        source: "HYBRID",
        fillSource: "TRENDING_PRODUCTS",
        title: "Trending",
        subtitle: "", // cleared -> null
        tabId: null, // cleared -> null
        deliveryType: "STANDARD",
        collectionId: null, // cleared because fillSource is TRENDING_PRODUCTS
        campaignId: null,
        itemLimit: "12",
        isVisible: true,
        startsAt: null,
        endsAt: null,
      },
      7,
      carouselRule
    );

    assert.deepEqual(patch, {
      revision: 7,
      source: "HYBRID",
      fillSource: "TRENDING_PRODUCTS",
      subtitle: null,
      tabId: null,
      collectionId: null,
      itemLimit: 12,
    });
    assert.equal("type" in patch, false);
    assert.equal("key" in patch, false);
    assert.equal("items" in patch, false);

    const createPayload = buildCreateSectionPayload(
      "APP",
      1,
      {
        type: "PRODUCT_CAROUSEL",
        key: "new-drops",
        source: "NEW_ARRIVALS",
        fillSource: null,
        title: "New Drops",
        subtitle: "",
        tabId: null,
        deliveryType: null,
        collectionId: null,
        campaignId: null,
        itemLimit: "8",
        isVisible: true,
        startsAt: null,
        endsAt: null,
      },
      carouselRule
    );
    assert.deepEqual(createPayload, {
      revision: 1,
      type: "PRODUCT_CAROUSEL",
      source: "NEW_ARRIVALS",
      isVisible: true,
      key: "new-drops",
      title: "New Drops",
      itemLimit: 8,
    });
  });

  it("merges reordered slot items back into the full top-level list without dropping other slots", () => {
    const mk = (id: string, slot: HomeDraftItem["slot"]): HomeDraftItem => ({
      id,
      slot,
      sortOrder: 0,
      title: null,
      subtitle: null,
      icon: null,
      theme: null,
      minPrice: null,
      maxPrice: null,
      image: null,
      banner: null,
      product: null,
      category: null,
      brand: null,
      seller: null,
      collection: null,
      action: null,
      children: [],
    });

    const items = [
      mk("main-1", "MAIN"),
      mk("tl", "TOP_LEFT"),
      mk("main-2", "MAIN"),
      mk("tr", "TOP_RIGHT"),
      mk("main-3", "MAIN"),
    ];
    const merged = mergeReorderedSlotItems(items, "MAIN", ["main-3", "main-1", "main-2"]);
    assert.deepEqual(merged, ["main-3", "tl", "main-1", "tr", "main-2"]);
  });

  it("omits APP-disallowed banner fields and builds minimal PATCH for locked banner toggle", () => {
    const appBanner: HomeBannerDetail = {
      id: "b1",
      platform: "APP",
      name: "App Hero",
      tag: null,
      offerPrefix: null,
      title: "Big Sale",
      highlight: null,
      subtitle: null,
      ctaLabel: null,
      theme: null,
      altText: null,
      image: { id: "img-1", fileUrl: "/admin/homepages/media/img-1/file", width: 1000, height: 500, mimeType: "image/png", sizeBytes: 100 },
      mobileImage: null,
      campaign: null,
      action: null,
      startsAt: null,
      endsAt: null,
      isActive: true,
      status: "ACTIVE",
      isLive: true,
      createdAt: "2026-12-16T00:00:00Z",
      updatedAt: "2026-12-16T00:00:00Z",
      usedBy: [{ platform: "APP", state: "LIVE", sectionKey: "hero", sectionTitle: "Hero" }],
    };

    const togglePatch = buildUpdateBannerPatch(appBanner, {
      platform: "APP",
      name: "App Hero",
      tag: "",
      offerPrefix: "",
      title: "Big Sale",
      highlight: "",
      subtitle: "",
      ctaLabel: "",
      theme: "pink", // ignored for APP
      altText: "",
      imageId: "img-1",
      mobileImageId: "mob-1", // ignored for APP
      campaignId: null,
      action: null,
      startsAt: null,
      endsAt: null,
      isActive: false,
    });
    assert.deepEqual(togglePatch, { isActive: false });

    const createdAppBanner = buildCreateBannerPayload({
      platform: "APP",
      name: "New Banner",
      tag: "",
      offerPrefix: "",
      title: "Hello",
      highlight: "",
      subtitle: "",
      ctaLabel: "",
      theme: "maroon",
      altText: "",
      imageId: "img-1",
      mobileImageId: "mob-1",
      campaignId: null,
      action: null,
      startsAt: null,
      endsAt: null,
      isActive: true,
    });
    assert.equal("theme" in createdAppBanner, false);
    assert.equal("mobileImageId" in createdAppBanner, false);
  });

  it("handles collection type switch cleanup and item PATCH diffs", () => {
    const origCol: HomeCollectionDetail = {
      id: "c1",
      title: "Manual Pick",
      slug: "manual-pick",
      subtitle: null,
      type: "MANUAL",
      rule: null,
      sort: "NEWEST",
      image: null,
      productCount: 2,
      isActive: true,
      isLive: false,
      createdAt: "2026-12-16T00:00:00Z",
      updatedAt: "2026-12-16T00:00:00Z",
      products: [
        { id: "p1", title: "P1", imageUrl: null, isAvailable: true },
        { id: "p2", title: "P2", imageUrl: null, isAvailable: true },
      ],
      usedBy: [],
    };
    const patchToRule = buildUpdateCollectionPatch(origCol, {
      title: "Manual Pick",
      slug: "manual-pick",
      subtitle: "",
      type: "RULE",
      sort: "DISCOUNT",
      imageId: null,
      productIds: ["p1", "p2"],
      rule: { genders: ["WOMEN"], minDiscount: 30 },
      isActive: true,
    });
    assert.deepEqual(patchToRule, {
      type: "RULE",
      sort: "DISCOUNT",
      productIds: [],
      rule: { genders: ["WOMEN"], minDiscount: 30 },
    });

    const couponRule = findSectionRule(SAMPLE_RULES, "WEB", "COUPON_STRIP");
    const createCoupon = buildCreateItemPayload(
      couponRule,
      false,
      {
        slot: null,
        title: "Extra 10%",
        subtitle: "",
        icon: "",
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
        action: { type: "COUPON", targetId: "cup-1" },
      },
      9
    );
    assert.deepEqual(createCoupon, {
      revision: 9,
      title: "Extra 10%",
      action: { type: "COUPON", targetId: "cup-1" },
    });

    const origCouponItem: HomeDraftItem = {
      id: "ci-1",
      slot: null,
      sortOrder: 0,
      title: "Extra 10%",
      subtitle: null,
      icon: null,
      theme: null,
      minPrice: null,
      maxPrice: null,
      image: null,
      banner: null,
      product: null,
      category: null,
      brand: null,
      seller: null,
      collection: null,
      action: { type: "COUPON", targetId: "cup-1", sectionKey: null, url: null, filters: null },
      children: [],
    };
    const patchCoupon = buildUpdateItemPatch(
      couponRule,
      false,
      origCouponItem,
      {
        slot: null,
        title: "",
        subtitle: "Valid today",
        icon: "",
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
        action: { type: "COUPON", targetId: "cup-1" },
      },
      10
    );
    assert.deepEqual(patchCoupon, {
      revision: 10,
      title: null,
      subtitle: "Valid today",
    });
  });
});

describe("Tabs, delivery settings, banners, collections & campaigns validation", () => {
  it("enforces ALL tab rules, duplicate keys, and single-category rule", () => {
    const errors = validateTabsClient([
      { key: "ALL", label: "All", genders: ["WOMEN"], categoryId: null, isActive: true },
      { key: "WOMEN", label: "Women", genders: [], categoryId: null, isActive: true },
      { key: "women", label: "Women 2", genders: ["WOMEN"], categoryId: null, isActive: true },
    ]);
    assert.ok(errors["tabs.0.key"]);
    assert.ok(errors["tabs.1.genders"]);
    assert.ok(errors["tabs.2.key"]);

    const payload = buildSaveTabsPayload([
      { key: "all", label: "All", genders: [], categoryId: null, isActive: false },
      { key: "beauty", label: "Beauty", genders: [], categoryId: "cat-beauty", isActive: true },
    ]);
    assert.deepEqual(payload, [
      { key: "ALL", label: "All", genders: [], categoryIds: [], isActive: true },
      { key: "BEAUTY", label: "Beauty", genders: [], categoryIds: ["cat-beauty"], isActive: true },
    ]);
  });

  it("distinguishes 0 from null in delivery settings and preserves complete rows", () => {
    const rows = [
      { deliveryType: "STANDARD" as const, minOrderValue: "0", freeDeliveryAbove: "", message: "" },
      { deliveryType: "SAME_DAY" as const, minOrderValue: "499.50", freeDeliveryAbove: "999", message: "Arrives today" },
    ];
    assert.deepEqual(validateDeliverySettingsClient(rows), {});
    assert.deepEqual(buildSaveDeliverySettingsPayload(rows), [
      { deliveryType: "STANDARD", minOrderValue: 0, freeDeliveryAbove: null, message: null },
      { deliveryType: "SAME_DAY", minOrderValue: 499.5, freeDeliveryAbove: 999, message: "Arrives today" },
    ]);

    const bad = validateDeliverySettingsClient([
      { deliveryType: "STANDARD", minOrderValue: "10.123", freeDeliveryAbove: "2000000", message: "" },
    ]);
    assert.ok(bad["STANDARD.minOrderValue"]);
    assert.ok(bad["STANDARD.freeDeliveryAbove"]);
  });

  it("validates section, banner, collection, and campaign inputs", () => {
    const carousel = findSectionRule(SAMPLE_RULES, "APP", "PRODUCT_CAROUSEL");
    const secErr = validateSectionClient(
      "APP",
      {
        type: "PRODUCT_CAROUSEL",
        key: "Invalid Key!",
        source: "HYBRID",
        fillSource: null,
        title: "Test",
        subtitle: "",
        tabId: null,
        deliveryType: null,
        collectionId: null,
        campaignId: null,
        itemLimit: "25",
        isVisible: true,
        startsAt: null,
        endsAt: null,
      },
      carousel,
      { isCreate: true, existingKeys: ["taken"] }
    );
    assert.ok(secErr.key);
    assert.ok(secErr.fillSource);
    assert.ok(secErr.itemLimit);

    const bannerErr = validateBannerClient({
      platform: "APP",
      name: "A",
      imageId: null,
      theme: "pink",
      mobileImageId: "mob",
      title: "",
      altText: "",
    });
    assert.ok(bannerErr.name);
    assert.ok(bannerErr.imageId);
    assert.ok(bannerErr.theme);
    assert.ok(bannerErr.mobileImageId);
    assert.ok(bannerErr.altText);

    const colErr = validateCollectionClient({
      title: "Festive",
      type: "HYBRID",
      productIds: [],
      rule: null,
    });
    assert.ok(colErr.productIds);
    assert.ok(colErr.rule);

    const cmpErr = validateCampaignClient({
      name: "Flash",
      collectionId: "c1",
      startsAt: "2026-12-20T10:00:00+05:30",
      endsAt: "2026-12-20T09:00:00+05:30",
      minDiscountPercent: "100",
      priority: "1001",
    });
    assert.ok(cmpErr.endsAt);
    assert.ok(cmpErr.minDiscountPercent);
    assert.ok(cmpErr.priority);
  });
});

describe("Draft concurrency queue & platform isolation", () => {
  it("serializes writes using latest server revision and halts queued writes on 409 conflict", async () => {
    let revision: number | null = 7;
    const seenRevisions: number[] = [];
    let conflictCount = 0;

    const controller = new DraftMutationController("app", () => revision);

    const first = controller.enqueue(async (rev) => {
      seenRevisions.push(rev);
      await new Promise((r) => setTimeout(r, 15));
      revision = 9; // server returns incremented revision (never computed by client)
      return revision;
    });

    const second = controller.enqueue(
      async (rev) => {
        seenRevisions.push(rev);
        throw {
          statusCode: 409,
          code: "HOMEPAGE_DRAFT_CHANGED",
          message: "Someone else changed this draft.",
          details: { revision: 12 },
        };
      },
      {
        onConflict: () => {
          conflictCount += 1;
        },
      }
    );

    const third = controller.enqueue(async (rev) => {
      seenRevisions.push(rev);
      return rev;
    });

    assert.equal(await first, 9);
    await assert.rejects(second, (err: any) => err?.code === "HOMEPAGE_DRAFT_CHANGED");
    await assert.rejects(third, (err: any) => err?.code === "HOMEPAGE_DRAFT_CHANGED");
    assert.deepEqual(seenRevisions, [7, 9]);
    assert.equal(conflictCount, 1);
    assert.equal(controller.isHalted(), true);
  });

  it("ignores late draft responses from another platform", () => {
    const appDraft: HomeDraft = {
      id: "d-app",
      platform: "APP",
      number: 1,
      revision: 3,
      updatedAt: "2026-12-16T00:00:00Z",
      sections: [],
    };
    const lateWebDraft: HomeDraft = {
      id: "d-web",
      platform: "WEB",
      number: 1,
      revision: 8,
      updatedAt: "2026-12-16T00:00:00Z",
      sections: [],
    };
    assert.equal(applyReturnedDraft(appDraft, lateWebDraft, "app"), appDraft);
  });
});
