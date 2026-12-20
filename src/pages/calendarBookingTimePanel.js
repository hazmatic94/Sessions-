import { renderSessionsButton } from "/ds/src/components/button/button.js";
import { renderSessionsCheckbox } from "/ds/src/components/checkbox/checkbox.js";
import {
  renderBookingCheckoutFooter,
  renderBookingStep,
} from "/src/pages/calendarBookingShell.js";
import { renderSessionsAvatar } from "/ds/src/components/avatar/avatar.js";
import { formatHourBookingLabel } from "/ds/src/components/patterns/hourTime.js";
import {
  addNavigatorDays,
  parseNavigatorDate,
  toNavigatorDateValue,
} from "/ds/src/components/patterns/navigator.js";
import { renderSessionsMenuPanel } from "/ds/src/components/menu/index.js";
import { escapeHtml } from "/ds/src/utils.js";
import { appointmentsForStaffDay } from "/src/data/appointments.js";
import { availabilityIssue, fitsShift, shiftBounds } from "/src/data/availability.js";
import { blockedTimesForStaffDay } from "/src/data/blockedTimes.js";
import { durationMinutes, totalServicePrice } from "/src/data/services.js";
import { listTeam } from "/src/data/team.js";
import { loadAuthSession } from "/src/data/supabaseAuth.js";
import { memberColor, SHIFT_TEAM } from "/src/pages/shiftStore.js";

export function bookingStaff() {
  const team = listTeam();
  if (loadAuthSession()) return team;
  return team.length ? team : SHIFT_TEAM;
}

const STAFF_CHECK_SVG =
  '<svg class="calendar-booking-time__staff-check" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5 8 13.5 15 6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function bookingTimeSlots(booking) {
  const bounds = shiftBounds(booking.staffName, booking.date, booking.allowOutsideShift);
  if (!bounds) return [];
  const regular = booking.allowOutsideShift ? shiftBounds(booking.staffName, booking.date) : bounds;
  const duration = pendingDurationMinutes(booking);
  const slots = [];
  for (let start = Math.ceil(bounds.start / 15) * 15; start < bounds.end; start += 15) {
    if (!fitsShift(bounds, start, duration)) continue;
    const hour = Math.floor(start / 60);
    const minute = start % 60;
    slots.push({ hour, minute, label: formatHourBookingLabel(hour, minute), outside: !fitsShift(regular, start, duration) });
  }
  return slots;
}

function bookingServices(booking) {
  if (Array.isArray(booking.services) && booking.services.length) return booking.services;
  return booking.service?.name ? [booking.service] : [];
}

function pendingDurationMinutes(booking) {
  const services = bookingServices(booking);
  return services.reduce((sum, service) => sum + durationMinutes(service.duration), 0) || 15;
}

export function slotClashLabel(booking, slot) {
  const staffName = booking.staffName || bookingStaff()[0]?.name || "";
  const date = booking.date || "";
  if (slot?.hour == null || slot.hour === "") return "";
  return availabilityIssue({
    date,
    staffName,
    hour: Number(slot.hour),
    minute: Number(slot.minute),
    durationMinutes: pendingDurationMinutes(booking),
    ignoreId: booking.appointmentId || "",
    allowOutsideShift: booking.allowOutsideShift,
  }, appointmentsForStaffDay(date, staffName), blockedTimesForStaffDay(date, staffName));
}

export function renderShiftOverride(booking) {
  const checked = booking.allowOutsideShift === true;
  const checkbox = renderSessionsCheckbox({ checked, attributes: { "data-calendar-allow-outside-shift": "" } });
  let note = "";
  if (booking.time) {
    const clash = slotClashLabel(booking, booking);
    if (clash === "Outside shift") {
      const canOverride = !checked && slotClashLabel({ ...booking, allowOutsideShift: true }, booking) !== "Outside shift";
      note = canOverride
        ? `${booking.time} falls outside this team member’s shift.`
        : "Choose a time within one day that avoids recorded time off.";
    } else if (clash) {
      note = `That time is ${clash.toLowerCase()}. Pick another.`;
    }
  }
  return `<label class="calendar-booking-time__override">${checkbox}Allow outside shift hours</label>${
    note ? `<p class="calendar-booking-time__clash" role="status">${escapeHtml(note)}</p>` : ""
  }`;
}

function staffMember(name) {
  return bookingStaff().find((person) => person.name === name) ?? bookingStaff()[0];
}

function staffAvatar(person) {
  return renderSessionsAvatar({
    src: person.avatarSrc,
    name: person.name,
    initial: person.name,
    size: "small",
    className: "sessions-team-menu__avatar",
  }).replace("<div ", `<div style="--member-color: ${memberColor(person.name)}" `);
}

function renderStaffMenuOptions(selectedName) {
  return bookingStaff()
    .map((person) => {
      const selected = person.name === selectedName;
      return `<button type="button" class="sessions-menu-item calendar-booking-time__staff-option${selected ? " is-selected" : ""}" role="option" data-calendar-time-staff-pick="${escapeHtml(person.name)}" aria-selected="${selected ? "true" : "false"}">${staffAvatar(person)}<span class="sessions-menu-item__label">${escapeHtml(person.name)}</span>${selected ? STAFF_CHECK_SVG : '<span class="calendar-booking-time__staff-check" aria-hidden="true"></span>'}</button>`;
    })
    .join("");
}

function dateStrip(centerValue, booking) {
  return Array.from({ length: 7 }, (_, index) => {
    const value = addNavigatorDays(centerValue, index);
    const date = parseNavigatorDate(value);
    const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
    const closed = !bookingTimeSlots({ ...booking, date: value }).length;
    const selected = value === centerValue;
    return { value, day: date.getDate(), weekday, closed, selected };
  });
}

