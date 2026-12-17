import { Suspense } from "react";
import { BannersView } from "@/features/admin/homepages/components/banners-view";

export default function AdminHomepagesBannersPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading banners...</div>}>
      <BannersView />
    </Suspense>
  );
}
