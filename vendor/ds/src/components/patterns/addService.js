import { renderGhostButton, renderSessionsButton } from "../button/button.js";
import { renderSessionsInput } from "../input/input.js";
import { renderSessionsPageHeader } from "./pageHeader.js";
import { renderSessionsSurface } from "./surface.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";

export function renderSessionsAddServiceSurfaceContent({
  idPrefix = "add-service",
  formId = "sessions-add-service-form",
  formAttribute = "data-sessions-add-service-form",
  closeAttribute = "data-sessions-add-service-close",
  showNav = false,
  navClassName = "sessions-client-edit__nav",
  backClassName = "sessions-client-edit__back",
  dismissAttribute = closeAttribute,
  saveType = "button",
} = {}) {
  const cancel = renderSessionsButton({
    variant: "secondary",
    label: "Cancel",
  }).replace("<button ", `<button type="button" ${closeAttribute} `);
  const save = renderSessionsButton({
    variant: "primary",
    label: "Save",
    type: saveType,
    disabled: true,
  }).replace("<button ", saveType === "submit" ? `<button form="${formId}" ` : "<button data-sessions-add-service-continue ");
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: backClassName,
  }).replace("<button ", `<button type="button" ${closeAttribute} `);
  const dismiss = renderGhostButton({
    icon: "close",
    ariaLabel: "Close",
    className: "sessions-client-profile__close",
  }).replace("<button ", `<button type="button" ${dismissAttribute} `);
  const nav = showNav ? `<div class="${navClassName}">${back}${dismiss}</div>` : "";
  const column = showNav ? "sessions-notifications sessions-surface-step" : "sessions-notifications";

  return `<div class="${column}" data-sessions-add-service-body>${nav}<div class="sessions-notifications__heading">${renderSessionsPageHeader({
    title: "Service details",
    body: "Add your new service details here",
  })}</div>${renderAddServiceForm({ idPrefix, formId, formAttribute, cancel, save })}</div>`;
}

export function renderSessionsAddServiceDrawer() {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close add service",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-sessions-add-service-close ');

  const children = renderSessionsAddServiceSurfaceContent({ showNav: true, navClassName: "sessions-add-client__nav" });
  return `<div class="sessions-surface-scrim" data-sessions-add-service-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-sessions-add-service role="dialog" aria-label="Service details" hidden>${close}${renderSessionsSurface({ children })}</div>`;
}

function renderAddServiceForm({ idPrefix, formId, formAttribute, cancel, save }) {
  const name = countedField(
    renderSessionsInput({
      label: "Service name",
      placeholder: "Add a service name",
      name: "serviceName",
      id: `${idPrefix}-name`,
      fullWidth: true,
    }),
    255,
  );
  const description = countedField(
    renderSessionsInput({
      label: "Description (Optional)",
      placeholder: "Add a short description",
      name: "description",
      id: `${idPrefix}-description`,
      multiline: true,
      fullWidth: true,
    }),
    1000,
  );

  return `<form class="sessions-add-client__form" id="${formId}" ${formAttribute}>${name}${description}${renderPricingFields(idPrefix)}<div class="sessions-add-client__actions">${renderServiceDelete()}${cancel}${save}</div></form>`;
}

function renderServiceDelete() {
  return renderSessionsButton({
    variant: "secondary",
    icon: "trash",
    ariaLabel: "Delete service",
    className: "sessions-add-service__delete",
  }).replace("<button ", '<button type="button" data-sessions-add-service-delete hidden ');
}

function countedField(markup, max) {
  const field = markup
    .replace("<input ", `<input maxlength="${max}" `)
    .replace("<textarea ", `<textarea maxlength="${max}" `);
  return `<div class="sessions-add-service__counted">${field}<span class="sessions-add-service__count" data-sessions-add-service-count>0/${max}</span></div>`;
}

function renderPricingFields(idPrefix) {
  return `<div class="sessions-add-service__pricing">${renderSelect({
    label: "Price type",
    name: "priceType",
    id: `${idPrefix}-price-type`,
    value: "fixed",
    options: [
      ["fixed", "Fixed"],
      ["free", "Free"],
      ["from", "From"],
    ],
  })}${renderPriceField(idPrefix)}</div>${renderSelect({
    label: "Duration",
    name: "duration",
    id: `${idPrefix}-duration`,
    value: "60",
    options: [
      ["15", "15 min"],
      ["30", "30 min"],
      ["45", "45 min"],
      ["60", "1 hr"],
      ["90", "1 hr 30 min"],
      ["120", "2 hr"],
    ],
  })}`;
}

