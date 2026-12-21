"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ExternalLink,
  RotateCcw,
  Save,
  Truck,
  Zap,
} from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/context/UserContext";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { getFieldErrorsMap, parseAdminApiError } from "@/lib/admin-api";
import { formatMoney } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { DeliveryType } from "@/types/admin";
import type { HomeDeliverySetting } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import {
  parseRupeeAmountInput,
  validateDeliverySettingsClient,
  type DeliverySettingFormRow,
} from "../homepage-rules";
import { buildSaveDeliverySettingsPayload } from "../homepage-serializers";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  useClientMounted,
} from "./homepage-shared";

const ORDERED_TYPES: DeliveryType[] = ["STANDARD", "SAME_DAY"];

function serverSettingsToForm(settings: HomeDeliverySetting[]): DeliverySettingFormRow[] {
  const byType = new Map(settings.map((s) => [s.deliveryType, s]));
  return ORDERED_TYPES.map((deliveryType) => {
    const existing = byType.get(deliveryType);
    const minStr =
      existing && existing.minOrderValue !== null && existing.minOrderValue !== undefined
        ? String(existing.minOrderValue)
        : "";
    const freeStr =
      existing && existing.freeDeliveryAbove !== null && existing.freeDeliveryAbove !== undefined
        ? String(existing.freeDeliveryAbove)
        : "";
    return {
      deliveryType,
      minOrderValue: minStr,
      freeDeliveryAbove: freeStr,
      message: existing?.message ?? "",
    };
  });
}

