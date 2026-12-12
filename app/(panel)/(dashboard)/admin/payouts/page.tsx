import { Suspense } from "react";
import { PayoutsListView } from "@/features/admin/payouts/components/payouts-list-view";

export default function AdminPayoutsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading payouts...</div>}>
      <PayoutsListView />
    </Suspense>
  );
}
