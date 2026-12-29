"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardPaste,
  Circle,
  Lock,
  Settings2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import {
  buildChannelSave,
  classifyNotificationIssue,
  inspectServiceAccountJson,
  lastTestOutcome,
  parseFirebaseWebConfig,
  pushReadiness,
  redactSensitive,
  SERVICE_ACCOUNT_MAX_BYTES,
  smsReadiness,
  validatePushForm,
  WEB_PUSH_REQUIRED,
  type BrowserPushState,
  type OtpTemplateState,
  type PushFormValues,
  type PushReadiness,
  type ServiceAccountCheck,
  type SmsReadiness,
} from "@/features/admin/notifications/notification-rules";
import { isOtpSmsTemplate } from "@/features/admin/notifications/otp-policy";
import { useAdminQuery } from "@/hooks/use-admin-query";
import {
  clientValidationError,
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type { BadgeTone } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { NotificationChannel, NotificationChannelView } from "@/types/notifications";
import { ChannelIcon, formatIstDateTime, IssueHint, TestRecipientBox } from "./notifications-shared";

const CHANNEL_ORDER: NotificationChannel[] = ["SMS", "EMAIL", "PUSH"];

function str(val: unknown): string {
  return val === null || val === undefined ? "" : String(val);
}

/** Public but long values (VAPID key, app id) shortened for the summary card. */
function shorten(value: string, head = 14, tail = 6): string {
  return value.length > head + tail + 1 ? `${value.slice(0, head)}…${value.slice(-tail)}` : value;
}

const BROWSER_STATE_TONE: Record<BrowserPushState, BadgeTone> = {
  ready: "success",
  channel_off: "neutral",
  server_missing: "warning",
  invalid: "danger",
  incomplete: "warning",
};

const OTP_TEMPLATE_TONE: Record<OtpTemplateState, BadgeTone> = {
  ready: "success",
  missing: "danger",
  inactive: "danger",
  no_dlt: "warning",
  unknown: "neutral",
};

export function ChannelsView() {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.channels");
  const tc = useTranslations("notifications.common");
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_CHANNELS_MANAGE);

  const [editing, setEditing] = React.useState<NotificationChannelView | null>(null);
  const [toggling, setToggling] = React.useState<NotificationChannel | null>(null);
  const [cardErrors, setCardErrors] = React.useState<
    Partial<Record<NotificationChannel, AdminApiError | null>>
  >({});

  const query = useAdminQuery(canRead ? "notifications:channels" : null, () =>
    notificationsAdminService.listChannels().then((r) => r.data.channels ?? [])
  );

  // The built-in OTP SMS (code "otp"): its switch and DLT id decide whether sign-in codes can go.
  const otpTemplateQuery = useAdminQuery(canRead ? "notifications:templates:otp-sms" : null, () =>
    notificationsAdminService
      .listTemplates({ channel: "SMS", category: "OTP", limit: 20 })
      .then((r) => ({
        template: r.items.find((tpl) => tpl.code === "otp" && isOtpSmsTemplate(tpl)) ?? null,
      }))
  );
  // undefined = not known (loading or failed), null = not found.
  const otpTemplate =
    otpTemplateQuery.error || !otpTemplateQuery.data ? undefined : otpTemplateQuery.data.template;

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_READ}
        description={tc("permissionRead")}
      />
    );
  }

  const ordered = [...(query.data ?? [])].sort(
    (a, b) => CHANNEL_ORDER.indexOf(a.channel) - CHANNEL_ORDER.indexOf(b.channel)
  );

  const fieldLabel = (field: string) =>
    t.has(`keyFields.${field}` as Parameters<typeof t>[0])
      ? t(`keyFields.${field}` as Parameters<typeof t>[0])
      : field;

  const replaceChannel = (updated: NotificationChannelView) => {
    query.setData((prev) =>
      prev.map((item) => (item.channel === updated.channel ? updated : item))
    );
  };

  const handleToggle = async (ch: NotificationChannelView, nextEnabled: boolean) => {
    if (!canManage || toggling) return;
    setToggling(ch.channel);
    setCardErrors((prev) => ({ ...prev, [ch.channel]: null }));
    try {
      const res = await notificationsAdminService.saveChannel(ch.channel, {
        isEnabled: nextEnabled,
      });
      replaceChannel(res.data);
      toast.success(
        res.message ||
          (nextEnabled
            ? t("enabledToast", { channel: tc(`channels.${ch.channel}`) })
            : t("disabledToast", { channel: tc(`channels.${ch.channel}`) }))
      );
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setCardErrors((prev) => ({ ...prev, [ch.channel]: parsed }));
      notifyAdminApiError(parsed);
    } finally {
      setToggling(null);
    }
  };

  const firstLoad = !query.data && !query.error;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={t("title")}
        description={t("description")}
        actions={<RefreshButton loading={query.loading && !firstLoad} onClick={query.reload} />}
      />

      {!canManage && user && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("readOnlyNotice")}</span>
        </div>
      )}

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {firstLoad ? (
        <Card className="py-0">
          <ListSkeleton rows={6} />
        </Card>
      ) : ordered.length === 0 ? (
        <Card>
          <ListEmpty
            icon={Settings2}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
          />
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-3">
          {ordered.map((ch) => {
            const chName = tc(`channels.${ch.channel}`);
            const readinessTone: BadgeTone = ch.ready
              ? "success"
              : ch.missing.length > 0
                ? "warning"
                : "neutral";
            const readinessLabel = ch.ready
              ? tc("ready")
              : ch.missing.length > 0
                ? tc("incomplete")
                : t("statusConfigured");
            const cardError = cardErrors[ch.channel];
            const push = ch.channel === "PUSH" ? pushReadiness(ch) : null;
            const sms = ch.channel === "SMS" ? smsReadiness(ch, otpTemplate) : null;
            const testOutcome = lastTestOutcome(ch);
            const lastTestError = redactSensitive(ch.lastTestError);

            return (
              <Card key={ch.channel} className="border-border/80 flex flex-col py-0 gap-0 shadow-xs">
                <CardHeader className="p-5 pb-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <ChannelIcon channel={ch.channel} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <CardTitle className="text-base font-semibold flex flex-wrap items-center gap-2">
                          <span>{chName}</span>
                          <StatusBadge
                            label={ch.isEnabled ? t("statusEnabled") : t("statusDisabled")}
                            tone={ch.isEnabled ? "success" : "neutral"}
                          />
                          <StatusBadge label={readinessLabel} tone={readinessTone} />
                        </CardTitle>
                        <p className="text-xs text-muted-foreground">
                          {t("provider")}:{" "}
                          <span className="font-mono font-medium text-foreground">
                            {ch.provider || "—"}
                          </span>
                          {" · "}
                          {t("perMinute", { count: ch.maxPerMinute })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        id={`channel-switch-${ch.channel}`}
                        aria-label={`${chName} ${t("enableLabel")}`}
                        checked={ch.isEnabled}
                        disabled={!canManage || toggling === ch.channel}
                        onCheckedChange={(next) => void handleToggle(ch, next)}
                      />
                    </div>
                  </div>

                  {cardError && <ErrorBanner error={cardError} />}

                  {ch.secretsUnreadable && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-2.5 text-xs text-[var(--admin-danger-fg,#B91C1C)]"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{t("secretsUnreadable")}</span>
                    </div>
                  )}

                  {ch.missing.length > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] p-2.5 text-xs text-[var(--admin-warning-fg,#8A5300)]">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t("missingFields")}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ch.missing.map((field) => (
                          <Badge
                            key={field}
                            variant="outline"
                            className="border-[var(--admin-warning-border,#EDD095)] bg-background/70 text-[var(--admin-warning-fg,#8A5300)] font-mono text-[11px]"
                          >
                            {fieldLabel(field)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="px-5 pb-5 pt-0 flex-1 flex flex-col gap-4">
                  {sms && <SmsReadinessPanel readiness={sms} fieldLabel={fieldLabel} />}
                  {ch.channel === "EMAIL" && (
                    <p className="flex items-start gap-1.5 rounded-lg bg-muted/40 p-2.5 text-[11px] text-muted-foreground leading-relaxed">
                      <Lock className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
                      <span>{t("emailNoOtpNote")}</span>
                    </p>
                  )}
                  {push && (
                    <PushReadinessPanel
                      readiness={push}
                      fieldLabel={fieldLabel}
                      device={testOutcome.device}
                    />
                  )}

                  {/* Configured public settings summary */}
                  <dl className="grid grid-cols-1 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
                    {ch.channel === "SMS" && (
                      <>
                        <SummaryRow label={t("smsSenderId")} value={str(ch.settings.senderId)} mono />
                        <SummaryRow label={t("smsEntityId")} value={str(ch.settings.entityId)} mono />
                        <SummaryRow label={t("smsBaseUrl")} value={str(ch.settings.baseUrl)} mono />
                      </>
                    )}
                    {ch.channel === "EMAIL" && (
                      <>
                        <SummaryRow
                          label={t("emailHost")}
                          value={
                            ch.settings.host
                              ? `${str(ch.settings.host)}${ch.settings.port ? `:${str(ch.settings.port)}` : ""} (${ch.settings.secure ? "TLS" : "STARTTLS/Plain"})`
                              : ""
                          }
                          mono
                        />
                        <SummaryRow label={t("emailUsername")} value={str(ch.settings.username)} mono />
                        <SummaryRow
                          label={t("emailFromEmail")}
                          value={
                            ch.settings.fromName
                              ? `${str(ch.settings.fromName)} <${str(ch.settings.fromEmail)}>`
                              : str(ch.settings.fromEmail)
                          }
                        />
                        {Boolean(ch.settings.replyTo) && (
                          <SummaryRow label={t("emailReplyTo")} value={str(ch.settings.replyTo)} />
                        )}
                      </>
                    )}
                    {ch.channel === "PUSH" && (
                      <>
                        <SummaryRow label={t("pushCurrentProject")} value={str(ch.settings.projectId)} mono />
                        <SummaryRow label={t("pushCurrentClientEmail")} value={str(ch.settings.clientEmail)} mono />
                        <SummaryRow
                          label={t("pushAndroidChannelId")}
                          value={str(ch.settings.androidChannelId)}
                          mono
                        />
                        <SummaryRow label={t("webAppId")} value={shorten(str(ch.settings.webAppId))} mono />
                        <SummaryRow
                          label={t("webMessagingSenderId")}
                          value={str(ch.settings.webMessagingSenderId)}
                          mono
                        />
                        <SummaryRow
                          label={t("webAuthDomain")}
                          value={
                            str(ch.settings.webAuthDomain) ||
                            (ch.settings.projectId
                              ? t("webAuthDomainDefault", { domain: `${str(ch.settings.projectId)}.firebaseapp.com` })
                              : "")
                          }
                          mono
                        />
                        <SummaryRow label={t("webVapidKeyShort")} value={shorten(str(ch.settings.webVapidKey))} mono />
                        <SummaryRow label={t("webIconUrlShort")} value={str(ch.settings.webIconUrl)} mono />
                      </>
                    )}
                  </dl>

                  {/* Secrets status badges (never values) */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("secrets")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(ch.secretsSet).map(([key, isSet]) => (
                        <StatusBadge
                          key={key}
                          label={`${fieldLabel(key)}: ${isSet ? tc("saved") : tc("notSet")}`}
                          tone={isSet ? "success" : "neutral"}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Last test status */}
                  <div className="space-y-1 rounded-lg border border-border px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-muted-foreground">{t("lastTest")}</span>
                      {ch.lastTestedAt ? (
                        <span
                          className={
                            ch.lastTestError
                              ? "inline-flex items-center gap-1 font-medium text-[var(--admin-danger-fg,#B91C1C)]"
                              : "inline-flex items-center gap-1 font-medium text-[var(--admin-success-fg,#146C36)]"
                          }
                        >
                          {ch.lastTestError ? (
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {ch.lastTestError ? t("lastTestFailed") : t("lastTestPassed")}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{t("neverTested")}</span>
                      )}
                    </div>
                    {ch.lastTestedAt && (
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        {formatIstDateTime(ch.lastTestedAt)}
                      </div>
                    )}
                    {lastTestError && (
                      <p className="text-[11px] text-[var(--admin-danger-fg,#B91C1C)] wrap-anywhere leading-relaxed pt-0.5">
                        {lastTestError}
                      </p>
                    )}
                    {ch.lastTestError && (
                      <IssueHint
                        issue={classifyNotificationIssue(ch.lastTestError)}
                        className="mt-1.5"
                      />
                    )}
                  </div>

                  {canManage && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCardErrors((prev) => ({ ...prev, [ch.channel]: null }));
                          setEditing(ch);
                        }}
                        className="w-full gap-1.5"
                      >
                        <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {tc("edit")} {chName}
                      </Button>

                      <Separator />

                      <div className="space-y-2 mt-auto">
                        <p className="text-xs font-semibold text-foreground">{t("testBoxTitle")}</p>
                        <TestRecipientBox
                          channel={ch.channel}
                          compact
                          kind="channel"
                          pushReadiness={push}
                          confirmOwnNumber={ch.channel === "SMS"}
                          hint={
                            ch.channel === "SMS"
                              ? t("smsTestHint")
                              : ch.channel === "EMAIL"
                                ? t("emailTestHint")
                                : t("pushTestHint")
                          }
                          onSend={(target) =>
                            notificationsAdminService
                              .testChannel(ch.channel, target)
                              .then((r) => r.data)
                          }
                          onComplete={() => query.reload()}
                        />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {editing && (
        <ChannelEditDialog
          channelView={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            replaceChannel(updated);
            setCardErrors((prev) => ({ ...prev, [updated.channel]: null }));
            // Read back what the server stored (readiness, missing, secretsSet).
            query.reload();
            if (updated.channel === "SMS") otpTemplateQuery.reload();
          }}
        />
      )}
    </div>
  );
}

function SummaryRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 min-w-0">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd
        className={`text-right text-foreground wrap-anywhere min-w-0 ${
          mono ? "font-mono text-[11px]" : "font-medium"
        }`}
      >
        {value || "—"}
      </dd>
    </div>
  );
}

/**
 * Push readiness as three separate facts: the channel switch, the Firebase server credentials
 * (apps and browsers need them) and the browser (web) config. Browser push is "configured" only
 * when the backend would hand websites a config (web-push-config enabled).
 */
/**
 * SMS readiness: the switch, the SmartTech credentials, the built-in OTP SMS (DLT) and what that
 * means for sign-in codes. One-time codes go only by SMS: when SMS is not ready, sign-in codes for
 * admins, customers and riders fail and nothing else is tried.
 */
function SmsReadinessPanel({
  readiness,
  fieldLabel,
}: {
  readiness: SmsReadiness;
  fieldLabel: (field: string) => string;
}) {
  const t = useTranslations("notifications.channels");
  return (
    <div className="rounded-lg border border-border p-3 space-y-2.5 text-xs" aria-label={t("smsReadinessTitle")}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {t("smsReadinessTitle")}
      </p>
      <ReadinessRow
        label={t("pushRowChannel")}
        value={readiness.enabled ? t("channelEnabled") : t("channelDisabled")}
        tone={readiness.enabled ? "success" : "neutral"}
      />
      <ReadinessRow
        label={t("smsRowCredentials")}
        value={readiness.missing.length ? t("smsCredentialsMissing") : t("smsCredentialsReady")}
        tone={readiness.missing.length ? "warning" : "success"}
        missing={readiness.missing.map(fieldLabel)}
      />
      <ReadinessRow
        label={t("smsRowOtpTemplate")}
        value={t(`otpTemplateState.${readiness.otpTemplate}`)}
        tone={OTP_TEMPLATE_TONE[readiness.otpTemplate]}
        note={t("smsRowOtpTemplateNote")}
      />
      <ReadinessRow
        label={t("smsRowOtpDelivery")}
        value={readiness.otpDeliveryAvailable ? t("smsOtpAvailable") : t("smsOtpUnavailableShort")}
        tone={readiness.otpDeliveryAvailable ? "success" : "danger"}
        note={t("smsOtpOnlyNote")}
      />
      {!readiness.otpDeliveryAvailable && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-2.5 text-[11px] text-[var(--admin-danger-fg,#B91C1C)] leading-relaxed"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
          <span>{t("smsOtpUnavailable")}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Push readiness as separate facts: the channel switch, the Firebase server credentials (apps and
 * browsers need them), the browser (web) config and whether a test reached a device. A malformed
 * web config only affects browsers: app push keeps its own row.
 */
function PushReadinessPanel({
  readiness,
  fieldLabel,
  device,
}: {
  readiness: PushReadiness;
  fieldLabel: (field: string) => string;
  device: "unknown" | "accepted" | "none";
}) {
  const t = useTranslations("notifications.channels");
  const { server, browser, enabled } = readiness;
  return (
    <div className="rounded-lg border border-border p-3 space-y-2.5 text-xs" aria-label={t("pushReadinessTitle")}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {t("pushReadinessTitle")}
      </p>
      <ReadinessRow
        label={t("pushRowChannel")}
        value={enabled ? t("channelEnabled") : t("channelDisabled")}
        tone={enabled ? "success" : "neutral"}
      />
      <ReadinessRow
        label={t("pushRowServer")}
        value={server.configured ? t("firebaseServerConfigured") : t("firebaseServerMissing")}
        tone={server.configured ? "success" : "warning"}
        missing={server.missing.map(fieldLabel)}
        note={t("pushRowServerNote")}
      />
      <ReadinessRow
        label={t("pushRowBrowser")}
        value={t(`browserState.${browser.state}`)}
        tone={BROWSER_STATE_TONE[browser.state]}
        missing={browser.missing.map((f) => t(f))}
        note={browser.state === "invalid" ? t("pushBrowserInvalidNote") : t("pushRowBrowserNote")}
      />
      {browser.invalid.length > 0 && (
        <ul className="space-y-1 rounded-md bg-[var(--admin-danger-bg,#FEF2F2)] p-2 text-[11px] text-[var(--admin-danger-fg,#B91C1C)]">
          {browser.invalid.map((field) => (
            <li key={field}>
              <span className="font-semibold">{t(field)}:</span>{" "}
              {browser.problems[field] ? t(`pushProblems.${browser.problems[field]}`) : null}
            </li>
          ))}
          {browser.warnings.some((w) => w.kind === "api_key_app_id_swapped") && (
            <li className="font-semibold">{t("pushWarnings.api_key_app_id_swapped")}</li>
          )}
        </ul>
      )}
      {browser.invalid.length === 0 &&
        browser.warnings
          .filter((w) => w.kind === "sender_id_mismatch")
          .map((w) => (
            <p key={w.kind} className="text-[11px] text-[var(--admin-warning-fg,#8A5300)] leading-relaxed">
              {w.kind === "sender_id_mismatch"
                ? t("pushWarnings.sender_id_mismatch", { appIdSender: w.appIdSender })
                : null}
            </p>
          ))}
      <ReadinessRow
        label={t("pushRowDevice")}
        value={t(`deviceState.${device}`)}
        tone={device === "accepted" ? "success" : device === "none" ? "warning" : "neutral"}
        note={t("pushRowDeviceNote")}
      />
    </div>
  );
}

function ReadinessRow({
  label,
  value,
  tone,
  missing,
  note,
}: {
  label: string;
  value: string;
  tone: BadgeTone;
  missing?: string[];
  note?: string;
}) {
  const t = useTranslations("notifications.channels");
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-foreground">{label}</span>
        <StatusBadge label={value} tone={tone} />
      </div>
      {note && <p className="text-[11px] text-muted-foreground leading-relaxed">{note}</p>}
      {missing && missing.length > 0 && (
        <p className="text-[11px] text-[var(--admin-warning-fg,#8A5300)] leading-relaxed">
          {t("missingList", { fields: missing.join(", ") })}
        </p>
      )}
    </div>
  );
}

function ChannelEditDialog({
  channelView,
  onClose,
  onSaved,
}: {
  channelView: NotificationChannelView;
  onClose: () => void;
  onSaved: (updated: NotificationChannelView) => void;
}) {
  const t = useTranslations("notifications.channels");
  const tc = useTranslations("notifications.common");
  const ch = channelView.channel;
  const s = channelView.settings ?? {};

  const [isEnabled, setIsEnabled] = React.useState(channelView.isEnabled);
  const [maxPerMinute, setMaxPerMinute] = React.useState(String(channelView.maxPerMinute ?? 60));

  // SMS
  const [senderId, setSenderId] = React.useState(str(s.senderId));
  const [entityId, setEntityId] = React.useState(str(s.entityId));
  const [baseUrl, setBaseUrl] = React.useState(str(s.baseUrl));
  const [smsUsername, setSmsUsername] = React.useState("");
  const [smsPassword, setSmsPassword] = React.useState("");

  // Email
  const [host, setHost] = React.useState(str(s.host));
  const [port, setPort] = React.useState(s.port ? String(s.port) : "465");
  const [secure, setSecure] = React.useState(s.secure === undefined ? true : Boolean(s.secure));
  const [emailUsername, setEmailUsername] = React.useState(str(s.username));
  const [emailPassword, setEmailPassword] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState(str(s.fromEmail));
  const [fromName, setFromName] = React.useState(str(s.fromName));
  const [replyTo, setReplyTo] = React.useState(str(s.replyTo));

  // Push: the service account file stays in memory only and is sent once, on save.
  const [serviceAccountJson, setServiceAccountJson] = React.useState("");
  const [serviceAccountFileName, setServiceAccountFileName] = React.useState<string | null>(null);
  const [serviceAccountSize, setServiceAccountSize] = React.useState<number>(0);
  const [serviceAccountCheck, setServiceAccountCheck] = React.useState<ServiceAccountCheck | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [push, setPush] = React.useState<PushFormValues>({
    webApiKey: str(s.webApiKey),
    webAppId: str(s.webAppId),
    webMessagingSenderId: str(s.webMessagingSenderId),
    webAuthDomain: str(s.webAuthDomain),
    webVapidKey: str(s.webVapidKey),
    webIconUrl: str(s.webIconUrl),
    androidChannelId: str(s.androidChannelId),
  });
  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [pasteText, setPasteText] = React.useState("");
  const [pasteResult, setPasteResult] = React.useState<
    { tone: "success" | "danger" | "warning"; text: string } | null
  >(null);
  const [webProjectId, setWebProjectId] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const savedProjectId = str(s.projectId);
  const newServiceAccount = serviceAccountCheck?.ok ? serviceAccountCheck.summary : null;
  const effectiveProjectId = newServiceAccount?.projectId ?? savedProjectId;
  const pushCheck = validatePushForm(push, { projectId: effectiveProjectId, webProjectId });

  const setPushField = (field: keyof PushFormValues, value: string) =>
    setPush((prev) => ({ ...prev, [field]: value }));

  const keysSwapped = pushCheck.warnings.some((w) => w.kind === "api_key_app_id_swapped");
  const swapWebKeys = () =>
    setPush((prev) => ({ ...prev, webApiKey: prev.webAppId, webAppId: prev.webApiKey }));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    setServiceAccountCheck(null);
    setServiceAccountJson("");
    setServiceAccountFileName(null);
    setServiceAccountSize(0);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > SERVICE_ACCOUNT_MAX_BYTES) {
      setServiceAccountCheck({ ok: false, problem: "too_large" });
      setServiceAccountFileName(file.name);
      return;
    }
    try {
      const text = await file.text();
      const check = inspectServiceAccountJson(text);
      setServiceAccountCheck(check);
      setServiceAccountFileName(file.name);
      setServiceAccountSize(file.size);
      // Keep the text only when it is a usable service account file.
      setServiceAccountJson(check.ok ? text : "");
    } catch {
      setFileError(t("pushFileReadError"));
    }
  };

  const clearFile = () => {
    setServiceAccountJson("");
    setServiceAccountFileName(null);
    setServiceAccountSize(0);
    setServiceAccountCheck(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const applyWebConfig = () => {
    const parsed = parseFirebaseWebConfig(pasteText);
    if (!parsed.ok) {
      setPasteResult({ tone: "danger", text: t(`webConfigProblems.${parsed.problem}`) });
      return;
    }
    const c = parsed.config;
    const filled: string[] = [];
    setPush((prev) => {
      const next = { ...prev };
      if (c.apiKey) {
        next.webApiKey = c.apiKey;
        filled.push(t("webApiKey"));
      }
      if (c.appId) {
        next.webAppId = c.appId;
        filled.push(t("webAppId"));
      }
      if (c.messagingSenderId) {
        next.webMessagingSenderId = c.messagingSenderId;
        filled.push(t("webMessagingSenderId"));
      }
      if (c.authDomain) {
        next.webAuthDomain = c.authDomain;
        filled.push(t("webAuthDomain"));
      }
      return next;
    });
    setWebProjectId(c.projectId ?? null);
    const parts = [
      filled.length
        ? t("webConfigFilled", { fields: filled.join(", ") })
        : t("webConfigProblems.no_values"),
    ];
    if (parsed.ignored.length) parts.push(t("webConfigIgnored", { fields: parsed.ignored.join(", ") }));
    parts.push(t("webConfigVapidReminder"));
    setPasteResult({
      tone: filled.length ? (parsed.ignored.length ? "warning" : "success") : "danger",
      text: parts.join(" "),
    });
  };

  const chName = tc(`channels.${ch}`);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={t("editTitle", { channel: chName })}
      description={t("editDescription")}
      submitLabel={t("saveChanges")}
      size="lg"
      onSubmit={async () => {
        const rate = Number(maxPerMinute);
        if (!Number.isInteger(rate) || rate < 1 || rate > 100000) {
          throw clientValidationError({
            maxPerMinute: t("maxPerMinuteInvalid"),
          });
        }

        if (ch === "EMAIL") {
          const portNum = Number(port);
          if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
            throw clientValidationError({
              "settings.port": t("emailPortInvalid"),
            });
          }
        }

        const formSettings: Record<string, unknown> =
          ch === "SMS"
            ? { senderId, entityId, baseUrl }
            : ch === "EMAIL"
              ? { host, port, secure, username: emailUsername, fromEmail, fromName, replyTo }
              : { ...push };
        const formSecrets: Record<string, string> =
          ch === "SMS"
            ? { username: smsUsername, password: smsPassword }
            : ch === "EMAIL"
              ? { password: emailPassword }
              : {};

        // Only what the admin deliberately changed is sent: untouched settings stay as stored,
        // empty secret fields keep the saved secret, and Push never sends projectId / clientEmail
        // / privateKey here (only a newly chosen service account file replaces them).
        const { payload, changed } = buildChannelSave(ch, channelView, {
          isEnabled,
          maxPerMinute: rate,
          settings: formSettings,
          secrets: formSecrets,
          serviceAccountJson: serviceAccountCheck?.ok ? serviceAccountJson : null,
        });

        if (ch === "PUSH") {
          const errors: Record<string, string> = {};
          if (serviceAccountCheck && !serviceAccountCheck.ok) {
            errors.serviceAccountJson = t(`serviceAccountProblems.${serviceAccountCheck.problem}`);
          }
          // Block on values being sent; an untouched saved value only warns (it is shown above).
          for (const [field, problem] of Object.entries(pushCheck.errors)) {
            if (changed.includes(`settings.${field}`)) {
              errors[`settings.${field}`] = t(`pushProblems.${problem}`);
            }
          }
          if (Object.keys(errors).length > 0) throw clientValidationError(errors);
        }

        if (changed.length === 0) {
          toast.info(t("nothingChanged"));
          return;
        }

        const res = await notificationsAdminService.saveChannel(ch, payload);
        onSaved(res.data);
        toast.success(res.message || t("savedToast", { channel: chName }));
      }}
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SwitchField
            label={t("enableLabel")}
            description={t("enableDescription")}
            checked={isEnabled}
            onCheckedChange={setIsEnabled}
            name="isEnabled"
          />
          <FormField
            label={t("maxPerMinute")}
            name="maxPerMinute"
            hint={t("maxPerMinuteHint")}
            required
          >
            <Input
              id="maxPerMinute"
              type="number"
              min={1}
              max={100000}
              value={maxPerMinute}
              onChange={(e) => setMaxPerMinute(e.target.value)}
            />
          </FormField>
        </div>

        <Separator />

        {ch === "SMS" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("smsSenderId")} name="settings.senderId">
              <Input
                id="settings.senderId"
                value={senderId}
                onChange={(e) => setSenderId(e.target.value)}
                placeholder="PXLPDA"
                className="font-mono"
              />
            </FormField>
            <FormField label={t("smsEntityId")} name="settings.entityId">
              <Input
                id="settings.entityId"
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
                className="font-mono"
              />
            </FormField>
            <FormField label={t("smsBaseUrl")} name="settings.baseUrl" className="sm:col-span-2">
              <Input
                id="settings.baseUrl"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://..."
                className="font-mono text-xs"
              />
            </FormField>
            <FormField
              label={
                <span className="inline-flex items-center gap-2">
                  <span>{t("smsUsername")}</span>
                  <StatusBadge
                    label={channelView.secretsSet.username ? tc("saved") : tc("notSet")}
                    tone={channelView.secretsSet.username ? "success" : "neutral"}
                  />
                </span>
              }
              name="secrets.username"
            >
              <Input
                id="secrets.username"
                type="password"
                autoComplete="new-password"
                value={smsUsername}
                onChange={(e) => setSmsUsername(e.target.value)}
                placeholder={
                  channelView.secretsSet.username
                    ? t("secretWriteOnlyPlaceholder")
                    : t("secretRequiredPlaceholder")
                }
              />
            </FormField>
            <FormField
              label={
                <span className="inline-flex items-center gap-2">
                  <span>{t("smsPassword")}</span>
                  <StatusBadge
                    label={channelView.secretsSet.password ? tc("saved") : tc("notSet")}
                    tone={channelView.secretsSet.password ? "success" : "neutral"}
                  />
                </span>
              }
              name="secrets.password"
            >
              <Input
                id="secrets.password"
                type="password"
                autoComplete="new-password"
                value={smsPassword}
                onChange={(e) => setSmsPassword(e.target.value)}
                placeholder={
                  channelView.secretsSet.password
                    ? t("secretWriteOnlyPlaceholder")
                    : t("secretRequiredPlaceholder")
                }
              />
            </FormField>
          </div>
        )}

        {ch === "EMAIL" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("emailHost")} name="settings.host">
              <Input
                id="settings.host"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="smtp.gmail.com"
                className="font-mono"
              />
            </FormField>
            <FormField label={t("emailPort")} name="settings.port">
              <Input
                id="settings.port"
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="465"
                className="font-mono"
              />
            </FormField>
            <div className="sm:col-span-2">
              <SwitchField
                label={t("emailSecure")}
                description={t("emailSecureHint")}
                checked={secure}
                onCheckedChange={setSecure}
                name="settings.secure"
              />
            </div>
            <FormField label={t("emailUsername")} name="settings.username">
              <Input
                id="settings.username"
                value={emailUsername}
                onChange={(e) => setEmailUsername(e.target.value)}
                placeholder="no-reply@example.com"
                autoComplete="off"
              />
            </FormField>
            <FormField
              label={
                <span className="inline-flex items-center gap-2">
                  <span>{t("emailPassword")}</span>
                  <StatusBadge
                    label={channelView.secretsSet.password ? tc("saved") : tc("notSet")}
                    tone={channelView.secretsSet.password ? "success" : "neutral"}
                  />
                </span>
              }
              name="secrets.password"
            >
              <Input
                id="secrets.password"
                type="password"
                autoComplete="new-password"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                placeholder={
                  channelView.secretsSet.password
                    ? t("secretWriteOnlyPlaceholder")
                    : t("secretRequiredPlaceholder")
                }
              />
            </FormField>
            <FormField label={t("emailFromEmail")} name="settings.fromEmail">
              <Input
                id="settings.fromEmail"
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="orders@example.com"
              />
            </FormField>
            <FormField label={t("emailFromName")} name="settings.fromName">
              <Input
                id="settings.fromName"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="Brand2Ship"
              />
            </FormField>
            <FormField label={t("emailReplyTo")} name="settings.replyTo" className="sm:col-span-2">
              <Input
                id="settings.replyTo"
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="support@example.com"
              />
            </FormField>
          </div>
        )}

        {ch === "PUSH" && (
          <div className="space-y-5">
            {/* Firebase server: service account (apps and browsers) */}
            <div className="rounded-xl border border-border p-4 space-y-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold text-foreground">{t("firebaseServerTitle")}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{t("firebaseServerHelp")}</p>
              </div>
              <FormField
                label={t("pushServiceAccount")}
                name="serviceAccountJson"
                hint={t("pushServiceAccountHint")}
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      id="serviceAccountJson"
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => void handleFileChange(e)}
                      className="sr-only"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-1.5"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("pushUploadButton")}
                    </Button>
                    {serviceAccountFileName && (
                      <span
                        className={
                          serviceAccountCheck?.ok
                            ? "inline-flex items-center gap-1.5 rounded-md border border-[var(--admin-success-border,#B7DFC5)] bg-[var(--admin-success-bg,#ECF8F0)] px-2.5 py-1 text-xs text-[var(--admin-success-fg,#146C36)]"
                            : "inline-flex items-center gap-1.5 rounded-md border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] px-2.5 py-1 text-xs text-[var(--admin-danger-fg,#B91C1C)]"
                        }
                      >
                        {serviceAccountCheck?.ok
                          ? t("pushFileLoaded", {
                              name: serviceAccountFileName,
                              size: serviceAccountSize,
                            })
                          : serviceAccountFileName}
                        <button
                          type="button"
                          onClick={clearFile}
                          aria-label={t("pushClearFile")}
                          className="rounded p-0.5 hover:bg-background/50"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>
                  {fileError && (
                    <p className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">
                      {fileError}
                    </p>
                  )}
                  {serviceAccountCheck && !serviceAccountCheck.ok && (
                    <p role="alert" className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">
                      {t(`serviceAccountProblems.${serviceAccountCheck.problem}`)}
                    </p>
                  )}
                  {serviceAccountCheck?.ok && (
                    <div className="space-y-1 text-xs">
                      {serviceAccountCheck.warnings.map((w) => (
                        <p key={w} className="text-[var(--admin-warning-fg,#8A5300)]">
                          {t(`serviceAccountWarnings.${w}`)}
                        </p>
                      ))}
                      {savedProjectId && savedProjectId !== serviceAccountCheck.summary.projectId && (
                        <p className="text-[var(--admin-warning-fg,#8A5300)]">
                          {t("serviceAccountReplacesProject", {
                            old: savedProjectId,
                            next: serviceAccountCheck.summary.projectId,
                          })}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs sm:grid-cols-2">
                    <div className="min-w-0">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("pushCurrentProject")}
                        {newServiceAccount && ` · ${t("fromNewFile")}`}
                      </Label>
                      <p className="font-mono text-foreground wrap-anywhere">
                        {newServiceAccount?.projectId || savedProjectId || "—"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <Label className="text-[11px] text-muted-foreground">
                        {t("pushCurrentClientEmail")}
                        {newServiceAccount && ` · ${t("fromNewFile")}`}
                      </Label>
                      <p className="font-mono text-foreground wrap-anywhere">
                        {newServiceAccount?.clientEmail || str(s.clientEmail) || "—"}
                      </p>
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] text-muted-foreground">{t("pushPrivateKey")}:</span>
                      <StatusBadge
                        label={
                          newServiceAccount
                            ? t("privateKeyWillReplace")
                            : channelView.secretsSet.privateKey && !channelView.secretsUnreadable
                              ? tc("saved")
                              : tc("notSet")
                        }
                        tone={
                          newServiceAccount
                            ? "info"
                            : channelView.secretsSet.privateKey && !channelView.secretsUnreadable
                              ? "success"
                              : "neutral"
                        }
                      />
                      <span className="text-[11px] text-muted-foreground">{t("privateKeyNeverShown")}</span>
                    </div>
                  </div>
                </div>
              </FormField>

              <FormField
                label={t("pushAndroidChannelId")}
                name="settings.androidChannelId"
                hint={t("pushAndroidChannelIdHint")}
              >
                <Input
                  id="settings.androidChannelId"
                  value={push.androidChannelId}
                  onChange={(e) => setPushField("androidChannelId", e.target.value)}
                  placeholder={t("pushAndroidChannelIdPlaceholder")}
                  maxLength={500}
                  autoComplete="off"
                  className="font-mono"
                />
              </FormField>
            </div>

            {/* Browser push: public Firebase web config + VAPID key */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-sm font-semibold text-foreground">{t("browserPushTitle")}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t("browserPushHelp")}
                  </p>
                </div>
                <StatusBadge
                  label={
                    pushCheck.missingWeb.length
                      ? t("browserState.incomplete")
                      : t("browserFormComplete")
                  }
                  tone={pushCheck.missingWeb.length ? "warning" : "success"}
                />
              </div>

              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-expanded={pasteOpen}
                  aria-controls="firebase-web-config-paste"
                  onClick={() => setPasteOpen((v) => !v)}
                  className="gap-1.5"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("webConfigPasteButton")}
                </Button>
                {pasteOpen && (
                  <div id="firebase-web-config-paste" className="space-y-2 rounded-lg border border-border bg-background p-3">
                    <Label htmlFor="firebase-web-config-text" className="text-xs font-medium">
                      {t("webConfigPasteLabel")}
                    </Label>
                    <Textarea
                      id="firebase-web-config-text"
                      value={pasteText}
                      onChange={(e) => {
                        setPasteText(e.target.value);
                        setPasteResult(null);
                      }}
                      rows={6}
                      spellCheck={false}
                      placeholder={'const firebaseConfig = {\n  apiKey: "AIza…",\n  authDomain: "your-project.firebaseapp.com",\n  projectId: "your-project",\n  messagingSenderId: "1234567890",\n  appId: "1:1234567890:web:abc123"\n};'}
                      className="font-mono text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {t("webConfigPasteHint")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={applyWebConfig}
                        disabled={!pasteText.trim()}
                      >
                        {t("webConfigApply")}
                      </Button>
                    </div>
                    {pasteResult && (
                      <p
                        role="status"
                        className={
                          pasteResult.tone === "success"
                            ? "text-xs text-[var(--admin-success-fg,#146C36)]"
                            : pasteResult.tone === "warning"
                              ? "text-xs text-[var(--admin-warning-fg,#8A5300)]"
                              : "text-xs text-[var(--admin-danger-fg,#B91C1C)]"
                        }
                      >
                        {pasteResult.text}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {keysSwapped && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-3 text-xs text-[var(--admin-danger-fg,#B91C1C)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex items-start gap-1.5 leading-relaxed">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
                    {t("pushWarnings.api_key_app_id_swapped")}
                  </span>
                  <Button type="button" size="sm" variant="outline" onClick={swapWebKeys} className="h-8 shrink-0 gap-1.5 text-xs">
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("swapWebKeys")}
                  </Button>
                </div>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <PushInput
                  field="webApiKey"
                  label={t("webApiKey")}
                  required
                  value={push.webApiKey}
                  problem={pushCheck.errors.webApiKey}
                  onChange={setPushField}
                  placeholder="AIza…"
                  hint={t("webApiKeyHint")}
                />
                <PushInput
                  field="webAppId"
                  label={t("webAppId")}
                  required
                  value={push.webAppId}
                  problem={pushCheck.errors.webAppId}
                  onChange={setPushField}
                  placeholder="1:1234567890:web:abc123"
                  hint={t("webAppIdHint")}
                />
                <PushInput
                  field="webMessagingSenderId"
                  label={t("webMessagingSenderId")}
                  required
                  value={push.webMessagingSenderId}
                  problem={pushCheck.errors.webMessagingSenderId}
                  onChange={setPushField}
                  placeholder="1234567890"
                  inputMode="numeric"
                  hint={t("webMessagingSenderIdHint")}
                />
                <PushInput
                  field="webAuthDomain"
                  label={t("webAuthDomain")}
                  value={push.webAuthDomain}
                  problem={pushCheck.errors.webAuthDomain}
                  onChange={setPushField}
                  placeholder={
                    effectiveProjectId
                      ? `${effectiveProjectId}.firebaseapp.com`
                      : "project-id.firebaseapp.com"
                  }
                  hint={t("webAuthDomainHint")}
                />
                <PushInput
                  field="webVapidKey"
                  label={t("webVapidKey")}
                  required
                  value={push.webVapidKey}
                  problem={pushCheck.errors.webVapidKey}
                  onChange={setPushField}
                  hint={t("webVapidKeyHint")}
                  className="sm:col-span-2"
                />
                <PushInput
                  field="webIconUrl"
                  label={t("webIconUrl")}
                  value={push.webIconUrl}
                  problem={pushCheck.errors.webIconUrl}
                  onChange={setPushField}
                  placeholder="https://example.com/icon-192.png"
                  hint={t("webIconUrlHint")}
                  className="sm:col-span-2"
                />
              </div>

              {/* Checklist of what browser push still needs */}
              <ul className="grid gap-1 sm:grid-cols-2 text-xs" aria-label={t("browserChecklistTitle")}>
                {WEB_PUSH_REQUIRED.map((field) => {
                  const done = !pushCheck.missingWeb.includes(field) && !pushCheck.errors[field];
                  return (
                    <li key={field} className="flex items-center gap-1.5">
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--admin-success-fg,#146C36)]" aria-hidden="true" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      )}
                      <span className={done ? "text-foreground" : "text-muted-foreground"}>
                        {t(field)}
                      </span>
                      <span className="sr-only">{done ? tc("saved") : tc("notSet")}</span>
                    </li>
                  );
                })}
              </ul>
              {pushCheck.missingWeb.length > 0 && (
                <p className="text-xs text-[var(--admin-warning-fg,#8A5300)] leading-relaxed">
                  {t("browserIncompleteSaveNote")}
                </p>
              )}
              {pushCheck.warnings.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] p-2.5 text-xs text-[var(--admin-warning-fg,#8A5300)]">
                  {pushCheck.warnings.map((w) => (
                    <li key={w.kind} className="flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
                      <span>
                        {w.kind === "api_key_app_id_swapped"
                          ? t("pushWarnings.api_key_app_id_swapped")
                          : w.kind === "sender_id_mismatch"
                          ? t("pushWarnings.sender_id_mismatch", { appIdSender: w.appIdSender })
                          : w.kind === "auth_domain_project"
                            ? t("pushWarnings.auth_domain_project", { projectId: w.projectId })
                            : t("pushWarnings.web_project_mismatch", {
                                webProjectId: w.webProjectId,
                                serverProjectId: w.serverProjectId,
                              })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </FormDialog>
  );
}

function PushInput({
  field,
  label,
  value,
  problem,
  onChange,
  required,
  placeholder,
  hint,
  className,
  inputMode,
}: {
  field: keyof PushFormValues;
  label: string;
  value: string;
  problem?: string;
  onChange: (field: keyof PushFormValues, value: string) => void;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  className?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  const t = useTranslations("notifications.channels");
  const id = `settings.${field}`;
  const liveError = value.trim() && problem ? t(`pushProblems.${problem}`) : null;
  return (
    <FormField
      label={
        <span className="inline-flex items-center gap-1.5">
          {label}
          {required && (
            <span className="text-[10px] font-normal text-muted-foreground">({t("requiredForBrowser")})</span>
          )}
        </span>
      }
      name={id}
      hint={
        liveError ? (
          <span className="text-[var(--admin-warning-fg,#8A5300)]">{liveError}</span>
        ) : (
          hint
        )
      }
      className={className}
    >
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(field, e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete="off"
        spellCheck={false}
        maxLength={500}
        aria-invalid={Boolean(liveError)}
        className="font-mono text-xs"
      />
    </FormField>
  );
}
