import { setupGlobalSearch } from "/src/components/globalSearch.js";
import { setupToast } from "/src/components/toast.js";
import { loadAccount } from "/src/data/account.js";
import { clearAuthSession, loadAuthSession } from "/src/data/supabaseAuth.js";
import { mountShopSwitcher } from "/src/components/shopSwitcher.js";
import { setupNameCapitalization } from "/src/utils/nameCase.js";
import { setupScrollCues } from "/src/utils/scrollCue.js?v=teamdock1";

const PRIMARY_NAV_HREFS = {
  Home: "/",
  Calendar: "/calendar",
  Services: "/services",
  Clients: "/clients",
  Team: "/team",
  Settings: "/settings",
};

function paintAvatarInitial(avatar, name, initial) {
  if (!avatar) return;
  avatar.classList.remove("sessions-avatar--image");
  avatar.classList.add("sessions-avatar--initials");
  avatar.setAttribute("aria-label", name);
  const inner = avatar.querySelector(".sessions-avatar__inner");
  if (!inner) return;
  inner.replaceChildren();
  const mark = document.createElement("span");
  mark.className = "sessions-avatar__initial";
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = initial;
  inner.append(mark);
}

function bindLogout(root) {
  const signOut = (event) => {
    event.preventDefault();
    clearAuthSession();
    location.assign("/login");
  };
  root.querySelectorAll(".sessions-menu-item").forEach((item) => {
    if (item.querySelector(".sessions-menu-item__label")?.textContent !== "Log out") return;
    item.addEventListener("click", signOut);
  });
  root.querySelectorAll(".mobile-menu-panel__footer .sessions-nav-item, .mobile-menu-panel__footer .sessions-rail-item").forEach((item) => {
    if (item.getAttribute("aria-label") !== "Log out") return;
    item.addEventListener("click", signOut);
  });
}

function paintSignedInAccount(root) {
  const account = loadAccount();
  const name = String(account.name || "").trim();
  const email = String(account.email || "").trim();
  if (!name && !email) return;
  const initial = (name || email).charAt(0).toUpperCase();
  root.querySelectorAll(".sessions-menu-user-header__name, .mobile-menu-panel__user-name").forEach((el) => {
    el.textContent = name || email;
  });
  root.querySelectorAll(".sessions-menu-user-header__email, .mobile-menu-panel__user-email").forEach((el) => {
    el.textContent = email;
  });
  root.querySelectorAll(".sessions-menu-user-header .sessions-avatar, [data-sessions-profile-trigger] .sessions-avatar, .mobile-menu-panel__user .sessions-avatar").forEach((avatar) => {
    paintAvatarInitial(avatar, name || email, initial);
  });
  root.querySelectorAll("[data-sessions-profile-trigger]").forEach((trigger) => {
    trigger.setAttribute("aria-label", `Open profile menu for ${name || email}`);
  });
  root.querySelectorAll(".mobile-menu-panel__user").forEach((trigger) => {
    trigger.setAttribute("aria-label", `View ${name || email} profile`);
  });
}

export function linkPrimaryNav(root, { selected } = {}) {
  setupToast(root);
  bindLogout(root);
  setupGlobalSearch(root);
  // Dismiss the frontmost navigation panel before a drawer underneath handles Escape.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const trigger = [...root.querySelectorAll('.top-nav [aria-expanded="true"], [data-mobile-menu-toggle][aria-expanded="true"]')]
      .find((button) => button.getClientRects().length);
    if (!trigger) return;
    event.stopPropagation();
    trigger.click();
    trigger.focus({ preventScroll: true });
  }, true);
  setupScrollCues();
  setupNameCapitalization();
  paintSignedInAccount(root);
  if (loadAuthSession()) {
    void import("/src/data/ownerProfile.js").then(({ hydrateSignedInAccount }) =>
      hydrateSignedInAccount().then(() => paintSignedInAccount(root)),
    );
  }
  void mountShopSwitcher(root);
  root.querySelectorAll(".sessions-left-rail .sessions-rail-item, .mobile-menu-panel .sessions-nav-item").forEach((node) => {
    const label = node.getAttribute("aria-label");
    if (!label || node.classList.contains("mobile-menu__toggle")) return;

    if (selected) {
      const on = label === selected;
      node.classList.toggle("is-selected", on);
      if (on) node.setAttribute("aria-pressed", "true");
      else node.removeAttribute("aria-pressed");
    }

    const href = PRIMARY_NAV_HREFS[label];
    if (!href || node.tagName === "A") return;

    const link = document.createElement("a");
    link.className = node.className;
    link.href = href;
    link.setAttribute("aria-label", label);
    if (link.classList.contains("is-selected")) link.setAttribute("aria-current", "page");
    link.innerHTML = node.innerHTML;
    node.replaceWith(link);
  });

  root.querySelectorAll(".sessions-menu-item").forEach((item) => {
    if (item.querySelector(".sessions-menu-item__label")?.textContent !== "Account settings") return;
    if (item.tagName === "A") return;
    const link = document.createElement("a");
    link.className = item.className;
    link.href = "/settings";
    link.innerHTML = item.innerHTML;
    item.replaceWith(link);
  });
}
