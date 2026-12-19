"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clientValidationError } from "@/lib/admin-api";
import type { DeliveryType } from "@/types/admin";
import type {
  HomeCampaignDetail,
  HomeOption,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import {
  fromIstDateTimeLocalInput,
  nowIstDateTimeLocalInput,
  preserveOrBuildIstIso,
  toIstDateTimeLocalInput,
} from "../homepage-dates";
import { validateCampaignClient } from "../homepage-rules";
import {
  buildCreateCampaignPayload,
  buildUpdateCampaignPatch,
  campaignToFormState,
  type CampaignFormState,
} from "../homepage-serializers";
import { HomepageOptionPicker } from "./homepage-shared";

const DELIVERY_OPTIONS: { value: DeliveryType; label: string }[] = [
  { value: "STANDARD", label: "Standard delivery" },
  { value: "SAME_DAY", label: "Same-day / Quick Drop" },
];

export function CampaignFormDialog({
  campaign,
  onClose,
  onSaved,
}: {
  campaign: HomeCampaignDetail | null;
  onClose: () => void;
  onSaved: (saved: HomeCampaignDetail) => void;
}) {
  const editing = campaign !== null;

  const [form, setForm] = React.useState<CampaignFormState>(() => {
    if (campaign) return campaignToFormState(campaign);
    return {
      name: "",
      collectionId: null,
      startsAt: null,
      endsAt: null,
      deliveryTypes: [],
      minDiscountPercent: "",
      priority: "0",
      isActive: true,
    };
  });

  const [collectionOption, setCollectionOption] = React.useState<HomeOption | null>(() =>
    campaign?.collection
      ? { id: campaign.collection.id, label: campaign.collection.name, sublabel: null, imageUrl: null }
      : null
  );

  const [startsAtLocal, setStartsAtLocal] = React.useState(() =>
    campaign ? toIstDateTimeLocalInput(campaign.startsAt) : nowIstDateTimeLocalInput()
  );
  const [endsAtLocal, setEndsAtLocal] = React.useState(() =>
    campaign ? toIstDateTimeLocalInput(campaign.endsAt) : ""
  );

  const inLiveOrScheduledUse = Boolean(
    campaign?.usedBy.some((u) => u.state === "LIVE" || u.state === "SCHEDULED")
  );

  const toggleDeliveryType = (type: DeliveryType, checked: boolean) => {
    setForm((prev) => {
      const next = checked
        ? Array.from(new Set([...prev.deliveryTypes, type]))
        : prev.deliveryTypes.filter((t) => t !== type);
      return { ...prev, deliveryTypes: next };
    });
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit campaign: ${campaign.name}` : "Create Homepage Campaign"}
      description="Merchandising time windows over curated or rule-based collections."
      submitLabel={editing ? "Save Changes" : "Create Campaign"}
      size="lg"
      notice={
        campaign?.isLive || inLiveOrScheduledUse
          ? "Immediate impact: this campaign is used in live or scheduled homepages. Edits apply immediately on active storefronts."
          : "Homepage campaigns control merchandising windows only. They do not create coupon discounts, alter product prices or sign seller agreements."
      }
      onSubmit={async () => {
        const nextStartsAt = preserveOrBuildIstIso(
          campaign?.startsAt ?? null,
          startsAtLocal
        );
        const nextEndsAt = preserveOrBuildIstIso(
          campaign?.endsAt ?? null,
          endsAtLocal
        );

        const nextForm: CampaignFormState = {
          ...form,
          startsAt: nextStartsAt,
          endsAt: nextEndsAt,
        };

        const errs = validateCampaignClient({
          name: nextForm.name,
          collectionId: nextForm.collectionId,
          startsAt: nextForm.startsAt,
          endsAt: nextForm.endsAt,
          minDiscountPercent: nextForm.minDiscountPercent,
          priority: nextForm.priority,
        });
        if (Object.keys(errs).length > 0) {
          throw clientValidationError(errs);
        }

        if (editing) {
          const patch = buildUpdateCampaignPatch(campaign, nextForm);
          if (Object.keys(patch).length === 0) {
            toast.info("No changes to save.");
            onClose();
            return;
          }
          const res = await homepagesAdminService.updateCampaign(campaign.id, patch);
          toast.success(res.message || "Homepage campaign updated.");
          onSaved(res.data);
          return;
        }

        const payload = buildCreateCampaignPayload(nextForm);
        const res = await homepagesAdminService.createCampaign(payload);
        toast.success(res.message || "Homepage campaign created.");
        onSaved(res.data);
      }}
    >
      {inLiveOrScheduledUse && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            Referenced by {campaign?.usedBy.length} homepage section(s). Changing the window,
            collection or active state updates live shoppers immediately.
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Campaign Name" name="name" required className="sm:col-span-2">
          <Input
            id="name"
            value={form.name}
            maxLength={120}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Festive Kurtas Spotlight"
          />
        </FormField>

        <FormField
          label="Collection"
          name="collectionId"
          required
          className="sm:col-span-2"
          hint="Only products in this collection (filtered optionally by minimum discount below) appear in campaign sections."
        >
          <HomepageOptionPicker
            optionType="collection"
            value={collectionOption}
            onChange={(opt) => {
              setCollectionOption(opt);
              setForm((f) => ({ ...f, collectionId: opt?.id ?? null }));
            }}
            placeholder="Search collections..."
          />
        </FormField>

        <FormField label="Start Date & Time (IST)" name="startsAt" required>
          <Input
            id="startsAt"
            type="datetime-local"
            value={startsAtLocal}
            onChange={(e) => {
              const v = e.target.value;
              setStartsAtLocal(v);
              setForm((f) => ({ ...f, startsAt: fromIstDateTimeLocalInput(v) }));
            }}
          />
        </FormField>

        <FormField label="End Date & Time (IST)" name="endsAt" required>
          <Input
            id="endsAt"
            type="datetime-local"
            value={endsAtLocal}
            onChange={(e) => {
              const v = e.target.value;
              setEndsAtLocal(v);
              setForm((f) => ({ ...f, endsAt: fromIstDateTimeLocalInput(v) }));
            }}
          />
        </FormField>

        <FormField
          label="Minimum Discount (%)"
          name="minDiscountPercent"
          hint="Optional 1–99%. Further narrows products in the selected collection."
        >
          <Input
            id="minDiscountPercent"
            type="number"
            min={1}
            max={99}
            step={1}
            value={form.minDiscountPercent}
            onChange={(e) =>
              setForm((f) => ({ ...f, minDiscountPercent: e.target.value }))
            }
            placeholder="Optional (no extra threshold)"
          />
        </FormField>

        <FormField
          label="Priority (0–1000)"
          name="priority"
          hint="Higher number wins when a Campaign-source section leaves its campaign unpinned."
        >
          <Input
            id="priority"
            type="number"
            min={0}
            max={1000}
            step={1}
            value={form.priority}
            onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
          />
        </FormField>
      </div>

      <div className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-3">
        <p className="text-xs font-semibold text-foreground">Delivery Scope</p>
        <p className="text-xs text-muted-foreground">
          Leave both unchecked to run on both Standard and Same-day delivery homepages.
        </p>
        <div className="flex flex-wrap gap-4 pt-1">
          {DELIVERY_OPTIONS.map((opt) => {
            const checked = form.deliveryTypes.includes(opt.value);
            return (
              <Label
                key={opt.value}
                className="flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(v) => toggleDeliveryType(opt.value, v === true)}
                />
                {opt.label}
              </Label>
            );
          })}
        </div>
      </div>

      <SwitchField
        label="Campaign active"
        description="Inactive campaigns will not serve products even within their scheduled IST window."
        checked={form.isActive}
        onCheckedChange={(checked) => setForm((f) => ({ ...f, isActive: checked }))}
      />
    </FormDialog>
  );
}
