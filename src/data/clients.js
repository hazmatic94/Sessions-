import { capitalizeWords } from "/src/utils/nameCase.js";
import { currentBusiness, loadAuthSession, requireLoadedShop, shopRequest, shopRows } from "/src/data/supabaseAuth.js";
import { tenantLocalKey } from "/src/data/tenantScope.js";

const CLIENTS_KEY = "sessions.clients";

// ponytail: demo booking hides these staff names; a signed-in shop lists every client. Keep in step with SHIFT_TEAM.
const DEMO_STAFF_NAMES = new Set(["Harry Maher", "Kale Emery", "Connor Braddock"]);

const DEMO_CLIENTS = [
  {
    name: "Harry Maher",
    email: "harrymaherdesign@gmail.com",
    phone: "+61 461455500",
    sales: "A$ 5040",
    createdOn: "Jun 18, 2024",
    avatarInitial: "H",
  },
  {
    name: "Larry June",
    email: "larry@sessions.com",
    phone: "+61 400112233",
    sales: "A$ 1280",
    createdOn: "Aug 2, 2024",
    avatarSrc: "/assets/demo/larry.jpg",
  },
  {
    name: "Marcus Bell",
    email: "marcus@sessions.com",
    phone: "+61 411223344",
    sales: "A$ 760",
    createdOn: "Mar 9, 2025",
    avatarInitial: "M",
  },
  {
    name: "Sofia Reyes",
    email: "sofia@sessions.com",
    phone: "+61 422334455",
    sales: "A$ 2140",
    createdOn: "Jan 14, 2025",
    avatarInitial: "S",
  },
  {
    name: "Wendy Smith",
    email: "wendy@sessions.com",
    phone: "+61 433445566",
    sales: "A$ 540",
    createdOn: "Sep 28, 2024",
    avatarInitial: "W",
  },
  {
    name: "Ava Nguyen",
    email: "ava@sessions.com",
    phone: "+61 444556677",
    sales: "A$ 980",
    createdOn: "Nov 3, 2024",
    avatarInitial: "A",
  },
  {
    name: "Jones Watson",
    email: "jones@sessions.com",
    phone: "+61 455667788",
    sales: "A$ 640",
    createdOn: "Dec 2, 2025",
    avatarInitial: "J",
  },
  {
    name: "Callum Caddick",
    email: "callum@sessions.com",
    phone: "+61 466778899",
    sales: "A$ 420",
    createdOn: "Feb 11, 2026",
    avatarInitial: "C",
  },
  {
    name: "Priya Shah",
    email: "priya@sessions.com",
    phone: "+61 477889900",
    sales: "A$ 1860",
    createdOn: "Apr 7, 2025",
    avatarInitial: "P",
  },
  {
    name: "Malik Brooks",
    email: "malik@sessions.com",
    phone: "+61 488990011",
    sales: "A$ 1120",
    createdOn: "Jul 19, 2025",
    avatarInitial: "M",
  },
  {
    name: "Elise Carter",
    email: "elise@sessions.com",
    phone: "+61 499001122",
    sales: "A$ 890",
    createdOn: "Oct 5, 2025",
    avatarInitial: "E",
  },
  {
    name: "Jonah Blake",
    email: "jonah@sessions.com",
    phone: "+61 410112244",
    sales: "A$ 1540",
    createdOn: "May 22, 2025",
    avatarInitial: "J",
  },
  {
    name: "Nina Costa",
    email: "nina@sessions.com",
    phone: "+61 421223355",
    sales: "A$ 730",
    createdOn: "Aug 30, 2025",
    avatarInitial: "N",
  },
  {
    name: "Owen Clarke",
    email: "owen@sessions.com",
    phone: "+61 432334466",
    sales: "A$ 2100",
    createdOn: "Jan 9, 2026",
    avatarInitial: "O",
  },
  {
    name: "Harper Diaz",
    email: "harper@sessions.com",
    phone: "+61 443445577",
    sales: "A$ 360",
    createdOn: "Mar 16, 2026",
    avatarInitial: "H",
  },
  {
    name: "Leo Park",
    email: "leo@sessions.com",
    phone: "+61 454556688",
    sales: "A$ 1280",
    createdOn: "Jun 4, 2026",
    avatarInitial: "L",
  },
  {
    name: "Samira Haddad",
    email: "samira@sessions.com",
    phone: "+61 465667799",
    sales: "A$ 2470",
    createdOn: "Sep 12, 2025",
    avatarInitial: "S",
  },
];

