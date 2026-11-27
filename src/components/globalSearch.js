import { escapeHtml } from "/ds/src/utils.js";
import { renderSessionsSearch } from "/ds/src/components/search/search.js";
import { listClients } from "/src/data/clients.js";
import { listStoredServices } from "/src/data/services.js";
import { TEAM } from "/src/data/team.js";

function includes(query, text) {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const value = String(text || "").toLowerCase();
  return value.includes(q) || value.replace(/\s/g, "").includes(q.replace(/\s/g, ""));
}

function hits(query, rows) {
  return rows.filter((row) => includes(query, row.hay)).slice(0, 6);
}

function catalog() {
  const link = (path, name) => `${path}?q=${encodeURIComponent(name)}`;
  return [
    {
      title: "Clients",
      rows: listClients().map((client) => ({
        title: client.name,
        meta: client.email || client.phone || "",
        href: link("/clients", client.name),
        hay: `${client.name} ${client.email} ${client.phone}`,
      })),
    },
    {
      title: "Team",
      rows: TEAM.map((member) => ({
        title: member.name,
        meta: member.role || member.email,
        href: link("/team", member.name),
        hay: `${member.name} ${member.email} ${member.phone} ${member.role}`,
      })),
    },
    {
      title: "Services",
      rows: listStoredServices().map((service) => ({
        title: service.name,
        meta: service.duration || "",
        href: link("/services", service.name),
        hay: `${service.name} ${service.description} ${service.duration}`,
      })),
    },
  ];
}

function renderResults(query) {
  const q = query.trim();
  if (!q) return `<p class="top-nav__search-empty">Search clients, team, and services</p>`;
  const groups = catalog()
    .map((group) => ({ ...group, rows: hits(q, group.rows) }))
    .filter((group) => group.rows.length);
  if (!groups.length) return `<p class="top-nav__search-empty">No matches</p>`;
  return groups
    .map(
      (group) =>
        `<p class="top-nav__search-group">${escapeHtml(group.title)}</p>${group.rows
          .map(
            (row) =>
              `<a class="top-nav__search-hit" href="${escapeHtml(row.href)}"><span>${escapeHtml(row.title)}</span><small>${escapeHtml(row.meta)}</small></a>`,
          )
          .join("")}`,
    )
    .join("");
}

export function setupGlobalSearch(root = document) {
  if (root.dataset.sessionsGlobalSearch === "true") return;
  const button = root.querySelector('.top-nav__icons .sessions-rail-item[aria-label="Search"]');
  if (!button) return;
  root.dataset.sessionsGlobalSearch = "true";

  const panel = document.createElement("div");
  panel.className = "top-nav__search";
  panel.hidden = true;
  panel.innerHTML = `${renderSessionsSearch({
    placeholder: "Search clients, team, services",
    name: "global-search",
    ariaLabel: "Search clients, team, services",
  })}<div class="top-nav__search-results"></div>`;
  button.parentElement.append(panel);

  const field = panel.querySelector("input");
  const results = panel.querySelector(".top-nav__search-results");
  const paint = () => {
    results.innerHTML = renderResults(field.value);
  };
  const setOpen = (open) => {
    panel.hidden = !open;
    button.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      paint();
      field.focus();
    }
  };

  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(panel.hidden);
  });
  field.addEventListener("input", paint);
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
    if (event.key === "Enter") results.querySelector("a")?.click();
  });
  root.addEventListener("click", (event) => {
    if (panel.hidden || panel.contains(event.target) || event.target === button) return;
    setOpen(false);
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
}

function searchSelfCheck() {
  if (!includes("larry", "Larry June")) throw new Error("search name");
  if (!includes("400112233", "+61 400 112 233")) throw new Error("search phone");
  if (includes("zzz", "Larry June")) throw new Error("search miss");
}

searchSelfCheck();
