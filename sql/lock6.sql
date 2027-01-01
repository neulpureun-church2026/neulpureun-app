-- 서버 잠금 6단계: PC 비밀번호 로그인(목사님·여영호 집사님, 서버가 확인) + 성도 연락처 분리 (2026-12-31, 2027-01-01 집사님 요청)
-- 먼저 실행돼 있어야 하는 것: lock1 · lock2 · lock3. 여러 번 실행해도 돼요.
-- 실행만 해서는 지금 앱이 안 바뀌어요. 새 앱을 올린 뒤에 켜져요. 예배 시간·새벽 5시는 피하세요.
-- 맨 아래에 되돌리기가 있어요.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ========== 1. 비밀번호로 로그인한 기계 ==========
-- pw_exp: 비어 있으면 「승인된 기계」, 날짜가 있으면 「비밀번호로 로그인한 기계」(그때까지만 믿어요)
alter table device_auth add column if not exists pw_exp timestamptz;

create or replace function da_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and coalesce(current_setting('app.da_ok', true), '') <> '1' and (
       new.money is distinct from old.money or new.admin is distinct from old.admin or new.uid <> old.uid
    or new.vacct is distinct from old.vacct or new.vname is distinct from old.vname
    or new.vlevel is distinct from old.vlevel or new.verified_at is distinct from old.verified_at
    or new.active is distinct from old.active or new.pw_exp is distinct from old.pw_exp) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop policy if exists da_ins on device_auth;
create policy da_ins on device_auth for insert to authenticated
  with check (uid = auth.uid() and money = false and admin = false and vacct is null and vname is null and vlevel is null and verified_at is null and active = true and pw_exp is null);

-- 기한이 지난 비밀번호 로그인은 믿지 않아요
create or replace function my_acct() returns text language sql stable security definer set search_path = public as $$
  select vacct from device_auth where uid = auth.uid() and active and vacct is not null and (pw_exp is null or pw_exp > now())
$$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth where uid = auth.uid() and admin and active and pw_exp is null)
$$;
create or replace function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth where uid = auth.uid() and active and (admin or vlevel = 'staff') and (pw_exp is null or pw_exp > now()))
$$;

-- 비밀번호는 되돌릴 수 없게 바꿔서만 저장해요(원래 글자는 아무도 못 봐요)
create table if not exists acct_pw(
  acct text primary key, name text not null, hash text, set_at timestamptz,
  fails int not null default 0, lock_until timestamptz
);
create table if not exists acct_pw_log(
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), acct text not null, uid uuid, ok boolean not null, ua text
);
alter table acct_pw enable row level security;
alter table acct_pw_log enable row level security;
revoke all on acct_pw, acct_pw_log from anon, authenticated;
grant select on acct_pw_log to service_role;   -- 새 기계 로그인 알림(api/push.js)이 읽어요
alter table acct_pw add column if not exists title text;
create unique index if not exists acct_pw_name on acct_pw(name);
insert into acct_pw(acct, name, title) values ('u1', '이명선', '목사') on conflict (acct) do update set title = excluded.title;
-- 여영호 집사님: 이미 「승인된」 본인 기계에서 계정 번호를 찾아 넣어요(승인된 기계가 없으면 안 들어가요 → 승인 뒤 이 파일을 다시 실행)
insert into acct_pw(acct, name, title)
  select d.vacct, '여영호', '집사' from device_auth d
  where d.active and d.vlevel = 'staff' and d.vname like '여영호%' and d.vacct in (select acct from acct_staff)
    and not exists (select 1 from acct_pw where name = '여영호')
  order by d.seen_at desc limit 1
  on conflict (acct) do nothing;

create or replace function pw_mix(p text) returns text language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(convert_to(coalesce(p, ''), 'UTF8'), 'sha256'), 'hex')
$$;
revoke all on function pw_mix(text) from public;

