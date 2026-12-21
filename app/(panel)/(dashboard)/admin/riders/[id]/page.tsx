import { RiderDetailView } from "@/features/admin/delivery/components/rider-detail-view";

export default async function AdminRiderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RiderDetailView riderId={id} />;
}
