import {
  LayoutGrid,
  ShieldCheck,
  Warehouse,
  PackageCheck,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";

export interface NavSubItem {
  title: string;
  url: string;
}

export interface NavGroupItem {
  title: string;
  url?: string;
  icon: LucideIcon;
  items?: NavSubItem[];
}

export function buildAdminNavItems(user: any): NavGroupItem[] {
  if (!user) {
    return [{ title: "Dashboard", url: "/admin/dashboard", icon: LayoutGrid }];
  }

  const canKycRead = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
  const canWarehouse = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE
  );
  const canCatalogQc = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);

  const navItems: (NavGroupItem | false)[] = [
    {
      title: "Dashboard",
      url: "/admin/dashboard",
      icon: LayoutGrid,
    },
    canKycRead && {
      title: "Seller KYC",
      url: "/admin/sellers",
      icon: ShieldCheck,
    },
    canWarehouse && {
      title: "Warehouses",
      url: "/admin/warehouses",
      icon: Warehouse,
    },
    canCatalogQc && {
      title: "Catalog",
      icon: PackageCheck,
      items: [
        { title: "Products", url: "/admin/catalog/products" },
        { title: "Brand Access", url: "/admin/catalog/brand-access" },
        { title: "Brand Requests", url: "/admin/catalog/brand-requests" },
        { title: "Category Requests", url: "/admin/catalog/category-requests" },
      ],
    },
  ];

  return navItems.filter(Boolean) as NavGroupItem[];
}

export function buildAdminSidebarNavItems(user: any): NavGroupItem[] {
  return buildAdminNavItems(user);
}
