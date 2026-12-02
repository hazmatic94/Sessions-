-- Public booking slugs, Stripe Connect fields, and anon booking RPCs.

alter table public.businesses
  add column if not exists slug text,
  add column if not exists booking_enabled boolean not null default true,
  add column if not exists stripe_account_id text,
  add column if not exists stripe_charges_enabled boolean not null default false,
  add column if not exists stripe_details_submitted boolean not null default false;

create or replace function public.slugify_shop_name(raw text)
returns text
language sql
immutable
as $$
  select nullif(
    trim(both '-' from regexp_replace(
      lower(regexp_replace(coalesce(btrim(raw), ''), '&', 'and', 'g')),
      '[^a-z0-9]+',
      '-',
      'g'
    )),
    ''
  );
$$;

create or replace function public.unique_shop_slug(base text, exclude_id uuid default null)
returns text
language plpgsql
as $$
declare
  candidate text;
  suffix integer := 0;
  stem text;
begin
  stem := coalesce(public.slugify_shop_name(base), 'shop');
  candidate := stem;
  loop
    if not exists (
      select 1
      from public.businesses b
      where b.slug = candidate
        and (exclude_id is null or b.id <> exclude_id)
    ) then
      return candidate;
    end if;
    suffix := suffix + 1;
    candidate := stem || '-' || suffix::text;
  end loop;
end;
$$;

update public.businesses b
set slug = public.unique_shop_slug(b.name, b.id)
where b.slug is null;

alter table public.businesses
  alter column slug set not null;

create unique index if not exists businesses_slug_key on public.businesses (slug);

create or replace function public.create_shop(
  shop_name text,
  shop_website text,
  shop_team_size text,
  shop_address text,
  shop_mobile_only boolean,
  shop_lat double precision,
  shop_lon double precision
)
returns public.businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  shop public.businesses;
  shop_slug text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;

  shop_slug := public.unique_shop_slug(shop_name);

  insert into public.businesses (
    owner_id, name, website, team_size, address, mobile_only, lat, lon, slug
  )
  values (
    auth.uid(),
    shop_name,
    nullif(btrim(shop_website), ''),
    shop_team_size,
    case when shop_mobile_only then null else nullif(btrim(shop_address), '') end,
    coalesce(shop_mobile_only, false),
    case when shop_mobile_only then null else shop_lat end,
    case when shop_mobile_only then null else shop_lon end,
    shop_slug
  )
  returning * into shop;

  insert into public.staff (business_id, user_id, name, email, role)
  values (shop.id, auth.uid(), shop.name, auth.jwt() ->> 'email', 'Workspace Owner');

  return shop;
end;
$$;

