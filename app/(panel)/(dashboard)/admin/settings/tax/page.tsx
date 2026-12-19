import { Suspense } from "react";
import { TaxRulesView } from "@/features/admin/settings/components/tax-rules-view";

export default function AdminTaxRulesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading GST rules...</div>}>
      <TaxRulesView />
    </Suspense>
  );
}
