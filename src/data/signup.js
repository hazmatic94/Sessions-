/**
 * New-shop signup.
 * Email code is Supabase Auth. The draft stays in localStorage "sessions.signup"
 * until the done screen calls create_shop, which writes public.businesses.
 * An email that already owns a shop goes straight into that shop.
 */
import { loadAccount, saveAccount } from "./account.js";
import { createShop, currentBusiness, loadAuthSession, shopRequest } from "./supabaseAuth.js";
import { ensureActiveTenant } from "./tenantScope.js";

const SIGNUP_KEY = "sessions.signup";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const TEAM_SIZES = [
  { id: "just-me", label: "It's Just Me" },
  { id: "2-5", label: "2-5 Staff" },
  { id: "6-10", label: "6-10 Staff" },
  { id: "11+", label: "11+ Staff" },
];

export function normalizeSignupEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  return EMAIL.test(email) ? email : null;
}

export function normalizeShopProfile({ email, website, businessName }) {
  const normalizedEmail = normalizeSignupEmail(email);
  if (!normalizedEmail) throw new Error("Enter a valid email");
  const name = String(businessName || "").trim();
  if (!name) throw new Error("Enter your business name");
  const site = String(website || "").trim();
  return {
    email: normalizedEmail,
    businessName: name,
    website: site || null,
  };
}

export function normalizeTeamSize(value) {
  const id = String(value || "");
  return TEAM_SIZES.some((size) => size.id === id) ? id : null;
}

function coordinate(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function normalizeLocation({ address, mobileOnly }) {
  const mobile = Boolean(mobileOnly);
  const line = String(address || "").trim();
  if (!mobile && !line) throw new Error("Enter your address");
  return { address: mobile ? null : line, mobileOnly: mobile };
}

function readDraft() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIGNUP_KEY) || "");
    if (!parsed || typeof parsed !== "object") return null;
    const email = normalizeSignupEmail(parsed.email);
    if (!email) return null;
    return {
      email,
      businessName: String(parsed.businessName || ""),
      website: parsed.website ? String(parsed.website) : null,
      teamSize: normalizeTeamSize(parsed.teamSize),
      address: parsed.address ? String(parsed.address) : null,
      mobileOnly: Boolean(parsed.mobileOnly),
      lat: coordinate(parsed.lat),
      lon: coordinate(parsed.lon),
      step: parsed.step === "location" ? "location" : parsed.step === "team" ? "team" : "shop",
      updatedAt: String(parsed.updatedAt || ""),
    };
  } catch {
    return null;
  }
}

function writeDraft(draft) {
  const next = { ...draft, step: draft.step || "shop", updatedAt: new Date().toISOString() };
  try {
    localStorage.setItem(SIGNUP_KEY, JSON.stringify(next));
  } catch {
    // ponytail: storage can be blocked; the page still holds what they typed
  }
  return next;
}

export function loadSignup() {
  return readDraft();
}

/**
 * Later → supabase.auth.signInWithOtp({ email })
 * @returns {Promise<{ next: string }>}
 */
export function routeAfterEmail(email, account) {
  const normalized = normalizeSignupEmail(email);
  if (!normalized) return null;
  if (
    account?.businessId &&
    account?.businessName &&
    String(account.email || "").toLowerCase() === normalized
  ) {
    return "/";
  }
  return "/signup/shop";
}

export function shopAccountFromDraft(draft) {
  if (!draft?.email || !draft.businessName || !draft.teamSize) return null;
  if (!draft.mobileOnly && !draft.address) return null;
  return {
    name: "",
    email: draft.email,
    phone: "",
    password: "",
    businessName: draft.businessName,
    website: draft.website || null,
    teamSize: draft.teamSize,
    address: draft.mobileOnly ? null : draft.address,
    mobileOnly: Boolean(draft.mobileOnly),
    lat: draft.mobileOnly ? null : draft.lat ?? null,
    lon: draft.mobileOnly ? null : draft.lon ?? null,
    pendingEmailChange: null,
    pendingPhoneChange: null,
    pendingPasswordReset: null,
  };
}

export function rememberSignupEmail(email) {
  return startShopSignup(email);
}

/** New shop onboarding: empty forms unless the same email is mid-wizard. */
export function startShopSignup(email) {
  const normalized = normalizeSignupEmail(email);
  if (!normalized) throw new Error("Enter a valid email");
  const current = readDraft();
  const resuming =
    current?.email === normalized &&
    (Boolean(current.businessName) || current.step === "team" || current.step === "location");
  const draft = resuming
    ? { ...current, email: normalized }
    : {
        email: normalized,
        businessName: "",
        website: null,
        teamSize: null,
        address: null,
        mobileOnly: false,
        lat: null,
        lon: null,
        step: "shop",
      };
  writeDraft(draft);
  return draft;
}

export function clearSignupDraft() {
  try {
    localStorage.removeItem(SIGNUP_KEY);
  } catch {
    // ponytail: storage blocked
  }
}

