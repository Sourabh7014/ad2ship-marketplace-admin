import { Suspense } from "react";
import { BrandRequestsView } from "@/features/admin/catalog/components/brand-requests-view";

export default function AdminCatalogBrandRequestsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading brand requests...</div>}>
      <BrandRequestsView />
    </Suspense>
  );
}