-- 상태 보기: 비밀번호가 만들어져 있는지, 내가 누구로 믿어지는지, 로그인된 기계 목록(본인만)
create or replace function staff_pw_state() returns json language plpgsql stable security definer set search_path = public as $$
declare d device_auth%rowtype; mine text := my_acct(); w acct_pw%rowtype;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select * into d from device_auth where uid = auth.uid();
  if mine is not null then select * into w from acct_pw where acct = mine; end if;
  return json_build_object('ok', true,
    'names', coalesce((select json_agg(json_build_object('n', name, 'has', hash is not null)) from acct_pw), '[]'::json),
    'me', case when w.acct is not null then mine end, 'my', w.name,
    'pw', d.pw_exp is not null and d.pw_exp > now(), 'exp', d.pw_exp,
    'can_set', w.acct is not null and d.vlevel = 'staff' and d.pw_exp is null,
    'set_at', w.set_at,
    'devs', case when w.acct is not null then coalesce((select json_agg(json_build_object('n', left(x.uid::text, 8), 'me', x.uid = auth.uid(), 'exp', x.pw_exp, 'at', l.at, 'ua', l.ua) order by l.at desc)
      from device_auth x left join lateral (select at, ua from acct_pw_log g where g.uid = x.uid and g.acct = mine and g.ok order by id desc limit 1) l on true
      where x.vacct = mine and x.pw_exp > now()), '[]'::json) end);
end $$;

-- 비밀번호 만들기·바꾸기: 이미 「승인된」 본인 기계(본인 폰)에서만. 바꾸면 비밀번호로 들어온 기계는 모두 로그아웃돼요.
create or replace function staff_pw_set(p_pw text) returns json language plpgsql security definer set search_path = public, extensions as $$
declare a text; p text := coalesce(p_pw, ''); ph text;
begin
  select d.vacct into a from device_auth d join acct_pw w on w.acct = d.vacct
    where d.uid = auth.uid() and d.active and d.vlevel = 'staff' and d.pw_exp is null;
  if a is null then return json_build_object('ok', false, 'why', 'noperm'); end if;
  if length(p) < 12 or length(p) > 200 then return json_build_object('ok', false, 'why', 'short'); end if;
  if p ~ '^[0-9]+$' or (select count(distinct c) from regexp_split_to_table(lower(p), '') c) < 6 then return json_build_object('ok', false, 'why', 'easy'); end if;
  -- 늘푸른 / 이명선 / 여영호 (한글은 앱이 영어 자판 글자로 바꿔서 보내요) / 안내할 때 쓴 보기
  if lower(p) ~ '(smfvnfms|dlaudtjs|dududgh|neulpureun|forevergreen|password|qwerty|12345|dntksrlckrkawk)' then return json_build_object('ok', false, 'why', 'easy'); end if;
  select regexp_replace(coalesce(v.phone, ''), '\D', '', 'g') into ph from app_state s, jsonb_array_elements(coalesce(s.data->'members', '[]'::jsonb)) m
    join member_priv v on v.mid = m->>'id' where s.id = 'main' and m->>'name' = (select name from acct_pw where acct = a) limit 1;
  if length(coalesce(ph, '')) >= 8 and position(right(ph, 8) in regexp_replace(p, '\D', '', 'g')) > 0 then return json_build_object('ok', false, 'why', 'easy'); end if;
  update acct_pw set hash = extensions.crypt(pw_mix(p), extensions.gen_salt('bf', 11)), set_at = now(), fails = 0, lock_until = null where acct = a;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = null, vname = null, vlevel = null, verified_at = null, pw_exp = null where vacct = a and pw_exp is not null;
  return json_build_object('ok', true);
end $$;

