"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, FileText, Lock, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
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
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import { pushReadiness } from "@/features/admin/notifications/notification-rules";
import {
  canEditTemplate,
  canTestTemplate,
  isOtpSmsTemplate,
  isRetiredOtpTemplate,
} from "@/features/admin/notifications/otp-policy";
import {
  useAdminList,
  useAdminQuery,
  usePageState,
  useUrlQuerySync,
} from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type {
  NotificationCategory,
  NotificationChannel,
  NotificationTemplate,
  NotificationTrigger,
} from "@/types/notifications";
import { CategoryBadge, ChannelBadge, TestRecipientBox } from "./notifications-shared";

const NO_TRIGGER = "__none__";
/** The system push the rider app gets for a new trip (not an automation). */
const RIDER_TRIP_TEMPLATE_CODE = "rider_trip_assigned";

export function TemplatesView() {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.templates");
  const tc = useTranslations("notifications.common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_MANAGE);

  const [channel, setChannel] = React.useState<string>(searchParams?.get("channel") || "");
  const [category, setCategory] = React.useState<string>(searchParams?.get("category") || "");
  const [activeFilter, setActiveFilter] = React.useState<string>(searchParams?.get("isActive") || "");
  const [search, setSearch] = React.useState<string>(searchParams?.get("q") || "");
  const debouncedSearch = useDebounce(search, 300);
  const { page, setPage, limit, setLimit } = usePageState(searchParams, 20);

  const [deleting, setDeleting] = React.useState<NotificationTemplate | null>(null);
  const [testing, setTesting] = React.useState<NotificationTemplate | null>(null);

  useUrlQuerySync("/admin/notifications/templates", {
    channel: channel || null,
    category: category || null,
    isActive: activeFilter || null,
    q: debouncedSearch.trim() || null,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const isActiveParam =
    activeFilter === "true" ? true : activeFilter === "false" ? false : undefined;

  const listKey = canRead
    ? `notifications:templates:${channel}:${category}:${activeFilter}:${debouncedSearch.trim()}:${page}:${limit}`
    : null;

  const list = useAdminList(listKey, () =>
    notificationsAdminService.listTemplates({
      channel: (channel || undefined) as NotificationChannel | undefined,
      category: (category || undefined) as NotificationCategory | undefined,
      isActive: isActiveParam,
      q: debouncedSearch.trim() || undefined,
      page,
      limit,
    })
  );

  const triggersQuery = useAdminQuery(canRead && testing ? "notifications:triggers" : null, () =>
    notificationsAdminService.listTriggers().then((r) => r.data.triggers ?? [])
  );

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_READ}
        description={tc("permissionRead")}
      />
    );
  }

  const firstLoad = !list.data && !list.error;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <RefreshButton loading={list.loading && !firstLoad} onClick={list.reload} />
            {canManage && (
              <Button asChild size="sm" className="h-9 gap-1.5 rounded-lg">
                <Link href="/admin/notifications/templates/new">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("newTemplate")}
                </Link>
              </Button>
            )}
          </>
        }
      />

      {!canManage && user && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{tc("readOnlyNote")}</span>
        </div>
      )}

      <Card className="border-border/80 py-0 gap-0 shadow-xs">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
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
              className="sm:w-[145px]"
              options={[
                { value: "SMS", label: tc("channels.SMS") },
                { value: "EMAIL", label: tc("channels.EMAIL") },
                { value: "PUSH", label: tc("channels.PUSH") },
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
                { value: "TRANSACTIONAL", label: tc("categories.TRANSACTIONAL") },
                { value: "MARKETING", label: tc("categories.MARKETING") },
                { value: "OTP", label: tc("categories.OTP") },
              ]}
            />
            <FilterSelect
              value={activeFilter}
              onChange={(v) => {
                setActiveFilter(v);
                setPage(1);
              }}
              allLabel={t("allStatuses")}
              ariaLabel={tc("status")}
              className="sm:w-[130px]"
              options={[
                { value: "true", label: tc("active") },
                { value: "false", label: tc("inactive") },
              ]}
            />
          </div>
          <TotalCount total={list.meta.total_items} />
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 py-0 gap-0 overflow-hidden shadow-xs">
        {firstLoad ? (
          <ListSkeleton rows={8} />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={FileText}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              canManage ? (
                <Button asChild size="sm">
                  <Link href="/admin/notifications/templates/new">
                    <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    {t("newTemplate")}
                  </Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("colTemplate")}</TableHead>
                    <TableHead>{t("colChannel")}</TableHead>
                    <TableHead>{t("colCategory")}</TableHead>
                    <TableHead>{t("colStatus")}</TableHead>
                    <TableHead>{t("colUsage")}</TableHead>
                    <TableHead className="text-right">{t("colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.items.map((tpl) => {
                    const totalUsage = tpl.usage.automations + tpl.usage.campaigns;
                    const canDelete = canManage && !tpl.isSystem && totalUsage === 0;
                    return (
                      <TableRow
                        key={tpl.id}
                        className="cursor-pointer"
                        onClick={() => router.push(`/admin/notifications/templates/${tpl.id}`)}
                      >
                        <TableCell className="min-w-[220px] whitespace-normal">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-foreground">{tpl.name}</span>
                            {tpl.isSystem && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                {tc("system")}
                              </span>
                            )}
                            {isRetiredOtpTemplate(tpl) && (
                              <StatusBadge label={t("retiredBadge")} tone="danger" />
                            )}
                            {isOtpSmsTemplate(tpl) && (
                              <StatusBadge label={t("otpSmsOnlyBadge")} tone="info" />
                            )}
                          </div>
                          <div className="font-mono text-xs text-muted-foreground mt-0.5">
                            {tpl.code}
                          </div>
                        </TableCell>
                        <TableCell>
                          <ChannelBadge channel={tpl.channel} />
                        </TableCell>
                        <TableCell>
                          <CategoryBadge category={tpl.category} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            label={tpl.isActive ? tc("active") : tc("inactive")}
                            tone={tpl.isActive ? "success" : "neutral"}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {totalUsage === 0 ? (
                            t("usageUnused")
                          ) : (
                            <span className="tabular-nums">
                              {[
                                tpl.usage.automations > 0
                                  ? t("usageAutomations", { count: tpl.usage.automations })
                                  : null,
                                tpl.usage.campaigns > 0
                                  ? t("usageCampaigns", { count: tpl.usage.campaigns })
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell
                          className="text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex justify-end items-center gap-1">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1 rounded-lg text-xs"
                            >
                              <Link href={`/admin/notifications/templates/${tpl.id}`}>
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                {canManage && canEditTemplate(tpl) ? tc("edit") : tc("view")}
                              </Link>
                            </Button>
                            {canManage && canTestTemplate(tpl) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setTesting(tpl)}
                                aria-label={`${tc("sendTest")} ${tpl.name}`}
                                title={tc("sendTest")}
                                className="h-8 w-8 p-0"
                              >
                                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            )}
                            {canManage && canDelete && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setDeleting(tpl)}
                                aria-label={`${tc("delete")} ${tpl.name}`}
                                title={tc("delete")}
                                className="h-8 w-8 p-0 text-[var(--admin-danger-fg,#B91C1C)] hover:bg-[var(--admin-danger-bg,#FEF2F2)] hover:text-[var(--admin-danger-fg,#B91C1C)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="border-t border-border px-4 py-3">
              <AdminPaginationBar
                meta={list.meta}
                link={list.link}
                onPageChange={setPage}
                onPageSizeChange={setLimit}
                itemLabel="templates"
              />
            </div>
          </>
        )}
      </Card>

      {deleting && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDeleting(null)}
          title={t("deleteTitle", { name: deleting.name })}
          description={t("deleteDescription")}
          submitLabel={tc("delete")}
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await notificationsAdminService.deleteTemplate(deleting.id);
            toast.success(res.message || t("deletedToast"));
            list.reload();
          }}
        />
      )}

      {testing && (
        <TemplateTestDialog
          template={testing}
          triggers={triggersQuery.data ?? []}
          onClose={() => setTesting(null)}
        />
      )}
    </div>
  );
}

