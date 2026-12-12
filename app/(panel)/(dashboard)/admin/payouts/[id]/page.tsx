import { PayoutDetailView } from "@/features/admin/payouts/components/payout-detail-view";

export default async function AdminPayoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PayoutDetailView payoutId={id} />;
}
