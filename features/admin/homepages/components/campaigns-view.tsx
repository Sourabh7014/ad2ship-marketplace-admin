"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Eye,
  Megaphone,
  Pencil,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import { DetailGrid } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { FormDialog } from "@/components/admin/form-dialog";
import {
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { useAdminList, useAdminQuery, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import useDebounce from "@/hooks/use-debounce";
import { isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { HomeCampaignDetail, HomeCampaignRow, SpanStatus } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import { CampaignFormDialog } from "./campaign-form-dialog";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  HomepageUsagePanel,
  SpanStatusBadge,
  useClientMounted,
} from "./homepage-shared";

const STATUS_TABS: { value: "ALL" | SpanStatus; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "INACTIVE", label: "Off" },
  { value: "EXPIRED", label: "Expired" },
];

function formatDeliveryScope(types: string[]) {
  if (!types || types.length === 0) return "Standard + Same-day";
  return types.map((t) => (t === "SAME_DAY" ? "Same-day" : "Standard")).join(" + ");
}

export function CampaignsView() {
  const searchParams = useSearchParams();
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManageContent = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT);

  const [status, setStatus] = React.useState<"ALL" | SpanStatus>(() => {
    const s = (searchParams?.get("status") || "").toUpperCase();
    return STATUS_TABS.some((t) => t.value === s) ? (s as SpanStatus) : "ALL";
  });
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const q = useDebounce(search.trim().slice(0, 100), 350);
  const { page, setPage, limit, setLimit } = usePageState(searchParams);

  const [selectedId, setSelectedId] = React.useState<string | null>(() => {
    const id = searchParams?.get("id") || "";
    return isValidUuid(id) ? id : null;
  });

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingDetail, setEditingDetail] = React.useState<HomeCampaignDetail | null>(null);
  const [togglingRow, setTogglingRow] = React.useState<HomeCampaignRow | HomeCampaignDetail | null>(null);
  const [deletingRow, setDeletingRow] = React.useState<HomeCampaignRow | HomeCampaignDetail | null>(null);

  useUrlQuerySync(
    "/admin/homepages/campaigns",
    mounted
      ? {
          status: status === "ALL" ? null : status,
          q: search.trim() || null,
          page: page > 1 ? page : null,
          limit: limit !== 20 ? limit : null,
          id: selectedId,
        }
      : {}
  );

  const list = useAdminList<HomeCampaignRow>(
    mounted && canRead ? ["campaigns", q, status, page, limit].join("|") : null,
    () =>
      homepagesAdminService.listCampaigns({
        page,
        limit,
        q: q || undefined,
        status: status === "ALL" ? undefined : status,
      })
  );

  const detail = useAdminQuery<{ data: HomeCampaignDetail }>(
    mounted && canRead && selectedId ? `campaign-detail:${selectedId}` : null,
    () => homepagesAdminService.getCampaign(selectedId!)
  );

  if (!mounted || !user) {
    return <HomepageLoadingShell />;
  }

  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description="to view homepage campaigns."
      />
    );
  }

  const refreshAll = () => {
    list.reload();
    if (selectedId) detail.reload();
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-10 max-w-[1600px] mx-auto">
      <HomepageBreadcrumbs
        items={[
          { label: "Homepage", href: "/admin/homepages" },
          { label: "Campaigns" },
        ]}
      />

      <AdminPageHeader
        title="Homepage Campaigns"
        description="Merchandising time windows over collections. Separate from checkout coupon funding campaigns and seller agreements."
        actions={
          <div className="flex items-center gap-2">
            <RefreshButton loading={list.loading} onClick={refreshAll} />
            {canManageContent && (
              <Button
                type="button"
                size="sm"
                onClick={() => setCreateOpen(true)}
                className="gap-1.5 rounded-lg"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Campaign
              </Button>
            )}
          </div>
        }
      />

      <Card className="border-border/80 bg-muted/20 py-0">
        <CardContent className="flex items-start gap-2.5 px-4 py-3 text-xs text-muted-foreground">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" aria-hidden="true" />
          <span>
            Homepage campaigns choose which collection appears during a window and never create
            discounts or modify prices. When a Campaign-source carousel has no pinned campaign, the
            backend picks the highest-priority active campaign running at request time.
          </span>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card className="border-border/80 bg-card py-0 shadow-xs">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search campaign or collection"
          />
          <FilterTabGroup
            options={STATUS_TABS}
            value={status}
            onChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
            ariaLabel="Filter homepage campaigns by status"
          />
          <div className="lg:ml-auto">
            {list.data && !list.error && (
              <TotalCount total={list.meta.total_items} label="Campaigns" />
            )}
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}
        {!list.data || (list.error && list.items.length === 0) ? (
          list.loading && <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty
            icon={Megaphone}
            title="No homepage campaigns found"
            description="No merchandising campaigns match the current filters."
          />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Collection</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Delivery Scope</TableHead>
                  <TableHead>Min Discount</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Window (IST)</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((c) => (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(c.id)}
                  >
                    <TableCell className="max-w-[240px] whitespace-normal">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-foreground line-clamp-2 wrap-anywhere">
                          {c.name}
                        </p>
                        {c.isLive && (
                          <Badge variant="success" className="mt-1 text-[10px]">
                            Live on storefront
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">
                      {c.collection.name}
                    </TableCell>
                    <TableCell>
                      <SpanStatusBadge status={c.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDeliveryScope(c.deliveryTypes)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {c.minDiscountPercent !== null ? `${c.minDiscountPercent}%+` : "Any"}
                    </TableCell>
                    <TableCell className="text-xs font-mono tabular-nums">{c.priority}</TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                      {formatIstDateTime(c.startsAt, false)} – {formatIstDateTime(c.endsAt, false)}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2"
                          onClick={() => setSelectedId(c.id)}
                          aria-label={`Inspect ${c.name}`}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        {canManageContent && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2"
                            onClick={() => setTogglingRow(c)}
                            aria-label={c.isActive ? `Deactivate ${c.name}` : `Activate ${c.name}`}
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
        )}
      </Card>

      {list.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={list.meta}
          link={list.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="campaigns"
        />
      )}

      {/* Detail Sheet */}
      <Sheet open={Boolean(selectedId)} onOpenChange={(v) => !v && setSelectedId(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{detail.data?.data.name ?? "Campaign Details"}</SheetTitle>
            <SheetDescription>
              Inspect scheduling, collection target and where this campaign is referenced.
            </SheetDescription>
          </SheetHeader>

          <div className="px-6 pb-6 space-y-4">
            {detail.error && <ErrorBanner error={detail.error} onRetry={detail.reload} />}
            {detail.loading && <ListSkeleton />}
            {detail.data?.data && (
              <CampaignDetailPanel
                campaign={detail.data.data}
                canManageContent={canManageContent}
                onEdit={() => setEditingDetail(detail.data!.data)}
                onToggle={() => setTogglingRow(detail.data!.data)}
                onDelete={() => setDeletingRow(detail.data!.data)}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      {createOpen && (
        <CampaignFormDialog
          campaign={null}
          onClose={() => setCreateOpen(false)}
          onSaved={(saved) => {
            setCreateOpen(false);
            setSelectedId(saved.id);
            refreshAll();
          }}
        />
      )}

      {editingDetail && (
        <CampaignFormDialog
          campaign={editingDetail}
          onClose={() => setEditingDetail(null)}
          onSaved={() => {
            setEditingDetail(null);
            refreshAll();
          }}
        />
      )}

      {togglingRow && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setTogglingRow(null)}
          title={
            togglingRow.isActive
              ? `Turn off "${togglingRow.name}"?`
              : `Activate "${togglingRow.name}"?`
          }
          description="Campaign active status updates immediately on customer homepages."
          submitLabel={togglingRow.isActive ? "Turn Off" : "Activate"}
          tone={togglingRow.isActive ? "warning" : "default"}
          size="sm"
          notice={
            togglingRow.isLive
              ? "This campaign is currently live on storefront pages. Turning it off removes its products from live campaign sections right away."
              : undefined
          }
          onSubmit={async () => {
            const nextActive = !togglingRow.isActive;
            const res = await homepagesAdminService.updateCampaign(togglingRow.id, {
              isActive: nextActive,
            });
            toast.success(res.message || "Campaign availability updated.");
            setTogglingRow(null);
            refreshAll();
          }}
        >
          <p className="text-xs text-muted-foreground">
            Only <code className="font-mono">isActive: {String(!togglingRow.isActive)}</code> will
            be submitted.
          </p>
        </FormDialog>
      )}

      {deletingRow && (
        <DeleteCampaignDialog
          campaign={deletingRow}
          onClose={() => setDeletingRow(null)}
          onDeleted={() => {
            if (selectedId === deletingRow.id) setSelectedId(null);
            setDeletingRow(null);
            refreshAll();
          }}
          onSwitchToDeactivate={() => {
            const target = deletingRow;
            setDeletingRow(null);
            setTogglingRow(target);
          }}
        />
      )}
    </div>
  );
}

function CampaignDetailPanel({
  campaign,
  canManageContent,
  onEdit,
  onToggle,
  onDelete,
}: {
  campaign: HomeCampaignDetail;
  canManageContent: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <SpanStatusBadge status={campaign.status} />
        {campaign.isLive && (
          <Badge variant="success" className="text-[11px]">
            Live on storefront
          </Badge>
        )}
      </div>

      <DetailGrid
        items={[
          { label: "Collection", value: campaign.collection.name },
          { label: "Delivery Scope", value: formatDeliveryScope(campaign.deliveryTypes) },
          { label: "Starts (IST)", value: formatIstDateTime(campaign.startsAt) },
          { label: "Ends (IST)", value: formatIstDateTime(campaign.endsAt) },
          {
            label: "Min Discount",
            value:
              campaign.minDiscountPercent !== null
                ? `${campaign.minDiscountPercent}%+`
                : "No threshold",
          },
          { label: "Priority", value: String(campaign.priority) },
          { label: "Updated", value: formatIstDateTime(campaign.updatedAt) },
        ]}
      />

      <HomepageUsagePanel
        usedBy={campaign.usedBy}
        entityLabel="campaign"
      />

      {canManageContent && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-border/80">
          <Button type="button" size="sm" variant="outline" onClick={onToggle} className="gap-1.5 rounded-lg">
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            {campaign.isActive ? "Turn Off" : "Activate"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onEdit} className="gap-1.5 rounded-lg">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onDelete}
            className="gap-1.5 rounded-lg border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] sm:ml-auto"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      )}
    </div>
  );
}

function DeleteCampaignDialog({
  campaign,
  onClose,
  onDeleted,
  onSwitchToDeactivate,
}: {
  campaign: HomeCampaignRow | HomeCampaignDetail;
  onClose: () => void;
  onDeleted: () => void;
  onSwitchToDeactivate: () => void;
}) {
  const [inUseError, setInUseError] = React.useState(false);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Delete campaign "${campaign.name}"?`}
      description={`Collection: ${campaign.collection.name}`}
      submitLabel="Delete Permanently"
      tone="danger"
      size="sm"
      notice="Campaigns referenced by banners or homepage sections cannot be deleted while in use."
      onSubmit={async () => {
        try {
          const res = await homepagesAdminService.deleteCampaign(campaign.id);
          toast.success(res.message || "Campaign deleted.");
          onDeleted();
        } catch (err: any) {
          if (err?.code === "CAMPAIGN_IN_USE") {
            setInUseError(true);
          }
          throw err;
        }
      }}
    >
      {inUseError && campaign.isActive && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs">
          <span>This campaign is referenced by homepage sections or banners.</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onSwitchToDeactivate}
            className="h-7 text-xs"
          >
            Turn off instead
          </Button>
        </div>
      )}
    </FormDialog>
  );
}
