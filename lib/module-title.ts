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
  ["/admin/payouts/", "Payout Details"],
  ["/admin/payouts", "Payouts"],
  ["/admin/customers/", "Customer Details"],
  ["/admin/customers", "Customers"],
  ["/admin/settings/commission", "Commission Rules"],
  ["/admin/settings/tax", "GST Rules"],
  ["/admin/settings/statutory", "TCS / TDS Rates"],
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
