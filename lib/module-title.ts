export function getModuleTitle(pathname: string): string {
  const path = (pathname || "").toLowerCase();

  if (path === "/admin/dashboard" || path === "/admin") return "Dashboard";
  if (path.startsWith("/admin/sellers/")) return "Seller KYC Review";
  if (path.startsWith("/admin/sellers")) return "Seller KYC";
  if (path.startsWith("/admin/warehouses")) return "Warehouses & Same-Day";
  if (path.startsWith("/admin/catalog/products/")) return "Product Details";
  if (path.startsWith("/admin/catalog/products")) return "Products";
  if (path.startsWith("/admin/catalog/brand-access")) return "Brand Access Requests";
  if (path.startsWith("/admin/catalog/brand-requests")) return "Brand Requests";
  if (path.startsWith("/admin/catalog/category-requests")) return "Category Requests";
  if (path.startsWith("/admin/catalog")) return "Catalog";
  if (path.startsWith("/admin/profile")) return "Admin Profile";
  if (path.startsWith("/auth")) return "Authentication";

  return "Ad2Ship Admin";
}

export function getPageTitle(pathname: string): string {
  const moduleTitle = getModuleTitle(pathname);
  return moduleTitle === "Ad2Ship Admin" ? moduleTitle : `${moduleTitle} · Ad2Ship Admin`;
}
