import { parseNavigatorDate } from "/ds/src/components/patterns/navigator.js";
import { loadAuthSession } from "/src/data/supabaseAuth.js";
import { tenantLocalKey } from "/src/data/tenantScope.js";

const STORAGE_KEY = "sessions.shifts";
const SHIFT_START = 10 * 60;
const SHIFT_END = 19 * 60;

let remoteWeek = null;

export function setRemoteShiftWeek(week) {
  remoteWeek = week;
}

export function moveShiftMember(from, to) {
  if (!from || from === to) return;
  const week = loadShiftWeek();
  if (!week[from]) return;
  week[to] = week[from];
  delete week[from];
  if (remoteWeek) return;
  try {
    localStorage.setItem(tenantLocalKey(STORAGE_KEY), JSON.stringify(week));
  } catch {
    // ponytail: storage can be blocked
  }
}

export const SHIFT_TEAM = [
  { name: "Harry Maher", avatarSrc: "/assets/demo/harry.jpg" },
  { name: "Kale Emery", avatarSrc: "/assets/demo/kale.jpg" },
  { name: "Connor Braddock", avatarSrc: "/assets/demo/connor.jpg" },
];

const MEMBER_COLORS = [
  "var(--green-300)",
  "var(--joker-alert-400)",
  "var(--green-200)",
  "var(--joker-red-200)",
  "var(--joker-alert-200)",
  "var(--green-400)",
];
const memberColors = new Map();

export function rememberMemberColors(people) {
  memberColors.clear();
  for (const person of people || []) {
    const color = String(person?.color || "").toLowerCase();
    if (person?.name && /^#[0-9a-f]{6}$/.test(color)) memberColors.set(person.name, color);
  }
}

export function nextMemberColor(count) {
  return MEMBER_COLORS[Math.max(0, Number(count) || 0) % MEMBER_COLORS.length];
}

// ponytail: a saved colour wins; otherwise roster order keeps the first colours distinct, and any other name hashes into the same 6
export function memberColor(name) {
  const picked = memberColors.get(name);
  if (picked) return picked;
  const index = SHIFT_TEAM.findIndex((person) => person.name === name);
  const slot = index >= 0 ? index : [...String(name)].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return MEMBER_COLORS[slot % MEMBER_COLORS.length];
}

const CLIENT_COLORS = [
  "var(--green-300)",
  "var(--joker-alert-400)",
  "var(--joker-gold-500)",
  "var(--joker-red-300)",
  "var(--joker-alert-200)",
  "var(--green-200)",
  "var(--joker-gold-600)",
  "var(--joker-red-200)",
];

// ponytail: staff keep their roster colour; everyone else gets a stable colour from their name
export function clientColor(name) {
  if (SHIFT_TEAM.some((person) => person.name === name)) return memberColor(name);
  let slot = 0;
  for (const char of String(name || "")) slot = (slot * 33 + char.charCodeAt(0)) >>> 0;
  return CLIENT_COLORS[slot % CLIENT_COLORS.length];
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
  if (remoteWeek) return remoteWeek;
  try {
    const saved = JSON.parse(localStorage.getItem(tenantLocalKey(STORAGE_KEY)) || "");
    if (saved && typeof saved === "object") return saved;
  } catch {
    // ponytail: storage can be blocked; the roster still shows for this page view
  }
  if (loadAuthSession()) return {};
  return seedWeek();
}

export function shiftLabel(block) {
  if (!block || block.kind !== "shift") return "";
  return `${compactClock(block.start)} - ${compactClock(block.end)}`;
}

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function dayBlockLabel(block) {
  if (!block || block.kind === "empty") return "Not set";
  if (block.kind === "closed") return "Not working";
  if (block.kind === "time-off") return "Time off";
  if (block.kind === "shift") return shiftLabel(block);
  return String(block.kind);
}

export function memberWeekDays(name) {
  const days = loadShiftWeek()[name];
  if (!Array.isArray(days)) return [];
  return days.map((block, index) => ({
    day: WEEKDAY_SHORT[index] || "",
    label: dayBlockLabel(block),
  }));
}

export function memberWeekMinutes(name) {
  const days = loadShiftWeek()[name];
  if (!Array.isArray(days)) return 0;
  return days.reduce((sum, block) => {
    if (block?.kind !== "shift") return sum;
    let delta = block.end - block.start;
    if (delta < 0) delta += 24 * 60;
    return sum + delta;
  }, 0);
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
  if (week[name]) return;
  week[name] = days;
  if (remoteWeek) return;
  try {
    localStorage.setItem(tenantLocalKey(STORAGE_KEY), JSON.stringify(week));
  } catch {
    // ponytail: storage can be blocked
  }
}

export function writeShiftDay(name, dayIndex, block) {
  const week = loadShiftWeek();
  const days = week[name] ? week[name].slice() : [];
  days[dayIndex] = block;
  week[name] = days;
  if (remoteWeek) return week;
  try {
    localStorage.setItem(tenantLocalKey(STORAGE_KEY), JSON.stringify(week));
  } catch {
    // ponytail: storage can be blocked; the cell still updates for this page view
  }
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
