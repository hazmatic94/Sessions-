import { renderGhostButton, renderSessionsButton } from "/ds/src/components/button/button.js";
import { renderSessionsInput } from "/ds/src/components/input/input.js";
import { renderSessionsHourBooking } from "/ds/src/components/patterns/hourBooking.js";
import { formatHourBookingTimeRange, resolveHourTime } from "/ds/src/components/patterns/hourTime.js";
import { addNavigatorDays, formatNavigatorDate } from "/ds/src/components/patterns/navigator.js";
import { renderSessionsSurface } from "/ds/src/components/patterns/surface.js";
import { escapeHtml } from "/ds/src/utils.js";
import { appointmentsForStaffDay } from "/src/data/appointments.js";
import { availabilityIssue, shiftBounds } from "/src/data/availability.js";
import { addBlockedTime, blockedTimesForStaffDay, removeBlockedTime } from "/src/data/blockedTimes.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";
import { showToast } from "/src/components/toast.js";

/** Blocked-time drag: anchor is pointerdown; only extend forward through open 15-min slots. */
export function blockRangeFromAnchor(anchor, end, unavailable) {
  let to = anchor;
  while (to <= Math.max(anchor, end) && !unavailable(to)) to += 15;
  return { from: anchor, to };
}

{
  const unavailable = (minute) => minute >= 45;
  const range = blockRangeFromAnchor(0, 60, unavailable);
  if (range.from !== 0 || range.to !== 45) throw new Error("blockRangeFromAnchor");
  const up = blockRangeFromAnchor(645, 630, () => false);
  if (up.from !== 645 || up.to !== 660) throw new Error("blockRangeFromAnchor up");
}

function staffNames(scope) {
  const row = scope?.querySelector(".calendar-hour");
  return row ? [...row.querySelectorAll("[data-calendar-staff]")].map((column) => column.dataset.calendarStaff) : [];
}

function slotMinutes(slot) {
  const column = slot.closest("[data-sessions-hour-column]");
  return Number(column?.dataset.hour) * 60 + Number(slot.dataset.minute);
}

function slotFromPoint(x, y) {
  for (const node of document.elementsFromPoint(x, y)) {
    const slot = node.closest?.(".sessions-hour-column__slot");
    if (slot) return slot;
  }
  return null;
}

function paintTargets(span, preferredStaff) {
  const date = span.dataset.calendarSpan;
  const yesterday = addNavigatorDays(date, -1);
  const cache = new Map();
  span.querySelectorAll(".sessions-hour-column__slot").forEach((slot) => {
    const column = slot.closest("[data-sessions-hour-column]");
    const staffName = column?.dataset.calendarStaff ?? "";
    if (!staffName || (preferredStaff && staffName !== preferredStaff) || slot.dataset.outsideHours === "true") {
      slot.classList.remove("is-block-target");
      return;
    }
    if (!cache.has(staffName)) {
      cache.set(staffName, {
        bounds: shiftBounds(staffName, date),
        appointments: [...appointmentsForStaffDay(date, staffName), ...appointmentsForStaffDay(yesterday, staffName)],
        blocks: [...blockedTimesForStaffDay(date, staffName), ...blockedTimesForStaffDay(yesterday, staffName)],
      });
    }
    const { bounds, appointments, blocks } = cache.get(staffName);
    const start = slotMinutes(slot);
    const open = bounds && start >= bounds.start && start + 15 <= bounds.end && !availabilityIssue(
      { date, staffName, hour: Math.floor(start / 60), minute: start % 60, durationMinutes: 15 },
      appointments,
      blocks,
    );
    slot.classList.toggle("is-block-target", open);
  });
}

