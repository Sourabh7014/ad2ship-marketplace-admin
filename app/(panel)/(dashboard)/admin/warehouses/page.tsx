import { Suspense } from "react";
import { WarehousesView } from "@/features/admin/warehouses/components/warehouses-view";

export default function AdminWarehousesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading warehouses...</div>}>
      <WarehousesView />
    </Suspense>
  );
}
