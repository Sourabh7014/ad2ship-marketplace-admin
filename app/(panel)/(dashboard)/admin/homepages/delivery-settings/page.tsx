import { Suspense } from "react";
import { DeliverySettingsView } from "@/features/admin/homepages/components/delivery-settings-view";

export default function AdminHomepagesDeliverySettingsPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-muted-foreground">Loading delivery settings...</div>}
    >
      <DeliverySettingsView />
    </Suspense>
  );
}
