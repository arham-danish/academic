-- Academic Mark – Supabase schema. Safe to run more than once (Supabase → SQL Editor).
-- Design: the website server talks to Supabase with the SERVICE ROLE key (kept only in .env on the server).
-- The public "anon" key can ONLY read published content; everything else is blocked by Row Level Security.

create table if not exists admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor','viewer')),
  created timestamptz not null default now()
);
create table if not exists stories (
  id bigint generated always as identity primary key,
  slug text unique not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null, country text, university text, programme text, achievement text, testimonial text, image text,
  featured boolean not null default false,
  consent boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published')),
  created timestamptz not null default now(), updated timestamptz not null default now(),
  constraint publish_needs_consent check (status <> 'published' or consent)
);
create table if not exists destinations (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  name text not null, intro text, why text, uni text, prog text, ug text, pg text, entry text, tuition text, schol text, visa text, app text,
  status text not null default 'published' check (status in ('draft','published'))
);
create table if not exists scholarships (
  id bigint generated always as identity primary key,
  name text not null, country text, university text, funding text, level text, eligibility text, description text,
  deadline date, url text check (url is null or url = '' or url ~ '^https://'),
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published'))
);
create table if not exists faqs (
  id bigint generated always as identity primary key,
  category text, question text not null, answer text not null, sort int not null default 0,
  status text not null default 'published' check (status in ('draft','published'))
);
create table if not exists enquiries (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text, destination text, level text, message text check (char_length(message) <= 2000),
  status text not null default 'new' check (status in ('new','contacted','in_progress','converted','closed')),
  created timestamptz not null default now()
);
create table if not exists wa_messages (
  id bigint generated always as identity primary key,
  wa_id text unique, contact text, body text, created timestamptz not null default now()
);
create table if not exists settings (key text primary key, value text);
create table if not exists activity (
  id bigint generated always as identity primary key,
  "user" text, action text, detail text, created timestamptz not null default now()
);
create index if not exists stories_pub on stories (status, featured, id desc);
create index if not exists enq_status on enquiries (status, created desc);

-- Row Level Security: ON everywhere
alter table admin_roles  enable row level security;
alter table stories      enable row level security;
alter table destinations enable row level security;
alter table scholarships enable row level security;
alter table faqs         enable row level security;
alter table enquiries    enable row level security;
alter table wa_messages  enable row level security;
alter table settings     enable row level security;
alter table activity     enable row level security;

-- The only things the public (anon/authenticated keys) may do: READ published content. No public writes at all.
drop policy if exists pub_stories on stories;
create policy pub_stories on stories      for select to anon, authenticated using (status = 'published' and consent);
drop policy if exists pub_dest on destinations;
create policy pub_dest    on destinations for select to anon, authenticated using (status = 'published');
drop policy if exists pub_schol on scholarships;
create policy pub_schol   on scholarships for select to anon, authenticated using (status = 'published');
drop policy if exists pub_faqs on faqs;
create policy pub_faqs    on faqs         for select to anon, authenticated using (status = 'published');
drop policy if exists pub_set on settings;
create policy pub_set     on settings     for select to anon, authenticated using (key in ('whatsapp','email','phone','address','hours'));
-- enquiries, wa_messages, activity, admin_roles: NO policies = invisible and untouchable to anon keys.
revoke all on enquiries, wa_messages, activity, admin_roles from anon, authenticated;
revoke insert, update, delete on stories, destinations, scholarships, faqs, settings from anon, authenticated;

-- Photo storage bucket (public read, only the server can write)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media','media',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Table permissions (newer Supabase projects do not grant these automatically)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
grant select on stories, destinations, scholarships, faqs, settings to anon, authenticated;

-- Two-step login (authenticator app) for admins
create table if not exists admin_mfa (
  user_id uuid primary key references auth.users(id) on delete cascade,
  secret text not null,                         -- encrypted by the server (AES-256-GCM)
  enabled boolean not null default false,
  recovery jsonb not null default '[]',         -- hashes of one-time recovery codes
  last_step bigint not null default 0,          -- blocks re-using the same code
  created timestamptz not null default now()
);
alter table admin_mfa enable row level security;
revoke all on admin_mfa from anon, authenticated;
grant all on admin_mfa to service_role;
