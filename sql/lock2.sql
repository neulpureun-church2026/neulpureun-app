-- 서버 잠금 2단계 초안 (2026-12-19 밤, 아직 실행·배포하지 않았어요 / 일요일 예배 뒤 같이 확인하고 실행)
-- 목표: "이 기기가 이 성도 본인이다"를 기기가 스스로 말하게 두지 않고, 서버가 확인한 것만 믿는다.
-- 순서: ① 이 파일 실행(기존 앱은 그대로 돌아가요, 새 칸·표만 늘어요) → ② 앱 새 버전 배포 → ③ 확인 뒤 3단계(채팅·1:1·연락처 잠금)
-- 여러 번 실행해도 돼요.

-- 1) device_auth에 서버가 확인한 칸 추가
--    acct = 기기가 스스로 말한 계정(믿지 않음) / vacct = 서버가 확인한 계정(이 칸만 믿음)
alter table device_auth add column if not exists vacct text;          -- 확인된 계정 id (S.accounts의 id)
alter table device_auth add column if not exists vname text;          -- 확인된 이름
alter table device_auth add column if not exists vlevel text;         -- 'member'(일반) | 'staff'(목사님·안수집사님 등 중요 계정)
alter table device_auth add column if not exists verified_at timestamptz;
alter table device_auth add column if not exists active boolean not null default true;  -- false = 쉬는 분(로그인만 막힘, 기록은 그대로)

-- 앱(로그인한 기기)에서는 확인 칸을 못 바꿔요. 아래 함수와 SQL Editor에서만 바뀌어요.
create or replace function da_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and coalesce(current_setting('app.da_ok', true), '') <> '1' and (
       new.money is distinct from old.money or new.admin is distinct from old.admin or new.uid <> old.uid
    or new.vacct is distinct from old.vacct or new.vname is distinct from old.vname
    or new.vlevel is distinct from old.vlevel or new.verified_at is distinct from old.verified_at
    or new.active is distinct from old.active) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;

-- 1-1) 기기가 처음 등록할 때 확인 칸을 스스로 채우지 못하게 (등록 규칙 강화)
drop policy if exists da_ins on device_auth;
create policy da_ins on device_auth for insert to authenticated
  with check (uid = auth.uid() and money = false and admin = false and vacct is null and vname is null and vlevel is null and verified_at is null and active = true);

-- 2) 서버가 아는 초대 코드 (앱의 S.invites와 별개, 서버만 읽고 씀)
create table if not exists acct_invite(
  code text primary key,
  acct text not null,            -- 들어올 성도의 계정 id
  name text not null,
  vlevel text not null default 'member',
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid,
  used_at timestamptz,
  created_by uuid
);
alter table acct_invite enable row level security;      -- 정책 없음 = 앱에서 직접 못 읽고 못 씀
revoke all on acct_invite from anon, authenticated;

-- 3) 승인 대기 표: 기기가 "저는 ○○예요" 하고 신청하면 여기에 쌓여요
create table if not exists acct_req(
  uid uuid primary key,
  name text not null,
  last4 text,
  status text not null default '대기',    -- 대기 | 승인 | 반려
  created_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
alter table acct_req enable row level security;
revoke all on acct_req from anon, authenticated;

-- 4) 관리자 확인 함수 (device_auth.admin = true 인 기기, SQL Editor에서만 켜요)
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth where uid = auth.uid() and admin and active)
$$;
revoke all on function is_admin() from public;
grant execute on function is_admin() to authenticated;

-- 5) 확인된 성도인지 (3단계 읽기 규칙에서 씀)
create or replace function my_acct() returns text language sql stable security definer set search_path = public as $$
  select vacct from device_auth where uid = auth.uid() and active and vacct is not null
$$;
revoke all on function my_acct() from public;
grant execute on function my_acct() to authenticated;

-- 6) 초대 코드로 입장: 코드가 맞고 안 쓰였고 기한 안이면 이 기기를 그 성도로 묶어요
create or replace function claim_by_invite(p_code text) returns json language plpgsql security definer set search_path = public as $$
declare r acct_invite%rowtype;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select * into r from acct_invite where code = p_code for update;
  if not found then return json_build_object('ok', false, 'why', 'nocode'); end if;
  if r.used_by is not null then return json_build_object('ok', false, 'why', 'used'); end if;
  if r.expires_at < now() then return json_build_object('ok', false, 'why', 'expired'); end if;
  -- 중요 계정(staff)은 초대 코드만으로 확인되지 않아요: 관리자 승인 필요
  if r.vlevel = 'staff' then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  update acct_invite set used_by = auth.uid(), used_at = now() where code = p_code;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = r.acct, vname = r.name, vlevel = r.vlevel, verified_at = now()
    where uid = auth.uid();
  return json_build_object('ok', true, 'acct', r.acct);
end $$;
revoke all on function claim_by_invite(text) from public;
grant execute on function claim_by_invite(text) to authenticated;

-- 7) 승인 신청 (기기 → 대기 표)
create or replace function request_claim(p_name text, p_last4 text) returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  insert into acct_req(uid, name, last4) values (auth.uid(), left(p_name, 40), left(p_last4, 4))
    on conflict (uid) do update set name = excluded.name, last4 = excluded.last4, status = '대기', created_at = now();
  return json_build_object('ok', true);
end $$;
revoke all on function request_claim(text, text) from public;
grant execute on function request_claim(text, text) to authenticated;

-- 8) 관리자가 승인: 그 기기를 그 계정으로 묶어요 (관리자 기기만)
create or replace function approve_claim(p_uid uuid, p_acct text, p_name text, p_level text default 'member') returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return json_build_object('ok', false, 'why', 'noadmin'); end if;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = p_acct, vname = p_name, vlevel = p_level, verified_at = now(), active = true where uid = p_uid;
  update acct_req set status = '승인', decided_by = auth.uid(), decided_at = now() where uid = p_uid;
  return json_build_object('ok', true);
end $$;
revoke all on function approve_claim(uuid, text, text, text) from public;
grant execute on function approve_claim(uuid, text, text, text) to authenticated;

-- 9) 쉬는 분 표시(비활성) / 풀기: 삭제 대신 로그인만 막아요 (관리자 기기만)
create or replace function set_active(p_acct text, p_on boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return json_build_object('ok', false, 'why', 'noadmin'); end if;
  perform set_config('app.da_ok', '1', true);
  update device_auth set active = p_on where vacct = p_acct;
  return json_build_object('ok', true);
end $$;
revoke all on function set_active(text, boolean) from public;
grant execute on function set_active(text, boolean) to authenticated;

-- [아직 안 만든 것 — 내일 같이 정해요]
--  · 이미 쓰는 일반 성도: 새 버전 첫 실행 때 "명단 이름이 맞으면 자동 연결"(claim_existing). 이름만으로는 남 행세가 가능해서 뒷번호 확인을 넣을지 정해요.
--  · 목사님·안수집사님·재정·관리자: 승인(approve_claim) 또는 PC 비밀번호 확인 뒤 vlevel='staff'.
--  · 3단계 읽기 규칙: chat_msg·chat_read·chat_sched(방 사람만), dm:(두 사람만), 연락처·S.quest·전파왕(관리자만).
--  · 앱 화면: 승인 대기 목록, 쉬는 분 버튼(명단), 나의 방 「내 기기 목록·끊기」.
