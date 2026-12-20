-- 서버 잠금 3단계 초안 (2026-12-20 밤, 아직 실행·배포하지 않았어요)
-- 목표: 채팅·1:1 대화·예약메시지를 "방 사람만" 읽고 쓰게 잠그고, 계정 이어 붙이기(claim_existing)를 만든다.
-- 앞에 필요한 것: lock1.sql, lock2.sql, chat.sql 이 이미 실행돼 있어야 해요. 여러 번 실행해도 돼요.
--
-- 이 파일(lock3.sql)은 "준비"만 해요: 새 표·함수만 늘고 지금 채팅은 그대로 열려 있어요. 안전해요.
-- 채팅을 실제로 잠그는 것은 lock3b.sql 이에요(아래 순서를 지킨 뒤에).
-- ⚠️ lock3b.sql 실행 전 꼭 확인 (순서가 틀리면 채팅이 멈춰요)
--   ① Vercel 환경변수 SUPABASE_SERVICE_KEY 를 집사님이 넣고 재배포 (api/push.js 는 이미 이 열쇠를 먼저 써요)
--   ② 앱 새 버전 배포 (새 버전이 계정 확인 claim_existing / 방 구성원 올리기 set_room_members 를 불러요)
--   ③ 집사님·목사님·안수집사님 기기가 한 번 열려서 확인(vacct)이 채워진 것을 아래 4번 SQL로 확인
--   ④ 그 다음에 lock3b.sql 실행.
-- 예배 시간에는 실행하지 마세요.

-- 1) 설정 칸 (SQL Editor에서만 바꿔요)
create table if not exists lock_cfg(k text primary key, v text not null);
alter table lock_cfg enable row level security;
revoke all on lock_cfg from anon, authenticated;
insert into lock_cfg(k, v) values ('claim_need_last4', '0') on conflict (k) do nothing;
--   '0' = 이미 쓰는 성도는 계정이 명단에 있으면 바로 이어 붙임 / '1' = 휴대폰 뒷 4자리가 맞아야 이어 붙임(번호가 있는 분만)

-- 2) 중요 계정(staff) 표: 이 계정은 스스로 이어 붙일 수 없고 관리자 승인(approve_claim)만 돼요
create table if not exists acct_staff(acct text primary key, note text);
alter table acct_staff enable row level security;
revoke all on acct_staff from anon, authenticated;
insert into acct_staff(acct, note) values
  ('u0','운영 관리자'),('u1','담임목사'),('u2','안수집사'),('u3','안수집사'),('u4','안수집사'),('u5','안수집사'),('u8','방송실')
on conflict (acct) do nothing;
--   앱에서 새로 재정·권한자가 생기면 SQL Editor에서: insert into acct_staff(acct,note) values ('계정id','이름');

-- 3) 방 구성원 표: 방마다 누가 들어 있는지 (앱의 소통방 구성을 서버가 믿을 수 있게 따로 둬요)
create table if not exists room_member(
  room text not null,
  acct text not null,
  lead boolean not null default false,   -- 방 리더 (글 지우기·공지 고정 가능)
  primary key (room, acct)
);
create index if not exists room_member_acct on room_member(acct);
alter table room_member enable row level security;
revoke all on room_member from anon, authenticated;   -- 앱에서 직접 못 읽고 못 씀. 아래 함수로만.

-- 4) 확인 함수들
create or replace function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth where uid = auth.uid() and active and (admin or vlevel = 'staff'))
$$;
revoke all on function is_staff() from public;
grant execute on function is_staff() to authenticated;

-- 방 들어갈 수 있는지: 전체 방('all')은 확인된 성도 누구나 / 1:1(dm:가:나)은 그 두 사람만 / 나머지는 방 구성원 표
create or replace function can_room(p_room text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare a text := my_acct();
begin
  if a is null then return false; end if;
  if p_room = 'all' then return true; end if;
  if p_room like 'dm:%' then
    return a = split_part(p_room, ':', 2) or a = split_part(p_room, ':', 3);
  end if;
  return exists (select 1 from room_member where room = p_room and acct = a);
end $$;
revoke all on function can_room(text) from public;
grant execute on function can_room(text) to authenticated;

create or replace function is_lead(p_room text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_member where room = p_room and acct = my_acct() and lead)
$$;
revoke all on function is_lead(text) from public;
grant execute on function is_lead(text) to authenticated;

-- 중요 기기(목사님·안수집사님·집사님) 확인해 주기: 앱의 나의 방 「기기 번호」(앞 8자리)를 받아서 SQL Editor에서 한 번씩 실행해요.
--   (SQL Editor에서는 함수 대신 표를 직접 고쳐요. 이 보호 장치는 SQL Editor를 막지 않아요)
--   update device_auth set vacct = 'u1', vname = '이명선 목사', vlevel = 'staff', verified_at = now() where uid::text like '앞8자리%';   -- 목사님
--   update device_auth set vacct = 'u0', vname = '김병규 집사', vlevel = 'staff', admin = true, verified_at = now() where uid::text like '앞8자리%';   -- 집사님(승인 화면용 관리자 기기)
--   안수집사님 u2 최용·u3 최성환·u4 여영신·u5 이금복, 방송실 u8 도 같은 식으로. 번호는 select 로 확인:

-- 확인용 목록 (SQL Editor에서): 기기마다 확인된 계정이 있는지
--   select left(uid::text, 8) as 기기, name as 기기가_말한_이름, vname as 확인된_이름, vlevel, active, seen_at from device_auth order by seen_at desc;

-- 5) 방 구성원 올리기: 목사님·관리자·안수집사님 같은 확인된 중요 기기가 앱에서 불러요 (통째로 바꿔요)
--    p_rows = [{"room":"방id","acct":"계정id","lead":true|false}, ...]
create or replace function set_room_members(p_rows jsonb) returns json language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_staff() then return json_build_object('ok', false, 'why', 'nostaff'); end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then return json_build_object('ok', false, 'why', 'bad'); end if;
  delete from room_member where true;
  insert into room_member(room, acct, lead)
    select left(x->>'room', 80), left(x->>'acct', 40), bool_or(coalesce((x->>'lead')::boolean, false))
    from jsonb_array_elements(p_rows) x
    where coalesce(x->>'room', '') <> '' and coalesce(x->>'acct', '') <> ''
    group by 1, 2;
  get diagnostics n = row_count;
  return json_build_object('ok', true, 'n', n);
