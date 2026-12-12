import { Suspense } from "react";
import { CustomersListView } from "@/features/admin/customers/components/customers-list-view";

export default function AdminCustomersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading customers...</div>}>
      <CustomersListView />
    </Suspense>
  );
}
