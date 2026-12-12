import { Suspense } from "react";
import { ReturnsListView } from "@/features/admin/orders/components/returns-list-view";

export default function AdminReturnsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading returns...</div>}>
      <ReturnsListView />
    </Suspense>
  );
}
