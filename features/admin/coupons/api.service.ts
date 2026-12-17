import { adminListRequest, adminPagedRequest, adminRequest } from "@/lib/admin-api";
import type { PaginatedResult, RuleState } from "@/types/admin";
import type {
  AgreementStatus,
  CheckoutRule,
  CheckoutRulePreview,
  Coupon,
  CouponAgreement,
  CouponAlert,
  CouponBudget,
  CouponDeliveryType,
  CouponDiscountType,
  CouponFunding,
  CouponImpact,
  CouponPaymentMethod,
  CouponRedemption,
  CouponReportRow,
  CouponReportTotals,
  CouponState,
} from "@/types/coupons";

interface PageQuery {
  page?: number;
  limit?: number;
}

/** coupon.read to look, coupon.manage to change. Amounts are rupees. null clears a limit. */
export interface CouponInput {
  buyQuantity?: number;
  rewardQuantity?: number;
  repeatLimit?: number | null;
  productIds?: string[];
  variantIds?: string[];
  listingIds?: string[];
  collectionIds?: string[];
  excludedProductIds?: string[];
  excludedListingIds?: string[];
  code?: string;
  title?: string;
  description?: string | null;
  discountType?: CouponDiscountType;
  discountValue?: number;
  maxDiscount?: number | null;
  minOrderValue?: number | null;
  fundedBy?: CouponFunding;
  /** SHARED only: what sellers pay of the discount on their own items. */
  sellerSharePercent?: number;
  totalBudget?: number | null;
  dailyBudget?: number | null;
  platformBudget?: number | null;
  sellerBudget?: number | null;
  maxDiscountPerCustomer?: number | null;
  restoreLimitPerCustomer?: number | null;
  alertPercents?: number[];
  sellerIds?: string[];
  brandIds?: string[];
  categoryIds?: string[];
  /** With a time zone, e.g. 2026-12-25T00:00:00+05:30. */
  startsAt?: string;
  endsAt?: string | null;
  usageLimit?: number | null;
  usageLimitPerCustomer?: number | null;
  firstOrderOnly?: boolean;
  paymentMethods?: CouponPaymentMethod[];
  deliveryTypes?: CouponDeliveryType[];
  restoreOnCancel?: boolean;
  isListed?: boolean;
}

export interface CouponReportQuery extends PageQuery {
  from?: string;
  to?: string;
  couponId?: string;
  fundedBy?: CouponFunding;
}

