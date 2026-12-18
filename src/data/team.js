import { addShiftMember, demoShiftWeek, memberColor, moveShiftMember, nextMemberColor, rememberMemberColors, setRemoteShiftWeek, SHIFT_TEAM, writeShiftDay } from "/src/pages/shiftStore.js";
import { currentBusiness, loadAuthSession, shopRequest } from "/src/data/supabaseAuth.js";
import { localMockHost, tenantLocalKey } from "/src/data/tenantScope.js";

const SHIFT_START = 10 * 60;
const SHIFT_END = 19 * 60;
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

export const TEAM = DEMO_TEAM;

let members = null;
let usingRemote = false;
let businessId = "";

function readLocalTeam() {
  try {
    const raw = localStorage.getItem(tenantLocalKey(TEAM_KEY));
    if (raw == null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((member) => member?.name) : [];
  } catch {
    return [];
  }
}

function writeLocalTeam(rows) {
  try {
    localStorage.setItem(tenantLocalKey(TEAM_KEY), JSON.stringify(rows));
  } catch {
    // ponytail: storage can be blocked
  }
}

function defaultDays() {
  return Array.from({ length: 7 }, (_, index) =>
    index === 6 ? { kind: "closed" } : { kind: "shift", start: SHIFT_START, end: SHIFT_END },
  );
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

function publishMemberColors() {
  rememberMemberColors(members);
}

function normalizeLocalMember(row) {
  const name = String(row?.name || "").trim();
  if (!name) return null;
  return {
    name,
    email: String(row.email || ""),
    phone: String(row.phone || ""),
    role: row.role === "Workspace Owner" ? "Workspace Owner" : "No Access",
    avatarSrc: row.avatarSrc || DEMO_AVATARS.get(name) || "",
    avatarInitial: row.avatarInitial || name.slice(0, 1).toUpperCase() || "?",
    color: memberColorValue(row.color),
  };
}

function publishTeamRows(rows) {
  members = rows;
  TEAM.splice(0, TEAM.length, ...rows);
  publishMemberColors();
}

const savedTeam = readLocalTeam();
if (savedTeam?.length && !loadAuthSession()) {
  const rows = savedTeam.map(normalizeLocalMember).filter(Boolean);
  if (rows.length) publishTeamRows(rows);
}

function fromStaffRow(row) {
  const name = String(row.name || "");
  return {
    id: row.id,
    name,
    email: row.email || "",
    phone: row.phone || "",
    role: row.role || "No Access",
    avatarSrc: row.avatar_url || DEMO_AVATARS.get(name) || "",
    avatarInitial: name.trim().slice(0, 1).toUpperCase() || "?",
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
  if (members) return members;
  return loadAuthSession() ? [] : [...TEAM];
}

export async function loadShopTeam() {
  // ponytail: localhost shows the demo roster and seeded week so this machine isn't an empty shop. Any other host still loads the signed-in staff.
  if (localMockHost()) {
    usingRemote = false;
    businessId = "";
    publishTeamRows(DEMO_TEAM.map((member) => ({ ...member })));
    setRemoteShiftWeek(demoShiftWeek());
    return members;
  }
  if (!loadAuthSession()) {
    usingRemote = false;
    businessId = "";
    publishTeamRows(readLocalTeam() ?? DEMO_TEAM.map((member) => ({ ...member })));
    setRemoteShiftWeek(null);
    return members;
  }
  const business = await currentBusiness();
  if (!business?.id) {
    usingRemote = false;
    businessId = "";
    publishTeamRows([]);
    setRemoteShiftWeek(null);
    return members;
  }
  usingRemote = true;
  businessId = business.id;
  const rows = await shopRequest(
    `staff?select=id,name,email,phone,role,staff_shifts(weekday,kind,start_minutes,end_minutes)&business_id=eq.${business.id}&order=created_at.asc`,
  );
  const staff = Array.isArray(rows) ? rows : [];
  publishTeamRows(staff.map(fromStaffRow));
  const week = Object.fromEntries(members.map((member) => [member.name, defaultDays()]));
  for (const member of staff) {
    for (const shift of member.staff_shifts ?? []) {
      if (shift.weekday >= 0 && shift.weekday <= 6) week[member.name][shift.weekday] = blockFromShift(shift);
    }
  }
  setRemoteShiftWeek(week);
  return members;
}

export async function updateTeamMember(member, previous) {
  member.color = memberColorValue(member.color);
  member.avatarSrc = storedAvatar(member.avatarSrc);
  if (usingRemote && member?.id) {
    await shopRequest(`staff?id=eq.${member.id}`, {
      method: "PATCH",
      body: {
        name: String(member.name || "").trim(),
        email: String(member.email || "").trim() || null,
        phone: String(member.phone || "").trim() || null,
        role: member.role === "Workspace Owner" ? "Workspace Owner" : "No Access",
        avatar_url: member.avatarSrc || null,
        color: member.color || null,
      },
    });
  } else {
    writeLocalTeam(members);
  }
  if (previous?.name && previous.name !== member.name) moveShiftMember(previous.name, member.name);
  publishMemberColors();
  return member;
}

export async function saveShiftDay(name, dayIndex, block) {
  if (usingRemote) {
    const member = (members || []).find((person) => person.name === name);
    if (!member?.id) return;
    const timed = block.kind !== "closed" && block.start != null && block.end != null;
    await shopRequest("staff_shifts?on_conflict=staff_id,weekday", {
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
  }
  writeShiftDay(name, dayIndex, block);
}

export async function appendTeamMember(input) {
  const name = String(input?.name || "").trim();
  if (!name) return null;
  const role = input?.role === "Workspace Owner" ? "Workspace Owner" : "No Access";
  if (!members) members = TEAM;
  if (members.some((member) => member.name === name)) return null;
  const draft = {
    name,
    email: String(input?.email || "").trim(),
    phone: String(input?.phone || "").trim(),
    role,
    avatarSrc: storedAvatar(input?.avatarSrc) || DEMO_AVATARS.get(name) || "",
    avatarInitial: name.slice(0, 1).toUpperCase() || "?",
    color: memberColorValue(input?.color) || nextMemberColor(members.length),
  };
  if (!usingRemote) {
    members.push(draft);
    writeLocalTeam(members);
    addShiftMember(name, defaultDays());
    publishMemberColors();
    return draft;
  }
  const created = await shopRequest("staff", {
    method: "POST",
    body: {
      business_id: businessId,
      name: draft.name,
      email: draft.email || null,
      phone: draft.phone || null,
      role,
      avatar_url: draft.avatarSrc || null,
      color: draft.color || null,
    },
  });
  const row = fromStaffRow(Array.isArray(created) ? created[0] : created);
  if (!row.color) row.color = draft.color;
  if (!row.avatarSrc) row.avatarSrc = draft.avatarSrc;
  members.push(row);
  addShiftMember(row.name, defaultDays());
  publishMemberColors();
  return row;
}

globalThis.addEventListener?.("sessions:tenant-changed", () => {
  usingRemote = false;
  businessId = "";
  publishTeamRows(loadAuthSession() ? [] : DEMO_TEAM.map((member) => ({ ...member })));
  setRemoteShiftWeek(null);
});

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
  rememberMemberColors([]);
  const day = blockFromShift({ kind: "shift", start_minutes: 600, end_minutes: 1140 });
  assert(day.kind === "shift" && day.start === 600 && day.end === 1140, "shift");
  const closed = blockFromShift({ kind: "closed", start_minutes: null, end_minutes: null });
  assert(closed.kind === "closed" && closed.start == null, "closed");
}
