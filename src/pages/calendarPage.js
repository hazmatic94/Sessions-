import {
  renderMobileMenu,
  renderSessionsLeftRail,
  renderTopNav,
  setupSessionsProfileMenu,
} from "/ds/src/components/navigation/index.js";
import { applySessionsCalendarSelection, renderSessionsCalendar } from "/ds/src/components/calendar/calendar.js";
import { renderSessionsAvatar } from "/ds/src/components/avatar/avatar.js";
import { escapeHtml } from "/ds/src/utils.js";
import { renderSessionsCloseButton } from "/ds/src/components/button/button.js";
import { renderSessionsModal } from "/ds/src/components/modal/modal.js";
import { setupSessionsCalendars } from "/ds/src/components/calendar/interactions.js";
import {
  formatCalendarHeaderMobileDate,
  renderSessionsCalendarHeaderRow,
  setupSessionsTeamMenus,
} from "/ds/src/components/patterns/calendarHeaderRow.js";
import { renderSessionsCalendarDayHeader } from "/ds/src/components/patterns/calendarDayHeader.js";
import { renderSessionsStaffDayBoard } from "/ds/src/components/patterns/staffDayBoard.js";
import {
  addNavigatorDays,
  formatNavigatorDate,
  parseNavigatorDate,
  setupSessionsNavigators,
  toNavigatorDateValue,
} from "/ds/src/components/patterns/navigator.js";
import {
  renderSessionsCurrentTimeIndicator,
  setupSessionsCurrentTimeIndicators,
} from "/ds/src/components/patterns/currentTimeIndicator.js";
import { renderSessionsHourColumn } from "/ds/src/components/patterns/hourColumn.js";
import { renderSessionsHourBooking } from "/ds/src/components/patterns/hourBooking.js";
import { formatHourBookingLabel, formatHourBookingTimeRange } from "/ds/src/components/patterns/hourTime.js";
import { setupSessionsSlotMenus } from "/ds/src/components/patterns/slotMenu.js";
import { renderSessionsHourLabel } from "/ds/src/components/patterns/hourLabel.js";
import { HOUR_COUNT } from "/ds/src/components/patterns/hourTime.js";
import {
  renderSessionsStaffHeader,
  setupSessionsStaffHeaders,
} from "/ds/src/components/patterns/staffHeader.js";
import { linkPrimaryNav } from "/src/components/primaryNav.js";
import { renderLoadingSkeleton } from "/src/components/pageWrapper.js";
import { appointmentsForStaffDay, loadShopAppointments } from "/src/data/appointments.js";
import { blockedTimesForStaffDay, loadShopBlockedTimes } from "/src/data/blockedTimes.js";
import { listTeam, loadShopTeam } from "/src/data/team.js";
import { loadShopClients } from "/src/data/clients.js";
import { loadShopServices } from "/src/data/services.js";
import {
  renderCalendarAppointmentHoverHost,
  renderCalendarAppointmentsLayer,
  setupCalendarAppointmentHovers,
} from "/src/pages/calendarAppointments.js?v=calfast5";
import { bindCalendarBlockedTime, renderBlockedTimesLayer, renderCalendarBlockEditor } from "/src/pages/calendarBlockedTime.js?v=block3";
import { tenantLocalKey } from "/src/data/tenantScope.js";
import { loadAuthSession } from "/src/data/supabaseAuth.js";
import { memberColor, SHIFT_TEAM, shiftLabel, shiftOn, tintMemberAvatar } from "/src/pages/shiftStore.js";
import { boundsForShift, fitsShift } from "/src/data/availability.js";

function calendarStaff() {
  const team = listTeam();
  if (loadAuthSession()) return team;
  return team.length ? team : SHIFT_TEAM;
}

const navOptions = {
  href: "/",
  ariaLabel: "Sessions home",
};

function outsideMinutesForHour(block, hour) {
  const bounds = boundsForShift(block);
  return [0, 15, 30, 45].filter((minute) => !fitsShift(bounds, hour * 60 + minute, 15));
}

function renderTimeOffLayer(shifts) {
  const chips = shifts.flatMap((block, index) => {
    if (!block || block.kind !== "time-off" || block.start == null || block.end == null) return [];
    const duration = block.end - block.start;
    if (duration <= 0) return [];
    const booking = renderSessionsHourBooking({
      time: formatHourBookingTimeRange(Math.floor(block.start / 60), block.start % 60, duration),
      customerName: "Time off",
    });
    return `<div class="calendar-block calendar-time-off" style="--appt-start: ${block.start}; --appt-duration: ${duration}; --appt-staff-index: ${index}">${booking}</div>`;
  }).join("");
  return chips ? `<div class="calendar-blocks">${chips}</div>` : "";
}

function isDayView(root) {
  const stage = root.querySelector(".calendar-stage");
  return !stage?.classList.contains("is-view-3day") && !stage?.classList.contains("is-view-week");
}

function renderDaySpan(staff, date) {
  const shifts = staff.map(({ name }) => shiftOn(name, date));
  const colors = staff.map(({ name }) => memberColor(name));
  const hours = Array.from({ length: HOUR_COUNT }, (_, hour) => {
    const columns = staff.map((person, index) => {
      const column = renderSessionsHourColumn({
        hour,
        outsideMinutes: outsideMinutesForHour(shifts[index], hour),
      });
      return column
        .replace("<div ", `<div style="--member-color: ${colors[index]}" `)
        .replace(
          "data-sessions-hour-column",
          () => `data-sessions-hour-column data-calendar-staff="${escapeHtml(person.name)}"`,
        );
    }).join("");
    return `<div class="calendar-hour">${renderSessionsHourLabel({ hour, minute: 0 })}${columns}</div>`;
  }).join("");
  const now = date === toNavigatorDateValue(new Date()) ? renderSessionsCurrentTimeIndicator() : "";
  return `<section class="calendar-day-span" data-calendar-span="${date}">${hours}${renderCalendarAppointmentsLayer(staff, date)}${renderBlockedTimesLayer(staff, date)}${renderTimeOffLayer(shifts)}${now}</section>`;
}

function gridTop(root) {
  const header = root.querySelector("#staff-header");
  if (header && !header.hidden && header.getBoundingClientRect().height > 0) {
    return header.getBoundingClientRect().bottom;
  }
  const scroller = calendarDayScroller(root);
  return scroller ? scroller.getBoundingClientRect().top : 0;
}

function dayAtScrollerTop(root) {
  const line = gridTop(root);
  const spans = [...root.querySelectorAll("[data-calendar-span]")];
  let current = spans[0] || null;
  for (const span of spans) {
    if (span.getBoundingClientRect().top <= line + 1) current = span;
  }
  return current;
}

function dayScrollAnchor(root) {
  const span = dayAtScrollerTop(root);
  if (!span) return null;
  return {
    date: span.dataset.calendarSpan,
    into: gridTop(root) - span.getBoundingClientRect().top,
  };
}

function scrollDayInto(root, date, into = 0) {
  const scroller = calendarDayScroller(root);
  const span = root.querySelector(`[data-calendar-span="${date}"]`);
  if (!scroller || !span) return;
  scroller.scrollTop += span.getBoundingClientRect().top + into - gridTop(root);
  // A jump to midnight may not fire a scroll event; late hours may hit the end of the day.
  if (scroller.scrollTop <= 0 || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1) {
    extendCalendarDays(root);
    scroller.scrollTop += span.getBoundingClientRect().top + into - gridTop(root);
  }
}

