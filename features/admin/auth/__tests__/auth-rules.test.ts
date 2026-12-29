import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkOtpSent,
  classifyAuthError,
  DEFAULT_OTP_TTL_SECONDS,
  formatCountdown,
  isCompleteOtp,
  maskIndianMobile,
  parseLoginMobile,
  pendingLoginAfterSend,
  readPendingLogin,
  redactForLog,
  RESEND_COOLDOWN_SECONDS,
  secondsLeft,
  serializePendingLogin,
} from "../auth-rules";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.resolve(here, rel), "utf8");

describe("login identifier: mobile only", () => {
  it("normalises every Indian format to the 10 digits the backend expects", () => {
    for (const raw of ["9876543210", "+91 98765 43210", "09876543210", "91-98765-43210"]) {
      assert.deepEqual(parseLoginMobile(raw), { ok: true, mobile: "9876543210" }, raw);
    }
  });

  it("refuses email (no email delivery or lookup) and bad numbers", () => {
    assert.deepEqual(parseLoginMobile("admin@ad2ship.com"), { ok: false, problem: "email_not_supported" });
    assert.deepEqual(parseLoginMobile(""), { ok: false, problem: "empty" });
    assert.deepEqual(parseLoginMobile("12345"), { ok: false, problem: "invalid" });
    assert.deepEqual(parseLoginMobile("5876543210"), { ok: false, problem: "invalid" });
  });

  it("masks the number everywhere it is shown", () => {
    assert.equal(maskIndianMobile("9876543210"), "+91 ••••••3210");
    assert.equal(maskIndianMobile("+91 98765 43210"), "+91 ••••••3210");
    assert.equal(maskIndianMobile("garbage"), "+91 ••••••••••");
    assert.equal(maskIndianMobile("9876543210").includes("98765"), false);
  });
});

describe("send / resend: SMS or nothing", () => {
  it("accepts only an SMS answer and takes the server's expiry", () => {
    assert.deepEqual(checkOtpSent({ channel: "SMS", destination: "+91 98765 43210", expiresInSeconds: 600 }), {
      ok: true,
      expiresInSeconds: 600,
    });
    assert.deepEqual(checkOtpSent({ channel: "sms", expiresInSeconds: null }), {
      ok: true,
      expiresInSeconds: DEFAULT_OTP_TTL_SECONDS,
    });
  });

  it("treats an EMAIL (or any non-SMS) answer as a failure: no fallback", () => {
    for (const channel of ["EMAIL", "WHATSAPP", "PUSH", "", null]) {
      assert.deepEqual(checkOtpSent({ channel, destination: "a@b.co", expiresInSeconds: 600 }), {
        ok: false,
        problem: "wrong_channel",
      });
    }
    assert.deepEqual(checkOtpSent(null), { ok: false, problem: "wrong_channel" });
  });

  it("maps backend errors to copy keys without echoing server text", () => {
    assert.equal(classifyAuthError("OTP_DELIVERY_UNAVAILABLE", 503), "delivery_unavailable");
    assert.equal(classifyAuthError(null, 503), "delivery_unavailable");
    assert.equal(classifyAuthError("OTP_SEND_LIMIT", 429), "rate_limited");
    assert.equal(classifyAuthError("OTP_ATTEMPTS_EXCEEDED", 429), "attempts_exceeded");
    assert.equal(classifyAuthError("OTP_INVALID", 400), "invalid_otp");
    assert.equal(classifyAuthError("ACCOUNT_INACTIVE", 401), "inactive");
    assert.equal(classifyAuthError("ADMIN_IDENTIFIER_INVALID", 400), "invalid_identifier");
    assert.equal(classifyAuthError("OTP_CHANNEL_UNSUPPORTED", 400), "channel_unsupported");
    assert.equal(classifyAuthError("NETWORK_ERROR", 0), "network");
    assert.equal(classifyAuthError("SOMETHING", 500), "unknown");
  });

  it("resend waits a short cooldown; the expiry is the server's", () => {
    assert.equal(RESEND_COOLDOWN_SECONDS, 60);
    assert.equal(secondsLeft(10_500, 10_000), 1);
    assert.equal(secondsLeft(9_000, 10_000), 0);
    assert.equal(formatCountdown(600), "10:00");
    assert.equal(formatCountdown(59), "0:59");
    assert.equal(isCompleteOtp("123456"), true);
    assert.equal(isCompleteOtp("12345"), false);
    assert.equal(isCompleteOtp("12345a"), false);
  });
});