-- 로그인: 이름+비밀번호가 맞으면 이 기계를 믿어요. p_long = 본인만 쓰는 기계(30일), 아니면 12시간.
-- 5번 틀리면 10분 잠겨요. 비밀번호 로그인에는 재정 권한과 기기 승인 권한을 주지 않아요.
create or replace function staff_pw_login(p_name text, p_pw text, p_long boolean default false, p_ua text default null) returns json language plpgsql security definer set search_path = public, extensions as $$
declare w acct_pw%rowtype; d device_auth%rowtype; e timestamptz; good boolean;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select * into w from acct_pw where name = btrim(coalesce(p_name, '')) for update;
  if not found or w.hash is null then return json_build_object('ok', false, 'why', 'nopw'); end if;
  if w.lock_until > now() then return json_build_object('ok', false, 'why', 'lock', 'min', ceil(extract(epoch from w.lock_until - now()) / 60)); end if;
  select * into d from device_auth where uid = auth.uid();
  if not found then return json_build_object('ok', false, 'why', 'nodevice'); end if;
  if (d.money or d.admin or (d.vlevel = 'staff' and d.pw_exp is null)) and d.vacct is distinct from w.acct then
    return json_build_object('ok', false, 'why', 'other');   -- 다른 중요한 분의 기계는 덮어쓰지 않아요
  end if;
  good := extensions.crypt(pw_mix(p_pw), w.hash) = w.hash;
  insert into acct_pw_log(acct, uid, ok, ua) values (w.acct, auth.uid(), good, left(p_ua, 60));
  if not good then
    update acct_pw set fails = case when fails >= 4 then 0 else fails + 1 end, lock_until = case when fails >= 4 then now() + interval '10 minutes' end where acct = w.acct;
    return json_build_object('ok', false, 'why', case when w.fails >= 4 then 'lock' else 'bad' end, 'left', 4 - w.fails, 'min', 10);
  end if;
  update acct_pw set fails = 0, lock_until = null where acct = w.acct;
  delete from acct_pw_log where at < now() - interval '1 year';
  if d.vacct = w.acct and d.vlevel = 'staff' and d.pw_exp is null and d.active then return json_build_object('ok', true, 'acct', w.acct, 'approved', true); end if;
  e := now() + case when p_long then interval '30 days' else interval '12 hours' end;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = w.acct, vname = w.name || coalesce(' ' || w.title, ''), vlevel = 'staff', verified_at = now(), active = true, pw_exp = e where uid = auth.uid();
  return json_build_object('ok', true, 'acct', w.acct, 'exp', e);
end $$;

-- 로그아웃: 이 기계만 / p_all = 비밀번호로 들어온 모든 기계
create or replace function staff_pw_logout(p_all boolean default false) returns json language plpgsql security definer set search_path = public as $$
declare a text := my_acct(); n int;
begin
  if p_all and (a is null or not exists (select 1 from acct_pw where acct = a)) then return json_build_object('ok', false, 'why', 'noperm'); end if;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = null, vname = null, vlevel = null, verified_at = null, pw_exp = null
    where pw_exp is not null and (uid = auth.uid() or (p_all and vacct = a));
  get diagnostics n = row_count;
  return json_build_object('ok', true, 'n', n);
end $$;

-- 관리자가 승인하면 「승인된 기계」가 돼요(비밀번호 기한 없앰)
create or replace function approve_claim(p_uid uuid, p_acct text, p_name text, p_level text default 'member') returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return json_build_object('ok', false, 'why', 'noadmin'); end if;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = p_acct, vname = p_name, vlevel = p_level, verified_at = now(), active = true, pw_exp = null where uid = p_uid;
  update acct_req set status = '승인', decided_by = auth.uid(), decided_at = now() where uid = p_uid;
  return json_build_object('ok', true);
end $$;

-- 영수증 신청 목록을 보는 분(최용·여영호): 기한이 지난 비밀번호 로그인은 안 돼요 (give_req.sql과 같음 + 기한 확인)
create or replace function gr_ok() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth d where d.uid = auth.uid() and d.vacct = my_acct()
    and (d.vacct = 'u2' or (d.vname like '여영호%' and d.vacct in (select acct from acct_staff))))
$$;
revoke all on function gr_ok() from public, anon;
grant execute on function gr_ok() to authenticated;

