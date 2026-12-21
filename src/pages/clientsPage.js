import { renderPrimaryButton, renderSecondaryButton } from "/ds/src/components/button/button.js";
import { renderSessionsChip } from "/ds/src/components/chip/chip.js";
import {
  renderMobileMenu,
  renderSessionsLeftRail,
  renderTopNav,
  setupSessionsProfileMenu,
} from "/ds/src/components/navigation/index.js";
import { renderSessionsFilterBar, setupSessionsFilterBars } from "/ds/src/components/patterns/filterBar.js";
import { renderSessionsFooter } from "/ds/src/components/patterns/footer.js";
import { renderSessionsClientList } from "/ds/src/components/rows/clientListRow.js";
import { renderSessionsAddClientDrawer, setupSessionsAddClient } from "/ds/src/components/patterns/addClient.js?v=slide1";
import {
  renderSessionsClientProfileDrawer,
  setupSessionsClientProfiles,
} from "/ds/src/components/patterns/clientProfile.js?v=photo1";
import { renderSessionsModal } from "/ds/src/components/modal/modal.js";
import { renderLoadingSkeleton, renderPageTitle, renderPageWrapper } from "/src/components/pageWrapper.js";
import { linkPrimaryNav } from "/src/components/primaryNav.js";
import { refreshMobileSheetMenus, setupMobileSheetMenus } from "/src/components/mobileSheet.js";
import {
  appendClient,
  clientFromForm,
  CLIENTS,
  fitClientPhoto,
  loadShopClients,
  removeClient,
  updateClient,
} from "/src/data/clients.js";
import { clientImportKey, parseClientsCsv } from "/src/data/clientImport.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";
import { showToast } from "/src/components/toast.js";

const navOptions = {
  href: "/",
  ariaLabel: "Sessions home",
};

function renderClientsHeader() {
  return renderPageTitle({
    title: "Clients list",
    body: "View, add, edit and delete your client's details.",
    titleExtra: renderSessionsChip({ label: String(CLIENTS.length), className: "sessions-chip--count" }),
    actions: `${renderSecondaryButton({ label: "Import clients" }).replace("<button ", '<button data-clients-import ')}${renderPrimaryButton({ label: "Add", icon: "plus" }).replace("<button ", '<button data-sessions-add-client-open ')}`,
  });
}

function renderClientsContent() {
  return `<div class="clients-page list-page">${renderClientsHeader()}${renderSessionsFilterBar()}${CLIENTS.length ? renderSessionsClientList({ rows: CLIENTS }) : renderClientsEmpty()}<p class="clients-results">${CLIENTS.length ? `Viewing 1 – ${CLIENTS.length} of ${CLIENTS.length} results` : "Viewing 0 results"}</p></div>`;
}

export function renderClientsPage({ loading = false } = {}) {
  return `
    <div class="home-shell">
      <div id="mobile-nav" class="home-shell__mobile"></div>
      <div id="top-nav" class="home-shell__desktop"></div>
      <div class="home-shell__body">
        <div class="home-shell__rail" id="rail"></div>
        <main class="home-shell__main">
          ${renderPageWrapper({ content: loading ? renderLoadingSkeleton("clients") : renderClientsContent() })}
        </main>
      </div>
      ${renderSessionsFooter()}
      ${renderSessionsClientProfileDrawer()}
      ${renderSessionsAddClientDrawer().replace('placeholder="e.g. James" name="email"', 'placeholder="jamese@gmail.com" name="email"')}
      ${renderDeleteClientModal()}
      <input type="file" accept=".csv,text/csv" hidden data-clients-import-file />
    </div>
  `;
}

export async function mountClientsPage(root) {
  root.innerHTML = renderClientsPage({ loading: true });
  root.querySelector("#top-nav").innerHTML = renderTopNav(navOptions);
  setupSessionsProfileMenu(root);
  root.querySelector("#rail").innerHTML = renderSessionsLeftRail({
    selected: "clients",
  });
  root.querySelector("#mobile-nav").innerHTML = renderMobileMenu(navOptions);
  bindMobileMenu(root);
  linkPrimaryNav(root, { selected: "Clients" });
  const wrapper = root.querySelector(".page-wrapper");
  try {
    await loadShopClients();
  } catch {
    wrapper.innerHTML = '<p role="alert">Couldn’t load clients. <a href="/clients">Try again</a></p>';
    return;
  }
  wrapper.innerHTML = renderClientsContent();
  setupSessionsFilterBars(root);
  setupSessionsClientProfiles(root, {
    clients: CLIENTS,
    async saveClient(client, form) {
      const fields = clientFromForm(form);
      if (!fields.name) throw new Error("Enter the client’s name.");
      const file = form.parentElement.querySelector(".sessions-avatar-edit__input")?.files?.[0];
      const saved = await updateClient(client.id || client.name, {
        ...fields,
        avatarSrc: file ? await fitClientPhoto(file) : client.avatarSrc || "",
      });
      if (!saved) throw new Error("Couldn’t save the client.");
      refreshClients(root);
      showToast("Client updated");
      return saved;
    },
  });
  setupMobileSheetMenus(root);
  refreshMobileSheetMenus(root);
  setupSessionsAddClient(root);
  bindAddClient(root);
  bindImportClients(root);
  bindDeleteClient(root);
  const initialClientQuery = new URLSearchParams(location.search).get("q") || "";
  if (initialClientQuery) {
    clientQuery = initialClientQuery;
    const input = root.querySelector('[name="client-search"]');
    if (input) input.value = initialClientQuery;
    refreshClients(root);
  }
  root.addEventListener("input", (event) => {
    if (event.target.name !== "client-search") return;
    clientQuery = event.target.value;
    refreshClients(root);
  });
  root.addEventListener("sessions:filter-sort", (event) => {
    clientSort = event.detail.value;
    refreshClients(root);
  });
}

