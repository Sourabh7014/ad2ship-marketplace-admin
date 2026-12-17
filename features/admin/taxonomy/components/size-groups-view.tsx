"use client";

import * as React from "react";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Ruler, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { clientValidationError, notifyAdminApiError } from "@/lib/admin-api";
import { taxonomyAdminService } from "@/features/admin/taxonomy/api.service";
import { DeleteDialog, jsonText, parseJsonObject } from "./taxonomy-dialogs";
import type { SizeGroup, SizeGroupSize } from "@/types/admin";
import { cn } from "@/lib/utils";

type Dialog =
  | { kind: "create" }
  | { kind: "edit"; group: SizeGroup }
  | { kind: "delete"; group: SizeGroup }
  | { kind: "add-size"; group: SizeGroup }
  | { kind: "edit-size"; group: SizeGroup; size: SizeGroupSize };

function toInt(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isInteger(n) ? n : NaN;
}

export function SizeGroupsView() {
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);
  const [togglingSize, setTogglingSize] = React.useState<string | null>(null);

  const query = useAdminQuery(canManage ? "size-groups" : null, () =>
    taxonomyAdminService.listSizeGroups().then((r) => r.data.sizeGroups ?? [])
  );
  const groups = query.data ?? [];

  const replaceGroup = (next: SizeGroup) =>
    query.setData((prev) => prev.map((g) => (g.id === next.id ? next : g)));

  const toggleSize = async (size: SizeGroupSize) => {
    setTogglingSize(size.id);
    try {
      const res = await taxonomyAdminService.updateSize(size.id, { isActive: !size.isActive });
      replaceGroup(res.data);
      toast.success(res.message || (size.isActive ? "Size turned off." : "Size turned on."));
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setTogglingSize(null);
    }
  };

  if (user && !canManage) {
    return (
      <PermissionRequiredCard permission="catalog.taxonomy.manage" description="to manage size groups." />
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Size Groups"
        description="Size sets such as apparel letter sizes or UK footwear sizes. Add a group to a category under Categories. A size's code and name are fixed once created."
        actions={
          <>
            <RefreshButton loading={query.loading} onClick={query.reload} />
            <Button type="button" size="sm" onClick={() => setDialog({ kind: "create" })} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New size group
            </Button>
          </>
        }
      />

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {query.loading && !query.data ? (
        <Card className="border-border/80 py-0">
          <ListSkeleton rows={4} />
        </Card>
      ) : groups.length === 0 ? (
        <Card className="border-border/80">
          <ListEmpty icon={Ruler} title="No size groups" description="Create the first size group." />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[...groups]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((g) => (
              <Card key={g.id} className={cn("border-border/80 py-4 shadow-xs", !g.isActive && "opacity-75")}>
                <CardContent className="px-5 space-y-3">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold">{g.name}</h2>
                        <span className="font-mono text-xs text-muted-foreground">{g.code}</span>
                        {!g.isActive && <StatusBadge label="Inactive" tone="neutral" />}
                      </div>
                      {g.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">{g.description}</p>
                      )}
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Used by {g.categoryCount} categor{g.categoryCount === 1 ? "y" : "ies"}
                        {g.sizeChartConfig ? " · has a size chart template" : ""}
                      </p>
                    </div>
                    <div className="ml-auto flex gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setDialog({ kind: "edit", group: g })}
                        aria-label={`Edit ${g.name}`}
                        className="h-8 w-8 p-0"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={g.categoryCount > 0}
                        title={g.categoryCount > 0 ? "Remove it from its categories first" : undefined}
                        onClick={() => setDialog({ kind: "delete", group: g })}
                        aria-label={`Delete ${g.name}`}
                        className="h-8 w-8 p-0 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <ul className="flex flex-wrap gap-1.5" aria-label={`${g.name} sizes`}>
                    {[...g.sizes]
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((s) => (
                        <li
                          key={s.id}
                          className={cn(
                            "flex items-center gap-1.5 rounded-lg border border-border pl-2.5 pr-1 py-1 text-xs",
                            !s.isActive && "bg-muted/60 text-muted-foreground"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => setDialog({ kind: "edit-size", group: g, size: s })}
                            className={cn("cursor-pointer hover:underline", !s.isActive && "line-through")}
                            title={`Code ${s.code} · order ${s.sortOrder}`}
                          >
                            {s.name}
                          </button>
                          {togglingSize === s.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Switch
                              checked={s.isActive}
                              onCheckedChange={() => toggleSize(s)}
                              aria-label={`${s.isActive ? "Turn off" : "Turn on"} size ${s.name}`}
                              className="scale-75"
                            />
                          )}
                        </li>
                      ))}
                    <li>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ kind: "add-size", group: g })}
                        className="h-7 rounded-lg gap-1 text-xs"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Size
                      </Button>
                    </li>
                  </ul>
                </CardContent>
              </Card>
            ))}
        </div>
      )}

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <SizeGroupFormDialog
          group={dialog.kind === "edit" ? dialog.group : null}
          onClose={() => setDialog(null)}
          onSaved={(g) =>
            dialog.kind === "edit" ? replaceGroup(g) : query.setData((prev) => [...prev, g])
          }
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          title={`Delete ${dialog.group.name}?`}
          notice="A size group still added to a category cannot be deleted."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const res = await taxonomyAdminService.deleteSizeGroup(dialog.group.id);
            toast.success(res.message || "Size group deleted.");
            query.setData((prev) => prev.filter((g) => g.id !== dialog.group.id));
          }}
        />
      )}
      {dialog?.kind === "add-size" && (
        <SizeDialog group={dialog.group} onClose={() => setDialog(null)} onSaved={replaceGroup} />
      )}
      {dialog?.kind === "edit-size" && (
        <SizeDialog
          group={dialog.group}
          size={dialog.size}
          onClose={() => setDialog(null)}
          onSaved={replaceGroup}
        />
      )}
    </div>
  );
}

