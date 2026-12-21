import { renderSessionsButton, renderGhostButton, renderSecondaryButton } from "../button/button.js";
import { renderSessionsAvatarEdit, setupSessionsAvatarEdits } from "../avatar/avatar.js";
import { renderSessionsClientCard } from "../cards/clientCard.js";
import { renderSessionsNotificationCard } from "../cards/notificationCard.js";
import { renderSessionsClientForm } from "./addClient.js";
import { prefersReducedSurfaceMotion, runSurfaceStepTransition } from "./surfaceSteps.js";
import { renderSessionsSurface } from "./surface.js";
import { escapeHtml } from "../../utils.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";

const UPCOMING = [
  {
    title: "Appointment",
    meta: "Thu, Sep 1 at 2:30pm • Motion",
    serviceName: "Taper fade",
    duration: "45min",
    staffName: "Larry June",
    price: 60,
    status: "Booked",
  },
  {
    title: "Appointment",
    meta: "Thu, Sep 15 at 2:30pm • Motion",
    serviceName: "Taper fade",
    duration: "45min",
    staffName: "Larry June",
    price: 60,
    status: "Booked",
  },
];

function renderUpcomingAppointment(appointment) {
  return renderSessionsNotificationCard({
    title: appointment.title,
    meta: appointment.meta,
    interactive: false,
    footer: renderSecondaryButton({ label: "Checkout" }),
  });
}

function splitClientName(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

function splitClientPhone(phone = "") {
  const match = phone.trim().match(/^(\+\d+)\s*(.*)$/);
  if (!match) return { countryCode: "+61", phone: phone.trim() };
  return { countryCode: match[1], phone: match[2] };
}

function renderClientEdit(client) {
  const { firstName, lastName } = splitClientName(client.name);
  const { countryCode, phone } = splitClientPhone(client.phone || "");
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-edit__back",
  }).replace("<button ", '<button data-sessions-edit-client-cancel ');
  const close = renderGhostButton({
    icon: "close",
    ariaLabel: "Close client profile",
    className: "sessions-client-profile__close",
  }).replace("<button ", '<button data-sessions-client-profile-close ');
  const cancel = renderSessionsButton({
    variant: "secondary",
    label: "Cancel",
  }).replace("<button ", '<button data-sessions-edit-client-cancel ');
  const save = renderSessionsButton({
    variant: "primary",
    label: "Save",
    type: "submit",
  }).replace("<button ", '<button form="sessions-edit-client-form" ');

  const clientKey = escapeHtml(String(client.id || client.name || ""));
  return `<div class="sessions-client-edit" data-sessions-edit-client data-sessions-edit-client-key="${clientKey}"><div class="sessions-notifications sessions-surface-step"><div class="sessions-client-edit__nav">${back}${close}</div>${renderSessionsAvatarEdit({
    src: client.avatarSrc,
    name: client.name,
    initial: client.avatarInitial,
    size: "large",
  })}${renderSessionsClientForm({
    idPrefix: "edit-client",
    formId: "sessions-edit-client-form",
    formAttribute: "data-sessions-edit-client-form",
    firstName,
    lastName,
    email: client.email,
    phone,
    countryCode,
  })}<div class="sessions-client-edit__actions">${cancel}${save}</div></div></div>`;
}

function renderProfileNav() {
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-profile__back",
  }).replace("<button ", '<button data-sessions-client-profile-close ');
  const close = renderGhostButton({
    icon: "close",
    ariaLabel: "Close client profile",
    className: "sessions-client-profile__close",
  }).replace("<button ", '<button data-sessions-client-profile-close ');

  return `<div class="sessions-client-profile__nav">${back}${close}</div>`;
}

export function renderSessionsClientProfile({ client, appointments = UPCOMING } = {}) {
  const cards = appointments.map((appointment) => renderUpcomingAppointment(appointment)).join("");

  return `<div class="sessions-client-profile"><div class="sessions-client-profile__header">${renderProfileNav()}</div>${renderSessionsClientCard({
    name: client.name,
    email: client.email,
    avatarSrc: client.avatarSrc,
    avatarInitial: client.avatarInitial,
  })}<div class="sessions-client-profile__list">${cards}</div></div>`;
}

export function renderSessionsClientProfileDrawer() {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close client profile",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-sessions-client-profile-close ');

  return `<div class="sessions-surface-scrim" data-sessions-client-profile-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-sessions-client-profile role="dialog" aria-label="Client profile" hidden>${close}${renderSessionsSurface({ children: `<div data-sessions-client-profile-body></div>` })}</div>`;
}

function setClientProfileOpen(root, open) {
  const surface = root.querySelector("[data-sessions-client-profile]");
  const scrim = root.querySelector("[data-sessions-client-profile-scrim]");
  return setSessionsSurfaceDrawerOpen({ drawer: surface, scrim, open, hideScrimOnMobile: true });
}

function finishClientSheetClose(menu) {
  if (!menu.classList.contains("is-closing")) return;
  menu.classList.remove("is-closing");
  menu.hidden = true;
}

