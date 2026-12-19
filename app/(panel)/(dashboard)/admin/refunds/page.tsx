import { Suspense } from "react";
import { RefundsView } from "@/features/admin/orders/components/refunds-view";

export default function AdminRefundsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading refunds...</div>}>
      <RefundsView />
    </Suspense>
  );
}
