-- Execute once using a trusted database administrator; never from a browser.
-- The scanner worker connects as the table owner or another explicitly
-- authorized role with equivalent narrowly scoped access.
begin;
create schema if not exists intel_internal;
revoke all on schema intel_internal from public;
create table if not exists intel_internal.scanner_state (
  id smallint primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table intel_internal.scanner_state enable row level security;
revoke all on table intel_internal.scanner_state from public;
insert into intel_internal.scanner_state(id, data)
values (1, '{"version":1,"leads":[],"checks":[],"blockedOrigins":[]}'::jsonb)
on conflict (id) do nothing;
commit;
