import { capitalizeLeading } from "/src/utils/nameCase.js";
import { currentBusiness, loadAuthSession, requireLoadedShop, shopRequest, shopRows } from "/src/data/supabaseAuth.js";
import { tenantLocalKey } from "/src/data/tenantScope.js";

const SERVICES_KEY = "sessions.services";

const DURATION_LABELS = new Map([
  [15, "15 min"],
  [30, "30 min"],
  [45, "45 min"],
  [60, "1 hr"],
  [90, "1 hr 30 min"],
  [120, "2 hr"],
]);

let cache = null;
let usingRemote = false;
let businessId = "";

const DEFAULT_SERVICES = [
  { name: "Skin fade", description: "", duration: "45 min", priceType: "fixed", price: "55.00" },
  { name: "Taper fade", description: "", duration: "45 min", priceType: "fixed", price: "50.00" },
  { name: "Zero fade", description: "", duration: "45 min", priceType: "fixed", price: "60.00" },
  { name: "Beard trim", description: "", duration: "30 min", priceType: "fixed", price: "25.00" },
  { name: "Buzz cut", description: "", duration: "30 min", priceType: "fixed", price: "35.00" },
  { name: "Line up", description: "", duration: "15 min", priceType: "fixed", price: "20.00" },
  { name: "Hot towel shave", description: "", duration: "30 min", priceType: "fixed", price: "40.00" },
  { name: "Kids cut", description: "", duration: "30 min", priceType: "fixed", price: "35.00" },
  { name: "Design", description: "", duration: "30 min", priceType: "from", price: "25.00" },
  { name: "Colour", description: "", duration: "1 hr", priceType: "from", price: "80.00" },
  { name: "Wash & style", description: "", duration: "30 min", priceType: "fixed", price: "30.00" },
];

function demoServices() {
  return DEFAULT_SERVICES.map((service) => ({ ...service }));
}

// ponytail: duration labels are "N min", "N hr", or "N hr M min"; anything else defaults to 15 min
export function durationMinutes(label) {
  const hours = /(\d+)\s*hr/.exec(String(label || ""));
  const mins = /(\d+)\s*min/.exec(String(label || ""));
  const total = (hours ? Number(hours[1]) * 60 : 0) + (mins ? Number(mins[1]) : 0);
  return total > 0 ? total : 15;
}

export function formatServicePrice(priceType, price) {
  if (priceType === "free") return "Free";
  const amount = `A$ ${Number(price || 0).toFixed(0)}`;
  return priceType === "from" ? `From ${amount}` : amount;
}

export function totalServicePrice(services) {
  const rows = (services || []).filter(Boolean);
  if (!rows.length) return "";
  if (rows.every((row) => row.priceType === "free")) return "Free";
  const total = rows.reduce((sum, row) => sum + (row.priceType === "free" ? 0 : Number(row.price) || 0), 0);
  const amount = `A$ ${total.toFixed(0)}`;
  return rows.some((row) => row.priceType === "from") ? `From ${amount}` : amount;
}

function namedService(service) {
  if (!service) return service;
  return { ...service, name: capitalizeLeading(String(service.name || "").trim()) };
}

function readLocalServices() {
  try {
    const raw = localStorage.getItem(tenantLocalKey(SERVICES_KEY));
    if (raw == null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && String(item.name || "").trim()).map(namedService);
  } catch {
    return [];
  }
}

function writeLocalServices(services) {
  try {
    localStorage.setItem(tenantLocalKey(SERVICES_KEY), JSON.stringify(services));
  } catch {
    throw new Error("Couldn’t save services on this device.");
  }
}

export function durationLabel(minutes) {
  return DURATION_LABELS.get(Number(minutes)) || `${Number(minutes) || 0} min`;
}

export function priceCents(price, priceType) {
  if (priceType === "free") return 0;
  return Math.max(0, Math.round(Number(price || 0) * 100));
}

function fromServiceRow(row) {
  return {
    id: row.id,
    name: capitalizeLeading(String(row.name || "").trim()),
    description: row.description || "",
    duration: durationLabel(row.duration_minutes),
    priceType: row.price_type,
    price: (Number(row.price_cents) / 100).toFixed(2),
  };
}

