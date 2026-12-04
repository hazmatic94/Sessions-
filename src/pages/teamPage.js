import { renderSessionsAvatar } from "/ds/src/components/avatar/avatar.js";
import { renderSessionsCheckbox } from "/ds/src/components/checkbox/checkbox.js";
import { renderGhostButton, renderPrimaryButton, renderSecondaryButton, renderSessionsButton, renderSessionsCloseButton } from "/ds/src/components/button/button.js";
import { renderSessionsChip } from "/ds/src/components/chip/chip.js";
import { escapeHtml } from "/ds/src/utils.js";
import {
  renderMobileMenu,
  renderSessionsLeftRail,
  renderTopNav,
  setupSessionsProfileMenu,
} from "/ds/src/components/navigation/index.js";
import { renderSessionsMenuItem } from "/ds/src/components/menu/item.js";
import { renderSessionsMenuPanel } from "/ds/src/components/menu/panel.js";
import { renderSessionsModal } from "/ds/src/components/modal/modal.js";
import { renderSessionsFilterBar, setupSessionsFilterBars } from "/ds/src/components/patterns/filterBar.js";
import { renderSessionsFooter } from "/ds/src/components/patterns/footer.js";
import { renderSessionsSurface } from "/ds/src/components/patterns/surface.js";
import { renderSessionsTeamList, setupSessionsTeamLists } from "/ds/src/components/rows/teamMemberRow.js";
import { renderPageTitle, renderPageWrapper } from "/src/components/pageWrapper.js";
import { linkPrimaryNav } from "/src/components/primaryNav.js";
import { refreshMobileSheetMenus, setupMobileSheetMenus } from "/src/components/mobileSheet.js";
import { renderAddTeamMemberDrawer, renderTeamMemberProfileDrawer, setupTeamMemberProfiles } from "/src/components/teamMemberProfile.js?v=profile1";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";
import { loadShopTeam, TEAM } from "/src/data/team.js?v=add1";
import { tenantLocalKey } from "/src/data/tenantScope.js";
import { loadShiftWeek, shiftLabel, tintMemberAvatar } from "/src/pages/shiftStore.js";
import { saveShiftDay } from "/src/data/team.js";

const navOptions = {
  href: "/",
  ariaLabel: "Sessions home",
};

const TEAM_ROLE_OWNER = "Workspace Owner";

function teamShiftActor() {
  // ponytail: demo defaults to workspace owner; set localStorage "sessions.teamActor" to a member name to test No Access
  try {
    const name = localStorage.getItem("sessions.teamActor");
    if (name) {
      const match = TEAM.find((member) => member.name === name);
      if (match) return match;
    }
  } catch {
    // storage blocked
  }
  return TEAM.find((member) => member.role === TEAM_ROLE_OWNER) ?? TEAM[0];
}

function canEditMemberShifts(memberName) {
  const actor = teamShiftActor();
  if (actor.role === TEAM_ROLE_OWNER) return true;
  return actor.name === memberName;
}

function shiftRowMemberName(node) {
  return node?.closest("[data-shift-member]")?.dataset.shiftMember || "";
}

const TEAM_SORTS = [
  { value: "custom", label: "Custom order" },
  { value: "name-az", label: "Name (A-Z)" },
  { value: "name-za", label: "Name (Z-A)" },
];

const VIEW_COPY = {
  members: {
    title: "Team members",
    body: "View, add, edit and delete your team's details.",
  },
  shifts: {
    title: "Scheduled shifts",
    body: "Set when your team can be booked.",
  },
};

const DAY_HOURS = ["18h", "18h", "18h", "18h", "18h", "18h", "0h"];
const MEMBER_HOURS = {
  "Harry Maher": "90h",
  "Kale Emery": "90h",
  "Connor Braddock": "108h",
};
const SHIFT_COPY = {
  "time-off": "Time Off",
  closed: "Not working",
};
const SHIFT_ACTIONS = [
  { value: "edit-day", label: "Edit this day" },
  { value: "time-off", label: "Add time off" },
  { value: "delete", label: "Delete this shift" },
];

function renderTeamMembersEmpty() {
  return `<section class="services-empty team-empty">
    <img class="services-empty__icon" src="/assets/IconTeam.svg" alt="" />
    <h3 class="sessions-page-header__title">No team members found</h3>
    <p class="sessions-page-header__body">You don't have any team members added yet.</p>
  </section>`;
}

function renderTeamMembersPanel() {
  return TEAM.length
    ? `${renderSessionsTeamList({ rows: TEAM })}${renderTeamResults(TEAM.length, TEAM.length)}`
    : renderTeamMembersEmpty();
}

function renderTeamHeader() {
  return renderPageTitle({
    title: VIEW_COPY.members.title,
    body: VIEW_COPY.members.body,
    titleExtra: renderSessionsChip({ label: String(TEAM.length), className: "sessions-chip--count" }),
    actions: `${renderSecondaryButton({ label: "Shifts" }).replace("<button ", '<button data-team-view-toggle ')}${renderPrimaryButton({ label: "Add", icon: "plus" }).replace("<button ", '<button data-sessions-add-team-open ')}`,
  });
}

function renderTeamResults(shown, total) {
  const text = shown ? `Viewing 1 – ${shown} of ${total} team members` : "Viewing 0 team members";
  return `<p class="team-results">${text}</p>`;
}

function refreshTeamResults(root) {
  const results = root.querySelector(".team-results");
  if (!results) return;
  const shown = root.querySelectorAll(".sessions-team-list__row:not(.sessions-team-list__head):not([hidden])").length;
  results.textContent = shown ? `Viewing 1 – ${shown} of ${TEAM.length} team members` : "Viewing 0 team members";
}

function weekDates(from = new Date()) {
  const monday = new Date(from);
  monday.setHours(12, 0, 0, 0);
  const day = monday.getDay();
  monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}

function formatDay(date) {
  const weekday = date.toLocaleDateString("en-AU", { weekday: "short" });
  const month = date.toLocaleDateString("en-AU", { month: "short" });
  return `${weekday}, ${month} ${date.getDate()}`;
}

function shiftControl(block, interactive = true) {
  const control = (className, label) =>
    interactive
      ? `<button class="${className}" type="button" aria-haspopup="menu" aria-expanded="false">${label}</button>`
      : `<span class="${className} team-shifts__shift--readonly" aria-disabled="true">${label}</span>`;

  if (block?.kind === "shift") return control("team-shifts__shift", shiftLabel(block));
  if (block?.kind === "time-off") return control("team-shifts__shift team-shifts__shift--idle", SHIFT_COPY["time-off"]);
  return control("team-shifts__shift team-shifts__shift--idle", SHIFT_COPY.closed);
}

function renderShiftCell(block, index, interactive, date) {
  const dayMeta = date
    ? `<div class="team-shifts__day-meta"><span class="team-shifts__day-label">${escapeHtml(formatDay(date))}</span><span class="team-shifts__day-hours">${escapeHtml(DAY_HOURS[index] || "")}</span></div>`
    : "";
  let attrs = ` data-shift-day="${index}"`;
  if (block?.kind === "shift") attrs += ` data-shift-start="${block.start}" data-shift-end="${block.end}"`;
  if (block?.kind === "time-off" && block.start != null) attrs += ` data-shift-start="${block.start}" data-shift-end="${block.end}"`;
  return `<div class="team-shifts__cell"${attrs}>${dayMeta}${shiftControl(block, interactive)}</div>`;
}

