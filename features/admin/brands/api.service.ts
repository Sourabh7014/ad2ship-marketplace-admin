import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  Brand,
  BrandDetail,
  BrandStatus,
  BrandType,
  PaginatedResult,
} from "@/types/admin";

/** Every route needs catalog.taxonomy.manage. */

export interface ListBrandsQuery {
  q?: string;
  status?: BrandStatus;
  type?: BrandType;
  ownerSellerId?: string;
  page?: number;
  limit?: number;
}

export interface BrandInput {
  /** 2–150 characters. */
  name?: string;
  slug?: string;
  /** null on update removes it. */
  description?: string | null;
  /** Update only. */
  status?: BrandStatus;
  /** A seller makes it a private label; null on update makes it a marketplace brand. */
  ownerSellerId?: string | null;
}

export const brandsAdminService = {
  list(query: ListBrandsQuery = {}): Promise<PaginatedResult<Brand>> {
    return adminListRequest<"brands", Brand>({
      url: "/brands",
      listKey: "brands",
      params: {
        q: query.q?.trim(),
        status: query.status,
        type: query.type,
        ownerSellerId: query.ownerSellerId,
        page: query.page,
        limit: query.limit,
      },
    });
  },

  get(id: string) {
    return adminRequest<BrandDetail>({ method: "GET", url: `/brands/${id}` });
  },

  create(body: BrandInput) {
    return adminRequest<BrandDetail>({
      method: "POST",
      url: "/brands",
      data: { ...body },
    });
  },

  update(id: string, body: BrandInput) {
    return adminRequest<BrandDetail>({
      method: "PATCH",
      url: `/brands/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  remove(id: string) {
    return adminRequest<{ id: string }>({ method: "DELETE", url: `/brands/${id}` });
  },
};