function toServiceRow(service) {
  return {
    name: capitalizeLeading(String(service.name || "").trim()),
    description: String(service.description || ""),
    duration_minutes: durationMinutes(service.duration),
    price_type: service.priceType || "fixed",
    price_cents: priceCents(service.price, service.priceType),
  };
}

export function listStoredServices() {
  const rows = cache ?? (loadAuthSession() ? [] : readLocalServices() ?? demoServices());
  return rows.map((row) => ({ ...row }));
}

export function listServicesForBooking() {
  return listStoredServices();
}

export async function loadShopServices() {
  usingRemote = false;
  businessId = "";
  cache = null;
  if (!loadAuthSession()) {
    cache = readLocalServices() ?? demoServices();
    return listStoredServices();
  }
  const business = await currentBusiness();
  if (!business?.id) throw new Error("No shop found for services.");
  const rows = await shopRows(
    `services?select=id,name,description,duration_minutes,price_type,price_cents&business_id=eq.${business.id}&order=created_at.asc,id.asc`,
  );
  requireLoadedShop(business.id);
  usingRemote = true;
  businessId = business.id;
  cache = rows.map(fromServiceRow);
  return listStoredServices();
}

export async function saveServices(services) {
  requireLoadedShop(businessId);
  const next = (services || []).map(namedService).filter((item) => item.name);
  if (!usingRemote) {
    const rows = next.map((row) => ({ ...row, id: row.id || globalThis.crypto.randomUUID() }));
    writeLocalServices(rows);
    cache = rows;
    globalThis.dispatchEvent?.(new CustomEvent("sessions:services-updated"));
    return listStoredServices();
  }
  const previous = new Map(cache.map((row) => [row.id, row]));
  const kept = new Set();
  const saved = [];
  for (const service of next) {
    const body = toServiceRow(service);
    if (service.id) {
      const original = previous.get(service.id);
      if (!original) throw new Error("Service not found. Reload your services.");
      if (JSON.stringify(body) === JSON.stringify(toServiceRow(original))) {
        saved.push(original);
      } else {
        const updated = await shopRequest(`services?id=eq.${service.id}&business_id=eq.${businessId}`, { method: "PATCH", body });
        if (!updated?.length) throw new Error("Service no longer available. Reload your services.");
        saved.push(fromServiceRow(updated[0]));
      }
      kept.add(service.id);
    } else {
      const created = await shopRequest("services", {
        method: "POST",
        body: { ...body, business_id: businessId },
      });
      const row = Array.isArray(created) ? created[0] : created;
      saved.push(fromServiceRow(row));
    }
  }
  for (const id of previous.keys()) {
    if (kept.has(id)) continue;
    const deleted = await shopRequest(`services?id=eq.${id}&business_id=eq.${businessId}`, { method: "DELETE" });
    if (!deleted?.length) throw new Error("Service no longer available. Reload your services.");
  }
  cache = saved;
  globalThis.dispatchEvent?.(new CustomEvent("sessions:services-updated"));
  return listStoredServices();
}

export async function appendService(service) {
  return saveServices([...listServicesForBooking(), service]);
}

globalThis.addEventListener?.("sessions:tenant-changed", () => {
  usingRemote = false;
  businessId = "";
  cache = null;
});

export function servicesSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  assert(priceCents("60.00", "fixed") === 6000, "dollars to cents");
  assert(priceCents("10", "free") === 0, "free price");
  assert(durationLabel(90) === "1 hr 30 min", "duration label");
  assert(durationMinutes("1 hr 30 min") === 90, "duration minutes");
  const row = fromServiceRow({
    id: "abc",
    name: "Zero fade",
    description: "",
    duration_minutes: 45,
    price_type: "fixed",
    price_cents: 6000,
  });
  assert(row.duration === "45 min" && row.price === "60.00" && row.id === "abc", "row shape");
}

export function readServiceFromForm(form) {
  if (!form) return null;
  const data = new FormData(form);
  const duration = form.querySelector('select[name="duration"]');
  return {
    name: capitalizeLeading(String(data.get("serviceName") || "").trim()),
    description: String(data.get("description") || ""),
    duration: duration?.selectedOptions?.[0]?.textContent?.trim() || "",
    priceType: String(data.get("priceType") || "fixed"),
    price: String(data.get("price") || "0.00"),
  };
}
