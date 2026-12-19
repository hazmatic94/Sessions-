/**
 * Email code auth against Supabase Auth.
 * Later this is supabase.auth.signInWithOtp / verifyOtp.
 * The key in supabasePublic.js is the public publishable key.
 */
import { SUPABASE_KEY, SUPABASE_URL } from "./supabasePublic.js";
import { activeTenantId, clearActiveTenant, ensureActiveTenant } from "./tenantScope.js";

const BUSINESS_SELECT =
  "id,name,slug,website,team_size,address,mobile_only,lat,lon,booking_enabled,stripe_account_id,stripe_charges_enabled,stripe_details_submitted";

const SESSION_KEY = "sessions.auth";
const PENDING_KEY = "sessions.auth.pending";

export function normalizeEmailCode(value) {
  const code = String(value || "").replace(/\s/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

export function routeAfterVerified(business) {
  return business?.name ? "/" : "/signup/shop";
}

export function sessionFromRedirectHash(hash) {
  const params = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const accessToken = params.get("access_token");
  if (!accessToken) return null;
  return {
    accessToken,
    refreshToken: params.get("refresh_token") || "",
    expiresAt: Date.now() + Number(params.get("expires_in") || 3600) * 1000,
    email: "",
  };
}

export function requireSignedIn() {
  if (loadAuthSession()) return true;
  location.replace("/login");
  return false;
}

export function loadAuthSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) || "");
    if (!parsed?.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function jwtPayload(token) {
  try {
    const segment = String(token || "").split(".")[1];
    if (!segment) return null;
    const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded.padEnd(padded.length + ((4 - (padded.length % 4)) % 4), "="));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Google or the email code. Signup never collects a password. */
export function authSignInLabel() {
  const session = loadAuthSession();
  if (!session) return "";
  const payload = jwtPayload(session.accessToken);
  const providers = payload?.app_metadata?.providers;
  const provider = Array.isArray(providers) && providers.includes("google")
    ? "google"
    : payload?.app_metadata?.provider || "";
  return provider === "google" ? "Google" : "Email code";
}

export function saveAuthSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // storage blocked
  }
  clearActiveTenant();
}

export function loadPendingEmail() {
  try {
    return localStorage.getItem(PENDING_KEY) || "";
  } catch {
    return "";
  }
}

export function savePendingEmail(email) {
  try {
    if (email) localStorage.setItem(PENDING_KEY, email);
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // ponytail: storage can be blocked; the open form still shows the code step
  }
}

function authHeaders(token) {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${token || SUPABASE_KEY}`,
    "Content-Type": "application/json",
  };
}

async function errorMessage(response) {
  const body = await response.json().catch(() => ({}));
  return body.msg || body.message || body.error_description || "Something went wrong";
}

/** Redirect to Google OAuth; returns here with tokens in the URL hash. */
export function signInWithGoogle() {
  const path = typeof location !== "undefined" ? location.pathname || "/login" : "/login";
  const redirectTo = authRedirect(path);
  const url = new URL(`${SUPABASE_URL}/auth/v1/authorize`);
  url.searchParams.set("provider", "google");
  url.searchParams.set("redirect_to", redirectTo);
  url.searchParams.set("apikey", SUPABASE_KEY);
  location.assign(url.toString());
}

export async function sendEmailCode(email) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/otp`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, create_user: true }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
}

export async function verifyEmailCode(email, token) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, token, type: "email" }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const body = await response.json();
  return saveAuthSession({
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: Date.now() + Number(body.expires_in || 3600) * 1000,
    email: body.user?.email || email,
  });
}

async function freshSession() {
  const session = loadAuthSession();
  if (!session?.accessToken) throw new Error("Sign in first");
  if (session.expiresAt - Date.now() > 60_000) return session;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const body = await response.json();
  return saveAuthSession({
    accessToken: body.access_token,
    refreshToken: body.refresh_token || session.refreshToken,
    expiresAt: Date.now() + Number(body.expires_in || 3600) * 1000,
    email: body.user?.email || session.email,
  });
}

export async function authUser() {
  const session = await freshSession();
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: authHeaders(session.accessToken),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.json();
}

