import { Suspense } from "react";
import { CommissionRulesView } from "@/features/admin/settings/components/commission-rules-view";

export default function AdminCommissionRulesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading commission rules...</div>}>
      <CommissionRulesView />
    </Suspense>
  );
}
