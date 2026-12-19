import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";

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
globalThis.location = { hostname: "localhost" };
const { loadShopTeam, saveShiftDay, updateTeamMember } = await import("../src/data/team.js");
const { loadShopClients, appendClient } = await import("../src/data/clients.js");
const { saveServices, loadShopServices, listServicesForBooking } = await import("../src/data/services.js");
const { loadShopAppointments, appointmentToPendingBooking, addAppointmentFromBooking, listAppointments } =
  await import("../src/data/appointments.js");
const { loadShopBlockedTimes, addBlockedTime, removeBlockedTime } = await import("../src/data/blockedTimes.js");
const { bookingTimeSlots, slotClashLabel, shiftBookingMonth } = await import("../src/pages/calendarBookingTimePanel.js");

const cut = { name: "Cut", priceType: "fixed", price: "42.50", duration: "45 min" };
const booking = {
  date: "2026-12-19", staffName: "Harry Maher", hour: 10, minute: 0,
  services: [cut], client: { id: "client", name: "Amy" },
};
const block = { date: booking.date, staffName: booking.staffName, start: 645, duration: 15 };

beforeEach(async () => {
  storage.clear();
  globalThis.fetch = async () => assert.fail("Unexpected network request");
  await Promise.all([loadShopTeam(), loadShopAppointments(), loadShopBlockedTimes(), loadShopClients(), loadShopServices()]);
});

test("month navigation clamps to February, including leap years", () => {
  assert.equal(shiftBookingMonth("2027-01-31", 1), "2027-02-28");
  assert.equal(shiftBookingMonth("2028-03-31", -1), "2028-02-29");
  assert.equal(shiftBookingMonth("2026-12-31", 1), "2027-01-31");
});

test("time choices follow Sundays, partial time off and the full service duration", async () => {
  const sunday = { ...booking, date: "2026-12-20" };
  assert.deepEqual(bookingTimeSlots(sunday), []);
  const slots = bookingTimeSlots({ ...sunday, staffName: "Connor Braddock" });
  assert.equal(slots[0].label, "10:00am");
  assert.equal(slots.at(-1).label, "6:15pm");
  assert.deepEqual(bookingTimeSlots({ ...booking, staffName: "Kale Emery", date: "2026-12-17" }), []);
  await saveShiftDay(booking.staffName, 5, { kind: "time-off", start: 660, end: 720 });
  const labels = bookingTimeSlots(booking).map((row) => row.label);
  assert.ok(labels.includes("10:15am") && labels.includes("12:00pm"));
  assert.ok(!labels.includes("10:30am") && !labels.includes("11:45am"));
  await assert.rejects(addAppointmentFromBooking({ ...booking, minute: 30 }), /shift/);
  await assert.rejects(addBlockedTime({ ...block, duration: 30 }), /shift/);
  await assert.rejects(addAppointmentFromBooking({ ...booking, hour: null, minute: null }), /time/);
});

test("local edits preserve client and identity, respect blocks and survive reload", async () => {
  const saved = await addAppointmentFromBooking(booking);
  const draft = appointmentToPendingBooking(saved);
  const lunch = await addBlockedTime(block);
  assert.equal(slotClashLabel(draft, draft), "");
  assert.equal(slotClashLabel(draft, { ...draft, minute: 15 }), "Blocked");
  await assert.rejects(addAppointmentFromBooking({ ...draft, minute: 15 }), /blocked/);
  await assert.rejects(addBlockedTime({ ...block, start: 630 }), /appointment/);
  await assert.rejects(addBlockedTime(block), /block/);
  await removeBlockedTime(lunch.id);
  await addAppointmentFromBooking({ ...draft, minute: 15 });
  const rows = await loadShopAppointments();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, saved.id);
  assert.equal(rows[0].clientId, "client");
  assert.equal(rows[0].minute, 15);
});

