"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bell,
  Code2,
  Eye,
  Languages,
  Link2,
  Loader2,
  Lock,
  Monitor,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { InvalidIdCard, SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListSkeleton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import {
  classifyNotificationLink,
  hasDevanagari,
  linkAudienceMismatch,
  templateSyntaxIssues,
  templateVariablesOf,
} from "@/features/admin/notifications/notification-rules";
import {
  canTestTemplate,
  isRetiredOtpTemplate,
  templateOtpIssues,
} from "@/features/admin/notifications/otp-policy";
import { useAdminQuery } from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";
import {
  clientValidationError,
  getFieldErrorsMap,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type {
  NotificationCategory,
  NotificationChannel,
  NotificationTemplate,
  NotificationTrigger,
  TemplatePreview,
} from "@/types/notifications";
import {
  CategoryBadge,
  ChannelBadge,
  SandboxedEmailIframe,
} from "./notifications-shared";
import { TemplateTestDialog } from "./templates-view";

type InsertTarget = "subject" | "title" | "body" | "link";

const NO_TRIGGER = "__none__";

const HTML_SNIPPETS: { label: string; snippet: string }[] = [
  { label: "<p>", snippet: "<p></p>" },
  { label: "<h2>", snippet: "<h2></h2>" },
  { label: "<strong>", snippet: "<strong></strong>" },
  { label: "<a>", snippet: '<a href="{{orderUrl}}">Track order</a>' },
  { label: "Button", snippet: '<p><a href="{{orderUrl}}" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px;">View details</a></p>' },
  { label: "{{#section}}", snippet: "{{#orderUrl}}\n  \n{{/orderUrl}}" },
  { label: "Unsubscribe", snippet: '<p style="font-size:12px;color:#6b7280;">Don’t want offers? <a href="{{unsubscribeUrl}}">Unsubscribe</a></p>' },
];

export function TemplateEditorView({ templateId }: { templateId?: string }) {
  const isNew = !templateId;
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.templates");
  const tc = useTranslations("notifications.common");
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_MANAGE);

  const validId = isNew || isValidUuid(templateId);

  const tplQuery = useAdminQuery(
    canRead && !isNew && validId ? `notifications:template:${templateId}` : null,
    () => notificationsAdminService.getTemplate(templateId!).then((r) => r.data)
  );

  const triggersQuery = useAdminQuery(canRead ? "notifications:triggers" : null, () =>
    notificationsAdminService.listTriggers().then((r) => r.data.triggers ?? [])
  );

  if (user && isNew && !canManage) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_MANAGE}
        description={tc("permissionManage")}
      />
    );
  }

  if (user && !isNew && !canRead) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_READ}
        description={tc("permissionRead")}
      />
    );
  }

  if (!validId) {
    return (
      <InvalidIdCard
        backHref="/admin/notifications/templates"
        backLabel={tc("back")}
        what="template"
      />
    );
  }

  if (!isNew && !tplQuery.data && !tplQuery.error) {
    return (
      <div className="p-4 sm:p-6 max-w-[1500px] mx-auto space-y-4">
        <AdminPageHeader
          eyebrow={tn("eyebrow")}
          title={t("editTemplate")}
          backHref="/admin/notifications/templates"
          backLabel={t("title")}
        />
        <Card className="py-0">
          <ListSkeleton rows={8} />
        </Card>
      </div>
    );
  }

  if (!isNew && tplQuery.error && !tplQuery.data) {
    return (
      <div className="p-4 sm:p-6 max-w-[1500px] mx-auto space-y-4">
        <AdminPageHeader
          eyebrow={tn("eyebrow")}
          title={t("editTemplate")}
          backHref="/admin/notifications/templates"
          backLabel={t("title")}
        />
        <ErrorBanner error={tplQuery.error} onRetry={tplQuery.reload} />
      </div>
    );
  }

  return (
    <TemplateEditorForm
      key={tplQuery.data?.id ?? "new"}
      initial={tplQuery.data ?? null}
      triggers={triggersQuery.data ?? []}
      canManage={canManage}
      onReload={tplQuery.reload}
    />
  );
}

