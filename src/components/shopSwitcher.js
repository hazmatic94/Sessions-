import { escapeHtml } from "/ds/src/utils.js";
import { loadAccount } from "/src/data/account.js";
import { rememberBusiness } from "/src/data/signup.js";
import { activeTenantId } from "/src/data/tenantScope.js";
import { listMyBusinesses, setActiveBusiness } from "/src/data/supabaseAuth.js";

const SWITCH_ICON = "/assets/IConSwitch.svg";

function renderShopRow(business, activeId) {
  const on = business.id === activeId;
  return `<button type="button" class="sessions-menu-item sessions-shop-switch${on ? " is-selected" : ""}" data-sessions-shop-id="${escapeHtml(business.id)}" aria-pressed="${on ? "true" : "false"}">
    <span class="sessions-menu-item__icon sessions-menu-item__icon--img" aria-hidden="true"><img src="${SWITCH_ICON}" width="24" height="24" alt="" /></span>
    <span class="sessions-menu-item__label">${escapeHtml(business.name || "Shop")}</span>
  </button>`;
}

export async function mountShopSwitcher(root) {
  if (!root) return;
  const panel = root.querySelector("[data-sessions-profile-panel] .sessions-menu-panel");
  if (!panel || panel.querySelector("[data-sessions-shop-switcher]")) return;

  let businesses = [];
  try {
    businesses = await listMyBusinesses();
  } catch {
    return;
  }
  if (!businesses.length) return;
  // ponytail: one shop per account for now; switcher only when they have 2+ locations
  if (businesses.length < 2) return;

  const activeId = activeTenantId() || businesses[0]?.id;

  const footer = document.createElement("div");
  footer.dataset.sessionsShopSwitcher = "true";
  footer.innerHTML = `
    ${businesses.length > 1 ? '<hr class="sessions-menu-divider" aria-hidden="true" />' : ""}
    ${businesses.map((row) => renderShopRow(row, activeId)).join("")}
    <button type="button" class="sessions-menu-item" data-sessions-shop-add>
      <span class="sessions-menu-item__label">Add another location</span>
    </button>
  `;

  const divider = panel.querySelector(".sessions-menu-divider");
  if (divider?.parentElement === panel) {
    panel.insertBefore(footer, divider);
  } else {
    panel.prepend(footer);
  }

  footer.querySelectorAll("[data-sessions-shop-id]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (button.classList.contains("is-selected")) return;
      try {
        const business = await setActiveBusiness(button.dataset.sessionsShopId);
        const account = loadAccount();
        rememberBusiness(business, account.email);
        location.reload();
      } catch {
        // ponytail: reload would show stale tenant; owner can try again
      }
    });
  });

  footer.querySelector("[data-sessions-shop-add]")?.addEventListener("click", () => {
    sessionStorage.setItem("sessions.signup.additional", "1");
    location.assign("/signup/shop?additional=1");
  });
}
