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
const { loadShopClients, appendClient, updateClient } = await import("../src/data/clients.js");
const { saveServices, loadShopServices, listServicesForBooking } = await import("../src/data/services.js");
const { loadShopAppointments, appointmentToPendingBooking, addAppointmentFromBooking, listAppointments } =
  await import("../src/data/appointments.js");
const { loadShopBlockedTimes, addBlockedTime, updateBlockedTime, removeBlockedTime, listBlockedTimes } = await import("../src/data/blockedTimes.js");
const { openBlockStarts, nextBlockSlot } = await import("../src/pages/calendarBlockedTime.js");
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

test("outside hours are opt-in per appointment, including services ending after the shift", async () => {
  const late = { ...booking, hour: 18, minute: 45 };
  const allowed = { ...late, allowOutsideShift: true };
  assert.equal(slotClashLabel(late, late), "Outside shift");
  assert.equal(slotClashLabel(allowed, late), "");
  const slots = bookingTimeSlots(allowed);
  assert.equal(slots.find((slot) => slot.label === "6:45pm").outside, true);
  assert.equal(slots.at(-1).label, "11:15pm");
  await assert.rejects(addAppointmentFromBooking(late), /shift/);
  const saved = await addAppointmentFromBooking(allowed);
  await assert.rejects(addAppointmentFromBooking({ ...allowed, hour: 19, minute: 0 }), /overlaps/);
  const draft = appointmentToPendingBooking(saved);
  const edited = await addAppointmentFromBooking({ ...draft, hour: 20, allowOutsideShift: true });
  assert.equal(edited.id, saved.id);
  assert.deepEqual(await loadShopAppointments(), [edited]);
  await assert.rejects(addAppointmentFromBooking(late), /shift/);
  await assert.rejects(addAppointmentFromBooking({ ...allowed, hour: 23 }), /one day/);
  await addBlockedTime({ ...block, start: 1125 });
  await assert.rejects(addAppointmentFromBooking(allowed), /blocked/);
  await assert.rejects(addBlockedTime({ ...block, start: 1200, allowOutsideShift: true }), /shift/);
});

test("the appointment override opens closed days but cannot override partial or full leave", async () => {
  const sunday = { ...booking, date: "2026-12-20", allowOutsideShift: true };
  assert.ok(bookingTimeSlots(sunday).length);
  await addAppointmentFromBooking(sunday);
  const early = { ...booking, hour: 8, allowOutsideShift: true };
  await saveShiftDay(booking.staffName, 5, { kind: "time-off", start: 510, end: 720 });
  assert.ok(!bookingTimeSlots(early).some((slot) => slot.label === "8:00am"));
  await assert.rejects(addAppointmentFromBooking(early), /time off/);
  await addAppointmentFromBooking({ ...early, hour: 7, minute: 45 });
  await saveShiftDay(booking.staffName, 5, { kind: "time-off" });
  assert.deepEqual(bookingTimeSlots(early), []);
  await assert.rejects(addAppointmentFromBooking(early), /time off/);
});

