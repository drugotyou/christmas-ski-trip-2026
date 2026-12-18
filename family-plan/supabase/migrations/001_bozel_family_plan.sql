-- Bozel Three Valleys Family Plan: isolated backend.
-- Everything lives in the private schema "bozel" plus public functions prefixed "bozel_".
-- No existing table, policy or auth user is touched. Remove with supabase/remove.sql.
-- Access model: invite code -> member + session token. Every function checks the token.

create schema if not exists bozel;
revoke all on schema bozel from public;
revoke all on schema bozel from anon, authenticated;

create table if not exists bozel.trips (
  id text primary key,
  name text not null,
  topic text not null unique,
  friend_topic text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists bozel.invites (
  code text primary key,
  trip_id text not null references bozel.trips(id) on delete cascade,
  role text not null check (role in ('admin','family','friend')),
  label text,
  max_uses int,
  uses int not null default 0,
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid
);

create table if not exists bozel.members (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null references bozel.trips(id) on delete cascade,
  name text not null,
  color text not null,
  role text not null check (role in ('admin','family','friend')),
  person text,
  token_hash text not null unique,
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create sequence if not exists bozel.rev_seq;

create table if not exists bozel.docs (
  trip_id text not null references bozel.trips(id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null default '{}'::jsonb,
  rev bigint not null,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  deleted boolean not null default false,
  primary key (trip_id, id)
);
create index if not exists docs_trip_rev on bozel.docs (trip_id, rev);

create table if not exists bozel.seed_docs (
  trip_id text not null references bozel.trips(id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null,
  primary key (trip_id, id)
);

create table if not exists bozel.photos (
  trip_id text not null references bozel.trips(id) on delete cascade,
  id text not null,
  member_id uuid,
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now(),
  primary key (trip_id, id)
);

create table if not exists bozel.push_subs (
  endpoint text primary key,
  member_id uuid not null references bozel.members(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists bozel.sent_reminders (
  key text primary key,
  sent_at timestamptz not null default now()
);

alter table bozel.trips enable row level security;
alter table bozel.invites enable row level security;
alter table bozel.members enable row level security;
alter table bozel.docs enable row level security;
alter table bozel.seed_docs enable row level security;
alter table bozel.photos enable row level security;
alter table bozel.push_subs enable row level security;
alter table bozel.sent_reminders enable row level security;

-- ---------- private helpers ----------

create or replace function bozel.token_hash(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;

create or replace function bozel.new_token() returns text
language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

create or replace function bozel.new_code(p_len int) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  res text := '';
  b bytea;
  i int;
begin
  while length(res) < p_len loop
    b := uuid_send(gen_random_uuid());
    for i in 0..15 loop
      exit when length(res) >= p_len;
      continue when i in (6, 8);
      res := res || substr(alphabet, 1 + (get_byte(b, i) % 31), 1);
    end loop;
  end loop;
  return res;
end $$;

create or replace function bozel.auth(p_token text) returns bozel.members
language plpgsql security definer set search_path = '' as $$
declare m bozel.members;
begin
  select * into m from bozel.members where token_hash = bozel.token_hash(p_token) and not revoked;
  if not found then
    raise exception 'BOZEL_AUTH';
  end if;
  if m.last_seen < now() - interval '60 seconds' then
    update bozel.members set last_seen = now() where id = m.id;
  end if;
  return m;
end $$;

create or replace function bozel.put_doc(p_trip text, p_id text, p_kind text, p_data jsonb, p_by uuid, p_deleted boolean default false) returns bigint
language plpgsql security definer set search_path = '' as $$
declare r bigint;
begin
  insert into bozel.docs as d (trip_id, id, kind, data, rev, updated_at, updated_by, deleted)
  values (p_trip, p_id, p_kind, coalesce(p_data, '{}'::jsonb), nextval('bozel.rev_seq'), now(), p_by, coalesce(p_deleted, false))
  on conflict (trip_id, id) do update
    set kind = excluded.kind, data = excluded.data, rev = excluded.rev,
        updated_at = excluded.updated_at, updated_by = excluded.updated_by, deleted = excluded.deleted
  returning d.rev into r;
  return r;
end $$;

create or replace function bozel.notify(p_trip text, p_friend boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare t bozel.trips; r bigint;
begin
  select * into t from bozel.trips where id = p_trip;
  select coalesce(max(rev), 0) into r from bozel.docs where trip_id = p_trip;
  begin
    perform realtime.send(jsonb_build_object('rev', r), 'changed', t.topic, false);
    if p_friend then
      perform realtime.send(jsonb_build_object('rev', r), 'changed', t.friend_topic, false);
    end if;
  exception when others then
    null;
  end;
end $$;

-- Returns null when the write is allowed, otherwise a short reason.
create or replace function bozel.can_write(m bozel.members, p_id text, p_kind text, p_data jsonb, p_existing bozel.docs) returns text
language plpgsql security definer set search_path = '' as $$
declare uid text := m.id::text;
begin
  if p_id is null or p_kind is null or length(p_id) > 200 or length(p_kind) > 20 then return 'bad_id'; end if;
  if split_part(p_id, ':', 1) <> p_kind then return 'bad_id'; end if;
  if p_kind = 'member' then return 'server_only'; end if;
  if pg_column_size(p_data) > 120000 then return 'too_big'; end if;
  if m.role = 'admin' then return null; end if;
  if p_existing.id is not null and p_existing.kind <> p_kind then return 'kind_mismatch'; end if;
  if m.role = 'family' then
    if p_kind in ('tick','ptick','ctick','drv','bstate') then return null; end if;
    if p_kind in ('vote','react') then
      if right(p_id, length(uid) + 1) = ':' || uid then return null; end if;
      return 'not_yours';
    end if;
    if p_kind = 'status' then
      if p_id = 'status:' || uid then return null; end if;
      return 'not_yours';
    end if;
    if p_kind in ('cmt','msg','sugg','exp') then
      if coalesce(p_data->>'by', '') <> uid then return 'not_yours'; end if;
      if p_existing.id is not null and not p_existing.deleted and coalesce(p_existing.data->>'by', '') <> uid then return 'not_yours'; end if;
      return null;
    end if;
    return 'admin_only';
  end if;
  if m.role = 'friend' then
    if p_kind = 'bstate' then
      if exists (
        select 1 from bozel.docs b
        where b.trip_id = m.trip_id and b.id = 'book:' || substr(p_id, 8)
          and not b.deleted and coalesce(b.data->>'friend', 'false') = 'true'
      ) then return null; end if;
      return 'not_visible';
    end if;
    return 'read_only';
  end if;
  return 'denied';
end $$;

-- ---------- public API (token checked inside every function) ----------

create or replace function public.bozel_join(p_code text, p_name text, p_color text, p_person text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare inv bozel.invites; t bozel.trips; tok text; mid uuid; nm text; col text; per text;
begin
  nm := btrim(coalesce(p_name, ''));
  if length(nm) < 1 or length(nm) > 40 then raise exception 'BOZEL_NAME'; end if;
  col := case when p_color ~ '^#[0-9a-fA-F]{6}$' then lower(p_color) else '#2f6b4f' end;
  per := nullif(btrim(coalesce(p_person, '')), '');
  if per is not null and per !~ '^[a-z0-9_-]{1,20}$' then per := null; end if;
  select * into inv from bozel.invites
   where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found or inv.revoked or (inv.max_uses is not null and inv.uses >= inv.max_uses) then
    raise exception 'BOZEL_CODE';
  end if;
  if inv.role = 'friend' then per := null; end if;
  select * into t from bozel.trips where id = inv.trip_id;
  tok := bozel.new_token();
  insert into bozel.members (trip_id, name, color, role, person, token_hash)
  values (inv.trip_id, nm, col, inv.role, per, bozel.token_hash(tok))
  returning id into mid;
  update bozel.invites set uses = uses + 1 where code = inv.code;
  perform bozel.put_doc(inv.trip_id, 'member:' || mid::text, 'member',
    jsonb_build_object('name', nm, 'color', col, 'role', inv.role, 'person', per, 'joined', now()), mid);
  perform bozel.notify(inv.trip_id, false);
  return jsonb_build_object(
    'token', tok,
    'member', jsonb_build_object('id', mid, 'name', nm, 'color', col, 'role', inv.role, 'person', per),
    'trip', jsonb_build_object('id', t.id, 'name', t.name),
    'topic', case when inv.role = 'friend' then t.friend_topic else t.topic end);
end $$;

create or replace function public.bozel_pull(p_token text, p_since bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; t bozel.trips; maxrev bigint; res jsonb;
begin
  m := bozel.auth(p_token);
  select * into t from bozel.trips where id = m.trip_id;
  select coalesce(max(rev), 0) into maxrev from bozel.docs where trip_id = m.trip_id;
  if m.role = 'friend' then
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind,
             'data', case when d.deleted then '{}'::jsonb else d.data end,
             'rev', d.rev, 'at', d.updated_at, 'by', d.updated_by, 'del', d.deleted) order by d.rev), '[]'::jsonb)
      into res
      from bozel.docs d
     where d.trip_id = m.trip_id and not d.deleted and (
           d.kind = 'rest'
        or (d.kind in ('book','guide') and coalesce(d.data->>'friend', 'false') = 'true')
        or (d.kind = 'bstate' and exists (
              select 1 from bozel.docs b
               where b.trip_id = d.trip_id and b.id = 'book:' || substr(d.id, 8)
                 and not b.deleted and coalesce(b.data->>'friend', 'false') = 'true'))
        or d.id = 'member:' || m.id::text);
  else
    select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind,
             'data', case when d.deleted then '{}'::jsonb else d.data end,
             'rev', d.rev, 'at', d.updated_at, 'by', d.updated_by, 'del', d.deleted) order by d.rev), '[]'::jsonb)
      into res
      from bozel.docs d
     where d.trip_id = m.trip_id and d.rev > coalesce(p_since, 0);
  end if;
  return jsonb_build_object(
    'rev', maxrev, 'docs', res, 'full', m.role = 'friend',
    'me', jsonb_build_object('id', m.id, 'name', m.name, 'color', m.color, 'role', m.role, 'person', m.person),
    'trip', jsonb_build_object('id', t.id, 'name', t.name),
    'topic', case when m.role = 'friend' then t.friend_topic else t.topic end,
    'now', now());
end $$;

create or replace function public.bozel_push(p_token text, p_docs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m bozel.members; item jsonb; ex bozel.docs; why text;
  ok jsonb := '[]'::jsonb; rej jsonb := '[]'::jsonb;
  r bigint; friendish boolean := false; n int := 0;
  did text; dkind text; ddata jsonb; ddel boolean;
begin
  m := bozel.auth(p_token);
  if p_docs is null or jsonb_typeof(p_docs) <> 'array' then raise exception 'BOZEL_BAD'; end if;
  if jsonb_array_length(p_docs) > (case when m.role = 'admin' then 2000 else 200 end) then raise exception 'BOZEL_TOO_MANY'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bozel:' || m.trip_id, 0));
  for item in select * from jsonb_array_elements(p_docs) loop
    did := item->>'id';
    dkind := item->>'kind';
    ddata := coalesce(item->'data', '{}'::jsonb);
    ddel := coalesce((item->>'del')::boolean, false);
    ex := null;
    select * into ex from bozel.docs where trip_id = m.trip_id and id = did;
    why := bozel.can_write(m, did, dkind, ddata, ex);
    if why is not null then
      rej := rej || jsonb_build_object('id', did, 'why', why);
    else
      r := bozel.put_doc(m.trip_id, did, dkind, case when ddel then '{}'::jsonb else ddata end, m.id, ddel);
      ok := ok || jsonb_build_object('id', did, 'rev', r);
      if dkind in ('bstate','book','rest','guide') then friendish := true; end if;
      n := n + 1;
    end if;
  end loop;
  if n > 0 then perform bozel.notify(m.trip_id, friendish); end if;
  return jsonb_build_object('ok', ok, 'rejected', rej,
    'rev', (select coalesce(max(rev), 0) from bozel.docs where trip_id = m.trip_id));
end $$;

create or replace function public.bozel_profile(p_token text, p_name text, p_color text, p_person text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; nm text; col text; per text;
begin
  m := bozel.auth(p_token);
  nm := btrim(coalesce(p_name, m.name));
  if length(nm) < 1 or length(nm) > 40 then raise exception 'BOZEL_NAME'; end if;
  col := case when p_color ~ '^#[0-9a-fA-F]{6}$' then lower(p_color) else m.color end;
  per := nullif(btrim(coalesce(p_person, '')), '');
  if per is not null and per !~ '^[a-z0-9_-]{1,20}$' then per := null; end if;
  if m.role = 'friend' then per := null; end if;
  update bozel.members set name = nm, color = col, person = per where id = m.id;
  perform bozel.put_doc(m.trip_id, 'member:' || m.id::text, 'member',
    jsonb_build_object('name', nm, 'color', col, 'role', m.role, 'person', per, 'joined', m.created_at), m.id);
  perform bozel.notify(m.trip_id, false);
  return jsonb_build_object('id', m.id, 'name', nm, 'color', col, 'role', m.role, 'person', per);
end $$;

create or replace function public.bozel_member_admin(p_token text, p_member uuid, p_action text, p_role text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; target bozel.members;
begin
  m := bozel.auth(p_token);
  if m.role <> 'admin' then raise exception 'BOZEL_DENIED'; end if;
  select * into target from bozel.members where id = p_member and trip_id = m.trip_id;
  if not found then raise exception 'BOZEL_BAD'; end if;
  if p_action = 'remove' then
    if target.id = m.id then raise exception 'BOZEL_BAD'; end if;
    update bozel.members set revoked = true where id = target.id;
    perform bozel.put_doc(m.trip_id, 'member:' || target.id::text, 'member', '{}'::jsonb, m.id, true);
  elsif p_action = 'role' and p_role in ('admin','family') and target.role <> 'friend' then
    update bozel.members set role = p_role where id = target.id;
    perform bozel.put_doc(m.trip_id, 'member:' || target.id::text, 'member',
      jsonb_build_object('name', target.name, 'color', target.color, 'role', p_role, 'person', target.person, 'joined', target.created_at), m.id);
  else
    raise exception 'BOZEL_BAD';
  end if;
  perform bozel.notify(m.trip_id, false);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.bozel_invites(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members;
begin
  m := bozel.auth(p_token);
  if m.role <> 'admin' then raise exception 'BOZEL_DENIED'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('code', i.code, 'role', i.role, 'label', i.label,
            'max', i.max_uses, 'uses', i.uses, 'revoked', i.revoked, 'at', i.created_at) order by i.created_at), '[]'::jsonb)
            from bozel.invites i where i.trip_id = m.trip_id);
end $$;

create or replace function public.bozel_invite_create(p_token text, p_role text, p_label text default null, p_max_uses int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; c text;
begin
  m := bozel.auth(p_token);
  if m.role <> 'admin' then raise exception 'BOZEL_DENIED'; end if;
  if p_role not in ('admin','family','friend') then raise exception 'BOZEL_BAD'; end if;
  if (select count(*) from bozel.invites where trip_id = m.trip_id) >= 50 then raise exception 'BOZEL_TOO_MANY'; end if;
  c := bozel.new_code(case when p_role = 'admin' then 16 else 10 end);
  insert into bozel.invites (code, trip_id, role, label, max_uses, created_by)
  values (c, m.trip_id, p_role, left(coalesce(p_label, ''), 60), p_max_uses, m.id);
  return jsonb_build_object('code', c, 'role', p_role);
end $$;

create or replace function public.bozel_invite_revoke(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members;
begin
  m := bozel.auth(p_token);
  if m.role <> 'admin' then raise exception 'BOZEL_DENIED'; end if;
  update bozel.invites set revoked = true where code = p_code and trip_id = m.trip_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.bozel_photo_put(p_token text, p_id text, p_mime text, p_b64 text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members;
begin
  m := bozel.auth(p_token);
  if m.role = 'friend' then raise exception 'BOZEL_DENIED'; end if;
  if p_id !~ '^[A-Za-z0-9_-]{8,64}$' or p_mime not in ('image/jpeg','image/webp','image/png') then raise exception 'BOZEL_BAD'; end if;
  if length(p_b64) > 900000 then raise exception 'BOZEL_TOO_BIG'; end if;
  if (select count(*) from bozel.photos where trip_id = m.trip_id) >= 600 then raise exception 'BOZEL_TOO_MANY'; end if;
  insert into bozel.photos (trip_id, id, member_id, mime, bytes)
  values (m.trip_id, p_id, m.id, p_mime, decode(p_b64, 'base64'))
  on conflict (trip_id, id) do nothing;
  return jsonb_build_object('id', p_id);
end $$;

create or replace function public.bozel_photo_get(p_token text, p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; res jsonb;
begin
  m := bozel.auth(p_token);
  if m.role = 'friend' then raise exception 'BOZEL_DENIED'; end if;
  select jsonb_build_object('mime', p.mime, 'b64', translate(encode(p.bytes, 'base64'), E'\n', ''))
    into res from bozel.photos p where p.trip_id = m.trip_id and p.id = p_id;
  return res;
end $$;

create or replace function public.bozel_seed_load(p_token text, p_docs jsonb, p_replace boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; item jsonb; n int := 0;
begin
  m := bozel.auth(p_token);
  if m.role <> 'admin' then raise exception 'BOZEL_DENIED'; end if;
  if p_docs is null or jsonb_typeof(p_docs) <> 'array' then raise exception 'BOZEL_BAD'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bozel:' || m.trip_id, 0));
  if p_replace then delete from bozel.seed_docs where trip_id = m.trip_id; end if;
  for item in select * from jsonb_array_elements(p_docs) loop
    if item->>'id' is null or item->>'kind' is null or item->>'kind' = 'member' then continue; end if;
    insert into bozel.seed_docs (trip_id, id, kind, data)
    values (m.trip_id, item->>'id', item->>'kind', coalesce(item->'data', '{}'::jsonb))
    on conflict (trip_id, id) do update set kind = excluded.kind, data = excluded.data;
    perform bozel.put_doc(m.trip_id, item->>'id', item->>'kind', coalesce(item->'data', '{}'::jsonb), m.id, false);
    n := n + 1;
  end loop;
  perform bozel.notify(m.trip_id, true);
  return jsonb_build_object('loaded', n);
end $$;

-- p_scope 'plan' keeps chat, expenses and member status. 'all' clears those too.
create or replace function public.bozel_seed_reset(p_token text, p_scope text default 'plan') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members; s record; n int := 0; gone int := 0;
begin
  m := bozel.auth(p_token);
  if m.role <> 'admin' then raise exception 'BOZEL_DENIED'; end if;
  if not exists (select 1 from bozel.seed_docs where trip_id = m.trip_id) then raise exception 'BOZEL_NO_SEED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bozel:' || m.trip_id, 0));
  update bozel.docs d
     set deleted = true, data = '{}'::jsonb, rev = nextval('bozel.rev_seq'), updated_at = now(), updated_by = m.id
   where d.trip_id = m.trip_id and not d.deleted and d.kind <> 'member'
     and (p_scope = 'all' or d.kind not in ('msg','react','pin','exp','status'))
     and not exists (select 1 from bozel.seed_docs sd where sd.trip_id = d.trip_id and sd.id = d.id);
  get diagnostics gone = row_count;
  for s in select * from bozel.seed_docs where trip_id = m.trip_id loop
    perform bozel.put_doc(m.trip_id, s.id, s.kind, s.data, m.id, false);
    n := n + 1;
  end loop;
  if p_scope = 'all' then delete from bozel.photos where trip_id = m.trip_id; end if;
  perform bozel.notify(m.trip_id, true);
  return jsonb_build_object('restored', n, 'removed', gone);
end $$;

create or replace function public.bozel_push_sub(p_token text, p_endpoint text, p_p256dh text, p_auth text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members;
begin
  m := bozel.auth(p_token);
  if m.role = 'friend' then raise exception 'BOZEL_DENIED'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(coalesce(p_p256dh, '')) > 200 or length(coalesce(p_auth, '')) > 100 then
    raise exception 'BOZEL_BAD';
  end if;
  insert into bozel.push_subs (endpoint, member_id, p256dh, auth) values (p_endpoint, m.id, p_p256dh, p_auth)
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.bozel_push_unsub(p_token text, p_endpoint text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m bozel.members;
begin
  m := bozel.auth(p_token);
  delete from bozel.push_subs where endpoint = p_endpoint and member_id = m.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- privileges ----------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname as ns
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'public' and p.proname like 'bozel\_%') or n.nspname = 'bozel'
  loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('revoke all on function %s from anon, authenticated', f.sig);
    if f.ns = 'public' then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    end if;
  end loop;
end $$;
