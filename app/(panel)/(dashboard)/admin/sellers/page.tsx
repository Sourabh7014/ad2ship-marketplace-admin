import { Suspense } from "react";
import { SellersListView } from "@/features/admin/sellers/components/sellers-list-view";

export default function AdminSellersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading sellers...</div>}>
      <SellersListView />
    </Suspense>
  );
}
