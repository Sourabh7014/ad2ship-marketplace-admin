"use client";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Profile } from "./profile";
import { ThemeSwitcher } from "./theme-switcher";
import { WalletRecharge } from "./wallet-recharge";
import { GlobalSearch } from "./global-search";
import { AdminQuickSearch } from "./admin-quick-search";
import * as React from "react";
import { useUser } from "@/context/UserContext";
import { usePathname } from "next/navigation";
import { cookieService } from "@/lib/cookie";
import { getModuleTitle, getPageTitle } from "@/lib/module-title";

export { getModuleTitle };

function getSellerBrandName(userObj: any): string {
  if (!userObj) return "";
  const fullName = [userObj.firstName, userObj.lastName].filter(Boolean).join(" ").trim();
  const rawName = userObj.name?.trim();
  const validName = (rawName && rawName !== "undefined" && rawName !== "undefined undefined" && rawName !== "null" && rawName !== "null null") ? rawName : "";

  const candidates = [
    userObj.companyName,
    userObj.company_name,
    userObj.brandName,
    userObj.brand_name,
    userObj.storeName,
    userObj.store_name,
    userObj.company,
    userObj.brand,
    userObj.registeredName,
    userObj.registered_name,
    userObj.sellerCompanyName,
    userObj.sellerName,
    userObj.seller?.companyName,
    userObj.seller?.company_name,
    userObj.seller?.brandName,
    userObj.seller?.brand_name,
    userObj.seller?.storeName,
    userObj.seller?.store_name,
    fullName,
    validName,
    userObj.email ? userObj.email.split("@")[0] : "",
  ];

  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0 && c.toLowerCase() !== "null" && c.toLowerCase() !== "undefined") {
      return c.trim();
    }
  }
  return "";
}

const subscribeNoop = () => () => {};

export default function Header() {
  const { user } = useUser();
  const pathname = usePathname();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const isSeller = pathname.startsWith("/seller") || pathname.startsWith("/logistics");
  const isAdminSurface = pathname.startsWith("/admin");
  const moduleName = getModuleTitle(pathname);
  const fullTitle = getPageTitle(pathname);

  React.useEffect(() => {
    if (fullTitle) {
      document.title = fullTitle;
    }
  }, [fullTitle]);

  const brandName = React.useMemo(() => {
    if (!mounted) return "";
    const isAdmin = pathname.startsWith("/admin");
    if (isAdmin) {
      let name = user?.firstName
        ? `${user.firstName} ${user.lastName || ""}`.trim()
        : user?.name || user?.companyName || "";
      if (!name) {
        try {
          const adminCookie = cookieService.getCookie("admin_user");
          if (adminCookie) {
            const parsed = JSON.parse(adminCookie);
            name = parsed.firstName
              ? `${parsed.firstName} ${parsed.lastName || ""}`.trim()
              : parsed.name || parsed.companyName || "";
          }
        } catch {}
      }
      return name || "Admin";
    }

    let name = getSellerBrandName(user);
    if (!name) {
      try {
        const sellerCookie =
          cookieService.getCookie("seller_user") ||
          cookieService.getCookie("user");
        if (sellerCookie) {
          name = getSellerBrandName(JSON.parse(sellerCookie));
        }
      } catch {}
    }
    return name;
  }, [mounted, user, pathname]);

  return (
    <header
      data-admin-surface={isAdminSurface ? "true" : undefined}
      className={
        isAdminSurface
          ? "flex h-16 shrink-0 items-center justify-between gap-3 bg-card text-foreground border-b border-border sticky top-0 z-30 transition-colors ease-linear select-none px-4 sm:px-6"
          : "flex h-16 shrink-0 items-center justify-between gap-3 bg-card/85 backdrop-blur-xl text-foreground border-b border-border shadow-2xs sticky top-0 z-30 transition-[width,height] ease-linear select-none px-4 sm:px-6"
      }
    >
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <SidebarTrigger
          variant="ghost"
          className="size-9 md:size-8 text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg transition-colors cursor-pointer shrink-0"
        />
        <Separator
          orientation="vertical"
          className="h-4 bg-border shrink-0"
        />
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm sm:text-[15px] font-semibold tracking-tight text-foreground truncate">
            {moduleName}
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-border hidden md:inline-block shrink-0"
          />
          <p
            className="text-xs text-muted-foreground font-medium hidden md:inline truncate"
            suppressHydrationWarning
          >
            {brandName ? `Signed in as ${brandName}` : "Ad2Ship Operations"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {pathname.startsWith("/seller") ? (
          <GlobalSearch />
        ) : (
          <AdminQuickSearch />
        )}

        <div className="flex items-center gap-2 sm:gap-2.5">
          {isSeller && <WalletRecharge />}
          <ThemeSwitcher />
          <Profile user={user} />
        </div>
      </div>
    </header>
  );
}