export function renderBlockedTimesLayer(staff, date) {
  const blocks = staff
    .flatMap((person, index) =>
      blockedTimesForStaffDay(date, person.name).map((block) => {
        const start = block.hour * 60 + block.minute;
        const booking = renderSessionsHourBooking({
          time: formatHourBookingTimeRange(block.hour, block.minute, block.durationMinutes),
          customerName: "Blocked time",
          serviceType: block.title?.trim() ?? "",
        });
        return `<div class="calendar-block" data-calendar-block="${block.id}" style="--appt-start: ${start}; --appt-duration: ${block.durationMinutes}; --appt-staff-index: ${index}">${booking}</div>`;
      }),
    )
    .join("");
  return `<div class="calendar-blocks">${blocks}</div>`;
}

export function formatBlockDuration(minutes) {
  const span = Math.max(0, Number(minutes) || 0);
  if (span < 60) return `${span} min duration`;
  const hours = Math.floor(span / 60);
  const rest = span % 60;
  const hourLabel = `${hours} hr`;
  return rest ? `${hourLabel} ${rest} min duration` : `${hourLabel} duration`;
}

function savedBlockLabel(hour, minute, durationMinutes) {
  const start = resolveHourTime(hour, minute);
  const endTotal = hour * 60 + minute + durationMinutes;
  const end = endTotal >= 24 * 60
    ? { time: "12:00" }
    : resolveHourTime(Math.floor(endTotal / 60) % 24, endTotal % 60);
  return `${start.time} - ${end.time} Blocked time`;
}

{
  if (formatBlockDuration(15) !== "15 min duration") throw new Error("formatBlockDuration");
  if (formatBlockDuration(90) !== "1 hr 30 min duration") throw new Error("formatBlockDuration");
  if (savedBlockLabel(13, 15, 15) !== "1:15 - 1:30 Blocked time") throw new Error("savedBlockLabel");
}

function timeLabel(minutes) {
  if (minutes >= 24 * 60) return "12:00 am";
  return resolveHourTime(Math.floor(minutes / 60), minutes % 60).labelSpaced;
}

function option(value, label) {
  return `<option value="${escapeHtml(String(value))}">${escapeHtml(label)}</option>`;
}

export function renderCalendarBlockEditor() {
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-edit__back",
  }).replace("<button ", '<button type="button" data-calendar-block-edit-back ');
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close blocked time",
    className: "sessions-surface-close",
  }).replace("<button ", '<button type="button" data-calendar-block-edit-back ');
  const title = renderSessionsInput({
    label: "Title (Optional)",
    placeholder: "",
    name: "title",
    id: "calendar-block-edit-title",
    fullWidth: true,
  });
  const save = renderSessionsButton({
    variant: "primary",
    label: "Save",
    type: "submit",
    fullWidth: true,
  });
  const form = `<form id="calendar-block-edit-form" class="calendar-block-edit__form" data-calendar-block-edit-form>${title}<label class="sessions-input sessions-input--full-width calendar-block-edit__select"><span class="sessions-input__label">Date</span><span class="sessions-input__control"><select class="sessions-input__field" name="date"></select></span></label><div class="calendar-block-edit__times"><label class="sessions-input sessions-input--full-width calendar-block-edit__select"><span class="sessions-input__label">Start time</span><span class="sessions-input__control"><select class="sessions-input__field" name="start"></select></span></label><label class="sessions-input sessions-input--full-width calendar-block-edit__select"><span class="sessions-input__label">End time</span><span class="sessions-input__control"><select class="sessions-input__field" name="end"></select></span></label><p class="calendar-block-edit__duration" data-calendar-block-edit-duration></p></div><label class="sessions-input sessions-input--full-width calendar-block-edit__select"><span class="sessions-input__label">Team member</span><span class="sessions-input__control"><select class="sessions-input__field" name="staff"></select></span></label></form>`;
  const error = '<p role="alert" data-calendar-block-error hidden></p>';
  const page = `<div class="calendar-block-edit__page"><div class="calendar-block-edit__nav sessions-client-edit__nav">${back}</div><div class="calendar-block-edit__intro"><h3 class="calendar-block-edit__title" id="calendar-block-edit-heading">Add blocked time</h3><p class="calendar-block-edit__subtitle">Block time on the calendar so clients cannot book.</p></div>${form}<div class="calendar-block-edit__save">${error}${save.replace("<button ", '<button form="calendar-block-edit-form" ')}</div></div>`;

  return `<div class="sessions-surface-scrim" data-calendar-block-edit-scrim hidden></div><div class="calendar-block-edit sessions-surface-drawer is-sessions-inner-page" data-calendar-block-edit role="dialog" aria-modal="true" aria-labelledby="calendar-block-edit-heading" hidden>${close}${renderSessionsSurface({ children: page })}</div>`;
}

