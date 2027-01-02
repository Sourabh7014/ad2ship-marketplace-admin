"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Lock, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission, isSuperAdmin } from "@/lib/admin-permissions";
import { clientValidationError } from "@/lib/admin-api";
import { teamAdminService } from "@/features/admin/team/api.service";
import type { AdminRole, PermissionDef } from "@/types/admin";
import { cn } from "@/lib/utils";

type Dialog = { kind: "create" } | { kind: "edit"; role: AdminRole } | { kind: "delete"; role: AdminRole };

export function RolesView() {
  const { user, isReady } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.ADMIN_MANAGE);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);

  const query = useAdminQuery(canManage ? "roles" : null, async () => {
    const [roles, perms] = await Promise.all([
      teamAdminService.listRoles(),
      teamAdminService.listPermissions(),
    ]);
    return { roles: roles.data.roles ?? [], permissions: perms.data.permissions ?? [] };
  });

  if (user && !canManage) {
    return <PermissionRequiredCard permission="admin.manage" description="to manage roles." />;
  }

  const roles = query.data?.roles ?? [];
  const permissions = query.data?.permissions ?? [];
  const describe = new Map(permissions.map((p) => [p.code, p.description]));
  const showSkeleton = !isReady || (query.loading && !query.data);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow="Team"
        title="Roles & Permissions"
        description="A role is a named set of permissions given to admins. Built-in roles are locked. You can only grant permissions you have yourself."
        actions={
          <>
            <RefreshButton loading={!isReady || query.loading} onClick={query.reload} />
            <Button
              type="button"
              size="sm"
              disabled={!query.data}
              onClick={() => setDialog({ kind: "create" })}
              className="gap-1.5 rounded-lg"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New role
            </Button>
          </>
        }
      />

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {showSkeleton ? (
        <Card className="py-0">
          <ListSkeleton rows={4} />
        </Card>
      ) : !query.data ? null : roles.length === 0 ? (
        <Card>
          <ListEmpty icon={ShieldCheck} title="No roles" />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {roles.map((r) => (
            <Card key={r.id} className="border-border/80 py-4 shadow-xs">
              <CardContent className="px-5 space-y-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{r.name}</h2>
                      <code className="text-[11px] font-mono text-muted-foreground">{r.code}</code>
                      {r.isSystem && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Built-in
                        </span>
                      )}
                    </div>
                    {r.description && <p className="text-xs text-muted-foreground mt-0.5">{r.description}</p>}
                    <Link
                      href={`/admin/team/admins?roleId=${r.id}`}
                      className="text-[11px] text-primary hover:underline"
                    >
                      {r.adminCount} admin{r.adminCount === 1 ? "" : "s"}
                    </Link>
                  </div>
                  {!r.isSystem && (
                    <div className="ml-auto flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setDialog({ kind: "edit", role: r })}
                        aria-label={`Edit ${r.name}`}
                        className="h-8 w-8 p-0"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={r.adminCount > 0}
                        title={r.adminCount > 0 ? "Move its admins to another role first" : undefined}
                        onClick={() => setDialog({ kind: "delete", role: r })}
                        aria-label={`Delete ${r.name}`}
                        className="h-8 w-8 p-0 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {r.permissions.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No permissions.</span>
                  ) : (
                    [...r.permissions].sort().map((code) => (
                      <code
                        key={code}
                        title={describe.get(code) ?? undefined}
                        className="rounded-md border border-border bg-[var(--admin-surface-subtle)] px-2 py-0.5 text-xs font-mono text-foreground"
                      >
                        {code}
                      </code>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <RoleFormDialog
          role={dialog.kind === "edit" ? dialog.role : null}
          permissions={permissions}
          canGrant={(code) => isSuperAdmin(user) || (Array.isArray(user?.permissions) && user.permissions.includes(code))}
          onClose={() => setDialog(null)}
          onSaved={query.reload}
        />
      )}
      {dialog?.kind === "delete" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title={`Delete role ${dialog.role.name}?`}
          submitLabel="Delete role"
          tone="danger"
          size="sm"
          notice="A role that admins still have cannot be deleted."
          onSubmit={async () => {
            const res = await teamAdminService.deleteRole(dialog.role.id);
            toast.success(res.message || "Role deleted.");
            query.reload();
          }}
        />
      )}
    </div>
  );
}

/** "seller.kyc.read" → "seller" */
function groupOf(code: string): string {
  return code.split(".")[0] || "other";
}

function RoleFormDialog({
  role,
  permissions,
  canGrant,
  onClose,
  onSaved,
}: {
  role: AdminRole | null;
  permissions: PermissionDef[];
  canGrant: (code: string) => boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = Boolean(role);
  const [code, setCode] = React.useState(role?.code ?? "");
  const [name, setName] = React.useState(role?.name ?? "");
  const [description, setDescription] = React.useState(role?.description ?? "");
  const [selected, setSelected] = React.useState<Set<string>>(new Set(role?.permissions ?? []));

  const groups = React.useMemo(() => {
    const map = new Map<string, PermissionDef[]>();
    for (const p of [...permissions].sort((a, b) => a.code.localeCompare(b.code))) {
      const g = groupOf(p.code);
      map.set(g, [...(map.get(g) ?? []), p]);
    }
    return [...map.entries()];
  }, [permissions]);

  const toggle = (c: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(c);
      else next.delete(c);
      return next;
    });

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit role ${role?.name}` : "New role"}
      submitLabel={editing ? "Save role" : "Create role"}
      size="lg"
      notice={editing ? "Admins with this role get the new permissions on their next request." : undefined}
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!editing && !/^[A-Z][A-Z0-9_]{1,59}$/.test(code.trim())) {
          errors.code = "Use capitals, digits and underscores, e.g. SUPPORT_AGENT.";
        }
        if (!name.trim()) errors.name = "Name is required.";
        if (selected.size === 0) errors.permissions = "Choose at least one permission.";
        if (Object.keys(errors).length) throw clientValidationError(errors);

        const perms = [...selected];
        if (editing) {
          const res = await teamAdminService.updateRole(role!.id, {
            name: name.trim(),
            description: description.trim() || (role!.description ? null : undefined),
            permissions: perms,
          });
          toast.success(res.message || "Role updated.");
        } else {
          const res = await teamAdminService.createRole({
            code: code.trim(),
            name: name.trim(),
            description: description.trim() || undefined,
            permissions: perms,
          });
          toast.success(res.message || "Role created.");
        }
        onSaved();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Code" name="code" required={!editing} hint={editing ? "Fixed once created." : "e.g. SUPPORT_AGENT"}>
          <Input
            id="code"
            value={code}
            disabled={editing}
            maxLength={60}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[\s-]+/g, "_"))}
            className="font-mono"
          />
        </FormField>
        <FormField label="Name" name="name" required>
          <Input id="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Support Agent" />
        </FormField>
      </div>
      <FormField label="Description" name="description">
        <Textarea id="description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      <FormField
        label={`Permissions (${selected.size} selected)`}
        name="permissions"
        required
        hint="Greyed-out permissions are ones you do not have, so you cannot grant them."
      >
        <div className="max-h-[320px] overflow-y-auto rounded-lg border border-border p-3 space-y-4">
          {groups.map(([group, perms]) => (
            <fieldset key={group} className="space-y-1.5">
              <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                {group}
              </legend>
              {perms.map((p) => {
                const allowed = canGrant(p.code) || selected.has(p.code);
                const id = `perm-${p.code}`;
                return (
                  <label
                    key={p.code}
                    htmlFor={id}
                    className={cn(
                      "flex items-start gap-2.5 rounded-md px-1.5 py-1 hover:bg-muted/60",
                      allowed ? "cursor-pointer" : "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <Checkbox
                      id={id}
                      checked={selected.has(p.code)}
                      disabled={!allowed}
                      onCheckedChange={(v) => toggle(p.code, v === true)}
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <code className="text-xs font-mono">{p.code}</code>
                      {p.description && (
                        <span className="block text-[11px] text-muted-foreground">{p.description}</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
      </FormField>
    </FormDialog>
  );
}