export function TemplateTestDialog({
  template,
  triggers,
  defaultTrigger,
  variables,
  onClose,
}: {
  template: NotificationTemplate;
  triggers: NotificationTrigger[];
  defaultTrigger?: string;
  /** Sample values typed in the editor; they win over the trigger's examples. */
  variables?: Record<string, string>;
  onClose: () => void;
}) {
  const t = useTranslations("notifications.templates");
  const tc = useTranslations("notifications.common");
  const [triggerKey, setTriggerKey] = React.useState<string>(defaultTrigger || "");

  // The channel's switch and (for push) its readiness: a template test needs the channel on.
  const channelsQuery = useAdminQuery("notifications:channels:test-dialog", () =>
    notificationsAdminService.listChannels().then((r) => r.data.channels ?? [])
  );
  const channelView = channelsQuery.data?.find((c) => c.channel === template.channel) ?? null;
  const readiness = channelView && template.channel === "PUSH" ? pushReadiness(channelView) : null;

  const groups = [...new Set(triggers.map((tr) => tr.audience))].sort((a, b) =>
    a === "CUSTOMER" ? -1 : b === "CUSTOMER" ? 1 : a.localeCompare(b)
  );
  const groupLabel = (aud: string) =>
    aud === "CUSTOMER" ? t("triggerGroupCustomer") : aud === "SELLER" ? t("triggerGroupSeller") : aud;
  const sendVariables =
    variables && triggerKey === defaultTrigger && Object.keys(variables).length ? variables : undefined;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("testDialogTitle", { name: template.name })}</DialogTitle>
          <DialogDescription>{t("testDialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 pt-1">
          {channelView && !channelView.isEnabled ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-3 py-2 text-xs text-[var(--admin-warning-fg,#8A5300)]"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
              <span>{t("testChannelIsOff", { channel: tc(`channels.${template.channel}`) })}</span>
            </div>
          ) : (
            <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              {t("testChannelOffHint")}
            </div>
          )}

          {sendVariables && (
            <p className="text-[11px] text-muted-foreground">
              {t("testUsesSampleValues", { count: Object.keys(sendVariables).length })}
            </p>
          )}

          <TestRecipientBox
            channel={template.channel}
            pushReadiness={readiness}
            preferredTarget={template.code === RIDER_TRIP_TEMPLATE_CODE ? "rider" : undefined}
            confirmOwnNumber={template.channel === "SMS"}
            disabled={!canTestTemplate(template)}
            extra={
              template.category !== "OTP" && triggers.length > 0 ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("testTriggerLabel")}
                  </label>
                  <Select
                    value={triggerKey || NO_TRIGGER}
                    onValueChange={(v) => setTriggerKey(v === NO_TRIGGER ? "" : v)}
                  >
                    <SelectTrigger className="h-9 text-xs" aria-label={t("testTriggerLabel")}>
                      <SelectValue placeholder={t("triggerPickerPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_TRIGGER}>{tc("none")}</SelectItem>
                      {groups.map((aud) => (
                        <SelectGroup key={aud}>
                          <SelectLabel>{groupLabel(aud)}</SelectLabel>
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
                </div>
              ) : undefined
            }
            onSend={(target) =>
              notificationsAdminService
                .testTemplate(template.id, {
                  ...target,
                  trigger: triggerKey || undefined,
                  variables: sendVariables,
                })
                .then((r) => r.data)
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
