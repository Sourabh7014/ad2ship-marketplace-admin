"use client";

import { useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowUpRight, RotateCcw, X } from "lucide-react";
import { SectionCard } from "@/components/admin/detail-kit";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { AppPagination } from "@/components/ui/app-pagination";
import { Button } from "@/components/ui/button";
import { useUser } from "@/context/UserContext";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  defaults, failureRate, GROUPS, loadTraffic, refreshedAt, selectEndpoint, SORTS,
  type TrafficFilters, type TrafficReport,
} from "../api-monitoring";
import { TrafficSummary } from "./traffic-summary";

const control = "h-9 min-w-0 w-full rounded-lg border border-input bg-background px-2 text-[13px] font-normal text-foreground";
const clients = { CUSTOMER: "Customer", RIDER: "Rider", SELLER: "Seller", ADMIN: "Admin", UNKNOWN: "UNKNOWN" };
const platforms = { WEB: "Web", ANDROID: "Android", IOS: "iOS", UNKNOWN: "UNKNOWN" };

function Selector<T extends string>({ label, value, choices, onChange }: {
  label: string; value: T; choices: Record<T, string>; onChange: (v: T) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground">
      {label}
      <select className={control} value={value} onChange={e => onChange(e.target.value as T)}>
        {Object.entries<string>(choices).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}

type Change = (patch: Partial<TrafficFilters>) => void;

function Filters({ filters, change }: { filters: TrafficFilters; change: Change }) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Selector label="Period" value={filters.period} choices={{ DAY: "24 hours", WEEK: "7 days" }} onChange={period => change({ period })} />
        <Selector label="Client" value={filters.client || ""} choices={{ "": "All clients", ...clients }} onChange={v => change({ client: v || undefined })} />
        <Selector label="Platform" value={filters.platform || ""} choices={{ "": "All platforms", ...platforms }} onChange={v => change({ platform: v || undefined })} />
        <Selector label="Group by" value={filters.groupBy} choices={GROUPS} onChange={groupBy => change({ groupBy })} />
        <Selector label="Sort by" value={filters.sort} choices={SORTS} onChange={sort => change({ sort })} />
      </div>
      <form
        key={JSON.stringify([filters.screen, filters.appVersion, filters.status])}
        className="grid grid-cols-2 items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]"
        onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const get = (key: string) => String(form.get(key) ?? "").trim() || undefined;
          change({ screen: get("screen")?.toUpperCase(), appVersion: get("appVersion"), status: Number(get("status")) || undefined });
        }}
      >
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground">
          Screen
          <input className={control} name="screen" placeholder="All screens" maxLength={48} defaultValue={filters.screen} pattern="[A-Za-z][A-Za-z_]{0,47}" />
        </label>
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground">
          App version
          <input className={control} name="appVersion" placeholder="All versions" maxLength={40} defaultValue={filters.appVersion} />
        </label>
        <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground">
          HTTP status
          <input className={control} name="status" type="number" min="100" max="599" placeholder="All statuses" defaultValue={filters.status} />
        </label>
        <Button className="h-9" type="submit">Apply filters</Button>
      </form>
      {filters.endpoint && (
        <button className="flex max-w-full items-center gap-2 rounded-lg bg-primary/10 px-3 py-2 text-left text-xs text-primary"
          onClick={() => change(selectEndpoint(filters))} aria-label={"Clear endpoint " + filters.endpoint}>
          <code className="break-all">{filters.endpoint}</code><X className="size-4 shrink-0" aria-hidden />
        </button>
      )}
    </div>
  );
}

const subscribeNoop = () => () => {};

