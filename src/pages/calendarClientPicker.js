import { renderSessionsButton, renderSessionsCloseButton } from "/ds/src/components/button/button.js";
import * as addClientPatterns from "/ds/src/components/patterns/addClient.js?v=slide1";
import { renderSessionsAddServiceSurfaceContent } from "/ds/src/components/patterns/addService.js?v=slide1";
import { renderSessionsMenuDivider, renderSessionsMenuPanel } from "/ds/src/components/menu/index.js";
import { renderSessionsClientCard } from "/ds/src/components/cards/clientCard.js";
import { renderSessionsClientRow } from "/ds/src/components/rows/clientRow.js";
import { renderSessionsSearch } from "/ds/src/components/search/search.js";
import { renderSessionsSelector } from "/ds/src/components/selector/selector.js";
import { closeClientActions, setClientActionsOpen } from "/ds/src/components/patterns/clientProfile.js?v=slide1";
import { runSurfaceStepTransition } from "/ds/src/components/patterns/surfaceSteps.js";
import { acknowledgeSave } from "/src/utils/acknowledgeSave.js";
import { formatAud } from "/src/utils/format.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";
import { renderSessionsModal } from "/ds/src/components/modal/modal.js";
import { renderSessionsSurface } from "/ds/src/components/patterns/surface.js";
import { escapeHtml } from "/ds/src/utils.js";
import { appendClient, clientFromForm, clientPickKey, listClientsForBooking } from "/src/data/clients.js";
import {
  addAppointmentFromBooking,
  appointmentById,
  appointmentToPendingBooking,
  normalizeBookingForSave,
} from "/src/data/appointments.js";
import {
  renderBookingCheckoutFooter,
  renderBookingPayRow,
  renderBookingStep,
  renderBookingStepActionsFooter,
} from "/src/pages/calendarBookingShell.js";
import {
  bookingStaff,
  bookingTimeSlots,
  paintBookingTimePanel,
  renderBookingTimePanel,
  setBookingTimeStaffMenuOpen,
  shiftBookingMonth,
  slotClashLabel,
} from "/src/pages/calendarBookingTimePanel.js";
import { tintMemberAvatar } from "/src/pages/shiftStore.js";
import {
  appendService,
  durationMinutes,
  formatServicePrice,
  listServicesForBooking,
  readServiceFromForm,
  saveServices,
  totalServicePrice,
} from "/src/data/services.js";

const { renderSessionsAddClientSurfaceContent } = addClientPatterns;
const syncAddClientScrollCues = addClientPatterns.syncSessionsAddClientScrollCues ?? (() => {});

const BOOKING_PANELS = ["staff", "client", "add-client", "service", "add-service", "time", "summary", "tip"];

const TIP_RATES = [
  { id: "none", label: "No tip", rate: 0 },
  { id: "10", label: "10%", rate: 0.1 },
  { id: "18", label: "18%", rate: 0.18 },
  { id: "25", label: "25%", rate: 0.25 },
];

const PANEL_LABELS = {
  staff: "Select a team member",
  client: "Select a client",
  "add-client": "Add new client",
  time: "Select a time",
  service: "Select a service",
  "add-service": "Service details",
  summary: "Appointment",
  tip: "Select tip",
};

const BOOKING_STEP_COPY = {
  staff: {
    title: "Select a team member",
    subtitle: "Choose who this is for.",
  },
  client: {
    title: "Select a client",
    subtitle: "Choose who this appointment is for.",
  },
  service: {
    title: "Select a service",
    subtitle: "Pick one or more services for this booking.",
  },
  time: {
    title: "Select a time",
    subtitle: "Choose a date and time that works.",
  },
  tip: {
    title: "Select tip",
    subtitle: "Add an optional tip before checkout.",
  },
};

function filterClients(query) {
  const needle = query.trim().toLowerCase();
  const clients = listClientsForBooking();
  if (!needle) return clients;
  return clients.filter(
    (client) =>
      client.name.toLowerCase().includes(needle) || client.email.toLowerCase().includes(needle),
  );
}

function renderPickerClientRow(client) {
  return renderSessionsClientRow({
    name: client.name,
    email: client.email,
    avatarSrc: client.avatarSrc,
    avatarInitial: client.avatarInitial,
  }).replace("<button ", `<button data-calendar-client-pick="${escapeHtml(clientPickKey(client))}" `);
}

function renderPickerList(query = "") {
  const rows = filterClients(query).map((client) => renderPickerClientRow(client)).join("");
  return `<div class="sessions-client-row-list calendar-client-picker__list" data-calendar-client-picker-list>${rows}</div>`;
}

function staffPickerSubtitle(person) {
  const role = String(person?.role || "").trim();
  return role || "Team member";
}

function renderStaffPickerRow(person) {
  return renderSessionsClientRow({
    name: person.name,
    email: staffPickerSubtitle(person),
    avatarSrc: person.avatarSrc,
    avatarInitial: person.avatarInitial || person.name,
  }).replace("<button ", `<button data-calendar-staff-pick="${escapeHtml(person.name)}" `);
}

function renderStaffPickerList() {
  const rows = bookingStaff().map((person) => renderStaffPickerRow(person)).join("");
  return `<div class="sessions-client-row-list calendar-client-picker__list" data-calendar-staff-picker-list>${rows}</div>`;
}

function paintStaffPickerList(root) {
  const wrap = root.querySelector("[data-calendar-staff-picker-panel] .calendar-client-picker__list-wrap");
  if (!wrap) return;
  wrap.innerHTML = renderStaffPickerList();
  wrap.querySelectorAll("[data-calendar-staff-pick]").forEach((button) => {
    tintMemberAvatar(button.querySelector(".sessions-avatar"), button.dataset.calendarStaffPick);
  });
}

function renderStaffPickerPanel(deferLists) {
  const body = `<div class="calendar-client-picker__list-wrap">${deferLists ? "" : renderStaffPickerList()}</div>`;
  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-staff-picker-panel hidden>${renderBookingStep({
    backTo: "close",
    title: BOOKING_STEP_COPY.staff.title,
    subtitle: BOOKING_STEP_COPY.staff.subtitle,
    body,
  })}</div>`;
}

function addEntryNeedsStaff(detail) {
  return Boolean(detail?.fromCalendarAdd && !detail?.staffName);
}

function clearAddEntryState(root) {
  delete root.dataset.calendarAddIntent;
  delete root.dataset.calendarBlockPickDate;
  delete root.dataset.calendarBookingStaffGate;
}

function renderServiceEmpty() {
  const add = renderSessionsButton({
    variant: "secondary",
    label: "Create new",
    icon: "plus",
  }).replace("<button ", '<button type="button" data-calendar-booking-service-add ');
  return `<section class="services-empty calendar-service-picker__empty">
    <img class="services-empty__icon" src="/assets/IconServices.svg" alt="" />
    <h3 class="sessions-page-header__title">No services found</h3>
    <p class="sessions-page-header__body">You don't have any services added yet.</p>
    <div class="calendar-service-picker__empty-actions">${add}</div>
  </section>`;
}

function compactDuration(duration) {
  return String(duration || "")
    .replace(/(\d+)\s*hr/gi, "$1hr")
    .replace(/(\d+)\s*min/gi, "$1min");
}

function renderServiceCard(service, index, selected = false) {
  return renderSessionsSelector({
    id: String(index),
    name: service.name,
    duration: compactDuration(service.duration),
    priceLabel: formatServicePrice(service.priceType, service.price),
    selected,
  }).replace("data-sessions-selector", `data-sessions-selector data-calendar-service-pick="${index}"`);
}

function renderServiceList(selected = new Set()) {
  const services = listServicesForBooking();
  if (!services.length) return renderServiceEmpty();
  return `<div class="sessions-selector-list">${services.map((service, index) => renderServiceCard(service, index, selected.has(String(index)))).join("")}</div>`;
}

function renderServicePanel(deferLists) {
  const add = renderSessionsButton({
    variant: "secondary",
    label: "Create new",
    icon: "plus",
  }).replace("<button ", '<button type="button" data-calendar-booking-service-add ');
  const next = renderSessionsButton({
    variant: "primary",
    label: "Add service",
    fullWidth: true,
  }).replace("<button ", '<button data-calendar-service-continue ');
  const body = `<div class="calendar-service-picker__body" data-calendar-booking-service-list-host>${deferLists ? "" : renderServiceList()}</div><div class="calendar-service-picker__add">${add}</div>`;

  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-booking-service-panel hidden>${renderBookingStep({
    backTo: "client",
    title: BOOKING_STEP_COPY.service.title,
    subtitle: BOOKING_STEP_COPY.service.subtitle,
    body,
    footer: renderBookingStepActionsFooter({
      actionsHtml: next,
      actionsHidden: true,
      actionsBarAttribute: "data-calendar-service-continue-bar",
    }),
  })}</div>`;
}

