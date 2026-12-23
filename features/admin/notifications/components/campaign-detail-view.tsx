"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  CalendarClock,
  ExternalLink,
  Pencil,
  RefreshCw,
  Send,
  StopCircle,
  Trash2,
  Undo2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DetailGrid,
  DetailSkeleton,
  InvalidIdCard,
  SectionCard,
} from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { CampaignEstimate } from "@/types/notifications";
import {
  CampaignStatusBadge,
  ChannelBadge,
  formatIstDateTime,
  nowIstInputValue,
  SandboxedEmailIframe,
  TestRecipientBox,
  toIstOffsetIso,
} from "./notifications-shared";

export function CampaignDetailView({ campaignId }: { campaignId: string }) {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.campaigns");
  const tc = useTranslations("notifications.common");
  const router = useRouter();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canSend = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_SEND);
  const validId = isValidUuid(campaignId);

  const [testOpen, setTestOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [unscheduleOpen, setUnscheduleOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [scheduleOpen, setScheduleOpen] = React.useState(false);

  const query = useAdminQuery(
    canRead && validId ? `notifications:campaign:${campaignId}` : null,
    () => notificationsAdminService.getCampaign(campaignId).then((r) => r.data)
  );

  const campaign = query.data;
  const shouldPoll = campaign?.status === "SENDING";
  const reloadCampaign = query.reload;

  React.useEffect(() => {
    if (!shouldPoll) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reloadCampaign();
    }, 4000);
    return () => clearInterval(timer);
  }, [shouldPoll, reloadCampaign]);

  if (user && !canRead) {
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
        backHref="/admin/notifications/campaigns"
        backLabel={tc("back")}
        what="campaign"
      />
    );
  }

  if (!campaign && !query.error) return <DetailSkeleton />;

  if (!campaign) {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-4">
        <AdminPageHeader
          eyebrow={tn("eyebrow")}
          title={t("title")}
          backHref="/admin/notifications/campaigns"
          backLabel={t("title")}
        />
        {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      </div>
    );
  }

  const processed = campaign.counts.sent + campaign.counts.failed + campaign.counts.notSent;
  const total = campaign.totalCount || processed;
  const pct = total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : 0;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1200px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={campaign.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 pt-1">
            <CampaignStatusBadge status={campaign.status} />
            <ChannelBadge channel={campaign.channel} />
            <span className="text-xs text-muted-foreground">{campaign.audienceLabel}</span>
          </span> as unknown as string
        }
        backHref="/admin/notifications/campaigns"
        backLabel={t("title")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RefreshButton loading={query.loading} onClick={query.reload} />
            <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
              <Link href={`/admin/notifications/messages?campaignId=${campaign.id}`}>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {t("viewMessages")}
              </Link>
            </Button>
            {canSend && (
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
            {canSend && campaign.status === "DRAFT" && (
              <>
                <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
                  <Link href={`/admin/notifications/campaigns/${campaign.id}/edit`}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    {tc("edit")}
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setScheduleOpen(true)}
                  className="h-9 gap-1.5"
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("sendNow")} / {t("scheduleLater")}
                </Button>
              </>
            )}
            {canSend && campaign.status === "SCHEDULED" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setUnscheduleOpen(true)}
                className="h-9 gap-1.5"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("unschedule")}
              </Button>
            )}
            {canSend && (campaign.status === "SCHEDULED" || campaign.status === "SENDING") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelOpen(true)}
                className="h-9 gap-1.5 text-[var(--admin-danger-fg,#B91C1C)] border-[var(--admin-danger-border,#F5BCBC)] hover:bg-[var(--admin-danger-bg,#FEF2F2)]"
              >
                <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {t("cancelCampaign")}
              </Button>
            )}
            {canSend && (campaign.status === "DRAFT" || campaign.status === "CANCELLED") && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDeleteOpen(true)}
                className="h-9 gap-1.5 text-[var(--admin-danger-fg,#B91C1C)] hover:bg-[var(--admin-danger-bg,#FEF2F2)] hover:text-[var(--admin-danger-fg,#B91C1C)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {tc("delete")}
              </Button>
            )}
          </div>
        }
      />

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {campaign.lastError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-4 text-xs text-[var(--admin-danger-fg,#B91C1C)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">{t("lastErrorTitle")}</p>
            <p className="wrap-anywhere leading-relaxed">{campaign.lastError}</p>
          </div>
        </div>
      )}

      {shouldPoll && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-3.5 py-2 text-xs text-[var(--admin-warning-fg,#8A5300)]">
          <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span>{t("detailRefreshing")}</span>
        </div>
      )}

      {/* Counts cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <MetricCard label={t("detailTotal")} value={campaign.totalCount} tone="default" />
        <MetricCard label={tc("sent")} value={campaign.counts.sent} tone="success" />
        <MetricCard label={tc("pending")} value={campaign.counts.pending} tone="warning" />
        <MetricCard label={tc("failed")} value={campaign.counts.failed} tone="danger" />
        <MetricCard label={tc("notSent")} value={campaign.counts.notSent} tone="neutral" />
      </div>

      {total > 0 && (
        <Card className="border-border/80 py-4 px-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
            <span>Progress</span>
            <span className="tabular-nums font-medium text-foreground">
              {processed.toLocaleString("en-IN")} / {total.toLocaleString("en-IN")} ({pct}%)
            </span>
          </div>
          <Progress value={pct} className="h-2" />
        </Card>
      )}

      {/* Timeline & details */}
      <SectionCard title={t("detailTimeline")}>
        <DetailGrid
          columns={3}
          items={[
            {
              label: t("templateLabel"),
              value: (
                <Link
                  href={`/admin/notifications/templates/${campaign.template.id}`}
                  className="text-primary hover:underline"
                >
                  {campaign.template.name}
                </Link>
              ),
            },
            { label: t("colAudience"), value: campaign.audienceLabel },
            { label: t("createdAt"), value: formatIstDateTime(campaign.createdAt) },
            { label: t("scheduledAt"), value: formatIstDateTime(campaign.scheduledAt) },
            { label: t("startedAt"), value: formatIstDateTime(campaign.startedAt) },
            {
              label: campaign.cancelledAt ? t("cancelledAt") : t("completedAt"),
              value: formatIstDateTime(campaign.cancelledAt ?? campaign.completedAt),
            },
          ]}
        />
      </SectionCard>

      {/* Message snapshot */}
      <SectionCard
        title={t("detailSnapshotTitle")}
        description={campaign.body ? t("detailSnapshotScheduled") : t("detailSnapshotDraft")}
      >
        {campaign.body ? (
          <div className="space-y-3">
            {campaign.subject && (
              <div className="text-xs">
                <span className="font-semibold text-muted-foreground">Subject: </span>
                <span className="text-foreground">{campaign.subject}</span>
              </div>
            )}
            {campaign.title && (
              <div className="text-xs">
                <span className="font-semibold text-muted-foreground">Title: </span>
                <span className="text-foreground">{campaign.title}</span>
              </div>
            )}
            {campaign.channel === "EMAIL" ? (
              <SandboxedEmailIframe html={campaign.body} title="Campaign snapshot" />
            ) : (
              <pre className="rounded-lg border border-border bg-muted/40 p-3 text-sm whitespace-pre-wrap wrap-anywhere">
                {campaign.body}
              </pre>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t("detailSnapshotDraft")}</p>
        )}
      </SectionCard>

      {testOpen && (
        <Dialog open onOpenChange={(v) => !v && setTestOpen(false)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{tc("sendTest")}: {campaign.name}</DialogTitle>
              <DialogDescription>{t("testSectionHint")}</DialogDescription>
            </DialogHeader>
            <TestRecipientBox
              channel={campaign.channel}
              onSend={(target) =>
                notificationsAdminService
                  .testCampaign(campaign.id, target)
                  .then((r) => r.data)
              }
            />
          </DialogContent>
        </Dialog>
      )}

      {scheduleOpen && (
        <QuickScheduleDialog
          campaignId={campaign.id}
          campaignName={campaign.name}
          channel={campaign.channel}
          audience={campaign.audience}
          onClose={() => setScheduleOpen(false)}
          onScheduled={(updated) => query.setData(() => updated)}
        />
      )}

      {unscheduleOpen && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setUnscheduleOpen(false)}
          title={t("unschedule")}
          submitLabel={t("unschedule")}
          tone="warning"
          size="sm"
          onSubmit={async () => {
            const res = await notificationsAdminService.unscheduleCampaign(campaign.id);
            query.setData(() => res.data);
            toast.success(res.message || t("unscheduledToast"));
          }}
        />
      )}

      {cancelOpen && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setCancelOpen(false)}
          title={t("cancelConfirmTitle", { name: campaign.name })}
          description={t("cancelConfirmDescription")}
          submitLabel={t("cancelCampaign")}
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await notificationsAdminService.cancelCampaign(campaign.id);
            query.setData(() => res.data);
            toast.success(res.message || t("cancelledToast"));
          }}
        />
      )}

      {deleteOpen && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDeleteOpen(false)}
          title={t("deleteTitle", { name: campaign.name })}
          description={t("deleteDescription")}
          submitLabel={tc("delete")}
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await notificationsAdminService.deleteCampaign(campaign.id);
            toast.success(res.message || t("deletedToast"));
            router.replace("/admin/notifications/campaigns");
          }}
        />
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "default" | "success" | "warning" | "danger" | "neutral";
}) {
  const color =
    tone === "success"
      ? "text-[var(--admin-success-fg,#146C36)]"
      : tone === "warning"
        ? "text-[var(--admin-warning-fg,#8A5300)]"
        : tone === "danger"
          ? "text-[var(--admin-danger-fg,#B91C1C)]"
          : tone === "neutral"
            ? "text-muted-foreground"
            : "text-foreground";
  return (
    <Card className="border-border/80 py-3 shadow-xs">
      <CardContent className="px-4 space-y-0.5">
        <div className={`text-2xl font-bold tabular-nums ${color}`}>
          {value.toLocaleString("en-IN")}
        </div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  );
}

