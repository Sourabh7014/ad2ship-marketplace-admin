"use client";

import * as React from "react";
import { cookieService } from "@/lib/cookie";
import { useUser } from "@/context/UserContext";
import authService from "./api.service";

/** Renew this long before the token expires (capped at a quarter of its lifetime). */
const MAX_LEAD_MS = 10 * 60 * 1000;
const MIN_DELAY_MS = 10 * 1000;
/** setTimeout overflows above 2^31-1 ms. */
const MAX_DELAY_MS = 2_147_483_647;
/** Another tab renewed within this window: skip, it has already replaced the token. */
const LOCK_KEY = "admin_session_refresh_at";
const LOCK_WINDOW_MS = 30 * 1000;

function readAdminToken(): string | null {
  return cookieService.getCookie("admin_token") || cookieService.getCookie("authToken") || null;
}

function readJwtTimes(token: string): { exp: number; iat: number | null } | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/"))
    ) as { exp?: unknown; iat?: unknown };
    if (typeof json.exp !== "number") return null;
    return { exp: json.exp, iat: typeof json.iat === "number" ? json.iat : null };
  } catch {
    return null;
  }
}

function msUntilRenewal(token: string): number | null {
  const times = readJwtTimes(token);
  if (!times) return null;
  const expMs = times.exp * 1000;
  if (expMs <= Date.now()) return null; // already expired: the next call answers 401
  const lifetime = times.iat ? expMs - times.iat * 1000 : MAX_LEAD_MS * 4;
  const lead = Math.min(MAX_LEAD_MS, Math.max(lifetime / 4, MIN_DELAY_MS));
  return Math.min(MAX_DELAY_MS, Math.max(expMs - Date.now() - lead, MIN_DELAY_MS));
}

function renewedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(LOCK_KEY) || 0);
    return Date.now() - at < LOCK_WINDOW_MS;
  } catch {
    return false;
  }
}

/**
 * Calls POST /admin/auth/refresh shortly before the admin token expires and stores the new
 * token. Renders nothing. Tabs share the token cookie, so a tab that finds another tab has
 * just renewed it only reschedules.
 */
export function AdminSessionKeeper() {
  const { updateUser } = useUser();
  const [cycle, setCycle] = React.useState(0);

  React.useEffect(() => {
    const token = readAdminToken();
    const delay = token ? msUntilRenewal(token) : null;
    if (delay === null) return;

    const timer = setTimeout(async () => {
      const current = readAdminToken();
      // Another tab may have renewed: the cookie then holds a token with a later expiry.
      if (!current || current !== token || renewedRecently()) {
        setCycle((c) => c + 1);
        return;
      }
      try {
        localStorage.setItem(LOCK_KEY, String(Date.now()));
      } catch {}
      try {
        const { admin, token: next } = await authService.refreshSession();
        cookieService.setCookie("admin_token", next);
        cookieService.setCookie("authToken", next);
        if (admin) updateUser(admin);
      } catch (err) {
        console.warn("Admin session renewal failed:", err);
      }
      setCycle((c) => c + 1);
    }, delay);

    return () => clearTimeout(timer);
  }, [cycle, updateUser]);

  return null;
}
