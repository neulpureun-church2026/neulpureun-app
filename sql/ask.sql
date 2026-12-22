-- 홈페이지 문의하기 (2026-12-22, 집사님 요청)
-- home.html 「문의하기」 → api/ask.js 가 서버 열쇠(SUPABASE_SERVICE_KEY)로만 이 표에 넣어요.
-- 읽기·처리는 목사님(u1)·집사님(u0) 기기만, 아래 함수로만 해요. 표 자체는 앱(anon·authenticated)이 직접 못 읽어요.
-- lock2.sql(my_acct·is_admin)이 먼저 실행돼 있어야 해요. 여러 번 실행해도 돼요.

create table if not exists web_ask (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text, name text, contact text,
  body text not null,
  agree boolean not null default false,
  done boolean not null default false, done_by text, done_at timestamptz
);
alter table web_ask enable row level security;
revoke all on web_ask from anon, authenticated;

-- 볼 수 있는 기기: 서버가 확인한 u0·u1 기기(또는 관리자 기기)
create or replace function ask_ok() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(my_acct(), '') in ('u0', 'u1') or coalesce(is_admin(), false)
$$;
revoke all on function ask_ok() from public;
grant execute on function ask_ok() to authenticated;

-- 목록(최근 300개). 1년 지난 문의는 이때 저절로 지워요(홈페이지에 그렇게 안내함).
create or replace function ask_list() returns json language plpgsql security definer set search_path = public as $$
begin
  if not ask_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  delete from web_ask where created_at < now() - interval '1 year';
  return json_build_object('ok', true, 'rows', coalesce((
    select json_agg(row_to_json(a) order by a.created_at desc)
    from (select id, created_at, kind, name, contact, body, done, done_by, done_at from web_ask order by created_at desc limit 300) a
  ), '[]'::json));
end $$;
revoke all on function ask_list() from public;
grant execute on function ask_list() to authenticated;

-- 「답했어요」 표시 / 되돌리기
create or replace function ask_set(p_id bigint, p_done boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not ask_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  update web_ask set done = p_done, done_by = case when p_done then my_acct() end, done_at = case when p_done then now() end where id = p_id;
  return json_build_object('ok', true);
end $$;
revoke all on function ask_set(bigint, boolean) from public;
grant execute on function ask_set(bigint, boolean) to authenticated;

-- 지우기
create or replace function ask_del(p_id bigint) returns json language plpgsql security definer set search_path = public as $$
begin
  if not ask_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
  delete from web_ask where id = p_id;
  return json_build_object('ok', true);
end $$;
revoke all on function ask_del(bigint) from public;
grant execute on function ask_del(bigint) to authenticated;

-- 되돌리기(필요할 때만): drop function ask_del(bigint); drop function ask_set(bigint, boolean); drop function ask_list(); drop function ask_ok(); drop table web_ask;
