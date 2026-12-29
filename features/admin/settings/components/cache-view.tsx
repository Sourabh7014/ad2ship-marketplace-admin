"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, DatabaseZap } from "lucide-react";
import { DetailGrid, SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useUser } from "@/context/UserContext";
import { settingsAdminService } from "@/features/admin/settings/api.service";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { notifyAdminApiError } from "@/lib/admin-api";
import { formatCount, formatFileSize, formatPercent } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { CacheArea, CacheSettings, RedisHealth } from "@/types/cache";
import { CacheDurationsCard } from "./cache-durations";
import { CacheReportCard } from "./cache-report";
import { Meter, roughDurationText } from "./cache-shared";

async function loadReports() {
  const [day, week] = await Promise.all([
    settingsAdminService.getCacheReport("DAY"),
    settingsAdminService.getCacheReport("WEEK"),
  ]);
  return { DAY: day.data, WEEK: week.data };
}

/** What the API caches: on or off, Redis, emptying it, how well it works, and for how long. */
export function CacheView() {
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.SETTINGS_MANAGE);
  const query = useAdminQuery(canManage ? "settings:cache" : null, () =>
    settingsAdminService.getCache().then((r) => r.data)
  );
  const reports = useAdminQuery(canManage ? "settings:cache-reports" : null, loadReports);
  const cache = query.data;
  // Also before the signed-in admin is known, so the server draws the same thing.
  const firstLoad = !cache && !query.error;

  if (user && !canManage) {
    return (
      <PermissionRequiredCard permission="settings.manage" description="to manage the cache." />
    );
  }

  const reload = () => {
    query.reload();
    reports.reload();
  };
  const onSaved = (next: CacheSettings) => query.setData(() => next);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow="Settings"
        title="Cache"
        description="Answers that many customers ask for are kept for a short time, so the website and the app open faster."
        actions={<RefreshButton loading={query.loading && !firstLoad} onClick={reload} />}
      />

      {query.error && <ErrorBanner error={query.error} onRetry={reload} />}

      {firstLoad ? (
        <ListSkeleton />
      ) : (
        cache && (
          <>
            {cache.warnings.length > 0 && <Warnings warnings={cache.warnings} />}
            <CacheSwitchCard isOn={cache.isEnabled} onSaved={onSaved} />
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <RedisCard cache={cache} />
              <ClearCard cache={cache} onCleared={query.reload} />
            </div>
            <CacheReportCard
              reports={reports.data}
              error={reports.error}
              onRetry={reports.reload}
              isOneServer={cache.store === "MEMORY"}
            />
            <CacheDurationsCard cache={cache} onSaved={onSaved} />
          </>
        )
      )}
    </div>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-xl border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] px-3.5 py-3 text-xs text-[var(--admin-warning-fg,#8A5300)]"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1.5 leading-relaxed">
        {warnings.map((warning) => (
          <p key={warning}>{warning}</p>
        ))}
      </div>
    </div>
  );
}

/** One switch for every cache; off asks first. */
function CacheSwitchCard({
  isOn,
  onSaved,
}: {
  isOn: boolean;
  onSaved: (next: CacheSettings) => void;
}) {
  const [confirmOff, setConfirmOff] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const save = async (isEnabled: boolean) => {
    const res = await settingsAdminService.saveCache({ isEnabled });
    onSaved(res.data);
    toast.success(res.message);
  };

  const switchOn = async () => {
    setSaving(true);
    try {
      await save(true);
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card className="border-border/80 bg-card shadow-xs">
        <CardContent className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <DatabaseZap className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <label htmlFor="cache" className="text-sm font-semibold">
                Caching is {isOn ? "on" : "off"}
              </label>
              <p id="cache-hint" className="text-xs text-muted-foreground">
                {isOn
                  ? "When a product, price, stock or the homepage is changed in a panel, the stored answers are refreshed by themselves."
                  : "Every request asks the database, so pages open slower. Use this only while you look for a problem."}
              </p>
            </div>
          </div>
          <Switch
            id="cache"
            aria-describedby="cache-hint"
            checked={isOn}
            disabled={saving}
            onCheckedChange={(next) => (next ? void switchOn() : setConfirmOff(true))}
          />
        </CardContent>
      </Card>

      {confirmOff && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmOff(false)}
          title="Switch caching off?"
          description="All servers follow within 15 seconds."
          submitLabel="Switch off"
          tone="warning"
          size="sm"
          onSubmit={() => save(false)}
        >
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted-foreground">
            <li>Every page asks the database, so it has much more to do and pages open slower.</li>
            <li>Everything stored so far is dropped.</li>
            <li>Browsers and apps are told to store nothing new. The settings below are kept.</li>
          </ul>
        </FormDialog>
      )}
    </>
  );
}

