-- Weekly hours for each staff member. weekday 0 is Monday, matching the team page.

create table public.staff_shifts (
  staff_id uuid not null references public.staff (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  kind text not null check (kind in ('shift', 'time-off', 'closed')),
  start_minutes integer,
  end_minutes integer,
  primary key (staff_id, weekday),
  constraint staff_shifts_span check (
    (start_minutes is null and end_minutes is null)
    or (
      start_minutes is not null
      and end_minutes is not null
      and start_minutes >= 0
      and end_minutes <= 1440
      and end_minutes > start_minutes
    )
  )
);
alter table public.staff_shifts enable row level security;
create policy "members manage staff shifts"
  on public.staff_shifts for all
  to authenticated
  using (
    exists (
      select 1 from public.staff
      where id = staff_id and public.can_access_business(business_id)
    )
  )
  with check (
    exists (
      select 1 from public.staff
      where id = staff_id and public.can_access_business(business_id)
    )
  );
