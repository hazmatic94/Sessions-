-- Both tables consume the same staff calendar. Serialize writers before reading
-- either table, including writes from the public booking function. At PostgREST's
-- READ COMMITTED isolation the queries after the lock see the preceding commit.
create index appointments_staff_start_idx on public.appointments (staff_id, starts_at)
  where status = 'booked';
create index blocked_times_staff_start_idx on public.blocked_times (staff_id, starts_at);

create function public.guard_staff_calendar()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  ends_at timestamptz := new.starts_at + make_interval(mins => new.duration_minutes);
  self_id uuid;
begin
  -- Removing a staff member leaves historical appointments unassigned.
  if new.staff_id is null then
    if tg_op = 'UPDATE' and tg_table_name = 'appointments' then return new; end if;
    raise exception 'Choose a staff member.';
  end if;
  if not exists (select 1 from public.staff where id = new.staff_id and business_id = new.business_id) then
    raise exception 'Staff member not found in this shop.';
  end if;
  if tg_table_name = 'appointments' then
    if new.status = 'cancelled' then return new; end if;
  end if;
  if tg_op = 'UPDATE' then self_id := old.id; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.staff_id::text, 0));

  if exists (
    select 1 from public.appointments a
    where a.business_id = new.business_id and a.staff_id = new.staff_id
      and a.status = 'booked'
      and (tg_table_name <> 'appointments' or a.id is distinct from self_id)
      and a.starts_at < ends_at
      and a.starts_at + make_interval(mins => a.duration_minutes) > new.starts_at
  ) then
    raise exception 'That time overlaps another appointment. Pick another time.' using errcode = '23P01';
  end if;
  if exists (
    select 1 from public.blocked_times b
    where b.business_id = new.business_id and b.staff_id = new.staff_id
      and (tg_table_name <> 'blocked_times' or b.id is distinct from self_id)
      and b.starts_at < ends_at
      and b.starts_at + make_interval(mins => b.duration_minutes) > new.starts_at
  ) then
    raise exception 'That time is blocked. Pick another time.' using errcode = '23P01';
  end if;
  return new;
end;
$$;

create trigger guard_appointment_time before insert or update of
  business_id, staff_id, starts_at, duration_minutes, status on public.appointments
  for each row execute function public.guard_staff_calendar();
create trigger guard_blocked_time before insert or update of
  business_id, staff_id, starts_at, duration_minutes on public.blocked_times
  for each row execute function public.guard_staff_calendar();

