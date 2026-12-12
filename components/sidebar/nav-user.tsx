"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronsUpDown } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebar } from "@/components/ui/sidebar";
import { UserDropdownContent } from "./user-dropdown-content";
import { ChangePasswordDialog } from "./change-password-dialog";
import { cn } from "@/lib/utils";
import { cookieService } from "@/lib/cookie";
import { useUser } from "@/context/UserContext";

const subscribeNoop = () => () => {};

function readCookieUser(): any {
  if (typeof window === "undefined") return null;
  try {
    const isSeller =
      window.location.pathname.startsWith("/seller") ||
      window.location.pathname.startsWith("/store") ||
      window.location.pathname.startsWith("/logistics");
    if (isSeller) {
      const sellerStr = cookieService.getCookie("seller_user") || cookieService.getCookie("user");
      if (sellerStr) return JSON.parse(sellerStr);
    }
    const adminStr = cookieService.getCookie("admin_user") || cookieService.getCookie("user");
    if (adminStr) return JSON.parse(adminStr);
  } catch {
    return null;
  }
  return null;
}

export function NavUser({
  user,
  onDropdownOpenChange,
}: {
  user?: {
    name?: string;
    email?: string;
    avatar?: string;
  } | null;
  onDropdownOpenChange?: (open: boolean) => void;
}) {
  const { user: globalUser } = useUser();
  const { isMobile, setOpen } = useSidebar();
  const [menuOpen, setMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);

  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const cookieUser = mounted ? readCookieUser() : null;
  const currentUser = mounted ? user || globalUser || cookieUser : null;

  const handleOpenChange = (isOpen: boolean) => {
    setMenuOpen(isOpen);
    onDropdownOpenChange?.(isOpen);
    if (isOpen) {
      setOpen(true);
    }
  };

  const fullName = [
    currentUser?.firstName || cookieUser?.firstName,
    currentUser?.lastName || cookieUser?.lastName,
  ].filter(Boolean).join(" ").trim();

  const rawName = (currentUser?.name || cookieUser?.name)?.trim();
  const isGeneric = !rawName || ["seller", "admin", "undefined", "null", "undefined undefined", "null null"].includes(rawName.toLowerCase());
  const validName = !isGeneric ? rawName : "";

  const isAdmin =
    currentUser?.role === "admin" ||
    currentUser?.role === "super_admin" ||
    cookieUser?.role === "admin" ||
    (mounted && window.location.pathname.startsWith("/admin"));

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

  const words = displayName.trim().split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
    : (displayName.slice(0, 2).toUpperCase() || (isAdmin ? "A" : "S"));

  const safeInitials = mounted ? initials : "";
  const safeDisplayName = mounted ? displayName : "";
  const safeDisplayEmail = mounted ? displayEmail : "";
  const safeDisplayAvatar = mounted ? displayAvatar : "";

  return (
    <>
      <ChangePasswordDialog open={changePwdOpen} onOpenChange={setChangePwdOpen} />

      <DropdownMenu open={menuOpen} onOpenChange={handleOpenChange}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={safeDisplayName ? `Account menu for ${safeDisplayName}` : "Open account menu"}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors duration-150 cursor-pointer select-none",
              "bg-muted/60 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "border border-border/80",
              "group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-1.5"
            )}
          >
            <Avatar className="h-8.5 w-8.5 shrink-0 rounded-full ring-2 ring-primary/20">
              <AvatarImage src={safeDisplayAvatar} alt={safeDisplayName} className="object-cover rounded-full" />
              <AvatarFallback className="rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                {safeInitials}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              <div className="truncate text-[13px] font-semibold text-foreground">
                {safeDisplayName}
              </div>
              <div className="truncate text-[11px] font-medium text-muted-foreground">
                {safeDisplayEmail}
              </div>
            </div>

            <div className="shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden pr-0.5">
              <ChevronsUpDown className="h-4 w-4" aria-hidden="true" />
            </div>
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          onMouseEnter={() => setOpen(true)}
          className="w-60 rounded-xl bg-popover/95 backdrop-blur-xl border border-border shadow-xl p-1.5 z-50"
          side={isMobile ? "bottom" : "right"}
          align="end"
          sideOffset={10}
        >
          <UserDropdownContent
            user={currentUser}
            onChangePassword={() => setChangePwdOpen(true)}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
