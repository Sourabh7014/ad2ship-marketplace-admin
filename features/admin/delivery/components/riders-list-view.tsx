"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bike, ChevronRight, Plus } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import {
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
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
import { ridersAdminService } from "@/features/admin/delivery/api.service";
import { useAdminQuery, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { formatMoney } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { Rider } from "@/types/delivery";
import { VEHICLE_LABEL, formatSpan, stamped } from "./delivery-shared";
import { RiderFormDialog } from "./rider-form-dialog";

type Tab = "ON_DUTY" | "ACTIVE" | "INACTIVE" | "ALL";
const TABS: { value: Tab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ON_DUTY", label: "On duty" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Turned off" },
];
const FILTER: Record<Tab, Parameters<typeof ridersAdminService.list>[0]> = {
  ALL: {},
  ON_DUTY: { status: "ACTIVE", isOnline: true },
  ACTIVE: { status: "ACTIVE" },
  INACTIVE: { status: "INACTIVE" },
};

/** Turned off, on duty or off duty; with how old the location is, since an old one gets no orders. */
export function RiderState({ rider, now }: { rider: Rider; now: number }) {
  if (rider.status === "INACTIVE") return <StatusBadge label="Turned off" tone="neutral" />;
  return (
    <div className="space-y-1">
      <StatusBadge
        label={rider.isOnline ? "On duty" : "Off duty"}
        tone={rider.isOnline ? "success" : "warning"}
      />
      {rider.isOnline && (
        <p className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
          {rider.location
            ? `Location ${formatSpan(now - new Date(rider.location.recordedAt).getTime())} ago`
            : "No location yet"}
        </p>
      )}
    </div>
  );
}

export function RidersListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.DELIVERY_MANAGE);

  const [tab, setTab] = React.useState<Tab>(() => {
    const v = (searchParams?.get("show") || "").toUpperCase();
    return TABS.some((t) => t.value === v) ? (v as Tab) : "ALL";
  });
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const q = useDebounce(search.trim(), 350);
  const [adding, setAdding] = React.useState(false);

  useUrlQuerySync("/admin/riders", {
    show: tab === "ALL" ? null : tab,
    q,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const query = useAdminQuery(canManage ? ["riders", tab, q, page, limit].join("|") : null, () =>
    ridersAdminService.list({ ...FILTER[tab], q: q || undefined, page, limit }).then(stamped)
  );

  if (user && !canManage) {
    return <PermissionRequiredCard permission="delivery.manage" description="to manage riders." />;
  }

  const list = query.data?.data;
  // Also before the signed-in admin is known, so the server draws the same thing.
  const firstLoad = !list && !query.error;
  const riders = list?.items ?? [];
  const now = query.data?.loadedAt ?? 0;
  const filtered = Boolean(q) || tab !== "ALL";

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Delivery"
        title="Riders"
        description="Who delivers Quick Drop orders, and the cash they carry. A rider logs in to the rider app with an OTP sent to their number."
        actions={
          <>
            <RefreshButton loading={query.loading && !firstLoad} onClick={query.reload} />
            <Button
              type="button"
              size="sm"
              onClick={() => setAdding(true)}
              className="h-9 gap-1.5 rounded-lg text-[13px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add rider
            </Button>
          </>
        }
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
            ariaLabel="Filter riders"
          />
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search name or phone…"
            />
            <div className="sm:ml-auto">
              <TotalCount total={list?.meta.total_items ?? 0} label="Total matching" />
            </div>
          </div>
        </CardContent>
      </Card>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border bg-card py-0 overflow-hidden">
        {firstLoad ? (
          <ListSkeleton />
        ) : riders.length === 0 ? (
          <ListEmpty
            icon={Bike}
            title={filtered ? "No riders match" : "No riders yet"}
            description={
              filtered
                ? "Try another filter or search."
                : "Add your first rider to give them deliveries."
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rider</TableHead>
                <TableHead>Vehicle</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Open deliveries</TableHead>
                <TableHead className="text-right">Cash in hand</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {riders.map((r) => (
                <TableRow
                  key={r.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/admin/riders/${r.id}`)}
                >
                  <TableCell className="min-w-[160px] max-w-[260px] whitespace-normal">
                    <div className="font-semibold text-foreground break-words">{r.name}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">{r.phone}</div>
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    <div>{VEHICLE_LABEL[r.vehicle]}</div>
                    {r.vehicleNumber && (
                      <div className="font-mono text-muted-foreground">{r.vehicleNumber}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <RiderState rider={r} now={now} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.openTrips}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">
                    {formatMoney(r.cashBalance)}
                  </TableCell>
                  <TableCell
                    className="text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg gap-1 text-xs font-medium"
                    >
                      <Link href={`/admin/riders/${r.id}`} aria-label={`Open ${r.name}`}>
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

      {list && list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="riders"
        />
      )}

      {adding && (
        <RiderFormDialog
          onClose={() => setAdding(false)}
          onSaved={(rider) => router.push(`/admin/riders/${rider.id}`)}
        />
      )}
    </div>
  );
}
