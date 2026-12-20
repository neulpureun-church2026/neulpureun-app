-- 서버 잠금 4단계-a: 재정 수정 기록(finHist)을 '추가만 되는 표'로 (2026-12-21)
-- 순서: ① 이 파일을 SQL Editor에서 실행(여러 번 실행해도 돼요) ② 앱 새 버전 배포 ③ 최용·목사님·여영호 폰에서 「수정 기록」 탭이 그대로 보이는지 확인
--       ④ 맨 아래 「나중에」 줄은 모든 재정 권한 기기가 새 버전이 된 걸 확인한 뒤에만.
-- 선행: lock1.sql(is_money, device_auth, fin_state)이 이미 실행돼 있어야 해요.

create table if not exists fin_hist(
  id    bigint generated always as identity primary key,   -- 순서
  cid   text not null unique,                              -- 앱이 만든 기록 번호(다시 보내도 한 번만 들어가요)
  at    timestamptz not null default now(),                -- 서버가 적은 시각(고칠 수 없음)
  uid   uuid default auth.uid(),                           -- 쓴 기기
  t     text, who text, u text, what text, before text, after text   -- 앱 화면에 보이는 내용 그대로
);

alter table fin_hist enable row level security;
drop policy if exists fh_sel on fin_hist;
drop policy if exists fh_ins on fin_hist;
create policy fh_sel on fin_hist for select to authenticated using (is_money());
create policy fh_ins on fin_hist for insert to authenticated with check (is_money() and uid = auth.uid());
-- 고치기·지우기 규칙은 아예 만들지 않아요.
revoke all on fin_hist from public, anon, authenticated;
grant select, insert on fin_hist to authenticated;

-- 한 번 더 막기: 규칙을 건너뛰는 서버 열쇠나 SQL Editor에서도 고치기·지우기·비우기는 실패해요.
-- (정말 필요하면 아래 트리거를 먼저 지워야 하고, 그 자체가 흔적이 돼요)
create or replace function fh_noedit() returns trigger language plpgsql as $$
begin
  raise exception '재정 수정 기록은 고치거나 지울 수 없어요';
end $$;
drop trigger if exists fh_no_ud on fin_hist;
drop trigger if exists fh_no_tr on fin_hist;
create trigger fh_no_ud before update or delete on fin_hist for each row execute function fh_noedit();
create trigger fh_no_tr before truncate on fin_hist for each statement execute function fh_noedit();

-- 옛 기록 옮기기: fin_state 안의 finHist를 순서대로 복사해요(이미 옮긴 것은 건너뛰어요, 다시 실행해도 돼요).
-- 옮긴 옛 기록의 서버 시각(at)은 옮긴 때예요. 원래 시각은 t 칸에 그대로 있어요.
insert into fin_hist (cid, uid, t, who, u, what, before, after)
select coalesce(o.e->>'c', 'old-' || o.ord), null,
       o.e->>'t', o.e->>'who', o.e->>'u', o.e->>'what', o.e->>'before', o.e->>'after'
from fin_state f, jsonb_array_elements(f.data->'finHist') with ordinality as o(e, ord)
where f.id = 'main' and jsonb_typeof(f.data->'finHist') = 'array'
on conflict (cid) do nothing;

-- 옮겨졌는지 확인(두 숫자가 같거나 표가 더 많아야 해요)
--   select (select count(*) from fin_hist) as 표, (select jsonb_array_length(data->'finHist') from fin_state where id='main') as 옛칸;

-- 나중에(모든 재정 권한 기기가 새 버전이고 「수정 기록」이 정상인 걸 본 뒤에만): fin_state 안 옛 칸 지우기
--   update fin_state set data = data - 'finHist' where id = 'main';
-- (옛 백업 app_backup에는 옛 기록이 남아 있어요 — 백업 잠금은 이미 완료)
