/**
 * Pure helpers for the Notifications screens: Firebase settings parsing and checks, channel
 * readiness, delivery-error hints, redaction of tokens/keys, recipient types and deep links.
 * No React and no network here (tested in __tests__/notification-rules.test.ts).
 *
 * Every rule mirrors the backend (ad2ship-marketplace-backend, src/modules/notifications):
 * - required fields: channel-config.service.ts REQUIRED_FIELDS / webPushConfig()
 * - service account: providers/fcm.push.ts readServiceAccount()
 * - error texts: notification-queue.service.ts, providers/*.ts, delivery-rules.ts
 * - template tags: template-render.ts
 */

import type {
  ChannelTestInput,
  NotificationAutomation,
  NotificationCategory,
  NotificationChannel,
  NotificationChannelView,
  NotificationStatus,
  NotificationTrigger,
  SaveChannelInput,
  UpdateAutomationInput,
} from "@/types/notifications";
import { maskIndianMobile, normalizeIndianMobile } from "@/lib/indian-mobile";

// ─────────────────────────────────────────────────────────── Firebase: server

/** Settings / secrets the Push channel needs before it can send at all (apps and browsers). */
export const PUSH_SERVER_SETTINGS = ["projectId", "clientEmail"] as const;
export const PUSH_SERVER_SECRETS = ["privateKey"] as const;

/** What a service account file gives the backend. The private key is never returned. */
export interface ServiceAccountSummary {
  projectId: string;
  clientEmail: string;
  privateKeyId: string | null;
}

export type ServiceAccountProblem =
  | "empty"
  | "too_large"
  | "not_json"
  | "not_object"
  | "not_service_account"
  | "missing_project_id"
  | "missing_client_email"
  | "missing_private_key";

export type ServiceAccountWarning = "client_email_domain" | "project_id_format";

export type ServiceAccountCheck =
  | { ok: true; summary: ServiceAccountSummary; warnings: ServiceAccountWarning[] }
  | { ok: false; problem: ServiceAccountProblem };

/** Real service account files are ~2.3 KB; anything far bigger is the wrong file. */
export const SERVICE_ACCOUNT_MAX_BYTES = 64 * 1024;

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

/**
 * Checks a Firebase service account JSON the way the backend's readServiceAccount() does, so a
 * wrong file is caught before it is sent. Returns only public facts; the key stays in the text.
 */
export function inspectServiceAccountJson(text: string): ServiceAccountCheck {
  const raw = (text ?? "").trim();
  if (!raw) return { ok: false, problem: "empty" };
  if (raw.length > SERVICE_ACCOUNT_MAX_BYTES) return { ok: false, problem: "too_large" };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, problem: "not_json" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, problem: "not_object" };
  }
  const file = data as Record<string, unknown>;
  if (file.type !== "service_account") return { ok: false, problem: "not_service_account" };
  const projectId = typeof file.project_id === "string" ? file.project_id.trim() : "";
  if (!projectId) return { ok: false, problem: "missing_project_id" };
  const clientEmail = typeof file.client_email === "string" ? file.client_email.trim() : "";
  if (!clientEmail) return { ok: false, problem: "missing_client_email" };
  const privateKey = typeof file.private_key === "string" ? file.private_key : "";
  if (!privateKey.includes("PRIVATE KEY")) return { ok: false, problem: "missing_private_key" };

  const warnings: ServiceAccountWarning[] = [];
  if (!/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/i.test(clientEmail)) {
    warnings.push("client_email_domain");
  }
  if (!PROJECT_ID.test(projectId)) warnings.push("project_id_format");
  return {
    ok: true,
    summary: {
      projectId,
      clientEmail,
      privateKeyId:
        typeof file.private_key_id === "string" && file.private_key_id.trim()
          ? file.private_key_id.trim()
          : null,
    },
    warnings,
  };
}

// ────────────────────────────────────────────────────────── Firebase: browser

/** The Firebase web-app config keys this panel understands (firebaseConfig in the console). */
export const FIREBASE_WEB_CONFIG_KEYS = [
  "apiKey",
  "authDomain",
  "projectId",
  "storageBucket",
  "messagingSenderId",
  "appId",
  "measurementId",
] as const;
export type FirebaseWebConfigKey = (typeof FIREBASE_WEB_CONFIG_KEYS)[number];
export type FirebaseWebConfig = Partial<Record<FirebaseWebConfigKey, string>>;

export type WebConfigParseProblem = "empty" | "too_large" | "no_values" | "not_literal";

export type WebConfigParseResult =
  | { ok: true; config: FirebaseWebConfig; ignored: string[] }
  | { ok: false; problem: WebConfigParseProblem };

const WEB_CONFIG_MAX_CHARS = 20_000;

/**
 * Reads a Firebase web config pasted from the console: plain JSON, or the JavaScript snippet
 * (`const firebaseConfig = { apiKey: "…", … }`). The text is never evaluated: only string
 * literals next to known keys are read. Values built from expressions (process.env…, `${…}`)
 * are reported in `ignored` instead of being guessed.
 */
