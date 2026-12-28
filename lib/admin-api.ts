import { isMarketplaceUrl, telemetryHeaders } from "./api-telemetry";
import axios, { type AxiosRequestConfig } from "axios";
import { toast } from "sonner";
import apiClient from "@/lib/axios";
import { cookieService } from "@/lib/cookie";
import type {
  AdminErrorCode,
  AdminErrorPayload,
  FieldError,
  PaginatedResult,
  PaginationLink,
  PaginationMeta,
} from "@/types/admin";

type AdminAxiosConfig = AxiosRequestConfig & {
  silentErrorToast?: boolean;
};

export class AdminApiError extends Error {
  statusCode: number;
  code: AdminErrorCode;
  errors: FieldError[];
  details?: {
    blockers?: string[];
    brandId?: string;
    [key: string]: unknown;
  };
  requestId?: string;
  timestamp?: string;

  constructor(params: {
    message: string;
    statusCode: number;
    code: AdminErrorCode;
    errors?: FieldError[];
    details?: AdminErrorPayload["details"];
    requestId?: string;
    timestamp?: string;
  }) {
    super(params.message);
    this.name = "AdminApiError";
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.errors = params.errors ?? [];
    this.details = params.details;
    this.requestId = params.requestId;
    this.timestamp = params.timestamp;
  }
}

export function isAdminApiError(error: unknown): error is AdminApiError {
  return error instanceof AdminApiError;
}

export function parseAdminApiError(error: unknown): AdminApiError {
  if (error instanceof AdminApiError) return error;

  if (axios.isAxiosError(error)) {
    const statusCode = error.response?.status ?? 0;
    const payload = error.response?.data as Partial<AdminErrorPayload> | undefined;

    if (payload && typeof payload === "object") {
      const code = (payload.code || (statusCode === 401 ? "AUTH_REQUIRED" : statusCode === 403 ? "FORBIDDEN" : "INTERNAL_ERROR")) as AdminErrorCode;
      const message =
        typeof payload.message === "string" && payload.message.trim()
          ? payload.message
          : error.message || "Request failed.";
      return new AdminApiError({
        message,
        statusCode: payload.statusCode ?? statusCode,
        code,
        errors: Array.isArray(payload.errors) ? payload.errors : [],
        details: payload.details,
        requestId: error.response?.headers?.["x-request-id"] || payload.requestId,
        timestamp: payload.timestamp,
      });
    }

    if (!error.response && error.request) {
      return new AdminApiError({
        message: "Network error. Please check your connection and try again.",
        statusCode: 0,
        code: "NETWORK_ERROR",
      });
    }

    return new AdminApiError({
      message: error.message || "Request failed.",
      statusCode,
      requestId: error.response?.headers?.["x-request-id"],
      code: "INTERNAL_ERROR",
    });
  }

  if (error instanceof Error) {
    return new AdminApiError({
      message: error.message,
      statusCode: 0,
      code: "UNKNOWN_ERROR",
    });
  }

  return new AdminApiError({
    message: "Something went wrong. Please try again.",
    statusCode: 0,
    code: "UNKNOWN_ERROR",
  });
}

export function getFieldErrorsMap(error: AdminApiError): Record<string, string> {
  const map: Record<string, string> = {};
  for (const item of error.errors) {
    if (item?.field && !map[item.field]) {
      map[item.field] = item.message;
    }
  }
  return map;
}

export function notifyAdminApiError(error: unknown): AdminApiError {
  const parsed = parseAdminApiError(error);

  if (parsed.code === "AUTH_REQUIRED" || parsed.statusCode === 401) {
    return parsed;
  }

  if (parsed.code === "INTERNAL_ERROR" || parsed.statusCode >= 500) {
    toast.error(parsed.message || "Internal server error.", {
      description: parsed.requestId
        ? `Please quote Request ID: ${parsed.requestId} when reporting this issue.`
        : undefined,
    });
    return parsed;
  }

  if (parsed.details?.blockers && parsed.details.blockers.length > 0) {
    toast.error(parsed.message, {
      description: parsed.details.blockers.slice(0, 3).join(" • "),
    });
    return parsed;
  }

  const missing = getMissingPermissions(parsed);
  if (missing.length > 0) {
    toast.error(parsed.message, {
      description: `Missing permission: ${missing.join(", ")}`,
    });
    return parsed;
  }

  toast.error(parsed.message);
  return parsed;
}

/** 403 FORBIDDEN names the permission codes the admin lacks in details.missingPermissions. */
export function getMissingPermissions(
  error: AdminApiError | null | undefined
): string[] {
  const raw = error?.details?.missingPermissions;
  return Array.isArray(raw)
    ? raw.filter((p): p is string => typeof p === "string")
    : [];
}

