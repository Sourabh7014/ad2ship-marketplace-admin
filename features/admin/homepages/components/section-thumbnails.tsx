"use client";

import * as React from "react";
import {
  Award,
  Columns3,
  GalleryHorizontal,
  Grid2x2,
  Image as ImageIcon,
  LayoutGrid,
  Megaphone,
  Package,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  TicketPercent,
  Wallet,
} from "lucide-react";
import type { SectionUiMeta } from "../homepage-rules";

export function SectionTypeIcon({
  type,
  className = "h-4 w-4",
}: {
  type: string;
  className?: string;
}) {
  switch (type) {
    case "CATEGORY_NAV":
    case "CATEGORY_GRID":
    case "TRENDING_CATEGORIES":
      return <LayoutGrid className={className} aria-hidden="true" />;
    case "BANNER_SLIDER":
    case "DEPARTMENT_BANNERS":
    case "FULL_WIDTH_BANNER":
      return <ImageIcon className={className} aria-hidden="true" />;
    case "HERO_WITH_SIDE_BANNERS":
      return <Columns3 className={className} aria-hidden="true" />;
    case "BUDGET_GRID":
      return <Wallet className={className} aria-hidden="true" />;
    case "PROMO_STRIP":
      return <Megaphone className={className} aria-hidden="true" />;
    case "TRUST_STRIP":
      return <ShieldCheck className={className} aria-hidden="true" />;
    case "CATEGORY_DEAL_GRID":
      return <Tag className={className} aria-hidden="true" />;
    case "COLLECTION_GROUPS":
    case "COLLECTION_GRID":
      return <Grid2x2 className={className} aria-hidden="true" />;
    case "OCCASION_GRID":
      return <Sparkles className={className} aria-hidden="true" />;
    case "PRODUCT_CAROUSEL":
      return <GalleryHorizontal className={className} aria-hidden="true" />;
    case "LOOK_COLLECTION":
      return <Package className={className} aria-hidden="true" />;
    case "FEATURED_BRANDS":
      return <Award className={className} aria-hidden="true" />;
    case "FEATURED_SELLERS":
      return <Store className={className} aria-hidden="true" />;
    case "COUPON_STRIP":
      return <TicketPercent className={className} aria-hidden="true" />;
    default:
      return <LayoutGrid className={className} aria-hidden="true" />;
  }
}

