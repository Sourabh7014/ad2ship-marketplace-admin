import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  Customer,
  CustomerDetail,
  CustomerStatus,
  PaginatedResult,
} from "@/types/admin";

/** customer.read to view, customer.manage to block / unblock. */
export const customersAdminService = {
  list(
    query: { q?: string; status?: CustomerStatus; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<Customer>> {
    return adminListRequest<"customers", Customer>({
      url: "/customers",
      listKey: "customers",
      params: { ...query, q: query.q?.trim() },
    });
  },

  get(id: string) {
    return adminRequest<CustomerDetail>({ method: "GET", url: `/customers/${id}` });
  },

  /** The customer is logged out at once. */
  block(id: string, body: { reason: string }) {
    return adminRequest<CustomerDetail>({
      method: "POST",
      url: `/customers/${id}/block`,
      data: { reason: body.reason.trim() },
    });
  },

  unblock(id: string, body: { reason?: string } = {}) {
    return adminRequest<CustomerDetail>({
      method: "POST",
      url: `/customers/${id}/unblock`,
      data: { reason: body.reason?.trim() },
    });
  },
};