export function rememberBusiness(business, email) {
  const account = {
    name: "",
    email: normalizeSignupEmail(email) || String(email || ""),
    phone: "",
    password: "",
    businessName: business.name,
    website: business.website || null,
    teamSize: business.team_size || null,
    address: business.address || null,
    mobileOnly: Boolean(business.mobile_only),
    lat: business.lat ?? null,
    lon: business.lon ?? null,
    pendingEmailChange: null,
    pendingPhoneChange: null,
    pendingPasswordReset: null,
  };
  saveAccount(account);
  if (business?.id) ensureActiveTenant(business.id);
  return account;
}

export async function activateShop() {
  const account = shopAccountFromDraft(readDraft());
  if (!account) return null;
  saveAccount(account);
  if (!loadAuthSession()) return account;
  const additional = sessionStorage.getItem("sessions.signup.additional") === "1";
  if (!additional) {
    const existing = await currentBusiness();
    if (existing) {
      ensureActiveTenant(existing.id);
      return account;
    }
  }
  const created = await createShop(account);
  sessionStorage.removeItem("sessions.signup.additional");
  if (created?.id) {
    ensureActiveTenant(created.id);
    rememberBusiness(created, account.email);
    clearSignupDraft();
    await import("./ownerProfile.js").then(({ hydrateSignedInAccount }) => hydrateSignedInAccount());
  }
  return account;
}

export async function continueWithEmail(email) {
  const normalized = normalizeSignupEmail(email);
  if (!normalized) throw new Error("Enter a valid email");
  const next = routeAfterEmail(normalized, loadAccount());
  if (next === "/") return { next };
  startShopSignup(normalized);
  return { next: "/signup/shop" };
}

function businessRowPatch(patch) {
  const body = {};
  if (patch.businessName !== undefined) body.name = patch.businessName;
  if (patch.website !== undefined) body.website = patch.website;
  if (patch.teamSize !== undefined) body.team_size = patch.teamSize;
  if (patch.address !== undefined) body.address = patch.address;
  if (patch.mobileOnly !== undefined) body.mobile_only = patch.mobileOnly;
  if (patch.lat !== undefined) body.lat = patch.lat;
  if (patch.lon !== undefined) body.lon = patch.lon;
  return body;
}

async function persistBusinessProfile(patch) {
  const account = loadAccount();
  let next = { ...account, ...patch };
  if (loadAuthSession()) {
    const business = await currentBusiness();
    if (business?.id) {
      const body = businessRowPatch(patch);
      if (Object.keys(body).length) {
        await shopRequest(`businesses?id=eq.${business.id}`, { method: "PATCH", body });
      }
      const refreshed = await currentBusiness();
      if (refreshed) next = accountFromBusinessRow(next, refreshed);
    }
  }
  saveAccount(next);
  return next;
}

export function businessSnapshotFromAccount(account = loadAccount()) {
  return {
    businessName: String(account.businessName || "").trim(),
    website: account.website ? String(account.website) : "",
    teamSize: account.teamSize || "",
    address: account.address ? String(account.address) : "",
    mobileOnly: Boolean(account.mobileOnly),
    lat: account.lat ?? null,
    lon: account.lon ?? null,
  };
}

export function accountFromBusinessRow(account, business) {
  if (!business) return account;
  return {
    ...account,
    businessId: business.id || account.businessId || "",
    shopSlug: business.slug || account.shopSlug || "",
    businessName: business.name || account.businessName || "",
    website: business.website ?? account.website ?? null,
    teamSize: business.team_size || account.teamSize || "",
    address: business.address || account.address || null,
    mobileOnly: Boolean(business.mobile_only),
    lat: business.lat ?? account.lat ?? null,
    lon: business.lon ?? account.lon ?? null,
    stripeChargesEnabled: Boolean(business.stripe_charges_enabled),
  };
}

export function teamSizeLabel(id) {
  return TEAM_SIZES.find((size) => size.id === id)?.label || "";
}

/** @returns {Promise<string>} */
export async function saveBusinessName(businessName) {
  const name = String(businessName || "").trim();
  if (!name) throw new Error("Enter your business name");
  await persistBusinessProfile({ businessName: name });
  return name;
}

/** @returns {Promise<string | null>} */
export async function saveBusinessWebsite(website) {
  const site = String(website || "").trim() || null;
  await persistBusinessProfile({ website: site });
  return site;
}

/** @returns {Promise<string>} */
export async function saveBusinessTeamSize(teamSize) {
  const size = normalizeTeamSize(teamSize);
  if (!size) throw new Error("Choose a team size");
  await persistBusinessProfile({ teamSize: size });
  return size;
}