end $$;
revoke all on function set_room_members(jsonb) from public;
grant execute on function set_room_members(jsonb) to authenticated;

-- 6) 이미 쓰는 일반 성도 자동 이어 붙이기
--    기기가 "제 계정은 ○○예요"라고 하면: 중요 계정이 아니고 / 앱 명단(app_state)에 그 계정이 있으면 / (설정이 켜졌으면 뒷 4자리가 맞으면) 확인해 줘요.
--    한 사람이 여러 기기로 써도 돼요(일반 성도). 중요 계정(acct_staff)은 'needadmin' → request_claim 으로 관리자 승인.
create or replace function claim_existing(p_acct text, p_last4 text default null) returns json language plpgsql security definer set search_path = public as $$
declare acc jsonb; mem jsonb; nm text; ph text; need text;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  if p_acct is null or p_acct = '' or p_acct in ('u7') then return json_build_object('ok', false, 'why', 'noacct'); end if;
  if exists (select 1 from device_auth where uid = auth.uid() and vlevel = 'staff') then return json_build_object('ok', false, 'why', 'staffdevice'); end if;
  if exists (select 1 from acct_staff where acct = p_acct) then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  if exists (select 1 from device_auth where vacct = p_acct and vlevel = 'staff') then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  select a into acc from app_state s, jsonb_array_elements(coalesce(s.data->'accounts', '[]'::jsonb)) a
    where s.id = 'main' and a->>'id' = p_acct limit 1;
  if acc is null then return json_build_object('ok', false, 'why', 'unknown'); end if;
  nm := coalesce(acc->>'base', acc->>'name');
  if coalesce(acc->>'role', 'member') not in ('member') then return json_build_object('ok', false, 'why', 'needadmin'); end if;
  -- 쉬는 분(비활성)으로 표시된 계정이면 막아요
  if exists (select 1 from device_auth where vacct = p_acct and not active) then return json_build_object('ok', false, 'why', 'inactive'); end if;
  select v into need from lock_cfg where k = 'claim_need_last4';
  if need = '1' and acc->>'mid' is not null then
    select m into mem from app_state s, jsonb_array_elements(coalesce(s.data->'members', '[]'::jsonb)) m
      where s.id = 'main' and m->>'id' = acc->>'mid' limit 1;
    ph := regexp_replace(coalesce(mem->>'phone', ''), '\D', '', 'g');
    if length(ph) >= 4 and right(ph, 4) is distinct from coalesce(p_last4, '') then
      return json_build_object('ok', false, 'why', 'last4');
    end if;
  end if;
  perform set_config('app.da_ok', '1', true);
  update device_auth set vacct = p_acct, vname = nm, vlevel = 'member', verified_at = now(), active = true where uid = auth.uid();
  if not found then return json_build_object('ok', false, 'why', 'nodevice'); end if;
  return json_build_object('ok', true, 'acct', p_acct);
end $$;
revoke all on function claim_existing(text, text) from public;
grant execute on function claim_existing(text, text) to authenticated;

-- 7) 관리자(승인 대기 목록 보기): 앱의 승인 화면이 불러요 (is_staff 기기만)
create or replace function list_claims() returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then return json_build_object('ok', false, 'why', 'nostaff'); end if;
  return json_build_object('ok', true, 'rows', coalesce((select json_agg(json_build_object('uid', uid, 'name', name, 'last4', last4, 'at', created_at) order by created_at)
    from acct_req where status = '대기'), '[]'::json));
end $$;
revoke all on function list_claims() from public;
grant execute on function list_claims() to authenticated;
