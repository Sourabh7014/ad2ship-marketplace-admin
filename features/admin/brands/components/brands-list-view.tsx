"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Award, ChevronRight, Plus } from "lucide-react";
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
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { AdminPaginationBar } from "@/components/admin/pagination-bar";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
  SearchInput,
  TotalCount,
} from "@/components/admin/list-kit";
import { SellerPicker, type PickerOption } from "@/components/admin/pickers";
import useDebounce from "@/hooks/use-debounce";
import { useAdminList, usePageState, useUrlQuerySync } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { formatDateTime, getStatusTone } from "@/lib/admin-format";
import { brandsAdminService } from "@/features/admin/brands/api.service";
import { BrandFormDialog } from "./brand-form-dialog";
import type { BrandStatus, BrandType } from "@/types/admin";

export function BrandsListView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  const [search, setSearch] = React.useState(searchParams?.get("q") || "");
  const [status, setStatus] = React.useState<BrandStatus | "">(() => {
    const v = (searchParams?.get("status") || "").toUpperCase();
    return v === "ACTIVE" || v === "INACTIVE" ? v : "";
  });
  const [type, setType] = React.useState<BrandType | "">(() => {
    const v = (searchParams?.get("type") || "").toUpperCase();
    return v === "MARKETPLACE" || v === "PRIVATE_LABEL" ? v : "";
  });
  const [owner, setOwner] = React.useState<PickerOption | null>(null);
  const { page, setPage, limit, setLimit } = usePageState(searchParams);
  const [creating, setCreating] = React.useState(false);
  const q = useDebounce(search.trim(), 350);

  useUrlQuerySync("/admin/catalog/brands", {
    q,
    status,
    type,
    page: page > 1 ? page : null,
    limit: limit !== 20 ? limit : null,
  });

  const list = useAdminList(
    canManage ? [q, status, type, owner?.id, page, limit].join("|") : null,
    () =>
      brandsAdminService.list({
        q: q || undefined,
        status: status || undefined,
        type: type || undefined,
        ownerSellerId: owner?.id,
        page,
        limit,
      })
  );

  if (user && !canManage) {
    return (
      <PermissionRequiredCard permission="catalog.taxonomy.manage" description="to manage brands." />
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Brands"
        description="Marketplace brands any approved seller may sell, and private labels owned by one seller."
        actions={
          <>
            <RefreshButton loading={list.loading} onClick={list.reload} />
            <Button type="button" size="sm" onClick={() => setCreating(true)} className="gap-1.5 rounded-lg">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New brand
            </Button>
          </>
        }
      />

      <Card className="border-border/80 bg-card py-4 shadow-xs">
        <CardContent className="px-4 sm:px-5">
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-3">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search brand name…"
            />
            <FilterSelect
              value={status}
              onChange={(v) => {
                setStatus(v as BrandStatus | "");
                setPage(1);
              }}
              options={[
                { value: "ACTIVE", label: "Active" },
                { value: "INACTIVE", label: "Inactive" },
              ]}
              allLabel="Any status"
              ariaLabel="Filter brands by status"
            />
            <FilterSelect
              value={type}
              onChange={(v) => {
                setType(v as BrandType | "");
                setPage(1);
              }}
              options={[
                { value: "MARKETPLACE", label: "Marketplace" },
                { value: "PRIVATE_LABEL", label: "Private label" },
              ]}
              allLabel="Any type"
              ariaLabel="Filter brands by type"
            />
            {canPickSeller && (
              <SellerPicker
                value={owner}
                onChange={(next) => {
                  setOwner(next);
                  setPage(1);
                }}
                placeholder="Any owner"
                className="w-full lg:w-[240px]"
              />
            )}
            <div className="lg:ml-auto">
              <TotalCount total={list.meta.total_items} label="Total matching" />
            </div>
          </div>
        </CardContent>
      </Card>

      {list.error && <ErrorBanner error={list.error} onRetry={list.reload} />}

      <Card className="py-0 overflow-hidden">
        {list.loading && !list.data ? (
          <ListSkeleton />
        ) : list.items.length === 0 ? (
          <ListEmpty icon={Award} title="No brands found" description="No brands match these filters." />
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Products</TableHead>
                  <TableHead className="text-right">Approved sellers</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((b) => (
                  <TableRow
                    key={b.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/admin/catalog/brands/${b.id}`)}
                  >
                    <TableCell className="whitespace-normal">
                      <div className="font-semibold text-foreground">{b.name}</div>
                      <div className="text-xs font-mono text-muted-foreground">{b.slug}</div>
                    </TableCell>
                    <TableCell className="text-xs whitespace-normal">
                      {b.type === "PRIVATE_LABEL" ? (
                        <>
                          <div className="font-medium text-foreground">Private label</div>
                          <div className="text-muted-foreground">{b.ownerSeller?.displayName ?? "—"}</div>
                        </>
                      ) : (
                        "Marketplace"
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        label={b.status === "ACTIVE" ? "Active" : "Inactive"}
                        tone={getStatusTone(b.status)}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{b.productCount}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{b.approvedSellerCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatDateTime(b.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <Button asChild size="sm" variant="outline" className="rounded-lg gap-1">
                        <Link href={`/admin/catalog/brands/${b.id}`}>
                          Open
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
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
          itemLabel="brands"
        />
      )}

      {creating && (
        <BrandFormDialog
          canPickSeller={canPickSeller}
          onClose={() => setCreating(false)}
          onSaved={(b) => router.push(`/admin/catalog/brands/${b.id}`)}
        />
      )}
    </div>
  );
}
