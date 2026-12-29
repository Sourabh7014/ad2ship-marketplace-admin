import type {
  AccountStatus,
  ApprovalStatus,
  CatalogStatus,
  Gender,
  LegacyCatalogStatus,
  OnboardingStatus,
  SameDayStatus,
  VerificationStatus,
  WarehouseStatus,
} from "@/types/admin";

export const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "MEN", label: "Men" },
  { value: "WOMEN", label: "Women" },
  { value: "BOYS", label: "Boys" },
  { value: "GIRLS", label: "Girls" },
  { value: "UNISEX", label: "Unisex" },
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatFileSize(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export type BadgeTone =
  | "neutral"
  | "info"
  | "warning"
  | "success"
  | "danger"
  | "purple";

export function getToneClasses(tone: BadgeTone): string {
  switch (tone) {
    case "success":
      return "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
    case "warning":
      return "bg-amber-500/12 text-amber-800 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
    case "danger":
      return "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
    case "info":
      return "bg-sky-500/12 text-sky-700 border-sky-500/25 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30";
    case "purple":
      return "bg-fuchsia-500/12 text-fuchsia-700 border-fuchsia-500/25 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function getOnboardingTone(status?: OnboardingStatus | string): BadgeTone {
  switch (status) {
    case "APPROVED":
      return "success";
    case "SUBMITTED":
      return "info";
    case "UNDER_REVIEW":
      return "purple";
    case "NEEDS_CORRECTION":
      return "warning";
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

export function getVerificationTone(
  status?: VerificationStatus | ApprovalStatus | string
): BadgeTone {
  switch (status) {
    case "VERIFIED":
    case "APPROVED":
      return "success";
    case "PENDING":
      return "warning";
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

export function getSameDayTone(status?: SameDayStatus | string): BadgeTone {
  switch (status) {
    case "APPROVED":
      return "success";
    case "REQUESTED":
      return "info";
    case "SUSPENDED":
      return "warning";
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

/** The product QC flow is gone: old QC_PENDING / QC_REJECTED products count as DRAFT. */
export function normalizeCatalogStatus(
  status?: CatalogStatus | LegacyCatalogStatus | string | null
): string | undefined {
  if (status === "QC_PENDING" || status === "QC_REJECTED") return "DRAFT";
  return status ?? undefined;
}

export function getCatalogStatusTone(
  status?: CatalogStatus | LegacyCatalogStatus | string
): BadgeTone {
  switch (normalizeCatalogStatus(status)) {
    case "ACTIVE":
      return "success";
    case "PAUSED":
      return "warning";
    case "ARCHIVED":
    case "DRAFT":
    default:
      return "neutral";
  }
}

/** Label and tone for a product's status badge, with legacy QC statuses shown as Draft. */
export function getCatalogStatusBadge(product: {
  catalogStatus: CatalogStatus | LegacyCatalogStatus | string;
  catalogStatusLabel?: string | null;
}): { label: string; tone: BadgeTone } {
  const normalized = normalizeCatalogStatus(product.catalogStatus);
  const isLegacy = normalized !== product.catalogStatus;
  return {
    label:
      isLegacy || !product.catalogStatusLabel
        ? formatCatalogStatus(normalized)
        : product.catalogStatusLabel,
    tone: getCatalogStatusTone(normalized),
  };
}

function formatCatalogStatus(status?: string): string {
  if (!status) return "—";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function getWarehouseStatusTone(
  status?: WarehouseStatus | string
): BadgeTone {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "PENDING_VERIFICATION":
      return "warning";
    case "INACTIVE":
    default:
      return "danger";
  }
}

export function getAccountStatusTone(status?: AccountStatus | string): BadgeTone {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "SUSPENDED":
      return "warning";
    case "BLOCKED":
      return "danger";
    default:
      return "neutral";
  }
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatWeeklyOffDays(days?: number[] | null): string {
  if (!days || days.length === 0) return "None";
  return days
    .map((d) => WEEKDAYS[d] ?? String(d))
    .join(", ");
}

// ── Money, numbers, dates ───────────────────────────────────────────────────

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const COUNT = new Intl.NumberFormat("en-IN");

/** 123456 → "1,23,456". */
export function formatCount(value: number): string {
  return COUNT.format(value);
}

/** API amounts are rupees: numbers from the DB (1048), strings when computed ("1048.00"). */
export function toAmount(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function formatMoney(value: number | string | null | undefined): string {
  const n = toAmount(value);
  return n === null ? "—" : INR.format(n);
}

export function formatPercent(value: number | string | null | undefined): string {
  const n = toAmount(value);
  if (n === null) return "—";
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace(/\.?0+$/, "")}%`;
}

/** Today in India as "YYYY-MM-DD" — the API reads date inputs as Indian dates. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** An ISO timestamp as the Indian calendar date "YYYY-MM-DD", for <input type="date">. */
export function toIndianDateInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** "RETURN_REQUESTED" → "Return requested", for enums the API sends without a label. */
export function humanizeEnum(value?: string | null): string {
  if (!value) return "—";
  const words = value.toLowerCase().split("_").filter(Boolean);
  if (words.length === 0) return "—";
  return words.join(" ").replace(/^\w/, (c) => c.toUpperCase());
}

// ── Status tones for the operations modules ─────────────────────────────────

const SUCCESS_STATUSES = new Set([
  "ACTIVE",
  "APPROVED",
  "VERIFIED",
  "CONFIRMED",
  "COMPLETED",
  "DELIVERED",
  "PAID",
  "PROCESSED",
  "PASSED",
  "QC_PASSED",
  "COD_COLLECTED",
  "CAPTURED",
  "RTO_DELIVERED",
  "RETURNED",
  "EXCHANGED",
  "CREDIT",
]);

const WARNING_STATUSES = new Set([
  "PENDING",
  "PENDING_PAYMENT",
  "REQUESTED",
  "RETURN_REQUESTED",
  "ON_HOLD",
  "SUSPENDED",
  "PAUSED",
  "UPCOMING",
  "COD_PENDING",
  "PARTIALLY_REFUNDED",
  "DELIVERY_FAILED",
  "RTO_INITIATED",
  "RTO_IN_TRANSIT",
  "CREATED",
  "DRAFT",
]);

const INFO_STATUSES = new Set([
  "PROCESSING",
  "ACCEPTED",
  "PACKED",
  "HANDED_OVER",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "PICKUP_SCHEDULED",
  "PICKED_UP",
  "RECEIVED_BY_SELLER",
  "REFUND_INITIATED",
  "EXCHANGE_DISPATCHED",
  "AUTHORIZED",
  "REFUNDED",
]);

const DANGER_STATUSES = new Set([
  "BLOCKED",
  "REJECTED",
  "FAILED",
  "QC_FAILED",
  "CANCELLED",
  "LOST",
  "REVOKED",
  "DEBIT",
]);

/** One tone map for order, return, refund, payout, listing, rule and account statuses. */
export function getStatusTone(status?: string | null): BadgeTone {
  if (!status) return "neutral";
  const s = status.toUpperCase();
  if (SUCCESS_STATUSES.has(s)) return "success";
  if (DANGER_STATUSES.has(s)) return "danger";
  if (WARNING_STATUSES.has(s)) return "warning";
  if (INFO_STATUSES.has(s)) return "info";
  return "neutral";
}
