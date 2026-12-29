import { Suspense } from "react";
import { DeliveriesView } from "@/features/admin/delivery/components/deliveries-view";

export default function AdminDeliveriesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading deliveries...</div>}>
      <DeliveriesView />
    </Suspense>
  );
}
