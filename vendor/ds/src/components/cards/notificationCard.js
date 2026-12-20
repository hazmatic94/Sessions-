import { renderSessionsChip } from "../chip/chip.js";
import { escapeHtml } from "../../utils.js";

export function formatNotificationAge(createdAt, now = Date.now()) {
  if (createdAt == null || createdAt === "") return "";
  const minutes = Math.floor((now - new Date(createdAt).getTime()) / 60000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / 1440);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function renderNotificationTime(createdAt) {
  const age = formatNotificationAge(createdAt);
  if (!age) return "";
  const date = new Date(createdAt);
  return `<time class="sessions-notification-card__time" datetime="${date.toISOString()}" title="${escapeHtml(date.toLocaleString())}">${age}</time>`;
}

function formatPrice({ price, currency, priceLabel }) {
  if (priceLabel) return priceLabel;
  if (price == null || price === "") return "";
  return `${currency} ${price}`;
}

function formatServiceMeta({ duration, staffName, serviceMeta }) {
  if (serviceMeta) return serviceMeta;

  const parts = [duration, staffName].filter(Boolean);
  return parts.join(" • ");
}

function renderNotificationCardContent({
  title,
  createdAt,
  meta,
  serviceName,
  resolvedServiceMeta,
  resolvedPrice,
  status,
  footer,
}) {
  return `
    ${status ? `<span class="sessions-notification-card__status">${renderSessionsChip({ label: status, className: String(status).toUpperCase() === "BOOKED" ? "sessions-chip--booked" : "" })}</span>` : ""}
    <div class="sessions-notification-card__header">
      <h3 class="sessions-notification-card__title">${escapeHtml(title)}</h3>
      ${renderNotificationTime(createdAt)}
      ${meta ? `<p class="sessions-notification-card__meta">${escapeHtml(meta)}</p>` : ""}
    </div>
    <hr class="sessions-notification-card__divider" aria-hidden="true" />
    <div class="sessions-notification-card__service">
      <div class="sessions-notification-card__service-copy">
        ${serviceName ? `<p class="sessions-notification-card__service-name">${escapeHtml(serviceName)}</p>` : ""}
        ${resolvedServiceMeta ? `<p class="sessions-notification-card__service-meta">${escapeHtml(resolvedServiceMeta)}</p>` : ""}
      </div>
      ${resolvedPrice ? `<p class="sessions-notification-card__price">${escapeHtml(resolvedPrice)}</p>` : ""}
    </div>
    ${footer ? `<div class="sessions-notification-card__footer">${footer}</div>` : ""}
  `;
}

export function renderSessionsNotificationCard({
  title = "Appointment",
  createdAt,
  meta = "",
  serviceName = "",
  serviceMeta = "",
  duration = "",
  staffName = "",
  price,
  currency = "A$",
  priceLabel = "",
  unread = false,
  status = "",
  footer = "",
  href = "",
  id = "",
  interactive = true,
  className = "",
} = {}) {
  const resolvedPrice = formatPrice({ price, currency, priceLabel });
  const resolvedServiceMeta = formatServiceMeta({ duration, staffName, serviceMeta });
  const classes = [
    "sessions-notification-card",
    unread ? "sessions-notification-card--unread" : "sessions-notification-card--read",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const content = renderNotificationCardContent({
    title,
    createdAt,
    meta,
    serviceName,
    resolvedServiceMeta,
    resolvedPrice,
    status,
    footer,
  });
  const attrs = [
    `class="${classes}"`,
    interactive ? "data-sessions-notification" : "",
    interactive ? `data-notification-unread="${unread ? "true" : "false"}"` : "",
    id ? `data-notification-id="${escapeHtml(String(id))}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (interactive && href) {
    return `<a ${attrs} href="${escapeHtml(href)}">${content}</a>`;
  }

  if (interactive) {
    return `<button ${attrs} type="button">${content}</button>`;
  }

  return `<article ${attrs}>${content}</article>`;
}

export function renderSessionsNotificationCardList(
  notifications = [],
  { className = "" } = {},
) {
  const classes = ["sessions-notification-card-list", className].filter(Boolean).join(" ");

  return `<div class="${classes}">${notifications
    .map((notification) => renderSessionsNotificationCard(notification))
    .join("")}</div>`;
}
