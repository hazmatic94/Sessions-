import { loadAuthSession } from "./supabaseAuth.js";

function authHeader() {
  const session = loadAuthSession();
  if (!session?.accessToken) throw new Error("Sign in first");
  return { Authorization: `Bearer ${session.accessToken}` };
}

export async function startStripeConnect(businessId) {
  const response = await fetch("/api/stripe-connect", {
    method: "POST",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ businessId }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Could not open Stripe");
  if (!body.url) throw new Error("Stripe did not return a link");
  return body.url;
}

export async function refreshStripeConnect(businessId) {
  const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : "";
  const response = await fetch(`/api/stripe-status${query}`, { headers: authHeader() });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Could not read Stripe status");
  return body;
}