function renderAddServicePanel() {
  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-booking-add-service-panel data-sessions-add-service hidden>${renderSessionsAddServiceSurfaceContent({
    idPrefix: "calendar-booking-service",
    formId: "calendar-booking-add-service-form",
    formAttribute: "data-calendar-booking-add-service-form",
    closeAttribute: "data-calendar-booking-add-service-back",
    dismissAttribute: "data-calendar-client-picker-close",
    showNav: true,
    saveType: "submit",
  })}</div>`;
}

function renderAddClientPanel() {
  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-client-picker-add-panel data-sessions-add-client hidden>${renderSessionsAddClientSurfaceContent({
    closeAttribute: "data-calendar-client-picker-back",
    dismissAttribute: "data-calendar-client-picker-close",
    formId: "calendar-booking-add-client-form",
    formAttribute: "data-calendar-booking-add-client-form",
    idPrefix: "calendar-booking-add-client",
    navClassName: "sessions-client-edit__nav",
    backClassName: "sessions-client-edit__back",
    inlineActions: true,
  })}</div>`.replace('placeholder="e.g. James" name="email"', 'placeholder="jamese@gmail.com" name="email"');
}

function formatBookingDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  const weekday = date.toLocaleDateString("en-AU", { weekday: "short" });
  const month = date.toLocaleDateString("en-AU", { month: "short" });
  return `${weekday} ${date.getDate()} ${month}`;
}

function bookingServices(booking) {
  if (Array.isArray(booking.services) && booking.services.length) return booking.services;
  return booking.service?.name ? [booking.service] : [];
}

function serviceSubtotal(booking) {
  return bookingServices(booking).reduce((sum, row) => {
    if (row.priceType === "free") return sum;
    return sum + (Number(row.price) || 0);
  }, 0);
}

export function tipAmount(subtotal, choice, custom) {
  if (choice === "custom") {
    const amount = Number(custom);
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  }
  const rate = TIP_RATES.find((item) => item.id === choice)?.rate ?? 0;
  return Math.round(subtotal * rate * 100) / 100;
}

function checkoutTotal(booking) {
  return serviceSubtotal(booking) + tipAmount(serviceSubtotal(booking), booking.tip || "none", booking.tipCustom);
}

{
  if (tipAmount(60, "10", "") !== 6) throw new Error("tip 10");
  if (tipAmount(60, "18", "") !== 10.8) throw new Error("tip 18");
  if (tipAmount(60, "25", "") !== 15) throw new Error("tip 25");
  if (tipAmount(60, "none", "") !== 0) throw new Error("tip none");
  if (tipAmount(60, "custom", "4.50") !== 4.5) throw new Error("tip custom");
  if (tipAmount(25, "10", "") !== 2.5) throw new Error("tip of 25");
}

// ponytail: stops at 4 whole digits and 2 decimals; raise the cap if a tip can pass $9999
function tipKeypadPush(value, key) {
  const current = String(value || "");
  if (key === "back") return current.slice(0, -1);
  if (key === ".") return current.includes(".") ? current : `${current || "0"}.`;
  if (!/^\d$/.test(key)) return current;
  const [whole, frac = ""] = current.split(".");
  if (current.includes(".")) return frac.length >= 2 ? current : current + key;
  if (whole.replace(/^0+/, "").length >= 4) return current;
  if (whole === "0") return key;
  return current + key;
}

function tipKeypadAmount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : 0;
}

function tipKeypadPercent(amount, subtotal) {
  if (!subtotal) return "0.00%";
  return `${((amount / subtotal) * 100).toFixed(2)}%`;
}

function tipKeypadSeed(custom) {
  const raw = String(custom || "").replace(/[^0-9.]/g, "");
  const dot = raw.indexOf(".");
  if (dot === -1) return raw.replace(/^0+(?=\d)/, "").slice(0, 4);
  const whole = (raw.slice(0, dot).replace(/^0+(?=\d)/, "") || "0").slice(0, 4);
  return `${whole}.${raw.slice(dot + 1).replace(/\./g, "").slice(0, 2)}`;
}

{
  if (tipKeypadPush("", "2") !== "2") throw new Error("keypad digit");
  if (tipKeypadPush("2", ".") !== "2.") throw new Error("keypad dot");
  if (tipKeypadPush("2.", "5") !== "2.5") throw new Error("keypad cents");
  if (tipKeypadPush("2.50", "9") !== "2.50") throw new Error("keypad cents cap");
  if (tipKeypadPush("9999", "1") !== "9999") throw new Error("keypad whole cap");
  if (tipKeypadPush("2.50", "back") !== "2.5") throw new Error("keypad back");
  if (tipKeypadAmount("2.50") !== 2.5) throw new Error("keypad amount");
  if (tipKeypadPercent(2.5, 25) !== "10.00%") throw new Error("keypad percent");
  if (tipKeypadPercent(2.5, 0) !== "0.00%") throw new Error("keypad percent zero");
  if (tipKeypadSeed("A$ 4.50") !== "4.50") throw new Error("keypad seed");
}

const SUMMARY_TIME_CHECK =
  '<svg class="calendar-booking-summary__time-check" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5 8 13.5 15 6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderSummaryTimeMenu(booking) {
  const selected = booking.time || "";
  const options = bookingTimeSlots
    .map((slot) => {
      const clash = slotClashLabel(booking, slot);
      const on = !clash && slot.label === selected;
      const label = clash ? `${slot.label} · ${clash}` : slot.label;
      return `<button type="button" class="sessions-menu-item calendar-booking-summary__time-option${on ? " is-selected" : ""}" role="option" data-calendar-summary-time-pick="${escapeHtml(slot.label)}" data-hour="${slot.hour}" data-minute="${slot.minute}" aria-selected="${on ? "true" : "false"}"${clash ? " disabled" : ""}><span class="sessions-menu-item__label">${escapeHtml(label)}</span>${on ? SUMMARY_TIME_CHECK : '<span class="calendar-booking-summary__time-check" aria-hidden="true"></span>'}</button>`;
    })
    .join("");
  return `<div class="calendar-booking-summary__time-menu" data-calendar-summary-time-menu><button type="button" class="calendar-booking-summary__time" data-calendar-summary-time aria-haspopup="listbox" aria-expanded="false">${escapeHtml(selected || "Select a time")}</button><div class="calendar-booking-summary__time-panel" data-calendar-summary-time-panel role="listbox" hidden>${renderSessionsMenuPanel({ children: options, className: "calendar-booking-summary__time-panel-inner" })}</div></div>`;
}

function renderSummaryBody(booking) {
  const client = booking.client ?? {};
  const services = bookingServices(booking);
  const card = renderSessionsClientCard({
    name: client.name || "Walk in",
    email: client.email || "Walk-in",
    avatarSrc: client.avatarSrc,
    avatarInitial: client.avatarInitial,
    editProfileLabel: "Edit profile",
  });
  const selected = services
    .map((service, index) => {
      const remove = renderSessionsButton({
        variant: "ghost",
        icon: "close",
        ariaLabel: `Remove ${service.name} from booking`,
        className: "calendar-booking-summary__remove",
      }).replace("<button ", `<button data-calendar-summary-service-remove="${index}" `);
      return renderSessionsSelector({
        name: service.name,
        duration: compactDuration(service.duration),
        priceLabel: formatServicePrice(service.priceType, service.price),
        interactive: false,
        actionHtml: remove,
        className: "calendar-booking-summary__service-row",
      });
    })
    .join("");
  const add = renderSessionsButton({
    variant: "secondary",
    label: "Add service",
    icon: "plus",
  }).replace("<button ", '<button data-calendar-booking-service-add ');
  return `<div class="calendar-booking-summary__when"><button class="calendar-booking-summary__date" type="button" data-calendar-booking-date aria-haspopup="dialog" aria-expanded="false">${escapeHtml(formatBookingDate(booking.date))}<img src="/assets/IconChevronDown.svg" width="20" height="20" alt="" /></button>${renderSummaryTimeMenu(booking)}</div>${card}<section class="calendar-booking-summary__service"><h3 class="calendar-booking-summary__label">${services.length > 1 ? "Services" : "Service"}</h3>${selected}<div class="calendar-service-picker__add">${add}</div></section>`;
}

