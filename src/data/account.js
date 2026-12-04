/** @typedef {{ email: string, token: string, requestedAt: string }} PendingEmailChange */

import { loadAuthSession } from "./supabaseAuth.js";

const ACCOUNT_KEY = "sessions.account";
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const PHONE_OTP_TTL_MS = 10 * 60 * 1000;

const EMPTY_ACCOUNT = {
  name: "",
  email: "",
  phone: "",
  password: "",
  pendingEmailChange: null,
  pendingPhoneChange: null,
  pendingPasswordReset: null,
};

const DEFAULT_ACCOUNT = {
  name: "Larry June",
  email: "goodjoblarry@gmail.com",
  phone: "+61 0461455500",
  password: "larryjune",
  pendingEmailChange: null,
  pendingPhoneChange: null,
  pendingPasswordReset: null,
};

function accountDefaults() {
  return loadAuthSession() ? EMPTY_ACCOUNT : DEFAULT_ACCOUNT;
}

function normalizeAccount(raw) {
  const merged = { ...accountDefaults(), ...(raw && typeof raw === "object" ? raw : {}) };
  if (merged.pendingEmailChange && typeof merged.pendingEmailChange !== "object") {
    merged.pendingEmailChange = null;
  }
  if (merged.pendingPhoneChange && typeof merged.pendingPhoneChange !== "object") {
    merged.pendingPhoneChange = null;
  }
  if (merged.pendingPasswordReset && typeof merged.pendingPasswordReset !== "object") {
    merged.pendingPasswordReset = null;
  }
  return merged;
}

export function loadAccount() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "");
    return normalizeAccount(parsed);
  } catch {
    return { ...accountDefaults() };
  }
}

/** Wipe unsigned demo profile when a real auth session starts. */
export function resetAccountForAuth(email) {
  const normalized = String(email || "").trim().toLowerCase();
  saveAccount({
    ...EMPTY_ACCOUNT,
    email: normalized,
  });
}

export function saveAccount(account) {
  const next = { ...account };
  if (loadAuthSession()) delete next.password;
  try {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(next));
  } catch {
    // ponytail: storage can be blocked; in-memory still works for this view
  }
}

function pendingIsExpired(pending, ttl = PENDING_TTL_MS) {
  const at = Date.parse(pending?.requestedAt || "");
  if (!Number.isFinite(at)) return true;
  return Date.now() - at > ttl;
}

function newOtpCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function logDevPhoneCode(code) {
  if (typeof console === "undefined") return;
  console.info("[sessions] Phone verification code (mock):", code);
}

/**
 * Supabase Auth emails the confirmation. The pending row only remembers which address is waiting.
 * @returns {Promise<{ pendingEmail: string }>}
 */
export async function requestEmailChange(newEmail) {
  const trimmed = String(newEmail || "").trim();
  if (!trimmed) throw new Error("Email is required");

  const account = loadAccount();
  if (trimmed.toLowerCase() === account.email.toLowerCase()) {
    throw new Error("That is already your email address");
  }

  const { updateAuthEmail } = await import("./supabaseAuth.js");
  await updateAuthEmail(trimmed);
  account.pendingEmailChange = {
    email: trimmed,
    requestedAt: new Date().toISOString(),
  };
  saveAccount(account);
  return { pendingEmail: trimmed };
}

/**
 * Asks Supabase Auth to send the confirmation again.
 * @returns {Promise<{ pendingEmail: string }>}
 */
export async function resendEmailChange() {
  const account = loadAccount();
  const pending = account.pendingEmailChange;
  if (!pending?.email) throw new Error("No pending email change");

  const { updateAuthEmail } = await import("./supabaseAuth.js");
  await updateAuthEmail(pending.email);
  account.pendingEmailChange = {
    email: pending.email,
    requestedAt: new Date().toISOString(),
  };
  saveAccount(account);
  return { pendingEmail: pending.email };
}

/**
 * Later → GET /account/email-change/confirm?token=…
 * @returns {Promise<{ ok: true, email: string } | { ok: false, error: string }>}
 */
export async function confirmEmailChange(token) {
  const trimmed = String(token || "").trim();
  if (!trimmed) return { ok: false, error: "missing_token" };

  const account = loadAccount();
  const pending = account.pendingEmailChange;
  if (!pending || pending.token !== trimmed) {
    return { ok: false, error: "invalid_token" };
  }
  if (pendingIsExpired(pending)) {
    account.pendingEmailChange = null;
    saveAccount(account);
    return { ok: false, error: "expired" };
  }

  account.email = pending.email;
  account.pendingEmailChange = null;
  saveAccount(account);
  return { ok: true, email: account.email };
}

/**
 * Mock today → localStorage + console code.
 * Later → POST /account/phone-change { newPhone } sends the SMS.
 * @returns {Promise<{ pendingPhone: string }>}
 */
export async function requestPhoneChange(newPhone) {
  const trimmed = String(newPhone || "").trim();
  if (!trimmed) throw new Error("Phone number is required");

  const account = loadAccount();
  const code = newOtpCode();
  account.pendingPhoneChange = {
    phone: trimmed,
    code,
    requestedAt: new Date().toISOString(),
  };
  saveAccount(account);
  logDevPhoneCode(code);
  return { pendingPhone: trimmed };
}

/**
 * Later → POST /account/phone-change/resend
 * @returns {Promise<{ pendingPhone: string }>}
 */
export async function resendPhoneChange() {
  const account = loadAccount();
  const pending = account.pendingPhoneChange;
  if (!pending?.phone) throw new Error("No pending phone change");

  if (pendingIsExpired(pending, PHONE_OTP_TTL_MS)) {
    account.pendingPhoneChange = null;
    saveAccount(account);
    throw new Error("This verification code expired. Change your phone number again.");
  }

  const code = newOtpCode();
  account.pendingPhoneChange = {
    phone: pending.phone,
    code,
    requestedAt: new Date().toISOString(),
  };
  saveAccount(account);
  logDevPhoneCode(code);
  return { pendingPhone: pending.phone };
}

/**
 * Later → POST /account/phone-change/confirm { code }
 * @returns {Promise<{ ok: true, phone: string } | { ok: false, error: string }>}
 */
export async function confirmPhoneChange(code) {
  const trimmed = String(code || "").replace(/\D/g, "");
  if (trimmed.length !== 6) return { ok: false, error: "missing_code" };

  const account = loadAccount();
  const pending = account.pendingPhoneChange;
  if (!pending?.code) return { ok: false, error: "invalid_code" };
  if (pendingIsExpired(pending, PHONE_OTP_TTL_MS)) {
    account.pendingPhoneChange = null;
    saveAccount(account);
    return { ok: false, error: "expired" };
  }
  if (pending.code !== trimmed) return { ok: false, error: "invalid_code" };

  account.phone = pending.phone;
  account.pendingPhoneChange = null;
  saveAccount(account);
  return { ok: true, phone: account.phone };
}

/**
 * Supabase Auth emails the reset link.
 * @returns {Promise<{ pendingEmail: string }>}
 */
export async function requestPasswordReset(email) {
  const trimmed = String(email || "").trim();
  if (!trimmed) throw new Error("Email is required");
  const { sendPasswordReset } = await import("./supabaseAuth.js");
  await sendPasswordReset(trimmed);
  return { pendingEmail: trimmed };
}

export function getPendingEmailChange() {
  const pending = loadAccount().pendingEmailChange;
  if (!pending) return null;
  if (pendingIsExpired(pending)) {
    const account = loadAccount();
    account.pendingEmailChange = null;
    saveAccount(account);
    return null;
  }
  return pending;
}
