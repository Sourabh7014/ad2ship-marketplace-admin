import { Suspense } from "react";
import { CampaignsView } from "@/features/admin/homepages/components/campaigns-view";

export default function AdminHomepagesCampaignsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading campaigns...</div>}>
      <CampaignsView />
    </Suspense>
  );
}
