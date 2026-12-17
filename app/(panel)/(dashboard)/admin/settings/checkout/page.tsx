import { Suspense } from "react";
import { CheckoutRulesView } from "@/features/admin/settings/components/checkout-rules-view";

export default function AdminCheckoutRulesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading checkout fees...</div>}>
      <CheckoutRulesView />
    </Suspense>
  );
}
