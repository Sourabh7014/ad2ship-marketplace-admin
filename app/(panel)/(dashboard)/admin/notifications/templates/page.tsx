import { Suspense } from "react";
import { TemplatesView } from "@/features/admin/notifications/components/templates-view";

export default function AdminNotificationTemplatesPage() {
  return (
    <Suspense fallback={null}>
      <TemplatesView />
    </Suspense>
  );
}
