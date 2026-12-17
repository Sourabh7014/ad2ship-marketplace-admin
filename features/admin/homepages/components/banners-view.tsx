"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Copy,
  Eye,
  ImageIcon,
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
import type { HomeBannerDetail, HomeBannerRow, HomePlatform, SpanStatus } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import { BannerFormDialog } from "./banner-form-dialog";
import { describeActionPreview } from "./home-action-builder";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  HomepageMediaThumb,
  HomepageUsagePanel,
  PlatformBadge,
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

export function BannersView() {
  const searchParams = useSearchParams();
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManageContent = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT);

  const [platform, setPlatform] = React.useState<HomePlatform | "">(() => {
    const p = (searchParams?.get("platform") || "").toUpperCase();
    return p === "APP" || p === "WEB" ? p : "";
  });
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

  const [formState, setFormState] = React.useState<
    | { mode: "create"; cloneFrom?: HomeBannerDetail | null }
    | { mode: "edit"; banner: HomeBannerDetail }
    | null
  >(null);
  const [toggleBanner, setToggleBanner] = React.useState<HomeBannerRow | HomeBannerDetail | null>(null);
  const [deleteBanner, setDeleteBanner] = React.useState<HomeBannerRow | HomeBannerDetail | null>(null);

  useUrlQuerySync("/admin/homepages/banners", {
    q,
    platform: platform || null,
    status: status === "ALL" ? null : status,
    page: page > 1 ? page : null,
    id: selectedId,
  });

  const list = useAdminList(
    mounted && canRead ? ["banners", q, platform, status, page, limit].join("|") : null,
    () =>
      homepagesAdminService.listBanners({
        q: q || undefined,
        platform: platform || undefined,
        status: status === "ALL" ? undefined : status,
        page,
        limit,
      })
  );

  const detail = useAdminQuery(
    mounted && canRead && selectedId ? `banner-detail:${selectedId}` : null,
    () => homepagesAdminService.getBanner(selectedId!)
  );

  if (!mounted || !user) {
    return <HomepageLoadingShell label="Loading banners" />;
  }
  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description="to view homepage banners."
      />
    );
  }

  const openEditById = async (id: string) => {
    try {
      const res = await homepagesAdminService.getBanner(id);
      setFormState({ mode: "edit", banner: res.data });
    } catch {
      setSelectedId(id);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <div className="space-y-3">
        <HomepageBreadcrumbs
          items={[
            { label: "Homepage", href: "/admin/homepages" },
            { label: "Banners" },
          ]}
        />
        <AdminPageHeader
          eyebrow="Homepage Library"
          title="Banners"
          description="Shared hero, department, and side banners. Turning a banner on or off applies immediately on live homepages; locked live/scheduled banners can be copied and published through a draft."
          actions={
            <>
              <RefreshButton
                loading={list.loading}
                onClick={() => {
                  list.reload();
                  if (selectedId) detail.reload();
                }}
              />
              {canManageContent && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setFormState({ mode: "create" })}
                  className="gap-1.5 rounded-lg"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New Banner
                </Button>
              )}
            </>
          }
        />
      </div>

      {/* Filters */}
      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 flex flex-col lg:flex-row lg:items-center gap-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search banner name or title"
          />
          <FilterSelect
            value={platform}
            onChange={(v) => {
              setPlatform(v as HomePlatform | "");
              setPage(1);
            }}
            options={[
              { value: "APP", label: "Flutter App" },
              { value: "WEB", label: "Customer Website" },
            ]}
            allLabel="All platforms"
            ariaLabel="Filter banners by platform"
          />
          <FilterTabGroup
            options={STATUS_TABS}
            value={status}
            onChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
            ariaLabel="Filter banners by status"
          />
          <div className="lg:ml-auto">
            {list.data && !list.error && (
              <TotalCount total={list.meta.total_items} label="Banners" />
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
            icon={ImageIcon}
            title="No banners found"
            description="No banners match the current filters."
          />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Banner</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Live Usage</TableHead>
                  <TableHead>Schedule (IST)</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((b) => (
                  <TableRow
                    key={b.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(b.id)}
                  >
                    <TableCell className="max-w-[320px] whitespace-normal">
                      <div className="flex items-center gap-3">
                        <HomepageMediaThumb
                          srcPath={b.image?.fileUrl || homepagesAdminService.getMediaFilePath(b.image.id)}
                          alt={b.altText || b.title || b.name}
                          className="h-11 w-20 rounded-md object-cover shrink-0 border border-border bg-muted"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground line-clamp-2 wrap-anywhere">
                            {b.name}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {b.title || b.altText || "—"}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <PlatformBadge platform={b.platform} />
                    </TableCell>
                    <TableCell>
                      <SpanStatusBadge status={b.status} />
                    </TableCell>
                    <TableCell>
                      {b.isLive ? (
                        <Badge variant="success" className="text-[11px]">
                          Live on storefront
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not live</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                      {b.startsAt || b.endsAt
                        ? `${formatIstDateTime(b.startsAt, false)} – ${formatIstDateTime(b.endsAt, false)}`
                        : "Always"}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Inspect ${b.name}`}
                          onClick={() => setSelectedId(b.id)}
                          className="h-8 px-2 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        {canManageContent && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={b.isActive ? `Turn off ${b.name}` : `Turn on ${b.name}`}
                              onClick={() => setToggleBanner(b)}
                              className="h-8 px-2 text-xs"
                            >
                              <Power className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit ${b.name}`}
                              onClick={() => void openEditById(b.id)}
                              className="h-8 px-2 text-xs"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Delete ${b.name}`}
                              onClick={() => setDeleteBanner(b)}
                              className="h-8 px-2 text-xs text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </>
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
          itemLabel="banners"
        />
      )}

      {/* Detail Sheet */}
      <Sheet open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto p-0">
          <SheetHeader className="border-b border-border px-5 py-4">
            <SheetTitle className="text-base font-bold pr-8">
              {detail.data?.data.name || "Banner Details"}
            </SheetTitle>
            <SheetDescription>
              Inspect usage across drafts, scheduled releases, and live homepages.
            </SheetDescription>
          </SheetHeader>

          <div className="p-5 space-y-5">
            {detail.error && <ErrorBanner error={detail.error} onRetry={detail.reload} />}
            {detail.loading && !detail.data ? (
              <ListSkeleton rows={4} />
            ) : detail.data?.data ? (
              <BannerDetailContent
                banner={detail.data.data}
                canManage={canManageContent}
                onEdit={() => setFormState({ mode: "edit", banner: detail.data!.data })}
                onCopy={() =>
                  setFormState({ mode: "create", cloneFrom: detail.data!.data })
                }
                onToggle={() => setToggleBanner(detail.data!.data)}
                onDelete={() => setDeleteBanner(detail.data!.data)}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {/* Create / Edit / Copy Form */}
      {formState && (
        <BannerFormDialog
          banner={formState.mode === "edit" ? formState.banner : null}
          cloneFrom={formState.mode === "create" ? formState.cloneFrom : null}
          defaultPlatform={platform || "APP"}
          onClose={() => setFormState(null)}
          onSaved={(saved) => {
            list.reload();
            if (selectedId === saved.id) detail.reload();
            setSelectedId(saved.id);
          }}
          onCreateCopy={(source) => {
            setFormState({ mode: "create", cloneFrom: source });
          }}
        />
      )}

      {/* Quick Toggle Active Dialog (sends ONLY { isActive }) */}
      {toggleBanner && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setToggleBanner(null)}
          title={`${toggleBanner.isActive ? "Turn off" : "Turn on"} "${toggleBanner.name}"?`}
          description={`Platform: ${toggleBanner.platform === "APP" ? "Flutter App" : "Customer Website"}`}
          submitLabel={toggleBanner.isActive ? "Turn Off Now" : "Turn On Now"}
          tone={toggleBanner.isActive ? "warning" : "approve"}
          size="sm"
          notice={
            toggleBanner.isLive
              ? "This banner is currently LIVE. Toggling availability takes effect on the customer storefront immediately (subject to short browser caching)."
              : "Changes availability for any homepage referencing this banner."
          }
          onSubmit={async () => {
            const res = await homepagesAdminService.updateBanner(toggleBanner.id, {
              isActive: !toggleBanner.isActive,
            });
            toast.success(res.message || "Banner updated.");
            list.reload();
            if (selectedId === toggleBanner.id) detail.reload();
          }}
        />
      )}

      {/* Delete Banner Dialog */}
      {deleteBanner && (
        <DeleteBannerDialog
          banner={deleteBanner}
          onClose={() => setDeleteBanner(null)}
          onDeleted={() => {
            if (selectedId === deleteBanner.id) setSelectedId(null);
            list.reload();
          }}
          onSwitchToDeactivate={() => {
            const target = deleteBanner;
            setDeleteBanner(null);
            setToggleBanner(target);
          }}
        />
      )}
    </div>
  );
}

function BannerDetailContent({
  banner,
  canManage,
  onEdit,
  onCopy,
  onToggle,
  onDelete,
}: {
  banner: HomeBannerDetail;
  canManage: boolean;
  onEdit: () => void;
  onCopy: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const isLocked = banner.usedBy.some((u) => u.state === "LIVE" || u.state === "SCHEDULED");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <PlatformBadge platform={banner.platform} />
        <SpanStatusBadge status={banner.status} />
        {banner.isLive && <Badge variant="success">Live on storefront</Badge>}
      </div>

      {isLocked && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Banner content locked by live or scheduled homepage</p>
            <p>
              You can toggle it on/off immediately, or use <strong>Create Copy</strong> to prepare a new version and publish it through a draft.
            </p>
          </div>
        </div>
      )}

      {/* Image previews */}
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold">
            {banner.platform === "WEB" ? "Desktop Image" : "Banner Image"} ({banner.image.width} × {banner.image.height} px)
          </p>
          <div className="rounded-xl border border-border bg-muted/30 p-2">
            <HomepageMediaThumb
              srcPath={banner.image.fileUrl || homepagesAdminService.getMediaFilePath(banner.image.id)}
              alt={banner.altText || banner.title || banner.name}
              className="max-h-52 w-full rounded-lg object-contain mx-auto"
            />
          </div>
        </div>

        {banner.platform === "WEB" && banner.mobileImage && (
          <div className="space-y-1">
            <p className="text-xs font-semibold">
              Mobile Image ({banner.mobileImage.width} × {banner.mobileImage.height} px)
            </p>
            <div className="rounded-xl border border-border bg-muted/30 p-2">
              <HomepageMediaThumb
                srcPath={
                  banner.mobileImage.fileUrl ||
                  homepagesAdminService.getMediaFilePath(banner.mobileImage.id)
                }
                alt={`${banner.name} mobile`}
                className="max-h-44 w-full rounded-lg object-contain mx-auto"
              />
            </div>
          </div>
        )}
      </div>

      <HomepageUsagePanel usedBy={banner.usedBy} entityLabel="banner" />

      <DetailGrid
        columns={2}
        items={[
          { label: "Tag", value: banner.tag },
          { label: "Offer prefix", value: banner.offerPrefix },
          { label: "Title", value: banner.title },
          { label: "Highlight", value: banner.highlight },
          { label: "Subtitle", value: banner.subtitle, wide: true },
          { label: "CTA label", value: banner.ctaLabel },
          { label: "Alt text", value: banner.altText },
          banner.platform === "WEB" ? { label: "Theme", value: banner.theme } : null,
          { label: "Campaign window", value: banner.campaign?.name },
          { label: "Starts at (IST)", value: formatIstDateTime(banner.startsAt) },
          { label: "Ends at (IST)", value: formatIstDateTime(banner.endsAt) },
          {
            label: "Destination link",
            value: describeActionPreview(
              banner.action
                ? {
                    type: banner.action.type,
                    targetId: banner.action.targetId,
                    sectionKey: banner.action.sectionKey,
                    url: banner.action.url,
                    filters: banner.action.filters,
                  }
                : null
            ),
            wide: true,
          },
        ]}
      />

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
          <Button type="button" size="sm" variant="outline" onClick={onToggle} className="gap-1.5 rounded-lg">
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            {banner.isActive ? "Turn Off" : "Turn On"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCopy} className="gap-1.5 rounded-lg">
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Create Copy
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onEdit} className="gap-1.5 rounded-lg">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {isLocked ? "Inspect / Edit" : "Edit"}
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

function DeleteBannerDialog({
  banner,
  onClose,
  onDeleted,
  onSwitchToDeactivate,
}: {
  banner: HomeBannerRow | HomeBannerDetail;
  onClose: () => void;
  onDeleted: () => void;
  onSwitchToDeactivate: () => void;
}) {
  const [hasHistoryError, setHasHistoryError] = React.useState(false);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Delete banner "${banner.name}"?`}
      description={`Platform: ${banner.platform === "APP" ? "Flutter App" : "Website"}`}
      submitLabel="Delete Permanently"
      tone="danger"
      size="sm"
      notice="Only unused banners with no version history can be deleted. Banners referenced in past or current versions should be turned off instead."
      onSubmit={async () => {
        try {
          const res = await homepagesAdminService.deleteBanner(banner.id);
          toast.success(res.message || "Banner deleted.");
          onDeleted();
        } catch (err: any) {
          if (err?.code === "BANNER_HAS_HISTORY") {
            setHasHistoryError(true);
          }
          throw err;
        }
      }}
    >
      {hasHistoryError && banner.isActive && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs">
          <span>Cannot delete because a homepage version references it.</span>
          <Button type="button" size="sm" variant="outline" onClick={onSwitchToDeactivate} className="h-7 text-xs">
            Turn off instead
          </Button>
        </div>
      )}
    </FormDialog>
  );
}
