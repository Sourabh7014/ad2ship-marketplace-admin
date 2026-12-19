import { Suspense } from "react";
import { VersionsView } from "@/features/admin/homepages/components/versions-view";

export default function AdminHomepagesAppVersionsPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-muted-foreground">Loading App version history...</div>}
    >
      <VersionsView platform="APP" />
    </Suspense>
  );
}
