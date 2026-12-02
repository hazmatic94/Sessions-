import { accessTokenFromRequest, restWithToken, userFromRequest } from "./_auth.mjs";

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";
const APP_URL =
  process.env.APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:43123");

async function stripePost(path, params) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(params),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message || "Stripe request failed");
  return body;
}

export async function POST(request) {
  if (!STRIPE_SECRET_KEY) {
    return Response.json({ error: "Stripe is not configured yet" }, { status: 503 });
  }
  try {
    const user = await userFromRequest(request);
    const token = await accessTokenFromRequest(request);
    const { businessId } = await request.json();
    if (!businessId) return Response.json({ error: "Missing business" }, { status: 400 });

    const rows = await restWithToken(
      token,
      `businesses?select=id,name,stripe_account_id&owner_id=eq.${user.id}&id=eq.${businessId}`,
    );
    const business = Array.isArray(rows) ? rows[0] : null;
    if (!business) return Response.json({ error: "Shop not found" }, { status: 404 });

    let accountId = business.stripe_account_id;
    if (!accountId) {
      const account = await stripePost("accounts", {
        type: "express",
        "metadata[business_id]": business.id,
        "metadata[owner_id]": user.id,
      });
      accountId = account.id;
      await restWithToken(token, `businesses?id=eq.${business.id}`, {
        method: "PATCH",
        body: { stripe_account_id: accountId },
        prefer: "return=minimal",
      });
    }

    const returnUrl = `${APP_URL}/settings?stripe=return`;
    const refreshUrl = `${APP_URL}/settings?stripe=refresh`;
    const link = await stripePost("account_links", {
      account: accountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: "account_onboarding",
    });
    return Response.json({ url: link.url });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Stripe error" }, { status: 401 });
  }
}