"use client";

import { createContext, useContext, useState, ReactNode, useEffect, useCallback, useRef, useMemo, useSyncExternalStore } from "react";
import { cookieService } from "@/lib/cookie";
import kycApiService from "@/features/seller/kyc/api.service";
import profileApiService from "@/features/seller/profile/api.service";
import adminAuthService from "@/features/admin/auth/api.service";

type UserContextType = {
  user: any;
  isReady: boolean;
  updateUser: (userData: any) => void;
  refreshUserStatus: () => Promise<void>;
};

const UserContext = createContext<UserContextType | undefined>(undefined);

function getUserCookieData() {
  if (typeof window === "undefined") return null;
  const path = window.location.pathname;
  const isAdmin = path.startsWith("/admin") || path.startsWith("/auth");
  const isSeller = path.startsWith("/seller") || path.startsWith("/store") || path.startsWith("/logistics");

  if (isAdmin) {
    const adminUserStr = cookieService.getCookie("admin_user");
    if (adminUserStr) {
      try {
        const adminObj = JSON.parse(adminUserStr);
        if (adminObj && (adminObj.role === "admin" || adminObj.role === "superadmin" || adminObj.role === "super_admin" || adminObj.email)) {
          return adminObj;
        }
      } catch (e) { }
    }
    const defaultUserStr = cookieService.getCookie("user");
    if (defaultUserStr) {
      try {
        const defaultObj = JSON.parse(defaultUserStr);
        if (defaultObj && defaultObj.role !== "seller") {
          return defaultObj;
        }
      } catch (e) { }
    }
    return null;
  }

  if (isSeller) {
    const sellerUserStr = cookieService.getCookie("seller_user");
    if (sellerUserStr) {
      try {
        const sellerObj = JSON.parse(sellerUserStr);
        if (sellerObj) return sellerObj;
      } catch (e) { }
    }
  }

  const defaultUserStr = cookieService.getCookie("user");
  if (defaultUserStr) {
    try { return JSON.parse(defaultUserStr); } catch (e) { }
  }
  return null;
}

const emptySubscribe = () => () => {};

function getUserCookieKey(): string | null {
  if (typeof window === "undefined") return null;
  const path = window.location.pathname;
  const isAdmin = path.startsWith("/admin") || path.startsWith("/auth");
  const isSeller = path.startsWith("/seller") || path.startsWith("/store") || path.startsWith("/logistics");

  if (isAdmin) {
    return `admin|${cookieService.getCookie("admin_user") ?? ""}|${cookieService.getCookie("user") ?? ""}`;
  }
  if (isSeller) {
    return `seller|${cookieService.getCookie("seller_user") ?? ""}|${cookieService.getCookie("user") ?? ""}`;
  }
  return `default|${cookieService.getCookie("user") ?? ""}`;
}

