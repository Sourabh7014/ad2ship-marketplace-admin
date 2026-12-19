"use client";

import { toast } from "sonner";
import { FormDialog } from "@/components/admin/form-dialog";
import { warehouseAdminService } from "@/features/admin/warehouses/api.service";
import { parseAdminApiError } from "@/lib/admin-api";
import type { Warehouse } from "@/types/admin";

/** The warehouse changed since it was loaded, so the page behind the dialog is out of date. */
const STALE_CODES = ["WAREHOUSE_NOT_PENDING", "WAREHOUSE_NOT_FOUND", "STATUS_CHANGED"];

/** Confirms the address of a pending warehouse and makes it active. Needs seller.kyc.approve. */
export function ApproveWarehouseDialog({
  warehouse,
  onClose,
  onChanged,
}: {
  warehouse: Warehouse;
  onClose: () => void;
  /** Reload: the warehouse was approved, or turned out to be out of date. */
  onChanged: () => void;
}) {
  const address = [
    warehouse.addressLine1,
    warehouse.addressLine2,
    warehouse.landmark,
    warehouse.city,
    `${warehouse.state} - ${warehouse.pincode}`,
  ]
    .filter(Boolean)
    .join(", ");
  const hasPin = warehouse.latitude !== null && warehouse.longitude !== null;

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Approve warehouse"
      description={`${warehouse.warehouseName} · ${warehouse.code}`}
      submitLabel="Approve warehouse"
      tone="approve"
      notice="The warehouse becomes Active and its stock can be sold. Same-day delivery is approved separately."
      onSubmit={async () => {
        try {
          const res = await warehouseAdminService.approveWarehouse(warehouse.id);
          toast.success(res.message || "Warehouse approved.");
          onChanged();
        } catch (err) {
          const parsed = parseAdminApiError(err);
          if (STALE_CODES.includes(parsed.code)) onChanged();
          throw parsed;
        }
      }}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Address</dt>
        <dd>{address}</dd>
        <dt className="text-muted-foreground">Contact</dt>
        <dd>
          {warehouse.contactPerson} ({warehouse.contactPhone})
        </dd>
        <dt className="text-muted-foreground">Map location</dt>
        <dd className="tabular-nums">
          {hasPin ? `${warehouse.latitude}, ${warehouse.longitude}` : "Not set"}
        </dd>
      </dl>
    </FormDialog>
  );
}
