-- 부모님 신청에 함께 들어 있는지 보기 (2026-12-31, 집사님 요청)
-- 부모님이 「미성년 가족 추가」로 이름을 넣으셨으면, 그 자녀 폰에는 팝업이 안 뜨고 두 번 신청하지 않게 해요.
-- 서버가 확인한 기기만, 내 이름이 들어 있는 "해"만 알려 줘요(누가 신청했는지·다른 이름은 안 내려줘요).
-- give_req.sql 다음에 실행. 여러 번 실행해도 되고, 저장된 신청은 바뀌지 않아요.

create or replace function give_req_kid() returns json language plpgsql stable security definer set search_path = public as $$
declare nm text;
begin
  if auth.uid() is null or my_acct() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select split_part(btrim(coalesce(vname, '')), ' ', 1) into nm from device_auth where uid = auth.uid();
  if coalesce(nm, '') = '' then return json_build_object('ok', true, 'years', '[]'::json); end if;
  return json_build_object('ok', true, 'years', coalesce((select json_agg(distinct r.year) from give_req r, jsonb_array_elements(r.kids) k
    where r.sure and r.created_at > now() - interval '1 year'
      and regexp_replace(regexp_replace(coalesce(k->>'n', ''), '\(.*$', ''), '\s', '', 'g') = nm), '[]'::json));
end $$;
revoke all on function give_req_kid() from public;
grant execute on function give_req_kid() to authenticated;

-- 확인: "준비 끝"이 나오면 잘 된 거예요
select '준비 끝' as "결과";

-- 되돌리기(필요할 때만): drop function give_req_kid();
