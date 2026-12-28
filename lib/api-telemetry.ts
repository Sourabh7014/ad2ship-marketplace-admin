import { API_BASE_URL } from "./api-config";

// Match known routes only. Values from the URL never become header values.
const screens = {
  "/admin": "DASHBOARD",
  "/admin/catalog": "CATALOG",
  "/admin/catalog/brand-access": "CATALOG_BRAND_ACCESS",
  "/admin/catalog/brand-requests": "CATALOG_BRAND_REQUESTS",
  "/admin/catalog/brands": "CATALOG_BRANDS",
  "/admin/catalog/brands/:id": "CATALOG_BRANDS_DETAILS",
  "/admin/catalog/categories": "CATALOG_CATEGORIES",
  "/admin/catalog/category-requests": "CATALOG_CATEGORY_REQUESTS",
  "/admin/catalog/products": "CATALOG_PRODUCTS",
  "/admin/catalog/products/:id": "PRODUCT_DETAILS",
  "/admin/catalog/size-groups": "CATALOG_SIZE_GROUPS",
  "/admin/coupon-reports": "COUPON_REPORTS",
  "/admin/coupons": "COUPONS",
  "/admin/coupons/:id": "COUPONS_DETAILS",
  "/admin/customers": "CUSTOMERS",
  "/admin/customers/:id": "CUSTOMER_DETAILS",
  "/admin/dashboard": "DASHBOARD",
  "/admin/deliveries": "DELIVERIES",
  "/admin/deliveries/:id": "DELIVERY_DETAILS",
  "/admin/homepages": "HOMEPAGES",
  "/admin/homepages/app": "HOMEPAGES_APP",
  "/admin/homepages/app/versions": "HOMEPAGES_APP_VERSIONS",
  "/admin/homepages/banners": "HOMEPAGES_BANNERS",
  "/admin/homepages/campaigns": "HOMEPAGES_CAMPAIGNS",
  "/admin/homepages/collections": "HOMEPAGES_COLLECTIONS",
  "/admin/homepages/delivery-settings": "HOMEPAGES_DELIVERY_SETTINGS",
  "/admin/homepages/tabs": "HOMEPAGES_TABS",
  "/admin/homepages/web": "HOMEPAGES_WEB",
  "/admin/homepages/web/versions": "HOMEPAGES_WEB_VERSIONS",
  "/admin/notifications": "NOTIFICATIONS",
  "/admin/notifications/automations": "NOTIFICATIONS_AUTOMATIONS",
  "/admin/notifications/campaigns": "NOTIFICATIONS_CAMPAIGNS",
  "/admin/notifications/campaigns/:id": "NOTIFICATIONS_CAMPAIGNS_DETAILS",
  "/admin/notifications/campaigns/:id/edit": "NOTIFICATIONS_CAMPAIGNS_DETAILS_EDIT",
  "/admin/notifications/campaigns/new": "NOTIFICATIONS_CAMPAIGNS_NEW",
  "/admin/notifications/channels": "NOTIFICATIONS_CHANNELS",
  "/admin/notifications/messages": "NOTIFICATIONS_MESSAGES",
  "/admin/notifications/sla-reminders": "NOTIFICATIONS_SLA_REMINDERS",
  "/admin/notifications/templates": "NOTIFICATIONS_TEMPLATES",
  "/admin/notifications/templates/:id": "NOTIFICATIONS_TEMPLATES_DETAILS",
  "/admin/notifications/templates/new": "NOTIFICATIONS_TEMPLATES_NEW",
  "/admin/orders": "ORDERS",
  "/admin/orders/:id": "ORDER_DETAILS",
  "/admin/payouts": "PAYOUTS",
  "/admin/payouts/:id": "PAYOUT_DETAILS",
  "/admin/payouts/settlements": "PAYOUTS_SETTLEMENTS",
  "/admin/profile": "PROFILE",
  "/admin/refunds": "REFUNDS",
  "/admin/returns": "RETURNS",
  "/admin/returns/:id": "RETURN_DETAILS",
  "/admin/riders": "RIDERS",
  "/admin/riders/:id": "RIDER_DETAILS",
  "/admin/sellers": "SELLERS",
  "/admin/sellers/:id": "SELLER_DETAILS",
  "/admin/settings": "SETTINGS",
  "/admin/settings/api-monitoring": "API_MONITORING",
  "/admin/settings/cache": "SETTINGS_CACHE",
  "/admin/settings/checkout": "SETTINGS_CHECKOUT",
  "/admin/settings/commission": "SETTINGS_COMMISSION",
  "/admin/settings/quick-delivery": "SETTINGS_QUICK_DELIVERY",
  "/admin/settings/statutory": "SETTINGS_STATUTORY",
  "/admin/settings/tax": "SETTINGS_TAX",
  "/admin/team": "TEAM",
  "/admin/team/admins": "TEAM_ADMINS",
  "/admin/team/admins/:id": "ADMIN_DETAILS",
  "/admin/team/audit-logs": "TEAM_AUDIT_LOGS",
  "/admin/team/roles": "TEAM_ROLES",
  "/admin/warehouses": "WAREHOUSES",
  "/auth/login": "LOGIN",
  "/auth/verify-otp": "VERIFY_OTP"
} as const;

type Screen = (typeof screens)[keyof typeof screens] | "HOMEPAGE_PREVIEW";
const routes = Object.entries(screens).filter(([route]) => route.includes(':id')).map(([route, label]) => ({
  pattern: new RegExp("^" + route.replace(":id", "[^/]+") + "/?$"),
  label,
}));

export function screenForPath(pathname: string): Screen | undefined {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  if (Object.hasOwn(screens, path)) return screens[path as keyof typeof screens];
  return routes.find(({ pattern }) => pattern.test(path))?.label;
}

const version = process.env.NEXT_PUBLIC_APP_VERSION?.trim();
const validVersion = version && /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[a-zA-Z]{1,10}(?:\.\d{1,4})?)?(?:\+\d{1,8})?$/.test(version);

export function telemetryHeaders(explicit?: Screen): Record<string, string> {
  const screen = explicit ?? (typeof window !== "undefined" ? screenForPath(window.location.pathname) : undefined);
  return {
    "X-Client": "ADMIN",
    "X-Platform": "WEB",
    ...(validVersion ? { "X-App-Version": version } : {}),
    ...(screen ? { "X-Screen": screen } : {}),
  };
}

// Check the resolved URL, including any per-request base URL override.
export function isMarketplaceUrl(url: string): boolean {
  try {
    const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
    const target = new URL(url, origin);
    if (target.origin === origin && /^\/(?:api|catalog-api|seller-api)(?:\/|$)/.test(target.pathname)) return true;
    if (!API_BASE_URL) return false;
    const base = new URL(API_BASE_URL.replace(/\/api\/?$/, ""), origin);
    const prefix = base.pathname.replace(/\/+$/, "");
    return target.origin === base.origin && target.pathname.startsWith(prefix + "/");
  } catch {
    return false;
  }
}