export const couponsAdminService = {
  review(id: string, action: "approve" | "reject" | "suspend" | "cancel", version: number, reason: string) {
    return adminRequest<Coupon>({ method: "POST", url: `/coupons/${id}/${action}`, data: { version, reason } });
  },
  list(
    query: { q?: string; state?: CouponState; fundedBy?: CouponFunding; sellerId?: string } & PageQuery = {}
  ): Promise<PaginatedResult<Coupon>> {
    return adminListRequest<"coupons", Coupon>({
      url: "/coupons",
      listKey: "coupons",
      params: { ...query },
    });
  },

  get(id: string) {
    return adminRequest<Coupon>({ method: "GET", url: `/coupons/${id}` });
  },

  create(body: CouponInput) {
    return adminRequest<Coupon>({ method: "POST", url: "/coupons", data: { ...body } });
  },

  update(id: string, body: CouponInput) {
    return adminRequest<Coupon>({
      method: "PATCH",
      url: `/coupons/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  setActive(id: string, isActive: boolean) {
    return adminRequest<Coupon>({
      method: "POST",
      url: `/coupons/${id}/${isActive ? "activate" : "deactivate"}`,
      data: {},
    });
  },

  impact(id: string, query: PageQuery) {
    return adminPagedRequest<CouponImpact>({ url: `/coupons/${id}/impact`, params: { ...query } });
  },

  budget(id: string) {
    return adminRequest<{ coupon: Coupon; budgets: CouponBudget[] }>({
      method: "GET",
      url: `/coupons/${id}/budget`,
    });
  },

  agreements(id: string, query: { status?: AgreementStatus } & PageQuery) {
    return adminListRequest<"agreements", CouponAgreement>({
      url: `/coupons/${id}/agreements`,
      listKey: "agreements",
      params: { ...query },
    });
  },

  invite(id: string, sellerId: string) {
    return adminRequest<CouponAgreement>({
      method: "POST",
      url: `/coupons/${id}/agreements`,
      data: { sellerId },
    });
  },

  redemptions(id: string, query: PageQuery) {
    return adminListRequest<"redemptions", CouponRedemption>({
      url: `/coupons/${id}/redemptions`,
      listKey: "redemptions",
      params: { ...query },
    });
  },

  alerts(query: { seen?: boolean } & PageQuery) {
    return adminListRequest<"alerts", CouponAlert>({
      url: "/coupon-alerts",
      listKey: "alerts",
      params: { ...query },
    });
  },

  markAlertSeen(id: string) {
    return adminRequest<CouponAlert>({ method: "POST", url: `/coupon-alerts/${id}/seen`, data: {} });
  },

  report(query: CouponReportQuery) {
    return adminPagedRequest<{ totals: CouponReportTotals; coupons: CouponReportRow[] }>({
      url: "/coupon-reports",
      params: { ...query },
    });
  },

  reportDays(query: CouponReportQuery) {
    return adminRequest<{ days: CouponReportTotals[] }>({
      method: "GET",
      url: "/coupon-reports/days",
      params: { ...query },
    });
  },

  /** For fetchAdminFileBlob: the download needs the admin token. */
  exportPath(query: CouponReportQuery): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value));
    const search = params.toString();
    return `/admin/coupon-reports/export${search ? `?${search}` : ""}`;
  },
};

/** checkout.read to look, checkout.manage to change. A rule that has started is ended and replaced. */
export interface CheckoutRuleInput {
  name?: string;
  standardDeliveryFee?: number | null;
  sameDayDeliveryFee?: number | null;
  feeGstPercent?: number;
  pricesIncludeGst?: boolean;
  sellerDiscountReducesTax?: boolean;
  platformDiscountReducesTax?: boolean;
  brandDiscountReducesTax?: boolean | null;
  bankDiscountReducesTax?: boolean | null;
  allowNonGstSellers?: boolean;
  limitsAfterCoupon?: boolean;
  codEnabled?: boolean;
  codFee?: number;
  codMinOrderValue?: number | null;
  codMaxOrderValue?: number | null;
  prepaidEnabled?: boolean;
  reservationMinutes?: number;
  refundFeesOnPartialCancel?: boolean;
  autoApplyCoupons?: boolean;
  note?: string | null;
  effectiveFrom?: string;
  effectiveTo?: string | null;
}

export const checkoutRulesService = {
  list(query: { state?: RuleState } & PageQuery = {}) {
    return adminListRequest<"rules", CheckoutRule>({
      url: "/settings/checkout-rules",
      listKey: "rules",
      params: { ...query },
    });
  },

  create(body: CheckoutRuleInput) {
    return adminRequest<CheckoutRule>({
      method: "POST",
      url: "/settings/checkout-rules",
      data: { ...body },
    });
  },

  update(id: string, body: CheckoutRuleInput) {
    return adminRequest<CheckoutRule>({
      method: "PATCH",
      url: `/settings/checkout-rules/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  end(id: string, effectiveTo?: string) {
    return adminRequest<CheckoutRule>({
      method: "POST",
      url: `/settings/checkout-rules/${id}/end`,
      data: { effectiveTo },
    });
  },

  preview(body: {
    ruleId?: string;
    standardItemsTotal?: number;
    sameDayItemsTotal?: number;
    gstPercent: number;
    couponDiscount?: number;
    paymentMethod: CouponPaymentMethod;
  }) {
    return adminRequest<CheckoutRulePreview>({
      method: "POST",
      url: "/settings/checkout-rules/preview",
      data: { ...body },
    });
  },
};
