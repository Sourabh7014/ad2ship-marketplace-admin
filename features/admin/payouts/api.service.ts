import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  PaginatedResult,
  Payout,
  PayoutDetail,
  PayoutStatus,
} from "@/types/admin";

/** payout.release. The seller ledger lives in sellerKycService (it is under /sellers). */
export const payoutsAdminService = {
  list(
    query: { status?: PayoutStatus; sellerId?: string; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<Payout>> {
    return adminListRequest<"payouts", Payout>({
      url: "/payouts",
      listKey: "payouts",
      params: { ...query },
    });
  },

  get(id: string) {
    return adminRequest<PayoutDetail>({ method: "GET", url: `/payouts/${id}` });
  },

  /** Pays out the seller's whole payable balance. */
  create(body: { sellerId: string; note?: string }) {
    return adminRequest<PayoutDetail>({
      method: "POST",
      url: "/payouts",
      data: { sellerId: body.sellerId, note: body.note?.trim() },
    });
  },

  /** PENDING → PROCESSING */
  initiate(id: string) {
    return adminRequest<PayoutDetail>({
      method: "POST",
      url: `/payouts/${id}/initiate`,
      data: {},
    });
  },

  /** paidAt: "YYYY-MM-DD" (defaults to now on the server). */
  markPaid(id: string, body: { utrNumber: string; paidAt?: string }) {
    return adminRequest<PayoutDetail>({
      method: "POST",
      url: `/payouts/${id}/mark-paid`,
      data: { utrNumber: body.utrNumber.trim(), paidAt: body.paidAt },
    });
  },

  /** The money goes back to the seller's ledger. */
  markFailed(id: string, body: { reason: string }) {
    return adminRequest<PayoutDetail>({
      method: "POST",
      url: `/payouts/${id}/mark-failed`,
      data: { reason: body.reason.trim() },
    });
  },

  hold(id: string, body: { reason: string }) {
    return adminRequest<PayoutDetail>({
      method: "POST",
      url: `/payouts/${id}/hold`,
      data: { reason: body.reason.trim() },
    });
  },

  /** ON_HOLD → PENDING */
  release(id: string) {
    return adminRequest<PayoutDetail>({
      method: "POST",
      url: `/payouts/${id}/release`,
      data: {},
    });
  },
};

/** Statuses each payout action accepts (backend ledger-rules). */
export const PAYOUT_ACTIONS: Record<
  "initiate" | "markPaid" | "markFailed" | "hold" | "release",
  PayoutStatus[]
> = {
  initiate: ["PENDING"],
  markPaid: ["PENDING", "PROCESSING"],
  markFailed: ["PENDING", "PROCESSING", "ON_HOLD"],
  hold: ["PENDING"],
  release: ["ON_HOLD"],
};