function RedisCard({ cache }: { cache: CacheSettings }) {
  const { redis } = cache;
  return (
    <SectionCard
      title="Redis"
      description="Keeps the stored answers, for all servers together."
      actions={
        !redis ? (
          <StatusBadge label="Not set up" tone="warning" />
        ) : redis.isConnected ? (
          <StatusBadge label="Connected" tone="success" />
        ) : (
          <StatusBadge label="Not reachable" tone="danger" />
        )
      }
      contentClassName="space-y-5"
    >
      {redis?.isConnected ? (
        <>
          <RedisMemory redis={redis} />
          <DetailGrid
            items={[
              {
                label: "Answers in",
                value: redis.latencyMs === null ? null : `${redis.latencyMs} ms`,
              },
              {
                label: "Running for",
                value: redis.uptimeSeconds === null ? null : roughDurationText(redis.uptimeSeconds),
              },
              { label: "When it is full", value: whenFullText(redis.evictionPolicy) },
              {
                label: "Dropped early, because it was full",
                value: redis.evictedKeys === null ? null : formatCount(redis.evictedKeys),
              },
              { label: "Version", value: redis.version },
            ]}
          />
        </>
      ) : (
        <DetailGrid
          items={[
            { label: "Kept for now in", value: "The memory of each server" },
            {
              label: "Memory used by the server that answered",
              value: formatFileSize(cache.memoryBytes),
            },
            redis?.error && { label: "Error", value: redis.error, mono: true, wide: true },
          ]}
        />
      )}
    </SectionCard>
  );
}

function whenFullText(policy: string | null): string | null {
  if (!policy) return null;
  return policy === "noeviction"
    ? "Refuses to store more (noeviction)"
    : `Drops old entries (${policy})`;
}

function RedisMemory({ redis }: { redis: RedisHealth }) {
  const used = redis.usedMemoryBytes ?? 0;
  const max = redis.maxMemoryBytes ?? 0;
  const share = max ? Math.min(1, used / max) : 0;
  const isAlmostFull = share >= 0.9;
  const refuses = redis.evictionPolicy === "noeviction";
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Memory in use</p>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-xl font-semibold text-foreground">
          {formatFileSize(redis.usedMemoryBytes)}{" "}
          <span className="text-sm font-normal text-muted-foreground">
            {max ? `of ${formatFileSize(max)}` : "without a limit"}
          </span>
        </span>
        {max > 0 && (
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {formatPercent(Math.round(share * 100))}
          </span>
        )}
      </p>
      {max > 0 && (
        <Meter
          share={share}
          label="Memory in use"
          tone={!isAlmostFull ? "accent" : refuses ? "danger" : "warning"}
        />
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {isAlmostFull &&
          (refuses
            ? "Almost full: soon nothing more can be stored. "
            : "Almost full: the oldest answers are dropped first, so the shop goes on working. ")}
        Of everything in this Redis, not only the cache. The most since it started was{" "}
        {formatFileSize(redis.peakMemoryBytes)}.
      </p>
    </div>
  );
}

interface ClearGroup {
  title: string;
  hint: string;
  areas: CacheArea[];
}

const CLEAR_GROUPS: ClearGroup[] = [
  { title: "Homepage", hint: "Of the app and the website", areas: ["HOMEPAGE"] },
  {
    title: "Products",
    hint: "Lists, search, product pages and recommendations",
    areas: ["PRODUCT_LIST", "PRODUCT_DETAIL", "RECOMMENDATIONS"],
  },
  {
    title: "Categories and brands",
    hint: "Departments, categories and search suggestions",
    areas: ["CATEGORIES", "BRANDS"],
  },
];

function ClearCard({ cache, onCleared }: { cache: CacheSettings; onCleared: () => void }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirmAll, setConfirmAll] = React.useState(false);

  const everything: ClearGroup = {
    title: "Everything",
    hint: "The whole cache",
    areas: CLEAR_GROUPS.flatMap((group) => group.areas),
  };

  const clear = async (areas: CacheArea[]) => {
    const res = await settingsAdminService.clearCache(areas);
    toast.success(res.message, {
      description: `${formatCount(res.data.removed)} stored answers dropped.`,
    });
    onCleared();
  };

  const clearGroup = async (group: ClearGroup) => {
    setBusy(group.title);
    try {
      await clear(group.areas);
    } catch (err) {
      notifyAdminApiError(err);
    } finally {
      setBusy(null);
    }
  };

  /** null: too many to count. */
  const storedIn = (areas: CacheArea[]) =>
    cache.areas
      .filter((area) => areas.includes(area.area))
      .reduce<number | null>(
        (sum, { entries }) => (sum === null || entries === null ? null : sum + entries),
        0
      );

  return (
    <SectionCard
      title="Clear the cache"
      description="Not needed after a change: that refreshes by itself. Use it when something still looks old."
    >
      <ul className="divide-y divide-border">
        {[...CLEAR_GROUPS, everything].map((group) => {
          const stored = storedIn(group.areas);
          return (
            <li
              key={group.title}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-medium text-foreground">{group.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {group.hint} ·{" "}
                  <span className="tabular-nums">
                    {stored === null
                      ? "too many answers to count"
                      : `${formatCount(stored)} ${stored === 1 ? "answer" : "answers"} stored`}
                  </span>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Clear: ${group.title}`}
                disabled={busy !== null}
                onClick={() => (group === everything ? setConfirmAll(true) : void clearGroup(group))}
                className="h-8 shrink-0 rounded-lg text-xs"
              >
                {busy === group.title ? "Clearing…" : "Clear"}
              </Button>
            </li>
          );
        })}
      </ul>

      {confirmAll && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setConfirmAll(false)}
          title="Clear the whole cache?"
          description="Nothing is lost: every answer is read from the database again. Until then pages open slower for a moment."
          submitLabel="Clear everything"
          tone="warning"
          size="sm"
          onSubmit={() => clear(everything.areas)}
        />
      )}
    </SectionCard>
  );
}
