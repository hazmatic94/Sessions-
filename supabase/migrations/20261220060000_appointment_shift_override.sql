-- Replace the signature rather than overloading it: existing PostgREST calls
-- omit the new argument and still get the normal, strict roster check.
drop function public.save_appointment(uuid, uuid, uuid, uuid, text, boolean, timestamptz, text, jsonb);

create function public.save_appointment(
  p_business_id uuid, p_appointment_id uuid, p_staff_id uuid, p_client_id uuid,
  p_customer_name text, p_walk_in boolean, p_starts_at timestamptz,
  p_timezone text, p_services jsonb, p_allow_outside_shift boolean default false
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  saved public.appointments;
  minutes integer;
  staff_name text;
  local_start timestamp;
  start_min integer;
  roster public.staff_shifts;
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

  if p_allow_outside_shift is true then
    -- Only relax working hours. Leave and the staff calendar overlap trigger
    -- still apply, and a booking must fit on the selected local calendar day.
    local_start := p_starts_at at time zone p_timezone;
    start_min := extract(hour from local_start)::integer * 60 + extract(minute from local_start)::integer;
    if local_start is null or local_start <> date_trunc('minute', local_start)
        or minutes is null or minutes <= 0 or start_min + minutes > 1440 then
      raise exception 'Choose a valid time within one day.';
    end if;
    select * into roster from public.staff_shifts
      where staff_id = p_staff_id and weekday = extract(isodow from local_start)::integer - 1 for share;
    if roster.kind = 'time-off' and (roster.start_minutes is null or
        (start_min < roster.end_minutes and start_min + minutes > roster.start_minutes)) then
      raise exception 'That time overlaps recorded time off.';
    end if;
  else
    perform public.check_staff_shift(p_staff_id, p_starts_at, minutes, p_timezone);
  end if;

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

revoke execute on function public.save_appointment(uuid, uuid, uuid, uuid, text, boolean, timestamptz, text, jsonb, boolean)
  from public, anon;
grant execute on function public.save_appointment(uuid, uuid, uuid, uuid, text, boolean, timestamptz, text, jsonb, boolean)
  to authenticated;
