// Run in the browser console at /calendar?step=service with the demo catalog.
if (typeof document !== "undefined") (async () => {
  const frame = () => new Promise(requestAnimationFrame);
  const panel = document.querySelector("[data-calendar-booking-service-panel].is-step-active");
  const service = panel?.querySelector("[data-calendar-service-pick]");
  if (!service) throw new Error("Open /calendar?step=service with the demo catalog");
  const catalogSize = panel.querySelectorAll("[data-calendar-service-pick]").length;
  const scroll = panel.querySelector(".calendar-booking-step__scroll");
  const button = panel.querySelector("[data-calendar-service-continue]");
  await document.fonts.ready;
  scroll.scrollTop = 0;
  if (button.offsetWidth) throw new Error("Add service should be hidden before selection");
  service.click();
  await frame();
  const initialBottom = button.getBoundingClientRect().bottom;
  scroll.scrollTop = scroll.scrollHeight;
  await frame();
  const gap = panel.getBoundingClientRect().bottom - initialBottom;
  const mobile = matchMedia("(max-width: 768px)").matches;
  const expectedGap = mobile ? 16 : 32;
  if (!button.offsetWidth || Math.abs(gap - expectedGap) > 1 ||
      Math.abs(button.getBoundingClientRect().bottom - initialBottom) > 1) {
    throw new Error(`Add service must stay pinned with its bottom inset (${gap}px)`);
  }
  const toggle = document.querySelector(mobile ? "[data-mobile-menu-toggle]" : '.top-nav [aria-label="Search"]');
  toggle.click();
  await frame();
  const item = document.querySelector(mobile ? '.mobile-menu-panel a[href="/team"]' : ".top-nav__search input");
  const rect = item.getBoundingClientRect();
  if (!item.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))) {
    throw new Error("Navigation is behind the booking drawer");
  }
  item.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  if (toggle.getAttribute("aria-expanded") !== "false" || panel.hidden || !service.classList.contains("is-selected")) {
    throw new Error("Escape must close only the navigation panel");
  }
  const board = document.querySelector(".calendar-board");
  const date = document.querySelector("[data-sessions-navigator]").dataset.sessionsNavigatorValue;
  const day = document.querySelector(`[data-calendar-span="${date}"]`);
  board.scrollTop = board.scrollHeight;
  await frame();
  await frame();
  if (!day.nextElementSibling?.hasAttribute("data-calendar-span")) throw new Error("Missing next day");
  board.scrollTop = 0;
  await frame();
  await frame();
  if (!day.previousElementSibling?.hasAttribute("data-calendar-span")) throw new Error("Missing previous day");

  button.click();
  const summary = document.querySelector("[data-calendar-booking-summary-panel]");
  const deadline = performance.now() + 2000;
  do {
    await frame();
  } while (!panel.hidden && performance.now() < deadline);
  const row = summary.querySelector(".calendar-booking-summary__service-row");
  const remove = row?.querySelector("[data-calendar-summary-service-remove]");
  const card = row?.getBoundingClientRect();
  const target = remove?.getBoundingClientRect();
  const price = row?.querySelector(".sessions-selector__price").getBoundingClientRect();
  if (!target || target.width < 44 || target.height < 44 ||
      target.top >= card.top || target.right <= card.right || target.bottom > price.top ||
      target.top + target.height / 2 <= card.top || target.right - target.width / 2 >= card.right ||
      Math.abs(price.top + price.height / 2 - card.top - card.height / 2) > 1) {
    throw new Error("Remove must overlap the top-right corner and clear the centered price");
  }
  remove.click();
  if (button.offsetWidth || panel.querySelector("[data-calendar-service-pick].is-selected") || panel.querySelectorAll("[data-calendar-service-pick]").length !== catalogSize) {
    throw new Error("Removing the only service should clear the selection, not the catalog");
  }
  return `Calendar scroll and service removal passed; Add service bottom inset: ${Math.round(gap)}px`;
})();
