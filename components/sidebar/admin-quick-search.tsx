"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, LayoutTemplate, Loader2, PackageCheck, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import useDebounce from "@/hooks/use-debounce";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { getCatalogStatusBadge } from "@/lib/admin-format";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import { homepagesAdminService } from "@/features/admin/homepages/api.service";
import { cn } from "@/lib/utils";
import type { AdminProductListItem, SellerListItem } from "@/types/admin";
import type { HomeBannerRow, HomeCampaignRow, HomeCollectionRow } from "@/types/homepages";

const subscribeNoop = () => () => {};

const HOMEPAGE_QUICK_LINKS: {
  key: string;
  href: string;
  title: string;
  subtitle: string;
  badge: string;
  keywords: string;
}[] = [
  { key: "hp-overview", href: "/admin/homepages", title: "Homepage Overview", subtitle: "App & Website live, draft & schedule", badge: "Homepage", keywords: "homepage overview app web draft live" },
  { key: "hp-app", href: "/admin/homepages/app", title: "App Homepage Editor", subtitle: "Flutter app visual merchandising", badge: "App", keywords: "homepage app flutter editor sections" },
  { key: "hp-web", href: "/admin/homepages/web", title: "Website Homepage Editor", subtitle: "Desktop & mobile web merchandising", badge: "Website", keywords: "homepage website web editor sections" },
  { key: "hp-banners", href: "/admin/homepages/banners", title: "Homepage Banners", subtitle: "Shared banner library", badge: "Library", keywords: "homepage banners hero slides" },
  { key: "hp-collections", href: "/admin/homepages/collections", title: "Homepage Collections", subtitle: "Manual, rule & hybrid product sets", badge: "Library", keywords: "homepage collections rules" },
  { key: "hp-campaigns", href: "/admin/homepages/campaigns", title: "Homepage Campaigns", subtitle: "Merchandising windows over collections", badge: "Library", keywords: "homepage campaigns deal of the day" },
  { key: "hp-tabs", href: "/admin/homepages/tabs", title: "App Tabs", subtitle: "Flutter app top navigation tabs", badge: "Settings", keywords: "homepage app tabs women men kids beauty" },
  { key: "hp-delivery", href: "/admin/homepages/delivery-settings", title: "Delivery Settings", subtitle: "Standard & Quick Drop thresholds", badge: "Settings", keywords: "homepage delivery settings quick drop same day" },
  { key: "hp-app-versions", href: "/admin/homepages/app/versions", title: "App Version History", subtitle: "Published, scheduled & past app versions", badge: "History", keywords: "homepage app versions history rollback" },
  { key: "hp-web-versions", href: "/admin/homepages/web/versions", title: "Website Version History", subtitle: "Published, scheduled & past website versions", badge: "History", keywords: "homepage web website versions history rollback" },
];

interface SearchRow {
  key: string;
  href: string;
  title: string;
  subtitle: string;
  badge: string;
  icon: "seller" | "product" | "homepage";
}

