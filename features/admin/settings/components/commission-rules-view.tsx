"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Calculator, Loader2, Pencil, Percent, Plus, StopCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { FilterSelect, ListEmpty, ListSkeleton, RefreshButton, TotalCount } from "@/components/admin/list-kit";
import { SectionCard } from "@/components/admin/detail-kit";
import {
  BrandPicker,
  CategoryPicker,
  SellerPicker,
  type PickerOption,
} from "@/components/admin/pickers";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  clientValidationError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import {
  formatMoney,
  formatPercent,
  toAmount,
  toIndianDateInput,
  todayInIndia,
} from "@/lib/admin-format";
import {
  settingsAdminService,
  type CommissionRuleInput,
} from "@/features/admin/settings/api.service";
import { EndRuleDialog, RULE_STATE_TABS, RuleStateBadge, formatValidity } from "./settings-shared";
import type { CommissionPreview, CommissionRule, CommissionScope, RuleState } from "@/types/admin";

const SCOPES: { value: CommissionScope; label: string; hint: string }[] = [
  { value: "DEFAULT", label: "Default", hint: "Applies when no narrower rule matches." },
  { value: "CATEGORY", label: "Category", hint: "Products in one category." },
  { value: "BRAND", label: "Brand", hint: "Products of one brand." },
  { value: "SELLER", label: "Seller", hint: "Everything one seller sells." },
];

function priceRange(min: unknown, max: unknown): string {
  const lo = toAmount(min as string);
  const hi = toAmount(max as string);
  if (lo === null && hi === null) return "Any price";
  if (lo !== null && hi !== null) return `${formatMoney(lo)} – ${formatMoney(hi)}`;
  return lo !== null ? `From ${formatMoney(lo)}` : `Up to ${formatMoney(hi)}`;
}

