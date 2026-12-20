import { formatHourBookingLabel, resolveHourTime } from "/ds/src/components/patterns/hourTime.js";
import { toNavigatorDateValue } from "/ds/src/components/patterns/navigator.js";
import { listClients } from "/src/data/clients.js";
import { durationLabel, durationMinutes, listServicesForBooking, priceCents, totalServicePrice } from "/src/data/services.js";
import { currentBusiness, loadAuthSession, requireLoadedShop, shopRequest, shopRows } from "/src/data/supabaseAuth.js";
import { tenantLocalKey } from "/src/data/tenantScope.js";
import { availabilityIssue, findAppointmentConflict } from "/src/data/availability.js";
import { listTeam } from "/src/data/team.js";
import { SHIFT_TEAM } from "/src/pages/shiftStore.js";

const STORAGE_KEY = "sessions.appointments";

export { findAppointmentConflict };
let shop = null;

function readLocalAppointments() {
  try {
    const parsed = JSON.parse(localStorage.getItem(tenantLocalKey(STORAGE_KEY)) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAppointments(rows) {
  try {
    localStorage.setItem(tenantLocalKey(STORAGE_KEY), JSON.stringify(rows));
  } catch {
    throw new Error("Couldn’t save this appointment on this device.");
  }
}

function copyAppointment(row) {
  return {
    ...row,
    services: (row.services || []).map((service) => ({ ...service })),
  };
}

function currentAppointments() {
  return loadAuthSession() ? shop?.rows ?? [] : readLocalAppointments();
}

export function listAppointments() {
  return currentAppointments().map(copyAppointment);
}

export function appointmentById(id) {
  const row = currentAppointments().find((item) => item.id === id);
  if (!row) return null;
  const appointment = copyAppointment(row);
  // Clients can finish loading after the grid. Resolve contact details only when opening a booking.
  const client = row.clientId && listClients().find((item) => item.id === row.clientId);
  if (client) {
    appointment.clientEmail = client.email;
    appointment.avatarSrc = client.avatarSrc || appointment.avatarSrc;
    appointment.avatarInitial = client.avatarInitial || appointment.avatarInitial;
  }
  return appointment;
}

function resolveBookingStart(booking) {
  const hour = Number(booking.hour);
  const minute = Number(booking.minute);
  if (booking.hour != null && booking.hour !== "" && booking.minute != null && booking.minute !== "" &&
      Number.isInteger(hour) && hour >= 0 && hour < 24 && Number.isInteger(minute) && minute >= 0 && minute < 60) {
    return { hour, minute };
  }
  const time = String(booking.time || "").trim().toLowerCase().replace(/\s/g, "");
  const match = /^(\d{1,2}):(\d{2})(am|pm)$/.exec(time);
  if (!match || +match[1] < 1 || +match[1] > 12 || +match[2] >= 60) return { hour: null, minute: null };
  let h = Number(match[1]);
  const m = Number(match[2]);
  if (match[3] === "pm" && h < 12) h += 12;
  if (match[3] === "am" && h === 12) h = 0;
  return { hour: h, minute: m };
}

function isWalkInClient(client) {
  const name = String(client?.name || "").trim().toLowerCase();
  return name === "walk in" || name === "walk-in";
}

export function formatAppointmentDuration(minutes) {
  const total = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours && mins) return `${hours}h ${mins}min`;
  if (hours) return `${hours}h`;
  return `${mins}min`;
}

export function formatAppointmentTimeHeader(hour, minute, durationMinutes) {
  const start = resolveHourTime(hour, minute);
  const endTotal = hour * 60 + minute + durationMinutes;
  const end = resolveHourTime(Math.floor(endTotal / 60) % 24, endTotal % 60);
  return `${start.time}${start.period} – ${end.time}${end.period}`;
}

function bookingServices(booking) {
  if (Array.isArray(booking.services) && booking.services.length) return booking.services;
  return booking.service?.name ? [booking.service] : [];
}

export function createAppointmentFromBooking(booking) {
  const services = bookingServices(booking);
  const duration = services.reduce((sum, service) => sum + durationMinutes(service.duration), 0) || 15;
  const { hour, minute } = resolveBookingStart(booking);
  const client = booking.client ?? {};

  const walkIn = !client.id && isWalkInClient(client);

  return {
    id: booking.appointmentId || globalThis.crypto?.randomUUID?.() || String(Date.now()),
    date: String(booking.date || ""),
    staffName: String(booking.staffName || ""),
    hour,
    minute,
    time: String(booking.time || formatHourBookingLabel(hour, minute)),
    durationMinutes: duration,
    durationLabel: formatAppointmentDuration(duration),
    customerName: String(client.name || "Walk in"),
    walkIn,
    clientId: walkIn ? "" : String(client.id || ""),
    avatarSrc: String(client.avatarSrc || ""),
    avatarInitial: String(client.avatarInitial || ""),
    clientEmail: String(client.email || ""),
    services: services.map((service) => ({ ...service })),
    serviceType: services.map((service) => service.name).filter(Boolean).join(", ") || "Appointment",
    priceLabel: totalServicePrice(services),
    status: "Booked",
  };
}

export function appointmentToPendingBooking(appointment) {
  const walkIn =
    appointment.walkIn ?? /walk[\s-]?in/i.test(String(appointment.customerName || ""));
  const catalog = listServicesForBooking();
  let services = Array.isArray(appointment.services) ? appointment.services : [];
  if (!services.length && appointment.serviceType) {
    services = appointment.serviceType
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean)
      .map(
        (name) =>
          catalog.find((row) => row.name === name) ?? {
            name,
            description: "",
            duration: formatAppointmentDuration(appointment.durationMinutes),
            priceType: "fixed",
            price: "0.00",
          },
      );
  }

  return {
    appointmentId: appointment.id,
    date: appointment.date,
    time: appointment.time || formatHourBookingLabel(appointment.hour, appointment.minute),
    hour: appointment.hour,
    minute: appointment.minute,
    staffName: appointment.staffName,
    client: {
      id: appointment.clientId || "",
      name: walkIn ? "Walk in" : appointment.customerName,
      email: appointment.clientEmail || "",
      avatarSrc: appointment.avatarSrc || "",
      avatarInitial: appointment.avatarInitial || "",
    },
    services,
    service: services[0],
  };
}

export function normalizeBookingForSave(booking = {}) {
  const roster = listTeam() || [];
  const demoFallback = loadAuthSession() ? "" : SHIFT_TEAM[0]?.name || "";
  const staffName = String(booking.staffName || roster[0]?.name || demoFallback).trim();
  const date = String(booking.date || toNavigatorDateValue(new Date())).trim();
  const normalized = { ...booking, staffName, date };
  const { hour, minute } = resolveBookingStart(normalized);
  return {
    ...normalized,
    hour,
    minute,
    time: hour == null ? "" : formatHourBookingLabel(hour, minute),
  };
}

export function startsAtIso(appointment) {
  const [year, month, day] = String(appointment.date || "").split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1, appointment.hour || 0, appointment.minute || 0, 0, 0).toISOString();
}

