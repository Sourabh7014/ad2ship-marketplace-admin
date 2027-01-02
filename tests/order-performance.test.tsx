import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act } from "react";

test("dashboard shows IST order totals, respects finance access and rejects invalid dates", async t => {
  const dom = new JSDOM('<main id="dashboard"></main>', { url: "http://localhost/admin" });
  const { window } = dom;
  const { document } = window;
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true });
  // Load the client renderer after the DOM is available, so input events work.
  const { createRoot } = await import("react-dom/client");
  const { OrderPerformance } = await import("@/features/admin/dashboard/components/order-performance");
  const { ordersAdminService } = await import("@/features/admin/orders/api.service");
  const root = createRoot(document.getElementById("dashboard")!);
  t.after(async () => {
    await act(() => root.unmount());
    window.close();
    for (const name of ["window", "document", "IS_REACT_ACT_ENVIRONMENT"]) {
      Reflect.deleteProperty(globalThis, name);
    }
  });
  t.mock.method(Date, "now", () => Date.parse("2027-01-01T18:30:00Z"));
  const totals: Awaited<ReturnType<typeof ordersAdminService.metrics>>["data"] = {
    sales: 322, deliveryCharges: 49, deliveredUnits: 4, returnedUnits: 1, rto: 1,
    sellerPerformance: [{ id: "one", seller: "Jaipur Store", sales: 322, packages: 3, cancelled: 0, onTime: 1, packed: 2, deliveredUnits: 4, returnedUnits: 1 }],
    orders: 4, quick: 1, standard: 2, mixed: 1, customers: 3, sellers: 2,
    delivered: 2, onTime: 1, timed: 2, cancelled: 1, gmv: 400, averageOrder: 100,
    collected: 229.99, codCollected: 99.99, prepaidCollected: 130,
    pendingRefunds: 9.27, refunds: 24.05, netCollected: 205.94, bookedFees: 16.5,
  };
  const requests: string[][] = [];
  let failing = false;
  t.mock.method(ordersAdminService, "metrics", async (from: string, to: string) => {
    requests.push([from, to]);
    if (failing) throw new Error("Metrics unavailable");
    return { data: totals, message: "OK", statusCode: 200 };
  });
  const value = (label: string) =>
    [...document.querySelectorAll("dt")].find(dt => dt.textContent === label)?.nextElementSibling?.textContent;
  await act(() => root.render(<OrderPerformance refresh={0} finance />));
  assert.deepEqual(requests, [["2026-12-04", "2027-01-02"]]);
  assert.equal(value("Returned units"), "25.0%");
  assert.equal(value("Return to origin"), "33.3%");
  assert.equal(value("Delivery charges"), "₹49.00");
  assert.equal(value("Merchandise sales"), "₹322.00");
  assert.match(document.querySelector("tbody")!.textContent!, /Jaipur Store.*50.0%.*25.0%/);
  assert.equal(value("Cancelled orders"), "25.0%");
  assert.equal(value("On-time delivery"), "50.0%");
  assert.equal(value("COD collected"), "₹99.99");
  assert.equal(value("Prepaid collected"), "₹130.00");
  assert.equal(value("Pending refunds"), "₹9.27");
  assert.equal(value("Refunded"), "₹24.05");
  assert.equal(value("Net collections"), "₹205.94");
  assert.equal(value("Recorded fees"), "₹16.50");

  await act(() => root.render(<OrderPerformance refresh={0} finance={false} />));
  assert.equal(value("Recorded fees"), undefined);
  assert.equal(value("Orders"), "4");
  const from = document.querySelector("input")!;
  const changeFrom = (date: string) => act(() => {
    const input = window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(input, "value")!.set!.call(from, date);
    from.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  await changeFrom("2027-01-03");
  assert.match(document.querySelector('[role="alert"]')!.textContent!, /valid date range/);
  assert.equal(value("Orders"), undefined);
  assert.equal(requests.length, 2);

  failing = true;
  await changeFrom("2027-01-02");
  assert.deepEqual(requests.at(-1), ["2027-01-02", "2027-01-02"]);
  assert.ok(document.querySelector('[role="alert"]'));
  assert.equal(value("Net collections"), undefined);
  failing = false;
  await act(() => document.querySelector("button")!.click());
  assert.equal(requests.length, 4);
  assert.equal(value("Net collections"), "₹205.94");
  assert.equal(value("Recorded fees"), undefined);
  assert.equal(document.querySelector('[role="alert"]'), null);
  await act(() => document.querySelector<HTMLInputElement>('[type="checkbox"]')!.click());
  assert.deepEqual(requests.at(-1), ["2027-01-01", "2027-01-01"]);
  assert.match(document.body.textContent!, /Previous ₹322.00/);
  let csv = "";
  t.mock.method(URL, "createObjectURL", (file: Blob) => {
    void file.text().then(text => { csv = text; });
    return "blob:report";
  });
  t.mock.method(window.HTMLAnchorElement.prototype, "click", () => {});
  await act(() => document.querySelector("button")!.click());
  assert.match(csv, /Merchandise sales,INR,322,322/);
  assert.doesNotMatch(csv, /Recorded fees/);
});

test("routing keeps distinct Quick and Standard settings and rejects invalid windows", async t => {
  const dom = new JSDOM('<main id="routing"></main>', { url: "http://localhost/admin/settings/quick-delivery" });
  const { window } = dom;
  const { document } = window;
  const original = globalThis.FormData;
  Object.assign(globalThis, { window, document, FormData: window.FormData, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import("react-dom/client");
  const { WarehouseRouting } = await import("@/features/admin/settings/components/warehouse-routing");
  const { settingsAdminService } = await import("@/features/admin/settings/api.service");
  const root = createRoot(document.getElementById("routing")!);
  t.after(async () => {
    await act(() => root.unmount());
    window.close();
    Object.assign(globalThis, { FormData: original });
    for (const key of ["window", "document", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, key);
  });
  const saved: unknown[] = [];
  t.mock.method(settingsAdminService, "getRoutingHistory", async () => ({data:{standardDays:0,quickDays:7}}));
  t.mock.method(settingsAdminService, "saveRoutingHistory", async (data: unknown) => {
    saved.push(data);
    return {data, message:"Saved"};
  });
  await act(() => root.render(<WarehouseRouting />));
  const form = document.querySelector("form")!;
  const quick = form.querySelector<HTMLInputElement>('[name="quickDays"]')!;
  const standard = form.querySelector<HTMLInputElement>('[name="standardDays"]')!;
  assert.equal(quick.value, "7");
  standard.value = "366";
  assert.equal(form.checkValidity(), false);
  standard.value = "30";
  quick.value = "0";
  await act(() => form.requestSubmit());
  assert.deepEqual(saved, [{standardDays:30,quickDays:0}]);
});