export function DeliverySettingsView() {
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE);
  const canReadCheckout = hasAdminPermission(user, ADMIN_PERMISSIONS.CHECKOUT_READ);

  const query = useAdminQuery<{ data: { settings: HomeDeliverySetting[] } }>(
    mounted && canRead ? "homepages:delivery-settings" : null,
    () => homepagesAdminService.getDeliverySettings()
  );

  const serverSettings = React.useMemo(() => query.data?.data.settings ?? [], [query.data]);
  const serverRows = React.useMemo(() => serverSettingsToForm(serverSettings), [serverSettings]);
  const [editedRows, setEditedRows] = React.useState<DeliverySettingFormRow[] | null>(null);
  const rows = editedRows ?? serverRows;
  const dirty = editedRows !== null;
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = React.useState(false);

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
        description="to inspect homepage delivery settings."
      />
    );
  }

  const updateField = (
    type: DeliveryType,
    field: "minOrderValue" | "freeDeliveryAbove" | "message",
    value: string
  ) => {
    setEditedRows((prev) =>
      (prev ?? serverRows).map((r) => (r.deliveryType === type ? { ...r, [field]: value } : r))
    );
  };

  const resetForm = () => {
    setEditedRows(null);
    setErrors({});
  };

  const openSaveReview = () => {
    const nextErrors = validateDeliverySettingsClient(rows);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Fix the highlighted delivery fields before saving.");
      return;
    }
    setConfirmOpen(true);
  };

  const byTypeUpdatedAt = new Map(serverSettings.map((s) => [s.deliveryType, s.updatedAt]));

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-12 max-w-[1600px] mx-auto">
      <HomepageBreadcrumbs
        items={[
          { label: "Homepage", href: "/admin/homepages" },
          { label: "Delivery Settings" },
        ]}
      />

      <AdminPageHeader
        title="Homepage Delivery Settings"
        description="Minimum order and free-delivery threshold messaging surfaced across both App and Website homepages."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canReadCheckout && (
              <Button type="button" size="sm" variant="outline" asChild className="gap-1.5 rounded-lg">
                <Link href="/admin/settings/checkout">
                  Checkout Rules
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
            <RefreshButton
              loading={query.loading}
              onClick={() => {
                if (dirty) {
                  toast.info("Save or reset your unsaved changes before reloading.");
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
                    onClick={resetForm}
                    className="gap-1.5 rounded-lg"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={!dirty}
                  onClick={openSaveReview}
                  className="gap-1.5 rounded-lg"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save Shared Settings
                </Button>
              </>
            )}
          </div>
        }
      />

      <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        <AlertTitle className="text-xs font-semibold">Shared delivery thresholds</AlertTitle>
        <AlertDescription className="text-xs">
          These settings take effect immediately across both Flutter App and Website, and may
          affect checkout calculations. Delivery fees, COD rules, GST, warehouse capacity, opening
          hours and pincode serviceability remain in Checkout Rules and Warehouse settings.
        </AlertDescription>
      </Alert>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {query.loading && !query.data ? (
        <ListSkeleton />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {rows.map((row) => {
            const isSameDay = row.deliveryType === "SAME_DAY";
            const minErr = errors[`${row.deliveryType}.minOrderValue`];
            const freeErr = errors[`${row.deliveryType}.freeDeliveryAbove`];
            const msgErr = errors[`${row.deliveryType}.message`];
            const updatedAt = byTypeUpdatedAt.get(row.deliveryType);

            return (
              <Card key={row.deliveryType} className="border-border/80 bg-card shadow-xs">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        {isSameDay ? (
                          <Zap className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Truck className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <CardTitle className="text-base">
                          {isSameDay ? "Same-day / Quick Drop" : "Standard Delivery"}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {isSameDay
                            ? "Pincode serviceability, opening hours and daily capacity are governed by warehouses."
                            : "Default marketplace shipping mode across serviceable pincodes."}
                        </CardDescription>
                      </div>
                    </div>
                  </div>
                  {updatedAt && (
                    <p className="text-[11px] text-muted-foreground pt-1">
                      Last saved: {formatIstDateTime(updatedAt)}
                    </p>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`min-${row.deliveryType}`}
                      className="text-xs font-semibold"
                    >
                      Minimum Order Value (INR)
                    </Label>
                    <Input
                      id={`min-${row.deliveryType}`}
                      type="text"
                      inputMode="decimal"
                      disabled={!canManage}
                      value={row.minOrderValue}
                      onChange={(e) =>
                        updateField(row.deliveryType, "minOrderValue", e.target.value)
                      }
                      placeholder="Leave blank for no minimum threshold"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      0–10,00,000 rupees (max 2 decimals). Blank = unset (null); 0 = ₹0 threshold.
                    </p>
                    {minErr && <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{minErr}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`free-${row.deliveryType}`}
                      className="text-xs font-semibold"
                    >
                      Free Delivery Above (INR)
                    </Label>
                    <Input
                      id={`free-${row.deliveryType}`}
                      type="text"
                      inputMode="decimal"
                      disabled={!canManage}
                      value={row.freeDeliveryAbove}
                      onChange={(e) =>
                        updateField(row.deliveryType, "freeDeliveryAbove", e.target.value)
                      }
                      placeholder="Leave blank for no free-delivery threshold"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Used by homepage badges and checkout threshold prompts.
                    </p>
                    {freeErr && <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{freeErr}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor={`msg-${row.deliveryType}`}
                      className="text-xs font-semibold"
                    >
                      Shopper Banner Message (max 120 chars)
                    </Label>
                    <Textarea
                      id={`msg-${row.deliveryType}`}
                      rows={2}
                      maxLength={120}
                      disabled={!canManage}
                      value={row.message}
                      onChange={(e) => updateField(row.deliveryType, "message", e.target.value)}
                      placeholder="Optional delivery note shown on homepage..."
                    />
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Leave blank to clear custom message.</span>
                      <span>{row.message.length}/120</span>
                    </div>
                    {msgErr && <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{msgErr}</p>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {confirmOpen && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmOpen(false)}
          title="Update Shared Delivery Settings?"
          description="Confirm full values for both Standard and Same-day modes."
          submitLabel="Confirm & Save"
          tone="warning"
          size="md"
          notice="Saving submits both STANDARD and SAME_DAY rows with complete fields so nothing is cleared unintentionally."
          onSubmit={async () => {
            try {
              const payload = buildSaveDeliverySettingsPayload(rows);
              const res = await homepagesAdminService.saveDeliverySettings(payload);
              toast.success(res.message || "Delivery settings updated.");
              setEditedRows(null);
              setConfirmOpen(false);
              setErrors({});
              query.reload();
            } catch (err) {
              const fieldMap = getFieldErrorsMap(parseAdminApiError(err));
              if (Object.keys(fieldMap).length > 0) {
                setErrors((prev) => ({ ...prev, ...fieldMap }));
              }
              throw err;
            }
          }}
        >
          <div className="space-y-2.5 text-xs">
            {rows.map((r) => {
              const min = parseRupeeAmountInput(r.minOrderValue).value;
              const free = parseRupeeAmountInput(r.freeDeliveryAbove).value;
              return (
                <div
                  key={r.deliveryType}
                  className="rounded-lg border border-border/80 bg-muted/30 p-3 space-y-1"
                >
                  <p className="font-semibold">
                    {r.deliveryType === "SAME_DAY" ? "Same-day / Quick Drop" : "Standard Delivery"}
                  </p>
                  <p>
                    Min order:{" "}
                    <span className="font-medium">
                      {min === null ? "No threshold (null)" : formatMoney(min)}
                    </span>{" "}
                    · Free above:{" "}
                    <span className="font-medium">
                      {free === null ? "No threshold (null)" : formatMoney(free)}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Message: {r.message.trim() || "Cleared (null)"}
                  </p>
                </div>
              );
            })}
          </div>
        </FormDialog>
      )}
    </div>
  );
}
