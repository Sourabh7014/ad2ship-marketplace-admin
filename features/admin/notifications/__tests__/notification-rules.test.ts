import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classifyNotificationIssue,
  classifyNotificationLink,
  describeRecipient,
  hasDevanagari,
  inspectServiceAccountJson,
  isEmailAddress,
  linkAudienceMismatch,
  normalizeIndianMobile,
  parseFirebaseWebConfig,
  pushReadiness,
  recipientTypeOf,
  redactSensitive,
  retryStateOf,
  senderIdFromAppId,
  templateSyntaxIssues,
  templateVariablesOf,
  validatePushForm,
  variablesMissingForTrigger,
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
  const web = {
    webApiKey: API_KEY,
    webAppId: "1:1:web:a",
    webMessagingSenderId: "1",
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
