import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canSignIn, hasUsableMobile, sameMobile, validateAdminEdit, validateNewAdmin } from "../team-rules";

const values = (over: Partial<Record<"name" | "email" | "mobile" | "roleId", string>> = {}) => ({
  name: "Riya Sharma",
  email: "Riya@Example.com",
  mobile: "+91 98765 43210",
  roleId: "role-1",
  ...over,
});

const original = (over: Record<string, unknown> = {}) => ({
  name: "Riya Sharma",
  email: "riya@example.com",
  mobile: "9876543210",
  status: "ACTIVE",
  role: { id: "role-1" },
  ...over,
});

describe("new admin: a valid mobile is required", () => {
  it("normalises the mobile and lower-cases the email", () => {
    assert.deepEqual(validateNewAdmin(values()), {
      ok: true,
      body: { name: "Riya Sharma", email: "riya@example.com", roleId: "role-1", mobile: "9876543210" },
      mobileChanged: true,
    });
  });

  it("refuses a missing or invalid mobile", () => {
    assert.deepEqual(validateNewAdmin(values({ mobile: "" })), { ok: false, errors: { mobile: "mobile_required" } });
    assert.deepEqual(validateNewAdmin(values({ mobile: "12345" })), { ok: false, errors: { mobile: "mobile_invalid" } });
    assert.deepEqual(validateNewAdmin(values({ mobile: "5876543210" })), { ok: false, errors: { mobile: "mobile_invalid" } });
  });

  it("still checks name, email and role", () => {
    const r = validateNewAdmin(values({ name: " ", email: "nope", roleId: "" }));
    assert.deepEqual(r, { ok: false, errors: { name: "name_required", email: "email_invalid", roleId: "role_required" } });
  });
});

describe("edit admin", () => {
  it("cannot remove the mobile of an admin who can sign in", () => {
    assert.deepEqual(validateAdminEdit(values({ mobile: "" }), original()), {
      ok: false,
      errors: { mobile: "mobile_required_for_login" },
    });
  });

  it("may remove it from a switched-off admin (sends null)", () => {
    assert.deepEqual(validateAdminEdit(values({ mobile: "" }), original({ status: "INACTIVE" })), {
      ok: true,
      body: { mobile: null },
      mobileChanged: true,
    });
  });

  it("repairs a legacy admin without a mobile through the same form", () => {
    const r = validateAdminEdit(values({ mobile: "09123456780" }), original({ mobile: null }));
    assert.deepEqual(r, { ok: true, body: { mobile: "9123456780" }, mobileChanged: true });
  });

  it("a legacy admin left without a mobile cannot be saved while active", () => {
    const r = validateAdminEdit(values({ mobile: "", name: "New name" }), original({ mobile: null }));
    assert.deepEqual(r, { ok: false, errors: { mobile: "mobile_required_for_login" } });
  });

  it("the same number in another format is not a change (stays verified)", () => {
    const r = validateAdminEdit(values({ mobile: "+91 98765-43210" }), original());
    assert.deepEqual(r, { ok: true, body: {}, mobileChanged: false });
  });

  it("keeps email, role and permissions unless changed; a self-edit never sends a role", () => {
    const r = validateAdminEdit(values({ email: "riya@example.com", roleId: "role-2" }), original(), { isSelf: true });
    assert.deepEqual(r, { ok: true, body: {}, mobileChanged: false });
    const other = validateAdminEdit(values({ roleId: "role-2" }), original());
    assert.deepEqual(other, { ok: true, body: { roleId: "role-2" }, mobileChanged: false });
    assert.equal("isMobileVerified" in (other.ok ? other.body : {}), false, "never marks a number verified");
  });

  it("helpers", () => {
    assert.equal(canSignIn("ACTIVE"), true);
    assert.equal(canSignIn("inactive"), false);
    assert.equal(hasUsableMobile("+91 98765 43210"), true);
    assert.equal(hasUsableMobile(null), false);
    assert.equal(sameMobile("9876543210", "+919876543210"), true);
    assert.equal(sameMobile(null, ""), true);
  });
});

describe("Team form copy", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const form = readFileSync(path.resolve(here, "../components/admin-form-dialog.tsx"), "utf8");

  it("no stale 'verified at the next login' or email-OTP wording", () => {
    assert.equal(/verified again at the next login/i.test(form), false);
    assert.equal(/OTP sent to this email/i.test(form), false);
    assert.match(form, /validateNewAdmin/);
    assert.match(form, /validateAdminEdit/);
  });
});
