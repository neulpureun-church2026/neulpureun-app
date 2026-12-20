-- 서버 잠금 3단계-b: 채팅 실제 잠금 (2026-12-20 밤 초안, 아직 실행하지 않았어요)
-- lock3.sql 을 먼저 실행하고, 그 파일 맨 위 ①~③ 확인을 마친 뒤에 실행해요. 예배 시간에는 하지 마세요.
-- 되돌리기는 맨 아래 주석.

--    chat_msg·chat_read·chat_sched 를 방 사람만. 서버 함수(push.js, 서비스 키)는 규칙을 건너뛰어요.
alter table chat_msg enable row level security;
alter table chat_read enable row level security;
alter table chat_sched enable row level security;

drop policy if exists chat_msg_open on chat_msg;
drop policy if exists cm_sel on chat_msg;
drop policy if exists cm_ins on chat_msg;
drop policy if exists cm_upd on chat_msg;
drop policy if exists cm_del on chat_msg;
create policy cm_sel on chat_msg for select to authenticated using (can_room(room));
create policy cm_ins on chat_msg for insert to authenticated with check (can_room(room) and uid = my_acct());
create policy cm_upd on chat_msg for update to authenticated using (can_room(room)) with check (can_room(room));
-- 지우기는 화면에서 del=true 로 표시만 해요(진짜 삭제는 서버만). 그래서 delete 정책은 두지 않아요.

-- 남의 글은 공감(react)만 바꿀 수 있어요. 방 리더·중요 기기·본인은 그 밖의 칸도 바꿔요(공지 고정·삭제 표시·글 고치기).
create or replace function chat_msg_guard() returns trigger language plpgsql as $$
begin
  if auth.uid() is null then return new; end if;     -- 서버(서비스 키)와 SQL Editor
  if new.id is distinct from old.id or new.room is distinct from old.room or new.uid is distinct from old.uid
     or new.name is distinct from old.name or new.ts is distinct from old.ts then
    raise exception 'not allowed';
  end if;
  if old.uid = my_acct() or is_staff() or is_lead(old.room) then return new; end if;
  if (new.body, new.imgs, new.files, new.card, new.reply, new.pinned, new.del)
     is distinct from (old.body, old.imgs, old.files, old.card, old.reply, old.pinned, old.del) then
    raise exception 'not allowed';
  end if;
  return new;
end $$;
drop trigger if exists chat_msg_guard_t on chat_msg;
create trigger chat_msg_guard_t before update on chat_msg for each row execute function chat_msg_guard();

drop policy if exists chat_read_open on chat_read;
drop policy if exists cr_sel on chat_read;
drop policy if exists cr_ins on chat_read;
drop policy if exists cr_upd on chat_read;
create policy cr_sel on chat_read for select to authenticated using (can_room(room));
create policy cr_ins on chat_read for insert to authenticated with check (can_room(room) and uid = my_acct());
create policy cr_upd on chat_read for update to authenticated using (uid = my_acct()) with check (can_room(room) and uid = my_acct());

drop policy if exists chat_sched_open on chat_sched;
drop policy if exists cs_all on chat_sched;
create policy cs_all on chat_sched for all to authenticated
  using (uid = my_acct() and can_room(room)) with check (uid = my_acct() and can_room(room));

revoke all on chat_msg, chat_read, chat_sched from anon;   -- 로그인 없는 접근 차단
grant select, insert, update on chat_msg to authenticated;
grant select, insert, update on chat_read to authenticated;
grant select, insert, update, delete on chat_sched to authenticated;

-- 되돌리기(문제가 생기면 SQL Editor에서 이 세 줄만 실행하면 예전처럼 열려요):
--   create policy chat_msg_open on chat_msg for all using (true) with check (true);
--   create policy chat_read_open on chat_read for all using (true) with check (true);
--   create policy chat_sched_open on chat_sched for all using (true) with check (true);
--   grant all on chat_msg, chat_read, chat_sched to anon;

-- [이 파일에 아직 없는 것]
--  · 연락처 표 분리, S.quest·전파왕 잠금(push_sent 서비스 키), finHist 추가 전용 표, 사진 보관함 규칙, 백업·PC 잠금 서버 확인
