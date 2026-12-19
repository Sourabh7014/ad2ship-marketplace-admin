"use client";

import { LogOut, Settings, User, Lock, MonitorSmartphone } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/hooks/use-confirm";
import authService from "@/features/admin/auth/api.service";
import sellerAuthService from "@/features/seller/auth/api.service";
import { cookieService } from "@/lib/cookie";
import { useRouter, usePathname } from "next/navigation";
import { useUser } from "@/context/UserContext";

export function UserDropdownContent({
  user,
  onChangePassword,
}: {
  user?: {
    name?: string;
    email?: string;
    avatar?: string;
    [key: string]: any;
  } | null;
  onChangePassword?: () => void;
}) {
  const { user: globalUser, updateUser } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const isAdmin = globalUser?.role === "admin" || globalUser?.role === "super_admin" || pathname.startsWith("/admin");
  const confirm = useConfirm();

  const logout = async () => {
    await confirm({
      title: "Logout",
      variant: "destructive",
      description: "Are you sure you want to logout?",
      confirmText: "Logout",
      cancelText: "Cancel",
      onConfirm: async () => {
        try {
          // Seller logout must reach the seller API — it ends the server-side
          // session, so the token stops working, not just the cookie.
          await (pathname.startsWith("/seller") ? sellerAuthService : authService).logout();
        } catch (error) {
          console.warn("Logout API endpoint failed:", error);
        }
        cookieService.deleteCookie("user");
        cookieService.deleteCookie("authToken");
        cookieService.deleteCookie("seller_token");
        cookieService.deleteCookie("user_token");
        if (typeof window !== "undefined") {
          try {
            sessionStorage.clear();
            localStorage.removeItem("cod_sellers_cache");
            localStorage.removeItem("app_sellers_cache");
            localStorage.removeItem("weight_reco_sellers_cache");
            localStorage.removeItem("billing_sellers_cache_freight");
            localStorage.removeItem("billing_sellers_cache_commission");
          } catch {}
        }
        updateUser(null);
        router.push(pathname.startsWith("/seller") ? "/seller/auth/login" : "/auth/login");
      },
    });
  };

  const cookieUser = typeof window !== "undefined" ? (() => {
    try {
      const isSeller = pathname.startsWith("/seller") || pathname.startsWith("/store") || pathname.startsWith("/logistics");
      if (isSeller) {
        const s = cookieService.getCookie("seller_user") || cookieService.getCookie("user");
        if (s) return JSON.parse(s);
      }
      const a = cookieService.getCookie("admin_user") || cookieService.getCookie("user");
      if (a) return JSON.parse(a);
    } catch {}
    return null;
  })() : null;

  const currentUser = user || globalUser || cookieUser;

  const fullName = [
    currentUser?.firstName || cookieUser?.firstName,
    currentUser?.lastName || cookieUser?.lastName,
  ].filter(Boolean).join(" ").trim();

  const rawName = (currentUser?.name || cookieUser?.name)?.trim();
  const isGeneric = !rawName || ["seller", "admin", "undefined", "null", "undefined undefined", "null null"].includes(rawName.toLowerCase());
  const validName = !isGeneric ? rawName : "";

  const displayName =
    fullName ||
    validName ||
    currentUser?.companyName ||
    cookieUser?.companyName ||
    currentUser?.sellerName ||
    cookieUser?.sellerName ||
    currentUser?.storeName ||
    cookieUser?.storeName ||
    (currentUser?.email || cookieUser?.email ? (currentUser?.email || cookieUser?.email).split("@")[0] : "") ||
    (isAdmin ? "Admin" : "Seller");

  const displayEmail =
    currentUser?.email ||
    cookieUser?.email ||
    currentUser?.seller?.email ||
    cookieUser?.seller?.email ||
    globalUser?.email ||
    "";

  const displayAvatar =
    currentUser?.avatar ||
    cookieUser?.avatar ||
    currentUser?.profileImage ||
    cookieUser?.profileImage ||
    globalUser?.avatar ||
    "";

  const initialLetter = displayName.charAt(0).toUpperCase() || (isAdmin ? "A" : "S");

  return (
    <>
      <DropdownMenuLabel className="p-0 font-normal mb-1">
        <div className="flex items-center gap-2.5 px-2.5 py-2 text-left bg-muted/60 border border-border rounded-lg">
          <Avatar className="h-8.5 w-8.5 rounded-full ring-2 ring-primary/15 shrink-0">
            <AvatarImage src={displayAvatar} alt={displayName} className="object-cover" />
            <AvatarFallback className="rounded-full bg-primary text-primary-foreground font-bold text-xs flex items-center justify-center">
              {initialLetter}
            </AvatarFallback>
          </Avatar>
          <div className="grid flex-1 leading-none select-none min-w-0">
            <span className="truncate font-semibold text-xs text-foreground">{displayName}</span>
            <span className="truncate text-[11px] text-muted-foreground mt-1">{displayEmail}</span>
          </div>
        </div>
      </DropdownMenuLabel>

      <DropdownMenuSeparator className="my-1" />

      <DropdownMenuGroup className="space-y-0.5">
        <DropdownMenuItem
          onClick={() =>
            router.push(
              pathname.startsWith("/seller")
                ? "/seller/profile"
                : pathname.startsWith("/admin") || isAdmin
                  ? "/admin/profile"
                  : "/seller/profile"
            )
          }
          className="transition-colors duration-150 rounded-lg px-2.5 py-2 cursor-pointer text-xs font-semibold text-foreground/80 hover:text-primary hover:bg-primary/8 focus:bg-primary/8 focus:text-primary"
        >
          <User className="mr-2 h-4 w-4" aria-hidden="true" /> Profile
        </DropdownMenuItem>

        {!isAdmin && (
          <>
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                onChangePassword?.();
              }}
              className="transition-colors duration-150 rounded-lg px-2.5 py-2 cursor-pointer text-xs font-semibold text-foreground/80 hover:text-primary hover:bg-primary/8 focus:bg-primary/8 focus:text-primary"
            >
              <Lock className="mr-2 h-4 w-4" aria-hidden="true" /> Change Password
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => router.push("/seller/settings")}
              className="transition-colors duration-150 rounded-lg px-2.5 py-2 cursor-pointer text-xs font-semibold text-foreground/80 hover:text-primary hover:bg-primary/8 focus:bg-primary/8 focus:text-primary"
            >
              <Settings className="mr-2 h-4 w-4" aria-hidden="true" /> Settings
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => router.push("/seller/settings/sessions")}
              className="transition-colors duration-150 rounded-lg px-2.5 py-2 cursor-pointer text-xs font-semibold text-foreground/80 hover:text-primary hover:bg-primary/8 focus:bg-primary/8 focus:text-primary"
            >
              <MonitorSmartphone className="mr-2 h-4 w-4" aria-hidden="true" /> Active Sessions
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuGroup>

      <DropdownMenuSeparator className="my-1" />

      <DropdownMenuItem
        onClick={logout}
        className="transition-colors duration-150 rounded-lg px-2.5 py-2 cursor-pointer text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/8 focus:bg-rose-500/8 focus:text-rose-700 dark:focus:text-rose-300"
      >
        <LogOut className="mr-2 h-4 w-4" aria-hidden="true" /> Log out
      </DropdownMenuItem>
    </>
  );
}
