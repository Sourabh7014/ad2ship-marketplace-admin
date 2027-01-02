import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  OrderDetail,
  Order,
  OrderStatus,
  PaginatedResult,
  PaymentMethod,
  PaymentStatus,
  Refund,
  RefundFull,
  RefundStatus,
  ReturnRequest,
  ReturnStatus,
  ReturnType,
} from "@/types/admin";

export interface ListOrdersQuery {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  userId?: string;
  sellerId?: string;
  /** "YYYY-MM-DD", Indian date; both ends included. */
  from?: string;
  to?: string;
  /** Order number, phone, seller part number or AWB. */
  q?: string;
  page?: number;
  limit?: number;
}

export interface ListReturnsQuery {
  status?: ReturnStatus;
  type?: ReturnType;
  sellerId?: string;
  userId?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export type DeliveryScan = "IN_TRANSIT" | "OUT_FOR_DELIVERY" | "DELIVERED";

/** order.manage */
export const ordersAdminService = {
  metrics(from: string, to: string, sellerPage?: number) {
    return adminRequest<{
      orders: number; quick: number; standard: number; mixed: number;
      customers: number; sellers: number; cancelled: number; delivered: number;
      onTime: number; timed: number; gmv: number; collected: number; refunds: number;
      codCollected: number; prepaidCollected: number; pendingRefunds: number; netCollected: number;
      averageOrder: number | null; bookedFees: number | null;
      sales: number; deliveryCharges: number; deliveredUnits: number; returnedUnits: number; rto: number;
      sellerPerformance: Array<{
        id: string; seller: string; sales: number; packages: number; cancelled: number;
        packed: number; onTime: number; deliveredUnits: number; returnedUnits: number;
      }>;
    }>({ method: "GET", url: "/orders/metrics", params: {from, to, sellerPage} });
  },

  list(query: ListOrdersQuery = {}): Promise<PaginatedResult<Order>> {
    return adminListRequest<"orders", Order>({
      url: "/orders",
      listKey: "orders",
      params: { ...query, q: query.q?.trim() },
    });
  },

  get(id: string) {
    return adminRequest<OrderDetail>({ method: "GET", url: `/orders/${id}` });
  },

  deliveryDemo(
    id: string,
    fulfillmentId: string,
    body: { shipmentId: string; status: DeliveryScan; codCollected?: number }
  ) {
    return adminRequest<OrderDetail>({
      method: "POST",
      url: `/orders/${id}/fulfillments/${fulfillmentId}/delivery-demo`,
      data: body,
    });
  },

  /** The message says when a refund now waits for approval. */
  cancel(id: string, body: { reason: string }) {
    return adminRequest<OrderDetail>({
      method: "POST",
      url: `/orders/${id}/cancel`,
      data: { reason: body.reason.trim() },
    });
  },

  reconcileSandbox(id: string) {
    return adminRequest<{ paymentStatus: string }>({
      method: "POST",
      url: `/orders/${id}/payments/reconcile`,
    });
  },

  warehouseOptions(id: string, partId: string) {
    return adminRequest<{
      fromWarehouseId: string;
      version: string;
      options: { id: string; name: string; code: string; city: string; packBy: string }[];
    }>({
      method: "GET",
      url: `/orders/${id}/fulfillments/${partId}/warehouses`,
    });
  },

  changeWarehouse(id: string, partId: string, data: {
    fromWarehouseId: string; version: string; warehouseId: string; reason: string;
  }) {
    return adminRequest<OrderDetail>({
      method: "POST",
      url: `/orders/${id}/fulfillments/${partId}/warehouse`,
      data,
    });
  },

  cancelFulfillment(id: string, fulfillmentId: string, body: { reason: string }) {
    return adminRequest<OrderDetail>({
      method: "POST",
      url: `/orders/${id}/fulfillments/${fulfillmentId}/cancel`,
      data: { reason: body.reason.trim() },
    });
  },

  /** amount in rupees. The refund then waits for approval under Refunds. */
  createRefund(
    id: string,
    body: {
      amount: string;
      mode?: "SOURCE" | "BANK_TRANSFER";
      reason: string;
      orderItemId?: string;
    }
  ) {
    return adminRequest<Refund>({
      method: "POST",
      url: `/orders/${id}/refunds`,
      data: {
        amount: body.amount.trim(),
        mode: body.mode,
        reason: body.reason.trim(),
        orderItemId: body.orderItemId,
      },
    });
  },

  addNote(id: string, body: { note: string }) {
    return adminRequest<OrderDetail>({
      method: "POST",
      url: `/orders/${id}/notes`,
      data: { note: body.note.trim() },
    });
  },
};

/** order.manage */
export const returnsAdminService = {
  list(query: ListReturnsQuery = {}): Promise<PaginatedResult<ReturnRequest>> {
    return adminListRequest<"returns", ReturnRequest>({
      url: "/returns",
      listKey: "returns",
      params: { ...query, q: query.q?.trim() },
    });
  },

  get(id: string) {
    return adminRequest<ReturnRequest>({ method: "GET", url: `/returns/${id}` });
  },

  /** Only while REQUESTED. reason is required to reject. */
  decide(id: string, body: { status: "APPROVED" | "REJECTED"; reason?: string }) {
    return adminRequest<ReturnRequest>({
      method: "POST",
      url: `/returns/${id}/decision`,
      data: { status: body.status, reason: body.reason?.trim() },
    });
  },

  shipment(id: string, step: "book-pickup" | "cancel-pickup" | "pickup" | "receive" | "exchange-dispatch" | "exchange-delivery",
    body?: { partnerCode: string; awbNumber: string }) {
    return adminRequest<ReturnRequest>({
      method: "POST",
      url: `/returns/${id}/${step}`,
      data: body ?? {},
    });
  },

  /** Inspect only after receipt at the warehouse. */
  qualityCheck(id: string, body: { result: "PASSED"; condition: "SELLABLE" | "DAMAGED"; notes?: string } | { result: "FAILED"; notes: string }) {
    return adminRequest<ReturnRequest>({
      method: "POST",
      url: `/returns/${id}/quality-check`,
      data: { ...body, notes: body.notes?.trim() },
    });
  },

  /** Only while REQUESTED, APPROVED or PICKUP_SCHEDULED. */
  cancel(id: string, body: { reason: string }) {
    return adminRequest<ReturnRequest>({
      method: "POST",
      url: `/returns/${id}/cancel`,
      data: { reason: body.reason.trim() },
    });
  },
};

/** Which return actions the backend accepts in each status. */
export const RETURN_ACTIONS = {
  decision: ["REQUESTED"] as ReturnStatus[],
  qualityCheck: ["RECEIVED_BY_SELLER"] as ReturnStatus[],
  cancel: ["REQUESTED", "APPROVED", "PICKUP_SCHEDULED"] as ReturnStatus[],
};

/** refund.approve */
export const refundsAdminService = {
  list(
    query: { status?: RefundStatus; orderId?: string; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<RefundFull>> {
    return adminListRequest<"refunds", RefundFull>({
      url: "/refunds",
      listKey: "refunds",
      params: { ...query },
    });
  },

  get(id: string) {
    return adminRequest<RefundFull>({ method: "GET", url: `/refunds/${id}` });
  },

  /** PENDING → PROCESSING */
  approve(id: string) {
    return adminRequest<RefundFull>({
      method: "POST",
      url: `/refunds/${id}/approve`,
      data: {},
    });
  },

  /** PROCESSING → PROCESSED */
  markProcessed(id: string, body: { gatewayRefundId?: string; note?: string }) {
    return adminRequest<RefundFull>({
      method: "POST",
      url: `/refunds/${id}/mark-processed`,
      data: { gatewayRefundId: body.gatewayRefundId?.trim(), note: body.note?.trim() },
    });
  },

  /** PENDING or PROCESSING → FAILED */
  markFailed(id: string, body: { reason: string }) {
    return adminRequest<RefundFull>({
      method: "POST",
      url: `/refunds/${id}/mark-failed`,
      data: { reason: body.reason.trim() },
    });
  },
};

/** A seller part can be cancelled until it is handed to the courier. */
export const CANCELLABLE_FULFILLMENT_STATUSES = ["CREATED", "ACCEPTED", "PACKED"];
