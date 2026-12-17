"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Unlock,
} from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useUser } from "@/context/UserContext";
import { useAdminQuery } from "@/hooks/use-admin-query";
import {
  clientValidationError,
  getFieldErrorsMap,
  notifyAdminApiError,
  parseAdminApiError,
} from "@/lib/admin-api";
import { GENDER_OPTIONS } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { Gender } from "@/types/admin";
import type { HomeTabSetting } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { MAX_TABS, validateTabsClient, type EditableTabRow } from "../homepage-rules";
import { buildSaveTabsPayload } from "../homepage-serializers";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  HomepageOptionPicker,
  useClientMounted,
} from "./homepage-shared";

interface TabUiRow extends EditableTabRow {
  uiId: string;
  keyLocked: boolean;
}

function serverTabsToEditable(tabs: HomeTabSetting[]): TabUiRow[] {
  const sorted = [...tabs].sort((a, b) => a.sortOrder - b.sortOrder);
  return sorted.map((t) => ({
    uiId: t.id || `server-${t.key}`,
    key: t.key,
    label: t.label,
    genders: [...t.genders],
    categoryId: t.categories[0]?.id ?? null,
    categoryLabel: t.categories[0]?.name,
    isActive: t.isActive,
    isExisting: true,
    keyLocked: true,
  }));
}

interface TabsDiffSummary {
  added: string[];
  removed: string[];
  updated: string[];
  reordered: boolean;
}

function computeTabsDiff(original: HomeTabSetting[], draft: TabUiRow[]): TabsDiffSummary {
  const origSorted = [...original].sort((a, b) => a.sortOrder - b.sortOrder);
  const origByKey = new Map(origSorted.map((t) => [t.key.toUpperCase(), t]));
  const draftKeys = draft.map((r) => r.key.trim().toUpperCase());
  const draftKeySet = new Set(draftKeys);

  const added: string[] = [];
  const updated: string[] = [];
  const removed: string[] = [];

  for (const r of draft) {
    const k = r.key.trim().toUpperCase();
    const prev = origByKey.get(k);
    if (!prev) {
      added.push(`${r.label.trim() || k} (${k})`);
      continue;
    }
    const prevCat = prev.categories[0]?.id ?? null;
    const prevGenders = [...prev.genders].sort().join(",");
    const nextGenders = [...r.genders].sort().join(",");
    const changed =
      prev.label !== r.label.trim() ||
      prev.isActive !== (k === "ALL" ? true : r.isActive) ||
      prevCat !== r.categoryId ||
      prevGenders !== nextGenders;
    if (changed) {
      updated.push(`${r.label.trim()} (${k})`);
    }
  }

  for (const t of origSorted) {
    if (!draftKeySet.has(t.key.toUpperCase())) {
      removed.push(`${t.label} (${t.key})`);
    }
  }

  const origOrder = origSorted.map((t) => t.key.toUpperCase()).filter((k) => draftKeySet.has(k));
  const nextOrder = draftKeys.filter((k) => origByKey.has(k));
  const reordered =
    origOrder.length === nextOrder.length &&
    origOrder.some((k, idx) => nextOrder[idx] !== k);

  return { added, removed, updated, reordered };
}

