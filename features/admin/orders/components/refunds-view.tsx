"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCheck, CheckCircle2, ReceiptIndianRupee, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/components/admin/page-header";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { ReasonDecisionDialog } from "@/components/admin/reason-decision-dialog";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton, TotalCount } from "@/components/admin/list-kit";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { parseAdminApiError } from "@/lib/admin-api";
import { formatDateTime, formatMoney, getStatusTone, isValidUuid } from "@/lib/admin-format";
import { refundsAdminService } from "@/features/admin/orders/api.service";
import type { RefundFull, RefundStatus } from "@/types/admin";

type Tab = "ALL" | RefundStatus;
const TABS: { value: Tab; label: string }[] = [
  { value: "PENDING", label: "Waiting for approval" },
  { value: "PROCESSING", label: "Processing" },
  { value: "PROCESSED", label: "Processed" },
  { value: "FAILED", label: "Failed" },
  { value: "ALL", label: "All" },
];

export function RefundsView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canApprove = hasAdminPermission(user, ADMIN_PERMISSIONS.REFUND_APPROVE);
  const canOpenOrders = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);

  const [orderId, setOrderId] = React.useState(() => {
    const v = searchParams?.get("orderId") || "";
    return isValidUuid(v) ? v : "";
  });
  const [tab, setTab] = React.useState<Tab>(() => {
    const v = (searchParams?.get("status") || "").toUpperCase();
    if (TABS.some((t) => t.value === v)) return v as Tab;
    return orderId ? "ALL" : "PENDING";
  });
  const { page, setPage, limit, setLimit } = usePageState(searchParams);

  useUrlQuerySync("/admin/refunds", {
    status: tab === "ALL" ? null : tab,
    orderId,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(canApprove ? [tab, orderId, page, limit].join("|") : null, () =>
    refundsAdminService.list({
      status: tab === "ALL" ? undefined : tab,
      orderId: orderId || undefined,
      page,
      limit,
    })
  );

  const [action, setAction] = React.useState<{
    kind: "approve" | "processed" | "failed";
    refund: RefundFull;
  } | null>(null);

  const replaceRow = (row: RefundFull) =>
    list.setData((prev) => ({
      ...prev,
      items: prev.items.map((r) => (r.id === row.id ? row : r)),
    }));
  const fail = (err: unknown): never => {
    const parsed = parseAdminApiError(err);
    if (parsed.code === "REFUND_STATUS_NOT_ALLOWED" || parsed.code === "REFUND_NOT_FOUND") {
      list.reload();
    }
    throw parsed;
  };

  if (user && !canApprove) {
    return (
      <PermissionRequiredCard
        permission="refund.approve"
        description="to approve and complete refunds."
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Orders"
        title="Refunds"
        description="Refunds from cancellations, returns and manual refunds wait here for approval. Approve to start one, then mark it processed or failed."
        actions={<RefreshButton loading={list.loading} onClick={list.reload} />}
      />

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5 space-y-3">
          <FilterTabGroup
            options={TABS}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            ariaLabel="Filter refunds by status"
          />
          <div className="flex flex-wrap items-center gap-3">
            {orderId && (
              <span className="inline-flex items-center gap-2 rounded-lg border border-border bg-[var(--admin-surface-subtle)] px-2.5 py-1 text-xs">
                One order only
                <button
                  type="button"
                  onClick={() => {
                    setOrderId("");
                    setPage(1);
                  }}
                  className="text-primary font-medium hover:underline cursor-pointer"
                >
                  Show all
                </button>
              </span>
            )}
            <div className="ml-auto">
              <TotalCount total={list.meta.total_items} label="Total matching" />
            </div>
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border bg-card py-0 overflow-hidden">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={ReceiptIndianRupee}
            title="No refunds"
            description={
              tab === "PENDING" ? "Nothing is waiting for approval." : "No refunds match this filter."
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Refund</TableHead>
                <TableHead>Order / Customer</TableHead>
                <TableHead>For</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="min-w-[170px] max-w-[240px] whitespace-normal">
                    <div className="text-xs text-muted-foreground tabular-nums">{formatDateTime(r.createdAt)}</div>
                    <div className="text-[13px] text-foreground break-words mt-0.5" title={r.reason || ""}>
                      {r.reason || "—"}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[190px] max-w-[260px] whitespace-normal">
                    {canOpenOrders ? (
                      <Link
                        href={`/admin/orders/${r.order.id}`}
                        className="font-mono font-semibold text-sm text-primary hover:underline"
                      >
                        {r.order.orderNumber}
                      </Link>
                    ) : (
                      <span className="font-mono font-semibold text-sm text-foreground">{r.order.orderNumber}</span>
                    )}
                    <div className="text-xs text-[var(--admin-body)] break-words">
                      {r.order.customer?.name || "—"} · <span className="tabular-nums">{r.order.customer?.phone}</span>
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      {r.order.paymentMethod} · {r.order.paymentStatusLabel} · total{" "}
                      {formatMoney(r.order.grandTotal)}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[170px] max-w-[240px] whitespace-normal text-xs">
                    {r.orderItem ? (
                      <div className="text-[13px] text-foreground break-words">
                        {r.orderItem.productTitle}
                        {r.orderItem.size ? ` (${r.orderItem.size})` : ""}
                      </div>
                    ) : (
                      <div className="text-[13px] text-foreground">Whole order</div>
                    )}
                    {r.returnRequest && (
                      <Link
                        href={`/admin/returns/${r.returnRequest.id}`}
                        className="text-primary hover:underline font-mono inline-block mt-0.5"
                      >
                        {r.returnRequest.returnNumber}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">
                    <div className="text-sm font-semibold text-foreground">{formatMoney(r.amount)}</div>
                    <div className="text-xs text-muted-foreground">{r.modeLabel}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <StatusBadge label={r.statusLabel} tone={getStatusTone(r.status)} />
                    {r.processedAt && (
                      <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                        {formatDateTime(r.processedAt)}
                      </div>
                    )}
                    {r.gatewayRefundId && (
                      <div className="text-xs font-mono text-muted-foreground">{r.gatewayRefundId}</div>
                    )}
                    {r.failureReason && (
                      <div className="text-xs text-[var(--admin-danger-fg)] mt-0.5 whitespace-normal max-w-[220px]">{r.failureReason}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {r.status === "PENDING" && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setAction({ kind: "approve", refund: r })}
                          className="h-8 rounded-lg gap-1 text-xs bg-[#146C36] hover:bg-[#10572B] text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Approve
                        </Button>
                      )}
                      {r.status === "PROCESSING" && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setAction({ kind: "processed", refund: r })}
                          className="h-8 rounded-lg gap-1 text-xs"
                        >
                          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark processed
                        </Button>
                      )}
                      {(r.status === "PENDING" || r.status === "PROCESSING") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setAction({ kind: "failed", refund: r })}
                          className="h-8 rounded-lg gap-1 text-xs border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Failed
                        </Button>
                      )}
                      {(r.status === "PROCESSED" || r.status === "FAILED") && (
                        <span className="text-xs text-muted-foreground">Closed</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="refunds"
        />
      )}

      {action?.kind === "approve" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setAction(null)}
          title="Approve refund"
          description={`${formatMoney(action.refund.amount)} to ${action.refund.order.customer?.name || "the customer"} · ${action.refund.order.orderNumber}`}
          submitLabel="Approve refund"
          tone="approve"
          notice={`The refund moves to Processing. Send ${formatMoney(action.refund.amount)} by ${action.refund.modeLabel.toLowerCase()}, then mark it processed.`}
          onSubmit={async () => {
            try {
              const res = await refundsAdminService.approve(action.refund.id);
              toast.success(res.message || "Refund approved.");
              replaceRow(res.data);
            } catch (err) {
              fail(err);
            }
          }}
        />
      )}

      {action?.kind === "processed" && (
        <MarkProcessedDialog
          refund={action.refund}
          onClose={() => setAction(null)}
          onDone={replaceRow}
          onError={fail}
        />
      )}

      <ReasonDecisionDialog
        open={action?.kind === "failed"}
        onOpenChange={(v) => !v && setAction(null)}
        title="Mark refund failed"
        description={
          action ? `${formatMoney(action.refund.amount)} · ${action.refund.order.orderNumber}` : ""
        }
        confirmLabel="Mark failed"
        variant="reject"
        reasonLabel="Failure reason"
        reasonPlaceholder="Gateway error, closed bank account…"
        onSubmit={async (reason) => {
          if (!action) return;
          try {
            const res = await refundsAdminService.markFailed(action.refund.id, { reason });
            toast.success(res.message || "Refund marked failed.");
            replaceRow(res.data);
          } catch (err) {
            fail(err);
          }
        }}
      />
    </div>
  );
}

function MarkProcessedDialog({
  refund,
  onClose,
  onDone,
  onError,
}: {
  refund: RefundFull;
  onClose: () => void;
  onDone: (row: RefundFull) => void;
  onError: (err: unknown) => never;
}) {
  const [gatewayRefundId, setGatewayRefundId] = React.useState("");
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Mark refund processed"
      description={`${formatMoney(refund.amount)} · ${refund.order.orderNumber}`}
      submitLabel="Mark processed"
      tone="approve"
      onSubmit={async () => {
        try {
          const res = await refundsAdminService.markProcessed(refund.id, {
            gatewayRefundId: gatewayRefundId || undefined,
            note: note || undefined,
          });
          toast.success(res.message || "Refund marked processed.");
          onDone(res.data);
        } catch (err) {
          onError(err);
        }
      }}
    >
      <FormField
        label="Gateway / bank reference"
        name="gatewayRefundId"
        hint="Refund ID from the payment gateway, or the bank UTR."
      >
        <Input
          id="gatewayRefundId"
          value={gatewayRefundId}
          maxLength={120}
          onChange={(e) => setGatewayRefundId(e.target.value)}
        />
      </FormField>
      <FormField label="Note" name="note">
        <Textarea
          id="note"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}
