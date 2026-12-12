import { Suspense } from "react";
import { AuditLogsView } from "@/features/admin/team/components/audit-logs-view";

export default function AdminAuditLogsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading audit log...</div>}>
      <AuditLogsView />
    </Suspense>
  );
}