function extendCalendarDays(root) {
  if (!isDayView(root)) return;
  const scroller = calendarDayScroller(root);
  const hours = root.querySelector("#hour-column");
  if (!scroller || !hours) return;
  let staff;
  let added = false;
  let guard = 0;
  while (guard++ < 6) {
    const spans = [...hours.querySelectorAll("[data-calendar-span]")];
    if (!spans.length) break;
    const first = spans[0];
    const last = spans[spans.length - 1];
    const viewTop = gridTop(root);
    const viewBottom = Math.min(scroller.getBoundingClientRect().bottom, window.innerHeight);
    if (first.getBoundingClientRect().top > viewTop - 720) {
      staff ??= visibleStaff(root);
      first.insertAdjacentHTML("beforebegin", renderDaySpan(staff, addNavigatorDays(first.dataset.calendarSpan, -1)));
      const grew = first.previousElementSibling?.offsetHeight ?? 0;
      if (grew < 40) {
        hours.querySelector("[data-calendar-span]")?.remove();
        break;
      }
      scroller.scrollTop += grew;
      added = true;
      continue;
    }
    if (last.getBoundingClientRect().bottom < viewBottom + 720) {
      staff ??= visibleStaff(root);
      last.insertAdjacentHTML("afterend", renderDaySpan(staff, addNavigatorDays(last.dataset.calendarSpan, 1)));
      if ((hours.querySelector("[data-calendar-span]:last-child")?.offsetHeight ?? 0) < 40) {
        hours.querySelector("[data-calendar-span]:last-child")?.remove();
        break;
      }
      added = true;
      continue;
    }
    break;
  }
  if (added) {
    trimCalendarDays(root);
    placeCurrentTime(root);
    markTakenSlots(root);
  }
}

function trimCalendarDays(root) {
  const hours = root.querySelector("#hour-column");
  const scroller = calendarDayScroller(root);
  if (!hours || !scroller) return;
  let spans = [...hours.querySelectorAll("[data-calendar-span]")];
  while (spans.length > 9) {
    const current = dayAtScrollerTop(root);
    const index = Math.max(0, spans.indexOf(current));
    const dropFirst = index > spans.length - index - 1;
    const victim = dropFirst ? spans[0] : spans[spans.length - 1];
    if (!victim || victim === current) break;
    if (dropFirst) {
      const height = victim.getBoundingClientRect().height;
      victim.remove();
      scroller.scrollTop -= height;
    } else {
      victim.remove();
    }
    spans = [...hours.querySelectorAll("[data-calendar-span]")];
  }
}

function paintCalendarHours(root, { preserveScroll = false } = {}) {
  if (!isDayView(root)) return;
  const staff = visibleStaff(root);
  const date = calendarStartDate(root);
  const hours = root.querySelector("#hour-column");
  if (!hours) return;
  const scroller = calendarDayScroller(root);
  const scrollLeft = scroller?.scrollLeft ?? 0;
  const anchor = preserveScroll ? dayScrollAnchor(root) : null;
  const focus = anchor?.date || date;
  root.dataset.calendarExtending = "1";
  hours.innerHTML = renderDaySpan(staff, focus);
  if (scroller) scroller.scrollLeft = scrollLeft;
  if (anchor) scrollDayInto(root, anchor.date, anchor.into);
  else scrollCalendarToDate(root);
  root.dataset.calendarExtending = "";
  setupSessionsCurrentTimeIndicators(root);
  placeCurrentTime(root);
  markTakenSlots(root);
}

function markTakenSlots(root) {
  const takenFor = new Map();
  const occupy = (name, date, hour, minute, duration) => {
    const key = `${date}:${name}`;
    if (!takenFor.has(key)) takenFor.set(key, new Set());
    const start = Number(hour) * 60 + Number(minute);
    const end = start + Math.max(1, Number(duration) || 15);
    const minutes = takenFor.get(key);
    for (let at = start; at < end; at += 15) minutes.add(at);
  };
  root.querySelectorAll("[data-calendar-span]").forEach((span) => {
    const date = span.dataset.calendarSpan || "";
    span.querySelectorAll("[data-calendar-staff]").forEach((column) => {
      const name = column.dataset.calendarStaff || "";
      const key = `${date}:${name}`;
      if (!takenFor.has(key)) {
        appointmentsForStaffDay(date, name).forEach((row) => {
          if (String(row.status || "").toLowerCase() === "cancelled") return;
          occupy(name, date, row.hour, row.minute, row.durationMinutes);
        });
        blockedTimesForStaffDay(date, name).forEach((row) => {
          occupy(name, date, row.hour, row.minute, row.durationMinutes);
        });
      }
    });
    span.querySelectorAll(".sessions-hour-column__slot").forEach((slot) => {
      const column = slot.closest("[data-sessions-hour-column]");
      const name = column?.dataset.calendarStaff || "";
      const at = Number(column?.dataset.hour) * 60 + Number(slot.dataset.minute);
      slot.classList.toggle("is-taken", Boolean(takenFor.get(`${date}:${name}`)?.has(at)));
    });
  });
}

export function renderCalendarPage() {
  return `
    <div class="home-shell">
      <div id="mobile-nav" class="home-shell__mobile"></div>
      <div id="top-nav" class="home-shell__desktop"></div>
      <div class="home-shell__body">
        <div class="home-shell__rail" id="rail"></div>
        <div class="calendar-stage">
          <div class="calendar-block-banner" data-calendar-block-banner hidden>
            <h3 role="status">Select a time to block</h3>
            <button type="button" data-calendar-block-next hidden></button>
            ${renderSessionsCloseButton({ label: "Cancel", attributes: { "data-calendar-block-cancel": "" } })}
          </div>
          <div id="calendar-header"></div>
          <div id="calendar-days" hidden></div>
          <div class="calendar-board">
            <div id="staff-header"></div>
            <main class="home-shell__main">
              <div id="staff-days" class="sessions-staff-days" hidden></div>
              <div id="hour-column" class="calendar-hours"></div>
            </main>
          </div>
          <div data-sessions-slot-menu-mount></div>
          ${renderCalendarAppointmentHoverHost()}
          ${renderCalendarDayMenu()}
          ${renderCalendarStaffMenu()}
        </div>
      </div>
      ${renderCalendarDateSheet()}
      ${renderCalendarBlockEditor()}
    </div>
  `;
}

function renderCalendarDateSheet() {
  const modal = renderSessionsModal({
    bodyMarkup: `<div data-calendar-date-sheet-body></div>`,
    primaryLabel: "",
    secondaryLabel: "",
  }).replace(
    'role="dialog" aria-modal="true"',
    'role="dialog" aria-modal="true" aria-label="Choose a date"',
  );

  return `<div class="calendar-date-sheet" data-calendar-date-sheet hidden><button class="calendar-date-sheet__scrim" type="button" aria-label="Close"></button>${modal}</div>`;
}

