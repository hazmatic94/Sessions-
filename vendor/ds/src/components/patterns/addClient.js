import { sessionsAsset } from "../../assetBase.js";
import { renderGhostButton, renderSessionsButton } from "../button/button.js";
import { renderSessionsInput } from "../input/input.js";
import { renderSessionsPageHeader } from "./pageHeader.js";
import { renderSessionsSurface } from "./surface.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";

const COUNTRY_CODES = ["+61", "+64", "+44", "+1"];

function renderAddClientNav({
  closeAttribute = "data-sessions-add-client-close",
  dismissAttribute = closeAttribute,
  navClassName = "sessions-add-client__nav",
  backClassName = "sessions-client-profile__back",
} = {}) {
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: backClassName,
  }).replace("<button ", `<button type="button" ${closeAttribute} `);
  const close = renderGhostButton({
    icon: "close",
    ariaLabel: "Close add client",
    className: "sessions-client-profile__close",
  }).replace("<button ", `<button type="button" ${dismissAttribute} `);

  return `<div class="${navClassName}">${back}${close}</div>`;
}

export function renderSessionsAddClientSurfaceContent({
  closeAttribute = "data-sessions-add-client-close",
  formId = "sessions-add-client-form",
  formAttribute = "data-sessions-add-client-form",
  idPrefix = "add-client",
  navClassName = "sessions-add-client__nav",
  backClassName = "sessions-client-profile__back",
  dismissAttribute = closeAttribute,
  inlineActions = false,
} = {}) {
  const cancel = renderSessionsButton({
    variant: "secondary",
    label: "Cancel",
  }).replace("<button ", `<button type="button" ${closeAttribute} `);
  const save = renderSessionsButton({
    variant: "primary",
    label: "Save",
    type: "submit",
  }).replace("<button ", `<button form="${formId}" `);
  const actions = `<div class="sessions-add-client__actions${inlineActions ? " sessions-add-client__actions--inline" : ""}">${cancel}${save}</div>`;
  const body = `${renderAddClientNav({ closeAttribute, dismissAttribute, navClassName, backClassName })}<div class="sessions-notifications__heading">${renderSessionsPageHeader({
    title: "Add new client",
    body: "Add your new clients information here",
  })}</div>${renderAddClientForm({ idPrefix, formId, formAttribute })}${inlineActions ? actions : ""}`;

  const column = `<div class="sessions-notifications sessions-surface-step" data-sessions-add-client-body>${body}${renderAddClientScrollCue()}</div>`;

  return inlineActions ? column : `${column}${actions}`;
}

function renderAddClientScrollCue() {
  const chevron = sessionsAsset("IconChevronDown.svg");
  return `<div class="sessions-add-client__scroll-cue is-hidden" data-sessions-add-client-scroll-cue aria-hidden="true"><span class="sessions-add-client__scroll-cue-chevron" style="--sessions-add-client-scroll-chevron: url('${chevron}')"></span></div>`;
}

export function renderSessionsAddClientDrawer() {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close add client",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-sessions-add-client-close ');

  return `<div class="sessions-surface-scrim" data-sessions-add-client-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-sessions-add-client role="dialog" aria-label="Add new client" hidden>${close}${renderSessionsSurface({ children: renderSessionsAddClientSurfaceContent() })}</div>`;
}

