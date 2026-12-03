import { renderSessionsAvatar } from "../avatar/avatar.js";
import { sessionsAsset } from "../../assetBase.js";
import { escapeHtml } from "../../utils.js";

const PLUS_ICON = "IconPlus.svg";
const WALK_IN_ICON = "IconWalkIn.svg";

function renderRowIcon(iconPath) {
  return `<span class="sessions-client-row__icon" aria-hidden="true"><span class="sessions-client-row__icon-mark" style="--sessions-client-row-icon: url('${iconPath}')"></span></span>`;
}

function renderAddIcon() {
  return renderRowIcon(sessionsAsset(PLUS_ICON));
}

function renderWalkInIcon() {
  return renderRowIcon(sessionsAsset(WALK_IN_ICON));
}

function renderClientRowContent({
  variant,
  name,
  email,
  label,
  avatarSrc,
  avatarInitial,
}) {
  if (variant === "add" || variant === "walk-in") {
    const icon = variant === "add" ? renderAddIcon() : renderWalkInIcon();
    return `${icon}<span class="sessions-client-row__label">${escapeHtml(label)}</span>`;
  }

  return `${renderSessionsAvatar({
    src: avatarSrc,
    name,
    initial: avatarInitial,
    size: "small",
  })}<div class="sessions-client-row__details"><h3 class="sessions-client-row__name">${escapeHtml(name)}</h3><p class="sessions-client-row__email">${escapeHtml(email)}</p></div>`;
}

export function renderSessionsClientRow({
  variant = "client",
  name = "Harry Maher",
  email = "harrymaherdesign@gmail.com",
  label = "Add new client",
  avatarSrc = "",
  avatarInitial,
  href = "",
  className = "",
} = {}) {
  const classes = [
    "sessions-client-row",
    variant === "add" ? "sessions-client-row--add" : "",
    variant === "walk-in" ? "sessions-client-row--walk-in" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const content = renderClientRowContent({
    variant,
    name,
    email,
    label,
    avatarSrc,
    avatarInitial,
  });

  const body = `<span class="sessions-client-row__surface">${content}</span>`;

  if (href) {
    return `<a class="${classes}" href="${escapeHtml(href)}">${body}</a>`;
  }

  return `<button class="${classes}" type="button">${body}</button>`;
}

export function renderSessionsClientRowList(rows = [], { className = "" } = {}) {
  const classes = ["sessions-client-row-list", className].filter(Boolean).join(" ");

  return `<div class="${classes}">${rows.map((row) => renderSessionsClientRow(row)).join("")}</div>`;
}