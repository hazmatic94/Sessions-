const MOTION_MS = 320;

export function prefersReducedSurfaceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** @param {"forward" | "back"} direction */
export function runSurfaceStepTransition(stepsHost, fromPanel, toPanel, direction) {
  if (!stepsHost || !toPanel) return Promise.resolve();

  const forward = direction === "forward";
  const exitClass = forward ? "is-step-exit-to-left" : "is-step-exit-to-right";
  const enterClass = forward ? "is-step-enter-from-right" : "is-step-enter-from-left";

  const settle = () => {
    if (fromPanel && fromPanel !== toPanel) {
      fromPanel.classList.remove("is-step-active", exitClass);
      fromPanel.setAttribute("hidden", "");
    }
    toPanel.classList.remove(enterClass);
    toPanel.classList.add("is-step-active");
    toPanel.removeAttribute("hidden");
    stepsHost.classList.remove("is-transitioning");
  };

  if (prefersReducedSurfaceMotion() || !fromPanel || fromPanel === toPanel) {
    settle();
    return Promise.resolve();
  }

  stepsHost.classList.add("is-transitioning");
  toPanel.removeAttribute("hidden");
  toPanel.classList.add(enterClass);
  toPanel.classList.remove("is-step-active");

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      fromPanel?.removeEventListener("transitionend", onEnd);
      toPanel.removeEventListener("transitionend", onEnd);
      settle();
      resolve();
    };
    const onEnd = (event) => {
      if (event.propertyName !== "transform") return;
      if (event.target !== fromPanel && event.target !== toPanel) return;
      finish();
    };

    fromPanel.addEventListener("transitionend", onEnd);
    toPanel.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, MOTION_MS + 48);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fromPanel.classList.remove("is-step-active");
        fromPanel.classList.add(exitClass);
        toPanel.classList.remove(enterClass);
        toPanel.classList.add("is-step-active");
      });
    });
  });
}