-- ========== 2. 성도 연락처는 따로(여기에만) ==========
create table if not exists member_priv(
  mid text primary key, phone text, memo text,
  req_phone text, req_at timestamptz,          -- 본인이 앱에서 보낸 「번호 바꿔 주세요」
  updated_at timestamptz not null default now(), by_uid uuid
);
create table if not exists contact_acct(acct text primary key, note text);   -- 연락처를 볼 수 있는 분
create table if not exists priv_try(mid text primary key, n int not null default 0, at timestamptz not null default now());
alter table member_priv enable row level security;
alter table contact_acct enable row level security;
alter table priv_try enable row level security;
revoke all on member_priv, contact_acct, priv_try from anon, authenticated;
insert into contact_acct(acct, note) values ('u1', '담임목사') on conflict (acct) do nothing;

create or replace function contact_ok() returns boolean language sql stable security definer set search_path = public as $$
  select is_staff() and exists (select 1 from contact_acct where acct = my_acct())
$$;
create or replace function priv_jumin(t text) returns boolean language sql immutable as $$ select coalesce(t, '') ~ '[0-9]{6}[^0-9]{0,3}[1-8][0-9]{6}' $$;
create or replace function priv_phone(t text) returns text language sql immutable as $$ select nullif(left(btrim(regexp_replace(coalesce(t, ''), '[^0-9+\- ]', '', 'g')), 20), '') $$;
-- 이 기계가 이어진 성도의 명단 번호
create or replace function my_mid() returns text language sql stable security definer set search_path = public as $$
  select a->>'mid' from app_state s, jsonb_array_elements(coalesce(s.data->'accounts', '[]'::jsonb)) a where s.id = 'main' and a->>'id' = my_acct() limit 1
$$;

-- 앱이 켜질 때: 연락처가 분리됐는지, 내가 볼 수 있는지, 내 번호가 있는지(번호 자체는 안 보내요)
create or replace function contact_state() returns json language plpgsql stable security definer set search_path = public as $$
declare v member_priv%rowtype; m text := my_mid();
begin
  if m is not null then select * into v from member_priv where mid = m; end if;
  return json_build_object('ok', true, 'can', contact_ok(), 'sure', my_acct() is not null, 'mid', m, 'has', v.phone is not null, 'req', v.req_phone is not null);
end $$;

create or replace function contact_list() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not contact_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  return json_build_object('ok', true, 'rows', coalesce((select json_agg(json_build_object('mid', mid, 'phone', phone, 'memo', memo, 'req', req_phone, 'req_at', req_at)) from member_priv), '[]'::json));
end $$;

-- 넣기·고치기(목사님 기계만). p_rows = [{"mid":"..","phone":"..","memo":"..","req":".."}], 보낸 칸만 바꿔요
create or replace function contact_set(p_rows jsonb) returns json language plpgsql security definer set search_path = public as $$
declare x jsonb; n int := 0;
begin
  if not contact_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 3000 then return json_build_object('ok', false, 'why', 'bad'); end if;
  if exists (select 1 from jsonb_array_elements(p_rows) q where priv_jumin(q->>'memo') or priv_jumin(q->>'phone')) then return json_build_object('ok', false, 'why', 'jumin'); end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    if coalesce(x->>'mid', '') = '' then continue; end if;
    insert into member_priv(mid, phone, memo, req_phone, req_at, by_uid)
      values (left(x->>'mid', 40), priv_phone(x->>'phone'), nullif(left(btrim(coalesce(x->>'memo', '')), 500), ''), priv_phone(x->>'req'), case when x ? 'req' then now() end, auth.uid())
      on conflict (mid) do update set
        phone = case when x ? 'phone' then excluded.phone else member_priv.phone end,
        memo = case when x ? 'memo' then excluded.memo else member_priv.memo end,
        req_phone = case when x ? 'req' then excluded.req_phone else member_priv.req_phone end,
        req_at = case when x ? 'req' then now() else member_priv.req_at end,
        updated_at = now(), by_uid = auth.uid();
    n := n + 1;
  end loop;
  return json_build_object('ok', true, 'n', n);
