-- Client profile photos use the same compressed data URL as staff avatars.

alter table public.clients
  add column avatar_url text;
