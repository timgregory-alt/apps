-- Tennessee Wine Passport — migration 0092: signup attribution.
--
-- Tracks which winery's QR code (or the general app QR) a new member
-- scanned on their way to creating an account, so admin can see "where
-- people signed up" instead of just a flat member list. Distinct from the
-- existing profiles.winery_id, which is a STAFF account's assigned winery
-- for portal access — unrelated to a guest's own signup path.

alter table public.profiles add column if not exists signup_source text;
alter table public.profiles add column if not exists signup_winery_id uuid references public.wineries (id) on delete set null;

create index if not exists profiles_signup_winery_idx on public.profiles (signup_winery_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  ref_id uuid;
  target_winery_id uuid;
  signup_winery uuid;
begin
  begin
    ref_id := nullif(new.raw_user_meta_data ->> 'referred_by', '')::uuid;
  exception when others then
    ref_id := null;
  end;

  if ref_id is not null and not exists (select 1 from public.profiles where id = ref_id) then
    ref_id := null;
  end if;

  begin
    target_winery_id := nullif(new.raw_user_meta_data ->> 'winery_id', '')::uuid;
  exception when others then
    target_winery_id := null;
  end;
  if target_winery_id is not null and not exists (select 1 from public.wineries where id = target_winery_id) then
    target_winery_id := null;
  end if;

  begin
    signup_winery := nullif(new.raw_user_meta_data ->> 'signup_winery_id', '')::uuid;
  exception when others then
    signup_winery := null;
  end;
  if signup_winery is not null and not exists (select 1 from public.wineries where id = signup_winery) then
    signup_winery := null;
  end if;

  insert into public.profiles (
    id, email, name, birth_date, zip_code, trail_start_date, referred_by, agreed_to_terms_at, winery_id,
    signup_source, signup_winery_id
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data ->> 'birth_date', '')::date,
    nullif(new.raw_user_meta_data ->> 'zip_code', ''),
    now(),
    ref_id,
    case when (new.raw_user_meta_data ->> 'terms_accepted') = 'true' then now() else null end,
    target_winery_id,
    nullif(new.raw_user_meta_data ->> 'signup_source', ''),
    signup_winery
  )
  on conflict (id) do update set winery_id = excluded.winery_id where public.profiles.winery_id is null;
  return new;
end;
$$;
