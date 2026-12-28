"use client";

import * as React from "react";
import Link from "next/link";
import { CircleCheck, CircleAlert, Search } from "lucide-react";
import { SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser } from "@/context/UserContext";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { QuickDropAvailability, QuickDropCheck } from "@/types/delivery";
import { quickDropService } from "../api.service";
import { issueLabels, nextStep, parseCheck } from "../availability";
import { RiderFormDialog } from "./rider-form-dialog";

const checkedTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short",
  hour: "numeric", minute: "2-digit", second: "2-digit",
});

function AvailabilityResult({ report, onAdded }: { report: QuickDropAvailability; onAdded: () => void }) {
  const { user } = useUser();
  const [adding, setAdding] = React.useState(false);
  const canManageRiders = hasAdminPermission(user, ADMIN_PERMISSIONS.DELIVERY_MANAGE);
  const canManageWarehouses = hasAdminPermission(user, ADMIN_PERMISSIONS.WAREHOUSE_SAME_DAY_MANAGE);
  const { riders, issue, hasCoordinates, etaEnabled } = report;
  const advice = nextStep(report);

  return (
    <div className="space-y-4 border-t pt-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          {issue ? (
            <CircleAlert className="size-4 shrink-0 text-amber-600" aria-hidden />
          ) : (
            <CircleCheck className="size-4 shrink-0 text-emerald-600" aria-hidden />
          )}
          {report.pincode} · {issue ? issueLabels[issue] : "Products available"}
        </div>
        <p className="text-xs text-muted-foreground">
          {hasCoordinates ? "PIN and location" : "PIN only"} · {checkedTime.format(new Date(report.checkedAt))} IST
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/50 p-3 sm:grid-cols-4">
        {[
          ["Products in stock", report.inStockProducts],
          ["Visible to shoppers", report.visibleProducts],
          ["Riders on duty", riders.onDuty],
          [`Fresh GPS (≤ ${report.locationValidSeconds}s)`, riders.fresh],
        ].map(([label, count]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1">
        {advice && <p>{advice}</p>}
        <p className="text-xs text-muted-foreground">
          System-wide riders · {riders.registered} registered · {riders.active} active · Delivery time check {etaEnabled ? "on" : "off"}.
          {etaEnabled && !hasCoordinates && " Add delivery coordinates to check travel time."}
        </p>
      </div>

      {report.warehouses.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {report.warehouses.map((w) => (
            <li key={w.code} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0">
                <p className="break-words font-medium">{w.name} <span className="text-xs text-muted-foreground">· {w.code}</span></p>
                <p className="text-xs text-muted-foreground">
                  {w.products === null || w.units === null
                    ? "Stock not checked"
                    : `${w.products} products · ${w.units} sellable units`}
                </p>
              </div>
              <span className="text-xs font-medium">
                {w.issue ? issueLabels[w.issue] : w.etaMinutes == null ? "Available" : `Available · ${w.etaMinutes} min`}
              </span>
            </li>
          ))}
        </ul>
      )}

      {(canManageRiders || canManageWarehouses) && (
        <div className="flex flex-wrap gap-2">
          {canManageRiders && (
            <>
              {issue === "QUICK_BUSY" && riders.registered === 0 && (
                <Button type="button" size="sm" onClick={() => setAdding(true)}>Add rider</Button>
              )}
              <Button size="sm" variant="outline" asChild><Link href="/admin/riders">View riders</Link></Button>
            </>
          )}
          {canManageWarehouses && (
            <Button size="sm" variant="outline" asChild><Link href="/admin/warehouses">View warehouses</Link></Button>
          )}
        </div>
      )}
      {adding && canManageRiders && (
        <RiderFormDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onAdded(); }} />
      )}
    </div>
  );
}

export function QuickDropAvailabilityCard() {
  const [error, setError] = React.useState("");
  const [input, setInput] = React.useState<QuickDropCheck | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const query = useAdminQuery(input ? String(attempt) : null, async () => {
    if (!input) return null;
    return (await quickDropService.checkAvailability(input)).data;
  });
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "");
    const parsed = parseCheck(value("pincode"), value("latitude"), value("longitude"));
    if (typeof parsed === "string") {
      setError(parsed);
      setInput(null);
      return;
    }
    setError("");
    setInput(parsed);
    setAttempt((n) => n + 1);
  }

  return (
    <SectionCard
      title="Check Quick Drop availability"
      description="Compare stock with the number of products shoppers can see under the saved delivery settings. Add both coordinates to check a specific address."
      contentClassName="space-y-4"
    >
      <form
        onSubmit={submit}
        onChange={() => { setInput(null); setError(""); }}
        className="grid grid-cols-2 items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]"
        autoComplete="off"
      >
        <div className="col-span-2 space-y-2 md:col-span-1">
          <Label htmlFor="quick-pin">Delivery PIN</Label>
          <Input id="quick-pin" name="pincode" inputMode="numeric" placeholder="302003" aria-required="true" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="quick-lat">Latitude</Label>
          <Input id="quick-lat" name="latitude" inputMode="decimal" placeholder="Optional" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="quick-lng">Longitude</Label>
          <Input id="quick-lng" name="longitude" inputMode="decimal" placeholder="Optional" />
        </div>
        <Button type="submit" className="col-span-2 md:col-span-1" disabled={query.loading}>
          <Search aria-hidden />{query.loading ? "Checking…" : "Check PIN"}
        </Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      <div aria-live="polite" aria-busy={query.loading} className="empty:hidden">
        {query.data && !query.loading && !query.error && (
          <AvailabilityResult report={query.data} onAdded={query.reload} />
        )}
      </div>
    </SectionCard>
  );
}