test("renaming demo staff keeps bookings and blocked time on their calendar", async () => {
  await addAppointmentFromBooking(booking);
  await addBlockedTime(block);
  await updateTeamMember({ name: "Renamed" }, { name: booking.staffName });
  await loadShopTeam();
  assert.equal((await loadShopAppointments())[0].staffName, "Renamed");
  assert.equal((await loadShopBlockedTimes())[0].staffName, "Renamed");
});

test("demo clients and an intentionally empty service list persist across reload", async () => {
  const client = await appendClient({ name: "Amy" });
  assert.ok(client.id);
  assert.equal((await loadShopClients()).at(-1).id, client.id);
  await saveServices([]);
  await loadShopServices();
  assert.deepEqual(listServicesForBooking(), []);
});

test("shop lists continue past PostgREST's 1000 row limit", async () => {
  storage.set("sessions.auth", JSON.stringify({ accessToken: "test", expiresAt: Date.now() + 3600000 }));
  storage.set("sessions.tenant.id", "shop");
  globalThis.fetch = async (url) => {
    if (url.includes("/businesses?")) return Response.json([{ id: "shop" }]);
    const offset = new URL(url).searchParams.get("offset");
    if (offset === "1000") return Response.json([{ id: "last", name: "Last" }]);
    assert.equal(offset, "0");
    return Response.json(Array.from({ length: 1000 }, (_, i) => ({ id: `c${i}`, name: `Client ${i}` })));
  };
  const clients = await loadShopClients();
  assert.equal(clients.length, 1001);
  assert.equal(clients.at(-1).id, "last");
});

test("signed-in saves use single shop-scoped RPCs; rejected edits leave cache unchanged", async () => {
  storage.set("sessions.auth", JSON.stringify({ accessToken: "test", expiresAt: Date.now() + 3600000 }));
  storage.set("sessions.tenant.id", "shop");
  const posts = [];
  let fail = false;
  globalThis.fetch = async (url, { body }) => {
    const path = new URL(url).pathname.split("/rest/v1/")[1];
    if (path === "businesses") return Response.json([{ id: "shop" }]);
    if (path === "staff") return Response.json([{ id: "staff", name: booking.staffName }]);
    if (path === "appointments" || path === "blocked_times") return Response.json([]);
    const input = JSON.parse(body);
    posts.push([path, input]);
    if (fail) return Response.json({ message: "Already booked" }, { status: 409 });
    return Response.json({
      id: path === "rpc/save_appointment" ? "apt" : "block",
      starts_at: input.p_starts_at, staff: { name: booking.staffName }, client_id: input.p_client_id,
      customer_name: input.p_customer_name, duration_minutes: input.p_minutes ?? 45,
      appointment_services: input.p_services,
    });
  };
  await Promise.all([loadShopTeam(), loadShopAppointments(), loadShopBlockedTimes()]);
  const saved = await addAppointmentFromBooking(booking);
  const draft = appointmentToPendingBooking(saved);
  await addAppointmentFromBooking({ ...draft, hour: 11 });
  await addBlockedTime(block);
  assert.deepEqual(posts.map(([path]) => path), ["rpc/save_appointment", "rpc/save_appointment", "rpc/add_blocked_time"]);
  assert.equal(posts[0][1].p_appointment_id, null);
  assert.equal(posts[1][1].p_appointment_id, "apt");
  assert.equal(posts[1][1].p_client_id, "client");
  assert.equal(posts[1][1].p_services[0].price_cents, 4250);
  for (const [, input] of posts) {
    assert.equal(input.p_staff_id, "staff");
    assert.equal(input.p_business_id, "shop");
    assert.ok(input.p_timezone);
  }
  fail = true;
  await assert.rejects(addAppointmentFromBooking({ ...draft, hour: 12 }), /Already booked/);
  assert.deepEqual(listAppointments().map((row) => row.hour), [11]);
  assert.ok(!storage.has("sessions.appointments::shop"));
});
