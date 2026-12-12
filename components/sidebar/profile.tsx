"use client";

import { useState, useSyncExternalStore } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserDropdownContent } from "./user-dropdown-content";
import { ChangePasswordDialog } from "./change-password-dialog";
import { useUser } from "@/context/UserContext";
import { cookieService } from "@/lib/cookie";

const subscribeNoop = () => () => {};

function readCookieUser(): any {
  if (typeof window === "undefined") return null;
  try {
    const isSeller =
      window.location.pathname.startsWith("/seller") ||
      window.location.pathname.startsWith("/store") ||
      window.location.pathname.startsWith("/logistics");
    if (isSeller) {
      const s = cookieService.getCookie("seller_user") || cookieService.getCookie("user");
      if (s) return JSON.parse(s);
    }
    const a = cookieService.getCookie("admin_user") || cookieService.getCookie("user");
    if (a) return JSON.parse(a);
  } catch {
    return null;
  }
  return null;
}

export function Profile({
  user,
}: {
  user?: { name?: string; email?: string; avatar?: string } | null;
}) {
  const { user: globalUser } = useUser();
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const cookieUser = mounted ? readCookieUser() : null;
  const activeUser = mounted ? user || globalUser || cookieUser : null;

  const fullName = [
    activeUser?.firstName,
    activeUser?.lastName,
  ].filter(Boolean).join(" ").trim();

  const rawName = activeUser?.name?.trim();
  const isGeneric = !rawName || ["seller", "admin", "undefined", "null", "undefined undefined", "null null"].includes(rawName.toLowerCase());
  const validName = !isGeneric ? rawName : "";

  const isAdmin =
    activeUser?.role === "admin" ||
    activeUser?.role === "super_admin";

  const displayName =
    fullName ||
    validName ||
    activeUser?.companyName ||
    activeUser?.sellerName ||
    activeUser?.storeName ||
    (activeUser?.email ? activeUser.email.split("@")[0] : "") ||
    (isAdmin ? "Admin" : "Seller");

  const displayAvatar =
    activeUser?.avatar ||
    activeUser?.profileImage ||
    "";

  const initialLetter = mounted ? displayName.charAt(0).toUpperCase() || (isAdmin ? "A" : "S") : "";

  return (
    <>
      <ChangePasswordDialog open={changePwdOpen} onOpenChange={setChangePwdOpen} />

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            aria-label={mounted ? `Profile menu for ${displayName}` : "Open profile menu"}
            className="h-9 w-9 relative rounded-full ring-2 ring-primary/20 hover:ring-primary/60 transition-all duration-150 overflow-hidden p-0 cursor-pointer select-none"
          >
            <Avatar className="h-9 w-9 rounded-full">
              <AvatarImage src={displayAvatar} alt={displayName} className="object-cover" />
              <AvatarFallback
                className="rounded-full bg-primary text-primary-foreground font-bold text-xs flex items-center justify-center"
              >
                {initialLetter}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-60 rounded-xl bg-popover/95 backdrop-blur-xl border border-border shadow-xl p-1.5"
          side="bottom"
          align="end"
          sideOffset={8}
        >
          <UserDropdownContent
            user={activeUser}
            onChangePassword={() => setChangePwdOpen(true)}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
