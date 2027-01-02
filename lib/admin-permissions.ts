export type AdminPermission =
  | "seller.kyc.read"
  | "seller.kyc.review"
  | "seller.kyc.approve"
  | "inventory.correct"
  | "seller.manage"
  | "warehouse.same_day.manage"
  | "delivery.manage"
  | "catalog.qc"
  | "catalog.taxonomy.manage"
  | "order.manage"
  | "refund.approve"
  | "payout.release"
  | "settings.manage"
  | "customer.read"
  | "customer.manage"
  | "admin.manage"
  | "checkout.read"
  | "checkout.manage"
  | "coupon.review"
  | "coupon.read"
  | "coupon.manage"
  | "homepage.read"
  | "homepage.manage"
  | "homepage.content.manage"
  | "homepage.publish"
  | "notification.read"
  | "notification.manage"
  | "notification.send"
  | "notification.channels.manage";

export const ADMIN_PERMISSIONS = {
  SELLER_KYC_READ: "seller.kyc.read" as AdminPermission,
  SELLER_KYC_REVIEW: "seller.kyc.review" as AdminPermission,
  SELLER_KYC_APPROVE: "seller.kyc.approve" as AdminPermission,
  /** Suspend / reactivate sellers, block / unblock listings. */
  INVENTORY_CORRECT: "inventory.correct" as AdminPermission,
  SELLER_MANAGE: "seller.manage" as AdminPermission,
  WAREHOUSE_SAME_DAY_MANAGE: "warehouse.same_day.manage" as AdminPermission,
  /** Riders, their cash, and delivery trips. */
  DELIVERY_MANAGE: "delivery.manage" as AdminPermission,
  CATALOG_QC: "catalog.qc" as AdminPermission,
  /** Categories, attributes, size groups and brands. */
  TAXONOMY_MANAGE: "catalog.taxonomy.manage" as AdminPermission,
  ORDER_MANAGE: "order.manage" as AdminPermission,
  REFUND_APPROVE: "refund.approve" as AdminPermission,
  /** Payouts and the seller ledger. */
  PAYOUT_RELEASE: "payout.release" as AdminPermission,
  SETTINGS_MANAGE: "settings.manage" as AdminPermission,
  CUSTOMER_READ: "customer.read" as AdminPermission,
  CUSTOMER_MANAGE: "customer.manage" as AdminPermission,
  /** Team members, roles and the audit log. */
  ADMIN_MANAGE: "admin.manage" as AdminPermission,
  /** Delivery and COD fees, tax choices of checkout. */
  CHECKOUT_READ: "checkout.read" as AdminPermission,
  CHECKOUT_MANAGE: "checkout.manage" as AdminPermission,
  /** Coupons with their budgets, seller agreements and reports. */
  COUPON_REVIEW: "coupon.review" as AdminPermission,
  COUPON_READ: "coupon.read" as AdminPermission,
  COUPON_MANAGE: "coupon.manage" as AdminPermission,
  /** App & website homepage editor, library, tabs and delivery settings. */
  HOMEPAGE_READ: "homepage.read" as AdminPermission,
  HOMEPAGE_MANAGE: "homepage.manage" as AdminPermission,
  HOMEPAGE_CONTENT: "homepage.content.manage" as AdminPermission,
  HOMEPAGE_PUBLISH: "homepage.publish" as AdminPermission,
  /** Notifications: channels, templates, automations, campaigns and message log. */
  NOTIFICATION_READ: "notification.read" as AdminPermission,
  NOTIFICATION_MANAGE: "notification.manage" as AdminPermission,
  NOTIFICATION_SEND: "notification.send" as AdminPermission,
  NOTIFICATION_CHANNELS_MANAGE: "notification.channels.manage" as AdminPermission,
};

/**
 * The permission each admin route needs, most specific prefix first. The sidebar and the
 * route guard both read this, so a link is shown exactly when its page can be opened.
 */
export const ADMIN_ROUTE_PERMISSIONS: { prefix: string; permission: AdminPermission }[] = [
  { prefix: "/admin/sellers", permission: ADMIN_PERMISSIONS.SELLER_KYC_READ },
  { prefix: "/admin/warehouses", permission: ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE },
  { prefix: "/admin/deliveries", permission: ADMIN_PERMISSIONS.DELIVERY_MANAGE },
  { prefix: "/admin/riders", permission: ADMIN_PERMISSIONS.DELIVERY_MANAGE },
  { prefix: "/admin/catalog/brands", permission: ADMIN_PERMISSIONS.TAXONOMY_MANAGE },
  { prefix: "/admin/catalog/categories", permission: ADMIN_PERMISSIONS.TAXONOMY_MANAGE },
  { prefix: "/admin/catalog/size-groups", permission: ADMIN_PERMISSIONS.TAXONOMY_MANAGE },
  { prefix: "/admin/catalog", permission: ADMIN_PERMISSIONS.CATALOG_QC },
  { prefix: "/admin/orders", permission: ADMIN_PERMISSIONS.ORDER_MANAGE },
  { prefix: "/admin/returns", permission: ADMIN_PERMISSIONS.ORDER_MANAGE },
  { prefix: "/admin/refunds", permission: ADMIN_PERMISSIONS.REFUND_APPROVE },
  { prefix: "/admin/payouts", permission: ADMIN_PERMISSIONS.PAYOUT_RELEASE },
  { prefix: "/admin/support", permission: ADMIN_PERMISSIONS.CUSTOMER_MANAGE },
  { prefix: "/admin/customers", permission: ADMIN_PERMISSIONS.CUSTOMER_READ },
  { prefix: "/admin/coupons", permission: ADMIN_PERMISSIONS.COUPON_READ },
  { prefix: "/admin/coupon-reports", permission: ADMIN_PERMISSIONS.COUPON_READ },
  { prefix: "/admin/homepages", permission: ADMIN_PERMISSIONS.HOMEPAGE_READ },
  { prefix: "/admin/notifications/templates/new", permission: ADMIN_PERMISSIONS.NOTIFICATION_MANAGE },
  { prefix: "/admin/notifications/campaigns/new", permission: ADMIN_PERMISSIONS.NOTIFICATION_SEND },
  { prefix: "/admin/notifications/channels", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  { prefix: "/admin/notifications/templates", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  { prefix: "/admin/notifications/automations", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  // Viewing needs notification.read; saving needs notification.manage (checked on the screen).
  { prefix: "/admin/notifications/sla-reminders", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  { prefix: "/admin/notifications/campaigns", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  { prefix: "/admin/notifications/messages", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  { prefix: "/admin/notifications", permission: ADMIN_PERMISSIONS.NOTIFICATION_READ },
  { prefix: "/admin/settings/checkout", permission: ADMIN_PERMISSIONS.CHECKOUT_READ },
  { prefix: "/admin/settings", permission: ADMIN_PERMISSIONS.SETTINGS_MANAGE },
  { prefix: "/admin/team", permission: ADMIN_PERMISSIONS.ADMIN_MANAGE },
];

/** The permission a path needs, or null when any signed-in admin may open it. */
export function getRequiredPermission(pathname: string): AdminPermission | null {
  const path = pathname.toLowerCase();
  const match = ADMIN_ROUTE_PERMISSIONS.find(
    (r) => path === r.prefix || path.startsWith(`${r.prefix}/`)
  );
  return match?.permission ?? null;
}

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
