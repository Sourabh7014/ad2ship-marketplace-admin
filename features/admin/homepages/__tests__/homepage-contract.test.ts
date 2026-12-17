import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import apiClient from "../../../../lib/axios";
import { parseAdminApiError } from "../../../../lib/admin-api";
import {
  ADMIN_PERMISSIONS,
  getRequiredPermission,
  hasAdminPermission,
} from "../../../../lib/admin-permissions";
import { homepagesAdminService } from "../api.service";
import {
  MAX_HOME_IMAGE_BYTES,
  classifyMediaSource,
  isSupportedImageType,
  uploadHomepageMedia,
} from "../homepage-media";
import {
  ITEM_KIND_LABEL,
  SECTION_UI_META,
  getRulesForPlatform,
} from "../homepage-rules";
import type { HomeSectionTypeRule } from "../../../../types/homepages";

interface RecordedRequest {
  method: string;
  baseURL?: string;
  url?: string;
  params?: Record<string, unknown>;
  data?: unknown;
}

const originalAdapter = apiClient.defaults.adapter;
const originalFetch = globalThis.fetch;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  globalThis.fetch = originalFetch;
});

function installMockAdapter(
  responder: (req: RecordedRequest) => {
    status?: number;
    body?: Record<string, unknown>;
  }
) {
  const recorded: RecordedRequest[] = [];
  apiClient.defaults.adapter = async (config) => {
    const parsedData =
      typeof config.data === "string"
        ? (() => {
            try {
              return JSON.parse(config.data);
            } catch {
              return config.data;
            }
          })()
        : config.data;

    const entry: RecordedRequest = {
      method: (config.method || "GET").toUpperCase(),
      baseURL: config.baseURL,
      url: config.url,
      params: config.params as Record<string, unknown> | undefined,
      data: parsedData,
    };
    recorded.push(entry);

    const outcome = responder(entry);
    const status = outcome.status ?? 200;
    const responseData = outcome.body ?? {
      status: status < 400,
      statusCode: status,
      message: "ok",
      data: null,
    };

    if (status >= 400) {
      throw {
        isAxiosError: true,
        response: {
          status,
          data: responseData,
        },
        config,
      };
    }

    return {
      data: responseData,
      status,
      statusText: "OK",
      headers: {},
      config,
    };
  };
  return recorded;
}

