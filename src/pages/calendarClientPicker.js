import { renderSessionsButton } from "/ds/src/components/button/button.js";
import * as addClientPatterns from "/ds/src/components/patterns/addClient.js";
import { renderSessionsAddServiceSurfaceContent } from "/ds/src/components/patterns/addService.js";
import { renderSessionsMenuDivider, renderSessionsMenuPanel } from "/ds/src/components/menu/index.js";
import { renderSessionsClientCard } from "/ds/src/components/cards/clientCard.js";
import { renderSessionsClientRow } from "/ds/src/components/rows/clientRow.js";
import { renderSessionsSearch } from "/ds/src/components/search/search.js";
import { renderSessionsSelector } from "/ds/src/components/selector/selector.js";
import { closeClientActions, setClientActionsOpen } from "/ds/src/components/patterns/clientProfile.js";
import { runSurfaceStepTransition } from "/ds/src/components/patterns/surfaceSteps.js";
import { acknowledgeSave } from "/src/utils/acknowledgeSave.js";
import { formatAud } from "/src/utils/format.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js";
import { renderSessionsSurface } from "/ds/src/components/patterns/surface.js";
import { escapeHtml } from "/ds/src/utils.js";
import { appendClient, clientFromForm, clientPickKey, listClientsForBooking } from "/src/data/clients.js";
import {
  addAppointmentFromBooking,
  appointmentToPendingBooking,
  listAppointments,
  normalizeBookingForSave,
} from "/src/data/appointments.js";
import {
  renderBookingCheckoutFooter,
  renderBookingPayRow,
  renderBookingStep,
  renderBookingStepActionsFooter,
} from "/src/pages/calendarBookingShell.js";
import {
  bookingTimeSlots,
  paintBookingTimePanel,
  renderBookingTimePanel,
  setBookingTimeStaffMenuOpen,
  shiftBookingMonth,
} from "/src/pages/calendarBookingTimePanel.js";
import {
  appendService,
  formatServicePrice,
  listServicesForBooking,
  readServiceFromForm,
  totalServicePrice,
} from "/src/data/services.js";

const { renderSessionsAddClientSurfaceContent } = addClientPatterns;
const syncAddClientScrollCues = addClientPatterns.syncSessionsAddClientScrollCues ?? (() => {});

const BOOKING_PANELS = ["client", "add-client", "service", "add-service", "time", "summary"];

const TIP_RATES = [
  { id: "none", label: "No tip", rate: 0 },
  { id: "10", label: "10%", rate: 0.1 },
  { id: "18", label: "18%", rate: 0.18 },
  { id: "25", label: "25%", rate: 0.25 },
];

const PANEL_LABELS = {
  client: "Select a client",
  "add-client": "Add new client",
  time: "Select a time",
  service: "Select a service",
  "add-service": "Service details",
  summary: "Appointment",
};

function isDesktop() {
  return window.matchMedia("(min-width: 769px)").matches;
}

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

function renderServiceEmpty() {
  return `<section class="services-empty calendar-service-picker__empty">
    <img class="services-empty__icon" src="/assets/IconSearch.svg" alt="" />
    <h3 class="sessions-page-header__title">No services found</h3>
    <p class="sessions-page-header__body">You don't have any services added yet.</p>
  </section>`;
}

function renderServiceCard(service, index, selected = false) {
  const duration = String(service.duration || "").replace(/(\d+)\s+min/g, "$1min");
  return renderSessionsSelector({
    id: String(index),
    name: service.name,
    duration,
    priceLabel: formatServicePrice(service.priceType, service.price),
    selected,
  }).replace("data-sessions-selector", `data-sessions-selector data-calendar-service-pick="${index}"`);
}

function renderServiceList(selected = new Set()) {
  const services = listServicesForBooking();
  if (!services.length) return renderServiceEmpty();
  return `<div class="sessions-selector-list">${services.map((service, index) => renderServiceCard(service, index, selected.has(String(index)))).join("")}</div>`;
}

