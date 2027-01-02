/** Most specific prefix first: the first match wins. */
const MODULE_TITLES: [prefix: string, title: string][] = [
  ["/admin/sellers/", "Seller KYC Review"],
  ["/admin/sellers", "Seller KYC"],
  ["/admin/warehouses", "Warehouses & Same-Day"],
  ["/admin/catalog/products/", "Product Details"],
  ["/admin/catalog/products", "Products"],
  ["/admin/catalog/brand-access", "Brand Access Requests"],
  ["/admin/catalog/brand-requests", "Brand Requests"],
  ["/admin/catalog/category-requests", "Category Requests"],
  ["/admin/catalog/brands/", "Brand Details"],
  ["/admin/catalog/brands", "Brands"],
  ["/admin/catalog/categories", "Categories"],
  ["/admin/catalog/size-groups", "Size Groups"],
  ["/admin/catalog", "Catalog"],
  ["/admin/orders/", "Order Details"],
  ["/admin/orders", "Orders"],
  ["/admin/returns/", "Return Details"],
  ["/admin/returns", "Returns"],
  ["/admin/refunds", "Refunds"],
  ["/admin/deliveries/", "Delivery Details"],
  ["/admin/deliveries", "Deliveries"],
  ["/admin/riders/", "Rider Details"],
  ["/admin/riders", "Riders"],
  ["/admin/payouts/settlements", "Seller Settlements"],
  ["/admin/payouts/", "Payout Details"],
  ["/admin/payouts", "Payouts"],
  ["/admin/customers/", "Customer Details"],
  ["/admin/support", "Support tickets"],
  ["/admin/customers", "Customers"],
  ["/admin/notifications/channels", "Notification Channels"],
  ["/admin/notifications/templates/new", "New Template"],
  ["/admin/notifications/templates/", "Edit Template"],
  ["/admin/notifications/templates", "Notification Templates"],
  ["/admin/notifications/automations", "Notification Automations"],
  ["/admin/notifications/sla-reminders", "SLA Reminders"],
  ["/admin/notifications/campaigns/new", "New Campaign"],
  ["/admin/notifications/campaigns/", "Campaign Details"],
  ["/admin/notifications/campaigns", "Notification Campaigns"],
  ["/admin/notifications/messages", "Message Log"],
  ["/admin/notifications", "Notifications"],
  ["/admin/homepages/app/versions", "App Version History"],
  ["/admin/homepages/web/versions", "Website Version History"],
  ["/admin/homepages/app", "App Homepage Editor"],
  ["/admin/homepages/web", "Website Homepage Editor"],
  ["/admin/homepages/banners", "Homepage Banners"],
  ["/admin/homepages/collections", "Homepage Collections"],
  ["/admin/homepages/campaigns", "Homepage Campaigns"],
  ["/admin/homepages/tabs", "App Homepage Tabs"],
  ["/admin/homepages/delivery-settings", "Delivery Settings"],
  ["/admin/homepages", "Homepage"],
  ["/admin/settings/commission", "Commission Rules"],
  ["/admin/settings/tax", "GST Rules"],
  ["/admin/settings/statutory", "TCS / TDS Rates"],
  ["/admin/settings/quick-delivery", "Quick Delivery"],
  ["/admin/settings/cache", "Cache"],
  ["/admin/settings/api-monitoring", "API Monitoring"],
  ["/admin/settings", "Settings"],
  ["/admin/team/admins/", "Admin Details"],
  ["/admin/team/admins", "Admins"],
  ["/admin/team/roles", "Roles & Permissions"],
  ["/admin/team/audit-logs", "Audit Log"],
  ["/admin/team", "Team"],
  ["/admin/profile", "Admin Profile"],
  ["/auth", "Authentication"],
];

export function getModuleTitle(pathname: string): string {
  const path = (pathname || "").toLowerCase();

  if (path === "/admin/dashboard" || path === "/admin") return "Dashboard";

  const match = MODULE_TITLES.find(([prefix]) => path.startsWith(prefix));
  return match ? match[1] : "Ad2Ship Admin";
}

export function getPageTitle(pathname: string): string {
  const moduleTitle = getModuleTitle(pathname);
  return moduleTitle === "Ad2Ship Admin" ? moduleTitle : `${moduleTitle} · Ad2Ship Admin`;
}
