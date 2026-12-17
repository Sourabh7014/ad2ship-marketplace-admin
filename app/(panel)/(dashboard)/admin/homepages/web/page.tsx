import { Suspense } from "react";
import { HomepageEditorView } from "@/features/admin/homepages/components/homepage-editor-view";

export default function AdminHomepagesWebEditorPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-muted-foreground">Loading Website editor...</div>}
    >
      <HomepageEditorView platform="WEB" />
    </Suspense>
  );
}
