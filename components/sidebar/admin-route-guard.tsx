"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "@/context/UserContext";
import { toast } from "sonner";
import {
  getRequiredPermission,
  hasAdminPermission,
  isSuperAdmin,
} from "@/lib/admin-permissions";
import { AdminSessionKeeper } from "@/features/admin/auth/session-keeper";

export function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useUser();
  const isAdminArea = Boolean(pathname?.startsWith("/admin"));

  React.useEffect(() => {
    if (!pathname || !pathname.startsWith("/admin")) return;
    if (!user || isSuperAdmin(user)) return;

    // Dashboard, profile and unknown paths need no permission.
    const required = getRequiredPermission(pathname);
    if (!required || hasAdminPermission(user, required)) return;

    toast.error(
      "You do not have permission to access this module.",
      { id: "admin-access-denied" }
    );
    router.push("/admin/dashboard");
  }, [pathname, user, router]);

  return (
    <>
      {isAdminArea && user && <AdminSessionKeeper />}
      {children}
    </>
  );
}
