import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAutomationBody,
  buildChannelSave,
  buildMessageListQuery,
  buildMessageStatsQuery,
  buildTestTarget,
  classifyNotificationIssue,
  classifyNotificationLink,
  delayPolicy,
  deliveryMeaning,
  describeRecipient,
  EMPTY_MESSAGE_FILTERS,
  hasDevanagari,
  hasMessageFilters,
  inspectServiceAccountJson,
  isEmailAddress,
  isSlaTrigger,
  lastTestOutcome,
  linkAudienceMismatch,
  looksLikeFirebaseApiKey,
  looksLikeFirebaseAppId,
  MESSAGE_FILTER_SUPPORT,
  normalizeIndianMobile,
  parseFirebaseWebConfig,
  pushFormFromSettings,
  pushReadiness,
  recipientTypeOf,
  redactSensitive,
  retryStateOf,
  RIDER_PUSH_TEST_SUPPORTED,
  sellerRecipients,
  senderIdFromAppId,
  SLA_TRIGGERS,
  smsReadiness,
  templateSyntaxIssues,
  templateVariablesOf,
  validatePushForm,
  variablesMissingForTrigger,
  webKeysSwapped,
  type PushFormValues,
} from "../notification-rules";

// Test fixtures only: shaped like real values, not real credentials.
const FAKE_KEY = "-----BEGIN PRIVATE KEY-----\\nMIIEv-not-a-real-key\\n-----END PRIVATE KEY-----\\n";
const serviceAccount = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    type: "service_account",
    project_id: "brand2ship-demo",
    private_key_id: "abc123",
    private_key: FAKE_KEY,
    client_email: "firebase-adminsdk-x1@brand2ship-demo.iam.gserviceaccount.com",
    ...over,
  });

const API_KEY = "AIza" + "B".repeat(35);
const VAPID = "B" + "x".repeat(86); // 87 base64url chars = 65 bytes
const emptyPush = (): PushFormValues => ({
  webApiKey: "",
  webAppId: "",
  webMessagingSenderId: "",
  webAuthDomain: "",
  webVapidKey: "",
  webIconUrl: "",
  androidChannelId: "",
});

describe("inspectServiceAccountJson", () => {
  it("accepts a service account and never returns the private key", () => {
    const result = inspectServiceAccountJson(serviceAccount());
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.summary, {
      projectId: "brand2ship-demo",
      clientEmail: "firebase-adminsdk-x1@brand2ship-demo.iam.gserviceaccount.com",
      privateKeyId: "abc123",
    });
    assert.deepEqual(result.warnings, []);
    assert.equal(JSON.stringify(result).includes("PRIVATE KEY"), false);
  });

  it("names what is wrong with other files", () => {
    assert.deepEqual(inspectServiceAccountJson(""), { ok: false, problem: "empty" });
    assert.deepEqual(inspectServiceAccountJson("{oops"), { ok: false, problem: "not_json" });
    assert.deepEqual(inspectServiceAccountJson("[1]"), { ok: false, problem: "not_object" });
    assert.deepEqual(
      inspectServiceAccountJson(JSON.stringify({ project_info: {}, client: [] })),
      { ok: false, problem: "not_service_account" }
    );
    assert.deepEqual(inspectServiceAccountJson(serviceAccount({ project_id: "" })), {
      ok: false,
      problem: "missing_project_id",
    });
    assert.deepEqual(inspectServiceAccountJson(serviceAccount({ client_email: null })), {
      ok: false,
      problem: "missing_client_email",
    });
    assert.deepEqual(inspectServiceAccountJson(serviceAccount({ private_key: "xyz" })), {
      ok: false,
      problem: "missing_private_key",
    });
    assert.deepEqual(inspectServiceAccountJson("x".repeat(70 * 1024)), {
      ok: false,
      problem: "too_large",
    });
  });

  it("warns about an unusual client email", () => {
    const result = inspectServiceAccountJson(serviceAccount({ client_email: "me@gmail.com" }));
    assert.equal(result.ok, true);
    if (result.ok) assert.deepEqual(result.warnings, ["client_email_domain"]);
  });
});

