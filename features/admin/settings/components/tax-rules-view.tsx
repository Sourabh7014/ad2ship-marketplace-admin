"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Calculator, Loader2, Plus, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton, SearchInput, TotalCount } from "@/components/admin/list-kit";
import { SectionCard } from "@/components/admin/detail-kit";
import useDebounce from "@/hooks/use-debounce";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { clientValidationError, parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { formatMoney, formatPercent, toAmount, todayInIndia } from "@/lib/admin-format";
import { settingsAdminService } from "@/features/admin/settings/api.service";
import { RuleActions } from "./commission-rules-view";
import { EndRuleDialog, RuleStateBadge, formatValidity } from "./settings-shared";
import type { TaxPreview, TaxRule } from "@/types/admin";

function unitRange(min: unknown, max: unknown): string {
  const lo = toAmount(min as string);
  const hi = toAmount(max as string);
  if (lo === null && hi === null) return "Any price";
  if (lo !== null && hi !== null) return `${formatMoney(lo)} – ${formatMoney(hi)}`;
  return lo !== null ? `From ${formatMoney(lo)}` : `Up to ${formatMoney(hi)}`;
}

export function TaxRulesView() {
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.SETTINGS_MANAGE);
  const [search, setSearch] = React.useState(searchParams?.get("hsnPrefix") || "");
  const hsnPrefix = useDebounce(search.replace(/\D/g, ""), 350);
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [dialog, setDialog] = React.useState<
    { kind: "create" } | { kind: "end"; rule: TaxRule } | { kind: "delete"; rule: TaxRule } | null
  >(null);

  useUrlQuerySync("/admin/settings/tax", { hsnPrefix, page: page > 1 ? page : null });

  const list = useAdminList(canManage ? [hsnPrefix, page, limit].join("|") : null, () =>
    settingsAdminService.listTaxRules({ hsnPrefix: hsnPrefix || undefined, page, limit })
  );

  if (user && !canManage) {
    return <PermissionRequiredCard permission="settings.manage" description="to manage GST rules." />;
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Settings"
        title="GST Rules"
        description="GST rate by HSN prefix and unit-price slab. The longest matching prefix applies."
        actions={
          <>
            <RefreshButton loading={list.loading} onClick={list.reload} />
            <Button type="button" size="sm" onClick={() => setDialog({ kind: "create" })} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New GST rule
            </Button>
          </>
        }
      />

      <TaxPreviewCard />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v.replace(/\D/g, ""));
              setPage(1);
            }}
            placeholder="Filter by HSN prefix…"
            maxLength={8}
          />
          <div className="sm:ml-auto">
            <TotalCount total={list.meta.total_items} label="Rules" />
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={ReceiptText} title="No GST rules" description="No rules match this filter." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>HSN prefix</TableHead>
                  <TableHead className="text-right">GST</TableHead>
                  <TableHead>Unit price</TableHead>
                  <TableHead>Valid (both days included)</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono font-semibold">{r.hsnPrefix}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">{formatPercent(r.gstRatePercent)}</TableCell>
                    <TableCell className="text-xs">{unitRange(r.minUnitPrice, r.maxUnitPrice)}</TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {formatValidity(r.effectiveFrom, r.effectiveTo)}
                    </TableCell>
                    <TableCell>
                      <RuleStateBadge state={r.state} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[220px] whitespace-normal">
                      {r.note || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <RuleActions
                        state={r.state}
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

      {dialog?.kind === "create" && (
        <TaxRuleDialog onClose={() => setDialog(null)} onSaved={list.reload} />
      )}
      {dialog?.kind === "end" && (
        <EndRuleDialog
          title="End GST rule"
          description={`HSN ${dialog.rule.hsnPrefix} · ${formatPercent(dialog.rule.gstRatePercent)}`}
          fieldLabel="Last day"
          defaultHint="The rule still applies on this day. Empty: today."
          onClose={() => setDialog(null)}
          onEnd={async (effectiveTo) => {
            const res = await settingsAdminService.endTaxRule(dialog.rule.id, { effectiveTo });
            list.reload();
            return res;
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title="Delete upcoming GST rule?"
          description={`HSN ${dialog.rule.hsnPrefix} · ${formatPercent(dialog.rule.gstRatePercent)}`}
          submitLabel="Delete rule"
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await settingsAdminService.deleteTaxRule(dialog.rule.id);
            toast.success(res.message || "Rule deleted.");
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function TaxRuleDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [hsnPrefix, setHsnPrefix] = React.useState("");
  const [rate, setRate] = React.useState("");
  const [from, setFrom] = React.useState(todayInIndia());
  const [to, setTo] = React.useState("");
  const [minPrice, setMinPrice] = React.useState("");
  const [maxPrice, setMaxPrice] = React.useState("");
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="New GST rule"
      submitLabel="Create rule"
      size="lg"
      notice="Rules for the same HSN prefix and price slab cannot overlap in time. To change a running rate, end the old rule and create a new one."
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!/^\d{2,8}$/.test(hsnPrefix)) errors.hsnPrefix = "Enter 2 to 8 digits.";
        const r = toAmount(rate);
        if (!rate.trim()) errors.gstRatePercent = "GST rate is required.";
        else if (r === null || r < 0 || r > 100) errors.gstRatePercent = "Enter 0 to 100.";
        if (!from) errors.effectiveFrom = "Start date is required.";
        if (from && to && to < from) errors.effectiveTo = "Last day must be on or after the start date.";
        if (Object.keys(errors).length) throw clientValidationError(errors);
        const res = await settingsAdminService.createTaxRule({
          hsnPrefix,
          gstRatePercent: rate.trim(),
          effectiveFrom: from,
          effectiveTo: to || undefined,
          minUnitPrice: minPrice.trim() || undefined,
          maxUnitPrice: maxPrice.trim() || undefined,
          note: note.trim() || undefined,
        });
        toast.success(res.message || "GST rule created.");
        onSaved();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="HSN prefix" name="hsnPrefix" required hint="2 to 8 digits, e.g. 6109.">
          <Input
            id="hsnPrefix"
            inputMode="numeric"
            maxLength={8}
            value={hsnPrefix}
            onChange={(e) => setHsnPrefix(e.target.value.replace(/\D/g, ""))}
            className="font-mono"
          />
        </FormField>
        <FormField label="GST rate %" name="gstRatePercent" required>
          <Input id="gstRatePercent" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="5" />
        </FormField>
        <div />
        <FormField label="Min unit price (₹)" name="minUnitPrice">
          <Input id="minUnitPrice" inputMode="decimal" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
        </FormField>
        <FormField label="Max unit price (₹)" name="maxUnitPrice">
          <Input id="maxUnitPrice" inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
        </FormField>
        <div />
        <FormField label="Starts on" name="effectiveFrom" required>
          <Input id="effectiveFrom" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Last day" name="effectiveTo" hint="Included. Empty: no end.">
          <Input id="effectiveTo" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </FormField>
      </div>
      <FormField label="Note" name="note">
        <Textarea id="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notification no. / reason" />
      </FormField>
    </FormDialog>
  );
}

function TaxPreviewCard() {
  const [hsnCode, setHsnCode] = React.useState("");
  const [unitPrice, setUnitPrice] = React.useState("");
  const [on, setOn] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<TaxPreview | null>(null);
  const [error, setError] = React.useState<AdminApiError | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hsnCode || !unitPrice.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await settingsAdminService.previewTax({
        hsnCode,
        unitPrice: unitPrice.trim(),
        on: on || undefined,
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
          Check a rate
        </span>
      }
      description="Which GST rate applies to an HSN code at a unit price."
    >
      <form onSubmit={run} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label htmlFor="tp-hsn" className="text-[11px] text-muted-foreground">HSN code *</Label>
            <Input
              id="tp-hsn"
              inputMode="numeric"
              maxLength={8}
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value.replace(/\D/g, ""))}
              className="font-mono"
              placeholder="61091000"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tp-price" className="text-[11px] text-muted-foreground">Unit price (₹) *</Label>
            <Input id="tp-price" inputMode="decimal" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="999" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tp-on" className="text-[11px] text-muted-foreground">On date</Label>
            <Input id="tp-on" type="date" value={on} onChange={(e) => setOn(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={busy || !hsnCode || !unitPrice.trim()} className="gap-1.5 rounded-lg">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Check
          </Button>
          {result && (
            <p className="text-sm">
              {result.gstRatePercent === null ? (
                <span className="text-amber-700 dark:text-amber-400">No GST rule matches.</span>
              ) : (
                <>
                  GST <strong className="tabular-nums">{formatPercent(result.gstRatePercent)}</strong>
                  {result.rule && (
                    <span className="text-muted-foreground">
                      {" "}
                      · rule for HSN {result.rule.hsnPrefix}, {unitRange(result.rule.minUnitPrice, result.rule.maxUnitPrice).toLowerCase()}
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
