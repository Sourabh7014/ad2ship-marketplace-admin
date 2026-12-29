"use client";

import * as React from "react";
import { ExternalLink, Truck } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatMoney, getStatusTone } from "@/lib/admin-format";
import type { Refund, Shipment } from "@/types/admin";

/** shipments.partnerCode of a parcel carried by an Ad2Ship rider; followed under Deliveries. */
export const RIDER_PARTNER = "AD2SHIP_RIDER";

/** Shipments with AWB, courier, tracking link and their scan events. */
export function ShipmentList({ shipments }: { shipments: Shipment[] }) {
  if (shipments.length === 0) {
    return <p className="text-xs text-muted-foreground">No shipment yet.</p>;
  }
  return (
    <div className="space-y-3">
      {shipments.map((s) => (
        <div key={s.id} className="rounded-lg border border-border/80 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Truck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-xs font-semibold">
              {s.direction === "RETURN" ? "Return shipment" : "Forward shipment"}
            </span>
            <StatusBadge label={s.statusLabel} tone={getStatusTone(s.status)} />
            {s.trackingUrl && (
              <a
                href={s.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                Track
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
            <span>
              AWB: <span className="font-mono text-foreground">{s.awbNumber || "—"}</span>
            </span>
            <span>
              Courier: {s.partnerCode === RIDER_PARTNER ? "Ad2Ship rider" : s.partnerCode || "—"}{s.returnRiderName && ` · ${s.returnRiderName}`}
            </span>
            {s.ad2shipReference && <span>Ref: {s.ad2shipReference}</span>}
            {s.weightGrams !== null && <span>Weight: {s.weightGrams} g</span>}
            {s.codAmount !== null && Number(s.codAmount) > 0 && (
              <span>COD: {formatMoney(s.codAmount)}</span>
            )}
            {s.shippingCost !== null && <span>Cost: {formatMoney(s.shippingCost)}</span>}
            {s.pickedUpAt && <span>Picked up: {formatDateTime(s.pickedUpAt)}</span>}
            {s.deliveredAt && <span>Delivered: {formatDateTime(s.deliveredAt)}</span>}
          </div>
          {s.events.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
                Tracking events ({s.events.length})
              </summary>
              <ol className="mt-2 space-y-1.5 border-l border-border pl-3">
                {s.events.map((e) => (
                  <li key={e.id}>
                    <span className="font-medium text-foreground">{e.statusLabel}</span>
                    {e.location ? ` · ${e.location}` : ""}
                    <span className="text-muted-foreground tabular-nums">
                      {" "}
                      · {formatDateTime(e.occurredAt)}
                    </span>
                    {e.rawStatus && e.rawStatus !== e.statusLabel && (
                      <div className="text-[11px] text-muted-foreground">{e.rawStatus}</div>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      ))}
    </div>
  );
}

export function RefundsTable({ refunds }: { refunds: Refund[] }) {
  if (refunds.length === 0) {
    return <p className="text-xs text-muted-foreground">No refunds.</p>;
  }
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Created</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Mode</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Reason</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {refunds.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="text-xs tabular-nums whitespace-nowrap">
                {formatDateTime(r.createdAt)}
              </TableCell>
              <TableCell className="text-right tabular-nums font-semibold">
                {formatMoney(r.amount)}
              </TableCell>
              <TableCell className="text-xs">{r.modeLabel}</TableCell>
              <TableCell>
                <StatusBadge label={r.statusLabel} tone={getStatusTone(r.status)} />
                {r.failureReason && (
                  <div className="text-xs text-[var(--admin-danger-fg,#B91C1C)] mt-0.5">
                    {r.failureReason}
                  </div>
                )}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground max-w-[260px] whitespace-normal wrap-anywhere">
                {r.reason || "—"}
                {r.gatewayRefundId && (
                  <div className="font-mono text-[11px]">Gateway: {r.gatewayRefundId}</div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const ADDRESS_KEYS = [
  "name",
  "phone",
  "addressLine1",
  "addressLine2",
  "landmark",
  "city",
  "state",
  "pincode",
] as const;

/** The order's shipping address snapshot, whatever extra keys it carries. */
export function AddressBlock({ address }: { address: unknown }) {
  if (!address || typeof address !== "object") {
    return <p className="text-xs text-muted-foreground">{address ? String(address) : "—"}</p>;
  }
  const a = address as Record<string, unknown>;
  const text = (k: string) => (typeof a[k] === "string" || typeof a[k] === "number" ? String(a[k]) : "");
  const lines = [
    text("addressLine1"),
    text("addressLine2"),
    text("landmark") && `Near ${text("landmark")}`,
    [text("city"), text("state")].filter(Boolean).join(", ") +
      (text("pincode") ? ` – ${text("pincode")}` : ""),
  ].filter(Boolean);
  const known = new Set<string>(ADDRESS_KEYS);
  const extras = Object.entries(a).filter(
    ([k, v]) => !known.has(k) && (typeof v === "string" || typeof v === "number") && String(v)
  );

  return (
    <address className="not-italic text-sm space-y-0.5">
      {text("name") && <div className="font-semibold">{text("name")}</div>}
      {lines.map((l, i) => (
        <div key={i} className="text-muted-foreground">
          {l}
        </div>
      ))}
      {text("phone") && <div className="tabular-nums text-muted-foreground">{text("phone")}</div>}
      {extras.length > 0 && (
        <div className="pt-1 text-[11px] text-muted-foreground">
          {extras.map(([k, v]) => `${k}: ${v}`).join(" · ")}
        </div>
      )}
    </address>
  );
}
