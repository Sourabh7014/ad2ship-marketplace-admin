import { Suspense } from "react";
import { CategoriesView } from "@/features/admin/taxonomy/components/categories-view";

export default function AdminCategoriesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading categories...</div>}>
      <CategoriesView />
    </Suspense>
  );
}
