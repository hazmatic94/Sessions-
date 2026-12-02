-- Photo and calendar colour chosen on the team member form.

alter table public.staff
  add column avatar_url text,
  add column color text,
  add constraint staff_color_hex check (color is null or color ~ '^#[0-9a-f]{6}$');
