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
  NotificationCategory,
  NotificationChannelView,
  NotificationStatus,
  NotificationTrigger,
} from "@/types/notifications";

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
  | "app_id_format"
  | "app_id_not_web"
  | "sender_id_format"
  | "vapid_format"
  | "vapid_private"
  | "icon_url_https"
  | "auth_domain_format";

export type PushFormWarning =
  | { kind: "sender_id_mismatch"; appIdSender: string }
  | { kind: "auth_domain_project"; projectId: string }
  | { kind: "web_project_mismatch"; webProjectId: string; serverProjectId: string };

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

  if (v.webApiKey && !errors.webApiKey && !/^AIza[0-9A-Za-z_-]{35}$/.test(v.webApiKey)) {
    errors.webApiKey = "api_key_format";
  }

  if (v.webAppId && !errors.webAppId) {
    if (/^1:\d+:(android|ios):[0-9a-f]+$/i.test(v.webAppId)) errors.webAppId = "app_id_not_web";
    else if (!/^1:\d+:web:[0-9a-f]+$/i.test(v.webAppId)) errors.webAppId = "app_id_format";
  }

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
  /** One or more of the four web fields is empty. */
  | "incomplete";

export interface PushReadiness {
  enabled: boolean;
  server: { configured: boolean; missing: string[]; unreadable: boolean };
  browser: { state: BrowserPushState; missing: WebPushRequiredField[] };
}

/**
 * Firebase server readiness (service account) apart from browser readiness (web config), as the
 * backend decides them: browser push is offered only when the channel is on, the server part is
 * complete and the four web fields are set (channel-config.service.ts webPushConfig()).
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
  const state: BrowserPushState = webMissing.length
    ? "incomplete"
    : !serverConfigured
      ? "server_missing"
      : !view.isEnabled
        ? "channel_off"
        : "ready";
  return {
    enabled: Boolean(view.isEnabled),
    server: { configured: serverConfigured, missing, unreadable },
    browser: { state, missing: webMissing },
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

/** A 10-digit Indian mobile from "+91 98765 43210" and the like; null when it is not one. */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  const last10 =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(last10) ? last10 : null;
}

export function isEmailAddress(value: string): boolean {
  const v = (value ?? "").trim();
  return v.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}