describe("parseFirebaseWebConfig", () => {
  it("reads plain JSON and a nested firebaseConfig", () => {
    const plain = parseFirebaseWebConfig(
      JSON.stringify({ apiKey: API_KEY, appId: "1:123456:web:abc", messagingSenderId: 123456 })
    );
    assert.deepEqual(plain, {
      ok: true,
      config: { apiKey: API_KEY, appId: "1:123456:web:abc", messagingSenderId: "123456" },
      ignored: [],
    });
    const nested = parseFirebaseWebConfig(JSON.stringify({ firebaseConfig: { projectId: "p1" } }));
    assert.equal(nested.ok && nested.config.projectId, "p1");
  });

  it("reads the console's JavaScript snippet without running it", () => {
    const snippet = `
      // Import the functions you need from the SDKs you need
      import { initializeApp } from "firebase/app";
      /* apiKey: "commented-out" */
      const firebaseConfig = {
        apiKey: "${API_KEY}",
        authDomain: 'brand2ship-demo.firebaseapp.com',
        projectId: "brand2ship-demo",
        storageBucket: "brand2ship-demo.firebasestorage.app",
        messagingSenderId: "123456789012",
        appId: "1:123456789012:web:0a1b2c3d4e5f",
        measurementId: process.env.MEASUREMENT_ID
      };
      const app = initializeApp(firebaseConfig);
      alert("should never run");
    `;
    const result = parseFirebaseWebConfig(snippet);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.config.apiKey, API_KEY);
    assert.equal(result.config.authDomain, "brand2ship-demo.firebaseapp.com");
    assert.equal(result.config.appId, "1:123456789012:web:0a1b2c3d4e5f");
    assert.equal(result.config.messagingSenderId, "123456789012");
    assert.equal(result.config.measurementId, undefined);
    assert.deepEqual(result.ignored, ["measurementId"]);
  });

  it("refuses template literals with expressions and text without config", () => {
    assert.deepEqual(parseFirebaseWebConfig("apiKey: `${window.key}`"), {
      ok: false,
      problem: "not_literal",
    });
    assert.deepEqual(parseFirebaseWebConfig("hello world"), { ok: false, problem: "no_values" });
    assert.deepEqual(parseFirebaseWebConfig("   "), { ok: false, problem: "empty" });
  });
});

describe("validatePushForm", () => {
  it("passes a complete, consistent web config", () => {
    const result = validatePushForm(
      {
        ...emptyPush(),
        webApiKey: API_KEY,
        webAppId: "1:123456789012:web:0a1b2c",
        webMessagingSenderId: "123456789012",
        webAuthDomain: "brand2ship-demo.firebaseapp.com",
        webVapidKey: VAPID,
        webIconUrl: "https://cdn.example.com/icon.png",
      },
      { projectId: "brand2ship-demo", webProjectId: "brand2ship-demo" }
    );
    assert.deepEqual(result, { errors: {}, warnings: [], missingWeb: [] });
  });

  it("lists the empty browser-push fields", () => {
    assert.deepEqual(validatePushForm(emptyPush()).missingWeb, [
      "webApiKey",
      "webAppId",
      "webMessagingSenderId",
      "webVapidKey",
    ]);
  });

  it("flags values that cannot work", () => {
    const { errors } = validatePushForm({
      ...emptyPush(),
      webApiKey: "abc",
      webAppId: "1:123:android:abc",
      webMessagingSenderId: "12ab",
      webAuthDomain: "https://x.firebaseapp.com",
      webVapidKey: "x".repeat(43),
      webIconUrl: "http://example.com/icon.png",
    });
    assert.deepEqual(errors, {
      webApiKey: "api_key_format",
      webAppId: "app_id_not_web",
      webMessagingSenderId: "sender_id_format",
      webAuthDomain: "auth_domain_format",
      webVapidKey: "vapid_private",
      webIconUrl: "icon_url_https",
    });
    assert.equal(
      validatePushForm({ ...emptyPush(), webVapidKey: "B" + "x".repeat(20) }).errors.webVapidKey,
      "vapid_format"
    );
    assert.equal(
      validatePushForm({ ...emptyPush(), androidChannelId: "x".repeat(501) }).errors
        .androidChannelId,
      "too_long"
    );
  });

  it("warns when the parts belong to different projects", () => {
    const { warnings } = validatePushForm(
      {
        ...emptyPush(),
        webAppId: "1:111111:web:abc",
        webMessagingSenderId: "222222",
        webAuthDomain: "other-project.firebaseapp.com",
      },
      { projectId: "brand2ship-demo", webProjectId: "other-project" }
    );
    assert.deepEqual(warnings, [
      { kind: "sender_id_mismatch", appIdSender: "111111" },
      { kind: "auth_domain_project", projectId: "brand2ship-demo" },
      { kind: "web_project_mismatch", webProjectId: "other-project", serverProjectId: "brand2ship-demo" },
    ]);
    assert.equal(senderIdFromAppId("1:42:web:ff"), "42");
    assert.equal(senderIdFromAppId("nope"), null);
  });
});