function statusLabel(status) {
  return status === "cancelled" ? "Cancelled" : "Booked";
}

function serviceFromRow(row) {
  return {
    id: row.service_id || "",
    name: row.name,
    description: "",
    duration: durationLabel(row.duration_minutes),
    priceType: row.price_type,
    price: (Number(row.price_cents) / 100).toFixed(2),
  };
}

function fromAppointmentRow(row) {
  const start = new Date(row.starts_at);
  const hour = start.getHours();
  const minute = start.getMinutes();
  const services = (row.appointment_services || [])
    .slice()
    .sort((left, right) => left.position - right.position)
    .map(serviceFromRow);
  const duration = Number(row.duration_minutes) || 15;
  return {
    id: row.id,
    date: toNavigatorDateValue(start),
    staffName: row.staff?.name || "",
    hour,
    minute,
    time: formatHourBookingLabel(hour, minute),
    durationMinutes: duration,
    durationLabel: formatAppointmentDuration(duration),
    customerName: row.customer_name,
    walkIn: !!row.walk_in,
    clientId: row.client_id || "",
    avatarInitial: String(row.customer_name || "").slice(0, 1),
    services,
    serviceType: services.map((service) => service.name).filter(Boolean).join(", ") || "Appointment",
    priceLabel: totalServicePrice(services),
    status: statusLabel(row.status),
  };
}

export async function staffIdForName(name) {
  const staffName = String(name || "").trim();
  const matches = listTeam().filter((person) => person.name === staffName);
  if (matches.length !== 1 || !matches[0].id) throw new Error("Choose an existing, uniquely named team member.");
  return matches[0].id;
}

async function persistAppointment(businessId, appointment, editId, allowOutsideShift) {
  const saved = await shopRequest("rpc/save_appointment", {
    method: "POST",
    body: {
      p_business_id: businessId,
      p_appointment_id: editId || null,
      p_staff_id: await staffIdForName(appointment.staffName),
      p_client_id: appointment.clientId || null,
      p_customer_name: appointment.customerName,
      p_walk_in: appointment.walkIn,
      p_starts_at: startsAtIso(appointment),
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...(allowOutsideShift ? { p_allow_outside_shift: true } : {}),
      p_services: appointment.services.map((service) => ({
        service_id: service.id || null,
        name: service.name,
        duration_minutes: durationMinutes(service.duration),
        price_type: service.priceType || "fixed",
        price_cents: priceCents(service.price, service.priceType),
      })),
    },
  });
  if (!saved?.id || (editId && saved.id !== editId) || !saved.appointment_services?.length) {
    throw new Error("Couldn’t confirm this appointment. Reload the calendar.");
  }
  return fromAppointmentRow(saved);
}