function renderSelect({ label, name, id, value, options }) {
  const items = options
    .map(([optionValue, optionLabel]) => {
      const selected = optionValue === value ? " selected" : "";
      return `<option value="${optionValue}"${selected}>${optionLabel}</option>`;
    })
    .join("");
  return `<label class="sessions-input sessions-add-service__select"><span class="sessions-input__label">${label}</span><span class="sessions-input__control"><select class="sessions-input__field" name="${name}" id="${id}">${items}</select></span></label>`;
}

function renderPriceField(idPrefix) {
  return `<label class="sessions-input sessions-add-service__price"><span class="sessions-input__label">Price</span><span class="sessions-input__control"><span class="sessions-add-service__prefix">A$</span><input class="sessions-input__field" name="price" id="${idPrefix}-price" inputmode="decimal" value="0.00" data-sessions-add-service-price /><span class="sessions-add-service__stepper"><button type="button" data-sessions-add-service-price-step="1" aria-label="Increase price"><img src="/assets/IconChevronUp.svg" alt="" /></button><button type="button" data-sessions-add-service-price-step="-1" aria-label="Decrease price"><img src="/assets/IconChevronDown.svg" alt="" /></button></span></span></label>`;
}

function setAddServiceOpen(root, open) {
  const surface = root.querySelector("[data-sessions-add-service]");
  const scrim = root.querySelector("[data-sessions-add-service-scrim]");
  return setSessionsSurfaceDrawerOpen({ drawer: surface, scrim, open, hideScrimOnMobile: true }).then(() => {
    if (!open) return;
    syncAddServiceContinue(root);
    requestAnimationFrame(() => syncAddServiceScroll(root));
  });
}

function syncAddServiceScroll(root) {
  const drawer = root.querySelector("[data-sessions-add-service]");
  const body = root.querySelector("[data-sessions-add-service-body]");
  if (!drawer || !body) return;
  const overflow = body.scrollHeight - body.clientHeight > 1;
  const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 1;
  drawer.classList.toggle("is-scrollable", overflow && !atEnd);
}

function syncAddServiceContinue(root) {
  const button = root.querySelector("[data-sessions-add-service-continue]");
  const name = root.querySelector("#add-service-name");
  if (button) button.disabled = !name?.value.trim();
}

export function setupSessionsAddService(root) {
  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-sessions-add-service-open]")) {
      setAddServiceOpen(root, true);
      return;
    }

    const drawer = root.querySelector("[data-sessions-add-service]");
    if (!drawer || drawer.hidden) return;

    const step = Number(event.target.closest("[data-sessions-add-service-price-step]")?.dataset.sessionsAddServicePriceStep);
    if (step) {
      const field = root.querySelector("[data-sessions-add-service-price]");
      if (!field) return;
      const next = Math.max(0, (Number(field.value) || 0) + step);
      field.value = next.toFixed(2);
      return;
    }

    if (event.target.closest("[data-sessions-add-service-close], [data-sessions-add-service-scrim]")) {
      setAddServiceOpen(root, false);
    }
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const drawer = root.querySelector("[data-sessions-add-service]");
    if (drawer && !drawer.hidden) setAddServiceOpen(root, false);
  });

  root.addEventListener("input", (event) => {
    const field = event.target.closest("[data-sessions-add-service] .sessions-input__field");
    if (!field) return;
    if (field.maxLength >= 0) {
      const count = field.closest(".sessions-add-service__counted")?.querySelector("[data-sessions-add-service-count]");
      if (count) count.textContent = `${field.value.length}/${field.maxLength}`;
    }
    if (field.name === "serviceName") syncAddServiceContinue(root);
  });

  root.addEventListener("scroll", (event) => {
    if (event.target.closest?.("[data-sessions-add-service-body]")) syncAddServiceScroll(root);
  }, true);

  window.addEventListener("resize", () => syncAddServiceScroll(root));

  root.addEventListener("submit", (event) => {
    if (event.target.closest("[data-sessions-add-service-form]")) event.preventDefault();
  });
}
