"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Ban, Loader2, PackageSearch, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import useDebounce from "@/hooks/use-debounce";
import { useAdminQuery } from "@/hooks/use-admin-query";
import {
  clientValidationError,
  notifyAdminApiError,
  parseAdminApiError,
} from "@/lib/admin-api";
import { formatDateTime, formatMoney, getStatusTone } from "@/lib/admin-format";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import type { ListingStatus, SellerListing } from "@/types/admin";

const LISTING_STATUS_OPTIONS: { value: ListingStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "PAUSED", label: "Paused" },
  { value: "BLOCKED", label: "Blocked" },
  { value: "DRAFT", label: "Draft" },
  { value: "ARCHIVED", label: "Archived" },
];

export function SellerListingsTab({
  sellerId,
  canManage,
}: {
  sellerId: string;
  /** seller.manage: block / unblock. */
  canManage: boolean;
}) {
  const [status, setStatus] = React.useState<ListingStatus | "">("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const q = useDebounce(search.trim(), 350);

  const list = useAdminQuery(
    `${sellerId}:${status}:${q}:${page}:${limit}`,
    () =>
      sellerKycService.listListingsByProduct(sellerId, {
        status: status || undefined,
        q: q || undefined,
        page,
        limit,
      })
  );
  const products = list.data?.data.products ?? [];
  const meta = list.data?.meta;

  const [blockTarget, setBlockTarget] = React.useState<SellerListing | null>(null);
  const [unblockingId, setUnblockingId] = React.useState<string | null>(null);

  const replaceRow = (row: SellerListing) =>
    list.setData((prev) => ({
      ...prev,
      data: {
        ...prev.data,
        products: prev.data.products.map((p) => ({
          ...p,
          listings: p.listings.map((l) => (l.id === row.id ? row : l)),
        })),
      },
    }));

  const handleUnblock = async (listing: SellerListing) => {
    setUnblockingId(listing.id);
    try {
      const res = await sellerKycService.unblockListing(sellerId, listing.id);
      toast.success(res.message || "Listing unblocked. It is now paused.");
      replaceRow(res.data);
    } catch (err) {
      const parsed = notifyAdminApiError(err);
      if (parsed.code === "LISTING_NOT_BLOCKED") list.reload();
    } finally {
      setUnblockingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search SKU or product title…"
        />
        <FilterSelect
          value={status}
          onChange={(v) => {
            setStatus(v as ListingStatus | "");
            setPage(1);
          }}
          options={LISTING_STATUS_OPTIONS}
          allLabel="All statuses"
          ariaLabel="Filter listings by status"
        />
        <div className="flex items-center gap-3 sm:ml-auto">
          <TotalCount total={meta?.total_items ?? 0} label="Products" />
          <TotalCount total={list.data?.data.listingCount ?? 0} label="Listings (sizes)" />
          <RefreshButton loading={list.loading} onClick={list.reload} />
        </div>
      </div>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 py-0 overflow-hidden shadow-xs">
        {list.loading && !list.data ? (
          <ListSkeleton rows={5} />
        ) : products.length === 0 ? (
          <ListEmpty
            icon={PackageSearch}
            title="No listings"
            description={
              status || q ? "No listings match these filters." : "This seller has no listings yet."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU / Size</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                  {canManage && <TableHead className="text-right">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.flatMap((p) => p.listings.map((l, i) => (
                  <TableRow key={l.id}>
                    {i === 0 && (
                      <TableCell rowSpan={p.listings.length} className="max-w-[280px] align-top">
                        <Link
                          href={`/admin/catalog/products/${p.id}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline line-clamp-2 whitespace-normal"
                        >
                          {l.product.title}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {l.product.brandName}
                          {l.product.baseColour ? ` · ${l.product.baseColour}` : ""}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {p.listings.length} {p.listings.length === 1 ? "size" : "sizes"}
                        </div>
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="font-mono text-xs">{l.sellerSku}</div>
                      <div className="text-xs text-muted-foreground">
                        Size {l.variant.size} · {l.variant.variantCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div className="font-semibold">{formatMoney(l.sellingPrice)}</div>
                      <div className="text-xs text-muted-foreground">
                        MRP {formatMoney(l.mrp)}
                        {l.discountPercent ? ` · ${l.discountPercent}% off` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div
                        className="font-semibold"
                        title={l.stock
                          .map((s) => `${s.warehouseName} (${s.warehouseCode}): ${s.available} available of ${s.onHand}`)
                          .join("\n")}
                      >
                        {l.available}
                        <span className="text-muted-foreground font-normal"> / {l.onHand}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        available / on hand
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      <StatusBadge
                        label={l.listingStatusLabel}
                        tone={getStatusTone(l.listingStatus)}
                      />
                      {l.blockedReason && (
                        <div
                          className="mt-1 text-xs text-muted-foreground truncate"
                          title={l.blockedReason}
                        >
                          {l.blockedReason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTime(l.updatedAt)}
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        {l.listingStatus === "BLOCKED" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={unblockingId === l.id}
                            onClick={() => handleUnblock(l)}
                            className="rounded-lg gap-1 text-xs"
                          >
                            {unblockingId === l.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            Unblock
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setBlockTarget(l)}
                            className="rounded-lg gap-1 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Block
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                )))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {meta && meta.total_items > 0 && (
        <AdminPaginationBar
          meta={meta}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setLimit(n);
            setPage(1);
          }}
          itemLabel="products"
        />
      )}

      {blockTarget && (
        <BlockListingDialog
          sellerId={sellerId}
          listing={blockTarget}
          onClose={() => setBlockTarget(null)}
          onBlocked={replaceRow}
          onStale={list.reload}
        />
      )}
    </div>
  );
}

function BlockListingDialog({
  sellerId,
  listing,
  onClose,
  onBlocked,
  onStale,
}: {
  sellerId: string;
  listing: SellerListing;
  onClose: () => void;
  onBlocked: (row: SellerListing) => void;
  onStale: () => void;
}) {
  const [reason, setReason] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Block listing"
      description={`${listing.product.title} · ${listing.sellerSku} (size ${listing.variant.size})`}
      submitLabel="Block listing"
      tone="danger"
      notice="The listing becomes Blocked and stops selling. Unblocking it later moves it to Paused."
      onSubmit={async () => {
        if (!reason.trim()) throw clientValidationError({ reason: "Reason is required." });
        try {
          const res = await sellerKycService.blockListing(sellerId, listing.id, { reason });
          toast.success(res.message || "Listing blocked.");
          onBlocked(res.data);
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "LISTING_ALREADY_BLOCKED") onStale();
          throw parsed;
        }
      }}
    >
      <FormField label="Reason" name="reason" required hint="Up to 500 characters.">
        <Textarea
          id="reason"
          rows={4}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Policy or quality issue with this listing…"
        />
      </FormField>
    </FormDialog>
  );
}