export function AdminQuickSearch() {
  const router = useRouter();
  const { user } = useUser();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // The user comes from a cookie, so it is null on the server: render nothing until hydrated.
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const canReadSellers = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.SELLER_KYC_READ
  );
  const canViewProducts = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);
  const canReadHomepage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);

  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [settled, setSettled] = React.useState<{
    term: string;
    sellers: SellerListItem[];
    products: AdminProductListItem[];
    banners: HomeBannerRow[];
    collections: HomeCollectionRow[];
    campaigns: HomeCampaignRow[];
  } | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const term = query.trim().slice(0, 100);
  const debouncedTerm = useDebounce(term, 300);
  const canSearchAny = canReadSellers || canViewProducts || canReadHomepage;
  const searchable = term.length >= 2 && canSearchAny;

  React.useEffect(() => {
    if (!canSearchAny) return;
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setMobileOpen(true);
        } else {
          inputRef.current?.focus();
          setOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [canSearchAny]);

  React.useEffect(() => {
    if (debouncedTerm.length < 2 || !canSearchAny) {
      return;
    }

    let active = true;

    Promise.all([
      canReadSellers
        ? sellerKycService
            .listSellers({ q: debouncedTerm, limit: 5 })
            .then((r) => r.items)
            .catch(() => [])
        : Promise.resolve([]),
      canViewProducts
        ? catalogAdminService
            .listProducts({ q: debouncedTerm, limit: 5 })
            .then((r) => r.items)
            .catch(() => [])
        : Promise.resolve([]),
      canReadHomepage
        ? homepagesAdminService
            .listBanners({ q: debouncedTerm, limit: 3 })
            .then((r) => r.items)
            .catch(() => [])
        : Promise.resolve([]),
      canReadHomepage
        ? homepagesAdminService
            .listCollections({ q: debouncedTerm, limit: 3 })
            .then((r) => r.items)
            .catch(() => [])
        : Promise.resolve([]),
      canReadHomepage
        ? homepagesAdminService
            .listCampaigns({ q: debouncedTerm, limit: 3 })
            .then((r) => r.items)
            .catch(() => [])
        : Promise.resolve([]),
    ]).then(([sellerRows, productRows, bannerRows, collectionRows, campaignRows]) => {
      if (!active) return;
      setSettled({
        term: debouncedTerm,
        sellers: sellerRows,
        products: productRows,
        banners: bannerRows,
        collections: collectionRows,
        campaigns: campaignRows,
      });
    });

    return () => {
      active = false;
    };
  }, [debouncedTerm, canReadSellers, canViewProducts, canReadHomepage, canSearchAny]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const loading = searchable && settled?.term !== term;

  const rows: SearchRow[] = React.useMemo(() => {
    if (!searchable) return [];
    const out: SearchRow[] = [];
    const lower = term.toLowerCase();

    if (canReadHomepage) {
      for (const link of HOMEPAGE_QUICK_LINKS) {
        if (
          link.title.toLowerCase().includes(lower) ||
          link.subtitle.toLowerCase().includes(lower) ||
          link.keywords.includes(lower)
        ) {
          out.push({
            key: link.key,
            href: link.href,
            title: link.title,
            subtitle: link.subtitle,
            badge: link.badge,
            icon: "homepage",
          });
        }
      }
    }

    if (!settled || settled.term !== term) return out;

    for (const s of settled.sellers) {
      out.push({
        key: `seller-${s.id}`,
        href: `/admin/sellers/${s.id}`,
        title: s.displayName,
        subtitle: [s.legalName, s.pan].filter(Boolean).join(" · "),
        badge: s.onboardingStatusLabel,
        icon: "seller",
      });
    }
    for (const p of settled.products) {
      out.push({
        key: `product-${p.id}`,
        href: `/admin/catalog/products/${p.id}`,
        title: p.title,
        subtitle: [p.brand.name, p.seller?.displayName]
          .filter(Boolean)
          .join(" · "),
        badge: getCatalogStatusBadge(p).label,
        icon: "product",
      });
    }
    for (const b of settled.banners) {
      out.push({
        key: `banner-${b.id}`,
        href: `/admin/homepages/banners?id=${b.id}`,
        title: b.name,
        subtitle: `${b.platform === "APP" ? "App" : "Website"} banner${b.title ? ` · ${b.title}` : ""}`,
        badge: b.status,
        icon: "homepage",
      });
    }
    for (const c of settled.collections) {
      out.push({
        key: `collection-${c.id}`,
        href: `/admin/homepages/collections?id=${c.id}`,
        title: c.title,
        subtitle: `${c.type} collection · ${c.slug}`,
        badge: c.isActive ? "Active" : "Off",
        icon: "homepage",
      });
    }
    for (const cmp of settled.campaigns) {
      out.push({
        key: `campaign-${cmp.id}`,
        href: `/admin/homepages/campaigns?id=${cmp.id}`,
        title: cmp.name,
        subtitle: `Campaign · ${cmp.collection.name}`,
        badge: cmp.status,
        icon: "homepage",
      });
    }
    return out;
  }, [searchable, settled, term, canReadHomepage]);

  if (!mounted || !canSearchAny) {
    return null;
  }

  const go = (row: SearchRow) => {
    setOpen(false);
    setMobileOpen(false);
    setQuery("");
    setActiveIndex(-1);
    router.push(row.href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      e.currentTarget.blur();
      return;
    }
    if (!rows.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % rows.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i <= 0 ? rows.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(rows[activeIndex] ?? rows[0]);
    }
  };

  const showPanel = open && searchable;

  const renderResults = () => {
    if (!searchable) {
      return (
        <p className="px-3 py-4 text-xs text-muted-foreground text-center">
          Type at least 2 characters to search sellers, PANs, or products.
        </p>
      );
    }
    if (loading) {
      return (
        <p className="flex items-center gap-2 px-3 py-4 text-xs font-medium text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching...
        </p>
      );
    }
    if (rows.length === 0) {
      return (
        <p className="px-3 py-4 text-xs font-medium text-muted-foreground">
          No matching sellers or products for &ldquo;{term}&rdquo;.
        </p>
      );
    }
    return rows.map((row, idx) => (
      <button
        key={row.key}
        type="button"
        role="option"
        aria-selected={idx === activeIndex}
        onMouseDown={(e) => e.preventDefault()}
        onMouseEnter={() => setActiveIndex(idx)}
        onClick={() => go(row)}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left cursor-pointer transition-colors",
          idx === activeIndex ? "bg-primary/10" : "hover:bg-muted"
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          {row.icon === "seller" ? (
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : row.icon === "homepage" ? (
            <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xs font-semibold text-foreground">
            {row.title}
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            {row.subtitle}
          </span>
        </span>
        <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground/80">
          {row.badge}
        </span>
      </button>
    ));
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Search sellers and products"
        onClick={() => setMobileOpen(true)}
        className="md:hidden size-9 rounded-lg border-input bg-card text-muted-foreground hover:text-foreground"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
      </Button>

      <div
        ref={containerRef}
        className="relative hidden md:block md:w-60 lg:w-76 xl:w-88 group"
      >
        <Search
          aria-hidden="true"
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-3.5 w-3.5 group-focus-within:text-primary transition-colors pointer-events-none"
        />
        <Input
          ref={inputRef}
          value={query}
          maxLength={100}
          aria-label="Search sellers, PAN, or products"
          aria-expanded={showPanel}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={
            canReadHomepage && !canReadSellers && !canViewProducts
              ? "Search homepage, banners, collections..."
              : "Search sellers, products, homepage..."
          }
          className="w-full h-9 pl-9 pr-14 bg-muted/65 border-input/75 text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-primary focus-visible:bg-card transition-colors rounded-lg text-sm"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setActiveIndex(-1);
              setOpen(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <X className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 hidden lg:inline-flex items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
            Ctrl K
          </kbd>
        )}

        {showPanel && (
          <div
            role="listbox"
            className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-full min-w-80 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-left shadow-xl"
          >
            {renderResults()}
          </div>
        )}
      </div>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent className="w-[94vw] max-w-md p-4 gap-3 top-[18%] translate-y-0">
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="text-base">Quick Search</DialogTitle>
            <DialogDescription className="text-xs">
              Jump directly to a seller KYC file or catalog product.
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none"
            />
            <Input
              autoFocus
              value={query}
              maxLength={100}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(-1);
              }}
              onKeyDown={onKeyDown}
              placeholder={
            canReadHomepage && !canReadSellers && !canViewProducts
              ? "Search homepage, banners, collections..."
              : "Search sellers, products, homepage..."
          }
              className="h-10 pl-9 pr-9 rounded-lg"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(-1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div
            role="listbox"
            className="max-h-[55vh] overflow-y-auto space-y-0.5 rounded-lg border border-border bg-card p-1"
          >
            {renderResults()}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
