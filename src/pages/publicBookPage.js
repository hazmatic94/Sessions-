import { renderSessionsButton } from "/ds/src/components/button/button.js";
import { renderSessionsInput } from "/ds/src/components/input/input.js";
import { escapeHtml } from "/ds/src/utils.js";
import {
  bookingSlugFromPath,
  fetchPublicBookingCatalog,
  submitPublicBooking,
} from "/src/data/publicBooking.js";

function startsAtIso(date, hour, minute) {
  const value = String(date || "").trim();
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();
}

function timeOptions() {
  const rows = [];
  for (let hour = 9; hour <= 18; hour += 1) {
    for (const minute of [0, 15, 30, 45]) {
      if (hour === 18 && minute > 0) break;
      const value = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat("en-AU", {
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(2026, 0, 1, hour, minute));
      rows.push({ value, label });
    }
  }
  return rows;
}

function renderSelect(name, label, options, { required = true } = {}) {
  const opts = options
    .map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`)
    .join("");
  return `<label class="sessions-input sessions-input--full-width">
    <span class="sessions-input__label">${escapeHtml(label)}</span>
    <span class="sessions-input__control"><select class="sessions-input__field" name="${escapeHtml(name)}"${required ? " required" : ""}>${opts}</select></span>
  </label>`;
}

function renderBookForm(catalog) {
  const staffOptions = (catalog.staff || []).map((row) => ({ value: row.id, label: row.name }));
  const serviceOptions = (catalog.services || []).map((row) => ({
    value: row.id,
    label: `${row.name} · ${Math.round((row.durationMinutes || 30) / 15) * 15} min`,
  }));
  if (!staffOptions.length || !serviceOptions.length) {
    return `<main class="book-screen"><section class="book-panel"><h1 class="book-panel__title">${escapeHtml(catalog.name)}</h1><p class="book-panel__lead">Online booking isn’t available yet. Check back soon.</p></section></main>`;
  }
  const date = renderSessionsInput({
    id: "book-date",
    name: "date",
    type: "date",
    label: "Date",
    fullWidth: true,
  });
  const name = renderSessionsInput({
    id: "book-name",
    name: "customerName",
    label: "Your name",
    placeholder: "Name",
    fullWidth: true,
  });
  const email = renderSessionsInput({
    id: "book-email",
    name: "customerEmail",
    type: "email",
    label: "Email",
    placeholder: "you@example.com",
    fullWidth: true,
  });
  const phone = renderSessionsInput({
    id: "book-phone",
    name: "customerPhone",
    type: "tel",
    label: "Phone",
    placeholder: "Mobile",
    fullWidth: true,
  });
  const submit = renderSessionsButton({ variant: "primary", label: "Book appointment", fullWidth: true, type: "submit" });
  const times = renderSelect("time", "Time", timeOptions());
  const staff = renderSelect("staffId", "Staff", staffOptions);
  const service = renderSelect("serviceId", "Service", serviceOptions);
  const address = catalog.mobileOnly
    ? "Mobile &amp; online"
    : escapeHtml(catalog.address || "View shop details online");
  return `<main class="book-screen"><section class="book-panel"><div class="book-panel__intro"><h1 class="book-panel__title">${escapeHtml(catalog.name)}</h1><p class="book-panel__lead">${address}</p></div><form class="book-form" data-book-form novalidate>${name}${email}${phone}${staff}${service}${date}${times}${submit}<p class="book-form__note" data-book-status hidden role="status"></p></form></section></main>`;
}

export async function mountPublicBookPage(root) {
  const slug = bookingSlugFromPath();
  root.innerHTML = `<main class="book-screen"><p class="book-panel__lead">Loading…</p></main>`;
  if (!slug) {
    root.innerHTML = `<main class="book-screen"><section class="book-panel"><h1 class="book-panel__title">Shop not found</h1></section></main>`;
    return;
  }
  let catalog = null;
  try {
    catalog = await fetchPublicBookingCatalog(slug);
  } catch {
    catalog = null;
  }
  if (!catalog) {
    root.innerHTML = `<main class="book-screen"><section class="book-panel"><h1 class="book-panel__title">Shop not found</h1><p class="book-panel__lead">This booking link may be wrong or the shop turned off online booking.</p></section></main>`;
    return;
  }
  root.innerHTML = renderBookForm(catalog);
  const form = root.querySelector("[data-book-form]");
  const status = root.querySelector("[data-book-status]");
  const dateInput = form?.querySelector("#book-date");
  if (dateInput) {
    const today = new Date();
    dateInput.min = today.toISOString().slice(0, 10);
  }
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const time = String(data.get("time") || "");
    const [hour, minute] = time.split(":").map(Number);
    const startsAtIsoValue = startsAtIso(data.get("date"), hour, minute);
    if (!startsAtIsoValue) {
      if (status) {
        status.hidden = false;
        status.textContent = "Choose a date and time.";
      }
      return;
    }
    if (status) status.hidden = true;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await submitPublicBooking({
        slug,
        staffId: data.get("staffId"),
        serviceId: data.get("serviceId"),
        customerName: data.get("customerName"),
        customerEmail: data.get("customerEmail"),
        customerPhone: data.get("customerPhone"),
        startsAtIso: startsAtIsoValue,
      });
      root.innerHTML = `<main class="book-screen"><section class="book-panel book-panel--done"><h1 class="book-panel__title">You’re booked</h1><p class="book-panel__lead">We sent your appointment to ${escapeHtml(catalog.name)}. See you soon.</p></section></main>`;
    } catch (error) {
      if (status) {
        status.hidden = false;
        status.textContent = error instanceof Error ? error.message : "Could not book that time";
      }
      if (submit) submit.disabled = false;
    }
  });
}