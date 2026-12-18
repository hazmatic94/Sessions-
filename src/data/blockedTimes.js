import { toNavigatorDateValue } from "/ds/src/components/patterns/navigator.js";
import { staffIdForName, startsAtIso } from "/src/data/appointments.js";
import { currentBusiness, loadAuthSession, shopRequest } from "/src/data/supabaseAuth.js";
import { localMockHost, tenantLocalKey } from "/src/data/tenantScope.js";

const STORAGE_KEY = "sessions.blockedTimes";

let cache = null;
let usingRemote = false;
let businessId = "";

function readLocalBlocks() {
  try {
    const parsed = JSON.parse(localStorage.getItem(tenantLocalKey(STORAGE_KEY)) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalBlocks(rows) {
  try {
    localStorage.setItem(tenantLocalKey(STORAGE_KEY), JSON.stringify(rows));
  } catch {
    // ponytail: storage can be blocked
  }
}

function fromBlockRow(row) {
  const start = new Date(row.starts_at);
  return {
    id: row.id,
    date: toNavigatorDateValue(start),
    staffName: row.staff?.name || "",
    hour: start.getHours(),
    minute: start.getMinutes(),
    durationMinutes: Number(row.duration_minutes) || 15,
    title: row.title || "",
  };
}

export function listBlockedTimes() {
  const rows = cache ?? readLocalBlocks();
  return rows.map((row) => ({ ...row }));
}

export function blockedTimesForStaffDay(date, staffName) {
  return (cache ?? readLocalBlocks())
    .filter((row) => row.date === date && row.staffName === staffName)
    .map((row) => ({ ...row }));
}

export async function loadShopBlockedTimes() {
  if (localMockHost() || !loadAuthSession()) {
    usingRemote = false;
    businessId = "";
    cache = readLocalBlocks();
    return listBlockedTimes();
  }
  const business = await currentBusiness();
  if (!business?.id) {
    usingRemote = false;
    businessId = "";
    cache = readLocalBlocks();
    return listBlockedTimes();
  }
  usingRemote = true;
  businessId = business.id;
  const rows = await shopRequest(
    `blocked_times?select=id,title,starts_at,duration_minutes,staff(name)&business_id=eq.${business.id}&order=starts_at.asc`,
  );
  cache = (Array.isArray(rows) ? rows : []).map(fromBlockRow);
  return listBlockedTimes();
}

export async function addBlockedTime({ date, staffName, start, duration, title }) {
  const block = {
    id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
    date,
    staffName,
    hour: Math.floor(start / 60),
    minute: start % 60,
    durationMinutes: duration,
    title: title || "",
  };
  if (!date || !staffName || !(duration > 0)) return null;
  if (!usingRemote) {
    const rows = [...readLocalBlocks(), block];
    writeLocalBlocks(rows);
    cache = rows;
    return block;
  }
  const created = await shopRequest("blocked_times", {
    method: "POST",
    body: {
      business_id: businessId,
      staff_id: await staffIdForName(staffName),
      starts_at: startsAtIso(block),
      duration_minutes: Math.max(1, Number(duration) || 15),
      title: block.title,
    },
  });
  const row = Array.isArray(created) ? created[0] : created;
  const saved = fromBlockRow({ ...row, staff: { name: staffName } });
  cache = [...(cache || []), saved];
  return saved;
}

export async function removeBlockedTime(id) {
  if (!id) return;
  if (usingRemote) await shopRequest(`blocked_times?id=eq.${id}`, { method: "DELETE" });
  const rows = (cache ?? readLocalBlocks()).filter((row) => row.id !== id);
  if (!usingRemote) writeLocalBlocks(rows);
  cache = rows;
}

globalThis.addEventListener?.("sessions:tenant-changed", () => {
  usingRemote = false;
  businessId = "";
  cache = null;
});

export function blockedTimesSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const iso = startsAtIso({ date: "2026-11-20", hour: 13, minute: 15 });
  const row = fromBlockRow({
    id: "b1",
    title: "Lunch",
    starts_at: iso,
    duration_minutes: 45,
    staff: { name: "Kale Emery" },
  });
  assert(row.staffName === "Kale Emery" && row.hour === 13 && row.minute === 15, "row");
  assert(row.date === "2026-11-20" && row.durationMinutes === 45 && row.title === "Lunch", "label");
}
