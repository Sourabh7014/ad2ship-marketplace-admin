import { Suspense } from "react";
import { CategoryRequestsView } from "@/features/admin/catalog/components/category-requests-view";

export default function AdminCatalogCategoryRequestsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading category requests...</div>}>
      <CategoryRequestsView />
    </Suspense>
  );
}
