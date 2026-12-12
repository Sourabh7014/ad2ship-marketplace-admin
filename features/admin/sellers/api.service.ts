import {
  adminListRequest,
  adminRequest,
} from "@/lib/admin-api";
import type {
  BankAccount,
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
};
