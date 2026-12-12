import type {
  AccountStatus,
  ApprovalStatus,
  CatalogStatus,
  LegacyCatalogStatus,
  OnboardingStatus,
  SameDayStatus,
  VerificationStatus,
  WarehouseStatus,
} from "@/types/admin";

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
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
