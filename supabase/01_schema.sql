-- Zsazsy database, step 1
-- After it runs: sign in to the app once, then make yourself admin with
--   update profiles set role = 'admin' where phone = '1XXXXXXXXXX';
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
-- Safe to run once on a new, empty project.

-- ============ People ============
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null default 'client' check (role in ('client','salon_owner','admin')),
  name        text,
  phone       text,                 -- confirmed by SMS code at sign-in
  source      text,                 -- where they heard about Zsazsy: Instagram, TikTok, Friend...
  created_at  timestamptz not null default now()
);

-- Make a profile automatically when someone signs in for the first time.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, phone) values (new.id, new.phone);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- ============ Salons ============
create table public.salons (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid references public.profiles(id) on delete set null,
  name        text not null,
  category    text not null check (category in ('nails','hair','barber','skin','lash','massage')),
  city        text not null,
  address     text not null,
  lat         double precision not null,
  lng         double precision not null,
  chairs      int not null default 1 check (chairs between 1 and 50),  -- clients served at once
  timezone    text not null default 'America/Chicago',
  approved    boolean not null default false,  -- shown to clients only after you approve it
  is_sample   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.salon_hours (
  salon_id    uuid references public.salons(id) on delete cascade,
  weekday     int check (weekday between 0 and 6),   -- 0 = Sunday
  opens       time not null,
  closes      time not null check (closes > opens),
  primary key (salon_id, weekday)
);

create table public.services (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references public.salons(id) on delete cascade,
  name         text not null,
  duration_min int not null check (duration_min between 5 and 600),
  price_cents  int not null check (price_cents >= 0),
  active       boolean not null default true
);

create function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid();
$$;

create function public.salon_is_approved(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select approved from salons where id = s), false);
$$;

create function public.owns_salon(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from salons where id = s and owner_id = auth.uid());
$$;

-- ============ Bookings ============
create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  salon_id     uuid not null references public.salons(id) on delete cascade,
  service_id   uuid not null references public.services(id),
  client_id    uuid not null references public.profiles(id) on delete cascade,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  price_cents  int not null,
  status       text not null default 'booked' check (status in ('booked','cancelled','completed','no_show')),
  from_freed   boolean not null default false,  -- booked from a freed-up slot
  cancelled_at timestamptz,
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on public.bookings (salon_id, starts_at);
create index on public.bookings (client_id);

-- ============ Freed-up slots (the heart of Zsazsy) ============
-- One public feed: cancellations and last-minute openings posted by salons.
create table public.openings (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references public.salons(id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  kind        text not null check (kind in ('cancellation','opening')),
  discount_pct int not null default 0 check (discount_pct between 0 and 50),
  created_at  timestamptz not null default now(),
  constraint openings_window_valid check (ends_at > starts_at)
);
create index on public.openings (starts_at);

-- ============ Reviews ============
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings(id) on delete cascade,
  salon_id    uuid not null references public.salons(id) on delete cascade,
  client_id   uuid not null references public.profiles(id) on delete cascade,
  rating      int not null check (rating between 1 and 5),
  body        text,
  created_at  timestamptz not null default now()
);

-- ============ Your admin settings ============
create table public.settings (
  key   text primary key,
  value jsonb not null
);
insert into public.settings values
  ('cancel_hours', '3'),            -- free cancellation until this many hours before
  ('verified_reviews_only', 'true');

create table public.ad_spend (
  source       text not null,
  month        date not null,       -- first day of the month
  amount_cents int not null default 0,
  primary key (source, month)
);

-- ============ Rules that keep the data honest ============

-- Fill in end time and price, and refuse a booking when every chair is taken.
create function public.check_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  svc   services%rowtype;
  cap   int;
  taken int;
  tz    text;
begin
  if tg_op = 'INSERT' then
    select * into svc from services where id = new.service_id and salon_id = new.salon_id and active;
    if not found then raise exception 'That service is not offered by this salon'; end if;
    if new.starts_at < now() + interval '15 minutes' then
      raise exception 'That time has already passed';
    end if;
    new.ends_at := new.starts_at + make_interval(mins => svc.duration_min);
    new.price_cents := svc.price_cents;
    new.status := 'booked';
    select timezone into tz from salons where id = new.salon_id;
    if not exists (
      select 1 from salon_hours h
      where h.salon_id = new.salon_id
        and h.weekday = extract(dow from new.starts_at at time zone tz)
        and (new.starts_at at time zone tz)::time >= h.opens
        and (new.ends_at at time zone tz)::time <= h.closes
        and (new.ends_at at time zone tz)::date = (new.starts_at at time zone tz)::date) then
      raise exception 'The salon is closed at that time';
    end if;
  end if;

  if new.status = 'booked' then
    select chairs into cap from salons where id = new.salon_id for update;  -- one booking at a time per salon
    select count(*) into taken from bookings
      where salon_id = new.salon_id and status = 'booked' and id <> new.id
        and starts_at < new.ends_at and ends_at > new.starts_at;
    if taken >= cap then raise exception 'Sorry, that time was just taken'; end if;
  end if;
  return new;
