import { parseNavigatorDate } from "/ds/src/components/patterns/navigator.js";
import { loadAuthSession } from "/src/data/supabaseAuth.js";
import { activeTenantId, tenantLocalKey } from "/src/data/tenantScope.js";

const STORAGE_KEY = "sessions.shifts";
const SHIFT_START = 10 * 60;
const SHIFT_END = 19 * 60;

let remoteWeek = null;
let remoteBusinessId = "";

export function setRemoteShiftWeek(week, businessId = activeTenantId()) {
  remoteWeek = week;
  remoteBusinessId = businessId;
}

function persistWeek(week) {
  if (week === remoteWeek) return;
  if (loadAuthSession()) throw new Error("Reload your team before saving shifts.");
  localStorage.setItem(tenantLocalKey(STORAGE_KEY), JSON.stringify(week));
}

export function moveShiftMember(from, to) {
  if (!from || from === to) return;
  const week = loadShiftWeek();
  if (!Object.hasOwn(week, from)) return;
  week[to] = week[from];
  delete week[from];
  persistWeek(week);
}

export const SHIFT_TEAM = [
  { name: "Harry Maher", avatarSrc: "/assets/demo/harry.jpg" },
  { name: "Kale Emery", avatarSrc: "/assets/demo/kale.jpg" },
  { name: "Connor Braddock", avatarSrc: "/assets/demo/connor.jpg" },
];

// Palette order also determines the default colour for new team members.
export const MEMBER_COLOR_OPTIONS = [
  { name: "Sage", value: "#a5bc9f" },
  { name: "Orange", value: "#db783e" },
  { name: "Blue", value: "#6ea8e8" },
  { name: "Red", value: "#db3e3e" },
  { name: "Gold", value: "#bba072" },
  { name: "Violet", value: "#b08ae6" },
  { name: "Teal", value: "#3db8b0" },
  { name: "Pink", value: "#e07aa6" },
];
const MEMBER_COLORS = MEMBER_COLOR_OPTIONS.map(({ value }) => value);
const memberColors = new Map();

export function rememberMemberColors(people) {
  memberColors.clear();
  for (const person of people || []) {
    const color = String(person?.color || "").toLowerCase();
    if (person?.name && /^#[0-9a-f]{6}$/.test(color)) memberColors.set(person.name, color);
  }
  const used = new Set(memberColors.values());
  for (const [index, person] of (people || []).entries()) {
    if (!person?.name || memberColors.has(person.name)) continue;
    const color = nextMemberColor(index, used);
    memberColors.set(person.name, color);
    used.add(color);
  }
}

export function nextMemberColor(count, used = new Set()) {
  const slot = Math.max(0, Number(count) || 0) % MEMBER_COLORS.length;
  for (let i = 0; i < MEMBER_COLORS.length; i++) {
    const color = MEMBER_COLORS[(slot + i) % MEMBER_COLORS.length];
    if (!used.has(color)) return color;
  }
  return MEMBER_COLORS[slot];
}

// ponytail: a saved colour wins; otherwise roster order keeps the first colours distinct, and any other name hashes into the same set
export function memberColor(name) {
  const picked = memberColors.get(name);
  if (picked) return picked;
  const index = SHIFT_TEAM.findIndex((person) => person.name === name);
  const slot = index >= 0 ? index : [...String(name)].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return MEMBER_COLORS[slot % MEMBER_COLORS.length];
}

export function tintMemberAvatar(avatar, name) {
  if (!avatar || !name) return;
  avatar.style.setProperty("--member-color", memberColor(name));
}

const SEED_KINDS = {
  "Harry Maher": ["shift", "shift", "shift", "shift", "shift", "shift", "closed"],
  "Kale Emery": ["shift", "shift", "shift", "time-off", "shift", "shift", "closed"],
  "Connor Braddock": ["shift", "shift", "shift", "shift", "shift", "shift", "shift"],
};

let localNames = SHIFT_TEAM.map(({ name }) => name);

export function setLocalShiftRoster(people = SHIFT_TEAM) {
  localNames = people.map(({ name }) => name);
}

export function defaultDays() {
  return Array.from({ length: 7 }, (_, index) => blockFor(index === 6 ? "closed" : "shift"));
}

function blockFor(kind) {
  if (kind === "shift") return { kind, start: SHIFT_START, end: SHIFT_END };
  return { kind };
}

function seedWeek() {
  return Object.fromEntries(
    SHIFT_TEAM.map((person) => [person.name, SEED_KINDS[person.name].map(blockFor)]),
  );
}

export function demoShiftWeek() {
  return seedWeek();
}

export function loadShiftWeek() {
  if (loadAuthSession()) return remoteBusinessId === activeTenantId() && remoteWeek ? remoteWeek : {};
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(tenantLocalKey(STORAGE_KEY)) || "null");
  } catch {
    // ponytail: storage can be blocked; the roster still shows for this page view
  }
  // Earlier demo builds saved added members without ever storing their week.
  const week = Object.create(null);
  for (const name of localNames) {
    const defaults = Object.hasOwn(SEED_KINDS, name) ? SEED_KINDS[name].map(blockFor) : defaultDays();
    const days = saved?.[name];
    week[name] = Array.isArray(days) ? defaults.map((day, index) => days[index] ?? day) : defaults;
  }
  return week;
}