function renderTipCard(id, label, extra, selected) {
  return `<div class="calendar-tip__option${selected ? " is-selected" : ""}" role="button" tabindex="0" data-calendar-tip="${id}" aria-pressed="${selected}"><span>${label}</span>${extra}</div>`;
}

function renderTipOptions(booking) {
  const subtotal = serviceSubtotal(booking);
  const choice = booking.tip || "none";
  const rates = TIP_RATES.map((item) => {
    const amount = item.rate
      ? `<span class="calendar-tip__amount">${escapeHtml(formatAud(tipAmount(subtotal, item.id, "")))}</span>`
      : "";
    return renderTipCard(item.id, escapeHtml(item.label), amount, choice === item.id);
  }).join("");
  const customOn = choice === "custom";
  const customAmount = tipAmount(subtotal, "custom", booking.tipCustom);
  const customExtra = customOn && customAmount > 0
    ? `<span class="calendar-tip__amount">${escapeHtml(formatAud(customAmount))}</span>`
    : "";
  return `<div class="calendar-tip__grid">${rates}${renderTipCard("custom", "+ Custom tip", customExtra, customOn)}</div>`;
}

function paintTip(root) {
  const booking = pendingBooking(root);
  const host = root.querySelector("[data-calendar-tip-host]");
  if (host) host.innerHTML = renderTipOptions(booking);
  syncCheckoutPay(root);
}

const TIP_KEYPAD_BACK = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.2 4.5h8.5a1.3 1.3 0 0 1 1.3 1.3v8.4a1.3 1.3 0 0 1-1.3 1.3H7.2L2.8 10l4.4-5.5Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M9.2 8.1 12.9 11.9M12.9 8.1 9.2 11.9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

let tipKeypadValue = "";

function renderTipKeypad() {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"]
    .map((key) => {
      const label = key === "back" ? TIP_KEYPAD_BACK : key;
      const name = key === "back" ? ' aria-label="Delete"' : "";
      return `<button type="button" class="calendar-tip-keypad__key" data-calendar-tip-key="${key}"${name}>${label}</button>`;
    })
    .join("");
  const add = renderSessionsButton({ variant: "primary", label: "Add" }).replace(
    "<button ",
    '<button data-calendar-tip-keypad-add ',
  );
  const close = renderSessionsCloseButton({
    attributes: { "data-calendar-tip-keypad-close": "" },
  });
  return `<div class="sessions-modal-host" data-calendar-tip-keypad hidden><div class="sessions-modal calendar-tip-keypad" role="dialog" aria-modal="true" aria-labelledby="calendar-tip-keypad-title">${close}<h3 class="sessions-modal__title" id="calendar-tip-keypad-title">Add a tip</h3><p class="calendar-tip-keypad__amount" data-calendar-tip-keypad-amount>A$ 0.00</p><div class="calendar-tip-keypad__keys">${keys}</div><div class="calendar-tip-keypad__foot"><span class="calendar-tip-keypad__percent" data-calendar-tip-keypad-percent>0.00%</span>${add}</div></div></div>`;
}

function paintTipKeypad(root) {
  const host = root.querySelector("[data-calendar-tip-keypad]");
  if (!host) return;
  const amount = tipKeypadAmount(tipKeypadValue);
  const amountEl = host.querySelector("[data-calendar-tip-keypad-amount]");
  const percentEl = host.querySelector("[data-calendar-tip-keypad-percent]");
  if (amountEl) amountEl.textContent = formatAud(amount);
  if (percentEl) percentEl.textContent = tipKeypadPercent(amount, serviceSubtotal(pendingBooking(root)));
}

function openTipKeypad(root) {
  const booking = pendingBooking(root);
  tipKeypadValue = booking.tip === "custom" ? tipKeypadSeed(booking.tipCustom) : "";
  paintTipKeypad(root);
  const host = root.querySelector("[data-calendar-tip-keypad]");
  if (host) host.hidden = false;
}

function closeTipKeypad(root) {
  const host = root.querySelector("[data-calendar-tip-keypad]");
  if (host) host.hidden = true;
}

function commitTipKeypad(root) {
  const amount = tipKeypadAmount(tipKeypadValue);
  mergePendingBooking(
    root,
    amount > 0 ? { tip: "custom", tipCustom: amount.toFixed(2) } : { tip: "none", tipCustom: "" },
  );
  closeTipKeypad(root);
  paintTip(root);
}

function showTip(root) {
  const booking = pendingBooking(root);
  if (!booking.tip) mergePendingBooking(root, { tip: "none", tipCustom: booking.tipCustom || "" });
  paintTip(root);
  goToBookingPanel(root, "tip", { direction: "forward" });
}

function renderTipPanel() {
  const book = renderSessionsButton({ variant: "secondary", label: "Book in" }).replace(
    "<button ",
    '<button data-calendar-booking-book ',
  );
  const pay = renderSessionsButton({ variant: "primary", label: "Pay now" }).replace(
    "<button ",
    '<button data-calendar-booking-pay ',
  );
  const footer = renderBookingCheckoutFooter({
    payHostAttribute: "data-calendar-booking-tip-pay",
    actionsHtml: `${book}${pay}`,
  });
  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-booking-tip-panel hidden>${renderBookingStep({
    backTo: "summary",
    title: BOOKING_STEP_COPY.tip.title,
    subtitle: BOOKING_STEP_COPY.tip.subtitle,
    body: '<div data-calendar-tip-host></div>',
    footer,
  })}</div>`;
}

function renderSummaryPanel() {
  const book = renderSessionsButton({ variant: "secondary", label: "Book in" }).replace(
    "<button ",
    '<button data-calendar-booking-book ',
  );
  const pay = renderSessionsButton({ variant: "primary", label: "Pay now" }).replace(
    "<button ",
    '<button data-calendar-booking-pay ',
  );
  const footer = renderBookingCheckoutFooter({
    payHostAttribute: "data-calendar-booking-summary-pay",
    actionsHtml: `${book}${pay}`,
  });

  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-booking-summary-panel hidden>${renderBookingStep({
    backTo: "summary-prev",
    body: '<div class="calendar-booking-summary__body" data-calendar-booking-summary-host></div>',
    footer,
  })}</div>`;
}

function renderListPanel(deferLists) {
  const search = renderSessionsSearch({
    placeholder: "Name, email or phone",
    name: "client-search",
    ariaLabel: "Search clients",
  }).replace("<input ", '<input data-calendar-client-picker-search ');
  const addNew = renderSessionsClientRow({ variant: "add", label: "Add new client" }).replace(
    "<button ",
    '<button data-calendar-client-add ',
  );
  const walkIn = renderSessionsClientRow({ variant: "walk-in", label: "Walk in" }).replace(
    "<button ",
    '<button data-calendar-client-walk-in ',
  );

  const body = `<div class="calendar-client-picker__intro">${search}</div><div class="calendar-client-picker__actions">${addNew}${walkIn}</div>${renderSessionsMenuDivider()}<div class="calendar-client-picker__list-wrap">${deferLists ? "" : renderPickerList()}</div>`;

  return `<div class="calendar-client-picker__panel sessions-surface-step-panel is-step-active" data-calendar-client-picker-list-panel>${renderBookingStep({
    backTo: "close",
    title: BOOKING_STEP_COPY.client.title,
    subtitle: BOOKING_STEP_COPY.client.subtitle,
    body,
  })}</div>`;
}