-- The calendar displays wall-clock time in the browser's IANA time zone.
-- Re-read the roster on save in case another tab has changed it.
create function public.check_staff_shift(
  p_staff_id uuid, p_starts_at timestamptz, p_minutes integer, p_timezone text
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  local_start timestamp := p_starts_at at time zone p_timezone;
  weekday_index integer := extract(isodow from local_start)::integer - 1;
  start_min integer := extract(hour from local_start)::integer * 60 + extract(minute from local_start)::integer;
  end_min integer := start_min + p_minutes;
  roster public.staff_shifts;
  fits boolean;
begin
  select * into roster from public.staff_shifts
    where staff_id = p_staff_id and weekday = weekday_index for share;
  if not found then
    fits := weekday_index < 6 and start_min >= 600 and end_min <= 1140;
  elsif roster.kind = 'shift' then
    fits := start_min >= roster.start_minutes and end_min <= roster.end_minutes;
  elsif roster.kind = 'time-off' then
    fits := start_min >= 540 and end_min <= 1080
      and (end_min <= roster.start_minutes or start_min >= roster.end_minutes);
  end if;
  if fits is not true or p_minutes <= 0 or local_start <> date_trunc('minute', local_start) then
    raise exception 'That time is outside this staff member’s shift.';
  end if;
end;
$$;

-- Keep the appointment and its ordered service snapshots in one transaction.
-- The caller's normal table permissions and row-level policies still apply.
create function public.save_appointment(
  p_business_id uuid, p_appointment_id uuid, p_staff_id uuid, p_client_id uuid,
  p_customer_name text, p_walk_in boolean, p_starts_at timestamptz,
  p_timezone text, p_services jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  saved public.appointments;
  minutes integer;
  staff_name text;
begin
  select name into staff_name from public.staff where id = p_staff_id and business_id = p_business_id;
  if not found then raise exception 'Staff member not found in this shop.'; end if;
  if p_client_id is not null and not exists (
    select 1 from public.clients where id = p_client_id and business_id = p_business_id
  ) then raise exception 'Client not found in this shop.'; end if;
  if nullif(btrim(p_customer_name), '') is null then raise exception 'Choose a client or walk-in.'; end if;
  if jsonb_typeof(p_services) is distinct from 'array' or jsonb_array_length(p_services) = 0 then
    raise exception 'Choose at least one service.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_services) as line(service_id uuid, name text)
    where nullif(btrim(line.name), '') is null or (line.service_id is not null and not exists (
      select 1 from public.services s where s.id = line.service_id and s.business_id = p_business_id
    ))
  ) then raise exception 'Service not found in this shop.'; end if;
  select sum(line.duration_minutes) into minutes
    from jsonb_to_recordset(p_services) as line(duration_minutes integer);
  perform public.check_staff_shift(p_staff_id, p_starts_at, minutes, p_timezone);

  if p_appointment_id is null then
    insert into public.appointments (
      business_id, staff_id, client_id, customer_name, walk_in, starts_at, duration_minutes
    ) values (
      p_business_id, p_staff_id, p_client_id, btrim(p_customer_name), p_walk_in, p_starts_at, minutes
    ) returning * into saved;
  else
    update public.appointments set
      staff_id = p_staff_id, client_id = p_client_id, customer_name = btrim(p_customer_name),
      walk_in = p_walk_in, starts_at = p_starts_at, duration_minutes = minutes
    where id = p_appointment_id and business_id = p_business_id and status = 'booked'
    returning * into saved;
    if not found then raise exception 'This appointment is no longer available. Reload the calendar.'; end if;
    delete from public.appointment_services where appointment_id = saved.id;
  end if;
  insert into public.appointment_services (
    appointment_id, service_id, name, duration_minutes, price_type, price_cents, position
  )
  select saved.id, (line->>'service_id')::uuid, line->>'name', (line->>'duration_minutes')::integer,
    line->>'price_type', (line->>'price_cents')::integer, ord - 1
  from jsonb_array_elements(p_services) with ordinality as lines(line, ord);
  return to_jsonb(saved) || jsonb_build_object(
    'staff', jsonb_build_object('name', staff_name),
    'appointment_services', (select jsonb_agg(s order by s.position)
      from public.appointment_services s where s.appointment_id = saved.id)
  );
end;
$$;

create function public.add_blocked_time(
  p_business_id uuid, p_staff_id uuid, p_starts_at timestamptz, p_minutes integer,
  p_title text, p_timezone text
) returns public.blocked_times
language plpgsql security invoker set search_path = ''
as $$
declare
  saved public.blocked_times;
begin
  perform public.check_staff_shift(p_staff_id, p_starts_at, p_minutes, p_timezone);
  insert into public.blocked_times (business_id, staff_id, starts_at, duration_minutes, title)
    values (p_business_id, p_staff_id, p_starts_at, p_minutes, p_title)
    returning * into saved;
  return saved;
end;
$$;

revoke execute on function public.guard_staff_calendar() from public, anon, authenticated;
revoke execute on function public.check_staff_shift(uuid, timestamptz, integer, text) from public, anon;
revoke execute on function public.save_appointment(uuid, uuid, uuid, uuid, text, boolean, timestamptz, text, jsonb) from public, anon;
revoke execute on function public.add_blocked_time(uuid, uuid, timestamptz, integer, text, text) from public, anon;
grant execute on function public.check_staff_shift(uuid, timestamptz, integer, text) to authenticated;
grant execute on function public.save_appointment(uuid, uuid, uuid, uuid, text, boolean, timestamptz, text, jsonb) to authenticated;
grant execute on function public.add_blocked_time(uuid, uuid, timestamptz, integer, text, text) to authenticated;

-- The old public preflight compared an ambiguous duration_minutes variable.
-- Let the same trigger arbitrate the actual insert, including blocked time.
create or replace function public.create_public_booking(
  p_slug text, p_staff_id uuid, p_service_id uuid, p_customer_name text,
  p_customer_email text, p_customer_phone text, p_starts_at timestamptz
) returns json
language plpgsql security definer set search_path = ''
as $$
declare
  shop_id uuid;
  staff_name text;
  service_row public.services;
  customer_id uuid;
  booking_id uuid;
  customer_email text := nullif(btrim(p_customer_email), '');
begin
  if p_starts_at is null or p_starts_at < now() then raise exception 'Pick a future time'; end if;
  if nullif(btrim(p_customer_name), '') is null then raise exception 'Enter your name'; end if;
  select id into shop_id from public.businesses where slug = btrim(p_slug) and booking_enabled;
  if not found then raise exception 'Shop not found'; end if;
  select name into staff_name from public.staff where id = p_staff_id and business_id = shop_id;
  if not found then raise exception 'Staff not found'; end if;
  select * into service_row from public.services where id = p_service_id and business_id = shop_id;
  if not found then raise exception 'Service not found'; end if;

  -- An email supplied by a guest is not permission to edit an existing profile.
  if customer_email is not null then
    select c.id into customer_id from public.clients c
      where c.business_id = shop_id and lower(c.email) = lower(customer_email)
      order by c.created_at, c.id limit 1;
  end if;
  if customer_id is null then
    insert into public.clients (business_id, name, email, phone)
      values (shop_id, btrim(p_customer_name), customer_email, nullif(btrim(p_customer_phone), ''))
      returning id into customer_id;
  end if;
  insert into public.appointments (
    business_id, staff_id, client_id, customer_name, starts_at, duration_minutes
  ) values (
    shop_id, p_staff_id, customer_id, btrim(p_customer_name), p_starts_at, service_row.duration_minutes
  ) returning id into booking_id;
  insert into public.appointment_services (
    appointment_id, service_id, name, duration_minutes, price_type, price_cents
  ) values (
    booking_id, p_service_id, service_row.name, service_row.duration_minutes,
    service_row.price_type, service_row.price_cents
  );
  return json_build_object('id', booking_id, 'startsAt', p_starts_at,
    'staffName', staff_name, 'serviceName', service_row.name);
end;
$$;
