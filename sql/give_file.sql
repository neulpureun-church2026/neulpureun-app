-- 영수증 PDF 주고받기 (2026-12-31, 집사님 요청)
-- 재정 담당 두 분 → 신청한 본인, 신청한 본인 → 재정 담당 두 분. PDF만, 하나에 5MB까지, 30일 뒤 저절로 지워요.
-- 파일은 이 표 안에만 있어요(주소로 열 수 있는 보관함에 올리지 않아요). 앱은 표를 직접 못 읽고 아래 함수로만 써요.
-- 먼저 sql/give_req.sql 이 실행돼 있어야 해요. 여러 번 실행해도 돼요. 원래 있던 신청은 그대로예요.

create table if not exists give_file (
  id bigint generated always as identity primary key,
  req_id bigint not null references give_req(id) on delete cascade,
  dir text not null check (dir in ('out', 'in')),   -- out = 담당자가 신청한 분께 / in = 신청한 분이 담당자께
  name text not null, size int not null, data bytea not null,
  pin text, tries int not null default 0,           -- 받을 분 휴대폰 뒤 4자리(out만), 틀린 횟수
  by_name text, created_at timestamptz not null default now(), got_at timestamptz
);
create index if not exists give_file_req on give_file(req_id);
alter table give_file enable row level security;
revoke all on give_file from anon, authenticated;

-- 신청을 고쳐도 올린 파일이 남게: 준비 전 신청은 지우고 새로 넣지 않고 그 자리에서 고쳐요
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

-- 파일 목록(파일 내용은 안 내려줘요): mine = 내 신청 것, all = 받는 두 분만
create or replace function give_file_list() returns json language plpgsql security definer set search_path = public as $$
declare ac text := my_acct(); c boolean := gr_ok();
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  delete from give_file where created_at < now() - interval '30 days';
  return json_build_object('ok', true,
    'mine', coalesce((select json_agg(json_build_object('id', f.id, 'req', f.req_id, 'year', r.year, 'dir', f.dir, 'name', f.name, 'size', f.size, 'at', f.created_at, 'got', f.got_at is not null, 'lock', f.tries >= 5) order by f.id desc)
      from give_file f join give_req r on r.id = f.req_id
      where (ac is not null and r.sure and r.acct = ac) or (f.dir = 'in' and r.uid = auth.uid())), '[]'::json),
    'all', case when c then coalesce((select json_agg(json_build_object('id', f.id, 'req', f.req_id, 'dir', f.dir, 'name', f.name, 'size', f.size, 'at', f.created_at, 'by', f.by_name, 'got', f.got_at is not null, 'lock', f.tries >= 5) order by f.id desc) from give_file f), '[]'::json) else '[]'::json end);
end $$;
revoke all on function give_file_list() from public;
grant execute on function give_file_list() to authenticated;

-- 올리기
create or replace function give_file_add(p_req bigint, p_dir text, p_name text, p_b64 text, p_pin text) returns json language plpgsql security definer set search_path = public as $$
declare ac text := my_acct(); r give_req%rowtype; d bytea; nm text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]/\\<>"]', '', 'g')), 80); vn text;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select * into r from give_req where id = p_req;
  if not found then return json_build_object('ok', false, 'why', 'noreq'); end if;
  if p_dir = 'out' then
    if not gr_ok() then return json_build_object('ok', false, 'why', 'noperm'); end if;
    if not r.sure then return json_build_object('ok', false, 'why', 'unsure'); end if;
    if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return json_build_object('ok', false, 'why', 'pin'); end if;
  elsif p_dir = 'in' then
    if not (r.uid = auth.uid() or (ac is not null and r.sure and r.acct = ac)) then return json_build_object('ok', false, 'why', 'noperm'); end if;
  else return json_build_object('ok', false, 'why', 'dir'); end if;
  if length(coalesce(p_b64, '')) > 7100000 then return json_build_object('ok', false, 'why', 'big'); end if;
  begin d := decode(coalesce(p_b64, ''), 'base64'); exception when others then return json_build_object('ok', false, 'why', 'pdf'); end;
  if octet_length(d) > 5242880 then return json_build_object('ok', false, 'why', 'big'); end if;
  if octet_length(d) < 20 or position('\x255044462d'::bytea in substring(d from 1 for 1024)) = 0 then return json_build_object('ok', false, 'why', 'pdf'); end if;
  if nm = '' then nm := '서류.pdf'; end if;
  if nm ~ '[0-9]{6}[^0-9]{0,3}[0-9]{7}' then return json_build_object('ok', false, 'why', 'jumin'); end if;
  if (select count(*) from give_file where req_id = p_req and dir = p_dir) >= 5 then return json_build_object('ok', false, 'why', 'many'); end if;
  if p_dir = 'in' and (select count(*) from give_file f join give_req q on q.id = f.req_id where f.dir = 'in' and q.uid = auth.uid()) >= 10 then return json_build_object('ok', false, 'why', 'many'); end if;
  if ac is not null then select vname into vn from device_auth where uid = auth.uid(); end if;
  insert into give_file(req_id, dir, name, size, data, pin, by_name) values (p_req, p_dir, nm, octet_length(d), d, case when p_dir = 'out' then p_pin end, coalesce(vn, r.name));
  if p_dir = 'out' and not r.done then update give_req set done = true, done_by = vn, done_at = now() where id = p_req; end if;
  return json_build_object('ok', true);
