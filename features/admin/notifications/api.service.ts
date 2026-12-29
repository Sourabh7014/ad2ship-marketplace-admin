import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type { PaginatedResult } from "@/types/admin";
import type {
  AudienceSegmentOption,
  CampaignAudienceInput,
  CampaignEstimate,
  ChannelTestInput,
  CreateAutomationInput,
  CreateCampaignInput,
  CreateTemplateInput,
  DeliveryType,
  MessageStats,
  NotificationAutomation,
  NotificationCampaign,
  NotificationCampaignStatus,
  NotificationCategory,
  NotificationChannel,
  NotificationChannelView,
  NotificationMessage,
  NotificationStatus,
  NotificationTemplate,
  NotificationTestResult,
  NotificationTrigger,
  PreviewTemplateInput,
  SaveChannelInput,
  SaveSlaReminderInput,
  SlaReminderSetting,
  TemplatePreview,
  TemplateTestInput,
  UpdateAutomationInput,
  UpdateCampaignInput,
  UpdateTemplateInput,
} from "@/types/notifications";

export const notificationsAdminService = {
  // ── Channels ──────────────────────────────────────────────────────────────
  listChannels() {
    return adminRequest<{ channels: NotificationChannelView[] }>({
      method: "GET",
      url: "/notifications/channels",
    });
  },

  /**
   * `notification.channels.manage`. Keep nulls so emptied optional settings clear;
   * only include secret keys the admin actually typed.
   */
  saveChannel(channel: NotificationChannel, body: SaveChannelInput) {
    return adminRequest<NotificationChannelView>({
      method: "PUT",
      url: `/notifications/channels/${channel}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  /** `notification.channels.manage`. Works even while the channel is switched off. */
  testChannel(channel: NotificationChannel, body: ChannelTestInput) {
    return adminRequest<NotificationTestResult>({
      method: "POST",
      url: `/notifications/channels/${channel}/test`,
      data: { ...body },
    });
  },

  // ── Templates ─────────────────────────────────────────────────────────────
  listTemplates(
    query: {
      channel?: NotificationChannel;
      category?: NotificationCategory;
      isActive?: boolean;
      q?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<NotificationTemplate>> {
    return adminListRequest<"templates", NotificationTemplate>({
      url: "/notifications/templates",
      listKey: "templates",
      params: { ...query, q: query.q?.trim() },
    });
  },

  /**
   * Every template matching the filters, page by page (the API serves at most 100 a page), so
   * pickers never miss one. Stops after 20 pages.
   */
  async listAllTemplates(
    query: {
      channel?: NotificationChannel;
      category?: NotificationCategory;
      isActive?: boolean;
      q?: string;
    } = {}
  ): Promise<NotificationTemplate[]> {
    const all: NotificationTemplate[] = [];
    for (let page = 1; page <= 20; page += 1) {
      const res = await notificationsAdminService.listTemplates({ ...query, page, limit: 100 });
      all.push(...res.items);
      if (!res.link.next || page >= res.meta.total_pages || res.items.length === 0) break;
    }
    return all;
  },

  getTemplate(id: string) {
    return adminRequest<NotificationTemplate>({
      method: "GET",
      url: `/notifications/templates/${id}`,
    });
  },

  createTemplate(body: CreateTemplateInput) {
    return adminRequest<NotificationTemplate>({
      method: "POST",
      url: "/notifications/templates",
      data: { ...body },
      keepNulls: true,
    });
  },

  updateTemplate(id: string, body: UpdateTemplateInput) {
    return adminRequest<NotificationTemplate>({
      method: "PATCH",
      url: `/notifications/templates/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteTemplate(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/notifications/templates/${id}`,
    });
  },

  previewTemplate(body: PreviewTemplateInput) {
    return adminRequest<TemplatePreview>({
      method: "POST",
      url: "/notifications/templates/preview",
      data: { ...body },
    });
  },

  testTemplate(id: string, body: TemplateTestInput) {
    return adminRequest<NotificationTestResult>({
      method: "POST",
      url: `/notifications/templates/${id}/test`,
      data: { ...body },
    });
  },

  // ── Options ───────────────────────────────────────────────────────────────
  listTriggers() {
    return adminRequest<{ triggers: NotificationTrigger[] }>({
      method: "GET",
      url: "/notifications/triggers",
    });
  },

  listAudiences() {
    return adminRequest<{ audiences: AudienceSegmentOption[] }>({
      method: "GET",
      url: "/notifications/audiences",
    });
  },

  // ── Seller SLA reminders ──────────────────────────────────────────────────
  /** `notification.read`. data.settings: one row per delivery type; null = that reminder off. */
  listSlaReminders() {
    return adminRequest<{ settings: SlaReminderSetting[] }>({
      method: "GET",
      url: "/notifications/sla-reminders",
    });
  },

  /**
   * `notification.manage`. Send only the fields that change (sla-rules.ts buildSlaPatch); a field
   * left out keeps its value, null switches it off. `keepNulls` keeps those nulls.
   */
  saveSlaReminder(deliveryType: DeliveryType, body: SaveSlaReminderInput) {
    return adminRequest<SlaReminderSetting>({
      method: "PUT",
      url: `/notifications/sla-reminders/${encodeURIComponent(deliveryType)}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  // ── Automations ───────────────────────────────────────────────────────────
  listAutomations(query: { trigger?: string; isActive?: boolean } = {}) {
    return adminRequest<{ automations: NotificationAutomation[] }>({
      method: "GET",
      url: "/notifications/automations",
      params: { ...query },
    });
  },

  getAutomation(id: string) {
    return adminRequest<NotificationAutomation>({
      method: "GET",
      url: `/notifications/automations/${id}`,
    });
  },

  createAutomation(body: CreateAutomationInput) {
    return adminRequest<NotificationAutomation>({
      method: "POST",
      url: "/notifications/automations",
      data: { ...body },
      keepNulls: true,
    });
  },

  /** `keepNulls` lets `null` clear a channel's template slot. */
  updateAutomation(id: string, body: UpdateAutomationInput) {
    return adminRequest<NotificationAutomation>({
      method: "PATCH",
      url: `/notifications/automations/${id}`,
      data: { ...body },
      keepNulls: true,
    });
  },

  deleteAutomation(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/notifications/automations/${id}`,
    });
  },

  // ── Campaigns ─────────────────────────────────────────────────────────────
  listCampaigns(
    query: {
      status?: NotificationCampaignStatus;
      channel?: NotificationChannel;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<NotificationCampaign>> {
    return adminListRequest<"campaigns", NotificationCampaign>({
      url: "/notifications/campaigns",
      listKey: "campaigns",
      params: { ...query },
    });
  },

  getCampaign(id: string) {
    return adminRequest<NotificationCampaign>({
      method: "GET",
      url: `/notifications/campaigns/${id}`,
    });
  },

  createCampaign(body: CreateCampaignInput) {
    return adminRequest<NotificationCampaign>({
      method: "POST",
      url: "/notifications/campaigns",
      data: { ...body },
    });
  },

  updateCampaign(id: string, body: UpdateCampaignInput) {
    return adminRequest<NotificationCampaign>({
      method: "PATCH",
      url: `/notifications/campaigns/${id}`,
      data: { ...body },
    });
  },

  deleteCampaign(id: string) {
    return adminRequest<{ id: string }>({
      method: "DELETE",
      url: `/notifications/campaigns/${id}`,
    });
  },

  estimateAudience(body: {
    channel: NotificationChannel;
    audience: CampaignAudienceInput;
  }) {
    return adminRequest<CampaignEstimate>({
      method: "POST",
      url: "/notifications/campaigns/estimate",
      data: { ...body },
    });
  },

  /** Omit `sendAt` to send immediately (within 30s). */
  scheduleCampaign(id: string, body: { sendAt?: string } = {}) {
    return adminRequest<NotificationCampaign>({
      method: "POST",
      url: `/notifications/campaigns/${id}/schedule`,
      data: body.sendAt ? { sendAt: body.sendAt } : {},
    });
  },

  unscheduleCampaign(id: string) {
    return adminRequest<NotificationCampaign>({
      method: "POST",
      url: `/notifications/campaigns/${id}/unschedule`,
      data: {},
    });
  },

  cancelCampaign(id: string) {
    return adminRequest<NotificationCampaign>({
      method: "POST",
      url: `/notifications/campaigns/${id}/cancel`,
      data: {},
    });
  },

  testCampaign(id: string, body: ChannelTestInput) {
    return adminRequest<NotificationTestResult>({
      method: "POST",
      url: `/notifications/campaigns/${id}/test`,
      data: { ...body },
    });
  },

  // ── Messages ──────────────────────────────────────────────────────────────
  /**
   * Filters are applied by the server across all pages. `recipientType` and a list of triggers
   * are the agreed contract but not in MessageListQueryDto yet; notification-rules.ts
   * buildMessageListQuery never sends them until MESSAGE_FILTER_SUPPORT says so.
   */
  listMessages(
    query: {
      channel?: NotificationChannel;
      status?: NotificationStatus;
      category?: NotificationCategory;
      campaignId?: string;
      automationId?: string;
      userId?: string;
      trigger?: string | string[];
      recipientType?: string;
      q?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<NotificationMessage>> {
    return adminListRequest<"messages", NotificationMessage>({
      url: "/notifications/messages",
      listKey: "messages",
      params: { ...query, q: query.q?.trim() },
    });
  },

  getMessageStats(days = 7) {
    return adminRequest<MessageStats>({
      method: "GET",
      url: "/notifications/messages/stats",
      params: { days },
    });
  },

  getMessage(id: string) {
    return adminRequest<NotificationMessage>({
      method: "GET",
      url: `/notifications/messages/${id}`,
    });
  },

  retryMessage(id: string) {
    return adminRequest<NotificationMessage>({
      method: "POST",
      url: `/notifications/messages/${id}/retry`,
      data: {},
    });
  },
};
