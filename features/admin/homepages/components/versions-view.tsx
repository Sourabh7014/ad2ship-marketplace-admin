"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarX,
  FilePlus2,
  Globe,
  History,
  PencilLine,
  RotateCcw,
  Smartphone,
} from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import {
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  TotalCount,
} from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { useAdminList, useAdminQuery, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { HomePlatform, HomeVersion, HomepagesOverviewResponse } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import { platformToPath } from "../homepage-rules";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  PlatformBadge,
  VersionStateBadge,
  useClientMounted,
} from "./homepage-shared";
import {
  CancelScheduleDialog,
  CreateDraftDialog,
  RollbackVersionDialog,
} from "./release-dialogs";

export function VersionsView({ platform }: { platform: HomePlatform }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE);
  const canPublish = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH);

  const path = platformToPath(platform);
  const otherPath = platform === "APP" ? "web" : "app";
  const { page, setPage, limit, setLimit } = usePageState(searchParams);

  const [rollbackTarget, setRollbackTarget] = React.useState<HomeVersion | null>(null);
  const [draftFromVersion, setDraftFromVersion] = React.useState<HomeVersion | null>(null);
  const [cancelScheduleOpen, setCancelScheduleOpen] = React.useState(false);

  useUrlQuerySync(
    `/admin/homepages/${path}/versions`,
    mounted
      ? {
          page: page > 1 ? page : null,
          limit: limit !== 20 ? limit : null,
        }
      : {}
  );

  const overview = useAdminQuery<{ data: HomepagesOverviewResponse }>(
    mounted && canRead ? "homepages:overview" : null,
    () => homepagesAdminService.overview()
  );

  const versions = useAdminList<HomeVersion>(
    mounted && canRead ? ["homepages:versions", path, page, limit].join("|") : null,
    () => homepagesAdminService.listVersions(path, { page, limit })
  );

  const summary = React.useMemo(
    () => overview.data?.data.homepages.find((h) => h.platform === platform) ?? null,
    [overview.data, platform]
  );

  const reloadAll = React.useCallback(() => {
    overview.reload();
    versions.reload();
  }, [overview, versions]);

  // Refresh state on window focus and around scheduled activation time
  React.useEffect(() => {
    if (!mounted || !canRead) return;
    const onFocus = () => {
      reloadAll();
    };
    window.addEventListener("focus", onFocus);

    let timer: ReturnType<typeof setTimeout> | null = null;
    if (summary?.scheduled?.publishAt) {
      const ms = new Date(summary.scheduled.publishAt).getTime() - Date.now();
      if (ms > 0 && ms <= 60 * 60 * 1000) {
        timer = setTimeout(() => {
          reloadAll();
        }, ms + 2500);
      }
    }
    return () => {
      window.removeEventListener("focus", onFocus);
      if (timer) clearTimeout(timer);
    };
  }, [mounted, canRead, summary?.scheduled?.publishAt, reloadAll]);

  if (!mounted || !user) {
    return <HomepageLoadingShell />;
  }

  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description="to view version history."
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-12 max-w-[1600px] mx-auto">
      <HomepageBreadcrumbs
        items={[
          { label: "Homepage", href: "/admin/homepages" },
          { label: platform === "APP" ? "App Editor" : "Website Editor", href: `/admin/homepages/${path}` },
          { label: "Version History" },
        ]}
      />

      <AdminPageHeader
        title={`${platform === "APP" ? "Flutter App" : "Customer Website"} Version History`}
        description="Inspect published, scheduled, draft and historical layout versions. Restore any past layout or copy it into a new draft."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" asChild className="gap-1.5 rounded-lg">
              <Link href={`/admin/homepages/${otherPath}/versions`}>
                {platform === "APP" ? (
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Switch to {platform === "APP" ? "Website" : "App"} History
              </Link>
            </Button>
            <Button type="button" size="sm" variant="outline" asChild className="gap-1.5 rounded-lg">
              <Link href={`/admin/homepages/${path}`}>
                <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                Open Editor
              </Link>
            </Button>
            <RefreshButton loading={versions.loading || overview.loading} onClick={reloadAll} />
          </div>
        }
      />

      {/* Current Platform Release Snapshot */}
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="border-border/80 bg-card shadow-xs">
          <CardContent className="p-4 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Currently Live
            </p>
            {summary?.live ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold">v{summary.live.number}</span>
                  <VersionStateBadge state="LIVE" />
                  <span className="text-xs text-muted-foreground">rev {summary.live.revision}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Published {formatIstDateTime(summary.live.publishAt)}
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">No live homepage published yet (v0).</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card shadow-xs">
          <CardContent className="p-4 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Scheduled Release
            </p>
            {summary?.scheduled ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold">v{summary.scheduled.number}</span>
                  <VersionStateBadge state="SCHEDULED" />
                </div>
                <p className="text-xs text-muted-foreground">
                  Goes live {formatIstDateTime(summary.scheduled.publishAt)} (server-driven)
                </p>
                {canPublish && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    onClick={() => setCancelScheduleOpen(true)}
                  >
                    <CalendarX className="h-3 w-3" aria-hidden="true" />
                    Cancel Schedule
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No pending schedule.</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card shadow-xs">
          <CardContent className="p-4 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Active Draft
            </p>
            {summary?.draft ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold">v{summary.draft.number}</span>
                  <VersionStateBadge state="DRAFT" />
                  <span className="text-xs text-muted-foreground">rev {summary.draft.revision}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Updated {formatIstDateTime(summary.draft.updatedAt)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No active draft. You can create a draft from any past or live version below.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {summary?.scheduled && (
        <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <AlertTitle className="text-xs font-semibold">Pending scheduled release</AlertTitle>
          <AlertDescription className="text-xs">
            Version {summary.scheduled.number} is scheduled for{" "}
            {formatIstDateTime(summary.scheduled.publishAt)}. Even if you roll back now, the
            scheduled release will replace it at the scheduled time unless cancelled.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Restoring copies a past version&apos;s layout as a new live version using current prices,
          stock and active library content. Past versions cannot be previewed or deleted directly.
        </span>
        {versions.data && !versions.error && (
          <TotalCount total={versions.meta.total_items} label="Versions" />
        )}
      </div>

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {versions.error && <ErrorBanner error={versions.error} onRetry={versions.reload} />}
        {!versions.data || (versions.error && versions.items.length === 0) ? (
          versions.loading && <ListSkeleton />
        ) : versions.items.length === 0 ? (
          <ListEmpty
            icon={History}
            title="No versions yet"
            description={`Create a draft in the ${platform === "APP" ? "App" : "Website"} editor to begin building versions.`}
          />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Version</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Published / Scheduled (IST)</TableHead>
                  <TableHead>People</TableHead>
                  <TableHead>Timestamps (IST)</TableHead>
                  <TableHead>Release Note</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.items.map((v) => {
                  const canRollbackThis = v.state === "PAST" && canPublish;
                  const canCopyToDraft = v.state !== "DRAFT" && canManage && !summary?.draft;
                  const canCancelThis = v.state === "SCHEDULED" && canPublish;

                  return (
                    <TableRow key={v.id}>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm tabular-nums">v{v.number}</span>
                          <PlatformBadge platform={v.platform} />
                        </div>
                        <p className="text-xs text-muted-foreground font-mono tabular-nums">
                          rev {v.revision}
                        </p>
                      </TableCell>
                      <TableCell>
                        <VersionStateBadge state={v.state} />
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap tabular-nums">
                        {v.publishAt ? formatIstDateTime(v.publishAt) : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-normal">
                        <p>Created: {v.createdBy?.name || "—"}</p>
                        {v.publishedBy && <p>Published: {v.publishedBy.name}</p>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                        <p>Created: {formatIstDateTime(v.createdAt, false)}</p>
                        <p>Updated: {formatIstDateTime(v.updatedAt, false)}</p>
                      </TableCell>
                      <TableCell className="max-w-[240px] text-xs text-muted-foreground whitespace-normal">
                        {v.note ? (
                          <span className="line-clamp-2 wrap-anywhere">{v.note}</span>
                        ) : (
                          <span className="italic opacity-70">No note</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {v.state === "DRAFT" && (
                            <Button type="button" size="sm" variant="outline" asChild className="h-7 text-xs">
                              <Link href={`/admin/homepages/${path}`}>Resume Draft</Link>
                            </Button>
                          )}
                          {canCopyToDraft && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => setDraftFromVersion(v)}
                            >
                              <FilePlus2 className="h-3 w-3" aria-hidden="true" />
                              Use as Draft
                            </Button>
                          )}
                          {canCancelThis && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => setCancelScheduleOpen(true)}
                            >
                              <CalendarX className="h-3 w-3" aria-hidden="true" />
                              Cancel Schedule
                            </Button>
                          )}
                          {canRollbackThis && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => setRollbackTarget(v)}
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Restore Live
                            </Button>
                          )}
                          {v.state === "PAST" && !canPublish && !canCopyToDraft && (
                            <Badge variant="secondary" className="text-[10px]">
                              Past
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
        )}
      </Card>

      {versions.meta.total_items > 0 && (
        <AdminPaginationBar
          meta={versions.meta}
          link={versions.link}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
          itemLabel="versions"
        />
      )}

      {rollbackTarget && (
        <RollbackVersionDialog
          open
          onOpenChange={(open) => !open && setRollbackTarget(null)}
          platform={platform}
          version={rollbackTarget}
          scheduledVersion={summary?.scheduled ?? null}
          onRolledBack={() => {
            setRollbackTarget(null);
            reloadAll();
          }}
        />
      )}

      {draftFromVersion && (
        <CreateDraftDialog
          open
          onOpenChange={(open) => !open && setDraftFromVersion(null)}
          platform={platform}
          liveVersion={summary?.live ?? null}
          fromVersion={draftFromVersion}
          onCreated={() => {
            setDraftFromVersion(null);
            reloadAll();
            router.push(`/admin/homepages/${path}`);
          }}
          onResumeExisting={() => {
            setDraftFromVersion(null);
            reloadAll();
            router.push(`/admin/homepages/${path}`);
          }}
        />
      )}

      {summary?.scheduled && cancelScheduleOpen && (
        <CancelScheduleDialog
          open
          onOpenChange={setCancelScheduleOpen}
          platform={platform}
          scheduled={summary.scheduled}
          hasDraft={Boolean(summary.draft)}
          onCancelled={() => {
            setCancelScheduleOpen(false);
            reloadAll();
          }}
        />
      )}
    </div>
  );
}
