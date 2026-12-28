import { telemetryHeaders } from "@/lib/api-telemetry";
import { AdminApiError, adminListRequest, adminRequest } from "@/lib/admin-api";
import type { DeliveryType, PaginatedResult } from "@/types/admin";
import type {
  CollectionType,
  CreateBannerInput,
  CreateCampaignInput,
  CreateCollectionInput,
  CreateHomeItemInput,
  CreateHomeSectionInput,
  HomeBannerDetail,
  HomeBannerRow,
  HomeCampaignDetail,
  HomeCampaignRow,
  HomeCollectionDetail,
  HomeCollectionRow,
  HomeDeliverySetting,
  HomeDraft,
  HomeOption,
  HomeOptionType,
  HomePlatform,
  HomePlatformPath,
  HomePreviewResponse,
  HomeTabSetting,
  HomeVersion,
  HomepagesOverviewResponse,
  PublicAppHomeResponse,
  PublicWebHomeResponse,
  SaveDeliverySettingItemInput,
  SaveTabItemInput,
  SpanStatus,
  UpdateBannerInput,
  UpdateCampaignInput,
  UpdateCollectionInput,
  UpdateHomeItemInput,
  UpdateHomeSectionInput,
} from "@/types/homepages";

interface PageQuery {
  page?: number;
  limit?: number;
}

