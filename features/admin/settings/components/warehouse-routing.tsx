"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ErrorBanner } from "@/components/admin/error-banner";
import { RefreshButton } from "@/components/admin/list-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { notifyAdminApiError } from "@/lib/admin-api";
import { settingsAdminService } from "../api.service";

export function WarehouseRouting() {
  const { data, setData, loading, error, reload } = useAdminQuery("routing-history", async () =>
    (await settingsAdminService.getRoutingHistory()).data
  );
  const [saving, setSaving] = useState(false);
  if (error) return <ErrorBanner error={error} onRetry={reload} />;
  if (!data) return <p role="status">Loading warehouse routing…</p>;
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Warehouse routing</h2>
          <RefreshButton loading={loading || saving} onClick={reload} />
        </div>
        <p className="text-sm text-muted-foreground">
          When two warehouses from the same seller offer equivalent delivery, prefer the one
          with fewer late packages. This applies only when each warehouse has packing history.
          Enter 1–365 days of history, or 0 to turn this preference off.
        </p>
        <form
          key={data.standardDays + "-" + data.quickDays}
          className="flex flex-wrap items-end gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving || loading) return;
            const form = new FormData(e.currentTarget);
            setSaving(true);
            try {
              const saved = await settingsAdminService.saveRoutingHistory({
                standardDays: Number(form.get("standardDays")),
                quickDays: Number(form.get("quickDays")),
              });
              setData(() => saved.data);
              toast.success(saved.message);
            } catch (err) {
              notifyAdminApiError(err);
            } finally {
              setSaving(false);
            }
          }}
        >
          {(["standardDays", "quickDays"] as const).map((name) => (
            <label key={name} className="flex flex-col gap-1.5 text-sm font-medium">
              {name === "standardDays" ? "Standard (days)" : "Quick Drop (days)"}
              <Input name={name} type="number" min={0} max={365} step={1} required
                disabled={saving || loading} defaultValue={data[name]} />
            </label>
          ))}
          <Button type="submit" disabled={loading || saving}>
            {saving ? "Saving…" : "Save routing"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
