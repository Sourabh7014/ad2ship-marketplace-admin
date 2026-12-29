"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  Code2,
  Eye,
  Inbox,
  Loader2,
  Lock,
  RotateCcw,
  Server,
  X,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { DetailGrid } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import {
  buildMessageListQuery,
  buildMessageStatsQuery,
  classifyNotificationIssue,
  deliveryMeaning,
  describeRecipient,
  MESSAGE_FILTER_SUPPORT,
  recipientTypeOf,
  redactSensitive,
  retryStateOf,
  type MessageFilters,
  type RetryState,
} from "@/features/admin/notifications/notification-rules";
import { redactOtpMessage } from "@/features/admin/notifications/otp-policy";
import {
  useAdminList,
  useAdminQuery,
  usePageState,
  useUrlQuerySync,
} from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { parseAdminApiError } from "@/lib/admin-api";
import { isValidUuid, type BadgeTone } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { NotificationMessage, NotificationTrigger } from "@/types/notifications";
import {
  CategoryBadge,
  ChannelBadge,
  ChannelIcon,
  formatIstDateTime,
  IssueHint,
  MessageStatusBadge,
  RecipientTypeBadge,
  SandboxedEmailIframe,
} from "./notifications-shared";

const ALL = "__all__";

/**
 * Trigger values the backend writes on messages besides the automation triggers it lists:
 * the rider app's trip push (automation-runner.service.ts riderTrips) and admin tests.
 */
const SYSTEM_TRIGGERS = [
  { key: "RIDER_TRIP_ASSIGNED", audience: "RIDER" },
  { key: "TEST", audience: "__system__" },
] as const;

const RETRY_TONE: Record<RetryState, BadgeTone> = {
  manual: "warning",
  auto_scheduled: "info",
  queued: "neutral",
  in_progress: "info",
  delivered: "success",
  otp_never: "neutral",
};

type TriggerLookup = (key: string | null | undefined) => {
  label: string;
  audience: string | undefined;
};

function useTriggerLookup(triggers: NotificationTrigger[]): TriggerLookup {
  const t = useTranslations("notifications.messages");
  return React.useCallback(
    (key) => {
      if (!key) return { label: "—", audience: undefined };
      const tr = triggers.find((x) => x.key === key);
      if (tr) return { label: tr.label, audience: tr.audience };
      const sys = SYSTEM_TRIGGERS.find((x) => x.key === key);
      if (sys) return { label: t(`systemTriggers.${sys.key}`), audience: sys.audience };
      return { label: key, audience: key.startsWith("SELLER_") ? "SELLER" : undefined };
    },
    [triggers, t]
  );
}

