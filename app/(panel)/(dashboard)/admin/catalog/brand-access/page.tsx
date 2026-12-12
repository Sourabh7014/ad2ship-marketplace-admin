import { Suspense } from "react";
import { BrandAccessView } from "@/features/admin/catalog/components/brand-access-view";

export default function AdminCatalogBrandAccessPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading brand access requests...</div>}>
      <BrandAccessView />
    </Suspense>
  );
}
