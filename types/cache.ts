export type CacheArea =
  | "HOMEPAGE"
  | "CATEGORIES"
  | "BRANDS"
  | "PRODUCT_LIST"
  | "PRODUCT_DETAIL"
  | "PRODUCT_IMAGES"
  | "RECOMMENDATIONS"
  | "RECENTLY_VIEWED"
  | "SEARCH_HISTORY";

export type CacheAreaKind = "SERVER" | "FILE" | "HISTORY";

export interface CacheAreaChange {
  area: CacheArea;
  isEnabled: boolean;
  seconds: number;
}

export interface CacheAreaSettings extends CacheAreaChange {
  label: string;
  kind: CacheAreaKind;
  defaultSeconds: number;
  minSeconds: number;
  maxSeconds: number;
  entries: number | null;
}

export interface RedisHealth {
  isConnected: boolean;
  error: string | null;
  latencyMs: number | null;
  version: string | null;
  uptimeSeconds: number | null;
  usedMemoryBytes: number | null;
  peakMemoryBytes: number | null;
  maxMemoryBytes: number | null;
  evictionPolicy: string | null;
  evictedKeys: number | null;
}

export interface CacheSettings {
  isEnabled: boolean;
  store: "REDIS" | "MEMORY";
  redis: RedisHealth | null;
  memoryBytes: number;
  areas: CacheAreaSettings[];
  warnings: string[];
}

export type CacheReportPeriod = "DAY" | "WEEK";

export interface CacheHits {
  hits: number;
  misses: number;
}

export interface CacheReport {
  areas: ({ area: CacheArea; label: string } & CacheHits)[];
  timeline: ({ startsAt: string } & CacheHits)[];
  refreshes: number;
}