function renderShiftRow(member, dates) {
  const editable = canEditMemberShifts(member.name);
  const avatar = renderSessionsAvatar({
    src: member.avatarSrc,
    name: member.name,
    initial: member.avatarInitial || member.name,
    size: "small",
  });
  const shifts = (loadShiftWeek()[member.name] || [])
    .map((block, index) => renderShiftCell(block, index, editable, dates[index]))
    .join("");
  const edit = editable
    ? `<button class="team-shifts__edit" type="button" aria-label="Set repeating shifts" aria-haspopup="dialog"><img src="/assets/IconEdit.svg" width="20" height="20" alt="" /></button>`
    : "";
  const readonlyAttr = editable ? "" : ' data-shifts-readonly="true"';
  return `<div class="team-shifts__row" data-shift-member="${escapeHtml(member.name)}"${readonlyAttr}><div class="sessions-list__person team-shifts__member"><div class="team-shifts__member-card">${avatar}<div class="team-shifts__who"><p class="sessions-team-list__name">${escapeHtml(member.name)}</p><p class="team-shifts__total">${MEMBER_HOURS[member.name] || ""}</p></div>${edit}</div></div><div class="team-shifts__mobile-stack"><div class="team-shifts__days">${shifts}</div></div></div>`;
}

function renderShiftMobileItem(member, dates) {
  const editable = canEditMemberShifts(member.name);
  const avatar = renderSessionsAvatar({
    src: member.avatarSrc,
    name: member.name,
    initial: member.avatarInitial || member.name,
    size: "small",
  });
  const shifts = (loadShiftWeek()[member.name] || [])
    .map((block, index) => renderShiftCell(block, index, editable, dates[index]))
    .join("");
  const readonlyAttr = editable ? "" : ' data-shifts-readonly="true"';
  const edit = editable
    ? `<button class="team-shifts__edit team-shifts-mobile__edit" type="button" aria-label="Set repeating shifts" aria-haspopup="dialog"><img src="/assets/IconEdit.svg" width="20" height="20" alt="" /></button>`
    : "";
  return `<div class="team-shifts-mobile__item"${readonlyAttr} data-shift-member="${escapeHtml(member.name)}"><div class="team-shifts-mobile__bar"><button type="button" class="team-shifts-mobile__trigger sessions-list__row" aria-expanded="false"><span class="sessions-list__person team-shifts-mobile__person">${avatar}<span class="team-shifts-mobile__who"><span class="sessions-team-list__name">${escapeHtml(member.name)}</span><span class="team-shifts__total">${MEMBER_HOURS[member.name] || ""}</span></span></span><span class="team-shifts-mobile__toggle sessions-button sessions-button--secondary" aria-hidden="true"></span></button>${edit}</div><div class="team-shifts-mobile__panel" hidden><div class="team-shifts-mobile__panel-inner"><div class="team-shifts__days">${shifts}</div></div></div></div>`;
}

function shiftAccordionPanel(item) {
  return item?.querySelector(".team-shifts-mobile__panel");
}

function closeShiftAccordionItem(item, animate = true) {
  if (!item?.classList.contains("is-open")) return;
  const panel = shiftAccordionPanel(item);
  item.classList.remove("is-open");
  item.querySelector(".team-shifts-mobile__trigger")?.setAttribute("aria-expanded", "false");
  if (!panel) return;
  if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    panel.hidden = true;
    return;
  }
  const done = (event) => {
    if (event.target !== panel || event.propertyName !== "grid-template-rows") return;
    panel.removeEventListener("transitionend", done);
    if (!item.classList.contains("is-open")) panel.hidden = true;
  };
  panel.addEventListener("transitionend", done);
}

function openShiftAccordionItem(item) {
  const panel = shiftAccordionPanel(item);
  if (!panel) return;
  panel.hidden = false;
  void panel.offsetHeight;
  item.classList.add("is-open");
  item.querySelector(".team-shifts-mobile__trigger")?.setAttribute("aria-expanded", "true");
}

function renderShiftMobileList(days) {
  return `<div class="team-shifts-mobile sessions-list">${TEAM.map((member) => renderShiftMobileItem(member, days)).join("")}</div>`;
}

function renderShiftMenu() {
  const items = SHIFT_ACTIONS.map((item) =>
    renderSessionsMenuItem({
      icon: "",
      label: item.label,
      className: "team-shifts__option",
      attributes: { "data-shift-action": item.value },
    }),
  ).join("");
  const sheet = `<div class="sessions-team-sheet team-shifts__sheet">${renderSessionsCloseButton({ className: "sessions-team-sheet__close" })}<div class="team-shifts__sheet-avatar"></div><p class="sessions-team-sheet__name"></p><p class="sessions-team-sheet__date"></p></div>`;
  return `<div class="team-shifts__menu" hidden><button class="sessions-team-sheet__scrim" type="button" aria-label="Close"></button>${renderSessionsMenuPanel({ children: `${sheet}${items}` })}</div>`;
}

function renderMemberShiftMenu() {
  const heading = (label) => `<p class="team-shifts__menu-heading">${escapeHtml(label)}</p>`;
  const item = (value, label, danger = false) =>
    renderSessionsMenuItem({
      icon: "",
      label,
      className: danger ? "team-shifts__option team-shifts__option--danger" : "team-shifts__option",
      attributes: { "data-shift-member-action": value },
    });
  const sheet = `<div class="sessions-team-sheet team-shifts__sheet">${renderSessionsCloseButton({ className: "sessions-team-sheet__close" })}<div class="team-shifts__sheet-avatar"></div><p class="sessions-team-sheet__name"></p></div>`;
  const children = `${sheet}${heading("Schedule")}${item("repeat", "Set repeating shifts")}${item("delete-all", "Delete all shifts", true)}<hr class="sessions-menu-panel__divider" aria-hidden="true">${heading("Team member")}${item("view", "View team member")}${item("edit", "Edit team member")}`;
  return `<div class="team-shifts__menu team-shifts__member-menu" hidden><button class="sessions-team-sheet__scrim" type="button" aria-label="Close"></button>${renderSessionsMenuPanel({ children })}</div>`;
}

const SHIFT_STEP = 15;
const SHIFT_OPEN = 10 * 60;
const SHIFT_CLOSE = 19 * 60;
const SHIFT_DEFAULT_DURATION = 60;

function snapShiftMinutes(minutes) {
  const capped = Math.min(24 * 60 - SHIFT_STEP, Math.max(0, minutes));
  return Math.round(capped / SHIFT_STEP) * SHIFT_STEP;
}

function isSameCalendarDay(a, b) {
  return a.toDateString() === b.toDateString();
}

function shiftDefaultTimes(date) {
  const now = new Date();
  const start = isSameCalendarDay(date, now)
    ? snapShiftMinutes(now.getHours() * 60 + now.getMinutes())
    : SHIFT_OPEN;
  let end = snapShiftMinutes(start + SHIFT_DEFAULT_DURATION);
  if (end <= start) end = snapShiftMinutes(start + SHIFT_STEP);
  return { start, end };
}

function unlockShiftTimeOptions(host) {
  host?.querySelectorAll(".team-shift-edit__time-option").forEach((option) => {
    option.disabled = false;
    option.removeAttribute("aria-disabled");
    option.hidden = false;
  });
}

// ponytail: upgrade path — min start/end rules when booking constraints land
(() => {
  const fixed = shiftDefaultTimes(new Date(2030, 3, 15, 12, 7));
  if (fixed.end - fixed.start !== SHIFT_DEFAULT_DURATION) {
    throw new Error("shiftDefaultTimes should default to 1hr");
  }
})();

