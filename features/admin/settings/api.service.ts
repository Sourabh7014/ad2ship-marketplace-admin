import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type {
  CommissionPreview,
  CommissionRule,
  CommissionScope,
  PaginatedResult,
  RuleState,
  StatutoryRate,
  StatutoryRateCode,
  TaxPreview,
  TaxRule,
} from "@/types/admin";
import type {
  CacheArea,
  CacheAreaChange,
  CacheReport,
  CacheReportPeriod,
  CacheSettings,
} from "@/types/cache";

/**
 * settings.manage. A rule that has started cannot be edited or deleted: end it and create a
 * new one. Amounts are rupees ("499", "1,299.00"); dates are "YYYY-MM-DD" (Indian).
 */

export interface CommissionRuleInput {
  scope?: CommissionScope;
  /** Exactly one target, matching the scope (none for DEFAULT). */
  categoryId?: string;
  brandId?: string;
  sellerId?: string;
  commissionPercent?: string;
  fixedFee?: string;
  minSellingPrice?: string;
  maxSellingPrice?: string;
  priority?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export interface TaxRuleInput {
  /** 2–8 digits. */
  hsnPrefix: string;
  gstRatePercent: string;
  effectiveFrom: string;
  /** Last day, included. */
  effectiveTo?: string;
  minUnitPrice?: string;
  maxUnitPrice?: string;
  note?: string;
}

export interface RoutingHistory {
  standardDays: number;
  quickDays: number;
}

export const settingsAdminService = {
  getRoutingHistory() {
    return adminRequest<RoutingHistory>({ method: "GET", url: "/settings/routing-history" });
  },
  saveRoutingHistory(data: RoutingHistory) {
    return adminRequest<RoutingHistory>({ method: "PUT", url: "/settings/routing-history", data: { ...data } });
  },

  // ── Commission ────────────────────────────────────────────────────────────
  listCommissionRules(
    query: {
      scope?: CommissionScope;
      sellerId?: string;
      brandId?: string;
      categoryId?: string;
      state?: RuleState;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<CommissionRule>> {
    return adminListRequest<"rules", CommissionRule>({
      url: "/settings/commission-rules",
      listKey: "rules",
      params: { ...query },
    });
  },

  previewCommission(query: {
    sellingPrice: string;
    sellerId?: string;
    brandId?: string;
    categoryId?: string;
    at?: string;
  }) {
    return adminRequest<CommissionPreview>({
      method: "GET",
      url: "/settings/commission-rules/preview",
      params: { ...query },
    });
  },

  createCommissionRule(body: CommissionRuleInput) {
    return adminRequest<CommissionRule>({
      method: "POST",
      url: "/settings/commission-rules",
      data: { ...body },
    });
  },

  /** Upcoming rules only: amounts, prices, priority and dates. */
  updateCommissionRule(
    id: string,
    body: Omit<CommissionRuleInput, "scope" | "categoryId" | "brandId" | "sellerId">
  ) {
    return adminRequest<CommissionRule>({
      method: "PATCH",
      url: `/settings/commission-rules/${id}`,
      data: { ...body },
    });
  },

  /** effectiveTo defaults to now. */
  endCommissionRule(id: string, body: { effectiveTo?: string } = {}) {
    return adminRequest<CommissionRule>({
      method: "POST",
      url: `/settings/commission-rules/${id}/end`,
      data: { effectiveTo: body.effectiveTo },
    });
  },

  deleteCommissionRule(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/settings/commission-rules/${id}`,
    });
  },

  // ── GST ───────────────────────────────────────────────────────────────────
  listTaxRules(
    query: { hsnPrefix?: string; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<TaxRule>> {
    return adminListRequest<"rules", TaxRule>({
      url: "/settings/tax-rules",
      listKey: "rules",
      params: { ...query, hsnPrefix: query.hsnPrefix?.trim() },
    });
  },

  previewTax(query: { hsnCode: string; unitPrice: string; on?: string }) {
    return adminRequest<TaxPreview>({
      method: "GET",
      url: "/settings/tax-rules/preview",
      params: { ...query },
    });
  },

  createTaxRule(body: TaxRuleInput) {
    return adminRequest<TaxRule>({
      method: "POST",
      url: "/settings/tax-rules",
      data: { ...body },
    });
  },

  /** effectiveTo defaults to today. */
  endTaxRule(id: string, body: { effectiveTo?: string } = {}) {
    return adminRequest<TaxRule>({
      method: "POST",
      url: `/settings/tax-rules/${id}/end`,
      data: { effectiveTo: body.effectiveTo },
    });
  },

  deleteTaxRule(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/settings/tax-rules/${id}`,
    });
  },

  // ── TCS / TDS ─────────────────────────────────────────────────────────────
  listStatutoryRates(query: { code?: StatutoryRateCode } = {}) {
    return adminRequest<{ rates: StatutoryRate[] }>({
      method: "GET",
      url: "/settings/statutory-rates",
      params: { ...query },
    });
  },

  /** The previous rate for the code ends the day before this one starts. */
  createStatutoryRate(body: {
    code: StatutoryRateCode;
    ratePercent: string;
    effectiveFrom: string;
    note?: string;
  }) {
    return adminRequest<StatutoryRate>({
      method: "POST",
      url: "/settings/statutory-rates",
      data: { ...body },
    });
  },

  deleteStatutoryRate(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/settings/statutory-rates/${id}`,
    });
  },

  // ── Quick (same-day) delivery ─────────────────────────────────────────────
  getSameDayDelivery() {
    return adminRequest<{ isEnabled: boolean }>({
      method: "GET",
      url: "/settings/same-day-delivery",
    });
  },

  /** Live at once for the seller panel, the website and the app. */
  setSameDayDelivery(isEnabled: boolean) {
    return adminRequest<{ isEnabled: boolean }>({
      method: "PUT",
      url: "/settings/same-day-delivery",
      data: { isEnabled },
    });
  },

  // ── Cache ─────────────────────────────────────────────────────────────────
  getCache() {
    return adminRequest<CacheSettings>({ method: "GET", url: "/settings/cache" });
  },

  /** What is left out stays as it is. Changed areas start empty again. */
  saveCache(body: { isEnabled?: boolean; areas?: CacheAreaChange[] }) {
    return adminRequest<CacheSettings>({
      method: "PUT",
      url: "/settings/cache",
      data: { ...body },
    });
  },

  /** Areas of kind SERVER; without a list all of them. */
  clearCache(areas?: CacheArea[]) {
    return adminRequest<{ removed: number }>({
      method: "POST",
      url: "/settings/cache/clear",
      data: { areas },
    });
  },

  getCacheReport(period: CacheReportPeriod) {
    return adminRequest<CacheReport>({
      method: "GET",
      url: "/settings/cache/report",
      params: { period },
    });
  },
};
