import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  AdminWarehouse,
  DeliveryType,
  PaginatedResult,
  SameDayDecision,
  SameDayStatus,
  ServiceArea,
  ServiceAreaSummary,
  Warehouse,
} from "@/types/admin";

export interface ListWarehousesQuery {
  sameDayStatus?: SameDayStatus;
  page?: number;
  limit?: number;
}

export const warehouseAdminService = {
  // 1. GET /admin/warehouses
  listWarehouses(
    query: ListWarehousesQuery = {}
  ): Promise<PaginatedResult<AdminWarehouse>> {
    return adminListRequest<"warehouses", AdminWarehouse>({
      url: "/warehouses",
      listKey: "warehouses",
      params: {
        sameDayStatus: query.sameDayStatus,
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 2. POST /admin/warehouses/:id/approve — PENDING_VERIFICATION → ACTIVE (seller.kyc.approve)
  approveWarehouse(warehouseId: string) {
    return adminRequest<Warehouse>({
      method: "POST",
      url: `/warehouses/${warehouseId}/approve`,
    });
  },

  // 3. POST /admin/warehouses/:id/same-day-decision
  decideSameDay(
    warehouseId: string,
    body: {
      decision: SameDayDecision;
      dailyCapacity?: number;
      handlingMinutes?: number;
      reason?: string;
    }
  ) {
    return adminRequest<Warehouse>({
      method: "POST",
      url: `/warehouses/${warehouseId}/same-day-decision`,
      data: {
        decision: body.decision,
        dailyCapacity: body.dailyCapacity,
        handlingMinutes: body.handlingMinutes,
        reason: body.reason?.trim(),
      },
    });
  },

  // 4. GET /admin/warehouses/:id/service-areas (plain array, not paginated)
  getServiceAreas(warehouseId: string) {
    return adminRequest<ServiceArea[]>({
      method: "GET",
      url: `/warehouses/${warehouseId}/service-areas`,
    });
  },

  setQuickAreaStatus(warehouseId: string, areaId: string, isActive: boolean) {
    return adminRequest<ServiceArea>({
      method: "PATCH",
      url: `/warehouses/${warehouseId}/service-areas/${areaId}/quick-drop`,
      data: { isActive },
    });
  },

  // 5. PUT /admin/warehouses/:id/service-areas
  putServiceAreas(
    warehouseId: string,
    body: {
      deliveryType: DeliveryType;
      /** STANDARD only; same-day runs on the warehouse's hours. */
      tatHours?: number;
      partnerCode?: string;
      codAllowed?: boolean;
      fulfillmentCost?: number;
      pincodes: string[];
    }
  ) {
    const uniquePincodes = Array.from(
      new Set(body.pincodes.map((p) => p.trim()).filter(Boolean))
    );

    return adminRequest<ServiceAreaSummary>({
      method: "PUT",
      url: `/warehouses/${warehouseId}/service-areas`,
      data: {
        deliveryType: body.deliveryType,
        tatHours: body.tatHours,
        partnerCode: body.partnerCode?.trim(),
        codAllowed: body.codAllowed ?? true,
        fulfillmentCost: body.fulfillmentCost,
        pincodes: uniquePincodes,
      },
    });
  },
};
