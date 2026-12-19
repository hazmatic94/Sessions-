import { escapeHtml } from "../../utils.js";

function formatPrice(type, price) {
  if (type === "free") return "Free";
  const amount = `A$ ${Number(price || 0).toFixed(2)}`;
  return type === "from" ? `From ${amount}` : amount;
}

export function renderSessionsServiceListRow({
  id = "",
  name = "",
  description = "",
  duration = "",
  priceType = "fixed",
  price = "0.00",
} = {}) {
  const detailText = description.trim();
  const detail = detailText ? `<p class="sessions-service-list__detail">${escapeHtml(detailText)}</p>` : "";

  return `<div class="sessions-list__row sessions-service-list__row" data-service-id="${escapeHtml(id)}" data-service-name="${escapeHtml(name)}" data-service-description="${escapeHtml(description.trim())}" data-service-duration="${escapeHtml(duration)}" data-service-price-type="${escapeHtml(priceType)}" data-service-price="${escapeHtml(price)}"><div class="sessions-service-list__service"><p class="sessions-service-list__name">${escapeHtml(name)}</p>${detail}</div><span class="sessions-service-list__value">${escapeHtml(duration)}</span><span class="sessions-service-list__value">${escapeHtml(formatPrice(priceType, price))}</span></div>`;
}

export function renderSessionsServiceList({ rows = [] } = {}) {
  const header = `<div class="sessions-list__row sessions-list__head sessions-service-list__row sessions-service-list__head"><span>Service</span><span>Duration</span><span>Price</span></div>`;
  const body = rows.map((row) => renderSessionsServiceListRow(row)).join("");

  return `<div class="sessions-service-list sessions-list">${header}${body}</div>`;
}

export function setupSessionsServiceLists() {}
