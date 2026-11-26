-- =====================================================================
-- AVÉRA: skema database (Supabase / PostgreSQL)
-- Cara pakai: buka Supabase -> SQL Editor -> tempel seluruh isi berkas -> Run.
-- Aman dijalankan ulang. JANGAN diubah tanpa memperbarui prd-backend.md.
-- Prinsip: setiap pengguna hanya boleh melihat dan mengubah datanya sendiri
-- (Row Level Security). Admin hanya mendapat angka ringkasan, bukan isi lemari.
-- =====================================================================

-- ---------- 1. TABEL ----------

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  segment    text check (segment in ('pria','wanita','hijab')),
  zodiac     text check (zodiac in ('aries','taurus','gemini','cancer','leo','virgo',
                                    'libra','scorpio','sagittarius','capricorn','aquarius','pisces')),
  undertone  text check (undertone in ('warm','cool','neutral')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Aman dijalankan ulang pada database yang sudah dibuat sebelumnya:
alter table public.profiles
  add column if not exists segment text check (segment in ('pria','wanita','hijab'));

create table if not exists public.wardrobe_items (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  category       text not null check (category in ('atasan','bawahan','hijab','sepatu','aksesoris')),
  accessory_type text check (accessory_type in ('jam','cincin','kalung','lainnya')),
  color_name     text not null check (char_length(color_name) between 1 and 40),
  color_hex      text not null check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  note           text check (char_length(note) <= 200),
  photo          text check (char_length(photo) <= 150000), -- foto terkompres (data URL), opsional
  created_at     timestamptz not null default now()
);
create index if not exists wardrobe_items_user_idx on public.wardrobe_items (user_id, created_at);

create table if not exists public.saved_outfits (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode             text not null check (mode in ('zodiak','undertone','kombinasi')),
  profile_snapshot jsonb not null default '{}'::jsonb,
  items            jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 12),
  reason           text not null check (char_length(reason) <= 600),
  palette_note     text not null check (char_length(palette_note) <= 600),
  created_at       timestamptz not null default now()
);
create index if not exists saved_outfits_user_idx on public.saved_outfits (user_id, created_at desc);

create table if not exists public.ai_requests (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode       text not null check (mode in ('zodiak','undertone','kombinasi')),
  zodiac     text,
  undertone  text,
  created_at timestamptz not null default now()
);
create index if not exists ai_requests_user_idx on public.ai_requests (user_id, created_at);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---------- 2. FUNGSI BANTU ----------

-- Membuat baris profil otomatis saat ada akun baru.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Batas 40 item per pengguna (aturan yang sama dengan prd.md F1).
create or replace function public.enforce_wardrobe_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.wardrobe_items where user_id = new.user_id) >= 40 then
    raise exception 'WARDROBE_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists wardrobe_limit_trigger on public.wardrobe_items;
create trigger wardrobe_limit_trigger
  before insert on public.wardrobe_items
  for each row execute function public.enforce_wardrobe_limit();

-- Apakah pengguna yang sedang masuk adalah admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- Jumlah permintaan AI milik pengguna yang sedang masuk pada hari ini (zona waktu WIB).
create or replace function public.ai_requests_today()
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.ai_requests
  where user_id = (select auth.uid())
    and created_at >= (date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta');
$$;

-- Statistik ringkas untuk halaman admin. Hanya angka agregat; ditolak untuk non-admin.
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_users',         (select count(*) from public.profiles),
    'new_users_7d',        (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'total_items',         (select count(*) from public.wardrobe_items),
    'total_saved_outfits', (select count(*) from public.saved_outfits),
    'total_ai_requests',   (select count(*) from public.ai_requests),
    'ai_requests_today',   (select count(*) from public.ai_requests
                             where created_at >= (date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')),
    'requests_per_day',    (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'count', c) order by d), '[]'::jsonb)
                             from (select (created_at at time zone 'Asia/Jakarta')::date as d, count(*) as c
                                   from public.ai_requests
                                   where created_at >= now() - interval '14 days'
                                   group by 1) t),
    'by_mode',             (select coalesce(jsonb_object_agg(mode, c), '{}'::jsonb)
                             from (select mode, count(*) as c from public.ai_requests group by mode) t),
    'by_zodiac',           (select coalesce(jsonb_object_agg(zodiac, c), '{}'::jsonb)
                             from (select zodiac, count(*) as c from public.profiles
                                   where zodiac is not null group by zodiac) t),
    'by_undertone',        (select coalesce(jsonb_object_agg(undertone, c), '{}'::jsonb)
                             from (select undertone, count(*) as c from public.profiles
                                   where undertone is not null group by undertone) t),
    'items_by_category',   (select coalesce(jsonb_object_agg(category, c), '{}'::jsonb)
                             from (select category, count(*) as c from public.wardrobe_items group by category) t)
  ) into result;

  return result;
