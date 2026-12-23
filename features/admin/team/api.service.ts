import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  AdminAccount,
  AdminAccountDetail,
  AdminRole,
  AuditLog,
  PaginatedResult,
  PermissionDef,
} from "@/types/admin";

/** admin.manage for every route. */

export interface AdminInput {
  name?: string;
  /** Contact address. Sign-in codes never go to it. */
  email?: string;
  /**
   * The admin's mobile: every sign-in code goes to it by SMS. Required on create; the form never
   * sends null for an admin who can sign in (team-rules.ts). A changed number is unverified
   * until the admin signs in with it.
   */
  mobile?: string | null;
  roleId?: string;
}

export interface RoleInput {
  /** Create only, e.g. SUPPORT_AGENT. */
  code?: string;
  name?: string;
  description?: string | null;
  /** The whole new list of permission codes. */
  permissions?: string[];
}

export const teamAdminService = {
  // ── Admins ────────────────────────────────────────────────────────────────
  listAdmins(
    query: { q?: string; status?: string; roleId?: string; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<AdminAccount>> {
    return adminListRequest<"admins", AdminAccount>({
      url: "/admins",
      listKey: "admins",
      params: { ...query, q: query.q?.trim() },
    });
  },

  getAdmin(id: string) {
    return adminRequest<AdminAccountDetail>({ method: "GET", url: `/admins/${id}` });
  },

  createAdmin(body: Required<Pick<AdminInput, "name" | "email" | "roleId">> & { mobile: string }) {
    return adminRequest<AdminAccountDetail>({
      method: "POST",
      url: "/admins",
      data: { ...body },
    });
  },

  updateAdmin(id: string, body: AdminInput) {
    return adminRequest<AdminAccountDetail>({
      method: "PATCH",
      url: `/admins/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  /** Ends all of the admin's sessions. */
  deactivateAdmin(id: string, body: { reason?: string } = {}) {
    return adminRequest<AdminAccountDetail>({
      method: "POST",
      url: `/admins/${id}/deactivate`,
      data: { reason: body.reason?.trim() },
    });
  },

  activateAdmin(id: string, body: { reason?: string } = {}) {
    return adminRequest<AdminAccountDetail>({
      method: "POST",
      url: `/admins/${id}/activate`,
      data: { reason: body.reason?.trim() },
    });
  },

  // ── Roles & permissions ───────────────────────────────────────────────────
  listPermissions() {
    return adminRequest<{ permissions: PermissionDef[] }>({
      method: "GET",
      url: "/permissions",
    });
  },

  listRoles() {
    return adminRequest<{ roles: AdminRole[] }>({ method: "GET", url: "/roles" });
  },

  createRole(body: Required<Pick<RoleInput, "code" | "name" | "permissions">> & Pick<RoleInput, "description">) {
    return adminRequest<AdminRole>({
      method: "POST",
      url: "/roles",
      data: { ...body },
    });
  },

  updateRole(id: string, body: Omit<RoleInput, "code">) {
    return adminRequest<AdminRole>({
      method: "PATCH",
      url: `/roles/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteRole(id: string) {
    return adminRequest<{ id: string }>({ method: "DELETE", url: `/roles/${id}` });
  },

  // ── Audit log ─────────────────────────────────────────────────────────────
  listAuditLogs(
    query: {
      adminId?: string;
      entityType?: string;
      entityId?: string;
      action?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<AuditLog>> {
    return adminListRequest<"logs", AuditLog>({
      url: "/audit-logs",
      listKey: "logs",
      params: {
        ...query,
        entityType: query.entityType?.trim(),
        entityId: query.entityId?.trim(),
        action: query.action?.trim(),
      },
    });
  },
};