describe("pushReadiness", () => {
  // Realistic shapes: the saved web values are validated too, so a 1-digit sender id would now
  // (correctly) make browser push "invalid".
  const web = {
    webApiKey: API_KEY,
    webAppId: "1:123456789012:web:a1",
    webMessagingSenderId: "123456789012",
    webVapidKey: VAPID,
  };
  const server = { projectId: "p", clientEmail: "c@p.iam.gserviceaccount.com" };

  it("never calls browser push ready while web config is missing", () => {
    const r = pushReadiness({
      isEnabled: true,
      settings: { ...server, webApiKey: API_KEY },
      secretsSet: { privateKey: true },
      secretsUnreadable: false,
    });
    assert.equal(r.server.configured, true);
    assert.equal(r.browser.state, "incomplete");
    assert.deepEqual(r.browser.missing, ["webAppId", "webMessagingSenderId", "webVapidKey"]);
  });

  it("separates server, channel switch and browser states", () => {
    const base = { settings: { ...server, ...web }, secretsSet: { privateKey: true } };
    assert.equal(
      pushReadiness({ ...base, isEnabled: true, secretsUnreadable: false }).browser.state,
      "ready"
    );
    assert.equal(
      pushReadiness({ ...base, isEnabled: false, secretsUnreadable: false }).browser.state,
      "channel_off"
    );
    const noKey = pushReadiness({ ...base, isEnabled: true, secretsUnreadable: true });
    assert.equal(noKey.server.configured, false);
    assert.deepEqual(noKey.server.missing, ["privateKey"]);
    assert.equal(noKey.browser.state, "server_missing");
  });
});

describe("classifyNotificationIssue", () => {
  it("maps backend texts and codes to known problems", () => {
    const cases: [string | null, string | null, string | null][] = [
      ["No app install or browser with notifications on.", null, "no_device"],
      ["Every app install of this person had stopped taking notifications.", null, "all_devices_stale"],
      ["The device token is no longer valid: Requested entity was not found.", null, "invalid_token"],
      ["Firebase refused the credentials: Request had invalid authentication credentials.", null, "invalid_credentials"],
      ["Google refused the Firebase service account: invalid_grant", null, "invalid_credentials"],
      ["Firebase refused the message: SENDER_ID_MISMATCH", null, "sender_mismatch"],
      ["Push is off: saved in the notification list only.", null, "push_off_inbox_only"],
      ["The channel is switched off.", null, "channel_disabled"],
      ["Fill in privateKey first.", null, "config_incomplete"],
      ["The PUSH provider is missing: projectId, privateKey.", null, "config_incomplete"],
      ["Firebase could not be reached.", null, "provider_unreachable"],
      ["[EAUTH] Invalid login: 535 5.7.8", null, "invalid_credentials"],
      ["Firebase refused the message: INVALID_ARGUMENT", null, "provider_rejected"],
      [null, "NOTIFICATION_TEST_RECIPIENT", "recipient_not_found"],
      [null, "NOTIFICATION_CHANNEL_OFF", "channel_disabled"],
      ["Something new", null, null],
      [null, null, null],
    ];
    for (const [text, code, expected] of cases) {
      assert.equal(classifyNotificationIssue(text, code), expected, `${text ?? code}`);
    }
  });
});

describe("redactSensitive", () => {
  it("hides keys and tokens but keeps the rest", () => {
    const token = "dGhpc2lzYXRva2Vu:APA91b" + "Q".repeat(140);
    const text = `Token ${token} refused. Key -----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY----- Bearer ya29.${"a".repeat(40)} "private_key": "zzz"`;
    const out = redactSensitive(text);
    assert.equal(out.includes("APA91b"), false);
    assert.equal(out.includes("BEGIN PRIVATE KEY"), false);
    assert.equal(out.includes("ya29."), false);
    assert.equal(out.includes("zzz"), false);
    assert.match(out, /\[device token hidden\] refused/);
    assert.equal(redactSensitive("Delivered to 1 of 2 install(s)."), "Delivered to 1 of 2 install(s).");
    assert.equal(redactSensitive(null), "");
  });
});

