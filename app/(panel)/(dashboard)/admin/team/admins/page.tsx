import { Suspense } from "react";
import { AdminsListView } from "@/features/admin/team/components/admins-list-view";

export default function AdminTeamAdminsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading admins...</div>}>
      <AdminsListView />
    </Suspense>
  );
}
