"use client";

import * as React from "react";
import { Boxes, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import useDebounce from "@/hooks/use-debounce";
import { useAdminList } from "@/hooks/use-admin-query";
import { formatDateTime, getStatusTone } from "@/lib/admin-format";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import type { InventoryBalance } from "@/types/admin";
import { cn } from "@/lib/utils";

export function SellerInventoryTab({
  sellerId,
  warehouses,
}: {
  sellerId: string;
  /** The seller's warehouses, for the filter. */
  warehouses: { id: string; name: string; code: string }[];
}) {
  const [warehouseId, setWarehouseId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [limit, setLimit] = React.useState(20);
  const q = useDebounce(search.trim(), 350);
  const [movementsFor, setMovementsFor] = React.useState<InventoryBalance | null>(null);

  const list = useAdminList(`${sellerId}:${warehouseId}:${q}:${page}:${limit}`, () =>
    sellerKycService.listInventory(sellerId, {
      warehouseId: warehouseId || undefined,
      q: q || undefined,
      page,
      limit,
    })
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search SKU…"
        />
        {warehouses.length > 0 && (
          <FilterSelect
            value={warehouseId}
            onChange={(v) => {
              setWarehouseId(v);
              setPage(1);
            }}
            options={warehouses.map((w) => ({ value: w.id, label: `${w.name} (${w.code})` }))}
            allLabel="All warehouses"
            ariaLabel="Filter inventory by warehouse"
            className="sm:w-[240px]"
          />
        )}
        <div className="flex items-center gap-3 sm:ml-auto">
          <TotalCount total={list.meta.total_items} label="Stock rows" />
          <RefreshButton loading={list.loading} onClick={list.reload} />
        </div>
      </div>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 py-0 overflow-hidden shadow-xs">
        {list.loading && !list.data ? (
          <ListSkeleton rows={5} />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={Boxes}
            title="No stock rows"
            description={
              warehouseId || q
                ? "No stock matches these filters."
                : "This seller has not stocked any listing yet."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Listing</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">On hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Damaged</TableHead>
                  <TableHead className="text-right">Safety</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Movements</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="max-w-[260px]">
                      <div className="font-semibold text-foreground line-clamp-2 whitespace-normal">
                        {b.listing.productTitle}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        <span className="font-mono">{b.listing.sellerSku}</span> · Size{" "}
                        {b.listing.size}
                      </div>
                      <StatusBadge
                        label={b.listing.listingStatusLabel}
                        tone={getStatusTone(b.listing.listingStatus)}
                        className="mt-1"
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium text-foreground">{b.warehouse.name}</div>
                      <div className="font-mono text-muted-foreground">{b.warehouse.code}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{b.onHand}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.reserved}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.damaged}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.safetyStock}</TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums font-semibold",
                        b.available <= 0 && "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {b.available}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTime(b.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setMovementsFor(b)}
                        className="rounded-lg gap-1 text-xs"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setLimit(n);
            setPage(1);
          }}
          itemLabel="rows"
        />
      )}

      <Dialog open={Boolean(movementsFor)} onOpenChange={(v) => !v && setMovementsFor(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Stock movements</DialogTitle>
            <DialogDescription>
              {movementsFor
                ? `${movementsFor.listing.productTitle} · ${movementsFor.listing.sellerSku} · ${movementsFor.warehouse.name}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {movementsFor && (
            <MovementsList sellerId={sellerId} balanceId={movementsFor.id} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Delta({ value }: { value: number }) {
  if (!value) return <span className="text-muted-foreground">0</span>;
  return (
    <span
      className={cn(
        "font-semibold",
        value > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
      )}
    >
      {value > 0 ? `+${value}` : value}
    </span>
  );
}

function MovementsList({ sellerId, balanceId }: { sellerId: string; balanceId: string }) {
  const [page, setPage] = React.useState(1);
  const list = useAdminList(`${balanceId}:${page}`, () =>
    sellerKycService.listMovements(sellerId, balanceId, { page, limit: 50 })
  );

  if (list.loading && !list.data) return <ListSkeleton rows={4} />;
  if (list.error && !list.data) return <ErrorBanner error={list.error} onRetry={list.reload} />;
  if (list.items.length === 0) {
    return <ListEmpty icon={History} title="No movements" description="Nothing has moved yet." />;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="text-right">On hand</TableHead>
              <TableHead className="text-right">Reserved</TableHead>
              <TableHead className="text-right">Damaged</TableHead>
              <TableHead>Note / Reference</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.items.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="text-xs tabular-nums whitespace-nowrap">
                  {formatDateTime(m.createdAt)}
                </TableCell>
                <TableCell className="text-xs font-medium">{m.movementTypeLabel}</TableCell>
                <TableCell className="text-right tabular-nums text-xs">
                  <Delta value={m.onHandDelta} />
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs">
                  <Delta value={m.reservedDelta} />
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs">
                  <Delta value={m.damagedDelta} />
                </TableCell>
                <TableCell className="text-xs text-muted-foreground max-w-[260px] whitespace-normal wrap-anywhere">
                  {m.note || "—"}
                  {m.orderItemId && (
                    <div className="font-mono text-[11px]">Order item {m.orderItemId.slice(0, 8)}</div>
                  )}
                  {m.returnRequestId && (
                    <div className="font-mono text-[11px]">
                      Return {m.returnRequestId.slice(0, 8)}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {list.meta.total_pages > 1 && (
        <AdminPaginationBar meta={list.meta} onPageChange={setPage} itemLabel="movements" />
      )}
    </div>
  );
}
