"use client";

import * as React from "react";
import { toast } from "sonner";
import { WarehouseRouting } from "./warehouse-routing";
import { Zap } from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useUser } from "@/context/UserContext";
import { QuickDropAvailabilityCard } from "@/features/admin/delivery/components/quick-drop-availability";
import { QuickDropLimitsCard } from "@/features/admin/delivery/components/quick-drop-limits";
import { settingsAdminService } from "@/features/admin/settings/api.service";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { notifyAdminApiError } from "@/lib/admin-api";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";

const subscribeNoop = () => () => {};

/** One switch for quick (same-day) delivery everywhere (off asks first), and its time and limits. */
export function QuickDeliveryView() {
  const { user } = useUser();
  // The admin cookie is only available in the browser.
  const mounted = React.useSyncExternalStore(subscribeNoop, () => true, () => false);
  const canManage = mounted && hasAdminPermission(user, ADMIN_PERMISSIONS.SETTINGS_MANAGE);
  const [confirmOff, setConfirmOff] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [revision, setRevision] = React.useState(0);

  const query = useAdminQuery(canManage ? "settings:same-day-delivery" : null, () =>
    settingsAdminService.getSameDayDelivery().then((r) => r.data)
  );
  const isOn = query.data?.isEnabled ?? false;
  // Also before the signed-in admin is known, so the server draws the same thing.
  const firstLoad = !query.data && !query.error;

  if (mounted && user && !canManage) {
    return (
      <PermissionRequiredCard
        permission="settings.manage"
        description="to check availability and manage quick delivery."
      />
    );
  }

  const save = async (isEnabled: boolean) => {
    const res = await settingsAdminService.setSameDayDelivery(isEnabled);
    query.setData(() => res.data);
    toast.success(res.message);
  };

  const switchOn = async () => {
    setSaving(true);
    try {
      await save(true);
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow="Settings"
        title="Quick Delivery"
        description="Same-day delivery (Quick Drop) for the seller panel, the website and the app."
        actions={<RefreshButton loading={query.loading && !firstLoad} onClick={query.reload} />}
      />

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {firstLoad ? (
        <ListSkeleton />
      ) : (
        query.data && (
          <Card className="border-border/80 bg-card shadow-xs">
            <CardContent className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Zap className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="quick-delivery" className="text-sm font-semibold">
                    Quick delivery is {isOn ? "on" : "off"}
                  </label>
                  <p id="quick-delivery-hint" className="text-xs text-muted-foreground">
                    {isOn
                      ? "Sellers can request it for their warehouses, and shoppers can order it where it is available."
                      : "It is hidden from sellers and shoppers, and no new quick orders are taken. Warehouse approvals, pincodes and fees are kept."}
                  </p>
                </div>
              </div>
              <Switch
                id="quick-delivery"
                aria-describedby="quick-delivery-hint"
                checked={isOn}
                disabled={saving}
                onCheckedChange={(next) => (next ? void switchOn() : setConfirmOff(true))}
              />
            </CardContent>
          </Card>
        )
      )}

      {canManage && query.data && (
        <>
          <WarehouseRouting />
          <QuickDropAvailabilityCard key={String(isOn) + revision} />
          <QuickDropLimitsCard isDeliveryOn={isOn} onSaved={() => setRevision((n) => n + 1)} />
        </>
      )}

      {confirmOff && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmOff(false)}
          title="Switch quick delivery off?"
          description="This takes effect at once, for everybody."
          submitLabel="Switch off"
          tone="warning"
          size="sm"
          onSubmit={async () => {
            await save(false);
            setConfirmOff(false);
          }}
        >
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
            <li>It disappears from the seller panel, the website and the app.</li>
            <li>New quick orders are refused, also from carts that already chose it.</li>
            <li>Quick orders that are already placed go on and must still be delivered.</li>
          </ul>
        </FormDialog>
      )}
    </div>
  );
}
