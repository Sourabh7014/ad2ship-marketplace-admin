export type Id = string; // UUID
export type IsoDate = string; // "2026-12-11T10:00:00.000Z"

export type OnboardingStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "NEEDS_CORRECTION"
  | "APPROVED"
  | "REJECTED";

export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type SameDayStatus =
  | "NOT_REQUESTED"
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";
export type DeliveryType = "STANDARD" | "SAME_DAY";
export type CatalogStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
/**
 * Statuses from the removed product QC flow. Older products can still carry
 * them; the backend treats them as DRAFT, and so does the admin panel.
 */
export type LegacyCatalogStatus = "QC_PENDING" | "QC_REJECTED";

export type AccountStatus = "ACTIVE" | "SUSPENDED" | "BLOCKED";
export type WarehouseStatus = "PENDING_VERIFICATION" | "ACTIVE" | "INACTIVE";
export type SameDayDecision = "APPROVE" | "REJECT" | "SUSPEND";

export interface Ref {
  id: Id;
  name: string;
}

export interface SellerRef {
  id: Id;
  displayName: string;
  legalName: string;
}

export interface SellerStatus {
  sellerId: Id;
  onboardingStatus: OnboardingStatus;
  onboardingStatusLabel: string;
  onboardingStatusCode: number; // DRAFT 1, SUBMITTED 2, UNDER_REVIEW 3, NEEDS_CORRECTION 4, APPROVED 5, REJECTED 6
}

export interface SellerListItem {
  id: Id;
  legalName: string;
  displayName: string;
  email: string;
  phone: string;
  businessType: string | null;
  businessTypeLabel: string | null;
  pan: string | null;
  accountStatus: AccountStatus;
  accountStatusLabel?: string;
  riskLevel: string;
  submittedAt: IsoDate | null;
  createdAt: IsoDate;
  onboardingStatus: OnboardingStatus;
  onboardingStatusLabel: string;
  onboardingStatusCode: number;
}

