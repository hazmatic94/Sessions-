import {
  renderSessionsMenuDivider,
  renderSessionsMenuItem,
  renderSessionsMenuPanel,
} from "../menu/index.js";
import { renderSessionsModal } from "../modal/modal.js";
import { formatHourBookingLabel } from "./hourTime.js";

const SLOT_ACTIONS = [
  { value: "appointment", label: "Add appointment" },
  { value: "blocked", label: "Add blocked time" },
];

function slotMenuPanelMarkup() {
  const items = SLOT_ACTIONS.map((action) =>
    renderSessionsMenuItem({
      icon: "",
      label: action.label,
      className: "sessions-slot-menu__option",
      attributes: {
        "data-sessions-slot-action": action.value,
      },
    }),
  ).join("");

  return renderSessionsMenuPanel({
    children: `<div class="sessions-team-sheet sessions-slot-menu__sheet" data-sessions-slot-menu-context hidden><div data-sessions-slot-menu-avatar></div><p class="sessions-team-sheet__name" data-sessions-slot-menu-name></p><p class="sessions-team-sheet__date" data-sessions-slot-menu-date></p></div><div class="sessions-slot-menu__time-wrap"><span class="sessions-menu-item__label" data-sessions-slot-menu-time></span></div>${renderSessionsMenuDivider()}${items}`,
  });
}

export function renderSessionsSlotMenu() {
  const panel = slotMenuPanelMarkup();
  const modal = renderSessionsModal({
    bodyMarkup: panel,
    primaryLabel: "",
    secondaryLabel: "",
    closeAttributes: { "data-sessions-slot-menu-close": "" },
  })
    .replace('class="sessions-modal"', 'class="sessions-modal sessions-slot-menu__dialog"')
    .replace('role="dialog" aria-modal="true"', 'role="dialog" aria-modal="true" aria-label="Choose time"');

  return `<div data-sessions-slot-menu-root hidden><div class="sessions-slot-menu" data-sessions-slot-menu-popover role="menu" hidden>${panel}</div><div class="calendar-date-sheet calendar-slot-sheet" data-sessions-slot-menu-sheet hidden aria-hidden="true"><button class="calendar-date-sheet__scrim" type="button" data-sessions-slot-menu-dismiss aria-label="Close"></button>${modal}</div></div>`;
}

function clearSelectedSlots(root) {
  root.querySelectorAll(".sessions-hour-column__slot.is-selected").forEach((slot) => {
    slot.classList.remove("is-selected");
  });
}

function resolveSlotBookingDetail(slot) {
  const column = slot.closest("[data-sessions-hour-column]");
  if (!column) return null;
  const hour = column.dataset.hour;
  const minute = slot.dataset.minute;
  return {
    hour,
    minute,
    time: formatHourBookingLabel(hour, minute),
    staffName: column.dataset.calendarStaff ?? "",
    date: slot.closest("[data-calendar-span]")?.dataset.calendarSpan ?? "",
  };
}

function dispatchSlotBooking(root, action, slot, { fromCalendarAdd = false } = {}) {
  const detail = slot ? resolveSlotBookingDetail(slot) : null;
  const navigatorDate =
    root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue ?? "";
  root.dispatchEvent(
    new CustomEvent("sessions:slot-booking", {
      bubbles: true,
      detail: {
        action,
        ...(detail ?? {}),
        ...(fromCalendarAdd
          ? { fromCalendarAdd: true, date: detail?.date ?? navigatorDate }
          : {}),
      },
    }),
  );
}

function isMobileViewport() {
  return window.matchMedia("(max-width: 768px)").matches;
}

function setSlotMenuTimes(root, timeLabel) {
  root.querySelectorAll("[data-sessions-slot-menu-time]").forEach((node) => {
    node.textContent = timeLabel;
  });
}

function setSlotMenuAddMode(root, fromAdd) {
  root.querySelectorAll("[data-sessions-slot-menu-popover], [data-sessions-slot-menu-sheet]").forEach((node) => {
    node.classList.toggle("is-add", fromAdd);
  });
}

function positionSlotPopover(root, popover, anchorEl) {
  if (!popover || !anchorEl) return;
  const stage = root.querySelector(".calendar-stage");
  const anchor = anchorEl.getBoundingClientRect();
  const bounds = stage?.getBoundingClientRect();
  popover.style.position = "fixed";
  popover.style.top = `${anchor.bottom + 8}px`;
  popover.style.left = `${anchor.left + anchor.width / 2}px`;
  popover.style.transform = "translateX(-50%)";
  if (bounds) {
    const panel = popover.querySelector(".sessions-menu-panel");
    const width = panel?.offsetWidth || 280;
    const minLeft = bounds.left + 8 + width / 2;
    const maxLeft = bounds.right - 8 - width / 2;
    const center = anchor.left + anchor.width / 2;
    const clamped = Math.min(Math.max(center, minLeft), maxLeft);
    popover.style.left = `${clamped}px`;
  }
}

