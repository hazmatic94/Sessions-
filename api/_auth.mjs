import { SUPABASE_KEY, SUPABASE_URL } from "../src/data/supabasePublic.js";

export async function accessTokenFromRequest(request) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Error("Sign in first");
  return token;
}

export async function userFromRequest(request) {
  const token = await accessTokenFromRequest(request);
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Sign in again");
  return response.json();
}

export async function restWithToken(token, path, { method = "GET", body, prefer } = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: prefer || "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.msg || "Request failed");
  if (response.status === 204) return null;
  return payload;
}