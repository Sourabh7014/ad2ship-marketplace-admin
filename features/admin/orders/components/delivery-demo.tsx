import * as React from "react";
import { ArrowRight, Check, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/admin/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { parseAdminApiError } from "@/lib/admin-api";
import { formatMoney, toAmount } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { FulfillmentOrder, OrderDetail, Shipment } from "@/types/admin";
import { ordersAdminService, type DeliveryScan } from "../api.service";
import { RIDER_PARTNER } from "./order-shared";

const stages = [
  { status: "PICKED_UP", label: "Picked up" },
  { status: "IN_TRANSIT", label: "In transit" },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { status: "DELIVERED", label: "Delivered" },
] as const;

type Selection = {
  part: FulfillmentOrder;
  shipment: Shipment;
  status: DeliveryScan;
  label: string;
};

function manualShipment(part: FulfillmentOrder) {
  return part.shipments.find((s) =>
    s.direction === "FORWARD" && s.partnerCode !== RIDER_PARTNER && !s.ad2shipReference && !s.trackingUrl && s.pickedUpAt &&
    s.status === (part.status === "HANDED_OVER" ? "PICKED_UP" : part.status)
  );
}

type Props = {
  order: OrderDetail;
  loading: boolean;
  onUpdated: (order: OrderDetail) => void;
  onStale: () => void;
};

export function DeliveryDemo({ order, loading, onUpdated, onStale }: Props) {
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [confirmCod, setConfirmCod] = React.useState(false);
  const cod = order.paymentMethod === "COD";
  const active = order.fulfillmentOrders.filter((part) => part.status !== "CANCELLED");
  const delivered = active.filter((part) => part.status === "DELIVERED");
  const completed = order.events.some((event) => event.eventType === "DEMO_ORDER_COMPLETED");
  if ((!completed && order.status !== "CONFIRMED") || !active.some(manualShipment)) return null;

  const collected = delivered.reduce((sum, part) =>
    sum + Math.round((toAmount(manualShipment(part)?.codAmount) ?? 0) * 100), 0) / 100;
  const needsCod = cod && selected?.status === "DELIVERED";
  const amount = toAmount(selected?.shipment.codAmount);

  async function save() {
    if (!selected || loading || (needsCod && (!confirmCod || amount === null))) return;
    try {
      const response = await ordersAdminService.deliveryDemo(order.id, selected.part.id, {
        shipmentId: selected.shipment.id,
        status: selected.status,
        codCollected: needsCod && amount !== null ? amount : undefined,
      });
      onUpdated(response.data);
      toast.success(response.data.status === "COMPLETED"
        ? "Demo complete. All active packages have been delivered."
        : `${selected.part.seller.displayName} · ${selected.label} saved`);
    } catch (err) {
      const error = parseAdminApiError(err);
      if (["STATUS_CHANGED", "FULFILLMENT_NOT_FOUND", "DEMO_COD_MISMATCH", "FORBIDDEN"].includes(error.code)) {
        setSelected(null);
        toast.error(error.message);
        onStale();
        return;
      }
      throw error;
    }
  }

  return (
    <Card className="gap-0 border-[var(--admin-info-border,#B8D9EE)] py-0 overflow-hidden">
      <CardContent className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--admin-info-bg,#F0F7FC)] px-4 py-3 sm:px-5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <FlaskConical className="size-4" aria-hidden="true" />
              Delivery demo
              {completed && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">Completed</span>}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">Saves to this local order. Courier scans and collections are simulated.</p>
          </div>
          <div role="status" className="text-sm font-medium tabular-nums sm:text-right">
            {delivered.length} of {active.length} delivered
            {cod && <div className="mt-0.5 text-xs">
              Demo COD collected · {formatMoney(collected)} of {formatMoney(order.payableTotal ?? order.grandTotal)}
            </div>}
          </div>
        </div>
        <div className="divide-y divide-border">
          {active.map((part) => {
            const shipment = manualShipment(part);
            const index = stages.findIndex((s) => s.status === shipment?.status);
            const next = index < 0 ? undefined : stages[index + 1];
            return (
              <div key={part.id} className="grid gap-4 px-4 py-4 sm:px-5 xl:grid-cols-[minmax(200px,1fr)_minmax(360px,1.6fr)_200px] xl:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold wrap-anywhere">{part.seller.displayName}</div>
                  <p className="font-mono text-xs text-muted-foreground">{part.fulfillmentNumber}</p>
                  {shipment && (
                    <p className="text-xs text-muted-foreground wrap-anywhere">
                      AWB {shipment.awbNumber || "—"} · {cod ? `COD ${formatMoney(shipment.codAmount)}` : "Prepaid"}
                    </p>
                  )}
                </div>
                {shipment && index >= 0 ? (
                  <ol className="flex items-start" aria-label={`Tracking for ${part.fulfillmentNumber}`}>
                    {stages.map((stage, i) => (
                      <li key={stage.status} aria-current={i === index ? "step" : undefined}
                        className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
                        {i > 0 && <span className={cn("absolute right-1/2 top-2.5 h-0.5 w-full", i <= index ? "bg-emerald-600" : "bg-border")} />}
                        <span className={cn("relative grid size-5 place-items-center rounded-full text-[11px] font-medium",
                          i <= index ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground")}>
                          {i <= index ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
                        </span>
                        <span className={cn("text-[11px] leading-tight", i === index ? "font-semibold" : "text-muted-foreground")}>
                          {stage.label}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-muted-foreground">{part.statusLabel} · Demo starts after a manual courier pickup.</p>
                )}
                {shipment && next && next.status !== "PICKED_UP" && order.status === "CONFIRMED" && (
                  <Button type="button" size="sm" disabled={loading || (cod && shipment.codAmount == null)}
                    onClick={() => {
                      setConfirmCod(false);
                      setSelected({ part, shipment, status: next.status as DeliveryScan, label: next.label });
                    }}
                    className="justify-self-start xl:justify-self-end">
                    {next.status === "DELIVERED" ? "Mark delivered" : `Mark ${next.label.toLowerCase()}`}
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
                {shipment?.status === "DELIVERED" && (
                  <span className="text-xs font-semibold text-emerald-700 xl:text-right">
                    {cod ? `Demo COD received · ${formatMoney(shipment.codAmount)}` : "Delivered"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>

      {selected && (
        <FormDialog
          open
          onOpenChange={(open) => { if (!open) setSelected(null); }}
          title={`Demo · ${selected.label}`}
          description={`${selected.part.seller.displayName} · ${selected.part.fulfillmentNumber}`}
          notice="This saves the next tracking event to the local database. No courier is contacted and no money moves."
          submitLabel={needsCod ? "Confirm delivery and demo COD" : "Save demo scan"}
          submitDisabled={loading || (needsCod && (!confirmCod || amount === null))}
          onSubmit={save}
        >
          <p className="text-sm font-medium">{selected.shipment.statusLabel} → {selected.label}</p>
          {needsCod && (
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 size-4 shrink-0" checked={confirmCod}
                onChange={(event) => setConfirmCod(event.target.checked)} />
              Simulate collection of {formatMoney(amount)} for this package.
            </label>
          )}
          {selected.status === "DELIVERED" && (
            <p className="text-xs text-muted-foreground">
              {delivered.length + 1 === active.length
                ? "This is the last active package. Confirming will complete the order."
                : "The order stays confirmed until all active packages are delivered."}
            </p>
          )}
        </FormDialog>
      )}
    </Card>
  );
}