export function renderCalendarClientPicker({ deferLists = false } = {}) {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close client picker",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-calendar-client-picker-close ');

  const removeService = `<div class="sessions-modal-host" data-calendar-service-delete data-modal-kind="delete" hidden>${renderSessionsModal({
    title: "Permanently delete service",
    body: "Are you sure you want to delete this service?",
    secondaryLabel: "Cancel",
    primaryLabel: "Delete",
  })}</div>`;

  return `<div class="sessions-surface-scrim" data-calendar-client-picker-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-calendar-client-picker role="dialog" aria-label="Select a client" hidden>${close}${renderSessionsSurface({ children: `<div class="sessions-surface-steps">${renderStaffPickerPanel(deferLists)}${renderListPanel(deferLists)}${renderAddClientPanel()}${renderBookingTimePanel()}${renderServicePanel(deferLists)}${renderAddServicePanel()}${renderSummaryPanel()}${renderTipPanel()}</div>` })}</div>${removeService}${renderTipKeypad()}`;
}

let pickerStepAnimating = false;
let addServiceReturn = "service";
let editingServiceIndex = null;
let pendingServiceDelete = null;
let pickerCloseToken = 0;

function selectionAfterServiceRemove(selected, index) {
  return selected.filter((item) => item !== index).map((item) => (item > index ? item - 1 : item));
}

{
  const next = selectionAfterServiceRemove([0, 2], 1);
  if (next.join() !== "0,1") throw new Error("selection after service remove");
}

function panelEl(root, panel) {
  const map = {
    staff: "[data-calendar-staff-picker-panel]",
    client: "[data-calendar-client-picker-list-panel]",
    "add-client": "[data-calendar-client-picker-add-panel]",
    time: "[data-calendar-booking-time-panel]",
    service: "[data-calendar-booking-service-panel]",
    "add-service": "[data-calendar-booking-add-service-panel]",
    summary: "[data-calendar-booking-summary-panel]",
    tip: "[data-calendar-booking-tip-panel]",
  };
  return root.querySelector(map[panel]);
}

function activePanel(root) {
  const panel = root.querySelector("[data-calendar-client-picker] .sessions-surface-step-panel.is-step-active");
  if (!panel) return "client";
  if (panel.matches("[data-calendar-staff-picker-panel]")) return "staff";
  if (panel.matches("[data-calendar-client-picker-add-panel]")) return "add-client";
  if (panel.matches("[data-calendar-booking-time-panel]")) return "time";
  if (panel.matches("[data-calendar-booking-service-panel]")) return "service";
  if (panel.matches("[data-calendar-booking-add-service-panel]")) return "add-service";
  if (panel.matches("[data-calendar-booking-summary-panel]")) return "summary";
  if (panel.matches("[data-calendar-booking-tip-panel]")) return "tip";
  return "client";
}

function resetPickerPanels(root) {
  const steps = root.querySelector("[data-calendar-client-picker] .sessions-surface-steps");
  steps?.classList.remove("is-transitioning");
  for (const panel of BOOKING_PANELS) {
    const el = panelEl(root, panel);
    if (!el) continue;
    const isClient = panel === "client";
    el.hidden = !isClient;
    el.classList.toggle("is-step-active", isClient);
    el.classList.remove(
      "is-step-exit-to-left",
      "is-step-exit-to-right",
      "is-step-enter-from-left",
      "is-step-enter-from-right",
    );
  }
  root.querySelector("[data-calendar-client-picker]")?.setAttribute("aria-label", PANEL_LABELS.client);
}

async function goToBookingPanel(root, panel, { animate = true, direction } = {}) {
  const steps = root.querySelector("[data-calendar-client-picker] .sessions-surface-steps");
  const to = panelEl(root, panel);
  const from = root.querySelector("[data-calendar-client-picker] .sessions-surface-step-panel.is-step-active");
  const drawer = root.querySelector("[data-calendar-client-picker]");
  if (!to || !drawer) return;
  if (from === to) return;
  if (pickerStepAnimating) return;

  drawer.setAttribute("aria-label", PANEL_LABELS[panel] || PANEL_LABELS.client);
  if (panel === "client" && !to.querySelector("[data-calendar-client-picker-list]")) paintPickerList(root);
  if (panel === "service" && to.querySelector("[data-calendar-booking-service-list-host]:empty")) paintServiceList(root);

  const forward =
    direction === "forward" ||
    (direction !== "back" &&
      BOOKING_PANELS.indexOf(panel) > BOOKING_PANELS.indexOf(activePanel(root)));

  if (!animate || !steps) {
    for (const key of BOOKING_PANELS) {
      const el = panelEl(root, key);
      if (!el) continue;
      const isActive = key === panel;
      el.hidden = !isActive;
      el.classList.toggle("is-step-active", isActive);
    }
    if (panel === "add-client") requestAnimationFrame(() => syncAddClientScrollCues(root));
    if (panel === "add-service") requestAnimationFrame(() => syncBookingAddServiceSave(root));
    return;
  }

  if (!from) {
    to.hidden = false;
    to.classList.add("is-step-active");
    if (panel === "add-client") requestAnimationFrame(() => syncAddClientScrollCues(root));
    if (panel === "add-service") requestAnimationFrame(() => syncBookingAddServiceSave(root));
    return;
  }

  pickerStepAnimating = true;
  await runSurfaceStepTransition(steps, from, to, forward ? "forward" : "back");
  pickerStepAnimating = false;
  if (panel === "add-client") requestAnimationFrame(() => syncAddClientScrollCues(root));
  if (panel === "add-service") requestAnimationFrame(() => syncBookingAddServiceSave(root));
}

function resetAddClientForm(root) {
  root.querySelector("[data-calendar-booking-add-client-form]")?.reset();
}

function syncAddServiceCounts(form) {
  form?.querySelectorAll(".sessions-add-service__counted").forEach((counted) => {
    const field = counted.querySelector(".sessions-input__field");
    const count = counted.querySelector("[data-sessions-add-service-count]");
    if (field && count && field.maxLength >= 0) count.textContent = `${field.value.length}/${field.maxLength}`;
  });
}

function setCatalogDeleteVisible(root, visible) {
  const button = root.querySelector("[data-sessions-add-service-delete]");
  if (button) button.hidden = !visible;
}

function resetAddServiceForm(root) {
  editingServiceIndex = null;
  const form = root.querySelector("[data-calendar-booking-add-service-form]");
  form?.reset();
  syncAddServiceCounts(form);
  syncBookingAddServiceSave(root);
  setCatalogDeleteVisible(root, false);
}

function fillBookingServiceForm(root, service) {
  const form = root.querySelector("[data-calendar-booking-add-service-form]");
  if (!form || !service) return;
  form.reset();
  form.serviceName.value = service.name || "";
  if (form.description) form.description.value = service.description || "";
  if (form.priceType) form.priceType.value = service.priceType || "fixed";
  if (form.price) form.price.value = Number(service.price || 0).toFixed(2);
  const duration = form.querySelector('select[name="duration"]');
  const minutes = durationMinutes(service.duration);
  const option = [...(duration?.options || [])].find(
    (item) => Number(item.value) === minutes || item.textContent.trim() === String(service.duration || "").trim(),
  );
  if (option) duration.value = option.value;
  syncAddServiceCounts(form);
  syncBookingAddServiceSave(root);
  setCatalogDeleteVisible(root, true);
}

function syncBookingAddServiceSave(root) {
  const form = root.querySelector("[data-calendar-booking-add-service-form]");
  const button = form?.querySelector("[type='submit']");
  const name = form?.querySelector("[name='serviceName']");
  if (button) button.disabled = !name?.value.trim();
}

function mergePendingBooking(root, patch) {
  const current = JSON.parse(root.dataset.calendarPendingBooking || "{}");
  root.dataset.calendarPendingBooking = JSON.stringify({ ...current, ...patch });
}

function openedFromCalendarSlot(detail) {
  return (
    detail?.hour != null &&
    detail?.minute != null &&
    detail.hour !== "" &&
    detail.minute !== "" &&
    !detail.fromCalendarAdd
  );
}

{
  if (openedFromCalendarSlot({ hour: "14", minute: "45" }) !== true) throw new Error("openedFromCalendarSlot");
  if (openedFromCalendarSlot({ fromCalendarAdd: true, hour: "14", minute: "45" }) !== false) {
    throw new Error("openedFromCalendarSlot add");
  }
  if (openedFromCalendarSlot({}) !== false) throw new Error("openedFromCalendarSlot empty");
}

