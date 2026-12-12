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
    cutoff: string | null; // "HH:MM"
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
  tatHours: number;
  partnerCode: string | null;
  codAllowed: boolean;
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
  | "SAME_DAY_SELLER_NOT_ACTIVE"
  | "SAME_DAY_NO_LOCATION"
  | "SAME_DAY_CUTOFF_OUTSIDE_HOURS"
  | "SAME_DAY_CAPACITY_REQUIRED"
  | "SAME_DAY_REJECT_NOT_PENDING"
  | "SAME_DAY_PAUSE_NOT_ACTIVE"
  | "SAME_DAY_NOT_ACTIVE_FOR_AREAS"
  | "PRODUCT_NOT_FOUND"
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