let cache = [];
export const CLIENTS = cache;
let usingRemote = false;
let businessId = "";

function demoClients() {
  return DEMO_CLIENTS.map((client) => ({ ...client }));
}

function replaceCache(rows) {
  cache.splice(0, cache.length, ...rows);
}

function readLocalClients() {
  try {
    const raw = localStorage.getItem(tenantLocalKey(CLIENTS_KEY));
    if (raw == null) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && String(item.name || "").trim()).map(namedClient);
  } catch {
    return [];
  }
}

function writeLocalClients(clients) {
  try {
    localStorage.setItem(tenantLocalKey(CLIENTS_KEY), JSON.stringify(clients));
  } catch {
    throw new Error("Couldn’t save clients on this device.");
  }
}

export function formatCreatedOn(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function namedClient(client) {
  if (!client) return client;
  const name = capitalizeWords(String(client.name || "").trim());
  return {
    ...client,
    name,
    avatarInitial: name.slice(0, 1).toUpperCase() || client.avatarInitial || "?",
  };
}

function fromClientRow(row) {
  const name = capitalizeWords(String(row.name || "").trim());
  return {
    id: row.id,
    name,
    email: row.email || "",
    phone: row.phone || "",
    sales: "A$ 0",
    createdOn: formatCreatedOn(row.created_at),
    avatarInitial: name.trim().slice(0, 1).toUpperCase() || "?",
    avatarSrc: row.avatar_url || "",
  };
}

function storedAvatar(src) {
  const value = String(src || "");
  if (!value || value.startsWith("blob:")) return "";
  if (value.length > 180000) throw new Error("That photo is too large.");
  return value;
}

function toClientRow(client) {
  return {
    name: capitalizeWords(String(client.name || "").trim()),
    email: String(client.email || "").trim() || null,
    phone: String(client.phone || "").trim() || null,
    avatar_url: storedAvatar(client.avatarSrc) || null,
  };
}

function readPhotoFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadPhoto(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read that photo."));
    image.src = src;
  });
}

