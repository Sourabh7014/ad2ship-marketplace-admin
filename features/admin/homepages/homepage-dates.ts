const IST_TIMEZONE = "Asia/Kolkata";

const IST_PARTS_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: IST_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const IST_DISPLAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const IST_SHORT_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function getPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? "";
}

/** Converts an ISO timestamp to "YYYY-MM-DDTHH:mm" in Asia/Kolkata for datetime-local inputs. */
export function toIstDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = IST_PARTS_FORMATTER.formatToParts(d);
  const year = getPart(parts, "year");
  const month = getPart(parts, "month");
  const day = getPart(parts, "day");
  const hour = getPart(parts, "hour");
  const minute = getPart(parts, "minute");
  if (!year || !month || !day || !hour || !minute) return "";
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Converts a datetime-local string ("YYYY-MM-DDTHH:mm" or with seconds) interpreted in
 * Asia/Kolkata into an explicit timezone-qualified ISO 8601 string ("+05:30").
 */
export function fromIstDateTimeLocalInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const [, datePart, timePart, secPart] = match;
  const seconds = secPart ?? "00";
  const iso = `${datePart}T${timePart}:${seconds}+05:30`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return iso;
}

/**
 * Preserves the exact stored ISO timestamp if the admin did not modify the IST minute-precision
 * datetime-local value, otherwise emits a fresh "+05:30" ISO string.
 */
export function preserveOrBuildIstIso(
  storedIso: string | null | undefined,
  localInput: string
): string | null {
  const trimmed = localInput.trim();
  if (!trimmed) return null;
  if (storedIso && toIstDateTimeLocalInput(storedIso) === trimmed.slice(0, 16)) {
    return storedIso;
  }
  return fromIstDateTimeLocalInput(trimmed);
}

/** Current time in Asia/Kolkata formatted for datetime-local min hints (shifted by +offset minutes). */
export function nowIstDateTimeLocalInput(offsetMinutes = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return toIstDateTimeLocalInput(d.toISOString());
}

/** Formats an ISO timestamp explicitly in IST with an "IST" label. */
export function formatIstDateTime(iso?: string | null, withTz = true): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const formatted = IST_DISPLAY_FORMATTER.format(d);
  return withTz ? `${formatted} IST` : formatted;
}

export function formatIstShort(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${IST_SHORT_FORMATTER.format(d)} IST`;
}

export function isFutureTimestamp(iso: string | null | undefined, referenceMs = Date.now()): boolean {
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) && ms > referenceMs;
}

export function isEndAfterStart(startsAt: string | null | undefined, endsAt: string | null | undefined): boolean {
  if (!startsAt || !endsAt) return true;
  const s = new Date(startsAt).getTime();
  const e = new Date(endsAt).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e)) return false;
  return e > s;
}

/**
 * Calculates remaining time for a campaign countdown relative to `serverTime`.
 * Returns null if expired or invalid, so expired timers stay hidden.
 */
export function formatCampaignCountdown(
  endsAt: string | null | undefined,
  serverTime: string | null | undefined,
  elapsedMs = 0
): string | null {
  if (!endsAt || !serverTime) return null;
  const endMs = new Date(endsAt).getTime();
  const serverMs = new Date(serverTime).getTime();
  if (!Number.isFinite(endMs) || !Number.isFinite(serverMs)) return null;
  const diffMs = endMs - serverMs - Math.max(0, elapsedMs);
  if (diffMs <= 0) return null;

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(1, minutes)}m left`;
}