test("block suggestions keep the chosen staff member and skip days off, bookings and existing blocks", async () => {
  const sunday = "2026-12-20";
  const date = "2026-12-21";
  const staffName = "Kale Emery";
  assert.equal(openBlockStarts(sunday, staffName).size, 0);
  assert.ok(openBlockStarts(sunday, "Connor Braddock").has(16 * 60 + 45));
  await addAppointmentFromBooking({ ...booking, date, staffName });
  await addBlockedTime({ ...block, date, staffName });
  assert.deepEqual(nextBlockSlot(sunday, staffName), { date, staffName, hour: 11, minute: 0 });
  await addBlockedTime({ date, staffName, start: 660, duration: 480 });
  assert.equal(openBlockStarts(date, staffName).size, 0);
  assert.equal(nextBlockSlot(sunday, staffName).date, "2026-12-22");
  for (let i = 0; i < 7; i++) await saveShiftDay(staffName, i, { kind: "closed" });
  assert.equal(nextBlockSlot(sunday, staffName), null);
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

test("editing a block ignores only itself, preserves its ID and releases the old time", async () => {
  await addAppointmentFromBooking(booking);
  const original = await addBlockedTime(block);
  const other = await addBlockedTime({ ...block, start: 690 });
  const extended = await updateBlockedTime(original.id, { ...block, title: "Break", duration: 45 });
  assert.equal(extended.id, original.id);
  assert.equal(extended.title, "Break");
  assert.equal(extended.durationMinutes, 45);
  await assert.rejects(updateBlockedTime(original.id, { ...block, duration: 60 }), /another block/);
  await assert.rejects(updateBlockedTime(original.id, { ...block, start: 630 }), /appointment/);
  await assert.rejects(updateBlockedTime(original.id, { ...block, start: 540 }), /shift/);
  assert.deepEqual(await loadShopBlockedTimes(), [extended, other]);
  const moved = await updateBlockedTime(original.id, {
    ...block, staffName: "Connor Braddock", date: "2026-12-20", start: 720,
  });
  assert.equal(moved.id, original.id);
  assert.deepEqual(await loadShopBlockedTimes(), [moved, other]);
  assert.ok(openBlockStarts(block.date, block.staffName).has(block.start));
  assert.ok(!openBlockStarts(moved.date, moved.staffName).has(720));
  await removeBlockedTime(moved.id);
  await assert.rejects(updateBlockedTime(moved.id, block), /no longer exists/);
  assert.deepEqual(listBlockedTimes(), [other]);
});

test("shop block edits recheck shifts and only publish a confirmed, scoped update", async () => {
  storage.set("sessions.auth", JSON.stringify({ accessToken: "test", expiresAt: Date.now() + 3600000 }));
  storage.set("sessions.tenant.id", "shop");
  const original = { id: "break", staff: { name: block.staffName }, duration_minutes: 15,
    starts_at: new Date(2026, 11, 19, 10, 45).toISOString(), title: "Break" };
  let patchResult = [];
  let checked = false;
  globalThis.fetch = async (url, { method, body }) => {
    const path = url.split("/rest/v1/")[1];
    if (path.startsWith("businesses?")) return Response.json([{ id: "shop" }]);
    if (path.startsWith("staff?")) return Response.json([{ id: "staff", name: block.staffName }]);
    if (path.startsWith("blocked_times?") && method === "GET") return Response.json([original]);
    const data = JSON.parse(body);
    if (path === "rpc/check_staff_shift") {
      assert.equal(method, "POST");
      assert.equal(data.p_staff_id, "staff");
      assert.equal(data.p_minutes, 30);
      assert.equal(data.p_starts_at, original.starts_at);
      assert.ok(data.p_timezone);
      checked = true;
      return new Response(null, { status: 204 });
    }
    assert.ok(checked);
    checked = false;
    assert.equal(method, "PATCH");
    assert.equal(path, "blocked_times?id=eq.break&business_id=eq.shop");
    assert.deepEqual(data, { staff_id: "staff", starts_at: original.starts_at, duration_minutes: 30, title: "Lunch" });
    return Response.json(patchResult);
  };
  await Promise.all([loadShopTeam(), loadShopBlockedTimes()]);
  const input = { ...block, duration: 30, title: "Lunch" };
  await assert.rejects(updateBlockedTime(original.id, input), /Reload/);
  assert.equal(listBlockedTimes()[0].title, "Break");
  patchResult = [{ ...original, duration_minutes: 30, title: "Lunch" }];
  const edited = await updateBlockedTime(original.id, input);
  assert.equal(edited.id, original.id);
  assert.equal(edited.durationMinutes, 30);
  assert.deepEqual(listBlockedTimes(), [edited]);
  assert.ok(!storage.has("sessions.blockedTimes::shop"));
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

test("saving a client photo keeps it after reload and ignores a preview blob", async () => {
  const photo = "data:image/jpeg;base64,abc";
  const saved = await updateClient("Larry June", { name: "Larry June", email: "larry@sessions.com", phone: "+61 400112233", avatarSrc: photo });
  assert.equal(saved.avatarSrc, photo);
  assert.equal((await loadShopClients()).find((client) => client.name === "Larry June").avatarSrc, photo);
  await updateClient("Larry June", { name: "Larry June", email: "larry@sessions.com", phone: "+61 400112233", avatarSrc: "blob:preview" });
  assert.equal((await loadShopClients()).find((client) => client.name === "Larry June").avatarSrc, undefined);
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
  assert.equal(posts[2][1].p_minutes, 15);
  assert.equal(posts[2][1].p_starts_at, new Date(2026, 11, 19, 10, 45).toISOString());
  assert.ok(posts.every(([, input]) => !("p_allow_outside_shift" in input)));
  for (const [, input] of posts) {
    assert.equal(input.p_staff_id, "staff");
    assert.equal(input.p_business_id, "shop");
    assert.ok(input.p_timezone);
  }
  fail = true;
  await assert.rejects(addBlockedTime({ ...block, start: 720 }), /Already booked/);
  assert.deepEqual(listBlockedTimes().map((row) => [row.staffName, row.hour, row.minute]), [[booking.staffName, 10, 45]]);
  assert.ok(!storage.has("sessions.blockedTimes::shop"));
  await assert.rejects(addAppointmentFromBooking({ ...draft, hour: 12 }), /Already booked/);
  assert.deepEqual(listAppointments().map((row) => row.hour), [11]);
  fail = false;
  await addAppointmentFromBooking({ ...draft, hour: 20, allowOutsideShift: true });
  assert.equal(posts.at(-1)[0], "rpc/save_appointment");
  assert.equal(posts.at(-1)[1].p_allow_outside_shift, true);
  assert.equal(posts.at(-1)[1].p_appointment_id, "apt");
  await addAppointmentFromBooking({ ...draft, hour: 12, allowOutsideShift: true });
  assert.ok(!("p_allow_outside_shift" in posts.at(-1)[1]));
  assert.ok(!storage.has("sessions.appointments::shop"));
});
