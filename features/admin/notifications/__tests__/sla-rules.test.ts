import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSlaPatch,
  isSlaFormDirty,
  MAX_LEAD_MINUTES,
  missingDeliveryTypes,
  orderSlaSettings,
  parseLeadMinutes,
  SLA_FIELD_DEADLINE,
  SLA_FIELD_TRIGGER,
  slaFormFromSetting,
} from "../sla-rules";

describe("parseLeadMinutes: whole minutes 1–4320, empty = off", () => {
  it("accepts the boundaries and empty", () => {
    assert.deepEqual(parseLeadMinutes("1"), { ok: true, value: 1 });
    assert.deepEqual(parseLeadMinutes("4320"), { ok: true, value: 4320 });
    assert.deepEqual(parseLeadMinutes(" 60 "), { ok: true, value: 60 });
    assert.deepEqual(parseLeadMinutes(""), { ok: true, value: null });
    assert.deepEqual(parseLeadMinutes("   "), { ok: true, value: null });
    assert.deepEqual(parseLeadMinutes(null), { ok: true, value: null });
    assert.equal(MAX_LEAD_MINUTES, 4320);
  });

  it("refuses zero, out of range, fractions and anything not a whole number", () => {
    assert.deepEqual(parseLeadMinutes("0"), { ok: false, problem: "zero" });
    assert.deepEqual(parseLeadMinutes("000"), { ok: false, problem: "zero" });
    assert.deepEqual(parseLeadMinutes("4321"), { ok: false, problem: "out_of_range" });
    for (const bad of ["1.5", "-5", "1e3", "abc", "10 min", "+5", "0x10"]) {
      assert.deepEqual(parseLeadMinutes(bad), { ok: false, problem: "not_whole" }, bad);
    }
  });
});

describe("buildSlaPatch: only changed fields, null for off", () => {
  const saved = { acceptLeadMinutes: null, packLeadMinutes: 180, dispatchLeadMinutes: 60 };

  it("sends nothing when nothing changed", () => {
    const r = buildSlaPatch(saved, slaFormFromSetting(saved));
    assert.deepEqual(r, { ok: true, patch: {}, changed: [] });
    assert.equal(isSlaFormDirty(saved, slaFormFromSetting(saved)), false);
  });

  it("switches one reminder off with an explicit null and keeps the others out", () => {
    const r = buildSlaPatch(saved, { acceptLeadMinutes: "", packLeadMinutes: "", dispatchLeadMinutes: "60" });
    assert.deepEqual(r, { ok: true, patch: { packLeadMinutes: null }, changed: ["packLeadMinutes"] });
  });

  it("turns a reminder on and changes another", () => {
    const r = buildSlaPatch(saved, { acceptLeadMinutes: "10", packLeadMinutes: "180", dispatchLeadMinutes: "4320" });
    assert.deepEqual(r, {
      ok: true,
      patch: { acceptLeadMinutes: 10, dispatchLeadMinutes: 4320 },
      changed: ["acceptLeadMinutes", "dispatchLeadMinutes"],
    });
  });

  it("an invalid field blocks the whole save and is reported per field", () => {
    const r = buildSlaPatch(saved, { acceptLeadMinutes: "0", packLeadMinutes: "2.5", dispatchLeadMinutes: "5000" });
    assert.deepEqual(r, {
      ok: false,
      errors: { acceptLeadMinutes: "zero", packLeadMinutes: "not_whole", dispatchLeadMinutes: "out_of_range" },
    });
    assert.equal(isSlaFormDirty(saved, { acceptLeadMinutes: "0", packLeadMinutes: "180", dispatchLeadMinutes: "60" }), true);
  });

  it("shows null as empty, never a made-up default", () => {
    assert.deepEqual(slaFormFromSetting({ acceptLeadMinutes: null, packLeadMinutes: null, dispatchLeadMinutes: null }), {
      acceptLeadMinutes: "",
      packLeadMinutes: "",
      dispatchLeadMinutes: "",
    });
  });
});

describe("cards and deadlines", () => {
  it("orders STANDARD then SAME_DAY and names what the API did not return", () => {
    const ordered = orderSlaSettings([{ deliveryType: "SAME_DAY" }, { deliveryType: "EXPRESS" }, { deliveryType: "STANDARD" }]);
    assert.deepEqual(ordered.map((s) => s.deliveryType), ["STANDARD", "SAME_DAY", "EXPRESS"]);
    assert.deepEqual(missingDeliveryTypes([{ deliveryType: "STANDARD" }]), ["SAME_DAY"]);
    assert.deepEqual(missingDeliveryTypes([]), ["STANDARD", "SAME_DAY"]);
  });

  it("accept counts back from acceptBy; packing and dispatch from packBy", () => {
    assert.deepEqual(SLA_FIELD_DEADLINE, {
      acceptLeadMinutes: "acceptBy",
      packLeadMinutes: "packBy",
      dispatchLeadMinutes: "packBy",
    });
    assert.equal(SLA_FIELD_TRIGGER.acceptLeadMinutes, "SELLER_ORDER_ACCEPTANCE_REMINDER");
  });
});
