import { loadAccount, saveAccount } from "./account.js";
import { accountFromBusinessRow } from "./signup.js";
import { refreshStripeConnect } from "./stripeConnect.js";
import { authUser, currentBusiness, shopRequest } from "./supabaseAuth.js";

export async function fetchOwnerStaffRow(businessId) {
  const id = String(businessId || "").trim();
  if (!id) return null;
  const user = await authUser();
  const uid = user?.id;
  if (!uid) return null;
  const rows = await shopRequest(
    `staff?select=id,name,email,phone&business_id=eq.${id}&user_id=eq.${uid}&limit=1`,
  );
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

export async function saveOwnerStaffProfile({ name, phone } = {}) {
  const business = await currentBusiness();
  if (!business?.id) throw new Error("Shop not found");
  const row = await fetchOwnerStaffRow(business.id);
  if (!row?.id) throw new Error("Couldn't find your team profile");
  const body = {};
  if (name !== undefined) {
    const next = String(name || "").trim();
    if (!next) throw new Error("Name is required");
    body.name = next;
  }
  if (phone !== undefined) body.phone = String(phone || "").trim() || null;
  if (!Object.keys(body).length) return row;
  await shopRequest(`staff?id=eq.${row.id}`, { method: "PATCH", body });
  return { ...row, ...body };
}

/** Loads account + business from Supabase (auth user, shop row, owner staff). */
export async function hydrateSignedInAccount() {
  const user = await authUser();
  let account = loadAccount();
  if (user?.email) account.email = user.email;
  const business = await currentBusiness();
  if (!business?.id) {
    saveAccount(account);
    return { account, business: null };
  }
  account = accountFromBusinessRow(account, business);
  const staff = await fetchOwnerStaffRow(business.id);
  if (staff) {
    account.name = staff.name || account.businessName || "";
    account.phone = staff.phone || "";
    account.staffId = staff.id;
  }
  delete account.password;
  try {
    const stripe = await refreshStripeConnect(business.id);
    account.stripeChargesEnabled = Boolean(stripe.chargesEnabled);
  } catch {
    account.stripeChargesEnabled = Boolean(account.stripeChargesEnabled);
  }
  saveAccount(account);
  return { account, business };
}