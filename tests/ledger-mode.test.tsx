import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";
import type { Mode, PostingSettings, ReviewItem } from "@/features/admin/payouts/ledger-mode-api";

test("seller settlement toggle confirms, cancels and preserves manual approvals", async (t) => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost/admin/payouts",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;
  const globals = {
    window,
    document,
    IS_REACT_ACT_ENVIRONMENT: true,
    getComputedStyle: window.getComputedStyle.bind(window),
    HTMLFormElement: window.HTMLFormElement,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    Node: window.Node,
    CustomEvent: window.CustomEvent,
    Event: window.Event,
    NodeFilter: window.NodeFilter,
    MutationObserver: window.MutationObserver,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  const { createRoot } = await import("react-dom/client");
  const { LedgerMode } = await import("@/features/admin/payouts/components/ledger-mode");
  const { ledgerModeApi } = await import("@/features/admin/payouts/ledger-mode-api");
  const root = createRoot(document.getElementById("root")!);
  t.after(async () => {
    await act(() => root.unmount());
    window.close();
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  let settings: PostingSettings = { mode: "MANUAL", version: 0, feeTaxPercent: null, updatedAt: null };
  let items: ReviewItem[] = [
    {
      id: "sku1",
      seller: "Test shop",
      orderNumber: "OD-100",
      sku: "S1",
      title: "Dress",
      quantity: 1,
      returned: 0,
      issue: null,
      gross: 200,
      deductions: 15,
      net: 185,
      createdAt: "2027-01-01T00:00:00Z",
      eligibleAt: "2027-01-15T00:00:00Z",
    },
  ];
  const result = <T,>(data: T) => ({ data, message: "Saved", statusCode: 200 });
  t.mock.method(ledgerModeApi, "get", async () => result({ settings, items, page: 1, total: items.length }));
  t.mock.method(ledgerModeApi, "save", async (mode: Mode, feeTaxPercent: number, version: number) => {
    assert.equal(version, settings.version);
    settings = { mode, version: version + 1, feeTaxPercent, updatedAt: null };
    return result(settings);
  });
  t.mock.method(ledgerModeApi, "review", async (item: ReviewItem) => {
    assert.equal(item.id, "sku1");
    items = [];
    return result(item);
  });
  const toggle = () => document.querySelector<HTMLButtonElement>("[role=switch]")!;
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
  const click = async (el: HTMLElement) => {
    assert.ok(el);
    await act(async () => {
      el.click();
      await new Promise((r) => setTimeout(r, 5));
    });
  };
  await act(() => root.render(<LedgerMode />));
  assert.equal(toggle().getAttribute("aria-checked"), "false");
  await click(toggle());
  await click(button("Cancel"));
  assert.equal(settings.version, 0);
  await click(toggle());
  await click(button("Enable automatic"));
  assert.equal(settings.version, 0);
  const input = document.querySelector<HTMLInputElement>('input[aria-label="Tax on fees"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, "8.5");
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  await click(button("Enable automatic"));
  assert.equal(settings.feeTaxPercent, 8.5);
  assert.equal(toggle().getAttribute("aria-checked"), "true");
  await click(button("Pending ledger review (1)"));
  await click(button("Review"));
  assert.ok(document.querySelector("[role=dialog]")?.textContent?.includes("185"));
  await click(button("Post to ledger"));
  assert.equal(items.length, 0);
  await click(toggle());
  await click(button("Enable manual"));
  assert.equal(toggle().getAttribute("aria-checked"), "false");
  assert.equal(settings.version, 2);
});
