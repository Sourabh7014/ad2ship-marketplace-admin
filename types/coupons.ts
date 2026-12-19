import type { Id, IsoDate, RuleState } from "@/types/admin";

export type CouponDiscountType = "FIXED" | "PERCENT" | "FREE_SHIPPING" | "BUY_X_GET_Y";
export type CouponFunding = "PLATFORM" | "SELLER" | "SHARED";
export type FunderType = "PLATFORM" | "SELLER" | "BRAND" | "BANK";
export type CouponState = "ACTIVE" | "INACTIVE" | "UPCOMING" | "EXPIRED";
export type AgreementStatus = "INVITED" | "ACCEPTED" | "DECLINED" | "ENDED";
export type CouponPaymentMethod = "PREPAID" | "COD";
export type CouponDeliveryType = "STANDARD" | "SAME_DAY";

export interface NamedRef {
  id: Id;
  name: string;
}

export interface Coupon {
  ownerSellerId: string | null;
  review: "DRAFT" | "PENDING_REVIEW" | "REJECTED" | "APPROVED" | "ARCHIVED" | "CANCELLED" | null;
  reviewReason: string | null;
  suspended: boolean;
  buyQuantity: number | null;
  rewardQuantity: number | null;
  repeatLimit: number | null;
  productIds: string[];
  variantIds: string[];
  listingIds: string[];
  collectionIds: string[];
  excludedProductIds: string[];
  excludedListingIds: string[];
  id: Id;
  code: string;
  title: string;
  description: string | null;
  discountType: CouponDiscountType;
  /** Rupees for FIXED; percent of the items (PERCENT) or of the delivery fee (FREE_SHIPPING). */
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number | null;
  fundedBy: CouponFunding;
  funders: { type: FunderType; sharePercent: number; budget: number | null }[];
  version: number;
  totalBudget: number | null;
  dailyBudget: number | null;
  maxDiscountPerCustomer: number | null;
  restoreLimitPerCustomer: number | null;
  alertPercents: number[];
  sellers: NamedRef[];
  brands: NamedRef[];
  categories: NamedRef[];
  startsAt: IsoDate;
  /** Excluded; null = no end. */
  endsAt: IsoDate | null;
  usageLimit: number | null;
  usageLimitPerCustomer: number | null;
  usedCount: number;
  firstOrderOnly: boolean;
  paymentMethods: CouponPaymentMethod[];
  deliveryTypes: CouponDeliveryType[];
  restoreOnCancel: boolean;
  isListed: boolean;
  isActive: boolean;
  state: CouponState;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** net = confirmed − reversed; remaining = limit − reserved − net. null limit = only counted. */
export interface CouponSpending {
  limit: number | null;
  reserved: number;
  confirmed: number;
  reversed: number;
  net: number;
  remaining: number | null;
  usedPercent: number | null;
}

export interface CouponBudget extends CouponSpending {
  id: Id;
  kind: "TOTAL" | "DAILY" | "FUNDER" | "SELLER";
  label: string;
  seller: NamedRef | null;
  alerts: { id: Id; percent: number; seenAt: IsoDate | null; createdAt: IsoDate }[];
}

export interface CouponAgreement {
  id: Id;
  status: AgreementStatus;
  seller: NamedRef;
  couponVersion: number;
  sharePercent: number;
  maxCommitment: number | null;
  spending: CouponSpending | null;
  respondedAt: IsoDate | null;
  endedAt: IsoDate | null;
  reason: string | null;
  createdAt: IsoDate;
}

/** One unit sold with the coupon: an estimate, never a settlement amount. */
export interface UnitEconomics {
  listingId: Id;
  sellerId: Id;
  sellerName: string;
  sku: string;
  title: string;
  size: string;
  sellingPrice: number;
  customerDiscount: number;
  customerPays: number;
  sellerContribution: number;
  platformContribution: number;
  otherContribution: number;
  estimatedCommission: number | null;
  estimatedReceivable: number | null;
}

export interface CouponImpact {
  isEstimate: boolean;
  notIncluded: string[];
  minOrderValue: number | null;
  agreedSellers: number;
  maxSellerCommitment: number;
  items: UnitEconomics[];
}

export interface CouponRedemption {
  id: Id;
  couponVersion: number;
  discountAmount: number;
  reversedAmount: number;
  status: "RESERVED" | "REDEEMED" | "RELEASED";
  user: { id: Id; name: string | null };
  order: {
    id: Id;
    orderNumber: string;
    status: string;
    statusLabel: string;
    paymentMethod: CouponPaymentMethod;
    grandTotal: number;
  };
  createdAt: IsoDate;
  releasedAt: IsoDate | null;
}

export interface CouponAlert {
  id: Id;
  percent: number;
  usedAmount: number;
  limitAmount: number;
  budgetLabel: string;
  coupon: { id: Id; code: string; title: string };
  seenAt: IsoDate | null;
  createdAt: IsoDate;
}

/** Recorded amounts of confirmed orders. netDiscount = grossDiscount − reversed. */
export interface CouponReportTotals {
  day?: string;
  uses: number;
  orders: number;
  customers: number;
  eligibleSales: number;
  grossDiscount: number;
  shippingDiscount: number;
  sellerFunded: number;
  platformFunded: number;
  otherFunded: number;
  reversed: number;
  reversedSellerFunded: number;
  reversedPlatformFunded: number;
  netDiscount: number;
  isBalanced: boolean;
}

export interface CouponReportRow extends CouponReportTotals {
  couponId: Id;
  code: string;
  title: string;
  fundedBy: CouponFunding;
  isActive: boolean;
  totalBudget: number | null;
  remainingBudget: number | null;
}

// ── Checkout rules ──────────────────────────────────────────────────────────

export interface CheckoutRule {
  id: Id;
  name: string;
  /** null = this delivery type cannot be ordered. */
  standardDeliveryFee: number | null;
  sameDayDeliveryFee: number | null;
  feeGstPercent: number;
  pricesIncludeGst: boolean;
  sellerDiscountReducesTax: boolean;
  platformDiscountReducesTax: boolean;
  brandDiscountReducesTax: boolean | null;
  bankDiscountReducesTax: boolean | null;
  allowNonGstSellers: boolean;
  limitsAfterCoupon: boolean;
  codEnabled: boolean;
  codFee: number;
  codMinOrderValue: number | null;
  codMaxOrderValue: number | null;
  prepaidEnabled: boolean;
  reservationMinutes: number;
  refundFeesOnPartialCancel: boolean;
  autoApplyCoupons: boolean;
  note: string | null;
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  state: RuleState;
  createdAt: IsoDate;
}

export interface CheckoutRulePreview {
  rule: CheckoutRule;
  charges: {
    deliveryType: CouponDeliveryType;
    orderValue: number;
    fee: number;
    isFree: boolean;
    freeDeliveryAbove: number | null;
    minOrderValue: number | null;
    isBelowMinimum: boolean;
  }[];
  itemsTotal: number;
  couponDiscount: number;
  shippingFee: number;
  codFee: number;
  taxableValue: number;
  taxTotal: number;
  grandTotal: number;
  codProblem: string | null;
}
