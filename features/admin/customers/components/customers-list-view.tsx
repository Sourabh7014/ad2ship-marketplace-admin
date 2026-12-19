"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, ChevronRight, Users } from "lucide-react";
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
import {
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import useDebounce from "@/hooks/use-debounce";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { formatDate, formatDateTime, getStatusTone } from "@/lib/admin-format";
import { customersAdminService } from "@/features/admin/customers/api.service";
import type { CustomerStatus } from "@/types/admin";

type Tab = "ALL" | CustomerStatus;
const TABS: { value: Tab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING", label: "Pending" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "BLOCKED", label: "Blocked" },
];

function Verified({ at }: { at: string | null }) {
  if (!at) return null;
  return (
    <BadgeCheck
      className="inline h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 ml-1 -mt-0.5"
      aria-label="Verified"
    />
  );
}

export function CustomersListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.CUSTOMER_READ);

  const [tab, setTab] = React.useState<Tab>(() => {
    const v = (searchParams?.get("status") || "").toUpperCase();
    return TABS.some((t) => t.value === v) ? (v as Tab) : "ALL";
  });
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const q = useDebounce(search.trim(), 350);

  useUrlQuerySync("/admin/customers", {
    status: tab === "ALL" ? null : tab,
    q,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(canRead ? [tab, q, page, limit].join("|") : null, () =>
    customersAdminService.list({
      status: tab === "ALL" ? undefined : tab,
      q: q || undefined,
      page,
      limit,
    })
  );

  if (user && !canRead) {
    return <PermissionRequiredCard permission="customer.read" description="to view customers." />;
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Customers"
        title="Customers"
        description="Shoppers on the storefront. Open a customer to see their addresses, recent orders and history, or to block them."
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
            ariaLabel="Filter customers by status"
          />
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search phone, email or name…"
            />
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
          <ListEmpty
            icon={Users}
            title="No customers found"
            description={q || tab !== "ALL" ? "No customers match these filters." : "No customers yet."}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Returns</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/admin/customers/${c.id}`)}
                >
                  <TableCell className="min-w-[160px] max-w-[240px] whitespace-normal">
                    <div className="font-semibold text-foreground break-words">{c.name || "Unnamed customer"}</div>
                    <div className="text-xs text-muted-foreground tabular-nums">Joined {formatDate(c.createdAt)}</div>
                  </TableCell>
                  <TableCell className="min-w-[180px] max-w-[240px] whitespace-normal text-xs">
                    <div className="tabular-nums text-foreground">
                      {c.phone || "—"}
                      <Verified at={c.phoneVerifiedAt} />
                    </div>
                    <div className="text-muted-foreground wrap-anywhere">
                      {c.email || "—"}
                      <Verified at={c.emailVerifiedAt} />
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <StatusBadge label={c.statusLabel} tone={getStatusTone(c.status)} />
                    {c.deletedAt && <div className="text-xs text-[var(--admin-danger-fg)] mt-1">Account deleted</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{c.orderCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.returnCount}</TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {formatDateTime(c.lastLoginAt)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button asChild size="sm" variant="outline" className="h-8 rounded-lg gap-1 text-xs font-medium">
                      <Link href={`/admin/customers/${c.id}`}>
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
          itemLabel="customers"
        />
      )}
    </div>
  );
}
