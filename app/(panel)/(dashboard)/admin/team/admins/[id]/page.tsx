import { AdminDetailView } from "@/features/admin/team/components/admin-detail-view";

export default async function AdminTeamAdminDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminDetailView adminId={id} />;
}