function clockLabel(minutes) {
  const hour = Math.floor(minutes / 60);
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return `${h12}:${String(minutes % 60).padStart(2, "0")} ${suffix}`;
}

function durationLabel(start, end) {
  let delta = end - start;
  if (delta < 0) delta += 24 * 60;
  const hours = Math.floor(delta / 60);
  const mins = delta % 60;
  if (hours && mins) return `${hours}hr ${mins}min`;
  if (hours) return `${hours}hr`;
  return `${mins}min`;
}

function parseClock(text) {
  const match = String(text).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  return hour * 60 + Number(match[2] || 0);
}

function shiftBlockKind(cell) {
  const button = cell.querySelector(".team-shifts__shift");
  if (!button || button.classList.contains("team-shifts__shift--readonly")) return "closed";
  if (!button.classList.contains("team-shifts__shift--idle")) return "shift";
  return button.textContent.trim() === SHIFT_COPY["time-off"] ? "time-off" : "closed";
}

function readShiftTimes(cell, date, forKind = "shift") {
  const hasRange = cell.dataset.shiftStart != null && cell.dataset.shiftEnd != null;
  const savedKind = shiftBlockKind(cell);
  if (forKind === "time-off") {
    if (savedKind === "time-off" && hasRange) {
      return { start: Number(cell.dataset.shiftStart), end: Number(cell.dataset.shiftEnd) };
    }
    return shiftDefaultTimes(date);
  }
  if (forKind === "shift" && savedKind === "shift" && hasRange) {
    return { start: Number(cell.dataset.shiftStart), end: Number(cell.dataset.shiftEnd) };
  }
  const [rawStart, rawEnd] = (cell.querySelector(".team-shifts__shift")?.textContent || "").split(" - ");
  const start = parseClock(rawStart);
  const end = parseClock(rawEnd);
  if (start != null && end != null) return { start, end };
  return shiftDefaultTimes(date);
}

function renderTimeSelect(name, label) {
  const options = Array.from({ length: (24 * 60) / SHIFT_STEP }, (_, index) => {
    const minutes = index * SHIFT_STEP;
    return `<button class="team-shift-edit__time-option" type="button" role="option" data-minutes="${minutes}" aria-selected="false">${clockLabel(minutes)}</button>`;
  }).join("");
  return `<div class="team-shift-edit__time" data-shift-time="${name}"><span class="sessions-input__label">${label}</span><button class="team-shift-edit__time-button" type="button" aria-haspopup="listbox" aria-expanded="false"><span class="team-shift-edit__time-value">${clockLabel(SHIFT_OPEN)}</span></button><input type="hidden" name="${name}" value="${SHIFT_OPEN}" /><div class="team-shift-edit__time-list" role="listbox" hidden>${options}</div></div>`;
}

function renderShiftEdit() {
  const fields = `<h3 class="sessions-modal__title" id="sessions-modal-title-shift" data-shift-edit-title></h3><p class="sessions-modal__body" data-shift-edit-body>You are editing this day’s shifts only.</p><div class="team-shift-edit__times">${renderTimeSelect("start", "Start time")}${renderTimeSelect("end", "End time")}</div><p class="team-shift-edit__duration"><span data-shift-edit-duration-label>Total shift duration:</span> <span data-shift-edit-duration>1hr</span></p>`;
  const modal = renderSessionsModal({
    title: "Shift",
    bodyMarkup: fields,
    primaryLabel: "Save",
    secondaryLabel: "Cancel",
  }).replace(
    '<div class="sessions-modal__actions">',
    `<div class="sessions-modal__actions">${renderSessionsButton({ variant: "secondary", icon: "trash", ariaLabel: "Delete this shift", className: "team-shift-edit__delete" })}`,
  );
  const surfaceClose = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close shift editor",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-team-shift-edit-close ');
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-edit__back",
  }).replace("<button ", '<button data-team-shift-edit-back ');
  const page = `<div class="team-shift-edit__page sessions-surface-step"><div class="team-shift-edit__nav sessions-client-edit__nav">${back}</div>${modal}</div>`;

  return `<div class="sessions-surface-scrim team-shift-edit__scrim" data-team-shift-edit-scrim hidden></div><div class="team-shift-edit sessions-surface-drawer is-sessions-inner-page" data-team-shift-edit role="dialog" aria-modal="true" aria-labelledby="sessions-modal-title-shift" hidden>${surfaceClose}${renderSessionsSurface({ className: "team-shift-edit__surface", children: page })}</div>`;
}

function shiftEditNodes() {
  return {
    host: document.querySelector("[data-team-shift-edit]"),
    scrim: document.querySelector("[data-team-shift-edit-scrim]"),
  };
}

function setShiftEditOpen(open) {
  const { host, scrim } = shiftEditNodes();
  return setSessionsSurfaceDrawerOpen({ drawer: host, scrim, open, hideScrimOnMobile: true });
}

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const REPEAT_KEY = "sessions.shiftRepeats";

function readRepeatStore() {
  try {
    const saved = JSON.parse(localStorage.getItem(tenantLocalKey(REPEAT_KEY)) || "");
    if (saved && typeof saved === "object") return saved;
  } catch {
    // ponytail: storage can be blocked; the drawer still opens from this week's shifts
  }
  return {};
}

function writeRepeatStore(store) {
  try {
    localStorage.setItem(tenantLocalKey(REPEAT_KEY), JSON.stringify(store));
  } catch {
    // ponytail: storage can be blocked; the visible week still updates
  }
}

function renderRepeatDay(index, range) {
  const on = Boolean(range);
  const [start, end] = range || [SHIFT_OPEN, SHIFT_CLOSE];
  const times = `<div class="team-repeat__times">${renderTimeSelect(`repeat-${index}-start`, "Start time")}${renderTimeSelect(`repeat-${index}-end`, "End time")}</div>`;
  return `<section class="team-repeat__day${on ? "" : " is-off"}" data-repeat-day="${index}"><div class="team-repeat__day-head"><label class="team-repeat__day-toggle">${renderSessionsCheckbox({ checked: on, attributes: { "data-repeat-on": "" } })}<span class="team-repeat__day-name">${WEEKDAY_NAMES[index]}</span></label><span class="team-repeat__off" data-repeat-off${on ? " hidden" : ""}>Not working</span></div><div class="team-repeat__ranges"${on ? "" : " hidden"}><div class="team-repeat__range" data-repeat-range="0" data-start="${start}" data-end="${end}">${times}<p class="team-shift-edit__duration">Total shift duration: <span data-repeat-hours>${durationLabel(start, end)}</span></p></div></div></section>`;
}

function renderRepeatEdit() {
  const fields = `<h3 class="sessions-modal__title" id="sessions-modal-title-repeat" data-repeat-title>Repeating shifts.</h3><p class="sessions-modal__body">Set custom shifts, changes will be applied.</p><div class="team-repeat__days" data-repeat-days></div>`;
  const modal = renderSessionsModal({
    title: "Repeating shifts",
    bodyMarkup: fields,
    primaryLabel: "Save",
    secondaryLabel: "Cancel",
  });
  const surfaceClose = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close repeating shifts",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-team-repeat-close ');
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-edit__back",
  }).replace("<button ", '<button data-team-repeat-back ');
  const page = `<div class="team-shift-edit__page sessions-surface-step"><div class="team-shift-edit__nav sessions-client-edit__nav">${back}</div>${modal}</div>`;
  return `<div class="sessions-surface-scrim team-shift-edit__scrim" data-team-repeat-scrim hidden></div><div class="team-shift-edit team-repeat-edit sessions-surface-drawer is-sessions-inner-page" data-team-repeat-edit role="dialog" aria-modal="true" aria-labelledby="sessions-modal-title-repeat" hidden>${surfaceClose}${renderSessionsSurface({ className: "team-shift-edit__surface", children: page })}</div>`;
}

