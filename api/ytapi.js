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
    const r = await fetch('https://www.googleapis.com/youtube/v3/liveBroadcasts?part=snippet,status&broadcastStatus=active&maxResults=5', { headers: { Authorization: 'Bearer ' + t } });
    const j = await r.json();
    if (j.error) return { live: false, err: String(j.error.message || j.error.code).slice(0, 80) };
    const b = (j.items || [])[0];
    return b ? { live: true, id: b.id, title: (b.snippet && b.snippet.title) || '', privacy: b.status && b.status.privacyStatus } : { live: false, id: null, title: '' };
  } catch (e) { return { live: false, err: String(e && e.message || e).slice(0, 80) }; }
}
// 한국 날짜(YYYY-MM-DD)
const kday = iso => { const t = Date.parse(iso); return isNaN(t) ? '' : new Date(t + 9 * 3600e3).toISOString().slice(0, 10); };
// 영상별 지금 상태: 최신 제목, 공개 범위, 방송 예정(up)·진행 중(live)·끝남(done), 실제 방송을 시작한 한국 날짜(day). 2분 캐시.
// 계정 연결이 없으면 null (2026-12-23: 「방송 예정」 영상이 다시 보기에 어제 날짜로 한 번 더 뜨던 것 막기)
let infKey = '', infVal = null, infT = 0;
async function ytInfo(ids) {
  ids = [...new Set((ids || []).filter(x => /^[\w-]{11}$/.test(x || '')))].slice(0, 50);
  if (!ids.length) return {};
  const key = ids.join(',');
  if (infVal && infKey === key && Date.now() - infT < 120000) return infVal;
  const t = await access(); if (!t) return null;
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,status,liveStreamingDetails&maxResults=50&id=' + key, { headers: { Authorization: 'Bearer ' + t }, signal: ctl.signal });
    const j = await r.json();
    if (j.error) throw new Error(String(j.error.message || j.error.code).slice(0, 80));
    const out = {};
    for (const x of j.items || []) {
      const L = x.liveStreamingDetails || {}, lbc = (x.snippet && x.snippet.liveBroadcastContent) || 'none';
      out[x.id] = { title: (x.snippet && x.snippet.title) || '', priv: (x.status && x.status.privacyStatus) || '', st: lbc === 'upcoming' ? 'up' : lbc === 'live' ? 'live' : L.actualEndTime ? 'done' : '', day: kday(L.actualStartTime || '') };
    }
    infKey = key; infVal = out; infT = Date.now();
    return out;
  } finally { clearTimeout(tm); }
}
// 교회 계정의 업로드 목록(공개 + 일부 공개, 비공개는 빼요) — 성도앱 「예배 다시 보기」용. 5분 캐시 (2026-12-22)
// 돌려주는 것: { videos:[{id,title,published,ul,day?}], skip:[아직 방송 전인 영상 번호] }. 제목·공개 범위·상태는 ytInfo의 최신 값을 써요(업로드 목록의 제목은 옛것일 수 있어요).
let upC = null, upT = 0;
async function ytOwnUploads() {
  if (upC && Date.now() - upT < 300000) return upC;
  const t = await access(); if (!t) return null;
  const r = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,status&maxResults=30&playlistId=UUajaGZFHIIVx7akKz_Mf_2g', { headers: { Authorization: 'Bearer ' + t } });
  const j = await r.json();
  if (j.error) throw new Error(String(j.error.message || j.error.code).slice(0, 80));
  const L = (j.items || []).map(x => ({ id: x.snippet && x.snippet.resourceId && x.snippet.resourceId.videoId, title: (x.snippet && x.snippet.title) || '', published: (x.snippet && x.snippet.publishedAt) || '', priv: x.status && x.status.privacyStatus }))
    .filter(v => /^[\w-]{11}$/.test(v.id || ''));
  let info = null; try { info = await ytInfo(L.map(v => v.id)); } catch (e) { info = null; }
  const videos = [], skip = [];
  for (const v of L) {
    const i = info && info[v.id], priv = (i && i.priv) || v.priv;
    if (priv !== 'public' && priv !== 'unlisted') continue;
    if (i && i.st === 'up') { skip.push(v.id); continue; }       // 아직 방송 전 → 다시 보기 목록에 안 넣어요
    const o = { id: v.id, title: (i && i.title) || v.title, published: v.published, ul: priv === 'unlisted' ? 1 : 0 };
    if (i && i.day) o.day = i.day;
    videos.push(o);
  }
  upC = { videos, skip }; upT = Date.now();
  return upC;
}
module.exports = { ytOwnLive, ytOwnUploads, ytInfo, kday };
