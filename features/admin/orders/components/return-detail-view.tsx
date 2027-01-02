"use client";

import * as React from "react";
import Link from "next/link";
import { fetchAdminFileBlob } from "@/lib/admin-api";
import { toast } from "sonner";
import { Ban, CheckCircle2, ClipboardCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { Input } from "@/components/ui/input";
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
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
import { parseAdminApiError } from "@/lib/admin-api";
import {
  formatDateTime,
  formatMoney,
  getStatusTone,
  humanizeEnum,
  isValidUuid,
} from "@/lib/admin-format";
import { RETURN_ACTIONS, returnsAdminService } from "@/features/admin/orders/api.service";
import { RefundsTable, ShipmentList } from "./order-shared";
import type { ReturnRequest } from "@/types/admin";

type ReturnDialog =
  | "approve"
  | "reject"
  | "shipment"
  | "booking"
  | "qc-damaged"
  | "qc-pass"
  | "qc-fail"
  | "cancel"
  | null;

export function ReturnDetailView({ returnId }: { returnId: string }) {
  const { user } = useUser();
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const validId = isValidUuid(returnId);

  const query = useAdminQuery(validId && canView ? `return:${returnId}` : null, () =>
    returnsAdminService.get(returnId).then((r) => r.data)
  );
  const ret = query.data;
  const [dialog, setDialog] = React.useState<ReturnDialog>(null);

  const [partnerCode, setPartnerCode] = React.useState("");
  const [awbNumber, setAwbNumber] = React.useState("");

  const apply = (next: ReturnRequest, message: string, fallback: string) => {
    toast.success(message || fallback);
    query.setData(() => next);
  };
  const fail = (err: unknown): never => {
    const parsed = parseAdminApiError(err);
    if (parsed.code === "RETURN_STATUS_NOT_ALLOWED" || parsed.code === "STATUS_CHANGED") {
      query.reload();
    }
    throw parsed;
  };

  if (!validId) {
    return <InvalidIdCard backHref="/admin/returns" backLabel="Back to Returns" what="Return" />;
  }
  if (user && !canView) {
    return <PermissionRequiredCard permission="order.manage" description="to view returns." />;
  }
  if (query.loading && !ret) return <DetailSkeleton />;
  if (!ret) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink href="/admin/returns" label="Back to Returns" />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const canDecide = RETURN_ACTIONS.decision.includes(ret.status);
  const canQc = RETURN_ACTIONS.qualityCheck.includes(ret.status);
  const canCancel = RETURN_ACTIONS.cancel.includes(ret.status);
  const item = ret.orderItem;
  const booking = ret.status === "APPROVED" ? "book-pickup"
    : ret.status === "PICKUP_SCHEDULED" && ret.shipments.some(s => s.direction === "RETURN" && s.status === "PICKUP_SCHEDULED" && s.returnRiderName)
      ? "cancel-pickup" : null;
  const bookingLabel = booking === "book-pickup" ? "Book rider pickup" : "Release rider";
  const step = ret.status === "APPROVED" ? "pickup"
    : ret.status === "PICKED_UP" ? "receive"
    : ret.status === "QC_PASSED" && ret.type === "EXCHANGE" ? "exchange-dispatch"
    : ret.status === "EXCHANGE_DISPATCHED" ? "exchange-delivery" : null;
  const handover = step === "pickup" || step === "exchange-dispatch";
  const shipmentTitle = step === "pickup" ? "Record courier pickup"
    : step === "receive" ? "Confirm warehouse receipt"
    : step === "exchange-dispatch" ? "Record replacement dispatch" : "Confirm replacement delivery";
  const damaged = dialog === "qc-damaged";

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/returns" label="Back to Returns" />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border bg-card py-4 sm:py-5">
        <CardContent className="px-4 sm:px-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight font-mono text-foreground">
                  {ret.returnNumber}
                </h1>
                <StatusBadge label={ret.statusLabel} tone={getStatusTone(ret.status)} />
                <span className="text-xs rounded-full border border-border bg-[var(--admin-surface-subtle)] px-2.5 py-0.5 text-[var(--admin-body)] font-medium">
                  {ret.typeLabel}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground tabular-nums">
                <span>Requested: {formatDateTime(ret.createdAt)}</span>
                {ret.decidedAt && <span>Decided: {formatDateTime(ret.decidedAt)}</span>}
                {ret.completedAt && <span>Completed: {formatDateTime(ret.completedAt)}</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {booking && (
                <Button type="button" variant={booking === "cancel-pickup" ? "outline" : "default"} onClick={() => setDialog("booking")}>
                  {bookingLabel}
                </Button>
              )}
              {step && (
                <Button type="button" onClick={() => {
                  setPartnerCode("");
                  setAwbNumber("");
                  setDialog("shipment");
                }}>{shipmentTitle}</Button>
              )}
              {canDecide && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialog("reject")}
                    className="h-9 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5 text-[13px]"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setDialog("approve")}
                    className="h-9 bg-[#146C36] hover:bg-[#10572B] text-white rounded-lg gap-1.5 text-[13px]"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Approve
                  </Button>
                </>
              )}
              {canQc && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialog("qc-fail")}
                    className="h-9 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5 text-[13px]"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    QC failed
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setDialog("qc-pass")}
                    className="h-9 bg-[#146C36] hover:bg-[#10572B] text-white rounded-lg gap-1.5 text-[13px]"
                  >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    Accept and restock
                  </Button>
                </>
              )}
              {canQc && (
                <Button variant="outline" onClick={() => setDialog("qc-damaged")}>
                  Accept as damaged
                </Button>
              )}
              {canCancel && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialog("cancel")}
                  className="h-9 rounded-lg gap-1.5 text-[13px]"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  Cancel request
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Item" className="lg:col-span-2">
          <DetailGrid
            columns={2}
            items={[
              { label: "Product", value: item.productTitle, wide: true },
              {
                label: "Order",
                value: (
                  <Link href={`/admin/orders/${item.order.id}`} className="text-primary hover:underline font-mono">
                    {item.order.orderNumber}
                  </Link>
                ),
              },
              {
                label: "Payment",
                value: `${humanizeEnum(item.order.paymentMethod)} · ${humanizeEnum(item.order.paymentStatus)}`,
              },
              {
                label: "Variant",
                value: [item.brandName, item.size && `Size ${item.size}`, item.colour]
                  .filter(Boolean)
                  .join(" · "),
              },
              { label: "Seller SKU", value: item.sellerSku, mono: true },
              { label: "Quantity returned", value: `${ret.quantity} of ${item.quantity}` },
              {
                label: "Price",
                value: `${formatMoney(item.unitSellingPrice)} each · line ${formatMoney(item.lineTotal)}`,
              },
              ret.exchangeVariant && {
                label: "Exchange for",
                value: `${ret.exchangeVariant.catalogProduct?.baseColour ?? item.colour} · Size ${ret.exchangeVariant.size} (${ret.exchangeVariant.variantCode})`,
              },
            ]}
          />
        </SectionCard>

        <SectionCard title="People">
          <DetailGrid
            columns={2}
            items={[
              {
                label: "Customer",
                value: ret.user ? (
                  <Link href={`/admin/customers/${ret.user.id}`} className="text-primary hover:underline">
                    {ret.user.name || "Unnamed customer"}
                  </Link>
                ) : null,
              },
              { label: "Phone", value: ret.user?.phone },
              {
                label: "Seller",
                value: (
                  <Link href={`/admin/sellers/${ret.seller.id}`} className="text-primary hover:underline">
                    {ret.seller.displayName}
                  </Link>
                ),
                wide: true,
              },
            ]}
          />
        </SectionCard>
      </div>

      <SectionCard title="Customer's reason">
        <DetailGrid
          items={[
            { label: "Reason", value: humanizeEnum(ret.reasonCode) },
            { label: "Photos", value: ret.imageKeys.length ? ret.imageKeys.map((_, index) => (
              <button key={index} className="mr-3 text-primary underline" type="button"
                onClick={async () => {
                  try {
                    const { objectUrl, contentType } = await fetchAdminFileBlob(`/admin/returns/${ret.id}/photos/${index}`);
                    const link = document.createElement("a");
                    link.href = objectUrl;
                    link.download = `${ret.returnNumber}-${index + 1}.${contentType.split("/")[1] || "jpg"}`;
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
                  } catch {
                    toast.error("Could not download the photo.");
                  }
                }}>Download photo {index + 1}</button>
            )) : "None" },
            ret.sellerReply && { label: "Seller response", value: ret.sellerReply, wide: true },
            ret.replacementNumber && { label: "Replacement order", value: ret.replacementNumber },
            { label: "In their words", value: ret.reasonText, wide: true },
            ret.qcNotes && { label: "Quality check notes", value: ret.qcNotes, wide: true },
          ]}
        />
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title={`Shipments (${ret.shipments.length})`}>
          <ShipmentList shipments={ret.shipments} />
        </SectionCard>
        <SectionCard title={`Refunds (${ret.refunds.length})`}>
          <RefundsTable refunds={ret.refunds} />
        </SectionCard>
      </div>

      {booking && <FormDialog
        open={dialog === "booking"}
        onOpenChange={v => !v && setDialog(null)}
        title={bookingLabel}
        description={`${ret.returnNumber} · ${item.productTitle} × ${ret.quantity}`}
        notice={booking === "book-pickup"
          ? "Assign the nearest free Ad2Ship rider now. Pickup is at the original delivery address. The parcel goes back to its original warehouse."
          : "Cancel this rider assignment before collection. The request stays approved for rebooking."}
        submitLabel={bookingLabel}
        onSubmit={async () => {
          try {
            const res = await returnsAdminService.shipment(ret.id,booking);
            apply(res.data,res.message,"Pickup updated.");
          } catch (err) {
            fail(err);
          }
        }}
      ><p className="text-sm">{item.colour} · {item.size}</p></FormDialog>}

      {step && <FormDialog
        open={dialog === "shipment"}
        onOpenChange={v => !v && setDialog(null)}
        title={shipmentTitle}
        description={`${ret.returnNumber} · ${item.productTitle} × ${ret.quantity}`}
        notice={handover ? "Record an existing courier handover. This does not book a shipment."
          : "Confirm only after verifying delivery with the recipient."}
        submitLabel={shipmentTitle}
        submitDisabled={handover && (!partnerCode.trim() || !awbNumber.trim())}
        onSubmit={async () => {
          try {
            const res = await returnsAdminService.shipment(ret.id, step, handover
              ? {partnerCode: partnerCode.trim(), awbNumber: awbNumber.trim()} : undefined);
            apply(res.data, res.message, "Shipment updated.");
          } catch (err) {
            fail(err);
          }
        }}
      >
        {handover && <>
          <FormField name="partnerCode" label="Courier" required>
            <Input maxLength={40} value={partnerCode} onChange={e => setPartnerCode(e.target.value)} />
          </FormField>
          <FormField name="awbNumber" label="AWB number" required>
            <Input maxLength={40} value={awbNumber} onChange={e => setAwbNumber(e.target.value)} />
          </FormField>
        </>}
      </FormDialog>}
      <ReasonDecisionDialog
        open={dialog === "approve"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Approve return"
        description={`${ret.returnNumber} · ${item.productTitle}`}
        confirmLabel="Approve"
        variant="approve"
        reasonLabel="Note"
        reasonRequired={false}
        onSubmit={async (reason) => {
          try {
            const res = await returnsAdminService.decide(ret.id, {
              status: "APPROVED",
              reason: reason || undefined,
            });
            apply(res.data, res.message, "Return approved.");
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "reject"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Reject return"
        description={`${ret.returnNumber} · ${item.productTitle}`}
        confirmLabel="Reject"
        variant="reject"
        reasonLabel="Reason for the customer"
        reasonPlaceholder="Why can this item not be returned?"
        onSubmit={async (reason) => {
          try {
            const res = await returnsAdminService.decide(ret.id, { status: "REJECTED", reason });
            apply(res.data, res.message, "Return rejected.");
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "qc-pass" || damaged}
        onOpenChange={(v) => !v && setDialog(null)}
        title={damaged ? "Accept as damaged" : "Accept and restock"}
        notice={`${ret.quantity} unit(s) will be added to ${damaged ? "damaged" : "sellable"} stock at the original warehouse. ${ret.type === "EXCHANGE" ? "The replacement can then be dispatched." : "This can initiate a refund."}`}
        description={`${ret.returnNumber} · ${item.productTitle}`}
        confirmLabel="Mark QC passed"
        variant="approve"
        reasonLabel="Notes"
        reasonRequired={false}
        onSubmit={async (notes) => {
          try {
            const res = await returnsAdminService.qualityCheck(ret.id, {
              result: "PASSED",
              condition: damaged ? "DAMAGED" : "SELLABLE",
              notes: notes || undefined,
            });
            apply(res.data, res.message, "Quality check recorded.");
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "qc-fail"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Quality check failed"
        description={`${ret.returnNumber} · ${item.productTitle}`}
        confirmLabel="Mark QC failed"
        variant="reject"
        reasonLabel="What is wrong with the item?"
        reasonPlaceholder="Damaged, used, wrong item, missing tags…"
        onSubmit={async (notes) => {
          try {
            const res = await returnsAdminService.qualityCheck(ret.id, { result: "FAILED", notes });
            apply(res.data, res.message, "Quality check recorded.");
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "cancel"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Cancel return request"
        description={`${ret.returnNumber} · ${item.productTitle}`}
        confirmLabel="Cancel request"
        variant="warning"
        reasonLabel="Reason"
        onSubmit={async (reason) => {
          try {
            const res = await returnsAdminService.cancel(ret.id, { reason });
            apply(res.data, res.message, "Return cancelled.");
          } catch (err) {
            fail(err);
          }
        }}
      />
    </div>
  );
}