export function CommissionRulesView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.SETTINGS_MANAGE);
  const canPickTaxonomy = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  const [state, setState] = React.useState<"ALL" | RuleState>(() => {
    const v = (searchParams?.get("state") || "").toUpperCase();
    return RULE_STATE_TABS.some((t) => t.value === v) ? (v as RuleState) : "ACTIVE";
  });
  const [scope, setScope] = React.useState<CommissionScope | "">(() => {
    const v = (searchParams?.get("scope") || "").toUpperCase();
    return SCOPES.some((s) => s.value === v) ? (v as CommissionScope) : "";
  });
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [dialog, setDialog] = React.useState<
    | { kind: "create" }
    | { kind: "edit"; rule: CommissionRule }
    | { kind: "end"; rule: CommissionRule }
    | { kind: "delete"; rule: CommissionRule }
    | null
  >(null);

  useUrlQuerySync("/admin/settings/commission", {
    state: state === "ACTIVE" ? null : state,
    scope,
    page: page > 1 ? page : null,
  });

  const list = useAdminList(canManage ? [state, scope, page, limit].join("|") : null, () =>
    settingsAdminService.listCommissionRules({
      state: state === "ALL" ? undefined : state,
      scope: scope || undefined,
      page,
      limit,
    })
  );

  if (user && !canManage) {
    return <PermissionRequiredCard permission="settings.manage" description="to manage commission rules." />;
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Settings"
        title="Commission Rules"
        description="What Ad2Ship charges per sale. The narrowest matching rule wins (seller, then brand, then category, then default); priority breaks ties."
        actions={
          <>
            <RefreshButton loading={list.loading} onClick={list.reload} />
            <Button type="button" size="sm" onClick={() => setDialog({ kind: "create" })} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New rule
            </Button>
          </>
        }
      />

      <CommissionPreviewCard
        canPickTaxonomy={canPickTaxonomy}
        canPickSeller={canPickSeller}
      />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-col lg:flex-row lg:items-center gap-3">
          <FilterTabGroup
            options={RULE_STATE_TABS}
            value={state}
            onChange={(next) => {
              setState(next);
              setPage(1);
            }}
            ariaLabel="Filter rules by state"
          />
          <FilterSelect
            value={scope}
            onChange={(v) => {
              setScope(v as CommissionScope | "");
              setPage(1);
            }}
            options={SCOPES.map((s) => ({ value: s.value, label: s.label }))}
            allLabel="Any scope"
            ariaLabel="Filter rules by scope"
          />
          <div className="lg:ml-auto">
            <TotalCount total={list.meta.total_items} label="Rules" />
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={Percent} title="No rules" description="No commission rules match this filter." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Applies to</TableHead>
                  <TableHead className="text-right">Commission</TableHead>
                  <TableHead>Selling price</TableHead>
                  <TableHead className="text-right">Priority</TableHead>
                  <TableHead>Valid</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="max-w-[280px]">
                      <div className="text-xs font-semibold text-muted-foreground">{r.scopeLabel}</div>
                      <div className="font-medium whitespace-normal">
                        {r.scope === "DEFAULT" ? "Every sale" : r.target?.name ?? "—"}
                      </div>
                      {r.target?.path && (
                        <div className="text-[11px] text-muted-foreground whitespace-normal">{r.target.path}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div className="font-semibold">{formatPercent(r.commissionPercent)}</div>
                      {toAmount(r.fixedFee) ? (
                        <div className="text-xs text-muted-foreground">+ {formatMoney(r.fixedFee)} fixed</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs">{priceRange(r.minSellingPrice, r.maxSellingPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.priority}</TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {formatValidity(r.effectiveFrom, r.effectiveTo)}
                    </TableCell>
                    <TableCell>
                      <RuleStateBadge state={r.state} />
                    </TableCell>
                    <TableCell className="text-right">
                      <RuleActions
                        state={r.state}
                        onEdit={() => setDialog({ kind: "edit", rule: r })}
                        onEnd={() => setDialog({ kind: "end", rule: r })}
                        onDelete={() => setDialog({ kind: "delete", rule: r })}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="rules"
        />
      )}

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <CommissionRuleDialog
          rule={dialog.kind === "edit" ? dialog.rule : null}
          canPickTaxonomy={canPickTaxonomy}
          canPickSeller={canPickSeller}
          onClose={() => setDialog(null)}
          onSaved={list.reload}
        />
      )}
      {dialog?.kind === "end" && (
        <EndRuleDialog
          title="End commission rule"
          description={`${dialog.rule.scopeLabel}: ${dialog.rule.target?.name ?? "every sale"} · ${formatPercent(dialog.rule.commissionPercent)}`}
          fieldLabel="Stops from"
          defaultHint="The rule no longer applies from the start of this date. Empty: ends now."
          onClose={() => setDialog(null)}
          onEnd={async (effectiveTo) => {
            const res = await settingsAdminService.endCommissionRule(dialog.rule.id, { effectiveTo });
            list.reload();
            return res;
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Delete upcoming rule?"
          description={`${dialog.rule.scopeLabel}: ${dialog.rule.target?.name ?? "every sale"} · ${formatPercent(dialog.rule.commissionPercent)}`}
          submitLabel="Delete rule"
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await settingsAdminService.deleteCommissionRule(dialog.rule.id);
            toast.success(res.message || "Rule deleted.");
            list.reload();
          }}
        />
      )}
    </div>
  );
}

