import { ReturnDetailView } from "@/features/admin/orders/components/return-detail-view";

export default async function AdminReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReturnDetailView returnId={id} />;
}