function syncCalendarHeaderLayout(root) {
  const mobile = window.matchMedia("(max-width: 768px)").matches;
  root.querySelector(".sessions-calendar-header-row__layout--desktop")?.toggleAttribute("hidden", mobile);
  root.querySelector(".sessions-calendar-header-row__layout--mobile")?.toggleAttribute("hidden", !mobile);
}

function formatSlotSheetDate(dateValue) {
  const date = parseNavigatorDate(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getDate();
  const teen = day % 100;
  const suffix = teen >= 11 && teen <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th";
  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${weekday} ${month} ${day}${suffix}`;
}

function slotMenuSheet(root) {
  return root.querySelector("[data-sessions-slot-menu-sheet]");
}

function slotMenuStaffFromSelection(root) {
  const selected = root.querySelector(".sessions-hour-column__slot.is-selected");
  return selected?.closest("[data-sessions-hour-column]")?.dataset.calendarStaff?.trim() ?? "";
}

function ensureSlotMenuContextMarkup(root) {
  const panel = slotMenuSheet(root)?.querySelector(".sessions-menu-panel");
  if (!panel || panel.querySelector("[data-sessions-slot-menu-context]")) return;
  panel.insertAdjacentHTML(
    "afterbegin",
    `<div class="sessions-team-sheet sessions-slot-menu__sheet" data-sessions-slot-menu-context hidden><div data-sessions-slot-menu-avatar></div><p class="sessions-team-sheet__name" data-sessions-slot-menu-name></p><p class="sessions-team-sheet__date" data-sessions-slot-menu-date></p></div>`,
  );
}

function paintSlotMenuHeader(root, { staffName = "", date = "", fromAdd = false } = {}) {
  ensureSlotMenuContextMarkup(root);
  const mobile = window.matchMedia("(max-width: 768px)").matches;
  const name = staffName || slotMenuStaffFromSelection(root);
  const dateValue = date || calendarStartDate(root);
  const member = name ? calendarStaff().find((person) => person.name === name) : null;

  root.querySelectorAll("[data-sessions-slot-menu-context]").forEach((context) => {
    const inPopover = Boolean(context.closest("[data-sessions-slot-menu-popover]"));
    const inSheet = Boolean(context.closest("[data-sessions-slot-menu-sheet]"));
    const show =
      !fromAdd &&
      Boolean(name) &&
      ((mobile && inSheet) || (!mobile && inPopover));

    if (!show) {
      context.hidden = true;
      return;
    }

    const avatarHost = context.querySelector("[data-sessions-slot-menu-avatar]");
    if (avatarHost) {
      avatarHost.innerHTML = renderSessionsAvatar({
        src: member?.avatarSrc,
        name,
        initial: name,
        size: mobile ? "medium" : "small",
      });
      tintMemberAvatar(avatarHost.querySelector(".sessions-avatar"), name);
    }
    const nameEl = context.querySelector("[data-sessions-slot-menu-name]");
    const dateEl = context.querySelector("[data-sessions-slot-menu-date]");
    if (nameEl) nameEl.textContent = name;
    if (dateEl) dateEl.textContent = inPopover && !mobile ? "" : formatSlotSheetDate(dateValue);
    context.hidden = false;
  });
}

function slotMenuTop(anchorTop, anchorBottom, menuHeight, viewHeight, gap = 8, margin = 8) {
  const below = anchorBottom + gap;
  const above = anchorTop - gap - menuHeight;
  const fitsBelow = below + menuHeight <= viewHeight - margin;
  const fitsAbove = above >= margin;
  const top = !fitsBelow && (fitsAbove || anchorTop > viewHeight - anchorBottom) ? above : below;
  const limit = Math.max(margin, viewHeight - menuHeight - margin);
  return Math.min(Math.max(margin, top), limit);
}

{
  if (slotMenuTop(700, 740, 160, 800) !== 532) throw new Error("slotMenuTop below");
  if (slotMenuTop(100, 140, 160, 800) !== 148) throw new Error("slotMenuTop above");
}

function placeSlotMenuInView(root) {
  const popover = root.querySelector("[data-sessions-slot-menu-popover]");
  if (!popover || popover.hidden) return;
  const anchor = popover.classList.contains("is-add")
    ? root.querySelector("[data-sessions-add-trigger]")
    : root.querySelector(".sessions-hour-column__slot.is-selected");
  if (!anchor) return;
  const box = anchor.getBoundingClientRect();
  const height = popover.offsetHeight;
  const width = popover.offsetWidth;
  const margin = 8;
  const center = Math.min(
    Math.max(box.left + box.width / 2, margin + width / 2),
    window.innerWidth - margin - width / 2,
  );
  popover.style.top = `${slotMenuTop(box.top, box.bottom, height, window.innerHeight)}px`;
  popover.style.left = `${center}px`;
}

function bindSlotMenuInView(root) {
  root.addEventListener("click", () => placeSlotMenuInView(root));
  window.addEventListener("resize", () => placeSlotMenuInView(root));
}

function bindSlotMenuHeader(root) {
  root.addEventListener("sessions:slot-menu-open", (event) => {
    paintSlotMenuHeader(root, event.detail);
    window.requestAnimationFrame(() => placeSlotMenuInView(root));
  });
}

export async function mountCalendarPage(root) {
  const schedule = Promise.all([loadShopTeam(), loadShopAppointments(), loadShopBlockedTimes()]);
  const bookingReady = Promise.all([loadShopServices(), loadShopClients()]).then(() => true, () => false);
  root.innerHTML = renderCalendarPage();
  root.querySelector("#top-nav").innerHTML = renderTopNav(navOptions);
  setupSessionsProfileMenu(root);
  root.querySelector("#rail").innerHTML = renderSessionsLeftRail({
    selected: "calendar",
  });
  root.querySelector("#mobile-nav").innerHTML = renderMobileMenu(navOptions);
  linkPrimaryNav(root, { selected: "Calendar" });
  bindMobileMenu(root);
  const header = root.querySelector("#calendar-header");
  header.innerHTML = renderLoadingSkeleton("calendar");
  try {
    await schedule;
  } catch {
    header.innerHTML = '<p class="calendar-status" role="alert">Couldn’t load the calendar. <a href="/calendar">Try again</a></p>';
    return;
  }
  if (!root.contains(header)) return;
  const team = calendarStaff();
  header.innerHTML = renderSessionsCalendarHeaderRow({
    team,
    youName: team.find((person) => person.role === "Workspace Owner")?.name || team[0]?.name || "",
    date: toNavigatorDateValue(new Date()),
  });
  syncCalendarHeaderLayout(root);
  window.matchMedia("(max-width: 768px)").addEventListener("change", () => {
    syncCalendarHeaderLayout(root);
    applySelectedStaff(root);
  });
  setupSessionsNavigators(root);
  bindNavigatorChevrons(root);
  setupSessionsCalendars();
  setupSessionsStaffHeaders();
  setupSessionsTeamMenus(root);
  markScheduledTeamTitle(root);
  root.querySelector("[data-sessions-slot-menu-root]")?.remove();
  setupSessionsSlotMenus(root);
  bindSlotMenuInView(root);
  bindSlotMenuHeader(root);
  bindCalendarLayout(root);
  bindCalendarBlockTimeStart(root);
  bindCalendarBlockedTime(root);
  bindMobileDateSheet(root);
  setupCalendarAppointmentHovers(root);
  restoreCalendarStaff(root);
  applySelectedStaff(root);
  paintTeamMenuAvatars(root);
  // Keep date navigation and scrolling available while the booking tools load.
  const stage = root.querySelector(".calendar-stage");
  stage.insertAdjacentHTML("afterend", '<p class="calendar-status calendar-status--booking" role="status" hidden>Loading booking details…</p>');
  const status = stage.nextElementSibling;
  let pendingAction;
  const waitForBooking = (event) => {
    pendingAction = event;
    status.hidden = false;
  };
  root.addEventListener("sessions:slot-booking", waitForBooking);
  root.addEventListener("sessions:appointment-checkout", waitForBooking);
  const [ready, picker] = await Promise.all([
    bookingReady, import("/src/pages/calendarClientPicker.js?v=hours1").catch(() => null),
  ]);
  root.removeEventListener("sessions:slot-booking", waitForBooking);
  root.removeEventListener("sessions:appointment-checkout", waitForBooking);
  if (!ready || !picker) {
    status.hidden = false;
    status.innerHTML = 'Couldn’t load booking details. <a href="/calendar">Try again</a>';
    return;
  }
  status.remove();
  root.querySelector(".home-shell").insertAdjacentHTML("beforeend", picker.renderCalendarClientPicker({ deferLists: true }));
  picker.bindCalendarClientPicker(root);
  if (pendingAction) root.dispatchEvent(pendingAction);
}

function markScheduledTeamTitle(root) {
  root.querySelectorAll("[data-sessions-team-filter='scheduled']").forEach((button) => {
    const title = document.createElement("p");
    title.className = "sessions-team-menu__title";
    title.textContent = button.textContent.trim();
    button.replaceWith(title);
  });
  root.querySelectorAll("[data-sessions-team-filter='all'], [data-sessions-team-filter='you']").forEach((button) => {
    button.remove();
  });
  root.querySelectorAll(".sessions-team-menu__member--all").forEach((row) => row.remove());
}

function paintTeamMenuAvatars(root) {
  root.querySelectorAll("[data-sessions-team-menu]").forEach((menu) => {
    menu.querySelectorAll("[data-sessions-team-member]").forEach((input) => {
      tintMemberAvatar(
        input.closest(".sessions-team-menu__member")?.querySelector(".sessions-avatar"),
        input.dataset.sessionsTeamMember,
      );
    });
  });
}

function visibleTeamMenu(root) {
  const menus = [...root.querySelectorAll("[data-sessions-team-menu]")];
  return menus.find((menu) => menu.getClientRects().length) ?? menus[0];
}

function calendarDayScroller(root) {
  const stage = root.querySelector(".calendar-stage");
  const board = root.querySelector(".calendar-board");
  const main = root.querySelector(".home-shell__main");
  const dayView =
    board &&
    !stage?.classList.contains("is-view-3day") &&
    !stage?.classList.contains("is-view-week");
  if (!dayView) return main;
  const doc = document.scrollingElement;
  return [board, main, doc].find((el) => el && el.scrollHeight > el.clientHeight + 8) || board;
}

const CALENDAR_STAFF_KEY = "sessions.calendarStaff";

function readCalendarStaff() {
  try {
    const saved = JSON.parse(localStorage.getItem(tenantLocalKey(CALENDAR_STAFF_KEY)) || "");
    return Array.isArray(saved) ? saved.filter((name) => typeof name === "string") : null;
  } catch {
    return null;
  }
}

function writeCalendarStaff(names) {
  try {
    localStorage.setItem(tenantLocalKey(CALENDAR_STAFF_KEY), JSON.stringify(names));
  } catch {
    // ponytail: storage can be blocked; the open columns still apply for this visit
  }
}

function restoreCalendarStaff(root) {
  const saved = readCalendarStaff();
  if (!saved?.length) return;
  const known = new Set(calendarStaff().map((person) => person.name));
  const selected = saved.filter((name) => known.has(name));
  if (!selected.length) return;
  root.querySelectorAll("[data-sessions-team-menu]").forEach((menu) => {
    menu.querySelectorAll("[data-sessions-team-member]").forEach((input) => {
      input.checked = selected.includes(input.dataset.sessionsTeamMember);
    });
    const members = [...menu.querySelectorAll("[data-sessions-team-member]")];
    const all = menu.querySelector("[data-sessions-team-all]");
    if (all) all.checked = members.length > 0 && members.every((input) => input.checked);
  });
}

function visibleStaff(root) {
  const menu = visibleTeamMenu(root);
  if (!menu) return calendarStaff();
  const names = new Set(
    [...menu.querySelectorAll("[data-sessions-team-member]")]
      .filter((input) => input.checked)
      .map((input) => input.dataset.sessionsTeamMember),
  );
  const staff = calendarStaff().filter((person) => names.has(person.name));
  if (staff.length) return staff;
  const you = calendarStaff().find((person) => person.name === menu.dataset.sessionsTeamYou);
  return you ? [you] : calendarStaff().slice(0, 1);
}

function renderStaffHeader(staff) {
  return `<div class="calendar-staff">${staff
    .map((person) =>
      renderSessionsStaffHeader({
        name: person.name,
        avatarSrc: person.avatarSrc,
        avatarInitial: person.avatarInitial,
      }).replace("<div ", `<div style="--member-color: ${memberColor(person.name)}" `),
    )
    .join("")}</div>`;
}

function applySelectedStaff(root) {
  const staff = visibleStaff(root);
  const stage = root.querySelector(".calendar-stage");
  if (stage) stage.style.setProperty("--sessions-staff-count", String(staff.length));
  const header = root.querySelector("#staff-header");
  if (header) header.innerHTML = renderStaffHeader(staff);
  paintCalendarHours(root, { preserveScroll: true });
  const staffDays = root.querySelector("#staff-days");
  if (staffDays && !staffDays.hidden) {
    const stageView = stage?.classList.contains("is-view-week")
      ? "week"
      : stage?.classList.contains("is-view-3day")
        ? "3day"
        : "";
    if (stageView) applyCalendarLayout(root, stageView, { keepScroll: true });
  }
}

function calendarStartDate(root) {
  return (
    root.querySelector("[data-sessions-navigator]")?.dataset.sessionsNavigatorValue ??
    toNavigatorDateValue(new Date())
  );
}

function applyCalendarLayout(root, view, { keepScroll = false } = {}) {
  const stage = root.querySelector(".calendar-stage");
  const days = root.querySelector("#calendar-days");
  const staffDays = root.querySelector("#staff-days");
  const isThreeDay = view === "3day";
  const isWeek = view === "week";
  const isStaffDays = isThreeDay || isWeek;
  stage?.classList.toggle("is-view-3day", isThreeDay);
  stage?.classList.toggle("is-view-week", isWeek);
  if (staffDays) staffDays.hidden = !isStaffDays;
  if (isStaffDays && !keepScroll) {
    const scroller = root.querySelector(".home-shell__main");
    if (scroller) scroller.scrollTop = 0;
  }
  if (!days) return;
  days.hidden = !isStaffDays;
  if (!isStaffDays) {
    paintCalendarHours(root);
    return;
  }
  const selected = calendarStartDate(root);
  days.innerHTML = renderSessionsCalendarDayHeader({
    start: selected,
    selected,
    week: isWeek,
  });
  if (staffDays) {
    const staff = visibleStaff(root);
    staffDays.innerHTML = renderSessionsStaffDayBoard({
      staff,
      start: selected,
      week: isWeek,
    });
    markShiftDays(staffDays, staff, selected);
  }
}

function renderDayAppointmentRows(appointments, staffName) {
  const sorted = appointments
    .slice()
    .sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const shown = sorted.slice(0, 4);
  const extra = sorted.length - shown.length;
  const rows = shown
    .map((appointment) => {
      const walkIn =
        appointment.walkIn ?? /walk[\s-]?in/i.test(String(appointment.customerName || ""));
      const color = memberColor(staffName);
      const time = formatHourBookingLabel(appointment.hour, appointment.minute);
      const name = walkIn ? "Walk-In" : appointment.customerName || "Appointment";
      return `<button type="button" class="calendar-day-appointment" data-calendar-appointment="${escapeHtml(appointment.id)}" style="--member-color: ${color}"><span class="calendar-day-appointment__time">${escapeHtml(time)}</span><span class="calendar-day-appointment__name">${escapeHtml(name)}</span></button>`;
    })
    .join("");
  const more = extra > 0 ? `<button type="button" class="calendar-day-appointment calendar-day-appointment--more" data-calendar-day-more>+${extra} more</button>` : "";
  return `<div class="calendar-day-appointments">${rows}${more}</div>`;
}

function markShiftDays(board, staff, selected) {
  [...board.querySelectorAll(".sessions-staff-day")].forEach((row, index) => {
    const person = staff[index];
    if (!person) return;
    row.dataset.calendarStaff = person.name;
    row.style.setProperty("--member-color", memberColor(person.name));
    row.querySelectorAll("[data-sessions-staff-day]").forEach((cell) => {
      cell.classList.toggle("is-selected", cell.dataset.sessionsStaffDay === selected);
      const block = shiftOn(person.name, cell.dataset.sessionsStaffDay);
      cell.querySelector(".calendar-shift-hours")?.remove();
      cell.querySelector(".calendar-day-appointments")?.remove();
      if (block) {
        cell.classList.toggle("is-closed", block.kind !== "shift");
        if (block.kind === "shift") {
          const label = document.createElement("span");
          label.className = "calendar-shift-hours";
          label.textContent = shiftLabel(block);
          cell.append(label);
        }
      }
      const appointments = appointmentsForStaffDay(cell.dataset.sessionsStaffDay, person.name);
      if (!appointments.length) return;
      cell.insertAdjacentHTML("beforeend", renderDayAppointmentRows(appointments, person.name));
    });
  });
}

function setCalendarDate(root, date, { fromScroll = false } = {}) {
  const navigator = root.querySelector("[data-sessions-navigator]");
  if (!navigator || !date) return;
  navigator.dataset.sessionsNavigatorValue = date;
  const label = formatNavigatorDate(date);
  const dateLabel = navigator.querySelector("[data-sessions-navigator-date-label]");
  const dateButton = navigator.querySelector("[data-sessions-navigator-date]");
  if (dateLabel) dateLabel.textContent = label;
  dateButton?.setAttribute("aria-label", label);
  navigator.querySelectorAll("[data-sessions-calendar]").forEach((calendar) => {
    applySessionsCalendarSelection(calendar, { rangeStart: date, rangeEnd: null });
  });
  syncMobileDate(root, date);
  if (fromScroll) return;
  navigator.dispatchEvent(
    new CustomEvent("sessions:navigator-date", { bubbles: true, detail: { date } }),
  );
}

function shiftCalendarDate(root, amount) {
  setCalendarDate(root, addNavigatorDays(calendarStartDate(root), amount));
}

function showOwnerDay(root) {
  const you = root.querySelector("[data-sessions-team-menu]")?.dataset.sessionsTeamYou || "";
  root.querySelectorAll("[data-sessions-team-menu]").forEach((menu) => {
    const owner = menu.dataset.sessionsTeamYou || you;
    menu.querySelectorAll("[data-sessions-team-member]").forEach((input) => {
      input.checked = input.dataset.sessionsTeamMember === owner;
    });
    const all = menu.querySelector("[data-sessions-team-all]");
    if (all) all.checked = false;
  });
  if (you) writeCalendarStaff([you]);
  setCalendarDate(root, toNavigatorDateValue(new Date()));
  root.querySelector('[data-sessions-calendar-view-option="day"]')?.click();
  applySelectedStaff(root);
  scrollCalendarToNow(root);
}

function bindNavigatorChevrons(root) {
  root.addEventListener("click", (event) => {
    if (event.target.closest(".sessions-calendar-header-row__today")) {
      event.preventDefault();
      setCalendarDate(root, toNavigatorDateValue(new Date()));
      root.querySelector('[data-sessions-calendar-view-option="day"]')?.click();
      scrollCalendarToNow(root);
      return;
    }
    if (event.target.closest("[data-sessions-calendar-view-reset]")) {
      event.preventDefault();
      showOwnerDay(root);
      return;
    }
    if (event.target.closest("[data-sessions-navigator-previous]")) {
      event.preventDefault();
      shiftCalendarDate(root, -1);
      return;
    }
    if (event.target.closest("[data-sessions-navigator-next]")) {
      event.preventDefault();
      shiftCalendarDate(root, 1);
    }
  });
}

function openCalendarDay(root, date) {
  setCalendarDate(root, date);
  root.querySelector('[data-sessions-calendar-view-option="day"]')?.click();
}

function beginBlockedTime(root, date, { staffName = "", hour, minute } = {}) {
  const stage = root.querySelector(".calendar-stage");
  const board = stage?.classList.contains("is-view-3day") || stage?.classList.contains("is-view-week");
  if (board) root.querySelector('[data-sessions-calendar-view-option="day"]')?.click();
  if (date && date !== calendarStartDate(root)) setCalendarDate(root, date);
  if (staffName) root.dataset.calendarBlockPreferredStaff = staffName;
  else delete root.dataset.calendarBlockPreferredStaff;
  root.dispatchEvent(new CustomEvent("sessions:block-time", {
    bubbles: true, detail: { date, staffName, hour, minute },
  }));
}

function bindCalendarBlockTimeStart(root) {
  root.addEventListener("sessions:block-time-start", (event) => {
    const detail = event.detail ?? {};
    beginBlockedTime(root, detail.date || calendarStartDate(root), detail);
  });
}

function formatDayMenuTitle(value) {
  const date = parseNavigatorDate(value);
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${weekday}, ${date.getDate()} ${month}`;
}

function renderCalendarDayMenu() {
  return `<div class="calendar-day-menu" data-calendar-day-menu hidden><div class="sessions-menu-panel"><div class="sessions-slot-menu__time-wrap"><span class="sessions-menu-item__label" data-calendar-day-menu-title></span></div><hr class="sessions-menu-panel__divider" aria-hidden="true"><button class="sessions-menu-item" type="button" data-calendar-day-menu-action="appointment"><span class="sessions-menu-item__label">Add appointment</span></button><button class="sessions-menu-item" type="button" data-calendar-day-menu-action="blocked"><span class="sessions-menu-item__label">Add blocked time</span></button><button class="sessions-menu-item" type="button" data-calendar-day-menu-action="day"><span class="sessions-menu-item__label">Day view</span></button></div></div>`;
}

function renderCalendarStaffMenu() {
  return `<div class="calendar-staff-menu" data-calendar-staff-menu hidden><div class="sessions-menu-panel"><div class="sessions-team-sheet sessions-slot-menu__sheet"><div data-calendar-staff-menu-avatar></div><p class="sessions-team-sheet__name" data-calendar-staff-menu-title></p></div><hr class="sessions-menu-panel__divider" aria-hidden="true"><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="day"><span class="sessions-menu-item__label">Day view</span></button><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="3day"><span class="sessions-menu-item__label">3 day view</span></button><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="week"><span class="sessions-menu-item__label">Week view</span></button><hr class="sessions-menu-panel__divider" aria-hidden="true"><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="appointment"><span class="sessions-menu-item__label">Add appointment</span></button><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="blocked"><span class="sessions-menu-item__label">Add blocked time</span></button><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="time-off"><span class="sessions-menu-item__label">Add time off</span></button><button class="sessions-menu-item" type="button" data-calendar-staff-menu-action="member"><span class="sessions-menu-item__label">View team member</span></button></div></div>`;
}

function closeDayMenu(root) {
  const menu = root.querySelector("[data-calendar-day-menu]");
  if (menu) menu.hidden = true;
}

function closeStaffMenu(root) {
  const menu = root.querySelector("[data-calendar-staff-menu]");
  if (menu) menu.hidden = true;
}

function placeMenu(menu, x, y) {
  menu.hidden = false;
  const panel = menu.querySelector(".sessions-menu-panel");
  const width = panel?.offsetWidth || 320;
  const height = panel?.offsetHeight || 280;
  menu.style.left = `${Math.min(Math.max(8, x), window.innerWidth - width - 8)}px`;
  menu.style.top = `${Math.min(Math.max(8, y + 8), window.innerHeight - height - 8)}px`;
}

function openStaffMenu(root, { staffName, x, y }) {
  const menu = root.querySelector("[data-calendar-staff-menu]");
  if (!menu) return;
  menu.dataset.staff = staffName;
  const title = menu.querySelector("[data-calendar-staff-menu-title]");
  if (title) title.textContent = staffName;
  const avatarHost = menu.querySelector("[data-calendar-staff-menu-avatar]");
  if (avatarHost) {
    const member = calendarStaff().find((person) => person.name === staffName);
    avatarHost.innerHTML = renderSessionsAvatar({
      src: member?.avatarSrc,
      name: staffName,
      initial: staffName,
      size: "small",
    });
    tintMemberAvatar(avatarHost.querySelector(".sessions-avatar"), staffName);
  }
  placeMenu(menu, x, y);
}

function openDayMenu(root, { date, staffName, x, y }) {
  const menu = root.querySelector("[data-calendar-day-menu]");
  if (!menu) return;
  menu.dataset.date = date;
  menu.dataset.staff = staffName;
  const title = menu.querySelector("[data-calendar-day-menu-title]");
  if (title) title.textContent = formatDayMenuTitle(date);
  closeStaffMenu(root);
  placeMenu(menu, x, y);
}

function bindCalendarLayout(root) {
  root.addEventListener(
    "click",
    (event) => {
      const slot = event.target.closest(".sessions-hour-column__slot.is-taken");
      if (!slot || event.target.closest(".calendar-appointment, .calendar-block")) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
  root.addEventListener("click", (event) => {
    const menu = root.querySelector("[data-calendar-day-menu]");
    if (event.target.closest("[data-calendar-day-menu-close]")) {
      event.preventDefault();
      closeDayMenu(root);
      return;
    }
    const actionEl = event.target.closest("[data-calendar-day-menu-action]");
    if (actionEl && menu) {
      event.preventDefault();
      const date = menu.dataset.date;
      const staffName = menu.dataset.staff || "";
      const action = actionEl.dataset.calendarDayMenuAction;
      closeDayMenu(root);
      if (action === "day" && date) openCalendarDay(root, date);
      if (action === "appointment" && date) {
        root.dispatchEvent(
          new CustomEvent("sessions:slot-booking", {
            bubbles: true,
            detail: { action: "appointment", date, staffName },
          }),
        );
      }
      if (action === "blocked" && date) {
        beginBlockedTime(root, date, { staffName });
      }
      return;
    }
    if (event.target.closest("[data-calendar-day-menu]")) return;

    const staffMenu = root.querySelector("[data-calendar-staff-menu]");
    const staffAction = event.target.closest("[data-calendar-staff-menu-action]");
    if (staffAction && staffMenu) {
      event.preventDefault();
      const staffName = staffMenu.dataset.staff || "";
      const action = staffAction.dataset.calendarStaffMenuAction;
      closeStaffMenu(root);
      if (action === "day" || action === "3day" || action === "week") {
        root.querySelector(`[data-sessions-calendar-view-option="${action}"]`)?.click();
      }
      if (action === "appointment") {
        root.dispatchEvent(
          new CustomEvent("sessions:slot-booking", {
            bubbles: true,
            detail: { action: "appointment", date: calendarStartDate(root), staffName },
          }),
        );
      }
      if (action === "blocked") beginBlockedTime(root, calendarStartDate(root), { staffName });
      if (action === "member") window.location.assign("/team");
      return;
    }
    if (event.target.closest("[data-calendar-staff-menu]")) return;

    const stage = root.querySelector(".calendar-stage");
    if (isDayView(root)) {
      const columnHeader = event.target.closest(".calendar-staff .sessions-staff-header");
      if (columnHeader) {
        event.preventDefault();
        event.stopPropagation();
        const staffName = columnHeader.querySelector("[data-sessions-staff-header-name]")?.textContent.trim() || "";
        if (staffName) {
          closeDayMenu(root);
          openStaffMenu(root, { staffName, x: event.clientX, y: event.clientY });
        }
        return;
      }
    }

    const staffLabel = event.target.closest(".sessions-staff-day__label");
    const staffBoard = stage?.classList.contains("is-view-3day") || stage?.classList.contains("is-view-week");
    if (staffBoard && staffLabel) {
      event.preventDefault();
      closeDayMenu(root);
      openStaffMenu(root, {
        staffName:
          staffLabel.closest(".sessions-staff-day")?.dataset.calendarStaff ||
          staffLabel.querySelector(".sessions-staff-day__name")?.textContent ||
          "",
        x: event.clientX,
        y: event.clientY,
      });
      return;
    }
    const dayAppointment = event.target.closest(".calendar-day-appointment[data-calendar-appointment]");
    if (dayAppointment?.dataset.calendarAppointment) {
      event.preventDefault();
      event.stopPropagation();
      closeDayMenu(root);
      closeStaffMenu(root);
      root.dispatchEvent(
        new CustomEvent("sessions:appointment-checkout", {
          bubbles: true,
          detail: { appointmentId: dayAppointment.dataset.calendarAppointment },
        }),
      );
      return;
    }
    const dayMore = event.target.closest("[data-calendar-day-more]");
    if (dayMore) {
      event.preventDefault();
      event.stopPropagation();
      const date = dayMore.closest("[data-sessions-staff-day]")?.dataset.sessionsStaffDay;
      if (date) {
        closeDayMenu(root);
        closeStaffMenu(root);
        openCalendarDay(root, date);
      }
      return;
    }
    const headerDay = event.target.closest("[data-sessions-calendar-day]");
    const columnDay = event.target.closest("[data-sessions-staff-day]");
    if (stage?.classList.contains("is-view-3day") && headerDay?.dataset.sessionsCalendarDay) {
      event.preventDefault();
      closeDayMenu(root);
      closeStaffMenu(root);
      openCalendarDay(root, headerDay.dataset.sessionsCalendarDay);
      return;
    }
    if (stage?.classList.contains("is-view-3day") && columnDay?.dataset.sessionsStaffDay) {
      event.preventDefault();
      openDayMenu(root, {
        date: columnDay.dataset.sessionsStaffDay,
        staffName: columnDay.closest(".sessions-staff-day")?.dataset.calendarStaff || "",
        x: event.clientX,
        y: event.clientY,
      });
      return;
    }
    const weekDate = headerDay?.dataset.sessionsCalendarDay || columnDay?.dataset.sessionsStaffDay;
    if (stage?.classList.contains("is-view-week") && weekDate) {
      event.preventDefault();
      closeDayMenu(root);
      closeStaffMenu(root);
      openCalendarDay(root, weekDate);
      return;
    }
    closeDayMenu(root);
    closeStaffMenu(root);
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeDayMenu(root);
    closeStaffMenu(root);
  });
  const closeMenusOnScroll = () => {
    closeDayMenu(root);
    closeStaffMenu(root);
  };
  root.querySelector(".home-shell__main")?.addEventListener("scroll", closeMenusOnScroll);
  const board = root.querySelector(".calendar-board");
  board?.addEventListener("scroll", closeMenusOnScroll);
  const syncDayFromScroll = () => {
    if (root.dataset.calendarExtending === "1" || !isDayView(root)) return;
    root.dataset.calendarExtending = "1";
    extendCalendarDays(root);
    const date = dayAtScrollerTop(root)?.dataset.calendarSpan;
    root.dataset.calendarExtending = "";
    if (date && date !== calendarStartDate(root)) setCalendarDate(root, date, { fromScroll: true });
  };
  document.addEventListener("scroll", (event) => {
    const stage = root.querySelector(".calendar-stage");
    const target = event.target;
    if (target !== document && target !== document.documentElement && !stage?.contains(target)) return;
    syncDayFromScroll();
  }, true);
  root.querySelector(".calendar-stage")?.addEventListener("wheel", (event) => {
    if (!isDayView(root) || event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const scroller = calendarDayScroller(root);
    if (!scroller) return;
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const atEnd = event.deltaY > 0 && scroller.scrollTop >= max - 2;
    const atStart = event.deltaY < 0 && scroller.scrollTop <= 2;
    if (!atEnd && !atStart) return;
    event.preventDefault();
    extendCalendarDays(root);
    const nextMax = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = Math.min(nextMax, Math.max(0, scroller.scrollTop + event.deltaY));
    syncDayFromScroll();
  }, { passive: false });
  root.addEventListener("sessions:calendar-view", (event) => {
    applyCalendarLayout(root, event.detail.view);
  });
  root.addEventListener("sessions:team-selection", (event) => {
    const names = event.detail?.names;
    if (Array.isArray(names) && names.length) writeCalendarStaff(names);
    applySelectedStaff(root);
  });
  root.addEventListener("sessions:appointments-changed", (event) => {
    const block = event.detail?.block;
    if (block) {
      setCalendarDate(root, block.date);
      scrollCalendarToBooking(root, block);
      return;
    }
    const appointment = event.detail?.appointment;
    if (appointment?.date) {
      setCalendarDate(root, appointment.date);
      scrollCalendarToBooking(root, appointment);
      markArrivingAppointment(root, appointment.id);
      return;
    }
    paintCalendarHours(root, { preserveScroll: true });
    const stage = root.querySelector(".calendar-stage");
    const view = stage?.classList.contains("is-view-week")
      ? "week"
      : stage?.classList.contains("is-view-3day")
        ? "3day"
        : "";
    if (view) applyCalendarLayout(root, view, { keepScroll: true });
  });
  root.addEventListener("sessions:navigator-date", (event) => {
    const date = event.detail?.date ?? calendarStartDate(root);
    syncMobileDate(root, date);
    const stage = root.querySelector(".calendar-stage");
    const view = stage?.classList.contains("is-view-week")
      ? "week"
      : stage?.classList.contains("is-view-3day")
        ? "3day"
        : "";
    if (view) applyCalendarLayout(root, view);
    else paintCalendarHours(root);
  });
}

function readBookingWhen(root) {
  try {
    const booking = JSON.parse(root.dataset.calendarPendingBooking || "{}");
    return { date: booking.date || "", time: booking.time || "" };
  } catch {
    return { date: "", time: "" };
  }
}

function paintMonth(sheet, selected, month, year) {
  const parsed = parseNavigatorDate(selected);
  const body = sheet.querySelector("[data-calendar-date-sheet-body]");
  if (!body) return;
  const title = sheet.classList.contains("is-booking")
    ? `<h2 class="sessions-modal__title calendar-date-sheet__title">Edit date</h2>`
    : "";
  body.innerHTML = `${title}${renderSessionsCalendar({
    month: month ?? parsed.getMonth(),
    year: year ?? parsed.getFullYear(),
    rangeStart: selected,
    selection: "single",
  })}`;
}

function paintDateSheet(sheet, selected) {
  paintMonth(sheet, selected);
}

function shiftVisibleMonth(calendar, delta) {
  let months = [];
  try {
    months = JSON.parse(calendar?.dataset.calendarMonths || "[]");
  } catch {
    months = [];
  }
  const current = months[0];
  if (!current) return null;
  const next = new Date(current.year, current.month + delta, 1);
  return { month: next.getMonth(), year: next.getFullYear() };
}

function publishBookingWhen(root, detail) {
  root.dispatchEvent(new CustomEvent("sessions:booking-when", { detail }));
}

function bindMobileDateSheet(root) {
  const sheet = () => root.querySelector("[data-calendar-date-sheet]");
  const dateButton = () => root.querySelector("[data-sessions-calendar-header-mobile-date]");
  let closeToken = 0;

  const finishClose = (modal, token) => {
    if (token !== closeToken) return;
    const booking = modal.classList.contains("is-booking");
    modal.classList.remove("is-closing", "is-booking");
    modal.hidden = true;
    const panel = modal.querySelector(".sessions-modal");
    if (panel) {
      panel.style.top = "";
      panel.style.left = "";
    }
    dateButton()?.setAttribute("aria-expanded", "false");
    const bookingDate = root.querySelector("[data-calendar-booking-date]");
    bookingDate?.setAttribute("aria-expanded", "false");
    if (booking) bookingDate?.focus();
    else dateButton()?.focus();
  };

  const closeSheet = () => {
    const modal = sheet();
    if (!modal || modal.hidden) return;
    const token = ++closeToken;
    const mobile = window.matchMedia("(max-width: 768px)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!mobile || reduce || modal.classList.contains("is-closing")) {
      finishClose(modal, token);
      return;
    }
    const panel = modal.querySelector(".sessions-modal");
    modal.classList.add("is-closing");
    panel?.addEventListener(
      "animationend",
      (event) => {
        if (event.target === panel) finishClose(modal, token);
      },
      { once: true },
    );
    window.setTimeout(() => finishClose(modal, token), 400);
  };

  const placeBookingDateSheet = (modal) => {
    const panel = modal.querySelector(".sessions-modal");
    if (!panel) return;
    panel.style.top = "";
    panel.style.left = "";
    const anchor = root.querySelector("[data-calendar-booking-date]");
    const mobile = window.matchMedia("(max-width: 768px)").matches;
    if (!modal.classList.contains("is-booking") || mobile || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 8;
    const margin = 16;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    let left = rect.left;
    if (left + width > window.innerWidth - margin) left = window.innerWidth - margin - width;
    left = Math.max(margin, left);
    let top = rect.bottom + gap;
    if (top + height > window.innerHeight - margin && rect.top - gap - height > margin) {
      top = rect.top - gap - height;
    }
    panel.style.top = `${Math.round(top)}px`;
    panel.style.left = `${Math.round(left)}px`;
  };

  const openSheet = ({ booking = false } = {}) => {
    const modal = sheet();
    if (!modal) return;
    if (!booking && !window.matchMedia("(max-width: 768px)").matches) return;
    closeToken += 1;
    modal.classList.remove("is-closing");
    modal.classList.toggle("is-booking", booking);
    const bookingWhen = booking ? readBookingWhen(root) : null;
    const selected = bookingWhen?.date || calendarStartDate(root);
    paintDateSheet(modal, selected);
    modal.querySelector(".sessions-modal")?.setAttribute("aria-label", booking ? "Edit date" : "Choose a date");
    modal.hidden = false;
    placeBookingDateSheet(modal);
    if (booking) root.querySelector("[data-calendar-booking-date]")?.setAttribute("aria-expanded", "true");
    else dateButton()?.setAttribute("aria-expanded", "true");
    modal.querySelector(".sessions-modal__close")?.focus();
  };

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-calendar-booking-date]")) {
      event.preventDefault();
      openSheet({ booking: true });
      return;
    }

    if (event.target.closest("[data-sessions-calendar-header-mobile-date]")) {
      event.preventDefault();
      openSheet();
      return;
    }

    const modal = sheet();
    if (!modal || modal.hidden) return;

    if (event.target.closest(".calendar-date-sheet__scrim, .calendar-date-sheet .sessions-modal__close")) {
      event.preventDefault();
      closeSheet();
      return;
    }

    const nav = event.target.closest(".calendar-date-sheet:not(.calendar-slot-sheet) .sessions-calendar__nav");
    if (nav) {
      event.preventDefault();
      const delta = nav.classList.contains("sessions-calendar__nav--next") ? 1 : -1;
      const next = shiftVisibleMonth(nav.closest("[data-sessions-calendar]"), delta);
      if (!next) return;
      const selected = modal.classList.contains("is-booking")
        ? readBookingWhen(root).date || calendarStartDate(root)
        : calendarStartDate(root);
      paintMonth(modal, selected, next.month, next.year);
      return;
    }

    const picked = event.target.closest(".calendar-date-sheet .sessions-date");
    if (!picked || picked.disabled) return;
    const dateKey = picked.dataset.calendarDate;
    if (!dateKey) return;
    if (modal.classList.contains("is-booking")) {
      event.preventDefault();
      publishBookingWhen(root, { date: dateKey });
      closeSheet();
      return;
    }
    setCalendarDate(root, dateKey);
    closeSheet();
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !sheet() || sheet().hidden) return;
    event.stopPropagation();
    closeSheet();
  }, true);

  window.matchMedia("(max-width: 768px)").addEventListener("change", (event) => {
    if (!event.matches) closeSheet();
  });
}

