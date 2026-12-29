import { DeliveryDetailView } from "@/features/admin/delivery/components/delivery-detail-view";

export default async function AdminDeliveryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DeliveryDetailView tripId={id} />;
}
