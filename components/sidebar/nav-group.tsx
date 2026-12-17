import { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from "@/components/ui/hover-card";
import { usePathname } from "next/navigation";
import { NavCollapsible, NavItem, NavLink, NavSubCollapsible, NavSubItem, type NavGroup } from "./types";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function NavGroup({ title, items }: NavGroup) {
  const { state, isMobile } = useSidebar();
  return (
    <SidebarGroup className="px-1.5 py-1">
      {title ? (
        <SidebarGroupLabel className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground select-none group-data-[collapsible=icon]:hidden">
          {title}
        </SidebarGroupLabel>
      ) : null}
      <SidebarMenu className="gap-1">
        {items.map((item: NavItem) => {
          const key = `${item.title}-${item.url ?? "group"}`;

          if (!item.items) {
            return <SidebarMenuLink key={key} item={item} />;
          }

          if (state === "collapsed" && !isMobile)
            return <SidebarMenuCollapsedDropdown key={key} item={item} />;

          return <SidebarMenuCollapsible key={key} item={item} />;
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}

const NavBadge = ({ children }: { children: ReactNode }) => (
  <Badge className="rounded-full px-1.5 py-0 text-[10px]">{children}</Badge>
);

const SidebarMenuLink = ({ item }: { item: NavLink }) => {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const isActive = checkIsActive(pathname, item);

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={isActive}
        tooltip={item.title}
        className={cn(
          "h-9.5 px-3 transition-colors duration-150 rounded-lg font-medium",
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold hover:bg-sidebar-accent hover:text-sidebar-accent-foreground shadow-none [&>svg]:text-sidebar-accent-foreground"
            : "text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-muted/80"
        )}
      >
        <Link
          href={item.onClick ? "#" : item.url}
          aria-current={isActive ? "page" : undefined}
          onClick={(e) => {
            if (item.onClick) {
              e.preventDefault();
              item.onClick();
            }
            setOpenMobile(false);
          }}
        >
          {item.icon && (
            <item.icon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 transition-colors",
                isActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
              )}
            />
          )}
          <span className="text-[13px]">{item.title}</span>
          {item.badge && <NavBadge>{item.badge}</NavBadge>}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
};

const SidebarMenuSubCollapsible = ({ item }: { item: NavSubCollapsible }) => {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const isSubSectionActive = checkIsActive(pathname, item, true);

  return (
    <SidebarMenuSubItem>
      <Collapsible
        defaultOpen={isSubSectionActive}
        className="group/sub-collapsible"
      >
        <CollapsibleTrigger asChild>
          <SidebarMenuSubButton
            className={cn(
              "justify-between transition-colors duration-150 rounded-lg",
              isSubSectionActive
                ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold border-0"
                : "hover:bg-muted/70 text-sidebar-foreground/75"
            )}
            asChild={!!item.url}
          >
            {item.url ? (
              <Link href={item.url} onClick={() => setOpenMobile(false)}>
                <span className="flex items-center gap-2">
                  {item.icon && (
                    <item.icon
                      aria-hidden="true"
                      className={cn(
                        "size-3.5 shrink-0",
                        isSubSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                      )}
                    />
                  )}
                  <span>{item.title}</span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    "ml-auto w-3.5 h-3.5 transition-transform duration-200 group-data-[state=open]/sub-collapsible:rotate-90",
                    isSubSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                  )}
                />
              </Link>
            ) : (
              <>
                <span className="flex items-center gap-2">
                  {item.icon && (
                    <item.icon
                      aria-hidden="true"
                      className={cn(
                        "size-3.5 shrink-0",
                        isSubSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                      )}
                    />
                  )}
                  <span>{item.title}</span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    "ml-auto w-3.5 h-3.5 transition-transform duration-200 group-data-[state=open]/sub-collapsible:rotate-90",
                    isSubSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                  )}
                />
              </>
            )}
          </SidebarMenuSubButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub className="pl-3 border-l border-sidebar-border ml-2">
            {item.items.map((subItem) => {
              const isSubActive = checkIsActive(pathname, subItem);
              return (
                <SidebarMenuSubItem key={subItem.title}>
                  <SidebarMenuSubButton
                    asChild
                    isActive={isSubActive}
                    className={cn(
                      "transition-colors duration-150 rounded-lg px-2.5 py-1.5 text-[12.5px] border-0",
                      isSubActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold hover:bg-sidebar-accent hover:text-sidebar-accent-foreground shadow-none"
                        : "text-sidebar-foreground/75 hover:text-sidebar-foreground hover:bg-muted/70"
                    )}
                  >
                    <Link
                      href={subItem.url}
                      aria-current={isSubActive ? "page" : undefined}
                      onClick={() => setOpenMobile(false)}
                      className="flex items-center gap-2"
                    >
                      {subItem.icon && (
                        <subItem.icon
                          aria-hidden="true"
                          className={cn("size-3.5 shrink-0", isSubActive ? "text-sidebar-accent-foreground" : "text-muted-foreground")}
                        />
                      )}
                      <span className="truncate">{subItem.title}</span>
                      {subItem.badge && <NavBadge>{subItem.badge}</NavBadge>}
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuSubItem>
  );
};

const SidebarMenuCollapsible = ({ item }: { item: NavCollapsible }) => {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const isSectionActive = checkIsActive(pathname, item, true);

  return (
    <SidebarMenuItem>
      <Collapsible
        defaultOpen={isSectionActive}
        className="group/collapsible"
      >
        <CollapsibleTrigger asChild>
          <SidebarMenuButton
            tooltip={item.title}
            isActive={isSectionActive}
            asChild={!!item.url}
            className={cn(
              "h-9.5 px-3 transition-colors duration-150 rounded-lg font-medium",
              isSectionActive
                ? "bg-sidebar-accent/70 text-sidebar-accent-foreground font-semibold hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&>svg]:text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-muted/80"
            )}
          >
            {item.url ? (
              <Link href={item.url} onClick={() => setOpenMobile(false)}>
                {item.icon && (
                  <item.icon
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 transition-colors",
                      isSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                    )}
                  />
                )}
                <span className="text-[13px]">{item.title}</span>
                {item.badge && <NavBadge>{item.badge}</NavBadge>}
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    "ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90",
                    isSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                  )}
                />
              </Link>
            ) : (
              <>
                {item.icon && (
                  <item.icon
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 transition-colors",
                      isSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                    )}
                  />
                )}
                <span className="text-[13px]">{item.title}</span>
                {item.badge && <NavBadge>{item.badge}</NavBadge>}
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    "ml-auto size-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90",
                    isSectionActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                  )}
                />
              </>
            )}
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent className="CollapsibleContent">
          <SidebarMenuSub className="pl-2.5 border-l border-sidebar-border ml-4 my-1 space-y-0.5">
            {item.items.map((subItem) => {
              if (subItem.items) {
                return (
                  <SidebarMenuSubCollapsible
                    key={subItem.title}
                    item={subItem as NavSubCollapsible}
                  />
                );
              }
              const isSubActive = checkIsActive(pathname, subItem);
              return (
                <SidebarMenuSubItem key={subItem.title}>
                  <SidebarMenuSubButton
                    asChild
                    isActive={isSubActive}
                    className={cn(
                      "h-8.5 transition-colors duration-150 rounded-lg px-2.5 text-[12.5px] border-0",
                      isSubActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold hover:bg-sidebar-accent hover:text-sidebar-accent-foreground shadow-none"
                        : "text-sidebar-foreground/75 hover:text-sidebar-foreground hover:bg-muted/70"
                    )}
                  >
                    <Link
                      href={subItem.url}
                      aria-current={isSubActive ? "page" : undefined}
                      onClick={() => setOpenMobile(false)}
                      className="flex items-center gap-2"
                    >
                      {subItem.icon && (
                        <subItem.icon
                          aria-hidden="true"
                          className={cn("size-3.5 shrink-0", isSubActive ? "text-sidebar-accent-foreground" : "text-muted-foreground")}
                        />
                      )}
                      <span className="truncate">{subItem.title}</span>
                      {subItem.badge && <NavBadge>{subItem.badge}</NavBadge>}
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
};

const SidebarMenuCollapsedDropdown = ({ item }: { item: NavCollapsible }) => {
  const pathname = usePathname();
  const isActive = checkIsActive(pathname, item, true);

  return (
    <SidebarMenuItem>
      <HoverCard openDelay={80} closeDelay={150}>
        <HoverCardTrigger asChild>
          <SidebarMenuButton
            isActive={isActive}
            aria-label={item.title}
            className={cn(
              "transition-colors duration-150 rounded-lg",
              isActive
                ? "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&>svg]:text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-muted/80"
            )}
          >
            {item.icon && <item.icon aria-hidden="true" className="size-4 shrink-0" />}
            <span>{item.title}</span>
            {item.badge && <NavBadge>{item.badge}</NavBadge>}
          </SidebarMenuButton>
        </HoverCardTrigger>

        <HoverCardContent
          side="right"
          align="start"
          sideOffset={8}
          className="p-0 w-auto min-w-[216px] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg z-50"
        >
          {/* Header */}
          {item.url ? (
            <Link
              href={item.url}
              className="flex items-center gap-2.5 px-3.5 py-2.5 bg-muted/50 border-b border-border hover:bg-muted transition-colors"
            >
              {item.icon && (
                <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
                  <item.icon aria-hidden="true" className="w-3.5 h-3.5 text-primary-foreground" />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-foreground leading-none">{item.title}</p>
                {item.badge && (
                  <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">{item.badge}</span>
                )}
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-muted/50 border-b border-border">
              {item.icon && (
                <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
                  <item.icon aria-hidden="true" className="w-3.5 h-3.5 text-primary-foreground" />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-foreground leading-none">{item.title}</p>
                {item.badge && (
                  <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">{item.badge}</span>
                )}
              </div>
            </div>
          )}

          {/* Sub items */}
          <div className="p-1.5 max-h-[350px] overflow-y-auto space-y-0.5">
            {item.items.map((sub) => {
              if (sub.items) {
                return (
                  <div key={sub.title} className="px-2.5 py-1.5 border-t border-border mt-1 first:border-t-0 first:mt-0">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      {sub.title}
                    </p>
                    <div className="pl-2 flex flex-col gap-1">
                      {sub.items.map((nestedSub) => {
                        const nestedActive = checkIsActive(pathname, nestedSub);
                        return (
                          <Link
                            key={`${nestedSub.title}-${nestedSub.url}`}
                            href={nestedSub.url}
                            aria-current={nestedActive ? "page" : undefined}
                            className={cn(
                              "flex items-center gap-2 py-1.5 text-xs font-medium transition-colors duration-150 cursor-pointer",
                              nestedActive
                                ? "text-primary font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <span>{nestedSub.title}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              const subActive = checkIsActive(pathname, sub);
              return (
                <Link
                  key={`${sub.title}-${sub.url}`}
                  href={sub.url}
                  aria-current={subActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer",
                    subActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {sub.icon && (
                    <sub.icon
                      aria-hidden="true"
                      className={cn(
                        "w-3.5 h-3.5 shrink-0",
                        subActive ? "text-sidebar-accent-foreground" : "text-muted-foreground"
                      )}
                    />
                  )}
                  <span>{sub.title}</span>
                  {sub.badge && (
                    <span className="ml-auto text-[10px] font-semibold bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">
                      {sub.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </HoverCardContent>
      </HoverCard>
    </SidebarMenuItem>
  );
};

function checkIsActive(
  pathname: string,
  item: NavItem | NavSubItem,
  mainNav = false
): boolean {
  if (!pathname) {
    return false;
  }

  const cleanPath = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  if ("items" in item && item.items) {
    if (mainNav) {
      return item.items.some((subItem: NavSubItem) => {
        if ("items" in subItem && subItem.items) {
          return subItem.items.some((nestedItem: NavLink) => {
            if (!nestedItem.url) return false;
            return cleanPath === nestedItem.url || cleanPath.startsWith(nestedItem.url + "/");
          });
        }
        if (!subItem.url) return false;
        return cleanPath === subItem.url || cleanPath.startsWith(subItem.url + "/");
      });
    }
    return item.items.some((subItem: NavSubItem) => {
      if ("items" in subItem && subItem.items) {
        return subItem.items.some((nestedItem: NavLink) => nestedItem.url === cleanPath);
      }
      return subItem.url === cleanPath;
    });
  }

  if ("url" in item && item.url) {
    if (cleanPath === item.url) return true;
    if (
      item.url !== "/admin/dashboard" &&
      item.url !== "/admin/homepages" &&
      item.url !== "/seller/dashboard" &&
      item.url !== "/dashboard" &&
      item.url !== "/admin/cod-remittance" &&
      item.url !== "/admin/weight-reconciliation" &&
      cleanPath.startsWith(item.url + "/")
    ) {
      return true;
    }
  }

  return false;
}
