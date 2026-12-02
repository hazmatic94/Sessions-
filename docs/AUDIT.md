# Sessions codebase audit (Dec 2026)

## Architecture (legit)

| Layer | Status | Notes |
|-------|--------|--------|
| Supabase Auth | OK | OTP login; session in `sessions.auth` |
| Multi-tenant DB | OK | `business_id` on shop tables; RLS via owner/staff |
| Tenant local caches | OK | `tenantScope.js` keys `sessions.*::{business_id}` |
| Design system | OK | Runtime imports `/ds/...` only; overrides in `vendor/ds` overlaid at build |
| Deploy | OK | `vercel.json` HTML rewrites; static `dist/` from `build.mjs` |

## Fixed in this pass

- **Fake Stripe “Connected”** — settings now reflects `stripe_charges_enabled` and Connect flow via `/api/stripe-*`.
- **Single-shop assumption** — `listMyBusinesses()`, active tenant, profile **shop switcher**, “Add another location”.
- **Duplicate blocked-time store** — calendar uses `blockedTimes.js` (tenant-scoped).
- **Public booking** — `/book/:slug` + RPCs `get_public_booking_catalog` / `create_public_booking`.
- **Logout** — clears auth + tenant caches (`primaryNav.js`).

## Intentional demo / marketing (not production data)

These only apply when **unsigned-in** or **no business** on a signed-in session:

- `shiftStore.js` — `SHIFT_TEAM` (Harry/Kale/Connor) for calendar/team offline demo.
- `clients.js` — `DEMO_CLIENTS`; booking picker hides staff-named rows.
- `team.js` — `DEMO_TEAM`.
- `services.js` — `DEFAULT_SERVICES`.
- `account.js` — `DEFAULT_ACCOUNT` (Larry June) for unsigned settings preview.
- `homePage.js` — static dashboard metrics (not wired to live appointments).
- `vendor/ds/.../topNav.js` — demo notification copy.

**Rule:** Signed-in shop with a business row should load from Supabase; demo arrays are fallback only.

## Still mock / product gaps (not bugs)

- **Sessions Pro billing** ($29.99) — UI only; no subscription backend.
- **Social login** buttons on auth — no handlers (OTP is the real path).
- **Staff invites** — excluded by request (`staff.user_id` unused).
- **Paid checkout on public book** — appointments are free-book today; Stripe Connect is for onboarding; Checkout on book is a follow-up.
- **Customer slug prompt** on login — interim UX; customers should use shop link or future directory.

## Env required for production features

| Variable | Used for |
|----------|----------|
| `STRIPE_SECRET_KEY` | Connect + status APIs |
| `STRIPE_WEBHOOK_SECRET` | `api/stripe-webhook.mjs` |
| `SUPABASE_SERVICE_ROLE_KEY` | Webhook business updates (recommended) |
| `APP_URL` | Stripe return URLs (defaults to Vercel URL) |

Run new migration: `supabase db push` (or your CI migration path) for slug + booking RPCs.

## Design system hygiene

- App code imports **`/ds/src/...`** — correct.
- Do not import `vendor/ds` from `src/` (breaks Vercel unless path exists).
- Postinstall copies DS assets → `public/assets`; app favicons/logout icons live there.

## Security checklist

- Publishable Supabase key in client — expected; RLS + RPC `security definer` bound checks.
- Anon can only call documented public RPCs (catalog + create booking), not arbitrary table reads.
- Stripe secrets stay in Vercel env / serverless only.
- `sessions.teamActor` — dev-only role override; unscoped, fine for QA.

## Suggested next checks after deploy

1. Two signups → two slugs → two `/book/{slug}` pages, no shared clients on same browser after switch.
2. Owner with two shops → switcher reloads correct calendar data.
3. Stripe Connect in settings with test keys.
4. Hard-refresh production after deploy (`STAMP=6`).