/** @returns {Promise<{ address: string | null, mobileOnly: boolean, lat: number | null, lon: number | null }>} */
export async function saveBusinessLocation({ address, mobileOnly, lat, lon }) {
  const location = normalizeLocation({ address, mobileOnly });
  const point = location.mobileOnly || coordinate(lat) == null || coordinate(lon) == null
    ? { lat: null, lon: null }
    : { lat: coordinate(lat), lon: coordinate(lon) };
  await persistBusinessProfile({
    address: location.address,
    mobileOnly: location.mobileOnly,
    lat: point.lat,
    lon: point.lon,
  });
  return { ...location, ...point };
}

export async function saveShopProfile({ website, businessName }) {
  const current = readDraft();
  if (!current?.email) throw new Error("Enter your email first");
  const profile = normalizeShopProfile({
    email: current.email,
    website,
    businessName,
  });
  writeDraft({ ...current, ...profile, step: "shop" });
  return profile;
}

/**
 * Later → supabase.from("businesses").update({ team_size })
 * @returns {Promise<{ teamSize: string }>}
 */
export async function saveTeamSize(teamSize) {
  const current = readDraft();
  if (!current?.email) throw new Error("Enter your email first");
  if (!String(current.businessName || "").trim()) throw new Error("Enter your business name");
  const size = normalizeTeamSize(teamSize);
  if (!size) throw new Error("Choose a team size");
  writeDraft({ ...current, teamSize: size, step: "team" });
  return { teamSize: size };
}

/**
 * Later → supabase.from("businesses").update({ address, mobile_only, lat, lon })
 * Suggestions come from /api/address. A typed address still saves without a point.
 * @returns {Promise<{ address: string | null, mobileOnly: boolean, lat: number | null, lon: number | null }>}
 */
export async function saveLocation({ address, mobileOnly, lat, lon }) {
  const current = readDraft();
  if (!current?.email) throw new Error("Enter your email first");
  if (!String(current.businessName || "").trim()) throw new Error("Enter your business name");
  if (!current.teamSize) throw new Error("Choose a team size");
  const location = normalizeLocation({ address, mobileOnly });
  const point = location.mobileOnly || coordinate(lat) == null || coordinate(lon) == null
    ? { lat: null, lon: null }
    : { lat: coordinate(lat), lon: coordinate(lon) };
  writeDraft({ ...current, ...location, ...point, step: "location" });
  return { ...location, ...point };
}

export function signupSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  assert(normalizeSignupEmail("  Good@Shop.com ") === "good@shop.com", "email");
  assert(normalizeSignupEmail("nope") === null, "bad email");
  const shop = normalizeShopProfile({
    email: "a@b.co",
    website: "  sessions.com ",
    businessName: "  June Cuts  ",
  });
  assert(shop.businessName === "June Cuts" && shop.website === "sessions.com", "shop");
  assert(
    normalizeShopProfile({ email: "a@b.co", website: "   ", businessName: "June" }).website === null,
    "empty site",
  );
  let missing = false;
  try {
    normalizeShopProfile({ email: "a@b.co", website: "", businessName: "  " });
  } catch {
    missing = true;
  }
  assert(missing, "name required");
  assert(normalizeTeamSize("2-5") === "2-5", "team size");
  assert(normalizeTeamSize("nope") === null, "bad team size");
  const located = normalizeLocation({ address: "  1 King St ", mobileOnly: false });
  assert(located.address === "1 King St" && located.mobileOnly === false, "address");
  const mobile = normalizeLocation({ address: "1 King St", mobileOnly: true });
  assert(mobile.address === null && mobile.mobileOnly === true, "mobile only");
  let noAddress = false;
  try {
    normalizeLocation({ address: "  ", mobileOnly: false });
  } catch {
    noAddress = true;
  }
  assert(noAddress, "address required");
  const opened = shopAccountFromDraft({
    email: "good@shop.com",
    businessName: "June Cuts",
    website: "sessions.com",
    teamSize: "just-me",
    address: "1 King St",
    mobileOnly: false,
    lat: -33.9,
    lon: 151.2,
  });
  assert(opened?.businessName === "June Cuts" && opened.email === "good@shop.com" && opened.address === "1 King St", "open shop");
  assert(opened.phone === "" && opened.password === "", "no demo secrets");
  const mobileShop = shopAccountFromDraft({
    email: "good@shop.com",
    businessName: "June Cuts",
    teamSize: "2-5",
    address: "1 King St",
    mobileOnly: true,
    lat: -33.9,
    lon: 151.2,
  });
  assert(mobileShop.address === null && mobileShop.lat === null && mobileShop.lon === null, "mobile shop");
  assert(shopAccountFromDraft({ email: "good@shop.com", businessName: "June Cuts" }) === null, "incomplete shop");
  assert(routeAfterEmail("good@shop.com", { ...opened, businessId: "shop-1" }) === "/", "return home");
  assert(routeAfterEmail("other@shop.com", opened) === "/signup/shop", "new email");
  assert(routeAfterEmail("goodjoblarry@gmail.com", { email: "goodjoblarry@gmail.com", name: "Larry June" }) === "/signup/shop", "demo account");
}