/** A client-side validation failure shaped like the API's, so forms show both the same way. */
export function clientValidationError(
  fields: Record<string, string>,
  message = "Please fix the highlighted fields."
): AdminApiError {
  return new AdminApiError({
    message,
    statusCode: 422,
    code: "VALIDATION_FAILED",
    errors: Object.entries(fields).map(([field, msg]) => ({
      field,
      message: msg,
    })),
  });
}

function cleanObject<T extends Record<string, unknown>>(
  obj?: T,
  keepNulls = false
): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;
    if (!keepNulls && (value === null || value === "")) continue;
    out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const inFlightAdminReads = new Map<string, Promise<any>>();

function stableSerialize(value: unknown): string {
  const normalize = (current: any): any => {
    if (Array.isArray(current)) return current.map(normalize);
    if (current instanceof Date) return current.toISOString();
    if (current && typeof current === "object") {
      return Object.fromEntries(
        Object.keys(current)
          .sort()
          .map((key) => [key, normalize(current[key])])
      );
    }
    return current;
  };

  return JSON.stringify(normalize(value)) ?? String(value);
}

/** Share an identical in-flight read across Strict Mode replays and concurrent views. */
function requestAdminRead(config: AdminAxiosConfig): Promise<any> {
  // Never share requests between server-rendered users; this dedupe is for the browser.
  if (typeof window === "undefined") return apiClient.request(config);

  const token = cookieService.getCookie("admin_token") || cookieService.getCookie("authToken") || "";
  const key = stableSerialize([
    config.baseURL ?? "",
    config.url ?? "",
    config.params ?? null,
    token,
  ]);
  const existing = inFlightAdminReads.get(key);
  if (existing) return existing;

  const request = apiClient.request(config);
  inFlightAdminReads.set(key, request);
  const clear = () => {
    if (inFlightAdminReads.get(key) === request) inFlightAdminReads.delete(key);
  };
  void request.then(clear, clear);
  return request;
}

/**
 * Proxied by next.config.ts to the API's prefix-less /products, /categories and /departments
 * routes, which every panel shares.
 */
export const SHARED_CATALOG_BASE = "/catalog-api";

export async function adminRequest<T>(config: {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  url: string;
  params?: Record<string, unknown>;
  data?: Record<string, unknown>;
  /** Send `null` values as-is: PATCH fields where null clears the stored value. */
  keepNulls?: boolean;
  /** Overrides the client's `/api` (→ `/admin/...`) base, e.g. SHARED_CATALOG_BASE. */
  baseURL?: string;
}): Promise<{ data: T; message: string; statusCode: number }> {
  try {
    const reqConfig: AdminAxiosConfig = {
      method: config.method,
      url: config.url,
      ...(config.baseURL ? { baseURL: config.baseURL } : {}),
      params: cleanObject(config.params),
      data:
        config.data !== undefined
          ? cleanObject(config.data, config.keepNulls) ?? {}
          : undefined,
      headers: {
        "Content-Type": "application/json",
      },
      silentErrorToast: true,
    };

    const res: any = await (config.method === "GET"
      ? requestAdminRead(reqConfig)
      : apiClient.request(reqConfig));

    if (!res || res.status === false) {
      throw new AdminApiError({
        message: res?.message || "Request failed.",
        statusCode: res?.statusCode ?? 400,
        code: res?.code || "INTERNAL_ERROR",
        errors: Array.isArray(res?.errors) ? res.errors : [],
        details: res?.details,
        requestId: res?.requestId,
        timestamp: res?.timestamp,
      });
    }

    return {
      data: res.data as T,
      message: res.message || "",
      statusCode: res.statusCode ?? 200,
    };
  } catch (err) {
    throw parseAdminApiError(err);
  }
}

export async function adminListRequest<K extends string, T>(config: {
  url: string;
  listKey: K;
  params?: Record<string, unknown>;
}): Promise<PaginatedResult<T>> {
  try {
    const reqConfig: AdminAxiosConfig = {
      method: "GET",
      url: config.url,
      params: cleanObject(config.params),
      silentErrorToast: true,
    };

    const res: any = await requestAdminRead(reqConfig);

    if (!res || res.status === false) {
      throw new AdminApiError({
        message: res?.message || "Failed to load list.",
        statusCode: res?.statusCode ?? 400,
        code: res?.code || "INTERNAL_ERROR",
        errors: Array.isArray(res?.errors) ? res.errors : [],
        details: res?.details,
        requestId: res?.requestId,
        timestamp: res?.timestamp,
      });
    }

    const items = Array.isArray(res.data?.[config.listKey])
      ? (res.data[config.listKey] as T[])
      : [];

    const meta: PaginationMeta = {
      total_pages: res.meta?.total_pages ?? 1,
      total_items: res.meta?.total_items ?? items.length,
      current_page: res.meta?.current_page ?? 1,
      per_page: res.meta?.per_page ?? 20,
    };

    const link: PaginationLink = {
      next: Boolean(res.link?.next),
      prev: Boolean(res.link?.prev),
    };

    return {
      items,
      meta,
      link,
      message: res.message || "",
    };
  } catch (err) {
    throw parseAdminApiError(err);
  }
}

