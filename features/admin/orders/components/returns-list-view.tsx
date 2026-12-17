"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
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
import { SellerPicker, type PickerOption } from "@/components/admin/pickers";
import useDebounce from "@/hooks/use-debounce";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { formatDateTime, formatMoney, getStatusTone, humanizeEnum } from "@/lib/admin-format";
import { returnsAdminService } from "@/features/admin/orders/api.service";
import type { ReturnStatus, ReturnType } from "@/types/admin";

const RETURN_STATUSES: ReturnStatus[] = [
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "PICKUP_SCHEDULED",
  "PICKED_UP",
  "QC_PASSED",
  "QC_FAILED",
  "RECEIVED_BY_SELLER",
  "REFUND_INITIATED",
  "EXCHANGE_DISPATCHED",
  "COMPLETED",
  "CANCELLED",
];

export function ReturnsListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  const initialStatus = (searchParams?.get("status") || "").toUpperCase();
  const initialType = (searchParams?.get("type") || "").toUpperCase();
  const [status, setStatus] = React.useState<ReturnStatus | "">(
    RETURN_STATUSES.includes(initialStatus as ReturnStatus) ? (initialStatus as ReturnStatus) : ""
  );
  const [type, setType] = React.useState<ReturnType | "">(
    initialType === "RETURN" || initialType === "EXCHANGE" ? initialType : ""
  );
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const [seller, setSeller] = React.useState<PickerOption | null>(null);
  const [linkSellerId, setLinkSellerId] = React.useState(searchParams?.get("sellerId") || "");
  const [userId, setUserId] = React.useState(searchParams?.get("userId") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const q = useDebounce(search.trim(), 350);
  const sellerId = seller?.id || linkSellerId;

  useUrlQuerySync("/admin/returns", {
    status,
    type,
    q,
    sellerId,
    userId,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(
    canView ? [status, type, q, sellerId, userId, page, limit].join("|") : null,
    () =>
      returnsAdminService.list({
        status: status || undefined,
        type: type || undefined,
        q: q || undefined,
        sellerId: sellerId || undefined,
        userId: userId || undefined,
        page,
        limit,
      })
  );

  if (user && !canView) {
    return <PermissionRequiredCard permission="order.manage" description="to view returns." />;
  }

  const hasFilters = Boolean(status || type || search || sellerId || userId);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Orders"
        title="Returns & Exchanges"
        description="Approve or reject new requests, record the quality check once the item is back, or cancel a request."
        actions={<RefreshButton loading={list.loading} onClick={list.reload} />}
      />

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5">
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Return number or order number…"
            />
            <FilterSelect
              value={status}
              onChange={(v) => {
                setStatus(v as ReturnStatus | "");
                setPage(1);
              }}
              options={RETURN_STATUSES.map((s) => ({ value: s, label: humanizeEnum(s) }))}
              allLabel="All statuses"
              ariaLabel="Filter returns by status"
            />
            <FilterSelect
              value={type}
              onChange={(v) => {
                setType(v as ReturnType | "");
                setPage(1);
              }}
              options={[
                { value: "RETURN", label: "Return" },
                { value: "EXCHANGE", label: "Exchange" },
              ]}
              allLabel="Returns & exchanges"
              ariaLabel="Filter by type"
            />
            {canPickSeller && (
              <SellerPicker
                value={seller}
                onChange={(next) => {
                  setSeller(next);
                  setLinkSellerId("");
                  setPage(1);
                }}
                placeholder={!seller && linkSellerId ? "Seller from link" : "Any seller"}
                className="w-full lg:w-[240px]"
              />
            )}
            <div className="flex items-center gap-3 lg:ml-auto min-h-9">
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStatus("");
                    setType("");
                    setSearch("");
                    setSeller(null);
                    setLinkSellerId("");
                    setUserId("");
                    setPage(1);
                  }}
                  className="h-8 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear filters
                </Button>
              )}
              <TotalCount total={list.meta.total_items} label="Total matching" />
            </div>
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border bg-card py-0 overflow-hidden">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={Undo2}
            title="No returns found"
            description={hasFilters ? "No returns match these filters." : "No return requests yet."}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Return</TableHead>
                <TableHead>Item</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Seller</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((r) => (
                <TableRow
                  key={r.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/admin/returns/${r.id}`)}
                >
                  <TableCell className="whitespace-nowrap">
                    <div className="font-mono font-semibold text-sm text-foreground">{r.returnNumber}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {r.typeLabel} · {formatDateTime(r.createdAt)}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[200px] max-w-[300px] whitespace-normal">
                    <div className="font-medium text-foreground break-words">
                      {r.orderItem.productTitle}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      Order {r.orderItem.order.orderNumber} · Qty {r.quantity} ·{" "}
                      {formatMoney(r.orderItem.lineTotal)}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[140px] max-w-[210px] whitespace-normal">
                    <div className="font-medium text-foreground break-words">{r.user?.name || "—"}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">{r.user?.phone}</div>
                  </TableCell>
                  <TableCell className="min-w-[130px] max-w-[200px] whitespace-normal text-[13px] text-[var(--admin-body)] break-words">
                    {r.seller.displayName}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <StatusBadge label={r.statusLabel} tone={getStatusTone(r.status)} />
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button asChild size="sm" variant="outline" className="h-8 rounded-lg gap-1 text-xs font-medium">
                      <Link href={`/admin/returns/${r.id}`}>
                        {r.status === "REQUESTED" ? "Review" : "Open"}
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="returns"
        />
      )}
    </div>
  );
}
