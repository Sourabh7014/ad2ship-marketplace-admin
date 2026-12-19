"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy } from "lucide-react";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { clientValidationError } from "@/lib/admin-api";
import type {
  HomeBannerDetail,
  HomeBannerRow,
  HomeMedia,
  HomeOption,
  HomePlatform,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import {
  preserveOrBuildIstIso,
  toIstDateTimeLocalInput,
} from "../homepage-dates";
import { BANNER_THEMES, validateBannerClient } from "../homepage-rules";
import {
  bannerToFormState,
  buildCreateBannerPayload,
  buildUpdateBannerPatch,
  linkToActionInput,
  type BannerFormState,
} from "../homepage-serializers";
import { HomeActionBuilder } from "./home-action-builder";
import { HomepageImageField, HomepageOptionPicker, PlatformBadge } from "./homepage-shared";

const NO_THEME = "__none__";

export function BannerFormDialog({
  banner,
  cloneFrom,
  defaultPlatform = "APP",
  onClose,
  onSaved,
  onCreateCopy,
}: {
  banner: HomeBannerDetail | null;
  cloneFrom?: HomeBannerRow | HomeBannerDetail | null;
  defaultPlatform?: HomePlatform;
  onClose: () => void;
  onSaved: (saved: HomeBannerDetail) => void;
  onCreateCopy?: (source: HomeBannerDetail) => void;
}) {
  const editing = banner !== null;
  const seed = banner ?? cloneFrom ?? null;

  const [form, setForm] = React.useState<BannerFormState>(() => {
    if (seed) {
      const base = bannerToFormState(seed);
      return cloneFrom && !banner
        ? { ...base, name: `Copy of ${base.name}`.slice(0, 120), isActive: true }
        : base;
    }
    return {
      platform: defaultPlatform,
      name: "",
      tag: "",
      offerPrefix: "",
      title: "",
      highlight: "",
      subtitle: "",
      ctaLabel: "",
      theme: "",
      altText: "",
      imageId: null,
      mobileImageId: null,
      campaignId: null,
      action: null,
      startsAt: null,
      endsAt: null,
      isActive: true,
    };
  });

  const [imageMedia, setImageMedia] = React.useState<HomeMedia | null>(() => seed?.image ?? null);
  const [mobileMedia, setMobileMedia] = React.useState<HomeMedia | null>(() =>
    seed?.platform === "WEB" ? (seed.mobileImage ?? null) : null
  );
  const [campaignOption, setCampaignOption] = React.useState<HomeOption | null>(() =>
    seed?.campaign
      ? { id: seed.campaign.id, label: seed.campaign.name, sublabel: null, imageUrl: null }
      : null
  );
  const [startsAtLocal, setStartsAtLocal] = React.useState(() =>
    toIstDateTimeLocalInput(seed?.startsAt)
  );
  const [endsAtLocal, setEndsAtLocal] = React.useState(() =>
    toIstDateTimeLocalInput(seed?.endsAt)
  );

  const isLocked = Boolean(
    banner?.usedBy?.some((u) => u.state === "LIVE" || u.state === "SCHEDULED")
  );
  const isWeb = form.platform === "WEB";

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={
        editing
          ? `Edit Banner: ${banner.name}`
          : cloneFrom
            ? `Create Copy of ${cloneFrom.name}`
            : "New Homepage Banner"
      }
      description={
        editing
          ? "Platform stays fixed after creation. Changes apply immediately wherever this banner appears in drafts."
          : "Upload an image, configure copy, optional link, and IST schedule window."
      }
      submitLabel={editing ? "Save Changes" : "Create Banner"}
      size="xl"
      notice={
        isLocked ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-start gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
              <span>
                This banner is on a <strong>Live or Scheduled</strong> homepage. Only its Active toggle can be saved directly; editing images or text will be rejected unless you create a copy and publish it.
              </span>
            </span>
            {onCreateCopy && banner && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onCreateCopy(banner)}
                className="h-7 px-2.5 text-[11px] gap-1 shrink-0"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                Create Copy Instead
              </Button>
            )}
          </div>
        ) : undefined
      }
      onSubmit={async () => {
        const startsAt = startsAtLocal
          ? preserveOrBuildIstIso(seed?.startsAt, startsAtLocal)
          : null;
        const endsAt = endsAtLocal
          ? preserveOrBuildIstIso(seed?.endsAt, endsAtLocal)
          : null;

        if (startsAtLocal && !startsAt) {
          throw clientValidationError({ startsAt: "Enter a valid start date and time." });
        }
        if (endsAtLocal && !endsAt) {
          throw clientValidationError({ endsAt: "Enter a valid end date and time." });
        }

        const nextState: BannerFormState = {
          ...form,
          imageId: imageMedia?.id ?? null,
          mobileImageId: isWeb ? (mobileMedia?.id ?? null) : null,
          theme: isWeb ? form.theme : "",
          startsAt,
          endsAt,
        };

        const errors = validateBannerClient(nextState);
        if (Object.keys(errors).length > 0) {
          throw clientValidationError(errors);
        }

        if (editing && banner) {
          const patch = buildUpdateBannerPatch(banner, nextState);
          if (Object.keys(patch).length === 0) {
            toast.info("No changes to save.");
            return;
          }
          const res = await homepagesAdminService.updateBanner(banner.id, patch);
          toast.success(res.message || "Banner updated.");
          onSaved(res.data);
        } else {
          const body = buildCreateBannerPayload(nextState);
          const res = await homepagesAdminService.createBanner(body);
          toast.success(res.message || "Banner created.");
          onSaved(res.data);
        }
      }}
    >
      <div className="space-y-4">
        {/* Platform & internal name */}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Platform"
            name="platform"
            required
            hint={editing ? "Platform cannot be changed after creation." : "Banners belong strictly to App or Website."}
          >
            {editing ? (
              <div className="h-9 flex items-center px-3 rounded-lg border border-border bg-muted/40">
                <PlatformBadge platform={form.platform} />
              </div>
            ) : (
              <Select
                value={form.platform}
                onValueChange={(v) => {
                  const nextPlatform = v as HomePlatform;
                  setForm((prev) => ({
                    ...prev,
                    platform: nextPlatform,
                    theme: nextPlatform === "APP" ? "" : prev.theme,
                    mobileImageId: nextPlatform === "APP" ? null : prev.mobileImageId,
                  }));
                  if (nextPlatform === "APP") setMobileMedia(null);
                }}
              >
                <SelectTrigger id="platform" className="h-9 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[70]">
                  <SelectItem value="APP">Flutter App (APP)</SelectItem>
                  <SelectItem value="WEB">Customer Website (WEB)</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>

          <FormField
            label="Internal Name (Admin only)"
            name="name"
            required
            hint="2 to 120 characters. Helps editors find this banner in pickers."
          >
            <Input
              id="name"
              value={form.name}
              maxLength={120}
              placeholder="e.g. Festive Sarees Hero Slide 1"
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </FormField>
        </div>

        {/* Media uploads */}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="" name="imageId">
            <HomepageImageField
              label={isWeb ? "Desktop / Primary Image" : "Banner Image"}
              required
              clearable={false}
              value={imageMedia}
              initialMedia={seed?.image ?? null}
              onChange={(media) => {
                setImageMedia(media);
                setForm((prev) => ({ ...prev, imageId: media?.id ?? null }));
              }}
            />
          </FormField>

          {isWeb && (
            <FormField label="" name="mobileImageId">
              <HomepageImageField
                label="Mobile Browser Image (Optional)"
                value={mobileMedia}
                initialMedia={seed?.mobileImage ?? null}
                onChange={(media) => {
                  setMobileMedia(media);
                  setForm((prev) => ({ ...prev, mobileImageId: media?.id ?? null }));
                }}
                hint="Website only. Optional portrait/compact image for narrow mobile screens."
              />
            </FormField>
          )}
        </div>

        {/* Copy fields */}
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Tag" name="tag" hint="Max 40 chars, e.g. Festive edit">
            <Input
              id="tag"
              value={form.tag}
              maxLength={40}
              onChange={(e) => setForm((prev) => ({ ...prev, tag: e.target.value }))}
            />
          </FormField>
          <FormField label="Offer Prefix" name="offerPrefix" hint='Max 20 chars, e.g. "Up to" or "Min."'>
            <Input
              id="offerPrefix"
              value={form.offerPrefix}
              maxLength={20}
              onChange={(e) => setForm((prev) => ({ ...prev, offerPrefix: e.target.value }))}
            />
          </FormField>
          <FormField label="Highlight" name="highlight" hint='Max 40 chars, e.g. "60% Off"'>
            <Input
              id="highlight"
              value={form.highlight}
              maxLength={40}
              onChange={(e) => setForm((prev) => ({ ...prev, highlight: e.target.value }))}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Title" name="title" hint="Required unless Image Description (altText) is provided. Max 120 chars.">
            <Input
              id="title"
              value={form.title}
              maxLength={120}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </FormField>
          <FormField label="Image Description (Alt Text)" name="altText" hint="Required if Title is empty. Accessibility text, max 200 chars.">
            <Input
              id="altText"
              value={form.altText}
              maxLength={200}
              onChange={(e) => setForm((prev) => ({ ...prev, altText: e.target.value }))}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Subtitle" name="subtitle" hint="Max 200 characters.">
            <Textarea
              id="subtitle"
              value={form.subtitle}
              maxLength={200}
              rows={2}
              onChange={(e) => setForm((prev) => ({ ...prev, subtitle: e.target.value }))}
            />
          </FormField>
          <div className="space-y-4">
            <FormField label="CTA Button Label" name="ctaLabel" hint='Max 40 chars, e.g. "Shop now"'>
              <Input
                id="ctaLabel"
                value={form.ctaLabel}
                maxLength={40}
                onChange={(e) => setForm((prev) => ({ ...prev, ctaLabel: e.target.value }))}
              />
            </FormField>
            {isWeb && (
              <FormField label="Website Theme" name="theme" hint="Optional component palette for Website banners.">
                <Select
                  value={form.theme || NO_THEME}
                  onValueChange={(v) =>
                    setForm((prev) => ({ ...prev, theme: v === NO_THEME ? "" : v }))
                  }
                >
                  <SelectTrigger id="theme" className="h-9 rounded-lg">
                    <SelectValue placeholder="Default look" />
                  </SelectTrigger>
                  <SelectContent className="z-[70]">
                    <SelectItem value={NO_THEME}>Default look</SelectItem>
                    {BANNER_THEMES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}
          </div>
        </div>

        {/* Campaign & schedule */}
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Tie to Campaign (Optional)" name="campaignId" hint="Shows banner only while that campaign runs.">
            <HomepageOptionPicker
              id="campaignId"
              optionType="campaign"
              value={campaignOption}
              placeholder="Always show (no campaign)"
              onChange={(opt) => {
                setCampaignOption(opt);
                setForm((prev) => ({ ...prev, campaignId: opt?.id ?? null }));
              }}
            />
          </FormField>

          <FormField label="Starts At (IST)" name="startsAt" hint="Leave empty to start immediately.">
            <Input
              id="startsAt"
              type="datetime-local"
              value={startsAtLocal}
              onChange={(e) => setStartsAtLocal(e.target.value)}
            />
          </FormField>

          <FormField label="Ends At (IST)" name="endsAt" hint="Leave empty for no end time.">
            <Input
              id="endsAt"
              type="datetime-local"
              value={endsAtLocal}
              onChange={(e) => setEndsAtLocal(e.target.value)}
            />
          </FormField>
        </div>

        {/* Destination link */}
        <HomeActionBuilder
          value={form.action ?? linkToActionInput(seed?.action)}
          onChange={(action) => setForm((prev) => ({ ...prev, action }))}
          label="Tap Destination Link (Optional)"
        />

        <SwitchField
          label="Active"
          description="Turning a banner off hides it from live homepages immediately (within cache TTL)."
          name="isActive"
          checked={form.isActive}
          onCheckedChange={(checked) => setForm((prev) => ({ ...prev, isActive: checked }))}
        />
      </div>
    </FormDialog>
  );
}
