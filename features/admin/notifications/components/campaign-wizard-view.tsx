"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Loader2,
  RefreshCw,
  Save,
  Send,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { DetailGrid, InvalidIdCard, SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListSkeleton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import { isOtpRestrictedTemplate } from "@/features/admin/notifications/otp-policy";
import { useAdminQuery } from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import {
  clientValidationError,
  getFieldErrorsMap,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type {
  AudienceSegment,
  AudienceSegmentOption,
  CampaignAudienceInput,
  CampaignEstimate,
  NotificationCampaign,
  NotificationChannel,
  NotificationTemplate,
  UserGender,
} from "@/types/notifications";
import {
  ChannelBadge,
  formatIstDateTime,
  nowIstInputValue,
  TestRecipientBox,
  toIstOffsetIso,
} from "./notifications-shared";

const ALL_GENDER = "__all__";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseCustomList(raw: string, mode: "phones" | "emails") {
  const tokens = raw
    .split(/[\n,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const valid = new Set<string>();
  let invalid = 0;

  for (const token of tokens) {
    if (mode === "emails") {
      const normalized = token.toLowerCase();
      if (normalized.length <= 160 && EMAIL_RE.test(normalized)) valid.add(normalized);
      else invalid += 1;
    } else {
      const digits = token.replace(/\D/g, "").slice(-10);
      if (/^[6-9]\d{9}$/.test(digits)) valid.add(digits);
      else invalid += 1;
    }
  }

  return { valid: [...valid], invalid };
}

export function CampaignWizardView({ campaignId }: { campaignId?: string }) {
  const isNew = !campaignId;
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.campaigns");
  const tc = useTranslations("notifications.common");
  const { user } = useUser();

  const canSend = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_SEND);
  const validId = isNew || isValidUuid(campaignId);

  const campaignQuery = useAdminQuery(
    canSend && !isNew && validId ? `notifications:campaign:${campaignId}` : null,
    () => notificationsAdminService.getCampaign(campaignId!).then((r) => r.data)
  );

  const audiencesQuery = useAdminQuery(canSend ? "notifications:audiences" : null, () =>
    notificationsAdminService.listAudiences().then((r) => r.data.audiences ?? [])
  );

  const templatesQuery = useAdminQuery(
    canSend ? "notifications:templates:all-for-campaigns" : null,
    () =>
      notificationsAdminService
        .listTemplates({ isActive: true, limit: 100 })
        // No OTP templates and nothing using {{otp}}: one-time codes are never campaign content.
        .then((r) => r.items.filter((tpl) => !isOtpRestrictedTemplate(tpl)))
  );

  if (user && !canSend) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_SEND}
        description={tc("permissionSend")}
      />
    );
  }

  if (!validId) {
    return (
      <InvalidIdCard
        backHref="/admin/notifications/campaigns"
        backLabel={tc("back")}
        what="campaign"
      />
    );
  }

  const loading =
    !audiencesQuery.data ||
    !templatesQuery.data ||
    (!isNew && !campaignQuery.data && !campaignQuery.error);

  if (loading && !audiencesQuery.error && !templatesQuery.error) {
    return (
      <div className="p-4 sm:p-6 max-w-[1200px] mx-auto space-y-4">
        <AdminPageHeader
          eyebrow={tn("eyebrow")}
          title={isNew ? t("wizardTitleNew") : t("wizardTitleEdit")}
          backHref="/admin/notifications/campaigns"
          backLabel={t("title")}
        />
        <Card className="py-0">
          <ListSkeleton rows={6} />
        </Card>
      </div>
    );
  }

  if (!isNew && campaignQuery.error && !campaignQuery.data) {
    return (
      <div className="p-4 sm:p-6 max-w-[1200px] mx-auto space-y-4">
        <AdminPageHeader
          eyebrow={tn("eyebrow")}
          title={t("wizardTitleEdit")}
          backHref="/admin/notifications/campaigns"
          backLabel={t("title")}
        />
        <ErrorBanner error={campaignQuery.error} onRetry={campaignQuery.reload} />
      </div>
    );
  }

  if (!isNew && campaignQuery.data && campaignQuery.data.status !== "DRAFT") {
    return (
      <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-4">
        <AdminPageHeader
          eyebrow={tn("eyebrow")}
          title={campaignQuery.data.name}
          backHref={`/admin/notifications/campaigns/${campaignQuery.data.id}`}
          backLabel={tc("back")}
        />
        <Card className="p-6 text-sm text-muted-foreground space-y-3">
          <p>Only draft campaigns can be edited.</p>
          <Button asChild size="sm">
            <Link href={`/admin/notifications/campaigns/${campaignQuery.data.id}`}>
              {tc("open")}
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <CampaignWizardForm
      key={campaignQuery.data?.id ?? "new"}
      initial={campaignQuery.data ?? null}
      audiences={audiencesQuery.data ?? []}
      templates={templatesQuery.data ?? []}
    />
  );
}

function CampaignWizardForm({
  initial,
  audiences,
  templates,
}: {
  initial: NotificationCampaign | null;
  audiences: AudienceSegmentOption[];
  templates: NotificationTemplate[];
}) {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.campaigns");
  const tc = useTranslations("notifications.common");
  const router = useRouter();

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [draftId, setDraftId] = React.useState<string | null>(initial?.id ?? null);

  // Step 1
  const [name, setName] = React.useState(initial?.name ?? "");
  const [channel, setChannel] = React.useState<NotificationChannel>(initial?.channel ?? "EMAIL");
  const [templateId, setTemplateId] = React.useState(initial?.template?.id ?? "");

  // Step 2
  const [segment, setSegment] = React.useState<AudienceSegment>(
    initial?.audience?.segment ?? audiences[0]?.key ?? "ALL"
  );
  const [days, setDays] = React.useState(initial?.audience?.days ? String(initial.audience.days) : "30");
  const [gender, setGender] = React.useState<string>(initial?.audience?.gender ?? "");
  const [includeGuests, setIncludeGuests] = React.useState(
    Boolean(initial?.audience?.includeGuests)
  );
  const [customText, setCustomText] = React.useState(() => {
    if (!initial) return "";
    return initial.channel === "EMAIL"
      ? (initial.audience.emails ?? []).join("\n")
      : (initial.audience.phones ?? []).join("\n");
  });

  // Step 3
  const [sendMode, setSendMode] = React.useState<"now" | "schedule">("now");
  const [scheduleInput, setScheduleInput] = React.useState(() => nowIstInputValue(60));
  const [confirmMode, setConfirmMode] = React.useState<"now" | "schedule" | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<AdminApiError | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const channelTemplates = templates.filter((tpl) => tpl.channel === channel);
  const selectedTemplate = channelTemplates.find((tpl) => tpl.id === templateId) ?? null;
  const selectedSegment = audiences.find((a) => a.key === segment) ?? null;
  const isCustom = segment === "CUSTOM";
  const customMode = channel === "EMAIL" ? "emails" : "phones";
  const parsedCustom = React.useMemo(
    () => parseCustomList(customText, customMode),
    [customText, customMode]
  );

  const buildAudience = React.useCallback((): CampaignAudienceInput | null => {
    const out: CampaignAudienceInput = { segment };
    if (selectedSegment?.needsDays) {
      const d = Number(days);
      if (!Number.isInteger(d) || d < 1 || d > 730) return null;
      out.days = d;
    }
    if (isCustom) {
      if (parsedCustom.valid.length === 0 || parsedCustom.valid.length > 5000) return null;
      if (channel === "EMAIL") out.emails = parsedCustom.valid;
      else out.phones = parsedCustom.valid;
    } else {
      if (gender) out.gender = gender as UserGender;
      if (channel === "PUSH" && segment === "ALL" && includeGuests) {
        out.includeGuests = true;
      }
    }
    return out;
  }, [segment, selectedSegment, days, isCustom, parsedCustom, channel, gender, includeGuests]);

  const audienceForEstimate = React.useMemo(() => buildAudience(), [buildAudience]);
  const debouncedEstimateInput = useDebounce(
    React.useMemo(
      () => (audienceForEstimate ? { channel, audience: audienceForEstimate } : null),
      [channel, audienceForEstimate]
    ),
    350
  );

  const [estimateTick, setEstimateTick] = React.useState(0);
  const [estimateState, setEstimateState] = React.useState<{
    key: string;
    data: CampaignEstimate | null;
    error: AdminApiError | null;
  } | null>(null);

  const estimateKey = debouncedEstimateInput
    ? `${JSON.stringify(debouncedEstimateInput)}#${estimateTick}`
    : "";

  React.useEffect(() => {
    if (!estimateKey || !debouncedEstimateInput) return;
    let cancelled = false;

    notificationsAdminService
      .estimateAudience(debouncedEstimateInput)
      .then((res) => {
        if (!cancelled) setEstimateState({ key: estimateKey, data: res.data, error: null });
      })
      .catch((err) => {
        if (!cancelled)
          setEstimateState({ key: estimateKey, data: null, error: parseAdminApiError(err) });
      });

    return () => {
      cancelled = true;
    };
  }, [estimateKey, debouncedEstimateInput]);

  const estimate = estimateKey && estimateState?.key === estimateKey ? estimateState.data : null;
  const estimateError =
    estimateKey && estimateState?.key === estimateKey ? estimateState.error : null;
  const estimateLoading = Boolean(estimateKey && estimateState?.key !== estimateKey);

  const validateStep1 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Campaign name is required.";
    if (!templateId || !channelTemplates.some((tpl) => tpl.id === templateId)) {
      errs.templateId = "Select an active template for this channel.";
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(clientValidationError(errs));
      return false;
    }
    setError(null);
    return true;
  };

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    if (selectedSegment?.needsDays) {
      const d = Number(days);
      if (!Number.isInteger(d) || d < 1 || d > 730) {
        errs["audience.days"] = "Enter the number of days, from 1 to 730.";
      }
    }
    if (isCustom) {
      if (parsedCustom.valid.length === 0) {
        errs[channel === "EMAIL" ? "audience.emails" : "audience.phones"] =
          channel === "EMAIL"
            ? "Add at least one valid email address."
            : "Add at least one valid 10-digit mobile number.";
      } else if (parsedCustom.valid.length > 5000) {
        errs.audience = t("customListTooMany");
      }
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(clientValidationError(errs));
      return false;
    }
    setError(null);
    return true;
  };

  /** Creates or updates the draft campaign and returns its ID. */
  const persistDraft = async (): Promise<string> => {
    const audience = buildAudience();
    if (!audience) {
      throw clientValidationError({ audience: "Fix audience fields first." });
    }
    if (draftId) {
      const res = await notificationsAdminService.updateCampaign(draftId, {
        name: name.trim(),
        templateId,
        audience,
      });
      return res.data.id;
    }
    const res = await notificationsAdminService.createCampaign({
      name: name.trim(),
      channel,
      templateId,
      audience,
    });
    setDraftId(res.data.id);
    return res.data.id;
  };

  const handleSaveDraft = async () => {
    if (!validateStep1() || !validateStep2() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const id = await persistDraft();
      toast.success(initial || draftId ? t("draftUpdatedToast") : t("draftSavedToast"));
      router.replace(`/admin/notifications/campaigns/${id}`);
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setError(parsed);
      setFieldErrors(getFieldErrorsMap(parsed));
    } finally {
      setSaving(false);
    }
  };

  const handleChannelChange = (next: NotificationChannel) => {
    setChannel(next);
    setTemplateId("");
    setError(null);
  };

  const steps: { id: 1 | 2 | 3; label: string }[] = [
    { id: 1, label: t("step1") },
    { id: 2, label: t("step2") },
    { id: 3, label: t("step3") },
  ];

  const scheduledIso = sendMode === "schedule" ? toIstOffsetIso(scheduleInput) : null;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1100px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={initial ? t("wizardTitleEdit") : t("wizardTitleNew")}
        description={t("wizardDescription")}
        backHref={initial ? `/admin/notifications/campaigns/${initial.id}` : "/admin/notifications/campaigns"}
        backLabel={tc("back")}
      />

      {/* Stepper */}
      <nav aria-label="Campaign steps" className="grid gap-2 sm:grid-cols-3">
        {steps.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id === 1) {
                  setStep(1);
                } else if (s.id === 2 && validateStep1()) {
                  setStep(2);
                } else if (s.id === 3 && validateStep1() && validateStep2()) {
                  setStep(3);
                }
              }}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer",
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : done
                    ? "border-[var(--admin-success-border,#B7DFC5)] bg-[var(--admin-success-bg,#ECF8F0)] text-[var(--admin-success-fg,#146C36)]"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {done && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              <span>{s.label}</span>
            </button>
          );
        })}
      </nav>

      {error && <ErrorBanner error={error} />}

      {/* Step 1: Details & Template */}
      {step === 1 && (
        <SectionCard title={t("step1")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cmp-name" className="text-[13px] font-medium">
                {t("nameLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
              </Label>
              <Input
                id="cmp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("namePlaceholder")}
                maxLength={120}
              />
              {fieldErrors.name && (
                <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">{fieldErrors.name}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cmp-channel" className="text-[13px] font-medium">
                {t("channelLabel")}
              </Label>
              <Select
                value={channel}
                disabled={Boolean(initial || draftId)}
                onValueChange={(v) => handleChannelChange(v as NotificationChannel)}
              >
                <SelectTrigger id="cmp-channel" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EMAIL">{tc("channels.EMAIL")}</SelectItem>
                  <SelectItem value="SMS">{tc("channels.SMS")}</SelectItem>
                  <SelectItem value="PUSH">{tc("channels.PUSH")}</SelectItem>
                </SelectContent>
              </Select>
              {(initial || draftId) && (
                <p className="text-xs text-muted-foreground">{t("channelLockedHint")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cmp-template" className="text-[13px] font-medium">
                {t("templateLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
              </Label>
              <Select value={templateId || "__none__"} onValueChange={(v) => setTemplateId(v === "__none__" ? "" : v)}>
                <SelectTrigger id="cmp-template" className="h-9">
                  <SelectValue placeholder={t("templatePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{t("templatePlaceholder")}</SelectItem>
                  {channelTemplates.map((tpl) => (
                    <SelectItem key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.templateId ? (
                <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                  {fieldErrors.templateId}
                </p>
              ) : channelTemplates.length === 0 ? (
                <p className="text-xs text-[var(--admin-warning-fg,#8A5300)]">
                  {t("noTemplatesForChannel", { channel: tc(`channels.${channel}`) })}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">{t("templateHint")}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-border mt-4">
            <Button
              type="button"
              onClick={() => {
                if (validateStep1()) setStep(2);
              }}
              className="gap-1.5"
            >
              {t("next")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </SectionCard>
      )}

      {/* Step 2: Audience & Estimate */}
      {step === 2 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] items-start">
          <SectionCard title={t("step2")}>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="cmp-segment" className="text-[13px] font-medium">
                  {t("segmentLabel")}
                </Label>
                <Select
                  value={segment}
                  onValueChange={(v) => {
                    setSegment(v as AudienceSegment);
                    setFieldErrors({});
                  }}
                >
                  <SelectTrigger id="cmp-segment" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {audiences.map((a) => (
                      <SelectItem key={a.key} value={a.key}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedSegment?.needsDays && (
                <div className="space-y-1.5">
                  <Label htmlFor="cmp-days" className="text-[13px] font-medium">
                    {t("daysLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                  </Label>
                  <Input
                    id="cmp-days"
                    type="number"
                    min={1}
                    max={730}
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    className="max-w-[160px]"
                  />
                  {fieldErrors["audience.days"] ? (
                    <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                      {fieldErrors["audience.days"]}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">{t("daysHint")}</p>
                  )}
                </div>
              )}

              {!isCustom && (
                <div className="space-y-1.5">
                  <Label htmlFor="cmp-gender" className="text-[13px] font-medium">
                    {t("genderLabel")}
                  </Label>
                  <Select
                    value={gender || ALL_GENDER}
                    onValueChange={(v) => setGender(v === ALL_GENDER ? "" : v)}
                  >
                    <SelectTrigger id="cmp-gender" className="h-9 max-w-[220px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL_GENDER}>{t("genderAll")}</SelectItem>
                      <SelectItem value="MALE">{tc("genders.MALE")}</SelectItem>
                      <SelectItem value="FEMALE">{tc("genders.FEMALE")}</SelectItem>
                      <SelectItem value="OTHER">{tc("genders.OTHER")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {isCustom && (
                <div className="space-y-1.5">
                  <Label htmlFor="cmp-custom" className="text-[13px] font-medium">
                    {channel === "EMAIL"
                      ? t("customListLabelEmails")
                      : t("customListLabelPhones")}{" "}
                    <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                  </Label>
                  <Textarea
                    id="cmp-custom"
                    rows={8}
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder={
                      channel === "EMAIL"
                        ? t("customListPlaceholderEmails")
                        : t("customListPlaceholderPhones")
                    }
                    className="font-mono text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">
                      {t("customListStats", {
                        valid: parsedCustom.valid.length,
                        invalid: parsedCustom.invalid,
                      })}
                    </span>
                    {parsedCustom.valid.length > 5000 && (
                      <span className="font-medium text-[var(--admin-danger-fg,#B91C1C)]">
                        {t("customListTooMany")}
                      </span>
                    )}
                  </div>
                  {(fieldErrors["audience.emails"] || fieldErrors["audience.phones"]) && (
                    <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                      {fieldErrors["audience.emails"] || fieldErrors["audience.phones"]}
                    </p>
                  )}
                </div>
              )}

              {channel === "PUSH" && segment === "ALL" && (
                <label
                  htmlFor="cmp-guests"
                  className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 p-3 cursor-pointer"
                >
                  <Checkbox
                    id="cmp-guests"
                    checked={includeGuests}
                    onCheckedChange={(v) => setIncludeGuests(v === true)}
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-foreground">
                      {t("includeGuestsLabel")}
                    </div>
                    <p className="text-xs text-muted-foreground">{t("includeGuestsHint")}</p>
                  </div>
                </label>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-4 border-t border-border mt-4">
              <Button type="button" variant="outline" onClick={() => setStep(1)} className="gap-1.5">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t("previous")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
                className="gap-1.5"
              >
                {t("next")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </SectionCard>

          {/* Live estimate card */}
          <SectionCard
            title={
              <span className="flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {t("estimateTitle")}
              </span>
            }
            actions={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!audienceForEstimate || estimateLoading}
                onClick={() => setEstimateTick((n) => n + 1)}
                className="h-8 gap-1.5 text-xs"
              >
                <RefreshCw
                  className={cn("h-3 w-3", estimateLoading && "animate-spin")}
                  aria-hidden="true"
                />
                {t("estimateRecount")}
              </Button>
            }
          >
            <div className="space-y-3">
              {estimateError && <ErrorBanner error={estimateError} />}

              {estimateLoading && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>{t("estimateCalculating")}</span>
                </div>
              )}

              {estimate && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-border bg-muted/40 p-4 text-center">
                    <div className="text-3xl font-bold tabular-nums text-foreground">
                      {estimate.recipients.toLocaleString("en-IN")}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {t("estimateRecipients")}
                    </div>
                  </div>
                  {channel === "PUSH" && (
                    <div className="grid grid-cols-2 gap-2 text-center text-xs">
                      <div className="rounded-lg border border-border p-2.5">
                        <div className="text-lg font-semibold tabular-nums">
                          {(estimate.withDevice ?? 0).toLocaleString("en-IN")}
                        </div>
                        <div className="text-muted-foreground">{t("estimateWithDevice")}</div>
                      </div>
                      <div className="rounded-lg border border-border p-2.5">
                        <div className="text-lg font-semibold tabular-nums">
                          {(estimate.guests ?? 0).toLocaleString("en-IN")}
                        </div>
                        <div className="text-muted-foreground">{t("estimateGuests")}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p className="text-xs text-muted-foreground leading-relaxed">{t("estimateHint")}</p>
              {channel === "PUSH" && (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t("estimatePushHint")}
                </p>
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* Step 3: Review, Test & Send/Schedule */}
      {step === 3 && (
        <div className="space-y-5">
          <SectionCard title={t("reviewTitle")}>
            <DetailGrid
              columns={3}
              items={[
                { label: t("nameLabel"), value: name },
                { label: t("channelLabel"), value: <ChannelBadge channel={channel} /> },
                { label: t("templateLabel"), value: selectedTemplate?.name ?? "—" },
                {
                  label: t("segmentLabel"),
                  value: selectedSegment
                    ? selectedSegment.label.replace("N days", `${days} days`)
                    : segment,
                },
                {
                  label: t("estimateRecipients"),
                  value: estimate ? (
                    <span className="tabular-nums font-bold">
                      {estimate.recipients.toLocaleString("en-IN")}
                    </span>
                  ) : estimateLoading ? (
                    t("estimateCalculating")
                  ) : (
                    "—"
                  ),
                },
                {
                  label: t("genderLabel"),
                  value: !isCustom && gender ? tc(`genders.${gender}`) : t("genderAll"),
                },
              ]}
            />
          </SectionCard>

          <SectionCard title={t("testSectionTitle")} description={t("testSectionHint")}>
            <TestRecipientBox
              channel={channel}
              onSend={async (target) => {
                const id = await persistDraft();
                const res = await notificationsAdminService.testCampaign(id, target);
                return res.data;
              }}
            />
          </SectionCard>

          <SectionCard title={t("sendOptionsTitle")}>
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSendMode("now")}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer",
                    sendMode === "now"
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:bg-muted/40"
                  )}
                >
                  <Send className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold text-foreground">{t("sendNow")}</div>
                    <p className="text-xs text-muted-foreground mt-0.5">{t("sendNowHint")}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSendMode("schedule")}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer",
                    sendMode === "schedule"
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:bg-muted/40"
                  )}
                >
                  <CalendarClock className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold text-foreground">{t("scheduleLater")}</div>
                    <p className="text-xs text-muted-foreground mt-0.5">{t("scheduleTimezoneNote")}</p>
                  </div>
                </button>
              </div>

              {sendMode === "schedule" && (
                <div className="space-y-1.5 max-w-xs">
                  <Label htmlFor="cmp-schedule-at" className="text-[13px] font-medium">
                    {t("scheduleDateTimeLabel")}
                  </Label>
                  <Input
                    id="cmp-schedule-at"
                    type="datetime-local"
                    value={scheduleInput}
                    min={nowIstInputValue(0)}
                    onChange={(e) => setScheduleInput(e.target.value)}
                  />
                  {scheduledIso && (
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {scheduledIso}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setStep(2)} className="gap-1.5">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {t("previous")}
                </Button>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void handleSaveDraft()}
                    className="gap-1.5"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {t("saveDraft")}
                  </Button>
                  <Button
                    type="button"
                    disabled={
                      saving ||
                      (sendMode === "schedule" && !scheduledIso)
                    }
                    onClick={() => setConfirmMode(sendMode)}
                    className="gap-1.5"
                  >
                    {sendMode === "now" ? (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {sendMode === "now" ? t("sendNow") : t("scheduleLater")}
                  </Button>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {/* Confirmation dialog showing recipient count */}
      {confirmMode && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmMode(null)}
          title={confirmMode === "now" ? t("confirmSendTitle") : t("confirmScheduleTitle")}
          description={
            confirmMode === "now"
              ? t("confirmSendBody", {
                name: name.trim(),
                channel: tc(`channels.${channel}`),
                count: (estimate?.recipients ?? 0).toLocaleString("en-IN"),
              })
              : t("confirmScheduleBody", {
                name: name.trim(),
                channel: tc(`channels.${channel}`),
                time: scheduledIso ? formatIstDateTime(scheduledIso) : scheduleInput,
                count: (estimate?.recipients ?? 0).toLocaleString("en-IN"),
              })
          }
          submitLabel={
            confirmMode === "now" ? t("confirmSendButton") : t("confirmScheduleButton")
          }
          tone={confirmMode === "now" ? "warning" : "default"}
          size="md"
          onSubmit={async () => {
            const id = await persistDraft();
            const sendAt = confirmMode === "schedule" ? (scheduledIso ?? undefined) : undefined;
            const res = await notificationsAdminService.scheduleCampaign(
              id,
              sendAt ? { sendAt } : {}
            );
            toast.success(
              res.message || (confirmMode === "now" ? t("sentNowToast") : t("scheduledToast"))
            );
            router.replace(`/admin/notifications/campaigns/${id}`);
          }}
        />
      )}
    </div>
  );
}