export function TabsView() {
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE);

  const query = useAdminQuery<{ data: { tabs: HomeTabSetting[] } }>(
    mounted && canRead ? "homepages:tabs" : null,
    () => homepagesAdminService.getTabs()
  );

  const serverTabs = React.useMemo(() => query.data?.data.tabs ?? [], [query.data]);
  const serverRows = React.useMemo(() => serverTabsToEditable(serverTabs), [serverTabs]);
  const [editedRows, setEditedRows] = React.useState<TabUiRow[] | null>(null);
  const rows = editedRows ?? serverRows;
  const dirty = editedRows !== null;
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [inUseError, setInUseError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  if (!mounted || !user) {
    return <HomepageLoadingShell />;
  }

  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description="to view Flutter App homepage tabs."
      />
    );
  }

  const updateRow = (index: number, patch: Partial<TabUiRow>) => {
    setInUseError(null);
    setEditedRows((prev) =>
      (prev ?? serverRows).map((r, i) => (i === index ? { ...r, ...patch } : r))
    );
  };

  const toggleGender = (index: number, gender: Gender, checked: boolean) => {
    setInUseError(null);
    setEditedRows((prev) =>
      (prev ?? serverRows).map((r, i) => {
        if (i !== index) return r;
        const genders = checked
          ? Array.from(new Set([...r.genders, gender]))
          : r.genders.filter((g) => g !== gender);
        return { ...r, genders };
      })
    );
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    setEditedRows((prev) => {
      const next = [...(prev ?? serverRows)];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeRow = (index: number) => {
    const row = rows[index];
    if (!row || row.key.trim().toUpperCase() === "ALL") return;
    setEditedRows((prev) => (prev ?? serverRows).filter((_, i) => i !== index));
  };

  const addTab = () => {
    if (rows.length >= MAX_TABS) {
      toast.error(`Maximum ${MAX_TABS} app tabs are allowed.`);
      return;
    }
    setEditedRows((prev) => [
      ...(prev ?? serverRows),
      {
        uiId: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        key: "",
        label: "",
        genders: [],
        categoryId: null,
        isActive: true,
        isExisting: false,
        keyLocked: false,
      },
    ]);
  };

  const resetChanges = () => {
    setEditedRows(null);
    setErrors({});
    setInUseError(null);
  };

  const openSaveReview = () => {
    const nextErrors = validateTabsClient(rows);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Fix the highlighted tab issues before saving.");
      return;
    }
    setInUseError(null);
    setConfirmOpen(true);
  };

  const diff = computeTabsDiff(serverTabs, rows);

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-12 max-w-[1600px] mx-auto">
      <HomepageBreadcrumbs
        items={[
          { label: "Homepage", href: "/admin/homepages" },
          { label: "App Tabs" },
        ]}
      />

      <AdminPageHeader
        title="App Homepage Tabs"
        description="Configure the category tabs shown across the top of the Flutter App homepage (up to 12 tabs)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" asChild className="gap-1.5 rounded-lg">
              <Link href="/admin/homepages/app">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Open App Editor
              </Link>
            </Button>
            <RefreshButton
              loading={query.loading}
              onClick={() => {
                if (dirty) {
                  toast.info("Discard local tab edits first or save before reloading.");
                  return;
                }
                query.reload();
              }}
            />
            {canManage && (
              <>
                {dirty && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={resetChanges}
                    className="gap-1.5 rounded-lg"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={!dirty || rows.length === 0}
                  onClick={openSaveReview}
                  className="gap-1.5 rounded-lg"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Live Tabs
                </Button>
              </>
            )}
          </div>
        }
      />

      <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        <AlertTitle className="text-xs font-semibold">Updates live Flutter App immediately</AlertTitle>
        <AlertDescription className="text-xs">
          App tabs are shared live navigation settings, not part of a draft version. Saving replaces
          the entire ordered list immediately. Any tab removed from this list is deleted unless a
          homepage section currently references it (<code className="font-mono">HOME_TAB_IN_USE</code>).
        </AlertDescription>
      </Alert>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {errors.tabs && (
        <Alert variant="destructive">
          <AlertTitle className="text-xs font-semibold">Tab Configuration Issue</AlertTitle>
          <AlertDescription className="text-xs">{errors.tabs}</AlertDescription>
        </Alert>
      )}

      {inUseError && (
        <Alert variant="destructive">
          <AlertTitle className="text-xs font-semibold">Tab Still Referenced</AlertTitle>
          <AlertDescription className="text-xs">
            {inUseError} Turn the tab inactive or reassign sections in the App draft/live layout before removing it.
          </AlertDescription>
        </Alert>
      )}

      {query.loading && !query.data ? (
        <ListSkeleton />
      ) : (
        <div className="space-y-3">
          {rows.map((row, idx) => {
            const isAll = row.key.trim().toUpperCase() === "ALL";
            const keyErr = errors[`tabs.${idx}.key`];
            const labelErr = errors[`tabs.${idx}.label`];
            const filterErr = errors[`tabs.${idx}.genders`] || errors[`tabs.${idx}.categoryIds`];

            return (
              <Card
                key={row.uiId}
                className="border-border/80 bg-card shadow-xs"
              >
                <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
                      {idx + 1}
                    </span>
                    <CardTitle className="text-sm font-semibold">
                      {row.label.trim() || row.key || "New Tab"}
                    </CardTitle>
                    {isAll && <Badge variant="outline">Required ALL tab</Badge>}
                    {!isAll && !row.isActive && <Badge variant="secondary">Inactive</Badge>}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-8 w-8"
                        disabled={idx === 0}
                        onClick={() => moveRow(idx, -1)}
                        aria-label={`Move ${row.label || "tab"} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-8 w-8"
                        disabled={idx === rows.length - 1}
                        onClick={() => moveRow(idx, 1)}
                        aria-label={`Move ${row.label || "tab"} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      {!isAll && (
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-8 w-8 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                          onClick={() => removeRow(idx)}
                          aria-label={`Remove ${row.label || row.key || "tab"}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor={`tab-key-${row.uiId}`} className="text-xs font-semibold">
                          Stable Key *
                        </Label>
                        {canManage && row.isExisting && !isAll && (
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(idx, { keyLocked: !row.keyLocked })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                          >
                            {row.keyLocked ? (
                              <>
                                <Unlock className="h-3 w-3" aria-hidden="true" />
                                Unlock key
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                Lock key
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <Input
                        id={`tab-key-${row.uiId}`}
                        value={row.key}
                        maxLength={30}
                        disabled={!canManage || isAll || row.keyLocked}
                        onChange={(e) =>
                          updateRow(idx, {
                            key: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""),
                          })
                        }
                        placeholder="e.g. WOMEN_ETHNIC"
                        className="font-mono text-xs"
                      />
                      {keyErr && <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{keyErr}</p>}
                      {!keyErr && row.isExisting && !isAll && row.keyLocked && (
                        <p className="text-[11px] text-muted-foreground">
                          Key locked so sections referencing it are not orphaned.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`tab-label-${row.uiId}`} className="text-xs font-semibold">
                        Display Label *
                      </Label>
                      <Input
                        id={`tab-label-${row.uiId}`}
                        value={row.label}
                        maxLength={40}
                        disabled={!canManage}
                        onChange={(e) => updateRow(idx, { label: e.target.value })}
                        placeholder="e.g. Women"
                      />
                      {labelErr && <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{labelErr}</p>}
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Category Filter (Single)</Label>
                      {isAll ? (
                        <div className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                          ALL tab shows every category.
                        </div>
                      ) : (
                        <HomepageOptionPicker
                          optionType="category"
                          disabled={!canManage}
                          value={
                            row.categoryId
                              ? {
                                  id: row.categoryId,
                                  label: row.categoryLabel || row.categoryId,
                                  sublabel: null,
                                  imageUrl: null,
                                }
                              : null
                          }
                          onChange={(opt) =>
                            updateRow(idx, {
                              categoryId: opt?.id ?? null,
                              categoryLabel: opt?.label,
                            })
                          }
                          placeholder="Optional single category..."
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2">
                      <div>
                        <p className="text-xs font-semibold">Active</p>
                        <p className="text-[11px] text-muted-foreground">
                          {isAll ? "Always active" : "Shown in App tab bar"}
                        </p>
                      </div>
                      <Switch
                        checked={isAll ? true : row.isActive}
                        disabled={!canManage || isAll}
                        onCheckedChange={(checked) => updateRow(idx, { isActive: checked })}
                        aria-label={`Toggle ${row.label || row.key || "tab"} active state`}
                      />
                    </div>
                  </div>

                  {!isAll && (
                    <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/20 p-3">
                      <p className="text-xs font-semibold text-foreground">
                        Gender Filters (active tabs require at least one gender or a category)
                      </p>
                      <div className="flex flex-wrap gap-4 pt-1">
                        {GENDER_OPTIONS.map((g) => {
                          const cbId = `tab-${row.uiId}-gender-${g.value}`;
                          return (
                            <Label
                              key={g.value}
                              htmlFor={cbId}
                              className="flex items-center gap-2 text-xs font-medium cursor-pointer"
                            >
                              <Checkbox
                                id={cbId}
                                disabled={!canManage}
                                checked={row.genders.includes(g.value)}
                                onCheckedChange={(v) => toggleGender(idx, g.value, v === true)}
                              />
                              {g.label}
                            </Label>
                          );
                        })}
                      </div>
                      {filterErr && <p className="text-xs font-medium text-[var(--admin-danger-fg)] pt-1">{filterErr}</p>}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}

          {canManage && rows.length < MAX_TABS && (
            <Button
              type="button"
              variant="outline"
              onClick={addTab}
              className="w-full gap-2 border-dashed py-5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add App Tab ({rows.length}/{MAX_TABS})
            </Button>
          )}
        </div>
      )}

      {confirmOpen && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmOpen(false)}
          title="Save Live App Tabs?"
          description="This updates the live Flutter App navigation immediately."
          submitLabel="Save & Apply Live"
          tone={diff.removed.length > 0 ? "danger" : "warning"}
          size="md"
          notice="Preview and customer app tab selection will use this exact ordered list right away."
          onSubmit={async () => {
            try {
              const payload = buildSaveTabsPayload(rows);
              const res = await homepagesAdminService.saveTabs(payload);
              toast.success(res.message || "App tabs saved.");
              setEditedRows(null);
              setConfirmOpen(false);
              setErrors({});
              setInUseError(null);
              query.reload();
            } catch (err: any) {
              const fieldMap = getFieldErrorsMap(parseAdminApiError(err));
              if (Object.keys(fieldMap).length > 0) {
                setErrors((prev) => ({ ...prev, ...fieldMap }));
              }
              if (err?.code === "HOME_TAB_IN_USE") {
                setInUseError(err.message);
                setConfirmOpen(false);
                notifyAdminApiError(parseAdminApiError(err));
                return;
              }
              throw err;
            }
          }}
        >
          <div className="space-y-3 text-xs">
            <p className="text-muted-foreground">
              Review before/after changes ({rows.length} total tabs after save):
            </p>
            {diff.added.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                  Added ({diff.added.length})
                </p>
                <p className="mt-1">{diff.added.join(", ")}</p>
              </div>
            )}
            {diff.updated.length > 0 && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5">
                <p className="font-semibold text-sky-800 dark:text-sky-200">
                  Modified ({diff.updated.length})
                </p>
                <p className="mt-1">{diff.updated.join(", ")}</p>
              </div>
            )}
            {diff.reordered && (
              <div className="rounded-lg border border-border bg-muted/40 p-2.5">
                <p className="font-semibold">Tab order changed</p>
              </div>
            )}
            {diff.removed.length > 0 && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5">
                <p className="font-semibold text-rose-800 dark:text-rose-200">
                  Removed &amp; Deleted ({diff.removed.length})
                </p>
                <p className="mt-1">
                  {diff.removed.join(", ")} — deleting fails if a draft, scheduled or live section
                  targets any removed tab.
                </p>
              </div>
            )}
            {diff.added.length === 0 &&
              diff.updated.length === 0 &&
              diff.removed.length === 0 &&
              !diff.reordered && (
                <p className="text-muted-foreground">No changes detected relative to server state.</p>
              )}
          </div>
        </FormDialog>
      )}
    </div>
  );
}

export function validateTabsBeforeConfirm(tabs: EditableTabRow[]) {
  const errs = validateTabsClient(tabs);
  if (Object.keys(errs).length > 0) throw clientValidationError(errs);
}
