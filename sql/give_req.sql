-- 기부금영수증 신청 받기 (2026-12-31, 집사님 요청)
-- 성도: 본인 신청 + 미성년 가족 이름만. 금액·주민등록번호·연락처는 받지 않아요(주민번호처럼 보이는 숫자는 서버가 거절).
-- 목록은 최용·여영호 두 분의 "확인된 기기"에서만 보여요. 표는 앱이 직접 못 읽고 아래 함수로만 써요.
-- lock2.sql·lock3.sql 이 먼저 실행돼 있어야 해요. 여러 번 실행해도 돼요.

create table if not exists give_req (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  uid uuid not null, acct text, name text not null, sure boolean not null default false,
  year int not null, kids jsonb not null default '[]'::jsonb, how text not null, note text,
  done boolean not null default false, done_by text, done_at timestamptz
);
create index if not exists give_req_uid on give_req(uid);
alter table give_req enable row level security;
revoke all on give_req from anon, authenticated;

-- 받는 분: 최용(u2) 기기, 그리고 중요 계정(acct_staff)으로 등록된 여영호 기기
create or replace function gr_ok() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from device_auth d where d.uid = auth.uid() and d.active and d.vacct is not null
    and (d.vacct = 'u2' or (d.vname like '여영호%' and d.vacct in (select acct from acct_staff))))
$$;
revoke all on function gr_ok() from public;
grant execute on function gr_ok() to authenticated;

-- 내 신청 보기(+ 받는 분이면 남은 건수)
create or replace function give_req_mine() returns json language plpgsql stable security definer set search_path = public as $$
declare ac text := my_acct(); c boolean := gr_ok();
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  return json_build_object('ok', true, 'can', c,
    'n', case when c then (select count(*) from give_req where not done) else 0 end,
    'rows', coalesce((select json_agg(json_build_object('id', id, 'at', created_at, 'year', year, 'name', name, 'kids', kids, 'how', how, 'note', note, 'done', done) order by id desc)
      from give_req where (uid = auth.uid() or (ac is not null and sure and acct = ac)) and created_at > now() - interval '1 year'), '[]'::json));
end $$;
revoke all on function give_req_mine() from public;
grant execute on function give_req_mine() to authenticated;

-- 신청하기. 같은 해 신청이 아직 준비 전이면 새 내용으로 바꿔요.
create or replace function give_req_add(p_year int, p_name text, p_kids jsonb, p_how text, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare old bigint; ac text := my_acct(); vn text; nm text; k jsonb; ks jsonb := '[]'::jsonb; nt text := left(btrim(coalesce(p_note, '')), 500);
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  if ac is not null then select vname into vn from device_auth where uid = auth.uid(); end if;
  nm := left(btrim(coalesce(nullif(btrim(coalesce(vn, '')), ''), p_name, '')), 30);
  if nm = '' then return json_build_object('ok', false, 'why', 'name'); end if;
  if p_year is null or p_year > extract(year from now() at time zone 'Asia/Seoul') or p_year < extract(year from now() at time zone 'Asia/Seoul') - 5 then return json_build_object('ok', false, 'why', 'year'); end if;
  if p_how is null or p_how not in ('종이', '파일') then return json_build_object('ok', false, 'why', 'how'); end if;
  if jsonb_typeof(coalesce(p_kids, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_kids, '[]'::jsonb)) > 10 then return json_build_object('ok', false, 'why', 'kids'); end if;
  for k in select * from jsonb_array_elements(coalesce(p_kids, '[]'::jsonb)) loop
    if btrim(coalesce(k->>'n', '')) = '' then continue; end if;
    ks := ks || jsonb_build_object('n', left(btrim(k->>'n'), 20), 'r', case when k->>'r' in ('자녀', '손주') then k->>'r' else '그 외' end);
  end loop;
  if (nm || ' ' || ks::text || ' ' || nt) ~ '[0-9]{6}[^0-9]{0,3}[0-9]{7}' then return json_build_object('ok', false, 'why', 'jumin'); end if;
  if (select count(*) from give_req where uid = auth.uid() and created_at > now() - interval '1 day') >= 10 then return json_build_object('ok', false, 'why', 'many'); end if;
  select id into old from give_req where not done and year = p_year and (uid = auth.uid() or (ac is not null and sure and acct = ac)) order by id desc limit 1;
  if old is not null then
    update give_req set uid = auth.uid(), acct = ac, name = nm, sure = ac is not null, kids = ks, how = p_how, note = nullif(nt, ''), created_at = now() where id = old;
    return json_build_object('ok', true);
  end if;
  insert into give_req(uid, acct, name, sure, year, kids, how, note) values (auth.uid(), ac, nm, ac is not null, p_year, ks, p_how, nullif(nt, ''));
  return json_build_object('ok', true);
end $$;
revoke all on function give_req_add(int, text, jsonb, text, text) from public;
grant execute on function give_req_add(int, text, jsonb, text, text) to authenticated;

-- 신청 취소(본인, 준비 전만)
create or replace function give_req_cancel(p_id bigint) returns json language plpgsql security definer set search_path = public as $$
declare ac text := my_acct();
begin
  delete from give_req where id = p_id and not done and (uid = auth.uid() or (ac is not null and sure and acct = ac));
  return json_build_object('ok', found);
end $$;
revoke all on function give_req_cancel(bigint) from public;
grant execute on function give_req_cancel(bigint) to authenticated;

-- 신청 목록(받는 두 분만). 1년 지난 신청은 이때 저절로 지워요.
create or replace function give_req_list() returns json language plpgsql security definer set search_path = public as $$
begin
  if not gr_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  delete from give_req where created_at < now() - interval '1 year';
  return json_build_object('ok', true, 'rows', coalesce((select json_agg(row_to_json(a)) from
    (select id, created_at as at, name, sure, year, kids, how, note, done, done_by, done_at from give_req order by id desc limit 500) a), '[]'::json));
end $$;
revoke all on function give_req_list() from public;
grant execute on function give_req_list() to authenticated;

-- 「준비됐어요」 / 되돌리기
create or replace function give_req_set(p_id bigint, p_done boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not gr_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  update give_req set done = p_done, done_by = case when p_done then (select vname from device_auth where uid = auth.uid()) end, done_at = case when p_done then now() end where id = p_id;
  return json_build_object('ok', found);
end $$;
revoke all on function give_req_set(bigint, boolean) from public;
grant execute on function give_req_set(bigint, boolean) to authenticated;

-- 확인: 신청 목록을 볼 수 있는 기기(최용·여영호 두 분이 나와야 해요)
select vname as "신청을 받는 분", left(uid::text, 8) as "기기 번호", to_char(seen_at at time zone 'Asia/Seoul', 'MM/DD HH24:MI') as "마지막 접속"
from device_auth where active and vacct is not null and (vacct = 'u2' or (vname like '여영호%' and vacct in (select acct from acct_staff))) order by seen_at desc;

-- 되돌리기(필요할 때만): drop function give_req_set(bigint, boolean); drop function give_req_list(); drop function give_req_cancel(bigint); drop function give_req_add(int, text, jsonb, text, text); drop function give_req_mine(); drop function gr_ok(); drop table give_req;
