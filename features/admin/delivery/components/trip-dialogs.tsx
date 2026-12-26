"use client";

import * as React from "react";
import { toast } from "sonner";
import type { PickerOption } from "@/components/admin/entity-picker";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { tripsAdminService } from "@/features/admin/delivery/api.service";
import { clientValidationError } from "@/lib/admin-api";
import { formatMoney } from "@/lib/admin-format";
import type { DeliveryFailure, Trip, TripStop, WaitingPackage } from "@/types/delivery";
import { FAILURE_OPTIONS, RiderPicker } from "./delivery-shared";

interface DialogProps {
  onClose: () => void;
  onSaved: (trip: Trip) => void;
}

const close = (onClose: () => void) => (open: boolean) => {
  if (!open) onClose();
};

/** Why an admin records a step for the rider; it goes to the activity log. */
function ReasonField({
  value,
  onChange,
  hint = "Kept in the audit log, for example: rider confirmed by phone.",
}: {
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <FormField label="Reason" name="reason" required hint={hint}>
      <Textarea
        id="reason"
        rows={2}
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  );
}

const needReason = (reason: string) => {
  if (reason.trim().length < 3)
    throw clientValidationError({ reason: "Say briefly why, in at least 3 characters." });
  return reason.trim();
};

export function AssignRiderDialog({ trip, onClose, onSaved }: DialogProps & { trip: Trip }) {
  const [rider, setRider] = React.useState<PickerOption | null>(null);
  const [reason, setReason] = React.useState("");
  const onTheRoad = trip.status === "IN_PROGRESS" || trip.status === "RETURNING";

  return (
    <FormDialog
      open
      onOpenChange={close(onClose)}
      title={trip.rider ? "Change rider" : "Give to a rider"}
      description={`${trip.tripNumber} · ${trip.orderNumber}`}
      submitLabel={trip.rider ? "Change rider" : "Give to rider"}
      size="sm"
      notice={
        onTheRoad
          ? `${trip.rider?.name ?? "The rider"} already has the parcel. Make sure it is handed to the new rider.`
          : undefined
      }
      onSubmit={async () => {
        if (!rider) throw clientValidationError({ riderId: "Choose a rider." });
        const res = await tripsAdminService.assign(trip.id, { riderId: rider.id, reason });
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <FormField
        label="Rider"
        name="riderId"
        required
        hint={trip.rider ? `Now with ${trip.rider.name}.` : undefined}
      >
        <RiderPicker dispatchable id="riderId" value={rider} onChange={setRider} />
      </FormField>
      <FormField label="Reason" name="reason" hint="Optional, kept in the audit log.">
        <Input
          id="reason"
          value={reason}
          maxLength={500}
          autoComplete="off"
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}

/** PICKUP: the rider has the parcel. RETURN: it is back at the store. */
export function StopDialog({
  trip,
  stop,
  onClose,
  onSaved,
}: DialogProps & { trip: Trip; stop: TripStop }) {
  const [reason, setReason] = React.useState("");
  const pickup = stop.type === "PICKUP";

  return (
    <FormDialog
      open
      onOpenChange={close(onClose)}
      title={pickup ? "Record the pickup" : "Record the return"}
      description={`${stop.package?.fulfillmentNumber} · ${stop.place?.name}`}
      submitLabel={pickup ? "Parcel collected" : "Parcel is back"}
      size="sm"
      notice={
        pickup
          ? `${trip.rider?.name} has the parcel now. Its stock leaves the warehouse, and the customer can no longer cancel.`
          : "The stock goes back to the warehouse and this package of the order is cancelled."
      }
      onSubmit={async () => {
        const why = needReason(reason);
        const res = pickup
          ? await tripsAdminService.pickup(trip.id, stop.id, why)
          : await tripsAdminService.returned(trip.id, stop.id, why);
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <ReasonField value={reason} onChange={setReason} />
    </FormDialog>
  );
}

export function DeliverDialog({ trip, onClose, onSaved }: DialogProps & { trip: Trip }) {
  const [reason, setReason] = React.useState("");
  const [cashTaken, setCashTaken] = React.useState(false);
  const due = trip.cashToCollect;

  return (
    <FormDialog
      open
      onOpenChange={close(onClose)}
      title="Record the delivery"
      description={`${trip.tripNumber} · ${trip.orderNumber}`}
      submitLabel="Mark delivered"
      tone="approve"
      size="sm"
      notice="Without the customer’s delivery code. Confirm with the customer first."
      submitDisabled={due > 0 && !cashTaken}
      onSubmit={async () => {
        const res = await tripsAdminService.deliver(trip.id, {
          reason: needReason(reason),
          codCollected: due > 0 ? due : undefined,
        });
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      {due > 0 && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border px-3.5 py-3 text-sm">
          <Checkbox
            checked={cashTaken}
            onCheckedChange={(v) => setCashTaken(v === true)}
            className="mt-0.5"
          />
          <span>
            {trip.rider?.name} took <strong className="tabular-nums">{formatMoney(due)}</strong> in
            cash
            <span className="mt-0.5 block text-xs text-muted-foreground">
              It is added to the cash this rider has to hand in.
            </span>
          </span>
        </label>
      )}
      <ReasonField value={reason} onChange={setReason} />
    </FormDialog>
  );
}

export function FailDialog({ trip, onClose, onSaved }: DialogProps & { trip: Trip }) {
  const [failure, setFailure] = React.useState<DeliveryFailure | "">("");
  const [reason, setReason] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={close(onClose)}
      title="Record a failed delivery"
      description={`${trip.tripNumber} · ${trip.orderNumber}`}
      submitLabel="Not delivered"
      tone="danger"
      size="sm"
      notice="The rider brings the parcel back to the store. The order changes once it is back."
      onSubmit={async () => {
        if (!failure) throw clientValidationError({ failure: "Choose what happened." });
        const res = await tripsAdminService.fail(trip.id, {
          failure,
          reason: needReason(reason),
        });
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <FormField label="What happened" name="failure" required hint="The customer sees this.">
        <Select value={failure} onValueChange={(v) => setFailure(v as DeliveryFailure)}>
          <SelectTrigger id="failure">
            <SelectValue placeholder="Choose…" />
          </SelectTrigger>
          <SelectContent>
            {FAILURE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <ReasonField
        value={reason}
        onChange={setReason}
        hint="For the team, the customer does not see it. Kept in the audit log."
      />
    </FormDialog>
  );
}

export function CancelPlanDialog({ trip, onClose, onSaved }: DialogProps & { trip: Trip }) {
  const [reason, setReason] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={close(onClose)}
      title="Remove this delivery plan?"
      description={`${trip.tripNumber} · ${trip.orderNumber}`}
      submitLabel="Remove plan"
      tone="warning"
      size="sm"
      notice="The order is not cancelled. Its packages can then be planned again, or the seller can send them by courier."
      onSubmit={async () => {
        const res = await tripsAdminService.cancel(trip.id, needReason(reason));
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <ReasonField value={reason} onChange={setReason} hint="Kept in the audit log." />
    </FormDialog>
  );
}

/** Packages of one order, all chosen to begin with. */
export function PlanDialog({
  packages,
  onClose,
  onSaved,
}: DialogProps & { packages: WaitingPackage[] }) {
  const [chosen, setChosen] = React.useState(() => new Set(packages.map((p) => p.id)));
  const [rider, setRider] = React.useState<PickerOption | null>(null);

  const toggle = (id: string, on: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <FormDialog
      open
      onOpenChange={close(onClose)}
      title="Plan a delivery"
      description={`Order ${packages[0].orderNumber}`}
      submitLabel="Plan delivery"
      submitDisabled={chosen.size === 0}
      onSubmit={async () => {
        const res = await tripsAdminService.create({
          fulfillmentIds: packages.filter((p) => chosen.has(p.id)).map((p) => p.id),
          riderId: rider?.id,
        });
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-[13px] font-medium">Packages</legend>
        {packages.map((p) => (
          <label
            key={p.id}
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border px-3.5 py-2.5"
          >
            <Checkbox
              checked={chosen.has(p.id)}
              onCheckedChange={(v) => toggle(p.id, v === true)}
              className="mt-0.5"
            />
            <span className="min-w-0 text-sm">
              <span className="block font-medium wrap-anywhere">{p.sellerName}</span>
              <span className="block text-xs text-muted-foreground wrap-anywhere">
                <span className="font-mono">{p.fulfillmentNumber}</span> · {p.warehouseName} ·{" "}
                {p.statusLabel}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <FormField
        label="Rider"
        name="riderId"
        hint="Optional. Without one the delivery waits under “Needs a rider”."
      >
        <RiderPicker
          dispatchable
          id="riderId"
          value={rider}
          onChange={setRider}
          placeholder="Choose later"
        />
      </FormField>
    </FormDialog>
  );
}
