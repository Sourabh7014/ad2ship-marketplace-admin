import { Suspense } from "react";
import { ProductsListView } from "@/features/admin/catalog/components/products-list-view";

export default function AdminCatalogProductsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading products...</div>}>
      <ProductsListView />
    </Suspense>
  );
}
