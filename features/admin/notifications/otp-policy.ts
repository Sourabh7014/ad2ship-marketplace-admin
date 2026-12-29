/**
 * One-time codes in the Notifications screens: SMS only, in the built-in SMS template only.
 * Pure helpers (tested in __tests__/otp-policy.test.ts), mirroring the backend
 * (src/modules/admin/notifications/admin-notifications.service.ts isRetiredOtpTemplate,
 * RESERVED_TEMPLATE_CODE, assertOtpUse; src/modules/notifications/delivery-rules.ts
 * usesOtpVariable, redactDigits, OTP_TEST_CODE).
 *
 * The panel never offers: an OTP template on email or push, a new OTP template, {{otp}} outside
 * the built-in SMS, an OTP template in a campaign or automation, a test of a retired OTP template,
 * or "send again" for an OTP message. A code is never shown.
 */

import type {
  NotificationCategory,
  NotificationChannel,
  NotificationMessage,
} from "@/types/notifications";

/** What SMS channel and OTP template tests put in place of a code: it can never sign anyone in. */
export const OTP_TEST_CODE = "000000";

/** Codes only the built-in OTP template may have ("otp", "otp_…"). */
export const RESERVED_TEMPLATE_CODE = /^otp($|_)/;

/** Does any of the texts use {{otp}} (or a section of it)? */
export function usesOtpVariable(...parts: (string | null | undefined)[]): boolean {
  return parts.some((p) => !!p && /\{\{\s*[#^/]?\s*otp\s*\}\}/i.test(p));
}

interface TemplateLike {
  category: NotificationCategory;
  channel: NotificationChannel;
  isSystem: boolean;
  /** Sent by newer backends; computed here when missing. */
  retired?: boolean;
}

/** An OTP template that can no longer send: any OTP template but the built-in SMS one. */
export function isRetiredOtpTemplate(t: TemplateLike): boolean {
  if (t.retired === true) return true;
  return t.category === "OTP" && (t.channel !== "SMS" || !t.isSystem);
}

/** The one OTP template that sends sign-in codes. */
export function isOtpSmsTemplate(t: TemplateLike): boolean {
  return t.category === "OTP" && t.channel === "SMS" && t.isSystem && t.retired !== true;
}

/**
 * Templates that must never be picked for a campaign or automation: OTP templates and anything
 * using {{otp}}. `variables` is the template's own list (from the API).
 */
export function isOtpRestrictedTemplate(t: {
  category: NotificationCategory;
  variables?: readonly string[] | null;
}): boolean {
  return t.category === "OTP" || Boolean(t.variables?.some((v) => v.toLowerCase() === "otp"));
}

/** Whether the "Send test" action is offered for a template. */
export function canTestTemplate(t: TemplateLike): boolean {
  return !isRetiredOtpTemplate(t);
}

/** Whether the editor lets anyone change the words (retired OTP templates are frozen). */
export function canEditTemplate(t: TemplateLike): boolean {
  return !isRetiredOtpTemplate(t);
}

export type TemplateOtpIssue =
  /** The code starts with "otp": reserved for the built-in SMS. */
  | "reserved_code"
  /** {{otp}} in a template other than the built-in SMS. */
  | "otp_variable_outside_sms"
  /** The built-in SMS lost {{otp}}: logins would send no code. */
  | "otp_sms_missing_variable";

/** What blocks saving a template, OTP-wise. Shown in the editor before the request. */
export function templateOtpIssues(t: {
  isNew: boolean;
  code: string;
  category: NotificationCategory;
  channel: NotificationChannel;
  isSystem: boolean;
  subject?: string | null;
  title?: string | null;
  body?: string | null;
  link?: string | null;
}): TemplateOtpIssue[] {
  const issues: TemplateOtpIssue[] = [];
  if (t.isNew && RESERVED_TEMPLATE_CODE.test(t.code.trim().toLowerCase())) {
    issues.push("reserved_code");
  }
  const otpSms = t.category === "OTP" && t.channel === "SMS" && t.isSystem;
  if (otpSms) {
    if (!usesOtpVariable(t.body)) issues.push("otp_sms_missing_variable");
  } else if (usesOtpVariable(t.subject, t.title, t.body, t.link)) {
    issues.push("otp_variable_outside_sms");
  }
  return issues;
}

export const REDACTED = "[redacted]";

/** Hides any stand-alone 4–8 digit number (a code in a provider answer or error). */
export function redactDigits(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(/(?<![0-9])[0-9]{4,8}(?![0-9])/g, REDACTED);
}

/**
 * A message as the log may show it. OTP messages never show their words, and digits in their
 * provider answers, errors and attempt log are hidden, whatever the server sent.
 */
export function redactOtpMessage(msg: NotificationMessage): NotificationMessage {
  if (msg.category !== "OTP") return msg;
  return {
    ...msg,
    subject: msg.subject ? REDACTED : null,
    body: msg.body === undefined ? undefined : null,
    providerResponse: msg.providerResponse ? redactDigits(msg.providerResponse) : null,
    lastError: msg.lastError ? redactDigits(msg.lastError) : null,
    attemptLog: msg.attemptLog?.map((a) => ({
      ...a,
      response: a.response ? redactDigits(a.response) : a.response,
      error: a.error ? redactDigits(a.error) : a.error,
    })),
  };
}
