import {
  setupSessionsMetricCardScrollHints,
  updateSessionsMetricCardScrollHints,
} from "/ds/src/components/cards/metricCardScrollHint.js";
import { refreshScrollCues } from "/src/utils/scrollCue.js?v=teamdock1";

/** Home dashboard scroll cues (main column + metric list cards). */
export function setupHomeScroll(root = document) {
  setupSessionsMetricCardScrollHints(root);
  const sync = () => {
    updateSessionsMetricCardScrollHints(root);
    refreshScrollCues();
  };
  sync();
  window.addEventListener("resize", sync, { passive: true });
  const stack = root.querySelector(".home-card-stack");
  if (stack && typeof ResizeObserver !== "undefined") {
    new ResizeObserver(sync).observe(stack);
  }
}