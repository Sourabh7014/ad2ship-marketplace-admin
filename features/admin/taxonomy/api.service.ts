import { adminRequest } from "@/lib/admin-api";
import type {
  AttributeInputType,
  CategoryAttribute,
  CategoryDetail,
  CategoryNode,
  Gender,
  SizeGroup,
} from "@/types/admin";

/** Every route needs catalog.taxonomy.manage. */

export interface CategoryInput {
  name?: string;
  parentId?: string;
  slug?: string;
  sortOrder?: number;
  /** 4, 6 or 8 digits; null on update removes it. */
  defaultHsnCode?: string | null;
  isReturnable?: boolean;
  isExchangeable?: boolean;
  /** 0–90 */
  returnWindowDays?: number;
  /** Update only. */
  isActive?: boolean;
}

export interface AttributeInput {
  /** Create only: "Sleeve Length" is stored as sleeve_length. */
  code?: string;
  label?: string;
  /** Create only. */
  inputType?: AttributeInputType;
  /** Required for SELECT and MULTI_SELECT. */
  allowedValues?: string[];
  isMandatory?: boolean;
  isFilterable?: boolean;
  sortOrder?: number;
}

export interface SizeGroupInput {
  code?: string;
  name?: string;
  description?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  /** null on update removes it. */
  sizeChartConfig?: Record<string, unknown> | null;
  /** Create only, at most 100. */
  sizes?: { code: string; name: string }[];
}

export interface CategorySizeGroupInput {
  sizeGroupId?: string;
  /** Empty: every gender. */
  gender?: Gender | null;
  isDefault?: boolean;
  sortOrder?: number;
  /** null: use the size group's template. */
  sizeChartConfig?: Record<string, unknown> | null;
}

export const taxonomyAdminService = {
  // ── Categories ──────────────────────────────────────────────────────────────
  // GET /admin/taxonomy/categories — the whole tree, inactive categories included
  getCategoryTree() {
    return adminRequest<{ categories: CategoryNode[] }>({
      method: "GET",
      url: "/taxonomy/categories",
    });
  },

  getCategory(id: string) {
    return adminRequest<CategoryDetail>({
      method: "GET",
      url: `/taxonomy/categories/${id}`,
    });
  },

  createCategory(body: CategoryInput) {
    return adminRequest<CategoryDetail>({
      method: "POST",
      url: "/taxonomy/categories",
      data: { ...body },
    });
  },

  /** parentId cannot change. */
  updateCategory(id: string, body: Omit<CategoryInput, "parentId">) {
    return adminRequest<CategoryDetail>({
      method: "PATCH",
      url: `/taxonomy/categories/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteCategory(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/taxonomy/categories/${id}`,
    });
  },

  // ── Attributes ──────────────────────────────────────────────────────────────
  createAttribute(categoryId: string, body: AttributeInput) {
    return adminRequest<CategoryAttribute>({
      method: "POST",
      url: `/taxonomy/categories/${categoryId}/attributes`,
      data: { ...body },
    });
  },

  /** code and inputType cannot change. */
  updateAttribute(attributeId: string, body: Omit<AttributeInput, "code" | "inputType">) {
    return adminRequest<CategoryAttribute>({
      method: "PATCH",
      url: `/taxonomy/attributes/${attributeId}`,
      data: { ...body },
    });
  },

  deleteAttribute(attributeId: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/taxonomy/attributes/${attributeId}`,
    });
  },

  // ── Size groups ─────────────────────────────────────────────────────────────
  listSizeGroups() {
    return adminRequest<{ sizeGroups: SizeGroup[] }>({
      method: "GET",
      url: "/taxonomy/size-groups",
    });
  },

  createSizeGroup(body: SizeGroupInput) {
    return adminRequest<SizeGroup>({
      method: "POST",
      url: "/taxonomy/size-groups",
      data: { ...body },
    });
  },

  updateSizeGroup(id: string, body: Omit<SizeGroupInput, "code" | "sizes">) {
    return adminRequest<SizeGroup>({
      method: "PATCH",
      url: `/taxonomy/size-groups/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteSizeGroup(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/taxonomy/size-groups/${id}`,
    });
  },

  addSize(sizeGroupId: string, body: { code: string; name: string; sortOrder?: number }) {
    return adminRequest<SizeGroup>({
      method: "POST",
      url: `/taxonomy/size-groups/${sizeGroupId}/sizes`,
      data: { ...body },
    });
  },

  /** code and name are fixed once created. */
  updateSize(sizeId: string, body: { sortOrder?: number; isActive?: boolean }) {
    return adminRequest<SizeGroup>({
      method: "PATCH",
      url: `/taxonomy/sizes/${sizeId}`,
      data: { ...body },
    });
  },

  // ── Category ↔ size group mappings ──────────────────────────────────────────
  attachSizeGroup(categoryId: string, body: CategorySizeGroupInput) {
    return adminRequest<CategoryDetail>({
      method: "POST",
      url: `/taxonomy/categories/${categoryId}/size-groups`,
      data: { ...body },
    });
  },

  updateSizeGroupMapping(
    mappingId: string,
    body: Pick<CategorySizeGroupInput, "isDefault" | "sortOrder" | "sizeChartConfig">
  ) {
    return adminRequest<CategoryDetail>({
      method: "PATCH",
      url: `/taxonomy/category-size-groups/${mappingId}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  detachSizeGroup(mappingId: string) {
    return adminRequest<CategoryDetail>({
      method: "DELETE",
      url: `/taxonomy/category-size-groups/${mappingId}`,
    });
  },
};

/** The tree as a flat list in display order, with depth for indentation. */
export function flattenCategoryTree(
  nodes: CategoryNode[],
  depth = 0,
  out: (CategoryNode & { depth: number })[] = []
): (CategoryNode & { depth: number })[] {
  for (const node of nodes) {
    out.push({ ...node, depth });
    if (node.children?.length) flattenCategoryTree(node.children, depth + 1, out);
  }
  return out;
}