describe("recipients, retries and links", () => {
  it("tells sellers, riders and customers apart", () => {
    assert.equal(recipientTypeOf({ recipient: "seller_user:1" }), "SELLER");
    assert.equal(recipientTypeOf({ recipient: "9876543210", sellerUserId: "s" }), "SELLER");
    assert.equal(recipientTypeOf({ recipient: "rider:1" }), "RIDER");
    assert.equal(recipientTypeOf({ recipient: "user:1" }), "CUSTOMER");
    assert.equal(recipientTypeOf({ recipient: "device:1" }), "CUSTOMER");
    assert.equal(recipientTypeOf({ recipient: "a@b.co", campaignId: "c" }), "CUSTOMER");
    assert.equal(recipientTypeOf({ recipient: "a@b.co" }), "UNKNOWN");
    assert.equal(
      recipientTypeOf({ recipient: "a@b.co", trigger: "SELLER_NEW_ORDER" }, (t) =>
        t.startsWith("SELLER_") ? "SELLER" : undefined
      ),
      "SELLER"
    );
    assert.deepEqual(describeRecipient("rider:abc"), { kind: "rider_app", value: "abc" });
    assert.deepEqual(describeRecipient("a@b.co"), { kind: "address", value: "a@b.co" });
  });

  it("knows which messages can be sent again", () => {
    const m = (status: string, category = "TRANSACTIONAL", attempts = 1) =>
      retryStateOf({ status, category, attempts } as Parameters<typeof retryStateOf>[0]);
    assert.equal(m("FAILED"), "manual");
    assert.equal(m("SKIPPED"), "manual");
    assert.equal(m("CANCELLED"), "manual");
    assert.equal(m("FAILED", "OTP"), "otp_never");
    assert.equal(m("PENDING", "TRANSACTIONAL", 0), "queued");
    assert.equal(m("PENDING", "TRANSACTIONAL", 2), "auto_scheduled");
    assert.equal(m("SENDING"), "in_progress");
    assert.equal(m("SENT"), "delivered");
  });

  it("classifies push links and audience mismatches", () => {
    assert.equal(classifyNotificationLink(""), "none");
    assert.equal(classifyNotificationLink("/seller/orders/details/1"), "seller_panel");
    assert.equal(classifyNotificationLink("/orders/1"), "customer_app");
    assert.equal(classifyNotificationLink("/trips/1"), "rider_app");
    assert.equal(classifyNotificationLink("https://example.com/x"), "web");
    assert.equal(classifyNotificationLink("orders/1"), "invalid");
    assert.equal(classifyNotificationLink("/orders/{{ orderId }}"), "customer_app");
    assert.equal(classifyNotificationLink("/seller/orders/details/{{packageId}}"), "seller_panel");
    assert.equal(classifyNotificationLink("{{packageUrl}}"), "invalid");
    assert.equal(classifyNotificationLink("/orders/ 1"), "invalid");
    assert.equal(linkAudienceMismatch("customer_app", "SELLER"), true);
    assert.equal(linkAudienceMismatch("seller_panel", "SELLER"), false);
    assert.equal(linkAudienceMismatch("seller_panel", "CUSTOMER"), true);
    assert.equal(linkAudienceMismatch("web", "SELLER"), false);
  });
});

