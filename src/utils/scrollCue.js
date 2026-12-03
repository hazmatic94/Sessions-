const CUE_SELECTOR = ":scope > [data-sessions-scroll-cue]";
const CUE_HEIGHT = 32;
const TEAM_SHIFT_DOCK_CUE_HEIGHT = 72;

let started = false;
let frame = 0;

function isScroller(el) {
  if (!(el instanceof HTMLElement) || el.closest("[hidden]")) return false;
  if (el.closest("[role='menu'], [role='listbox'], .sessions-menu-panel")) return false;
  if (el.matches("textarea, select, [data-sessions-scroll-cue]")) return false;
  if (el.closest("[data-sessions-metric-card-scroll]")) return false;
  const overflow = getComputedStyle(el).overflowY;
  return (overflow === "auto" || overflow === "scroll") && el.clientHeight >= 48;
}

function bookingStepDock(scroller) {
  if (!scroller.classList.contains("calendar-booking-step__scroll")) return null;
  const step = scroller.closest(".calendar-booking-step");
  if (!step || step.querySelector(".calendar-booking-checkout")) return null;
  return step;
}

function scrollCueDock(scroller) {
  const booking = bookingStepDock(scroller);
  if (booking) return booking;
  if (scroller.classList.contains("team-shift-edit__page")) {
    return scroller.closest(".team-shift-edit__surface");
  }
  return null;
}

function dockCueHeight(scroller) {
  return scroller.classList.contains("team-shift-edit__page") ? TEAM_SHIFT_DOCK_CUE_HEIGHT : CUE_HEIGHT;
}

function cueElement(scroller) {
  const dock = scrollCueDock(scroller);
  if (dock) return dock.querySelector(CUE_SELECTOR);
  return scroller.querySelector(CUE_SELECTOR);
}

function contentMetrics(scroller) {
  const cue = cueElement(scroller);
  const wasHidden = !cue || cue.classList.contains("is-hidden");
  if (cue && !wasHidden) cue.classList.add("is-hidden");
  const overflow = scroller.scrollHeight - scroller.clientHeight;
  const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8;
  if (cue && !wasHidden) cue.classList.remove("is-hidden");
  return { overflow, atEnd };
}

function drawerScrollers(drawer) {
  const candidates = [...drawer.querySelectorAll("*")].filter(isScroller);
  const overflowing = candidates.filter((el) => contentMetrics(el).overflow > 32);
  return overflowing.filter((el) => !overflowing.some((other) => other !== el && other.contains(el)));
}

function retireAddClientCue(scroller) {
  for (const cue of scroller.querySelectorAll("[data-sessions-add-client-scroll-cue]")) {
    cue.hidden = true;
    cue.classList.add("is-hidden");
  }
}

function fadeColor(scroller) {
  for (let el = scroller; el; el = el.parentElement) {
    const bg = getComputedStyle(el).backgroundColor;
    if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") return bg;
  }
  return "var(--color-surface-base)";
}

function placeCue(scroller) {
  retireAddClientCue(scroller);
  const dock = scrollCueDock(scroller);
  const host = dock || scroller;
  const cueHeight = dock ? dockCueHeight(scroller) : CUE_HEIGHT;
  let cue = host.querySelector(CUE_SELECTOR);
  if (!cue) {
    cue = document.createElement("div");
    cue.className = "sessions-scroll-cue is-hidden";
    cue.dataset.sessionsScrollCue = "";
    cue.setAttribute("aria-hidden", "true");
    cue.innerHTML = `<span class="sessions-scroll-cue__chevron"></span>`;
    host.append(cue);
  }
  const fade =
    scroller.classList.contains("calendar-board") ||
    scroller.closest(".calendar-board") ||
    scroller.closest(".team-shift-edit")
      ? "var(--black-900)"
      : fadeColor(scroller);
  cue.style.background = `linear-gradient(to bottom, transparent, ${fade} 92%)`;
  cue.style.padding = dock && scroller.classList.contains("team-shift-edit__page") ? "0 0 16px" : "0";
  cue.style.width = "100%";
  cue.style.height = `${cueHeight}px`;
  if (dock) {
    for (const stray of scroller.querySelectorAll(CUE_SELECTOR)) stray.remove();
    cue.classList.add("sessions-scroll-cue--docked");
    cue.style.position = "absolute";
    cue.style.top = "auto";
    cue.style.right = "0";
    cue.style.bottom = "0";
    cue.style.left = "0";
    cue.style.zIndex = "5";
    cue.style.margin = "0";
    cue.style.alignItems = "flex-end";
    cue.style.justifyContent = "center";
  } else {
    cue.classList.remove("sessions-scroll-cue--docked");
    cue.style.position = "sticky";
    cue.style.top = "auto";
    cue.style.right = "auto";
    cue.style.bottom = "0";
    cue.style.left = "0";
    cue.style.zIndex = "";
    cue.style.margin = `-${CUE_HEIGHT}px 0 0`;
  }
  return cue;
}