function jpegPhoto(image, size, quality) {
  const scale = Math.min(1, size / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function fitClientPhoto(file) {
  if (!file?.type?.startsWith("image/")) throw new Error("Choose an image.");
  const image = await loadPhoto(await readPhotoFile(file));
  let size = 320;
  let quality = 0.8;
  let result = "";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    result = jpegPhoto(image, size, quality);
    if (result.length <= 180000) return result;
    size = Math.round(size * 0.75);
    quality = Math.max(0.5, quality - 0.1);
  }
  throw new Error("That photo is too large.");
}

export function clientFromForm(form) {
  const data = new FormData(form);
  const first = capitalizeWords(String(data.get("firstName") || "").trim());
  const last = capitalizeWords(String(data.get("lastName") || "").trim());
  const name = [first, last].filter(Boolean).join(" ");
  const local = String(data.get("phone") || "").trim();
  const code = String(data.get("countryCode") || "+61");
  return {
    name,
    email: String(data.get("email") || "").trim(),
    phone: local ? `${code} ${local}` : "",
    avatarInitial: name.slice(0, 1).toUpperCase() || "?",
  };
}

export function listClients() {
  return cache;
}

export function listClientsForBooking() {
  if (usingRemote) return cache.map((client) => ({ ...client }));
  return cache.filter((client) => !DEMO_STAFF_NAMES.has(client.name)).map((client) => ({ ...client }));
}

export function clientPickKey(client) {
  return client?.id || client?.email || client?.name || "";
}

export async function loadShopClients() {
  usingRemote = false;
  businessId = "";
  if (!loadAuthSession()) {
    const stored = readLocalClients();
    replaceCache(stored ?? demoClients());
    return listClients();
  }
  replaceCache([]);
  const business = await currentBusiness();
  if (!business?.id) throw new Error("No shop found for clients.");
  const rows = await shopRows(
    `clients?select=id,name,email,phone,created_at,avatar_url&business_id=eq.${business.id}&order=created_at.asc,id.asc`,
  );
  requireLoadedShop(business.id);
  usingRemote = true;
  businessId = business.id;
  replaceCache(rows.map(fromClientRow));
  return listClients();
}

function findClientIndex(idOrName) {
  return cache.findIndex((client) => client.id === idOrName || client.name === idOrName);
}

export async function appendClient(input) {
  requireLoadedShop(businessId);
  const draft = {
    name: capitalizeWords(String(input?.name || "").trim()),
    email: String(input?.email || "").trim(),
    phone: String(input?.phone || "").trim(),
    sales: "A$ 0",
    createdOn: formatCreatedOn(new Date().toISOString()),
    avatarInitial: String(input?.avatarInitial || input?.name || "?").trim().slice(0, 1).toUpperCase() || "?",
    avatarSrc: storedAvatar(input?.avatarSrc),
  };
  if (!draft.name) return null;
  if (!draft.avatarSrc) delete draft.avatarSrc;
  if (!usingRemote) {
    draft.id = globalThis.crypto?.randomUUID?.() || String(Date.now());
    writeLocalClients([...cache, draft]);
    cache.push(draft);
    return draft;
  }
  const created = await shopRequest("clients", {
    method: "POST",
    body: { ...toClientRow(draft), business_id: businessId },
  });
  const row = fromClientRow(Array.isArray(created) ? created[0] : created);
  cache.push(row);
  return row;
}

export async function updateClient(idOrName, input) {
  requireLoadedShop(businessId);
  const index = findClientIndex(idOrName);
  if (index < 0) return null;
  const current = cache[index];
  const previous = { ...current };
  const name = capitalizeWords(String(input?.name || "").trim());
  if (!name) return null;
  Object.assign(current, {
    name,
    email: String(input?.email || "").trim(),
    phone: String(input?.phone || "").trim(),
    avatarInitial: name.slice(0, 1).toUpperCase() || "?",
  });
  if (input && "avatarSrc" in input) {
    const avatarSrc = storedAvatar(input.avatarSrc);
    if (avatarSrc) current.avatarSrc = avatarSrc;
    else delete current.avatarSrc;
  }
  try {
    if (!usingRemote) {
      writeLocalClients(cache);
      return current;
    }
    const updated = await shopRequest(`clients?id=eq.${current.id}&business_id=eq.${businessId}`, { method: "PATCH", body: toClientRow(current) });
    if (!updated?.length) throw new Error("Client no longer available. Reload your clients.");
    return current;
  } catch (error) {
    Object.assign(current, previous);
    throw error;
  }
}

export async function removeClient(idOrName) {
  requireLoadedShop(businessId);
  const index = findClientIndex(idOrName);
  if (index < 0) return;
  const current = cache[index];
  if (usingRemote) {
    const deleted = await shopRequest(`clients?id=eq.${current.id}&business_id=eq.${businessId}`, { method: "DELETE" });
    if (!deleted?.length) throw new Error("Client no longer available. Reload your clients.");
  } else {
    writeLocalClients(cache.filter((row) => row !== current));
  }
  cache.splice(index, 1);
}

globalThis.addEventListener?.("sessions:tenant-changed", () => {
  usingRemote = false;
  businessId = "";
  replaceCache(loadAuthSession() ? [] : readLocalClients() ?? demoClients());
});

export function clientsSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const row = fromClientRow({
    id: "c1",
    name: "Ava Nguyen",
    email: null,
    phone: "+61 444",
    created_at: "2024-06-18T12:00:00.000Z",
  });
  assert(row.id === "c1" && row.email === "" && row.sales === "A$ 0" && row.avatarInitial === "A", "row shape");
  assert(row.createdOn === "Jun 18, 2024" && row.avatarSrc === "", "created on");
  assert(fromClientRow({ id: "c1", name: "Ava Nguyen", avatar_url: "data:image/jpeg;base64,abc", created_at: "2024-06-18T12:00:00.000Z" }).avatarSrc.startsWith("data:image/jpeg"), "photo");
  assert(toClientRow({ name: " Ava ", email: "", phone: " +61 4 " }).email === null, "blank email");
  assert(toClientRow({ name: "Ava", avatarSrc: "blob:preview" }).avatar_url === null, "preview photo");
  assert(clientPickKey({ id: "c1", email: "a@b.c" }) === "c1", "pick id");
  assert(clientPickKey({ email: "a@b.c" }) === "a@b.c", "pick email");
}
