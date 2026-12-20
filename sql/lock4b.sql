-- 서버 잠금 4단계-b: push_sent 표 잠금 (2026-12-21)
-- 이 표는 서버 함수(api/push.js·api/visit.js, 서비스 키)만 써요: 푸시 중복 막기, 오늘 방문 수, 전파왕 기록.
-- 앱 화면(폰·PC)은 이 표를 직접 읽거나 쓰지 않아요.
-- 선행: Vercel에 SUPABASE_SERVICE_KEY가 들어 있고 재배포가 끝나 있어야 해요(2026-12-21 04:15 완료).
-- 실행 뒤 확인: 앱 홈 「👀 오늘 방문」 숫자가 그대로 나오는지, 다음 예배 알림이 오는지.
-- 되돌리기는 맨 아래 주석.

alter table push_sent enable row level security;

-- 있던 규칙은 전부 지워요(이름을 몰라도 되게)
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'push_sent' loop
    execute format('drop policy %I on push_sent', r.policyname);
  end loop;
end $$;

-- 로그인 없는 사람과 앱 기기는 읽기·쓰기 모두 못 해요. 서버 열쇠(service_role)는 규칙을 건너뛰어요.
revoke all on push_sent from public, anon, authenticated;
grant all on push_sent to service_role;

-- 확인(아무 규칙도 없어야 해요): select policyname from pg_policies where tablename = 'push_sent';

-- ===== 되돌리기(문제가 생기면 이 두 줄만 실행) =====
--   grant select, insert, update, delete on push_sent to anon, authenticated;
--   create policy push_sent_open on push_sent for all to anon, authenticated using (true) with check (true);
