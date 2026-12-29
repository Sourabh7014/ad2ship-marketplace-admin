import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { buildAdminNavItems } from "../../../../components/sidebar/admin-nav.config";
import { screenForPath, telemetryHeaders } from "../../../../lib/api-telemetry";
import { getRequiredPermission } from "../../../../lib/admin-permissions";
import client from "../../../../lib/axios";
import { parseAdminApiError } from "../../../../lib/admin-api";
import { bucketLabel, defaults, failureRate, loadTraffic, selectEndpoint } from "../api-monitoring";

const original = client.defaults.adapter;
afterEach(() => {
  client.defaults.adapter = original;
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "document");
});

test("monitoring page and sidebar need settings.manage", () => {
  const url = "/admin/settings/api-monitoring";
  assert.equal(getRequiredPermission(url), "settings.manage");
  function visible(permissions: string[]) {
    return buildAdminNavItems({ permissions }).some(row => row.items?.some(item => item.url === url));
  }
  assert.equal(visible(["checkout.read"]), false);
  assert.equal(visible(["settings.manage"]), true);
  assert.equal(screenForPath(url), "API_MONITORING");
  assert.equal(screenForPath("/admin/payouts/settlements"), "PAYOUTS_SETTLEMENTS");
  assert.equal(screenForPath("/admin/orders/private-id?ref=private"), "ORDER_DETAILS");
  assert.equal(screenForPath("/unknown"), undefined);
  assert.equal(telemetryHeaders("HOMEPAGE_PREVIEW")["X-Client"], "ADMIN");
});

test("endpoint drill-down uses a single admin proxy prefix and keeps exact encoded filters", async () => {
  const start = { ...defaults, page: 3, appVersion: "1.0.0+12", platform: "IOS" };
  const filters = selectEndpoint(start, "GET /user/products/:id");
  assert.equal(filters.groupBy, "SOURCE");
  assert.equal(filters.page, 1);
  let url = "";
  client.defaults.adapter = async config => {
    url = client.getUri(config);
    assert.equal(config.headers.get("X-Client"), "ADMIN");
    assert.equal(config.headers.get("X-Platform"), "WEB");
    return {
      config, status: 200, statusText: "OK", headers: {},
      data: { status: true, data: { rows: [] }, meta: { current_page: 2, total_pages: 4, total_items: 95, per_page: 25 }, link: { next: true, prev: true } },
    };
  };
  const result = await loadTraffic({ ...filters, groupBy: "SCREEN", page: 2 });
  assert.match(url, /^\/api\/api-monitoring\?/);
  assert.match(url, /appVersion=1\.0\.0%2B12/);
  const params = new URL(url, "https://example.test").searchParams;
  assert.equal(params.get("endpoint"), "GET /user/products/:id");
  assert.equal(params.get("platform"), "IOS");
  assert.equal(params.get("groupBy"), "SCREEN");
  assert.equal(params.get("page"), "2");
  assert.equal(result.meta.total_items, 95);
  assert.equal(result.link.next, true);
  assert.equal(selectEndpoint(filters).endpoint, undefined);
});

test("IST labels and rates include the next day at midnight, zero requests and low rates", () => {
  const bucket = "2026-12-27T18:30:00Z";
  assert.equal(bucketLabel(bucket, "DAY"), "00:00");
  assert.equal(bucketLabel(bucket, "WEEK"), "28 Dec");
  const empty = { requests: 0, failed: 0, clientErrors: 0, serverErrors: 0, slow: 0, avgMs: 0, maxMs: 0 };
  assert.equal(failureRate(empty), "0%");
  assert.equal(failureRate({ ...empty, requests: 4000, failed: 1 }), "<0.1%");
  assert.equal(failureRate({ ...empty, requests: 10, failed: 2 }), "20.0%");
});

test("first-party proxy calls preserve auth and explicit screens, external calls are excluded", async () => {
  Object.assign(globalThis, {
    window: { location: new URL("https://admin.example.com/admin/orders") },
    document: { cookie: "admin_token=sample" },
  });
  const seen: Record<string, unknown>[] = [];
  client.defaults.adapter = async config => {
    seen.push(config.headers.toJSON());
    return { config, status: 200, statusText: "OK", headers: {}, data: { status: true } };
  };
  await client.get("/products", { baseURL: "/catalog-api" });
  await client.get("/products", { baseURL: "/catalog-api", headers: { "X-Screen": "CATALOG_PRODUCTS" } });
  await client.get("https://storage.example.com/file");
  assert.equal(seen[0].Authorization, "Bearer sample");
  assert.equal(seen[0]["X-Screen"], "ORDERS");
  assert.equal(seen[1]["X-Screen"], "CATALOG_PRODUCTS");
  assert.equal(seen[2].Authorization, undefined);
  assert.equal(seen[2]["X-Client"], undefined);
});

test("errors preserve header IDs before falling back to the 5xx body", async () => {
  const response = { status: 503, data: { requestId: "body" } };
  const nonJson = parseAdminApiError({ isAxiosError: true, request: {}, response: { status: 503, headers: { "x-request-id": "header" } } });
  assert.equal(nonJson.requestId, "header");
  assert.equal(nonJson.statusCode, 503);
  assert.equal(parseAdminApiError({ isAxiosError: true, response }).requestId, "body");
  assert.equal(parseAdminApiError({ isAxiosError: true, response: { ...response, headers: { "x-request-id": "header" } } }).requestId, "header");
  client.defaults.adapter = async config => ({
    config, status: 200, statusText: "OK", headers: { "x-request-id": "test-id" }, data: { status: false },
  });
  await assert.rejects(loadTraffic(defaults), { requestId: "test-id" });
});
