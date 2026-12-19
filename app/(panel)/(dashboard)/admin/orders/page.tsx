import { Suspense } from "react";
import { OrdersListView } from "@/features/admin/orders/components/orders-list-view";

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading orders...</div>}>
      <OrdersListView />
    </Suspense>
  );
}
