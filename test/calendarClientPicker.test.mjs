import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("/src/")) return next(new URL(`..${specifier}`, import.meta.url).href, context);
    if (specifier.startsWith("/ds/")) return next(new URL(`../vendor${specifier}`, import.meta.url).href, context);
    return next(specifier, context);
  },
});

const storage = new Map();
Object.defineProperty(globalThis, "localStorage", { value: {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
} });
globalThis.location = { hostname: "localhost", search: "" };
globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: true }) };
globalThis.HTMLButtonElement = class {};
const { bindCalendarClientPicker } = await import("../src/pages/calendarClientPicker.js");
const { setupToast } = await import("../src/components/toast.js");

const when = { date: "2026-12-19", staffName: "Harry Maher", hour: 12, minute: 15 };
const cut = { id: "cut", name: "Cut", duration: "30 min", priceType: "fixed", price: "40.00" };
const trim = { ...cut, id: "trim", name: "Trim" };

// Exercise delegated drawer handlers and the real local save path without animations.
function drawer() {
  storage.clear();
  storage.set("sessions.services", JSON.stringify([cut, trim, { ...cut, id: "other" }]));
  let active, cards = [], error;
  const handlers = new Map();
  const element = () => ({
    dataset: {}, style: {}, setAttribute() {}, querySelector() {}, replaceChildren() {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  });
  globalThis.document = {
    body: element(), addEventListener: (_, fn) => handlers.set("escape", [fn]),
    createElement: () => ({ ...element(), remove() { error = null; } }),
  };
  const serviceBack = { dataset: { calendarBookingBackTo: "client" } };
  const nodes = {
    "[data-calendar-client-picker]": element(),
    "[data-calendar-booking-summary-host]": element(),
    "[data-calendar-booking-time-host]": element(),
    "[data-calendar-booking-service-list-host]": {
      replaceChildren() { cards = []; },
      set innerHTML(html) {
        cards = [...html.matchAll(/<div class="sessions-selector([^"]*)"[^>]+data-calendar-service-pick="(\d+)"/g)]
          .map(([, classes, index]) => ({
            dataset: { calendarServicePick: index }, selected: classes.includes("is-selected"),
          }));
      },
    },
  };
  for (const [panel, attr] of Object.entries({
    client: "client-picker-list", staff: "staff-picker", service: "booking-service",
    summary: "booking-summary", time: "booking-time",
  })) {
    const selector = `[data-calendar-${attr}-panel]`;
    const node = nodes[selector] = element();
    node.matches = (s) => s === selector;
    node.classList.toggle = (_, on) => { if (on) active = node; };
    node.querySelector = (s) => {
      if (s === "[data-calendar-booking-service-list-host]:empty") return !cards.length;
      if (s === "[data-calendar-booking-back]" && panel === "service") return serviceBack;
      if (s === "[data-calendar-booking-back]" && panel === "time") return { dataset: { calendarBookingBackTo: "service" } };
    };
    node.prepend = (note) => { error = note; };
    node.panel = panel;
  }
  const changed = [];
  const root = {
    dataset: {},
    querySelector: (s) => s.endsWith(".is-step-active") ? active : nodes[s],
    querySelectorAll(s) {
      if (s === "[data-calendar-service-pick].is-selected") return cards.filter((card) => card.selected);
      if (s === "[data-appointment-save-error]" && error) return [error];
      return [];
    },
    addEventListener(type, fn) { handlers.set(type, [...(handlers.get(type) || []), fn]); },
    dispatchEvent(event) { if (event.type === "sessions:appointments-changed") changed.push(event.detail.appointment); },
  };
  bindCalendarClientPicker(root);
  const send = (type, detail) => handlers.get(type).forEach((fn) => fn({ detail, key: "Escape", preventDefault() {} }));
  const click = (name, dataset = {}) => {
    const target = { dataset, closest: (s) => s.includes(`[data-calendar-${name}]`) || active.matches(s) ? target : null };
    handlers.get("click").forEach((fn) => fn({ target, preventDefault() {} }));
  };
  return {
    send, click, changed, serviceBack, root,
    get panel() { return active.panel; },
    get selected() { return cards.flatMap((card, i) => card.selected ? [i] : []); },
    get error() { return error?.textContent; },
    select(i) { cards[i].selected = true; },
    pickTime(value) {
      const select = { selectedOptions: [{ value }] };
      handlers.get("change").forEach((fn) => fn({ target: { matches: () => false, closest: () => select } }));
    },
    allowOutsideShift(checked) {
      const target = { checked, matches: (s) => s === "[data-calendar-allow-outside-shift]" };
      handlers.get("change").forEach((fn) => fn({ target }));
    },
    booking: () => JSON.parse(root.dataset.calendarPendingBooking),
  };
}

test("closing a service edit cannot make the next Add skip time or inherit a selection", async () => {
  const d = drawer();
  d.send("sessions:slot-booking", { action: "appointment", ...when });
  d.click("client-walk-in");
  d.select(0);
  d.click("service-continue");
  assert.equal(d.panel, "summary");
  assert.equal(d.booking().time, "12:15pm");
  d.click("booking-service-add");
  assert.equal(d.serviceBack.dataset.calendarBookingBackTo, "summary");
  d.click("client-picker-close");
  d.send("sessions:slot-booking", { action: "appointment", fromCalendarAdd: true, date: when.date });
  assert.equal(d.panel, "staff");
  assert.equal(d.serviceBack.dataset.calendarBookingBackTo, "client");
  assert.equal(d.root.dataset.calendarServiceReturn, undefined);
  d.click("staff-pick", { calendarStaffPick: when.staffName });
  d.click("client-walk-in");
  assert.deepEqual(d.selected, []);
  d.select(1);
  d.click("service-continue");
  assert.equal(d.panel, "time");
  assert.equal(d.booking().time, "");
  d.click("time-continue");
  assert.equal(d.panel, "time");
  d.pickTime("1:30pm");
  d.click("time-continue");
  assert.equal(d.panel, "summary");
  d.click("booking-book");
  await new Promise(setImmediate);
  assert.equal(d.changed.length, 1);
  assert.equal(d.changed[0].hour, 13);
  assert.equal(d.changed[0].minute, 30);
  assert.deepEqual(d.changed[0].services, [trim]);
});

test("after-hours calendar clicks keep the time and require an explicit override to book", async () => {
  const d = drawer();
  d.send("sessions:slot-booking", { action: "appointment", ...when, hour: 20 });
  d.click("client-walk-in");
  d.select(0);
  d.click("service-continue");
  assert.equal(d.panel, "time");
  assert.equal(d.booking().time, "8:15pm");
  d.click("time-continue");
  assert.equal(d.panel, "time");
  d.allowOutsideShift(true);
  d.click("time-staff-pick", { calendarTimeStaffPick: "Connor Braddock" });
  assert.equal(d.booking().allowOutsideShift, false);
  d.allowOutsideShift(true);
  d.click("time-continue");
  assert.equal(d.panel, "summary");
  d.allowOutsideShift(false);
  d.click("booking-book");
  assert.match(d.error, /outside shift/);
  assert.equal(d.changed.length, 0);
  d.allowOutsideShift(true);
  d.click("booking-book");
  await new Promise(setImmediate);
  assert.equal(d.changed.length, 1);
  assert.equal(d.changed[0].hour, 20);
  assert.equal(d.changed[0].minute, 15);
  assert.equal(d.changed[0].staffName, "Connor Braddock");
  d.send("sessions:slot-booking", { action: "appointment", ...when, hour: 21 });
  assert.ok(!d.booking().allowOutsideShift);
});

test("cancelling a replacement time or the last service removal restores the original summary", () => {
  const d = drawer();
  d.send("sessions:slot-booking", { action: "appointment", ...when, hour: 18 });
  d.click("client-walk-in");
  d.select(0);
  d.click("service-continue");
  const before = d.booking();
  d.click("booking-service-add");
  d.select(1);
  d.click("service-continue");
  assert.equal(d.panel, "time");
  d.pickTime("5:30pm");
  d.click("booking-back");
  d.send("escape");
  assert.equal(d.panel, "summary");
  assert.deepEqual(d.booking(), before);
  d.click("summary-service-remove", { calendarSummaryServiceRemove: "0" });
  assert.deepEqual(d.selected, []);
  d.click("booking-back");
  assert.equal(d.panel, "summary");
  assert.deepEqual(d.booking(), before);
});

test("Back and Escape cancel changes; saved edits retain service snapshots and update the original", async (t) => {
  const d = drawer();
  const label = { textContent: "" };
  const close = { addEventListener(_, handler) { this.dismiss = handler; } };
  const toast = {
    isConnected: true,
    classList: { add() {}, remove() {} },
    querySelector: (selector) => selector === "button" ? close : label,
  };
  t.mock.method(document, "createElement", () => toast, { times: 1 });
  setupToast({ querySelector: () => ({ append() {} }) });
  const services = [
    { ...trim, id: "retired", name: "Retired" },
    { ...cut, name: "Original", price: "19.00" },
    { ...trim, id: "", price: "24.00" },
  ];
  const rows = JSON.stringify([{ ...when, id: "a", customerName: "Walk in", services }]);
  storage.set("sessions.appointments", rows);
  d.send("sessions:appointment-checkout", { appointmentId: "a" });
  for (const action of ["escape", "back"]) {
    d.click("booking-service-add");
    assert.deepEqual(d.selected, [0, 1, 3]);
    d.select(2);
    if (action === "escape") d.send("escape");
    else d.click("booking-back");
    assert.equal(d.panel, "summary");
    assert.deepEqual(d.booking().services, services);
  }
  d.click("booking-service-add");
  d.select(2);
  d.click("service-continue");
  assert.equal(d.panel, "summary");
  d.click("summary-time-pick", { calendarSummaryTimePick: "1:30pm" });
  assert.equal(d.booking().hour, 13);
  storage.delete("sessions.appointments");
  d.click("booking-book");
  await new Promise(setImmediate);
  assert.ok(d.error);
  assert.equal(d.panel, "summary");
  assert.equal(d.changed.length, 0);
  assert.equal(label.textContent, "");
  assert.equal(toast.inert, true);

  storage.set("sessions.appointments", rows);
  d.click("booking-book");
  d.click("booking-book");
  await new Promise(setImmediate);
  assert.equal(d.changed.length, 1);
  assert.equal(d.changed[0].id, "a");
  assert.equal(label.textContent, "Appointment updated");
  assert.equal(toast.inert, false);
  close.dismiss();
  assert.equal(toast.inert, true);
  assert.deepEqual(d.changed[0].services, [...services, { ...cut, id: "other" }]);
  assert.deepEqual(JSON.parse(storage.get("sessions.appointments")), d.changed);
});