function summaryBackPanel(root) {
  if (pendingBooking(root).appointmentId) return "service";
  return root.dataset.calendarBookingFromAdd === "true" ? "time" : "service";
}

function resetPickerChrome(root, { resetPending = false } = {}) {
  if (resetPending) {
    delete root.dataset.calendarPendingBooking;
    delete root.dataset.calendarBookingFromAdd;
    clearAddEntryState(root);
  }
  resetPickerPanels(root);
  resetAddClientForm(root);
  resetAddServiceForm(root);
  const search = root.querySelector("[data-calendar-client-picker-search]");
  if (search) search.value = "";
  root.querySelector("[data-calendar-client-picker-list]")?.remove();
  root.querySelector("[data-calendar-booking-service-list-host]")?.replaceChildren();
}

function setPickerOpen(root, open, { resetPending = false, initialPanel = "client" } = {}) {
  const drawer = root.querySelector("[data-calendar-client-picker]");
  const scrim = root.querySelector("[data-calendar-client-picker-scrim]");
  if (!drawer) return Promise.resolve();

  if (open) {
    pickerCloseToken += 1;
    return setSessionsSurfaceDrawerOpen({ drawer, scrim, open: true, hideScrimOnMobile: true }).then(() => {
      resetPickerPanels(root);
      if (initialPanel !== "client") {
        void goToBookingPanel(root, initialPanel, { animate: false });
        if (initialPanel === "summary") paintSummary(root);
      }
    });
  }

  const token = ++pickerCloseToken;
  return setSessionsSurfaceDrawerOpen({
    drawer,
    scrim,
    open: false,
    hideScrimOnMobile: true,
    onClosed: () => {
      if (token !== pickerCloseToken) return;
      resetPickerChrome(root, { resetPending });
    },
  });
}

function paintPickerList(root, query = "") {
  const host = root.querySelector("[data-calendar-client-picker-list-panel] .calendar-client-picker__list-wrap");
  if (!host) return;
  host.innerHTML = renderPickerList(query);
}

function paintServiceList(root, extraSelected = []) {
  const host = root.querySelector("[data-calendar-booking-service-list-host]");
  if (!host) return;
  const selected = new Set([
    ...[...host.querySelectorAll("[data-calendar-service-pick].is-selected")].map((el) => el.dataset.calendarServicePick),
    ...extraSelected.map(String),
  ]);
  host.innerHTML = renderServiceList(selected);
  syncServiceContinue(root);
}

async function removeCatalogService(root, index) {
  const host = root.querySelector("[data-calendar-booking-service-list-host]");
  const selected = selectionAfterServiceRemove(
    [...(host?.querySelectorAll("[data-calendar-service-pick].is-selected") || [])].map((el) =>
      Number(el.dataset.calendarServicePick),
    ),
    index,
  ).map(String);
  host?.querySelectorAll("[data-calendar-service-pick].is-selected").forEach((el) => el.classList.remove("is-selected"));
  await saveServices(listServicesForBooking().filter((_, item) => item !== index));
  paintServiceList(root, selected);
}

function syncServiceContinue(root) {
  const bar = root.querySelector("[data-calendar-service-continue-bar]");
  if (bar) bar.hidden = !root.querySelector("[data-calendar-service-pick].is-selected");
}

function selectedServices(root) {
  const services = listServicesForBooking();
  return [...root.querySelectorAll("[data-calendar-service-pick].is-selected")]
    .map((el) => services[Number(el.dataset.calendarServicePick)])
    .filter(Boolean);
}

function toggleServicePick(card) {
  const on = card.classList.toggle("is-selected");
  card.setAttribute("aria-pressed", on ? "true" : "false");
}

function clearCalendarSlotSelection(root) {
  root.querySelectorAll(".sessions-hour-column__slot.is-selected").forEach((slot) => {
    slot.classList.remove("is-selected");
  });
}

function pendingBooking(root) {
  try {
    return JSON.parse(root.dataset.calendarPendingBooking || "{}");
  } catch {
    return {};
  }
}

function setSummaryTimeMenuOpen(root, open, menu) {
  for (const item of root.querySelectorAll("[data-calendar-summary-time-menu]")) {
    const on = open && item === menu;
    item.classList.toggle("is-open", on);
    const panel = item.querySelector("[data-calendar-summary-time-panel]");
    const trigger = item.querySelector("[data-calendar-summary-time]");
    if (panel) panel.hidden = !on;
    trigger?.setAttribute("aria-expanded", on ? "true" : "false");
    if (!on || !panel) continue;
    const picked = panel.querySelector('[aria-selected="true"]');
    if (picked) panel.scrollTop = picked.offsetTop - (panel.clientHeight - picked.offsetHeight) / 2;
  }
}

function syncCheckoutPay(root) {
  const booking = pendingBooking(root);
  const summary = root.querySelector("[data-calendar-booking-summary-pay]");
  if (summary) {
    summary.innerHTML = renderBookingPayRow({
      price: totalServicePrice(bookingServices(booking)),
    });
  }
  const tip = root.querySelector("[data-calendar-booking-tip-pay]");
  if (tip) {
    tip.innerHTML = renderBookingPayRow({
      price: formatAud(checkoutTotal(booking)),
    });
  }
}

function paintSummary(root) {
  const host = root.querySelector("[data-calendar-booking-summary-host]");
  if (!host) return;
  host.innerHTML = renderSummaryBody(pendingBooking(root));
  syncCheckoutPay(root);
}

function syncServiceSelection(root) {
  const names = new Set(bookingServices(pendingBooking(root)).map((service) => service.name));
  const indexes = listServicesForBooking()
    .map((service, index) => (names.has(service.name) ? String(index) : ""))
    .filter(Boolean);
  const host = root.querySelector("[data-calendar-booking-service-list-host]");
  if (host) host.innerHTML = renderServiceList(new Set(indexes));
  syncServiceContinue(root);
}

function showServicePicker(root) {
  syncServiceSelection(root);
  const back = root.querySelector("[data-calendar-booking-service-panel] [data-calendar-booking-back]");
  if (back) back.dataset.calendarBookingBackTo = "summary";
  root.dataset.calendarServiceReturn = "summary";
  goToBookingPanel(root, "service", { direction: "back" });
}

function removeSummaryService(root, index) {
  if (pickerStepAnimating) return;
  const services = bookingServices(pendingBooking(root)).filter((_, item) => item !== index);
  mergePendingBooking(root, { services, service: services[0] || null });
  syncServiceSelection(root);
  if (!services.length) {
    goToBookingPanel(root, "service", { direction: "back" });
    return;
  }
  paintSummary(root);
  root.querySelectorAll("[data-calendar-summary-service-remove]")[Math.min(index, services.length - 1)]?.focus({ preventScroll: true });
}

function continueWithServices(root) {
  const services = selectedServices(root);
  if (!services.length) return;
  mergePendingBooking(
    root,
    normalizeBookingForSave({ ...pendingBooking(root), services, service: services[0] }),
  );
  const pending = pendingBooking(root);
  const timeTaken = slotClashLabel(pending, { hour: pending.hour, minute: pending.minute });
  const backToSummary = root.dataset.calendarServiceReturn === "summary";
  if (backToSummary && !timeTaken) {
    if (pickerStepAnimating) return;
    delete root.dataset.calendarServiceReturn;
    const back = root.querySelector("[data-calendar-booking-service-panel] [data-calendar-booking-back]");
    if (back) back.dataset.calendarBookingBackTo = "client";
    paintSummary(root);
    goToBookingPanel(root, "summary", { direction: "forward" });
    return;
  }
  const back = root.querySelector("[data-calendar-booking-service-panel] [data-calendar-booking-back]");
  if (back) back.dataset.calendarBookingBackTo = "client";
  if (root.dataset.calendarBookingFromAdd === "true" || timeTaken) {
    delete root.dataset.calendarServiceReturn;
    paintBookingTimePanel(root, pending);
    goToBookingPanel(root, "time", { direction: "forward" });
    return;
  }
  paintSummary(root);
  goToBookingPanel(root, "summary", { direction: "forward" });
}