/** "S: Small" per line; a line without ":" uses the code as the name. */
function parseSizes(text: string): { code: string; name: string }[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf(":");
      if (i < 0) return { code: line, name: line };
      const code = line.slice(0, i).trim();
      const name = line.slice(i + 1).trim();
      return { code, name: name || code };
    });
}

function SizeGroupFormDialog({
  group,
  onClose,
  onSaved,
}: {
  group: SizeGroup | null;
  onClose: () => void;
  onSaved: (g: SizeGroup) => void;
}) {
  const editing = Boolean(group);
  const [code, setCode] = React.useState(group?.code ?? "");
  const [name, setName] = React.useState(group?.name ?? "");
  const [description, setDescription] = React.useState(group?.description ?? "");
  const [sortOrder, setSortOrder] = React.useState(group ? String(group.sortOrder ?? "") : "");
  const [isActive, setIsActive] = React.useState(group?.isActive ?? true);
  const [chart, setChart] = React.useState(jsonText(group?.sizeChartConfig));
  const [sizes, setSizes] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${group?.name}` : "New size group"}
      submitLabel={editing ? "Save changes" : "Create size group"}
      size="lg"
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!editing && !code.trim()) errors.code = "Code is required.";
        if (!name.trim()) errors.name = "Name is required.";
        const order = toInt(sortOrder);
        if (Number.isNaN(order)) errors.sortOrder = "Enter a whole number.";
        const sizeList = parseSizes(sizes);
        if (sizeList.length > 100) errors.sizes = "At most 100 sizes.";
        if (Object.keys(errors).length) throw clientValidationError(errors);
        const sizeChartConfig = parseJsonObject(
          chart,
          "sizeChartConfig",
          editing && Boolean(group?.sizeChartConfig)
        );

        if (editing) {
          const res = await taxonomyAdminService.updateSizeGroup(group!.id, {
            name: name.trim(),
            description: description.trim() || (group!.description ? null : undefined),
            sortOrder: order,
            isActive,
            sizeChartConfig,
          });
          toast.success(res.message || "Size group updated.");
          onSaved(res.data);
        } else {
          const res = await taxonomyAdminService.createSizeGroup({
            code: code.trim().toUpperCase(),
            name: name.trim(),
            description: description.trim() || undefined,
            sortOrder: order,
            sizeChartConfig: sizeChartConfig ?? undefined,
            sizes: sizeList.length ? sizeList : undefined,
          });
          toast.success(res.message || "Size group created.");
          onSaved(res.data);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Code" name="code" required={!editing} hint={editing ? "Fixed once created." : "e.g. FOOTWEAR_UK"}>
          <Input
            id="code"
            value={code}
            disabled={editing}
            maxLength={40}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, "_"))}
            className="font-mono"
          />
        </FormField>
        <FormField label="Name" name="name" required>
          <Input id="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Sort order" name="sortOrder">
          <Input id="sortOrder" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </FormField>
        {editing && (
          <div className="sm:pt-5">
            <SwitchField label="Active" checked={isActive} onCheckedChange={setIsActive} name="isActive" />
          </div>
        )}
      </div>
      <FormField label="Description" name="description">
        <Textarea id="description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      {!editing && (
        <FormField
          label="Sizes"
          name="sizes"
          hint='One per line as "CODE: Name", e.g. "UK7: UK 7". More can be added later.'
        >
          <Textarea
            id="sizes"
            rows={5}
            value={sizes}
            onChange={(e) => setSizes(e.target.value)}
            className="font-mono text-xs"
            placeholder={"XS: Extra Small\nS: Small\nM: Medium"}
          />
        </FormField>
      )}
      <FormField
        label="Size chart template (JSON)"
        name="sizeChartConfig"
        hint={editing ? "Clear to remove the template." : "Optional: measurement columns, standard rows, how to measure."}
      >
        <Textarea
          id="sizeChartConfig"
          rows={6}
          value={chart}
          onChange={(e) => setChart(e.target.value)}
          className="font-mono text-xs"
        />
      </FormField>
    </FormDialog>
  );
}

function SizeDialog({
  group,
  size,
  onClose,
  onSaved,
}: {
  group: SizeGroup;
  size?: SizeGroupSize;
  onClose: () => void;
  onSaved: (g: SizeGroup) => void;
}) {
  const editing = Boolean(size);
  const [code, setCode] = React.useState(size?.code ?? "");
  const [name, setName] = React.useState(size?.name ?? "");
  const [sortOrder, setSortOrder] = React.useState(size ? String(size.sortOrder) : "");
  const [isActive, setIsActive] = React.useState(size?.isActive ?? true);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Size ${size?.name}` : `Add size to ${group.name}`}
      submitLabel={editing ? "Save" : "Add size"}
      size="sm"
      notice={editing ? "Code and name are fixed. You can change the order or turn the size off." : undefined}
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!editing && !code.trim()) errors.code = "Code is required.";
        if (!editing && !name.trim()) errors.name = "Name is required.";
        const order = toInt(sortOrder);
        if (Number.isNaN(order)) errors.sortOrder = "Enter a whole number.";
        if (Object.keys(errors).length) throw clientValidationError(errors);

        const res = editing
          ? await taxonomyAdminService.updateSize(size!.id, { sortOrder: order, isActive })
          : await taxonomyAdminService.addSize(group.id, {
              code: code.trim(),
              name: name.trim(),
              sortOrder: order,
            });
        toast.success(res.message || (editing ? "Size updated." : "Size added."));
        onSaved(res.data);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Code" name="code" required={!editing}>
          <Input id="code" value={code} disabled={editing} maxLength={20} onChange={(e) => setCode(e.target.value)} className="font-mono" />
        </FormField>
        <FormField label="Name" name="name" required={!editing}>
          <Input id="name" value={name} disabled={editing} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Sort order" name="sortOrder">
          <Input id="sortOrder" inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </FormField>
        {editing && (
          <div className="sm:pt-5">
            <SwitchField label="Active" checked={isActive} onCheckedChange={setIsActive} name="isActive" />
          </div>
        )}
      </div>
    </FormDialog>
  );
}