function renderServicePanel() {
  const add = renderSessionsButton({
    variant: "secondary",
    label: "Create new",
    icon: "plus",
  }).replace("<button ", '<button data-calendar-booking-service-add ');
  const next = renderSessionsButton({
    variant: "primary",
    label: "Continue",
    fullWidth: true,
  }).replace("<button ", '<button data-calendar-service-continue ');
  const body = `<div class="calendar-service-picker__body" data-calendar-booking-service-list-host>${renderServiceList()}</div><div class="calendar-service-picker__add">${add}</div>`;
  const footer = renderBookingStepActionsFooter({
    actionsHtml: next,
    actionsHidden: true,
    actionsBarAttribute: "data-calendar-service-continue-bar",
  });

  return `<div class="calendar-client-picker__panel sessions-surface-step-panel" data-calendar-booking-service-panel hidden>${renderBookingStep({
    backTo: "client",
    title: "Select a service",
    body,
    footer,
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
  })}</div>`;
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

const SUMMARY_TIME_CHECK =
  '<svg class="calendar-booking-summary__time-check" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5 8 13.5 15 6.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderSummaryTimeMenu(booking) {
  const selected = booking.time || "";
  const options = bookingTimeSlots
    .map((slot) => {
      const on = slot.label === selected;
      return `<button type="button" class="sessions-menu-item calendar-booking-summary__time-option${on ? " is-selected" : ""}" role="option" data-calendar-summary-time-pick="${escapeHtml(slot.label)}" data-hour="${slot.hour}" data-minute="${slot.minute}" aria-selected="${on ? "true" : "false"}"><span class="sessions-menu-item__label">${escapeHtml(slot.label)}</span>${on ? SUMMARY_TIME_CHECK : '<span class="calendar-booking-summary__time-check" aria-hidden="true"></span>'}</button>`;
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
      const card = renderSessionsSelector({
        name: service.name,
        duration: String(service.duration || "").replace(/(\d+)\s+min/g, "$1min"),
        priceLabel: formatServicePrice(service.priceType, service.price),
        interactive: false,
      });
      return `<div class="calendar-booking-summary__service-row">${card}<div class="calendar-booking-summary__service-actions"><button type="button" data-calendar-summary-service-edit="${index}" aria-label="Edit"><img src="/assets/IconEdit.svg" width="20" height="20" alt="" /></button><button type="button" data-calendar-summary-service-remove="${index}" aria-label="Remove"><img src="/assets/IconTrash.svg" width="20" height="20" alt="" /></button></div></div>`;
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
  const field = `<label class="calendar-tip__custom"${customOn ? "" : " hidden"}><input data-calendar-tip-custom aria-label="Custom amount" inputmode="decimal" value="${escapeHtml(booking.tipCustom || "")}" placeholder="0.00" /></label>`;
  return `<div class="calendar-tip__grid">${rates}${renderTipCard("custom", "+ Custom tip", field, customOn)}</div>`;
}

function renderTipMain(booking) {
  return `<div class="calendar-tip__main"><p class="calendar-tip__trail"><span>Cart</span><span aria-current="step">Tip</span><span>Payment</span></p><h2 class="calendar-booking-step__title">Select tip</h2>${renderTipOptions(booking)}</div>`;
}

function paintTip(root) {
  const html = renderTipMain(pendingBooking(root));
  const stage = root.querySelector("[data-calendar-tip-stage]");
  const inline = root.querySelector("[data-calendar-tip-inline]");
  if (isDesktop()) {
    if (inline) inline.replaceChildren();
    if (stage) {
      stage.hidden = false;
      stage.innerHTML = html;
    }
    return;
  }
  if (stage) {
    stage.hidden = true;
    stage.replaceChildren();
  }
  if (inline) inline.innerHTML = html;
}

function closeCheckout(root) {
  const drawer = root.querySelector("[data-calendar-client-picker]");
  const wasOpen = drawer?.classList.contains("is-checkout");
  drawer?.classList.remove("is-checkout");
  const stage = root.querySelector("[data-calendar-tip-stage]");
  if (stage) {
    stage.hidden = true;
    stage.replaceChildren();
  }
  const inline = root.querySelector("[data-calendar-tip-inline]");
  if (inline) inline.replaceChildren();
  if (wasOpen) syncCheckoutPay(root);
}

function openTip(root) {
  const booking = pendingBooking(root);
  if (!booking.tip) mergePendingBooking(root, { tip: "none", tipCustom: booking.tipCustom || "" });
  root.querySelector("[data-calendar-client-picker]")?.classList.add("is-checkout");
  paintTip(root);
  syncCheckoutPay(root);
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
    body: '<div data-calendar-tip-inline></div><div class="calendar-booking-summary__body" data-calendar-booking-summary-host></div>',
    footer,
  })}</div>`;
}

function renderListPanel() {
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

  const body = `<div class="calendar-client-picker__intro">${search}</div><div class="calendar-client-picker__actions">${addNew}${walkIn}</div>${renderSessionsMenuDivider()}<div class="calendar-client-picker__list-wrap">${renderPickerList()}</div>`;

  return `<div class="calendar-client-picker__panel sessions-surface-step-panel is-step-active" data-calendar-client-picker-list-panel>${renderBookingStep({
    backTo: "close",
    title: "Select a client",
    body,
  })}</div>`;
}

export function renderCalendarClientPicker() {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close client picker",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-calendar-client-picker-close ');

  return `<div class="calendar-tip-stage" data-calendar-tip-stage hidden></div><div class="sessions-surface-scrim" data-calendar-client-picker-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-calendar-client-picker role="dialog" aria-label="Select a client" hidden>${close}${renderSessionsSurface({ children: `<div class="sessions-surface-steps">${renderListPanel()}${renderAddClientPanel()}${renderBookingTimePanel()}${renderServicePanel()}${renderAddServicePanel()}${renderSummaryPanel()}</div>` })}</div>`;
}

let pickerStepAnimating = false;
let addServiceReturn = "service";
let pickerCloseToken = 0;

function panelEl(root, panel) {
  const map = {
    client: "[data-calendar-client-picker-list-panel]",
    "add-client": "[data-calendar-client-picker-add-panel]",
    time: "[data-calendar-booking-time-panel]",
    service: "[data-calendar-booking-service-panel]",
    "add-service": "[data-calendar-booking-add-service-panel]",
    summary: "[data-calendar-booking-summary-panel]",
  };
  return root.querySelector(map[panel]);
}

function activePanel(root) {
  const panel = root.querySelector("[data-calendar-client-picker] .sessions-surface-step-panel.is-step-active");
  if (!panel) return "client";
  if (panel.matches("[data-calendar-client-picker-add-panel]")) return "add-client";
  if (panel.matches("[data-calendar-booking-time-panel]")) return "time";
  if (panel.matches("[data-calendar-booking-service-panel]")) return "service";
  if (panel.matches("[data-calendar-booking-add-service-panel]")) return "add-service";
  if (panel.matches("[data-calendar-booking-summary-panel]")) return "summary";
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
  closeCheckout(root);
  root.querySelector("[data-calendar-client-picker]")?.setAttribute("aria-label", PANEL_LABELS.client);
}

async function goToBookingPanel(root, panel, { animate = true, direction } = {}) {
  const steps = root.querySelector("[data-calendar-client-picker] .sessions-surface-steps");
  const to = panelEl(root, panel);
  const from = root.querySelector("[data-calendar-client-picker] .sessions-surface-step-panel.is-step-active");
  const drawer = root.querySelector("[data-calendar-client-picker]");
  if (!to || !drawer) return;
  if (from === to) return;

  if (panel !== "summary") closeCheckout(root);
  drawer.setAttribute("aria-label", PANEL_LABELS[panel] || PANEL_LABELS.client);

  if (pickerStepAnimating) return;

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
    return;
  }

  if (!from) {
    to.hidden = false;
    to.classList.add("is-step-active");
    if (panel === "add-client") requestAnimationFrame(() => syncAddClientScrollCues(root));
    return;
  }

  pickerStepAnimating = true;
  await runSurfaceStepTransition(steps, from, to, forward ? "forward" : "back");
  pickerStepAnimating = false;
  if (panel === "add-client") requestAnimationFrame(() => syncAddClientScrollCues(root));
}

function resetAddClientForm(root) {
  root.querySelector("[data-calendar-booking-add-client-form]")?.reset();
}

function resetAddServiceForm(root) {
  const form = root.querySelector("[data-calendar-booking-add-service-form]");
  form?.reset();
  form?.querySelectorAll(".sessions-add-service__counted").forEach((counted) => {
    const field = counted.querySelector(".sessions-input__field");
    const count = counted.querySelector("[data-sessions-add-service-count]");
    if (field && count && field.maxLength >= 0) count.textContent = `0/${field.maxLength}`;
  });
  syncBookingAddServiceSave(root);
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
  }
  resetPickerPanels(root);
  resetAddClientForm(root);
  resetAddServiceForm(root);
  const search = root.querySelector("[data-calendar-client-picker-search]");
  if (search) search.value = "";
  const list = root.querySelector("[data-calendar-client-picker-list]");
  if (list) list.outerHTML = renderPickerList();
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
  const host = root.querySelector("[data-calendar-client-picker-list]");
  if (!host) return;
  host.outerHTML = renderPickerList(query);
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

function setSummaryTimeMenuOpen(root, open) {
  const menu = root.querySelector("[data-calendar-summary-time-menu]");
  if (!menu) return;
  menu.classList.toggle("is-open", open);
  const panel = menu.querySelector("[data-calendar-summary-time-panel]");
  const trigger = menu.querySelector("[data-calendar-summary-time]");
  if (panel) panel.hidden = !open;
  trigger?.setAttribute("aria-expanded", open ? "true" : "false");
  if (!open || !panel) return;
  const picked = panel.querySelector('[aria-selected="true"]');
  if (!picked) return;
  panel.scrollTop = picked.offsetTop - (panel.clientHeight - picked.offsetHeight) / 2;
}

function syncCheckoutPay(root) {
  const pay = root.querySelector("[data-calendar-booking-summary-pay]");
  if (!pay) return;
  const booking = pendingBooking(root);
  const checkout = root.querySelector("[data-calendar-client-picker]")?.classList.contains("is-checkout");
  pay.innerHTML = renderBookingPayRow({
    price: checkout ? formatAud(checkoutTotal(booking)) : totalServicePrice(bookingServices(booking)),
  });
}

function paintSummary(root) {
  const host = root.querySelector("[data-calendar-booking-summary-host]");
  if (!host) return;
  host.innerHTML = renderSummaryBody(pendingBooking(root));
  syncCheckoutPay(root);
  if (root.querySelector("[data-calendar-client-picker]")?.classList.contains("is-checkout")) paintTip(root);
}

function showServicePicker(root) {
  const names = new Set(bookingServices(pendingBooking(root)).map((service) => service.name));
  const indexes = listServicesForBooking()
    .map((service, index) => (names.has(service.name) ? String(index) : ""))
    .filter(Boolean);
  const host = root.querySelector("[data-calendar-booking-service-list-host]");
  if (host) host.innerHTML = renderServiceList(new Set(indexes));
  syncServiceContinue(root);
  const back = root.querySelector("[data-calendar-booking-service-panel] [data-calendar-booking-back]");
  if (back) back.dataset.calendarBookingBackTo = "summary";
  root.dataset.calendarServiceReturn = "summary";
  goToBookingPanel(root, "service", { direction: "back" });
}

function removeSummaryService(root, index) {
  const services = bookingServices(pendingBooking(root)).filter((_, item) => item !== index);
  mergePendingBooking(root, { services, service: services[0] || null });
  if (!services.length) {
    showServicePicker(root);
    return;
  }
  paintSummary(root);
}

function continueWithServices(root) {
  const services = selectedServices(root);
  if (!services.length) return;
  mergePendingBooking(
    root,
    normalizeBookingForSave({ ...pendingBooking(root), services, service: services[0] }),
  );
  const backToSummary = root.dataset.calendarServiceReturn === "summary";
  if (backToSummary) {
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
  if (root.dataset.calendarBookingFromAdd === "true") {
    paintBookingTimePanel(root, pendingBooking(root));
    goToBookingPanel(root, "time", { direction: "forward" });
    return;
  }
  paintSummary(root);
  goToBookingPanel(root, "summary", { direction: "forward" });
}

function selectClient(root, client) {
  const nextClient = client.walkIn ? { name: "Walk in", email: "" } : client;
  mergePendingBooking(root, { client: nextClient });
  paintServiceList(root);
  goToBookingPanel(root, "service", { direction: "forward" });
}

function pinAddServiceActions(root) {
  const form = root.querySelector("[data-calendar-booking-add-service-panel] .sessions-add-client__form");
  const actions = form?.querySelector(".sessions-add-client__actions");
  if (actions) form.after(actions);
}

function showAppointmentSaveError(root, message) {
  const panel = root.querySelector("[data-calendar-booking-summary-panel]") || root.querySelector("[data-calendar-client-picker]");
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
  paintPickerList(root, "");
  paintServiceList(root);
  setPickerOpen(root, true, { initialPanel: "summary" });
}

export function bindCalendarClientPicker(root) {
  pinAddServiceActions(root);
  const openPicker = (detail) => {
    const date =
      detail?.date ||
      root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue ||
      "";
    if (openedFromCalendarSlot(detail)) delete root.dataset.calendarBookingFromAdd;
    else root.dataset.calendarBookingFromAdd = "true";
    root.dataset.calendarPendingBooking = JSON.stringify(
      normalizeBookingForSave({ ...(detail ?? {}), date }),
    );
    paintPickerList(root, "");
    paintServiceList(root);
    const search = root.querySelector("[data-calendar-client-picker-search]");
    if (search) search.value = "";
    setPickerOpen(root, true);
  };

  root.addEventListener("sessions:slot-booking", (event) => {
    if (event.detail?.action !== "appointment") return;
    openPicker(event.detail);
  });

  root.addEventListener("sessions:appointment-checkout", (event) => {
    const appointment = listAppointments().find((row) => row.id === event.detail?.appointmentId);
    if (appointment) openBookingCheckout(root, appointment);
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
    if (event.target.matches("[data-calendar-tip-custom]")) {
      mergePendingBooking(root, { tip: "custom", tipCustom: event.target.value });
      syncCheckoutPay(root);
      return;
    }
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
      const saved = await appendService(service);
      const index = String(saved.length - 1);
      resetAddServiceForm(root);
      paintServiceList(root, [index]);
      if (addServiceReturn === "summary") {
        const services = selectedServices(root);
        mergePendingBooking(root, { services, service: services[0] });
        paintSummary(root);
      }
      goToBookingPanel(root, addServiceReturn, { direction: "back" });
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const tipOption = event.target.closest("[data-calendar-tip]");
    if (!tipOption || event.target.closest(".calendar-tip__custom")) return;
    event.preventDefault();
    tipOption.click();
  });

  root.addEventListener("click", (event) => {
    const drawer = root.querySelector("[data-calendar-client-picker]");
    if (!drawer || drawer.hidden) return;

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
      goToBookingPanel(root, addServiceReturn, { direction: "back" });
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
      const booking = pendingBooking(root);
      if (!booking.time) return;
      mergePendingBooking(root, normalizeBookingForSave(booking));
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
      openTip(root);
      return;
    }

    const tipOption = event.target.closest("[data-calendar-tip]");
    if (tipOption) {
      if (event.target.closest(".calendar-tip__custom")) return;
      event.preventDefault();
      mergePendingBooking(root, { tip: tipOption.dataset.calendarTip });
      paintTip(root);
      syncCheckoutPay(root);
      if (tipOption.dataset.calendarTip === "custom") {
        root.querySelector("[data-calendar-tip-custom]")?.focus();
      }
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

    const editService = event.target.closest("[data-calendar-summary-service-edit]");
    if (editService) {
      event.preventDefault();
      showServicePicker(root);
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
      addServiceReturn = event.target.closest("[data-calendar-booking-summary-panel]") ? "summary" : "service";
      resetAddServiceForm(root);
      goToBookingPanel(root, "add-service", { direction: "forward" });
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
}
