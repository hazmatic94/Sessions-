import { setupGlobalSearch } from "/src/components/globalSearch.js";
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

const SCREENS = [
  ["/", "/src/pages/homePage.js?v=cue1", "/src/pages/home.css?v=cue1"],
  ["/calendar", "/src/pages/calendarPage.js", "/src/pages/calendar.css"],
  ["/services", "/src/pages/servicesPage.js", "/src/pages/services.css"],
  ["/clients", "/src/pages/clientsPage.js", "/src/pages/clients.css"],
  ["/team", "/src/pages/teamPage.js?v=shiftdef2", "/src/pages/team.css?v=shifttime2"],
  ["/settings", "/src/pages/settingsPage.js?v=biz2", "/src/pages/settings.css"],
];

const prefetchedRoutes = new Set();

function prefetchRoute(href) {
  try {
    const path = new URL(href, location.origin).pathname;
    if (prefetchedRoutes.has(path)) return;
    prefetchedRoutes.add(path);
    const row = SCREENS.find(([route]) => route === path);
    if (!row) return;
    const [, script, style] = row;
    const doc = document.createElement("link");
    doc.rel = "prefetch";
    doc.as = "document";
    doc.href = path;
    doc.fetchPriority = "high";
    const css = document.createElement("link");
    css.rel = "prefetch";
    css.as = "style";
    css.href = style;
    const js = document.createElement("link");
    js.rel = "modulepreload";
    js.href = script;
    document.head.append(doc, css, js);
  } catch {
    // ponytail: bad href; full navigation still works
  }
}

function bindNavPrefetch(root) {
  root.querySelectorAll(".sessions-left-rail a[href], .mobile-menu-panel a[href]").forEach((link) => {
    const href = link.getAttribute("href");
    if (!href || !href.startsWith("/")) return;
    link.addEventListener("pointerenter", () => prefetchRoute(href), { passive: true });
    link.addEventListener("focus", () => prefetchRoute(href), { passive: true });
  });
}

function warmScreens() {
  if (document.documentElement.dataset.sessionsWarm === "true") return;
  document.documentElement.dataset.sessionsWarm = "true";
  const others = SCREENS.filter(([href]) => href !== location.pathname);
  const run = () => {
    for (const [href, script, style] of others) {
      const doc = document.createElement("link");
      doc.rel = "prefetch";
      doc.as = "document";
      doc.href = href;
      doc.fetchPriority = "low";
      const css = document.createElement("link");
      css.rel = "prefetch";
      css.as = "style";
      css.href = style;
      css.fetchPriority = "low";
      const js = document.createElement("link");
      js.rel = "modulepreload";
      js.href = script;
      js.fetchPriority = "low";
      document.head.append(doc, css, js);
    }
    const rules = document.createElement("script");
    rules.type = "speculationrules";
    rules.textContent = JSON.stringify({
      prerender: [{ source: "list", urls: others.map(([href]) => href), eagerness: "moderate" }],
    });
    document.head.append(rules);
  };
  if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 1200 });
  else setTimeout(run, 200);
}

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
  warmScreens();
  bindNavPrefetch(root);
  bindLogout(root);
  setupGlobalSearch(root);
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
