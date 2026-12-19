import { Suspense } from "react";
import { TabsView } from "@/features/admin/homepages/components/tabs-view";

export default function AdminHomepagesTabsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading app tabs...</div>}>
      <TabsView />
    </Suspense>
  );
}
