import type { Id, IsoDate } from "./admin";

export type NotificationChannel = "SMS" | "EMAIL" | "PUSH";
export type NotificationCategory = "OTP" | "TRANSACTIONAL" | "MARKETING";
export type NotificationStatus =
  | "PENDING"
  | "SENDING"
  | "SENT"
  | "FAILED"
  | "CANCELLED"
  | "SKIPPED";
export type NotificationCampaignStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "SENDING"
  | "COMPLETED"
  | "CANCELLED";
/**
 * Who a trigger's messages reach. The backend sends CUSTOMER and SELLER today; any other value it
 * adds later (RIDER …) is shown as its own group instead of being dropped.
 */
export type TriggerAudience = "CUSTOMER" | "SELLER" | "RIDER" | (string & {});
export type UserGender = "MALE" | "FEMALE" | "OTHER";

export type AudienceSegment =
  | "ALL"
  | "ORDERED"
  | "NOT_ORDERED"
  | "ORDERED_WITHIN_DAYS"
  | "INACTIVE_FOR_DAYS"
  | "SIGNED_UP_WITHIN_DAYS"
  | "CART_NOT_EMPTY"
  | "CUSTOM";

// ── Channels ────────────────────────────────────────────────────────────────

export interface NotificationChannelView {
  channel: NotificationChannel;
  provider: string;
  isEnabled: boolean;
  ready: boolean;
  settings: Record<string, unknown>;
  secretsSet: Record<string, boolean>;
  secretsUnreadable: boolean;
  missing: string[];
  maxPerMinute: number;
  lastTestedAt: IsoDate | null;
  lastTestError: string | null;
  updatedAt: IsoDate;
}

export interface SaveChannelInput {
  isEnabled?: boolean;
  maxPerMinute?: number;
  settings?: Record<string, unknown>;
  secrets?: Record<string, string | null>;
  serviceAccountJson?: string;
}

export interface ChannelTestInput {
  phone?: string;
  email?: string;
  userId?: string;
  sellerEmail?: string;
  /**
   * Push to a rider app by the rider's mobile. Agreed contract, not in the backend's
   * ChannelTestDto yet: the panel keeps the Rider target disabled until it is
   * (notification-rules.ts RIDER_PUSH_TEST_SUPPORTED). Never sent today.
   */
  riderPhone?: string;
}

export interface NotificationTestResult {
  ok: boolean;
  status: NotificationStatus;
  error: string | null;
  providerResponse: string | null;
  messageId: string | null;
}

// ── Templates ───────────────────────────────────────────────────────────────

export interface TemplateUsage {
  automations: number;
  campaigns: number;
}

