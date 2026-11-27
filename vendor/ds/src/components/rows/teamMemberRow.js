import { renderSessionsAvatar } from "../avatar/avatar.js";
import { renderSecondaryButton, renderSessionsCloseButton } from "../button/button.js";
import { renderSessionsMenuItem } from "../menu/item.js";
import { renderSessionsMenuPanel } from "../menu/panel.js";
import { escapeHtml } from "../../utils.js";

const TEAM_ACTIONS = [
  { value: "edit", label: "Edit" },
  { value: "calendar", label: "View calendar" },
  { value: "shifts", label: "View scheduled shifts" },
  { value: "time-off", label: "Add time off" },
];

function sheetDate(date = new Date()) {
  const day = date.getDate();
  const teen = day % 100;
  const suffix =
    teen >= 11 && teen <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th";
  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${weekday} ${month} ${day}${suffix}`;
}

function renderTeamSheet({ name, avatarSrc, avatarInitial }) {
  const avatar = renderSessionsAvatar({
    src: avatarSrc,
    name,
    initial: avatarInitial || name,
    size: "medium",
  });
  return `<div class="sessions-team-sheet">${renderSessionsCloseButton({ className: "sessions-team-sheet__close" })}${avatar}<p class="sessions-team-sheet__name">${escapeHtml(name)}</p><p class="sessions-team-sheet__date">${escapeHtml(sheetDate())}</p></div>`;
}

function renderTeamActions(member) {
  const items = TEAM_ACTIONS.map((item) =>
    renderSessionsMenuItem({
      icon: "",
      label: item.label,
      className: "sessions-team-list__option",
      attributes: {
        role: "menuitem",
        "data-sessions-team-action": item.value,
      },
    }),
  ).join("");
  const button = renderSecondaryButton({
    label: "Actions",
    icon: "chevron-down",
    iconPosition: "end",
    ariaLabel: `Actions for ${member.name}`,
  });
  const sheet = renderTeamSheet(member);

  return `<div class="sessions-team-list__actions" data-sessions-team-actions>${button}<div class="sessions-team-list__menu" role="menu" hidden><button class="sessions-team-sheet__scrim" type="button" aria-label="Close"></button>${renderSessionsMenuPanel({ children: `${sheet}${items}` })}</div></div>`;
}

function renderContact({ email, phone }) {
  if (!email && !phone) return `<div class="sessions-team-list__contact"></div>`;

  const emailMarkup = email
    ? `<p class="sessions-team-list__email">${escapeHtml(email)}</p>`
    : "";
  const phoneMarkup = phone
    ? `<p class="sessions-team-list__phone">${escapeHtml(phone)}</p>`
    : "";

  return `<div class="sessions-team-list__contact">${emailMarkup}${phoneMarkup}</div>`;
}

export function renderSessionsTeamMemberRow({
  name = "",
  email = "",
  phone = "",
  role = "",
  avatarSrc = "",
  avatarInitial,
} = {}) {
  const avatar = renderSessionsAvatar({
    src: avatarSrc,
    name,
    initial: avatarInitial || name,
    size: "small",
  });
  return `<div class="sessions-list__row sessions-team-list__row"><div class="sessions-list__person sessions-team-list__member">${avatar}<p class="sessions-team-list__name">${escapeHtml(name)}</p></div>${renderContact({ email, phone })}<span class="sessions-team-list__role">${escapeHtml(role)}</span>${renderTeamActions({ name, avatarSrc, avatarInitial })}</div>`;
}

function finishTeamSheetClose(menu) {
  if (!menu.classList.contains("is-closing")) return;
  menu.classList.remove("is-closing");
  menu.hidden = true;
  if (!document.querySelector("[data-sessions-team-actions].is-open")) {
    document.body.classList.remove("is-team-sheet-open");
  }
}

function setTeamActionsOpen(actions, open) {
  const trigger = actions.querySelector(".sessions-button");
  const menu = actions.querySelector(".sessions-team-list__menu");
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
        if (event.target === panel) finishTeamSheetClose(menu);
      },
      { once: true },
    );
    window.setTimeout(() => finishTeamSheetClose(menu), 400);
    return;
  }
  if (open) menu?.classList.remove("is-closing");
  actions.classList.toggle("is-open", open);
  trigger?.setAttribute("aria-expanded", String(open));
  if (menu) menu.hidden = !open;
  document.body.classList.toggle("is-team-sheet-open", open && mobile);
}

function closeTeamActions(root, except) {
  root.querySelectorAll("[data-sessions-team-actions].is-open").forEach((actions) => {
    if (actions !== except) setTeamActionsOpen(actions, false);
  });
}

export function setupSessionsTeamLists(root = document) {
  if (root.dataset.sessionsTeamListsBound === "true") return;
  root.dataset.sessionsTeamListsBound = "true";

  root.querySelectorAll("[data-sessions-team-actions] > .sessions-button").forEach((trigger) => {
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false");
  });

  root.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-sessions-team-actions] > .sessions-button");
    if (trigger) {
      event.preventDefault();
      const actions = trigger.closest("[data-sessions-team-actions]");
      const open = actions.classList.contains("is-open");
      closeTeamActions(root);
      setTeamActionsOpen(actions, !open);
      return;
    }

    if (event.target.closest(".sessions-team-sheet__close, .sessions-team-sheet__scrim")) {
      event.preventDefault();
      closeTeamActions(root);
      return;
    }

    const option = event.target.closest("[data-sessions-team-action]");
    if (option) {
      event.preventDefault();
      closeTeamActions(root);
      return;
    }

    if (event.target.closest(".sessions-team-list__menu")) return;
    closeTeamActions(root);
  });

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeTeamActions(root);
  });

  window.matchMedia("(max-width: 768px)").addEventListener("change", (event) => {
    if (event.matches) return;
    closeTeamActions(root);
  });
}

export function renderSessionsTeamList({ rows = [] } = {}) {
  const header = `<div class="sessions-list__row sessions-list__head sessions-team-list__row sessions-team-list__head"><span>Name</span><span>Contact</span><span>Permission role</span><span></span></div>`;
  const body = rows.map((row) => renderSessionsTeamMemberRow(row)).join("");

  return `<div class="sessions-team-list sessions-list">${header}${body}</div>`;
}