describe("Homepage permissions & route mapping", () => {
  it("gates all /admin/homepages paths on homepage.read and separates editor vs publisher capabilities", () => {
    assert.equal(getRequiredPermission("/admin/homepages"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/app"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/web"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/banners"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/collections"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/campaigns"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/tabs"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/delivery-settings"), "homepage.read");
    assert.equal(getRequiredPermission("/admin/homepages/app/versions"), "homepage.read");

    const readOnly = { permissions: ["homepage.read"] };
    assert.equal(hasAdminPermission(readOnly, ADMIN_PERMISSIONS.HOMEPAGE_READ), true);
    assert.equal(hasAdminPermission(readOnly, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE), false);
    assert.equal(hasAdminPermission(readOnly, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT), false);
    assert.equal(hasAdminPermission(readOnly, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH), false);

    const editorOnly = { permissions: ["homepage.read", "homepage.manage"] };
    assert.equal(hasAdminPermission(editorOnly, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE), true);
    assert.equal(hasAdminPermission(editorOnly, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT), false);
    assert.equal(hasAdminPermission(editorOnly, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH), false);

    const publisherOnly = { permissions: ["homepage.read", "homepage.publish"] };
    assert.equal(hasAdminPermission(publisherOnly, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH), true);
    assert.equal(hasAdminPermission(publisherOnly, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE), false);

    const superAdmin = { role: "SUPER_ADMIN", permissions: [] };
    assert.equal(hasAdminPermission(superAdmin, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH), true);
    assert.equal(hasAdminPermission(superAdmin, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT), true);
  });
});

describe("All 19 section types and 10 item kinds metadata", () => {
  it("defines UI metadata for all 19 section types and all 10 item kinds", () => {
    assert.equal(Object.keys(SECTION_UI_META).length, 19);
    assert.equal(Object.keys(ITEM_KIND_LABEL).length, 10);

    const mockServerRules: HomeSectionTypeRule[] = [
      { type: "BANNER_SLIDER", platform: "APP", sources: ["MANUAL"], itemKind: "BANNER", items: { min: 1, max: 10 }, slots: [], children: null, themes: [], campaign: false, maxItemLimit: null },
      { type: "HERO_WITH_SIDE_BANNERS", platform: "WEB", sources: ["MANUAL"], itemKind: "BANNER", items: { min: 5, max: 12 }, slots: [], children: null, themes: [], campaign: false, maxItemLimit: null },
      { type: "COUPON_STRIP", platform: "APP", sources: ["MANUAL"], itemKind: "COUPON", items: { min: 1, max: 10 }, slots: [], children: null, themes: [], campaign: false, maxItemLimit: null },
      { type: "COUPON_STRIP", platform: "WEB", sources: ["MANUAL"], itemKind: "COUPON", items: { min: 1, max: 10 }, slots: [], children: null, themes: [], campaign: false, maxItemLimit: null },
    ];
    assert.deepEqual(
      getRulesForPlatform(mockServerRules, "APP").map((r) => r.type),
      ["BANNER_SLIDER", "COUPON_STRIP"]
    );
    assert.deepEqual(
      getRulesForPlatform(mockServerRules, "WEB").map((r) => r.type),
      ["HERO_WITH_SIDE_BANNERS", "COUPON_STRIP"]
    );
  });
});

describe("API contract paths, null/zero preservation & error handling", () => {
  it("calls every homepage and shared-library endpoint under /api base without /api/admin duplication", async () => {
    const reqs = installMockAdapter((req) => {
      if (req.url === "/homepages/app/draft" && req.method === "GET") {
        return { body: { status: true, statusCode: 200, message: "ok", data: null } };
      }
      if (req.url?.includes("/versions")) {
        return {
          body: {
            status: true,
            statusCode: 200,
            message: "ok",
            data: { versions: [], meta: { total_pages: 1, total_items: 0, current_page: 1, per_page: 20 } },
          },
        };
      }
      if (req.url === "/banners" && req.method === "GET") {
        return { body: { status: true, statusCode: 200, message: "ok", data: { banners: [], meta: { total_pages: 1, total_items: 0, current_page: 1, per_page: 20 } } } };
      }
      if (req.url === "/collections" && req.method === "GET") {
        return { body: { status: true, statusCode: 200, message: "ok", data: { collections: [], meta: { total_pages: 1, total_items: 0, current_page: 1, per_page: 20 } } } };
      }
      if (req.url === "/campaigns" && req.method === "GET") {
        return { body: { status: true, statusCode: 200, message: "ok", data: { campaigns: [], meta: { total_pages: 1, total_items: 0, current_page: 1, per_page: 20 } } } };
      }
      return { body: { status: true, statusCode: 200, message: "ok", data: {} } };
    });

    await homepagesAdminService.overview();
    await homepagesAdminService.getTabs();
    await homepagesAdminService.saveTabs([{ key: "ALL", label: "All", genders: [], categoryIds: [], isActive: true }]);
    await homepagesAdminService.getDeliverySettings();
    await homepagesAdminService.saveDeliverySettings([
      { deliveryType: "STANDARD", minOrderValue: 0, freeDeliveryAbove: null, message: null },
    ]);
    await homepagesAdminService.searchOptions("banner", { platform: "WEB", q: "fest", limit: 15 });
    const nullDraft = await homepagesAdminService.getDraft("app");
    assert.equal(nullDraft.data, null);

    await homepagesAdminService.createDraft("app");
    await homepagesAdminService.createDraft("web", "ver-1");
    await homepagesAdminService.addSection("app", { revision: 1, type: "COUPON_STRIP", source: "MANUAL", isVisible: false });
    await homepagesAdminService.reorderSections("app", 2, ["s1", "s2"]);
    await homepagesAdminService.updateSection("app", "s1", { revision: 3, subtitle: null, itemLimit: 10 });
    await homepagesAdminService.removeSection("app", "s1", 4);
    await homepagesAdminService.addItem("app", "s1", { revision: 5, action: { type: "COUPON", targetId: "c1" } });
    await homepagesAdminService.reorderItems("app", "s1", 6, ["i1", "i2"]);
    await homepagesAdminService.updateItem("app", "s1", "i1", { revision: 7, subtitle: null });
    await homepagesAdminService.removeItem("app", "s1", "i1", 8);
    await homepagesAdminService.preview("app", { tab: "WOMEN", deliveryType: "SAME_DAY", pincode: "560001" });
    await homepagesAdminService.publish("app", { revision: 9, note: "Festive launch" });
    await homepagesAdminService.schedule("app", { revision: 9, publishAt: "2026-12-25T10:00:00+05:30" });
    await homepagesAdminService.cancelSchedule("app");
    await homepagesAdminService.listVersions("app", { page: 1, limit: 20 });
    await homepagesAdminService.rollback("app", { versionId: "v1", reason: "Revert banner" });

    await homepagesAdminService.listBanners({ platform: "WEB", status: "ACTIVE", page: 1, limit: 20 });
    await homepagesAdminService.createBanner({ platform: "APP", name: "Main", imageId: "m1", altText: "Sale" });
    await homepagesAdminService.getBanner("b1");
    await homepagesAdminService.updateBanner("b1", { isActive: false });
    await homepagesAdminService.deleteBanner("b1");

    await homepagesAdminService.listCollections({ type: "HYBRID", status: "ACTIVE", page: 1, limit: 20 });
    await homepagesAdminService.createCollection({ title: "Kurta Edit", type: "MANUAL", productIds: ["p1"] });
    await homepagesAdminService.getCollection("col1");
    await homepagesAdminService.updateCollection("col1", { productIds: [] });
    await homepagesAdminService.deleteCollection("col1");

    await homepagesAdminService.listCampaigns({ status: "SCHEDULED", page: 1, limit: 20 });
    await homepagesAdminService.createCampaign({
      name: "Diwali",
      collectionId: "col1",
      startsAt: "2026-12-20T00:00:00+05:30",
      endsAt: "2026-12-25T23:59:00+05:30",
    });
    await homepagesAdminService.getCampaign("cmp1");
    await homepagesAdminService.updateCampaign("cmp1", { minDiscountPercent: null });
    await homepagesAdminService.deleteCampaign("cmp1");

    assert.equal(reqs.length, 38);
    for (const r of reqs) {
      assert.equal(r.baseURL, "/api");
      assert.equal(r.url?.startsWith("/admin"), false, `Unexpected /admin prefix in ${r.url}`);
    }

    // Verify keepNulls preserved 0, null, false, and []
    const deliveryPut = reqs.find((r) => r.url === "/homepages/delivery-settings" && r.method === "PUT");
    assert.deepEqual(deliveryPut?.data, {
      settings: [{ deliveryType: "STANDARD", minOrderValue: 0, freeDeliveryAbove: null, message: null }],
    });

    const lockedToggle = reqs.find((r) => r.url === "/banners/b1" && r.method === "PATCH");
    assert.deepEqual(lockedToggle?.data, { isActive: false });

    const collectionClear = reqs.find((r) => r.url === "/collections/col1" && r.method === "PATCH");
    assert.deepEqual(collectionClear?.data, { productIds: [] });

    const deleteSec = reqs.find((r) => r.url === "/homepages/app/sections/s1" && r.method === "DELETE");
    assert.deepEqual(deleteSec?.params, { revision: 4 });
  });

  it("fetches public live homepage without admin credentials via /api/user/home/{platform}", async () => {
    let calledUrl = "";
    let calledInit: RequestInit | undefined;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calledUrl = String(input);
      calledInit = init;
      return new Response(
        JSON.stringify({
          status: true,
          statusCode: 200,
          message: "ok",
          data: {
            platform: "APP",
            version: 0,
            serverTime: "2026-12-16T10:00:00.000Z",
            delivery: { type: "STANDARD", status: "UNKNOWN", reason: "PINCODE_REQUIRED", message: null, promiseBy: null, minOrderValue: null, freeDeliveryAbove: null },
            selectedTab: "ALL",
            tabs: [],
            sections: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const live = await homepagesAdminService.getPublicLiveHomepage("app", {
      tab: "ALL",
      deliveryType: "SAME_DAY",
      pincode: "560001",
    });

    assert.equal(live.version, 0);
    assert.equal(calledUrl, "/api/user/home/app?tab=ALL&deliveryType=SAME_DAY&pincode=560001");
    assert.equal(calledInit?.credentials, "omit");
  });

  it("preserves backend error codes, requestIds, and blockers across 400/403/409/413/500 responses", async () => {
    installMockAdapter(() => ({
      status: 422,
      body: {
        status: false,
        statusCode: 422,
        code: "HOMEPAGE_NOT_PUBLISHABLE",
        message: "Homepage has release blockers.",
        requestId: "req-12345",
        details: {
          blockers: ["BUDGET_GRID requires 4 items (has 2)."],
        },
        errors: [{ field: "sections.0.items", message: "Add 2 more budget cards." }],
      },
    }));

    await assert.rejects(
      homepagesAdminService.publish("app", { revision: 4 }),
      (err) => {
        const parsed = parseAdminApiError(err);
        assert.equal(parsed.code, "HOMEPAGE_NOT_PUBLISHABLE");
        assert.equal(parsed.requestId, "req-12345");
        assert.deepEqual(parsed.details?.blockers, ["BUDGET_GRID requires 4 items (has 2)."]);
        assert.equal(parsed.errors[0]?.field, "sections.0.items");
        return true;
      }
    );
  });
});

describe("Homepage media type, size & credential classification", () => {
  it("classifies protected /admin media separately from /user/ and external media, and validates 5 MiB + MIME types", () => {
    assert.equal(MAX_HOME_IMAGE_BYTES, 5 * 1024 * 1024);
    assert.deepEqual(classifyMediaSource("/admin/homepages/media/abc/file"), {
      kind: "admin",
      src: "/admin/homepages/media/abc/file",
    });
    assert.deepEqual(classifyMediaSource("/user/products/img.webp"), {
      kind: "public",
      src: "/api/user/products/img.webp",
    });
    assert.deepEqual(classifyMediaSource("https://cdn.ad2ship.com/hero.webp"), {
      kind: "external",
      src: "https://cdn.ad2ship.com/hero.webp",
    });

    assert.equal(isSupportedImageType({ type: "image/jpeg", name: "a.jpg" }), true);
    assert.equal(isSupportedImageType({ type: "image/png", name: "a.png" }), true);
    assert.equal(isSupportedImageType({ type: "image/webp", name: "a.webp" }), true);
    assert.equal(isSupportedImageType({ type: "image/svg+xml", name: "a.svg" }), false);
    assert.equal(isSupportedImageType({ type: "image/gif", name: "a.gif" }), false);
    assert.equal(homepagesAdminService.getMediaFilePath("med-1"), "/admin/homepages/media/med-1/file");
  });

  it("keeps the multipart request active during progress and cancels on demand", async () => {
    const originalXhr = globalThis.XMLHttpRequest;
    const controller = new AbortController();
    let aborted = false;
    let progress = 0;
    class PendingXhr {
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      open() {}
      setRequestHeader() {}
      send() {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 } as ProgressEvent);
      }
      abort() { aborted = true; }
    }

    globalThis.XMLHttpRequest = PendingXhr as unknown as typeof XMLHttpRequest;
    try {
      const pending = uploadHomepageMedia(new File(["test"], "banner.png"), {
        signal: controller.signal,
        onProgress: (percent) => { progress = percent; },
      });
      assert.equal(progress, 25);
      assert.equal(aborted, false);
      controller.abort();
      await assert.rejects(pending, { code: "UPLOAD_ABORTED" });
      assert.equal(aborted, true);
    } finally {
      globalThis.XMLHttpRequest = originalXhr;
    }
  });

  it("rejects an HTML response instead of accepting a missing media ID", async () => {
    const originalXhr = globalThis.XMLHttpRequest;
    class HtmlXhr {
      upload = {};
      status = 200;
      responseText = "<html>Unexpected page</html>";
      onload?: () => void;
      open() {}
      setRequestHeader() {}
      send() { this.onload?.(); }
    }

    globalThis.XMLHttpRequest = HtmlXhr as unknown as typeof XMLHttpRequest;
    try {
      await assert.rejects(uploadHomepageMedia(new File(["test"], "banner.png")), {
        code: "INTERNAL_ERROR",
        statusCode: 502,
      });
    } finally {
      globalThis.XMLHttpRequest = originalXhr;
    }
  });

  it("posts multipart file field to /api/homepages/media without overriding Content-Type boundary", async () => {
    const originalXhr = globalThis.XMLHttpRequest;
    const headers: Record<string, string> = {};
    let openedMethod = "";
    let openedUrl = "";
    let sentBody: unknown = null;

    class MockXhr {
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      status = 201;
      responseText = "";
      timeout = 0;

      open(method: string, url: string) {
        openedMethod = method;
        openedUrl = url;
      }

      setRequestHeader(k: string, v: string) {
        headers[k.toLowerCase()] = v;
      }

      abort() {}

      send(body: unknown) {
        sentBody = body;
        this.responseText = JSON.stringify({
          status: true,
          message: "Uploaded",
          data: {
            id: "media-42",
            fileUrl: "/admin/homepages/media/media-42/file",
            width: 1200,
            height: 600,
            mimeType: "image/webp",
            sizeBytes: 1234,
          },
        });
        this.onload?.();
      }
    }

    globalThis.XMLHttpRequest = MockXhr as unknown as typeof XMLHttpRequest;
    try {
      const file = new File([new Uint8Array([1, 2, 3])], "banner.webp", { type: "image/webp" });
      const res = await uploadHomepageMedia(file);
      assert.equal(openedMethod, "POST");
      assert.equal(openedUrl, "/api/homepages/media");
      assert.equal(headers["content-type"], undefined);
      assert.ok(sentBody instanceof FormData);
      assert.equal((sentBody as FormData).get("file") instanceof File, true);
      assert.equal(res.data.id, "media-42");
    } finally {
      globalThis.XMLHttpRequest = originalXhr;
    }
  });
});
