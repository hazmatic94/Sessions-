export function isMobileViewport() {
  return window.matchMedia("(max-width: 768px)").matches;
}

export function prefersReducedSurfaceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const openDrawers = new Set();
const pendingCloses = new WeakMap();

function syncOverlayOpenBodyClass() {
  const on = openDrawers.size > 0;
  document.body.classList.toggle("is-sessions-overlay-open", on);
  document.body.classList.toggle("is-sessions-inner-page-open", on && isMobileViewport());
}

/** @param {{ drawer?: HTMLElement | null, scrim?: HTMLElement | null, open: boolean, hideScrimOnMobile?: boolean, onClosed?: () => void }} options */
export async function setSessionsSurfaceDrawerOpen({
  drawer,
  scrim = null,
  open,
  hideScrimOnMobile = true,
  onClosed,
} = {}) {
  if (!drawer) return;

  if (open) {
    pendingCloses.delete(drawer);
    drawer.classList.remove("is-closing");
    if (scrim) {
      scrim.classList.remove("is-closing");
      scrim.hidden = isMobileViewport() && hideScrimOnMobile;
    }
    drawer.hidden = false;
    openDrawers.add(drawer);
    syncOverlayOpenBodyClass();
    return;
  }

  if (!drawer.hidden && !prefersReducedSurfaceMotion()) {
    drawer.classList.add("is-closing");
    scrim?.classList.add("is-closing");
    const transitions = drawer.getAnimations().filter((a) => a.transitionProperty === "transform" || a.transitionProperty === "opacity");
    pendingCloses.set(drawer, transitions);
    await Promise.allSettled(transitions.map((a) => a.finished));
    if (pendingCloses.get(drawer) !== transitions) return;
  }
  pendingCloses.delete(drawer);
  drawer.hidden = true;
  drawer.classList.remove("is-closing");
  if (scrim) {
    scrim.hidden = true;
    scrim.classList.remove("is-closing");
  }
  openDrawers.delete(drawer);
  syncOverlayOpenBodyClass();
  onClosed?.();
}
