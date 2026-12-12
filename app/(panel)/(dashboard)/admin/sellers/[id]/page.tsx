import { SellerDetailView } from "@/features/admin/sellers/components/seller-detail-view";

export default async function AdminSellerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SellerDetailView sellerId={id} />;
}