export function ApiMonitoringView() {
  const { user } = useUser();
  // The cookie-based user is available only in the browser. Match the server skeleton on hydration.
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const permitted = mounted && hasAdminPermission(user, ADMIN_PERMISSIONS.SETTINGS_MANAGE);
  const [filters, setFilters] = useState<TrafficFilters>(defaults);
  const [resetKey, setResetKey] = useState(0);
  const change: Change = patch => setFilters(prev => ({ ...prev, page: 1, ...patch }));
  const query = useAdminQuery(permitted ? "monitoring:" + JSON.stringify(filters) : null, () => loadTraffic(filters));
  const result = query.data;

  if (!mounted || !user) return <ListSkeleton />;
  if (!permitted || query.error?.statusCode === 403) {
    return <PermissionRequiredCard permission="settings.manage" description="to view API monitoring." />;
  }

  return (
    <div className="mx-auto min-w-0 max-w-[1400px] space-y-4 p-4 sm:p-6">
      <AdminPageHeader
        eyebrow="Settings"
        title="API Monitoring"
        description="Compare request volume, failures and response times across apps and websites."
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => { setFilters(defaults); setResetKey(k => k + 1); }}>
              <RotateCcw className="size-4" />Reset
            </Button>
            <RefreshButton loading={query.loading} onClick={query.reload} />
          </>
        }
      />
      <Filters key={resetKey} filters={filters} change={change} />
      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      {query.loading && !result && <div role="status"><span className="sr-only">Loading API monitoring</span><ListSkeleton /></div>}
      {result && (
        <div className="min-w-0 space-y-4" aria-busy={query.loading}>
          <div className="space-y-1 text-xs text-muted-foreground" aria-live="polite">
            <p>Last refreshed {refreshedAt(result.data.generatedAt)}</p>
            {result.data.store === "MEMORY" && <p>Only requests handled by this server since startup within the selected period are shown.</p>}
            {result.data.overflowRequests > 0 && <p>{result.data.overflowRequests.toLocaleString("en-IN")} requests across the entire period were grouped under OTHER before filtering.</p>}
          </div>
          <TrafficSummary report={result.data} />
          <SectionCard title={"By " + GROUPS[filters.groupBy].toLowerCase()}
            description={filters.groupBy === "ENDPOINT" ? "Select an endpoint to compare its traffic by client and platform." : "Failures include 4xx and 5xx responses. A 499 disconnect counts as a client error."}>
            {result.data.rows.length ? (
              <TrafficTable report={result.data} filters={filters} change={change} />
            ) : (
              <p role="status" className="py-8 text-center text-sm text-muted-foreground">
                {result.meta.total_items ? "No results on this page." : "No requests match these filters for this period."}
              </p>
            )}
            {(result.meta.total_items > 0 || filters.page > 1) && (
              <AppPagination className="mt-4" currentPage={result.meta.current_page} totalPages={result.meta.total_pages}
                totalCount={result.meta.total_items} pageSize={result.meta.per_page} pageSizeOptions={[10, 25, 50, 100]}
                onPageChange={page => change({ page })} onPageSizeChange={limit => change({ limit })} itemLabel="groups" />
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}

function TrafficTable({ report, filters, change }: { report: TrafficReport; filters: TrafficFilters; change: Change }) {
  const sortKeys = Object.keys(SORTS) as (keyof typeof SORTS)[];
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-right text-[13px] tabular-nums [&_td]:whitespace-nowrap [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3 [&_th]:font-medium">
        <caption className="sr-only">API usage by {GROUPS[report.groupBy]}, sorted in descending order</caption>
        <thead className="whitespace-nowrap bg-muted/70 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="text-left">{GROUPS[report.groupBy]}</th>
            {sortKeys.map(sort => (
              <th key={sort} scope="col" aria-sort={sort === filters.sort ? "descending" : undefined}>
                <button className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => change({ sort })}>
                  {SORTS[sort]}{sort === filters.sort && <ArrowDown className="size-3" aria-hidden />}
                </button>
              </th>
            ))}
            <th scope="col">4xx</th><th scope="col">5xx</th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map(row => (
            <tr key={row.label} className="border-t hover:bg-muted/40">
              <th scope="row" className="min-w-40 text-left">
                {report.groupBy === "ENDPOINT" ? (
                  <button onClick={() => change(selectEndpoint(filters, row.label))}
                    className="flex items-center gap-2 text-left text-primary hover:underline">
                    <code className="break-all">{row.label}</code><ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                  </button>
                ) : <span className="break-words">{row.label}</span>}
              </th>
              <td>{row.requests.toLocaleString("en-IN")}</td>
              <td>{row.failed.toLocaleString("en-IN")} <span className="text-xs text-muted-foreground">({failureRate(row)})</span></td>
              <td>{row.slow.toLocaleString("en-IN")}</td>
              <td>{row.avgMs.toLocaleString("en-IN")} ms</td>
              <td>{row.maxMs.toLocaleString("en-IN")} ms</td>
              <td>{row.clientErrors.toLocaleString("en-IN")}</td>
              <td>{row.serverErrors.toLocaleString("en-IN")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