/** Edit and delete only before a rule starts; end it once running. */
export function RuleActions({
  state,
  onEdit,
  onEnd,
  onDelete,
}: {
  state: RuleState;
  onEdit?: () => void;
  onEnd: () => void;
  onDelete: () => void;
}) {
  if (state === "ENDED") return <span className="text-xs text-muted-foreground">Ended</span>;
  return (
    <div className="flex justify-end gap-1">
      {state === "UPCOMING" && onEdit && (
        <Button type="button" size="sm" variant="ghost" onClick={onEdit} aria-label="Edit rule" className="h-8 w-8 p-0">
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
      {state === "ACTIVE" && (
        <Button type="button" size="sm" variant="outline" onClick={onEnd} className="h-8 rounded-lg gap-1 text-xs">
          <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
          End
        </Button>
      )}
      {state === "UPCOMING" && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onDelete}
          aria-label="Delete rule"
          className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

function TargetPicker({
  scope,
  value,
  onChange,
  canPickTaxonomy,
  canPickSeller,
}: {
  scope: CommissionScope;
  value: PickerOption | null;
  onChange: (v: PickerOption | null) => void;
  canPickTaxonomy: boolean;
  canPickSeller: boolean;
}) {
  if (scope === "CATEGORY") {
    return canPickTaxonomy ? (
      <CategoryPicker id="target" value={value} onChange={onChange} />
    ) : (
      <Input id="target" disabled value="Needs catalog.taxonomy.manage" />
    );
  }
  if (scope === "BRAND") {
    return canPickTaxonomy ? (
      <BrandPicker id="target" value={value} onChange={onChange} />
    ) : (
      <Input id="target" disabled value="Needs catalog.taxonomy.manage" />
    );
  }
  if (scope === "SELLER") {
    return canPickSeller ? (
      <SellerPicker id="target" value={value} onChange={onChange} />
    ) : (
      <Input id="target" disabled value="Needs seller.kyc.read" />
    );
  }
  return null;
}

function CommissionRuleDialog({
  rule,
  canPickTaxonomy,
  canPickSeller,
  onClose,
  onSaved,
}: {
  rule: CommissionRule | null;
  canPickTaxonomy: boolean;
  canPickSeller: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = Boolean(rule);
  const [scope, setScope] = React.useState<CommissionScope>(rule?.scope ?? "CATEGORY");
  const [target, setTarget] = React.useState<PickerOption | null>(
    rule?.target ? { id: rule.target.id, label: rule.target.name, sublabel: rule.target.path } : null
  );
  const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const [percent, setPercent] = React.useState(str(rule?.commissionPercent));
  const [fixedFee, setFixedFee] = React.useState(str(rule?.fixedFee));
  const [minPrice, setMinPrice] = React.useState(str(rule?.minSellingPrice));
  const [maxPrice, setMaxPrice] = React.useState(str(rule?.maxSellingPrice));
  const [priority, setPriority] = React.useState(str(rule?.priority));
  const [from, setFrom] = React.useState(rule ? toIndianDateInput(rule.effectiveFrom) : todayInIndia());
  const [to, setTo] = React.useState(rule ? toIndianDateInput(rule.effectiveTo) : "");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? "Edit upcoming rule" : "New commission rule"}
      description={editing ? `${rule!.scopeLabel}: ${rule!.target?.name ?? "every sale"}` : undefined}
      submitLabel={editing ? "Save changes" : "Create rule"}
      size="lg"
      notice={
        editing
          ? "Only rules that have not started can be edited. Scope and target are fixed."
          : "Two rules for the same target and price range cannot overlap in time."
      }
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!percent.trim()) errors.commissionPercent = "Commission % is required.";
        else {
          const p = toAmount(percent);
          if (p === null || p < 0 || p > 100) errors.commissionPercent = "Enter 0 to 100.";
        }
        if (!editing && scope !== "DEFAULT" && !target) {
          const field = scope === "CATEGORY" ? "categoryId" : scope === "BRAND" ? "brandId" : "sellerId";
          errors[field] = "Choose what this rule applies to.";
        }
        if (priority.trim() && !Number.isInteger(Number(priority))) errors.priority = "Enter a whole number.";
        if (from && to && to < from) errors.effectiveTo = "End date must be on or after the start date.";
        if (Object.keys(errors).length) throw clientValidationError(errors);

        const body: CommissionRuleInput = {
          commissionPercent: percent.trim(),
          fixedFee: fixedFee.trim() || undefined,
          minSellingPrice: minPrice.trim() || undefined,
          maxSellingPrice: maxPrice.trim() || undefined,
          priority: priority.trim() ? Number(priority) : undefined,
          effectiveFrom: from || undefined,
          effectiveTo: to || undefined,
        };

        if (editing) {
          const res = await settingsAdminService.updateCommissionRule(rule!.id, body);
          toast.success(res.message || "Rule updated.");
        } else {
          const res = await settingsAdminService.createCommissionRule({
            ...body,
            scope,
            categoryId: scope === "CATEGORY" ? target?.id : undefined,
            brandId: scope === "BRAND" ? target?.id : undefined,
            sellerId: scope === "SELLER" ? target?.id : undefined,
          });
          toast.success(res.message || "Rule created.");
        }
        onSaved();
      }}
    >
      {!editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Scope" name="scope" required hint={SCOPES.find((s) => s.value === scope)?.hint}>
            <Select
              value={scope}
              onValueChange={(v) => {
                setScope(v as CommissionScope);
                setTarget(null);
              }}
            >
              <SelectTrigger id="scope" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCOPES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          {scope !== "DEFAULT" && (
            <FormField
              label={SCOPES.find((s) => s.value === scope)?.label ?? "Target"}
              name={scope === "CATEGORY" ? "categoryId" : scope === "BRAND" ? "brandId" : "sellerId"}
              required
            >
              <TargetPicker
                scope={scope}
                value={target}
                onChange={setTarget}
                canPickTaxonomy={canPickTaxonomy}
                canPickSeller={canPickSeller}
              />
            </FormField>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Commission %" name="commissionPercent" required>
          <Input id="commissionPercent" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} placeholder="12.5" />
        </FormField>
        <FormField label="Fixed fee (₹)" name="fixedFee" hint="Added to the percentage.">
          <Input id="fixedFee" inputMode="decimal" value={fixedFee} onChange={(e) => setFixedFee(e.target.value)} />
        </FormField>
        <FormField label="Priority" name="priority" hint="Higher wins a tie.">
          <Input id="priority" inputMode="numeric" value={priority} onChange={(e) => setPriority(e.target.value)} />
        </FormField>
        <FormField label="Min selling price (₹)" name="minSellingPrice">
          <Input id="minSellingPrice" inputMode="decimal" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
        </FormField>
        <FormField label="Max selling price (₹)" name="maxSellingPrice">
          <Input id="maxSellingPrice" inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
        </FormField>
        <div />
        <FormField label="Starts on" name="effectiveFrom" hint="Indian date.">
          <Input id="effectiveFrom" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Stops from" name="effectiveTo" hint="No longer applies from this date. Empty: no end.">
          <Input id="effectiveTo" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </FormField>
      </div>
    </FormDialog>
  );
}

function CommissionPreviewCard({
  canPickTaxonomy,
  canPickSeller,
}: {
  canPickTaxonomy: boolean;
  canPickSeller: boolean;
}) {
  const [price, setPrice] = React.useState("");
  const [seller, setSeller] = React.useState<PickerOption | null>(null);
  const [brand, setBrand] = React.useState<PickerOption | null>(null);
  const [category, setCategory] = React.useState<PickerOption | null>(null);
  const [at, setAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<CommissionPreview | null>(null);
  const [error, setError] = React.useState<AdminApiError | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!price.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await settingsAdminService.previewCommission({
        sellingPrice: price.trim(),
        sellerId: seller?.id,
        brandId: brand?.id,
        categoryId: category?.id,
        at: at || undefined,
      });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(parseAdminApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Try a sale
        </span>
      }
      description="See which rule a sale would use and what commission it pays."
    >
      <form onSubmit={run} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label htmlFor="preview-price" className="text-[11px] text-muted-foreground">
              Selling price (₹) *
            </Label>
            <Input id="preview-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="999" />
          </div>
          {canPickSeller && (
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Seller</Label>
              <SellerPicker value={seller} onChange={setSeller} placeholder="Any" />
            </div>
          )}
          {canPickTaxonomy && (
            <>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Brand</Label>
                <BrandPicker value={brand} onChange={setBrand} placeholder="Any" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Category</Label>
                <CategoryPicker value={category} onChange={setCategory} levels={["ARTICLE_TYPE"]} placeholder="Any" />
              </div>
            </>
          )}
          <div className="space-y-1">
            <Label htmlFor="preview-at" className="text-[11px] text-muted-foreground">
              On date
            </Label>
            <Input id="preview-at" type="date" value={at} onChange={(e) => setAt(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={busy || !price.trim()} className="gap-1.5 rounded-lg">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Calculate
          </Button>
          {result && (
            <p className="text-sm">
              {result.commission === null ? (
                <span className="text-amber-700 dark:text-amber-400">No rule applies to this sale.</span>
              ) : (
                <>
                  Commission <strong className="tabular-nums">{formatMoney(result.commission)}</strong> on{" "}
                  {formatMoney(result.sellingPrice)}
                  {result.rule && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {result.rule.scopeLabel} rule
                      {result.rule.target ? ` (${result.rule.target.name})` : ""},{" "}
                      {formatPercent(result.rule.commissionPercent)}
                      {toAmount(result.rule.fixedFee) ? ` + ${formatMoney(result.rule.fixedFee)}` : ""}
                    </span>
                  )}
                </>
              )}
            </p>
          )}
        </div>
        {error && <ErrorBanner error={error} />}
      </form>
    </SectionCard>
  );
}
