import { Suspense } from "react";
import { CouponReportsView } from "@/features/admin/coupons/components/coupon-reports-view";

export default function AdminCouponReportsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading coupon reports...</div>}>
      <CouponReportsView />
    </Suspense>
  );
}
