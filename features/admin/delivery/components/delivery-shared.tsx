"use client";

import * as React from "react";
import { EntityPicker, type PickerOption } from "@/components/admin/entity-picker";
import { StatusBadge } from "@/components/admin/status-badge";
import { ridersAdminService } from "@/features/admin/delivery/api.service";
import { formatDateTime, type BadgeTone } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type { DeliveryFailure, RiderVehicle, Trip, TripStatus } from "@/types/delivery";

const TRIP_TONE: Record<TripStatus, BadgeTone> = {
  UNASSIGNED: "danger",
  ASSIGNED: "warning",
  IN_PROGRESS: "info",
  RETURNING: "purple",
  COMPLETED: "success",
  RETURNED: "neutral",
  CANCELLED: "neutral",
};

export function TripStatusBadge({ trip }: { trip: Pick<Trip, "status" | "statusLabel"> }) {
  return <StatusBadge label={trip.statusLabel} tone={TRIP_TONE[trip.status] ?? "neutral"} />;
}

export const VEHICLE_LABEL: Record<RiderVehicle, string> = {
  MOTORCYCLE: "Motorcycle",
  SCOOTER: "Scooter",
  ELECTRIC: "Electric scooter",
  BICYCLE: "Bicycle",
};

/** What the customer reads on the order; the texts are the server's. */
export const FAILURE_OPTIONS: { value: DeliveryFailure; label: string }[] = [
  { value: "CUSTOMER_UNAVAILABLE", label: "Nobody was available to receive it" },
  { value: "CUSTOMER_REFUSED", label: "The order was not accepted at the door" },
  { value: "ADDRESS_NOT_FOUND", label: "The address could not be found" },
  { value: "PAYMENT_NOT_READY", label: "The payment was not ready" },
  { value: "OTHER", label: "Another reason" },
];

/** "45 sec", "12 min", "3 h 10 min", "2 days" */
export function formatSpan(ms: number): string {
  const seconds = Math.round(Math.abs(ms) / 1000);
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) {
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
  }
  return `${Math.round(minutes / (24 * 60))} days`;
}

/** When the customer expects it, and how much time is left at `now`. */
export function PromiseText({ trip, now }: { trip: Trip; now: number }) {
  const left = new Date(trip.promisedBy).getTime() - now;
  return (
    <div className="space-y-0.5 text-xs tabular-nums whitespace-nowrap">
      <div className="text-foreground">{formatDateTime(trip.promisedBy)}</div>
      {trip.isOpen ? (
        <div
          className={cn(
            "font-medium",
            left < 0 ? "text-[var(--admin-danger-fg,#B91C1C)]" : "text-muted-foreground"
          )}
        >
          {formatSpan(left)} {left < 0 ? "late" : "left"}
        </div>
      ) : (
        trip.status === "COMPLETED" && (
          <div className="text-muted-foreground">
            {trip.isLate ? "Delivered late" : "Delivered on time"}
          </div>
        )
      )}
    </div>
  );
}

/** Assignment needs fresh GPS. Trip history can still filter by an off-duty rider. */
export function RiderPicker({ dispatchable, ...props }: {
  dispatchable?: boolean;
  value: PickerOption | null;
  onChange: (next: PickerOption | null) => void;
  id?: string;
  placeholder?: string;
  className?: string;
}) {
  const search = React.useCallback(async (q: string) => {
    const res = await ridersAdminService.list({
      status: "ACTIVE",
      dispatchable,
      q: q || undefined,
      limit: 20,
    });
    return res.items.map((r) => ({
      id: r.id,
      label: r.name,
      sublabel: [
        r.phone,
        r.isOnline ? "On duty" : "Off duty",
        r.openTrips ? `${r.openTrips} open` : "Free",
      ].join(" · "),
    }));
  }, [dispatchable]);

  return (
    <EntityPicker
      {...props}
      search={search}
      placeholder={props.placeholder ?? "Select rider"}
      searchPlaceholder="Search name or phone…"
      emptyText={
        dispatchable ? "No matching on-duty riders with fresh GPS." : "No active riders match."
      }
    />
  );
}

/** Reloads on its own while the tab is in front, so the dispatch desk stays current. */
export function useAutoReload(reload: () => void, seconds: number) {
  React.useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [reload, seconds]);
}

/** Loaded data with the time it was loaded, so ages and "time left" belong to what is shown. */
export const stamped = <T,>(data: T) => ({ data, loadedAt: Date.now() });