describe("template text", () => {
  it("lists variables like the backend", () => {
    assert.deepEqual(
      templateVariablesOf("Hi {{ name }}", "{{#orderUrl}}<a href='{{orderUrl}}'>x</a>{{/orderUrl}}", null),
      ["name", "orderUrl"]
    );
  });

  it("finds unclosed sections and broken tags", () => {
    assert.deepEqual(templateSyntaxIssues("{{#orderUrl}}x"), [
      { kind: "unclosed_section", name: "orderUrl" },
    ]);
    assert.deepEqual(templateSyntaxIssues("Hi {{ order-id }}"), [
      { kind: "bad_tag", tag: "{{ order-id }}" },
    ]);
    assert.deepEqual(templateSyntaxIssues("Hi {{name"), [{ kind: "bad_tag", tag: "{{name" }]);
    assert.deepEqual(templateSyntaxIssues("Hi {{name}}, {{#a}}x{{/a}}"), []);
  });

  it("finds variables a trigger does not fill", () => {
    assert.deepEqual(
      variablesMissingForTrigger(["name", "unsubscribeUrl", "payoutId"], { variables: ["name"] }),
      ["payoutId"]
    );
    assert.deepEqual(variablesMissingForTrigger(["x"], null), []);
  });

  it("small helpers", () => {
    assert.equal(hasDevanagari("नमस्ते {{name}}"), true);
    assert.equal(hasDevanagari("Hello"), false);
    assert.equal(normalizeIndianMobile("+91 98765 43210"), "9876543210");
    assert.equal(normalizeIndianMobile("09876543210"), "9876543210");
    assert.equal(normalizeIndianMobile("12345"), null);
    assert.equal(isEmailAddress("seller@example.com"), true);
    assert.equal(isEmailAddress("nope"), false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SMS-only OTP cut-over (prompt 04): Firebase web fields, secrets, test targets, automations,
// message filters.

describe("Firebase web config: swapped API key and app id", () => {
  const APP_ID = "1:123456789012:web:0a1b2c3d4e5f";

  it("names each swapped field and offers a swap", () => {
    const result = validatePushForm({
      ...emptyPush(),
      webApiKey: APP_ID,
      webAppId: API_KEY,
      webMessagingSenderId: "123456789012",
      webVapidKey: VAPID,
    });
    assert.equal(result.errors.webApiKey, "api_key_is_app_id");
    assert.equal(result.errors.webAppId, "app_id_is_api_key");
    assert.deepEqual(result.warnings, [{ kind: "api_key_app_id_swapped" }]);
    assert.equal(webKeysSwapped({ webApiKey: APP_ID, webAppId: API_KEY }), true);
    assert.equal(webKeysSwapped({ webApiKey: API_KEY, webAppId: APP_ID }), false);
  });

  it("flags a single misplaced value without calling it a swap", () => {
    const result = validatePushForm({ ...emptyPush(), webApiKey: APP_ID });
    assert.equal(result.errors.webApiKey, "api_key_is_app_id");
    assert.deepEqual(result.warnings, []);
    assert.equal(looksLikeFirebaseApiKey(API_KEY), true);
    assert.equal(looksLikeFirebaseAppId(APP_ID), true);
    assert.equal(looksLikeFirebaseAppId("1:1:android:ff"), true);
  });

  it("checks the already saved values: swapped web fields make browser push invalid, not app push", () => {
    const r = pushReadiness({
      isEnabled: true,
      settings: {
        projectId: "brand2ship-demo",
        clientEmail: "x@brand2ship-demo.iam.gserviceaccount.com",
        webApiKey: APP_ID,
        webAppId: API_KEY,
        webMessagingSenderId: "123456789012",
        webVapidKey: VAPID,
      },
      secretsSet: { privateKey: true },
      secretsUnreadable: false,
    });
    assert.equal(r.server.configured, true, "Android / app push is not reported down");
    assert.equal(r.browser.state, "invalid");
    assert.deepEqual(r.browser.invalid.sort(), ["webApiKey", "webAppId"]);
    assert.deepEqual(r.browser.warnings, [{ kind: "api_key_app_id_swapped" }]);
  });

  it("reports a saved sender id that does not match the app id, a private VAPID key and an http icon", () => {
    const r = pushReadiness({
      isEnabled: true,
      settings: {
        projectId: "p",
        clientEmail: "c@p.iam.gserviceaccount.com",
        webApiKey: API_KEY,
        webAppId: "1:111111111111:web:abc",
        webMessagingSenderId: "222222222222",
        webVapidKey: "x".repeat(43),
        webIconUrl: "data:image/png;base64,AAAA",
      },
      secretsSet: { privateKey: true },
      secretsUnreadable: false,
    });
    assert.equal(r.browser.state, "invalid");
    assert.equal(r.browser.problems.webVapidKey, "vapid_private");
    assert.equal(r.browser.problems.webIconUrl, "icon_url_https");
    assert.deepEqual(r.browser.warnings, [{ kind: "sender_id_mismatch", appIdSender: "111111111111" }]);
  });

  it("a bad Android channel id never marks browser push invalid", () => {
    const r = pushReadiness({
      isEnabled: true,
      settings: {
        projectId: "p",
        clientEmail: "c@p.iam.gserviceaccount.com",
        webApiKey: API_KEY,
        webAppId: "1:123456789012:web:a1",
        webMessagingSenderId: "123456789012",
        webVapidKey: VAPID,
        androidChannelId: "x".repeat(501),
      },
      secretsSet: { privateKey: true },
      secretsUnreadable: false,
    });
    assert.equal(r.browser.state, "ready");
  });

  it("reads a pasted snippet with the right values into the right fields", () => {
    const parsed = parseFirebaseWebConfig(
      `const firebaseConfig = { apiKey: "${API_KEY}", appId: "${APP_ID}", messagingSenderId: "123456789012" };`
    );
    assert.equal(parsed.ok && parsed.config.apiKey, API_KEY);
    assert.equal(parsed.ok && parsed.config.appId, APP_ID);
  });
});

describe("buildChannelSave: only deliberate edits, secrets kept", () => {
  const savedPush = {
    isEnabled: true,
    maxPerMinute: 600,
    settings: {
      projectId: "brand2ship-demo",
      clientEmail: "x@brand2ship-demo.iam.gserviceaccount.com",
      webApiKey: "1:123456789012:web:0a1b2c",
      webAppId: API_KEY,
      webMessagingSenderId: "123456789012",
      webVapidKey: VAPID,
      androidChannelId: null,
    },
  };

  it("a web-only fix sends just the changed web fields: no secrets, no service account, no project", () => {
    const form = {
      isEnabled: true,
      maxPerMinute: 600,
      settings: {
        ...pushFormFromSettings(savedPush.settings),
        webApiKey: API_KEY,
        webAppId: "1:123456789012:web:0a1b2c",
      },
      secrets: {},
      serviceAccountJson: null,
    };
    const { payload, changed } = buildChannelSave("PUSH", savedPush, form);
    assert.deepEqual(payload, {
      settings: { webApiKey: API_KEY, webAppId: "1:123456789012:web:0a1b2c" },
    });
    assert.deepEqual(changed, ["settings.webApiKey", "settings.webAppId"]);
    const text = JSON.stringify(payload);
    for (const k of ["privateKey", "serviceAccountJson", "projectId", "clientEmail", "secrets"]) {
      assert.equal(text.includes(k), false, `${k} must not be sent`);
    }
  });

  it("never forwards file-only Firebase fields even if a caller passes them", () => {
    const { payload } = buildChannelSave("PUSH", savedPush, {
      isEnabled: true,
      maxPerMinute: 600,
      settings: { ...pushFormFromSettings(savedPush.settings), projectId: "evil" },
      secrets: { privateKey: "-----BEGIN PRIVATE KEY-----x" },
    });
    assert.deepEqual(payload, {});
  });

  it("sends the service account only when a new file was chosen", () => {
    const { payload } = buildChannelSave("PUSH", savedPush, {
      isEnabled: true,
      maxPerMinute: 600,
      settings: pushFormFromSettings(savedPush.settings),
      secrets: {},
      serviceAccountJson: serviceAccount(),
    });
    assert.deepEqual(Object.keys(payload), ["serviceAccountJson"]);
  });

  it("leaves Android Channel ID blank unless typed, and treats whitespace-only edits as no change", () => {
    const { payload } = buildChannelSave("PUSH", savedPush, {
      isEnabled: true,
      maxPerMinute: 600,
      settings: { ...pushFormFromSettings(savedPush.settings), androidChannelId: "   ", webVapidKey: ` ${VAPID} ` },
      secrets: {},
    });
    assert.deepEqual(payload, {});
  });

  it("SMS: empty secret fields keep the saved ones; typed ones replace them", () => {
    const savedSms = { isEnabled: false, maxPerMinute: 60, settings: { senderId: "PXLPDA", entityId: "123", baseUrl: null } };
    const none = buildChannelSave("SMS", savedSms, {
      isEnabled: false,
      maxPerMinute: 60,
      settings: { senderId: "PXLPDA", entityId: "123", baseUrl: "" },
      secrets: { username: "", password: "" },
    });
    assert.deepEqual(none.payload, {});
    const typed = buildChannelSave("SMS", savedSms, {
      isEnabled: true,
      maxPerMinute: 60,
      settings: { senderId: "PXLPDA", entityId: "123", baseUrl: "" },
      secrets: { username: " smart ", password: " p w " },
    });
    assert.deepEqual(typed.payload, { isEnabled: true, secrets: { username: "smart", password: " p w " } });
  });

  it("EMAIL: port and flags compare by value", () => {
    const savedEmail = { isEnabled: true, maxPerMinute: 30, settings: { host: "smtp.gmail.com", port: 465, secure: true } };
    const { payload } = buildChannelSave("EMAIL", savedEmail, {
      isEnabled: true,
      maxPerMinute: 30,
      settings: { host: " smtp.gmail.com ", port: "465", secure: true, username: "", fromEmail: "", fromName: "", replyTo: "" },
      secrets: {},
    });
    assert.deepEqual(payload, {});
  });
});

describe("channel states", () => {
  it("keeps test result and device apart", () => {
    assert.deepEqual(lastTestOutcome({ channel: "PUSH", lastTestedAt: null, lastTestError: null }), {
      test: "never",
      device: "unknown",
      issue: null,
    });
    assert.equal(
      lastTestOutcome({ channel: "PUSH", lastTestedAt: "2026-12-23T10:00:00Z", lastTestError: null }).device,
      "accepted"
    );
    const none = lastTestOutcome({
      channel: "PUSH",
      lastTestedAt: "2026-12-23T10:00:00Z",
      lastTestError: "No app install or browser with notifications on.",
    });
    assert.equal(none.test, "failed");
    assert.equal(none.device, "none");
    assert.equal(none.issue, "no_device");
    const creds = lastTestOutcome({
      channel: "PUSH",
      lastTestedAt: "2026-12-23T10:00:00Z",
      lastTestError: "Firebase refused the credentials: bad",
    });
    assert.equal(creds.device, "unknown");
    assert.equal(creds.issue, "invalid_credentials");
  });

  it("SMS readiness: OTP delivery is available only when SMS is on, complete and the OTP SMS is ready", () => {
    const base = {
      isEnabled: true,
      settings: { senderId: "PXLPDA", entityId: "1" },
      secretsSet: { username: true, password: true },
      secretsUnreadable: false,
      missing: [],
    };
    const tpl = { isActive: true, dltTemplateId: "1077023400060582710" };
    assert.equal(smsReadiness(base, tpl).otpDeliveryAvailable, true);
    assert.equal(smsReadiness({ ...base, isEnabled: false }, tpl).otpDeliveryAvailable, false);
    const off = smsReadiness({ ...base, secretsSet: { username: false, password: false } }, tpl);
    assert.equal(off.otpDeliveryAvailable, false);
    assert.deepEqual(off.missing, ["username", "password"]);
    assert.equal(smsReadiness(base, null).otpTemplate, "missing");
    assert.equal(smsReadiness(base, { isActive: true, dltTemplateId: null }).otpTemplate, "no_dlt");
    assert.equal(smsReadiness(base, { isActive: true, dltTemplateId: null }).otpDeliveryAvailable, false);
  });
});

describe("push test target: exactly one recipient", () => {
  const values = {
    phone: "+91 98765 43210",
    email: "ops@example.com",
    sellerEmail: "seller@example.com",
    riderPhone: "09123456780",
  };

  it("sends only the selected target's field", () => {
    assert.deepEqual(buildTestTarget("PUSH", "customer", values), { ok: true, payload: { phone: "9876543210" } });
    assert.deepEqual(buildTestTarget("PUSH", "seller", values), {
      ok: true,
      payload: { sellerEmail: "seller@example.com" },
    });
    assert.deepEqual(buildTestTarget("SMS", "seller", values), { ok: true, payload: { phone: "9876543210" } });
    assert.deepEqual(buildTestTarget("EMAIL", "customer", values), { ok: true, payload: { email: "ops@example.com" } });
  });

  it("keeps the rider target off until the backend accepts riderPhone", () => {
    assert.equal(RIDER_PUSH_TEST_SUPPORTED, false);
    assert.deepEqual(buildTestTarget("PUSH", "rider", values), { ok: false, problem: "unsupported_target" });
    assert.deepEqual(buildTestTarget("PUSH", "rider", values, { rider: true }), {
      ok: true,
      payload: { riderPhone: "9123456780" },
    });
    assert.deepEqual(buildTestTarget("PUSH", "rider", { riderPhone: "123" }, { rider: true }), {
      ok: false,
      problem: "invalid_phone",
    });
  });

  it("refuses bad input", () => {
    assert.deepEqual(buildTestTarget("PUSH", "customer", { phone: "12345" }), { ok: false, problem: "invalid_phone" });
    assert.deepEqual(buildTestTarget("PUSH", "seller", { sellerEmail: "x" }), { ok: false, problem: "invalid_email" });
  });

  it("says FCM accepted, not delivered", () => {
    assert.equal(deliveryMeaning("PUSH", "SENT"), "fcm_accepted");
    assert.equal(deliveryMeaning("SMS", "SENT"), "provider_accepted");
    assert.equal(deliveryMeaning("PUSH", "PENDING"), "in_progress");
    assert.equal(deliveryMeaning("PUSH", "SKIPPED"), "not_sent");
  });
});

describe("automations", () => {
  const noRestriction = () => false;
  const slots = (s = "", e = "", p = "") => ({ SMS: s, EMAIL: e, PUSH: p });

  it("hides the delay for the four deadline triggers and never sends a positive one", () => {
    for (const trigger of SLA_TRIGGERS) {
      assert.deepEqual(delayPolicy(trigger), { mode: "sla" });
      const created = buildAutomationBody(
        trigger,
        { name: "Remind", delayMinutes: "45", slots: slots("", "", "p1"), isActive: false },
        null,
        noRestriction
      );
      assert.equal(created.ok, true);
      if (created.ok) assert.equal("delayMinutes" in created.body, false);
    }
    const repaired = buildAutomationBody(
      "SELLER_PACKING_REMINDER",
      { name: "Remind", delayMinutes: "45", slots: slots("", "", "p1"), isActive: false },
      { name: "Remind", delayMinutes: 15, isActive: false, slots: slots("", "", "p1") },
      noRestriction
    );
    assert.equal(repaired.ok && repaired.body.delayMinutes, 0);
    const untouched = buildAutomationBody(
      "SELLER_SLA_BREACHED",
      { name: "Breach", delayMinutes: "", slots: slots("", "", "p1"), isActive: false },
      { name: "Breach", delayMinutes: 0, isActive: false, slots: slots("", "", "p1") },
      noRestriction
    );
    assert.deepEqual(untouched.ok && untouched.body, {});
  });

  it("keeps the bag reminder at 30 minutes or more", () => {
    assert.deepEqual(delayPolicy("CART_ABANDONED"), { mode: "delay", min: 30, max: 43_200 });
    const short = buildAutomationBody(
      "CART_ABANDONED",
      { name: "Bag", delayMinutes: "29", slots: slots("", "e1"), isActive: false },
      null,
      noRestriction
    );
    assert.deepEqual(short, { ok: false, errors: { delayMinutes: "cart_delay_min" } });
    const ok = buildAutomationBody(
      "CART_ABANDONED",
      { name: "Bag", delayMinutes: "30", slots: slots("", "e1"), isActive: false },
      null,
      noRestriction
    );
    assert.equal(ok.ok && ok.body.delayMinutes, 30);
    const frac = buildAutomationBody(
      "ORDER_CONFIRMED",
      { name: "x", delayMinutes: "1.5", slots: slots("", "e1"), isActive: false },
      null,
      noRestriction
    );
    assert.deepEqual(frac, { ok: false, errors: { delayMinutes: "delay_range" } });
  });

  it("an edit sends only what changed and never switches anything on by itself", () => {
    const original = { name: "Order", delayMinutes: 0, isActive: false, slots: slots("s1", "e1", "p1") };
    const r = buildAutomationBody(
      "ORDER_CONFIRMED",
      { name: "Order", delayMinutes: "0", slots: slots("s1", "e2", "p1"), isActive: false },
      original,
      noRestriction
    );
    assert.deepEqual(r.ok && r.body, { emailTemplateId: "e2" });
    const create = buildAutomationBody(
      "ORDER_CONFIRMED",
      { name: "Order", delayMinutes: "0", slots: slots("", "e1"), isActive: false },
      null,
      noRestriction
    );
    assert.equal(create.ok && create.body.isActive, false);
  });

  it("refuses a stored or cached OTP template in any slot", () => {
    const r = buildAutomationBody(
      "ORDER_CONFIRMED",
      { name: "Order", delayMinutes: "0", slots: slots("otp-sms", "e1"), isActive: false },
      { name: "Order", delayMinutes: 0, isActive: false, slots: slots("otp-sms", "e1") },
      (id) => id === "otp-sms"
    );
    assert.deepEqual(r, { ok: false, errors: { smsTemplateId: "otp_template" } });
  });

  it("describes who gets a seller trigger", () => {
    assert.deepEqual(
      sellerRecipients({ audience: "SELLER", sellerPermission: "orders.manage", preference: "dispatch_sla_reminders" }),
      { owner: true, permission: "orders.manage", preference: "dispatch_sla_reminders" }
    );
    assert.deepEqual(sellerRecipients({ audience: "SELLER" }), { owner: true, permission: null, preference: null });
    assert.equal(sellerRecipients({ audience: "CUSTOMER", sellerPermission: null }), null);
    assert.equal(isSlaTrigger("SELLER_NEW_ORDER"), false);
  });
});

describe("message log filters go to the server", () => {
  it("builds the list query from every supported filter, across pages", () => {
    const q = buildMessageListQuery(
      {
        ...EMPTY_MESSAGE_FILTERS,
        channel: "PUSH",
        status: "FAILED",
        category: "TRANSACTIONAL",
        triggers: ["SELLER_NEW_ORDER"],
        campaignId: "0193d9e2-1111-7222-8333-944455556666",
        automationId: "not-a-uuid",
        q: "  B2S-1 ",
        from: "2026-12-01",
        to: "2026-12-23",
      },
      3,
      25
    );
    assert.deepEqual(q, {
      page: 3,
      limit: 25,
      channel: "PUSH",
      status: "FAILED",
      category: "TRANSACTIONAL",
      trigger: "SELLER_NEW_ORDER",
      campaignId: "0193d9e2-1111-7222-8333-944455556666",
      q: "B2S-1",
      from: "2026-12-01T00:00:00+05:30",
      to: "2026-12-23T23:59:59+05:30",
    });
  });

  it("never sends filters the backend would silently ignore", () => {
    assert.deepEqual(MESSAGE_FILTER_SUPPORT, { recipientType: false, multipleTriggers: false });
    const q = buildMessageListQuery(
      { ...EMPTY_MESSAGE_FILTERS, recipientType: "RIDER", triggers: ["A", "B"] },
      1,
      25
    );
    assert.deepEqual(q, { page: 1, limit: 25 });
    const supported = buildMessageListQuery(
      { ...EMPTY_MESSAGE_FILTERS, recipientType: "RIDER", triggers: ["A", "B"] },
      1,
      25,
      { recipientType: true, multipleTriggers: true }
    );
    assert.deepEqual(supported, { page: 1, limit: 25, trigger: ["A", "B"], recipientType: "RIDER" });
  });

  it("drops a reversed date range and knows when filters are on", () => {
    const q = buildMessageListQuery({ ...EMPTY_MESSAGE_FILTERS, from: "2026-12-23", to: "2026-12-01" }, 1, 25);
    assert.deepEqual(q, { page: 1, limit: 25 });
    assert.equal(hasMessageFilters(EMPTY_MESSAGE_FILTERS), false);
    assert.equal(hasMessageFilters({ ...EMPTY_MESSAGE_FILTERS, recipientType: "SELLER" }), true);
    assert.deepEqual(buildMessageStatsQuery(500), { days: 90 });
    assert.deepEqual(buildMessageStatsQuery(0), { days: 7 });
  });
});
