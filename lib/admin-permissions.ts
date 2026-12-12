export type AdminPermission =
  | "seller.kyc.read"
  | "seller.kyc.review"
  | "seller.kyc.approve"
  | "warehouse.same_day.manage"
  | "catalog.qc";

export const ADMIN_PERMISSIONS = {
  SELLER_KYC_READ: "seller.kyc.read" as AdminPermission,
  SELLER_KYC_REVIEW: "seller.kyc.review" as AdminPermission,
  SELLER_KYC_APPROVE: "seller.kyc.approve" as AdminPermission,
  WAREHOUSE_SAME_DAY_MANAGE: "warehouse.same_day.manage" as AdminPermission,
  CATALOG_QC: "catalog.qc" as AdminPermission,
};

function normalizeRoleName(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

export function isSuperAdmin(user: any): boolean {
  if (!user) return false;
  if (user?.capabilities?.isSuperAdmin === true) return true;

  const perms: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
  if (perms.includes("*")) return true;

  const primaryRole = normalizeRoleName(user?.role || user?.department);
  if (primaryRole === "SUPER_ADMIN" || primaryRole === "SUPERADMIN") return true;

  if (Array.isArray(user?.roles)) {
    return user.roles.some((r: unknown) => {
      const n = normalizeRoleName(r);
      return n === "SUPER_ADMIN" || n === "SUPERADMIN";
    });
  }

  return false;
}

export function hasAdminPermission(
  user: any,
  required: AdminPermission | AdminPermission[]
): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;

  const perms: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
  const reqList = Array.isArray(required) ? required : [required];

  return reqList.some((p) => perms.includes(p));
}