function TemplateEditorForm({
  initial,
  triggers,
  canManage,
  onReload,
}: {
  initial: NotificationTemplate | null;
  triggers: NotificationTrigger[];
  canManage: boolean;
  onReload: () => void;
}) {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.templates");
  const tc = useTranslations("notifications.common");
  const router = useRouter();

  const isNew = !initial;
  const isSystem = Boolean(initial?.isSystem);
  const isOtp = initial?.category === "OTP";
  // The old email OTP template (and any non-SMS OTP template) is retired: shown, never edited,
  // previewed or tested. One-time codes go only by SMS.
  const retired = initial ? isRetiredOtpTemplate(initial) : false;
  const readOnly = !canManage || retired;

  const [code, setCode] = React.useState(initial?.code ?? "");
  const [name, setName] = React.useState(initial?.name ?? "");
  const [channel, setChannel] = React.useState<NotificationChannel>(initial?.channel ?? "EMAIL");
  const [category, setCategory] = React.useState<NotificationCategory>(
    initial?.category ?? "TRANSACTIONAL"
  );
  const [subject, setSubject] = React.useState(initial?.subject ?? "");
  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [body, setBody] = React.useState(initial?.body ?? "");
  const [imageUrl, setImageUrl] = React.useState(initial?.imageUrl ?? "");
  const [link, setLink] = React.useState(initial?.link ?? "");
  const [dltTemplateId, setDltTemplateId] = React.useState(initial?.dltTemplateId ?? "");
  const [isActive, setIsActive] = React.useState(initial?.isActive ?? true);

  const [selectedTrigger, setSelectedTriggerState] = React.useState<string>("");
  const [activeField, setActiveField] = React.useState<InsertTarget>("body");
  /** Sample values the admin typed over the trigger's examples (sent as preview `variables`). */
  const [sampleOverrides, setSampleOverrides] = React.useState<Record<string, string>>({});
  const [variableFilter, setVariableFilter] = React.useState("");
  const [previewSurface, setPreviewSurface] = React.useState<"mobile" | "desktop" | "inbox">(
    "mobile"
  );
  const setSelectedTrigger = (key: string) => {
    setSelectedTriggerState(key);
    setSampleOverrides({});
  };

  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<AdminApiError | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [testOpen, setTestOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const subjectRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLInputElement>(null);
  const bodyRef = React.useRef<HTMLTextAreaElement>(null);
  const linkRef = React.useRef<HTMLInputElement>(null);

  // Pick a sensible default trigger once triggers load
  const defaultTrigger = React.useMemo(() => {
    if (isOtp) return "";
    if (selectedTrigger) return selectedTrigger;
    return triggers.find((tr) => tr.key === "ORDER_CONFIRMED")?.key ?? triggers[0]?.key ?? "";
  }, [isOtp, selectedTrigger, triggers]);

  const effectiveTrigger = isOtp ? "" : selectedTrigger || defaultTrigger;
  const triggerDef = triggers.find((tr) => tr.key === effectiveTrigger) ?? null;

  const triggerGroups = [...new Set(triggers.map((tr) => tr.audience))].sort(
    (a, b) => (a === "CUSTOMER" ? -1 : b === "CUSTOMER" ? 1 : a.localeCompare(b))
  );
  const audienceGroupLabel = (aud: string) =>
    aud === "CUSTOMER"
      ? t("triggerGroupCustomer")
      : aud === "SELLER"
        ? t("triggerGroupSeller")
        : aud;

  // Only overrides for variables of the chosen trigger are sent.
  const activeOverrides = React.useMemo(() => {
    if (!triggerDef) return {};
    return Object.fromEntries(
      Object.entries(sampleOverrides).filter(([k]) => triggerDef.variables.includes(k))
    );
  }, [sampleOverrides, triggerDef]);

  // Debounced live preview
  const previewPayload = React.useMemo(
    () => ({
      channel,
      category,
      subject: channel === "EMAIL" ? subject : undefined,
      title: channel === "PUSH" ? title : undefined,
      body,
      link: channel === "PUSH" && link.trim() ? link.trim() : undefined,
      trigger: effectiveTrigger || undefined,
      variables: Object.keys(activeOverrides).length ? activeOverrides : undefined,
    }),
    [channel, category, subject, title, body, link, effectiveTrigger, activeOverrides]
  );
  const debouncedPreview = useDebounce(previewPayload, 350);

  const [previewState, setPreviewState] = React.useState<{
    key: string;
    data: TemplatePreview | null;
    error: AdminApiError | null;
  } | null>(null);

  const previewKey =
    !retired && debouncedPreview.body.trim() ? JSON.stringify(debouncedPreview) : "";

  React.useEffect(() => {
    if (!previewKey) return;
    let cancelled = false;

    notificationsAdminService
      .previewTemplate({
        channel: debouncedPreview.channel,
        category: debouncedPreview.category,
        subject: debouncedPreview.subject ?? null,
        title: debouncedPreview.title ?? null,
        body: debouncedPreview.body,
        link: debouncedPreview.link ?? null,
        trigger: debouncedPreview.trigger,
        variables: debouncedPreview.variables,
      })
      .then((res) => {
        if (!cancelled) setPreviewState({ key: previewKey, data: res.data, error: null });
      })
      .catch((err) => {
        if (!cancelled)
          setPreviewState({ key: previewKey, data: null, error: parseAdminApiError(err) });
      });

    return () => {
      cancelled = true;
    };
  }, [previewKey, debouncedPreview]);

  const preview = previewKey && previewState ? previewState.data : null;
  const previewError = previewKey && previewState?.key === previewKey ? previewState.error : null;
  const previewLoading = Boolean(previewKey && previewState?.key !== previewKey);

  const insertAtCursor = (token: string, targetOverride?: InsertTarget) => {
    if (readOnly) return;
    const target = targetOverride ?? activeField;
    const getStateAndRef = (): [
      string,
      React.Dispatch<React.SetStateAction<string>>,
      React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
    ] => {
      switch (target) {
        case "subject":
          return [subject, setSubject, subjectRef];
        case "title":
          return [title, setTitle, titleRef];
        case "link":
          return [link, setLink, linkRef];
        case "body":
        default:
          return [body, setBody, bodyRef];
      }
    };

    const [current, setter, ref] = getStateAndRef();
    const el = ref.current;
    if (el && typeof el.selectionStart === "number" && typeof el.selectionEnd === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = current.slice(0, start) + token + current.slice(end);
      setter(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      setter(current + token);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || saving) return;
    setSaveError(null);
    setFieldErrors({});

    const errs: Record<string, string> = {};
    if (isNew && !/^[a-z][a-z0-9_]{1,59}$/.test(code.trim().toLowerCase())) {
      errs.code = "Code: 2 to 60 small letters, digits and underscores, starting with a letter.";
    }
    if (!name.trim()) errs.name = "Name is required.";
    if (!body.trim()) errs.body = "Message is required.";
    if (channel === "EMAIL" && !subject.trim()) errs.subject = "An email needs a subject.";
    if (channel === "PUSH" && !title.trim()) errs.title = "A push notification needs a title.";
    if (channel === "SMS" && !dltTemplateId.trim()) {
      errs.dltTemplateId = "DLT template id is required for SMS.";
    }
    if (channel === "PUSH" && link.trim() && classifyNotificationLink(link) === "invalid") {
      errs.link = t("linkInvalid");
    }
    if (channel === "PUSH" && imageUrl.trim() && !/^https:\/\/\S+$/.test(imageUrl.trim())) {
      errs.imageUrl = t("imageUrlInvalid");
    }
    // One-time codes: reserved "otp…" codes and {{otp}} belong to the built-in SMS only.
    for (const issue of templateOtpIssues({
      isNew,
      code,
      category,
      channel,
      isSystem,
      subject: channel === "EMAIL" ? subject : null,
      title: channel === "PUSH" ? title : null,
      body,
      link: channel === "PUSH" ? link : null,
    })) {
      if (issue === "reserved_code") errs.code ??= t("otpIssues.reserved_code");
      else errs.body ??= t(`otpIssues.${issue}`);
    }
    // The backend refuses an unclosed {{#section}}; say which one before sending.
    for (const [field, text] of [
      ["subject", channel === "EMAIL" ? subject : ""],
      ["title", channel === "PUSH" ? title : ""],
      ["body", body],
      ["link", channel === "PUSH" ? link : ""],
    ] as const) {
      const unclosed = templateSyntaxIssues(text).find((i) => i.kind === "unclosed_section");
      if (unclosed && unclosed.kind === "unclosed_section" && !errs[field]) {
        errs[field] = t("syntaxUnclosed", { name: unclosed.name });
      }
    }
    if (Object.keys(errs).length > 0) {
      const vErr = clientValidationError(errs);
      setSaveError(vErr);
      setFieldErrors(errs);
      return;
    }

    setSaving(true);
    try {
      if (isNew) {
        const res = await notificationsAdminService.createTemplate({
          code: code.trim().toLowerCase(),
          name: name.trim(),
          channel,
          category: category === "MARKETING" ? "MARKETING" : "TRANSACTIONAL",
          subject: channel === "EMAIL" ? subject.trim() : null,
          title: channel === "PUSH" ? title.trim() : null,
          body,
          imageUrl: channel === "PUSH" ? imageUrl.trim() || null : null,
          link: channel === "PUSH" ? link.trim() || null : null,
          dltTemplateId: channel === "SMS" ? dltTemplateId.trim() : null,
          isActive,
        });
        toast.success(res.message || t("createdToast"));
        router.replace(`/admin/notifications/templates/${res.data.id}`);
      } else {
        const res = await notificationsAdminService.updateTemplate(initial.id, {
          name: name.trim(),
          ...(!isSystem
            ? {
              category: category === "MARKETING" ? "MARKETING" : "TRANSACTIONAL",
            }
            : {}),
          subject: channel === "EMAIL" ? subject.trim() : null,
          title: channel === "PUSH" ? title.trim() : null,
          body,
          imageUrl: channel === "PUSH" ? imageUrl.trim() || null : null,
          link: channel === "PUSH" ? link.trim() || null : null,
          dltTemplateId: channel === "SMS" ? dltTemplateId.trim() : null,
          isActive: isOtp ? true : isActive,
        });
        toast.success(res.message || t("updatedToast"));
        onReload();
      }
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setSaveError(parsed);
      setFieldErrors(getFieldErrorsMap(parsed));
    } finally {
      setSaving(false);
    }
  };

  // Live checks shown with the preview (the server's unknownVariables / warnings come with it).
  const syntaxIssues = [
    ...(channel === "EMAIL" ? templateSyntaxIssues(subject) : []),
    ...(channel === "PUSH" ? templateSyntaxIssues(title) : []),
    ...templateSyntaxIssues(body),
    ...(channel === "PUSH" ? templateSyntaxIssues(link) : []),
  ];
  const usedVariables = templateVariablesOf(
    channel === "EMAIL" ? subject : null,
    channel === "PUSH" ? title : null,
    body,
    channel === "PUSH" ? link : null
  );
  const audience = triggerDef?.audience ?? null;
  const renderedLink = channel === "PUSH" ? (preview?.link ?? (link.trim() || null)) : null;
  const linkKind = classifyNotificationLink(renderedLink);
  const linkMismatch = linkAudienceMismatch(linkKind, audience);
  const isHindi = hasDevanagari(`${subject} ${title} ${body}`);
  const filteredVariables = triggerDef
    ? triggerDef.variables.filter((v) =>
        v.toLowerCase().includes(variableFilter.trim().toLowerCase())
      )
    : [];
  const sampleValue = (v: string) =>
    v in sampleOverrides ? sampleOverrides[v] : (triggerDef?.sample[v] ?? "");

  const totalUsage = initial ? initial.usage.automations + initial.usage.campaigns : 0;
  const canDelete = Boolean(initial && canManage && !isSystem && totalUsage === 0);

  const activeFieldLabel =
    activeField === "subject"
      ? t("subjectLabel")
      : activeField === "title"
        ? t("titleLabel")
        : activeField === "link"
          ? t("linkLabel")
          : channel === "SMS"
            ? t("bodyLabelSms")
            : channel === "EMAIL"
              ? t("bodyLabelEmail")
              : t("bodyLabelPush");

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1550px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={isNew ? t("newTemplate") : readOnly ? t("viewTemplate") : initial.name}
        description={
          initial ? (
            <span className="inline-flex flex-wrap items-center gap-2 pt-1">
              <span className="font-mono text-xs text-muted-foreground">{initial.code}</span>
              <ChannelBadge channel={initial.channel} />
              <CategoryBadge category={initial.category} />
              {isSystem && (
                <StatusBadge label={tc("system")} tone="neutral" />
              )}
            </span>
          ) as unknown as string : t("description")
        }
        backHref="/admin/notifications/templates"
        backLabel={t("title")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canDelete && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteOpen(true)}
                className="h-9 gap-1.5 text-[var(--admin-danger-fg,#B91C1C)] border-[var(--admin-danger-border,#F5BCBC)] hover:bg-[var(--admin-danger-bg,#FEF2F2)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {tc("delete")}
              </Button>
            )}
            {!isNew && canManage && initial && canTestTemplate(initial) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTestOpen(true)}
                className="h-9 gap-1.5"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {tc("sendTest")}
              </Button>
            )}
            {!readOnly && (
              <Button
                type="submit"
                form="template-editor-form"
                size="sm"
                disabled={saving}
                className="h-9 gap-1.5"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {saving
                  ? tc("saving")
                  : isNew
                    ? t("createTemplate")
                    : t("saveTemplate")}
              </Button>
            )}
          </div>
        }
      />

      {saveError && <ErrorBanner error={saveError} />}

      {retired ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] px-4 py-3 text-xs text-[var(--admin-danger-fg,#B91C1C)]"
        >
          <Lock className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">{t("retiredTitle")}</p>
            <p>{t("retiredNotice")}</p>
          </div>
        </div>
      ) : isSystem ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] px-4 py-3 text-xs text-[var(--admin-info-fg,#0369A1)]">
          <Lock className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">{t("systemNotice", { code: initial?.code ?? "" })}</p>
            {isOtp && <p>{t("otpNotice")}</p>}
          </div>
        </div>
      ) : null}

      {channel === "SMS" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-4 py-3 text-xs text-[var(--admin-warning-fg,#8A5300)]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t("dltNote")}</span>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] items-start">
        {/* Left column: Editor form */}
        <form id="template-editor-form" onSubmit={(e) => void handleSave(e)} className="space-y-5" noValidate>
          <SectionCard title="Template details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-code" className="text-[13px] font-medium">
                  {t("codeLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                </Label>
                <Input
                  id="tpl-code"
                  value={code}
                  disabled={!isNew || readOnly}
                  onChange={(e) =>
                    setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))
                  }
                  placeholder="order_confirmed"
                  className="font-mono text-sm"
                />
                {fieldErrors.code ? (
                  <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">{fieldErrors.code}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {isNew ? t("codeHint") : t("codeLockedHint")}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-name" className="text-[13px] font-medium">
                  {t("nameLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                </Label>
                <Input
                  id="tpl-name"
                  value={name}
                  disabled={readOnly}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("namePlaceholder")}
                  maxLength={120}
                />
                {fieldErrors.name && (
                  <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">{fieldErrors.name}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-channel" className="text-[13px] font-medium">
                  {tc("channel")}
                </Label>
                <Select
                  value={channel}
                  disabled={!isNew || isSystem || readOnly}
                  onValueChange={(v) => {
                    setChannel(v as NotificationChannel);
                    setActiveField("body");
                  }}
                >
                  <SelectTrigger id="tpl-channel" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SMS">{tc("channels.SMS")}</SelectItem>
                    <SelectItem value="EMAIL">{tc("channels.EMAIL")}</SelectItem>
                    <SelectItem value="PUSH">{tc("channels.PUSH")}</SelectItem>
                  </SelectContent>
                </Select>
                {!isNew && (
                  <p className="text-xs text-muted-foreground">{t("channelLockedHint")}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-category" className="text-[13px] font-medium">
                  {tc("category")}
                </Label>
                <Select
                  value={category}
                  disabled={isSystem || readOnly}
                  onValueChange={(v) => setCategory(v as NotificationCategory)}
                >
                  <SelectTrigger id="tpl-category" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {isOtp && <SelectItem value="OTP">{tc("categories.OTP")}</SelectItem>}
                    <SelectItem value="TRANSACTIONAL">{tc("categories.TRANSACTIONAL")}</SelectItem>
                    <SelectItem value="MARKETING">{tc("categories.MARKETING")}</SelectItem>
                  </SelectContent>
                </Select>
                {isSystem && (
                  <p className="text-xs text-muted-foreground">{t("categoryLockedHint")}</p>
                )}
              </div>

              <div className="sm:col-span-2 flex items-start justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5">
                <div className="space-y-0.5 min-w-0">
                  <Label htmlFor="tpl-active" className="text-[13px] font-medium">
                    {t("activeLabel")}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {isOtp ? t("otpLockedHint") : t("activeDescription")}
                  </p>
                </div>
                <Switch
                  id="tpl-active"
                  checked={isOtp ? true : isActive}
                  disabled={isOtp || readOnly}
                  onCheckedChange={setIsActive}
                />
              </div>

              <div className="sm:col-span-2 flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <Languages className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p>{t("languageNote")}</p>
                  {isHindi && (
                    <p className="font-medium text-foreground">
                      {channel === "SMS" ? t("hindiDetectedSms") : t("hindiDetected")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Trigger variable picker + sample data */}
          {!isOtp && (
            <SectionCard
              title={t("triggerPickerLabel")}
              description={triggerDef?.description}
            >
              <div className="space-y-3">
                <Select
                  value={effectiveTrigger || NO_TRIGGER}
                  onValueChange={(v) => setSelectedTrigger(v === NO_TRIGGER ? "" : v)}
                >
                  <SelectTrigger className="h-9 text-sm" aria-label={t("triggerPickerLabel")}>
                    <SelectValue placeholder={t("triggerPickerPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_TRIGGER}>{tc("none")}</SelectItem>
                    {triggerGroups.map((aud) => (
                      <SelectGroup key={aud}>
                        <SelectLabel>{audienceGroupLabel(aud)}</SelectLabel>
                        {triggers
                          .filter((tr) => tr.audience === aud)
                          .map((tr) => (
                            <SelectItem key={tr.key} value={tr.key}>
                              {tr.label}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>

                {triggerDef ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {t("variablesTitle")}{" "}
                        <Badge variant="secondary" className="ml-1 text-[10px]">
                          {audienceGroupLabel(triggerDef.audience)}
                        </Badge>
                      </span>
                      {!readOnly && (
                        <span className="font-medium text-foreground">
                          {t("variablesActiveField", { field: activeFieldLabel })}
                        </span>
                      )}
                    </div>
                    {triggerDef.variables.length > 8 && (
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <Input
                          value={variableFilter}
                          onChange={(e) => setVariableFilter(e.target.value)}
                          placeholder={t("variableSearchPlaceholder")}
                          aria-label={t("variableSearchPlaceholder")}
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {filteredVariables.map((v) => {
                        const used = usedVariables.includes(v);
                        return (
                          <button
                            key={v}
                            type="button"
                            disabled={readOnly}
                            onClick={() => insertAtCursor(`{{${v}}}`)}
                            aria-label={t("insertVariable", { name: v })}
                            className={cn(
                              "rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default hover:border-primary hover:bg-primary/10 hover:text-primary",
                              used
                                ? "border-primary/40 bg-primary/10 text-primary"
                                : "border-border bg-muted/60 text-foreground"
                            )}
                            title={triggerDef.sample[v] ? `${t("sampleExample")}: ${triggerDef.sample[v]}` : undefined}
                          >
                            {`{{${v}}}`}
                          </button>
                        );
                      })}
                      {filteredVariables.length === 0 && (
                        <span className="text-xs text-muted-foreground">{t("variableSearchEmpty")}</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">{t("variablesUsedHint")}</p>

                    {/* Sample data used by the preview */}
                    <details className="group rounded-lg border border-border bg-muted/20 open:bg-background">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-foreground">
                        <span>
                          {triggerDef.audience === "SELLER"
                            ? t("sampleTitleSeller")
                            : t("sampleTitleCustomer")}
                          {Object.keys(activeOverrides).length > 0 && (
                            <span className="ml-2 text-[11px] font-normal text-muted-foreground">
                              {t("sampleEdited", { count: Object.keys(activeOverrides).length })}
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] font-normal text-muted-foreground group-open:hidden">
                          {t("sampleShow")}
                        </span>
                      </summary>
                      <div className="space-y-2 border-t border-border px-3 py-3">
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {t("sampleHint")}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {triggerDef.variables.map((v) => (
                            <div key={v} className="space-y-1 min-w-0">
                              <Label htmlFor={`sample-${v}`} className="font-mono text-[11px] text-muted-foreground">
                                {v}
                              </Label>
                              <Input
                                id={`sample-${v}`}
                                value={sampleValue(v)}
                                onChange={(e) =>
                                  setSampleOverrides((prev) => ({ ...prev, [v]: e.target.value }))
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                        {Object.keys(activeOverrides).length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setSampleOverrides({})}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            {t("sampleReset")}
                          </Button>
                        )}
                      </div>
                    </details>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">{t("noTriggerSelected")}</p>
                )}
              </div>
            </SectionCard>
          )}

          {isOtp && (
            <SectionCard title="OTP variables">
              <div className="flex flex-wrap gap-1.5">
                {["name", "otp", "minutes"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={readOnly}
                    onClick={() => insertAtCursor(`{{${v}}}`)}
                    className="rounded-md border border-border bg-muted/60 px-2 py-1 font-mono text-[11px] font-medium text-foreground hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {`{{${v}}}`}
                  </button>
                ))}
              </div>
            </SectionCard>
          )}

          {/* Content fields per channel */}
          <SectionCard
            title={
              <span className="flex items-center gap-2">
                {channel === "EMAIL" && <Code2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
                {channel === "EMAIL"
                  ? t("htmlCodeView")
                  : tc(`channels.${channel}`)}
              </span>
            }
          >
            <div className="space-y-4">
              {channel === "SMS" && (
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-dlt" className="text-[13px] font-medium">
                    {t("dltTemplateIdLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                  </Label>
                  <Input
                    id="tpl-dlt"
                    value={dltTemplateId}
                    disabled={readOnly}
                    onChange={(e) => setDltTemplateId(e.target.value)}
                    placeholder={t("dltTemplateIdPlaceholder")}
                    maxLength={30}
                    className="font-mono text-sm"
                  />
                  {fieldErrors.dltTemplateId && (
                    <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                      {fieldErrors.dltTemplateId}
                    </p>
                  )}
                </div>
              )}

              {channel === "EMAIL" && (
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-subject" className="text-[13px] font-medium">
                    {t("subjectLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                  </Label>
                  <Input
                    ref={subjectRef}
                    id="tpl-subject"
                    value={subject}
                    disabled={readOnly}
                    onFocus={() => setActiveField("subject")}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={t("subjectPlaceholder")}
                    maxLength={200}
                  />
                  {fieldErrors.subject && (
                    <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                      {fieldErrors.subject}
                    </p>
                  )}
                </div>
              )}

              {channel === "PUSH" && (
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-title" className="text-[13px] font-medium">
                    {t("titleLabel")} <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                  </Label>
                  <Input
                    ref={titleRef}
                    id="tpl-title"
                    value={title}
                    disabled={readOnly}
                    onFocus={() => setActiveField("title")}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("titlePlaceholder")}
                    maxLength={120}
                  />
                  {fieldErrors.title && (
                    <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                      {fieldErrors.title}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="tpl-body" className="text-[13px] font-medium">
                    {channel === "SMS"
                      ? t("bodyLabelSms")
                      : channel === "EMAIL"
                        ? t("bodyLabelEmail")
                        : t("bodyLabelPush")}{" "}
                    <span className="text-[var(--admin-danger-fg,#B91C1C)]">*</span>
                  </Label>
                  {channel === "PUSH" && (
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {t("pushBodyCounter", { count: body.length })}
                    </span>
                  )}
                </div>

                {channel === "EMAIL" && !readOnly && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-1">
                    <span className="text-[11px] text-muted-foreground mr-1">
                      {t("htmlInsertHelpers")}:
                    </span>
                    {HTML_SNIPPETS.map((s) => (
                      <Button
                        key={s.label}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => insertAtCursor(s.snippet, "body")}
                        className="h-6 px-2 text-[11px] font-mono rounded-md"
                      >
                        {s.label}
                      </Button>
                    ))}
                  </div>
                )}

                <Textarea
                  ref={bodyRef}
                  id="tpl-body"
                  value={body}
                  disabled={readOnly}
                  onFocus={() => setActiveField("body")}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={
                    channel === "SMS"
                      ? t("bodyPlaceholderSms")
                      : channel === "EMAIL"
                        ? t("bodyPlaceholderEmail")
                        : t("bodyPlaceholderPush")
                  }
                  rows={channel === "EMAIL" ? 16 : channel === "SMS" ? 5 : 4}
                  spellCheck={channel !== "EMAIL"}
                  maxLength={channel === "PUSH" ? 1000 : channel === "SMS" ? 2000 : 60000}
                  className={
                    channel === "EMAIL"
                      ? "font-mono text-xs leading-relaxed"
                      : "text-sm leading-relaxed"
                  }
                />
                {fieldErrors.body && (
                  <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                    {fieldErrors.body}
                  </p>
                )}
                {channel === "EMAIL" && (
                  <p className="text-xs text-muted-foreground">{t("htmlTip")}</p>
                )}
              </div>

              {channel === "PUSH" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="tpl-link" className="text-[13px] font-medium">
                      {t("linkLabel")}
                    </Label>
                    <Input
                      ref={linkRef}
                      id="tpl-link"
                      value={link}
                      disabled={readOnly}
                      onFocus={() => setActiveField("link")}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder={t("linkPlaceholder")}
                      className="font-mono text-xs"
                      maxLength={500}
                    />
                    {fieldErrors.link ? (
                      <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                        {fieldErrors.link}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">{t("linkHint")}</p>
                    )}
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="tpl-image" className="text-[13px] font-medium">
                      {t("imageUrlLabel")}
                    </Label>
                    <Input
                      id="tpl-image"
                      value={imageUrl}
                      disabled={readOnly}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder={t("imageUrlPlaceholder")}
                      className="font-mono text-xs"
                      maxLength={500}
                    />
                    {fieldErrors.imageUrl && (
                      <p className="text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                        {fieldErrors.imageUrl}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </form>

        {/* Right column: Sticky live preview */}
        <div className="space-y-4 xl:sticky xl:top-4">
          <SectionCard
            title={
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                {t("previewTitle")}
              </span>
            }
            actions={
              previewLoading ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  {t("previewUpdating")}
                </span>
              ) : undefined
            }
          >
            <div className="space-y-4">
              {previewError && <ErrorBanner error={previewError} />}

              {syntaxIssues.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-3 space-y-1 text-xs text-[var(--admin-danger-fg,#B91C1C)]"
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{t("syntaxTitle")}</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {syntaxIssues.map((issue, idx) => (
                      <li key={idx} className="wrap-anywhere">
                        {issue.kind === "unclosed_section"
                          ? t("syntaxUnclosed", { name: issue.name })
                          : t("syntaxBadTag", { tag: issue.tag })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!body.trim() ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  {t("previewEmpty")}
                </p>
              ) : preview ? (
                <>
                  {/* SMS part counter */}
                  {channel === "SMS" && preview.sms && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">
                        {t("smsCharacters", { count: preview.sms.characters })} ·{" "}
                        {t("smsParts", { count: preview.sms.parts })}
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          preview.sms.unicode
                            ? "border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] text-[var(--admin-warning-fg,#8A5300)]"
                            : "text-muted-foreground"
                        }
                      >
                        {preview.sms.unicode ? t("smsUnicode") : t("smsGsm")}
                      </Badge>
                    </div>
                  )}

                  {/* Unknown variables warning */}
                  {preview.unknownVariables.length > 0 && (
                    <div className="rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-3 space-y-1.5 text-xs text-[var(--admin-danger-fg,#B91C1C)]">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t("unknownVariablesTitle")}</span>
                      </div>
                      <p>{t("unknownVariablesHint")}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {preview.unknownVariables.map((v) => (
                          <code
                            key={v}
                            className="rounded border border-[var(--admin-danger-border,#F5BCBC)] bg-background/70 px-1.5 py-0.5 font-mono text-[11px]"
                          >
                            {`{{${v}}}`}
                          </code>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Server warnings */}
                  {preview.warnings.length > 0 && (
                    <div className="rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] p-3 space-y-1 text-xs text-[var(--admin-warning-fg,#8A5300)]">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t("warningsTitle")}</span>
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {preview.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Channel-specific preview surface */}
                  {(channel === "EMAIL" || channel === "PUSH") && (
                    <div
                      className="flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label={t("previewSurfaceLabel")}
                    >
                      <SurfaceButton
                        active={previewSurface === "mobile"}
                        onClick={() => setPreviewSurface("mobile")}
                        icon={<Smartphone className="h-3 w-3" aria-hidden="true" />}
                        label={t("previewMobile")}
                      />
                      <SurfaceButton
                        active={previewSurface === "desktop"}
                        onClick={() => setPreviewSurface("desktop")}
                        icon={<Monitor className="h-3 w-3" aria-hidden="true" />}
                        label={t("previewDesktop")}
                      />
                      {channel === "PUSH" && (
                        <SurfaceButton
                          active={previewSurface === "inbox"}
                          onClick={() => setPreviewSurface("inbox")}
                          icon={<Bell className="h-3 w-3" aria-hidden="true" />}
                          label={audience === "SELLER" ? t("previewSellerBell") : t("previewInbox")}
                        />
                      )}
                    </div>
                  )}

                  {channel === "EMAIL" && (
                    <div className="space-y-2.5">
                      <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                        <span className="font-semibold text-muted-foreground">
                          {t("previewSubject")}:{" "}
                        </span>
                        <span className="text-foreground font-medium">
                          {preview.subject || "—"}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "mx-auto transition-all",
                          previewSurface === "mobile" ? "max-w-[375px]" : "max-w-full"
                        )}
                      >
                        <SandboxedEmailIframe
                          html={preview.body}
                          title={t("previewTitle")}
                          className="min-h-[420px]"
                        />
                      </div>
                    </div>
                  )}

                  {channel === "SMS" && (
                    <div className="rounded-2xl border border-border bg-muted/30 p-4 max-w-sm">
                      <div className="rounded-2xl rounded-tl-sm bg-card border border-border px-3.5 py-2.5 shadow-xs text-sm text-foreground whitespace-pre-wrap wrap-anywhere leading-relaxed">
                        {preview.body}
                      </div>
                    </div>
                  )}

                  {channel === "PUSH" && (
                    <PushPreviewSurface
                      surface={previewSurface}
                      title={preview.title}
                      body={preview.body}
                      imageUrl={/^https:\/\/\S+$/.test(imageUrl.trim()) ? imageUrl.trim() : null}
                      audience={audience}
                    />
                  )}

                  {channel === "PUSH" && (
                    <div className="space-y-1.5 rounded-lg border border-border p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                          <Link2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          {t("deepLinkTitle")}
                        </span>
                        <StatusBadge
                          label={t(`linkKinds.${linkKind}`)}
                          tone={
                            linkKind === "invalid"
                              ? "danger"
                              : linkMismatch
                                ? "warning"
                                : linkKind === "none"
                                  ? "neutral"
                                  : "info"
                          }
                        />
                      </div>
                      {renderedLink && (
                        <code className="block rounded bg-muted/60 px-2 py-1 font-mono text-[11px] text-foreground wrap-anywhere">
                          {renderedLink}
                        </code>
                      )}
                      <p className="text-muted-foreground leading-relaxed">
                        {t(`linkExplain.${linkKind}`)}
                      </p>
                      {linkMismatch && audience && (
                        <p className="text-[var(--admin-warning-fg,#8A5300)] leading-relaxed">
                          {t("linkMismatchWarning", {
                            audience: audienceGroupLabel(audience),
                            kind: t(`linkKinds.${linkKind}`),
                          })}
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </SectionCard>

          {isNew && canManage && (
            <Card className="border-border/80 bg-muted/30 py-3">
              <CardContent className="px-4 text-xs text-muted-foreground">
                {t("saveBeforeTest")}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {testOpen && initial && (
        <TemplateTestDialog
          template={initial}
          triggers={triggers}
          defaultTrigger={effectiveTrigger}
          variables={activeOverrides}
          onClose={() => setTestOpen(false)}
        />
      )}

      {deleteOpen && initial && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDeleteOpen(false)}
          title={t("deleteTitle", { name: initial.name })}
          description={t("deleteDescription")}
          submitLabel={tc("delete")}
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await notificationsAdminService.deleteTemplate(initial.id);
            toast.success(res.message || t("deletedToast"));
            router.replace("/admin/notifications/templates");
          }}
        />
      )}
    </div>
  );
}

function SurfaceButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "default" : "outline"}
      aria-pressed={active}
      onClick={onClick}
      className="h-7 gap-1 px-2 text-xs"
    >
      {icon}
      {label}
    </Button>
  );
}

/**
 * How a push looks where it lands: a phone's notification shade, a desktop browser notification,
 * or the entry the backend writes to the seller bell / customer notification list. Mock-ups only:
 * each device draws its own, and phones cut the body at about 150 characters.
 */
function PushPreviewSurface({
  surface,
  title,
  body,
  imageUrl,
  audience,
}: {
  surface: "mobile" | "desktop" | "inbox";
  title: string;
  body: string;
  imageUrl: string | null;
  audience: string | null;
}) {
  const t = useTranslations("notifications.templates");
  const appName = audience === "SELLER" ? t("previewSellerApp") : t("previewCustomerApp");

  if (surface === "desktop") {
    return (
      <div className="rounded-2xl border border-border bg-muted/30 p-4">
        <div className="ml-auto w-full max-w-[360px] overflow-hidden rounded-lg border border-border bg-card shadow-md">
          <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
            <Monitor className="h-3 w-3" aria-hidden="true" />
            <span className="truncate">{t("previewDesktopOrigin", { app: appName })}</span>
          </div>
          <div className="flex items-start gap-3 p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-sm font-semibold text-foreground line-clamp-1 wrap-anywhere">
                {title || "—"}
              </p>
              <p className="text-xs text-muted-foreground line-clamp-3 whitespace-pre-wrap wrap-anywhere">
                {body}
              </p>
            </div>
          </div>
          {imageUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={imageUrl} alt="" className="max-h-40 w-full object-cover" />
          )}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">{t("previewDesktopNote")}</p>
      </div>
    );
  }

  if (surface === "inbox") {
    return (
      <div className="rounded-2xl border border-border bg-muted/30 p-4">
        <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs font-semibold text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {audience === "SELLER" ? t("previewSellerBell") : t("previewInbox")}
            </span>
            <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">1</span>
          </div>
          <div className="flex items-start gap-2.5 bg-primary/5 px-3 py-2.5">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-foreground wrap-anywhere">{title || "—"}</p>
              <p className="text-[11px] text-muted-foreground line-clamp-2 wrap-anywhere">{body}</p>
              <p className="text-[10px] text-muted-foreground">{t("previewJustNow")}</p>
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          {audience === "SELLER" ? t("previewSellerBellNote") : t("previewInboxNote")}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-muted/30 p-4">
      <div className="mx-auto w-full max-w-[300px] rounded-[26px] border-[6px] border-foreground/80 bg-gradient-to-b from-slate-700 to-slate-900 p-2.5 pt-3 shadow-md">
        <div className="mb-3 flex items-center justify-between px-2 text-[10px] font-medium text-white/80">
          <span>9:41</span>
          <span className="h-1.5 w-10 rounded-full bg-white/30" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 rounded-2xl bg-white/95 p-2.5 text-slate-900 shadow-sm dark:bg-white/95">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <span className="flex h-4 w-4 items-center justify-center rounded bg-primary text-primary-foreground">
              <Bell className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span className="truncate">{appName}</span>
            <span aria-hidden="true">·</span>
            <span>{t("previewNow")}</span>
          </div>
          <p className="text-[13px] font-semibold leading-snug line-clamp-1 wrap-anywhere">
            {title || "—"}
          </p>
          <p className="text-xs leading-snug text-slate-600 line-clamp-4 wrap-anywhere">{body}</p>
          {imageUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={imageUrl} alt="" className="mt-1 max-h-32 w-full rounded-lg object-cover" />
          )}
        </div>
        <div className="mx-auto mt-6 h-1 w-24 rounded-full bg-white/40" aria-hidden="true" />
      </div>
      {body.length > 150 && (
        <p className="mt-2 text-[11px] text-[var(--admin-warning-fg,#8A5300)]">
          {t("previewMobileLongBody", { count: body.length })}
        </p>
      )}
    </div>
  );
}
