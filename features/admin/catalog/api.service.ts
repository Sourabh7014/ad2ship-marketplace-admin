import {
  SHARED_CATALOG_BASE,
  adminListRequest,
  adminPagedRequest,
  adminRequest,
} from "@/lib/admin-api";
import type {
  ApprovalStatus,
  BrandAccess,
  BrandRequest,
  CatalogStatus,
  CategoryRequest,
  Gender,
  PaginatedResult,
  AdminProductDetail,
  AdminProductGroupsPage,
  AdminProductListItem,
} from "@/types/admin";

/**
 * The only statuses GET /admin/catalog/products filters by. DRAFT also covers PAUSED and the
 * old QC states; ARCHIVED products only show under no filter.
 */
export type ProductListStatus = Extract<CatalogStatus, "DRAFT" | "ACTIVE">;

export interface ListProductsQuery {
  status?: ProductListStatus;
  q?: string;
  sellerId?: string;
  categoryId?: string;
  brandId?: string;
  gender?: Gender;
  page?: number;
  limit?: number;
}

/**
 * PATCH /products/:id — the seller product form. Send only what changes; `null` clears an
 * optional value. Brand, product type and size chart stay with the seller: the change runs as
 * the product's seller, so their brand / category approvals would apply.
 */
export interface UpdateProductInput {
  title?: string;
  /** Refused (PRODUCT_HAS_SIZES) once the product has sizes. */
  gender?: Gender;
  baseColour?: string;
  /** 4, 6 or 8 digits. */
  hsnCode?: string;
  manufacturerDetails?: string;
  /** Replaces every product detail. */
  attributes?: Record<string, unknown>;
  description?: string | null;
  styleGroupCode?: string | null;
  brandStyleCode?: string | null;
  /** 2-letter code, e.g. IN. */
  countryOfOrigin?: string;
  packerDetails?: string | null;
  importerDetails?: string | null;
  /** null: use the product type's return rules. */
  isReturnable?: boolean | null;
  isExchangeable?: boolean | null;
  returnWindowDays?: number | null;
  packageWeightGrams?: number | null;
  packageLengthCm?: number | null;
  packageBreadthCm?: number | null;
  packageHeightCm?: number | null;
}

export interface ListBrandAccessQuery {
  status?: ApprovalStatus;
  sellerId?: string;
  brandId?: string;
  page?: number;
  limit?: number;
}

export interface ListSellerRequestsQuery {
  status?: ApprovalStatus;
  sellerId?: string;
  page?: number;
  limit?: number;
}

