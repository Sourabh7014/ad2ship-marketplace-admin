import { CampaignDetailView } from "@/features/admin/notifications/components/campaign-detail-view";

export default async function AdminNotificationCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CampaignDetailView campaignId={id} />;
}
