import { SUPABASE_KEY, SUPABASE_URL } from "./supabasePublic.js";

function authHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
  };
}

export function bookingSlugFromPath(pathname = location.pathname) {
  const match = String(pathname || "").match(/^\/book\/?([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

export function publicBookingUrl(slug) {
  const id = String(slug || "").trim();
  return id ? `${location.origin}/book/${encodeURIComponent(id)}` : "";
}

async function rpc(name, body) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || payload.msg || payload.error || "Booking failed");
  }
  return payload;
}

export async function fetchPublicBookingCatalog(slug) {
  const shopSlug = String(slug || "").trim();
  if (!shopSlug) return null;
  return rpc("get_public_booking_catalog", { p_slug: shopSlug });
}

export async function submitPublicBooking({
  slug,
  staffId,
  serviceId,
  customerName,
  customerEmail,
  customerPhone,
  startsAtIso,
}) {
  return rpc("create_public_booking", {
    p_slug: String(slug || "").trim(),
    p_staff_id: staffId,
    p_service_id: serviceId,
    p_customer_name: String(customerName || "").trim(),
    p_customer_email: String(customerEmail || "").trim(),
    p_customer_phone: String(customerPhone || "").trim(),
    p_starts_at: startsAtIso,
  });
}

export function publicBookingSelfCheck() {
  if (bookingSlugFromPath("/book/june-cuts") !== "june-cuts") throw new Error("bookingSlugFromPath");
  if (publicBookingUrl("june-cuts") !== `${location.origin}/book/june-cuts`) throw new Error("publicBookingUrl");
}