export function setBookingTimeStaffMenuOpen(root, open) {
  const menu = root.querySelector("[data-calendar-time-staff-menu]");
  const panel = root.querySelector("[data-calendar-time-staff-panel]");
  const trigger = root.querySelector("[data-calendar-time-staff-trigger]");
  if (!menu || !panel || !trigger) return;
  menu.classList.toggle("is-open", open);
  panel.hidden = !open;
  trigger.setAttribute("aria-expanded", open ? "true" : "false");
}

export function renderBookingTimePanel() {
  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-booking-time-panel hidden><div class="calendar-booking-time" data-calendar-booking-time-host></div></div>`;
}

export function paintBookingTimePanel(root, booking = {}) {
  const host = root.querySelector("[data-calendar-booking-time-host]");
  if (!host) return;

  const staffName = booking.staffName || bookingStaff()[0]?.name || "";
  const person = staffMember(staffName);
  if (!person) {
    host.textContent = "Add a team member before making an appointment.";
    return;
  }
  const dateValue = booking.date || toNavigatorDateValue(new Date());
  booking = { ...booking, staffName, date: dateValue };
  const month = parseNavigatorDate(dateValue).toLocaleDateString("en-US", { month: "long" });
  const slots = bookingTimeSlots(booking);
  const chosen = slots.find((slot) => slot.label === booking.time);
  const selectedTime = chosen && !slotClashLabel(booking, chosen) ? chosen.label : "";
  const price = totalServicePrice(bookingServices(booking)) || "A$ 0";
  const avatar = staffAvatar(person);
  const staffMenu = `<div class="calendar-booking-time__staff-menu" data-calendar-time-staff-menu><button type="button" class="calendar-booking-time__staff" data-calendar-time-staff-trigger aria-haspopup="listbox" aria-expanded="false" title="${escapeHtml(person.name)}">${avatar}<span class="calendar-booking-time__staff-name">${escapeHtml(person.name)}</span><img src="/assets/IconChevronDown.svg" width="20" height="20" alt="" /></button><div class="calendar-booking-time__staff-panel" data-calendar-time-staff-panel role="listbox" hidden>${renderSessionsMenuPanel({ children: renderStaffMenuOptions(staffName), className: "calendar-booking-time__staff-panel-inner" })}</div></div>`;

  const days = dateStrip(dateValue, booking)
    .map((day) => {
      const classes = [
        "calendar-booking-time__day",
        day.selected ? "is-selected" : "",
        day.closed ? "is-closed" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<button type="button" class="${classes}" data-calendar-time-date="${escapeHtml(day.value)}" ${day.closed ? "disabled" : ""} aria-pressed="${day.selected ? "true" : "false"}"><span class="calendar-booking-time__day-circle" aria-hidden="true"><span class="calendar-booking-time__daynum">${day.day}</span></span><span class="calendar-booking-time__weekday">${escapeHtml(day.weekday)}</span></button>`;
    })
    .join("");

  const placeholder = !chosen && booking.time ? booking.time : slots.length ? "Select a time" : "No times available for this service";
  const timeOptions = [
    `<option value="" disabled${selectedTime ? "" : " selected"}>${escapeHtml(placeholder)}</option>`,
    ...slots.map((slot) => {
      const clash = slotClashLabel(booking, slot);
      const selected = !clash && selectedTime === slot.label ? " selected" : "";
      const reason = clash || (slot.outside ? "Outside shift" : "");
      const label = reason ? `${slot.label} · ${reason}` : slot.label;
      return `<option value="${escapeHtml(slot.label)}" data-hour="${slot.hour}" data-minute="${slot.minute}"${clash ? " disabled" : ""}${selected}>${escapeHtml(label)}</option>`;
    }),
  ].join("");
  const times = `<label class="sessions-input sessions-input--full-width calendar-booking-time__field"><span class="sessions-input__label">Time</span><span class="sessions-input__control"><select class="sessions-input__field" data-calendar-time-select>${timeOptions}</select><span class="sessions-input__icon sessions-input__icon--trailing" aria-hidden="true"><img src="/assets/IconChevronDown.svg" width="20" height="20" alt="" /></span></span></label>`;

  const continueBtn = renderSessionsButton({
    variant: "primary",
    label: "Continue",
    fullWidth: true,
    disabled: !selectedTime,
  }).replace("<button ", '<button type="button" data-calendar-time-continue ');

  const monthRow = `<div class="calendar-booking-time__month"><span class="calendar-booking-time__month-label">${escapeHtml(month)}</span><div class="calendar-booking-time__month-navs"><button type="button" class="calendar-booking-time__month-nav" data-calendar-time-month="-1" aria-label="Previous month"><img src="/assets/IconChevronLeft.svg" width="20" height="20" alt="" /></button><button type="button" class="calendar-booking-time__month-nav" data-calendar-time-month="1" aria-label="Next month"><img src="/assets/IconCehvronRight.svg" width="20" height="20" alt="" /></button></div></div>`;
  const body = `<div class="calendar-booking-time__staff-row">${staffMenu}</div><div class="calendar-booking-time__date">${monthRow}<div class="calendar-booking-time__days">${days}</div></div>${times}${renderShiftOverride(booking)}`;
  const footer = renderBookingCheckoutFooter({
    price,
    payAttribute: "data-calendar-booking-to-pay",
    actionsHtml: continueBtn,
  });

  host.innerHTML = renderBookingStep({
    backTo: "service",
    title: "Select a time",
    subtitle: "Choose a date and time that works.",
    body,
    footer,
  });
}

export function shiftBookingMonth(dateValue, delta) {
  const date = parseNavigatorDate(dateValue);
  const day = date.getDate();
  date.setMonth(date.getMonth() + Number(delta), 1);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toNavigatorDateValue(date);
}