export interface NotificationTemplate {
  id: Id;
  code: string;
  name: string;
  channel: NotificationChannel;
  category: NotificationCategory;
  subject: string | null;
  title: string | null;
  body: string;
  imageUrl: string | null;
  link: string | null;
  dltTemplateId: string | null;
  isActive: boolean;
  isSystem: boolean;
  /**
   * An OTP template that can no longer send (the old email OTP template). Sent by newer backends;
   * otp-policy.ts isRetiredOtpTemplate() works it out when it is missing.
   */
  retired?: boolean;
  variables: string[];
  usage: TemplateUsage;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CreateTemplateInput {
  code: string;
  name: string;
  channel: NotificationChannel;
  category: "TRANSACTIONAL" | "MARKETING";
  subject?: string | null;
  title?: string | null;
  body: string;
  imageUrl?: string | null;
  link?: string | null;
  dltTemplateId?: string | null;
  isActive?: boolean;
}

export interface UpdateTemplateInput {
  name?: string;
  category?: "TRANSACTIONAL" | "MARKETING";
  subject?: string | null;
  title?: string | null;
  body?: string;
  imageUrl?: string | null;
  link?: string | null;
  dltTemplateId?: string | null;
  isActive?: boolean;
}

export interface SmsInfo {
  unicode: boolean;
  characters: number;
  parts: number;
}

export interface TemplatePreview {
  subject: string;
  title: string;
  body: string;
  link: string | null;
  variables: string[];
  unknownVariables: string[];
  warnings: string[];
  sms: SmsInfo | null;
}

export interface PreviewTemplateInput {
  channel: NotificationChannel;
  category?: NotificationCategory;
  subject?: string | null;
  title?: string | null;
  body: string;
  link?: string | null;
  trigger?: string;
  variables?: Record<string, string>;
}

export interface TemplateTestInput extends ChannelTestInput {
  variables?: Record<string, string>;
  trigger?: string;
}

// ── Options ─────────────────────────────────────────────────────────────────

export interface NotificationTrigger {
  key: string;
  audience: TriggerAudience;
  label: string;
  description: string;
  variables: string[];
  sample: Record<string, string>;
  /**
   * SELLER triggers: the seller login permission that receives it besides the owner
   * (orders.manage, finance.read …). null: owner only, or not a seller trigger.
   */
  sellerPermission?: string | null;
  /**
   * SELLER triggers: the seller's store setting that switches it off (new_order_alerts,
   * dispatch_sla_reminders, settlement_payout_confirmations). null: always sent.
   */
  preference?: string | null;
}

export interface AudienceSegmentOption {
  key: AudienceSegment;
  label: string;
  needsDays: boolean;
}

// ── Automations ─────────────────────────────────────────────────────────────

export interface TemplateRef {
  id: Id;
  name: string;
  code: string;
  category: NotificationCategory;
  isActive: boolean;
}

export interface MessageCounts {
  pending: number;
  sent: number;
  failed: number;
  notSent: number;
}

export interface NotificationAutomation {
  id: Id;
  name: string;
  trigger: string;
  triggerLabel: string;
  isActive: boolean;
  delayMinutes: number;
  smsTemplate: TemplateRef | null;
  emailTemplate: TemplateRef | null;
  pushTemplate: TemplateRef | null;
  activatedAt: IsoDate | null;
  warnings: string[];
  last30Days: MessageCounts;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CreateAutomationInput {
  name: string;
  trigger: string;
  delayMinutes?: number;
  smsTemplateId?: string | null;
  emailTemplateId?: string | null;
  pushTemplateId?: string | null;
  isActive?: boolean;
}

export interface UpdateAutomationInput {
  name?: string;
  delayMinutes?: number;
  smsTemplateId?: string | null;
  emailTemplateId?: string | null;
  pushTemplateId?: string | null;
  isActive?: boolean;
}

// ── Campaigns ───────────────────────────────────────────────────────────────

export interface CampaignAudience {
  segment: AudienceSegment;
  days: number | null;
  gender: UserGender | null;
  phones: string[];
  emails: string[];
  includeGuests: boolean;
}

export interface CampaignAudienceInput {
  segment: AudienceSegment;
  days?: number | null;
  gender?: UserGender | null;
  phones?: string[];
  emails?: string[];
  includeGuests?: boolean;
}

export interface CampaignEstimate {
  recipients: number;
  withDevice: number | null;
  guests: number | null;
}

export interface NotificationCampaign {
  id: Id;
  name: string;
  channel: NotificationChannel;
  status: NotificationCampaignStatus;
  template: TemplateRef;
  audience: CampaignAudience;
  audienceLabel: string;
  subject: string | null;
  title: string | null;
  body: string | null;
  scheduledAt: IsoDate | null;
  startedAt: IsoDate | null;
  completedAt: IsoDate | null;
  cancelledAt: IsoDate | null;
  totalCount: number;
  counts: MessageCounts;
  lastError: string | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface CreateCampaignInput {
  name: string;
  channel: NotificationChannel;
  templateId: string;
  audience: CampaignAudienceInput;
}

export interface UpdateCampaignInput {
  name?: string;
  templateId?: string;
  audience?: CampaignAudienceInput;
}

// ── Messages ────────────────────────────────────────────────────────────────

export interface NotificationAttempt {
  at: string;
  ok: boolean;
  response: string | null;
  error: string | null;
  code: string | null;
}

export interface NotificationMessage {
  id: Id;
  channel: NotificationChannel;
  category: NotificationCategory;
  status: NotificationStatus;
  recipient: string;
  userId: string | null;
  sellerUserId: string | null;
  /** Detail only (GET /messages/:id): rider app push. */
  riderId?: string | null;
  /** Detail only: push to one install (guests). */
  deviceId?: string | null;
  trigger: string | null;
  referenceId: string | null;
  templateId: string | null;
  automationId: string | null;
  campaignId: string | null;
  subject: string | null;
  title: string | null;
  body?: string | null;
  /** Detail only: the push link and image as sent. */
  link?: string | null;
  imageUrl?: string | null;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: IsoDate;
  sentAt: IsoDate | null;
  lastError: string | null;
  providerMessageId: string | null;
  providerResponse: string | null;
  attemptLog?: NotificationAttempt[];
  createdAt: IsoDate;
}

export interface ChannelMessageStats {
  channel: NotificationChannel;
  pending: number;
  sent: number;
  failed: number;
  cancelled: number;
  skipped: number;
}

export interface QueueStatus {
  mode: "local" | "bullmq" | string;
  redisReachable: boolean | null;
  lastError: string | null;
}

export interface MessageStats {
  days: number;
  queue: QueueStatus;
  channels: ChannelMessageStats[];
}

// ── Seller SLA reminders ────────────────────────────────────────────────────

export type DeliveryType = "STANDARD" | "SAME_DAY" | (string & {});

export type SlaLeadField = "acceptLeadMinutes" | "packLeadMinutes" | "dispatchLeadMinutes";

/** GET /admin/notifications/sla-reminders → data.settings[]. null = that reminder is off. */
export interface SlaReminderSetting {
  deliveryType: DeliveryType;
  acceptLeadMinutes: number | null;
  packLeadMinutes: number | null;
  dispatchLeadMinutes: number | null;
  updatedAt: IsoDate | null;
}

/** PUT /admin/notifications/sla-reminders/:deliveryType — only the fields that change. */
export type SaveSlaReminderInput = Partial<Record<SlaLeadField, number | null>>;