describe("pending sign-in storage", () => {
  it("keeps the number and timers, never a code, and drops stale or broken records", () => {
    const now = Date.UTC(2026, 11, 23, 10);
    const raw = serializePendingLogin({ mobile: "9876543210", expiresAt: now + 600_000, sentAt: now });
    assert.deepEqual(Object.keys(JSON.parse(raw)).sort(), ["expiresAt", "mobile", "sentAt"]);
    assert.deepEqual(readPendingLogin(raw, now + 1000), { mobile: "9876543210", expiresAt: now + 600_000, sentAt: now });
    assert.equal(readPendingLogin(raw, now + 2 * 60 * 60 * 1000), null);
    assert.equal(readPendingLogin("{oops", now), null);
    assert.equal(readPendingLogin(JSON.stringify({ mobile: "a@b.co", expiresAt: 1, sentAt: now }), now), null);
    assert.equal(readPendingLogin(null, now), null);
    assert.deepEqual(pendingLoginAfterSend("9876543210", 600, now), {
      mobile: "9876543210",
      sentAt: now,
      expiresAt: now + 600_000,
    });
  });

  it("debug logs never carry sign-in bodies", () => {
    assert.equal(redactForLog("/auth/verify-otp", { identifier: "9876543210", otp: "123456" }), "[sign-in data hidden]");
    assert.equal(redactForLog("/auth/send-otp", { identifier: "x" }), "[sign-in data hidden]");
    assert.deepEqual(redactForLog("/notifications/channels", { a: 1 }), { a: 1 });
  });
});

describe("screens: SMS-only copy, no email or demo code", () => {
  const login = read("../components/login-form.tsx");
  const verify = read("../components/otp-verification-form.tsx");
  const service = read("../api.service.ts");
  const en = JSON.parse(read("../../../../lang/en.json"));
  const hi = JSON.parse(read("../../../../lang/hi.json"));

  it("send and resend go through the SMS check; codes are never stored or logged", () => {
    assert.match(service, /checkOtpSent/);
    for (const src of [login, verify]) {
      assert.equal(/localStorage/.test(src), false, "no localStorage");
      assert.equal(/console\.(log|info|debug)/.test(src), false, "no console logging");
      assert.equal(/setCookie\(\s*["']pending(Mobile|Email)/.test(src), false, "no identifier cookies");
      assert.equal(/123456|demo code|test code/i.test(src), false, "no demo code");
      assert.equal(/SMS or Email|email or mobile|Email or Mobile/i.test(src), false, "no email channel copy");
    }
    assert.equal(/otp[^\n]*sessionStorage\.setItem|sessionStorage\.setItem\([^)]*otp/i.test(verify), false);
  });

  it("both languages say the code goes by SMS and offer no other channel", () => {
    for (const lang of [en, hi]) {
      assert.ok(lang.auth?.login?.smsOnlyNote, "auth.login.smsOnlyNote");
      assert.ok(lang.auth?.verify?.sentBySms, "auth.verify.sentBySms");
      assert.ok(lang.auth?.errors?.delivery_unavailable, "auth.errors.delivery_unavailable");
    }
    assert.match(en.auth.login.smsOnlyNote, /SMS/);
    assert.match(hi.auth.login.smsOnlyNote, /SMS/);
    const flat = JSON.stringify(en.auth);
    assert.equal(/by email|via email|to your email/i.test(flat), false);
  });
});