end $$;

create trigger bookings_check before insert or update on public.bookings
  for each row execute function public.check_booking();

-- When a future booking is cancelled, put the slot straight into the freed-up feed.
-- When a slot is booked, take it out of the feed.
create function public.sync_openings() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o openings%rowtype;
begin
  if tg_op = 'UPDATE' and old.status = 'booked' and new.status = 'cancelled' then
    new.cancelled_at := now();
    if new.starts_at > now() + interval '15 minutes' then
      insert into openings (salon_id, starts_at, ends_at, kind)
      values (new.salon_id, new.starts_at, new.ends_at, 'cancellation');
    end if;
  elsif tg_op = 'INSERT' then
    -- Openings are free windows (from-to). A booking inside one takes its part;
    -- whatever is left before and after stays on offer, with the same discount.
    select * into o from openings
      where salon_id = new.salon_id and starts_at <= new.starts_at and ends_at >= new.ends_at
      order by discount_pct desc, created_at limit 1
      for update;
    new.from_freed := found;
    if found then
      new.price_cents := round(new.price_cents * (100 - o.discount_pct) / 100.0);
      delete from openings where id = o.id;
      if new.starts_at - o.starts_at >= interval '15 minutes' then
        insert into openings (salon_id, starts_at, ends_at, kind, discount_pct)
        values (o.salon_id, o.starts_at, new.starts_at, o.kind, o.discount_pct);
      end if;
      if o.ends_at - new.ends_at >= interval '15 minutes' then
        insert into openings (salon_id, starts_at, ends_at, kind, discount_pct)
        values (o.salon_id, new.ends_at, o.ends_at, o.kind, o.discount_pct);
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger bookings_sync before insert or update on public.bookings
  for each row execute function public.sync_openings();

