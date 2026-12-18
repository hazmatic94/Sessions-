/** ponytail: isolates localStorage demo/offline caches per business_id; upgrade path — active tenant in auth session JWT claim */

const ACTIVE_TENANT_KEY = "sessions.tenant.id";

export function localMockHost() {
  const host = globalThis.location?.hostname;
  return host === "localhost" || host === "127.0.0.1";
}

export const TENANT_LOCAL_PREFIXES = [
  "sessions.clients",
  "sessions.services",
  "sessions.team",
  "sessions.shifts",
  "sessions.appointments",
  "sessions.blockedTimes",
  "sessions.shiftRepeats",
  "sessions.calendarStaff",
];

export function activeTenantId() {
  try {
    return localStorage.getItem(ACTIVE_TENANT_KEY) || "";
  } catch {
    return "";
  }
}

export function tenantLocalKey(base) {
  const id = activeTenantId();
  return id ? `${base}::${id}` : base;
}

export function clearTenantLocalData() {
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key) continue;
      if (TENANT_LOCAL_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}::`))) {
        keys.push(key);
      }
    }
    keys.forEach((key) => localStorage.removeItem(key));
    localStorage.removeItem("sessions.signup");
  } catch {
    // storage blocked
  }
}

/** Returns true when the active shop changed and local tenant caches were cleared. */
export function ensureActiveTenant(businessId) {
  const id = String(businessId || "").trim();
  if (!id) return false;
  const prev = activeTenantId();
  if (prev === id) return false;
  clearTenantLocalData();
  try {
    localStorage.setItem(ACTIVE_TENANT_KEY, id);
  } catch {
    // storage blocked
  }
  globalThis.dispatchEvent?.(new CustomEvent("sessions:tenant-changed", { detail: { businessId: id } }));
  return true;
}

export function clearActiveTenant() {
  clearTenantLocalData();
  try {
    localStorage.removeItem(ACTIVE_TENANT_KEY);
  } catch {
    // storage blocked
  }
}

(() => {
  const saved = activeTenantId();
  try {
    localStorage.setItem(ACTIVE_TENANT_KEY, "self-check");
    if (tenantLocalKey("sessions.clients") !== "sessions.clients::self-check") throw new Error("tenantLocalKey");
  } finally {
    if (saved) localStorage.setItem(ACTIVE_TENANT_KEY, saved);
    else localStorage.removeItem(ACTIVE_TENANT_KEY);
  }
})();