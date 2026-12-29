"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Loader2, MapPinned, Save } from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import {
  getFieldErrorsMap,
  isAdminApiError,
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { warehouseAdminService } from "@/features/admin/warehouses/api.service";
import type { AdminWarehouse, DeliveryType, ServiceArea } from "@/types/admin";

interface ServiceAreasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouse: AdminWarehouse | null;
}

const PINCODE_REGEX = /^\d{6}$/;

function parsePincodes(raw: string): { valid: string[]; invalid: string[] } {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const validSet = new Set<string>();
  const invalidSet = new Set<string>();
  for (const token of tokens) {
    if (PINCODE_REGEX.test(token)) {
      validSet.add(token);
    } else {
      invalidSet.add(token);
    }
  }
  return {
    valid: Array.from(validSet),
    invalid: Array.from(invalidSet),
  };
}

/** Same-day has no hours of its own: it runs on the seller's opening and closing time. */
const DEFAULT_TAT = "48";

function getDefaultsForType(list: ServiceArea[], type: DeliveryType) {
  const filtered = list.filter((a) => a.deliveryType === type);
  if (filtered.length > 0) {
    return {
      tatHours: String(filtered[0].tatHours ?? DEFAULT_TAT),
      partnerCode: filtered[0].partnerCode || "",
      codAllowed: filtered[0].codAllowed,
      cost: filtered[0].fulfillmentCost == null ? "" : String(filtered[0].fulfillmentCost),
      pincodesInput: filtered.map((a) => a.pincode).join(", "),
    };
  }
  return {
    tatHours: DEFAULT_TAT,
    partnerCode: "",
    codAllowed: true,
    cost: "",
    pincodesInput: "",
  };
}

