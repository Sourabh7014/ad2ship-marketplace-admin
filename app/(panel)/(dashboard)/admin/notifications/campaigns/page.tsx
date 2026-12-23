import { Suspense } from "react";
import { CampaignsView } from "@/features/admin/notifications/components/campaigns-view";

export default function AdminNotificationCampaignsPage() {
  return (
    <Suspense fallback={null}>
      <CampaignsView />
    </Suspense>
  );
}