function updateCue(scroller, metrics = contentMetrics(scroller)) {
  const cue = placeCue(scroller);
  const docked = cue.classList.contains("sessions-scroll-cue--docked");
  const visibleHeight = docked ? dockCueHeight(scroller) : CUE_HEIGHT;
  const hidden = metrics.overflow <= 32 || metrics.atEnd;
  cue.classList.toggle("is-hidden", hidden);
  cue.style.height = hidden ? "0" : `${visibleHeight}px`;
  cue.style.minHeight = hidden ? "0" : `${visibleHeight}px`;
  cue.style.flexBasis = docked ? "" : hidden ? "0" : `${CUE_HEIGHT}px`;
  cue.style.marginTop = docked || hidden ? "0" : `-${CUE_HEIGHT}px`;
  cue.style.overflow = hidden ? "hidden" : "visible";
}

function homeScrollers() {
  return [...document.querySelectorAll(".home-shell__main")].filter(
    (el) =>
      isScroller(el) &&
      !el.closest(".calendar-stage:not(.is-view-3day):not(.is-view-week)"),
  );
}

function calendarBoardScrollers() {
  return [
    ...document.querySelectorAll(".calendar-stage:not(.is-view-3day):not(.is-view-week) .calendar-board"),
  ].filter(isScroller);
}

function syncScrollCues() {
  frame = 0;
  const keep = new Set();
  for (const drawer of document.querySelectorAll(".sessions-surface-drawer:not([hidden])")) {
    for (const scroller of drawerScrollers(drawer)) {
      updateCue(scroller);
      const cue = cueElement(scroller);
      if (cue) keep.add(cue);
    }
  }
  for (const scroller of homeScrollers()) {
    updateCue(scroller);
    const cue = cueElement(scroller);
    if (cue) keep.add(cue);
  }
  for (const scroller of calendarBoardScrollers()) {
    updateCue(scroller);
    const cue = cueElement(scroller);
    if (cue) keep.add(cue);
  }
  for (const cue of document.querySelectorAll("[data-sessions-scroll-cue]")) {
    if (keep.has(cue)) continue;
    if (cue.closest("[data-sessions-metric-card-scroll]")) cue.remove();
    else cue.classList.add("is-hidden");
  }
}

function scheduleScrollCues() {
  if (frame) return;
  frame = requestAnimationFrame(syncScrollCues);
}

export function setupScrollCues() {
  if (started) {
    scheduleScrollCues();
    return;
  }
  started = true;
  document.addEventListener(
    "scroll",
    (event) => {
      const scroller = event.target;
      if (!(scroller instanceof HTMLElement)) return;
      const inDrawer = scroller.closest(".sessions-surface-drawer");
      const isHomeMain = scroller.classList.contains("home-shell__main");
      const isCalendarBoard = scroller.classList.contains("calendar-board");
      if (!inDrawer && !isHomeMain && !isCalendarBoard) return;
      const cue = cueElement(scroller);
      if (!cue) {
        scheduleScrollCues();
        return;
      }
      updateCue(scroller);
    },
    true,
  );
  window.addEventListener("resize", scheduleScrollCues);
  document.addEventListener(
    "click",
    (event) => {
      if (event.target instanceof Element && event.target.closest(".sessions-surface-drawer")) scheduleScrollCues();
    },
    true,
  );
  new MutationObserver(scheduleScrollCues).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  scheduleScrollCues();
}

export function refreshScrollCues() {
  scheduleScrollCues();
}