/**
 * A paginated endpoint whose `data` holds more than the list, e.g. the seller ledger
 * (`{ seller, summary, entries }` plus `meta`). Returns the whole `data` object.
 */
export async function adminPagedRequest<TData>(config: {
  url: string;
  params?: Record<string, unknown>;
}): Promise<{
  data: TData;
  meta: PaginationMeta;
  link: PaginationLink;
  message: string;
}> {
  try {
    const reqConfig: AdminAxiosConfig = {
      method: "GET",
      url: config.url,
      params: cleanObject(config.params),
      silentErrorToast: true,
    };

    const res: any = await requestAdminRead(reqConfig);

    if (!res || res.status === false) {
      throw new AdminApiError({
        message: res?.message || "Request failed.",
        statusCode: res?.statusCode ?? 400,
        code: res?.code || "INTERNAL_ERROR",
        errors: Array.isArray(res?.errors) ? res.errors : [],
        details: res?.details,
        requestId: res?.requestId,
        timestamp: res?.timestamp,
      });
    }

    return {
      data: res.data as TData,
      meta: {
        total_pages: res.meta?.total_pages ?? 1,
        total_items: res.meta?.total_items ?? 0,
        current_page: res.meta?.current_page ?? 1,
        per_page: res.meta?.per_page ?? 20,
      },
      link: { next: Boolean(res.link?.next), prev: Boolean(res.link?.prev) },
      message: res.message || "",
    };
  } catch (err) {
    throw parseAdminApiError(err);
  }
}

/**
 * Converts a documented `/admin/...` path into `/api/...` so Next.js rewrites
 * proxy it to `${apiBase}/admin/...` on the same origin without CORS issues.
 */
export function resolveAdminApiPath(path: string): string {
  const trimmed = path.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/admin/")) {
    return `/api/${trimmed.slice("/admin/".length)}`;
  }
  if (trimmed.startsWith("/api/")) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `/api${trimmed}`;
  }
  return `/api/${trimmed}`;
}

export async function fetchAdminFileBlob(
  path: string,
  signal?: AbortSignal
): Promise<{
  blob: Blob;
  objectUrl: string;
  contentType: string;
}> {
  const url = resolveAdminApiPath(path);
  const token =
    typeof window !== "undefined"
      ? cookieService.getCookie("admin_token") || cookieService.getCookie("authToken")
      : null;

  const firstParty = isMarketplaceUrl(url);
  const headers: HeadersInit = firstParty ? { ...telemetryHeaders(), "ngrok-skip-browser-warning": "true" } : {};
  if (firstParty && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    let payload: Partial<AdminErrorPayload> | null = null;
    try {
      payload = (await response.json()) as Partial<AdminErrorPayload>;
    } catch {
      payload = null;
    }

    if (firstParty && response.status === 401 && typeof window !== "undefined") {
      cookieService.deleteCookie("authToken");
      cookieService.deleteCookie("admin_token");
      cookieService.deleteCookie("refreshToken");
      cookieService.deleteCookie("admin_user");
      cookieService.deleteCookie("user");
      if (!window.location.pathname.startsWith("/auth")) {
        window.location.href = "/auth/login";
      }
    }

    throw new AdminApiError({
      message: payload?.message || `Failed to load file (${response.status}).`,
      statusCode: payload?.statusCode ?? response.status,
      code:
        payload?.code ||
        (response.status === 401
          ? "AUTH_REQUIRED"
          : response.status === 403
            ? "FORBIDDEN"
            : response.status === 404
              ? "DOCUMENT_NOT_FOUND"
              : "INTERNAL_ERROR"),
      errors: Array.isArray(payload?.errors) ? payload.errors : [],
      details: payload?.details,
      requestId: response.headers.get("x-request-id") || payload?.requestId,
      timestamp: payload?.timestamp,
    });
  }

  const blob = await response.blob();
  const contentType =
    response.headers.get("content-type") ||
    blob.type ||
    "application/octet-stream";

  return {
    blob,
    objectUrl: URL.createObjectURL(blob),
    contentType,
  };
}
