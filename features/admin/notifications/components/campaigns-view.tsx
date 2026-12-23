"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ChevronRight, Lock, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  TotalCount,
} from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type {
  NotificationCampaign,
  NotificationCampaignStatus,
  NotificationChannel,
} from "@/types/notifications";
import {
  CampaignStatusBadge,
  ChannelBadge,
  formatIstDateTime,
} from "./notifications-shared";

export function CampaignsView() {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.campaigns");
  const tc = useTranslations("notifications.common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canSend = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_SEND);

  const [status, setStatus] = React.useState<string>(searchParams?.get("status") || "");
  const [channel, setChannel] = React.useState<string>(searchParams?.get("channel") || "");
  const { page, setPage, limit, setLimit } = usePageState(searchParams, 20);
  const [deleting, setDeleting] = React.useState<NotificationCampaign | null>(null);

  useUrlQuerySync("/admin/notifications/campaigns", {
    status: status || null,
    channel: channel || null,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const listKey = canRead ? `notifications:campaigns:${status}:${channel}:${page}:${limit}` : null;

  const list = useAdminList(listKey, () =>
    notificationsAdminService.listCampaigns({
      status: (status || undefined) as NotificationCampaignStatus | undefined,
      channel: (channel || undefined) as NotificationChannel | undefined,
      page,
      limit,
    })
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
            {canSend && (
              <Button asChild size="sm" className="h-9 gap-1.5 rounded-lg">
                <Link href="/admin/notifications/campaigns/new">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("newCampaign")}
                </Link>
              </Button>
            )}
          </>
        }
      />

      {!canSend && user && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{tc("readOnlyNote")}</span>
        </div>
      )}

      <Card className="border-border/80 py-0 gap-0 shadow-xs">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              allLabel={t("allStatuses")}
              ariaLabel={tc("status")}
              className="sm:w-[160px]"
              options={[
                { value: "DRAFT", label: tc("campaignStatuses.DRAFT") },
                { value: "SCHEDULED", label: tc("campaignStatuses.SCHEDULED") },
                { value: "SENDING", label: tc("campaignStatuses.SENDING") },
                { value: "COMPLETED", label: tc("campaignStatuses.COMPLETED") },
                { value: "CANCELLED", label: tc("campaignStatuses.CANCELLED") },
              ]}
            />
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
          </div>
          <TotalCount total={list.meta.total_items} />
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="border-border/80 py-0 gap-0 overflow-hidden shadow-xs">
        {firstLoad ? (
          <ListSkeleton rows={6} />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={Megaphone}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              canSend ? (
                <Button asChild size="sm">
                  <Link href="/admin/notifications/campaigns/new">
                    <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    {t("newCampaign")}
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
                    <TableHead>{t("colName")}</TableHead>
                    <TableHead>{t("colChannel")}</TableHead>
                    <TableHead>{t("colStatus")}</TableHead>
                    <TableHead>{t("colAudience")}</TableHead>
                    <TableHead>{t("colScheduled")}</TableHead>
                    <TableHead>{t("colCounts")}</TableHead>
                    <TableHead className="text-right">{t("colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.items.map((c) => {
                    const canDelete = canSend && (c.status === "DRAFT" || c.status === "CANCELLED");
                    const canEdit = canSend && c.status === "DRAFT";
                    return (
                      <TableRow
                        key={c.id}
                        className="cursor-pointer"
                        onClick={() => router.push(`/admin/notifications/campaigns/${c.id}`)}
                      >
                        <TableCell className="min-w-[200px] whitespace-normal">
                          <div className="font-medium text-foreground">{c.name}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {c.template.name}
                          </div>
                        </TableCell>
                        <TableCell>
                          <ChannelBadge channel={c.channel} />
                        </TableCell>
                        <TableCell>
                          <CampaignStatusBadge status={c.status} />
                        </TableCell>
                        <TableCell className="min-w-[180px] max-w-[240px] whitespace-normal text-xs text-muted-foreground">
                          {c.audienceLabel}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          {c.completedAt
                            ? formatIstDateTime(c.completedAt)
                            : c.scheduledAt
                              ? formatIstDateTime(c.scheduledAt)
                              : "—"}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap tabular-nums">
                          <div className="flex items-center gap-2">
                            <span className="text-[var(--admin-success-fg,#146C36)] font-medium">
                              {c.counts.sent} {tc("sent").toLowerCase()}
                            </span>
                            {c.counts.pending > 0 && (
                              <span className="text-[var(--admin-warning-fg,#8A5300)]">
                                {c.counts.pending} {tc("pending").toLowerCase()}
                              </span>
                            )}
                            {c.counts.failed > 0 && (
                              <span className="text-[var(--admin-danger-fg,#B91C1C)]">
                                {c.counts.failed} {tc("failed").toLowerCase()}
                              </span>
                            )}
                            {c.totalCount > 0 && (
                              <span className="text-muted-foreground">/ {c.totalCount}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell
                          className="text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex justify-end items-center gap-1">
                            {canEdit && (
                              <Button
                                asChild
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                title={tc("edit")}
                              >
                                <Link
                                  href={`/admin/notifications/campaigns/${c.id}/edit`}
                                  aria-label={`${tc("edit")} ${c.name}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </Link>
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setDeleting(c)}
                                aria-label={`${tc("delete")} ${c.name}`}
                                title={tc("delete")}
                                className="h-8 w-8 p-0 text-[var(--admin-danger-fg,#B91C1C)] hover:bg-[var(--admin-danger-bg,#FEF2F2)] hover:text-[var(--admin-danger-fg,#B91C1C)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            )}
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1 rounded-lg text-xs"
                            >
                              <Link href={`/admin/notifications/campaigns/${c.id}`}>
                                {tc("open")}
                                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            </Button>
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
                itemLabel="campaigns"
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
            const res = await notificationsAdminService.deleteCampaign(deleting.id);
            toast.success(res.message || t("deletedToast"));
            list.reload();
          }}
        />
      )}
    </div>
  );
}