export async function loadShopAppointments() {
  shop = null;
  if (!loadAuthSession()) return listAppointments();
  const business = await currentBusiness();
  if (!business?.id) throw new Error("No shop found for appointments.");
  const rows = await shopRows(
    `appointments?select=id,client_id,customer_name,walk_in,starts_at,duration_minutes,status,staff(name),appointment_services(service_id,name,duration_minutes,price_type,price_cents,position)&business_id=eq.${business.id}&order=starts_at.asc,id.asc`,
  );
  requireLoadedShop(business.id);
  shop = { id: business.id, rows: rows.map(fromAppointmentRow) };
  return listAppointments();
}

export function appointmentConflict(candidate) {
  return findAppointmentConflict(candidate, currentAppointments());
}

export async function addAppointmentFromBooking(booking) {
  const normalized = normalizeBookingForSave(booking);
  if (!normalized.time || !normalized.staffName) throw new Error("Choose a staff member and time.");
  const appointment = createAppointmentFromBooking(normalized);
  if (!appointment.services.length) throw new Error("Choose at least one service.");
  const { listBlockedTimes } = await import("/src/data/blockedTimes.js");
  const target = shop;
  requireLoadedShop(target?.id);
  const rows = target?.rows ?? readLocalAppointments();
  const editId = booking.appointmentId;
  const index = editId ? rows.findIndex((row) => row.id === editId) : -1;
  if (editId && (index < 0 || rows[index].status?.toLowerCase() === "cancelled")) {
    throw new Error("This appointment is no longer available. Reload the calendar.");
  }
  const candidate = { ...appointment, ignoreId: editId };
  const blocks = listBlockedTimes();
  let issue = availabilityIssue(candidate, rows, blocks);
  const allowOutsideShift = issue === "Outside shift" && normalized.allowOutsideShift === true;
  if (allowOutsideShift) {
    issue = availabilityIssue({ ...candidate, allowOutsideShift }, rows, blocks);
    if (issue === "Outside shift") throw new Error("Choose a time within one day that avoids recorded time off.");
  }
  if (issue === "Booked") throw new Error("That time overlaps another appointment.");
  if (issue === "Blocked") throw new Error("That time is blocked.");
  if (issue) throw new Error("Choose a time within this team member’s shift.");
  const saved = target ? await persistAppointment(target.id, appointment, editId, allowOutsideShift) : appointment;
  if (index < 0) rows.push(saved);
  else rows[index] = saved;
  if (!target) writeLocalAppointments(rows);
  return saved;
}

globalThis.addEventListener?.("sessions:tenant-changed", () => {
  shop = null;
});

export function appointmentsSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const iso = startsAtIso({ date: "2026-11-20", hour: 14, minute: 30 });
  const back = new Date(iso);
  assert(back.getHours() === 14 && back.getMinutes() === 30, "clock");
  assert(toNavigatorDateValue(back) === "2026-11-20", "date");
  const row = fromAppointmentRow({
    id: "a1",
    customer_name: "Ava Nguyen",
    walk_in: false,
    starts_at: iso,
    duration_minutes: 45,
    status: "booked",
    client_id: null,
    staff: { name: "Larry June" },
    appointment_services: [
      {
        service_id: "s1",
        name: "Skin fade",
        duration_minutes: 45,
        price_type: "fixed",
        price_cents: 5500,
        position: 0,
      },
    ],
  });
  assert(row.staffName === "Larry June" && row.hour === 14 && row.date === "2026-11-20", "row");
  assert(row.services[0].price === "55.00" && row.services[0].duration === "45 min", "service");
  assert(row.status === "Booked" && row.serviceType === "Skin fade", "label");
  const booked = [
    { id: "a", date: "2026-12-19", staffName: "Harry Maher", hour: 10, minute: 30, durationMinutes: 45, status: "Booked", customerName: "Marcus Bell" },
  ];
  assert(findAppointmentConflict({ date: "2026-12-19", staffName: "Harry Maher", hour: 11, minute: 0, durationMinutes: 45 }, booked)?.id === "a", "overlap");
  assert(!findAppointmentConflict({ date: "2026-12-19", staffName: "Harry Maher", hour: 11, minute: 15, durationMinutes: 45 }, booked), "back to back");
  assert(!findAppointmentConflict({ date: "2026-12-19", staffName: "Harry Maher", hour: 11, minute: 0, durationMinutes: 45, ignoreId: "a" }, booked), "ignore self");
  assert(!findAppointmentConflict({ date: "2026-12-19", staffName: "Kale Emery", hour: 11, minute: 0, durationMinutes: 15 }, booked), "other staff");
}

export function appointmentsForStaffDay(date, staffName) {
  return currentAppointments()
    .filter((row) => row.date === date && row.staffName === staffName && row.status?.toLowerCase() !== "cancelled")
    .map(copyAppointment);
}
