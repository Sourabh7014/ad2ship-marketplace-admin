"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import { NavGroup } from "@/components/sidebar/nav-group";
import { NavUser } from "@/components/sidebar/nav-user";
import { useUser } from "@/context/UserContext";
import { cn } from "@/lib/utils";
import type { NavGroup as NavGroupType } from "@/components/sidebar/types";
import { buildAdminSidebarNavItems } from "./admin-nav.config";

const subscribeNoop = () => () => {};

export function AdminSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useUser();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const activeUser = mounted ? user : null;

  const navGroups: NavGroupType[] = React.useMemo(() => {
    return [
      {
        title: "Operations",
        items: buildAdminSidebarNavItems(activeUser) as any,
      },
    ];
  }, [activeUser]);

  return (
    <Sidebar
      collapsible="icon"
      data-admin-sidebar="true"
      className="bg-sidebar text-sidebar-foreground border-r border-sidebar-border"
      {...props}
    >
      {/* ── Header with Brand Logo ── */}
      <SidebarHeader className="h-16 justify-center border-b border-sidebar-border px-3">
        <Link
          href="/admin/dashboard"
          aria-label="Ad2Ship Admin Dashboard"
          className="flex items-center justify-center rounded-xl py-1.5 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <Image
            src="/logo.png"
            alt="Ad2Ship Logo"
            width={168}
            height={44}
            priority
            className="object-contain w-auto max-w-[168px] h-9 group-data-[collapsible=icon]:hidden"
          />
          <Image
            src="/favicon.ico"
            alt="Ad2Ship"
            width={30}
            height={30}
            priority
            className="object-contain hidden size-7.5 group-data-[collapsible=icon]:block"
          />
        </Link>
      </SidebarHeader>

      <SidebarContent
        className={cn(
          "px-2 py-3 space-y-2",
          "group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]]:size-9 group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]]:justify-center group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]]:px-0 group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]]:gap-0",
          "group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]>span]:hidden group-data-[collapsible=icon]:[&_[data-sidebar=menu-button]>svg~svg]:hidden"
        )}
      >
        {navGroups.map((group) => (
          <NavGroup key={group.title || "nav"} {...group} />
        ))}
      </SidebarContent>

      {/* ── Footer with User Profile & Dropdown ── */}
      <SidebarFooter className="border-t border-sidebar-border px-2.5 py-2.5">
        <NavUser user={user} />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
