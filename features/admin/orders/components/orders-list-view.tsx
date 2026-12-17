"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { ordersAdminService } from "@/features/admin/orders/api.service";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/types/admin";

const ORDER_STATUSES: OrderStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "COMPLETED", "CANCELLED"];
const PAYMENT_STATUSES: PaymentStatus[] = [
  "PENDING",
  "PAID",
  "FAILED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
  "COD_PENDING",
  "COD_COLLECTED",
];
const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "PREPAID", label: "Prepaid" },
  { value: "COD", label: "Cash on delivery" },
];

const pick = <T extends string>(value: string | null | undefined, allowed: readonly T[]): T | "" =>
  value && (allowed as readonly string[]).includes(value.toUpperCase())
    ? (value.toUpperCase() as T)
    : "";

export function OrdersListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const [status, setStatus] = React.useState<OrderStatus | "">(
    pick(searchParams?.get("status"), ORDER_STATUSES)
  );
  const [paymentStatus, setPaymentStatus] = React.useState<PaymentStatus | "">(
    pick(searchParams?.get("paymentStatus"), PAYMENT_STATUSES)
  );
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod | "">(
    pick(searchParams?.get("paymentMethod"), ["PREPAID", "COD"] as const)
  );
  const [from, setFrom] = React.useState(searchParams?.get("from") || "");
  const [to, setTo] = React.useState(searchParams?.get("to") || "");
  const [seller, setSeller] = React.useState<PickerOption | null>(null);
  // Filters that only arrive through links (customer page, seller page).
  const [linkSellerId, setLinkSellerId] = React.useState(searchParams?.get("sellerId") || "");
  const [userId, setUserId] = React.useState(searchParams?.get("userId") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);

  const q = useDebounce(search.trim(), 350);
  const sellerId = seller?.id || linkSellerId;

  useUrlQuerySync("/admin/orders", {
    q,
    status,
    paymentStatus,
    paymentMethod,
    from,
    to,
    sellerId,
    userId,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(
    canView
      ? [q, status, paymentStatus, paymentMethod, from, to, sellerId, userId, page, limit].join("|")
      : null,
    () =>
      ordersAdminService.list({
        q: q || undefined,
        status: status || undefined,
        paymentStatus: paymentStatus || undefined,
        paymentMethod: paymentMethod || undefined,
        from: from || undefined,
        to: to || undefined,
        sellerId: sellerId || undefined,
        userId: userId || undefined,
        page,
        limit,
      })
  );

  if (user && !canView) {
    return (
      <PermissionRequiredCard permission="order.manage" description="to view and manage orders." />
    );
  }

  const hasFilters = Boolean(
    search || status || paymentStatus || paymentMethod || from || to || sellerId || userId
  );
  const resetPage = () => setPage(1);

  return (
    <div className="p-3 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Orders"
        title="Orders"
        description="Every customer order with its payment, seller parts and shipments. Open one to cancel, refund or add a note."
        actions={<RefreshButton loading={list.loading} onClick={list.reload} />}
      />

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                resetPage();
              }}
              placeholder="Order number, phone, seller part number or AWB…"
            />
            <FilterSelect
              value={status}
              onChange={(v) => {
                setStatus(v as OrderStatus | "");
                resetPage();
              }}
              options={ORDER_STATUSES.map((s) => ({ value: s, label: humanizeEnum(s) }))}
              allLabel="All order statuses"
              ariaLabel="Filter by order status"
            />
            <FilterSelect
              value={paymentStatus}
              onChange={(v) => {
                setPaymentStatus(v as PaymentStatus | "");
                resetPage();
              }}
              options={PAYMENT_STATUSES.map((s) => ({ value: s, label: humanizeEnum(s) }))}
              allLabel="All payment statuses"
              ariaLabel="Filter by payment status"
            />
            <FilterSelect
              value={paymentMethod}
              onChange={(v) => {
                setPaymentMethod(v as PaymentMethod | "");
                resetPage();
              }}
              options={PAYMENT_METHODS}
              allLabel="All payment methods"
              ariaLabel="Filter by payment method"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3 pt-0.5">
            <div className="space-y-1">
              <Label htmlFor="orders-from" className="text-xs font-medium text-muted-foreground">
                Placed from
              </Label>
              <Input
                id="orders-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  setFrom(e.target.value);
                  resetPage();
                }}
                className="h-9 w-full sm:w-[160px] rounded-lg text-[13px] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="orders-to" className="text-xs font-medium text-muted-foreground">
                Placed to
              </Label>
              <Input
                id="orders-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  resetPage();
                }}
                className="h-9 w-full sm:w-[160px] rounded-lg text-[13px] tabular-nums"
              />
            </div>
            {canPickSeller && (
              <div className="space-y-1 w-full sm:w-[260px]">
                <Label htmlFor="orders-seller-picker" className="text-xs font-medium text-muted-foreground">
                  Seller
                </Label>
                <SellerPicker
                  id="orders-seller-picker"
                  value={seller}
                  onChange={(next) => {
                    setSeller(next);
                    setLinkSellerId("");
                    resetPage();
                  }}
                  placeholder={!seller && linkSellerId ? "Seller from link" : "Any seller"}
                />
              </div>
            )}
            <div className="flex items-center gap-3 sm:ml-auto min-h-9">
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setStatus("");
                    setPaymentStatus("");
                    setPaymentMethod("");
                    setFrom("");
                    setTo("");
                    setSeller(null);
                    setLinkSellerId("");
                    setUserId("");
                    resetPage();
                  }}
                  className="h-8 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear filters
                </Button>
              )}
              {list.data && !list.error && <TotalCount total={list.meta.total_items} label="Total matching" />}
            </div>
          </div>
          {userId && (
            <p className="text-[13px] text-muted-foreground">
              Showing one customer&apos;s orders.{" "}
              <Link href={`/admin/customers/${userId}`} className="text-primary font-medium hover:underline">
                Open customer
              </Link>
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-border bg-card py-0 overflow-hidden">
        {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}
        {!list.data || (list.error && list.items.length === 0) ? (
          list.loading && <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={ShoppingCart}
            title="No orders found"
            description={hasFilters ? "No orders match these filters." : "No orders have been placed yet."}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Seller parts</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((o) => (
                <TableRow
                  key={o.id}
                  className="cursor-pointer align-middle"
                  onClick={() => router.push(`/admin/orders/${o.id}`)}
                >
                  <TableCell className="whitespace-nowrap">
                    <div className="font-semibold font-mono text-sm text-foreground">{o.orderNumber}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(o.placedAt || o.createdAt)}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[160px] max-w-[230px] whitespace-normal">
                    <div className="text-sm font-medium text-foreground break-words">
                      {o.user?.name || "—"}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {o.user?.phone}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">
                    <div className="text-sm font-semibold text-foreground">
                      {formatMoney(o.grandTotal)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {o.itemCount} item{o.itemCount === 1 ? "" : "s"}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="text-xs font-medium text-[var(--admin-body)]">
                      {o.paymentMethodLabel}
                    </div>
                    <StatusBadge
                      label={o.paymentStatusLabel}
                      tone={getStatusTone(o.paymentStatus)}
                      className="mt-1"
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <StatusBadge label={o.statusLabel} tone={getStatusTone(o.status)} />
                  </TableCell>
                  <TableCell className="min-w-[210px] max-w-[280px] whitespace-normal">
                    <div className="flex flex-col gap-1.5">
                      {o.fulfillments.slice(0, 3).map((f) => (
                        <div key={f.id} className="flex items-center gap-1.5 text-xs min-w-0">
                          <StatusBadge label={f.statusLabel} tone={getStatusTone(f.status)} />
                          <span className="min-w-0 break-words text-[var(--admin-body)]">
                            {f.sellerName || f.fulfillmentNumber}
                          </span>
                        </div>
                      ))}
                      {o.fulfillments.length > 3 && (
                        <span className="text-xs text-muted-foreground">
                          +{o.fulfillments.length - 3} more
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button asChild size="sm" variant="outline" className="h-8 rounded-lg gap-1 text-xs font-medium">
                      <Link href={`/admin/orders/${o.id}`}>
                        Open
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
          itemLabel="orders"
        />
      )}
    </div>
  );
}
