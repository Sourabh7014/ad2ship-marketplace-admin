"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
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
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { FormDialog } from "@/components/admin/form-dialog";
import { RefreshButton } from "@/components/admin/list-kit";
import {
  BackLink,
  DetailGrid,
  DetailSkeleton,
  InvalidIdCard,
  SectionCard,
} from "@/components/admin/detail-kit";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDate,
  formatDateTime,
  getStatusTone,
  getVerificationTone,
  humanizeEnum,
  isValidUuid,
} from "@/lib/admin-format";
import { brandsAdminService } from "@/features/admin/brands/api.service";
import { BrandFormDialog } from "./brand-form-dialog";

export function BrandDetailView({ brandId }: { brandId: string }) {
  const router = useRouter();
  const { user } = useUser();
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.TAXONOMY_MANAGE);
  const canPickSeller = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);
  const canQc = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);
  const validId = isValidUuid(brandId);

  const query = useAdminQuery(validId && canManage ? `brand:${brandId}` : null, () =>
    brandsAdminService.get(brandId).then((r) => r.data)
  );
  const brand = query.data;
  const [dialog, setDialog] = React.useState<"edit" | "delete" | null>(null);

  if (!validId) {
    return <InvalidIdCard backHref="/admin/catalog/brands" backLabel="Back to Brands" what="Brand" />;
  }
  if (user && !canManage) {
    return (
      <PermissionRequiredCard permission="catalog.taxonomy.manage" description="to manage brands." />
    );
  }
  if (query.loading && !brand) return <DetailSkeleton />;
  if (!brand) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <BackLink href="/admin/catalog/brands" label="Back to Brands" />
        <ErrorBanner error={query.error} onRetry={query.reload} />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/admin/catalog/brands" label="Back to Brands" />
        <RefreshButton loading={query.loading} onClick={query.reload} label="Reload" />
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{brand.name}</h1>
                <StatusBadge
                  label={brand.status === "ACTIVE" ? "Active" : "Inactive"}
                  tone={getStatusTone(brand.status)}
                />
                <span className="text-xs rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                  {brand.type === "PRIVATE_LABEL" ? "Private label" : "Marketplace"}
                </span>
              </div>
              <p className="text-xs font-mono text-muted-foreground">{brand.slug}</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button type="button" variant="outline" onClick={() => setDialog("edit")} className="rounded-lg gap-1.5">
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialog("delete")}
                className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/30 rounded-lg gap-1.5"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <SectionCard title="Details">
        <DetailGrid
          columns={3}
          items={[
            {
              label: "Owner seller",
              value: brand.ownerSeller ? (
                canPickSeller ? (
                  <Link href={`/admin/sellers/${brand.ownerSeller.id}`} className="text-primary hover:underline">
                    {brand.ownerSeller.displayName}
                  </Link>
                ) : (
                  brand.ownerSeller.displayName
                )
              ) : (
                "None (marketplace brand)"
              ),
            },
            {
              label: "Verification",
              value: brand.verificationStatus ? humanizeEnum(brand.verificationStatus) : null,
            },
            { label: "Products", value: brand.productCount },
            { label: "Approved sellers", value: brand.approvedSellerCount },
            { label: "Created", value: formatDateTime(brand.createdAt) },
            { label: "Updated", value: formatDateTime(brand.updatedAt) },
            { label: "Description", value: brand.description, wide: true },
          ]}
        />
      </SectionCard>

      <SectionCard
        title={`Seller access (${brand.sellerBrands.length})`}
        description="Sellers who asked to sell this brand. Approve, reject or revoke access under Brand Access."
        actions={
          canQc ? (
            <Button asChild size="sm" variant="outline" className="rounded-lg">
              <Link href={`/admin/catalog/brand-access?brandId=${brand.id}&status=APPROVED`}>
                Open Brand Access
              </Link>
            </Button>
          ) : undefined
        }
        contentClassName="px-0"
      >
        {brand.sellerBrands.length === 0 ? (
          <p className="px-5 text-xs text-muted-foreground">No seller has asked for this brand.</p>
        ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Seller</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Valid until</TableHead>
                  <TableHead>Decided</TableHead>
                  <TableHead className="pr-5">Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {brand.sellerBrands.map((sb) => (
                  <TableRow key={sb.id}>
                    <TableCell className="pl-5 whitespace-normal">
                      <div className="font-medium text-foreground">{sb.seller.displayName}</div>
                      <div className="text-xs text-muted-foreground">{sb.seller.legalName}</div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        label={sb.approvalStatusLabel}
                        tone={getVerificationTone(sb.approvalStatus)}
                      />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">{formatDate(sb.validUntil)}</TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">{formatDateTime(sb.decidedAt)}</TableCell>
                    <TableCell className="pr-5 text-xs text-muted-foreground max-w-[280px] whitespace-normal wrap-anywhere">
                      {sb.decisionReason || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
        )}
      </SectionCard>

      {dialog === "edit" && (
        <BrandFormDialog
          brand={brand}
          canPickSeller={canPickSeller}
          onClose={() => setDialog(null)}
          onSaved={(next) => query.setData(() => next)}
        />
      )}
      {dialog === "delete" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title={`Delete ${brand.name}?`}
          submitLabel="Delete brand"
          tone="danger"
          notice="A brand still in use (products, seller access requests, size charts, seller documents or commission rules) cannot be deleted. Make it Inactive instead."
          onSubmit={async () => {
            const res = await brandsAdminService.remove(brand.id);
            toast.success(res.message || "Brand deleted.");
            router.push("/admin/catalog/brands");
          }}
        />
      )}
    </div>
  );
}