export function setClientActionsOpen(actions, open) {
  const trigger = actions.querySelector(".sessions-button");
  const menu = actions.querySelector(".sessions-client-card__menu");
  const mobile = window.matchMedia("(max-width: 768px)").matches;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!open && menu?.classList.contains("is-closing")) return;
  if (!open && mobile && !reduce && menu && !menu.hidden) {
    const panel = menu.querySelector(".sessions-menu-panel");
    menu.classList.add("is-closing");
    actions.classList.remove("is-open");
    trigger?.setAttribute("aria-expanded", "false");
    panel?.addEventListener(
      "animationend",
      (event) => {
        if (event.target === panel) finishClientSheetClose(menu);
      },
      { once: true },
    );
    window.setTimeout(() => finishClientSheetClose(menu), 400);
    return;
  }
  if (open) menu?.classList.remove("is-closing");
  actions.classList.toggle("is-open", open);
  trigger?.setAttribute("aria-expanded", String(open));
  if (menu) menu.hidden = !open;
}

export function closeClientActions(root) {
  root.querySelectorAll("[data-sessions-client-actions].is-open").forEach((actions) => {
    setClientActionsOpen(actions, false);
  });
}

export function setupSessionsClientProfiles(root, { clients = [], saveClient } = {}) {
  setupSessionsAvatarEdits(root);
  const findClient = (name) => clients.find((client) => client.name === name);
  let currentClient = null;
  let profileStepAnimating = false;

  const mountProfileBody = (html) => {
    const body = root.querySelector("[data-sessions-client-profile-body]");
    if (!body) return;
    body.classList.remove("is-fading");
    body.innerHTML = `<div class="sessions-surface-steps"><div class="sessions-surface-step-panel is-step-active">${html}</div></div>`;
  };

  const swapProfileView = async (html, direction = "forward") => {
    const body = root.querySelector("[data-sessions-client-profile-body]");
    if (!body) return;

    const steps = body.querySelector(".sessions-surface-steps");
    const from = steps?.querySelector(".sessions-surface-step-panel.is-step-active");

    if (!steps || !from || prefersReducedSurfaceMotion() || profileStepAnimating) {
      mountProfileBody(html);
      return;
    }

    const to = document.createElement("div");
    to.className = "sessions-surface-step-panel";
    to.innerHTML = html;
    steps.appendChild(to);

    profileStepAnimating = true;
    await runSurfaceStepTransition(steps, from, to, direction);
    from.remove();
    profileStepAnimating = false;
  };

  const showProfile = () => {
    if (!currentClient) return;
    swapProfileView(renderSessionsClientProfile({ client: currentClient }), "back");
  };

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-sessions-edit-client-cancel]")) {
      event.preventDefault();
      showProfile();
      return;
    }

    if (event.target.closest("[data-sessions-client-profile-close], [data-sessions-client-profile-scrim]")) {
      closeClientActions(root);
      setClientProfileOpen(root, false);
      return;
    }

    if (event.target.closest(".sessions-team-sheet__close, .sessions-client-card__menu .sessions-team-sheet__scrim")) {
      event.preventDefault();
      closeClientActions(root);
      return;
    }

    const trigger = event.target.closest("[data-sessions-client-actions] > .sessions-button");
    if (trigger) {
      event.preventDefault();
      const actions = trigger.closest("[data-sessions-client-actions]");
      const open = actions.classList.contains("is-open");
      closeClientActions(root);
      setClientActionsOpen(actions, !open);
      return;
    }

    const action = event.target.closest("[data-sessions-client-action]");
    if (action) {
      event.preventDefault();
      closeClientActions(root);
      if (action.dataset.sessionsClientAction === "edit") {
        const body = root.querySelector("[data-sessions-client-profile-body]");
        if (currentClient && body) swapProfileView(renderClientEdit(currentClient), "forward");
      }
      return;
    }

    if (!event.target.closest(".sessions-client-card__menu")) closeClientActions(root);

    const row = event.target.closest("[data-sessions-client-row]");
    if (!row || event.target.closest(".sessions-checkbox")) return;
    const client = findClient(row.dataset.sessionsClientName);
    const body = root.querySelector("[data-sessions-client-profile-body]");
    if (!client || !body) return;
    currentClient = client;
    mountProfileBody(renderSessionsClientProfile({ client }));
    setClientProfileOpen(root, true);
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (root.querySelector("[data-sessions-client-actions].is-open")) {
      closeClientActions(root);
      return;
    }
    if (root.querySelector("[data-sessions-edit-client]")) {
      showProfile();
      return;
    }
    setClientProfileOpen(root, false);
  });

  root.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-sessions-edit-client-form]");
    if (!form) return;
    event.preventDefault();
    if (!saveClient || !currentClient || form.dataset.saving) return;
    form.dataset.saving = "true";
    form.querySelector("[data-client-error]")?.remove();
    try {
      const saved = await saveClient(currentClient, form);
      if (saved) currentClient = saved;
      showProfile();
    } catch (error) {
      const note = document.createElement("p");
      note.dataset.clientError = "";
      note.setAttribute("role", "alert");
      note.textContent = error.message || "Couldn’t save the client.";
      form.prepend(note);
    } finally {
      delete form.dataset.saving;
    }
  });
}