create or replace function public.get_public_booking_catalog(p_slug text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  shop public.businesses;
  staff json;
  services json;
begin
  select * into shop
  from public.businesses
  where slug = btrim(p_slug)
    and booking_enabled = true;

  if not found then
    return null;
  end if;

  select coalesce(json_agg(json_build_object(
    'id', s.id,
    'name', s.name
  ) order by s.name), '[]'::json)
  into staff
  from public.staff s
  where s.business_id = shop.id;

  select coalesce(json_agg(json_build_object(
    'id', s.id,
    'name', s.name,
    'description', s.description,
    'durationMinutes', s.duration_minutes,
    'priceType', s.price_type,
    'priceCents', s.price_cents
  ) order by s.name), '[]'::json)
  into services
  from public.services s
  where s.business_id = shop.id;

  return json_build_object(
    'id', shop.id,
    'name', shop.name,
    'slug', shop.slug,
    'address', shop.address,
    'mobileOnly', shop.mobile_only,
    'website', shop.website,
    'staff', staff,
    'services', services
  );
end;
$$;

create or replace function public.create_public_booking(
  p_slug text,
  p_staff_id uuid,
  p_service_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_starts_at timestamptz
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  shop public.businesses;
  staff_row public.staff;
  service_row public.services;
  client_row public.clients;
  appointment_row public.appointments;
  duration_minutes integer;
begin
  if p_starts_at is null or p_starts_at < now() then
    raise exception 'Pick a future time';
  end if;

  select * into shop
  from public.businesses
  where slug = btrim(p_slug)
    and booking_enabled = true;
  if not found then
    raise exception 'Shop not found';
  end if;

  select * into staff_row
  from public.staff
  where id = p_staff_id
    and business_id = shop.id;
  if not found then
    raise exception 'Staff not found';
  end if;

  select * into service_row
  from public.services
  where id = p_service_id
    and business_id = shop.id;
  if not found then
    raise exception 'Service not found';
  end if;

  duration_minutes := service_row.duration_minutes;

  if exists (
    select 1
    from public.appointments a
    where a.business_id = shop.id
      and a.staff_id = staff_row.id
      and a.status = 'booked'
      and a.starts_at < p_starts_at + (duration_minutes || ' minutes')::interval
      and a.starts_at + (a.duration_minutes || ' minutes')::interval > p_starts_at
  ) then
    raise exception 'That time is no longer available';
  end if;

  client_row := null;
  if nullif(btrim(p_customer_email), '') is not null then
    select * into client_row
    from public.clients c
  where c.business_id = shop.id
    and lower(c.email) = lower(btrim(p_customer_email))
    limit 1;
  end if;

  if client_row is null then
    insert into public.clients (business_id, name, email, phone)
    values (
      shop.id,
      btrim(p_customer_name),
      nullif(btrim(p_customer_email), ''),
      nullif(btrim(p_customer_phone), '')
    )
    returning * into client_row;
  else
    update public.clients
    set
      name = btrim(p_customer_name),
      phone = coalesce(nullif(btrim(p_customer_phone), ''), phone)
    where id = client_row.id;
  end if;

  insert into public.appointments (
    business_id,
    staff_id,
    client_id,
    customer_name,
    walk_in,
    starts_at,
    duration_minutes,
    status
  )
  values (
    shop.id,
    staff_row.id,
    client_row.id,
    btrim(p_customer_name),
    false,
    p_starts_at,
    duration_minutes,
    'booked'
  )
  returning * into appointment_row;

  insert into public.appointment_services (
    appointment_id,
    service_id,
    name,
    duration_minutes,
    price_type,
    price_cents,
    position
  )
  values (
    appointment_row.id,
    service_row.id,
    service_row.name,
    service_row.duration_minutes,
    service_row.price_type,
    service_row.price_cents,
    0
  );

  return json_build_object(
    'id', appointment_row.id,
    'startsAt', appointment_row.starts_at,
    'staffName', staff_row.name,
    'serviceName', service_row.name
  );
end;
$$;

create or replace function public.set_business_stripe_state(
  p_business_id uuid,
  p_account_id text,
  p_charges_enabled boolean,
  p_details_submitted boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.businesses
  set
    stripe_account_id = coalesce(nullif(btrim(p_account_id), ''), stripe_account_id),
    stripe_charges_enabled = coalesce(p_charges_enabled, stripe_charges_enabled),
    stripe_details_submitted = coalesce(p_details_submitted, stripe_details_submitted)
  where id = p_business_id
    and owner_id = auth.uid();
end;
$$;

revoke all on function public.get_public_booking_catalog(text) from public;
revoke all on function public.create_public_booking(text, uuid, uuid, text, text, text, timestamptz) from public;
revoke all on function public.set_business_stripe_state(uuid, text, boolean, boolean) from public, anon;

grant execute on function public.get_public_booking_catalog(text) to anon, authenticated;
grant execute on function public.create_public_booking(text, uuid, uuid, text, text, text, timestamptz) to anon, authenticated;
grant execute on function public.set_business_stripe_state(uuid, text, boolean, boolean) to authenticated;