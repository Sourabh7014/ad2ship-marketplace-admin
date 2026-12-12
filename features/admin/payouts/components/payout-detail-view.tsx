"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CheckCheck, PauseCircle, PlayCircle, Send, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
import { FormDialog } from "@/components/admin/form-dialog";
import { RefreshButton } from "@/components/admin/list-kit";
import {
  BackLink,
  DetailGrid,
  DetailSkeleton,
  HistoryCard,
  InvalidIdCard,
  SectionCard,
} from "@/components/admin/detail-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { parseAdminApiError } from "@/lib/admin-api";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  getStatusTone,
  isValidUuid,
} from "@/lib/admin-format";
import { PAYOUT_ACTIONS, payoutsAdminService } from "@/features/admin/payouts/api.service";
import { MarkPaidDialog } from "./payout-dialogs";
import type { PayoutDetail } from "@/types/admin";
import { cn } from "@/lib/utils";

type Dialog = "initiate" | "paid" | "failed" | "hold" | "release" | null;

export function PayoutDetailView({ payoutId }: { payoutId: string }) {
  const { user } = useUser();
  const canRelease = hasAdminPermission(user, ADMIN_PERMISSIONS.PAYOUT_RELEASE);
  const canOpenSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
  const validId = isValidUuid(payoutId);

  const query = useAdminQuery(validId && canRelease ? `payout:${payoutId}` : null, () =>
    payoutsAdminService.get(payoutId).then((r) => r.data)
  );
  const payout = query.data;
  const [dialog, setDialog] = React.useState<Dialog>(null);

  const apply = (next: PayoutDetail, message: string, fallback: string) => {
    toast.success(message || fallback);
    query.setData(() => next);
  };
  const fail = (err: unknown): never => {
    const parsed = parseAdminApiError(err);
    if (parsed.code === "PAYOUT_STATUS_NOT_ALLOWED") query.reload();
    throw parsed;
  };

  if (!validId) {
    return <InvalidIdCard backHref="/admin/payouts" backLabel="Back to Payouts" what="Payout" />;
  }
  if (user && !canRelease) {
    return <PermissionRequiredCard permission="payout.release" description="to view payouts." />;
  }
  if (query.loading && !payout) return <DetailSkeleton />;
  if (!payout) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink href="/admin/payouts" label="Back to Payouts" />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const can = (action: keyof typeof PAYOUT_ACTIONS) => PAYOUT_ACTIONS[action].includes(payout.status);
  const sellerName = payout.seller.displayName;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/payouts" label="Back to Payouts" />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs text-muted-foreground">Payout to</p>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  {canOpenSeller ? (
                    <Link href={`/admin/sellers/${payout.seller.id}`} className="hover:text-primary">
                      {sellerName}
                    </Link>
                  ) : (
                    sellerName
                  )}
                </h1>
                <StatusBadge label={payout.statusLabel} tone={getStatusTone(payout.status)} />
              </div>
              <p className="text-3xl font-bold tabular-nums">{formatMoney(payout.amount)}</p>
              {payout.failureReason && (
                <p className="text-xs text-rose-600 dark:text-rose-400 wrap-anywhere">
                  {payout.failureReason}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {can("hold") && (
                <Button type="button" variant="outline" onClick={() => setDialog("hold")} className="rounded-lg gap-1.5">
                  <PauseCircle className="h-4 w-4" aria-hidden="true" />
                  Hold
                </Button>
              )}
              {can("release") && (
                <Button type="button" variant="outline" onClick={() => setDialog("release")} className="rounded-lg gap-1.5">
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  Release hold
                </Button>
              )}
              {can("markFailed") && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialog("failed")}
                  className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30 rounded-lg gap-1.5"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Mark failed
                </Button>
              )}
              {can("initiate") && (
                <Button type="button" onClick={() => setDialog("initiate")} className="rounded-lg gap-1.5">
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Initiate
                </Button>
              )}
              {can("markPaid") && (
                <Button
                  type="button"
                  onClick={() => setDialog("paid")}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg gap-1.5"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden="true" />
                  Mark paid
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Bank account">
          {payout.bankAccount ? (
            <DetailGrid
              items={[
                { label: "Beneficiary", value: payout.bankAccount.beneficiaryName },
                { label: "Bank", value: payout.bankAccount.bankName },
                { label: "Account", value: `•••• ${payout.bankAccount.accountNumberLast4}`, mono: true },
                { label: "IFSC", value: payout.bankAccount.ifscCode, mono: true },
                { label: "Type", value: payout.bankAccount.accountType },
              ]}
            />
          ) : (
            <p className="text-xs text-muted-foreground">No bank account on this payout.</p>
          )}
        </SectionCard>
        <SectionCard title="Details">
          <DetailGrid
            items={[
              {
                label: "Period",
                value:
                  payout.periodFrom || payout.periodTo
                    ? `${formatDate(payout.periodFrom)} – ${formatDate(payout.periodTo)}`
                    : null,
              },
              { label: "UTR", value: payout.utrNumber, mono: true },
              { label: "Created", value: formatDateTime(payout.createdAt) },
              { label: "Initiated", value: formatDateTime(payout.initiatedAt) },
              { label: "Paid", value: formatDateTime(payout.paidAt) },
              { label: "Updated", value: formatDateTime(payout.updatedAt) },
            ]}
          />
        </SectionCard>
      </div>

      <SectionCard title={`Ledger entries (${payout.ledgerEntries.length})`} contentClassName="px-0">
        {payout.ledgerEntries.length === 0 ? (
          <p className="px-5 text-xs text-muted-foreground">No ledger entries.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Date</TableHead>
                  <TableHead>Entry</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="pr-5">Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payout.ledgerEntries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="pl-5 text-xs tabular-nums whitespace-nowrap">
                      {formatDateTime(e.createdAt)}
                    </TableCell>
                    <TableCell className="text-sm">
                      {e.entryTypeLabel}
                      <span className="text-xs text-muted-foreground"> · {e.directionLabel}</span>
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums font-semibold",
                        e.direction === "CREDIT"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-rose-700 dark:text-rose-400"
                      )}
                    >
                      {e.direction === "DEBIT" ? "−" : "+"}
                      {formatMoney(e.amount)}
                    </TableCell>
                    <TableCell className="pr-5 text-xs text-muted-foreground whitespace-normal wrap-anywhere">
                      {e.note || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      <HistoryCard logs={payout.history} />

      {dialog === "initiate" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Initiate payout"
          description={`${formatMoney(payout.amount)} to ${sellerName}`}
          submitLabel="Initiate"
          notice="Moves the payout to Processing. Send the bank transfer, then mark it paid with the UTR."
          onSubmit={async () => {
            try {
              const res = await payoutsAdminService.initiate(payout.id);
              apply(res.data, res.message, "Payout initiated.");
            } catch (err) {
              fail(err);
            }
          }}
        />
      )}
      {dialog === "release" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Release hold"
          description={`${formatMoney(payout.amount)} to ${sellerName}`}
          submitLabel="Release"
          tone="approve"
          notice="The payout goes back to Pending."
          onSubmit={async () => {
            try {
              const res = await payoutsAdminService.release(payout.id);
              apply(res.data, res.message, "Hold released.");
            } catch (err) {
              fail(err);
            }
          }}
        />
      )}
      {dialog === "paid" && (
        <MarkPaidDialog
          payout={payout}
          onClose={() => setDialog(null)}
          onDone={(next) => query.setData(() => next)}
          onStale={query.reload}
        />
      )}
      <ReasonDecisionDialog
        open={dialog === "hold"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Put payout on hold"
        description={`${formatMoney(payout.amount)} to ${sellerName}`}
        confirmLabel="Hold payout"
        variant="warning"
        reasonLabel="Reason"
        onSubmit={async (reason) => {
          try {
            const res = await payoutsAdminService.hold(payout.id, { reason });
            apply(res.data, res.message, "Payout on hold.");
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "failed"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Mark payout failed"
        description={`${formatMoney(payout.amount)} to ${sellerName}`}
        confirmLabel="Mark failed"
        variant="reject"
        reasonLabel="Failure reason"
        notice="The amount is credited back to the seller's ledger so it can be paid again."
        onSubmit={async (reason) => {
          try {
            const res = await payoutsAdminService.markFailed(payout.id, { reason });
            apply(res.data, res.message, "Payout marked failed.");
          } catch (err) {
            fail(err);
          }
        }}
      />
    </div>
  );
}