-- Clients only change their own booking's status, and only to cancel it.
create function public.limit_client_edits() returns trigger
language plpgsql security definer set search_path = public as $$
declare h numeric;
begin
  if is_admin() or owns_salon(old.salon_id) then return new; end if;
  if new.status <> 'cancelled' or old.status <> 'booked'
     or new.starts_at <> old.starts_at or new.service_id <> old.service_id
     or new.salon_id <> old.salon_id or new.client_id <> old.client_id then
    raise exception 'You can only cancel your booking';
  end if;
  -- free cancellation only until the admin-set number of hours before the visit
  select coalesce((value #>> '{}')::numeric, 3) into h from settings where key = 'cancel_hours';
  if old.starts_at < now() + make_interval(mins => (coalesce(h, 3) * 60)::int) then
    raise exception 'Free cancellation ends % hours before the visit. Please call the salon.', coalesce(h, 3);
  end if;
  return new;
end $$;

create trigger bookings_client_edits before update on public.bookings
  for each row execute function public.limit_client_edits();

-- Busy times for a salon, without anyone's name: lets the app show free slots.
create function public.salon_busy(p_salon uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.starts_at, b.ends_at from bookings b
  where b.salon_id = p_salon and b.status = 'booked'
    and b.starts_at < p_to and b.ends_at > p_from;
$$;

-- ============ Who can see and change what ============
alter table public.profiles    enable row level security;
alter table public.salons      enable row level security;
alter table public.salon_hours enable row level security;
alter table public.services    enable row level security;
alter table public.bookings    enable row level security;
alter table public.openings    enable row level security;
alter table public.reviews     enable row level security;
alter table public.settings    enable row level security;
alter table public.ad_spend    enable row level security;

-- profiles: you see and edit your own; salon owners see their clients; admin sees all
create policy "own profile" on public.profiles for select using (id = auth.uid() or is_admin());
create policy "salon sees its clients" on public.profiles for select using (
  exists (select 1 from bookings b where b.client_id = profiles.id and owns_salon(b.salon_id)));
create policy "edit own profile" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = my_role());
create policy "admin edits profiles" on public.profiles for update using (is_admin());

-- salons, hours, services: everyone sees approved salons; owners manage theirs
create policy "see salons" on public.salons for select using (approved or owner_id = auth.uid() or is_admin());
create policy "owner adds salon" on public.salons for insert with check (owner_id = auth.uid() and approved = false);
create policy "owner edits salon" on public.salons for update using (owner_id = auth.uid() or is_admin())
  with check (is_admin() or approved = salon_is_approved(id));
create policy "admin removes salon" on public.salons for delete using (is_admin());

create policy "see hours" on public.salon_hours for select using (true);
create policy "owner manages hours" on public.salon_hours for all
  using (owns_salon(salon_id) or is_admin()) with check (owns_salon(salon_id) or is_admin());

create policy "see services" on public.services for select using (true);
create policy "owner manages services" on public.services for all
  using (owns_salon(salon_id) or is_admin()) with check (owns_salon(salon_id) or is_admin());

-- bookings: clients see and book their own; salons see theirs; admin sees all
create policy "see bookings" on public.bookings for select
  using (client_id = auth.uid() or owns_salon(salon_id) or is_admin());
create policy "client books" on public.bookings for insert with check (
  client_id = auth.uid()
  and salon_is_approved(salon_id));
create policy "cancel or manage" on public.bookings for update
  using (client_id = auth.uid() or owns_salon(salon_id) or is_admin());

-- freed-up slots: everyone sees them; salons post and remove their own
create policy "see openings" on public.openings for select using (true);
create policy "salon posts openings" on public.openings for insert
  with check ((owns_salon(salon_id) and kind = 'opening') or is_admin());
create policy "salon removes openings" on public.openings for delete
  using (owns_salon(salon_id) or is_admin());

-- reviews: everyone reads; only the client of a past visit writes one
create policy "see reviews" on public.reviews for select using (true);
create policy "write review after visit" on public.reviews for insert with check (
  client_id = auth.uid() and exists (
    select 1 from bookings b where b.id = booking_id and b.client_id = auth.uid()
      and b.salon_id = reviews.salon_id and b.status in ('booked','completed') and b.ends_at < now()));

-- settings and ad spend: everyone reads settings; only you change them
create policy "read settings" on public.settings for select using (true);
create policy "admin settings" on public.settings for all using (is_admin()) with check (is_admin());
create policy "admin ad spend" on public.ad_spend for all using (is_admin()) with check (is_admin());

-- Live updates: the freed-up feed refreshes on every phone the moment a slot opens.
alter publication supabase_realtime add table public.openings;
alter publication supabase_realtime add table public.bookings;

-- Trigger functions run automatically; nobody needs to call them through the API.
revoke execute on function public.handle_new_user(), public.check_booking(), public.sync_openings(), public.limit_client_edits() from public, anon, authenticated;

-- Busy times across all live salons in one call, without any client details.
create function public.busy_between(p_from timestamptz, p_to timestamptz)
returns table (salon_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.salon_id, b.starts_at, b.ends_at from bookings b
  join salons s on s.id = b.salon_id and s.approved
  where b.status = 'booked' and b.starts_at < p_to and b.ends_at > p_from
    and p_to - p_from <= interval '8 days';
$$;

-- ============ "First dibs": moms who want to hear when a time frees up ============
create table public.alerts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  categories  text[] not null default '{}',
  cities      text[] not null default '{}',
  times       text[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (user_id)
);
alter table public.alerts enable row level security;
create policy "own alert" on public.alerts for select using (user_id = auth.uid() or is_admin());
create policy "add own alert" on public.alerts for insert with check (user_id = auth.uid());
create policy "edit own alert" on public.alerts for update using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());
create policy "admin removes alert" on public.alerts for delete using (user_id = auth.uid() or is_admin());

-- ============ Salon calendar feed (secret link per salon, served by the salon-calendar edge function) ============
create table public.salon_secrets (
  salon_id        uuid primary key references public.salons(id) on delete cascade,
  calendar_token  text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.salon_secrets enable row level security;
create policy "owner reads own secret" on public.salon_secrets for select using (owns_salon(salon_id) or is_admin());
create policy "owner adds own secret" on public.salon_secrets for insert with check (owns_salon(salon_id) or is_admin());
create policy "owner renews own secret" on public.salon_secrets for update using (owns_salon(salon_id) or is_admin()) with check (owns_salon(salon_id) or is_admin());
create function public.add_salon_secret() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into salon_secrets (salon_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke execute on function public.add_salon_secret() from public, anon, authenticated;
create trigger salons_add_secret after insert on public.salons
  for each row execute function public.add_salon_secret();

-- ============ Cities: the admin adds and switches them on or off from the app ============
create table public.cities (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(name) between 2 and 60),
  state      text not null default 'TX' check (length(state) between 2 and 30),
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  timezone   text not null default 'America/Chicago',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.cities enable row level security;
create policy "see cities" on public.cities for select using (active or is_admin());
create policy "admin manages cities" on public.cities for all using (is_admin()) with check (is_admin());
insert into public.cities (name, state, lat, lng) values
  ('Frisco', 'TX', 33.1507, -96.8236), ('McKinney', 'TX', 33.1976, -96.6153), ('Plano', 'TX', 33.0198, -96.6989);

-- How the salon pays after its free months: monthly, or once a year (two months free).
alter table public.salons add column billing text not null default 'monthly' check (billing in ('monthly', 'yearly'));

-- ============ Salon subscriptions: free months, founding spot, payment status (Stripe or by hand) ============
alter table public.salons
  add column approved_at timestamptz, add column trial_ends_at timestamptz,
  add column is_founding boolean not null default false,
  add column sub_status text not null default 'trial' check (sub_status in ('trial', 'active', 'past_due', 'canceled')),
  add column paid_until timestamptz, add column canceled_at timestamptz,
  add column stripe_customer_id text, add column stripe_subscription_id text;

create or replace function public.salon_on_approve() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.approved and new.approved_at is null and not new.is_sample then
    new.approved_at := now();
    new.trial_ends_at := coalesce(new.trial_ends_at, now() + interval '3 months');
    if (select count(*) from salons where is_founding and not is_sample and id <> new.id) < 13 then new.is_founding := true; end if;
  end if;
  return new;
end $$;
create trigger salons_on_approve before insert or update of approved on public.salons for each row execute function public.salon_on_approve();

create or replace function public.salon_protect_billing() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := coalesce(auth.role(), '');
begin
  if is_admin() or r = 'service_role' or (r = '' and session_user = 'postgres') then return new; end if;
  if tg_op = 'INSERT' then
    new.approved_at := null; new.trial_ends_at := null; new.is_founding := false; new.sub_status := 'trial';
    new.paid_until := null; new.canceled_at := null; new.stripe_customer_id := null; new.stripe_subscription_id := null;
    return new;
  end if;
  new.approved_at := old.approved_at; new.trial_ends_at := old.trial_ends_at; new.is_founding := old.is_founding;
  new.sub_status := old.sub_status; new.paid_until := old.paid_until; new.canceled_at := old.canceled_at;
  new.stripe_customer_id := old.stripe_customer_id; new.stripe_subscription_id := old.stripe_subscription_id;
  return new;
end $$;
create trigger salons_protect_billing before insert or update on public.salons for each row execute function public.salon_protect_billing();
revoke execute on function public.salon_on_approve() from public, anon, authenticated;
revoke execute on function public.salon_protect_billing() from public, anon, authenticated;
-- Edge functions: billing (Stripe checkout + billing portal), stripe-webhook (status sync). Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SITE_URL.

-- How the salon pays: automatically through Stripe (bank account or card), or by Zelle (admin marks each payment).
alter table public.salons add column pay_method text not null default 'stripe' check (pay_method in ('stripe', 'zelle'));

-- Massage category
alter table public.salons drop constraint if exists salons_category_check;
alter table public.salons add constraint salons_category_check check (category in ('nails','hair','barber','skin','lash','massage'));

-- New salons go live right away: no waiting for an admin.
alter table public.salons alter column approved set default true;

drop policy if exists "owner adds salon" on public.salons;
create policy "owner adds salon" on public.salons for insert with check (owner_id = auth.uid());

create or replace function public.salon_protect_billing() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := coalesce(auth.role(), '');
begin
  if is_admin() or r = 'service_role' or (r = '' and session_user = 'postgres') then return new; end if;
  if tg_op = 'INSERT' then
    new.approved_at := null; new.trial_ends_at := null; new.is_founding := false; new.sub_status := 'trial';
    new.paid_until := null; new.canceled_at := null; new.stripe_customer_id := null; new.stripe_subscription_id := null;
    new.is_sample := false; new.approved := true;
    -- Live at once: the 3 free months start now, and the first 13 real salons are founding salons.
    new.approved_at := now();
    new.trial_ends_at := now() + interval '3 months';
    if (select count(*) from salons where is_founding and not is_sample) < 13 then new.is_founding := true; end if;
    return new;
  end if;
  new.approved_at := old.approved_at; new.trial_ends_at := old.trial_ends_at; new.is_founding := old.is_founding;
  new.sub_status := old.sub_status; new.paid_until := old.paid_until; new.canceled_at := old.canceled_at;
  new.stripe_customer_id := old.stripe_customer_id; new.stripe_subscription_id := old.stripe_subscription_id;
  return new;
end $$;
revoke execute on function public.salon_protect_billing() from public, anon, authenticated;

-- Notes for clients: one for the whole salon, one per offered time.
alter table public.salons add column if not exists note text check (note is null or length(note) <= 300);
alter table public.openings add column if not exists note text check (note is null or length(note) <= 200);

-- Website visits (one per device per day) and admin stats: see migration site_visits.
-- Founding salons lose $19-for-life when they cancel or stop paying (5 days grace); spot reopens.
-- See migration founding_lost_on_cancel: expire_founding() runs daily via pg_cron, trigger salons_zz_founding_on_cancel, founding_taken().

-- Reviews: text up to 500 chars; salon_reviews(salon, limit) lists them with first names (migration review_text_and_list).
