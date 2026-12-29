/**
 * Indian mobile numbers, the way the backend reads them (src/common/utils/india.ts
 * normalizeIndianMobile): "+91 98765 43210", "09876543210" and "9876543210" are all 9876543210.
 * Pure: no React, no network (used by login, Team and Notifications, and their tests).
 */

/** A 10-digit Indian mobile from "+91 98765 43210" and the like; null when it is not one. */
export function normalizeIndianMobile(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  const last10 =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(last10) ? last10 : null;
}

/**
 * "+91 ••••••3210": only the last four digits of a number, for screens and toasts. Anything that
 * is not a valid mobile shows as "+91 ••••••••••" (never the raw text).
 */
export function maskIndianMobile(raw: string | null | undefined): string {
  const mobile = normalizeIndianMobile(raw);
  if (!mobile) return "+91 ••••••••••";
  return `+91 ••••••${mobile.slice(-4)}`;
}