function repeatNodes() {
  return {
    host: document.querySelector("[data-team-repeat-edit]"),
    scrim: document.querySelector("[data-team-repeat-scrim]"),
  };
}

function setRepeatOpen(open) {
  const { host, scrim } = repeatNodes();
  return setSessionsSurfaceDrawerOpen({ drawer: host, scrim, open, hideScrimOnMobile: true });
}

function repeatRanges(day) {
  return [...day.querySelectorAll(".team-repeat__range")].map((range) =>
    [...range.querySelectorAll("input")].map((input) => Number(input.value)),
  );
}

function paintRepeat(host) {
  host.querySelectorAll("[data-repeat-day]").forEach((day) => {
    const on = day.querySelector("[data-repeat-on]").checked;
    day.classList.toggle("is-off", !on);
    day.querySelector(".team-repeat__ranges").hidden = !on;
    day.querySelector("[data-repeat-off]").hidden = on;
    if (!on) return;
    const [start, end] = repeatRanges(day)[0] || [SHIFT_OPEN, SHIFT_CLOSE];
    day.querySelector("[data-repeat-hours]").textContent = durationLabel(start, end);
  });
}

export function fillRepeatEdit(host, name) {
  const saved = readRepeatStore()[name] || {};
  const week = loadShiftWeek()[name] || [];
  host.dataset.repeatMember = name;
  host.querySelector("[data-repeat-title]").textContent = `${name}’s repeating shifts.`;
  host.querySelector("[data-repeat-days]").innerHTML = WEEKDAY_NAMES.map((_, index) => {
    const stored = saved.days?.[index]?.ranges?.[0];
    const block = week[index];
    const range = stored || (block?.kind === "shift" ? [block.start, block.end] : null);
    return renderRepeatDay(index, range);
  }).join("");
  host.querySelectorAll(".team-repeat__range").forEach((range) => {
    const day = range.closest("[data-repeat-day]").dataset.repeatDay;
    setShiftTime(host, `repeat-${day}-start`, Number(range.dataset.start));
    setShiftTime(host, `repeat-${day}-end`, Number(range.dataset.end));
  });
  paintRepeat(host);
  if (!host.dataset.repeatToggleBound) {
    host.dataset.repeatToggleBound = "";
    host.addEventListener("change", (event) => {
      if (event.target.matches("[data-repeat-on]")) paintRepeat(host);
    });
  }
}

function openRepeatEdit(name) {
  if (!canEditMemberShifts(name)) return;
  const { host } = repeatNodes();
  if (!host) return;
  closeShiftMenu();
  closeMemberShiftMenu();
  closeShiftEdit();
  fillRepeatEdit(host, name);
  closeTimeLists(host);
  setRepeatOpen(true);
}

function closeRepeatEdit() {
  const { host } = repeatNodes();
  if (!host || host.hidden) return;
  closeTimeLists(host);
  setRepeatOpen(false);
}

async function saveRepeatEdit() {
  const { host } = repeatNodes();
  const name = host?.dataset.repeatMember || "";
  if (!host || !canEditMemberShifts(name)) return;
  const days = [...host.querySelectorAll("[data-repeat-day]")].map((day) => ({
    ranges: day.querySelector("[data-repeat-on]").checked ? repeatRanges(day) : [],
  }));
  const store = readRepeatStore();
  // ponytail: the roster is one week, so Save writes each day's single range onto that week.
  store[name] = { days };
  writeRepeatStore(store);
  const dates = weekDates();
  for (let index = 0; index < days.length; index += 1) {
    const range = days[index].ranges[0];
    const block = range ? { kind: "shift", start: range[0], end: range[1] } : { kind: "closed" };
    try {
      await saveShiftDay(name, index, block);
    } catch {
      return;
    }
    const html = renderShiftCell(block, index, true, dates[index]);
    document.querySelectorAll(`[data-shift-member="${CSS.escape(name)}"] [data-shift-day="${CSS.escape(String(index))}"]`).forEach((target) => {
      const fresh = document.createElement("div");
      fresh.innerHTML = html;
      target.replaceWith(fresh.firstElementChild);
    });
  }
  showShiftToast();
  closeRepeatEdit();
}

function renderShifts() {
  const days = weekDates();
  const headings = days
    .map((date, index) => `<span class="team-shifts__day">${formatDay(date)}<span class="team-shifts__hours">${DAY_HOURS[index]}</span></span>`)
    .join("");

  return `<div class="team-shifts" data-team-panel="shifts" hidden><div class="team-shifts__scroll team-shifts__scroll--desktop"><div class="team-shifts__grid" style="--team-shift-days: ${days.length}"><div class="team-shifts__row team-shifts__head"><span></span>${headings}</div><div class="team-shifts__body">${TEAM.map((member) => renderShiftRow(member, days)).join("")}</div></div></div>${renderShiftMobileList(days)}${renderShiftMenu()}${renderMemberShiftMenu()}</div>`;
}

function renderShiftToast() {
  return `<div class="team-toast" role="status" aria-live="polite" aria-hidden="true"><p class="team-toast__label">Working hours updated</p><button class="team-toast__close" type="button" aria-label="Dismiss"></button></div>`;
}

export function renderTeamPage() {
  return `
    <div class="home-shell">
      <div id="mobile-nav" class="home-shell__mobile"></div>
      <div id="top-nav" class="home-shell__desktop"></div>
      <div class="home-shell__body">
        <div class="home-shell__rail" id="rail"></div>
        <main class="home-shell__main">
          ${renderPageWrapper({
            content: `<div class="team-page list-page" data-team-view="members">${renderTeamHeader()}${renderSessionsFilterBar({
              placeholder: "Search team members",
              name: "team-search",
              sortLabel: "Custom order",
              sortOptions: TEAM_SORTS,
            })}<div data-team-panel="members">${renderTeamMembersPanel()}</div>${renderShifts()}</div>`,
          })}
        </main>
      </div>
      ${renderSessionsFooter()}
      ${renderShiftEdit()}
      ${renderShiftDeleteModal()}
      ${renderRepeatEdit()}
      ${renderShiftToast()}
      ${renderTeamMemberProfileDrawer()}
      ${renderAddTeamMemberDrawer()}
    </div>
  `;
}

