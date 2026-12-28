import { adminPagedRequest } from "@/lib/admin-api";

export const GROUPS = {
  ENDPOINT: "Endpoint", SOURCE: "Source", CLIENT: "Client", PLATFORM: "Platform",
  SCREEN: "Screen", VERSION: "App version", STATUS: "HTTP status",
} as const;
export const SORTS = {
  REQUESTS: "Requests", FAILED: "Failures", SLOW: "Slow", AVG_MS: "Average", MAX_MS: "Maximum",
} as const;

export type TrafficFilters = {
  period: "DAY" | "WEEK";
  groupBy: keyof typeof GROUPS;
  sort: keyof typeof SORTS;
  client?: string;
  platform?: string;
  endpoint?: string;
  screen?: string;
  appVersion?: string;
  status?: number;
  page: number;
  limit: number;
};

export const defaults: TrafficFilters = {
  period: "DAY", groupBy: "ENDPOINT", sort: "REQUESTS", page: 1, limit: 25,
};

export type Totals = {
  requests: number;
  failed: number;
  clientErrors: number;
  serverErrors: number;
  slow: number;
  avgMs: number;
  maxMs: number;
};

export type TrafficReport = {
  period: TrafficFilters["period"];
  groupBy: TrafficFilters["groupBy"];
  generatedAt: string;
  store: "REDIS" | "MEMORY";
  slowMs: number;
  overflowRequests: number;
  summary: Totals;
  timeline: Array<Totals & { startsAt: string }>;
  rows: Array<Totals & { label: string }>;
};

export function loadTraffic(params: TrafficFilters) {
  return adminPagedRequest<TrafficReport>({ url: "/api-monitoring", params });
}

export function selectEndpoint(filters: TrafficFilters, endpoint?: string): TrafficFilters {
  return { ...filters, endpoint, groupBy: endpoint ? "SOURCE" : "ENDPOINT", page: 1 };
}

export function failureRate({ requests, failed }: Totals) {
  if (!requests || !failed) return "0%";
  const rate = (failed / requests) * 100;
  return rate < 0.1 ? "<0.1%" : rate.toFixed(1) + "%";
}

const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", ...options });
const hour = dateFormat({ hour: "2-digit", minute: "2-digit" });
const date = dateFormat({ day: "numeric", month: "short" });
const stamp = dateFormat({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export const refreshedAt = (value: string) => stamp.format(new Date(value)) + " IST";
export const bucketLabel = (value: string, period: TrafficFilters["period"]) =>
  (period === "DAY" ? hour : date).format(new Date(value));
