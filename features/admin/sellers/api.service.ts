import {
  adminListRequest,
  adminPagedRequest,
  adminRequest,
} from "@/lib/admin-api";
import type {
  AccountStatus,
  BankAccount,
  InventoryBalance,
  InventoryMovement,
  LedgerDirection,
  LedgerEntry,
  LedgerEntryType,
  ListingStatus,
  SellerAccount,
  SellerLedger,
  SellerListing,
  ListingsByProduct,
  Document,
  GstRegistration,
  OnboardingStatus,
  PaginatedResult,
  RevealedBankAccount,
  SellerCategory,
  SellerDetail,
  SellerListItem,
  SellerStatus,
} from "@/types/admin";

export interface ListSellersQuery {
  onboardingStatus?: OnboardingStatus;
  accountStatus?: AccountStatus;
  q?: string;
  page?: number;
  limit?: number;
}

export const sellerKycService = {
  // 1. GET /admin/sellers
  listSellers(
    query: ListSellersQuery = {}
  ): Promise<PaginatedResult<SellerListItem>> {
    return adminListRequest<"sellers", SellerListItem>({
      url: "/sellers",
      listKey: "sellers",
      params: {
        onboardingStatus: query.onboardingStatus,
        accountStatus: query.accountStatus,
        q: query.q?.trim(),
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 2. GET /admin/sellers/:id
  getSeller(id: string) {
    return adminRequest<SellerDetail>({
      method: "GET",
      url: `/sellers/${id}`,
    });
  },

  // 3. GET /admin/sellers/:id/documents/:documentId/file (URL builder)
  getDocumentFilePath(sellerId: string, documentId: string): string {
    return `/admin/sellers/${sellerId}/documents/${documentId}/file`;
  },

  // 4. POST /admin/sellers/:id/bank-accounts/:bankAccountId/reveal
  revealBankAccount(sellerId: string, bankAccountId: string) {
    return adminRequest<RevealedBankAccount>({
      method: "POST",
      url: `/sellers/${sellerId}/bank-accounts/${bankAccountId}/reveal`,
    });
  },

  // 5. POST /admin/sellers/:id/start-review
  startReview(sellerId: string) {
    return adminRequest<SellerStatus>({
      method: "POST",
      url: `/sellers/${sellerId}/start-review`,
    });
  },

  // 6. POST /admin/sellers/:id/documents/:documentId/verify
  verifyDocument(
    sellerId: string,
    documentId: string,
    body: { status: "VERIFIED" | "REJECTED"; reason?: string }
  ) {
    return adminRequest<Document>({
      method: "POST",
      url: `/sellers/${sellerId}/documents/${documentId}/verify`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
      },
    });
  },

  // 7. POST /admin/sellers/:id/bank-accounts/:bankAccountId/verify
  verifyBankAccount(
    sellerId: string,
    bankAccountId: string,
    body: { status: "VERIFIED" | "REJECTED"; reason?: string; nameAtBank?: string }
  ) {
    return adminRequest<BankAccount>({
      method: "POST",
      url: `/sellers/${sellerId}/bank-accounts/${bankAccountId}/verify`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
        nameAtBank: body.nameAtBank?.trim(),
      },
    });
  },

  // 8. POST /admin/sellers/:id/gst-registrations/:gstId/verify
  verifyGstRegistration(
    sellerId: string,
    gstId: string,
    body: {
      status: "VERIFIED" | "REJECTED";
      reason?: string;
      legalNameAsPerGst?: string;
    }
  ) {
    return adminRequest<GstRegistration>({
      method: "POST",
      url: `/sellers/${sellerId}/gst-registrations/${gstId}/verify`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
        legalNameAsPerGst: body.legalNameAsPerGst?.trim(),
      },
    });
  },

  // 9. POST /admin/sellers/:id/categories/:sellerCategoryId/decision
  decideSellerCategory(
    sellerId: string,
    sellerCategoryId: string,
    body: { status: "APPROVED" | "REJECTED"; reason?: string }
  ) {
    return adminRequest<SellerCategory>({
      method: "POST",
      url: `/sellers/${sellerId}/categories/${sellerCategoryId}/decision`,
      data: {
        status: body.status,
        reason: body.reason?.trim(),
      },
    });
  },

  // 10. POST /admin/sellers/:id/request-correction
  requestCorrection(sellerId: string, body: { reason: string }) {
    return adminRequest<SellerStatus>({
      method: "POST",
      url: `/sellers/${sellerId}/request-correction`,
      data: {
        reason: body.reason.trim(),
      },
    });
  },

  // 11. POST /admin/sellers/:id/approve
  approveSeller(sellerId: string, body?: { reason?: string }) {
    return adminRequest<SellerStatus>({
      method: "POST",
      url: `/sellers/${sellerId}/approve`,
      data: body?.reason?.trim() ? { reason: body.reason.trim() } : {},
    });
  },

  // 12. POST /admin/sellers/:id/reject
  rejectSeller(sellerId: string, body: { reason: string }) {
    return adminRequest<SellerStatus>({
      method: "POST",
      url: `/sellers/${sellerId}/reject`,
      data: {
        reason: body.reason.trim(),
      },
    });
  },

  // ── Seller account (seller.manage to change, seller.kyc.read to view) ──────

  // 13. POST /admin/sellers/:id/suspend — status SUSPENDED (default) or BLOCKED.
  suspendSeller(
    sellerId: string,
    body: { status: "SUSPENDED" | "BLOCKED"; reason: string }
  ) {
    return adminRequest<SellerAccount>({
      method: "POST",
      url: `/sellers/${sellerId}/suspend`,
      data: { status: body.status, reason: body.reason.trim() },
    });
  },

  // 14. POST /admin/sellers/:id/reactivate
  reactivateSeller(sellerId: string, body: { reason?: string } = {}) {
    return adminRequest<SellerAccount>({
      method: "POST",
      url: `/sellers/${sellerId}/reactivate`,
      data: { reason: body.reason?.trim() },
    });
  },

  // 15. GET /admin/sellers/:id/listings/by-product — status, q (SKU or title); pages count products
  listListingsByProduct(
    sellerId: string,
    query: { status?: ListingStatus; q?: string; page?: number; limit?: number } = {}
  ) {
    return adminPagedRequest<ListingsByProduct>({
      url: `/sellers/${sellerId}/listings/by-product`,
      params: {
        status: query.status,
        q: query.q?.trim(),
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 16. POST /admin/sellers/:id/listings/:listingId/block — the listing becomes BLOCKED.
  blockListing(sellerId: string, listingId: string, body: { reason: string }) {
    return adminRequest<SellerListing>({
      method: "POST",
      url: `/sellers/${sellerId}/listings/${listingId}/block`,
      data: { reason: body.reason.trim() },
    });
  },

  // 17. POST /admin/sellers/:id/listings/:listingId/unblock — back to PAUSED.
  unblockListing(sellerId: string, listingId: string) {
    return adminRequest<SellerListing>({
      method: "POST",
      url: `/sellers/${sellerId}/listings/${listingId}/unblock`,
      data: {},
    });
  },

  correctStock(sellerId:string, balance:InventoryBalance, onHand:number, reason:string) {
    return adminRequest<InventoryBalance>({
      url:`/sellers/${sellerId}/inventory/${balance.id}/correct`,method:"POST",
      data:{onHand,previous:balance.onHand,version:balance.updatedAt,reason},
    });
  },

  // 18. GET /admin/sellers/:id/inventory — warehouseId, q (SKU)
  listInventory(
    sellerId: string,
    query: { warehouseId?: string; q?: string; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<InventoryBalance>> {
    return adminListRequest<"inventory", InventoryBalance>({
      url: `/sellers/${sellerId}/inventory`,
      listKey: "inventory",
      params: {
        warehouseId: query.warehouseId,
        q: query.q?.trim(),
        page: query.page,
        limit: query.limit,
      },
    });
  },

  // 19. GET /admin/sellers/:id/inventory/:balanceId/movements — limit defaults to 50
  listMovements(
    sellerId: string,
    balanceId: string,
    query: { page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<InventoryMovement>> {
    return adminListRequest<"movements", InventoryMovement>({
      url: `/sellers/${sellerId}/inventory/${balanceId}/movements`,
      listKey: "movements",
      params: { page: query.page, limit: query.limit },
    });
  },

  // ── Seller ledger (payout.release) ───────────────────────────────────────

  // 20. GET /admin/sellers/:id/ledger — entryType, page, limit (default 50)
  getLedger(
    sellerId: string,
    query: { entryType?: LedgerEntryType; page?: number; limit?: number } = {}
  ) {
    return adminPagedRequest<SellerLedger>({
      url: `/sellers/${sellerId}/ledger`,
      params: { entryType: query.entryType, page: query.page, limit: query.limit },
    });
  },

  // 21. POST /admin/sellers/:id/ledger/adjustments — amount in rupees
  adjustLedger(
    sellerId: string,
    body: { direction: LedgerDirection; amount: string; note: string }
  ) {
    return adminRequest<LedgerEntry>({
      method: "POST",
      url: `/sellers/${sellerId}/ledger/adjustments`,
      data: {
        direction: body.direction,
        amount: body.amount.trim(),
        note: body.note.trim(),
      },
    });
  },
};
