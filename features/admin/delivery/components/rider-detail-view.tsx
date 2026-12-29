"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Banknote, MapPin, Pencil, Power } from "lucide-react";
import {
  BackLink,
  DetailGrid,
  DetailSkeleton,
  InvalidIdCard,
  SectionCard,
} from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUser } from "@/context/UserContext";
import { ridersAdminService, tripsAdminService } from "@/features/admin/delivery/api.service";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { clientValidationError } from "@/lib/admin-api";
import { formatDateTime, formatMoney, isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { Rider, RiderCash } from "@/types/delivery";
import { PromiseText, TripStatusBadge, VEHICLE_LABEL, stamped } from "./delivery-shared";
import { RiderFormDialog } from "./rider-form-dialog";
import { RiderState } from "./riders-list-view";

const BACK = { href: "/admin/riders", label: "Back to Riders" };

function DepositDialog({
  rider,
  balance,
  onClose,
  onSaved,
}: {
  rider: Rider;
  balance: number;
  onClose: () => void;
  onSaved: (cash: RiderCash) => void;
}) {
  const [amount, setAmount] = React.useState(String(balance));
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Record cash handed in"
      description={`${rider.name} holds ${formatMoney(balance)}`}
      submitLabel="Record deposit"
      size="sm"
      notice="Count the cash first. A deposit cannot be changed afterwards."
      onSubmit={async () => {
        const value = Number(amount);
        if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || value <= 0)
          throw clientValidationError({ amount: "Enter the amount in rupees." });
        if (value > balance)
          throw clientValidationError({
            amount: `The rider holds ${formatMoney(balance)}. Enter that or less.`,
          });
        const res = await ridersAdminService.deposit(rider.id, { amount: value, note });
        toast.success(res.message);
        onSaved(res.data);
      }}
    >
      <FormField label="Amount (₹)" name="amount" required>
        <Input
          id="amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="tabular-nums"
        />
      </FormField>
      <FormField label="Note" name="note" hint="For example who received it, or a slip number.">
        <Input
          id="note"
          value={note}
          maxLength={500}
          autoComplete="off"
          onChange={(e) => setNote(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}

export function RiderDetailView({ riderId }: { riderId: string }) {
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.DELIVERY_MANAGE);
  const validId = isValidUuid(riderId);
  const query = useAdminQuery(validId && canManage ? `rider:${riderId}` : null, () =>
    Promise.all([
      ridersAdminService.get(riderId).then((r) => r.data),
      ridersAdminService.cash(riderId).then((r) => r.data),
      tripsAdminService.list({ riderId, open: true, limit: 20 }).then((r) => r.items),
    ]).then(([rider, cash, trips]) => stamped({ rider, cash, trips }))
  );
  const [dialog, setDialog] = React.useState<"edit" | "deposit" | "status" | null>(null);

  if (!validId) {
    return <InvalidIdCard backHref={BACK.href} backLabel={BACK.label} what="Rider" />;
  }
  if (user && !canManage) {
    return <PermissionRequiredCard permission="delivery.manage" description="to manage riders." />;
  }
  if (!query.data && !query.error) return <DetailSkeleton />;
  if (!query.data) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink {...BACK} />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const { loadedAt } = query.data;
  const { rider, cash, trips } = query.data.data;
  const active = rider.status === "ACTIVE";

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink {...BACK} />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight break-words">
              {rider.name}
            </h1>
            <RiderState rider={rider} now={loadedAt} />
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialog("edit")}
              className="h-9 rounded-lg gap-1.5 text-[13px]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Change
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialog("status")}
              className={
                active
                  ? "h-9 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5 text-[13px]"
                  : "h-9 rounded-lg gap-1.5 text-[13px]"
              }
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              {active ? "Turn off" : "Turn on"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Profile">
          <DetailGrid
            items={[
              { label: "Mobile number", value: rider.phone },
              { label: "Vehicle", value: VEHICLE_LABEL[rider.vehicle] },
              { label: "Vehicle number", value: rider.vehicleNumber, mono: true },
              { label: "Last login", value: formatDateTime(rider.lastLoginAt) },
              { label: "Added", value: formatDateTime(rider.createdAt) },
              {
                label: "Last location",
                value: rider.location && (
                  <a
                    href={`https://www.google.com/maps?q=${rider.location.latitude},${rider.location.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Open in Maps
                  </a>
                ),
              },
              rider.note && { label: "Note", value: rider.note, wide: true },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Cash"
          description="What the rider took from customers and has not handed in yet."
          actions={
            <Button
              type="button"
              size="sm"
              disabled={cash.balance <= 0}
              onClick={() => setDialog("deposit")}
              className="h-9 rounded-lg gap-1.5 text-[13px]"
            >
              <Banknote className="h-4 w-4" aria-hidden="true" />
              Record deposit
            </Button>
          }
          contentClassName="space-y-4"
        >
          <div>
            <p className="text-2xl font-semibold tabular-nums">{formatMoney(cash.balance)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              Collected {formatMoney(cash.collected)} · Handed in {formatMoney(cash.deposited)}
            </p>
          </div>
          {cash.entries.length === 0 ? (
            <p className="text-xs text-muted-foreground">No cash collected yet.</p>
          ) : (
            <ul className="max-h-72 divide-y divide-border overflow-y-auto border-t border-border">
              {cash.entries.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-foreground">
                      {e.type === "COLLECTED" ? "Collected" : "Handed in"}
                      {e.tripNumber && (
                        <span className="font-mono font-normal text-muted-foreground">
                          {" "}
                          · {e.tripNumber}
                        </span>
                      )}
                    </p>
                    <p className="text-muted-foreground tabular-nums">
                      {formatDateTime(e.createdAt)}
                    </p>
                    {e.note && <p className="text-muted-foreground wrap-anywhere">{e.note}</p>}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {e.type === "COLLECTED" ? "+" : "−"}
                    {formatMoney(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title={`Open deliveries (${rider.openTrips})`}
        actions={
          <Button asChild size="sm" variant="outline" className="rounded-lg">
            <Link href={`/admin/deliveries?show=CLOSED&riderId=${rider.id}`}>Finished ones</Link>
          </Button>
        }
        contentClassName="px-0"
      >
        {trips.length === 0 ? (
          <p className="px-5 text-xs text-muted-foreground">Nothing to deliver right now.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Delivery</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Promised by</TableHead>
                <TableHead className="text-right pr-5">Cash to collect</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {trips.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="pl-5">
                    <Link
                      href={`/admin/deliveries/${t.id}`}
                      className="font-mono text-sm font-medium text-primary hover:underline"
                    >
                      {t.tripNumber}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">{t.orderNumber}</div>
                  </TableCell>
                  <TableCell>
                    <TripStatusBadge trip={t} />
                  </TableCell>
                  <TableCell>
                    <PromiseText trip={t} now={loadedAt} />
                  </TableCell>
                  <TableCell className="text-right pr-5 tabular-nums font-semibold">
                    {t.cashToCollect ? formatMoney(t.cashToCollect) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>

      {dialog === "edit" && (
        <RiderFormDialog rider={rider} onClose={() => setDialog(null)} onSaved={query.reload} />
      )}
      {dialog === "deposit" && (
        <DepositDialog
          rider={rider}
          balance={cash.balance}
          onClose={() => setDialog(null)}
          onSaved={query.reload}
        />
      )}
      {dialog === "status" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title={active ? "Turn this rider off?" : "Turn this rider on?"}
          description={rider.name}
          submitLabel={active ? "Turn off" : "Turn on"}
          tone={active ? "danger" : "approve"}
          size="sm"
          onSubmit={async () => {
            const res = await ridersAdminService.setStatus(
              rider.id,
              active ? "INACTIVE" : "ACTIVE"
            );
            toast.success(res.message);
            query.reload();
          }}
        >
          <p className="text-sm text-muted-foreground">
            {active
              ? "They are logged out of the rider app and get no more deliveries. Cash they still hold stays on record."
              : "They can log in to the rider app again and go on duty."}
          </p>
        </FormDialog>
      )}
    </div>
  );
}
