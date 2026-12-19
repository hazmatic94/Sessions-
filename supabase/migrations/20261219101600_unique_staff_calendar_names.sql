-- The calendar and shift roster resolve staff by display name within a shop.
-- Match the app's nameKey even when two devices submit at the same time.
-- Existing duplicates must be resolved by the owner, never auto-merged.
create unique index staff_business_calendar_name_key on public.staff (
  business_id, lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))
);
