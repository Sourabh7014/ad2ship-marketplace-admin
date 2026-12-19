"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AuthenticatedImage } from "@/components/admin/authenticated-media";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  formatDateTime,
  getCatalogStatusBadge,
  getStatusTone,
} from "@/lib/admin-format";
import type {
  AdminGroupProduct,
  AdminGroupSize,
  AdminProductGroup,
} from "@/types/admin";
import { cn } from "@/lib/utils";

const productHref = (id: string) => `/admin/catalog/products/${id}`;

/** One colour: its own status. Several: how many are live and how many are drafts. */
function GroupStatus({ group }: { group: AdminProductGroup }) {
  if (group.productCount === 1)
    return <StatusBadge {...getCatalogStatusBadge(group.products[0])} />;
  return (
    <div className="flex flex-wrap gap-1">
      {group.liveProductCount > 0 && (
        <StatusBadge tone="success" label={`${group.liveProductCount} live`} />
      )}
      {group.draftProductCount > 0 && (
        <StatusBadge tone="neutral" label={`${group.draftProductCount} draft`} />
      )}
    </div>
  );
}

/** "M Live", "L No price", "XL Off" — the product owner's listing on the size. */
function SizeLine({ size }: { size: AdminGroupSize }) {
  const { ownerListing } = size;
  const label = !size.isActive
    ? "Off"
    : ownerListing
      ? ownerListing.listingStatusLabel
      : "No price";
  return (
    <li
      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs"
      title={
        ownerListing?.blockedReason
          ? `Blocked: ${ownerListing.blockedReason}`
          : size.variantCode
      }
    >
      <span className="min-w-9 font-mono font-semibold text-foreground">
        {size.size}
      </span>
      {size.isActive && ownerListing ? (
        <StatusBadge tone={getStatusTone(ownerListing.listingStatus)} label={label} />
      ) : (
        <span className="text-muted-foreground">{label}</span>
      )}
      {size.otherSellerListings > 0 && (
        <span className="text-muted-foreground">
          + {size.otherSellerListings} other{" "}
          {size.otherSellerListings === 1 ? "seller" : "sellers"}
        </span>
      )}
    </li>
  );
}

/** A colour of the group with its sizes; links to the product page. */
function ColourCard({ product }: { product: AdminGroupProduct }) {
  return (
    <li className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-2.5">
        <AuthenticatedImage
          srcPath={product.mainImageUrl}
          alt={`${product.title}, ${product.baseColour}`}
          className="h-10 w-10 rounded-md object-cover border border-border shrink-0"
          fallbackClassName="h-10 w-10 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-foreground">
            {product.baseColour}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {product.title}
          </div>
        </div>
        <StatusBadge {...getCatalogStatusBadge(product)} />
        <Button asChild size="sm" variant="outline" className="rounded-lg h-8">
          <Link href={productHref(product.id)} aria-label={`View ${product.title}, ${product.baseColour}`}>
            View
          </Link>
        </Button>
      </div>
      {product.sizes.length > 0 ? (
        <ul className="mt-2.5 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {product.sizes.map((s) => (
            <SizeLine key={s.id} size={s} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">No sizes yet</p>
      )}
    </li>
  );
}

/**
 * One row per design (a seller's colours of one style group), with colours, sizes and listing
 * statuses opening underneath. Read-only: sellers publish their own products.
 */
export function ProductGroupsTable({ groups }: { groups: AdminProductGroup[] }) {
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const counts = (g: AdminProductGroup) =>
    `${g.productCount} ${g.productCount === 1 ? "colour" : "colours"} · ${g.sizeCount} ${
      g.sizeCount === 1 ? "size" : "sizes"
    } · ${g.liveListingCount} of ${g.listingCount} listings live`;

  return (
    <>
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead>Product</TableHead>
              <TableHead>Brand &amp; Category</TableHead>
              <TableHead>Seller</TableHead>
              <TableHead className="text-right">Colours</TableHead>
              <TableHead className="text-right">Sizes</TableHead>
              <TableHead className="text-right">Listings live</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => {
              const expanded = open.has(g.key);
              const panelId = `product-group-${g.key}`;
              return (
                <React.Fragment key={g.key}>
                  <TableRow
                    className={cn("cursor-pointer", expanded && "bg-muted/40")}
                    onClick={() => toggle(g.key)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => toggle(g.key)}
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        aria-label={
                          expanded
                            ? `Hide colours and sizes of ${g.title}`
                            : `Show colours and sizes of ${g.title}`
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {expanded ? (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3 min-w-[220px] max-w-[300px]">
                        <AuthenticatedImage
                          srcPath={g.mainImageUrl}
                          alt={g.title}
                          className="h-11 w-11 rounded-lg object-cover border border-border shrink-0"
                          fallbackClassName="h-11 w-11 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground line-clamp-2 wrap-anywhere">
                            {g.title}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {g.genderLabel}
                            {g.styleGroupCode && (
                              <span className="font-mono"> · {g.styleGroupCode}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal text-xs">
                      <div className="font-semibold text-foreground">{g.brand.name}</div>
                      <div className="text-muted-foreground">{g.category.name}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {g.seller ? (
                        <>
                          <div className="font-semibold text-foreground">{g.seller.displayName}</div>
                          <div className="text-muted-foreground truncate max-w-[180px]">{g.seller.legalName}</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{g.productCount}</TableCell>
                    <TableCell className="text-right tabular-nums">{g.sizeCount}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {g.liveListingCount}
                      <span className="text-muted-foreground"> / {g.listingCount}</span>
                    </TableCell>
                    <TableCell>
                      <GroupStatus group={g} />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums text-muted-foreground">
                      {formatDateTime(g.updatedAt)}
                    </TableCell>
                  </TableRow>
                  {expanded && (
                    <TableRow id={panelId} className="bg-muted/20 hover:bg-muted/20">
                      <TableCell colSpan={9} className="whitespace-normal p-4">
                        <ul className="space-y-2.5">
                          {g.products.map((p) => (
                            <ColourCard key={p.id} product={p} />
                          ))}
                        </ul>
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <ul className="lg:hidden divide-y divide-border/70">
        {groups.map((g) => {
          const expanded = open.has(g.key);
          const panelId = `product-group-m-${g.key}`;
          return (
            <li key={g.key}>
              <button
                type="button"
                onClick={() => toggle(g.key)}
                aria-expanded={expanded}
                aria-controls={panelId}
                className="flex w-full items-start gap-3 p-4 text-left hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <AuthenticatedImage
                  srcPath={g.mainImageUrl}
                  alt={g.title}
                  className="h-14 w-14 rounded-lg object-cover border border-border shrink-0"
                  fallbackClassName="h-14 w-14 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm text-foreground line-clamp-2">{g.title}</p>
                    <GroupStatus group={g} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {g.brand.name} · {g.seller?.displayName || "—"}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">{counts(g)}</p>
                </div>
                {expanded ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
              </button>
              {expanded && (
                <ul id={panelId} className="space-y-2.5 bg-muted/20 p-4">
                  {g.products.map((p) => (
                    <ColourCard key={p.id} product={p} />
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
