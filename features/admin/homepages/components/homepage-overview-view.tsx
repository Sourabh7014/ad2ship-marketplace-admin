"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  FolderKanban,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Smartphone,
  Sparkles,
  Tags,
  Truck,
  XCircle,
} from "lucide-react";
import { DetailGrid, SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUser } from "@/context/UserContext";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { HomePlatform, HomepageSummary, HomeVersion } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import {
  SECTION_UI_META,
  formatRangeSummary,
  isKnownSectionType,
  platformToPath,
} from "../homepage-rules";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  PlatformBadge,
  VersionStateBadge,
  useClientMounted,
} from "./homepage-shared";
import { CancelScheduleDialog, CreateDraftDialog } from "./release-dialogs";

export function HomepageOverviewView() {
  const router = useRouter();
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE);
  const canPublish = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH);

  const overviewQuery = useAdminQuery(
    mounted && canRead ? "homepage-overview" : null,
    () => homepagesAdminService.overview()
  );

  const [createDraftFor, setCreateDraftFor] = React.useState<{
    platform: HomePlatform;
    live: HomeVersion | null;
  } | null>(null);
  const [cancelScheduleFor, setCancelScheduleFor] = React.useState<{
    platform: HomePlatform;
    scheduled: HomeVersion;
    hasDraft: boolean;
  } | null>(null);
  const [showRulesMatrix, setShowRulesMatrix] = React.useState(false);

  if (!mounted || !user) {
    return <HomepageLoadingShell label="Loading homepage overview" />;
  }
  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description="to view homepage layouts, shared content, and version history."
      />
    );
  }

  const payload = overviewQuery.data?.data ?? null;
  const appSummary = payload?.homepages.find((h) => h.platform === "APP") ?? null;
  const webSummary = payload?.homepages.find((h) => h.platform === "WEB") ?? null;
  const sectionRules = payload?.sectionTypes ?? [];
  const unknownRuleTypes = [...new Set(sectionRules.filter((r) => !isKnownSectionType(r.type)).map((r) => r.type))];

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="space-y-3">
        <HomepageBreadcrumbs items={[{ label: "Homepage" }]} />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Merchandising
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Homepage Management
            </h1>
            <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
              Manage the Flutter App and Customer Website homepages independently. Drafts stay private until published or scheduled; shared banners, collections, campaigns, tabs, and delivery settings apply directly where referenced.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <RefreshButton loading={overviewQuery.loading} onClick={overviewQuery.reload} />
          </div>
        </div>
      </div>

      {overviewQuery.error && (
        <ErrorBanner error={overviewQuery.error} onRetry={overviewQuery.reload} />
      )}

      {unknownRuleTypes.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">New server section rule detected</p>
            <p>
              Unfamiliar type{unknownRuleTypes.length > 1 ? "s" : ""} reported by the backend:{" "}
              <code className="font-mono">{unknownRuleTypes.join(", ")}</code>. Existing sections of these types are preserved read-only.
            </p>
          </div>
        </div>
      )}

      {/* Platform cards */}
      {overviewQuery.loading && !payload ? (
        <HomepageLoadingShell label="Loading platform summaries" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {(["APP", "WEB"] as const).map((platform) => {
            const summary: HomepageSummary | null =
              platform === "APP" ? appSummary : webSummary;
            const path = platformToPath(platform);
            const Icon = platform === "APP" ? Smartphone : Globe;
            const label = platform === "APP" ? "Flutter App Homepage" : "Customer Website Homepage";
            const sublabel =
              platform === "APP"
                ? "Mobile app sections, tab-targeted rails, and swipe sliders."
                : "Desktop & mobile web hero slots, collection groups, and editorial looks.";

            return (
              <Card key={platform} className="border-border/80 bg-card shadow-xs flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                        <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base font-bold">{label}</CardTitle>
                          <PlatformBadge platform={platform} />
                        </div>
                        <CardDescription className="text-xs">{sublabel}</CardDescription>
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    {/* Live status */}
                    <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">Live Version</span>
                        {summary?.live ? (
                          <VersionStateBadge state="LIVE" />
                        ) : (
                          <Badge variant="outline" className="text-[11px]">
                            Nothing published
                          </Badge>
                        )}
                      </div>
                      {summary?.live ? (
                        <DetailGrid
                          columns={2}
                          items={[
                            { label: "Version", value: `v${summary.live.number}` },
                            { label: "Published", value: formatIstDateTime(summary.live.publishAt) },
                            { label: "Published by", value: summary.live.publishedBy?.name || "System" },
                            { label: "Note", value: summary.live.note || "—" },
                          ]}
                        />
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          No live version has been published yet. Shoppers currently receive an empty {platform === "APP" ? "app" : "website"} homepage (version 0).
                        </p>
                      )}
                    </div>

                    {/* Active Draft status */}
                    <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">Working Draft</span>
                        {summary?.draft ? (
                          <VersionStateBadge state="DRAFT" />
                        ) : (
                          <span className="text-[11px] text-muted-foreground">No open draft</span>
                        )}
                      </div>
                      {summary?.draft ? (
                        <DetailGrid
                          columns={2}
                          items={[
                            {
                              label: "Draft",
                              value: `v${summary.draft.number} · Rev ${summary.draft.revision}`,
                            },
                            { label: "Last edited", value: formatIstDateTime(summary.draft.updatedAt) },
                            { label: "Created by", value: summary.draft.createdBy?.name || "—" },
                          ]}
                        />
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {canManage
                            ? summary?.live
                              ? `Create a draft to copy Live v${summary.live.number} and edit safely.`
                              : "Create your first draft to start assembling sections."
                            : "No active draft right now."}
                        </p>
                      )}
                    </div>

                    {/* Scheduled status (preserved independently even if a draft exists) */}
                    {summary?.scheduled && (
                      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                            Scheduled Release (v{summary.scheduled.number})
                          </span>
                          <VersionStateBadge state="SCHEDULED" />
                        </div>
                        <DetailGrid
                          columns={2}
                          items={[
                            {
                              label: "Goes live at",
                              value: formatIstDateTime(summary.scheduled.publishAt),
                            },
                            {
                              label: "Scheduled by",
                              value: summary.scheduled.publishedBy?.name || "—",
                            },
                            summary.scheduled.note
                              ? { label: "Note", value: summary.scheduled.note, wide: true }
                              : null,
                          ]}
                        />
                        {canPublish && (
                          <div className="pt-1 flex justify-end">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setCancelScheduleFor({
                                  platform,
                                  scheduled: summary.scheduled!,
                                  hasDraft: Boolean(summary.draft),
                                })
                              }
                              className="h-8 gap-1.5 text-xs rounded-lg border-sky-500/30 hover:bg-sky-500/15"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Cancel Schedule
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Platform Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/70">
                    {summary?.draft ? (
                      <Button asChild size="sm" className="gap-1.5 rounded-lg">
                        <Link href={`/admin/homepages/${path}`}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          {canManage ? "Resume Draft Editor" : "Inspect Draft"}
                        </Link>
                      </Button>
                    ) : canManage ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            setCreateDraftFor({
                              platform,
                              live: summary?.live ?? null,
                            })
                          }
                          className="gap-1.5 rounded-lg"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Create Draft
                        </Button>
                        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
                          <Link href={`/admin/homepages/${path}`}>
                            Open Workspace
                          </Link>
                        </Button>
                      </>
                    ) : (
                      <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
                        <Link href={`/admin/homepages/${path}`}>
                          Open Workspace
                        </Link>
                      </Button>
                    )}

                    <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg sm:ml-auto">
                      <Link href={`/admin/homepages/${path}/versions`}>
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        Version History
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Shared Library & Storefront Settings Quick Links */}
      <SectionCard
        title="Shared Content Library & Settings"
        description="Shared banners, collections, campaigns, app tabs, and delivery thresholds update live surfaces without waiting for a homepage draft publish."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              href: "/admin/homepages/banners",
              icon: ImageIcon,
              title: "Banners",
              desc: "App & Web banner assets and links",
            },
            {
              href: "/admin/homepages/collections",
              icon: Layers,
              title: "Collections",
              desc: "Manual, rule-based & hybrid sets",
            },
            {
              href: "/admin/homepages/campaigns",
              icon: Sparkles,
              title: "Campaigns",
              desc: "Time windows over collections",
            },
            {
              href: "/admin/homepages/tabs",
              icon: Tags,
              title: "App Tabs",
              desc: "All, Women, Men, Kids, Beauty...",
            },
            {
              href: "/admin/homepages/delivery-settings",
              icon: Truck,
              title: "Delivery Settings",
              desc: "Standard & Quick Drop thresholds",
            },
          ].map((tile) => (
            <Link
              key={tile.href}
              href={tile.href}
              className="group rounded-xl border border-border/80 bg-muted/15 p-3.5 hover:bg-muted/40 hover:border-primary/40 transition-colors flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <tile.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                <ArrowRight
                  className="h-3.5 w-3.5 text-muted-foreground group-hover:translate-x-0.5 transition-transform"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{tile.title}</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{tile.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </SectionCard>

      {/* Server Section Type Matrix */}
      {sectionRules.length > 0 && (
        <SectionCard
          title={
            <span className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-primary" aria-hidden="true" />
              Supported Section Types ({sectionRules.length} platform rules)
            </span>
          }
          description="Live contract metadata returned by GET /admin/homepages."
          actions={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowRulesMatrix((s) => !s)}
              className="h-8 gap-1.5 text-xs rounded-lg"
            >
              {showRulesMatrix ? (
                <>
                  Hide rules <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Inspect rules <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          }
        >
          {!showRulesMatrix ? (
            <p className="text-xs text-muted-foreground">
              Click <strong>Inspect rules</strong> to view exact per-platform item counts, slots, sources, themes, and limits for all 19 section types.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {sectionRules.map((rule) => {
                const ui = isKnownSectionType(rule.type) ? SECTION_UI_META[rule.type] : null;
                return (
                  <div
                    key={`${rule.platform}-${rule.type}`}
                    className="rounded-xl border border-border/80 bg-muted/15 p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground truncate">
                        {ui ? ui.label : rule.type}
                      </span>
                      <PlatformBadge platform={rule.platform} />
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground">{rule.type}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Kind: <strong className="text-foreground">{rule.itemKind}</strong> · Count:{" "}
                      <strong className="text-foreground">{formatRangeSummary(rule.items, "item")}</strong>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Sources: {rule.sources.join(", ")}
                    </p>
                    {rule.slots.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        Slots: {rule.slots.map((s) => `${s.slot}(${s.count.min}-${s.count.max})`).join(", ")}
                      </p>
                    )}
                    {rule.themes.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        Themes: {rule.themes.join(", ")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      {createDraftFor && (
        <CreateDraftDialog
          open
          onOpenChange={(v) => !v && setCreateDraftFor(null)}
          platform={createDraftFor.platform}
          liveVersion={createDraftFor.live}
          onCreated={() => {
            overviewQuery.reload();
            router.push(`/admin/homepages/${platformToPath(createDraftFor.platform)}`);
          }}
          onResumeExisting={() => {
            router.push(`/admin/homepages/${platformToPath(createDraftFor.platform)}`);
          }}
        />
      )}

      {cancelScheduleFor && (
        <CancelScheduleDialog
          open
          onOpenChange={(v) => !v && setCancelScheduleFor(null)}
          platform={cancelScheduleFor.platform}
          scheduled={cancelScheduleFor.scheduled}
          hasDraft={cancelScheduleFor.hasDraft}
          onCancelled={() => overviewQuery.reload()}
        />
      )}
    </div>
  );
}
