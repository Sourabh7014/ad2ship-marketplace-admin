"use client";

import * as React from "react";
import Link from "next/link";
import { Check, MapPin, Phone, Store, Undo2, User, X } from "lucide-react";
import {
  BackLink,
  DetailGrid,
  DetailSkeleton,
  InvalidIdCard,
  SectionCard,
} from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useUser } from "@/context/UserContext";
import { tripsAdminService } from "@/features/admin/delivery/api.service";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { formatDateTime, formatMoney, isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type { Trip, TripStop } from "@/types/delivery";
import {
  PromiseText,
  TripStatusBadge,
  VEHICLE_LABEL,
  stamped,
  useAutoReload,
} from "./delivery-shared";
import {
  AssignRiderDialog,
  CancelPlanDialog,
  DeliverDialog,
  FailDialog,
  StopDialog,
} from "./trip-dialogs";

const BACK = { href: "/admin/deliveries", label: "Back to Deliveries" };
const MAX_CODE_ATTEMPTS = 5;

type Dialog =
  | { kind: "assign" | "cancel" | "deliver" | "fail" }
  | { kind: "stop"; stop: TripStop }
  | null;

const STOP_TITLE: Record<TripStop["type"], string> = {
  PICKUP: "Collect from",
  DROP: "Deliver to",
  RETURN: "Bring back to",
};
const STOP_ICON = { PICKUP: Store, DROP: User, RETURN: Undo2 };

/** "Collected 12 Dec, 4:31 PM", or why nothing happened here. */
function stopState(stop: TripStop): string {
  if (stop.status === "CANCELLED") return "Cancelled";
  if (stop.status === "FAILED") return `Not delivered · ${formatDateTime(stop.completedAt)}`;
  if (stop.status === "PENDING") return "To do";
  const done = { PICKUP: "Collected", DROP: "Delivered", RETURN: "Brought back" }[stop.type];
  return `${done} ${formatDateTime(stop.completedAt)}`;
}

function StopRow({
  trip,
  stop,
  isNext,
  onAct,
}: {
  trip: Trip;
  stop: TripStop;
  isNext: boolean;
  onAct: (dialog: Dialog) => void;
}) {
  const Icon =
    stop.status === "DONE" ? Check : stop.status === "FAILED" ? X : STOP_ICON[stop.type];
  const pending = trip.isOpen && stop.status === "PENDING";
  const parcelsLeft = trip.stops.some((s) => s.type === "PICKUP" && s.status === "PENDING");
  const blocked = !trip.rider
    ? "Give the delivery to a rider first."
    : stop.type === "PICKUP" && !stop.package?.isPacked
      ? "The seller has not marked this package as packed yet."
      : stop.type === "DROP" && parcelsLeft
        ? "Collect every parcel first."
        : null;

  return (
    <li className={cn("flex gap-3.5 px-4 py-4 sm:px-5", stop.status === "CANCELLED" && "opacity-60")}>
      <span
        aria-hidden="true"
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-full border",
          stop.status === "DONE" &&
            "border-[var(--admin-success-border,#B7DFC5)] bg-[var(--admin-success-bg,#ECF8F0)] text-[var(--admin-success-fg,#146C36)]",
          stop.status === "FAILED" &&
            "border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] text-[var(--admin-danger-fg,#B91C1C)]",
          stop.status !== "DONE" && stop.status !== "FAILED" && "border-border bg-muted text-muted-foreground",
          isNext && "border-primary bg-primary text-primary-foreground"
        )}
      >
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-sm font-semibold wrap-anywhere">
            <span className="font-normal text-muted-foreground">{STOP_TITLE[stop.type]}</span>{" "}
            {stop.place?.name ?? "—"}
          </h3>
          <span className="text-xs text-muted-foreground tabular-nums">{stopState(stop)}</span>
        </div>

        {stop.place && (
          <div className="space-y-1 text-xs text-muted-foreground">
            <p className="wrap-anywhere">{stop.place.address}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <a
                href={`tel:${stop.place.phone}`}
                className="inline-flex items-center gap-1 text-primary hover:underline tabular-nums"
              >
                <Phone className="h-3 w-3" aria-hidden="true" />
                {stop.type === "DROP" ? "" : `${stop.place.contactName} · `}
                {stop.place.phone}
              </a>
              {stop.latitude !== null && stop.longitude !== null ? (
                <a
                  href={`https://www.google.com/maps?q=${stop.latitude},${stop.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  Open in Maps
                </a>
              ) : (
                <span>No pin on the map</span>
              )}
            </div>
          </div>
        )}

        {stop.package && (
          <div className="rounded-lg bg-muted/50 px-3 py-2.5 text-xs space-y-1.5">
            <p className="text-muted-foreground wrap-anywhere">
              <span className="font-mono text-foreground">{stop.package.fulfillmentNumber}</span> ·{" "}
              {stop.package.sellerName} · {stop.package.statusLabel}
            </p>
            <ul className="space-y-0.5 text-foreground">
              {stop.package.items.map((i) => (
                <li key={i.id} className="wrap-anywhere">
                  {i.quantity} × {i.productTitle}{" "}
                  <span className="text-muted-foreground">
                    ({i.size}, {i.colour})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {pending && blocked && <p className="text-xs text-muted-foreground">{blocked}</p>}
        {pending && !blocked && (
          <div className="flex flex-wrap gap-2">
            {stop.type === "DROP" ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onAct({ kind: "deliver" })}
                  className="h-8 rounded-lg text-xs"
                >
                  Delivered
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onAct({ kind: "fail" })}
                  className="h-8 rounded-lg text-xs"
                >
                  Not delivered
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => onAct({ kind: "stop", stop })}
                className="h-8 rounded-lg text-xs"
              >
                {stop.type === "PICKUP" ? "Parcel collected" : "Parcel is back"}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function DeliveryDetailView({ tripId }: { tripId: string }) {
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.DELIVERY_MANAGE);
  const canOpenOrders = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const validId = isValidUuid(tripId);
  const query = useAdminQuery(validId && canManage ? `trip:${tripId}` : null, () =>
    tripsAdminService.get(tripId).then((r) => stamped(r.data))
  );
  const [dialog, setDialog] = React.useState<Dialog>(null);
  useAutoReload(query.reload, 20);

  if (!validId) {
    return <InvalidIdCard backHref={BACK.href} backLabel={BACK.label} what="Delivery" />;
  }
  if (user && !canManage) {
    return (
      <PermissionRequiredCard permission="delivery.manage" description="to manage deliveries." />
    );
  }
  if (!query.data && !query.error) return <DetailSkeleton />;
  if (!query.data) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink {...BACK} />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const { data: trip, loadedAt } = query.data;
  const beforePickup = trip.status === "UNASSIGNED" || trip.status === "ASSIGNED";
  const next = trip.isOpen ? trip.stops.find((s) => s.status === "PENDING") : undefined;
  const dialogProps = {
    trip,
    onClose: () => setDialog(null),
    onSaved: (saved: Trip) => query.setData(() => stamped(saved)),
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink {...BACK} />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-xl sm:text-2xl font-semibold tracking-tight">
                {trip.tripNumber}
              </h1>
              <TripStatusBadge trip={trip} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Promised by</p>
              <PromiseText trip={trip} now={loadedAt} />
            </div>
          </div>
          {trip.isOpen && (
            <div className="flex flex-wrap gap-2 shrink-0">
              {beforePickup && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialog({ kind: "cancel" })}
                  className="h-9 rounded-lg text-[13px]"
                >
                  Remove plan
                </Button>
              )}
              <Button
                type="button"
                variant={trip.rider ? "outline" : "default"}
                onClick={() => setDialog({ kind: "assign" })}
                className="h-9 rounded-lg text-[13px]"
              >
                {trip.rider ? "Change rider" : "Give to rider"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {trip.isOpen && trip.codeAttempts >= MAX_CODE_ATTEMPTS && (
        <div
          role="status"
          className="rounded-xl border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-4 py-3 text-sm text-[var(--admin-warning-fg,#8A5300)]"
        >
          The rider entered {trip.codeAttempts} wrong delivery codes and can no longer close this
          delivery. Call the customer, then record the result here.
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <SectionCard
          title="Stops"
          description="Riders record these in their app. Use the buttons only when a rider cannot."
          className="lg:col-span-2"
          contentClassName="px-0 sm:px-0"
        >
          <ol className="divide-y divide-border border-t border-border">
            {trip.stops.map((stop) => (
              <StopRow
                key={stop.id}
                trip={trip}
                stop={stop}
                isNext={stop.id === next?.id}
                onAct={setDialog}
              />
            ))}
          </ol>
        </SectionCard>

        <SectionCard title="Details">
          <DetailGrid
            items={[
              {
                label: "Order",
                value: canOpenOrders ? (
                  <Link
                    href={`/admin/orders/${trip.orderId}`}
                    className="font-mono text-primary hover:underline"
                  >
                    {trip.orderNumber}
                  </Link>
                ) : (
                  <span className="font-mono">{trip.orderNumber}</span>
                ),
                wide: true,
              },
              {
                label: "Rider",
                value: trip.rider ? (
                  <>
                    <Link
                      href={`/admin/riders/${trip.rider.id}`}
                      className="text-primary hover:underline"
                    >
                      {trip.rider.name}
                    </Link>
                    <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                      {trip.rider.phone} · {VEHICLE_LABEL[trip.rider.vehicle]}
                    </span>
                  </>
                ) : (
                  "No rider yet"
                ),
                wide: true,
              },
              trip.codCollected !== null
                ? { label: "Cash collected", value: formatMoney(trip.codCollected) }
                : {
                    label: "Cash to collect",
                    value: trip.cashToCollect ? formatMoney(trip.cashToCollect) : "None",
                  },
              trip.codeAttempts > 0 && {
                label: "Wrong codes",
                value: `${trip.codeAttempts} of ${MAX_CODE_ATTEMPTS}`,
              },
              { label: "Planned", value: formatDateTime(trip.createdAt) },
              trip.startedAt && { label: "First pickup", value: formatDateTime(trip.startedAt) },
              trip.closedAt && { label: "Closed", value: formatDateTime(trip.closedAt) },
              trip.failureLabel && {
                label: "Not delivered",
                value: trip.failureLabel,
                wide: true,
              },
              trip.note && { label: "Note", value: trip.note, wide: true },
            ]}
          />
        </SectionCard>
      </div>

      {dialog?.kind === "assign" && <AssignRiderDialog {...dialogProps} />}
      {dialog?.kind === "cancel" && <CancelPlanDialog {...dialogProps} />}
      {dialog?.kind === "deliver" && <DeliverDialog {...dialogProps} />}
      {dialog?.kind === "fail" && <FailDialog {...dialogProps} />}
      {dialog?.kind === "stop" && <StopDialog {...dialogProps} stop={dialog.stop} />}
    </div>
  );
}
