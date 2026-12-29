import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canEditTemplate,
  canTestTemplate,
  isOtpRestrictedTemplate,
  isOtpSmsTemplate,
  isRetiredOtpTemplate,
  OTP_TEST_CODE,
  redactDigits,
  redactOtpMessage,
  REDACTED,
  RESERVED_TEMPLATE_CODE,
  templateOtpIssues,
  usesOtpVariable,
} from "../otp-policy";
import { retryStateOf } from "../notification-rules";
import type { NotificationMessage } from "@/types/notifications";

const emailOtp = { category: "OTP", channel: "EMAIL", isSystem: true } as const;
const smsOtp = { category: "OTP", channel: "SMS", isSystem: true } as const;
const pushOtp = { category: "OTP", channel: "PUSH", isSystem: false } as const;
const ordinary = { category: "TRANSACTIONAL", channel: "EMAIL", isSystem: false } as const;

describe("OTP templates: SMS only", () => {
  it("retires every OTP template but the built-in SMS one", () => {
    assert.equal(isRetiredOtpTemplate(emailOtp), true);
    assert.equal(isRetiredOtpTemplate(pushOtp), true);
    assert.equal(isRetiredOtpTemplate({ ...smsOtp, isSystem: false }), true);
    assert.equal(isRetiredOtpTemplate(smsOtp), false);
    assert.equal(isRetiredOtpTemplate(ordinary), false);
    assert.equal(isRetiredOtpTemplate({ ...ordinary, retired: true }), true, "server flag wins");
    assert.equal(isOtpSmsTemplate(smsOtp), true);
    assert.equal(isOtpSmsTemplate(emailOtp), false);
  });

  it("no test and no edit for a retired OTP template; the SMS OTP stays testable", () => {
    assert.equal(canTestTemplate(emailOtp), false);
    assert.equal(canEditTemplate(emailOtp), false);
    assert.equal(canTestTemplate(smsOtp), true);
    assert.equal(canTestTemplate(ordinary), true);
  });

  it("keeps OTP templates and {{otp}} out of campaigns and automations", () => {
    assert.equal(isOtpRestrictedTemplate({ category: "OTP", variables: [] }), true);
    assert.equal(isOtpRestrictedTemplate({ category: "MARKETING", variables: ["name", "otp"] }), true);
    assert.equal(isOtpRestrictedTemplate({ category: "MARKETING", variables: ["name"] }), false);
    assert.equal(isOtpRestrictedTemplate({ category: "TRANSACTIONAL" }), false);
  });

  it("blocks reserved codes and {{otp}} outside the built-in SMS", () => {
    assert.equal(RESERVED_TEMPLATE_CODE.test("otp"), true);
    assert.equal(RESERVED_TEMPLATE_CODE.test("otp_email"), true);
    assert.equal(RESERVED_TEMPLATE_CODE.test("otpx"), false);
    assert.equal(RESERVED_TEMPLATE_CODE.test("order_otp"), false);
    assert.deepEqual(
      templateOtpIssues({ isNew: true, code: "OTP_login", category: "TRANSACTIONAL", channel: "EMAIL", isSystem: false, body: "Your code {{ otp }}" }),
      ["reserved_code", "otp_variable_outside_sms"]
    );
    assert.deepEqual(
      templateOtpIssues({ isNew: false, code: "otp", category: "OTP", channel: "SMS", isSystem: true, body: "Hi {{name}}, {{otp}}" }),
      []
    );
    assert.deepEqual(
      templateOtpIssues({ isNew: false, code: "otp", category: "OTP", channel: "SMS", isSystem: true, body: "Hi {{name}}" }),
      ["otp_sms_missing_variable"]
    );
    assert.deepEqual(
      templateOtpIssues({ isNew: true, code: "promo", category: "MARKETING", channel: "PUSH", isSystem: false, title: "{{#otp}}x{{/otp}}", body: "Hi" }),
      ["otp_variable_outside_sms"]
    );
    assert.equal(usesOtpVariable(null, undefined, "no code"), false);
  });

  it("uses a test code that can never sign anyone in", () => {
    assert.equal(OTP_TEST_CODE, "000000");
    assert.equal(/^[1-9]\d{5}$/.test(OTP_TEST_CODE), false, "real codes are 100000–999999");
  });
});

describe("OTP messages in the log", () => {
  const base: NotificationMessage = {
    id: "m1",
    channel: "SMS",
    category: "OTP",
    status: "SENT",
    recipient: "9876543210",
    userId: null,
    sellerUserId: null,
    trigger: "OTP",
    referenceId: null,
    templateId: null,
    automationId: null,
    campaignId: null,
    subject: null,
    title: null,
    body: "Hi Riya, Your login OTP for verification is 482913.",
    attempts: 1,
    maxAttempts: 1,
    nextAttemptAt: "2026-12-23T10:00:00Z",
    sentAt: "2026-12-23T10:00:00Z",
    lastError: "Gateway said 482913 is invalid",
    providerMessageId: "x",
    providerResponse: '{"msg":"sent 482913","id":"1234567890123"}',
    attemptLog: [{ at: "2026-12-23T10:00:00Z", ok: true, response: "code 482913", error: null, code: null }],
    createdAt: "2026-12-23T10:00:00Z",
  };

  it("never shows the words or digits of an OTP", () => {
    const out = redactOtpMessage(base);
    assert.equal(out.body, null);
    assert.equal(JSON.stringify(out).includes("482913"), false);
    assert.equal(out.providerResponse?.includes(REDACTED), true);
    assert.equal(out.providerResponse?.includes("1234567890123"), true, "long ids are not codes");
    assert.equal(out.attemptLog?.[0].response, `code ${REDACTED}`);
  });

  it("leaves ordinary messages alone and never offers an OTP retry", () => {
    const tx = { ...base, category: "TRANSACTIONAL" as const };
    assert.equal(redactOtpMessage(tx), tx);
    assert.equal(retryStateOf({ status: "FAILED", category: "OTP", attempts: 1 }), "otp_never");
    assert.equal(retryStateOf({ status: "CANCELLED", category: "OTP", attempts: 0 }), "otp_never");
    assert.equal(redactDigits("abc 12 1234 123456789"), `abc 12 ${REDACTED} 123456789`);
    assert.equal(redactDigits(null), "");
  });
});
