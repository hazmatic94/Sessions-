import { addShiftMember, defaultDays, memberColor, moveShiftMember, nextMemberColor, rememberMemberColors, setLocalShiftRoster, setRemoteShiftWeek, SHIFT_TEAM, writeShiftDay } from "/src/pages/shiftStore.js";
import { currentBusiness, loadAuthSession, shopRequest } from "/src/data/supabaseAuth.js";
import { activeTenantId, tenantLocalKey } from "/src/data/tenantScope.js";

const TEAM_KEY = "sessions.team";
const DEMO_AVATARS = new Map(SHIFT_TEAM.map((person) => [person.name, person.avatarSrc]));

const DEMO_TEAM = [
  {
    name: "Harry Maher",
    email: "harry@sessions.com",
    phone: "+61 461 455 500",
    role: "Workspace Owner",
    avatarSrc: "/assets/demo/harry.jpg",
  },
  {
    name: "Kale Emery",
    email: "kale@sessions.com",
    phone: "+61 461 455 500",
    role: "No Access",
    avatarSrc: "/assets/demo/kale.jpg",
  },
  {
    name: "Connor Braddock",
    email: "connor@sessions.com",
    phone: "+61 461 455 500",
    role: "No Access",
    avatarSrc: "/assets/demo/connor.jpg",
  },
];

// Keep the exported array stable for the page, search and calendar consumers.
export const TEAM = [];
// Empty string is a demo roster. Null means no shop has loaded successfully.
let businessId = null;
const pendingNames = new Set();