end;
$$;

-- Fungsi bantu tidak boleh dipanggil sembarangan.
revoke execute on function public.handle_new_user()     from public, anon, authenticated;
revoke execute on function public.admin_stats()         from public, anon;
revoke execute on function public.ai_requests_today()   from public, anon;
revoke execute on function public.is_admin()            from public, anon;
grant  execute on function public.admin_stats()         to authenticated;
grant  execute on function public.ai_requests_today()   to authenticated;
grant  execute on function public.is_admin()            to authenticated;

-- ---------- 3. ROW LEVEL SECURITY ----------

alter table public.profiles       enable row level security;
alter table public.wardrobe_items enable row level security;
alter table public.saved_outfits  enable row level security;
alter table public.ai_requests    enable row level security;
alter table public.admins         enable row level security;

-- profiles: milik sendiri
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- wardrobe_items: milik sendiri (baca, tambah, ubah, hapus)
drop policy if exists items_select_own on public.wardrobe_items;
create policy items_select_own on public.wardrobe_items
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists items_insert_own on public.wardrobe_items;
create policy items_insert_own on public.wardrobe_items
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists items_update_own on public.wardrobe_items;
create policy items_update_own on public.wardrobe_items
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists items_delete_own on public.wardrobe_items;
create policy items_delete_own on public.wardrobe_items
  for delete to authenticated using (user_id = (select auth.uid()));

-- saved_outfits: milik sendiri (baca, tambah, hapus)
drop policy if exists outfits_select_own on public.saved_outfits;
create policy outfits_select_own on public.saved_outfits
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists outfits_insert_own on public.saved_outfits;
create policy outfits_insert_own on public.saved_outfits
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists outfits_delete_own on public.saved_outfits;
create policy outfits_delete_own on public.saved_outfits
  for delete to authenticated using (user_id = (select auth.uid()));

-- ai_requests: hanya baca dan tambah milik sendiri (TIDAK ada hapus/ubah,
-- supaya batas harian tidak bisa dihapus lewat browser)
drop policy if exists ai_select_own on public.ai_requests;
create policy ai_select_own on public.ai_requests
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists ai_insert_own on public.ai_requests;
create policy ai_insert_own on public.ai_requests
  for insert to authenticated with check (user_id = (select auth.uid()));

-- admins: pengguna hanya bisa melihat barisnya sendiri; menambah admin lewat SQL Editor saja
drop policy if exists admins_select_own on public.admins;
create policy admins_select_own on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------- 4. HAK AKSES TABEL ----------
grant select, insert, update, delete on public.profiles       to authenticated;
grant select, insert, update, delete on public.wardrobe_items to authenticated;
grant select, insert, delete         on public.saved_outfits  to authenticated;
grant select, insert                 on public.ai_requests    to authenticated;
grant select                         on public.admins         to authenticated;
revoke all on public.profiles, public.wardrobe_items, public.saved_outfits,
              public.ai_requests, public.admins from anon;

-- ---------- 5. JADIKAN DIRIMU ADMIN (jalankan SETELAH kamu mendaftar di web) ----------
-- Ganti email di bawah dengan emailmu, hapus tanda "--" di depan, lalu Run.
-- insert into public.admins (user_id) select id from auth.users where email = 'emailmu@contoh.com';
