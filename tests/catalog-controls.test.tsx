import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";

test("review permissions, reason, visibility and flagged payouts", async (t) => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost/admin/payouts",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;
  const globals = {
    window,
    self: window,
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
  const root = createRoot(document.getElementById("root")!);
  t.after(async () => {
    await act(() => root.unmount());
    window.close();
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const button = (label: string) =>
    [...document.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === label,
    )!;
  const click = async (el: HTMLElement) => {
    assert.ok(el);
    await act(async () => {
      el.click();
      await new Promise((r) => setTimeout(r, 5));
    });
  };

  const { PublicationQueue } =
    await import("@/features/admin/catalog/components/publication-queue");
  const { ReviewModeration } =
    await import("@/features/admin/catalog/components/review-moderation");
  const { Reconciliation } =
    await import("@/features/admin/payouts/components/reconciliation");
  const { default: client } = await import("@/lib/axios");
  const settings = { requireReview: false, version: 0 };
  const items = [
    {
      id: "p1",
      seller: "Test shop",
      title: "Cotton shirt",
      colour: "Rose",
      version: "submitted",
    },
  ];
  const review = {
    id: "r1",
    comment: "Good fit",
    rating: 4,
    hidden: false,
    version: "published",
  };
  const posts: unknown[] = [];
  const mock = async ({
    method,
    url,
    data,
  }: {
    method: string;
    url: string;
    data?: unknown;
  }) => {
    if (method === "POST") {
      posts.push([url, data]);
      if (url.endsWith("/mode")) settings.requireReview = true;
      else if (url.endsWith("/decision")) items.pop();
      else review.hidden = true;
      return { status: true, data: {} };
    }
    if (url.endsWith("/reviews"))
      return { status: true, data: { total: 1, items: [review] } };
    if (url.endsWith("/reconciliation"))
      return {
        status: true,
        data: {
          flagged: 1,
          total: 1,
          fees: "15.50",
          checkedFees: 12,
          flaggedFees: 1,
          feeIssues: [
            {
              id: "fee",
              orderNumber: "OD-12",
              entry: "COMMISSION",
              amount: "15.50",
              expected: "15.49",
            },
          ],
          paid: "100.00",
          items: [
            {
              id: "payout",
              seller: "Test shop",
              amount: "100.00",
              net: "99.99",
              issue: "Check ledger total",
              status: "PAID",
            },
          ],
        },
      };
    return { status: true, data: { settings, items, total: items.length } };
  };
  t.mock.method(client, "request", mock);
  const render = async (allowed: boolean) =>
    act(() =>
      root.render(
        <>
          <PublicationQueue canConfigure={allowed} onChange={() => {}} />
          <ReviewModeration productId="p1" />
          <Reconciliation />
        </>,
      ),
    );
  const confirm = async (reason: string) => {
    const textarea = document.querySelector("textarea")!;
    const submit = document.querySelector<HTMLButtonElement>(
      "button[type=submit]",
    )!;
    assert.ok(submit.disabled);
    await act(() => {
      Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        "value",
      )!.set!.call(textarea, reason);
      textarea.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    await click(submit);
  };
  await render(false);
  assert.match(document.body.textContent!, /Cotton shirt/);
  assert.equal(button("Require review"), undefined);
  assert.match(document.body.textContent!, /1 of 1 payouts flagged/);
  assert.match(document.body.textContent!, /Check ledger total/);
  assert.match(document.body.textContent!, /OD-12 · COMMISSION/);
  assert.match(document.body.textContent!, /1 of 12 fee postings/);
  await render(true);
  await click(button("Require review"));
  await click(button("Confirm"));
  assert.ok(settings.requireReview);
  await click(button("Request changes"));
  await confirm("Add size measurements");
  assert.deepEqual(posts[1], [
    "/catalog/publication/p1/decision",
    {
      version: "submitted",
      decision: "REJECT",
      reason: "Add size measurements",
    },
  ]);
  assert.equal(items.length, 0);
  await click(button("Hide"));
  await confirm("Accidental personal data");
  assert.ok(review.hidden);
  assert.deepEqual(posts[2], [
    "/catalog/publication/p1/reviews/r1",
    {
      action: "HIDE",
      version: "published",
      reason: "Accidental personal data",
    },
  ]);
});
