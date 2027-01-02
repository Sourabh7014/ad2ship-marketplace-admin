"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  Ban,
  MessageSquarePlus,
  ReceiptIndianRupee,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { RefreshButton } from "@/components/admin/list-kit";
import {
  BackLink,
  DetailGrid,
  DetailSkeleton,
  InvalidIdCard,
  SectionCard,
} from "@/components/admin/detail-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import {
  formatDateTime,
  formatMoney,
  formatPercent,
  getStatusTone,
  humanizeEnum,
  isValidUuid,
  toAmount,
} from "@/lib/admin-format";
import {
  CANCELLABLE_FULFILLMENT_STATUSES,
  ordersAdminService,
} from "@/features/admin/orders/api.service";
import { DeliveryDemo } from "./delivery-demo";
import { AddressBlock, RefundsTable, ShipmentList } from "./order-shared";
import type { FulfillmentOrder, OrderDetail } from "@/types/admin";
import { cn } from "@/lib/utils";

/** Errors that mean the order changed under us: reload it. */
const STALE_CODES = new Set([
  "ORDER_NOT_CANCELLABLE",
  "ORDER_ALREADY_SHIPPED",
  "FULFILLMENT_NOT_CANCELLABLE",
  "NOTHING_TO_REFUND",
  "REFUND_AMOUNT_TOO_HIGH",
  "STATUS_CHANGED",
  "WAREHOUSE_CHANGE_UNAVAILABLE",
]);