export function UserProvider({ children }: { children: ReactNode }) {
  // Server and hydration renders stay false -> user is null (100% SSR match).
  // Immediately after hydration commits, isReady flips true and cookie data is
  // derived atomically without a cascading setState inside useEffect.
  const isReady = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [userOverride, setUser] = useState<any>(undefined);
  const initialRefreshStarted = useRef(false);

  const rawUserCookieKey = isReady ? getUserCookieKey() : null;
  const cookieUser = useMemo(
    () => (rawUserCookieKey === null ? null : getUserCookieData()),
    [rawUserCookieKey]
  );
  const user = !isReady ? null : userOverride !== undefined ? userOverride : cookieUser;

  const refreshUserStatus = async () => {
    const parsedUser = getUserCookieData();
    if (!parsedUser) return;

    const isSellerRoute = typeof window !== "undefined" && (
      window.location.pathname.startsWith("/seller") ||
      window.location.pathname.startsWith("/store") ||
      window.location.pathname.startsWith("/logistics")
    );

    if (isSellerRoute && parsedUser.role === "seller") {
      try {
        const token = cookieService.getCookie("seller_token") || cookieService.getCookie("user_token");
        if (token) {
          const [statusData, meData]: any = await Promise.all([
            kycApiService.getKycStatus().catch(() => null),
            profileApiService.getMe().catch(() => null),
          ]);

          let firstName = parsedUser.firstName;
          let lastName = parsedUser.lastName;
          let companyName = parsedUser.companyName;
          let sellerName = parsedUser.sellerName;
          let email = parsedUser.email;
          let phone = parsedUser.phone;
          let storeName = parsedUser.storeName;

          if (meData) {
            firstName = meData.firstName ?? firstName;
            lastName = meData.lastName ?? lastName;
            companyName = meData.companyName ?? meData.basicInformation?.companyName ?? companyName;
            sellerName = meData.sellerName ?? sellerName;
            email = meData.email ?? email;
            phone = meData.mobile ?? phone;
            storeName = companyName || storeName;
          }

          const rawCandidate = [firstName, lastName].filter(Boolean).join(" ").trim();
          const isGeneric = !parsedUser.name || ["seller", "admin", "undefined", "null", "undefined undefined", "null null"].includes(parsedUser.name.toLowerCase());
          const resolvedName =
            (rawCandidate && rawCandidate !== "undefined" && rawCandidate !== "null")
              ? rawCandidate
              : (companyName || (sellerName && sellerName.toLowerCase() !== "seller" ? sellerName : "") || (email ? email.split("@")[0] : "") || (!isGeneric ? parsedUser.name : "") || "Seller");

          const updatedUser = {
            ...parsedUser,
            firstName,
            lastName,
            companyName,
            sellerName,
            storeName: storeName || companyName || "Ad2Ship",
            name: resolvedName,
            email,
            phone,
            businessType: meData?.businessType ?? meData?.business_type ?? parsedUser?.businessType ?? "d2c",
            // Shipping / Payment / SMTP settings ka gate — lib/custom-theme.ts.
            hasCustomTheme: meData?.hasCustomTheme ?? parsedUser?.hasCustomTheme,
            // pixel-panda shows Ad2Ship Commission only to commission sellers.
            commissionDeduction: meData?.commissionDeduction ?? parsedUser?.commissionDeduction,
            ...(statusData
              ? {
                status: statusData.status,
                isProfileComplete: statusData.isProfileComplete,
                isDocumentComplete: statusData.isDocumentComplete,
                isAccountCompleted: statusData.isAccountCompleted,
                isKycWarehouse: statusData.isKycWarehouse ?? statusData.isKycWarehouseCompleted ?? false,
                isKycComplete: statusData.isKycComplete,
                isKycCompleted: statusData.isKycCompleted ?? false,
                isKycVerified: statusData.isKycVerified ?? false,
                kycStatus: statusData.kycStatus ?? 0,
                rejectionReason: statusData.rejectionReason,
                entitlements: statusData.entitlements ?? parsedUser.entitlements,
              }
              : {}),
          };

          cookieService.setCookie("seller_user", JSON.stringify(updatedUser));
          setUser(updatedUser);
        }
      } catch (error) {
        console.error("Failed to refresh seller user status:", error);
      }
    } else if (
      // Not on /auth: the login pages must not call /me with a stale cookie.
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/admin") &&
      (cookieService.getCookie("admin_token") || cookieService.getCookie("authToken"))
    ) {
      try {
        const me = await adminAuthService.getMe();
        const updatedUser = me && typeof me === "object" ? { ...parsedUser, ...me } : parsedUser;
        cookieService.setCookie("admin_user", JSON.stringify(updatedUser));
        cookieService.setCookie("user", JSON.stringify(updatedUser));
        setUser(updatedUser);
      } catch (error) {
        console.error("Failed to refresh admin profile:", error);
        setUser(parsedUser);
      }
    } else {
      setUser(parsedUser);
    }
  };

  useEffect(() => {
    // React Strict Mode replays effects in development. Keep the initial profile/KYC
    // refresh to one request across that replay; a hard reload also fires pageshow.
    if (!initialRefreshStarted.current) {
      initialRefreshStarted.current = true;
      void refreshUserStatus();
    }

    const handlePageShow = (event: PageTransitionEvent) => {
      // The initial document load already refreshed above. Refresh only when restored
      // from the back/forward cache, where the page may have been asleep for a while.
      if (!event.persisted) return;
      const pageUser = getUserCookieData();
      if (pageUser) {
        setUser(pageUser);
      }
      refreshUserStatus();
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  useEffect(() => {
    const isSellerRoute = typeof window !== "undefined" && window.location.pathname.startsWith("/seller");
    const isKycApproved = Boolean(user?.isKycVerified ?? (user?.kycStatus === 1));
    const shouldPoll =
      isSellerRoute &&
      user &&
      user.role === "seller" &&
      user.isKycComplete &&
      !isKycApproved;

    if (!shouldPoll) return;

    const interval = setInterval(() => {
      refreshUserStatus();
    }, 10000);

    return () => clearInterval(interval);
  }, [user]);

  const updateUser = useCallback((userData: any) => {
    setUser((prev: any) => {
      if (!userData) {
        const isAdmin = typeof window !== "undefined" && (window.location.pathname.startsWith("/admin") || window.location.pathname.startsWith("/auth"));
        if (isAdmin) {
          cookieService.deleteCookie("admin_user");
          cookieService.deleteCookie("admin_token");
          cookieService.deleteCookie("authToken");
        } else {
          cookieService.deleteCookie("seller_user");
          cookieService.deleteCookie("seller_token");
        }
        cookieService.deleteCookie("user");
        return null;
      }
      const base = prev !== undefined ? prev : getUserCookieData();
      const merged = { ...base, ...userData };
      const isAdmin = typeof window !== "undefined" && (window.location.pathname.startsWith("/admin") || window.location.pathname.startsWith("/auth"));
      if (isAdmin || merged.role === "admin" || merged.role === "superadmin" || merged.role === "super_admin") {
        cookieService.setCookie("admin_user", JSON.stringify(merged));
      } else {
        cookieService.setCookie("seller_user", JSON.stringify(merged));
      }
      cookieService.setCookie("user", JSON.stringify(merged));
      return merged;
    });
  }, []);

  return (
    <UserContext.Provider value={{ user, isReady, updateUser, refreshUserStatus }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
