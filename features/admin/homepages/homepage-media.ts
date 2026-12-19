import { ADMIN_AUTH_NOTICE_KEY } from "@/lib/axios";
import { AdminApiError, parseAdminApiError, resolveAdminApiPath } from "@/lib/admin-api";
import { cookieService } from "@/lib/cookie";
import type { AdminErrorCode, AdminErrorPayload } from "@/types/admin";
import type { HomeMedia } from "@/types/homepages";

export const MAX_HOME_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MiB

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

export interface ImageValidationResult {
  ok: boolean;
  error?: string;
  width?: number;
  height?: number;
}

export function isSupportedImageType(file: Pick<File, "type" | "name">): boolean {
  const mime = (file.type || "").toLowerCase();
  if (ALLOWED_MIME_TYPES.has(mime)) return true;
  if (!mime || mime === "application/octet-stream") {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    return ALLOWED_EXTENSIONS.has(ext);
  }
  return false;
}

export function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof window === "undefined" || typeof URL === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const dims =
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? { width: img.naturalWidth, height: img.naturalHeight }
          : null;
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export async function validateHomepageImageFile(file: File): Promise<ImageValidationResult> {
  if (!file || file.size <= 0) {
    return { ok: false, error: "Choose a non-empty image file." };
  }
  if (file.size > MAX_HOME_IMAGE_BYTES) {
    return { ok: false, error: "File exceeds the 5 MiB upload limit." };
  }
  if (!isSupportedImageType(file)) {
    return { ok: false, error: "Only JPG, JPEG, PNG, and WebP images are supported." };
  }
  const dims = await readImageDimensions(file);
  if (!dims) {
    return { ok: false, error: "This image file could not be decoded. Save it again as JPG, PNG, or WebP." };
  }
  return { ok: true, width: dims.width, height: dims.height };
}

/**
 * Classifies how an image URL should be loaded in the admin panel:
 * - "admin": relative `/admin/...` route requiring `AuthenticatedImage` / admin token
 * - "public": `/user/...` route proxied via `/api/user/...` without sending admin credentials
 * - "external": explicit http(s) URL (no admin token)
 */
export function classifyMediaSource(
  rawUrl: string | null | undefined
): { kind: "none" | "admin" | "public" | "external"; src: string | null } {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return { kind: "none", src: null };
  if (/^https?:\/\//i.test(trimmed)) {
    return { kind: "external", src: trimmed };
  }
  if (trimmed.startsWith("/admin/")) {
    return { kind: "admin", src: trimmed };
  }
  if (trimmed.startsWith("/user/")) {
    return { kind: "public", src: `/api${trimmed}` };
  }
  if (trimmed.startsWith("/api/user/")) {
    return { kind: "public", src: trimmed };
  }
  if (trimmed.startsWith("/api/")) {
    return { kind: "admin", src: trimmed };
  }
  return { kind: "admin", src: trimmed };
}

function handleAdmin401(payload: Partial<AdminErrorPayload> | null) {
  if (typeof window === "undefined") return;
  if (
    payload?.code &&
    ["SESSION_EXPIRED", "SESSION_INVALID", "ACCOUNT_INACTIVE"].includes(payload.code)
  ) {
    try {
      sessionStorage.setItem(
        ADMIN_AUTH_NOTICE_KEY,
        payload.message || "Your session has ended. Please log in again."
      );
    } catch {}
  }
  if (window.location.pathname.startsWith("/auth")) return;
  cookieService.deleteCookie("authToken");
  cookieService.deleteCookie("admin_token");
  cookieService.deleteCookie("refreshToken");
  cookieService.deleteCookie("admin_user");
  cookieService.deleteCookie("user");
  window.location.href = "/auth/login";
}

/**
 * Dedicated authenticated multipart uploader for `POST /admin/homepages/media`
 * (proxied through `/api/homepages/media`). Lets the browser set the multipart boundary.
 */
export function uploadHomepageMedia(
  file: File,
  options?: {
    signal?: AbortSignal;
    onProgress?: (percent: number) => void;
  }
): Promise<{ data: HomeMedia; message: string }> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", resolveAdminApiPath("/admin/homepages/media"), true);
    xhr.setRequestHeader("ngrok-skip-browser-warning", "true");

    const token =
      typeof window !== "undefined"
        ? cookieService.getCookie("admin_token") || cookieService.getCookie("authToken")
        : null;
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    const onAbort = () => {
      xhr.abort();
      reject(
        new AdminApiError({
          message: "Upload cancelled.",
          statusCode: 0,
          code: "UPLOAD_ABORTED" as AdminErrorCode,
        })
      );
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options?.onProgress) {
        const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        options.onProgress(pct);
      }
    };

    xhr.onload = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      let parsedBody: Partial<AdminErrorPayload> | { status: true; data: HomeMedia; message?: string } | null = null;
      try {
        parsedBody = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsedBody = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsedBody?.status !== false) {
        const media = parsedBody?.status === true ? parsedBody.data : null;
        if (!media?.id || !media.mimeType || !media.width || !media.height) {
          reject(
            new AdminApiError({
              message: "The upload server returned an invalid image response. Please retry.",
              statusCode: 502,
              code: "INTERNAL_ERROR",
            })
          );
          return;
        }
        resolve({
          data: media,
          message: parsedBody?.message || "Image uploaded.",
        });
        return;
      }

      const errPayload = parsedBody?.status === true ? null : parsedBody;
      if (xhr.status === 401) {
        handleAdmin401(errPayload);
      }

      const fallbackMessage =
        xhr.status === 413
          ? "This image is too large. Maximum allowed size is 5 MiB."
          : xhr.status === 403
            ? "You need homepage.content.manage permission to upload images."
            : xhr.status === 401
              ? "Please log in to continue."
              : "Failed to upload image.";

      reject(
        new AdminApiError({
          message: errPayload?.message || fallbackMessage,
          statusCode: errPayload?.statusCode ?? xhr.status,
          code: (errPayload?.code ||
            (xhr.status === 413
              ? "FILE_TOO_LARGE"
              : xhr.status === 401
                ? "AUTH_REQUIRED"
                : xhr.status === 403
                  ? "FORBIDDEN"
                  : "INTERNAL_ERROR")) as AdminErrorCode,
          errors: Array.isArray(errPayload?.errors) ? errPayload.errors : [],
          details: errPayload?.details,
          requestId: errPayload?.requestId,
          timestamp: errPayload?.timestamp,
        })
      );
    };

    xhr.onerror = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      reject(
        parseAdminApiError(
          new AdminApiError({
            message: "Network error while uploading image. Please retry.",
            statusCode: 0,
            code: "NETWORK_ERROR",
          })
        )
      );
    };

    xhr.ontimeout = () => {
      options?.signal?.removeEventListener("abort", onAbort);
      reject(
        new AdminApiError({
          message: "Upload timed out. Check your connection before retrying.",
          statusCode: 0,
          code: "NETWORK_ERROR",
        })
      );
    };

    xhr.timeout = 120_000;
    xhr.send(formData);
  });
}
