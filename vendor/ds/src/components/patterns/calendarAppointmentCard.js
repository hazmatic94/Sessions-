import { renderSessionsAvatar } from "../avatar/avatar.js";
import { sessionsAsset } from "../../assetBase.js";
import { escapeHtml } from "../../utils.js";

const WALK_IN_ICON = "IconWalkIn.svg";

function renderWalkInAvatar() {
  const icon = sessionsAsset(WALK_IN_ICON);
  return `<span class="sessions-calendar-appointment-card__walk-in" aria-hidden="true"><span class="sessions-calendar-appointment-card__walk-in-mark" style="--sessions-calendar-appointment-card-walk-in: url('${icon}')"></span></span>`;
}

function renderClientMark({ walkIn, customerName, avatarSrc, avatarInitial }) {
  if (walkIn) return renderWalkInAvatar();
  return renderSessionsAvatar({
    src: avatarSrc,
    name: customerName,
    initial: avatarInitial || customerName,
    size: "small",
  });
}

export function renderSessionsCalendarAppointmentCard({
  when = "",
  status = "Booked",
  customerName = "",
  walkIn = false,
  avatarSrc = "",
  avatarInitial,
  serviceName = "",
  priceLabel = "",
  staffName = "",
  durationLabel = "",
  className = "",
} = {}) {
  const classes = ["sessions-calendar-appointment-card", className].filter(Boolean).join(" ");
  const client = renderClientMark({ walkIn, customerName, avatarSrc, avatarInitial });
  const price = priceLabel
    ? `<span class="sessions-calendar-appointment-card__price">${escapeHtml(priceLabel)}</span>`
    : "";
  const meta =
    staffName || durationLabel
      ? `<p class="sessions-calendar-appointment-card__meta">${escapeHtml([staffName, durationLabel].filter(Boolean).join(" • "))}</p>`
      : "";

  return `<aside class="${classes}" data-sessions-calendar-appointment-card hidden><header class="sessions-calendar-appointment-card__header"><span class="sessions-calendar-appointment-card__when">${escapeHtml(when)}</span><span class="sessions-calendar-appointment-card__status">${escapeHtml(status)}</span></header><div class="sessions-calendar-appointment-card__body"><div class="sessions-calendar-appointment-card__client">${client}<span class="sessions-calendar-appointment-card__customer">${escapeHtml(customerName)}</span></div><div class="sessions-calendar-appointment-card__service-block"><div class="sessions-calendar-appointment-card__service-row"><span class="sessions-calendar-appointment-card__service">${escapeHtml(serviceName)}</span>${price}</div>${meta}</div></div></aside>`;
}