export function MessagesView() {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.messages");
  const tc = useTranslations("notifications.common");
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_MANAGE);

  const [channel, setChannel] = React.useState(searchParams?.get("channel") || "");
  const [status, setStatus] = React.useState(searchParams?.get("status") || "");
  const [category, setCategory] = React.useState(searchParams?.get("category") || "");
  const [trigger, setTrigger] = React.useState(searchParams?.get("trigger") || "");
  const [campaignId, setCampaignId] = React.useState(searchParams?.get("campaignId") || "");
  const [automationId, setAutomationId] = React.useState(searchParams?.get("automationId") || "");
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const [fromDate, setFromDate] = React.useState(searchParams?.get("from") || "");
  const [toDate, setToDate] = React.useState(searchParams?.get("to") || "");
  const [statsDays, setStatsDays] = React.useState<number>(7);
  const [selectedId, setSelectedId] = React.useState<string | null>(() => {
    const param = searchParams?.get("messageId");
    return param && isValidUuid(param) ? param : null;
  });
  const [retrying, setRetrying] = React.useState<NotificationMessage | null>(null);
  /** Messages already queued again from this page: their button stays off until the list reloads. */
  const [retriedIds, setRetriedIds] = React.useState<Set<string>>(() => new Set());

  const debouncedSearch = useDebounce(search, 300);
  const { page, setPage, limit, setLimit } = usePageState(searchParams, 25);

  useUrlQuerySync("/admin/notifications/messages", {
    channel: channel || null,
    status: status || null,
    category: category || null,
    trigger: trigger || null,
    campaignId: campaignId || null,
    automationId: automationId || null,
    q: debouncedSearch.trim() || null,
    from: fromDate || null,
    to: toDate || null,
    page: page > 1 ? page : null,
    limit: limit !== 25 ? limit : null,
  });

  const dateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);
  const fromIso = fromDate && !dateRangeInvalid ? `${fromDate}T00:00:00+05:30` : undefined;
  const toIso = toDate && !dateRangeInvalid ? `${toDate}T23:59:59+05:30` : undefined;

  const listKey = canRead
    ? `notifications:messages:${channel}:${status}:${category}:${trigger}:${campaignId}:${automationId}:${debouncedSearch.trim()}:${fromIso ?? ""}:${toIso ?? ""}:${page}:${limit}`
    : null;

  // Every filter goes to the server, which applies it across all pages; filters the API cannot
  // apply yet (recipient type, several triggers) are never sent (MESSAGE_FILTER_SUPPORT).
  const filters: MessageFilters = {
    channel,
    status,
    category,
    triggers: trigger ? [trigger] : [],
    recipientType: "",
    campaignId,
    automationId,
    q: debouncedSearch,
    from: fromDate,
    to: toDate,
  };

  const list = useAdminList(listKey, () =>
    notificationsAdminService
      .listMessages(
        buildMessageListQuery(filters, page, limit) as Parameters<
          typeof notificationsAdminService.listMessages
        >[0]
      )
      // OTP rows never show their words or digits, whatever the server sent.
      .then((res) => ({ ...res, items: res.items.map(redactOtpMessage) }))
  );

  const statsQuery = useAdminQuery(
    canRead ? `notifications:messages:stats:${statsDays}` : null,
    () =>
      notificationsAdminService
        .getMessageStats(buildMessageStatsQuery(statsDays).days)
        .then((r) => r.data)
  );

  const triggersQuery = useAdminQuery(canRead ? "notifications:triggers" : null, () =>
    notificationsAdminService.listTriggers().then((r) => r.data.triggers ?? [])
  );

  const campaignsQuery = useAdminQuery(
    canRead ? "notifications:campaigns:filter-options" : null,
    () => notificationsAdminService.listCampaigns({ limit: 100 }).then((r) => r.items)
  );

  const automationsQuery = useAdminQuery(
    canRead ? "notifications:automations:filter-options" : null,
    () => notificationsAdminService.listAutomations().then((r) => r.data.automations ?? [])
  );

  const triggers = React.useMemo(() => triggersQuery.data ?? [], [triggersQuery.data]);
  const lookupTrigger = useTriggerLookup(triggers);

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_READ}
        description={tc("permissionRead")}
      />
    );
  }

  const campaignMap = new Map((campaignsQuery.data ?? []).map((c) => [c.id, c.name]));
  const automationMap = new Map((automationsQuery.data ?? []).map((a) => [a.id, a.name]));
  const triggerGroups = [
    ...new Set([...triggers.map((tr) => tr.audience), ...SYSTEM_TRIGGERS.map((s) => s.audience)]),
  ];
  const groupLabel = (aud: string) =>
    aud === "CUSTOMER"
      ? tc("recipientTypes.CUSTOMER")
      : aud === "SELLER"
        ? tc("recipientTypes.SELLER")
        : aud === "RIDER"
          ? tc("recipientTypes.RIDER")
          : aud === "__system__"
            ? t("systemTriggerGroup")
            : aud;

  const hasFilters = Boolean(
    channel ||
      status ||
      category ||
      trigger ||
      campaignId ||
      automationId ||
      search ||
      fromDate ||
      toDate
  );

  const clearFilters = () => {
    setChannel("");
    setStatus("");
    setCategory("");
    setTrigger("");
    setCampaignId("");
    setAutomationId("");
    setSearch("");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const refreshAll = () => {
    setRetriedIds(new Set());
    list.reload();
    statsQuery.reload();
  };

  /** After a successful "send again": the row shows PENDING at once and cannot be clicked twice. */
  const markRetried = (updated: NotificationMessage) => {
    setRetriedIds((prev) => new Set(prev).add(updated.id));
    list.setData((prev) => ({
      ...prev,
      items: prev.items.map((m) =>
        m.id === updated.id
          ? {
              ...m,
              status: updated.status,
              attempts: updated.attempts,
              nextAttemptAt: updated.nextAttemptAt,
              lastError: updated.lastError,
            }
          : m
      ),
    }));
    statsQuery.reload();
  };

  const rowInfo = (msg: NotificationMessage) => {
    const tr = lookupTrigger(msg.trigger);
    const recipientType = recipientTypeOf(msg, (key) => lookupTrigger(key).audience);
    const recipient = describeRecipient(msg.recipient);
    const source = msg.campaignId
      ? (campaignMap.get(msg.campaignId) ?? t("sourceCampaign"))
      : msg.automationId
        ? (automationMap.get(msg.automationId) ?? t("sourceAutomation"))
        : null;
    const retryState = retryStateOf(msg);
    const retryable =
      canManage && retryState === "manual" && !retriedIds.has(msg.id);
    return { tr, recipientType, recipient, source, retryState, retryable };
  };

  const stats = statsQuery.data;
  const firstLoad = !list.data && !list.error;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1550px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex items-center gap-2">
            <Select
              value={String(statsDays)}
              onValueChange={(v) => setStatsDays(Number(v))}
            >
              <SelectTrigger aria-label={t("statsDaysLabel")} className="h-9 w-[135px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 7, 30, 90].map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {t("statsDaysOption", { days: d })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <RefreshButton loading={list.loading && !firstLoad} onClick={refreshAll} />
          </div>
        }
      />

      {!canManage && user && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{tc("readOnlyNote")}</span>
        </div>
      )}

      {/* Stats cards including Queue status */}
      {statsQuery.error && <ErrorBanner error={statsQuery.error} onRetry={statsQuery.reload} />}
      {stats && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Card className="border-border/80 py-0 gap-0 shadow-xs">
            <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                {t("queueCardTitle")}
              </CardTitle>
              <StatusBadge
                label={stats.queue.mode}
                tone={stats.queue.mode === "bullmq" ? "info" : "neutral"}
              />
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{t("queueMode")}</span>
                <span className="font-medium text-foreground">
                  {stats.queue.mode === "bullmq" ? t("queueModeBullmq") : t("queueModeLocal")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{t("redisStatus")}</span>
                {stats.queue.mode === "bullmq" ? (
                  <StatusBadge
                    label={
                      stats.queue.redisReachable
                        ? t("redisReachable")
                        : t("redisUnreachable")
                    }
                    tone={stats.queue.redisReachable ? "success" : "warning"}
                  />
                ) : (
                  <span className="text-muted-foreground">{t("redisNotUsed")}</span>
                )}
              </div>
              {stats.queue.lastError && (
                <p className="text-[11px] text-[var(--admin-danger-fg,#B91C1C)] wrap-anywhere pt-1">
                  {redactSensitive(stats.queue.lastError)}
                </p>
              )}
            </CardContent>
          </Card>

          <p className="md:col-span-2 xl:col-span-4 -mt-1 text-[11px] text-muted-foreground leading-relaxed order-last">
            {t("statsScopeNote", { days: stats.days })}
          </p>
          {stats.channels.map((c) => (
            <Card key={c.channel} className="border-border/80 py-0 gap-0 shadow-xs">
              <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                  <ChannelIcon channel={c.channel} className="h-3.5 w-3.5" />
                  {tc(`channels.${c.channel}`)}
                </CardTitle>
                <span className="text-[11px] text-muted-foreground">
                  {t("statsDaysOption", { days: stats.days })}
                </span>
              </CardHeader>
              <CardContent className="px-4 pb-4 grid grid-cols-5 gap-1 text-center text-[11px]">
                <MiniStat label={tc("sent")} value={c.sent} tone="success" />
                <MiniStat label={tc("pending")} value={c.pending} tone="warning" />
                <MiniStat label={tc("failed")} value={c.failed} tone="danger" />
                <MiniStat label={tc("cancelled")} value={c.cancelled} tone="neutral" />
                <MiniStat label={tc("skipped")} value={c.skipped} tone="neutral" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Filters */}
      <Card className="border-border/80 py-0 gap-0 shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder={t("searchPlaceholder")}
            />
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <FilterSelect
                value={channel}
                onChange={(v) => {
                  setChannel(v);
                  setPage(1);
                }}
                allLabel={t("allChannels")}
                ariaLabel={tc("channel")}
                className="sm:w-[140px]"
                options={[
                  { value: "SMS", label: tc("channels.SMS") },
                  { value: "EMAIL", label: tc("channels.EMAIL") },
                  { value: "PUSH", label: tc("channels.PUSH") },
                ]}
              />
              <FilterSelect
                value={status}
                onChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
                allLabel={t("allStatuses")}
                ariaLabel={tc("status")}
                className="sm:w-[145px]"
                options={[
                  { value: "PENDING", label: tc("statuses.PENDING") },
                  { value: "SENDING", label: tc("statuses.SENDING") },
                  { value: "SENT", label: tc("statuses.SENT") },
                  { value: "FAILED", label: tc("statuses.FAILED") },
                  { value: "CANCELLED", label: tc("statuses.CANCELLED") },
                  { value: "SKIPPED", label: tc("statuses.SKIPPED") },
                ]}
              />
              <FilterSelect
                value={category}
                onChange={(v) => {
                  setCategory(v);
                  setPage(1);
                }}
                allLabel={t("allCategories")}
                ariaLabel={tc("category")}
                className="sm:w-[155px]"
                options={[
                  { value: "OTP", label: tc("categories.OTP") },
                  { value: "TRANSACTIONAL", label: tc("categories.TRANSACTIONAL") },
                  { value: "MARKETING", label: tc("categories.MARKETING") },
                ]}
              />
            </div>
            <TotalCount total={list.meta.total_items} />
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div className="space-y-1 w-full sm:w-auto">
              <Label htmlFor="msg-trigger" className="text-[11px] text-muted-foreground">
                {t("triggerLabel")}
              </Label>
              <Select
                value={trigger || ALL}
                onValueChange={(v) => {
                  setTrigger(v === ALL ? "" : v);
                  setPage(1);
                }}
              >
                <SelectTrigger id="msg-trigger" className="h-9 w-full sm:w-[230px] text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t("allTriggers")}</SelectItem>
                  {triggerGroups.map((aud) => (
                    <SelectGroup key={aud}>
                      <SelectLabel>{groupLabel(aud)}</SelectLabel>
                      {triggers
                        .filter((tr) => tr.audience === aud)
                        .map((tr) => (
                          <SelectItem key={tr.key} value={tr.key}>
                            {tr.label}
                          </SelectItem>
                        ))}
                      {SYSTEM_TRIGGERS.filter((s) => s.audience === aud).map((s) => (
                        <SelectItem key={s.key} value={s.key}>
                          {t(`systemTriggers.${s.key}`)}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                  {trigger &&
                    !triggers.some((tr) => tr.key === trigger) &&
                    !SYSTEM_TRIGGERS.some((s) => s.key === trigger) && (
                      <SelectItem value={trigger}>{trigger}</SelectItem>
                    )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 w-full sm:w-auto">
              <Label className="text-[11px] text-muted-foreground">{t("campaignLabel")}</Label>
              <FilterSelect
                value={campaignId}
                onChange={(v) => {
                  setCampaignId(v);
                  setPage(1);
                }}
                allLabel={t("allCampaigns")}
                ariaLabel={t("campaignLabel")}
                className="sm:w-[190px]"
                options={(campaignsQuery.data ?? []).map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
              />
            </div>
            <div className="space-y-1 w-full sm:w-auto">
              <Label className="text-[11px] text-muted-foreground">{t("automationLabel")}</Label>
              <FilterSelect
                value={automationId}
                onChange={(v) => {
                  setAutomationId(v);
                  setPage(1);
                }}
                allLabel={t("allAutomations")}
                ariaLabel={t("automationLabel")}
                className="sm:w-[190px]"
                options={(automationsQuery.data ?? []).map((a) => ({
                  value: a.id,
                  label: a.name,
                }))}
              />
            </div>
            <div className="space-y-1 w-full sm:w-auto">
              <Label htmlFor="msg-recipient-type" className="text-[11px] text-muted-foreground">
                {t("recipientTypeLabel")}
              </Label>
              <Select value={ALL} disabled={!MESSAGE_FILTER_SUPPORT.recipientType}>
                <SelectTrigger
                  id="msg-recipient-type"
                  title={t("recipientTypeUnavailable")}
                  aria-describedby="msg-filters-blocked"
                  className="h-9 w-full sm:w-[170px] text-[13px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t("allRecipientTypes")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="msg-from" className="text-[11px] text-muted-foreground">
                {t("fromDate")}
              </Label>
              <Input
                id="msg-from"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                aria-invalid={dateRangeInvalid}
                className="h-9 w-[150px] text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="msg-to" className="text-[11px] text-muted-foreground">
                {t("toDate")}
              </Label>
              <Input
                id="msg-to"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                aria-invalid={dateRangeInvalid}
                className="h-9 w-[150px] text-xs"
              />
            </div>
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-9 gap-1 text-xs"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                {t("clearFilters")}
              </Button>
            )}
          </div>
          {dateRangeInvalid && (
            <p role="alert" className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">
              {t("dateRangeInvalid")}
            </p>
          )}
          <p className="text-[11px] text-muted-foreground">{t("datesIstNote")}</p>
          {(!MESSAGE_FILTER_SUPPORT.recipientType || !MESSAGE_FILTER_SUPPORT.multipleTriggers) && (
            <p id="msg-filters-blocked" className="text-[11px] text-muted-foreground leading-relaxed">
              {t("filtersBlockedNote")}
            </p>
          )}
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 py-0 gap-0 overflow-hidden shadow-xs">
        {firstLoad ? (
          <ListSkeleton rows={8} />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={Inbox}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
          />
        ) : (
          <>
            {/* Desktop / tablet: table */}
            <div className="hidden md:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("colTime")}</TableHead>
                    <TableHead>{t("colChannel")}</TableHead>
                    <TableHead>{t("colStatus")}</TableHead>
                    <TableHead>{t("colRecipient")}</TableHead>
                    <TableHead>{t("colSource")}</TableHead>
                    <TableHead>{t("colSummary")}</TableHead>
                    <TableHead>{t("colAttempts")}</TableHead>
                    <TableHead>{t("colSent")}</TableHead>
                    <TableHead>{t("colError")}</TableHead>
                    <TableHead className="text-right">{t("colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.items.map((msg) => {
                    const info = rowInfo(msg);
                    const error = redactSensitive(msg.lastError);
                    return (
                      <TableRow
                        key={msg.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedId(msg.id)}
                      >
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          {formatIstDateTime(msg.createdAt)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1 items-start">
                            <ChannelBadge channel={msg.channel} />
                            <CategoryBadge category={msg.category} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <MessageStatusBadge status={msg.status} />
                          {deliveryMeaning(msg.channel, msg.status) === "fcm_accepted" && (
                            <div className="mt-1 text-[10px] text-muted-foreground whitespace-nowrap">
                              {t("fcmAcceptedShort")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[210px]">
                          <div className="flex flex-col gap-1 items-start min-w-0">
                            <RecipientTypeBadge type={info.recipientType} />
                            <RecipientText recipient={info.recipient} />
                          </div>
                        </TableCell>
                        <TableCell className="text-xs max-w-[200px] whitespace-normal">
                          <div className="text-foreground wrap-anywhere">{info.tr.label}</div>
                          {info.source && (
                            <div className="text-[11px] text-muted-foreground wrap-anywhere">
                              {info.source}
                            </div>
                          )}
                          {msg.referenceId && (
                            <div className="font-mono text-[11px] text-muted-foreground truncate">
                              {msg.referenceId}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs max-w-[200px] truncate">
                          {msg.subject || msg.title || "—"}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums whitespace-nowrap">
                          <div>
                            {msg.attempts} / {msg.maxAttempts}
                          </div>
                          <RetryStateText state={info.retryState} nextAt={msg.nextAttemptAt} compact />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          {formatIstDateTime(msg.sentAt)}
                        </TableCell>
                        <TableCell
                          className="text-xs max-w-[220px] truncate text-[var(--admin-danger-fg,#B91C1C)]"
                          title={error || undefined}
                        >
                          {error || <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell
                          className="text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex justify-end items-center gap-1">
                            {info.retryable && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={retrying?.id === msg.id}
                                onClick={() => setRetrying(msg)}
                                className="h-8 gap-1 rounded-lg text-xs"
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                {t("sendAgain")}
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelectedId(msg.id)}
                              className="h-8 rounded-lg text-xs"
                            >
                              {t("details")}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile: cards */}
            <ul className="md:hidden divide-y divide-border">
              {list.items.map((msg) => {
                const info = rowInfo(msg);
                const error = redactSensitive(msg.lastError);
                return (
                  <li key={msg.id} className="p-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(msg.id)}
                      className="w-full text-left space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ChannelBadge channel={msg.channel} />
                          <MessageStatusBadge status={msg.status} />
                          <RecipientTypeBadge type={info.recipientType} />
                        </div>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatIstDateTime(msg.createdAt)}
                        </span>
                      </div>
                      <div className="text-xs space-y-0.5 min-w-0">
                        <p className="font-medium text-foreground wrap-anywhere">
                          {info.tr.label}
                          {msg.referenceId && (
                            <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                              {msg.referenceId}
                            </span>
                          )}
                        </p>
                        <RecipientText recipient={info.recipient} />
                        {(msg.subject || msg.title) && (
                          <p className="text-muted-foreground truncate">{msg.subject || msg.title}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>
                          {t("colAttempts")}: {msg.attempts} / {msg.maxAttempts}
                        </span>
                        {msg.sentAt && (
                          <span>
                            {t("colSent")}: {formatIstDateTime(msg.sentAt)}
                          </span>
                        )}
                        <RetryStateText state={info.retryState} nextAt={msg.nextAttemptAt} compact />
                      </div>
                      {error && (
                        <p className="text-[11px] text-[var(--admin-danger-fg,#B91C1C)] line-clamp-2 wrap-anywhere">
                          {error}
                        </p>
                      )}
                    </button>
                    {info.retryable && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={retrying?.id === msg.id}
                        onClick={() => setRetrying(msg)}
                        className="h-8 gap-1 rounded-lg text-xs"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        {t("sendAgain")}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-border px-4 py-3">
              <AdminPaginationBar
                meta={list.meta}
                link={list.link}
                onPageChange={setPage}
                onPageSizeChange={setLimit}
                itemLabel="messages"
              />
            </div>
          </>
        )}
      </Card>

      <MessageDetailDrawer
        messageId={selectedId}
        canManage={canManage}
        lookupTrigger={lookupTrigger}
        campaignName={(id) => campaignMap.get(id) ?? null}
        automationName={(id) => automationMap.get(id) ?? null}
        retried={selectedId ? retriedIds.has(selectedId) : false}
        onClose={() => setSelectedId(null)}
        onRetried={markRetried}
      />

      {retrying && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setRetrying(null)}
          title={t("sendAgainConfirmTitle")}
          description={t("sendAgainConfirmDescription")}
          submitLabel={t("sendAgain")}
          tone="warning"
          size="sm"
          onSubmit={async () => {
            // Never for an OTP: a new code is the only way (the person asks for one).
            if (retryStateOf(retrying) !== "manual") return;
            try {
              const res = await notificationsAdminService.retryMessage(retrying.id);
              markRetried(res.data);
              toast.success(res.message || t("retriedToast"));
            } catch (err) {
              // Already queued elsewhere (or now SENT): the dialog shows why; refresh the row.
              const parsed = parseAdminApiError(err);
              if (parsed.code === "NOTIFICATION_MESSAGE_NOT_RETRYABLE") list.reload();
              throw parsed;
            }
          }}
        />
      )}
    </div>
  );
}

function RecipientText({ recipient }: { recipient: ReturnType<typeof describeRecipient> }) {
  const t = useTranslations("notifications.messages");
  if (recipient.kind === "address") {
    return (
      <span className="font-mono text-xs text-foreground truncate max-w-full" title={recipient.value}>
        {recipient.value || "—"}
      </span>
    );
  }
  return (
    <span className="text-xs text-foreground truncate max-w-full" title={recipient.value}>
      {t(`recipientKinds.${recipient.kind}`)}{" "}
      <span className="font-mono text-[11px] text-muted-foreground">
        {recipient.value.slice(0, 8)}
      </span>
    </span>
  );
}

function RetryStateText({
  state,
  nextAt,
  compact,
}: {
  state: RetryState;
  nextAt: string;
  compact?: boolean;
}) {
  const t = useTranslations("notifications.messages");
  if (compact && (state === "delivered" || state === "queued")) return null;
  const text =
    state === "auto_scheduled"
      ? t("retryStates.auto_scheduled", { at: formatIstDateTime(nextAt) })
      : t(`retryStates.${state}`);
  if (compact) {
    return <span className="block text-[10px] text-muted-foreground whitespace-normal">{text}</span>;
  }
  return <StatusBadge label={text} tone={RETRY_TONE[state]} />;
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "danger" | "neutral";
}) {
  const color =
    tone === "success"
      ? "text-[var(--admin-success-fg,#146C36)]"
      : tone === "warning"
        ? "text-[var(--admin-warning-fg,#8A5300)]"
        : tone === "danger"
          ? "text-[var(--admin-danger-fg,#B91C1C)]"
          : "text-muted-foreground";
  return (
    <div className="space-y-0.5">
      <div className={`text-sm font-bold tabular-nums ${color}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground truncate" title={label}>
        {label}
      </div>
    </div>
  );
}

function MessageDetailDrawer({
  messageId,
  canManage,
  lookupTrigger,
  campaignName,
  automationName,
  retried,
  onClose,
  onRetried,
}: {
  messageId: string | null;
  canManage: boolean;
  lookupTrigger: TriggerLookup;
  campaignName: (id: string) => string | null;
  automationName: (id: string) => string | null;
  retried: boolean;
  onClose: () => void;
  onRetried: (updated: NotificationMessage) => void;
}) {
  const t = useTranslations("notifications.messages");
  const tc = useTranslations("notifications.common");
  const [bodyTab, setBodyTab] = React.useState<"preview" | "code">("preview");
  const [confirmRetry, setConfirmRetry] = React.useState(false);

  const query = useAdminQuery(
    messageId ? `notifications:message:${messageId}` : null,
    () => notificationsAdminService.getMessage(messageId!).then((r) => r.data)
  );

  // OTP rows never show their words or digits, whatever the server sent.
  const msg = query.data ? redactOtpMessage(query.data) : null;
  const tr = msg ? lookupTrigger(msg.trigger) : null;
  const recipientType = msg ? recipientTypeOf(msg, (key) => lookupTrigger(key).audience) : null;
  const retryState = msg ? retryStateOf(msg) : null;
  const canRetry = Boolean(msg && canManage && retryState === "manual" && !retried);
  const issue = msg ? classifyNotificationIssue(msg.lastError) : null;

  return (
    <>
      <Sheet open={Boolean(messageId)} onOpenChange={(v) => !v && onClose()}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-2xl overflow-y-auto flex flex-col gap-0 p-0"
        >
          <SheetHeader className="p-5 pb-4 border-b border-border space-y-1.5">
            <SheetTitle className="flex flex-wrap items-center gap-2">
              <span>{t("drawerTitle")}</span>
              {msg && <MessageStatusBadge status={msg.status} />}
            </SheetTitle>
            <SheetDescription>{t("drawerDescription")}</SheetDescription>
          </SheetHeader>

          <div className="p-5 space-y-5 flex-1">
            {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

            {!msg && !query.error ? (
              <ListSkeleton rows={6} />
            ) : msg && tr && recipientType && retryState ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <ChannelBadge channel={msg.channel} />
                    <CategoryBadge category={msg.category} />
                    <RecipientTypeBadge type={recipientType} />
                  </div>
                  {canRetry && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={confirmRetry}
                      onClick={() => setConfirmRetry(true)}
                      className="h-8 gap-1.5 text-xs"
                    >
                      {confirmRetry ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {t("sendAgain")}
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">{t("retryLabel")}:</span>
                  <RetryStateText state={retried ? "queued" : retryState} nextAt={msg.nextAttemptAt} />
                </div>

                <DetailGrid
                  columns={2}
                  items={[
                    { label: t("recipient"), value: msg.recipient, mono: true },
                    {
                      label: t("trigger"),
                      value: msg.trigger ? `${tr.label} (${msg.trigger})` : null,
                    },
                    { label: t("referenceId"), value: msg.referenceId, mono: true },
                    {
                      label: t("sourceLabel"),
                      value: msg.campaignId
                        ? (campaignName(msg.campaignId) ?? msg.campaignId)
                        : msg.automationId
                          ? (automationName(msg.automationId) ?? msg.automationId)
                          : null,
                    },
                    { label: t("providerMessageId"), value: msg.providerMessageId, mono: true },
                    { label: t("userId"), value: msg.userId, mono: true },
                    { label: t("sellerUserId"), value: msg.sellerUserId, mono: true },
                    ...(msg.riderId ? [{ label: t("riderId"), value: msg.riderId, mono: true }] : []),
                    {
                      label: t("deliveryLabel"),
                      value: t(`deliveryMeaning.${deliveryMeaning(msg.channel, msg.status)}`),
                    },
                    {
                      label: t("colAttempts"),
                      value: `${msg.attempts} / ${msg.maxAttempts}`,
                    },
                    { label: t("nextAttemptAt"), value: formatIstDateTime(msg.nextAttemptAt) },
                    { label: t("sentAt"), value: formatIstDateTime(msg.sentAt) },
                    { label: t("colTime"), value: formatIstDateTime(msg.createdAt) },
                    ...(msg.channel === "PUSH" && msg.link
                      ? [{ label: t("pushLink"), value: msg.link, mono: true }]
                      : []),
                  ]}
                />

                {msg.lastError && (
                  <div className="rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-3 text-xs text-[var(--admin-danger-fg,#B91C1C)] space-y-1">
                    <div className="font-semibold">{t("failureReason")}</div>
                    <p className="wrap-anywhere leading-relaxed">{redactSensitive(msg.lastError)}</p>
                  </div>
                )}
                <IssueHint issue={issue} />

                {msg.providerResponse && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {tc("providerResponse")}
                    </h3>
                    <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-[11px] whitespace-pre-wrap wrap-anywhere">
                      {redactSensitive(msg.providerResponse)}
                    </pre>
                  </div>
                )}

                {/* Message body */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("bodyTitle")}
                    </h3>
                    {msg.channel === "EMAIL" && msg.body && msg.category !== "OTP" && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant={bodyTab === "preview" ? "default" : "outline"}
                          onClick={() => setBodyTab("preview")}
                          className="h-7 gap-1 px-2 text-xs"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          {t("bodyTabPreview")}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={bodyTab === "code" ? "default" : "outline"}
                          onClick={() => setBodyTab("code")}
                          className="h-7 gap-1 px-2 text-xs"
                        >
                          <Code2 className="h-3 w-3" aria-hidden="true" />
                          {t("bodyTabCode")}
                        </Button>
                      </div>
                    )}
                  </div>

                  {msg.subject && (
                    <div className="text-xs">
                      <span className="font-semibold text-muted-foreground">{t("subjectLabel")}: </span>
                      <span className="text-foreground">{msg.subject}</span>
                    </div>
                  )}
                  {msg.title && (
                    <div className="text-xs">
                      <span className="font-semibold text-muted-foreground">{t("titleLabel")}: </span>
                      <span className="text-foreground">{msg.title}</span>
                    </div>
                  )}

                  {msg.category === "OTP" ? (
                    <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                      {t("bodyRedactedNote")}
                    </p>
                  ) : !msg.body ? (
                    <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                      {t("bodyEmpty")}
                    </p>
                  ) : msg.channel === "EMAIL" && bodyTab === "preview" ? (
                    <SandboxedEmailIframe
                      html={msg.body}
                      title="Email message body"
                      className="min-h-[320px]"
                    />
                  ) : (
                    <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap wrap-anywhere">
                      {msg.body}
                    </pre>
                  )}
                </div>

                {/* Attempt log */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("attemptsTitle")} ({msg.attemptLog?.length ?? 0})
                  </h3>
                  {!msg.attemptLog || msg.attemptLog.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t("attemptsEmpty")}</p>
                  ) : (
                    <ol className="space-y-2">
                      {msg.attemptLog.map((att, idx) => (
                        <li
                          key={`${att.at}-${idx}`}
                          className="rounded-lg border border-border bg-card p-3 space-y-1.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={
                                att.ok
                                  ? "inline-flex items-center gap-1 font-semibold text-[var(--admin-success-fg,#146C36)]"
                                  : "inline-flex items-center gap-1 font-semibold text-[var(--admin-danger-fg,#B91C1C)]"
                              }
                            >
                              {att.ok ? (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {att.ok ? t("attemptOk") : t("attemptFailed")}
                              {att.code && (
                                <code className="ml-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                                  {att.code}
                                </code>
                              )}
                            </span>
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {formatIstDateTime(att.at)}
                            </span>
                          </div>
                          {att.error && (
                            <p className="text-[var(--admin-danger-fg,#B91C1C)] wrap-anywhere">
                              {redactSensitive(att.error)}
                            </p>
                          )}
                          {att.response && (
                            <pre className="max-h-24 overflow-auto rounded bg-muted/50 p-2 font-mono text-[11px] whitespace-pre-wrap wrap-anywhere">
                              {redactSensitive(att.response)}
                            </pre>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {confirmRetry && msg && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmRetry(false)}
          title={t("sendAgainConfirmTitle")}
          description={t("sendAgainConfirmDescription")}
          submitLabel={t("sendAgain")}
          tone="warning"
          size="sm"
          onSubmit={async () => {
            if (retryStateOf(msg) !== "manual") return;
            try {
              const res = await notificationsAdminService.retryMessage(msg.id);
              query.setData(() => res.data);
              onRetried(res.data);
              toast.success(res.message || t("retriedToast"));
            } catch (err) {
              const parsed = parseAdminApiError(err);
              if (parsed.code === "NOTIFICATION_MESSAGE_NOT_RETRYABLE") query.reload();
              throw parsed;
            }
          }}
        />
      )}
    </>
  );
}
