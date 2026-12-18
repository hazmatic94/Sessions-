import { escapeHtml } from "../../utils.js";

function resolveServiceFields({
  service,
  id,
  name,
  title,
  duration,
  price,
  currency,
  priceLabel,
} = {}) {
  const source = service && typeof service === "object" ? service : {};

  return {
    id: id ?? source.id ?? "",
    name: name ?? title ?? source.name ?? source.title ?? "Service",
    duration: formatDuration(duration ?? source.duration),
    priceLabel: formatPrice({
      price: price ?? source.price,
      currency: currency ?? source.currency ?? "A$",
      priceLabel: priceLabel ?? source.priceLabel,
    }),
  };
}

function formatDuration(duration) {
  if (duration == null || duration === "") return "";
  if (typeof duration === "number") return `${duration}min`;

  const text = String(duration).trim();
  if (/^\d+$/.test(text)) return `${text}min`;
  return text;
}

function formatPrice({ price, currency, priceLabel }) {
  if (priceLabel) return priceLabel;
  if (price == null || price === "") return "";
  return `${currency} ${price}`;
}

export function renderSessionsSelector({
  service,
  id,
  name,
  title,
  duration,
  price,
  currency,
  priceLabel,
  selected = false,
  hover = false,
  interactive = true,
  actionHtml = "",
  className = "",
} = {}) {
  const resolved = resolveServiceFields({
    service,
    id,
    name,
    title,
    duration,
    price,
    currency,
    priceLabel,
  });
  const classes = [
    "sessions-selector",
    selected ? "is-selected" : "",
    hover ? "sessions-selector--hover" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const attrs = [
    `class="${classes}"`,
    interactive ? "data-sessions-selector" : "",
    resolved.id ? `data-service-id="${escapeHtml(String(resolved.id))}"` : "",
    interactive ? 'tabindex="0"' : "",
    interactive ? `aria-pressed="${selected ? "true" : "false"}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const durationHtml = resolved.duration
    ? `<p class="sessions-selector__duration"><img class="sessions-selector__duration-icon" src="/assets/IconTime.svg" width="16" height="16" alt="" aria-hidden="true" /><span>${escapeHtml(resolved.duration)}</span></p>`
    : "";
  const action = interactive
    ? '<img class="sessions-selector__chevron" src="/assets/IconCehvronRight.svg" width="20" height="20" alt="" aria-hidden="true" />'
    : actionHtml;
  const trailing = `<div class="sessions-selector__trailing"><span class="sessions-selector__price">${escapeHtml(resolved.priceLabel)}</span>${action}</div>`;

  return `<div ${attrs}><h3 class="sessions-selector__title">${escapeHtml(resolved.name)}</h3>${durationHtml}${trailing}</div>`;
}

export function renderSessionsSelectorList(selectors = [], { className = "" } = {}) {
  const classes = ["sessions-selector-list", className].filter(Boolean).join(" ");

  return `<div class="${classes}">${selectors.map((selector) => renderSessionsSelector(selector)).join("")}</div>`;
}