export function bindCalendarBlockedTime(root) {
  const stage = () => root.querySelector(".calendar-stage");
  const banner = () => root.querySelector("[data-calendar-block-banner]");
  let drag = null;
  let ignoreBlockClick = false;
  let pending = false;

  const blocking = () => stage()?.classList.contains("is-blocking") === true;

  const editor = () => root.querySelector("[data-calendar-block-edit]");
  const editorScrim = () => root.querySelector("[data-calendar-block-edit-scrim]");
  const editorForm = () => root.querySelector("[data-calendar-block-edit-form]");
  const editorOpen = () => editor()?.hidden === false;

  function clearChip(name) {
    root.querySelector(`[data-calendar-block-${name}]`)?.remove();
  }

  function showChip(name, date, staffName, from, to) {
    const span = root.querySelector(`[data-calendar-span="${date}"]`);
    const index = staffNames(span).indexOf(staffName);
    if (index < 0 || to <= from) return clearChip(name);
    const attr = `data-calendar-block-${name}`;
    let node = root.querySelector(`[${attr}]`);
    if (!node) {
      node = document.createElement("div");
      node.className = name === "hover" ? "calendar-block calendar-block-preview" : "calendar-block calendar-block-selected";
      node.setAttribute(attr, "");
    }
    if (node.parentElement !== span) span.append(node);
    node.hidden = false;
    node.style.setProperty("--appt-start", String(from));
    node.style.setProperty("--appt-duration", String(to - from));
    node.style.setProperty("--appt-staff-index", String(index));
    node.innerHTML = renderSessionsHourBooking({
      time: formatHourBookingTimeRange(Math.floor(from / 60), from % 60, to - from),
      customerName: "Blocked time",
      serviceType: "",
    });
  }

  function closeEditor() {
    if (pending) return;
    const drawer = editor();
    if (!drawer || drawer.hidden) {
      clearChip("selected");
      return;
    }
    setSessionsSurfaceDrawerOpen({
      drawer,
      scrim: editorScrim(),
      open: false,
      hideScrimOnMobile: true,
    });
    clearChip("selected");
  }

  function showBanner(message) {
    const heading = banner()?.querySelector("h3");
    if (!heading) return;
    const preferred = root.dataset.calendarBlockPreferredStaff;
    heading.textContent = message || (preferred ? `Select a time to block for ${preferred}` : "Select a time to block");
  }

  // Scrolling inserts new days without firing a navigator-date event.
  const days = new MutationObserver((records) => {
    for (const { addedNodes } of records) {
      for (const span of addedNodes) {
        if (span.matches?.("[data-calendar-span]")) paintTargets(span, root.dataset.calendarBlockPreferredStaff);
      }
    }
  });

  function setBlocking(on) {
    if (pending) return;
    stage()?.classList.toggle("is-blocking", on);
    const bar = banner();
    if (bar) bar.hidden = !on;
    if (on) {
      const preferred = root.dataset.calendarBlockPreferredStaff;
      if (preferred && !staffNames(root).includes(preferred)) {
        const member = [...root.querySelectorAll("[data-sessions-team-member]")]
          .find((input) => input.dataset.sessionsTeamMember === preferred);
        if (member && !member.checked) member.click();
      }
      showBanner();
      root.querySelectorAll("[data-calendar-span]").forEach((span) => paintTargets(span, preferred));
      days.observe(root.querySelector("#hour-column"), { childList: true });
    } else {
      days.disconnect();
      delete root.dataset.calendarBlockPreferredStaff;
      root.querySelectorAll(".is-block-target").forEach((slot) => slot.classList.remove("is-block-target"));
      clearChip("hover");
      closeEditor();
      drag = null;
      ignoreBlockClick = false;
    }
  }

  function showError(message = "") {
    const error = root.querySelector("[data-calendar-block-error]");
    error.textContent = message;
    error.hidden = !message;
  }

  function paintDuration() {
    const form = editorForm();
    const label = root.querySelector("[data-calendar-block-edit-duration]");
    const save = editor()?.querySelector(".calendar-block-edit__save .sessions-button");
    if (!form || !label) return 0;
    const duration = Number(form.elements.end.value) - Number(form.elements.start.value);
    label.textContent = duration > 0 ? formatBlockDuration(duration) : "";
    if (save) save.disabled = pending || duration <= 0;
    return duration;
  }

  function openEditor({ date, staffName, from, to }) {
    const form = editorForm();
    const drawer = editor();
    if (!form || !drawer) return;
    clearChip("hover");
    showChip("selected", date, staffName, from, to);
    showError();
    form.elements.date.innerHTML = Array.from({ length: 36 }, (_, index) => addNavigatorDays(date, index - 14))
      .map((value) => option(value, formatNavigatorDate(value)))
      .join("");
    form.elements.date.value = date;
    form.elements.start.innerHTML = Array.from({ length: (24 * 60) / 15 }, (_, index) => index * 15)
      .map((value) => option(value, timeLabel(value)))
      .join("");
    form.elements.end.innerHTML = Array.from({ length: (24 * 60) / 15 }, (_, index) => (index + 1) * 15)
      .map((value) => option(value, timeLabel(value)))
      .join("");
    form.elements.start.value = String(from);
    form.elements.end.value = String(to);
    form.elements.staff.innerHTML = staffNames(root).map((name) => option(name, name)).join("");
    form.elements.staff.value = staffName;
    form.elements.title.value = "";
    paintDuration();
    setSessionsSurfaceDrawerOpen({
      drawer,
      scrim: editorScrim(),
      open: true,
      hideScrimOnMobile: true,
    });
  }

  root.addEventListener("sessions:block-time", () => setBlocking(true));
  root.addEventListener("click", (event) => {
    if (blocking()) return;
    const action = event.target.closest("[data-sessions-slot-action]");
    if (action?.dataset.sessionsSlotAction !== "blocked") return;
    if (event.target.closest("[data-sessions-slot-menu-popover].is-add, [data-sessions-slot-menu-sheet].is-add")) {
      return;
    }
    setBlocking(true);
  });

  root.addEventListener("click", async (event) => {
    if (event.target.closest("[data-calendar-block-cancel]")) {
      event.preventDefault();
      setBlocking(false);
      return;
    }
    if (!blocking() || pending || editorOpen() || ignoreBlockClick) return;
    const block = event.target.closest("[data-calendar-block]");
    if (!block) return;
    event.preventDefault();
    event.stopPropagation();
    pending = true;
    showBanner("Removing blocked time…");
    try {
      await removeBlockedTime(block.dataset.calendarBlock);
    } catch (error) {
      showBanner(error.message || "Couldn’t remove blocked time.");
      return;
    } finally {
      pending = false;
    }
    showBanner();
    showToast("Blocked time removed");
    root.dispatchEvent(new CustomEvent("sessions:appointments-changed", { bubbles: true }));
  });

  root.addEventListener(
    "click",
    (event) => {
      if (!blocking()) return;
      if (!event.target.closest(".sessions-hour-column__slot")) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );

  root.addEventListener("pointerdown", (event) => {
    if (!blocking() || pending || drag || editorOpen() || event.button !== 0) return;
    const slot = event.target.closest(".sessions-hour-column__slot");
    if (!slot?.classList.contains("is-block-target")) return;
    event.preventDefault();
    const span = slot.closest("[data-calendar-span]");
    const date = span.dataset.calendarSpan;
    const staffName = slot.closest("[data-sessions-hour-column]")?.dataset.calendarStaff ?? "";
    const start = slotMinutes(slot);
    const targets = span.querySelectorAll(`[data-calendar-staff="${CSS.escape(staffName)}"] .is-block-target`);
    const open = new Set([...targets].map(slotMinutes));
    ignoreBlockClick = true;
    drag = { date, staffName, open, start, to: start + 15, pointerId: event.pointerId };
    slot.setPointerCapture?.(event.pointerId);
    clearChip("hover");
    showChip("selected", date, staffName, start, start + 15);
  });

  root.addEventListener("pointermove", (event) => {
    if (drag && event.pointerId === drag.pointerId) {
      const slot = slotFromPoint(event.clientX, event.clientY);
      const column = slot?.closest("[data-sessions-hour-column]");
      if (column?.dataset.calendarStaff !== drag.staffName ||
          slot.closest("[data-calendar-span]")?.dataset.calendarSpan !== drag.date) return;
      drag.to = blockRangeFromAnchor(drag.start, slotMinutes(slot), (minute) => !drag.open.has(minute)).to;
      showChip("selected", drag.date, drag.staffName, drag.start, drag.to);
      return;
    }
    if (!blocking() || pending || drag || editorOpen() || event.buttons !== 0) return;
    const slot = event.target.closest?.(".sessions-hour-column__slot");
    if (!slot?.classList.contains("is-block-target")) {
      clearChip("hover");
      return;
    }
    const staffName = slot.closest("[data-sessions-hour-column]")?.dataset.calendarStaff ?? "";
    const start = slotMinutes(slot);
    showChip("hover", slot.closest("[data-calendar-span]").dataset.calendarSpan, staffName, start, start + 15);
  });

  root.addEventListener("pointerup", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { date, staffName, start, to } = drag;
    drag = null;
    setTimeout(() => {
      ignoreBlockClick = false;
    }, 0);
    if (to <= start) return clearChip("selected");
    openEditor({ date, staffName, from: start, to });
  });

  root.addEventListener("pointercancel", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    ignoreBlockClick = false;
    clearChip("selected");
  });

  root.addEventListener("pointerleave", (event) => {
    if (event.target !== root || drag) return;
    clearChip("hover");
  });

  root.addEventListener("change", (event) => {
    const form = editorForm();
    if (!form || pending || !form.contains(event.target)) return;
    showError();
    paintDuration();
    const { date, staff, start, end } = form.elements;
    showChip("selected", date.value, staff.value, Number(start.value), Number(end.value));
  });

  root.addEventListener("submit", async (event) => {
    const form = editorForm();
    if (!form || event.target !== form) return;
    event.preventDefault();
    if (pending || !blocking() || !editorOpen() || editor().classList.contains("is-closing")) return;
    const { date, staff, start, end, title } = form.elements;
    if (!start.value || !end.value || Number(end.value) <= Number(start.value)) {
      showError("Choose an end time after the start time.");
      return;
    }
    showError();
    pending = true;
    const drawer = editor();
    const controls = drawer.querySelectorAll("input, select, button");
    drawer.setAttribute("aria-busy", "true");
    controls.forEach((control) => { control.disabled = true; });
    try {
      await addBlockedTime({
        date: date.value,
        staffName: staff.value,
        start: Number(start.value),
        duration: Number(end.value) - Number(start.value),
        title: title.value.trim(),
      });
    } catch (error) {
      showError(error.message || "Couldn’t save blocked time.");
      return;
    } finally {
      pending = false;
      controls.forEach((control) => { control.disabled = false; });
      drawer.removeAttribute("aria-busy");
      paintDuration();
    }
    setBlocking(false);
    showToast("Time blocked");
    root.dispatchEvent(new CustomEvent("sessions:appointments-changed", { bubbles: true }));
  });

  root.addEventListener("click", (event) => {
    if (!event.target.closest("[data-calendar-block-edit-back], [data-calendar-block-edit-scrim]")) return;
    event.preventDefault();
    closeEditor();
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (editorOpen()) {
      closeEditor();
      return;
    }
    if (blocking()) setBlocking(false);
  });
}
