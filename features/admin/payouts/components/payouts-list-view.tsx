"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Wallet } from "lucide-react";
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
import { AdminPageHeader } from "@/components/admin/page-header";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { ListEmpty, ListSkeleton, RefreshButton, TotalCount } from "@/components/admin/list-kit";
import { SellerPicker, type PickerOption } from "@/components/admin/pickers";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { formatDate, formatDateTime, formatMoney, getStatusTone } from "@/lib/admin-format";
import { payoutsAdminService } from "@/features/admin/payouts/api.service";
import { Reconciliation } from "./reconciliation";
import { LedgerMode } from "./ledger-mode";
import { CreatePayoutDialog } from "./payout-dialogs";
import type { PayoutStatus } from "@/types/admin";

type Tab = "ALL" | PayoutStatus;
const TABS: { value: Tab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "PROCESSING", label: "Processing" },
  { value: "ON_HOLD", label: "On hold" },
  { value: "PAID", label: "Paid" },
  { value: "FAILED", label: "Failed" },
];

export function PayoutsListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canRelease = hasAdminPermission(user, ADMIN_PERMISSIONS.PAYOUT_RELEASE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  const [tab, setTab] = React.useState<Tab>(() => {
    const v = (searchParams?.get("status") || "").toUpperCase();
    return TABS.some((t) => t.value === v) ? (v as Tab) : "ALL";
  });
  const [seller, setSeller] = React.useState<PickerOption | null>(null);
  const [linkSellerId, setLinkSellerId] = React.useState(searchParams?.get("sellerId") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [creating, setCreating] = React.useState(false);
  const sellerId = seller?.id || linkSellerId;

  useUrlQuerySync("/admin/payouts", {
    status: tab === "ALL" ? null : tab,
    sellerId,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(canRelease ? [tab, sellerId, page, limit].join("|") : null, () =>
    payoutsAdminService.list({
      status: tab === "ALL" ? undefined : tab,
      sellerId: sellerId || undefined,
      page,
      limit,
    })
  );

  if (user && !canRelease) {
    return (
      <PermissionRequiredCard permission="payout.release" description="to view and release payouts." />
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Finance"
        title="Seller Payouts"
        description="Payouts move Pending → Processing → Paid. A failed payout returns the money to the seller's ledger."
        actions={
          <>
            {process.env.NODE_ENV === "development" && (
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/payouts/settlements">Settlement demo</Link>
              </Button>
            )}
            <RefreshButton loading={list.loading} onClick={list.reload} />
            <Button type="button" size="sm" onClick={() => setCreating(true)} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create payout
            </Button>
          </>
        }
      />

      {canRelease && <><LedgerMode /><Reconciliation /></>}

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5 space-y-3">
          <FilterTabGroup
            options={TABS}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            ariaLabel="Filter payouts by status"
          />
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {canPickSeller && (
              <SellerPicker
                value={seller}
                onChange={(next) => {
                  setSeller(next);
                  setLinkSellerId("");
                  setPage(1);
                }}
                placeholder={!seller && linkSellerId ? "Seller from link" : "Any seller"}
                className="w-full sm:w-[280px]"
              />
            )}
            <div className="sm:ml-auto">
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
          <ListEmpty icon={Wallet} title="No payouts" description="No payouts match this filter." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Seller</TableHead>
                <TableHead>Bank account</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((p) => (
                <TableRow
                  key={p.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/admin/payouts/${p.id}`)}
                >
                  <TableCell className="min-w-[160px] max-w-[240px] whitespace-normal">
                    <div className="font-semibold text-foreground break-words">{p.seller.displayName}</div>
                    <div className="text-xs text-muted-foreground break-words">{p.seller.legalName}</div>
                  </TableCell>
                  <TableCell className="text-xs whitespace-normal min-w-[160px]">
                    {p.bankAccount ? (
                      <>
                        <div className="font-medium text-foreground">{p.bankAccount.bankName}</div>
                        <div className="font-mono text-muted-foreground tabular-nums">
                          ••••{p.bankAccount.accountNumberLast4} · {p.bankAccount.ifscCode}
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                    {formatMoney(p.amount)}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    <StatusBadge label={p.statusLabel} tone={getStatusTone(p.status)} />
                    {p.utrNumber && (
                      <div className="font-mono text-muted-foreground mt-1">UTR {p.utrNumber}</div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {p.periodFrom || p.periodTo
                      ? `${formatDate(p.periodFrom)} – ${formatDate(p.periodTo)}`
                      : "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {formatDateTime(p.createdAt)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button asChild size="sm" variant="outline" className="h-8 rounded-lg gap-1 text-xs font-medium">
                      <Link href={`/admin/payouts/${p.id}`}>
                        Open
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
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
          itemLabel="payouts"
        />
      )}

      {creating && (
        <CreatePayoutDialog
          canPickSeller={canPickSeller}
          onClose={() => setCreating(false)}
          onCreated={(p) => router.push(`/admin/payouts/${p.id}`)}
        />
      )}
    </div>
  );
}
