import { toNavigatorDateValue } from "/ds/src/components/patterns/navigator.js";
import { listAppointments, staffIdForName, startsAtIso } from "/src/data/appointments.js";
import { availabilityIssue } from "/src/data/availability.js";
import { currentBusiness, loadAuthSession, requireLoadedShop, shopRequest, shopRows } from "/src/data/supabaseAuth.js";
import { tenantLocalKey } from "/src/data/tenantScope.js";

const STORAGE_KEY = "sessions.blockedTimes";

let shop = null;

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
    throw new Error("Couldn’t save blocked times on this device.");
  }
}

function currentBlocks() {
  return loadAuthSession() ? shop?.rows ?? [] : readLocalBlocks();
}

function shopForWrite() {
  requireLoadedShop(shop?.id);
  if (!loadAuthSession()) return null;
  if (!shop) throw new Error("No shop loaded. Reload the calendar and try again.");
  return shop;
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
  return currentBlocks().map((row) => ({ ...row }));
}

export function blockedTimesForStaffDay(date, staffName) {
  return currentBlocks()
    .filter((row) => row.date === date && row.staffName === staffName)
    .map((row) => ({ ...row }));
}

export async function loadShopBlockedTimes() {
  shop = null;
  if (!loadAuthSession()) return listBlockedTimes();
  const business = await currentBusiness();
  if (!business?.id) throw new Error("No shop found for blocked times.");
  const rows = await shopRows(
    `blocked_times?select=id,title,starts_at,duration_minutes,staff(name)&business_id=eq.${business.id}&order=starts_at.asc,id.asc`,
  );
  requireLoadedShop(business.id);
  shop = { id: business.id, rows: rows.map(fromBlockRow) };
  return listBlockedTimes();
}

export function addBlockedTime(input) {
  return saveBlockedTime(input);
}

export async function updateBlockedTime(id, input) {
  if (!id) throw new Error("Select a blocked time.");
  return saveBlockedTime(input, id);
}

async function saveBlockedTime({ date, staffName, start, duration, title }, editId = null) {
  const target = shopForWrite();
  if (!date || !staffName || !Number.isInteger(start) || start < 0 ||
      !Number.isInteger(duration) || duration <= 0 || start + duration > 24 * 60) {
    throw new Error("Choose a team member, date and valid time range.");
  }
  const block = {
    id: editId ?? globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
    date,
    staffName,
    hour: Math.floor(start / 60),
    minute: start % 60,
    durationMinutes: duration,
    title: title || "",
  };
  const rows = target ? target.rows : readLocalBlocks();
  if (editId && !rows.some((row) => row.id === editId)) {
    throw new Error("This blocked time no longer exists. Reload the calendar.");
  }
  const others = editId ? rows.filter((row) => row.id !== editId) : rows;
  const issue = availabilityIssue(block, listAppointments(), others);
  if (issue === "Booked") throw new Error("This time overlaps an appointment.");
  if (issue === "Blocked") throw new Error("This time overlaps another block.");
  if (issue) throw new Error("Choose a time within the team member’s shift.");
  if (!target) {
    writeLocalBlocks(editId ? rows.map((row) => row.id === editId ? block : row) : [...rows, block]);
    return block;
  }
  const staffId = await staffIdForName(staffName);
  if (!staffId) throw new Error("Choose an existing team member.");
  const shift = {
    p_staff_id: staffId,
    p_starts_at: startsAtIso(block),
    p_minutes: duration,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  let result;
  if (editId) {
    // Recheck the roster before the in-place update. The database trigger
    // checks concurrent appointments and other blocks during the PATCH.
    await shopRequest("rpc/check_staff_shift", { method: "POST", body: shift });
    requireLoadedShop(target.id);
    result = await shopRequest(`blocked_times?id=eq.${encodeURIComponent(editId)}&business_id=eq.${target.id}`, {
      method: "PATCH",
      body: { staff_id: staffId, starts_at: shift.p_starts_at, duration_minutes: duration, title: block.title },
    });
  } else {
    result = await shopRequest("rpc/add_blocked_time", {
      method: "POST",
      body: { ...shift, p_business_id: target.id, p_title: block.title },
    });
  }
  const row = Array.isArray(result) ? result[0] : result;
  if (!row?.id || (editId && row.id !== editId)) throw new Error("Couldn’t save blocked time. Reload the calendar.");
  const saved = fromBlockRow({ ...row, staff: { name: staffName } });
  if (editId) target.rows = target.rows.map((item) => item.id === editId ? saved : item);
  else target.rows.push(saved);
  return saved;
}

export async function removeBlockedTime(id) {
  const target = shopForWrite();
  if (!id) throw new Error("Select a blocked time.");
  if (!target) {
    writeLocalBlocks(readLocalBlocks().filter((row) => row.id !== id));
    return;
  }
  const deleted = await shopRequest(`blocked_times?id=eq.${encodeURIComponent(id)}&business_id=eq.${target.id}`, {
    method: "DELETE",
  });
  if (!deleted?.length) throw new Error("Couldn’t remove blocked time. Reload the calendar.");
  target.rows = target.rows.filter((row) => row.id !== id);
}

globalThis.addEventListener?.("sessions:tenant-changed", () => {
  shop = null;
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