export const homepagesAdminService = {
  // ── Overview ──────────────────────────────────────────────────────────────
  /** GET /admin/homepages */
  overview() {
    return adminRequest<HomepagesOverviewResponse>({
      method: "GET",
      url: "/homepages",
    });
  },

  // ── Tabs & delivery settings ──────────────────────────────────────────────
  /** GET /admin/homepages/tabs */
  getTabs() {
    return adminRequest<{ tabs: HomeTabSetting[] }>({
      method: "GET",
      url: "/homepages/tabs",
    });
  },

  /** PUT /admin/homepages/tabs */
  saveTabs(tabs: SaveTabItemInput[]) {
    return adminRequest<{ tabs: HomeTabSetting[] }>({
      method: "PUT",
      url: "/homepages/tabs",
      data: { tabs },
      keepNulls: true,
    });
  },

  /** GET /admin/homepages/delivery-settings */
  getDeliverySettings() {
    return adminRequest<{ settings: HomeDeliverySetting[] }>({
      method: "GET",
      url: "/homepages/delivery-settings",
    });
  },

  /** PUT /admin/homepages/delivery-settings */
  saveDeliverySettings(settings: SaveDeliverySettingItemInput[]) {
    return adminRequest<{ settings: HomeDeliverySetting[] }>({
      method: "PUT",
      url: "/homepages/delivery-settings",
      data: { settings },
      keepNulls: true,
    });
  },

  // ── Options & media ───────────────────────────────────────────────────────
  /** GET /admin/homepages/options/{type} */
  searchOptions(
    type: HomeOptionType,
    query: { q?: string; platform?: HomePlatform; limit?: number } = {}
  ) {
    return adminRequest<{ options: HomeOption[] }>({
      method: "GET",
      url: `/homepages/options/${type}`,
      params: {
        q: query.q?.trim().slice(0, 100) || undefined,
        platform: type === "banner" ? query.platform : undefined,
        limit: query.limit ?? 20,
      },
    });
  },

  /** Authenticated path for <AuthenticatedImage /> */
  getMediaFilePath(id: string): string {
    return `/admin/homepages/media/${id}/file`;
  },

  // ── Draft & sections / items ──────────────────────────────────────────────
  /** GET /admin/homepages/{platform}/draft (null when no draft exists) */
  getDraft(platform: HomePlatformPath) {
    return adminRequest<HomeDraft | null>({
      method: "GET",
      url: `/homepages/${platform}/draft`,
    });
  },

  /** POST /admin/homepages/{platform}/draft */
  createDraft(platform: HomePlatformPath, fromVersionId?: string) {
    return adminRequest<HomeDraft>({
      method: "POST",
      url: `/homepages/${platform}/draft`,
      data: fromVersionId ? { fromVersionId } : {},
    });
  },

  /** POST /admin/homepages/{platform}/sections */
  addSection(platform: HomePlatformPath, body: CreateHomeSectionInput) {
    return adminRequest<HomeDraft>({
      method: "POST",
      url: `/homepages/${platform}/sections`,
      data: { ...body },
      keepNulls: true,
    });
  },

  /** PATCH /admin/homepages/{platform}/sections/reorder */
  reorderSections(platform: HomePlatformPath, revision: number, ids: string[]) {
    return adminRequest<HomeDraft>({
      method: "PATCH",
      url: `/homepages/${platform}/sections/reorder`,
      data: { revision, ids },
    });
  },

  /** PATCH /admin/homepages/{platform}/sections/{sectionId} */
  updateSection(platform: HomePlatformPath, sectionId: string, body: UpdateHomeSectionInput) {
    return adminRequest<HomeDraft>({
      method: "PATCH",
      url: `/homepages/${platform}/sections/${sectionId}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  /** DELETE /admin/homepages/{platform}/sections/{sectionId}?revision=N */
  removeSection(platform: HomePlatformPath, sectionId: string, revision: number) {
    return adminRequest<HomeDraft>({
      method: "DELETE",
      url: `/homepages/${platform}/sections/${sectionId}`,
      params: { revision },
    });
  },

  /** POST /admin/homepages/{platform}/sections/{sectionId}/items */
  addItem(platform: HomePlatformPath, sectionId: string, body: CreateHomeItemInput) {
    return adminRequest<HomeDraft>({
      method: "POST",
      url: `/homepages/${platform}/sections/${sectionId}/items`,
      data: { ...body },
      keepNulls: true,
    });
  },

  /** PATCH /admin/homepages/{platform}/sections/{sectionId}/items/reorder */
  reorderItems(
    platform: HomePlatformPath,
    sectionId: string,
    revision: number,
    ids: string[]
  ) {
    return adminRequest<HomeDraft>({
      method: "PATCH",
      url: `/homepages/${platform}/sections/${sectionId}/items/reorder`,
      data: { revision, ids },
    });
  },

  /** PATCH /admin/homepages/{platform}/sections/{sectionId}/items/{itemId} */
  updateItem(
    platform: HomePlatformPath,
    sectionId: string,
    itemId: string,
    body: UpdateHomeItemInput
  ) {
    return adminRequest<HomeDraft>({
      method: "PATCH",
      url: `/homepages/${platform}/sections/${sectionId}/items/${itemId}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  /** DELETE /admin/homepages/{platform}/sections/{sectionId}/items/{itemId}?revision=N */
  removeItem(
    platform: HomePlatformPath,
    sectionId: string,
    itemId: string,
    revision: number
  ) {
    return adminRequest<HomeDraft>({
      method: "DELETE",
      url: `/homepages/${platform}/sections/${sectionId}/items/${itemId}`,
      params: { revision },
    });
  },

  // ── Preview, publish, schedule & versions ─────────────────────────────────
  /** POST /admin/homepages/{platform}/preview */
  preview(
    platform: HomePlatformPath,
    body: { tab?: string; deliveryType?: DeliveryType; pincode?: string } = {}
  ) {
    return adminRequest<HomePreviewResponse>({
      method: "POST",
      url: `/homepages/${platform}/preview`,
      data: {
        ...(platform === "app" && body.tab ? { tab: body.tab } : {}),
        ...(body.deliveryType ? { deliveryType: body.deliveryType } : {}),
        ...(body.pincode?.trim() ? { pincode: body.pincode.trim() } : {}),
      },
    });
  },

  /** POST /admin/homepages/{platform}/publish */
  publish(platform: HomePlatformPath, body: { revision: number; note?: string }) {
    return adminRequest<HomeVersion>({
      method: "POST",
      url: `/homepages/${platform}/publish`,
      data: {
        revision: body.revision,
        ...(body.note?.trim() ? { note: body.note.trim() } : {}),
      },
    });
  },

  /** POST /admin/homepages/{platform}/schedule */
  schedule(
    platform: HomePlatformPath,
    body: { revision: number; publishAt: string; note?: string }
  ) {
    return adminRequest<HomeVersion>({
      method: "POST",
      url: `/homepages/${platform}/schedule`,
      data: {
        revision: body.revision,
        publishAt: body.publishAt,
        ...(body.note?.trim() ? { note: body.note.trim() } : {}),
      },
    });
  },

  /** DELETE /admin/homepages/{platform}/schedule */
  cancelSchedule(platform: HomePlatformPath) {
    return adminRequest<HomeDraft>({
      method: "DELETE",
      url: `/homepages/${platform}/schedule`,
    });
  },

  /** GET /admin/homepages/{platform}/versions */
  listVersions(platform: HomePlatformPath, query: PageQuery = {}) {
    return adminListRequest<"versions", HomeVersion>({
      url: `/homepages/${platform}/versions`,
      listKey: "versions",
      params: { ...query },
    });
  },

  /** POST /admin/homepages/{platform}/rollback */
  rollback(platform: HomePlatformPath, body: { versionId: string; reason: string }) {
    return adminRequest<HomeVersion>({
      method: "POST",
      url: `/homepages/${platform}/rollback`,
      data: { versionId: body.versionId, reason: body.reason.trim() },
    });
  },

  // ── Shared Library: Banners ───────────────────────────────────────────────
  listBanners(
    query: { q?: string; platform?: HomePlatform; status?: SpanStatus } & PageQuery = {}
  ): Promise<PaginatedResult<HomeBannerRow>> {
    return adminListRequest<"banners", HomeBannerRow>({
      url: "/banners",
      listKey: "banners",
      params: { ...query },
    });
  },

  getBanner(id: string) {
    return adminRequest<HomeBannerDetail>({
      method: "GET",
      url: `/banners/${id}`,
    });
  },

  createBanner(body: CreateBannerInput) {
    return adminRequest<HomeBannerDetail>({
      method: "POST",
      url: "/banners",
      data: { ...body },
      keepNulls: true,
    });
  },

  updateBanner(id: string, body: UpdateBannerInput) {
    return adminRequest<HomeBannerDetail>({
      method: "PATCH",
      url: `/banners/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteBanner(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/banners/${id}`,
    });
  },

  // ── Shared Library: Collections ───────────────────────────────────────────
  listCollections(
    query: { q?: string; type?: CollectionType; status?: "ACTIVE" | "INACTIVE" } & PageQuery = {}
  ): Promise<PaginatedResult<HomeCollectionRow>> {
    return adminListRequest<"collections", HomeCollectionRow>({
      url: "/collections",
      listKey: "collections",
      params: { ...query },
    });
  },

  getCollection(id: string) {
    return adminRequest<HomeCollectionDetail>({
      method: "GET",
      url: `/collections/${id}`,
    });
  },

  createCollection(body: CreateCollectionInput) {
    return adminRequest<HomeCollectionDetail>({
      method: "POST",
      url: "/collections",
      data: { ...body },
      keepNulls: true,
    });
  },

  updateCollection(id: string, body: UpdateCollectionInput) {
    return adminRequest<HomeCollectionDetail>({
      method: "PATCH",
      url: `/collections/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteCollection(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/collections/${id}`,
    });
  },

  // ── Shared Library: Campaigns ─────────────────────────────────────────────
  listCampaigns(
    query: { q?: string; status?: SpanStatus } & PageQuery = {}
  ): Promise<PaginatedResult<HomeCampaignRow>> {
    return adminListRequest<"campaigns", HomeCampaignRow>({
      url: "/campaigns",
      listKey: "campaigns",
      params: { ...query },
    });
  },

  getCampaign(id: string) {
    return adminRequest<HomeCampaignDetail>({
      method: "GET",
      url: `/campaigns/${id}`,
    });
  },

  createCampaign(body: CreateCampaignInput) {
    return adminRequest<HomeCampaignDetail>({
      method: "POST",
      url: "/campaigns",
      data: { ...body },
      keepNulls: true,
    });
  },

  updateCampaign(id: string, body: UpdateCampaignInput) {
    return adminRequest<HomeCampaignDetail>({
      method: "PATCH",
      url: `/campaigns/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteCampaign(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/campaigns/${id}`,
    });
  },

  // ── Public live comparison (NEVER sends admin credentials) ────────────────
  async getPublicLiveHomepage(
    platform: HomePlatformPath,
    query: { tab?: string; deliveryType?: DeliveryType; pincode?: string } = {},
    signal?: AbortSignal
  ): Promise<PublicAppHomeResponse | PublicWebHomeResponse> {
    const params = new URLSearchParams();
    if (platform === "app" && query.tab) params.set("tab", query.tab);
    if (query.deliveryType) params.set("deliveryType", query.deliveryType);
    if (query.pincode?.trim()) params.set("pincode", query.pincode.trim());
    const qs = params.toString();
    const res = await fetch(`/api/user/home/${platform}${qs ? `?${qs}` : ""}`, {
      method: "GET",
      credentials: "omit",
      headers: telemetryHeaders("HOMEPAGE_PREVIEW"),
      cache: "no-store",
      signal,
    });
    const body = (await res.json().catch(() => null)) as any;
    if (!res.ok || !body || body.status === false) {
      throw new AdminApiError({
        message: body?.message || `Failed to load live ${platform} homepage.`,
        statusCode: body?.statusCode ?? res.status,
        code: body?.code || "INTERNAL_ERROR",
        requestId: res.headers?.get("x-request-id") || body?.requestId,
      });
    }
    return body.data as PublicAppHomeResponse | PublicWebHomeResponse;
  },
};
