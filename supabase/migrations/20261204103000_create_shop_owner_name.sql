-- Owner staff row should not reuse the shop brand as the person's display name.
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
  owner_name text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;

  shop_slug := public.unique_shop_slug(shop_name);

  owner_name := coalesce(
    nullif(
      trim(
        both
        from coalesce(
          auth.jwt() -> 'user_metadata' ->> 'full_name',
          auth.jwt() -> 'user_metadata' ->> 'name',
          ''
        )
      ),
      ''
    ),
    initcap(replace(split_part(coalesce(auth.jwt() ->> 'email', 'owner'), '@', 1), '.', ' '))
  );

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
  values (shop.id, auth.uid(), owner_name, auth.jwt() ->> 'email', 'Workspace Owner');

  return shop;
end;
$$;