export const catalogAdminService = {
  // ── Products ────────────────────────────────────────────────────────────────
  // Product QC (approve / reject) was removed from the backend. The list returns every
  // product, newest first. Admins with catalog.qc may change or delete any seller's product
  // on the shared /products routes; each change is written to the admin audit log.
  // 1. GET /admin/catalog/products
  // (GET /products/mine with an admin token returns this same list, so the panel keeps this.)
  listProducts(
    query: ListProductsQuery = {}
  ): Promise<PaginatedResult<AdminProductListItem>> {
    return adminListRequest<"products", AdminProductListItem>({
      url: "/catalog/products",
      listKey: "products",
      params: {
        status: query.status,
        q: query.q?.trim(),
        sellerId: query.sellerId?.trim(),
        categoryId: query.categoryId?.trim(),
        brandId: query.brandId?.trim(),
        gender: query.gender,
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 1a. GET /admin/catalog/products/groups — the same filters, one row per design with its
  // colours, sizes and listings nested. meta pages count designs; data.totals counts designs,
  // colours, sizes, listings and sellers for the whole filter.
  listProductGroups(query: ListProductsQuery = {}) {
    return adminPagedRequest<AdminProductGroupsPage>({
      url: "/catalog/products/groups",
      params: {
        status: query.status,
        q: query.q?.trim(),
        sellerId: query.sellerId?.trim(),
        categoryId: query.categoryId?.trim(),
        brandId: query.brandId?.trim(),
        gender: query.gender,
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 1b. PATCH /products/:id — ARCHIVED products are locked (PRODUCT_NOT_EDITABLE).
  updateProduct(id: string, body: UpdateProductInput) {
    return adminRequest<AdminProductDetail>({
      method: "PATCH",
      baseURL: SHARED_CATALOG_BASE,
      url: `/products/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  // 1c. DELETE /products/:id — soft delete; its listings are archived. Refused while units
  // are reserved for open orders (PRODUCT_HAS_RESERVED_STOCK).
  deleteProduct(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      baseURL: SHARED_CATALOG_BASE,
      url: `/products/${id}`,
    });
  },

  // 2. GET /admin/catalog/products/:id
  getProduct(id: string) {
    return adminRequest<AdminProductDetail>({
      method: "GET",
      url: `/catalog/products/${id}`,
    });
  },

  // 3. GET /admin/catalog/products/:id/media/:mediaId/file (URL builder)
  getProductMediaFilePath(productId: string, mediaId: string): string {
    return `/admin/catalog/products/${productId}/media/${mediaId}/file`;
  },

  // ── Brand Access ────────────────────────────────────────────────────────────
  // 4. GET /admin/catalog/brand-access
  listBrandAccess(
    query: ListBrandAccessQuery = {}
  ): Promise<PaginatedResult<BrandAccess>> {
    return adminListRequest<"requests", BrandAccess>({
      url: "/catalog/brand-access",
      listKey: "requests",
      params: {
        status: query.status,
        sellerId: query.sellerId?.trim(),
        brandId: query.brandId?.trim(),
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 5. POST /admin/catalog/brand-access/:id/decision
  decideBrandAccess(
    id: string,
    body: {
      status: "APPROVED" | "REJECTED";
      reason?: string;
      validUntil?: string;
    }
  ) {
    return adminRequest<BrandAccess>({
      method: "POST",
      url: `/catalog/brand-access/${id}/decision`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
        validUntil: body.validUntil?.trim(),
      },
    });
  },

  // 5b. POST /admin/catalog/brand-access/:id/revoke — only APPROVED access; the
  // seller's live listings of the brand are paused.
  revokeBrandAccess(id: string, body: { reason: string }) {
    return adminRequest<BrandAccess>({
      method: "POST",
      url: `/catalog/brand-access/${id}/revoke`,
      data: { reason: body.reason.trim() },
    });
  },

  // 6. GET /admin/catalog/brand-access/:id/documents/:documentId/file (URL builder)
  getBrandAccessDocumentFilePath(id: string, documentId: string): string {
    return `/admin/catalog/brand-access/${id}/documents/${documentId}/file`;
  },

  // ── Brand Requests ──────────────────────────────────────────────────────────
  // 7. GET /admin/catalog/brand-requests
  listBrandRequests(
    query: ListSellerRequestsQuery = {}
  ): Promise<PaginatedResult<BrandRequest>> {
    return adminListRequest<"requests", BrandRequest>({
      url: "/catalog/brand-requests",
      listKey: "requests",
      params: {
        status: query.status,
        sellerId: query.sellerId?.trim(),
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 8. GET /admin/catalog/brand-requests/:id/evidence (URL builder)
  getBrandRequestEvidencePath(id: string): string {
    return `/admin/catalog/brand-requests/${id}/evidence`;
  },

  // 9. POST /admin/catalog/brand-requests/:id/decision
  decideBrandRequest(
    id: string,
    body: {
      status: "APPROVED" | "REJECTED";
      reason?: string;
      brandName?: string;
      brandId?: string;
      privateLabel?: boolean;
    }
  ) {
    return adminRequest<BrandRequest>({
      method: "POST",
      url: `/catalog/brand-requests/${id}/decision`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
        brandName: body.brandName?.trim(),
        brandId: body.brandId?.trim(),
        privateLabel: body.privateLabel,
      },
    });
  },

  // ── Category Requests ───────────────────────────────────────────────────────
  // 10. GET /admin/catalog/category-requests
  listCategoryRequests(
    query: ListSellerRequestsQuery = {}
  ): Promise<PaginatedResult<CategoryRequest>> {
    return adminListRequest<"requests", CategoryRequest>({
      url: "/catalog/category-requests",
      listKey: "requests",
      params: {
        status: query.status,
        sellerId: query.sellerId?.trim(),
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 11. POST /admin/catalog/category-requests/:id/decision
  // Approving creates the category too (createCategory defaults to true); categoryName and
  // parentId override the seller's proposal. The response then carries createdCategory.
  decideCategoryRequest(
    id: string,
    body: {
      status: "APPROVED" | "REJECTED";
      reason?: string;
      createCategory?: boolean;
      categoryName?: string;
      parentId?: string;
    }
  ) {
    return adminRequest<
      CategoryRequest & {
        createdCategory?: { id: string; name: string; path: string; level: string } | null;
      }
    >({
      method: "POST",
      url: `/catalog/category-requests/${id}/decision`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
        createCategory: body.createCategory,
        categoryName: body.categoryName?.trim(),
        parentId: body.parentId?.trim(),
      },
    });
  },
};