export async function mountTeamPage(root) {
  try {
    await loadShopTeam();
  } catch {
    // ponytail: page still opens; roster may be empty until retry
  }
  root.innerHTML = renderTeamPage();
  root.querySelector("#top-nav").innerHTML = renderTopNav(navOptions);
  setupSessionsProfileMenu(root);
  root.querySelector("#rail").innerHTML = renderSessionsLeftRail({
    selected: "team",
  });
  root.querySelector("#mobile-nav").innerHTML = renderMobileMenu(navOptions);
  bindMobileMenu(root);
  linkPrimaryNav(root, { selected: "Team" });
  setupSessionsTeamLists(root);
  setupTeamMemberProfiles(root, {
    members: TEAM,
    onUpdated: (member) => {
      root.querySelectorAll(".sessions-team-list__row").forEach((row) => {
        if (row.querySelector(".sessions-team-list__name")?.textContent?.trim() !== member.name) return;
        row.querySelectorAll(".sessions-avatar").forEach((avatar) => tintMemberAvatar(avatar, member.name));
      });
    },
    onAdded: () => refreshTeamRoster(root),
  });
  setupMobileSheetMenus(root);
  refreshMobileSheetMenus(root);
  setupSessionsFilterBars(root);
  bindTeamSearch(root);
  bindTeamSort(root);
  bindTeamView(root);
  bindShiftMenu(root);
  bindShiftAccordion(root);
  bindShiftToast(root);
  bindShiftTimeMenus(root.querySelector("[data-team-shift-edit]"));
  bindShiftTimeMenus(root.querySelector("[data-team-repeat-edit]"));
  paintTeamAvatars(root);
}

function paintTeamAvatars(root) {
  root.querySelectorAll(".sessions-team-list__row:not(.sessions-team-list__head)").forEach((row) => {
    const name = row.querySelector(".sessions-team-list__name")?.textContent?.trim();
    row.querySelectorAll(".sessions-avatar").forEach((avatar) => tintMemberAvatar(avatar, name));
  });
  root.querySelectorAll("[data-shift-member]").forEach((row) => {
    row.querySelectorAll(".sessions-avatar").forEach((avatar) => tintMemberAvatar(avatar, row.dataset.shiftMember));
  });
}

function teamRowMatches(row, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [
    row.querySelector(".sessions-team-list__name")?.textContent,
    row.querySelector(".sessions-team-list__email")?.textContent,
    row.querySelector(".sessions-team-list__phone")?.textContent,
    row.querySelector(".sessions-team-list__role")?.textContent,
  ].join(" ").toLowerCase();
  return text.includes(q) || text.replace(/\s/g, "").includes(q.replace(/\s/g, ""));
}

function applyTeamQuery(root, query) {
  root.querySelectorAll(".sessions-team-list__row:not(.sessions-team-list__head)").forEach((row) => {
    row.hidden = !teamRowMatches(row, query);
  });
  refreshTeamResults(root);
}

function bindTeamSearch(root) {
  const input = root.querySelector('[name="team-search"]');
  const initial = new URLSearchParams(location.search).get("q") || "";
  if (input && initial) input.value = initial;
  applyTeamQuery(root, input?.value || "");
  root.addEventListener("input", (event) => {
    if (event.target.name !== "team-search") return;
    applyTeamQuery(root, event.target.value);
  });
}

function stampTeamOrder(root) {
  root.querySelectorAll(".sessions-team-list__row:not(.sessions-team-list__head)").forEach((row, index) => {
    row.dataset.teamOrder = String(index);
  });
}

function refreshTeamRoster(root) {
  const panel = root.querySelector('[data-team-panel="members"]');
  if (panel) panel.innerHTML = renderTeamMembersPanel();
  const chip = root.querySelector(".team-page .sessions-chip--count");
  if (chip) chip.textContent = String(TEAM.length);
  const shifts = root.querySelector("[data-team-panel='shifts']");
  const shiftsOpen = shifts && !shifts.hidden;
  if (shifts) shifts.outerHTML = renderShifts();
  if (shiftsOpen) {
    const fresh = root.querySelector("[data-team-panel='shifts']");
    if (fresh) fresh.hidden = false;
  }
  stampTeamOrder(root);
  paintTeamAvatars(root);
  applyTeamQuery(root, root.querySelector('[name="team-search"]')?.value || "");
}

function bindTeamSort(root) {
  stampTeamOrder(root);
  root.addEventListener("sessions:filter-sort", (event) => {
    const list = root.querySelector(".sessions-team-list");
    if (!list) return;
    const value = event.detail?.value;
    const rows = [...list.querySelectorAll(".sessions-team-list__row:not(.sessions-team-list__head)")];
    const nameOf = (row) => row.querySelector(".sessions-team-list__name")?.textContent ?? "";
    rows.sort((a, b) => {
      if (value === "name-az" || value === "name-za") {
        const delta = nameOf(a).localeCompare(nameOf(b));
        return value === "name-za" ? -delta : delta;
      }
      return Number(a.dataset.teamOrder) - Number(b.dataset.teamOrder);
    });
    rows.forEach((row) => list.appendChild(row));
  });
}

function showTeamView(page, view) {
  const copy = VIEW_COPY[view] ?? VIEW_COPY.members;
  page.dataset.teamView = copy === VIEW_COPY.shifts ? "shifts" : "members";
  page.querySelectorAll("[data-team-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.teamPanel !== page.dataset.teamView;
  });
  const filter = page.querySelector(":scope > .sessions-filter-bar");
  if (filter) filter.hidden = page.dataset.teamView !== "members";
  page.querySelector(".sessions-page-header__title").textContent = copy.title;
  page.querySelector(".sessions-page-header__body").textContent = copy.body;
  const toggle = page.querySelector("[data-team-view-toggle] .sessions-button__label");
  if (toggle) toggle.textContent = page.dataset.teamView === "shifts" ? "Team" : "Shifts";
  closeShiftMenu(page);
  closeShiftEdit();
}

function bindTeamView(root) {
  const page = root.querySelector(".team-page");
  page.addEventListener("click", (event) => {
    if (!event.target.closest("[data-team-view-toggle]")) return;
    showTeamView(page, page.dataset.teamView === "shifts" ? "members" : "shifts");
  });
  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-sessions-team-action='shifts']")) showTeamView(page, "shifts");
    const timeOff = event.target.closest("[data-sessions-team-action='time-off']");
    if (!timeOff) return;
    const name = timeOff.closest(".sessions-team-list__row")?.querySelector(".sessions-team-list__name")?.textContent?.trim();
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const index = weekDates().findIndex((date) => date.toDateString() === today.toDateString());
    const cell = findShiftCell(root, name || "", index);
    showTeamView(page, "shifts");
    if (cell && canEditMemberShifts(name || "")) {
      root.querySelectorAll(".team-shifts-mobile__item.is-open").forEach((other) => closeShiftAccordionItem(other));
      const mobileItem = cell.closest(".team-shifts-mobile__item");
      if (mobileItem) openShiftAccordionItem(mobileItem);
      openShiftEdit(cell, "time-off");
    }
  });
}

function showShiftToast() {
  const toast = document.querySelector(".team-toast");
  if (!toast) return;
  toast.classList.add("is-visible");
  toast.setAttribute("aria-hidden", "false");
  window.clearTimeout(showShiftToast.timer);
  showShiftToast.timer = window.setTimeout(hideShiftToast, 4000);
}

function hideShiftToast() {
  const toast = document.querySelector(".team-toast");
  if (!toast) return;
  window.clearTimeout(showShiftToast.timer);
  toast.classList.remove("is-visible");
  toast.setAttribute("aria-hidden", "true");
}

function bindShiftToast(root) {
  root.querySelector(".team-toast__close")?.addEventListener("click", hideShiftToast);
}

function findShiftCell(root, name, dayIndex) {
  const key = `[data-shift-member="${CSS.escape(name)}"] [data-shift-day="${CSS.escape(String(dayIndex))}"]`;
  if (window.matchMedia("(max-width: 768px)").matches) {
    return root.querySelector(`.team-shifts-mobile ${key}`);
  }
  return root.querySelector(`.team-shifts__scroll--desktop ${key}`);
}

