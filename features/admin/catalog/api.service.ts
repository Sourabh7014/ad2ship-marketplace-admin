import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  ApprovalStatus,
  BrandAccess,
  BrandRequest,
  CatalogStatus,
  CategoryRequest,
  PaginatedResult,
  AdminProductDetail,
  AdminProductListItem,
} from "@/types/admin";

export interface ListProductsQuery {
  status?: CatalogStatus;
  q?: string;
  sellerId?: string;
  categoryId?: string;
  brandId?: string;
  page?: number;
  limit?: number;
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
  // ── Products (view only) ────────────────────────────────────────────────────
  // Product QC (approve / reject) was removed from the backend. Admins can only
  // view products; the list returns every product, newest first.
  // 1. GET /admin/catalog/products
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
        page: query.page,
        limit: query.limit,
      },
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
