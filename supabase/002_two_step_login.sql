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
