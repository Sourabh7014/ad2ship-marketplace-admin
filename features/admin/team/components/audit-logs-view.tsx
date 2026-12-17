"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { FilterSelect, ListEmpty, ListSkeleton, RefreshButton, TotalCount } from "@/components/admin/list-kit";
import useDebounce from "@/hooks/use-debounce";
import { useAdminList, useAdminQuery, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { formatDateTime, humanizeEnum } from "@/lib/admin-format";
import { teamAdminService } from "@/features/admin/team/api.service";

/** Entity types written by the admin API, for the filter. */
const ENTITY_TYPES = [
  "seller",
  "seller_listing",
  "seller_brand",
  "brand",
  "category",
  "category_attribute",
  "category_size_group",
  "size_group",
  "size",
  "order",
  "fulfillment_order",
  "return_request",
  "refund",
  "payout",
  "commission_rule",
  "tax_rule",
  "statutory_rate",
  "user",
  "admin",
  "admin_role",
];

/** Where an audited record can be opened in the panel, if anywhere. */
function entityHref(type: string, id: string): string | null {
  switch (type) {
    case "seller":
      return `/admin/sellers/${id}`;
    case "brand":
      return `/admin/catalog/brands/${id}`;
    case "category":
      return `/admin/catalog/categories?id=${id}`;
    case "order":
      return `/admin/orders/${id}`;
    case "return_request":
      return `/admin/returns/${id}`;
    case "payout":
      return `/admin/payouts/${id}`;
    case "user":
      return `/admin/customers/${id}`;
    case "admin":
      return `/admin/team/admins/${id}`;
    default:
      return null;
  }
}

export function AuditLogsView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.ADMIN_MANAGE);

  const [adminId, setAdminId] = React.useState(searchParams?.get("adminId") || "");
  const [entityType, setEntityType] = React.useState(searchParams?.get("entityType") || "");
  const [entityIdInput, setEntityIdInput] = React.useState(searchParams?.get("entityId") || "");
  const [actionInput, setActionInput] = React.useState(searchParams?.get("action") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams, 50);
  const entityId = useDebounce(entityIdInput.trim(), 400);
  const action = useDebounce(actionInput.trim().toUpperCase(), 400);

  useUrlQuerySync("/admin/team/audit-logs", {
    adminId,
    entityType,
    entityId,
    action,
    page: page > 1 ? page : null,
  });

  const admins = useAdminQuery(canManage ? "audit-admins" : null, () =>
    teamAdminService.listAdmins({ limit: 100 }).then((r) => r.items)
  );

  const list = useAdminList(
    canManage ? [adminId, entityType, entityId, action, page, limit].join("|") : null,
    () =>
      teamAdminService.listAuditLogs({
        adminId: adminId || undefined,
        entityType: entityType || undefined,
        entityId: entityId || undefined,
        action: action || undefined,
        page,
        limit,
      })
  );

  if (user && !canManage) {
    return <PermissionRequiredCard permission="admin.manage" description="to read the audit log." />;
  }

  const hasFilters = Boolean(adminId || entityType || entityIdInput || actionInput);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Team"
        title="Audit Log"
        description="Every change an admin made: who, what, when and why. Newest first."
        actions={<RefreshButton loading={list.loading} onClick={list.reload} />}
      />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-col lg:flex-row lg:flex-wrap lg:items-end gap-3">
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Admin</Label>
            <FilterSelect
              value={adminId}
              onChange={(v) => {
                setAdminId(v);
                setPage(1);
              }}
              options={(admins.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
              allLabel="Any admin"
              ariaLabel="Filter by admin"
              className="sm:w-[200px]"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Record type</Label>
            <FilterSelect
              value={entityType}
              onChange={(v) => {
                setEntityType(v);
                setPage(1);
              }}
              options={ENTITY_TYPES.map((t) => ({ value: t, label: humanizeEnum(t) }))}
              allLabel="Any record"
              ariaLabel="Filter by record type"
              className="sm:w-[200px]"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="audit-entity" className="text-[11px] text-muted-foreground">
              Record ID
            </Label>
            <Input
              id="audit-entity"
              value={entityIdInput}
              onChange={(e) => {
                setEntityIdInput(e.target.value);
                setPage(1);
              }}
              placeholder="UUID"
              className="h-9 w-full sm:w-[300px] font-mono text-xs rounded-lg"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="audit-action" className="text-[11px] text-muted-foreground">
              Action
            </Label>
            <Input
              id="audit-action"
              value={actionInput}
              onChange={(e) => {
                setActionInput(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. REFUND_APPROVED"
              className="h-9 w-full sm:w-[200px] font-mono text-xs rounded-lg"
            />
          </div>
          <div className="flex items-center gap-3 lg:ml-auto">
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAdminId("");
                  setEntityType("");
                  setEntityIdInput("");
                  setActionInput("");
                  setPage(1);
                }}
                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Clear filters
              </Button>
            )}
            <TotalCount total={list.meta.total_items} label="Entries" />
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="py-0 overflow-hidden">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={ScrollText} title="No entries" description="Nothing matches these filters." />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Admin</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead>Reason / changes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((log) => {
                  const href = entityHref(log.entityType, log.entityId);
                  return (
                    <TableRow key={log.id} className="align-top">
                      <TableCell className="text-xs tabular-nums whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs whitespace-normal">
                        {log.admin ? (
                          <>
                            <div className="font-medium text-foreground">{log.admin.name}</div>
                            <div className="text-muted-foreground wrap-anywhere">{log.admin.email}</div>
                          </>
                        ) : (
                          <span className="text-muted-foreground">System</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{log.action}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium text-foreground">{humanizeEnum(log.entityType)}</div>
                        {href ? (
                          <Link href={href} className="font-mono text-primary hover:underline">
                            {log.entityId.slice(0, 8)}…
                          </Link>
                        ) : (
                          <span className="font-mono text-muted-foreground" title={log.entityId}>
                            {log.entityId.slice(0, 8)}…
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs max-w-[420px] whitespace-normal">
                        {log.reason && <p className="wrap-anywhere">{log.reason}</p>}
                        {log.changes !== null &&
                          log.changes !== undefined &&
                          !(typeof log.changes === "object" && Object.keys(log.changes as object).length === 0) && (
                            <details>
                              <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
                                Changes
                              </summary>
                              <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-[var(--admin-surface-subtle)] border border-border p-2 font-mono text-[11px] whitespace-pre-wrap wrap-anywhere">
                                {JSON.stringify(log.changes, null, 2)}
                              </pre>
                            </details>
                          )}
                        {!log.reason && (log.changes === null || log.changes === undefined) && (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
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
          itemLabel="entries"
        />
      )}
    </div>
  );
}
