// 교회 유튜브 계정으로 지금 진행 중인 방송(일부 공개 포함) 찾기.
// Vercel 환경변수 YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN 이 모두 있을 때만 동작해요(값은 코드·채팅에 쓰지 않아요).
// 읽기 전용(youtube.readonly) 권한만 써요. 없거나 실패하면 null → 기존 공개 방송 감지로 넘어가요.
let tok = null, exp = 0;
async function access() {
  const { YT_CLIENT_ID: id, YT_CLIENT_SECRET: sec, YT_REFRESH_TOKEN: rt } = process.env;
  if (!id || !sec || !rt) return null;
  if (tok && Date.now() < exp) return tok;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: sec, refresh_token: rt, grant_type: 'refresh_token' })
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('token:' + (j.error || r.status));
  tok = j.access_token; exp = Date.now() + (j.expires_in - 120) * 1000;
  return tok;
}
async function ytOwnLive() {
  try {
    const t = await access(); if (!t) return null;
    const r = await fetch('https://www.googleapis.com/youtube/v3/liveBroadcasts?part=snippet,status&broadcastStatus=active&mine=true&maxResults=5', { headers: { Authorization: 'Bearer ' + t } });
    const j = await r.json();
    if (j.error) return { live: false, err: String(j.error.message || j.error.code).slice(0, 80) };
    const b = (j.items || [])[0];
    return b ? { live: true, id: b.id, title: (b.snippet && b.snippet.title) || '', privacy: b.status && b.status.privacyStatus } : { live: false, id: null, title: '' };
  } catch (e) { return { live: false, err: String(e && e.message || e).slice(0, 80) }; }
}
module.exports = { ytOwnLive };
