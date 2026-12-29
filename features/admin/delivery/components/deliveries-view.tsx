"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, PackageOpen, Route } from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { SwitchField } from "@/components/admin/form-dialog";
import {
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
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
import { useUser } from "@/context/UserContext";
import { ridersAdminService, tripsAdminService } from "@/features/admin/delivery/api.service";
import {
  useAdminList,
  useAdminQuery,
  usePageState,
  useUrlQuerySync,
} from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { formatDateTime, formatMoney, getStatusTone, isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { Trip, WaitingPackage } from "@/types/delivery";
import { PromiseText, RiderPicker, TripStatusBadge, stamped, useAutoReload } from "./delivery-shared";
import { AssignRiderDialog, PlanDialog } from "./trip-dialogs";

type Tab = "OPEN" | "UNASSIGNED" | "WAITING" | "CLOSED";
const REFRESH_SECONDS = 20;

const dropOf = (trip: Trip) => trip.stops.find((s) => s.type === "DROP")?.place;
const storesOf = (trip: Trip) =>
  trip.stops
    .filter((s) => s.type === "PICKUP" && s.status !== "CANCELLED")
    .map((s) => s.place?.name)
    .filter(Boolean)
    .join(", ");

function TripsTable({
  trips,
  now,
  onAssign,
}: {
  trips: Trip[];
  now: number;
  onAssign: (trip: Trip) => void;
}) {
  const router = useRouter();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Delivery</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>From and to</TableHead>
          <TableHead>Rider</TableHead>
          <TableHead>Promised by</TableHead>
          <TableHead className="text-right">Cash</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {trips.map((t) => (
          <TableRow
            key={t.id}
            className="cursor-pointer"
            onClick={() => router.push(`/admin/deliveries/${t.id}`)}
          >
            <TableCell className="whitespace-nowrap font-mono text-xs">
              <div className="text-sm font-medium text-foreground">{t.tripNumber}</div>
              <div className="text-muted-foreground">{t.orderNumber}</div>
            </TableCell>
            <TableCell>
              <TripStatusBadge trip={t} />
            </TableCell>
            <TableCell className="min-w-[180px] max-w-[280px] whitespace-normal text-xs">
              <div className="text-foreground wrap-anywhere">{storesOf(t) || "—"}</div>
              <div className="text-muted-foreground wrap-anywhere">
                to {dropOf(t)?.name ?? "—"}
              </div>
            </TableCell>
            <TableCell className="text-xs whitespace-nowrap">
              {t.rider ? (
                <>
                  <div className="text-foreground">{t.rider.name}</div>
                  <div className="text-muted-foreground tabular-nums">{t.rider.phone}</div>
                </>
              ) : (
                <span className="text-muted-foreground">No rider</span>
              )}
            </TableCell>
            <TableCell>
              <PromiseText trip={t} now={now} />
            </TableCell>
            <TableCell className="text-right tabular-nums font-semibold">
              {t.cashToCollect || t.codCollected
                ? formatMoney(t.codCollected ?? t.cashToCollect)
                : "—"}
            </TableCell>
            <TableCell
              className="text-right whitespace-nowrap"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-end gap-2">
                {t.status === "UNASSIGNED" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onAssign(t)}
                    className="h-8 rounded-lg text-xs"
                  >
                    Give to rider
                  </Button>
                )}
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-lg gap-1 text-xs font-medium"
                >
                  <Link href={`/admin/deliveries/${t.id}`} aria-label={`Open ${t.tripNumber}`}>
                    Open
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** One row per order: its packages are planned together. */
function WaitingTable({
  packages,
  onPlan,
}: {
  packages: WaitingPackage[];
  onPlan: (packages: WaitingPackage[]) => void;
}) {
  const orders = new Map<string, WaitingPackage[]>();
  for (const p of packages) orders.set(p.orderId, [...(orders.get(p.orderId) ?? []), p]);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Packages</TableHead>
          <TableHead>Pincode</TableHead>
          <TableHead>Promised by</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...orders.values()].map((group) => (
          <TableRow key={group[0].orderId}>
            <TableCell className="align-top whitespace-nowrap font-mono text-sm font-medium">
              {group[0].orderNumber}
            </TableCell>
            <TableCell className="min-w-[240px] whitespace-normal">
              <ul className="space-y-2">
                {group.map((p) => (
                  <li key={p.id} className="text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground wrap-anywhere">
                        {p.sellerName}
                      </span>
                      <StatusBadge label={p.statusLabel} tone={getStatusTone(p.status)} />
                      {p.deliveryType === "STANDARD" && (
                        <span className="text-muted-foreground">Standard</span>
                      )}
                    </div>
                    <div className="text-muted-foreground wrap-anywhere">
                      <span className="font-mono">{p.fulfillmentNumber}</span> · {p.warehouseName}
                    </div>
                  </li>
                ))}
              </ul>
            </TableCell>
            <TableCell className="align-top tabular-nums">{group[0].pincode}</TableCell>
            <TableCell className="align-top text-xs tabular-nums whitespace-nowrap">
              {formatDateTime(group[0].promisedBy)}
            </TableCell>
            <TableCell className="align-top text-right">
              <Button
                type="button"
                size="sm"
                onClick={() => onPlan(group)}
                className="h-8 rounded-lg text-xs"
              >
                Plan delivery
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const EMPTY: Record<Tab, { title: string; description: string }> = {
  OPEN: { title: "No open deliveries", description: "Everything is delivered." },
  UNASSIGNED: { title: "Every delivery has a rider", description: "Nothing to give out." },
  WAITING: {
    title: "Nothing waits for a plan",
    description: "Quick Drop orders show here until they are given a delivery.",
  },
  CLOSED: { title: "No finished deliveries", description: "They show here once they are closed." },
};

export function DeliveriesView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.DELIVERY_MANAGE);

  const [tab, setTab] = React.useState<Tab>(() => {
    const v = (searchParams?.get("show") || "").toUpperCase();
    return v in EMPTY ? (v as Tab) : "OPEN";
  });
  const [riderId, setRiderId] = React.useState(() => {
    const v = searchParams?.get("riderId") || "";
    return isValidUuid(v) ? v : "";
  });
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const [standard, setStandard] = React.useState(searchParams?.get("standard") === "1");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const q = useDebounce(search.trim(), 350);
  const waiting = tab === "WAITING";

  const [assigning, setAssigning] = React.useState<Trip | null>(null);
  const [planning, setPlanning] = React.useState<WaitingPackage[] | null>(null);

  useUrlQuerySync("/admin/deliveries", {
    show: tab === "OPEN" ? null : tab,
    riderId: waiting ? null : riderId,
    q: waiting ? null : q,
    standard: waiting && standard ? 1 : null,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const trips = useAdminQuery(
    canManage && !waiting ? ["trips", tab, riderId, q, page, limit].join("|") : null,
    () =>
      tripsAdminService
        .list({
          ...(tab === "UNASSIGNED" ? { status: "UNASSIGNED" } : { open: tab === "OPEN" }),
          riderId: riderId || undefined,
          q: q || undefined,
          page,
          limit,
        })
        .then(stamped)
  );
  const packages = useAdminList(
    canManage && waiting ? ["waiting", standard, page, limit].join("|") : null,
    () => tripsAdminService.waiting({ standard: standard || undefined, page, limit })
  );
  /** What somebody has to act on, whichever tab is open. */
  const counts = useAdminQuery(canManage ? "trips:counts" : null, () =>
    Promise.all([
      tripsAdminService.list({ status: "UNASSIGNED", limit: 1 }),
      tripsAdminService.waiting({ limit: 1 }),
    ]).then(([a, b]) => ({ UNASSIGNED: a.meta.total_items, WAITING: b.meta.total_items }))
  );
  const riderName = useAdminQuery(canManage && riderId ? `rider-name:${riderId}` : null, () =>
    ridersAdminService.get(riderId).then((r) => r.data.name)
  );

  const { reload: reloadTrips } = trips;
  const { reload: reloadPackages } = packages;
  const { reload: reloadCounts } = counts;
  const reload = React.useCallback(() => {
    reloadTrips();
    reloadPackages();
    reloadCounts();
  }, [reloadTrips, reloadPackages, reloadCounts]);
  useAutoReload(reload, REFRESH_SECONDS);

  if (user && !canManage) {
    return (
      <PermissionRequiredCard permission="delivery.manage" description="to manage deliveries." />
    );
  }

  const list = waiting ? packages.data : trips.data?.data;
  const query = waiting ? packages : trips;
  // Also before the signed-in admin is known, so the server draws the same thing.
  const firstLoad = !list && !query.error;
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "OPEN", label: "Open" },
    { value: "UNASSIGNED", label: "Needs a rider", count: counts.data?.UNASSIGNED || undefined },
    { value: "WAITING", label: "Needs a plan", count: counts.data?.WAITING || undefined },
    { value: "CLOSED", label: "Finished" },
  ];
  const filtered = !waiting && Boolean(q || riderId);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Delivery"
        title="Deliveries"
        description={`What riders are delivering now. The list refreshes every ${REFRESH_SECONDS} seconds.`}
        actions={<RefreshButton loading={query.loading && !firstLoad} onClick={reload} />}
      />

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5 space-y-3">
          <FilterTabGroup
            options={tabs}
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            ariaLabel="Filter deliveries"
          />
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {waiting ? (
              <div className="w-full max-w-md">
                <SwitchField
                  label="Standard packages too"
                  description="To send a standard order with your own rider."
                  checked={standard}
                  onCheckedChange={(v) => {
                    setStandard(v);
                    setPage(1);
                  }}
                />
              </div>
            ) : (
              <>
                <SearchInput
                  value={search}
                  onChange={(v) => {
                    setSearch(v);
                    setPage(1);
                  }}
                  placeholder="Search delivery, order or package number…"
                />
                <RiderPicker
                  value={riderId ? { id: riderId, label: riderName.data ?? "Loading…" } : null}
                  onChange={(next) => {
                    setRiderId(next?.id ?? "");
                    setPage(1);
                  }}
                  placeholder="All riders"
                  className="w-full sm:w-[220px]"
                />
              </>
            )}
            <div className="sm:ml-auto">
              <TotalCount
                total={list?.meta.total_items ?? 0}
                label={waiting ? "Packages" : "Total matching"}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {query.error && <ErrorBanner error={query.error} onRetry={reload} />}

      <Card className="border-border bg-card py-0 overflow-hidden">
        {firstLoad ? (
          <ListSkeleton />
        ) : !list?.items.length ? (
          <ListEmpty
            icon={waiting ? PackageOpen : Route}
            title={filtered ? "No deliveries match" : EMPTY[tab].title}
            description={filtered ? "Try another search or rider." : EMPTY[tab].description}
          />
        ) : waiting ? (
          <WaitingTable packages={packages.items} onPlan={setPlanning} />
        ) : (
          <TripsTable
            trips={trips.data?.data.items ?? []}
            now={trips.data?.loadedAt ?? 0}
            onAssign={setAssigning}
          />
        )}
      </Card>

      {list && list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel={waiting ? "packages" : "deliveries"}
        />
      )}

      {assigning && (
        <AssignRiderDialog
          trip={assigning}
          onClose={() => setAssigning(null)}
          onSaved={reload}
        />
      )}
      {planning && (
        <PlanDialog packages={planning} onClose={() => setPlanning(null)} onSaved={reload} />
      )}
    </div>
  );
}
