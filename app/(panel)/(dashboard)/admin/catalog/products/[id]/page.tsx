import { ProductDetailView } from "@/features/admin/catalog/components/product-detail-view";

export default async function AdminCatalogProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductDetailView productId={id} />;
}