export function SectionThumbnail({
  kind,
}: {
  kind: SectionUiMeta["thumbnailKind"];
}) {
  return (
    <div
      aria-hidden="true"
      className="h-14 w-full rounded-lg border border-border/80 bg-muted/40 p-1.5 flex flex-col justify-center overflow-hidden"
    >
      {kind === "nav" && (
        <div className="flex items-center gap-1.5 justify-between px-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div className="h-5 w-5 rounded-full bg-primary/20 border border-primary/30" />
              <div className="h-1 w-4 rounded bg-muted-foreground/30" />
            </div>
          ))}
        </div>
      )}

      {kind === "slider" && (
        <div className="space-y-1">
          <div className="h-8 w-full rounded bg-primary/20 border border-primary/30 flex items-center px-2">
            <div className="h-1.5 w-10 rounded bg-primary/50" />
          </div>
          <div className="flex justify-center gap-1">
            <div className="h-1 w-3 rounded-full bg-primary/60" />
            <div className="h-1 w-1 rounded-full bg-muted-foreground/30" />
            <div className="h-1 w-1 rounded-full bg-muted-foreground/30" />
          </div>
        </div>
      )}

      {kind === "budget" && (
        <div className="grid grid-cols-4 gap-1 h-full">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded bg-amber-500/15 border border-amber-500/30 flex flex-col items-center justify-center p-0.5"
            >
              <div className="h-1.5 w-5 rounded bg-amber-600/40" />
            </div>
          ))}
        </div>
      )}

      {kind === "promo" && (
        <div className="grid grid-cols-2 gap-1.5 h-8">
          <div className="rounded bg-primary/15 border border-primary/30 flex items-center px-1.5">
            <div className="h-1.5 w-8 rounded bg-primary/50" />
          </div>
          <div className="rounded bg-sky-500/15 border border-sky-500/30 flex items-center px-1.5">
            <div className="h-1.5 w-8 rounded bg-sky-600/40" />
          </div>
        </div>
      )}

      {kind === "grid" && (
        <div className="grid grid-cols-4 grid-rows-2 gap-1 h-full">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded bg-primary/15 border border-primary/25" />
          ))}
        </div>
      )}

      {kind === "carousel" && (
        <div className="grid grid-cols-4 gap-1 h-full">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded border border-border bg-card flex flex-col p-0.5 gap-0.5">
              <div className="flex-1 rounded-xs bg-primary/15" />
              <div className="h-1 w-full rounded bg-muted-foreground/30" />
            </div>
          ))}
        </div>
      )}

      {kind === "hero-side" && (
        <div className="grid grid-cols-4 grid-rows-2 gap-1 h-full">
          <div className="rounded bg-sky-500/20 border border-sky-500/30" />
          <div className="col-span-2 row-span-2 rounded bg-primary/25 border border-primary/35" />
          <div className="rounded bg-sky-500/20 border border-sky-500/30" />
          <div className="rounded bg-sky-500/20 border border-sky-500/30" />
          <div className="rounded bg-sky-500/20 border border-sky-500/30" />
        </div>
      )}

      {kind === "trust" && (
        <div className="grid grid-cols-5 gap-1 h-7">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <div className="h-2 w-2 rounded-full bg-emerald-600/50" />
            </div>
          ))}
        </div>
      )}

      {kind === "groups" && (
        <div className="grid grid-cols-3 gap-1 h-full">
          {[0, 1, 2].map((g) => (
            <div key={g} className="rounded border border-primary/25 bg-primary/10 p-0.5 grid grid-cols-2 grid-rows-2 gap-0.5">
              <div className="rounded-xs bg-card/80" />
              <div className="rounded-xs bg-card/80" />
              <div className="rounded-xs bg-card/80" />
              <div className="rounded-xs bg-card/80" />
            </div>
          ))}
        </div>
      )}

      {kind === "banners-4" && (
        <div className="grid grid-cols-4 gap-1 h-full">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="rounded bg-primary/20 border border-primary/30" />
          ))}
        </div>
      )}

      {kind === "occasion" && (
        <div className="grid grid-cols-5 gap-1 h-full">
          <div className="col-span-3 grid grid-cols-2 grid-rows-2 gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded bg-primary/15 border border-primary/25" />
            ))}
          </div>
          <div className="col-span-2 rounded bg-amber-500/20 border border-amber-500/35" />
        </div>
      )}

      {kind === "full-banner" && (
        <div className="h-8 w-full rounded bg-primary/25 border border-primary/35 flex items-center justify-center">
          <div className="h-1.5 w-16 rounded bg-primary/50" />
        </div>
      )}

      {kind === "look" && (
        <div className="grid grid-cols-3 gap-1 h-full">
          <div className="rounded bg-fuchsia-500/20 border border-fuchsia-500/30" />
          <div className="rounded border border-border bg-card" />
          <div className="rounded border border-border bg-card" />
        </div>
      )}

      {(kind === "brands" || kind === "sellers") && (
        <div className="grid grid-cols-4 gap-1 h-8">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-md border border-border bg-card flex items-center justify-center"
            >
              <div className="h-2.5 w-6 rounded bg-muted-foreground/25" />
            </div>
          ))}
        </div>
      )}

      {kind === "coupons" && (
        <div className="grid grid-cols-3 gap-1 h-8">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded border border-dashed border-emerald-500/50 bg-emerald-500/10 flex items-center justify-center"
            >
              <div className="h-1.5 w-7 rounded bg-emerald-600/40" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
