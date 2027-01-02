import {
  LayoutGrid,
  ShieldCheck,
  Warehouse,
  Bike,
  Bell,
  PackageCheck,
  ShoppingCart,
  Wallet,
  Users,
  MessagesSquare,
  Settings2,
  TicketPercent,
  LayoutTemplate,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { getRequiredPermission, hasAdminPermission } from "@/lib/admin-permissions";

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

/** Every admin module. Links the user may not open are dropped in buildAdminNavItems. */
const ADMIN_NAV: NavGroupItem[] = [
  { title: "Dashboard", url: "/admin/dashboard", icon: LayoutGrid },
  { title: "Seller KYC", url: "/admin/sellers", icon: ShieldCheck },
  { title: "Warehouses", url: "/admin/warehouses", icon: Warehouse },
  {
    title: "Catalog",
    icon: PackageCheck,
    items: [
      { title: "Products", url: "/admin/catalog/products" },
      { title: "Brand Access", url: "/admin/catalog/brand-access" },
      { title: "Brand Requests", url: "/admin/catalog/brand-requests" },
      { title: "Category Requests", url: "/admin/catalog/category-requests" },
      { title: "Brands", url: "/admin/catalog/brands" },
      { title: "Categories", url: "/admin/catalog/categories" },
      { title: "Size Groups", url: "/admin/catalog/size-groups" },
    ],
  },
  {
    title: "Orders",
    icon: ShoppingCart,
    items: [
      { title: "Orders", url: "/admin/orders" },
      { title: "Returns", url: "/admin/returns" },
      { title: "Refunds", url: "/admin/refunds" },
    ],
  },
  {
    title: "Delivery",
    icon: Bike,
    items: [
      { title: "Deliveries", url: "/admin/deliveries" },
      { title: "Riders", url: "/admin/riders" },
    ],
  },
  {
    title: "Coupons",
    icon: TicketPercent,
    items: [
      { title: "Coupons", url: "/admin/coupons" },
      { title: "Reports", url: "/admin/coupon-reports" },
    ],
  },
  {
    title: "Homepage",
    icon: LayoutTemplate,
    items: [
      { title: "Overview", url: "/admin/homepages" },
      { title: "App Editor", url: "/admin/homepages/app" },
      { title: "Website Editor", url: "/admin/homepages/web" },
      { title: "Banners", url: "/admin/homepages/banners" },
      { title: "Collections", url: "/admin/homepages/collections" },
      { title: "Campaigns", url: "/admin/homepages/campaigns" },
      { title: "App Tabs", url: "/admin/homepages/tabs" },
      { title: "Delivery Settings", url: "/admin/homepages/delivery-settings" },
    ],
  },
  process.env.NODE_ENV === "development"
    ? {
        title: "Payouts",
        icon: Wallet,
        items: [
          { title: "Seller payouts", url: "/admin/payouts" },
          { title: "Settlement demo", url: "/admin/payouts/settlements" },
        ],
      }
    : { title: "Payouts", url: "/admin/payouts", icon: Wallet },
  { title: "Support tickets", url: "/admin/support", icon: MessagesSquare },
  { title: "Customers", url: "/admin/customers", icon: Users },
  {
    title: "Notifications",
    icon: Bell,
    items: [
      { title: "Channels", url: "/admin/notifications/channels" },
      { title: "Templates", url: "/admin/notifications/templates" },
      { title: "Automations", url: "/admin/notifications/automations" },
      { title: "SLA Reminders", url: "/admin/notifications/sla-reminders" },
      { title: "Campaigns", url: "/admin/notifications/campaigns" },
      { title: "Message Log", url: "/admin/notifications/messages" },
    ],
  },
  {
    title: "Settings",
    icon: Settings2,
    items: [
      { title: "Commission Rules", url: "/admin/settings/commission" },
      { title: "GST Rules", url: "/admin/settings/tax" },
      { title: "TCS / TDS Rates", url: "/admin/settings/statutory" },
      { title: "Checkout Fees", url: "/admin/settings/checkout" },
      { title: "Quick Delivery", url: "/admin/settings/quick-delivery" },
      { title: "Cache", url: "/admin/settings/cache" },
      { title: "API Monitoring", url: "/admin/settings/api-monitoring" },
    ],
  },
  {
    title: "Team",
    icon: UserCog,
    items: [
      { title: "Admins", url: "/admin/team/admins" },
      { title: "Roles", url: "/admin/team/roles" },
      { title: "Audit Log", url: "/admin/team/audit-logs" },
    ],
  },
];

function canOpen(user: any, url: string): boolean {
  const required = getRequiredPermission(url);
  return !required || hasAdminPermission(user, required);
}

export function buildAdminNavItems(user: any): NavGroupItem[] {
  if (!user) {
    return [{ title: "Dashboard", url: "/admin/dashboard", icon: LayoutGrid }];
  }

  const out: NavGroupItem[] = [];
  for (const item of ADMIN_NAV) {
    if (item.items) {
      const items = item.items.filter((sub) => canOpen(user, sub.url));
      if (items.length > 0) out.push({ ...item, items });
    } else if (item.url && canOpen(user, item.url)) {
      out.push(item);
    }
  }
  return out;
}

export function buildAdminSidebarNavItems(user: any): NavGroupItem[] {
  return buildAdminNavItems(user);
}