export function shiftLabel(block) {
  if (!block || block.kind !== "shift") return "";
  return `${compactClock(block.start)} - ${compactClock(block.end)}`;
}

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function dayBlockLabel(block) {
  if (!block || block.kind === "empty") return "Not set";
  if (block.kind === "closed") return "Not working";
  if (block.kind === "shift" || block.kind === "time-off") {
    const timeOff = block.kind === "time-off";
    if (block.start == null || block.end == null) return timeOff ? "Time off" : "Not set";
    const hours = `${compactClock(block.start)} – ${compactClock(block.end)}`.toLowerCase();
    return timeOff ? `Time off · ${hours}` : hours;
  }
  return String(block.kind);
}

export function memberWeekRanges(name, week = loadShiftWeek()) {
  const ranges = [];
  for (const [index, block] of (week[name] ?? []).entries()) {
    const day = WEEKDAY_SHORT[index];
    const label = dayBlockLabel(block);
    const last = ranges.at(-1);
    if (last?.label === label) last.end = day;
    else ranges.push({ start: day, end: day, label });
  }
  return ranges;
}

export function shiftMinutes(block) {
  if (block?.kind !== "shift") return 0;
  const delta = block.end - block.start;
  return delta < 0 ? delta + 24 * 60 : delta;
}

export function memberWeekMinutes(name, week = loadShiftWeek()) {
  const days = week[name];
  if (!Array.isArray(days)) return 0;
  return days.reduce((sum, block) => sum + shiftMinutes(block), 0);
}

export function formatShiftWeekTotal(minutes) {
  if (!minutes) return "0h";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours && mins) return `${hours}h ${mins}m`;
  if (hours) return `${hours}h`;
  return `${mins}m`;
}

function compactClock(minutes) {
  const hour = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return mins ? `${h12}:${String(mins).padStart(2, "0")}${suffix}` : `${h12}${suffix}`;
}

export function addShiftMember(name, days) {
  if (!name || !days) return;
  const week = loadShiftWeek();
  if (Object.hasOwn(week, name)) return;
  week[name] = days;
  persistWeek(week);
}

export function writeShiftDay(name, dayIndex, block) {
  const week = loadShiftWeek();
  const days = week[name] ? week[name].slice() : [];
  days[dayIndex] = block;
  week[name] = days;
  persistWeek(week);
  return week;
}

export function weekdayIndex(dateValue) {
  return (parseNavigatorDate(dateValue).getDay() + 6) % 7;
}

export function shiftOn(name, dateValue) {
  const days = loadShiftWeek()[name];
  if (!days) return null;
  return days[weekdayIndex(dateValue)] ?? { kind: "empty" };
}

export function outsideQuarters(block, hour) {
  const quarters = [0, 15, 30, 45];
  if (!block || block.kind === "closed" || block.kind === "empty") return quarters;
  if (block.kind === "time-off") {
    if (block.start == null || block.end == null) return quarters;
    return quarters.filter((minute) => {
      const at = hour * 60 + minute;
      return at >= block.start && at < block.end;
    });
  }
  if (block.kind !== "shift") return quarters;
  return quarters.filter((minute) => {
    const at = hour * 60 + minute;
    return at < block.start || at >= block.end;
  });
}