end $$;

-- 새가족 등록 때 다른 분이 적은 연락처: 넣기만 되고(이미 있으면 안 바꿈) 다시 볼 수는 없어요
create or replace function contact_new(p_mid text, p_phone text, p_memo text) returns json language plpgsql security definer set search_path = public as $$
begin
  if contact_ok() then return contact_set(jsonb_build_array(jsonb_build_object('mid', p_mid, 'phone', p_phone, 'memo', p_memo))); end if;
  if my_acct() is null then return json_build_object('ok', false, 'why', 'unsure'); end if;
  if coalesce(p_mid, '') = '' then return json_build_object('ok', false, 'why', 'bad'); end if;
  if priv_jumin(p_memo) or priv_jumin(p_phone) then return json_build_object('ok', false, 'why', 'jumin'); end if;
  if (select count(*) from member_priv where by_uid = auth.uid() and updated_at > now() - interval '1 day') >= 30 then return json_build_object('ok', false, 'why', 'many'); end if;
  insert into member_priv(mid, phone, memo, by_uid) values (left(p_mid, 40), priv_phone(p_phone), nullif(left(btrim(coalesce(p_memo, '')), 500), ''), auth.uid()) on conflict (mid) do nothing;
  if not found then return json_build_object('ok', false, 'why', 'exists'); end if;
  return json_build_object('ok', true);
end $$;

-- 본인이 「내 번호 바꿔 주세요」 보내기 → 목사님이 확인해야 바뀌어요
create or replace function contact_req(p_phone text) returns json language plpgsql security definer set search_path = public as $$
declare m text := my_mid(); p text := priv_phone(p_phone);
begin
  if my_acct() is null or m is null then return json_build_object('ok', false, 'why', 'unsure'); end if;
  if p is not null and length(regexp_replace(p, '\D', '', 'g')) not between 8 and 12 then return json_build_object('ok', false, 'why', 'bad'); end if;
  insert into member_priv(mid, req_phone, req_at, by_uid) values (m, p, now(), auth.uid())
    on conflict (mid) do update set req_phone = excluded.req_phone, req_at = now();
  return json_build_object('ok', true);