function readLocalTeam() {
  try {
    const raw = localStorage.getItem(tenantLocalKey(TEAM_KEY));
    if (raw == null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalTeam(rows, updateShifts, from, to) {
  // Demo schedules refer to staff by display name. Supabase uses staff_id.
  const originals = new Map();
  function write(key, value) {
    const previous = localStorage.getItem(key);
    localStorage.setItem(key, JSON.stringify(value));
    originals.set(key, previous);
  }
  try {
    write(tenantLocalKey(TEAM_KEY), rows);
    if (from && from !== to) {
      for (const base of ["sessions.appointments", "sessions.blockedTimes"]) {
        const key = tenantLocalKey(base);
        const records = JSON.parse(localStorage.getItem(key) || "[]");
        if (records.some((row) => row.staffName === from)) {
          write(key, records.map((row) => row.staffName === from ? { ...row, staffName: to } : row));
        }
      }
    }
    updateShifts();
  } catch (error) {
    for (const [key, previous] of originals) {
      if (previous === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previous);
    }
    throw error;
  }
}

export function memberColorValue(value) {
  const color = String(value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(color) ? color : "";
}

function storedAvatar(src) {
  const value = String(src || "");
  if (!value || value.startsWith("blob:")) return "";
  if (value.length > 180000) throw new Error("That photo is too large.");
  return value;
}

function normalizeLocalMember(row) {
  const name = String(row?.name || "").trim();
  if (!name) return null;
  return {
    name,
    email: String(row.email || ""),
    phone: String(row.phone || ""),
    role: row.role === "Workspace Owner" ? "Workspace Owner" : "No Access",
    avatarSrc: row.avatarSrc ?? DEMO_AVATARS.get(name) ?? "",
    avatarInitial: name.slice(0, 1).toUpperCase(),
    color: memberColorValue(row.color),
  };
}

function publishTeamRows(rows) {
  TEAM.splice(0, TEAM.length, ...rows);
  setLocalShiftRoster(businessId === "" ? TEAM : SHIFT_TEAM);
  rememberMemberColors(TEAM);
}

function resetTeam() {
  const signedIn = Boolean(loadAuthSession());
  businessId = signedIn ? null : "";
  setRemoteShiftWeek(null);
  publishTeamRows(signedIn ? [] : (readLocalTeam() ?? DEMO_TEAM).map(normalizeLocalMember).filter(Boolean));
}

resetTeam();
globalThis.addEventListener?.("sessions:tenant-changed", resetTeam);

function fromStaffRow(row) {
  const name = String(row.name || "").trim();
  return {
    id: row.id,
    name,
    email: row.email || "",
    phone: row.phone || "",
    role: row.role || "No Access",
    avatarSrc: row.avatar_url || "",
    avatarInitial: name.slice(0, 1).toUpperCase() || "?",
    color: memberColorValue(row.color),
  };
}

const PHOTO_SIZE = 128;

export function readMemberPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      reject(new Error("Choose an image."));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = PHOTO_SIZE;
      canvas.height = PHOTO_SIZE;
      const scale = Math.max(PHOTO_SIZE / image.width, PHOTO_SIZE / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      canvas.getContext("2d").drawImage(image, (PHOTO_SIZE - width) / 2, (PHOTO_SIZE - height) / 2, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that photo."));
    };
    image.src = url;
  });
}

function blockFromShift(row) {
  if (row.kind === "closed" || row.start_minutes == null || row.end_minutes == null) {
    return { kind: row.kind === "shift" ? "closed" : row.kind };
  }
  return { kind: row.kind, start: row.start_minutes, end: row.end_minutes };
}

export function listTeam() {
  return rosterIsCurrent() ? TEAM : [];
}

function rosterIsCurrent() {
  if (!loadAuthSession()) return businessId === "";
  return Boolean(businessId) && businessId === activeTenantId();
}

function requireRoster(expected = businessId) {
  if (expected !== businessId || !rosterIsCurrent()) throw new Error("Reload your shop’s team before saving.");
}

export async function loadShopTeam() {
  resetTeam();
  if (businessId === "") return TEAM;
  const business = await currentBusiness();
  if (!business?.id) return TEAM;
  const rows = await shopRequest(
    `staff?select=id,name,email,phone,role,color,avatar_url,staff_shifts(weekday,kind,start_minutes,end_minutes)&business_id=eq.${business.id}&order=created_at.asc`,
  );
  if (!Array.isArray(rows)) throw new Error("Could not load your team.");
  if (!loadAuthSession() || activeTenantId() !== business.id) throw new Error("Your shop changed. Reload your team.");
  const staff = rows.map(fromStaffRow);
  const week = Object.create(null);
  for (const [index, member] of rows.entries()) {
    const days = defaultDays();
    for (const shift of member.staff_shifts ?? []) {
      if (shift.weekday >= 0 && shift.weekday <= 6) days[shift.weekday] = blockFromShift(shift);
    }
    week[staff[index].name] = days;
  }
  businessId = business.id;
  publishTeamRows(staff);
  setRemoteShiftWeek(week, businessId);
  return TEAM;
}

function confirmedRow(result, label) {
  const rows = Array.isArray(result) ? result : [result];
  if (rows.length !== 1 || !rows[0]) throw new Error(`Could not confirm the ${label} save. Reload and try again.`);
  return rows[0];
}

export async function saveShiftDay(name, dayIndex, block) {
  const shop = businessId;
  requireRoster();
  const member = TEAM.find((person) => person.name === name);
  if (!member || (shop && !member.id)) throw new Error("Team member not found.");
  if (shop) {
    const timed = block.kind !== "closed" && block.start != null && block.end != null;
    const result = await shopRequest("staff_shifts?on_conflict=staff_id,weekday", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: {
        staff_id: member.id,
        weekday: dayIndex,
        kind: block.kind,
        start_minutes: timed ? block.start : null,
        end_minutes: timed ? block.end : null,
      },
    });
    requireRoster(shop);
    const row = confirmedRow(result, "shift");
    if (row.staff_id !== member.id || row.weekday !== dayIndex || !row.kind) throw new Error("Could not confirm the shift save.");
    block = blockFromShift(row);
  }
  writeShiftDay(member.name, dayIndex, block);
  return block;
}

function nameKey(name) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

async function saveMember(input, previous) {
  requireRoster();
  const shop = businessId;
  const name = String(input?.name || "").trim();
  if (!name) throw new Error("Enter a team member’s name.");
  const key = nameKey(name);
  const pendingKey = `${shop}:${key}`;
  if (pendingNames.has(pendingKey) || TEAM.some((person) => person !== previous && nameKey(person.name) === key)) {
    throw new Error("A team member with that name already exists.");
  }
  const draft = normalizeLocalMember({
    ...input,
    name,
    email: String(input.email || "").trim(),
    phone: String(input.phone || "").trim(),
    avatarSrc: storedAvatar(input.avatarSrc),
    color: memberColorValue(input.color) || previous?.color,
  });
  if (!previous && !draft.color) {
    const used = new Set(TEAM.map((person) => memberColor(person.name)));
    draft.color = nextMemberColor(TEAM.length, used);
  }
  let saved = draft;
  if (shop) {
    pendingNames.add(pendingKey);
    try {
      const path = previous ? `staff?id=eq.${previous.id}&business_id=eq.${shop}` : "staff";
      const result = await shopRequest(path, {
        method: previous ? "PATCH" : "POST",
        prefer: "return=representation",
        body: {
          ...(!previous && { business_id: shop }),
          name,
          email: draft.email || null,
          phone: draft.phone || null,
          role: draft.role,
          avatar_url: draft.avatarSrc || null,
          color: draft.color || null,
        },
      });
      requireRoster(shop);
      const row = confirmedRow(result, "team member");
      if (!row.id || !row.name?.trim() || (previous && row.id !== previous.id) || (row.business_id && row.business_id !== shop)) {
        throw new Error("Could not confirm the team member save.");
      }
      saved = fromStaffRow(row);
    } finally {
      pendingNames.delete(pendingKey);
    }
  }
  const rows = previous ? TEAM.map((person) => person === previous ? saved : person) : [...TEAM, saved];
  const updateShifts = () => {
    if (previous) moveShiftMember(previous.name, saved.name);
    else addShiftMember(saved.name, defaultDays());
  };
  if (shop) updateShifts();
  else writeLocalTeam(rows, updateShifts, previous?.name, saved.name);
  publishTeamRows(rows);
  return saved;
}

export async function updateTeamMember(member, previous = member) {
  requireRoster();
  const original = TEAM.find((person) => previous?.id ? person.id === previous.id : person.name === previous?.name);
  if (!original || (businessId && !original.id)) throw new Error("Team member not found.");
  return saveMember({ ...original, ...member }, original);
}

export async function appendTeamMember(input) {
  return saveMember(input);
}

export function teamSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const member = fromStaffRow({
    id: "s1",
    name: "Ava Nguyen",
    email: null,
    phone: "+61 4",
    role: "No Access",
    avatar_url: "data:image/jpeg;base64,abc",
    color: "#AABBCC",
  });
  assert(
    member.email === "" && member.avatarInitial === "A" && member.role === "No Access" && member.color === "#aabbcc",
    "member",
  );
  assert(member.avatarSrc.startsWith("data:image/jpeg"), "photo");
  assert(memberColorValue("nope") === "", "bad colour");
  rememberMemberColors([{ name: "Ava Nguyen", color: "#112233" }]);
  assert(memberColor("Ava Nguyen") === "#112233", "saved colour");
  rememberMemberColors(TEAM);
  const day = blockFromShift({ kind: "shift", start_minutes: 600, end_minutes: 1140 });
  assert(day.kind === "shift" && day.start === 600 && day.end === 1140, "shift");
  const closed = blockFromShift({ kind: "closed", start_minutes: null, end_minutes: null });
  assert(closed.kind === "closed" && closed.start == null, "closed");
}
