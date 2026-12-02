import { createHmac, timingSafeEqual } from "node:crypto";
import { SUPABASE_KEY, SUPABASE_URL } from "../src/data/supabasePublic.js";

const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

function verifyStripeSignature(rawBody, signatureHeader) {
  if (!STRIPE_WEBHOOK_SECRET || !signatureHeader) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((pair) => {
      const [key, value] = pair.split("=");
      return [key, value];
    }),
  );
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  const payload = `${timestamp}.${rawBody}`;
  const digest = createHmac("sha256", STRIPE_WEBHOOK_SECRET).update(payload).digest("hex");
  try {
    return timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
  } catch {
    return false;
  }
}

async function patchBusiness(businessId, body) {
  const key = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_KEY;
  await fetch(`${SUPABASE_URL}/rest/v1/businesses?id=eq.${businessId}`, {
    method: "PATCH",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(body),
  });
}

export async function POST(request) {
  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!verifyStripeSignature(rawBody, signature)) {
    return new Response("Invalid signature", { status: 400 });
  }
  const event = JSON.parse(rawBody);
  if (event.type === "account.updated") {
    const account = event.data?.object;
    const businessId = account?.metadata?.business_id;
    if (businessId) {
      await patchBusiness(businessId, {
        stripe_charges_enabled: Boolean(account.charges_enabled),
        stripe_details_submitted: Boolean(account.details_submitted),
        stripe_account_id: account.id,
      });
    }
  }
  return Response.json({ received: true });
}