export function setupSessionsSlotMenus(root = document) {
  const mount = root.querySelector("[data-sessions-slot-menu-mount]") || root;
  if (!root.querySelector("[data-sessions-slot-menu-root]")) {
    mount.insertAdjacentHTML("beforeend", renderSessionsSlotMenu());
  }

  let closeToken = 0;
  const menuRoot = () => root.querySelector("[data-sessions-slot-menu-root]");
  const popover = () => root.querySelector("[data-sessions-slot-menu-popover]");
  const sheet = () => root.querySelector("[data-sessions-slot-menu-sheet]");

  const finishClose = (token) => {
    if (token !== closeToken) return;
    const pop = popover();
    const mobileSheet = sheet();
    pop?.classList.remove("is-add");
    if (pop) pop.hidden = true;
    if (mobileSheet) {
      mobileSheet.classList.remove("is-closing", "is-add");
      mobileSheet.hidden = true;
      mobileSheet.setAttribute("aria-hidden", "true");
    }
    menuRoot()?.setAttribute("hidden", "");
    root.querySelector("[data-sessions-add-trigger]")?.setAttribute("aria-expanded", "false");
    clearSelectedSlots(root);
  };

  const closeSlotMenu = () => {
    const mobileSheet = sheet();
    const open =
      (popover() && !popover().hidden) || (mobileSheet && !mobileSheet.hidden);
    if (!open) return;
    const token = ++closeToken;
    const mobile = isMobileViewport();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!mobile || reduce || !mobileSheet || mobileSheet.hidden || mobileSheet.classList.contains("is-closing")) {
      finishClose(token);
      return;
    }
    const panel = mobileSheet.querySelector(".sessions-modal");
    mobileSheet.classList.add("is-closing");
    panel?.addEventListener(
      "animationend",
      (event) => {
        if (event.target === panel) finishClose(token);
      },
      { once: true },
    );
    window.setTimeout(() => finishClose(token), 400);
  };

  const openSlotMenu = ({ fromAdd = false, timeLabel = "", anchorEl = null } = {}) => {
    closeToken += 1;
    setSlotMenuTimes(root, timeLabel);
    setSlotMenuAddMode(root, fromAdd);
    menuRoot()?.removeAttribute("hidden");
    root.querySelector("[data-sessions-add-trigger]")?.setAttribute("aria-expanded", String(fromAdd));

    const selected = root.querySelector(".sessions-hour-column__slot.is-selected");
    const column = selected?.closest("[data-sessions-hour-column]");
    const navigatorDate =
      root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue ?? "";
    const menuDetail = {
      fromAdd,
      timeLabel,
      staffName: fromAdd ? "" : column?.dataset.calendarStaff ?? "",
      date: fromAdd
        ? navigatorDate
        : selected?.closest("[data-calendar-span]")?.dataset.calendarSpan || navigatorDate,
    };

    if (isMobileViewport()) {
      const mobileSheet = sheet();
      if (!mobileSheet) return;
      mobileSheet.classList.remove("is-closing");
      mobileSheet.hidden = false;
      mobileSheet.removeAttribute("aria-hidden");
      root.dispatchEvent(
        new CustomEvent("sessions:slot-menu-open", { bubbles: true, detail: menuDetail }),
      );
      return;
    }

    const pop = popover();
    if (!pop) return;
    pop.hidden = false;
    positionSlotPopover(root, pop, anchorEl);
    root.dispatchEvent(
      new CustomEvent("sessions:slot-menu-open", { bubbles: true, detail: menuDetail }),
    );
  };

  const isSlotMenuOpen = () => {
    const pop = popover();
    const mobileSheet = sheet();
    return Boolean((pop && !pop.hidden) || (mobileSheet && !mobileSheet.hidden));
  };

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-sessions-slot-menu-dismiss], [data-sessions-slot-menu-close]")) {
      event.preventDefault();
      closeSlotMenu();
      return;
    }

    const slotAction = event.target.closest("[data-sessions-slot-action]");
    if (slotAction) {
      const action = slotAction.dataset.sessionsSlotAction;
      if (action === "appointment" || action === "blocked") {
        const selected = root.querySelector(".sessions-hour-column__slot.is-selected");
        const fromAdd = Boolean(
          event.target.closest("[data-sessions-slot-menu-popover].is-add, [data-sessions-slot-menu-sheet].is-add"),
        );
        dispatchSlotBooking(root, action, selected, { fromCalendarAdd: fromAdd && !selected });
      }
      closeSlotMenu();
      return;
    }

    if (event.target.closest("[data-sessions-slot-menu-popover], [data-sessions-slot-menu-sheet]")) {
      return;
    }

    const addTrigger = event.target.closest("[data-sessions-add-trigger]");
    if (addTrigger) {
      if (isSlotMenuOpen()) {
        closeSlotMenu();
        return;
      }
      clearSelectedSlots(root);
      openSlotMenu({ fromAdd: true, anchorEl: addTrigger });
      return;
    }

    const slot = event.target.closest(".sessions-hour-column__slot");
    if (!slot) {
      closeSlotMenu();
      return;
    }

    const column = slot.closest("[data-sessions-hour-column]");
    if (!column) return;
    clearSelectedSlots(root);
    slot.classList.add("is-selected");
    openSlotMenu({
      timeLabel: formatHourBookingLabel(column.dataset.hour, slot.dataset.minute),
      anchorEl: slot,
    });
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isSlotMenuOpen()) return;
    event.stopPropagation();
    closeSlotMenu();
  }, true);

  root.querySelector(".home-shell__main")?.addEventListener("scroll", () => closeSlotMenu());
  window.addEventListener("resize", () => {
    const pop = popover();
    if (!pop || pop.hidden) return;
    const anchor = root.querySelector(".sessions-hour-column__slot.is-selected");
    if (anchor) positionSlotPopover(root, pop, anchor);
  });
}