function syncMobileDate(root, date) {
  const mobileDate = root.querySelector("[data-sessions-calendar-header-mobile-date]");
  const mobileLabel = root.querySelector("[data-sessions-calendar-header-mobile-date-label]");
  if (!mobileDate) return;
  const mobileText = formatCalendarHeaderMobileDate(date);
  mobileDate.dataset.sessionsCalendarHeaderMobileDateValue = date;
  if (mobileLabel) mobileLabel.textContent = mobileText;
  mobileDate.setAttribute("aria-label", mobileText);
}

function scrollCalendarToDate(root) {
  scrollCalendarToBooking(root, { hour: new Date().getHours() });
}

function scrollCalendarToNow(root) {
  if (!isDayView(root)) return;
  const now = new Date();
  const date = toNavigatorDateValue(now);
  const scope = root.querySelector(`[data-calendar-span="${date}"]`) || root;
  const label = scope.querySelector(`[data-sessions-hour-label][data-hour="${now.getHours()}"]`);
  const row = label?.closest(".calendar-hour");
  const scroller = calendarDayScroller(root);
  if (!row || !scroller) return;
  const height = row.getBoundingClientRect().height;
  const intoHour = (now.getMinutes() / 60) * height;
  root.dataset.calendarExtending = "1";
  scroller.scrollTop += row.getBoundingClientRect().top - gridTop(root) + intoHour - Math.min(56, height * 0.35);
  root.dataset.calendarExtending = "";
}