function selectClient(root, client) {
  const nextClient = client.walkIn ? { name: "Walk in", email: "" } : client;
  mergePendingBooking(root, { client: nextClient });
  goToBookingPanel(root, "service", { direction: "forward" });
}

function showAppointmentSaveError(root, message) {
  const panel =
    root.querySelector("[data-calendar-booking-add-service-panel].is-step-active") ||
    root.querySelector("[data-calendar-booking-summary-panel]") ||
    root.querySelector("[data-calendar-client-picker]");
  if (!panel) return;
  let note = panel.querySelector("[data-appointment-save-error]");
  if (!note) {
    note = document.createElement("p");
    note.dataset.appointmentSaveError = "";
    note.style.margin = "12px 0 0";
    note.style.color = "var(--color-status-error)";
    panel.append(note);
  }
  note.textContent = message;
}

async function savePendingAppointment(root, button) {
  if (root.dataset.calendarBookingSaving === "true") return;
  root.dataset.calendarBookingSaving = "true";
  try {
    const pending = normalizeBookingForSave(pendingBooking(root));
    mergePendingBooking(root, pending);
    const clash = slotClashLabel(pending, { hour: pending.hour, minute: pending.minute });
    if (clash) {
      showAppointmentSaveError(
        root,
        clash === "Blocked" ? "That time is blocked." : "That time overlaps another appointment.",
      );
      return;
    }
    if (!pending.appointmentId) {
      let appointment = null;
      try {
        appointment = await addAppointmentFromBooking(pending);
      } catch (error) {
        showAppointmentSaveError(root, error.message || "Could not save this booking.");
        return;
      }
      if (!appointment) return;
      root.querySelector("[data-appointment-save-error]")?.remove();
      root.dispatchEvent(
        new CustomEvent("sessions:appointments-changed", {
          bubbles: true,
          detail: { appointment },
        }),
      );
    }
    await acknowledgeSave(button);
    setPickerOpen(root, false, { resetPending: true });
    clearCalendarSlotSelection(root);
  } finally {
    delete root.dataset.calendarBookingSaving;
  }
}

function openBookingCheckout(root, appointment) {
  delete root.dataset.calendarBookingFromAdd;
  root.dataset.calendarPendingBooking = JSON.stringify(appointmentToPendingBooking(appointment));
  setPickerOpen(root, true, { initialPanel: "summary" });
}

function openAddStaffGate(root, detail, { intent = "appointment" } = {}) {
  const date =
    detail?.date ||
    root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue ||
    "";
  clearAddEntryState(root);
  root.dataset.calendarAddIntent = intent;
  root.dataset.calendarBlockPickDate = date;
  root.dataset.calendarBookingStaffGate = "true";
  if (intent === "appointment") {
    root.dataset.calendarBookingFromAdd = "true";
    root.dataset.calendarPendingBooking = JSON.stringify(normalizeBookingForSave({ date }));
  }
  paintStaffPickerList(root);
  setPickerOpen(root, true, { initialPanel: "staff" });
}

