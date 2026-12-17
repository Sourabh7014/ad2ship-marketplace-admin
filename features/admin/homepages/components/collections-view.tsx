"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Eye, Layers, Pencil, Plus, Trash2 } from "lucide-react";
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
import { StatusBadge } from "@/components/admin/status-badge";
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
import { formatMoney, isValidUuid } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { CollectionType, HomeCollectionDetail, HomeCollectionRow } from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import { PRODUCT_SORTS } from "../homepage-rules";
import { CollectionFormDialog } from "./collection-form-dialog";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  HomepageMediaThumb,
  HomepageUsagePanel,
  useClientMounted,
} from "./homepage-shared";

const STATUS_TABS: { value: "ALL" | "ACTIVE" | "INACTIVE"; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Off" },
];

export function CollectionsView() {
  const searchParams = useSearchParams();
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManageContent = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT);

  const [typeFilter, setTypeFilter] = React.useState<CollectionType | "">(() => {
    const t = (searchParams?.get("type") || "").toUpperCase();
    return t === "MANUAL" || t === "RULE" || t === "HYBRID" ? t : "";
  });
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | "ACTIVE" | "INACTIVE">(() => {
    const s = (searchParams?.get("status") || "").toUpperCase();
    return s === "ACTIVE" || s === "INACTIVE" ? s : "ALL";
  });
  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const q = useDebounce(search.trim().slice(0, 100), 350);
  const { page, setPage, limit, setLimit } = usePageState(searchParams);

  const [selectedId, setSelectedId] = React.useState<string | null>(() => {
    const id = searchParams?.get("id") || "";
    return isValidUuid(id) ? id : null;
  });

  const [formModal, setFormModal] = React.useState<
    { mode: "create" } | { mode: "edit"; detail: HomeCollectionDetail } | null
  >(null);
  const [deleteTarget, setDeleteTarget] = React.useState<HomeCollectionRow | HomeCollectionDetail | null>(null);

  useUrlQuerySync("/admin/homepages/collections", {
    q,
    type: typeFilter || null,
    status: statusFilter === "ALL" ? null : statusFilter,
    page: page > 1 ? page : null,
    id: selectedId,
  });

  const list = useAdminList(
    mounted && canRead ? ["collections", q, typeFilter, statusFilter, page, limit].join("|") : null,
    () =>
      homepagesAdminService.listCollections({
        q: q || undefined,
        type: typeFilter || undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        page,
        limit,
      })
  );

  const detail = useAdminQuery(
    mounted && canRead && selectedId ? `collection-detail:${selectedId}` : null,
    () => homepagesAdminService.getCollection(selectedId!)
  );

  if (!mounted || !user) {
    return <HomepageLoadingShell label="Loading collections" />;
  }
  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description="to view homepage collections."
      />
    );
  }

  const openEdit = async (id: string) => {
    try {
      const res = await homepagesAdminService.getCollection(id);
      setFormModal({ mode: "edit", detail: res.data });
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
            { label: "Collections" },
          ]}
        />
        <AdminPageHeader
          eyebrow="Homepage Library"
          title="Collections"
          description="Product sets shared by App & Website sections, tiles, and campaigns. Edits to an active collection update live pages immediately."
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
                  onClick={() => setFormModal({ mode: "create" })}
                  className="gap-1.5 rounded-lg"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New Collection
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
            placeholder="Search title or web slug"
          />
          <FilterSelect
            value={typeFilter}
            onChange={(v) => {
              setTypeFilter(v as CollectionType | "");
              setPage(1);
            }}
            options={[
              { value: "MANUAL", label: "Manual" },
              { value: "RULE", label: "Rule-based" },
              { value: "HYBRID", label: "Hybrid" },
            ]}
            allLabel="All types"
            ariaLabel="Filter collections by type"
          />
          <FilterTabGroup
            options={STATUS_TABS}
            value={statusFilter}
            onChange={(next) => {
              setStatusFilter(next);
              setPage(1);
            }}
            ariaLabel="Filter collections by status"
          />
          <div className="lg:ml-auto">
            {list.data && !list.error && (
              <TotalCount total={list.meta.total_items} label="Collections" />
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
            icon={Layers}
            title="No collections found"
            description="No collections match the current filters."
          />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Collection</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Pinned Products</TableHead>
                  <TableHead>Sort</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Live Usage</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((col) => (
                  <TableRow
                    key={col.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(col.id)}
                  >
                    <TableCell className="max-w-[300px] whitespace-normal">
                      <div className="flex items-center gap-3">
                        <HomepageMediaThumb
                          srcPath={col.image?.fileUrl}
                          alt={col.title}
                          className="h-10 w-10 rounded-md object-cover shrink-0 border border-border bg-muted"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-foreground line-clamp-2 wrap-anywhere">
                            {col.title}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground truncate">
                            {col.slug}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[11px]">
                        {col.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {col.type === "RULE" ? "Dynamic" : col.productCount}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {PRODUCT_SORTS.find((s) => s.value === col.sort)?.label ?? col.sort}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        label={col.isActive ? "Active" : "Off"}
                        tone={col.isActive ? "success" : "neutral"}
                      />
                    </TableCell>
                    <TableCell>
                      {col.isLive ? (
                        <Badge variant="success" className="text-[11px]">
                          Live on storefront
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not live</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Inspect ${col.title}`}
                          onClick={() => setSelectedId(col.id)}
                          className="h-8 px-2"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        {canManageContent && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit ${col.title}`}
                              onClick={() => void openEdit(col.id)}
                              className="h-8 px-2"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={`Delete ${col.title}`}
                              onClick={() => setDeleteTarget(col)}
                              className="h-8 px-2 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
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
          itemLabel="collections"
        />
      )}

      {/* Detail Sheet */}
      <Sheet open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto p-0">
          <SheetHeader className="border-b border-border px-5 py-4">
            <SheetTitle className="text-base font-bold pr-8">
              {detail.data?.data.title || "Collection Details"}
            </SheetTitle>
            <SheetDescription>
              Inspect pinned products, matching rules, and live homepage usage.
            </SheetDescription>
          </SheetHeader>

          <div className="p-5 space-y-5">
            {detail.error && <ErrorBanner error={detail.error} onRetry={detail.reload} />}
            {detail.loading && !detail.data ? (
              <ListSkeleton rows={4} />
            ) : detail.data?.data ? (
              <CollectionDetailContent
                detail={detail.data.data}
                canManage={canManageContent}
                onEdit={() => setFormModal({ mode: "edit", detail: detail.data!.data })}
                onDelete={() => setDeleteTarget(detail.data!.data)}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {formModal && (
        <CollectionFormDialog
          collection={formModal.mode === "edit" ? formModal.detail : null}
          onClose={() => setFormModal(null)}
          onSaved={(saved) => {
            list.reload();
            if (selectedId === saved.id) detail.reload();
            setSelectedId(saved.id);
          }}
        />
      )}

      {deleteTarget && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDeleteTarget(null)}
          title={`Delete collection "${deleteTarget.title}"?`}
          description={`Slug: ${deleteTarget.slug}`}
          submitLabel="Delete Collection"
          tone="danger"
          size="sm"
          notice="Collections used by any homepage version, link, or campaign cannot be deleted — turn them off instead."
          onSubmit={async () => {
            const res = await homepagesAdminService.deleteCollection(deleteTarget.id);
            toast.success(res.message || "Collection deleted.");
            if (selectedId === deleteTarget.id) setSelectedId(null);
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function CollectionDetailContent({
  detail,
  canManage,
  onEdit,
  onDelete,
}: {
  detail: HomeCollectionDetail;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{detail.type}</Badge>
        <StatusBadge
          label={detail.isActive ? "Active" : "Off"}
          tone={detail.isActive ? "success" : "neutral"}
        />
        {detail.isLive && <Badge variant="success">Live on storefront</Badge>}
      </div>

      {detail.image && (
        <div className="rounded-xl border border-border bg-muted/30 p-2">
          <HomepageMediaThumb
            srcPath={detail.image.fileUrl}
            alt={detail.title}
            className="max-h-44 w-full rounded-lg object-contain mx-auto"
          />
        </div>
      )}

      <HomepageUsagePanel usedBy={detail.usedBy} entityLabel="collection" />

      <DetailGrid
        columns={2}
        items={[
          { label: "Web slug", value: detail.slug, mono: true },
          { label: "Rule sort", value: PRODUCT_SORTS.find((s) => s.value === detail.sort)?.label ?? detail.sort },
          { label: "Subtitle", value: detail.subtitle, wide: true },
          { label: "Pinned products", value: String(detail.products.length) },
          { label: "Updated (IST)", value: formatIstDateTime(detail.updatedAt) },
        ]}
      />

      {detail.rule && (
        <div className="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-1.5 text-xs">
          <p className="font-semibold text-foreground">Matching Rule</p>
          {detail.rule.genders?.length ? <p>Genders: {detail.rule.genders.join(", ")}</p> : null}
          {detail.rule.categoryIds?.length ? (
            <p>Categories: {detail.rule.categoryIds.length} selected</p>
          ) : null}
          {detail.rule.brandIds?.length ? (
            <p>Brands: {detail.rule.brandIds.length} selected</p>
          ) : null}
          {(detail.rule.minPrice !== undefined || detail.rule.maxPrice !== undefined) && (
            <p>
              Price range: {detail.rule.minPrice !== undefined ? formatMoney(detail.rule.minPrice) : "₹0"} –{" "}
              {detail.rule.maxPrice !== undefined ? formatMoney(detail.rule.maxPrice) : "Any"}
            </p>
          )}
          {detail.rule.minDiscount !== undefined && <p>Min discount: {detail.rule.minDiscount}%</p>}
          {detail.rule.attributes && Object.keys(detail.rule.attributes).length > 0 && (
            <p>
              Attributes:{" "}
              {Object.entries(detail.rule.attributes)
                .map(([k, v]) => `${k}=[${v.join(", ")}]`)
                .join("; ")}
            </p>
          )}
        </div>
      )}

      {detail.products.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Pinned Products in Order ({detail.products.length})
          </p>
          <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {detail.products.map((p, idx) => (
              <li
                key={p.id}
                className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-xs"
              >
                <span className="text-[11px] font-mono text-muted-foreground w-5 shrink-0">
                  {idx + 1}.
                </span>
                <HomepageMediaThumb
                  srcPath={p.imageUrl}
                  alt={p.title}
                  className="h-8 w-8 rounded object-cover shrink-0 border border-border"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{p.title}</p>
                  {!p.isAvailable && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      Off sale
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
          <Button type="button" size="sm" variant="outline" onClick={onEdit} className="gap-1.5 rounded-lg">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Collection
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
