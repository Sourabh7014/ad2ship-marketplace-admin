"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "@/context/UserContext";
import { toast } from "sonner";
import { ADMIN_PERMISSIONS, hasAdminPermission, isSuperAdmin } from "@/lib/admin-permissions";

export function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useUser();

  React.useEffect(() => {
    if (
      !pathname ||
      !pathname.startsWith("/admin") ||
      pathname === "/admin" ||
      pathname === "/admin/dashboard" ||
      pathname.startsWith("/admin/profile")
    ) {
      return;
    }

    if (!user) return;

    if (isSuperAdmin(user)) {
      return;
    }

    let authorized = false;
    if (pathname.startsWith("/admin/sellers")) {
      authorized = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
    } else if (pathname.startsWith("/admin/warehouses")) {
      authorized = hasAdminPermission(
        user,
        ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE
      );
    } else if (pathname.startsWith("/admin/catalog")) {
      authorized = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);
    }

    if (!authorized) {
      toast.error(
        "Access Denied: You do not have permission to access this module."
      );
      router.push("/admin/dashboard");
    }
  }, [pathname, user, router]);

  return <>{children}</>;
}
