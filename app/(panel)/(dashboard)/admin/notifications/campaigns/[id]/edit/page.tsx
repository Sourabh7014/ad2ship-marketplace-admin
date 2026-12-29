import { CampaignWizardView } from "@/features/admin/notifications/components/campaign-wizard-view";

export default async function AdminNotificationCampaignEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CampaignWizardView campaignId={id} />;
}