function renderDeleteClientModal() {
  const modal = renderSessionsModal({
    title: "Delete client",
    body: "Are you sure? This action cannot be undone.",
    secondaryLabel: "Cancel",
    primaryLabel: "Delete",
  })
    .replace('class="sessions-button sessions-button--secondary"', 'class="sessions-button sessions-button--secondary" data-sessions-delete-cancel')
    .replace('class="sessions-button sessions-button--primary"', 'class="sessions-button sessions-button--primary" data-sessions-delete-confirm')
    .replace('class="sessions-modal__close"', 'class="sessions-modal__close" data-sessions-delete-cancel');

  return `<div class="clients-delete" data-sessions-delete-client hidden><button class="clients-delete__scrim" type="button" data-sessions-delete-cancel aria-label="Cancel"></button>${modal}</div>`;
}

function bindImportClients(root) {
  const input = root.querySelector("[data-clients-import-file]");
  root.addEventListener("click", (event) => {
    if (!event.target.closest("[data-clients-import]")) return;
    input?.click();
  });
  input?.addEventListener("change", async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      const imported = parseClientsCsv(await file.text());
      if (!imported.length) throw new Error("No clients found in that file.");
      const existing = new Set(CLIENTS.map(clientImportKey));
      let added = 0;
      let skipped = 0;
      for (const client of imported) {
        const key = clientImportKey(client);
        if (existing.has(key)) {
          skipped += 1;
          continue;
        }
        const saved = await appendClient(client);
        if (!saved) {
          skipped += 1;
          continue;
        }
        existing.add(key);
        added += 1;
      }
      refreshClients(root);
      if (!added && skipped) showToast(skipped === 1 ? "That client is already on the list" : "Those clients are already on the list");
      else if (skipped) showToast(`Imported ${added} client${added === 1 ? "" : "s"}, skipped ${skipped}`);
      else showToast(added === 1 ? "Imported 1 client" : `Imported ${added} clients`);
    } catch (error) {
      showToast(error.message || "Couldn’t import that file.");
    }
  });
}

function bindAddClient(root) {
  root.addEventListener("submit", async (event) => {
    if (!event.target.matches("[data-sessions-add-client-form]")) return;
    event.preventDefault();
    const form = event.target;
    const client = clientFromForm(form);
    if (!client.name || form.dataset.saving) return;
    const drawer = root.querySelector("[data-sessions-add-client]");
    form.dataset.saving = "true";
    form.querySelector("[data-client-error]")?.remove();
    try {
      await appendClient(client);
    } catch (error) {
      const note = document.createElement("p");
      note.dataset.clientError = "";
      note.setAttribute("role", "alert");
      note.textContent = error.message || "Couldn’t save the client.";
      form.prepend(note);
      return;
    } finally {
      delete form.dataset.saving;
    }
    showToast("Client added");
    form.reset();
    refreshClients(root);
    const scrim = root.querySelector("[data-sessions-add-client-scrim]");
    await setSessionsSurfaceDrawerOpen({ drawer, scrim, open: false, hideScrimOnMobile: true });
  });
}

function renderClientsEmpty() {
  return `<section class="services-empty clients-empty">
    <img class="services-empty__icon" src="/assets/IconClients.svg" alt="" />
    <h3 class="sessions-page-header__title">No clients found</h3>
    <p class="sessions-page-header__body">You don't have any clients added yet.</p>
  </section>`;
}

function refreshClients(root) {
  const rows = visibleClients();
  const list = root.querySelector(".sessions-client-list, .clients-empty");
  if (list) {
    list.outerHTML = CLIENTS.length
      ? renderSessionsClientList({ rows })
      : renderClientsEmpty();
  }
  const chip = root.querySelector(".clients-page .sessions-chip--count");
  if (chip) chip.textContent = String(CLIENTS.length);
  const results = root.querySelector(".clients-results");
  if (!results) return;
  const shown = rows.length;
  results.textContent = shown ? `Viewing 1 – ${shown} of ${CLIENTS.length} results` : "Viewing 0 results";
}