function QuickScheduleDialog({
  campaignId,
  campaignName,
  channel,
  audience,
  onClose,
  onScheduled,
}: {
  campaignId: string;
  campaignName: string;
  channel: "SMS" | "EMAIL" | "PUSH";
  audience: {
    segment: "ALL" | "ORDERED" | "NOT_ORDERED" | "ORDERED_WITHIN_DAYS" | "INACTIVE_FOR_DAYS" | "SIGNED_UP_WITHIN_DAYS" | "CART_NOT_EMPTY" | "CUSTOM";
    days: number | null;
    gender: "MALE" | "FEMALE" | "OTHER" | null;
    phones: string[];
    emails: string[];
    includeGuests: boolean;
  };
  onClose: () => void;
  onScheduled: (updated: import("@/types/notifications").NotificationCampaign) => void;
}) {
  const t = useTranslations("notifications.campaigns");
  const tc = useTranslations("notifications.common");
  const [mode, setMode] = React.useState<"now" | "schedule">("now");
  const [scheduleInput, setScheduleInput] = React.useState(() => nowIstInputValue(60));
  const [estimate, setEstimate] = React.useState<CampaignEstimate | null>(null);

  React.useEffect(() => {
    let active = true;
    notificationsAdminService
      .estimateAudience({
        channel,
        audience: {
          segment: audience.segment,
          days: audience.days ?? undefined,
          gender: audience.gender ?? undefined,
          phones: audience.phones.length ? audience.phones : undefined,
          emails: audience.emails.length ? audience.emails : undefined,
          includeGuests: audience.includeGuests || undefined,
        },
      })
      .then((res) => {
        if (active) setEstimate(res.data);
      })
      .catch(() => {
        // Error surfaces on schedule submit
      });
    return () => {
      active = false;
    };
  }, [channel, audience]);

  const sendAtIso = mode === "schedule" ? toIstOffsetIso(scheduleInput) : null;

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={mode === "now" ? t("confirmSendTitle") : t("confirmScheduleTitle")}
      description={
        mode === "now"
          ? t("confirmSendBody", {
            name: campaignName,
            channel: tc(`channels.${channel}`),
            count: (estimate?.recipients ?? 0).toLocaleString("en-IN"),
          })
          : t("confirmScheduleBody", {
            name: campaignName,
            channel: tc(`channels.${channel}`),
            time: sendAtIso ? formatIstDateTime(sendAtIso) : scheduleInput,
            count: (estimate?.recipients ?? 0).toLocaleString("en-IN"),
          })
      }
      submitLabel={mode === "now" ? t("confirmSendButton") : t("confirmScheduleButton")}
      tone={mode === "now" ? "warning" : "default"}
      size="md"
      onSubmit={async () => {
        const res = await notificationsAdminService.scheduleCampaign(
          campaignId,
          sendAtIso ? { sendAt: sendAtIso } : {}
        );
        onScheduled(res.data);
        toast.success(
          res.message || (mode === "now" ? t("sentNowToast") : t("scheduledToast"))
        );
      }}
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "now" ? "default" : "outline"}
            onClick={() => setMode("now")}
          >
            {t("sendNow")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "schedule" ? "default" : "outline"}
            onClick={() => setMode("schedule")}
          >
            {t("scheduleLater")}
          </Button>
        </div>
        {mode === "schedule" && (
          <div className="space-y-1.5">
            <Label htmlFor="quick-schedule-at" className="text-[13px] font-medium">
              {t("scheduleDateTimeLabel")}
            </Label>
            <Input
              id="quick-schedule-at"
              type="datetime-local"
              value={scheduleInput}
              min={nowIstInputValue(0)}
              onChange={(e) => setScheduleInput(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("scheduleTimezoneNote")}</p>
          </div>
        )}
      </div>
    </FormDialog>
  );
}
