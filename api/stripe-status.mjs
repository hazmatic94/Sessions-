import { accessTokenFromRequest, restWithToken, userFromRequest } from "./_auth.mjs";

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";

async function stripeGet(path) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${STRIPE_SECRET_KEY}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message || "Stripe request failed");
  return body;
}

export async function GET(request) {
  if (!STRIPE_SECRET_KEY) {
    return Response.json({ configured: false, chargesEnabled: false, detailsSubmitted: false });
  }
  try {
    const user = await userFromRequest(request);
    const token = await accessTokenFromRequest(request);
    const businessId = new URL(request.url).searchParams.get("businessId");
    if (!businessId) return Response.json({ error: "Missing business" }, { status: 400 });

    const rows = await restWithToken(
      token,
      `businesses?select=id,stripe_account_id,stripe_charges_enabled,stripe_details_submitted&owner_id=eq.${user.id}&id=eq.${businessId}`,
    );
    const business = Array.isArray(rows) ? rows[0] : null;
    if (!business) return Response.json({ error: "Shop not found" }, { status: 404 });
    if (!business.stripe_account_id) {
      return Response.json({ configured: true, chargesEnabled: false, detailsSubmitted: false });
    }

    const account = await stripeGet(`accounts/${business.stripe_account_id}`);
    const chargesEnabled = Boolean(account.charges_enabled);
    const detailsSubmitted = Boolean(account.details_submitted);

    if (
      chargesEnabled !== business.stripe_charges_enabled ||
      detailsSubmitted !== business.stripe_details_submitted
    ) {
      await restWithToken(token, "rpc/set_business_stripe_state", {
        method: "POST",
        body: {
          p_business_id: business.id,
          p_account_id: business.stripe_account_id,
          p_charges_enabled: chargesEnabled,
          p_details_submitted: detailsSubmitted,
        },
      });
    }

    return Response.json({
      configured: true,
      chargesEnabled,
      detailsSubmitted,
      stripeAccountId: business.stripe_account_id,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Stripe error" }, { status: 401 });
  }
}