import { CouponDetailView } from "@/features/admin/coupons/components/coupon-detail-view";

export default async function AdminCouponPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CouponDetailView id={id} />;
}
