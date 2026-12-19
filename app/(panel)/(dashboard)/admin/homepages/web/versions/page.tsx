import { Suspense } from "react";
import { VersionsView } from "@/features/admin/homepages/components/versions-view";

export default function AdminHomepagesWebVersionsPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-muted-foreground">Loading Website version history...</div>}
    >
      <VersionsView platform="WEB" />
    </Suspense>
  );
}