function markArrivingAppointment(root, id) {
  if (!id || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const block = root.querySelector(`[data-calendar-appointment="${CSS.escape(id)}"]`);
  if (!block) return;
  block.classList.add("is-arriving");
  block.addEventListener("animationend", () => block.classList.remove("is-arriving"), { once: true });
}

function scrollCalendarToBooking(root, appointment) {
  const stage = root.querySelector(".calendar-stage");
  if (stage?.classList.contains("is-view-3day") || stage?.classList.contains("is-view-week")) return;
  const hour = Number(appointment?.hour);
  const safeHour = Number.isFinite(hour) ? hour : new Date().getHours();
  const date = appointment?.date || calendarStartDate(root);
  const scope = root.querySelector(`[data-calendar-span="${date}"]`) || root;
  const label = scope.querySelector(`[data-sessions-hour-label][data-hour="${safeHour}"]`);
  const row = label?.closest(".calendar-hour");
  if (!row) return;
  root.dataset.calendarExtending = "1";
  scrollDayInto(root, date, row.getBoundingClientRect().top - scope.getBoundingClientRect().top);
  root.dataset.calendarExtending = "";
}

function placeCurrentTime(root) {
  window.clearTimeout(placeCurrentTime._timer);
  const today = toNavigatorDateValue(new Date());
  const span = root.querySelector(`[data-calendar-span="${today}"]`);
  const scope = span || root;
  const indicator = scope.querySelector("[data-sessions-current-time]");
  const row = scope.querySelector(".calendar-hour");
  if (indicator && row) {
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    indicator.style.top = `${(minutes / 60) * row.getBoundingClientRect().height}px`;
  }
  const now = new Date();
  const delay = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50;
  placeCurrentTime._timer = window.setTimeout(() => placeCurrentTime(root), delay);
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
