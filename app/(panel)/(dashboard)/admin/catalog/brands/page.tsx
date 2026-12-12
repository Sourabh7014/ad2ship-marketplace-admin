import { Suspense } from "react";
import { BrandsListView } from "@/features/admin/brands/components/brands-list-view";

export default function AdminBrandsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading brands...</div>}>
      <BrandsListView />
    </Suspense>
  );
}
