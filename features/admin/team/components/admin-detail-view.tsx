"use client";

import * as React from "react";
import { toast } from "sonner";
import { Pencil, Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatDateTime, getStatusTone, isValidUuid } from "@/lib/admin-format";
import { teamAdminService } from "@/features/admin/team/api.service";
import { AdminFormDialog } from "./admin-form-dialog";

export function AdminDetailView({ adminId }: { adminId: string }) {
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.ADMIN_MANAGE);
  const validId = isValidUuid(adminId);
  const isSelf = user?.id === adminId;

  const query = useAdminQuery(validId && canManage ? `admin:${adminId}` : null, () =>
    teamAdminService.getAdmin(adminId).then((r) => r.data)
  );
  const admin = query.data;
  const [dialog, setDialog] = React.useState<"edit" | "deactivate" | "activate" | null>(null);

  const fail = (err: unknown): never => {
    const parsed = parseAdminApiError(err);
    if (parsed.code === "ADMIN_ALREADY_IN_STATUS") query.reload();
    throw parsed;
  };

  if (!validId) {
    return <InvalidIdCard backHref="/admin/team/admins" backLabel="Back to Admins" what="Admin" />;
  }
  if (user && !canManage) {
    return <PermissionRequiredCard permission="admin.manage" description="to manage the admin team." />;
  }
  if (query.loading && !admin) return <DetailSkeleton />;
  if (!admin) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink href="/admin/team/admins" label="Back to Admins" />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  const active = admin.status === "ACTIVE";

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/team/admins" label="Back to Admins" />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{admin.name}</h1>
                <StatusBadge label={admin.statusLabel} tone={getStatusTone(admin.status)} />
                {admin.role && (
                  <span className="text-xs rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                    {admin.role.name}
                  </span>
                )}
                {isSelf && <span className="text-xs text-muted-foreground">(you)</span>}
              </div>
              <p className="text-xs text-muted-foreground">{admin.email}</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button type="button" variant="outline" onClick={() => setDialog("edit")} className="rounded-lg gap-1.5">
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
              {active ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSelf}
                  title={isSelf ? "You cannot deactivate yourself" : undefined}
                  onClick={() => setDialog("deactivate")}
                  className="border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] rounded-lg gap-1.5"
                >
                  <PowerOff className="h-4 w-4" aria-hidden="true" />
                  Deactivate
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => setDialog("activate")}
                  className="bg-[#146C36] hover:bg-[#10572B] text-white rounded-lg gap-1.5"
                >
                  <Power className="h-4 w-4" aria-hidden="true" />
                  Activate
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Account">
          <DetailGrid
            items={[
              { label: "Email (contact)", value: `${admin.email}${admin.isEmailVerified ? " · verified" : " · not verified"}` },
              {
                label: "Mobile (SMS sign-in)",
                value: admin.mobile
                  ? `${admin.countryCode ?? ""} ${admin.mobile}${admin.isMobileVerified ? " · verified" : " · not verified"}`.trim()
                  : "None: this admin cannot sign in until a mobile is added (Edit).",
              },
              { label: "Role", value: admin.role ? `${admin.role.name} (${admin.role.code})` : null },
              { label: "Active sessions", value: admin.activeSessions },
              { label: "Last login", value: formatDateTime(admin.lastLogin) },
              { label: "Added", value: formatDateTime(admin.createdAt) },
            ]}
          />
        </SectionCard>
        <SectionCard title={`Permissions (${admin.permissions.length})`} description="From the admin's role.">
          {admin.permissions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No permissions.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {[...admin.permissions].sort().map((p) => (
                <code
                  key={p}
                  className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-mono"
                >
                  {p}
                </code>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <HistoryCard logs={admin.history} />

      {dialog === "edit" && (
        <AdminFormDialog
          admin={admin}
          isSelf={isSelf}
          onClose={() => setDialog(null)}
          onSaved={(next) => query.setData(() => next)}
        />
      )}
      <ReasonDecisionDialog
        open={dialog === "deactivate"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Deactivate admin"
        description={`${admin.name} (${admin.email})`}
        confirmLabel="Deactivate"
        variant="reject"
        reasonLabel="Reason"
        reasonRequired={false}
        notice="All of this admin's sessions end at once; they cannot log in until activated again."
        onSubmit={async (reason) => {
          try {
            const res = await teamAdminService.deactivateAdmin(admin.id, { reason: reason || undefined });
            toast.success(res.message || "Admin deactivated.");
            query.setData(() => res.data);
          } catch (err) {
            fail(err);
          }
        }}
      />
      <ReasonDecisionDialog
        open={dialog === "activate"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="Activate admin"
        description={`${admin.name} (${admin.email})`}
        confirmLabel="Activate"
        variant="approve"
        reasonLabel="Note"
        reasonRequired={false}
        onSubmit={async (reason) => {
          try {
            const res = await teamAdminService.activateAdmin(admin.id, { reason: reason || undefined });
            toast.success(res.message || "Admin activated.");
            query.setData(() => res.data);
          } catch (err) {
            fail(err);
          }
        }}
      />
    </div>
  );
}