function ServiceAreasBody({
  warehouse,
  onClose,
  saving,
  setSaving,
}: {
  warehouse: AdminWarehouse;
  onClose: () => void;
  saving: boolean;
  setSaving: (v: boolean) => void;
}) {
  const initialType: DeliveryType =
    warehouse.sameDay.status === "APPROVED" ? "SAME_DAY" : "STANDARD";

  const [deliveryType, setDeliveryType] =
    React.useState<DeliveryType>(initialType);
  const [refreshTick, setRefreshTick] = React.useState(0);
  const requestKey = `${warehouse.id}:${refreshTick}`;

  const [settled, setSettled] = React.useState<{
    key: string;
    areas: ServiceArea[];
    error: AdminApiError | null;
  } | null>(null);

  const [tatHours, setTatHours] = React.useState(DEFAULT_TAT);
  const [partnerCode, setPartnerCode] = React.useState("");
  const [codAllowed, setCodAllowed] = React.useState(true);
  const [cost, setCost] = React.useState("");
  const [pincodesInput, setPincodesInput] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );
  const [saveError, setSaveError] = React.useState<AdminApiError | null>(null);

  const applyDefaults = React.useCallback(
    (list: ServiceArea[], type: DeliveryType) => {
      const defaults = getDefaultsForType(list, type);
      setTatHours(defaults.tatHours);
      setPartnerCode(defaults.partnerCode);
      setCodAllowed(defaults.codAllowed);
      setCost(defaults.cost);
      setPincodesInput(defaults.pincodesInput);
      setFieldErrors({});
      setSaveError(null);
    },
    []
  );

  React.useEffect(() => {
    let active = true;

    warehouseAdminService
      .getServiceAreas(warehouse.id)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setSettled({ key: requestKey, areas: list, error: null });
        applyDefaults(list, deliveryType);
      })
      .catch((err) => {
        if (!active) return;
        setSettled({
          key: requestKey,
          areas: [],
          error: parseAdminApiError(err),
        });
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouse.id, requestKey]);

  const loading = settled?.key !== requestKey;
  const areas = settled?.areas ?? [];
  const loadError = settled?.key === requestKey ? settled.error : null;

  const isSameDayApproved = warehouse.sameDay.status === "APPROVED";
  const isSameDay = deliveryType === "SAME_DAY";
  const sameDayLocked = isSameDay && !isSameDayApproved;
  const parsed = parsePincodes(pincodesInput);

  const handleTabChange = (val: string) => {
    const next = val as DeliveryType;
    setDeliveryType(next);
    applyDefaults(areas, next);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    // The dialog can be opened from the delivery limits form.
    e.stopPropagation();
    if (sameDayLocked) return;

    const nextErrors: Record<string, string> = {};
    const tat = Number(tatHours);
    if (!isSameDay && (!Number.isInteger(tat) || tat < 1 || tat > 240)) {
      nextErrors.tatHours = "TAT hours must be an integer between 1 and 240.";
    }
    if (partnerCode.trim().length > 40) {
      nextErrors.partnerCode = "Partner code cannot exceed 40 characters.";
    }
    const costAmount = cost.trim() ? Number(cost) : undefined;
    if (
      costAmount !== undefined &&
      !(/^\d+(\.\d{1,2})?$/.test(cost.trim()) && costAmount <= 100000)
    ) {
      nextErrors.fulfillmentCost =
        "Enter an amount from 0 to 1,00,000 with at most 2 decimals.";
    }
    if (parsed.invalid.length > 0) {
      nextErrors.pincodes = `Invalid 6-digit pincode(s): ${parsed.invalid.slice(0, 5).join(", ")}${parsed.invalid.length > 5 ? "..." : ""}`;
    } else if (parsed.valid.length < 1 || parsed.valid.length > 5000) {
      nextErrors.pincodes = "Provide between 1 and 5000 valid 6-digit pincodes.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaveError(null);
    setSaving(true);
    try {
      const res = await warehouseAdminService.putServiceAreas(warehouse.id, {
        deliveryType,
        ...(isSameDay ? {} : { tatHours: tat }),
        ...(partnerCode.trim() ? { partnerCode: partnerCode.trim() } : {}),
        codAllowed,
        ...(costAmount === undefined ? {} : { fulfillmentCost: costAmount }),
        pincodes: parsed.valid,
      });
      toast.success(
        res.message || `${res.data.pincodes} ${deliveryType} pincode(s) saved.`
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      const apiErr = notifyAdminApiError(err);
      if (isAdminApiError(err)) {
        setFieldErrors(getFieldErrorsMap(err));
      }
      setSaveError(apiErr);
    } finally {
      setSaving(false);
    }
  };

  const standardCount = areas.filter((a) => a.deliveryType === "STANDARD").length;
  const sameDayCount = areas.filter((a) => a.deliveryType === "SAME_DAY").length;

  return (
    <Tabs value={deliveryType} onValueChange={handleTabChange} className="space-y-4">
      <TabsList className="grid grid-cols-2 w-full">
        <TabsTrigger value="STANDARD" className="text-xs font-bold">
          Standard ({standardCount})
        </TabsTrigger>
        <TabsTrigger value="SAME_DAY" className="text-xs font-bold">
          Same-Day ({sameDayCount})
        </TabsTrigger>
      </TabsList>

      {loadError && (
        <ErrorBanner
          error={loadError}
          onRetry={() => setRefreshTick((t) => t + 1)}
        />
      )}

      {loading ? (
        <div className="space-y-3 py-4">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          {sameDayLocked && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Same-day delivery is currently{" "}
                <strong>{warehouse.sameDay.statusLabel}</strong>. Approve same-day delivery for this warehouse first before saving <code>SAME_DAY</code> service areas.
              </span>
            </div>
          )}

          {saveError && <ErrorBanner error={saveError} />}

          <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/20 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-300">
            Saving replaces the entire pincode list for <strong>{deliveryType}</strong>. Omitted PIN codes are deleted. Paused Quick Drop PIN codes kept in the list stay paused. The other delivery type stays unchanged.
          </div>

          {isSameDay && (
            <p className="text-xs text-muted-foreground">
              Same-day runs on the seller&apos;s hours,{" "}
              <strong className="text-foreground tabular-nums">
                {warehouse.openTime}–{warehouse.closeTime}
              </strong>
              . Orders stop {warehouse.sameDay.handlingMinutes} min before closing, the packing time.
            </p>
          )}

          <div className={`grid gap-3 ${isSameDay ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
            {!isSameDay && (
              <div className="space-y-1.5">
                <Label htmlFor="sa-tat" className="text-xs font-semibold">
                  TAT (Hours) <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="sa-tat"
                  type="number"
                  min={1}
                  max={240}
                  value={tatHours}
                  onChange={(e) => {
                    setTatHours(e.target.value);
                    setFieldErrors((p) => ({ ...p, tatHours: "" }));
                  }}
                  aria-invalid={Boolean(fieldErrors.tatHours)}
                />
                {fieldErrors.tatHours && (
                  <p className="text-xs text-[var(--admin-danger-fg)]">{fieldErrors.tatHours}</p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="sa-partner" className="text-[13px] font-medium text-foreground">
                Partner Code{" "}
                <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="sa-partner"
                maxLength={40}
                disabled={sameDayLocked}
                value={partnerCode}
                onChange={(e) => {
                  setPartnerCode(e.target.value);
                  setFieldErrors((p) => ({ ...p, partnerCode: "" }));
                }}
                placeholder="e.g., SHADOWFAX"
                aria-invalid={Boolean(fieldErrors.partnerCode)}
              />
              {fieldErrors.partnerCode && (
                <p className="text-xs text-[var(--admin-danger-fg)]">{fieldErrors.partnerCode}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-[13px] font-medium text-foreground">COD Allowed</Label>
              <div className="flex items-center gap-2.5 h-9 px-3 rounded-lg border border-input bg-card">
                <Switch
                  checked={codAllowed}
                  disabled={sameDayLocked}
                  onCheckedChange={setCodAllowed}
                />
                <span className="text-xs font-medium">
                  {codAllowed ? "Enabled" : "Prepaid only"}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sa-cost" className="text-[13px] font-medium text-foreground">
              Shipment cost (₹){" "}
              <span className="text-muted-foreground font-normal">(Optional)</span>
            </Label>
            <Input
              id="sa-cost"
              inputMode="decimal"
              className="sm:max-w-[220px]"
              disabled={sameDayLocked}
              value={cost}
              onChange={(e) => {
                setCost(e.target.value);
                setFieldErrors((p) => ({ ...p, fulfillmentCost: "" }));
              }}
              aria-invalid={Boolean(fieldErrors.fulfillmentCost)}
            />
            {fieldErrors.fulfillmentCost ? (
              <p className="text-xs text-[var(--admin-danger-fg)]">{fieldErrors.fulfillmentCost}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                What one shipment from here costs Ad2Ship. Checkout prefers the cheaper
                warehouse when two deliver equally fast. Customers never see it.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="sa-pincodes" className="text-[13px] font-medium text-foreground">
                6-Digit Pincodes <span className="text-[var(--admin-danger-fg)]">*</span>
              </Label>
              <span className="text-xs text-muted-foreground tabular-nums">
                Valid unique: <strong>{parsed.valid.length}</strong> / 5000
              </span>
            </div>
            <Textarea
              id="sa-pincodes"
              rows={5}
              disabled={sameDayLocked}
              value={pincodesInput}
              onChange={(e) => {
                setPincodesInput(e.target.value);
                setFieldErrors((p) => ({ ...p, pincodes: "" }));
              }}
              placeholder="Enter 6-digit pincodes separated by commas, spaces, or newlines (e.g., 302001, 302004, 302015)"
              className="font-mono text-xs"
              aria-invalid={Boolean(fieldErrors.pincodes)}
            />
            {fieldErrors.pincodes && (
              <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                {fieldErrors.pincodes}
              </p>
            )}
          </div>

          {parsed.valid.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Preview ({parsed.valid.length} pincode
                {parsed.valid.length === 1 ? "" : "s"})
              </p>
              <div className="max-h-32 overflow-y-auto flex flex-wrap gap-1.5 p-2.5 rounded-xl border border-border bg-[var(--admin-surface-subtle)]">
                {parsed.valid.slice(0, 120).map((pin) => (
                  <span
                    key={pin}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-card border border-border font-mono text-xs text-foreground"
                  >
                    {pin}
                  </span>
                ))}
                {parsed.valid.length > 120 && (
                  <span className="text-xs text-muted-foreground px-2 py-0.5">
                    +{parsed.valid.length - 120} more
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Close
            </Button>
            <Button
              type="submit"
              disabled={saving || sameDayLocked}
              className="gap-1.5"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save {deliveryType === "SAME_DAY" ? "Same-Day" : "Standard"} Pincodes
            </Button>
          </div>
        </form>
      )}
    </Tabs>
  );
}

export function ServiceAreasDialog({
  open,
  onOpenChange,
  warehouse,
}: ServiceAreasDialogProps) {
  const [saving, setSaving] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPinned className="h-5 w-5 text-primary" />
            Service Areas · {warehouse?.warehouseName || ""}
          </DialogTitle>
          <DialogDescription>
            {warehouse
              ? `${warehouse.code} · ${warehouse.city}, ${warehouse.state} (${warehouse.pincode})`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {open && warehouse && (
          <ServiceAreasBody
            key={warehouse.id}
            warehouse={warehouse}
            onClose={() => onOpenChange(false)}
            saving={saving}
            setSaving={setSaving}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