export interface Document {
  id: Id;
  documentType: string;
  documentTypeLabel: string;
  documentNumber: string | null;
  fileKey: string;
  fileMime: string | null;
  fileSizeBytes: number | null;
  gstRegistrationId: Id | null;
  brandId: Id | null;
  version: number;
  isCurrent: boolean;
  verificationStatus: VerificationStatus;
  verificationStatusLabel: string;
  rejectionReason: string | null;
  expiryDate: IsoDate | null;
  reviewedAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface BankAccount {
  id: Id;
  beneficiaryName: string;
  bankName: string;
  accountNumberMasked: string;
  accountType: string;
  accountTypeLabel: string;
  ifscCode: string;
  verificationStatus: VerificationStatus;
  verificationStatusLabel: string;
  rejectionReason: string | null;
  isPrimary: boolean;
  payoutsEnabledFrom: IsoDate | null;
  nameAtBank: string | null;
  nameMatchScore: number | null;
  verifiedAt: IsoDate | null;
  supersededAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface RevealedBankAccount {
  bankAccountId: Id;
  accountNumber: string;
  ifscCode: string;
  beneficiaryName: string;
}

export interface GstRegistration {
  id: Id;
  type: string;
  typeLabel: string;
  gstin: string | null;
  enrolmentId: string | null;
  stateCode: string;
  stateName: string | null;
  legalNameAsPerGst: string | null;
  tradeName: string | null;
  verificationStatus: VerificationStatus;
  verificationStatusLabel: string;
  rejectionReason: string | null;
  verifiedAt: IsoDate | null;
}

export interface SellerCategory {
  id: Id;
  categoryId: Id;
  name: string;
  slug: string;
  level: string;
  approvalStatus: ApprovalStatus;
  approvalStatusLabel: string;
  decisionReason: string | null;
}

export interface Warehouse {
  id: Id;
  code: string;
  warehouseName: string;
  type: string;
  typeLabel: string;
  status: WarehouseStatus;
  statusLabel: string;
  contactPerson: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  stateCode: string | null;
  pincode: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  isPickupEnabled: boolean;
  isReturnEnabled: boolean;
  openTime: string; // "HH:MM"
  closeTime: string; // "HH:MM"
  weeklyOffDays: number[];
  handlingDays: number;
  gstRegistrationId: Id | null;
  sameDay: {
    status: SameDayStatus;
    statusLabel: string;
    handlingMinutes: number;
    dailyCapacity: number | null;
    decisionReason: string | null;
  };
}

export interface AdminWarehouse extends Warehouse {
  seller: {
    id: Id;
    displayName: string;
    onboardingStatus: OnboardingStatus;
    onboardingStatusLabel: string;
  } | null;
}

export interface ServiceArea {
  id: Id;
  pincode: string;
  deliveryType: DeliveryType;
  deliveryTypeLabel: string;
  /** null for SAME_DAY, which runs on the warehouse's opening and closing time. */
  tatHours: number | null;
  partnerCode: string | null;
  codAllowed: boolean;
  /** Rupees per shipment; null = not known. Chooses between warehouses that deliver equally fast. */
  fulfillmentCost?: number | null;
  isActive: boolean;
}

export interface ServiceAreaSummary {
  warehouseId: Id;
  deliveryType: DeliveryType;
  pincodes: number;
}

export interface SellerDetail {
  seller: SellerListItem & {
    slug: string;
    gstType: string | null;
    gstTypeLabel: string | null;
    approvedAt: IsoDate | null;
    decidedAt: IsoDate | null;
    decisionReason: string | null;
    registeredAddress: {
      addressLine1: string;
      addressLine2: string | null;
      city: string;
      state: string;
      pincode: string;
    } | null;
  };
  owner: {
    id: Id;
    name: string;
    email: string;
    phone: string | null;
  } | null;
  checklist: {
    profile: boolean;
    gst: boolean;
    documents: boolean;
    bankAccount: boolean;
    warehouse: boolean;
    categories: boolean;
    agreement: boolean;
    readyToSubmit: boolean;
  };
  steps: { key: string; label: string; done: boolean }[];
  missingDocuments: {
    documentType: string;
    label: string;
    stateCode: string | null;
    gstRegistrationId: Id | null;
    reason: "MISSING" | "REJECTED";
    rejectionReason: string | null;
    message: string;
  }[];
  approvalBlockers: string[];
  gstRegistrations: GstRegistration[];
  documents: { current: Document[]; history: Document[] };
  bankAccounts: (BankAccount & { sameAccountUsedBySellerIds: Id[] })[];
  warehouses: Warehouse[];
  categories: SellerCategory[];
  agreements: {
    id: Id;
    agreementVersion: string;
    acceptedAt: IsoDate;
    acceptedById: Id;
  }[];
  events: {
    id: Id;
    eventType: string;
    eventLabel: string;
    fromStatus: OnboardingStatus | null;
    toStatus: OnboardingStatus | null;
    actorId: Id | null;
    reason: string | null;
    metadata: unknown;
    createdAt: IsoDate;
  }[];
}

export interface AdminProductListItem {
  id: Id;
  title: string;
  brand: Ref;
  category: Ref;
  seller: SellerRef | null;
  gender: string;
  genderLabel: string;
  baseColour: string;
  /** Display it through getCatalogStatusBadge(): legacy QC statuses show as Draft. */
  catalogStatus: CatalogStatus | LegacyCatalogStatus;
  catalogStatusLabel: string;
  mainImageUrl: string | null;
  imageCount: number;
  sizeCount: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** The product owner's listing on a size, in a grouped product list. */
export interface AdminGroupListing {
  id: Id;
  sellerSku: string;
  mrp: Money;
  sellingPrice: Money;
  listingStatus: ListingStatus;
  listingStatusLabel: string;
  blockedReason: string | null;
}

export interface AdminGroupSize {
  id: Id;
  size: string;
  variantCode: string;
  isActive: boolean;
  /** null: the product's seller has not priced this size. */
  ownerListing: AdminGroupListing | null;
  /** Listings other sellers have on this size. */
  otherSellerListings: number;
}

/** One colour (a product) inside a group. */
export interface AdminGroupProduct {
  id: Id;
  title: string;
  baseColour: string;
  styleGroupCode: string | null;
  brandStyleCode: string | null;
  catalogStatus: CatalogStatus | LegacyCatalogStatus;
  catalogStatusLabel: string;
  mainImageUrl: string | null;
  imageCount: number;
  updatedAt: IsoDate;
  sizes: AdminGroupSize[];
}

/**
 * A row of GET /admin/catalog/products/groups: one design of one seller. The backend groups
 * colours by style group code within the same seller, brand and product type — never across
 * sellers and never by title. Read-only: sellers publish their own products.
 */
export interface AdminProductGroup {
  key: string;
  styleGroupCode: string | null;
  seller: SellerRef | null;
  title: string;
  brand: Ref;
  category: Ref;
  gender: string;
  genderLabel: string;
  mainImageUrl: string | null;
  productCount: number;
  liveProductCount: number;
  draftProductCount: number;
  sizeCount: number;
  ownerListingCount: number;
  /** Listings of every seller on these sizes. */
  listingCount: number;
  liveListingCount: number;
  updatedAt: IsoDate;
  products: AdminGroupProduct[];
}

/** Counts for every group the filters match, each counted on its own. */
export interface ProductGroupTotals {
  groups: number;
  products: number;
  liveProducts: number;
  variants: number;
  listings: number;
  liveListings: number;
  sellers: number;
}

export interface AdminProductGroupsPage {
  groups: AdminProductGroup[];
  totals: ProductGroupTotals;
}

export interface AdminProductDetail extends AdminProductListItem {
  description: string | null;
  styleGroupCode: string | null;
  brandStyleCode: string | null;
  hsnCode: string;
  countryOfOrigin: string;
  manufacturerDetails: string;
  packerDetails: string | null;
  importerDetails: string | null;
  attributes: Record<string, unknown>;
  attributeDefinitions: {
    id: Id;
    code: string;
    label: string;
    inputType: string;
    inputTypeLabel: string;
    allowedValues: string[];
    isMandatory: boolean;
    isFilterable: boolean;
    sortOrder: number;
    categoryId: Id;
  }[];
  /** Missing or invalid details the backend reports, if any. Informational only. */
  blockers?: string[];
  sizeChart: {
    id: Id;
    categoryId: Id;
    categoryName: string | null;
    brandId: Id | null;
    brandName: string | null;
    name: string;
    unit: string;
    unitLabel: string;
    measurements: unknown;
    isPlatformChart: boolean;
    createdAt: IsoDate;
    updatedAt: IsoDate;
  } | null;
  isReturnable: boolean | null;
  isExchangeable: boolean | null;
  returnWindowDays: number | null;
  packageWeightGrams: number | null;
  packageLengthCm: number | null;
  packageBreadthCm: number | null;
  packageHeightCm: number | null;
  media: {
    id: Id;
    mediaType: string;
    altText: string | null;
    sortOrder: number;
    url: string;
  }[];
  variants: {
    id: Id;
    catalogProductId: Id;
    variantCode: string;
    size: string;
    sizeSortOrder: number;
    barcode: string | null;
    isActive: boolean;
    createdAt: IsoDate;
  }[];
}

export interface BrandAccess {
  id: Id;
  seller: SellerRef;
  brand: Ref;
  approvalStatus: ApprovalStatus;
  approvalStatusLabel: string;
  validUntil: IsoDate | null;
  decisionReason: string | null;
  decidedById: Id | null;
  decidedAt: IsoDate | null;
  createdAt: IsoDate;
  proofDocuments: (Document & { fileUrl: string })[];
}

export interface BrandRequest {
  id: Id;
  proposedBrandName: string;
  evidenceKey: string | null;
  evidenceUrl: string | null;
  requestStatus: ApprovalStatus;
  requestStatusLabel: string;
  createdBrandId: Id | null;
  decisionReason: string | null;
  decidedAt: IsoDate | null;
  createdAt: IsoDate;
  seller: SellerRef;
}

export interface CategoryRequest {
  id: Id;
  proposedName: string;
  parentCategoryId: Id | null;
  parentCategoryName: string | null;
  rationale: string | null;
  requestStatus: ApprovalStatus;
  requestStatusLabel: string;
  decisionReason: string | null;
  decidedAt: IsoDate | null;
  createdAt: IsoDate;
  seller: SellerRef;
}

export interface PaginationMeta {
  total_pages: number;
  total_items: number;
  current_page: number;
  per_page: number;
}

export interface PaginationLink {
  next: boolean;
  prev: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
  link: PaginationLink;
  message: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export type AdminErrorCode =
  | "AUTH_REQUIRED"
  | "FORBIDDEN"
  | "INVALID_ID"
  | "VALIDATION_FAILED"
  | "INVALID_REQUEST_BODY"
  | "REASON_REQUIRED"
  | "STATUS_CHANGED"
  | "INTERNAL_ERROR"
  | "SELLER_NOT_FOUND"
  | "SELLER_STATUS_NOT_ALLOWED"
  | "REVIEW_NOT_STARTED"
  | "APPROVAL_BLOCKED"
  | "DOCUMENT_NOT_FOUND"
  | "DOCUMENT_NOT_LATEST"
  | "BANK_ACCOUNT_NOT_FOUND"
  | "BANK_ACCOUNT_REPLACED"
  | "BANK_ACCOUNT_ALREADY_REVIEWED"
  | "GST_REGISTRATION_NOT_FOUND"
  | "CATEGORY_REQUEST_NOT_FOUND"
  | "WAREHOUSE_NOT_FOUND"
  | "SAME_DAY_NOTHING_TO_APPROVE"
  | "WAREHOUSE_NOT_VERIFIED"
  | "WAREHOUSE_NOT_PENDING"
  | "WAREHOUSE_SELLER_NOT_ACTIVE"
  | "SAME_DAY_SELLER_NOT_ACTIVE"
  | "SAME_DAY_NO_LOCATION"
  | "SAME_DAY_CAPACITY_REQUIRED"
  | "SAME_DAY_REJECT_NOT_PENDING"
  | "SAME_DAY_PAUSE_NOT_ACTIVE"
  | "SAME_DAY_NOT_ACTIVE_FOR_AREAS"
  | "PRODUCT_NOT_FOUND"
  | "SESSION_INVALID"
  | "SESSION_EXPIRED"
  | "PRODUCT_NOT_OWNER"
  | "PRODUCT_SELLER_NOT_APPROVED"
  | "PRODUCT_NOT_EDITABLE"
  | "PRODUCT_HAS_SIZES"
  | "PRODUCT_HAS_RESERVED_STOCK"
  | "STYLE_GROUP_TAKEN"
  | "ATTRIBUTES_INVALID"
  | "CATEGORY_NOT_FOUND"
  | "DEPARTMENT_NOT_FOUND"
  | "CATEGORY_IN_USE"
  | "BRAND_ACCESS_NOT_FOUND"
  | "BRAND_REQUEST_NOT_FOUND"
  | "BRAND_NOT_FOUND"
  | "BRAND_NAME_TAKEN"
  | "REQUEST_ALREADY_DECIDED"
  | (string & {});

export interface AdminErrorPayload {
  status: false;
  statusCode: number;
  code: AdminErrorCode;
  message: string;
  errors?: FieldError[];
  details?: {
    blockers?: string[];
    brandId?: string;
    [key: string]: unknown;
  };
  data: null;
  timestamp?: string;
  requestId?: string;
}

// ════════════════════════════════════════════════════════════════════════════
// Admin operations (seller account, taxonomy, brands, orders, refunds, payouts,
// settings, customers, team). Enum values mirror the backend Prisma enums.
// ════════════════════════════════════════════════════════════════════════════

/** DB amounts arrive as numbers (1048); computed totals as strings ("1048.00"). */
export type Money = number | string;

export interface CustomerRef {
  id: Id;
  name: string | null;
  phone: string | null;
  email: string | null;
}

export interface AuditLog {
  id: Id;
  action: string;
  entityType: string;
  entityId: Id;
  reason: string | null;
  changes: unknown;
  admin: { id: Id; name: string; email: string } | null;
  createdAt: IsoDate;
}

// ── Seller account ──────────────────────────────────────────────────────────

export interface SellerAccount {
  id: Id;
  legalName: string;
  displayName: string;
  email: string;
  phone: string;
  pan: string | null;
  businessType: string | null;
  businessTypeLabel: string | null;
  onboardingStatus: OnboardingStatus;
  onboardingStatusLabel: string;
  onboardingStatusCode: number;
  accountStatus: AccountStatus;
  accountStatusLabel: string;
  riskLevel: string;
  submittedAt: IsoDate | null;
  createdAt: IsoDate;
}

export type ListingStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "BLOCKED" | "ARCHIVED";

export interface ListingStock {
  inventoryBalanceId: Id;
  warehouseId: Id;
  warehouseName: string;
  warehouseCode: string;
  onHand: number;
  reserved: number;
  damaged: number;
  safetyStock: number;
  available: number;
}

export interface SellerListing {
  id: Id;
  productVariantId: Id;
  sellerSku: string;
  mrp: Money;
  sellingPrice: Money;
  discountPercent: number | null;
  listingStatus: ListingStatus;
  listingStatusLabel: string;
  blockedReason: string | null;
  product: {
    id: Id;
    title: string;
    baseColour: string | null;
    brandId: Id;
    brandName: string;
    catalogStatus: CatalogStatus | LegacyCatalogStatus;
    catalogStatusLabel: string;
    mainImageUrl: string | null;
  };
  variant: {
    id: Id;
    size: string;
    variantCode: string;
    barcode: string | null;
    isActive: boolean;
  };
  onHand: number;
  available: number;
  stock: ListingStock[];
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** A product with the seller's listings of it, one per size. */
export interface ListedProduct {
  id: Id;
  listings: SellerListing[];
}

export interface ListingsByProduct {
  products: ListedProduct[];
  /** Listings (sizes) matching the filters; `meta.total_items` counts products. */
  listingCount: number;
}

export interface InventoryBalance {
  id: Id;
  sellerListingId: Id;
  warehouseId: Id;
  warehouse: { id: Id; name: string; code: string };
  listing: {
    id: Id;
    sellerSku: string;
    listingStatus: ListingStatus;
    listingStatusLabel: string;
    productId: Id;
    productTitle: string;
    baseColour: string | null;
    size: string;
    variantCode: string;
  };
  onHand: number;
  reserved: number;
  damaged: number;
  safetyStock: number;
  available: number;
  updatedAt: IsoDate;
}

export interface InventoryMovement {
  id: Id;
  inventoryBalanceId: Id;
  movementType: string;
  movementTypeLabel: string;
  onHandDelta: number;
  reservedDelta: number;
  damagedDelta: number;
  orderItemId: Id | null;
  returnRequestId: Id | null;
  actorId: Id | null;
  note: string | null;
  createdAt: IsoDate;
}

// ── Taxonomy ────────────────────────────────────────────────────────────────

export type CategoryLevel = "MASTER" | "SUB" | "ARTICLE_TYPE";

export interface Category {
  id: Id;
  parentId: Id | null;
  name: string;
  slug: string;
  path: string;
  level: CategoryLevel;
  levelLabel: string;
  levelNumber: 1 | 2 | 3;
  sortOrder: number;
  isActive: boolean;
  defaultHsnCode: string | null;
  isReturnable: boolean;
  isExchangeable: boolean;
  returnWindowDays: number | null;
  productCount: number;
  childCount: number;
  sellerCategoryCount: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CategoryNode extends Category {
  children: CategoryNode[];
}

export type AttributeInputType =
  | "TEXT"
  | "NUMBER"
  | "SELECT"
  | "MULTI_SELECT"
  | "BOOLEAN";

export interface CategoryAttribute {
  id: Id;
  code: string;
  label: string;
  inputType: AttributeInputType;
  inputTypeLabel: string;
  allowedValues: string[];
  isMandatory: boolean;
  isFilterable: boolean;
  sortOrder: number;
  categoryId: Id;
}

export interface SizeGroupSize {
  id: Id;
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SizeGroup {
  id: Id;
  code: string;
  name: string;
  description: string | null;
  sizeChartConfig: unknown;
  sortOrder: number;
  isActive: boolean;
  categoryCount: number;
  sizes: SizeGroupSize[];
}

export type Gender = "MEN" | "WOMEN" | "BOYS" | "GIRLS" | "UNISEX";

export interface CategorySizeGroup {
  id: Id;
  gender: Gender | null;
  genderLabel: string | null;
  isDefault: boolean;
  sortOrder: number;
  sizeChartConfig: unknown;
  sizeGroup: SizeGroup;
}

export interface CategoryDetail extends Category {
  ancestors: {
    id: Id;
    name: string;
    slug: string;
    level: CategoryLevel;
    levelLabel: string;
  }[];
  children: Category[];
  attributes: CategoryAttribute[];
  inheritedAttributes: CategoryAttribute[];
  sizeGroups: CategorySizeGroup[];
}

// ── Brands ──────────────────────────────────────────────────────────────────

export type BrandType = "MARKETPLACE" | "PRIVATE_LABEL";
export type BrandStatus = "ACTIVE" | "INACTIVE";

export interface Brand {
  id: Id;
  name: string;
  slug: string;
  description: string | null;
  status: BrandStatus;
  isActive: boolean;
  type: BrandType;
  ownerSeller: SellerRef | null;
  verificationStatus: string | null;
  productCount: number;
  approvedSellerCount: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface BrandSellerAccess {
  id: Id;
  seller: SellerRef;
  approvalStatus: ApprovalStatus;
  approvalStatusLabel: string;
  validUntil: IsoDate | null;
  decisionReason: string | null;
  decidedAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface BrandDetail extends Brand {
  sellerBrands: BrandSellerAccess[];
}

// ── Orders, returns, refunds ────────────────────────────────────────────────

export type OrderStatus = "PENDING_PAYMENT" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
export type PaymentMethod = "PREPAID" | "COD";
export type PaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED"
  | "COD_PENDING"
  | "COD_COLLECTED";
export type RefundMode = "SOURCE" | "STORE_CREDIT" | "BANK_TRANSFER";
export type RefundStatus = "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED";
export type ReturnType = "RETURN" | "EXCHANGE";
export type ReturnStatus =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "PICKUP_SCHEDULED"
  | "PICKED_UP"
  | "QC_PASSED"
  | "QC_FAILED"
  | "RECEIVED_BY_SELLER"
  | "REFUND_INITIATED"
  | "EXCHANGE_DISPATCHED"
  | "COMPLETED"
  | "CANCELLED";

export interface Order {
  id: Id;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  paymentMethod: PaymentMethod;
  paymentMethodLabel: string;
  paymentStatus: PaymentStatus;
  paymentStatusLabel: string;
  grandTotal: Money;
  itemCount: number;
  user: CustomerRef;
  fulfillments: {
    id: Id;
    fulfillmentNumber: string;
    status: string;
    statusLabel: string;
    deliveryType: DeliveryType;
    sellerName: string | null;
  }[];
  placedAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface Shipment {
  returnRiderName?: string | null;
  id: Id;
  direction: "FORWARD" | "RETURN";
  partnerCode: string | null;
  ad2shipReference: string | null;
  awbNumber: string | null;
  trackingUrl: string | null;
  status: string;
  statusLabel: string;
  weightGrams: number | null;
  codAmount: Money | null;
  shippingCost: Money | null;
  pickedUpAt: IsoDate | null;
  deliveredAt: IsoDate | null;
  createdAt: IsoDate;
  events: {
    id: Id;
    status: string;
    statusLabel: string;
    rawStatus: string | null;
    location: string | null;
    occurredAt: IsoDate;
  }[];
}

export interface Refund {
  id: Id;
  orderId: Id;
  orderItemId: Id | null;
  returnRequestId: Id | null;
  amount: Money;
  mode: RefundMode;
  modeLabel: string;
  status: RefundStatus;
  statusLabel: string;
  gatewayRefundId: string | null;
  reason: string | null;
  failureReason: string | null;
  processedAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface OrderItem {
  id: Id;
  fulfillmentOrderId: Id;
  seller: SellerRef;
  sellerListingId: Id;
  productVariantId: Id;
  productTitle: string;
  brandName: string | null;
  size: string | null;
  colour: string | null;
  sellerSku: string | null;
  hsnCode: string | null;
  quantity: number;
  mrp: Money;
  unitSellingPrice: Money;
  discountAmount: Money;
  taxableValue: Money;
  gstRatePercent: number | string | null;
  cgstAmount: Money;
  sgstAmount: Money;
  igstAmount: Money;
  lineTotal: Money;
  status: string;
  statusLabel: string;
}

export interface FulfillmentOrder {
  id: Id;
  fulfillmentNumber: string;
  seller: SellerRef;
  warehouse: {
    id: Id;
    name: string;
    code: string;
    city: string;
    state: string;
    pincode: string;
  } | null;
  deliveryType: DeliveryType;
  deliveryTypeLabel: string;
  status: string;
  statusLabel: string;
  promisedBy: IsoDate | null;
  acceptBy: IsoDate | null;
  packBy: IsoDate | null;
  acceptedAt: IsoDate | null;
  packedAt: IsoDate | null;
  handedOverAt: IsoDate | null;
  deliveredAt: IsoDate | null;
  cancelledAt: IsoDate | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  slaBreached: boolean;
  invoiceNumber: string | null;
  invoiceDate: IsoDate | null;
  shipments: Shipment[];
}

export interface OrderDetail extends Order {
  deliveryDemoEnabled?: boolean;
  shippingAddress: unknown;
  shipPincode: string | null;
  itemsTotal: Money;
  discountTotal: Money;
  shippingFee: Money;
  codFee: Money;
  /** The next three are null on orders from before checkout. */
  couponCode?: string | null;
  /** GST contained in the grand total. */
  taxTotal?: Money | null;
  /** What is still owed or was kept after cancelled parts. */
  payableTotal?: Money | null;
  cancelledAt: IsoDate | null;
  cancelReason: string | null;
  amounts: {
    paid: string;
    refunded: string;
    refundInProgress: string;
    refundable: string;
  };
  items: OrderItem[];
  fulfillmentOrders: FulfillmentOrder[];
  payments: {
    id: Id;
    gateway: string;
    gatewayOrderId: string | null;
    sandbox?: boolean;
    excess?: boolean;
    gatewayPaymentId: string | null;
    method: string | null;
    amount: Money;
    status: string;
    failureReason: string | null;
    capturedAt: IsoDate | null;
    createdAt: IsoDate;
  }[];
  refunds: Refund[];
  events: {
    id: Id;
    fulfillmentOrderId: Id | null;
    eventType: string;
    fromStatus: string | null;
    toStatus: string | null;
    actorType: string;
    actorTypeLabel: string;
    actorId: Id | null;
    note: string | null;
    createdAt: IsoDate;
  }[];
}

export interface ReturnRequest {
  sellerReply?: string | null;
  repliedAt?: string | null;
  replacementNumber?: string | null;
  id: Id;
  returnNumber: string;
  type: ReturnType;
  typeLabel: string;
  status: ReturnStatus;
  statusLabel: string;
  quantity: number;
  reasonCode: string | null;
  reasonText: string | null;
  imageKeys: string[];
  qcNotes: string | null;
  user: CustomerRef;
  seller: SellerRef;
  orderItem: {
    id: Id;
    orderId: Id;
    productTitle: string;
    brandName: string | null;
    size: string | null;
    colour: string | null;
    sellerSku: string | null;
    quantity: number;
    unitSellingPrice: Money;
    lineTotal: Money;
    status: string;
    order: {
      id: Id;
      orderNumber: string;
      paymentMethod: PaymentMethod;
      paymentStatus: PaymentStatus;
    };
  };
  exchangeVariant: { id: Id; catalogProduct?: {baseColour:string}; size: string; variantCode: string } | null;
  shipments: Shipment[];
  refunds: Refund[];
  decidedAt: IsoDate | null;
  completedAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface RefundFull extends Refund {
  order: {
    id: Id;
    orderNumber: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    paymentStatusLabel: string;
    grandTotal: Money;
    customer: CustomerRef;
  };
  orderItem: { id: Id; productTitle: string; size: string | null; sellerSku: string | null } | null;
  returnRequest: { id: Id; returnNumber: string; status: ReturnStatus } | null;
  payment: {
    id: Id;
    gateway: string;
    gatewayPaymentId: string | null;
    method: string | null;
  } | null;
}

// ── Payouts & seller ledger ─────────────────────────────────────────────────

export type PayoutStatus = "PENDING" | "PROCESSING" | "PAID" | "FAILED" | "ON_HOLD";
export type LedgerDirection = "CREDIT" | "DEBIT";
export type LedgerEntryType =
  | "SALE"
  | "COMMISSION"
  | "FIXED_FEE"
  | "SHIPPING_FEE"
  | "COLLECTION_FEE"
  | "GST_ON_FEES"
  | "GST_TCS"
  | "TDS_194O"
  | "RETURN_REVERSAL"
  | "CANCELLATION_PENALTY"
  | "SLA_PENALTY"
  | "ADJUSTMENT"
  | "PAYOUT";

export interface LedgerEntry {
  id: Id;
  entryType: LedgerEntryType;
  entryTypeLabel: string;
  direction: LedgerDirection;
  directionLabel: string;
  amount: Money;
  orderItemId: Id | null;
  returnRequestId: Id | null;
  payoutId: Id | null;
  eligibleAt: IsoDate | null;
  note: string | null;
  createdById: Id | null;
  createdAt: IsoDate;
}

export interface Payout {
  id: Id;
  seller: SellerRef;
  bankAccount: {
    id: Id;
    beneficiaryName: string;
    bankName: string;
    ifscCode: string;
    accountType: string;
    accountNumberLast4: string;
  } | null;
  amount: Money;
  status: PayoutStatus;
  statusLabel: string;
  periodFrom: IsoDate | null;
  periodTo: IsoDate | null;
  utrNumber: string | null;
  failureReason: string | null;
  initiatedAt: IsoDate | null;
  paidAt: IsoDate | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface PayoutDetail extends Payout {
  ledgerEntries: LedgerEntry[];
  history: AuditLog[];
}

export interface SellerLedger {
  seller: SellerRef;
  summary: { balance: string; payable: string; onHold: string };
  entries: LedgerEntry[];
}

// ── Settings ────────────────────────────────────────────────────────────────

export type RuleState = "ACTIVE" | "UPCOMING" | "ENDED";
export type CommissionScope = "DEFAULT" | "CATEGORY" | "BRAND" | "SELLER";
export type StatutoryRateCode = "GST_TCS" | "TDS_194O";

export interface CommissionRule {
  id: Id;
  scope: CommissionScope;
  scopeLabel: string;
  categoryId: Id | null;
  brandId: Id | null;
  sellerId: Id | null;
  target: { id: Id; name: string; path?: string } | null;
  minSellingPrice: Money | null;
  maxSellingPrice: Money | null;
  commissionPercent: number | string;
  fixedFee: Money | null;
  priority: number;
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  state: RuleState;
  createdById: Id | null;
  createdAt: IsoDate;
}

export interface CommissionPreview {
  sellingPrice: string;
  at: IsoDate;
  commission: string | null;
  rule: CommissionRule | null;
}

export interface TaxRule {
  id: Id;
  hsnPrefix: string;
  minUnitPrice: Money | null;
  maxUnitPrice: Money | null;
  gstRatePercent: number | string;
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  state: RuleState;
  note: string | null;
  createdAt: IsoDate;
}

export interface TaxPreview {
  hsnCode: string;
  unitPrice: string;
  on: IsoDate;
  gstRatePercent: number | string | null;
  rule: TaxRule | null;
}

export interface StatutoryRate {
  id: Id;
  code: StatutoryRateCode;
  codeLabel: string;
  ratePercent: number | string;
  effectiveFrom: IsoDate;
  effectiveTo: IsoDate | null;
  state: RuleState;
  note: string | null;
  createdAt: IsoDate;
}

// ── Customers ───────────────────────────────────────────────────────────────

export type CustomerStatus = "ACTIVE" | "INACTIVE" | "PENDING" | "BLOCKED";

export interface Customer {
  id: Id;
  name: string | null;
  phone: string | null;
  email: string | null;
  gender: string | null;
  status: CustomerStatus;
  statusLabel: string;
  phoneVerifiedAt: IsoDate | null;
  emailVerifiedAt: IsoDate | null;
  lastLoginAt: IsoDate | null;
  deletedAt: IsoDate | null;
  orderCount: number;
  returnCount: number;
  addressCount: number;
  createdAt: IsoDate;
}

export interface CustomerAddress {
  id: Id;
  label: string | null;
  name: string;
  phone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface CustomerDetail extends Customer {
  alternatePhone: string | null;
  dateOfBirth: IsoDate | null;
  activeSessions: number;
  addresses: CustomerAddress[];
  recentOrders: {
    id: Id;
    orderNumber: string;
    status: OrderStatus;
    statusLabel: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    grandTotal: Money;
    createdAt: IsoDate;
  }[];
  history: AuditLog[];
}

// ── Team, roles, audit ──────────────────────────────────────────────────────

export interface AdminAccount {
  id: Id;
  name: string;
  email: string;
  mobile: string | null;
  countryCode: string | null;
  status: string;
  statusLabel: string;
  role: { id: Id; code: string; name: string } | null;
  isEmailVerified: boolean;
  isMobileVerified: boolean;
  lastLogin: IsoDate | null;
  createdAt: IsoDate;
}

export interface AdminAccountDetail extends AdminAccount {
  permissions: string[];
  activeSessions: number;
  history: AuditLog[];
}

export interface AdminRole {
  id: Id;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  adminCount: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface PermissionDef {
  id: Id;
  code: string;
  description: string | null;
}
