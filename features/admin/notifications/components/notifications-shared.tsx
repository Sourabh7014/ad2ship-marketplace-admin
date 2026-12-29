"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Info,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquare,
  Send,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/admin/error-banner";
import {
  buildTestTarget,
  classifyNotificationIssue,
  deliveryMeaning,
  redactSensitive,
  RIDER_PUSH_TEST_SUPPORTED,
  type NotificationIssue,
  type PushReadiness,
  type PushTestTarget,
  type RecipientType,
} from "@/features/admin/notifications/notification-rules";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { formatDateTime, type BadgeTone } from "@/lib/admin-format";
import { cn } from "@/lib/utils";
import type {
  ChannelTestInput,
  NotificationCampaignStatus,
  NotificationCategory,
  NotificationChannel,
  NotificationStatus,
  NotificationTestResult,
} from "@/types/notifications";

export function ChannelIcon({
  channel,
  className,
}: {
  channel: NotificationChannel;
  className?: string;
}) {
  switch (channel) {
    case "SMS":
      return <MessageSquare className={className} aria-hidden="true" />;
    case "EMAIL":
      return <Mail className={className} aria-hidden="true" />;
    case "PUSH":
      return <Bell className={className} aria-hidden="true" />;
  }
}

export function channelTone(channel: NotificationChannel): BadgeTone {
  switch (channel) {
    case "SMS":
      return "info";
    case "EMAIL":
      return "purple";
    case "PUSH":
      return "warning";
  }
}

export function ChannelBadge({ channel }: { channel: NotificationChannel }) {
  const t = useTranslations("notifications.common");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-foreground">
      <ChannelIcon channel={channel} className="h-3 w-3 text-muted-foreground" />
      {t(`channels.${channel}`)}
    </span>
  );
}

const CATEGORY_TONE: Record<NotificationCategory, BadgeTone> = {
  OTP: "danger",
  TRANSACTIONAL: "info",
  MARKETING: "purple",
};

export function CategoryBadge({ category }: { category: NotificationCategory }) {
  const t = useTranslations("notifications.common");
  return (
    <StatusBadge label={t(`categories.${category}`)} tone={CATEGORY_TONE[category] ?? "neutral"} />
  );
}

const MESSAGE_STATUS_TONE: Record<NotificationStatus, BadgeTone> = {
  PENDING: "warning",
  SENDING: "info",
  SENT: "success",
  FAILED: "danger",
  CANCELLED: "neutral",
  SKIPPED: "neutral",
};

export function MessageStatusBadge({ status }: { status: NotificationStatus }) {
  const t = useTranslations("notifications.common");
  return (
    <StatusBadge
      label={t(`statuses.${status}`)}
      tone={MESSAGE_STATUS_TONE[status] ?? "neutral"}
      pulse={status === "SENDING"}
    />
  );
}

const CAMPAIGN_STATUS_TONE: Record<NotificationCampaignStatus, BadgeTone> = {
  DRAFT: "neutral",
  SCHEDULED: "info",
  SENDING: "warning",
  COMPLETED: "success",
  CANCELLED: "danger",
};

export function CampaignStatusBadge({ status }: { status: NotificationCampaignStatus }) {
  const t = useTranslations("notifications.common");
  return (
    <StatusBadge
      label={t(`campaignStatuses.${status}`)}
      tone={CAMPAIGN_STATUS_TONE[status] ?? "neutral"}
      pulse={status === "SENDING"}
    />
  );
}

/** Formats an ISO timestamp in Indian Standard Time (Asia/Kolkata). */
export function formatIstDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/**
 * Converts a datetime-local value ("YYYY-MM-DDTHH:mm") into an ISO string pinned to
 * Asia/Kolkata (+05:30), so the backend always interprets it in IST regardless of browser TZ.
 */
export function toIstOffsetIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00+05:30`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}+05:30`;
  }
  return trimmed;
}

/** Current date-time in Asia/Kolkata formatted for `<input type="datetime-local">`. */
export function nowIstInputValue(offsetMinutes = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/** Sandboxed iframe for email HTML preview (no scripts, no same-origin access). */
export function SandboxedEmailIframe({
  html,
  title = "Email preview",
  className,
}: {
  html: string;
  title?: string;
  className?: string;
}) {
  return (
    <iframe
      title={title}
      sandbox=""
      srcDoc={html}
      referrerPolicy="no-referrer"
      className={cn(
        "w-full min-h-[360px] rounded-lg border border-border bg-white",
        className
      )}
    />
  );
}

/** "What happened and what to do" for a known delivery problem (see classifyNotificationIssue). */
export function IssueHint({
  issue,
  className,
}: {
  issue: NotificationIssue | null;
  className?: string;
}) {
  const t = useTranslations("notifications.issues");
  if (!issue) return null;
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] p-2.5 text-xs text-[var(--admin-info-fg,#0369A1)]",
        className
      )}
    >
      <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5 min-w-0">
        <p className="font-semibold">{t(`${issue}.title`)}</p>
        <p className="leading-relaxed">{t(`${issue}.action`)}</p>
      </div>
    </div>
  );
}