export function parseFirebaseWebConfig(text: string): WebConfigParseResult {
  const raw = (text ?? "").trim();
  if (!raw) return { ok: false, problem: "empty" };
  if (raw.length > WEB_CONFIG_MAX_CHARS) return { ok: false, problem: "too_large" };

  const config: FirebaseWebConfig = {};
  const ignored: string[] = [];
  const known = new Set<string>(FIREBASE_WEB_CONFIG_KEYS);

  // 1. Plain JSON (or a JSON object holding the config under "firebase"/"firebaseConfig").
  if (raw.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        const nested = [obj.firebaseConfig, obj.firebase].find(
          (v): v is Record<string, unknown> => Boolean(v) && typeof v === "object"
        );
        const source = nested ?? obj;
        for (const [key, value] of Object.entries(source)) {
          if (!known.has(key)) continue;
          if (typeof value === "string" && value.trim()) {
            config[key as FirebaseWebConfigKey] = value.trim();
          } else if (typeof value === "number") {
            config[key as FirebaseWebConfigKey] = String(value);
          } else {
            ignored.push(key);
          }
        }
        return Object.keys(config).length
          ? { ok: true, config, ignored }
          : { ok: false, problem: "no_values" };
      }
    } catch {
      // Not JSON: read it as a JavaScript snippet below.
    }
  }

  // 2. JavaScript snippet: drop comments, then read `key: "literal"` pairs.
  const source = raw
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");

  const pair = /(?:^|[{,\s])["']?([A-Za-z]+)["']?\s*:\s*(?:(["'`])((?:\\.|(?!\2)[^\\\r\n])*)\2|([^,}\r\n]+))/g;
  let match: RegExpExecArray | null;
  let sawKnownKey = false;
  while ((match = pair.exec(source)) !== null) {
    const key = match[1];
    if (!known.has(key)) continue;
    sawKnownKey = true;
    const quote = match[2];
    const literal = match[3];
    if (quote && literal !== undefined && !(quote === "`" && literal.includes("${"))) {
      const value = literal.replace(/\\(["'`\\])/g, "$1").trim();
      if (value && config[key as FirebaseWebConfigKey] === undefined) {
        config[key as FirebaseWebConfigKey] = value;
      }
    } else if (/^\d+$/.test((match[4] ?? "").trim())) {
      config[key as FirebaseWebConfigKey] ??= (match[4] ?? "").trim();
    } else if (!ignored.includes(key)) {
      ignored.push(key);
    }
  }
  if (Object.keys(config).length) return { ok: true, config, ignored };
  return { ok: false, problem: sawKnownKey ? "not_literal" : "no_values" };
}

/** Push channel settings the edit form handles (all public; the backend may show them). */
export const PUSH_FORM_FIELDS = [
  "webApiKey",
  "webAppId",
  "webMessagingSenderId",
  "webAuthDomain",
  "webVapidKey",
  "webIconUrl",
  "androidChannelId",
] as const;
export type PushFormField = (typeof PUSH_FORM_FIELDS)[number];
export type PushFormValues = Record<PushFormField, string>;

/**
 * Without these four the backend's GET /notifications/web-push-config answers enabled:false
 * (webAuthDomain falls back to <projectId>.firebaseapp.com; the icon is optional).
 */
export const WEB_PUSH_REQUIRED = [
  "webApiKey",
  "webAppId",
  "webMessagingSenderId",
  "webVapidKey",
] as const satisfies readonly PushFormField[];
export type WebPushRequiredField = (typeof WEB_PUSH_REQUIRED)[number];

export type PushFieldProblem =
  | "too_long"
  | "api_key_format"
  /** The Web API Key field holds an app id (1:<sender>:web:<id>): the two values are swapped. */
  | "api_key_is_app_id"
  | "app_id_format"
  /** The Web App ID field holds an API key (AIza…): the two values are swapped. */
  | "app_id_is_api_key"
  | "app_id_not_web"
  | "sender_id_format"
  | "vapid_format"
  | "vapid_private"
  | "icon_url_https"
  | "auth_domain_format";

export type PushFormWarning =
  /** Web API Key and Web App ID hold each other's value: one click swaps them back. */
  | { kind: "api_key_app_id_swapped" }
  | { kind: "sender_id_mismatch"; appIdSender: string }
  | { kind: "auth_domain_project"; projectId: string }
  | { kind: "web_project_mismatch"; webProjectId: string; serverProjectId: string };

const API_KEY_RE = /^AIza[0-9A-Za-z_-]{35}$/;
const ANY_APP_ID_RE = /^1:\d+:(web|android|ios):[0-9a-f]+$/i;
const WEB_APP_ID_RE = /^1:\d+:web:[0-9a-f]+$/i;

/** Looks like a Firebase API key (AIza…, 39 characters). */
export function looksLikeFirebaseApiKey(value: string | null | undefined): boolean {
  return API_KEY_RE.test((value ?? "").trim());
}

/** Looks like a Firebase app id (1:<sender>:web|android|ios:<hex>). */
export function looksLikeFirebaseAppId(value: string | null | undefined): boolean {
  return ANY_APP_ID_RE.test((value ?? "").trim());
}

/** Web API Key and Web App ID hold each other's value (the audited mistake). */
export function webKeysSwapped(values: Pick<PushFormValues, "webApiKey" | "webAppId">): boolean {
  return looksLikeFirebaseAppId(values.webApiKey) && looksLikeFirebaseApiKey(values.webAppId);
}

/** Backend cleanSettings() refuses longer values. */
const SETTING_MAX = 500;

const present = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";

/** Bytes a base64url string decodes to (padding and whitespace ignored). */
function base64UrlBytes(value: string): number | null {
  const clean = value.replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]+$/.test(clean)) return null;
  return Math.floor((clean.length * 3) / 4);
}

/** The project number inside a Firebase app id (1:<number>:web:<hash>). */
export function senderIdFromAppId(appId: string): string | null {
  const m = /^1:(\d+):[a-z]+:[0-9a-f]+$/i.exec(appId.trim());
  return m ? m[1] : null;
}

/**
 * Checks what the admin typed. `errors` block saving (the value cannot work); `warnings` are shown
 * but saving is allowed; `missingWeb` lists the browser-push fields still empty.
 */
export function validatePushForm(
  values: PushFormValues,
  context: { projectId?: string | null; webProjectId?: string | null } = {}
): {
  errors: Partial<Record<PushFormField, PushFieldProblem>>;
  warnings: PushFormWarning[];
  missingWeb: WebPushRequiredField[];
} {
  const v = Object.fromEntries(
    PUSH_FORM_FIELDS.map((k) => [k, (values[k] ?? "").trim()])
  ) as PushFormValues;
  const errors: Partial<Record<PushFormField, PushFieldProblem>> = {};
  const warnings: PushFormWarning[] = [];

  for (const key of PUSH_FORM_FIELDS) {
    if (v[key].length > SETTING_MAX) errors[key] = "too_long";
  }

  if (v.webApiKey && !errors.webApiKey && !API_KEY_RE.test(v.webApiKey)) {
    errors.webApiKey = looksLikeFirebaseAppId(v.webApiKey) ? "api_key_is_app_id" : "api_key_format";
  }

  if (v.webAppId && !errors.webAppId) {
    if (looksLikeFirebaseApiKey(v.webAppId)) errors.webAppId = "app_id_is_api_key";
    else if (/^1:\d+:(android|ios):[0-9a-f]+$/i.test(v.webAppId)) errors.webAppId = "app_id_not_web";
    else if (!WEB_APP_ID_RE.test(v.webAppId)) errors.webAppId = "app_id_format";
  }

  if (webKeysSwapped(v)) warnings.push({ kind: "api_key_app_id_swapped" });

  if (
    v.webMessagingSenderId &&
    !errors.webMessagingSenderId &&
    !/^\d{5,20}$/.test(v.webMessagingSenderId)
  ) {
    errors.webMessagingSenderId = "sender_id_format";
  }

  if (v.webVapidKey && !errors.webVapidKey) {
    const key = v.webVapidKey.replace(/\s+/g, "");
    const bytes = base64UrlBytes(key);
    // The public key of the Web Push key pair: an uncompressed P-256 point, 65 bytes, "B…".
    if (bytes === 32) errors.webVapidKey = "vapid_private";
    else if (bytes !== 65 || !key.startsWith("B")) errors.webVapidKey = "vapid_format";
  }

  if (v.webIconUrl && !errors.webIconUrl && !/^https:\/\/\S+$/.test(v.webIconUrl)) {
    errors.webIconUrl = "icon_url_https";
  }

  if (
    v.webAuthDomain &&
    !errors.webAuthDomain &&
    !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(v.webAuthDomain)
  ) {
    errors.webAuthDomain = "auth_domain_format";
  }

  const appIdSender = !errors.webAppId && v.webAppId ? senderIdFromAppId(v.webAppId) : null;
  if (
    appIdSender &&
    v.webMessagingSenderId &&
    !errors.webMessagingSenderId &&
    appIdSender !== v.webMessagingSenderId
  ) {
    warnings.push({ kind: "sender_id_mismatch", appIdSender });
  }

  const projectId = (context.projectId ?? "").trim();
  if (
    projectId &&
    v.webAuthDomain &&
    !errors.webAuthDomain &&
    v.webAuthDomain.toLowerCase().endsWith(".firebaseapp.com") &&
    v.webAuthDomain.toLowerCase() !== `${projectId.toLowerCase()}.firebaseapp.com`
  ) {
    warnings.push({ kind: "auth_domain_project", projectId });
  }

  const webProjectId = (context.webProjectId ?? "").trim();
  if (projectId && webProjectId && webProjectId !== projectId) {
    warnings.push({ kind: "web_project_mismatch", webProjectId, serverProjectId: projectId });
  }

  const missingWeb = WEB_PUSH_REQUIRED.filter((k) => !v[k]);
  return { errors, warnings, missingWeb };
}

// ──────────────────────────────────────────────────────────────── Readiness

export type BrowserPushState =
  /** The websites get a config and may ask browsers for permission. */
  | "ready"
  /** Web fields are filled but the channel is switched off. */
  | "channel_off"
  /** Web fields are filled but the Firebase server credentials are not. */
  | "server_missing"
  /** A saved web value cannot work (swapped key and app id, wrong VAPID key, http icon …). */
  | "invalid"
  /** One or more of the four web fields is empty. */
  | "incomplete";

export interface PushReadiness {
  enabled: boolean;
  /** Firebase server credentials: apps (Android / iOS) and browsers both need these. */
  server: { configured: boolean; missing: string[]; unreadable: boolean };
  /**
   * Browser (web) push only. `invalid` lists saved web values that cannot work; a bad web config
   * never changes `server`, so it never says app push is down.
   */
  browser: {
    state: BrowserPushState;
    missing: WebPushRequiredField[];
    invalid: PushFormField[];
    problems: Partial<Record<PushFormField, PushFieldProblem>>;
    warnings: PushFormWarning[];
  };
}

/** The saved Push settings as the form's values (missing ones empty). */
export function pushFormFromSettings(settings: Record<string, unknown> | null | undefined): PushFormValues {
  const s = settings ?? {};
  return Object.fromEntries(
    PUSH_FORM_FIELDS.map((k) => [k, s[k] === null || s[k] === undefined ? "" : String(s[k])])
  ) as PushFormValues;
}

/**
 * Firebase server readiness (service account) apart from browser readiness (web config), as the
 * backend decides them: browser push is offered only when the channel is on, the server part is
 * complete and the four web fields are set (channel-config.service.ts webPushConfig()). The saved
 * web values are also checked here, so a swapped key / app id shows as "invalid" even though the
 * backend would hand it out.
 */
export function pushReadiness(
  view: Pick<NotificationChannelView, "isEnabled" | "settings" | "secretsSet" | "secretsUnreadable">
): PushReadiness {
  const settings = view.settings ?? {};
  const secrets = view.secretsSet ?? {};
  const unreadable = Boolean(view.secretsUnreadable);
  const missing = [
    ...PUSH_SERVER_SETTINGS.filter((k) => !present(settings[k])),
    ...PUSH_SERVER_SECRETS.filter((k) => unreadable || !secrets[k]),
  ];
  const serverConfigured = missing.length === 0;
  const webMissing = WEB_PUSH_REQUIRED.filter((k) => !present(settings[k]));
  const saved = validatePushForm(pushFormFromSettings(settings), {
    projectId: present(settings.projectId) ? String(settings.projectId) : null,
  });
  // Android Channel ID is an app setting, not part of the browser config.
  const problems = { ...saved.errors };
  delete problems.androidChannelId;
  const invalid = (Object.keys(problems) as PushFormField[]).filter((k) => present(settings[k]));
  const state: BrowserPushState = invalid.length
    ? "invalid"
    : webMissing.length
      ? "incomplete"
      : !serverConfigured
        ? "server_missing"
        : !view.isEnabled
          ? "channel_off"
          : "ready";
  return {
    enabled: Boolean(view.isEnabled),
    server: { configured: serverConfigured, missing, unreadable },
    browser: { state, missing: webMissing, invalid, problems, warnings: saved.warnings },
  };
}

// ──────────────────────────────────────────────────────── Delivery problems

export type NotificationIssue =
  | "no_device"
  | "all_devices_stale"
  | "invalid_token"
  | "sender_mismatch"
  | "invalid_credentials"
  | "push_off_inbox_only"
  | "channel_disabled"
  | "config_incomplete"
  | "provider_unreachable"
  | "provider_rejected"
  | "recipient_not_found"
  | "invalid_recipient"
  | "expired"
  | "campaign_cancelled"
  | "not_retryable";

const ISSUE_CODES: Record<string, NotificationIssue> = {
  NOTIFICATION_CHANNEL_OFF: "channel_disabled",
  NOTIFICATION_CHANNEL_INCOMPLETE: "config_incomplete",
  NOTIFICATION_SERVICE_ACCOUNT_INVALID: "invalid_credentials",
  NOTIFICATION_TEST_RECIPIENT: "recipient_not_found",
  NOTIFICATION_MESSAGE_NOT_RETRYABLE: "not_retryable",
};

/** Ordered: the first pattern that matches wins. Texts come from the backend's providers. */
const ISSUE_PATTERNS: [RegExp, NotificationIssue][] = [
  [/Push is off: saved in the notification list only/i, "push_off_inbox_only"],
  [/No app install or browser with notifications on/i, "no_device"],
  [/stopped taking notifications/i, "all_devices_stale"],
  [/SENDER_ID_MISMATCH|MismatchSenderId/i, "sender_mismatch"],
  [/device token is no longer valid|UNREGISTERED|registration-token-not-registered|invalid-registration-token/i, "invalid_token"],
  [
    /refused the credentials|refused the Firebase service account|private key could not be read|THIRD_PARTY_AUTH_ERROR|FCM_AUTH|FCM_KEY_INVALID|invalid_grant|\bEAUTH\b|Invalid login|authentication failed|Username and Password not accepted/i,
    "invalid_credentials",
  ],
  [/channel is switched off|CHANNEL_NOT_READY.*off/i, "channel_disabled"],
  [/provider is missing:|^Fill in .+ first\.?$|CHANNEL_NOT_READY/i, "config_incomplete"],
  [
    /could not be reached|did not answer in time|is busy|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNECTION|ESOCKET|\bTIMEOUT\b|\bNETWORK\b/i,
    "provider_unreachable",
  ],
  [/Nobody to send the test to|NO_RECIPIENT/i, "recipient_not_found"],
  [/\bEENVELOPE\b|Recipient address rejected|invalid number|invalid mobile/i, "invalid_recipient"],
  [/Expired before it could be sent/i, "expired"],
  [/campaign was cancelled/i, "campaign_cancelled"],
  [/refused the message|refused the request/i, "provider_rejected"],
];

/**
 * Turns a delivery error (a message's lastError, a test result's error, or an API error code) into
 * one known problem, so the screens can say what to do about it. null when nothing matches.
 */
export function classifyNotificationIssue(
  text?: string | null,
  code?: string | null
): NotificationIssue | null {
  if (code && ISSUE_CODES[code]) return ISSUE_CODES[code];
  const value = (text ?? "").trim();
  if (!value) return null;
  for (const [pattern, issue] of ISSUE_PATTERNS) if (pattern.test(value)) return issue;
  return null;
}

/**
 * Hides anything secret that a provider answer might echo back: private keys, device tokens,
 * OAuth access tokens, bearer tokens and JWTs. Safe to call on any text shown in the panel.
 */
export function redactSensitive(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
      "[private key hidden]"
    )
    .replace(/("private_key"\s*:\s*")(?:\\.|[^"\\])*(")/g, "$1[hidden]$2")
    .replace(/\b[A-Za-z0-9_-]{8,}:APA91[A-Za-z0-9_-]{20,}/g, "[device token hidden]")
    .replace(/\bAPA91[A-Za-z0-9_-]{40,}/g, "[device token hidden]")
    .replace(/\bya29\.[A-Za-z0-9._-]{20,}/g, "[access token hidden]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi, "Bearer [hidden]")
    .replace(
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
      "[token hidden]"
    )
    .replace(/[A-Za-z0-9_-]{120,}/g, "[long token hidden]");
}

// ─────────────────────────────────────────────────────────────── Recipients

export type RecipientType = "SELLER" | "CUSTOMER" | "RIDER" | "UNKNOWN";

/**
 * Who a logged message was for, from the fields the message log returns. The backend has no
 * recipient-type field or filter: push recipients are "user:<id>", "seller_user:<id>",
 * "rider:<id>" or "device:<id>"; SMS/email to a seller login carry sellerUserId.
 */
export function recipientTypeOf(
  message: {
    recipient: string;
    userId?: string | null;
    sellerUserId?: string | null;
    riderId?: string | null;
    campaignId?: string | null;
    trigger?: string | null;
  },
  triggerAudience?: (trigger: string) => string | undefined
): RecipientType {
  const recipient = message.recipient ?? "";
  if (message.sellerUserId || recipient.startsWith("seller_user:")) return "SELLER";
  if (message.riderId || recipient.startsWith("rider:")) return "RIDER";
  if (
    message.userId ||
    message.campaignId ||
    recipient.startsWith("user:") ||
    recipient.startsWith("device:")
  ) {
    return "CUSTOMER";
  }
  const audience = message.trigger ? triggerAudience?.(message.trigger) : undefined;
  if (audience === "SELLER" || audience === "CUSTOMER" || audience === "RIDER") return audience;
  return "UNKNOWN";
}

/** "user:0193…" → { kind: "customer_app", id: "0193…" }; phones and emails stay as they are. */
export function describeRecipient(recipient: string): {
  kind: "customer_app" | "seller_login" | "rider_app" | "guest_device" | "address";
  value: string;
} {
  const r = recipient ?? "";
  if (r.startsWith("user:")) return { kind: "customer_app", value: r.slice(5) };
  if (r.startsWith("seller_user:")) return { kind: "seller_login", value: r.slice(12) };
  if (r.startsWith("rider:")) return { kind: "rider_app", value: r.slice(6) };
  if (r.startsWith("device:")) return { kind: "guest_device", value: r.slice(7) };
  return { kind: "address", value: r };
}

// ──────────────────────────────────────────────────────────────── Retrying

export type RetryState =
  | "manual"
  | "auto_scheduled"
  | "queued"
  | "in_progress"
  | "delivered"
  | "otp_never";

const MANUAL_RETRY = new Set<NotificationStatus>(["FAILED", "CANCELLED", "SKIPPED"]);

/** Mirrors notification-queue.service.ts retry(): FAILED / CANCELLED / SKIPPED, never OTP. */
export function retryStateOf(message: {
  status: NotificationStatus;
  category: NotificationCategory;
  attempts: number;
}): RetryState {
  if (message.category === "OTP") return "otp_never";
  if (MANUAL_RETRY.has(message.status)) return "manual";
  if (message.status === "SENDING") return "in_progress";
  if (message.status === "SENT") return "delivered";
  return message.attempts > 0 ? "auto_scheduled" : "queued";
}

// ──────────────────────────────────────────────────────── Templates & links

/** Variables every automation message may use besides its trigger's (backend GLOBAL_VARIABLES). */
export const GLOBAL_TEMPLATE_VARIABLES = ["unsubscribeUrl"] as const;

const VAR_NAME = "[a-zA-Z][a-zA-Z0-9_]*";

/** Every {{name}}, {{#name}}, {{^name}}, {{/name}} in the texts, as the backend lists them. */
export function templateVariablesOf(...texts: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  const tag = new RegExp(`\\{\\{\\s*[#^/]?\\s*(${VAR_NAME})\\s*\\}\\}`, "g");
  for (const text of texts) for (const m of (text ?? "").matchAll(tag)) out.add(m[1]);
  return [...out];
}

export type TemplateSyntaxIssue =
  | { kind: "unclosed_section"; name: string }
  | { kind: "bad_tag"; tag: string };

/**
 * Problems the backend refuses on save (unclosed {{#x}}) or prints as-is ({{ order-id }},
 * a lone "{{"). Shown live in the editor before saving.
 */
export function templateSyntaxIssues(text: string | null | undefined): TemplateSyntaxIssue[] {
  const value = text ?? "";
  const issues: TemplateSyntaxIssue[] = [];
  const open = new Map<string, number>();
  for (const m of value.matchAll(new RegExp(`\\{\\{\\s*([#^/])\\s*(${VAR_NAME})\\s*\\}\\}`, "g"))) {
    open.set(m[2], (open.get(m[2]) ?? 0) + (m[1] === "/" ? -1 : 1));
  }
  for (const [name, n] of open) if (n !== 0) issues.push({ kind: "unclosed_section", name });

  const valid = new RegExp(`^\\{\\{\\s*[#^/]?\\s*${VAR_NAME}\\s*\\}\\}$`);
  for (const m of value.matchAll(/\{\{[^{}]*\}\}|\{\{[^{}]*$|\{\{(?=[^}]*\{\{)/g)) {
    if (!valid.test(m[0])) issues.push({ kind: "bad_tag", tag: m[0].slice(0, 40) });
  }
  return issues;
}

/** Variables a template uses that the trigger does not fill: they render empty. */
export function variablesMissingForTrigger(
  used: readonly string[],
  trigger: Pick<NotificationTrigger, "variables"> | null | undefined
): string[] {
  if (!trigger) return [];
  const known = new Set<string>([...trigger.variables, ...GLOBAL_TEMPLATE_VARIABLES]);
  return used.filter((v) => !known.has(v));
}

export type LinkKind = "none" | "web" | "seller_panel" | "rider_app" | "customer_app" | "invalid";

/**
 * Where a push link opens. Paths are app screens: seller panel paths start with /seller/, rider
 * app trips with /trips/, anything else is a customer app / website path. The backend accepts a
 * link that starts with / or http(s)://.
 */
export function classifyNotificationLink(link: string | null | undefined): LinkKind {
  const value = (link ?? "").trim();
  if (!value) return "none";
  // {{ orderId }} may hold spaces; only the text around the tags has to be a path or URL.
  const probe = value.replace(/\{\{[^{}]*\}\}/g, "x");
  if (/^https?:\/\/\S+$/i.test(probe)) return "web";
  if (!probe.startsWith("/") || /\s/.test(probe)) return "invalid";
  if (value === "/seller" || value.startsWith("/seller/")) return "seller_panel";
  if (value.startsWith("/trips/")) return "rider_app";
  return "customer_app";
}

/** A seller trigger whose push opens a customer screen (or the other way round). */
export function linkAudienceMismatch(kind: LinkKind, audience: string | null | undefined): boolean {
  if (!audience) return false;
  if (audience === "SELLER") return kind === "customer_app" || kind === "rider_app";
  if (audience === "CUSTOMER") return kind === "seller_panel" || kind === "rider_app";
  if (audience === "RIDER") return kind === "seller_panel" || kind === "customer_app";
  return false;
}

/** Devanagari letters: Hindi text (SMS goes as Unicode, 70 characters a part). */
export function hasDevanagari(text: string | null | undefined): boolean {
  return /[\u0900-\u097F]/.test(text ?? "");
}

/** Minutes the automation form offers as one click; any 0–43,200 can be typed. */
export const DELAY_PRESETS = [0, 15, 30, 60, 120, 360, 720, 1440] as const;
export const MAX_DELAY_MINUTES = 43_200;
/** Backend MIN_CART_DELAY_MINUTES: a bag counts as left only after this long. */
export const MIN_CART_DELAY_MINUTES = 30;

/** A 10-digit Indian mobile from "+91 98765 43210" and the like (lib/indian-mobile.ts). */
export { maskIndianMobile, normalizeIndianMobile };

export function isEmailAddress(value: string): boolean {
  const v = (value ?? "").trim();
  return v.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

// ─────────────────────────────────────────────────────────── Channel saving

/** Settings the edit form may send per channel (backend KNOWN_FIELDS, minus server-only ones). */
export const CHANNEL_FORM_SETTINGS: Record<NotificationChannel, readonly string[]> = {
  SMS: ["senderId", "entityId", "baseUrl"],
  EMAIL: ["host", "port", "secure", "username", "fromEmail", "fromName", "replyTo"],
  PUSH: PUSH_FORM_FIELDS,
};

/** Never sent from the form: they come only from the uploaded service account file. */
const PUSH_FILE_ONLY = new Set(["projectId", "clientEmail", "privateKey"]);

export interface ChannelFormState {
  isEnabled: boolean;
  maxPerMinute: number;
  /** Every field the form shows, as typed (strings, numbers, flags). */
  settings: Record<string, unknown>;
  /** Write-only fields: only the ones the admin typed something into. */
  secrets: Record<string, string>;
  /** Push: the text of a newly chosen, checked service account file. */
  serviceAccountJson?: string | null;
}

/** How the backend's cleanSettings() stores a value: trimmed text or null, numbers, flags. */
function normalizeSetting(key: string, value: unknown): unknown {
  if (key === "port") {
    const n = Number(value);
    return Number.isFinite(n) && String(value ?? "").trim() !== "" ? n : null;
  }
  if (key === "secure") return value === true || value === "true";
  if (value === null || value === undefined) return null;
  const text = key === "webVapidKey" ? String(value).replace(/\s+/g, "") : String(value).trim();
  return text === "" ? null : text;
}

/**
 * The PUT /admin/notifications/channels/:channel body for what the admin deliberately changed:
 * the switch and rate only when they differ, settings only where the stored value differs, secrets
 * only when something was typed (an empty secret field keeps the saved one), and the service
 * account file only when a new one was chosen. Push never sends projectId / clientEmail /
 * privateKey here, so a web-only change keeps the saved Firebase credentials.
 */
export function buildChannelSave(
  channel: NotificationChannel,
  saved: Pick<NotificationChannelView, "isEnabled" | "maxPerMinute" | "settings">,
  form: ChannelFormState
): { payload: SaveChannelInput; changed: string[] } {
  const payload: SaveChannelInput = {};
  const changed: string[] = [];
  if (form.isEnabled !== saved.isEnabled) {
    payload.isEnabled = form.isEnabled;
    changed.push("isEnabled");
  }
  if (form.maxPerMinute !== saved.maxPerMinute) {
    payload.maxPerMinute = form.maxPerMinute;
    changed.push("maxPerMinute");
  }

  const settings: Record<string, unknown> = {};
  for (const key of CHANNEL_FORM_SETTINGS[channel]) {
    if (!(key in form.settings)) continue;
    if (channel === "PUSH" && PUSH_FILE_ONLY.has(key)) continue;
    const next = normalizeSetting(key, form.settings[key]);
    const before = normalizeSetting(key, saved.settings?.[key]);
    if (next !== before) {
      settings[key] = next;
      changed.push(`settings.${key}`);
    }
  }
  if (Object.keys(settings).length) payload.settings = settings;

  const secrets: Record<string, string> = {};
  for (const [key, value] of Object.entries(form.secrets ?? {})) {
    if (channel === "PUSH" && PUSH_FILE_ONLY.has(key)) continue;
    const text = key === "password" ? String(value ?? "") : String(value ?? "").trim();
    if (text) {
      secrets[key] = text;
      changed.push(`secrets.${key}`);
    }
  }
  if (Object.keys(secrets).length) payload.secrets = secrets;

  if (channel === "PUSH" && form.serviceAccountJson && form.serviceAccountJson.trim()) {
    payload.serviceAccountJson = form.serviceAccountJson;
    changed.push("serviceAccountJson");
  }
  return { payload, changed };
}

// ───────────────────────────────────────────────────────── Channel states

export type LastTestState = "never" | "passed" | "failed";

/**
 * The last channel test, apart from what it says about devices. A passed push test means Firebase
 * accepted the message for at least one install; it does not prove the phone showed it.
 */
export function lastTestOutcome(
  view: Pick<NotificationChannelView, "channel" | "lastTestedAt" | "lastTestError">
): { test: LastTestState; device: "unknown" | "accepted" | "none"; issue: NotificationIssue | null } {
  if (!view.lastTestedAt) return { test: "never", device: "unknown", issue: null };
  if (!view.lastTestError) {
    return { test: "passed", device: view.channel === "PUSH" ? "accepted" : "unknown", issue: null };
  }
  const issue = classifyNotificationIssue(view.lastTestError);
  const none = issue === "no_device" || issue === "all_devices_stale" || issue === "invalid_token";
  return { test: "failed", device: view.channel === "PUSH" && none ? "none" : "unknown", issue };
}

/** SMS needs these secrets (backend REQUIRED_FIELDS for SmartTech). */
export const SMS_REQUIRED_SECRETS = ["username", "password"] as const;
export const SMS_REQUIRED_SETTINGS = ["senderId", "entityId"] as const;

export type OtpTemplateState = "ready" | "missing" | "inactive" | "no_dlt" | "unknown";

export interface SmsReadiness {
  enabled: boolean;
  /** Settings / secrets the channel still needs (from the server's `missing`, plus our check). */
  missing: string[];
  credentialsSaved: boolean;
  otpTemplate: OtpTemplateState;
  /**
   * Sign-in codes can go out: the channel is on, nothing is missing and the built-in OTP SMS is
   * active with its DLT id. When false, every OTP request fails with OTP_DELIVERY_UNAVAILABLE:
   * there is no other channel.
   */
  otpDeliveryAvailable: boolean;
}

export function smsReadiness(
  view: Pick<NotificationChannelView, "isEnabled" | "settings" | "secretsSet" | "secretsUnreadable" | "missing">,
  otpTemplate: { isActive: boolean; dltTemplateId: string | null } | null | undefined
): SmsReadiness {
  const settings = view.settings ?? {};
  const secrets = view.secretsSet ?? {};
  const unreadable = Boolean(view.secretsUnreadable);
  const missing = [
    ...new Set([
      ...(view.missing ?? []),
      ...SMS_REQUIRED_SETTINGS.filter((k) => !present(settings[k])),
      ...SMS_REQUIRED_SECRETS.filter((k) => unreadable || !secrets[k]),
    ]),
  ];
  const credentialsSaved = SMS_REQUIRED_SECRETS.every((k) => secrets[k]) && !unreadable;
  const tplState: OtpTemplateState =
    otpTemplate === undefined
      ? "unknown"
      : otpTemplate === null
        ? "missing"
        : !otpTemplate.isActive
          ? "inactive"
          : !present(otpTemplate.dltTemplateId)
            ? "no_dlt"
            : "ready";
  return {
    enabled: Boolean(view.isEnabled),
    missing,
    credentialsSaved,
    otpTemplate: tplState,
    otpDeliveryAvailable:
      Boolean(view.isEnabled) && missing.length === 0 && (tplState === "ready" || tplState === "unknown"),
  };
}

// ───────────────────────────────────────────────────────────── Test targets

export type PushTestTarget = "customer" | "seller" | "rider";

/**
 * The agreed `riderPhone` test target is not in the backend's ChannelTestDto yet, and the API
 * silently drops unknown fields (ValidationPipe whitelist without forbidNonWhitelisted): a rider
 * test would quietly look for a customer instead. Keep it off until the backend accepts it.
 */
export const RIDER_PUSH_TEST_SUPPORTED = false;

export type TestTargetProblem = "invalid_phone" | "invalid_email" | "unsupported_target";

/**
 * The test body: exactly one recipient field, picked by the channel and (for push) the selected
 * target. Values typed under other targets are never sent.
 */
export function buildTestTarget(
  channel: NotificationChannel,
  target: PushTestTarget,
  values: { phone?: string; email?: string; sellerEmail?: string; riderPhone?: string },
  support: { rider: boolean } = { rider: RIDER_PUSH_TEST_SUPPORTED }
): { ok: true; payload: ChannelTestInput } | { ok: false; problem: TestTargetProblem } {
  if (channel === "SMS") {
    const mobile = normalizeIndianMobile(values.phone ?? "");
    return mobile ? { ok: true, payload: { phone: mobile } } : { ok: false, problem: "invalid_phone" };
  }
  if (channel === "EMAIL") {
    const email = (values.email ?? "").trim();
    return isEmailAddress(email)
      ? { ok: true, payload: { email } }
      : { ok: false, problem: "invalid_email" };
  }
  if (target === "seller") {
    const email = (values.sellerEmail ?? "").trim();
    return isEmailAddress(email)
      ? { ok: true, payload: { sellerEmail: email } }
      : { ok: false, problem: "invalid_email" };
  }
  if (target === "rider") {
    if (!support.rider) return { ok: false, problem: "unsupported_target" };
    const mobile = normalizeIndianMobile(values.riderPhone ?? "");
    return mobile
      ? { ok: true, payload: { riderPhone: mobile } }
      : { ok: false, problem: "invalid_phone" };
  }
  const mobile = normalizeIndianMobile(values.phone ?? "");
  return mobile ? { ok: true, payload: { phone: mobile } } : { ok: false, problem: "invalid_phone" };
}

/**
 * What a provider's "sent" means. SMS / email: the provider accepted it. Push: Firebase (FCM)
 * accepted it for at least one install; whether the phone or browser showed it is not reported.
 */
export function deliveryMeaning(
  channel: NotificationChannel,
  status: NotificationStatus
): "provider_accepted" | "fcm_accepted" | "not_sent" | "in_progress" {
  if (status === "SENT") return channel === "PUSH" ? "fcm_accepted" : "provider_accepted";
  if (status === "PENDING" || status === "SENDING") return "in_progress";
  return "not_sent";
}

// ────────────────────────────────────────────────────────────── Automations

/** Seller deadline triggers: timing comes from the SLA reminders screen, never from a delay. */
export const SLA_TRIGGERS = [
  "SELLER_ORDER_ACCEPTANCE_REMINDER",
  "SELLER_PACKING_REMINDER",
  "SELLER_DISPATCH_REMINDER",
  "SELLER_SLA_BREACHED",
] as const;

export function isSlaTrigger(trigger: string | null | undefined): boolean {
  return (SLA_TRIGGERS as readonly string[]).includes(trigger ?? "");
}

/** How an automation's timing works for a trigger. */
export function delayPolicy(trigger: string | null | undefined):
  | { mode: "sla" }
  | { mode: "delay"; min: number; max: number } {
  if (isSlaTrigger(trigger)) return { mode: "sla" };
  return {
    mode: "delay",
    min: trigger === "CART_ABANDONED" ? MIN_CART_DELAY_MINUTES : 0,
    max: MAX_DELAY_MINUTES,
  };
}

/** Who gets a SELLER trigger: the owner always, plus logins with `permission`. */
export function sellerRecipients(trigger: Pick<NotificationTrigger, "audience" | "sellerPermission" | "preference">):
  | null
  | { owner: true; permission: string | null; preference: string | null } {
  if (trigger.audience !== "SELLER") return null;
  return {
    owner: true,
    permission: trigger.sellerPermission ?? null,
    preference: trigger.preference ?? null,
  };
}

export interface AutomationFormState {
  name: string;
  /** As typed; ignored for SLA triggers. */
  delayMinutes: string;
  slots: Record<NotificationChannel, string>;
  isActive: boolean;
}

export type AutomationFormProblem =
  | "name_required"
  | "delay_range"
  | "cart_delay_min"
  | "no_template"
  | "otp_template";

type SlotField = "smsTemplateId" | "emailTemplateId" | "pushTemplateId";
const SLOT_OF: Record<NotificationChannel, SlotField> = {
  SMS: "smsTemplateId",
  EMAIL: "emailTemplateId",
  PUSH: "pushTemplateId",
};

/**
 * Checks the automation form and builds the request body.
 * - SLA triggers never send a positive delay: nothing on create (the backend default is 0), and
 *   0 on edit only to repair a stored non-zero delay.
 * - On edit only the fields that changed are sent, so another admin's template choices are not
 *   overwritten, and nothing is switched on unless the admin turned the switch on.
 * - A template that is an OTP template (or uses {{otp}}) blocks saving, even when it was already
 *   stored or cached.
 */
export function buildAutomationBody(
  trigger: string,
  form: AutomationFormState,
  original:
    | (Pick<NotificationAutomation, "name" | "delayMinutes" | "isActive"> & {
        slots: Record<NotificationChannel, string>;
      })
    | null,
  restricted: (templateId: string) => boolean
):
  | { ok: true; body: UpdateAutomationInput; changed: string[] }
  | { ok: false; errors: Partial<Record<"name" | "delayMinutes" | SlotField, AutomationFormProblem>> } {
  const errors: Partial<Record<"name" | "delayMinutes" | SlotField, AutomationFormProblem>> = {};
  const name = form.name.trim();
  if (!name) errors.name = "name_required";

  const policy = delayPolicy(trigger);
  let delay: number | undefined;
  if (policy.mode === "delay") {
    const text = form.delayMinutes.trim();
    const n = /^\d+$/.test(text) ? Number(text) : NaN;
    if (!Number.isInteger(n) || n < 0 || n > policy.max) errors.delayMinutes = "delay_range";
    else if (n < policy.min) errors.delayMinutes = "cart_delay_min";
    else delay = n;
  }

  const channels: NotificationChannel[] = ["SMS", "EMAIL", "PUSH"];
  if (!channels.some((c) => form.slots[c])) errors.smsTemplateId = "no_template";
  for (const c of channels) {
    const id = form.slots[c];
    if (id && restricted(id)) errors[SLOT_OF[c]] = "otp_template";
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  const body: UpdateAutomationInput = {};
  const changed: string[] = [];
  const set = <K extends keyof UpdateAutomationInput>(key: K, value: UpdateAutomationInput[K]) => {
    body[key] = value;
    changed.push(key);
  };

  if (!original) {
    set("name", name);
    if (policy.mode === "delay") set("delayMinutes", delay);
    for (const c of channels) set(SLOT_OF[c], form.slots[c] || null);
    set("isActive", form.isActive);
    return { ok: true, body, changed };
  }

  if (name !== original.name) set("name", name);
  if (policy.mode === "sla") {
    if (original.delayMinutes !== 0) set("delayMinutes", 0);
  } else if (delay !== original.delayMinutes) {
    set("delayMinutes", delay);
  }
  for (const c of channels) {
    if ((form.slots[c] || "") !== (original.slots[c] || "")) set(SLOT_OF[c], form.slots[c] || null);
  }
  if (form.isActive !== original.isActive) set("isActive", form.isActive);
  return { ok: true, body, changed };
}

// ───────────────────────────────────────────────────────────── Message log

export interface MessageFilters {
  channel: string;
  status: string;
  category: string;
  /** Trigger keys. The backend takes one; see MESSAGE_FILTER_SUPPORT.multipleTriggers. */
  triggers: string[];
  /** CUSTOMER / SELLER / RIDER. Needs backend support (MESSAGE_FILTER_SUPPORT.recipientType). */
  recipientType: string;
  campaignId: string;
  automationId: string;
  q: string;
  /** yyyy-mm-dd (IST). */
  from: string;
  to: string;
}

export const EMPTY_MESSAGE_FILTERS: MessageFilters = {
  channel: "",
  status: "",
  category: "",
  triggers: [],
  recipientType: "",
  campaignId: "",
  automationId: "",
  q: "",
  from: "",
  to: "",
};

/**
 * What GET /admin/notifications/messages accepts today (MessageListQueryDto): one `trigger`, no
 * `recipientType`. Unknown query fields are silently dropped by the API, so sending them would
 * look filtered while returning everything: they stay off until the backend supports them.
 */
export const MESSAGE_FILTER_SUPPORT = { recipientType: false, multipleTriggers: false } as const;

export function hasMessageFilters(f: MessageFilters): boolean {
  return Boolean(
    f.channel ||
      f.status ||
      f.category ||
      f.triggers.length ||
      f.recipientType ||
      f.campaignId ||
      f.automationId ||
      f.q.trim() ||
      f.from ||
      f.to
  );
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The list request for the filters, applied by the server across all pages (never by filtering
 * the page on screen). Filters the backend cannot apply are left out, never faked.
 */
export function buildMessageListQuery(
  f: MessageFilters,
  page: number,
  limit: number,
  support: { recipientType: boolean; multipleTriggers: boolean } = MESSAGE_FILTER_SUPPORT
): Record<string, string | number | string[]> {
  const query: Record<string, string | number | string[]> = { page, limit };
  if (f.channel) query.channel = f.channel;
  if (f.status) query.status = f.status;
  if (f.category) query.category = f.category;
  if (f.triggers.length === 1) query.trigger = f.triggers[0];
  else if (f.triggers.length > 1 && support.multipleTriggers) query.trigger = [...f.triggers];
  if (f.recipientType && support.recipientType) query.recipientType = f.recipientType;
  if (f.campaignId && UUID_RE.test(f.campaignId)) query.campaignId = f.campaignId;
  if (f.automationId && UUID_RE.test(f.automationId)) query.automationId = f.automationId;
  if (f.q.trim()) query.q = f.q.trim();
  const rangeOk = !(f.from && f.to && f.from > f.to);
  if (f.from && rangeOk) query.from = `${f.from}T00:00:00+05:30`;
  if (f.to && rangeOk) query.to = `${f.to}T23:59:59+05:30`;
  return query;
}

/** Message stats take only `days`: list filters never change the totals. */
export function buildMessageStatsQuery(days: number): { days: number } {
  return { days: Math.min(90, Math.max(1, Math.floor(days) || 7)) };
}
