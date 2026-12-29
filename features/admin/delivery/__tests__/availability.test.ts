import assert from "node:assert/strict";
import { test } from "node:test";
import { getRequiredPermission } from "../../../../lib/admin-permissions";
import client from "../../../../lib/axios";
import { redactForLog } from "../../../../lib/log-redaction";
import type { QuickDropAvailability } from "../../../../types/delivery";
import { quickDropService } from "../api.service";
import { nextStep, parseCheck } from "../availability";

const empty: QuickDropAvailability = {
  pincode: "302003", checkedAt: "2026-12-28T10:00:00.000Z",
  hasCoordinates: false, enabled: true, etaEnabled: true, nearbyOnly: false,
  maxDistanceKm: 20, maxDeliveryMinutes: 180, locationValidSeconds: 60,
  riders: { registered: 0, active: 0, onDuty: 0, fresh: 0 },
  inStockProducts: 4, visibleProducts: 0, issue: "QUICK_BUSY", warehouses: [],
};

test("validates the PIN and accepts only a complete coordinate pair, including zero", () => {
  assert.deepEqual(parseCheck(" 302003 ", "", ""), { pincode: "302003" });
  assert.equal(typeof parseCheck("302003", "", "", true), "string");
  assert.deepEqual(parseCheck("302003", "26.91", "75.79", true), {
    pincode: "302003", latitude: 26.91, longitude: 75.79, includeRoadDistance: true,
  });
  assert.deepEqual(parseCheck("302003", "0", "-180"), { pincode: "302003", latitude: 0, longitude: -180 });
  for (const [pin, lat, lng] of [
    ["000000", "", ""], ["30203", "", ""], ["30x003", "", ""],
    ["302003", "26", ""], ["302003", "", "75"], ["302003", "90.01", "0"],
    ["302003", "0", "181"], ["302003", "NaN", "1"], ["302003", "0", "0x10"],
  ]) assert.equal(typeof parseCheck(pin, lat, lng), "string");
});

test("a PIN preview uses the admin proxy, keeps coordinates out of URLs and hides debug bodies", async (t) => {
  assert.equal(getRequiredPermission("/admin/settings/quick-delivery"), "settings.manage");
  const previous = client.defaults.adapter;
  t.after(() => { client.defaults.adapter = previous; });
  const point = { pincode: "302003", latitude: 26.91, longitude: 75.79 };
  client.defaults.adapter = async (config) => {
    const url = client.getUri(config);
    assert.equal(url, "/api/settings/quick-drop/availability");
    assert.equal(config.method, "post");
    assert.deepEqual(JSON.parse(config.data), point);
    assert.equal(config.headers.get("X-Client"), "ADMIN");
    assert.equal(redactForLog(url, point), "[location check hidden]");
    assert.equal(redactForLog(config.url, empty), "[location check hidden]");
    return { config, status: 200, statusText: "OK", headers: {}, data: { status: true, data: empty } };
  };
  assert.deepEqual((await quickDropService.checkAvailability(point)).data, empty);
});

test("the suggested action distinguishes missing riders, account status, duty, stale GPS and travel time", () => {
  const riders = { ...empty.riders };
  const action = () => nextStep({ ...empty, riders });
  assert.match(action(), /Add a rider/);
  riders.registered++;
  assert.match(action(), /activate/);
  riders.active++;
  assert.match(action(), /on duty/);
  riders.onDuty++;
  assert.match(action(), /60 seconds/);
  riders.fresh++;
  assert.match(action(), /180 minute/);
  assert.match(nextStep({ ...empty, issue: "PINCODE_NOT_SERVED" }), /coverage/);
  assert.match(nextStep({ ...empty, issue: "NO_STOCK" }), /safety stock/);
  assert.equal(nextStep({ ...empty, issue: null }), "");
});