const RECIPIENT_TYPE_TONE: Record<RecipientType, BadgeTone> = {
  SELLER: "purple",
  CUSTOMER: "info",
  RIDER: "warning",
  UNKNOWN: "neutral",
};

export function RecipientTypeBadge({ type }: { type: RecipientType }) {
  const t = useTranslations("notifications.common");
  return <StatusBadge label={t(`recipientTypes.${type}`)} tone={RECIPIENT_TYPE_TONE[type]} />;
}

/** Displays the result of a channel/template/campaign test call. */
export function TestResultCard({
  result,
  channel,
}: {
  result: NotificationTestResult;
  /** Push: "sent" only means Firebase accepted it; the card says so. */
  channel?: NotificationChannel;
}) {
  const t = useTranslations("notifications.common");
  const error = redactSensitive(result.error);
  const providerResponse = redactSensitive(result.providerResponse);
  const issue = result.ok ? null : classifyNotificationIssue(result.error);
  const meaning = channel && result.ok ? deliveryMeaning(channel, result.status) : null;
  return (
    <div
      className={cn(
        "rounded-lg border p-3 space-y-2 text-xs",
        result.ok
          ? "border-[var(--admin-success-border,#B7DFC5)] bg-[var(--admin-success-bg,#ECF8F0)] text-[var(--admin-success-fg,#146C36)]"
          : "border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] text-[var(--admin-danger-fg,#B91C1C)]"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold">
          {result.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{result.ok ? t("testSent") : t("testFailed")}</span>
        </div>
        <span className="font-mono text-[11px] uppercase">{result.status}</span>
      </div>

      {meaning === "fcm_accepted" && (
        <p className="leading-relaxed text-foreground/80">{t("fcmAcceptedNote")}</p>
      )}
      {meaning === "provider_accepted" && (
        <p className="leading-relaxed text-foreground/80">{t("providerAcceptedNote")}</p>
      )}

      {error && (
        <div className="space-y-0.5">
          <div className="font-semibold">{t("error")}:</div>
          <p className="wrap-anywhere leading-relaxed">{error}</p>
        </div>
      )}

      <IssueHint issue={issue} />

      {providerResponse && (
        <div className="space-y-1">
          <div className="font-semibold">{t("providerResponse")}:</div>
          <pre className="max-h-28 overflow-auto rounded border border-current/20 bg-background/70 p-2 font-mono text-[11px] text-foreground whitespace-pre-wrap wrap-anywhere">
            {providerResponse}
          </pre>
        </div>
      )}

      {result.messageId && (
        <Link
          href={`/admin/notifications/messages?q=&messageId=${encodeURIComponent(result.messageId)}`}
          className="inline-block font-medium underline underline-offset-2"
        >
          {t("viewMessage")}
        </Link>
      )}
    </div>
  );
}

/**
 * Reusable test recipient form: SMS phone, Email address, or for Push exactly one of Customer
 * phone, Seller login email or Rider phone.
 *
 * `kind` says where the test comes from: a channel test goes straight to the provider and is not
 * logged; template and campaign tests are logged as trigger TEST. No test adds an entry to a
 * customer's notification list or a seller's bell. The Rider phone target uses the agreed
 * `riderPhone` field, which the backend's test API does not accept yet: it stays disabled with
 * the reason shown (notification-rules.ts RIDER_PUSH_TEST_SUPPORTED).
 */
export function TestRecipientBox({
  channel,
  onSend,
  hint,
  extra,
  disabled,
  onComplete,
  compact,
  kind = "message",
  pushReadiness: readiness,
  confirmOwnNumber = false,
  preferredTarget,
}: {
  channel: NotificationChannel;
  onSend: (target: ChannelTestInput) => Promise<NotificationTestResult>;
  hint?: string;
  extra?: React.ReactNode;
  disabled?: boolean;
  onComplete?: (result: NotificationTestResult) => void;
  compact?: boolean;
  /** "channel": provider probe, not logged. "message": template / campaign test, logged. */
  kind?: "channel" | "message";
  /** Push channel readiness, to warn before a test that cannot reach a browser. */
  pushReadiness?: PushReadiness | null;
  /** SMS: the admin confirms the number is their own before a test goes out. */
  confirmOwnNumber?: boolean;
  /** Push: the target to start on (the rider template starts on Rider). */
  preferredTarget?: PushTestTarget;
}) {
  const t = useTranslations("notifications.common");
  const initialTarget: PushTestTarget =
    preferredTarget === "rider" && !RIDER_PUSH_TEST_SUPPORTED ? "customer" : (preferredTarget ?? "customer");
  const [pushMode, setPushMode] = React.useState<PushTestTarget>(initialTarget);
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [sellerEmail, setSellerEmail] = React.useState("");
  const [riderPhone, setRiderPhone] = React.useState("");
  const [ownNumber, setOwnNumber] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [inputError, setInputError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<AdminApiError | null>(null);
  const [result, setResult] = React.useState<NotificationTestResult | null>(null);

  const idPrefix = React.useId();
  const inputErrorId = `${idPrefix}-input-error`;

  /** Switching target clears what was typed under the others, so only one value can be sent. */
  const selectTarget = (next: PushTestTarget) => {
    if (next === "rider" && !RIDER_PUSH_TEST_SUPPORTED) return;
    setPushMode(next);
    setPhone("");
    setSellerEmail("");
    setRiderPhone("");
    setError(null);
    setInputError(null);
    setResult(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || disabled) return;
    setError(null);
    setResult(null);
    setInputError(null);

    if (channel === "SMS" && confirmOwnNumber && !ownNumber) {
      setInputError(t("ownNumberRequired"));
      return;
    }
    const built = buildTestTarget(channel, pushMode, { phone, email, sellerEmail, riderPhone });
    if (!built.ok) {
      setInputError(
        built.problem === "invalid_phone"
          ? t("invalidPhone")
          : built.problem === "invalid_email"
            ? t("invalidEmail")
            : t("riderTestUnavailable")
      );
      return;
    }

    setSending(true);
    try {
      const res = await onSend(built.payload);
      setResult(res);
      onComplete?.(res);
    } catch (err) {
      setError(parseAdminApiError(err));
    } finally {
      setSending(false);
    }
  };

  const currentValue =
    channel === "SMS"
      ? phone
      : channel === "EMAIL"
        ? email
        : pushMode === "seller"
          ? sellerEmail
          : pushMode === "rider"
            ? riderPhone
            : phone;
  const canSubmit =
    !sending &&
    !disabled &&
    currentValue.trim().length > 0 &&
    !(channel === "PUSH" && pushMode === "rider" && !RIDER_PUSH_TEST_SUPPORTED) &&
    !(channel === "SMS" && confirmOwnNumber && !ownNumber);

  const serverMissing =
    channel === "PUSH" && readiness && !readiness.server.configured
      ? readiness.server.missing
      : null;
  const browserState =
    channel === "PUSH" && pushMode === "seller" && readiness && readiness.server.configured
      ? readiness.browser.state
      : null;
  const errorIssue = error ? classifyNotificationIssue(error.message, error.code) : null;

  const inputClass = cn("h-9 text-sm", inputError && "border-[var(--admin-danger-border,#F5BCBC)]");
  const describedBy = inputError ? inputErrorId : undefined;

  const targets: { value: PushTestTarget; label: string; disabled?: boolean }[] = [
    { value: "customer", label: t("pushTargetCustomer") },
    { value: "seller", label: t("pushTargetSeller") },
    { value: "rider", label: t("pushTargetRider"), disabled: !RIDER_PUSH_TEST_SUPPORTED },
  ];

  return (
    <form onSubmit={submit} className={cn("space-y-2.5", compact && "space-y-2")} noValidate>
      {hint && <p className="text-xs text-muted-foreground leading-relaxed">{hint}</p>}

      {extra}

      {channel === "PUSH" && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t("pushTargetLabel")}>
            {targets.map((target) => (
              <Button
                key={target.value}
                type="button"
                size="sm"
                role="radio"
                variant={pushMode === target.value ? "default" : "outline"}
                aria-checked={pushMode === target.value}
                disabled={target.disabled || sending}
                title={target.disabled ? t("riderTestUnavailable") : undefined}
                onClick={() => selectTarget(target.value)}
                className="h-7 rounded-md px-2.5 text-xs"
              >
                {target.label}
              </Button>
            ))}
          </div>
          {!RIDER_PUSH_TEST_SUPPORTED && (
            <p className="text-[11px] text-muted-foreground leading-relaxed">{t("riderTestUnavailable")}</p>
          )}
        </div>
      )}

      {serverMissing && serverMissing.length > 0 && (
        <TestWarning>{t("pushServerMissingWarning", { fields: serverMissing.join(", ") })}</TestWarning>
      )}
      {browserState && browserState !== "ready" && (
        <TestWarning>{t(`sellerTestWebState.${browserState}`)}</TestWarning>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1 min-w-0">
          {channel === "SMS" && (
            <>
              <Label htmlFor={`${idPrefix}-sms-phone`} className="sr-only">
                {t("phone")}
              </Label>
              <Input
                id={`${idPrefix}-sms-phone`}
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("phonePlaceholder")}
                disabled={disabled || sending}
                aria-invalid={Boolean(inputError)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            </>
          )}
          {channel === "EMAIL" && (
            <>
              <Label htmlFor={`${idPrefix}-email`} className="sr-only">
                {t("email")}
              </Label>
              <Input
                id={`${idPrefix}-email`}
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
                disabled={disabled || sending}
                aria-invalid={Boolean(inputError)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            </>
          )}
          {channel === "PUSH" && pushMode === "customer" && (
            <>
              <Label htmlFor={`${idPrefix}-push-phone`} className="sr-only">
                {t("customerPhone")}
              </Label>
              <Input
                id={`${idPrefix}-push-phone`}
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("phonePlaceholder")}
                disabled={disabled || sending}
                aria-invalid={Boolean(inputError)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            </>
          )}
          {channel === "PUSH" && pushMode === "seller" && (
            <>
              <Label htmlFor={`${idPrefix}-seller-email`} className="sr-only">
                {t("sellerEmail")}
              </Label>
              <Input
                id={`${idPrefix}-seller-email`}
                type="email"
                autoComplete="off"
                value={sellerEmail}
                onChange={(e) => setSellerEmail(e.target.value)}
                placeholder={t("sellerEmailPlaceholder")}
                disabled={disabled || sending}
                aria-invalid={Boolean(inputError)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            </>
          )}
          {channel === "PUSH" && pushMode === "rider" && (
            <>
              <Label htmlFor={`${idPrefix}-rider-phone`} className="sr-only">
                {t("riderPhone")}
              </Label>
              <Input
                id={`${idPrefix}-rider-phone`}
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={riderPhone}
                onChange={(e) => setRiderPhone(e.target.value)}
                placeholder={t("phonePlaceholder")}
                disabled={disabled || sending || !RIDER_PUSH_TEST_SUPPORTED}
                aria-invalid={Boolean(inputError)}
                aria-describedby={describedBy}
                className={inputClass}
              />
            </>
          )}
        </div>
        <Button type="submit" size="sm" disabled={!canSubmit} className="h-9 shrink-0 gap-1.5 px-3">
          {sending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {sending ? t("testing") : t("sendTest")}
        </Button>
      </div>

      {channel === "SMS" && confirmOwnNumber && (
        <label className="flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
          <input
            type="checkbox"
            checked={ownNumber}
            onChange={(e) => {
              setOwnNumber(e.target.checked);
              setInputError(null);
            }}
            disabled={disabled || sending}
            className="mt-0.5 h-3.5 w-3.5 accent-[var(--primary)]"
          />
          <span>{t("ownNumberConfirm")}</span>
        </label>
      )}

      {inputError && (
        <p id={inputErrorId} className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">
          {inputError}
        </p>
      )}

      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground leading-relaxed">
        <Info className="h-3 w-3 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          {t("testInboxNote")} {kind === "channel" ? t("testNotLoggedNote") : t("testLoggedNote")}
        </span>
      </p>

      {error && <ErrorBanner error={error} />}
      {error && <IssueHint issue={errorIssue} />}
      {result && <TestResultCard result={result} channel={channel} />}
    </form>
  );
}

function TestWarning({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-1.5 rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-2.5 py-2 text-[11px] text-[var(--admin-warning-fg,#8A5300)] leading-relaxed">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

/** Formats minutes neatly (e.g. 0 -> Immediate, 45 -> 45 min, 90 -> 1 h 30 min). */
export function formatDelayLabel(
  minutes: number,
  labels: { immediate: string; min: (m: number) => string; hours: (h: number, m: number) => string }
): string {
  if (!minutes || minutes <= 0) return labels.immediate;
  if (minutes < 60) return labels.min(minutes);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : labels.hours(h, m);
}

export function formatShortDateTime(iso?: string | null): string {
  return formatDateTime(iso);
}
