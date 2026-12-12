"use client";

import * as React from "react";
import { toast } from "sonner";
import { Landmark, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { clientValidationError } from "@/lib/admin-api";
import { formatDate, formatDateTime, formatPercent, toAmount, todayInIndia } from "@/lib/admin-format";
import { settingsAdminService } from "@/features/admin/settings/api.service";
import { RuleStateBadge, formatValidity } from "./settings-shared";
import type { StatutoryRate, StatutoryRateCode } from "@/types/admin";

const CODES: { value: StatutoryRateCode; label: string; hint: string }[] = [
  { value: "GST_TCS", label: "GST TCS", hint: "Collected by the marketplace under GST Act section 52." },
  { value: "TDS_194O", label: "TDS 194-O", hint: "Deducted under Income-tax Act section 194-O." },
];

export function StatutoryRatesView() {
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.SETTINGS_MANAGE);
  const [code, setCode] = React.useState<"ALL" | StatutoryRateCode>("ALL");
  const [dialog, setDialog] = React.useState<
    { kind: "create" } | { kind: "delete"; rate: StatutoryRate } | null
  >(null);

  const query = useAdminQuery(canManage ? `rates:${code}` : null, () =>
    settingsAdminService
      .listStatutoryRates({ code: code === "ALL" ? undefined : code })
      .then((r) => r.data.rates ?? [])
  );
  const rates = query.data ?? [];

  if (user && !canManage) {
    return <PermissionRequiredCard permission="settings.manage" description="to manage TCS / TDS rates." />;
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow="Settings"
        title="TCS / TDS Rates"
        description="Rates deducted from seller payouts. Adding a new rate ends the previous rate of the same kind the day before."
        actions={
          <>
            <RefreshButton loading={query.loading} onClick={query.reload} />
            <Button type="button" size="sm" onClick={() => setDialog({ kind: "create" })} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New rate
            </Button>
          </>
        }
      />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5">
          <FilterTabGroup
            options={[{ value: "ALL" as const, label: "All" }, ...CODES.map((c) => ({ value: c.value, label: c.label }))]}
            value={code}
            onChange={setCode}
            ariaLabel="Filter by rate type"
          />
        </CardContent>
      </Card>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {query.loading && !query.data ? (
          <ListSkeleton rows={4} />
        ) : rates.length === 0 ? (
          <ListEmpty icon={Landmark} title="No rates" description="No TCS or TDS rate has been set." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rate</TableHead>
                  <TableHead className="text-right">Percent</TableHead>
                  <TableHead>Valid</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rates.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.codeLabel}</TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">{formatPercent(r.ratePercent)}</TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {formatValidity(r.effectiveFrom, r.effectiveTo)}
                    </TableCell>
                    <TableCell>
                      <RuleStateBadge state={r.state} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[240px] whitespace-normal">
                      {r.note || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTime(r.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.state === "UPCOMING" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setDialog({ kind: "delete", rate: r })}
                          aria-label={`Delete upcoming ${r.codeLabel} rate`}
                          className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {dialog?.kind === "create" && (
        <StatutoryRateDialog
          defaultCode={code === "ALL" ? "GST_TCS" : code}
          onClose={() => setDialog(null)}
          onSaved={query.reload}
        />
      )}
      {dialog?.kind === "delete" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title={`Delete upcoming ${dialog.rate.codeLabel} rate?`}
          description={`${formatPercent(dialog.rate.ratePercent)} from ${formatDate(dialog.rate.effectiveFrom)}`}
          submitLabel="Delete rate"
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await settingsAdminService.deleteStatutoryRate(dialog.rate.id);
            toast.success(res.message || "Rate deleted.");
            query.reload();
          }}
        />
      )}
    </div>
  );
}

function StatutoryRateDialog({
  defaultCode,
  onClose,
  onSaved,
}: {
  defaultCode: StatutoryRateCode;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [code, setCode] = React.useState<StatutoryRateCode>(defaultCode);
  const [rate, setRate] = React.useState("");
  const [from, setFrom] = React.useState(todayInIndia());
  const [note, setNote] = React.useState("");

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="New TCS / TDS rate"
      submitLabel="Add rate"
      notice="It must start after the latest rate of the same kind. That rate then ends the day before this one starts."
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        const r = toAmount(rate);
        if (!rate.trim()) errors.ratePercent = "Rate is required.";
        else if (r === null || r < 0 || r > 100) errors.ratePercent = "Enter 0 to 100.";
        if (!from) errors.effectiveFrom = "Start date is required.";
        if (Object.keys(errors).length) throw clientValidationError(errors);
        const res = await settingsAdminService.createStatutoryRate({
          code,
          ratePercent: rate.trim(),
          effectiveFrom: from,
          note: note.trim() || undefined,
        });
        toast.success(res.message || "Rate added.");
        onSaved();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Type" name="code" required hint={CODES.find((c) => c.value === code)?.hint} className="sm:col-span-3">
          <Select value={code} onValueChange={(v) => setCode(v as StatutoryRateCode)}>
            <SelectTrigger id="code" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CODES.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Rate %" name="ratePercent" required>
          <Input id="ratePercent" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="0.5" />
        </FormField>
        <FormField label="Starts on" name="effectiveFrom" required>
          <Input id="effectiveFrom" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
      </div>
      <FormField label="Note" name="note">
        <Textarea id="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notification / circular reference" />
      </FormField>
    </FormDialog>
  );
}
