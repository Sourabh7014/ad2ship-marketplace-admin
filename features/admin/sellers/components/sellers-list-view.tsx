"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  ChevronRight,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { AdminPageHeader } from "@/components/admin/page-header";
import { FilterTabGroup } from "@/components/admin/filter-tabs";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import { FilterSelect } from "@/components/admin/list-kit";
import useDebounce from "@/hooks/use-debounce";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDateTime,
  getAccountStatusTone,
  getOnboardingTone,
} from "@/lib/admin-format";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { sellerKycService } from "@/features/admin/sellers/api.service";
import type {
  AccountStatus,
  OnboardingStatus,
  PaginationLink,
  PaginationMeta,
  SellerListItem,
} from "@/types/admin";
import { cn } from "@/lib/utils";

const STATUS_TABS: { value: "ALL" | OnboardingStatus; label: string }[] = [
  { value: "ALL", label: "All Sellers" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "UNDER_REVIEW", label: "Under Review" },
  { value: "NEEDS_CORRECTION", label: "Needs Correction" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "DRAFT", label: "Draft" },
];

const ACCOUNT_STATUS_OPTIONS: { value: AccountStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "BLOCKED", label: "Blocked" },
];

export function SellersListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  const initialStatus = (
    searchParams?.get("onboardingStatus") || "ALL"
  ).toUpperCase();
  const validInitialStatus = STATUS_TABS.some((t) => t.value === initialStatus)
    ? (initialStatus as "ALL" | OnboardingStatus)
    : "ALL";

  const [statusFilter, setStatusFilter] = React.useState<
    "ALL" | OnboardingStatus
  >(validInitialStatus);
  const [searchInput, setSearchInput] = React.useState(
    searchParams?.get("q") || ""
  );
  const initialAccount = (searchParams?.get("accountStatus") || "").toUpperCase();
  const [accountFilter, setAccountFilter] = React.useState<AccountStatus | "">(
    ACCOUNT_STATUS_OPTIONS.some((o) => o.value === initialAccount)
      ? (initialAccount as AccountStatus)
      : ""
  );
  const [page, setPage] = React.useState<number>(
    Math.max(1, Number(searchParams?.get("page") || 1) || 1)
  );
  const [limit, setLimit] = React.useState<number>(
    Math.min(100, Math.max(1, Number(searchParams?.get("limit") || 20) || 20))
  );
  const [refreshTick, setRefreshTick] = React.useState(0);

  const debouncedQuery = useDebounce(searchInput, 350);
  const trimmedQ = debouncedQuery.trim().slice(0, 100);
  const requestKey = `${canRead}:${statusFilter}:${accountFilter}:${trimmedQ}:${page}:${limit}:${refreshTick}`;

  const [settled, setSettled] = React.useState<{
    key: string;
    items: SellerListItem[];
    meta: PaginationMeta;
    link: PaginationLink;
    error: AdminApiError | null;
  } | null>(null);

  React.useEffect(() => {
    if (!canRead) return;
    let active = true;

    sellerKycService
      .listSellers({
        onboardingStatus: statusFilter === "ALL" ? undefined : statusFilter,
        accountStatus: accountFilter || undefined,
        q: trimmedQ || undefined,
        page,
        limit,
      })
      .then((res) => {
        if (!active) return;
        setSettled({
          key: requestKey,
          items: res.items,
          meta: res.meta,
          link: res.link,
          error: null,
        });
      })
      .catch((err) => {
        if (!active) return;
        setSettled((prev) => ({
          key: requestKey,
          items: prev?.items ?? [],
          meta: prev?.meta ?? {
            total_pages: 1,
            total_items: 0,
            current_page: 1,
            per_page: limit,
          },
          link: prev?.link ?? { next: false, prev: false },
          error: parseAdminApiError(err),
        }));
      });

    return () => {
      active = false;
    };
  }, [canRead, statusFilter, accountFilter, trimmedQ, page, limit, requestKey]);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("onboardingStatus", statusFilter);
    if (accountFilter) params.set("accountStatus", accountFilter);
    if (trimmedQ) params.set("q", trimmedQ);
    if (page > 1) params.set("page", String(page));
    if (limit !== 20) params.set("limit", String(limit));
    const qs = params.toString();
    router.replace(qs ? `/admin/sellers?${qs}` : "/admin/sellers", {
      scroll: false,
    });
  }, [statusFilter, accountFilter, trimmedQ, page, limit, router]);

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission="seller.kyc.read"
        description="You need seller.kyc.read permission to view seller KYC submissions."
      />
    );
  }

  const loading = canRead && settled?.key !== requestKey;
  const sellers = settled?.items ?? [];
  const meta: PaginationMeta = settled?.meta ?? {
    total_pages: 1,
    total_items: 0,
    current_page: 1,
    per_page: limit,
  };
  const link: PaginationLink = settled?.link ?? { next: false, prev: false };
  const error = settled?.key === requestKey ? settled.error : null;
  const hasFilters =
    statusFilter !== "ALL" ||
    Boolean(accountFilter) ||
    searchInput.trim().length > 0;

  return (
    <div className="p-3 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Onboarding"
        title="Seller KYC Review"
        description="Review onboarding documents, GST registrations, bank accounts, and seller categories. Oldest submissions appear first."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={loading}
            className="h-9 px-3 gap-2 rounded-lg text-[13px] font-medium"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                loading && "animate-spin motion-reduce:animate-none"
              )}
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />

      <Card className="border-border bg-card py-4">
        <CardContent className="px-4 sm:px-5 space-y-3">
          <FilterTabGroup
            options={STATUS_TABS}
            value={statusFilter}
            onChange={(next) => {
              setStatusFilter(next);
              setPage(1);
            }}
            ariaLabel="Filter sellers by onboarding status"
          />

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search
                className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value.slice(0, 100));
                  setPage(1);
                }}
                maxLength={100}
                aria-label="Search sellers"
                placeholder="Search legal name, display name, email, phone, or PAN..."
                className="h-9 pl-9 pr-9 rounded-lg text-sm"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer rounded p-0.5"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <FilterSelect
              value={accountFilter}
              onChange={(v) => {
                setAccountFilter(v as AccountStatus | "");
                setPage(1);
              }}
              options={ACCOUNT_STATUS_OPTIONS}
              allLabel="Any account status"
              ariaLabel="Filter sellers by account status"
            />

            <div className="flex items-center justify-between sm:justify-end gap-3 sm:ml-auto min-h-9">
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setAccountFilter("");
                    setSearchInput("");
                    setPage(1);
                  }}
                  className="h-8 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear filters
                </Button>
              )}
              <div className="text-[13px] text-muted-foreground font-medium whitespace-nowrap">
                Total matching:{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {meta.total_items}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={() => setRefreshTick((t) => t + 1)}
        />
      )}

      <Card className="border-border bg-card py-0 overflow-hidden">
        {loading ? (
          <div className="divide-y divide-border" aria-busy="true">
            <div className="px-4 py-2.5 bg-[var(--admin-surface-subtle)]">
              <Skeleton className="h-4 w-2/3 rounded-md" />
            </div>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="px-4 py-3 flex items-center gap-4">
                <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                <Skeleton className="h-4 flex-1 rounded-md" />
                <Skeleton className="h-5 w-24 rounded-full shrink-0" />
              </div>
            ))}
          </div>
        ) : sellers.length === 0 ? (
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Users className="h-5 w-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No sellers found</EmptyTitle>
              <EmptyDescription>
                {hasFilters
                  ? "No seller KYC records match the current filter or search query."
                  : "There are no seller KYC records yet."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Seller</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Business &amp; PAN</TableHead>
                    <TableHead>Onboarding Status</TableHead>
                    <TableHead>Account &amp; Risk</TableHead>
                    <TableHead>Submitted / Created</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sellers.map((s) => (
                    <TableRow
                      key={s.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/admin/sellers/${s.id}`)}
                    >
                      <TableCell className="min-w-[200px] max-w-[260px] whitespace-normal">
                        <div className="flex items-start gap-2.5">
                          <div className="h-9 w-9 rounded-lg border border-[var(--admin-info-border)] bg-[var(--admin-info-bg)] text-[var(--admin-info-fg)] flex items-center justify-center shrink-0">
                            <Building2 className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground break-words">
                              {s.displayName}
                            </div>
                            <div className="text-xs text-muted-foreground break-words">
                              {s.legalName}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="min-w-[200px] max-w-[280px] whitespace-normal">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-1.5 text-foreground">
                            <Mail
                              className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                              aria-hidden="true"
                            />
                            <span className="wrap-anywhere min-w-0">
                              {s.email}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
                            <Phone
                              className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                              aria-hidden="true"
                            />
                            <span>{s.phone}</span>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div className="text-xs font-medium text-foreground">
                            {s.businessTypeLabel || s.businessType || "—"}
                          </div>
                          <div className="text-xs font-mono text-muted-foreground">
                            PAN: {s.pan || "—"}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <StatusBadge
                          label={s.onboardingStatusLabel}
                          tone={getOnboardingTone(s.onboardingStatus)}
                          pulse={
                            s.onboardingStatus === "SUBMITTED" ||
                            s.onboardingStatus === "UNDER_REVIEW"
                          }
                        />
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <StatusBadge
                            label={s.accountStatus}
                            tone={getAccountStatusTone(s.accountStatus)}
                            className="w-fit"
                          />
                          <span className="text-xs text-muted-foreground">
                            Risk:{" "}
                            <span className="font-semibold text-foreground">
                              {s.riskLevel}
                            </span>
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <div className="space-y-0.5 text-xs tabular-nums">
                          <div className="text-foreground font-medium">
                            {s.submittedAt
                              ? `Sub: ${formatDateTime(s.submittedAt)}`
                              : "Not submitted"}
                          </div>
                          <div className="text-muted-foreground">
                            Created: {formatDateTime(s.createdAt)}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell
                        className="text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg gap-1 text-xs font-medium"
                        >
                          <Link href={`/admin/sellers/${s.id}`}>
                            Review
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="lg:hidden divide-y divide-border">
              {sellers.map((s) => (
                <Link
                  key={s.id}
                  href={`/admin/sellers/${s.id}`}
                  className="block p-4 space-y-2.5 hover:bg-[var(--admin-surface-subtle)]/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-foreground break-words">
                        {s.displayName}
                      </p>
                      <p className="text-xs text-muted-foreground break-words">
                        {s.legalName}
                      </p>
                    </div>
                    <StatusBadge
                      label={s.onboardingStatusLabel}
                      tone={getOnboardingTone(s.onboardingStatus)}
                      className="shrink-0"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-muted-foreground">
                    <span className="wrap-anywhere text-foreground">{s.email}</span>
                    <span className="tabular-nums">{s.phone}</span>
                    <span>{s.businessTypeLabel || "—"}</span>
                    <span className="font-mono">PAN: {s.pan || "—"}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      {s.submittedAt
                        ? `Submitted ${formatDateTime(s.submittedAt)}`
                        : `Created ${formatDateTime(s.createdAt)}`}
                    </span>
                    <span className="font-semibold text-primary flex items-center gap-0.5 shrink-0">
                      Review <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </Card>

      {!loading && meta.total_items > 0 && (
        <AdminPaginationBar
          meta={meta}
          link={link}
          onPageChange={setPage}
          onPageSizeChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="sellers"
        />
      )}
    </div>
  );
}
