let toast;
let timer;

export function setupToast(root) {
  if (toast && root.contains(toast)) return;
  clearTimeout(timer);
  toast = document.createElement("div");
  toast.className = "sessions-toast";
  toast.inert = true;
  toast.innerHTML = `<p class="sessions-toast__label" role="status" aria-atomic="true"></p>
    <button class="sessions-toast__close" type="button" aria-label="Dismiss"></button>`;
  toast.querySelector("button").addEventListener("click", hideToast);
  root.querySelector(".home-shell").append(toast);
}

function hideToast() {
  clearTimeout(timer);
  toast.classList.remove("is-visible");
  toast.inert = true;
}

export function showToast(message) {
  if (!toast?.isConnected) return;
  clearTimeout(timer);
  toast.inert = false;
  toast.querySelector("[role=status]").textContent = message;
  toast.classList.add("is-visible");
  timer = setTimeout(hideToast, 4000);
}
