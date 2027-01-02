"use client";

import { ReviewModeration } from "./review-moderation";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Package,
  Pencil,
  RefreshCw,
  Ruler,
  Tag,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import {
  AuthenticatedImage,
  FilePreviewDialog,
} from "@/components/admin/authenticated-media";
import { StatusBadge } from "@/components/admin/status-badge";
import { ErrorBanner } from "@/components/admin/error-banner";
import { catalogAdminService } from "@/features/admin/catalog/api.service";
import {
  ProductDeleteDialog,
  ProductEditDialog,
} from "@/features/admin/catalog/components/product-admin-dialogs";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import {
  formatDateTime,
  getCatalogStatusBadge,
  isValidUuid,
} from "@/lib/admin-format";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import type { AdminProductDetail } from "@/types/admin";

interface ProductDetailViewProps {
  productId: string;
}

export function ProductDetailView({ productId }: ProductDetailViewProps) {
  const router = useRouter();
  const { user } = useUser();
  // catalog.qc covers viewing, changing and deleting any seller's product.
  const canView = hasAdminPermission(user, ADMIN_PERMISSIONS.CATALOG_QC);
  const [dialog, setDialog] = React.useState<"edit" | "delete" | null>(null);
  const validId = isValidUuid(productId);
  const [refreshTick, setRefreshTick] = React.useState(0);
  const requestKey = `${productId}:${canView}:${refreshTick}`;

  const [settled, setSettled] = React.useState<{
    key: string;
    product: AdminProductDetail | null;
    error: AdminApiError | null;
  } | null>(null);

  const [previewMedia, setPreviewMedia] = React.useState<{
    url: string;
    title: string;
  } | null>(null);

  const reloadProduct = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  React.useEffect(() => {
    if (!validId || !canView) return;
    let active = true;

    catalogAdminService
      .getProduct(productId)
      .then((res) => {
        if (!active) return;
        setSettled({ key: requestKey, product: res.data, error: null });
      })
      .catch((err) => {
        if (!active) return;
        setSettled((prev) => ({
          key: requestKey,
          product: prev?.product?.id === productId ? prev.product : null,
          error: parseAdminApiError(err),
        }));
      });

    return () => {
      active = false;
    };
  }, [productId, validId, canView, requestKey]);

  if (!validId) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
          <Link href="/admin/catalog/products">
            <ArrowLeft className="h-4 w-4" /> Back to Products
          </Link>
        </Button>
        <Card className="border-rose-200 dark:border-rose-900/50">
          <CardContent className="py-10 text-center space-y-2">
            <AlertTriangle className="h-8 w-8 text-rose-500 mx-auto" />
            <h2 className="text-base font-bold">Invalid Product ID</h2>
            <p className="text-xs text-muted-foreground">
              The product ID must be a valid UUID.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (user && !canView) {
    return (
      <PermissionRequiredCard
        permission="catalog.qc"
        description="You need catalog.qc to view catalog products."
      />
    );
  }

  const loading = canView && settled?.key !== requestKey;
  const product = settled?.product?.id === productId ? settled.product : null;
  const error = settled?.key === requestKey ? settled.error : null;

  if (loading && !product) {
    return (
      <div className="p-6 max-w-[1500px] mx-auto space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (error && !product) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
          <Link href="/admin/catalog/products">
            <ArrowLeft className="h-4 w-4" /> Back to Products
          </Link>
        </Button>
        <ErrorBanner error={error} onRetry={reloadProduct} />
      </div>
    );
  }

  if (!product) return null;

  const blockers = product.blockers ?? [];
  const archived = product.catalogStatus === "ARCHIVED";

  const sortedMedia = [...product.media].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedVariants = [...product.variants].sort(
    (a, b) => a.sizeSortOrder - b.sizeSortOrder
  );
  const sortedAttrDefs = [...product.attributeDefinitions].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );

  const measurementsArray = Array.isArray(product.sizeChart?.measurements)
    ? (product.sizeChart.measurements as Record<string, unknown>[])
    : [];
  const measurementKeys =
    measurementsArray.length > 0
      ? Array.from(
          new Set(measurementsArray.flatMap((row) => Object.keys(row || {})))
        )
      : [];

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
          <Link href="/admin/catalog/products">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Products
          </Link>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={reloadProduct}
          disabled={loading}
          className="gap-2 rounded-lg"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
            aria-hidden="true"
          />
          Reload
        </Button>
      </div>

      <ReviewModeration key={product.id} productId={product.id} />
      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground wrap-anywhere">
                  {product.title}
                </h1>
                <StatusBadge {...getCatalogStatusBadge(product)} />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <span>
                  Brand: <strong className="text-foreground">{product.brand.name}</strong>
                </span>
                <span>
                  Category:{" "}
                  <strong className="text-foreground">{product.category.name}</strong>
                </span>
                <span>
                  Seller:{" "}
                  {product.seller ? (
                    <Link
                      href={`/admin/sellers/${product.seller.id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {product.seller.displayName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </span>
                <span>Gender: {product.genderLabel}</span>
                <span>Colour: {product.baseColour}</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground/80 tabular-nums">
                <span>Created: {formatDateTime(product.createdAt)}</span>
                <span>Updated: {formatDateTime(product.updatedAt)}</span>
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-end gap-1.5 shrink-0">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDialog("edit")}
                  disabled={archived}
                  className="gap-1.5 rounded-lg"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDialog("delete")}
                  className="gap-1.5 rounded-lg border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </div>
              {archived && (
                <span className="text-[11px] text-muted-foreground">
                  Archived products cannot be edited.
                </span>
              )}
            </div>
          </div>

          {blockers.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/25 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Incomplete product details ({blockers.length})
              </div>
              <ul className="list-disc list-inside text-xs text-amber-800 dark:text-amber-300 space-y-0.5 wrap-anywhere">
                {blockers.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardHeader className="px-5">
          <CardTitle className="text-base font-semibold">
            Product Media ({sortedMedia.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5">
          {sortedMedia.length === 0 ? (
            <p className="text-sm text-muted-foreground">No media files uploaded.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {sortedMedia.map((m) => (
                <div
                  key={m.id}
                  className="group rounded-xl border border-border overflow-hidden bg-muted/40"
                >
                  {m.mediaType === "VIDEO" ? (
                    <button type="button" className="w-full aspect-square bg-zinc-900 text-white text-sm"
                      onClick={() => setPreviewMedia({url: m.url || catalogAdminService.getProductMediaFilePath(product.id,m.id), title: product.title})}>
                      Play video
                    </button>
                  ) : <AuthenticatedImage
                    srcPath={
                      m.url ||
                      catalogAdminService.getProductMediaFilePath(
                        product.id,
                        m.id
                      )
                    }
                    alt={m.altText || product.title}
                    onClick={() =>
                      setPreviewMedia({
                        url:
                          m.url ||
                          catalogAdminService.getProductMediaFilePath(
                            product.id,
                            m.id
                          ),
                        title: `${product.title} · ${m.mediaType}`,
                      })
                    }
                    className="w-full aspect-square object-cover transition-transform group-hover:scale-105"
                    fallbackClassName="w-full aspect-square"
                  />}
                  <div className="px-2.5 py-1.5 text-xs flex items-center justify-between text-muted-foreground">
                    <span className="font-semibold truncate">{m.mediaType}</span>
                    <span className="tabular-nums">#{m.sortOrder}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border/80 bg-card py-5 shadow-xs">
          <CardHeader className="px-5">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" aria-hidden="true" />
              Catalog &amp; Compliance Info
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 space-y-3 text-xs">
            <div className="min-w-0">
              <span className="text-muted-foreground block mb-0.5">Description</span>
              <p className="text-foreground/90 whitespace-pre-wrap leading-relaxed wrap-anywhere">
                {product.description || "—"}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
              <div>
                <span className="text-muted-foreground block">HSN Code</span>
                <span className="font-mono font-semibold text-foreground">{product.hsnCode || "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Country of Origin</span>
                <span className="font-semibold text-foreground">{product.countryOfOrigin || "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">Brand Style Code</span>
                <span className="font-mono font-semibold text-foreground">
                  {product.brandStyleCode || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Style Group Code</span>
                <span className="font-mono font-semibold text-foreground">
                  {product.styleGroupCode || "—"}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-muted-foreground block">Manufacturer Details</span>
                <span className="font-medium text-foreground break-words">{product.manufacturerDetails || "—"}</span>
              </div>
              {product.packerDetails && (
                <div className="sm:col-span-2">
                  <span className="text-muted-foreground block">Packer Details</span>
                  <span className="font-medium text-foreground break-words">{product.packerDetails}</span>
                </div>
              )}
              {product.importerDetails && (
                <div className="sm:col-span-2">
                  <span className="text-muted-foreground block">Importer Details</span>
                  <span className="font-medium text-foreground break-words">{product.importerDetails}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-4 w-4 text-primary" />
              Returns &amp; Package Dimensions
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-muted-foreground block">Returnable</span>
              <span className="font-semibold text-foreground">
                {product.isReturnable === null
                  ? "—"
                  : product.isReturnable
                    ? "Yes"
                    : "No"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Exchangeable</span>
              <span className="font-semibold text-foreground">
                {product.isExchangeable === null
                  ? "—"
                  : product.isExchangeable
                    ? "Yes"
                    : "No"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Return Window</span>
              <span className="font-semibold text-foreground">
                {product.returnWindowDays !== null
                  ? `${product.returnWindowDays} days`
                  : "—"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Package Weight</span>
              <span className="font-semibold text-foreground">
                {product.packageWeightGrams !== null
                  ? `${product.packageWeightGrams} g`
                  : "—"}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-muted-foreground block">Dimensions (L × B × H)</span>
              <span className="font-semibold text-foreground">
                {product.packageLengthCm ?? "—"} × {product.packageBreadthCm ?? "—"} ×{" "}
                {product.packageHeightCm ?? "—"} cm
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Category Attributes</CardTitle>
        </CardHeader>
        <CardContent>
          {sortedAttrDefs.length === 0 &&
          Object.keys(product.attributes || {}).length === 0 ? (
            <p className="text-sm text-muted-foreground">No attributes configured.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Attribute</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Requirement</TableHead>
                  <TableHead>Submitted Value</TableHead>
                  <TableHead>Allowed Values</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedAttrDefs.map((def) => {
                  const val = product.attributes?.[def.code];
                  const displayVal =
                    val === undefined || val === null || val === ""
                      ? "—"
                      : Array.isArray(val)
                        ? val.join(", ")
                        : String(val);

                  return (
                    <TableRow key={def.id}>
                      <TableCell className="font-semibold">{def.label}</TableCell>
                      <TableCell className="font-mono text-xs">{def.code}</TableCell>
                      <TableCell>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                            def.isMandatory
                              ? "bg-[var(--admin-warning-bg)] text-[var(--admin-warning-fg)] border-[var(--admin-warning-border)]"
                              : "bg-[var(--admin-neutral-bg)] text-[var(--admin-neutral-fg)] border-[var(--admin-neutral-border)]"
                          }`}
                        >
                          {def.isMandatory ? "Mandatory" : "Optional"} · {def.inputTypeLabel}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium whitespace-normal">{displayVal}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[260px] whitespace-normal wrap-anywhere">
                        {def.allowedValues.length > 0
                          ? def.allowedValues.join(", ")
                          : "Free input"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border/80 bg-card py-5 shadow-xs">
          <CardHeader className="px-5">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Ruler className="h-4 w-4 text-primary" aria-hidden="true" />
              Size Chart
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5">
            {!product.sizeChart ? (
              <p className="text-sm text-muted-foreground">No size chart linked.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-sm text-foreground">
                      {product.sizeChart.name}
                    </span>
                    <span className="text-muted-foreground ml-2">
                      ({product.sizeChart.unitLabel})
                    </span>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                    {product.sizeChart.isPlatformChart ? "Platform Chart" : "Brand Chart"}
                  </span>
                </div>
                {measurementsArray.length > 0 && measurementKeys.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {measurementKeys.map((k) => (
                          <TableHead key={k}>{k}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {measurementsArray.map((row, idx) => (
                        <TableRow key={idx}>
                          {measurementKeys.map((k) => (
                            <TableCell key={k} className="tabular-nums">
                              {row?.[k] !== undefined && row?.[k] !== null
                                ? String(row[k])
                                : "—"}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-xs text-muted-foreground">No measurement rows.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card py-5 shadow-xs">
          <CardHeader className="px-5">
            <CardTitle className="text-base font-semibold">
              Size Variants ({sortedVariants.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5">
            {sortedVariants.length === 0 ? (
              <p className="text-sm text-muted-foreground">No variants listed.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Size</TableHead>
                    <TableHead>Variant Code</TableHead>
                    <TableHead>Barcode</TableHead>
                    <TableHead>Active</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedVariants.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-semibold">{v.size}</TableCell>
                      <TableCell className="font-mono text-xs">{v.variantCode}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {v.barcode || "—"}
                      </TableCell>
                      <TableCell>
                        {v.isActive ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Active
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Inactive</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <FilePreviewDialog
        open={Boolean(previewMedia)}
        onOpenChange={(v) => !v && setPreviewMedia(null)}
        title={previewMedia?.title || "Product Media"}
        filePath={previewMedia?.url || null}
      />

      {dialog === "edit" && (
        <ProductEditDialog
          product={product}
          onClose={() => setDialog(null)}
          onSaved={(updated) =>
            setSettled({ key: requestKey, product: updated, error: null })
          }
        />
      )}
      {dialog === "delete" && (
        <ProductDeleteDialog
          product={product}
          onClose={() => setDialog(null)}
          onDeleted={() => router.push("/admin/catalog/products")}
        />
      )}
    </div>
  );
}
