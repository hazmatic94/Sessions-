const MOTION_MS = 288;

export function isMobileViewport() {
  return window.matchMedia("(max-width: 768px)").matches;
}

export function prefersReducedSurfaceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const closeTokens = new WeakMap();
let overlayOpenCount = 0;

function syncOverlayOpenBodyClass() {
  const on = overlayOpenCount > 0;
  document.body.classList.toggle("is-sessions-overlay-open", on);
  document.body.classList.toggle("is-sessions-inner-page-open", on && isMobileViewport());
}

function setOverlayOpen(delta) {
  overlayOpenCount = Math.max(0, overlayOpenCount + delta);
  syncOverlayOpenBodyClass();
}

function bumpCloseToken(drawer) {
  const next = (closeTokens.get(drawer) || 0) + 1;
  closeTokens.set(drawer, next);
  return next;
}

/** @param {{ drawer?: HTMLElement | null, scrim?: HTMLElement | null, open: boolean, hideScrimOnMobile?: boolean, onClosed?: () => void }} options */
export function setSessionsSurfaceDrawerOpen({
  drawer,
  scrim = null,
  open,
  hideScrimOnMobile = true,
  onClosed,
} = {}) {
  if (!drawer) return Promise.resolve();

  const mobile = isMobileViewport();

  if (open) {
    bumpCloseToken(drawer);
    drawer.classList.remove("is-closing");
    drawer.classList.add("is-offscreen");
    if (scrim) {
      scrim.classList.remove("is-closing");
      if (mobile && hideScrimOnMobile) scrim.hidden = true;
      else scrim.hidden = false;
    }
    drawer.hidden = false;
    setOverlayOpen(1);
    if (prefersReducedSurfaceMotion()) {
      drawer.classList.remove("is-offscreen");
    } else {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (drawer.hidden || drawer.classList.contains("is-closing")) return;
          drawer.classList.remove("is-offscreen");
        });
      });
    }
    return Promise.resolve();
  }

  if (drawer.hidden || prefersReducedSurfaceMotion()) {
    drawer.classList.remove("is-closing");
    drawer.hidden = true;
    if (scrim) {
      scrim.classList.remove("is-closing");
      scrim.hidden = true;
    }
    onClosed?.();
    setOverlayOpen(-1);
    return Promise.resolve();
  }

  const token = bumpCloseToken(drawer);
  drawer.classList.add("is-closing");
  scrim?.classList.add("is-closing");

  return new Promise((resolve) => {
    const finish = () => {
      if (token !== closeTokens.get(drawer)) return;
      drawer.classList.remove("is-closing");
      drawer.hidden = true;
      if (scrim) {
        scrim.classList.remove("is-closing");
        scrim.hidden = true;
      }
      onClosed?.();
      setOverlayOpen(-1);
      resolve();
    };

    const onEnd = (event) => {
      if (event.target !== drawer || event.propertyName !== "transform") return;
      drawer.removeEventListener("transitionend", onEnd);
      finish();
    };

    drawer.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, MOTION_MS);
  });
}
