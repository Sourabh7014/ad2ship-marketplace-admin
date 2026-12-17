import { Suspense } from "react";
import { CollectionsView } from "@/features/admin/homepages/components/collections-view";

export default function AdminHomepagesCollectionsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading collections...</div>}>
      <CollectionsView />
    </Suspense>
  );
}
