import { Suspense } from "react";
import { RidersListView } from "@/features/admin/delivery/components/riders-list-view";

export default function AdminRidersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading riders...</div>}>
      <RidersListView />
    </Suspense>
  );
}
