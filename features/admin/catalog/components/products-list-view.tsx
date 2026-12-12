"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronRight,
  PackageCheck,
  RefreshCw,
  Search,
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
import { AuthenticatedImage } from "@/components/admin/authenticated-media";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import useDebounce from "@/hooks/use-debounce";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDateTime,
  getCatalogStatusBadge,
  isValidUuid,
} from "@/lib/admin-format";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import type {
  CatalogStatus,
  PaginationLink,
  PaginationMeta,
  AdminProductListItem,
} from "@/types/admin";
import { cn } from "@/lib/utils";

type StatusFilter = CatalogStatus | "ALL";

const CATALOG_STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "DRAFT", label: "Draft" },
  { value: "PAUSED", label: "Paused" },
  { value: "ARCHIVED", label: "Archived" },
];

export function ProductsListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();

  // Permission is still named catalog.qc on the backend; it now only grants viewing.
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);

  const initialStatus = (searchParams?.get("status") || "ALL").toUpperCase();
  // Old links such as ?status=QC_PENDING fall back to All.
  const validInitialStatus = CATALOG_STATUS_TABS.some(
    (t) => t.value === initialStatus
  )
    ? (initialStatus as StatusFilter)
    : "ALL";

  const [statusFilter, setStatusFilter] =
    React.useState<StatusFilter>(validInitialStatus);
  const [searchInput, setSearchInput] = React.useState(
    searchParams?.get("q") || ""
  );
  const [sellerIdFilter, setSellerIdFilter] = React.useState(
    searchParams?.get("sellerId") || ""
  );
  const [categoryIdFilter, setCategoryIdFilter] = React.useState(
    searchParams?.get("categoryId") || ""
  );
  const [brandIdFilter, setBrandIdFilter] = React.useState(
    searchParams?.get("brandId") || ""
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

  const invalidSellerUuid =
    sellerIdFilter.trim().length > 0 && !isValidUuid(sellerIdFilter);
  const invalidCategoryUuid =
    categoryIdFilter.trim().length > 0 && !isValidUuid(categoryIdFilter);
  const invalidBrandUuid =
    brandIdFilter.trim().length > 0 && !isValidUuid(brandIdFilter);
  const hasInvalidUuid =
    invalidSellerUuid || invalidCategoryUuid || invalidBrandUuid;

  const requestKey = `${canView}:${statusFilter}:${trimmedQ}:${sellerIdFilter.trim()}:${categoryIdFilter.trim()}:${brandIdFilter.trim()}:${page}:${limit}:${refreshTick}`;
  const [settled, setSettled] = React.useState<{
    key: string;
    items: AdminProductListItem[];
    meta: PaginationMeta;
    link: PaginationLink;
    error: AdminApiError | null;
  } | null>(null);

  const reload = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!canView || hasInvalidUuid) return;
    let active = true;

    catalogAdminService
      .listProducts({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        q: trimmedQ || undefined,
        sellerId: sellerIdFilter.trim() || undefined,
        categoryId: categoryIdFilter.trim() || undefined,
        brandId: brandIdFilter.trim() || undefined,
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
  }, [
    canView,
    hasInvalidUuid,
    statusFilter,
    trimmedQ,
    sellerIdFilter,
    categoryIdFilter,
    brandIdFilter,
    page,
    limit,
    requestKey,
  ]);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (trimmedQ) params.set("q", trimmedQ);
    if (sellerIdFilter.trim()) params.set("sellerId", sellerIdFilter.trim());
    if (categoryIdFilter.trim()) params.set("categoryId", categoryIdFilter.trim());
    if (brandIdFilter.trim()) params.set("brandId", brandIdFilter.trim());
    if (page > 1) params.set("page", String(page));
    if (limit !== 20) params.set("limit", String(limit));
    const qs = params.toString();
    router.replace(
      qs ? `/admin/catalog/products?${qs}` : "/admin/catalog/products",
      { scroll: false }
    );
  }, [
    statusFilter,
    trimmedQ,
    sellerIdFilter,
    categoryIdFilter,
    brandIdFilter,
    page,
    limit,
    router,
  ]);

  if (user && !canView) {
    return (
      <PermissionRequiredCard
        permission="catalog.qc"
        description="You need catalog.qc to view catalog products."
      />
    );
  }

  const loading = canView && !hasInvalidUuid && settled?.key !== requestKey;
  const products = settled?.items ?? [];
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
    searchInput.trim().length > 0 ||
    sellerIdFilter.trim().length > 0 ||
    categoryIdFilter.trim().length > 0 ||
    brandIdFilter.trim().length > 0;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Products"
        description="View-only list of every catalog product with its attributes, media, size chart, and variants. Newest products appear first."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={reload}
            disabled={loading}
            className="gap-2 rounded-lg"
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

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5 space-y-4">
          <FilterTabGroup
            options={CATALOG_STATUS_TABS}
            value={statusFilter}
            onChange={(next) => {
              setStatusFilter(next);
              setPage(1);
            }}
            ariaLabel="Filter products by status"
          />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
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
                aria-label="Search catalog products"
                placeholder="Search title, style code, seller..."
                className="pl-9 pr-9 rounded-lg"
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

            <div>
              <Input
                value={sellerIdFilter}
                onChange={(e) => {
                  setSellerIdFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by Seller UUID"
                placeholder="Filter by Seller UUID (optional)"
                className="rounded-lg font-mono text-xs"
                aria-invalid={invalidSellerUuid}
              />
              {invalidSellerUuid && (
                <p className="text-[11px] text-destructive mt-1">Invalid UUID</p>
              )}
            </div>

            <div>
              <Input
                value={categoryIdFilter}
                onChange={(e) => {
                  setCategoryIdFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by Category UUID"
                placeholder="Filter by Category UUID (optional)"
                className="rounded-lg font-mono text-xs"
                aria-invalid={invalidCategoryUuid}
              />
              {invalidCategoryUuid && (
                <p className="text-[11px] text-destructive mt-1">Invalid UUID</p>
              )}
            </div>

            <div>
              <Input
                value={brandIdFilter}
                onChange={(e) => {
                  setBrandIdFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by Brand UUID"
                placeholder="Filter by Brand UUID (optional)"
                className="rounded-lg font-mono text-xs"
                aria-invalid={invalidBrandUuid}
              />
              {invalidBrandUuid && (
                <p className="text-[11px] text-destructive mt-1">Invalid UUID</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 text-xs text-muted-foreground font-medium">
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStatusFilter("ALL");
                  setSearchInput("");
                  setSellerIdFilter("");
                  setCategoryIdFilter("");
                  setBrandIdFilter("");
                  setPage(1);
                }}
                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground mr-auto sm:mr-0"
              >
                Clear filters
              </Button>
            )}
            <span>
              Total matching:{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {meta.total_items}
              </span>
            </span>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorBanner error={error} onRetry={reload} />}

      <Card className="border-border/80 bg-card py-0 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageCheck className="h-5 w-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No products found</EmptyTitle>
              <EmptyDescription>
                No catalog products match the current status or filters.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Brand &amp; Category</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Specs</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created / Updated</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => (
                    <TableRow
                      key={p.id}
                      className="cursor-pointer"
                      onClick={() =>
                        router.push(`/admin/catalog/products/${p.id}`)
                      }
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <AuthenticatedImage
                            srcPath={p.mainImageUrl}
                            alt={p.title}
                            className="h-11 w-11 rounded-lg object-cover border border-border shrink-0"
                            fallbackClassName="h-11 w-11 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground truncate max-w-[240px]">
                              {p.title}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {p.genderLabel} · {p.baseColour}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="text-xs">
                          <div className="font-semibold text-foreground">
                            {p.brand.name}
                          </div>
                          <div className="text-muted-foreground">
                            {p.category.name}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {p.seller ? (
                          <div className="text-xs">
                            <div className="font-semibold text-foreground">
                              {p.seller.displayName}
                            </div>
                            <div className="text-muted-foreground truncate max-w-[180px]">
                              {p.seller.legalName}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {p.imageCount} img · {p.sizeCount} sizes
                        </div>
                      </TableCell>

                      <TableCell>
                        <StatusBadge {...getCatalogStatusBadge(p)} />
                      </TableCell>

                      <TableCell>
                        <div className="text-xs tabular-nums">
                          <div className="text-foreground">
                            {formatDateTime(p.createdAt)}
                          </div>
                          <div className="text-muted-foreground">
                            {formatDateTime(p.updatedAt)}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="rounded-lg gap-1"
                        >
                          <Link href={`/admin/catalog/products/${p.id}`}>
                            View
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="lg:hidden divide-y divide-border/70">
              {products.map((p) => (
                <Link
                  key={p.id}
                  href={`/admin/catalog/products/${p.id}`}
                  className="flex items-start gap-3 p-4 hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <AuthenticatedImage
                    srcPath={p.mainImageUrl}
                    alt={p.title}
                    className="h-14 w-14 rounded-lg object-cover border border-border shrink-0"
                    fallbackClassName="h-14 w-14 shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-foreground truncate">
                        {p.title}
                      </p>
                      <StatusBadge {...getCatalogStatusBadge(p)} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.brand.name} · {p.category.name}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {p.seller?.displayName || "—"} · {p.imageCount} imgs ·{" "}
                      {p.sizeCount} sizes
                    </p>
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
          itemLabel="products"
        />
      )}
    </div>
  );
}
