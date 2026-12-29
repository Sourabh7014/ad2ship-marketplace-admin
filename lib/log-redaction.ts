/**
 * What the API client's debug logs may print. Sign-in requests and answers (mobile number,
 * one-time code, session token) and the Authorization header are never logged.
 */

const SIGN_IN_PATH = /(^|\/)auth\//;

export function redactForLog(url: string | null | undefined, body: unknown): unknown {
  if (SIGN_IN_PATH.test(String(url ?? ""))) return "[sign-in data hidden]";
  if (url?.includes("/settings/quick-drop/availability")) return "[location check hidden]";
  return body;
}

/** Request headers without Authorization / cookies. */
export function headersForLog(headers: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!headers || typeof headers !== "object") return out;
  const source =
    typeof (headers as { toJSON?: () => unknown }).toJSON === "function"
      ? ((headers as { toJSON: () => unknown }).toJSON() as Record<string, unknown>)
      : (headers as Record<string, unknown>);
  for (const [key, value] of Object.entries(source ?? {})) {
    if (/^(authorization|cookie)$/i.test(key)) out[key] = "[hidden]";
    else out[key] = value;
  }
  return out;
}
