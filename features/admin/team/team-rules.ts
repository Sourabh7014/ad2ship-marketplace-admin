/**
 * Pure rules for the Team "Add admin" / "Edit admin" form (admin-form-dialog.tsx).
 * No React, no network (tested in features/admin/team/__tests__/team-rules.test.ts).
 *
 * Every admin signs in with a one-time code sent by SMS to their mobile, so:
 * - a new admin needs a valid mobile;
 * - an admin who can sign in (status ACTIVE) cannot have their mobile removed;
 * - an older admin without a mobile can get one through this same form (admin.manage);
 * - a changed number is unverified until that admin signs in with it (the backend resets
 *   isMobileVerified; this form never marks a number verified).
 * Email stays a contact field: it is never used to deliver a code.
 */

import { normalizeIndianMobile } from "@/lib/indian-mobile";

export interface AdminFormValues {
  name: string;
  email: string;
  mobile: string;
  roleId: string;
}

export interface AdminFormOriginal {
  name: string;
  email: string;
  mobile: string | null;
  status: string;
  role: { id: string } | null;
}

export type AdminFormProblem =
  | "name_required"
  | "email_invalid"
  | "role_required"
  | "mobile_required"
  | "mobile_invalid"
  | "mobile_required_for_login";

export interface AdminCreateBody {
  name: string;
  email: string;
  roleId: string;
  mobile: string;
}

export interface AdminUpdateBody {
  name?: string;
  email?: string;
  /** null is never sent for an admin who can sign in. */
  mobile?: string | null;
  roleId?: string;
}

export type AdminFormResult<B> =
  | { ok: true; body: B; mobileChanged: boolean }
  | { ok: false; errors: Partial<Record<keyof AdminFormValues, AdminFormProblem>> };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An admin whose account can sign in (and so needs a mobile for SMS codes). */
export function canSignIn(status: string | null | undefined): boolean {
  return String(status ?? "").toUpperCase() === "ACTIVE";
}

/** A stored mobile the backend can send a code to. */
export function hasUsableMobile(mobile: string | null | undefined): boolean {
  return normalizeIndianMobile(mobile) !== null;
}

/** Same number in any format ("+91 98765 43210" and "9876543210")? */
export function sameMobile(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeIndianMobile(a);
  const nb = normalizeIndianMobile(b);
  if (na || nb) return na === nb;
  return (a ?? "").trim() === (b ?? "").trim();
}

/** Checks a new admin and builds the POST /admin/admins body (mobile normalised). */
export function validateNewAdmin(values: AdminFormValues): AdminFormResult<AdminCreateBody> {
  const errors: Partial<Record<keyof AdminFormValues, AdminFormProblem>> = {};
  const name = values.name.trim();
  const email = values.email.trim().toLowerCase();
  if (!name) errors.name = "name_required";
  if (!EMAIL_RE.test(email)) errors.email = "email_invalid";
  if (!values.roleId) errors.roleId = "role_required";
  const rawMobile = values.mobile.trim();
  const mobile = normalizeIndianMobile(rawMobile);
  if (!rawMobile) errors.mobile = "mobile_required";
  else if (!mobile) errors.mobile = "mobile_invalid";
  if (Object.keys(errors).length || !mobile) return { ok: false, errors };
  return { ok: true, body: { name, email, roleId: values.roleId, mobile }, mobileChanged: true };
}

/**
 * Checks an edit and builds the PATCH /admin/admins/:id body with only what changed. A cleared
 * mobile is refused for an admin who can sign in; for a switched-off admin it may be removed.
 * Role and email are only sent when they changed (a self-edit never sends a role).
 */
export function validateAdminEdit(
  values: AdminFormValues,
  original: AdminFormOriginal,
  opts: { isSelf?: boolean } = {}
): AdminFormResult<AdminUpdateBody> {
  const errors: Partial<Record<keyof AdminFormValues, AdminFormProblem>> = {};
  const name = values.name.trim();
  const email = values.email.trim().toLowerCase();
  if (!name) errors.name = "name_required";
  if (!EMAIL_RE.test(email)) errors.email = "email_invalid";
  if (!values.roleId) errors.roleId = "role_required";

  const rawMobile = values.mobile.trim();
  const mobile = normalizeIndianMobile(rawMobile);
  if (!rawMobile) {
    if (canSignIn(original.status)) errors.mobile = "mobile_required_for_login";
  } else if (!mobile) {
    errors.mobile = "mobile_invalid";
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  const body: AdminUpdateBody = {};
  if (name !== original.name) body.name = name;
  if (email !== original.email.toLowerCase()) body.email = email;
  let mobileChanged = false;
  if (!rawMobile) {
    if (original.mobile) {
      body.mobile = null;
      mobileChanged = true;
    }
  } else if (!sameMobile(mobile, original.mobile)) {
    body.mobile = mobile;
    mobileChanged = true;
  }
  if (!opts.isSelf && values.roleId !== original.role?.id) body.roleId = values.roleId;
  return { ok: true, body, mobileChanged };
}
