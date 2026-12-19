import { Suspense } from "react";
import { HomepageOverviewView } from "@/features/admin/homepages/components/homepage-overview-view";

export default function AdminHomepagesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading homepages...</div>}>
      <HomepageOverviewView />
    </Suspense>
  );
}