function bindDeleteClient(root) {
  let pendingName = "";
  const dialog = () => root.querySelector("[data-sessions-delete-client]");

  const closeDelete = () => {
    const modal = dialog();
    if (!modal) return;
    const finish = () => {
      modal.classList.remove("is-closing");
      modal.hidden = true;
      pendingName = "";
    };
    const mobile = window.matchMedia("(max-width: 768px)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (modal.hidden || !mobile || reduce || modal.classList.contains("is-closing")) {
      finish();
      return;
    }
    const panel = modal.querySelector(".sessions-modal");
    modal.classList.add("is-closing");
    panel?.addEventListener(
      "animationend",
      (event) => {
        if (event.target === panel) finish();
      },
      { once: true },
    );
    window.setTimeout(finish, 400);
  };

  const confirmDelete = async () => {
    if (!pendingName) return;
    try {
      await removeClient(pendingName);
    } catch (error) {
      const note = dialog()?.querySelector(".sessions-modal__body");
      if (note) note.textContent = error.message || "Couldn’t delete the client.";
      return;
    }
    refreshClients(root);
    const profile = root.querySelector("[data-sessions-client-profile]");
    const scrim = root.querySelector("[data-sessions-client-profile-scrim]");
    closeDelete();
    showToast("Client deleted");
    await setSessionsSurfaceDrawerOpen({ drawer: profile, scrim, open: false });
  };

  root.addEventListener("click", (event) => {
    const action = event.target.closest("[data-sessions-client-action='delete']");
    if (action) {
      pendingName = root.querySelector("[data-sessions-client-profile] .sessions-client-card__name")?.textContent.trim() || "";
      const modal = dialog();
      const note = modal?.querySelector(".sessions-modal__body");
      if (note) note.textContent = "Are you sure? This action cannot be undone.";
      if (pendingName && modal) modal.hidden = false;
      return;
    }

    if (!dialog() || dialog().hidden) return;
    if (event.target.closest("[data-sessions-delete-confirm]")) {
      confirmDelete();
      return;
    }
    if (event.target.closest("[data-sessions-delete-cancel]")) closeDelete();
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !dialog() || dialog().hidden) return;
    event.stopPropagation();
    closeDelete();
  }, true);
}

let clientQuery = "";
let clientSort = "";

function clientMatches(client, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const compact = (value) => value.toLowerCase().replace(/\s/g, "");
  return (
    client.name.toLowerCase().includes(q) ||
    client.email.toLowerCase().includes(q) ||
    compact(client.phone).includes(compact(q))
  );
}

function visibleClients() {
  const rows = CLIENTS.filter((client) => clientMatches(client, clientQuery));
  return clientSort ? sortClients(rows, clientSort) : rows;
}

function sortClients(rows, value) {
  const next = [...rows];
  const firstName = (row) => row.name.split(" ")[0];
  const created = (row) => Date.parse(row.createdOn);

  if (value === "first-name-az") next.sort((a, b) => firstName(a).localeCompare(firstName(b)));
  if (value === "first-name-za") next.sort((a, b) => firstName(b).localeCompare(firstName(a)));
  if (value === "created-oldest") next.sort((a, b) => created(a) - created(b));
  if (value === "created-newest") next.sort((a, b) => created(b) - created(a));
  return next;
}

function setMobileMenuOpen(device, open) {
  device.classList.toggle("is-open", open);
  const toggle = device.querySelector("[data-mobile-menu-toggle]");
  if (toggle) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute(
      "aria-label",
      open
        ? toggle.dataset.closeLabel || "Close menu"
        : toggle.dataset.menuLabel || "Open menu",
    );
  }
  device
    .querySelector("[data-mobile-menu-panel]")
    ?.setAttribute("aria-hidden", String(!open));
}

function bindMobileMenu(root) {
  root.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-mobile-menu-toggle]");
    if (toggle) {
      event.preventDefault();
      const device = toggle.closest(".mobile-menu-device");
      if (!device) return;
      setMobileMenuOpen(device, toggle.getAttribute("aria-expanded") !== "true");
      return;
    }

    if (
      event.target.classList?.contains("mobile-menu-device") &&
      event.target.classList.contains("is-open")
    ) {
      setMobileMenuOpen(event.target, false);
    }
  });

  const mobileQuery = window.matchMedia("(max-width: 768px)");
  mobileQuery.addEventListener("change", (event) => {
    if (event.matches) return;
    root.querySelectorAll(".mobile-menu-device.is-open").forEach((device) => {
      setMobileMenuOpen(device, false);
    });
  });
}