export function OrderDetailView({ orderId }: { orderId: string }) {
  const { user } = useUser();
  const [reconciling, setReconciling] = React.useState(false);
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const canSeeRefunds = hasAdminPermission(user, ADMIN_PERMISSIONS.REFUND_APPROVE);
  const validId = isValidUuid(orderId);

  const query = useAdminQuery(validId && canView ? `order:${orderId}` : null, () =>
    ordersAdminService.get(orderId).then((r) => r.data)
  );
  const order = query.data;

  const [dialog, setDialog] = React.useState<
    | { kind: "cancel" }
    | { kind: "warehouse"; part: FulfillmentOrder }
    | { kind: "cancel-part"; part: FulfillmentOrder }
    | { kind: "refund" }
    | { kind: "note" }
    | null
  >(null);

  /** Actions answer with the whole updated order; show it without another request. */
  const applyOrder = (next: OrderDetail) => query.setData(() => next);
  const failAction = (err: unknown): never => {
    const parsed = parseAdminApiError(err);
    if (STALE_CODES.has(parsed.code)) query.reload();
    throw parsed;
  };

  if (!validId) {
    return <InvalidIdCard backHref="/admin/orders" backLabel="Back to Orders" what="Order" />;
  }
  if (user && !canView) {
    return <PermissionRequiredCard permission="order.manage" description="to view orders." />;
  }
  if (query.loading && !order) return <DetailSkeleton />;
  if (!order) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink href="/admin/orders" label="Back to Orders" />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const refundable = toAmount(order.amounts?.refundable) ?? 0;
  const canCancelOrder = order.status !== "CANCELLED" && order.status !== "COMPLETED" &&
    order.fulfillmentOrders.every((part) =>
      part.status === "CANCELLED" || CANCELLABLE_FULFILLMENT_STATUSES.includes(part.status)
    );

  return (
    <div className="p-3 sm:p-5 lg:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/orders" label="Back to Orders" />
        <div className="flex flex-wrap items-center gap-2">
          {order.deliveryDemoEnabled && hasAdminPermission(user, ADMIN_PERMISSIONS.PAYOUT_RELEASE) && (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/payouts/settlements">Seller settlements</Link>
            </Button>
          )}
          <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
        </div>
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border bg-card py-4 sm:py-5">
        <CardContent className="px-4 sm:px-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight font-mono text-foreground">
                  {order.orderNumber}
                </h1>
                <StatusBadge label={order.statusLabel} tone={getStatusTone(order.status)} />
                <StatusBadge
                  label={`${order.paymentMethodLabel} · ${order.paymentStatusLabel}`}
                  tone={getStatusTone(order.paymentStatus)}
                />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground tabular-nums">
                <span>Placed: {formatDateTime(order.placedAt || order.createdAt)}</span>
                <span>
                  {order.itemCount} item{order.itemCount === 1 ? "" : "s"}
                </span>
                {order.cancelledAt && <span>Cancelled: {formatDateTime(order.cancelledAt)}</span>}
              </div>
              {order.cancelReason && (
                <p className="rounded-lg border border-border bg-[var(--admin-surface-subtle)] px-3 py-2 text-[13px] wrap-anywhere">
                  <span className="font-semibold">Cancel reason: </span>
                  {order.cancelReason}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialog({ kind: "note" })}
                className="h-9 rounded-lg gap-1.5 text-[13px]"
              >
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                Add note
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={refundable <= 0}
                title={refundable <= 0 ? "Nothing left to refund" : undefined}
                onClick={() => setDialog({ kind: "refund" })}
                className="h-9 rounded-lg gap-1.5 text-[13px]"
              >
                <ReceiptIndianRupee className="h-4 w-4" aria-hidden="true" />
                Refund
              </Button>
              {canCancelOrder && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialog({ kind: "cancel" })}
                  className="h-9 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5 text-[13px]"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  Cancel order
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {order.deliveryDemoEnabled && (
        <DeliveryDemo key={order.id} order={order} loading={query.loading} onUpdated={applyOrder} onStale={query.reload} />
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Customer">
          <DetailGrid
            columns={2}
            items={[
              {
                label: "Name",
                value: order.user ? (
                  <Link href={`/admin/customers/${order.user.id}`} className="text-primary hover:underline">
                    {order.user.name || "Unnamed customer"}
                  </Link>
                ) : null,
              },
              { label: "Phone", value: order.user?.phone },
              { label: "Email", value: order.user?.email, wide: true },
            ]}
          />
        </SectionCard>
        <SectionCard title="Ship to">
          <AddressBlock address={order.shippingAddress} />
        </SectionCard>
        <SectionCard title="Amounts">
          <dl className="space-y-1.5 text-sm">
            {[
              ["Items total", order.itemsTotal],
              [
                order.couponCode ? `Coupon ${order.couponCode}` : "Discount",
                order.discountTotal,
              ],
              ["Shipping fee", order.shippingFee],
              ["COD fee", order.codFee],
            ].map(([label, value]) => (
              <div key={label as string} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="tabular-nums">{formatMoney(value)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-border pt-1.5 font-semibold">
              <dt>Grand total</dt>
              <dd className="tabular-nums">{formatMoney(order.grandTotal)}</dd>
            </div>
            {order.taxTotal != null && (
              <div className="flex justify-between gap-3 pt-1.5 text-xs">
                <dt className="text-muted-foreground">GST in it</dt>
                <dd className="tabular-nums">{formatMoney(order.taxTotal)}</dd>
              </div>
            )}
            {order.payableTotal != null && (
              <div className="flex justify-between gap-3 text-xs">
                <dt className="text-muted-foreground">Payable after cancellations</dt>
                <dd className="tabular-nums">{formatMoney(order.payableTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 pt-1.5 text-xs">
              <dt className="text-muted-foreground">Paid</dt>
              <dd className="tabular-nums">{formatMoney(order.amounts?.paid)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">Refunded</dt>
              <dd className="tabular-nums">{formatMoney(order.amounts?.refunded)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">Refund in progress</dt>
              <dd className="tabular-nums">{formatMoney(order.amounts?.refundInProgress)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-xs font-semibold">
              <dt>Still refundable</dt>
              <dd className="tabular-nums">{formatMoney(order.amounts?.refundable)}</dd>
            </div>
          </dl>
        </SectionCard>
      </div>

      <SectionCard title={`Items (${order.items.length})`} contentClassName="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Product</TableHead>
              <TableHead>Seller</TableHead>
              <TableHead className="text-right">Qty</TableHead>
              <TableHead className="text-right">Unit price</TableHead>
              <TableHead className="text-right">GST</TableHead>
              <TableHead className="text-right">Line total</TableHead>
              <TableHead className="pr-5">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((it) => (
              <TableRow key={it.id}>
                <TableCell className="pl-5 min-w-[220px] max-w-[320px] whitespace-normal">
                  <div className="font-medium text-foreground break-words">{it.productTitle}</div>
                  <div className="text-xs text-muted-foreground">
                    {[it.brandName, it.size && `Size ${it.size}`, it.colour].filter(Boolean).join(" · ")}
                  </div>
                  <div className="text-xs font-mono text-muted-foreground">
                    {it.sellerSku}
                    {it.hsnCode ? ` · HSN ${it.hsnCode}` : ""}
                  </div>
                </TableCell>
                <TableCell className="text-[13px] whitespace-normal min-w-[140px]">
                  <Link href={`/admin/sellers/${it.seller.id}`} className="text-primary hover:underline font-medium">
                    {it.seller.displayName}
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                <TableCell className="text-right tabular-nums text-xs">
                  <div className="font-medium text-sm text-foreground">{formatMoney(it.unitSellingPrice)}</div>
                  <div className="text-muted-foreground">MRP {formatMoney(it.mrp)}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                  <div>{formatPercent(it.gstRatePercent)}</div>
                  <div>
                    {toAmount(it.igstAmount)
                      ? `IGST ${formatMoney(it.igstAmount)}`
                      : `C+S ${formatMoney((toAmount(it.cgstAmount) ?? 0) + (toAmount(it.sgstAmount) ?? 0))}`}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums font-semibold">
                  {formatMoney(it.lineTotal)}
                </TableCell>
                <TableCell className="pr-5">
                  <StatusBadge label={it.statusLabel} tone={getStatusTone(it.status)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={5} className="pl-5 text-right text-xs font-medium text-muted-foreground">
                Grand total
              </TableCell>
              <TableCell className="text-right tabular-nums font-bold">
                {formatMoney(order.grandTotal)}
              </TableCell>
              <TableCell className="pr-5" />
            </TableRow>
          </TableFooter>
        </Table>
      </SectionCard>

      <div className="space-y-3">
        <h2 className="text-base font-semibold">
          Seller parts ({order.fulfillmentOrders.length})
        </h2>
        {order.fulfillmentOrders.map((f) => (
          <FulfillmentCard
            key={f.id}
            part={f}
            onMove={order.status === "CONFIRMED" && (f.deliveryType === "STANDARD" || hasAdminPermission(user, ADMIN_PERMISSIONS.DELIVERY_MANAGE)) &&
              f.status === "CREATED" && f.warehouse && !f.invoiceNumber && !f.shipments.length
              ? () => setDialog({ kind: "warehouse", part: f }) : undefined}
            onCancel={() => setDialog({ kind: "cancel-part", part: f })}
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title={`Refunds (${order.refunds.length})`}
          actions={
            canSeeRefunds && order.refunds.length > 0 ? (
              <Button asChild size="sm" variant="outline" className="rounded-lg">
                <Link href={`/admin/refunds?orderId=${order.id}`}>Open in Refunds</Link>
              </Button>
            ) : undefined
          }
        >
          <RefundsTable refunds={order.refunds} />
        </SectionCard>

        <SectionCard title={`Payments (${order.payments.length})`} actions={
          order.payments.some(p => p.sandbox && p.gatewayOrderId && !p.gatewayOrderId.startsWith("local_")) ? (
            <Button type="button" variant="outline" size="sm" disabled={reconciling} onClick={async () => {
              setReconciling(true);
              try {
                const result = await ordersAdminService.reconcileSandbox(order.id);
                toast.success(`Sandbox payment status · ${humanizeEnum(result.data.paymentStatus)}`);
              } catch (error) {
                toast.error(parseAdminApiError(error).message);
              } finally {
                setReconciling(false);
                query.reload();
              }
            }}>
              {reconciling ? "Checking…" : "Check sandbox payment"}
            </Button>
          ) : undefined
        }>
          {order.payments.length === 0 ? (
            <p className="text-xs text-muted-foreground">No payment attempts.</p>
          ) : (
            <ul className="space-y-2">
              {order.payments.map((p) => (
                <li key={p.id} className="rounded-lg border border-border/80 p-3 text-xs space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{humanizeEnum(p.gateway)}</span>
                    {p.sandbox && <span className="text-muted-foreground">Sandbox</span>}
                    {p.excess && <span className="text-muted-foreground">Excess payment</span>}
                    <StatusBadge label={humanizeEnum(p.status)} tone={getStatusTone(p.status)} />
                    <span className="ml-auto font-semibold tabular-nums">{formatMoney(p.amount)}</span>
                  </div>
                  <div className="text-muted-foreground">
                    {p.method ? `${humanizeEnum(p.method)} · ` : ""}
                    <span className="font-mono">{p.gatewayPaymentId || p.gatewayOrderId || "—"}</span>
                  </div>
                  <div className="text-muted-foreground tabular-nums">
                    {p.capturedAt
                      ? `Captured ${formatDateTime(p.capturedAt)}`
                      : `Created ${formatDateTime(p.createdAt)}`}
                  </div>
                  {p.failureReason && (
                    <div className="text-[var(--admin-danger-fg,#B91C1C)]">{p.failureReason}</div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard title={`Timeline (${order.events.length})`}>
        {order.events.length === 0 ? (
          <p className="text-xs text-muted-foreground">No events.</p>
        ) : (
          <ol className="relative space-y-3 border-l border-border pl-5">
            {[...order.events]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((e) => (
                <li key={e.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary"
                  />
                  <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="font-semibold">{humanizeEnum(e.eventType)}</span>
                    {(e.fromStatus || e.toStatus) && (
                      <span className="text-xs text-muted-foreground">
                        {humanizeEnum(e.fromStatus)} → {humanizeEnum(e.toStatus)}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatDateTime(e.createdAt)} · {e.actorTypeLabel}
                    </span>
                  </div>
                  {e.note && (
                    <p className="mt-1 text-xs bg-muted/40 rounded-md px-2 py-1 wrap-anywhere">{e.note}</p>
                  )}
                </li>
              ))}
          </ol>
        )}
      </SectionCard>

      {dialog?.kind === "cancel" && (
        <ReasonDecisionDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Cancel order"
          description={`Cancel every seller part of ${order.orderNumber}.`}
          confirmLabel="Cancel order"
          variant="reject"
          reasonLabel="Reason"
          reasonPlaceholder="Why is this order being cancelled?"
          notice="Only possible before any part is handed to the courier. If the customer paid, a refund is raised and waits for approval under Refunds."
          onSubmit={async (reason) => {
            try {
              const res = await ordersAdminService.cancel(order.id, { reason });
              toast.success(res.message || "Order cancelled.");
              applyOrder(res.data);
            } catch (err) {
              failAction(err);
            }
          }}
        />
      )}

      {dialog?.kind === "warehouse" && (
        <WarehouseDialog
          orderId={order.id}
          part={dialog.part}
          close={() => setDialog(null)}
          onSaved={applyOrder}
          onError={failAction}
        />
      )}

      {dialog?.kind === "cancel-part" && (
        <ReasonDecisionDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Cancel seller part"
          description={`${dialog.part.fulfillmentNumber} · ${dialog.part.seller.displayName}`}
          confirmLabel="Cancel this part"
          variant="reject"
          reasonLabel="Reason"
          reasonPlaceholder="Why is this part being cancelled?"
          notice="Only this seller's items are cancelled. A refund for them, if paid, waits for approval under Refunds."
          onSubmit={async (reason) => {
            try {
              const res = await ordersAdminService.cancelFulfillment(order.id, dialog.part.id, {
                reason,
              });
              toast.success(res.message || "Seller part cancelled.");
              applyOrder(res.data);
            } catch (err) {
              failAction(err);
            }
          }}
        />
      )}

      {dialog?.kind === "refund" && (
        <CreateRefundDialog
          order={order}
          onClose={() => setDialog(null)}
          onCreated={query.reload}
          onStale={query.reload}
        />
      )}

      {dialog?.kind === "note" && (
        <ReasonDecisionDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Add note"
          description={`Adds a note to the timeline of ${order.orderNumber}.`}
          confirmLabel="Add note"
          variant="approve"
          reasonLabel="Note"
          reasonPlaceholder="What should the team know about this order?"
          onSubmit={async (note) => {
            const res = await ordersAdminService.addNote(order.id, { note });
            toast.success(res.message || "Note added.");
            applyOrder(res.data);
          }}
        />
      )}
    </div>
  );
}

function WarehouseDialog({ orderId, part, close, onSaved, onError }: {
  orderId: string;
  part: FulfillmentOrder;
  close: () => void;
  onSaved: (order: OrderDetail) => void;
  onError: (err: unknown) => never;
}) {
  const [warehouseId, setWarehouseId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const { data, error, loading, reload } = useAdminQuery(
    `warehouse:${orderId}:${part.id}`,
    () => ordersAdminService.warehouseOptions(orderId, part.id).then(r => r.data)
  );
  const selected = data?.options.find(w => w.id === warehouseId);
  const stale = data && data.fromWarehouseId !== part.warehouse?.id;
  const ready = !!data && !!selected && !error && !loading && !stale && !!reason.trim();
  return (
    <FormDialog
      open
      title="Change warehouse"
      description={`${part.fulfillmentNumber} · Currently at ${part.warehouse?.name} (${part.warehouse?.code})`}
      onOpenChange={open => { if (!open) close(); }}
      notice={part.deliveryType === "SAME_DAY"
        ? "Move stock and the Quick Drop pickup together. Any assigned rider keeps the same trip. Only locations that preserve the original promise are eligible."
        : "All reserved units move together. The seller, payment amount and promised delivery date stay the same."}
      submitLabel="Move reservation"
      submitDisabled={!ready}
      onSubmit={async () => {
        if (!ready || !data) throw clientValidationError({}, "Select an available warehouse and enter a reason.");
        try {
          const result = await ordersAdminService.changeWarehouse(orderId, part.id, {
            fromWarehouseId: data.fromWarehouseId, version: data.version, warehouseId, reason: reason.trim(),
          });
          onSaved(result.data);
          toast.success(result.message || "Warehouse changed.");
        } catch (err) {
          setWarehouseId("");
          reload();
          onError(err);
        }
      }}
    >
      {loading && <p role="status">Checking stock and delivery dates…</p>}
      {error && <ErrorBanner error={error} onRetry={reload} />}
      {stale && <p role="alert">This package moved. Close this dialog and reload the order.</p>}
      {data && !loading && !error && !stale && (
        data.options.length === 0 ? (
          <p role="status">No other warehouse can fulfil the whole package by the promised date. Check stock and PIN coverage.</p>
        ) : (
          <>
            <FormField name="warehouseId" label="New warehouse" required
              hint={selected ? `Pack by ${formatDateTime(selected.packBy)}` : undefined}>
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger id="warehouseId" className="w-full">
                  <SelectValue placeholder="Select a warehouse" />
                </SelectTrigger>
                <SelectContent>
                  {data.options.map(w => (
                    <SelectItem key={w.id} value={w.id}>{w.name} ({w.code}) · {w.city}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField name="reason" label="Reason for the change" required hint="Saved in the admin audit log.">
              <Textarea id="reason" value={reason} onChange={e => setReason(e.target.value)} maxLength={500} required />
            </FormField>
          </>
        )
      )}
    </FormDialog>
  );
}

function FulfillmentCard({ part, onCancel, onMove }: { part: FulfillmentOrder; onCancel: () => void; onMove?: () => void }) {
  const cancellable = CANCELLABLE_FULFILLMENT_STATUSES.includes(part.status);
  const milestones: [string, string | null][] = [
    ["Accept by", part.acceptBy],
    ["Accepted", part.acceptedAt],
    ["Pack by", part.packBy],
    ["Packed", part.packedAt],
    ["Handed over", part.handedOverAt],
    ["Promised by", part.promisedBy],
    ["Delivered", part.deliveredAt],
    ["Cancelled", part.cancelledAt],
  ];

  return (
    <Card className={cn("border-border py-4", part.slaBreached && "border-[var(--admin-warning-border)]")}>
      <CardContent className="px-4 sm:px-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Store className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span className="font-mono text-sm font-semibold">{part.fulfillmentNumber}</span>
          <StatusBadge label={part.statusLabel} tone={getStatusTone(part.status)} />
          <span className="text-xs rounded-full border border-border bg-[var(--admin-surface-subtle)] px-2.5 py-0.5 text-[var(--admin-body)]">
            {part.deliveryTypeLabel}
          </span>
          {part.slaBreached && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--admin-warning-fg)]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              SLA breached
            </span>
          )}
          {onMove && (
            <Button type="button" size="sm" variant="outline" className="rounded-lg text-xs" onClick={onMove}>
              Change warehouse
            </Button>
          )}
          {cancellable && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCancel}
              className="ml-auto rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
            >
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel part
            </Button>
          )}
        </div>

        <DetailGrid
          columns={3}
          items={[
            {
              label: "Seller",
              value: (
                <Link href={`/admin/sellers/${part.seller.id}`} className="text-primary hover:underline">
                  {part.seller.displayName}
                </Link>
              ),
            },
            {
              label: "Warehouse",
              value: part.warehouse
                ? `${part.warehouse.name} (${part.warehouse.code}) · ${part.warehouse.city}, ${part.warehouse.pincode}`
                : null,
            },
            part.invoiceNumber && {
              label: "Invoice",
              value: `${part.invoiceNumber}${part.invoiceDate ? ` · ${formatDateTime(part.invoiceDate)}` : ""}`,
            },
            part.cancelReason && {
              label: "Cancel reason",
              value: `${part.cancelReason}${part.cancelledBy ? ` (by ${humanizeEnum(part.cancelledBy)})` : ""}`,
              wide: true,
            },
          ]}
        />

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
          {milestones
            .filter(([, at]) => at)
            .map(([label, at]) => (
              <span key={label}>
                {label}: <span className="text-foreground">{formatDateTime(at)}</span>
              </span>
            ))}
        </div>

        <ShipmentList shipments={part.shipments} />
      </CardContent>
    </Card>
  );
}

function CreateRefundDialog({
  order,
  onClose,
  onCreated,
  onStale,
}: {
  order: OrderDetail;
  onClose: () => void;
  onCreated: () => void;
  onStale: () => void;
}) {
  const [amount, setAmount] = React.useState(String(order.amounts?.refundable ?? ""));
  const [mode, setMode] = React.useState<"SOURCE" | "BANK_TRANSFER">(
    order.paymentMethod === "COD" ? "BANK_TRANSFER" : "SOURCE"
  );
  const [orderItemId, setOrderItemId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const ALL_ITEMS = "__order__";

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Create refund"
      description={`${order.orderNumber} · up to ${formatMoney(order.amounts?.refundable)} refundable`}
      submitLabel="Create refund"
      notice="The refund is created as Pending. Someone with refund.approve approves and completes it under Refunds."
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        const n = toAmount(amount);
        if (!amount.trim()) errors.amount = "Amount is required.";
        else if (n === null || n <= 0) errors.amount = "Enter an amount above zero.";
        if (!reason.trim()) errors.reason = "Reason is required.";
        if (Object.keys(errors).length) throw clientValidationError(errors);
        try {
          const res = await ordersAdminService.createRefund(order.id, {
            amount,
            mode,
            reason,
            orderItemId: orderItemId || undefined,
          });
          toast.success(res.message || "Refund created. It now waits for approval.");
          onCreated();
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (parsed.code === "NOTHING_TO_REFUND") onStale();
          throw parsed;
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Amount (₹)" name="amount" required hint="In rupees, e.g. 499 or 1,299.50">
          <Input
            id="amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </FormField>
        <FormField
          label="Refund to"
          name="mode"
          hint={order.paymentMethod === "COD" ? "COD orders are refunded by bank transfer." : undefined}
        >
          <Select value={mode} onValueChange={(v) => setMode(v as "SOURCE" | "BANK_TRANSFER")}>
            <SelectTrigger id="mode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SOURCE" disabled={order.paymentMethod === "COD"}>
                Original payment method
              </SelectItem>
              <SelectItem value="BANK_TRANSFER">Bank transfer</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <FormField label="For item" name="orderItemId" hint="Optional: tie the refund to one item.">
        <Select
          value={orderItemId || ALL_ITEMS}
          onValueChange={(v) => setOrderItemId(v === ALL_ITEMS ? "" : v)}
        >
          <SelectTrigger id="orderItemId" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ITEMS}>Whole order</SelectItem>
            {order.items.map((it) => (
              <SelectItem key={it.id} value={it.id}>
                {it.productTitle}
                {it.size ? ` (${it.size})` : ""} · {formatMoney(it.lineTotal)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Reason" name="reason" required>
        <Textarea
          id="reason"
          rows={3}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why is the customer being refunded?"
        />
      </FormField>
    </FormDialog>
  );
}