end $$;
create or replace function contact_ans(p_mid text, p_yes boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not contact_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  update member_priv set phone = case when p_yes then req_phone else phone end, req_phone = null, req_at = null, updated_at = now(), by_uid = auth.uid() where mid = p_mid and req_phone is not null;
  return json_build_object('ok', true);
end $$;

-- 입장할 때 휴대폰 뒤 4자리가 맞는지만 알려 줘요(번호는 안 보내요). 한 분에 한 시간 5번 틀리면 잠겨요.
create or replace function contact_match(p_mid text, p_last4 text) returns json language plpgsql security definer set search_path = public as $$
declare ph text; t priv_try%rowtype;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select regexp_replace(coalesce(phone, ''), '\D', '', 'g') into ph from member_priv where mid = p_mid;
  if length(coalesce(ph, '')) < 4 then return json_build_object('ok', true, 'r', 'none'); end if;
  select * into t from priv_try where mid = p_mid for update;
  if t.mid is not null and t.at < now() - interval '1 hour' then delete from priv_try where mid = p_mid; t := null; end if;
  if coalesce(t.n, 0) >= 5 then return json_build_object('ok', true, 'r', 'wait'); end if;
  if right(ph, 4) = coalesce(p_last4, '') then return json_build_object('ok', true, 'r', 'ok'); end if;
  insert into priv_try(mid, n) values (p_mid, 1) on conflict (mid) do update set n = priv_try.n + 1;
  return json_build_object('ok', true, 'r', 'bad');
end $$;

-- 이미 쓰는 성도 이어 붙이기(lock3.sql과 같음 + 기한 지난 비밀번호 로그인 정리 + 뒷번호는 새 표에서 확인)
create or replace function claim_existing(p_acct text, p_last4 text default null) returns json language plpgsql security definer set search_path = public as $$
declare acc jsonb; nm text; need text; r text;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  if p_acct is null or p_acct = '' or p_acct in ('u7') then return json_build_object('ok', false, 'why', 'noacct'); end if;
  if exists (select 1 from device_auth where uid = auth.uid() and pw_exp < now()) then
    perform set_config('app.da_ok', '1', true);
    update device_auth set vacct = null, vname = null, vlevel = null, verified_at = null, pw_exp = null where uid = auth.uid();
  end if;
  if exists (select 1 from device_auth where uid = auth.uid() and vlevel = 'staff') then return json_build_object('ok', false, 'why', 'staffdevice'); end if;
  if exists (select 1 from acct_staff where acct = p_acct) then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  if exists (select 1 from device_auth where vacct = p_acct and vlevel = 'staff') then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  select a into acc from app_state s, jsonb_array_elements(coalesce(s.data->'accounts', '[]'::jsonb)) a
    where s.id = 'main' and a->>'id' = p_acct limit 1;
  if acc is null then return json_build_object('ok', false, 'why', 'unknown'); end if;
  nm := coalesce(acc->>'base', acc->>'name');
  if coalesce(acc->>'role', 'member') not in ('member') then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  if exists (select 1 from device_auth where vacct = p_acct and not active) then return json_build_object('ok', false, 'why', 'inactive'); end if;
  select v into need from lock_cfg where k = 'claim_need_last4';
  if need = '1' and acc->>'mid' is not null then
    r := contact_match(acc->>'mid', p_last4)->>'r';
    if r in ('bad', 'wait') then return json_build_object('ok', false, 'why', 'last4'); end if;
  end if;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = p_acct, vname = nm, vlevel = 'member', verified_at = now(), active = true, pw_exp = null where uid = auth.uid();
  if not found then return json_build_object('ok', false, 'why', 'nodevice'); end if;
  return json_build_object('ok', true, 'acct', p_acct);
end $$;

-- ========== 3. 부를 수 있는 함수: 앱에 로그인한 기계만 ==========
do $$ declare f text; begin
  foreach f in array array['staff_pw_state()', 'staff_pw_set(text)', 'staff_pw_login(text,text,boolean,text)', 'staff_pw_logout(boolean)',
    'approve_claim(uuid,text,text,text)', 'claim_existing(text,text)', 'my_acct()', 'is_admin()', 'is_staff()',
    'contact_ok()', 'contact_state()', 'contact_list()', 'contact_set(jsonb)', 'contact_new(text,text,text)', 'contact_req(text)', 'contact_ans(text,boolean)', 'contact_match(text,text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
  execute 'revoke all on function my_mid() from public, anon, authenticated';
end $$;
notify pgrst, 'reload schema';

-- 확인: 두 분 이름이 나오고, 「승인된_기계」가 1 이상이면 준비 끝
select w.name as 이름, w.hash is not null as 비밀번호_있음,
  (select string_agg(left(d.uid::text, 8) || ' (' || to_char(d.seen_at at time zone 'Asia/Seoul', 'MM/DD HH24:MI') || ')', ', ' order by d.seen_at desc) from device_auth d where d.vacct = w.acct and d.active and d.vlevel = 'staff' and d.pw_exp is null) as 승인된_기계
from acct_pw w order by w.acct;

-- [되돌리기] 문제가 생기면 아래 한 줄만 실행해요: 앱이 연락처 분리와 PC 비밀번호 로그인을 끄고 예전처럼 돌아가요(옮겨진 연락처는 표에 그대로 남아요)
--   drop function if exists contact_state(); drop function if exists staff_pw_state(); notify pgrst, 'reload schema';
-- 다시 켜려면 이 파일을 한 번 더 실행하면 돼요.