export async function confirmAuthPassword(email, password) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const body = await response.json();
  saveAuthSession({
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: Date.now() + Number(body.expires_in || 3600) * 1000,
    email: body.user?.email || email,
  });
}

export async function updateAuthPassword(password) {
  const session = await freshSession();
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: "PUT",
    headers: authHeaders(session.accessToken),
    body: JSON.stringify({ password }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
}

function authRedirect(path) {
  const origin = typeof location !== "undefined" ? location.origin : "https://www.sessionshq.app";
  return `${origin}${path}`;
}

export async function updateAuthEmail(email) {
  const session = await freshSession();
  const redirectTo = authRedirect("/settings");
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "PUT",
    headers: authHeaders(session.accessToken),
    body: JSON.stringify({ email }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
}

export async function sendPasswordReset(email) {
  const redirectTo = authRedirect("/settings");
  const response = await fetch(`${SUPABASE_URL}/auth/v1/recover`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, redirect_to: redirectTo }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
}

export async function shopRequest(path, options) {
  return rest(path, options);
}

// PostgREST caps a response at 1,000 rows. Call with a stable order ending
// in the primary key so a busy calendar doesn't lose its newest bookings.
export async function shopRows(path) {
  const rows = [];
  const limit = 1000;
  while (true) {
    const page = await rest(`${path}&limit=${limit}&offset=${rows.length}`);
    if (!Array.isArray(page)) throw new Error("Could not load shop records.");
    rows.push(...page);
    if (page.length < limit) return rows;
  }
}

export function requireLoadedShop(id) {
  if (loadAuthSession() ? !id || id !== activeTenantId() : !!id) {
    throw new Error("Reload your shop before saving changes.");
  }
}

async function rest(path, { method = "GET", body, prefer } = {}) {
  const session = await freshSession();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      ...authHeaders(session.accessToken),
      Prefer: prefer || "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  if (response.status === 204) return null;
  return response.json();
}

export async function listMyBusinesses() {
  if (!loadAuthSession()) return [];
  const rows = await rest(`businesses?select=${BUSINESS_SELECT}&order=created_at.asc`);
  return Array.isArray(rows) ? rows : [];
}

export async function setActiveBusiness(id) {
  const businessId = String(id || "").trim();
  if (!businessId || !loadAuthSession()) return null;
  const business = (await listMyBusinesses()).find((row) => row.id === businessId);
  if (!business) throw new Error("Shop not found");
  ensureActiveTenant(business.id);
  return business;
}

let currentBusinessInflight = null;

async function resolveCurrentBusiness() {
  const rows = await listMyBusinesses();
  if (!rows.length) return null;
  const active = activeTenantId();
  const business = (active && rows.find((row) => row.id === active)) || rows[0];
  if (business?.id) ensureActiveTenant(business.id);
  return business;
}

export async function currentBusiness() {
  if (!loadAuthSession()) return null;
  if (!currentBusinessInflight) {
    currentBusinessInflight = resolveCurrentBusiness().finally(() => {
      currentBusinessInflight = null;
    });
  }
  return currentBusinessInflight;
}

export async function createShop(account) {
  const created = await rest("rpc/create_shop", {
    method: "POST",
    body: {
      shop_name: account.businessName,
      shop_website: account.website,
      shop_team_size: account.teamSize,
      shop_address: account.address,
      shop_mobile_only: account.mobileOnly,
      shop_lat: account.lat,
      shop_lon: account.lon,
    },
  });
  return Array.isArray(created) ? created[0] : created;
}

export function authSelfCheck() {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  assert(normalizeEmailCode(" 123 456 ") === "123456", "code spaces");
  assert(normalizeEmailCode("12345") === null, "short code");
  assert(normalizeEmailCode("abcdef") === null, "letters");
  assert(routeAfterVerified({ name: "June Cuts" }) === "/", "existing shop");
  assert(routeAfterVerified(null) === "/signup/shop", "new shop");
  const session = sessionFromRedirectHash("#access_token=abc&refresh_token=def&expires_in=10");
  assert(session?.accessToken === "abc" && session.refreshToken === "def", "magic link");
  assert(sessionFromRedirectHash("") === null, "no magic link");
}
