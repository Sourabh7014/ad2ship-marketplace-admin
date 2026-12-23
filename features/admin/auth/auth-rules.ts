/**
 * Pure rules for the admin sign-in screens (login-form.tsx, otp-verification-form.tsx).
 * No React, no network, no storage access here (tested in __tests__/auth-rules.test.ts).
 *
 * Policy: every one-time code goes by SMS to the admin's registered mobile, and nothing else.
 * The backend contract stays POST /admin/auth/send-otp | resend-otp | verify-otp with
 * `{ identifier }`; this panel only ever sends a normalised 10-digit mobile as the identifier.
 * An email identifier is not offered: the backend does not resolve an email to the account's
 * registered mobile, and a code must never go to an email address.
 */

import { maskIndianMobile, normalizeIndianMobile } from "@/lib/indian-mobile";

export { maskIndianMobile, normalizeIndianMobile };

/** Six digits, as the backend's OtpField. */
export const OTP_LENGTH = 6;

/**
 * Seconds before "Resend code" is offered again. The backend allows 5 codes per 15 minutes per
 * number (and only the newest code works), so a short wait keeps a few resends in hand.
 */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Fallback expiry when the server's answer has none: the backend's OTP_TTL_SECONDS. */
export const DEFAULT_OTP_TTL_SECONDS = 600;

/**
 * sessionStorage key for the sign-in in progress (this tab only). It holds the number the code
 * was requested for and when that request expires; never the code itself.
 */
export const PENDING_LOGIN_KEY = "admin_pending_login";

/** Old cookies that carried the identifier between the two screens; cleared on sight. */
export const LEGACY_PENDING_COOKIES = ["pendingMobile", "pendingEmail"] as const;

export type LoginMobileProblem = "empty" | "email_not_supported" | "invalid";

export type LoginMobileResult =
  | { ok: true; mobile: string }
  | { ok: false; problem: LoginMobileProblem };

/**
 * What the admin typed on the login screen, as the identifier to send. Only a mobile is accepted;
 * an email address gets its own message so the admin knows to use their number instead.
 */
export function parseLoginMobile(raw: string | null | undefined): LoginMobileResult {
  const text = (raw ?? "").trim();
  if (!text) return { ok: false, problem: "empty" };
  if (text.includes("@")) return { ok: false, problem: "email_not_supported" };
  const mobile = normalizeIndianMobile(text);
  return mobile ? { ok: true, mobile } : { ok: false, problem: "invalid" };
}

/** The send-otp / resend-otp answer (`data`). */
export interface OtpSentData {
  channel?: string | null;
  destination?: string | null;
  expiresInSeconds?: number | null;
}

export type OtpSentCheck =
  | { ok: true; expiresInSeconds: number }
  | { ok: false; problem: "wrong_channel" };

/**
 * Accepts a "code sent" answer only when the server says it went by SMS. Anything else (an old
 * server that answers EMAIL) is treated as a failure: the screen never suggests another channel.
 * The answer's `destination` is not used; the screen shows its own masked copy of the number.
 */
export function checkOtpSent(data: OtpSentData | null | undefined): OtpSentCheck {
  if (!data || String(data.channel ?? "").toUpperCase() !== "SMS") {
    return { ok: false, problem: "wrong_channel" };
  }
  const ttl = Number(data.expiresInSeconds);
  return {
    ok: true,
    expiresInSeconds: Number.isFinite(ttl) && ttl > 0 ? Math.floor(ttl) : DEFAULT_OTP_TTL_SECONDS,
  };
}

/** Six digits and nothing else. */
export function isCompleteOtp(value: string | null | undefined): boolean {
  return new RegExp(`^\\d{${OTP_LENGTH}}$`).test(value ?? "");
}

export type AuthErrorKind =
  /** SMS is off, incomplete or the provider refused: no code was sent. */
  | "delivery_unavailable"
  /** Too many codes asked for this number. */
  | "rate_limited"
  /** Too many wrong codes: a new code is needed. */
  | "attempts_exceeded"
  /** Wrong or expired code. */
  | "invalid_otp"
  /** The account is switched off. */
  | "inactive"
  /** The number was not accepted. */
  | "invalid_identifier"
  /** The server refused a non-SMS code (should never happen from this panel). */
  | "channel_unsupported"
  | "network"
  | "unknown";

const AUTH_ERROR_CODES: Record<string, AuthErrorKind> = {
  OTP_DELIVERY_UNAVAILABLE: "delivery_unavailable",
  OTP_SEND_LIMIT: "rate_limited",
  OTP_ATTEMPTS_EXCEEDED: "attempts_exceeded",
  OTP_INVALID: "invalid_otp",
  ACCOUNT_INACTIVE: "inactive",
  ADMIN_IDENTIFIER_INVALID: "invalid_identifier",
  OTP_CHANNEL_UNSUPPORTED: "channel_unsupported",
  OTP_METHOD_UNSUPPORTED: "channel_unsupported",
  NETWORK_ERROR: "network",
};

/**
 * One known kind for a sign-in error, from the backend error code (preferred) or the HTTP status.
 * Copy for each kind lives in lang/*.json (auth.errors.*); server text is not shown, so the
 * screens never echo a number or reveal more than the generic answers.
 */
export function classifyAuthError(code?: string | null, status?: number | null): AuthErrorKind {
  if (code && AUTH_ERROR_CODES[code]) return AUTH_ERROR_CODES[code];
  if (status === 503) return "delivery_unavailable";
  if (status === 429) return "rate_limited";
  if (status === 0) return "network";
  return "unknown";
}

/** The sign-in in progress, kept in sessionStorage between the two screens. */
export interface PendingLogin {
  /** The normalised 10-digit mobile the code was requested for. */
  mobile: string;
  /** Epoch ms when the requested code stops working. */
  expiresAt: number;
  /** Epoch ms when the last code was requested (resend cooldown). */
  sentAt: number;
}

/** The record to keep after a code was sent (send or resend): its expiry and the cooldown start. */
export function pendingLoginAfterSend(
  mobile: string,
  expiresInSeconds: number,
  now: number = Date.now()
): PendingLogin {
  return { mobile, sentAt: now, expiresAt: now + expiresInSeconds * 1000 };
}

export function serializePendingLogin(p: PendingLogin): string {
  return JSON.stringify({ mobile: p.mobile, expiresAt: p.expiresAt, sentAt: p.sentAt });
}

/**
 * Reads the stored sign-in back. Anything malformed, any value that is not a valid mobile, or a
 * record older than an hour gives null (the screen then starts over).
 */
export function readPendingLogin(raw: string | null | undefined, now: number): PendingLogin | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<PendingLogin>;
    const mobile = normalizeIndianMobile(typeof data.mobile === "string" ? data.mobile : "");
    const expiresAt = Number(data.expiresAt);
    const sentAt = Number(data.sentAt);
    if (!mobile || !Number.isFinite(expiresAt) || !Number.isFinite(sentAt)) return null;
    if (now - sentAt > 60 * 60 * 1000) return null;
    return { mobile, expiresAt, sentAt };
  } catch {
    return null;
  }
}

/** Seconds left on a timer that ends at `endsAt` (never negative). */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** "m:ss" for the countdowns. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Debug-log redaction used by lib/axios.ts: sign-in bodies and tokens are never logged. */
export { redactForLog } from "@/lib/log-redaction";
