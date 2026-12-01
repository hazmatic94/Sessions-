const CUE_SELECTOR = ":scope > [data-sessions-scroll-cue]";
const CUE_HEIGHT = 32;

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

function contentMetrics(scroller) {
  const cue = scroller.querySelector(CUE_SELECTOR);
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
  return overflowing.filter((el) => !overflowing.some((other) => other !== el && el.contains(other)));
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
  let cue = scroller.querySelector(CUE_SELECTOR);
  if (!cue) {
    cue = document.createElement("div");
    cue.className = "sessions-scroll-cue is-hidden";
    cue.dataset.sessionsScrollCue = "";
    cue.setAttribute("aria-hidden", "true");
    cue.innerHTML = `<span class="sessions-scroll-cue__chevron"></span>`;
    scroller.append(cue);
  }
  cue.style.position = "sticky";
  cue.style.top = "auto";
  cue.style.right = "auto";
  cue.style.bottom = "0";
  cue.style.left = "0";
  cue.style.width = "100%";
  cue.style.height = `${CUE_HEIGHT}px`;
  cue.style.margin = `-${CUE_HEIGHT}px 0 0`;
  cue.style.background = `linear-gradient(to bottom, transparent, ${fadeColor(scroller)} 70%)`;
  return cue;
}

function updateCue(scroller, metrics = contentMetrics(scroller)) {
  const cue = placeCue(scroller);
  const hidden = metrics.overflow <= 32 || metrics.atEnd;
  cue.classList.toggle("is-hidden", hidden);
  cue.style.height = hidden ? "0" : `${CUE_HEIGHT}px`;
  cue.style.minHeight = hidden ? "0" : `${CUE_HEIGHT}px`;
  cue.style.flexBasis = hidden ? "0" : `${CUE_HEIGHT}px`;
  cue.style.marginTop = hidden ? "0" : `-${CUE_HEIGHT}px`;
  cue.style.overflow = hidden ? "hidden" : "visible";
}

function syncScrollCues() {
  frame = 0;
  const keep = new Set();
  for (const drawer of document.querySelectorAll(".sessions-surface-drawer:not([hidden])")) {
    for (const scroller of drawerScrollers(drawer)) {
      updateCue(scroller);
      keep.add(scroller.querySelector(CUE_SELECTOR));
    }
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
  document.addEventListener("scroll", (event) => {
    const scroller = event.target;
    if (!(scroller instanceof HTMLElement) || !scroller.closest(".sessions-surface-drawer")) return;
    const cue = scroller.querySelector(CUE_SELECTOR);
    if (!cue) {
      scheduleScrollCues();
      return;
    }
    updateCue(scroller);
  }, true);
  window.addEventListener("resize", scheduleScrollCues);
  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest(".sessions-surface-drawer")) scheduleScrollCues();
  }, true);
  new MutationObserver(scheduleScrollCues).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden"],
  });
  scheduleScrollCues();
}
