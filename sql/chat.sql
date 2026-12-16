-- 소통방 채팅 저장소. Supabase 「SQL Editor」에 통째로 붙여넣고 Run 한 번 누르면 돼요. (여러 번 눌러도 괜찮아요)
create extension if not exists pgcrypto;

create table if not exists chat_msg (
  id uuid primary key default gen_random_uuid(),
  room text not null,
  uid text not null,
  name text not null,
  body text not null default '',
  imgs jsonb not null default '[]',
  files jsonb not null default '[]',
  card jsonb,
  reply uuid,
  react jsonb not null default '{}',
  pinned boolean not null default false,
  del boolean not null default false,
  ts timestamptz not null default now()
);
-- 이미 앞에서 표를 만든 적이 있으면 아래 두 줄이 빠진 칸을 채워 줘요
alter table chat_msg add column if not exists files jsonb not null default '[]';
alter table chat_msg add column if not exists card jsonb;
create index if not exists chat_msg_room_ts on chat_msg (room, ts desc);

create table if not exists chat_read (
  room text not null,
  uid text not null,
  seen timestamptz not null default now(),
  primary key (room, uid)
);

-- 예약메시지: 정한 시간이 지나면 서버(5분마다)가 채팅에 올려 줘요
create table if not exists chat_sched (
  id uuid primary key default gen_random_uuid(),
  room text not null,
  uid text not null,
  name text not null,
  body text not null,
  card jsonb,
  send_at timestamptz not null,
  sent boolean not null default false
);
create index if not exists chat_sched_due on chat_sched (sent, send_at);
alter table chat_sched enable row level security;
drop policy if exists chat_sched_open on chat_sched;
create policy chat_sched_open on chat_sched for all using (true) with check (true);

alter table chat_msg enable row level security;
alter table chat_read enable row level security;
-- 지금은 앱의 다른 표와 같이 열어 둬요. 서버 잠금 날(12/20)에 방 사람만 읽고 쓰게 바꿔요.
drop policy if exists chat_msg_open on chat_msg;
create policy chat_msg_open on chat_msg for all using (true) with check (true);
drop policy if exists chat_read_open on chat_read;
create policy chat_read_open on chat_read for all using (true) with check (true);

-- 실시간으로 새 글이 바로 뜨게 해요
alter table chat_msg replica identity full;
do $$ begin
  begin alter publication supabase_realtime add table chat_msg; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table chat_read; exception when duplicate_object then null; end;
end $$;
