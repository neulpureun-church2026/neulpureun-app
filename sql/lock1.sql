-- 서버 잠금 1단계 (여러 번 실행해도 돼요)
-- 순서: ① 이 파일 전체를 SQL Editor에서 실행 → ② 앱 새 버전 배포 → ③ 최용 안수집사님 기기에 돈 권한 주기(맨 아래 3번) → ④ 확인 뒤 맨 아래 4번(app_state에서 돈 지우기)

-- 1) 기기 등록 표: 기기(익명 로그인 uid) → 성도 이름·권한
create table if not exists device_auth(
  uid uuid primary key,
  acct text,
  name text,
  money boolean not null default false,
  admin boolean not null default false,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
alter table device_auth enable row level security;
drop policy if exists da_ins on device_auth;
drop policy if exists da_sel on device_auth;
drop policy if exists da_upd on device_auth;
create policy da_ins on device_auth for insert to authenticated with check (uid = auth.uid() and money = false and admin = false);
create policy da_sel on device_auth for select to authenticated using (uid = auth.uid());
create policy da_upd on device_auth for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());

-- 앱(로그인한 기기)에서는 권한 칸(money·admin)을 못 바꿔요. SQL Editor에서만 바꿔요.
create or replace function da_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and (new.money is distinct from old.money or new.admin is distinct from old.admin or new.uid <> old.uid) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop trigger if exists da_guard_t on device_auth;
create trigger da_guard_t before update on device_auth for each row execute function da_guard();

-- 2) 돈 표: 돈 권한 기기만 읽고 써요 (헌금·지출·예산·재정 수정 기록)
create table if not exists fin_state(
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  by text,
  updated_at timestamptz not null default now()
);
create or replace function is_money() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth where uid = auth.uid() and money)
$$;
revoke all on function is_money() from public;
grant execute on function is_money() to authenticated;
alter table fin_state enable row level security;
drop policy if exists fin_all on fin_state;
create policy fin_all on fin_state for all to authenticated using (is_money()) with check (is_money());
do $$ begin
  begin alter publication supabase_realtime add table fin_state; exception when duplicate_object then null; end;
end $$;

-- 지금 app_state 안에 있는 돈 자료를 fin_state로 복사 (이미 있으면 건드리지 않아요)
insert into fin_state (id, data, by)
select 'main',
  jsonb_strip_nulls(jsonb_build_object(
    'offerings', data->'offerings', 'expenses', data->'expenses',
    'budgets', data->'budgets', 'budgetsY', data->'budgetsY', 'finHist', data->'finHist')),
  'migrate'
from app_state where id = 'main'
on conflict (id) do nothing;

-- 3) [배포 뒤, 최용 님 기기를 확인하고 실행] 기기 번호는 최용 님 폰 → 나의 방에 나와요 (앞 8자리)
--   select uid, name, acct, seen_at from device_auth order by seen_at desc;   -- 목록 보기
--   update device_auth set money = true where uid::text like '여기에앞8자리%';  -- 그 한 대에만 돈 권한

-- 4) [돈 권한 기기에서 정상 확인한 뒤 실행] app_state에서 돈 자료 지우기
--   update app_state set data = data - 'offerings' - 'expenses' - 'budgets' - 'budgetsY' - 'finHist' where id = 'main';
--   (옛 백업 app_backup에도 돈이 남아 있어요 → 백업 잠금 단계에서 함께 정리)