end $$;
revoke all on function give_file_add(bigint, text, text, text, text) from public;
grant execute on function give_file_add(bigint, text, text, text, text) to authenticated;

-- 받기: 담당자가 보낸 것은 본인으로 확인된 기기 + 휴대폰 뒤 4자리가 맞아야 해요(5번 틀리면 잠겨요). 담당자는 자기가 다룬 것을 다시 볼 수 있어요.
create or replace function give_file_get(p_id bigint, p_pin text) returns json language plpgsql security definer set search_path = public as $$
declare ac text := my_acct(); f give_file%rowtype; r give_req%rowtype; c boolean := gr_ok(); own boolean;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'why', 'login'); end if;
  select * into f from give_file where id = p_id and created_at > now() - interval '30 days' for update;
  if not found then return json_build_object('ok', false, 'why', 'nofile'); end if;
  select * into r from give_req where id = f.req_id;
  own := ac is not null and r.sure and r.acct = ac;
  if f.dir = 'in' then
    if not c then return json_build_object('ok', false, 'why', 'nofile'); end if;
    update give_file set got_at = coalesce(got_at, now()) where id = p_id;
  elsif own and p_pin is not null then
    if f.tries >= 5 then return json_build_object('ok', false, 'why', 'lock'); end if;
    if p_pin is distinct from f.pin then
      update give_file set tries = tries + 1 where id = p_id;
      return json_build_object('ok', false, 'why', case when f.tries >= 4 then 'lock' else 'pin' end, 'left', 4 - f.tries);
    end if;
    update give_file set got_at = coalesce(got_at, now()), tries = 0 where id = p_id;
  elsif not c then return json_build_object('ok', false, 'why', case when own then 'pin' else 'nofile' end);
  end if;
  return json_build_object('ok', true, 'name', f.name, 'b64', translate(encode(f.data, 'base64'), E'\n', ''));
end $$;
revoke all on function give_file_get(bigint, text) from public;
grant execute on function give_file_get(bigint, text) to authenticated;

-- 지우기: 담당자는 모두, 본인은 자기가 올린 것만
create or replace function give_file_del(p_id bigint) returns json language plpgsql security definer set search_path = public as $$
declare ac text := my_acct();
begin
  delete from give_file f using give_req r where f.id = p_id and r.id = f.req_id
    and (gr_ok() or (f.dir = 'in' and (r.uid = auth.uid() or (ac is not null and r.sure and r.acct = ac))));
  return json_build_object('ok', found);
end $$;
revoke all on function give_file_del(bigint) from public;
grant execute on function give_file_del(bigint) to authenticated;

-- 날마다 새벽 3시 40분에 30일 지난 파일 지우기(예약 기능이 있을 때만)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$select cron.schedule('npc-givefile', '40 18 * * *', 'delete from public.give_file where created_at < now() - interval ''30 days''')$c$;
  end if;
exception when others then raise notice 'cron skip'; end $$;

notify pgrst, 'reload schema';

-- 확인: 파일을 주고받을 수 있는 담당자 기기(PC로 하려면 그 PC도 여기에 나와야 해요)
select vname as "담당자", left(uid::text, 8) as "기기 번호", to_char(seen_at at time zone 'Asia/Seoul', 'MM/DD HH24:MI') as "마지막 접속"
from device_auth where active and vacct is not null and (vacct = 'u2' or (vname like '여영호%' and vacct in (select acct from acct_staff))) order by seen_at desc;

-- 되돌리기(필요할 때만, 올린 파일도 지워져요): drop function give_file_del(bigint); drop function give_file_get(bigint, text); drop function give_file_add(bigint, text, text, text, text); drop function give_file_list(); drop table give_file;