function bindShiftAccordion(root) {
  root.addEventListener("click", (event) => {
    const trigger = event.target.closest(".team-shifts-mobile__trigger");
    if (!trigger || !root.contains(trigger)) return;
    event.preventDefault();
    const item = trigger.closest(".team-shifts-mobile__item");
    const panel = item?.querySelector(".team-shifts-mobile__panel");
    if (!item || !panel) return;
    const open = !item.classList.contains("is-open");
    root.querySelectorAll(".team-shifts-mobile__item.is-open").forEach((other) => {
      if (other === item) return;
      closeShiftAccordionItem(other);
    });
    if (open) openShiftAccordionItem(item);
    else closeShiftAccordionItem(item);
  });
}

function bindShiftMenu(root) {
  const page = root.querySelector(".team-page");
  page.addEventListener("click", (event) => {
    const edit = event.target.closest(".team-shifts__edit");
    if (edit) {
      event.preventDefault();
      event.stopPropagation();
      openRepeatEdit(shiftRowMemberName(edit));
      return;
    }
    const cell = event.target.closest(".team-shifts__cell");
    if (cell) {
      if (!canEditMemberShifts(shiftRowMemberName(cell))) return;
      event.preventDefault();
      const menu = page.querySelector(".team-shifts__menu:not(.team-shifts__member-menu)");
      if (cell === shiftMenuCell && menu && !menu.hidden && !menu.classList.contains("is-closing")) {
        closeShiftMenu(page);
        return;
      }
      openShiftMenu(cell);
      return;
    }
    if (event.target.closest(".sessions-team-sheet__close, .sessions-modal__close, .team-shifts__menu .sessions-team-sheet__scrim")) {
      event.preventDefault();
      if (event.target.closest(".team-shifts__member-menu")) closeMemberShiftMenu(page);
      else closeShiftMenu(page);
      return;
    }
    const memberAction = event.target.closest("[data-shift-member-action]");
    if (memberAction) {
      event.preventDefault();
      const name = memberMenuButton?.closest("[data-shift-member]")?.dataset.shiftMember || "";
      const kind = memberAction.dataset.shiftMemberAction;
      closeMemberShiftMenu(page);
      if (kind === "delete-all" && name) clearMemberShifts(name);
      if (kind === "repeat" && name) openRepeatEdit(name);
      if ((kind === "view" || kind === "edit") && name) openListedMember(name, kind === "edit");
      return;
    }
    const action = event.target.closest("[data-shift-action]");
    if (action) {
      event.preventDefault();
      const cell = shiftMenuCell;
      closeShiftMenu(page);
      if (action.dataset.shiftAction === "edit-day" && cell) openShiftEdit(cell);
      if (action.dataset.shiftAction === "time-off" && cell) openShiftEdit(cell, "time-off");
      if (action.dataset.shiftAction === "delete" && cell) openShiftDelete(cell);
      return;
    }
    if (event.target.closest(".team-shifts__menu .sessions-menu-panel")) return;
    closeShiftMenu(page);
    closeMemberShiftMenu(page);
  });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const shiftDelete = root.querySelector("[data-shift-delete]");
    if (shiftDelete && !shiftDelete.hidden) {
      closeShiftDelete();
      return;
    }
    const repeat = root.querySelector("[data-team-repeat-edit]");
    if (repeat && !repeat.hidden) {
      const openList = repeat.querySelector(".team-shift-edit__time-list:not([hidden])");
      if (openList) closeTimeLists(repeat);
      else closeRepeatEdit();
      return;
    }
    const edit = root.querySelector("[data-team-shift-edit]");
    if (edit && !edit.hidden) {
      const openList = edit.querySelector(".team-shift-edit__time-list:not([hidden])");
      if (openList) closeTimeLists(edit);
      else closeShiftEdit();
    } else {
      closeShiftMenu(page);
      closeMemberShiftMenu(page);
    }
  });
  bindShiftEdit(root);
  bindShiftDelete(root);
  page.addEventListener("scroll", () => {
    closeShiftMenu(page);
    closeMemberShiftMenu(page);
  }, true);
  window.matchMedia("(max-width: 768px)").addEventListener("change", () => {
    closeShiftMenu(page);
    closeMemberShiftMenu(page);
  });
}

let shiftMenuCell = null;

function shiftMenuMobile() {
  return window.matchMedia("(max-width: 768px)").matches;
}