export function bindCalendarClientPicker(root) {
  const openPicker = (detail) => {
    const date =
      detail?.date ||
      root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue ||
      "";
    if (openedFromCalendarSlot(detail)) {
      delete root.dataset.calendarBookingFromAdd;
      clearAddEntryState(root);
    } else {
      root.dataset.calendarBookingFromAdd = "true";
    }
    if (addEntryNeedsStaff(detail)) {
      openAddStaffGate(root, detail, { intent: "appointment" });
      return;
    }
    root.dataset.calendarPendingBooking = JSON.stringify(
      normalizeBookingForSave({ ...(detail ?? {}), date }),
    );
    paintPickerList(root, "");
    const search = root.querySelector("[data-calendar-client-picker-search]");
    if (search) search.value = "";
    setPickerOpen(root, true);
  };

  root.addEventListener("sessions:slot-booking", (event) => {
    const detail = event.detail ?? {};
    if (detail.action === "appointment") {
      const hasTime = detail.hour != null && detail.hour !== "" && detail.minute != null && detail.minute !== "";
      if (
        hasTime &&
        slotClashLabel(
          { date: detail.date, staffName: detail.staffName },
          { hour: Number(detail.hour), minute: Number(detail.minute) },
        )
      ) {
        return;
      }
      openPicker(detail);
      return;
    }
    if (detail.action === "blocked" && addEntryNeedsStaff(detail)) {
      openAddStaffGate(root, detail, { intent: "blocked" });
      return;
    }
    if (detail.action === "blocked") {
      root.dispatchEvent(
        new CustomEvent("sessions:block-time-start", {
          bubbles: true,
          detail: { staffName: detail.staffName, date: detail.date },
        }),
      );
    }
  });

  root.addEventListener("sessions:appointment-checkout", (event) => {
    const appointment = appointmentById(event.detail?.appointmentId);
    if (appointment) openBookingCheckout(root, appointment);
  });

  root.addEventListener("sessions:services-updated", () => {
    const drawer = root.querySelector("[data-calendar-client-picker]");
    if (!drawer || drawer.hidden) return;
    paintServiceList(root);
    if (activePanel(root) === "summary") paintSummary(root);
  });

  root.addEventListener("sessions:booking-when", (event) => {
    const detail = event.detail ?? {};
    const patch = {};
    if (detail.date) patch.date = detail.date;
    if (detail.time) patch.time = detail.time;
    if (!Object.keys(patch).length) return;
    mergePendingBooking(root, patch);
    if (activePanel(root) !== "summary") return;
    paintSummary(root);
    const dateSheet = root.querySelector("[data-calendar-date-sheet].is-booking");
    if (dateSheet && !dateSheet.hidden) {
      root.querySelector("[data-calendar-booking-date]")?.setAttribute("aria-expanded", "true");
    }
  });

  root.addEventListener("change", (event) => {
    const select = event.target.closest("[data-calendar-time-select]");
    if (!select) return;
    const option = select.selectedOptions[0];
    if (!option?.value) return;
    mergePendingBooking(root, {
      time: option.value,
      hour: Number(option.dataset.hour),
      minute: Number(option.dataset.minute),
    });
    paintBookingTimePanel(root, pendingBooking(root));
  });

  root.addEventListener("input", (event) => {
    if (event.target.matches("[data-calendar-client-picker-search]")) {
      paintPickerList(root, event.target.value);
      return;
    }
    const serviceField = event.target.closest("[data-calendar-booking-add-service-panel] .sessions-input__field");
    if (!serviceField) return;
    if (serviceField.maxLength >= 0) {
      const count = serviceField.closest(".sessions-add-service__counted")?.querySelector("[data-sessions-add-service-count]");
      if (count) count.textContent = `${serviceField.value.length}/${serviceField.maxLength}`;
    }
    if (serviceField.name === "serviceName") syncBookingAddServiceSave(root);
  });

  root.addEventListener("submit", async (event) => {
    if (event.target.matches("[data-calendar-booking-add-client-form]")) {
      event.preventDefault();
      const form = event.target;
      const client = clientFromForm(form);
      if (!client.name) return;
      try {
        await appendClient(client);
      } catch {
        return;
      }
      form.reset();
      goToBookingPanel(root, "client", { direction: "back" });
      paintPickerList(root, root.querySelector("[data-calendar-client-picker-search]")?.value ?? "");
      return;
    }
    if (event.target.matches("[data-calendar-booking-add-service-form]")) {
      event.preventDefault();
      const service = readServiceFromForm(event.target);
      if (!service?.name) return;
      const editing = editingServiceIndex;
      let index = null;
      try {
        if (editing != null) {
          const next = listServicesForBooking().map((row, item) =>
            item === editing ? { ...row, ...service, id: row.id } : row,
          );
          await saveServices(next);
          index = String(editing);
        } else {
          const saved = await appendService(service);
          index = String(saved.length - 1);
        }
      } catch (error) {
        showAppointmentSaveError(root, error.message || "Could not save this service.");
        return;
      }
      root.querySelector("[data-appointment-save-error]")?.remove();
      resetAddServiceForm(root);
      const pickingForSummary = root.dataset.calendarServiceReturn === "summary";
      if (pickingForSummary) {
        const names = new Set(bookingServices(pendingBooking(root)).map((row) => row.name));
        const selectedIndexes = listServicesForBooking()
          .map((row, item) => (names.has(row.name) || String(item) === index ? String(item) : ""))
          .filter(Boolean);
        paintServiceList(root, selectedIndexes);
        addServiceReturn = "service";
      } else {
        paintServiceList(root, index != null ? [index] : []);
        if (addServiceReturn === "summary") {
          const services = selectedServices(root);
          mergePendingBooking(root, { services, service: services[0] });
          paintSummary(root);
        }
      }
      goToBookingPanel(root, addServiceReturn, { direction: "back" });
    }
  });

  root.addEventListener("keydown", (event) => {
    if (root.querySelector("[data-calendar-tip-keypad]:not([hidden])")) {
      const key = event.key === "Backspace" ? "back" : event.key;
      if (/^\d$/.test(key) || key === "." || key === "back") {
        event.preventDefault();
        tipKeypadValue = tipKeypadPush(tipKeypadValue, key);
        paintTipKeypad(root);
      } else if (event.key === "Enter") {
        event.preventDefault();
        commitTipKeypad(root);
      }
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    const tipOption = event.target.closest("[data-calendar-tip]");
    if (!tipOption) return;
    event.preventDefault();
    tipOption.click();
  });

  root.addEventListener("click", (event) => {
    const drawer = root.querySelector("[data-calendar-client-picker]");
    if (!drawer || drawer.hidden) return;

    const keypad = event.target.closest("[data-calendar-tip-keypad]");
    if (keypad && !keypad.hidden) {
      event.preventDefault();
      if (event.target.closest("[data-calendar-tip-keypad-close]") || event.target === keypad) {
        closeTipKeypad(root);
        return;
      }
      const key = event.target.closest("[data-calendar-tip-key]");
      if (key) {
        tipKeypadValue = tipKeypadPush(tipKeypadValue, key.dataset.calendarTipKey);
        paintTipKeypad(root);
        return;
      }
      if (event.target.closest("[data-calendar-tip-keypad-add]")) commitTipKeypad(root);
      return;
    }

    if (event.target.closest(".sessions-team-sheet__close, .sessions-client-card__menu .sessions-team-sheet__scrim")) {
      event.preventDefault();
      closeClientActions(root);
      return;
    }

    const actionsTrigger = event.target.closest("[data-sessions-client-actions] > .sessions-button");
    if (actionsTrigger) {
      event.preventDefault();
      const actions = actionsTrigger.closest("[data-sessions-client-actions]");
      const open = actions.classList.contains("is-open");
      closeClientActions(root);
      setClientActionsOpen(actions, !open);
      return;
    }

    if (event.target.closest("[data-sessions-client-action]")) {
      event.preventDefault();
      closeClientActions(root);
      return;
    }

    if (!event.target.closest(".sessions-client-card__menu")) closeClientActions(root);

    if (event.target.closest("[data-calendar-client-picker-close], [data-calendar-client-picker-scrim]")) {
      event.preventDefault();
      setPickerOpen(root, false, { resetPending: true });
      clearCalendarSlotSelection(root);
      return;
    }

    if (event.target.closest("[data-calendar-client-picker-back]")) {
      event.preventDefault();
      goToBookingPanel(root, "client", { direction: "back" });
      return;
    }

    const bookingBack = event.target.closest("[data-calendar-booking-back]");
    if (bookingBack) {
      event.preventDefault();
      const target = bookingBack.dataset.calendarBookingBackTo;
      if (target === "close") {
        if (activePanel(root) === "client" && root.dataset.calendarBookingStaffGate === "true") {
          goToBookingPanel(root, "staff", { direction: "back" });
          return;
        }
        setPickerOpen(root, false, { resetPending: true });
        clearCalendarSlotSelection(root);
        return;
      }
      if (target === "summary-prev") {
        goToBookingPanel(root, summaryBackPanel(root), { direction: "back" });
        return;
      }
      if (target === "summary") {
        delete root.dataset.calendarServiceReturn;
        const serviceBack = root.querySelector("[data-calendar-booking-service-panel] [data-calendar-booking-back]");
        if (serviceBack) serviceBack.dataset.calendarBookingBackTo = "client";
      }
      if (target) {
        goToBookingPanel(root, target, { direction: "back" });
      }
      return;
    }

    if (event.target.closest("[data-calendar-booking-add-service-back]")) {
      event.preventDefault();
      editingServiceIndex = null;
      goToBookingPanel(root, addServiceReturn, { direction: "back" });
      return;
    }

    const deleteHost = event.target.closest("[data-calendar-service-delete]");
    if (deleteHost) {
      event.preventDefault();
      const confirmDelete = event.target.closest(".sessions-button--primary");
      if (!confirmDelete) {
        deleteHost.hidden = true;
        pendingServiceDelete = null;
        return;
      }
      const index = pendingServiceDelete;
      const fromEdit = Boolean(root.querySelector("[data-calendar-booking-add-service-panel].is-step-active"));
      deleteHost.hidden = true;
      pendingServiceDelete = null;
      if (index != null) {
        removeCatalogService(root, index).then(() => {
          editingServiceIndex = null;
          if (fromEdit) goToBookingPanel(root, addServiceReturn || "service", { direction: "back" });
        });
      }
      return;
    }

    if (event.target.closest("[data-calendar-booking-add-service-panel] [data-sessions-add-service-delete]")) {
      event.preventDefault();
      if (editingServiceIndex == null) return;
      pendingServiceDelete = editingServiceIndex;
      const host = root.querySelector("[data-calendar-service-delete]");
      if (host) host.hidden = false;
      return;
    }

    const summaryTimePick = event.target.closest("[data-calendar-summary-time-pick]");
    if (summaryTimePick) {
      event.preventDefault();
      mergePendingBooking(root, {
        time: summaryTimePick.dataset.calendarSummaryTimePick,
        hour: Number(summaryTimePick.dataset.hour),
        minute: Number(summaryTimePick.dataset.minute),
      });
      paintSummary(root);
      paintTip(root);
      return;
    }

    if (event.target.closest("[data-calendar-summary-time]")) {
      event.preventDefault();
      const menu = event.target.closest("[data-calendar-summary-time-menu]");
      setSummaryTimeMenuOpen(root, !menu?.classList.contains("is-open"));
      return;
    }

    if (!event.target.closest("[data-calendar-summary-time-menu]")) {
      setSummaryTimeMenuOpen(root, false);
    }

    if (event.target.closest("[data-calendar-time-continue]")) {
      event.preventDefault();
      const booking = normalizeBookingForSave(pendingBooking(root));
      if (!booking.time) return;
      if (slotClashLabel(booking, { hour: booking.hour, minute: booking.minute })) {
        mergePendingBooking(root, booking);
        paintBookingTimePanel(root, booking);
        return;
      }
      mergePendingBooking(root, booking);
      paintSummary(root);
      goToBookingPanel(root, "summary", { direction: "forward" });
      return;
    }

    const timeSlot = event.target.closest("[data-calendar-time-slot]");
    if (timeSlot) {
      event.preventDefault();
      mergePendingBooking(root, {
        time: timeSlot.textContent?.trim() || "",
        hour: Number(timeSlot.dataset.calendarTimeHour),
        minute: Number(timeSlot.dataset.calendarTimeMinute),
      });
      paintBookingTimePanel(root, pendingBooking(root));
      return;
    }

    if (event.target.closest("[data-calendar-time-date]")) {
      event.preventDefault();
      const value = event.target.closest("[data-calendar-time-date]")?.dataset.calendarTimeDate;
      if (!value) return;
      mergePendingBooking(root, { date: value });
      paintBookingTimePanel(root, pendingBooking(root));
      return;
    }

    const monthShift = event.target.closest("[data-calendar-time-month]");
    if (monthShift) {
      event.preventDefault();
      const booking = pendingBooking(root);
      const delta = Number(monthShift.dataset.calendarTimeMonth) || 0;
      mergePendingBooking(root, { date: shiftBookingMonth(booking.date, delta) });
      paintBookingTimePanel(root, pendingBooking(root));
      return;
    }

    const staffPickRow = event.target.closest("[data-calendar-staff-pick]");
    if (staffPickRow && activePanel(root) === "staff") {
      event.preventDefault();
      const staffName = staffPickRow.dataset.calendarStaffPick || "";
      if (!staffName) return;
      const intent = root.dataset.calendarAddIntent || "appointment";
      if (intent === "blocked") {
        const date = root.dataset.calendarBlockPickDate || root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue || "";
        clearAddEntryState(root);
        setPickerOpen(root, false).then(() => {
          root.dispatchEvent(
            new CustomEvent("sessions:block-time-start", {
              bubbles: true,
              detail: { staffName, date },
            }),
          );
        });
        return;
      }
      mergePendingBooking(root, { staffName });
      delete root.dataset.calendarAddIntent;
      delete root.dataset.calendarBlockPickDate;
      goToBookingPanel(root, "client", { direction: "forward" });
      return;
    }

    if (event.target.closest("[data-calendar-time-staff-trigger]")) {
      event.preventDefault();
      const menu = event.target.closest("[data-calendar-time-staff-menu]");
      const open = !menu?.classList.contains("is-open");
      setBookingTimeStaffMenuOpen(root, open);
      return;
    }

    const staffPick = event.target.closest("[data-calendar-time-staff-pick]");
    if (staffPick) {
      event.preventDefault();
      mergePendingBooking(root, { staffName: staffPick.dataset.calendarTimeStaffPick });
      setBookingTimeStaffMenuOpen(root, false);
      paintBookingTimePanel(root, pendingBooking(root));
      return;
    }

    if (!event.target.closest("[data-calendar-time-staff-menu]")) {
      setBookingTimeStaffMenuOpen(root, false);
    }

    if (event.target.closest("[data-calendar-booking-book]")) {
      event.preventDefault();
      void savePendingAppointment(root, event.target.closest("[data-calendar-booking-book]"));
      return;
    }

    if (event.target.closest("[data-calendar-booking-pay]")) {
      event.preventDefault();
      if (activePanel(root) === "tip") return;
      showTip(root);
      return;
    }

    const tipOption = event.target.closest("[data-calendar-tip]");
    if (tipOption) {
      event.preventDefault();
      if (tipOption.dataset.calendarTip === "custom") {
        openTipKeypad(root);
        return;
      }
      mergePendingBooking(root, { tip: tipOption.dataset.calendarTip });
      paintTip(root);
      return;
    }

    if (event.target.closest("[data-calendar-client-walk-in]")) {
      event.preventDefault();
      selectClient(root, { walkIn: true, name: "Walk in" });
      return;
    }

    if (event.target.closest("[data-calendar-client-add]")) {
      event.preventDefault();
      goToBookingPanel(root, "add-client", { direction: "forward" });
      return;
    }

    const removeService = event.target.closest("[data-calendar-summary-service-remove]");
    if (removeService) {
      event.preventDefault();
      removeSummaryService(root, Number(removeService.dataset.calendarSummaryServiceRemove));
      return;
    }

    if (event.target.closest("[data-calendar-booking-service-add]")) {
      event.preventDefault();
      if (event.target.closest("[data-calendar-booking-summary-panel]")) {
        showServicePicker(root);
        return;
      }
      addServiceReturn = "service";
      root.querySelector("[data-appointment-save-error]")?.remove();
      resetAddServiceForm(root);
      goToBookingPanel(root, "add-service", { direction: "forward" });
      return;
    }

    const editCatalogService = event.target.closest("[data-calendar-service-edit]");
    if (editCatalogService) {
      event.preventDefault();
      event.stopPropagation();
      const index = Number(editCatalogService.dataset.calendarServiceEdit);
      const service = listServicesForBooking()[index];
      if (!service) return;
      editingServiceIndex = index;
      addServiceReturn = "service";
      fillBookingServiceForm(root, service);
      goToBookingPanel(root, "add-service", { direction: "forward" });
      return;
    }

    const removeCatalog = event.target.closest("[data-calendar-service-remove]");
    if (removeCatalog) {
      event.preventDefault();
      event.stopPropagation();
      pendingServiceDelete = Number(removeCatalog.dataset.calendarServiceRemove);
      const host = root.querySelector("[data-calendar-service-delete]");
      if (host) host.hidden = false;
      return;
    }

    const pick = event.target.closest("[data-calendar-client-pick]");
    if (pick) {
      event.preventDefault();
      const key = pick.dataset.calendarClientPick;
      const client = listClientsForBooking().find((row) => clientPickKey(row) === key);
      if (client) selectClient(root, client);
      return;
    }

    if (event.target.closest("[data-calendar-service-continue]")) {
      event.preventDefault();
      continueWithServices(root);
      return;
    }

    const servicePick = event.target.closest("[data-calendar-service-pick]");
    if (servicePick) {
      event.preventDefault();
      event.stopPropagation();
      toggleServicePick(servicePick);
      syncServiceContinue(root);
      return;
    }

    const priceStep = event.target.closest("[data-calendar-booking-add-service-panel] [data-sessions-add-service-price-step]");
    if (priceStep) {
      const field = priceStep.closest("label")?.querySelector("[data-sessions-add-service-price]");
      if (!field) return;
      const step = Number(priceStep.dataset.sessionsAddServicePriceStep);
      const next = Math.max(0, (Number(field.value) || 0) + step);
      field.value = next.toFixed(2);
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      const servicePick = event.target.closest?.("[data-calendar-service-pick]");
      if (servicePick && event.target === servicePick) {
        event.preventDefault();
        toggleServicePick(servicePick);
        syncServiceContinue(root);
        return;
      }
    }
    if (event.key !== "Escape") return;
    const drawer = root.querySelector("[data-calendar-client-picker]");
    if (!drawer || drawer.hidden) return;
    if (root.querySelector("[data-calendar-tip-keypad]:not([hidden])")) {
      event.stopPropagation();
      closeTipKeypad(root);
      return;
    }
    if (root.querySelector("[data-sessions-client-actions].is-open")) {
      event.stopPropagation();
      closeClientActions(root);
      return;
    }
    const panel = activePanel(root);
    if (panel === "add-service") {
      event.stopPropagation();
      goToBookingPanel(root, addServiceReturn, { direction: "back" });
      return;
    }
    if (panel === "summary") {
      event.stopPropagation();
      goToBookingPanel(root, summaryBackPanel(root), { direction: "back" });
      return;
    }
    if (panel === "tip") {
      event.stopPropagation();
      goToBookingPanel(root, "summary", { direction: "back" });
      return;
    }
    if (panel === "add-client") {
      event.stopPropagation();
      goToBookingPanel(root, "client", { direction: "back" });
      return;
    }
    if (panel === "time") {
      event.stopPropagation();
      if (root.querySelector("[data-calendar-time-staff-menu].is-open")) {
        setBookingTimeStaffMenuOpen(root, false);
        return;
      }
      goToBookingPanel(root, "service", { direction: "back" });
      return;
    }
    if (panel === "service") {
      event.stopPropagation();
      goToBookingPanel(root, "client", { direction: "back" });
      return;
    }
    event.stopPropagation();
    setPickerOpen(root, false, { resetPending: true });
    clearCalendarSlotSelection(root);
  }, true);

  syncAddClientScrollCues(root);
  openPreviewStep(root);
}

function previewPanel(step) {
  return BOOKING_PANELS.includes(step) ? step : "";
}

{
  if (previewPanel("tip") !== "tip") throw new Error("preview tip");
  if (previewPanel("nope") !== "") throw new Error("preview unknown");
}

function openPreviewStep(root) {
  const step = new URLSearchParams(location.search).get("step");
  const panel = previewPanel(step || "");
  if (!panel) return;
  if (panel === "time" || panel === "summary" || panel === "tip") {
    const service = listServicesForBooking()[0] || null;
    root.dataset.calendarBookingFromAdd = "true";
    root.dataset.calendarPendingBooking = JSON.stringify({
      time: bookingTimeSlots[4]?.label || "",
      client: { name: "Walk in", email: "" },
      services: service ? [service] : [],
      service,
      tip: "none",
    });
    paintBookingTimePanel(root, pendingBooking(root));
  }
  if (panel === "client") paintPickerList(root);
  if (panel === "staff") paintStaffPickerList(root);
  setPickerOpen(root, true, { initialPanel: panel }).then(() => {
    if (panel !== "tip") return;
    paintSummary(root);
    paintTip(root);
  });
}
