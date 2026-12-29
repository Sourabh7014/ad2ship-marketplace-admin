"use client";

import * as React from "react";
import { toast } from "sonner";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ridersAdminService, type RiderForm } from "@/features/admin/delivery/api.service";
import { clientValidationError } from "@/lib/admin-api";
import type { Rider, RiderVehicle } from "@/types/delivery";
import { VEHICLE_LABEL } from "./delivery-shared";

/** Adds a rider, or changes `rider`. */
export function RiderFormDialog({
  rider,
  onClose,
  onSaved,
}: {
  rider?: Rider;
  onClose: () => void;
  onSaved: (rider: Rider) => void;
}) {
  const [form, setForm] = React.useState<RiderForm>({
    name: rider?.name ?? "",
    phone: rider?.phone ?? "",
    vehicle: rider?.vehicle ?? "MOTORCYCLE",
    vehicleNumber: rider?.vehicleNumber ?? "",
    note: rider?.note ?? "",
  });
  const change = (patch: Partial<RiderForm>) => setForm((f) => ({ ...f, ...patch }));
  const newPhone = Boolean(rider) && form.phone.trim() !== rider?.phone;

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={rider ? "Change rider" : "Add rider"}
      description={rider?.name}
      submitLabel={rider ? "Save" : "Add rider"}
      notice={
        newPhone
          ? "A new number logs the rider out. They log in again with an OTP on the new number."
          : undefined
      }
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (form.name.trim().length < 2) errors.name = "Enter the rider’s name.";
        if (!form.phone.trim()) errors.phone = "Enter a 10-digit mobile number.";
        if (Object.keys(errors).length > 0) throw clientValidationError(errors);
        const res = rider
          ? await ridersAdminService.update(rider.id, form)
          : await ridersAdminService.create(form);
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Name" name="name" required>
          <Input
            id="name"
            value={form.name}
            maxLength={120}
            autoComplete="off"
            onChange={(e) => change({ name: e.target.value })}
          />
        </FormField>
        <FormField
          label="Mobile number"
          name="phone"
          required
          hint="The rider logs in to the rider app with it."
        >
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            value={form.phone}
            maxLength={16}
            autoComplete="off"
            onChange={(e) => change({ phone: e.target.value })}
          />
        </FormField>
        <FormField label="Vehicle" name="vehicle">
          <Select
            value={form.vehicle}
            onValueChange={(v) => change({ vehicle: v as RiderVehicle })}
          >
            <SelectTrigger id="vehicle">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(VEHICLE_LABEL).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Vehicle number" name="vehicleNumber">
          <Input
            id="vehicleNumber"
            value={form.vehicleNumber}
            maxLength={20}
            autoComplete="off"
            placeholder="RJ14 AB 1234"
            onChange={(e) => change({ vehicleNumber: e.target.value.toUpperCase() })}
          />
        </FormField>
      </div>
      <FormField label="Note" name="note" hint="For the Ad2Ship team only.">
        <Textarea
          id="note"
          rows={2}
          maxLength={500}
          value={form.note}
          onChange={(e) => change({ note: e.target.value })}
        />
      </FormField>
    </FormDialog>
  );
}
