const FALLBACK_MS = 360;

/** Hold a check on the save button, then let the caller close the sheet. */
export function acknowledgeSave(button) {
  if (!(button instanceof HTMLButtonElement)) return Promise.resolve();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();

  const label = button.querySelector(".sessions-button__label");
  const previous = label?.textContent ?? "";
  button.classList.add("is-save-ack");
  button.disabled = true;
  if (label) label.textContent = "Saved";

  const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--motion-slow")) || FALLBACK_MS;
  return new Promise((resolve) => {
    window.setTimeout(() => {
      button.classList.remove("is-save-ack");
      button.disabled = false;
      if (label) label.textContent = previous;
      resolve();
    }, ms);
  });
}