function sheetDate(date) {
  const day = date.getDate();
  const teen = day % 100;
  const suffix = teen >= 11 && teen <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th";
  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${weekday} ${month} ${day}${suffix}`;
}

function syncShiftSheetClass() {
  const shiftOpen = [...document.querySelectorAll(".team-shifts__menu")].some((item) => !item.hidden);
  const teamOpen = document.querySelector("[data-sessions-team-actions].is-open");
  document.body.classList.toggle("is-team-sheet-open", shiftMenuMobile() && Boolean(shiftOpen || teamOpen));
}

function finishShiftMenuClose(menu) {
  if (!menu.classList.contains("is-closing")) return;
  menu.classList.remove("is-closing");
  menu.hidden = true;
  shiftMenuCell?.classList.remove("is-open");
  shiftMenuCell?.querySelector(".team-shifts__shift")?.setAttribute("aria-expanded", "false");
  shiftMenuCell = null;
  syncShiftSheetClass();
}

function closeShiftMenu(page = document) {
  const menu = page.querySelector?.(".team-shifts__menu:not(.team-shifts__member-menu)") || document.querySelector(".team-shifts__menu:not(.team-shifts__member-menu)");
  if (!menu || menu.hidden || menu.classList.contains("is-closing")) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (shiftMenuMobile() && !reduce) {
    const panel = menu.querySelector(".sessions-menu-panel");
    menu.classList.add("is-closing");
    panel?.addEventListener(
      "animationend",
      (event) => {
        if (event.target === panel) finishShiftMenuClose(menu);
      },
      { once: true },
    );
    window.setTimeout(() => finishShiftMenuClose(menu), 400);
    return;
  }
  menu.hidden = true;
  shiftMenuCell?.classList.remove("is-open");
  shiftMenuCell?.querySelector(".team-shifts__shift")?.setAttribute("aria-expanded", "false");
  shiftMenuCell = null;
  syncShiftSheetClass();
}

let memberMenuButton = null;

function closeMemberShiftMenu(page = document) {
  const menu = page.querySelector?.(".team-shifts__member-menu") || document.querySelector(".team-shifts__member-menu");
  if (!menu || menu.hidden || menu.classList.contains("is-closing")) return;
  const finish = () => {
    if (!menu.classList.contains("is-closing")) return;
    menu.classList.remove("is-closing");
    menu.hidden = true;
    memberMenuButton?.setAttribute("aria-expanded", "false");
    memberMenuButton = null;
    syncShiftSheetClass();
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (shiftMenuMobile() && !reduce) {
    const panel = menu.querySelector(".sessions-menu-panel");
    menu.classList.add("is-closing");
    panel?.addEventListener(
      "animationend",
      (event) => {
        if (event.target === panel) finish();
      },
      { once: true },
    );
    window.setTimeout(finish, 400);
    return;
  }
  menu.hidden = true;
  memberMenuButton?.setAttribute("aria-expanded", "false");
  memberMenuButton = null;
  syncShiftSheetClass();
}

function openMemberShiftMenu(button) {
  const name = button.closest("[data-shift-member]")?.dataset.shiftMember || "";
  if (!canEditMemberShifts(name)) return;
  closeShiftMenu();
  const menu = document.querySelector(".team-shifts__member-menu");
  if (!menu) return;
  if (memberMenuButton === button && !menu.hidden && !menu.classList.contains("is-closing")) {
    closeMemberShiftMenu();
    return;
  }
  const member = TEAM.find((person) => person.name === name);
  const sheet = menu.querySelector(".sessions-team-sheet");
  sheet.querySelector(".team-shifts__sheet-avatar").innerHTML = renderSessionsAvatar({
    src: member?.avatarSrc,
    name: member?.name || name,
    initial: member?.avatarInitial || member?.name || name,
    size: "medium",
  });
  tintMemberAvatar(sheet.querySelector(".sessions-avatar"), member?.name);
  sheet.querySelector(".sessions-team-sheet__name").textContent = name;
  if (memberMenuButton && memberMenuButton !== button) memberMenuButton.setAttribute("aria-expanded", "false");
  memberMenuButton = button;
  button.setAttribute("aria-expanded", "true");
  menu.classList.remove("is-closing");
  menu.hidden = false;
  placeShiftMenu(menu, button);
  syncShiftSheetClass();
}

async function clearMemberShifts(name) {
  if (!canEditMemberShifts(name)) return;
  const dates = weekDates();
  for (let index = 0; index < dates.length; index += 1) {
    const block = { kind: "closed" };
    try {
      await saveShiftDay(name, index, block);
    } catch {
      return;
    }
    const html = renderShiftCell(block, index, true, dates[index]);
    document.querySelectorAll(`[data-shift-member="${CSS.escape(name)}"] [data-shift-day="${CSS.escape(String(index))}"]`).forEach((target) => {
      const fresh = document.createElement("div");
      fresh.innerHTML = html;
      target.replaceWith(fresh.firstElementChild);
    });
  }
  showShiftToast();
}

function openListedMember(name, edit) {
  const row = [...document.querySelectorAll(".sessions-team-list__row")].find(
    (item) => item.querySelector(".sessions-team-list__name")?.textContent?.trim() === name,
  );
  if (!row) return;
  const target = edit ? row.querySelector("[data-sessions-team-action='edit']") : row;
  target?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function placeShiftMenu(menu, cell) {
  const panel = menu.querySelector(".sessions-menu-panel");
  panel.style.top = "";
  panel.style.left = "";
  if (shiftMenuMobile()) return;
  const rect = cell.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  let top = rect.bottom + 8;
  let left = rect.left;
  if (left + panelRect.width > window.innerWidth - 8) left = window.innerWidth - 8 - panelRect.width;
  if (top + panelRect.height > window.innerHeight - 8) top = Math.max(8, rect.top - panelRect.height - 8);
  panel.style.top = `${top}px`;
  panel.style.left = `${Math.max(8, left)}px`;
}

function openShiftMenu(cell) {
  if (!canEditMemberShifts(shiftRowMemberName(cell))) return;
  closeMemberShiftMenu();
  const menu = document.querySelector(".team-shifts__menu:not(.team-shifts__member-menu)");
  const row = cell.closest("[data-shift-member]");
  const member = TEAM.find((person) => person.name === row?.dataset.shiftMember);
  const sheet = menu.querySelector(".sessions-team-sheet");
  sheet.querySelector(".team-shifts__sheet-avatar").innerHTML = renderSessionsAvatar({
    src: member?.avatarSrc,
    name: member?.name || "",
    initial: member?.avatarInitial || member?.name || "",
    size: "medium",
  });
  tintMemberAvatar(sheet.querySelector(".sessions-avatar"), member?.name);
  sheet.querySelector(".sessions-team-sheet__name").textContent = member?.name || "";
  sheet.querySelector(".sessions-team-sheet__date").textContent = sheetDate(weekDates()[Number(cell.dataset.shiftDay)]);
  if (shiftMenuCell && shiftMenuCell !== cell) {
    shiftMenuCell.classList.remove("is-open");
    shiftMenuCell.querySelector(".team-shifts__shift")?.setAttribute("aria-expanded", "false");
  }
  shiftMenuCell = cell;
  cell.classList.add("is-open");
  cell.querySelector(".team-shifts__shift")?.setAttribute("aria-expanded", "true");
  menu.classList.remove("is-closing");
  menu.hidden = false;
  placeShiftMenu(menu, cell);
  syncShiftSheetClass();
}

let shiftEditCell = null;
let pendingShiftDeleteCell = null;

function renderShiftDeleteModal() {
  const modal = renderSessionsModal({
    title: "Delete this shift",
    body: "Are you sure? This action cannot be undone.",
    secondaryLabel: "Cancel",
    primaryLabel: "Delete",
  })
    .replace(
      'class="sessions-button sessions-button--secondary sessions-close sessions-close--solid sessions-modal__close"',
      'class="sessions-button sessions-button--secondary sessions-close sessions-close--solid sessions-modal__close" data-shift-delete-cancel',
    )
    .replace('class="sessions-button sessions-button--secondary"', 'class="sessions-button sessions-button--secondary" data-shift-delete-cancel')
    .replace('class="sessions-button sessions-button--primary"', 'class="sessions-button sessions-button--primary" data-shift-delete-confirm');

  return `<div class="sessions-modal-host" data-shift-delete data-modal-kind="delete" hidden><button class="sessions-modal-host__scrim" type="button" data-shift-delete-cancel aria-label="Cancel"></button>${modal}</div>`;
}

function openShiftDelete(cell) {
  if (!cell) return;
  pendingShiftDeleteCell = cell;
  const host = document.querySelector("[data-shift-delete]");
  if (host) host.hidden = false;
}

function closeShiftDelete() {
  pendingShiftDeleteCell = null;
  const host = document.querySelector("[data-shift-delete]");
  if (host) host.hidden = true;
}

function confirmShiftDelete() {
  const cell = pendingShiftDeleteCell;
  closeShiftDelete();
  if (!cell?.isConnected) return;
  commitShift(cell, { kind: "closed" });
  if (shiftEditCell === cell) {
    shiftEditCell = null;
    closeShiftEdit();
  }
}

function bindShiftDelete(root) {
  const host = root.querySelector("[data-shift-delete]");
  if (!host) return;
  host.addEventListener("click", (event) => {
    if (event.target.closest("[data-shift-delete-confirm]")) {
      event.preventDefault();
      confirmShiftDelete();
      return;
    }
    if (event.target.closest("[data-shift-delete-cancel]")) {
      event.preventDefault();
      closeShiftDelete();
    }
  });
}

function paintShiftDuration(host) {
  const start = Number(host.querySelector('[name="start"]').value);
  const end = Number(host.querySelector('[name="end"]').value);
  host.querySelector("[data-shift-edit-duration]").textContent = durationLabel(start, end);
}

function closeTimeLists(host) {
  host.querySelectorAll(".team-shift-edit__time-list").forEach((list) => {
    list.hidden = true;
  });
  host.querySelectorAll(".team-shift-edit__time-button").forEach((button) => {
    button.setAttribute("aria-expanded", "false");
  });
}

function setShiftTime(host, name, minutes) {
  const field = host.querySelector(`[data-shift-time="${name}"]`);
  field.querySelector("input").value = String(minutes);
  field.querySelector(".team-shift-edit__time-value").textContent = clockLabel(minutes);
  field.querySelectorAll(".team-shift-edit__time-option").forEach((option) => {
    option.setAttribute("aria-selected", option.dataset.minutes === String(minutes) ? "true" : "false");
  });
}

function openShiftEdit(cell, mode = "shift") {
  if (!canEditMemberShifts(shiftRowMemberName(cell))) return;
  const { host } = shiftEditNodes();
  if (!host) return;
  closeShiftMenu();
  const timeOff = mode === "time-off";
  const name = cell.closest("[data-shift-member]")?.dataset.shiftMember || "";
  const date = weekDates()[Number(cell.dataset.shiftDay)];
  host.classList.toggle("is-time-off", timeOff);
  host.dataset.shiftEditMode = timeOff ? "time-off" : "shift";
  host.querySelector("[data-shift-edit-title]").textContent = `${name}’s ${timeOff ? "time off" : "shift"} ${formatDay(date)}`;
  host.querySelector("[data-shift-edit-body]").textContent = timeOff
    ? "You are adding time off for this day only."
    : "You are editing this day’s shifts only.";
  host.querySelector("[data-shift-edit-duration-label]").textContent = timeOff ? "Total time off:" : "Total shift duration:";
  const { start, end } = readShiftTimes(cell, date, timeOff ? "time-off" : "shift");
  unlockShiftTimeOptions(host);
  closeTimeLists(host);
  setShiftTime(host, "start", start);
  setShiftTime(host, "end", end);
  paintShiftDuration(host);
  shiftEditCell = cell;
  setShiftEditOpen(true);
}

function closeShiftEdit() {
  const { host } = shiftEditNodes();
  if (!host || host.hidden) return;
  closeTimeLists(host);
  setShiftEditOpen(false);
  shiftEditCell = null;
}

async function commitShift(cell, block) {
  const name = cell.closest("[data-shift-member]")?.dataset.shiftMember;
  if (!name || !canEditMemberShifts(name)) return false;
  const dayIndex = Number(cell.dataset.shiftDay);
  try {
    await saveShiftDay(name, dayIndex, block);
  } catch {
    return false;
  }
  const html = renderShiftCell(block, dayIndex, canEditMemberShifts(name), weekDates()[dayIndex]);
  document.querySelectorAll(`[data-shift-member="${CSS.escape(name)}"] [data-shift-day="${CSS.escape(String(dayIndex))}"]`).forEach((target) => {
    const fresh = document.createElement("div");
    fresh.innerHTML = html;
    target.replaceWith(fresh.firstElementChild);
  });
  showShiftToast();
  return true;
}

function applyShiftEdit(kind) {
  const host = document.querySelector("[data-team-shift-edit]");
  if (shiftEditCell && kind === "save") {
    const start = Number(host.querySelector('[name="start"]').value);
    const end = Number(host.querySelector('[name="end"]').value);
    const kind = host.dataset.shiftEditMode === "time-off" ? "time-off" : "shift";
    commitShift(shiftEditCell, { kind, start, end });
    shiftEditCell = null;
  }
  if (shiftEditCell && kind === "delete") {
    commitShift(shiftEditCell, { kind: "closed" });
    shiftEditCell = null;
  }
  closeShiftEdit();
}

export function bindShiftTimeMenus(host) {
  if (!host || host.dataset.shiftTimesBound) return;
  host.dataset.shiftTimesBound = "";
  host.addEventListener("click", (event) => {
    const option = event.target.closest(".team-shift-edit__time-option");
    if (option) {
      const field = option.closest(".team-shift-edit__time");
      setShiftTime(host, field.dataset.shiftTime, Number(option.dataset.minutes));
      closeTimeLists(host);
      if (host.hasAttribute("data-team-repeat-edit")) paintRepeat(host);
      else paintShiftDuration(host);
      return;
    }
    const button = event.target.closest(".team-shift-edit__time-button");
    if (button) {
      const list = button.parentElement.querySelector(".team-shift-edit__time-list");
      const opening = list.hidden;
      closeTimeLists(host);
      if (opening) {
        unlockShiftTimeOptions(host);
        list.hidden = false;
        button.setAttribute("aria-expanded", "true");
        const selected = list.querySelector('[aria-selected="true"]');
        if (selected) list.scrollTop = Math.max(0, selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2);
      }
      return;
    }
    if (event.target.closest(".team-shift-edit__time")) return;
    closeTimeLists(host);
  });
}

function bindShiftEdit(root) {
  const host = root.querySelector("[data-team-shift-edit]");
  if (!host) return;
  host.addEventListener("click", (event) => {
    const option = event.target.closest(".team-shift-edit__time-option");
    if (option) {
      const field = option.closest(".team-shift-edit__time");
      setShiftTime(host, field.dataset.shiftTime, Number(option.dataset.minutes));
      closeTimeLists(host);
      paintShiftDuration(host);
      return;
    }
    const button = event.target.closest(".team-shift-edit__time-button");
    if (button) {
      const list = button.parentElement.querySelector(".team-shift-edit__time-list");
      const opening = list.hidden;
      closeTimeLists(host);
      if (opening) {
        unlockShiftTimeOptions(host);
        list.hidden = false;
        button.setAttribute("aria-expanded", "true");
        const selected = list.querySelector('[aria-selected="true"]');
        if (selected) list.scrollTop = Math.max(0, selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2);
      }
      return;
    }
    if (event.target.closest(".team-shift-edit__delete")) {
      event.preventDefault();
      openShiftDelete(shiftEditCell);
      return;
    }
    if (event.target.closest("[data-team-shift-edit-back], [data-team-shift-edit-scrim], [data-team-shift-edit-close], .sessions-modal__close, .sessions-modal__actions .sessions-button--secondary")) {
      event.preventDefault();
      closeShiftEdit();
      return;
    }
    if (event.target.closest(".sessions-modal__actions .sessions-button--primary")) {
      event.preventDefault();
      applyShiftEdit("save");
      return;
    }
    closeTimeLists(host);
  });
  bindRepeatEdit(root);
}

function bindRepeatEdit(root) {
  const host = root.querySelector("[data-team-repeat-edit]");
  if (!host) return;
  root.querySelector("[data-team-repeat-scrim]")?.addEventListener("click", () => closeRepeatEdit());
  host.addEventListener("click", (event) => {
    const option = event.target.closest(".team-shift-edit__time-option");
    if (option) {
      const field = option.closest(".team-shift-edit__time");
      setShiftTime(host, field.dataset.shiftTime, Number(option.dataset.minutes));
      closeTimeLists(host);
      paintRepeat(host);
      return;
    }
    const button = event.target.closest(".team-shift-edit__time-button");
    if (button) {
      const list = button.parentElement.querySelector(".team-shift-edit__time-list");
      const opening = list.hidden;
      closeTimeLists(host);
      if (opening) {
        unlockShiftTimeOptions(host);
        list.hidden = false;
        button.setAttribute("aria-expanded", "true");
        const selected = list.querySelector('[aria-selected="true"]');
        if (selected) list.scrollTop = Math.max(0, selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2);
      }
      return;
    }
    if (event.target.closest("[data-team-repeat-back], [data-team-repeat-close], .sessions-modal__close, .sessions-modal__actions .sessions-button--secondary")) {
      event.preventDefault();
      closeRepeatEdit();
      return;
    }
    if (event.target.closest(".sessions-modal__actions .sessions-button--primary")) {
      event.preventDefault();
      saveRepeatEdit();
      return;
    }
    closeTimeLists(host);
  });
  host.addEventListener("change", (event) => {
    if (event.target.matches("[data-repeat-on]")) paintRepeat(host);
  });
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
