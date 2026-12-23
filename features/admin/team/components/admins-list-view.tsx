"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Plus, UserCog } from "lucide-react";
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
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import {
  FilterSelect,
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
import { formatDateTime, getStatusTone } from "@/lib/admin-format";
import { teamAdminService } from "@/features/admin/team/api.service";
import { AdminFormDialog, useRoles } from "./admin-form-dialog";

const STATUSES = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "PENDING", label: "Pending" },
  { value: "BLOCKED", label: "Blocked" },
];

export function AdminsListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.ADMIN_MANAGE);
  const roles = useRoles();

  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const [status, setStatus] = React.useState(() => {
    const v = (searchParams?.get("status") || "").toUpperCase();
    return STATUSES.some((s) => s.value === v) ? v : "";
  });
  const [roleId, setRoleId] = React.useState(searchParams?.get("roleId") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [creating, setCreating] = React.useState(false);
  const q = useDebounce(search.trim(), 350);

  useUrlQuerySync("/admin/team/admins", {
    q,
    status,
    roleId,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(canManage ? [q, status, roleId, page, limit].join("|") : null, () =>
    teamAdminService.listAdmins({
      q: q || undefined,
      status: status || undefined,
      roleId: roleId || undefined,
      page,
      limit,
    })
  );

  if (user && !canManage) {
    return <PermissionRequiredCard permission="admin.manage" description="to manage the admin team." />;
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Team"
        title="Admins"
        description="People who can sign in to this panel. Deactivating an admin ends all of their sessions at once."
        actions={
          <>
            <RefreshButton loading={list.loading} onClick={list.reload} />
            <Button type="button" size="sm" onClick={() => setCreating(true)} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add admin
            </Button>
          </>
        }
      />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name, email or mobile…"
          />
          <FilterSelect
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={STATUSES}
            allLabel="Any status"
            ariaLabel="Filter admins by status"
          />
          <FilterSelect
            value={roleId}
            onChange={(v) => {
              setRoleId(v);
              setPage(1);
            }}
            options={(roles ?? []).map((r) => ({ value: r.id, label: r.name }))}
            allLabel="Any role"
            ariaLabel="Filter admins by role"
          />
          <div className="lg:ml-auto">
            <TotalCount total={list.meta.total_items} label="Admins" />
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="py-0 overflow-hidden">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={UserCog} title="No admins found" description="No admins match these filters." />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Admin</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last login</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((a) => (
                  <TableRow
                    key={a.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/admin/team/admins/${a.id}`)}
                  >
                    <TableCell className="whitespace-normal">
                      <div className="font-semibold text-foreground">
                        {a.name}
                        {a.id === user?.id && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
                      </div>
                      <div className="text-xs text-muted-foreground wrap-anywhere">{a.email}</div>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {a.mobile ? (
                        `${a.countryCode ?? ""} ${a.mobile}`.trim()
                      ) : (
                        <span
                          className="font-medium text-[var(--admin-warning-fg,#8A5300)]"
                          title="Sign-in codes go only by SMS: this admin cannot sign in until a mobile is added."
                        >
                          No mobile · cannot sign in
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-normal">
                      <div className="font-medium text-foreground">{a.role?.name ?? "—"}</div>
                      <div className="font-mono text-muted-foreground">{a.role?.code}</div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={a.statusLabel} tone={getStatusTone(a.status)} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTime(a.lastLogin)}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <Button asChild size="sm" variant="outline" className="rounded-lg gap-1">
                        <Link href={`/admin/team/admins/${a.id}`}>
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
          itemLabel="admins"
        />
      )}

      {creating && (
        <AdminFormDialog
          onClose={() => setCreating(false)}
          onSaved={(a) => router.push(`/admin/team/admins/${a.id}`)}
        />
      )}
    </div>
  );
}
