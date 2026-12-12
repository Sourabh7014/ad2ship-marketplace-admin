"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Ban, MapPin, ShieldCheck } from "lucide-react";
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
  humanizeEnum,
  isValidUuid,
} from "@/lib/admin-format";
import { customersAdminService } from "@/features/admin/customers/api.service";

export function CustomerDetailView({ customerId }: { customerId: string }) {
  const { user } = useUser();
  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.CUSTOMER_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.CUSTOMER_MANAGE);
  const canOpenOrders = hasAdminPermission(user, ADMIN_PERMISSIONS.ORDER_MANAGE);
  const validId = isValidUuid(customerId);

  const query = useAdminQuery(validId && canRead ? `customer:${customerId}` : null, () =>
    customersAdminService.get(customerId).then((r) => r.data)
  );
  const customer = query.data;
  const [dialog, setDialog] = React.useState<"block" | "unblock" | null>(null);

  const fail = (err: unknown): never => {
    const parsed = parseAdminApiError(err);
    if (parsed.code === "CUSTOMER_ALREADY_BLOCKED" || parsed.code === "CUSTOMER_NOT_BLOCKED") {
      query.reload();
    }
    throw parsed;
  };

  if (!validId) {
    return <InvalidIdCard backHref="/admin/customers" backLabel="Back to Customers" what="Customer" />;
  }
  if (user && !canRead) {
    return <PermissionRequiredCard permission="customer.read" description="to view customers." />;
  }
  if (query.loading && !customer) return <DetailSkeleton />;
  if (!customer) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink href="/admin/customers" label="Back to Customers" />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const blocked = customer.status === "BLOCKED";
  const name = customer.name || "Unnamed customer";

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/customers" label="Back to Customers" />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{name}</h1>
                <StatusBadge label={customer.statusLabel} tone={getStatusTone(customer.status)} />
                {customer.deletedAt && (
                  <StatusBadge label={`Deleted ${formatDate(customer.deletedAt)}`} tone="danger" />
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span>{customer.orderCount} orders</span>
                <span>{customer.returnCount} returns</span>
                <span>{customer.activeSessions} active sessions</span>
                <span>Joined {formatDate(customer.createdAt)}</span>
              </div>
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2 shrink-0">
                {blocked ? (
                  <Button
                    type="button"
                    onClick={() => setDialog("unblock")}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg gap-1.5"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Unblock
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialog("block")}
                    className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30 rounded-lg gap-1.5"
                  >
                    <Ban className="h-4 w-4" aria-hidden="true" />
                    Block customer
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Profile" className="lg:col-span-2">
          <DetailGrid
            items={[
              {
                label: "Phone",
                value: customer.phone
                  ? `${customer.phone}${customer.phoneVerifiedAt ? " · verified" : " · not verified"}`
                  : null,
              },
              {
                label: "Email",
                value: customer.email
                  ? `${customer.email}${customer.emailVerifiedAt ? " · verified" : " · not verified"}`
                  : null,
              },
              { label: "Alternate phone", value: customer.alternatePhone },
              { label: "Gender", value: customer.gender ? humanizeEnum(customer.gender) : null },
              { label: "Date of birth", value: customer.dateOfBirth ? formatDate(customer.dateOfBirth) : null },
              { label: "Last login", value: formatDateTime(customer.lastLoginAt) },
            ]}
          />
        </SectionCard>

        <SectionCard title={`Addresses (${customer.addresses.length})`}>
          {customer.addresses.length === 0 ? (
            <p className="text-xs text-muted-foreground">No saved addresses.</p>
          ) : (
            <ul className="space-y-3">
              {customer.addresses.map((a) => (
                <li key={a.id} className="text-xs space-y-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-sm">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    {a.label ? humanizeEnum(a.label) : "Address"}
                    {a.isDefault && (
                      <span className="text-[10px] rounded-full bg-primary/10 text-primary px-1.5 py-0.5">
                        Default
                      </span>
                    )}
                  </div>
                  <div>
                    {a.name} · <span className="tabular-nums">{a.phone}</span>
                  </div>
                  <div className="text-muted-foreground">
                    {[a.addressLine1, a.addressLine2, a.landmark && `Near ${a.landmark}`]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                  <div className="text-muted-foreground">
                    {a.city}, {a.state} – {a.pincode}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Recent orders"
        description="The last 10 orders."
        actions={
          canOpenOrders && customer.orderCount > 0 ? (
            <Button asChild size="sm" variant="outline" className="rounded-lg">
              <Link href={`/admin/orders?userId=${customer.id}`}>All orders</Link>
            </Button>
          ) : undefined
        }
        contentClassName="px-0"
      >
        {customer.recentOrders.length === 0 ? (
          <p className="px-5 text-xs text-muted-foreground">No orders yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Order</TableHead>
                  <TableHead>Placed</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right pr-5">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customer.recentOrders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="pl-5 font-mono text-sm">
                      {canOpenOrders ? (
                        <Link href={`/admin/orders/${o.id}`} className="text-primary hover:underline">
                          {o.orderNumber}
                        </Link>
                      ) : (
                        o.orderNumber
                      )}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{formatDateTime(o.createdAt)}</TableCell>
                    <TableCell className="text-xs">
                      {humanizeEnum(o.paymentMethod)} · {humanizeEnum(o.paymentStatus)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={o.statusLabel} tone={getStatusTone(o.status)} />
                    </TableCell>
                    <TableCell className="text-right pr-5 tabular-nums font-semibold">
                      {formatMoney(o.grandTotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      <HistoryCard logs={customer.history} />

      <ReasonDecisionDialog
        open={dialog === "block"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Block customer"
        description={name}
        confirmLabel="Block customer"
        variant="reject"
        reasonLabel="Reason"
        reasonPlaceholder="Fraud, abuse, repeated return misuse…"
        notice="The customer is logged out at once and cannot log in until unblocked."
        onSubmit={async (reason) => {
          try {
            const res = await customersAdminService.block(customer.id, { reason });
            toast.success(res.message || "Customer blocked.");
            query.setData(() => res.data);
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "unblock"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Unblock customer"
        description={name}
        confirmLabel="Unblock"
        variant="approve"
        reasonLabel="Note"
        reasonRequired={false}
        onSubmit={async (reason) => {
          try {
            const res = await customersAdminService.unblock(customer.id, {
              reason: reason || undefined,
            });
            toast.success(res.message || "Customer unblocked.");
            query.setData(() => res.data);
          } catch (err) {
            fail(err);
          }
        }}
      />
    </div>
  );
}
