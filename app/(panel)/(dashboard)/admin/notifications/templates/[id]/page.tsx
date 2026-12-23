import { TemplateEditorView } from "@/features/admin/notifications/components/template-editor-view";

export default async function AdminNotificationTemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TemplateEditorView templateId={id} />;
}
