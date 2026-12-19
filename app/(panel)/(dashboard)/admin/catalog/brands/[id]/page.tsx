import { BrandDetailView } from "@/features/admin/brands/components/brand-detail-view";

export default async function AdminBrandDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BrandDetailView brandId={id} />;
}
