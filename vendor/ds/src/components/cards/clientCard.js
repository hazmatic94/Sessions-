import { renderSessionsAvatar } from "../avatar/avatar.js";
import { renderPrimaryButton, renderSecondaryButton, renderSessionsCloseButton } from "../button/button.js";
import { renderSessionsMenuItem } from "../menu/item.js";
import { renderSessionsMenuPanel } from "../menu/panel.js";
import { sessionsAsset } from "../../assetBase.js";
import { escapeHtml } from "../../utils.js";

const PLUS_ICON = "IconPlus.svg";

function renderAddIcon() {
  const plusIcon = sessionsAsset(PLUS_ICON);

  return `<span class="sessions-client-card__icon" aria-hidden="true"><span class="sessions-client-card__icon-mark" style="--sessions-client-card-icon: url('${plusIcon}')"></span></span>`;
}

const CLIENT_ACTIONS = [
  { value: "edit", label: "Edit client details" },
  { value: "delete", label: "Delete client", danger: true },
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

function renderClientSheet({ name, avatarSrc, avatarInitial }) {
  const avatar = renderSessionsAvatar({
    src: avatarSrc,
    name,
    initial: avatarInitial || name,
    size: "medium",
  });
  return `<div class="sessions-team-sheet">${renderSessionsCloseButton({ className: "sessions-team-sheet__close" })}${avatar}<p class="sessions-team-sheet__name">${escapeHtml(name)}</p><p class="sessions-team-sheet__date">${escapeHtml(sheetDate())}</p></div>`;
}

function renderClientActions({ name, avatarSrc, avatarInitial, actionsLabel }) {
  const items = CLIENT_ACTIONS.map((item) =>
    renderSessionsMenuItem({
      icon: "",
      label: item.label,
      className: item.danger
        ? "sessions-client-card__option sessions-client-card__option--danger"
        : "sessions-client-card__option",
      attributes: {
        role: "menuitem",
        "data-sessions-client-action": item.value,
      },
    }),
  ).join("");
  const button = renderSecondaryButton({
    label: actionsLabel,
    icon: "chevron-down",
    iconPosition: "end",
    className: "sessions-client-card__action",
    ariaExpanded: false,
  }).replace("<button ", '<button aria-haspopup="menu" ');
  const sheet = renderClientSheet({ name, avatarSrc, avatarInitial });

  return `<div class="sessions-client-card__menu-wrap" data-sessions-client-actions>${button}<div class="sessions-client-card__menu" role="menu" hidden><button class="sessions-team-sheet__scrim" type="button" aria-label="Close"></button>${renderSessionsMenuPanel({ children: `${sheet}${items}` })}</div></div>`;
}

function renderDefaultClientCard({
  name,
  email,
  avatarSrc,
  avatarInitial,
  actionsLabel,
  editProfileLabel,
  showActions = true,
  className,
}) {
  const classes = ["sessions-client-card", className].filter(Boolean).join(" ");
  const actions = showActions
    ? renderClientActions({ name, avatarSrc, avatarInitial, actionsLabel })
    : "";
  const edit = editProfileLabel
    ? renderPrimaryButton({
        label: editProfileLabel,
        className: "sessions-client-card__edit",
      })
    : "";

  return `<article class="${classes}">
    <div class="sessions-client-card__profile">
      ${renderSessionsAvatar({
        src: avatarSrc,
        name,
        initial: avatarInitial,
        size: "medium",
      })}
      <div class="sessions-client-card__details">
        <h3 class="sessions-client-card__name">${escapeHtml(name)}</h3>
        <p class="sessions-client-card__email">${escapeHtml(email)}</p>
      </div>
    </div>
    <div class="sessions-client-card__actions">
      ${actions}
      ${edit}
    </div>
  </article>`;
}

function renderAddClientCard({
  title,
  hint,
  href,
  className,
}) {
  const classes = ["sessions-client-card", "sessions-client-card--add", className]
    .filter(Boolean)
    .join(" ");
  const content = `<div class="sessions-client-card__profile">
    ${renderAddIcon()}
    <div class="sessions-client-card__details">
      <h3 class="sessions-client-card__name">${escapeHtml(title)}</h3>
      <p class="sessions-client-card__email">${escapeHtml(hint)}</p>
    </div>
  </div>`;

  if (href) {
    return `<a class="${classes}" href="${escapeHtml(href)}">${content}</a>`;
  }

  return `<button class="${classes}" type="button">${content}</button>`;
}

export function renderSessionsClientCard({
  variant = "default",
  name = "Luca Harris",
  email = "lucaharris@email.com",
  title = "Add client",
  hint = "Leave empty for walk-ins",
  avatarSrc = "",
  avatarInitial,
  actionsLabel = "Actions",
  editProfileLabel = "Book now",
  showActions = true,
  href = "",
  className = "",
} = {}) {
  if (variant === "add") {
    return renderAddClientCard({ title, hint, href, className });
  }

  return renderDefaultClientCard({
    name,
    email,
    avatarSrc,
    avatarInitial,
    actionsLabel,
    editProfileLabel,
    showActions,
    className,
  });
}
