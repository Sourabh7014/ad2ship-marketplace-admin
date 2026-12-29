import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Both languages: same keys, every message parses as ICU (next-intl), and every literal key the
 * sign-in and Notifications screens use exists in English and Hindi.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
const en = JSON.parse(read("lang/en.json"));
const hi = JSON.parse(read("lang/hi.json"));

// intl-messageformat is next-intl's own dependency (pnpm keeps it nested).
const require = createRequire(import.meta.url);
const nextIntlEntry = require.resolve("next-intl", { paths: [root] });
const { IntlMessageFormat } = require(require.resolve("intl-messageformat", { paths: [nextIntlEntry] }));

type Tree = Record<string, unknown>;
const flat = (o: Tree, p = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" ? flat(v as Tree, `${p}${k}.`) : [[`${p}${k}`, String(v)] as [string, string]]
  );
const has = (tree: Tree, key: string) =>
  key.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Tree)[part] : undefined), tree) !== undefined;

describe("languages", () => {
  it("English and Hindi have exactly the same keys", () => {
    const a = new Set(flat(en).map(([k]) => k));
    const b = new Set(flat(hi).map(([k]) => k));
    assert.deepEqual([...a].filter((k) => !b.has(k)), []);
    assert.deepEqual([...b].filter((k) => !a.has(k)), []);
  });

  it("every message is valid ICU (escaped {{variables}}, no stray tags)", () => {
    const bad: string[] = [];
    for (const [lang, tree] of [["en", en], ["hi", hi]] as const) {
      for (const [key, value] of flat(tree)) {
        try {
          new IntlMessageFormat(value, lang);
        } catch (err) {
          bad.push(`${lang}:${key}: ${(err as Error).message}`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });

  it("the new SMS-only, channel and SLA keys exist in both languages", () => {
    const keys = [
      "auth.login.smsOnlyNote",
      "auth.verify.resent",
      "auth.errors.delivery_unavailable",
      "notifications.channels.smsOtpUnavailable",
      "notifications.channels.pushWarnings.api_key_app_id_swapped",
      "notifications.channels.pushProblems.api_key_is_app_id",
      "notifications.channels.browserState.invalid",
      "notifications.common.pushTargetRider",
      "notifications.messages.filtersBlockedNote",
      "notifications.slaReminders.fields.dispatchLeadMinutes.hint",
      "notifications.automations.slaNoDelay",
      "notifications.templates.retiredNotice",
    ];
    for (const key of keys) {
      assert.ok(has(en, key), `en ${key}`);
      assert.ok(has(hi, key), `hi ${key}`);
    }
  });
});

/**
 * Literal keys used through `const x = useTranslations("ns")` + `x("key")` in each file. Keys
 * built at run time (template literals) are checked by the explicit list above.
 */
function literalKeys(source: string): string[] {
  const vars = new Map<string, string>();
  for (const m of source.matchAll(/const\s+(\w+)\s*=\s*useTranslations\(\s*"([^"]+)"\s*\)/g)) vars.set(m[1], m[2]);
  const keys: string[] = [];
  for (const [name, ns] of vars) {
    const call = new RegExp(`(?<![\\w.])${name}\\(\\s*"([^"]+)"`, "g");
    for (const m of source.matchAll(call)) keys.push(`${ns}.${m[1]}`);
  }
  return keys;
}

describe("screens use only keys that exist", () => {
  const files = [
    "features/admin/auth/components/login-form.tsx",
    "features/admin/auth/components/otp-verification-form.tsx",
    "features/admin/notifications/components/channels-view.tsx",
    "features/admin/notifications/components/notifications-shared.tsx",
    "features/admin/notifications/components/automations-view.tsx",
    "features/admin/notifications/components/messages-view.tsx",
    "features/admin/notifications/components/templates-view.tsx",
    "features/admin/notifications/components/template-editor-view.tsx",
    "features/admin/notifications/components/sla-reminders-view.tsx",
  ];
  for (const file of files) {
    it(file, () => {
      const missing = literalKeys(read(file)).filter((key) => !has(en, key) || !has(hi, key));
      assert.deepEqual([...new Set(missing)], []);
    });
  }
});