function renderAddClientForm({
  idPrefix = "add-client",
  formId = "sessions-add-client-form",
  formAttribute = "data-sessions-add-client-form",
  firstName = "",
  lastName = "",
  email = "",
  phone = "",
  countryCode = "+61",
  note = "",
} = {}) {
  const first = renderSessionsInput({
    label: "First name",
    placeholder: "e.g. James",
    name: "firstName",
    id: `${idPrefix}-first-name`,
    value: firstName,
  });
  const last = renderSessionsInput({
    label: "Last name",
    placeholder: "e.g. Ederveen",
    name: "lastName",
    id: `${idPrefix}-last-name`,
    value: lastName,
  });
  const emailField = renderSessionsInput({
    label: "Email",
    placeholder: "e.g. James",
    name: "email",
    type: "email",
    id: `${idPrefix}-email`,
    value: email,
    fullWidth: true,
  });
  const phoneField = renderSessionsInput({
    label: "",
    placeholder: "e.g. 0461455500",
    name: "phone",
    type: "tel",
    id: `${idPrefix}-phone`,
    value: phone,
    ariaLabel: "Phone number",
  });
  const noteField = renderSessionsInput({
    label: "Note",
    placeholder: "Add your note here",
    name: "note",
    id: `${idPrefix}-note`,
    value: note,
    multiline: true,
    fullWidth: true,
  });

  return `<form class="sessions-add-client__form" id="${formId}" ${formAttribute}><div class="sessions-add-client__names">${first}${last}</div>${emailField}<div class="sessions-add-client__phone"><span class="sessions-input__label">Phone</span><div class="sessions-add-client__phone-row">${renderCountryCode(countryCode)}${phoneField}</div></div>${noteField}</form>`;
}

export function renderSessionsClientForm(options) {
  return renderAddClientForm(options);
}

function renderCountryCode(selected = "+61") {
  const options = COUNTRY_CODES.map(
    (code) => `<option value="${code}"${code === selected ? " selected" : ""}>${code}</option>`,
  ).join("");

  return `<label class="sessions-input sessions-add-client__code"><span class="sessions-input__control"><select class="sessions-input__field" name="countryCode" aria-label="Country code">${options}</select></span></label>`;
}

function setAddClientOpen(root, open) {
  const surface = root.querySelector("[data-sessions-add-client]");
  const scrim = root.querySelector("[data-sessions-add-client-scrim]");
  return setSessionsSurfaceDrawerOpen({ drawer: surface, scrim, open, hideScrimOnMobile: true }).then(() => {
    if (open) requestAnimationFrame(() => syncSessionsAddClientScrollCues(root));
  });
}

const scrollCueState = new WeakMap();
let scrollCueResizeBound = false;

function scrollParent(node) {
  for (let current = node.parentElement; current; current = current.parentElement) {
    const overflow = getComputedStyle(current).overflowY;
    if (overflow === "auto" || overflow === "scroll") return current;
  }
  return null;
}

function updateScrollCue(cue) {
  const scroller = scrollParent(cue);
  const overflow = scroller ? scroller.scrollHeight - scroller.clientHeight : 0;
  const atEnd = scroller ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1 : true;
  cue.classList.toggle("is-hidden", overflow <= 1 || atEnd);
}

function bindScrollCue(cue) {
  const scroller = scrollParent(cue);
  if (!scroller) return;
  const prev = scrollCueState.get(cue);
  if (prev?.scroller === scroller) return;
  prev?.scroller.removeEventListener("scroll", prev.onUpdate);
  prev?.observer?.disconnect();
  const onUpdate = () => updateScrollCue(cue);
  const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onUpdate) : null;
  observer?.observe(scroller);
  scroller.addEventListener("scroll", onUpdate, { passive: true });
  scrollCueState.set(cue, { scroller, onUpdate, observer });
}

export function syncSessionsAddClientScrollCues(root = document) {
  if (!scrollCueResizeBound) {
    scrollCueResizeBound = true;
    window.addEventListener("resize", () => syncSessionsAddClientScrollCues(document), { passive: true });
  }
  root.querySelectorAll("[data-sessions-add-client-scroll-cue]").forEach((cue) => {
    bindScrollCue(cue);
    updateScrollCue(cue);
  });
}

export function setupSessionsAddClient(root) {
  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-sessions-add-client-open]")) {
      setAddClientOpen(root, true);
      return;
    }

    const drawer = root.querySelector("[data-sessions-add-client]");
    if (!drawer || drawer.hidden) return;
    if (event.target.closest("[data-sessions-add-client-close], [data-sessions-add-client-scrim]")) {
      setAddClientOpen(root, false);
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setAddClientOpen(root, false);
  });
  root.addEventListener("submit", (event) => {
    if (event.target.closest("[data-sessions-add-client-form]")) event.preventDefault();
  });

  syncSessionsAddClientScrollCues(root);
}
