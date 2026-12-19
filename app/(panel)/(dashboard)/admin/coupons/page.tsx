import { Suspense } from "react";
import { CouponsListView } from "@/features/admin/coupons/components/coupons-list-view";

export default function AdminCouponsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading coupons...</div>}>
      <CouponsListView />
    </Suspense>
  );
}
