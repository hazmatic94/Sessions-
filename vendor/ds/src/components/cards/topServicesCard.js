import { renderSessionsPageHeader } from "../patterns/pageHeader.js";
import { renderSessionsTopServiceRowList } from "../rows/topServiceRow.js";
import { escapeHtml } from "../../utils.js";
import { renderMetricCardScrollRegion } from "./metricCardScrollHint.js";

function renderEmptyState({
  title = "You don't have any services",
  linkHref = "#",
  linkLabel = "service",
}) {
  return `
    <div class="sessions-appointment-activity-card__empty">
      <img class="sessions-appointment-activity-card__empty-icon" src="/assets/IconServices.svg" alt="" />
      <h3 class="sessions-page-header__title sessions-appointment-activity-card__empty-title">${escapeHtml(title)}</h3>
      <p class="sessions-page-header__body sessions-appointment-activity-card__empty-body">
        Add a new <a class="sessions-appointment-activity-card__empty-link" href="${escapeHtml(linkHref)}">${escapeHtml(linkLabel)}</a> to start tracking bookings
      </p>
    </div>
  `;
}

export function renderSessionsTopServicesCard({
  title = "Top Services",
  period = "Last 30 days",
  services = [],
  maxItems = 10,
  emptyTitle = "You don't have any services",
  serviceLinkHref = "#",
  serviceLinkLabel = "service",
  className = "",
} = {}) {
  const isEmpty = !services.length;
  const visibleServices = services.slice(0, maxItems);
  const classes = [
    "sessions-card",
    "sessions-metric-card",
    "sessions-top-services-card",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return `<article class="${classes}">
    <div class="sessions-metric-card__header">
      ${renderSessionsPageHeader({ title, body: period })}
    </div>
    ${
      isEmpty
        ? renderEmptyState({ title: emptyTitle, linkHref: serviceLinkHref, linkLabel: serviceLinkLabel })
        : `<div class="sessions-top-services-card__rows">${renderMetricCardScrollRegion(renderSessionsTopServiceRowList(visibleServices))}</div>`
    }
  </article>`;
}
