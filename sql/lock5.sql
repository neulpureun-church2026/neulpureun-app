-- 서버 잠금 5단계: 관리자 화면(기기 승인·쉬는 분)이 읽는 함수 (2026-12-21)
-- lock2.sql·lock3.sql 이 먼저 실행돼 있어야 해요. 읽기만 하는 함수라 실행해도 지금 앱은 안 바뀌어요. 여러 번 실행해도 돼요.

-- 연결된 기기 목록(관리자 기기만): 어느 계정이 몇 대, 쉬는 분인지. 이름·번호는 계정 확인된 기기만 나와요.
create or replace function admin_devices() returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return json_build_object('ok', false, 'why', 'noadmin'); end if;
  return json_build_object('ok', true, 'rows', coalesce((
    select json_agg(json_build_object('n', left(uid::text, 8), 'acct', vacct, 'name', vname, 'level', vlevel,
                                      'active', active, 'seen', seen_at) order by seen_at desc)
    from (select * from device_auth where vacct is not null order by seen_at desc limit 1000) d
  ), '[]'::json));
end $$;
revoke all on function admin_devices() from public;
grant execute on function admin_devices() to authenticated;

-- 기기 연결 현황 숫자(관리자 기기만): member(일반 성도)·staff(중요)·미연결
create or replace function device_summary() returns json language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return json_build_object('ok', false, 'why', 'noadmin'); end if;
  return json_build_object('ok', true,
    'member', (select count(*) from device_auth where vlevel = 'member' and active),
    'staff', (select count(*) from device_auth where vlevel = 'staff' and active),
    'rest', (select count(*) from device_auth where vlevel = 'member' and not active),
    'none', (select count(*) from device_auth where vlevel is null),
    'people', (select count(distinct vacct) from device_auth where vlevel = 'member' and active));
end $$;
revoke all on function device_summary() from public;
grant execute on function device_summary() to authenticated;
