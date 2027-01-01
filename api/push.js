// 예배 알림(웹 푸시): 예배 시작 전 알림 + 방송 시작 알림
// 5분마다 Supabase(pg_cron)가 /api/push?cron=1 을 부릅니다. 같은 알림은 push_sent 표로 한 번만 보냅니다.
// 비밀 열쇠는 Vercel 환경 변수 VAPID_SEED(아무 긴 문장)에서 만들어집니다. 코드에는 비밀이 없습니다.
const crypto = require('crypto');
const webpush = require('web-push');
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function vapid() {
  const seed = process.env.VAPID_SEED; if (!seed) return null;
  const priv = crypto.createHash('sha256').update('npc-vapid|' + seed).digest();
  const e = crypto.createECDH('prime256v1'); e.setPrivateKey(priv);
  return { pub: b64u(e.getPublicKey()), priv: b64u(priv) };
}
// 서버 잠금: Vercel에 SUPABASE_SERVICE_KEY가 있으면 그 열쇠(서버만)로, 없으면 지금처럼 공개 열쇠로 (값은 코드·채팅에 쓰지 않아요)
const SK = process.env.SUPABASE_SERVICE_KEY || '';
const H = SK ? (SK.startsWith('eyJ') ? { apikey: SK, Authorization: 'Bearer ' + SK } : { apikey: SK }) : { apikey: KEY, Authorization: 'Bearer ' + KEY };
async function state() { const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=data', { headers: H }); const j = await r.json(); return (j[0] && j[0].data) || {}; }
async function once(k) {
  const r = await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation,resolution=ignore-duplicates' }, body: JSON.stringify({ k }) });
  if (!r.ok) return false; const j = await r.json(); return Array.isArray(j) && j.length > 0;
}
const kst = () => { const d = new Date(Date.now() + 9 * 3600e3); return { ds: d.toISOString().slice(0, 10), m: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay(), date: d.getUTCDate() }; };
const hm = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const fmt = m => { const h = Math.floor(m / 60); return `${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}`; };
const isToday = (v, k) => (v.skip || []).includes(k.ds) ? false : (v.add || []).includes(k.ds) ? true : v.date ? v.date === k.ds : (v.days || []).includes(k.dow) && (!v.nth || Math.ceil(k.date / 7) === v.nth);
const YT = 'UCajaGZFHIIVx7akKz_Mf_2g';
async function ytLive() { try { const own = await require('./ytapi.js').ytOwnLive(); if (own && own.live) return own; const r = await fetch(`https://www.youtube.com/channel/${YT}/live`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language': 'ko-KR,ko;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' }, redirect: 'follow' }); return require('./live.js').parse(await r.text()); } catch (e) { return { live: false, err: 1 }; } }
const curSvc = (S, k) => (S.services || []).find(v => v.start && isToday(v, k) && k.m >= hm(v.start) - 30 && k.m <= hm(v.start) + Math.max(v.after || 0, 90));
function boothUids(S) { // 방송 담당: 운영관리자·담임목사·방송실 + 방송팀장·방송 권한자
  const ids = new Set(['u0', 'u1', 'u8']), mem = S.members || [], acc = S.accounts || [];
  const t = (S.groups || []).find(g => g.id === 'team5'); const mids = new Set(S.livePerm || []); if (t && t.leader) mids.add(t.leader);
  mids.forEach(mid => { const m = mem.find(x => x.id === mid); if (!m) return; acc.filter(a => (a.name || '').split(' ')[0] === m.name).forEach(a => ids.add(a.id)); });
  return ids;
}
const liveMsg = t => ({ title: '🔴 예배 방송이 시작됐어요', body: (t || '예배 실황') + ' · 눌러서 함께 예배드려요', tag: 'live' });
const DEF = { sun: 1, sunpm: 1, wed: 1, fri: 1, dawn: 0 };
const pref = p => ({ svc: Object.assign({}, DEF, p.svc || {}), off: p.off || 30, live: p.live !== 0 });
const subsOf = (P, f) => Object.keys(P).filter(u => P[u] && P[u].on !== 0 && (P[u].subs || []).length && f(pref(P[u]))).flatMap(u => P[u].subs);
async function send(subs, msg) {
  let ok = 0, bad = 0;
  await Promise.all(subs.map(s => webpush.sendNotification(s, JSON.stringify(msg), { TTL: 3600, urgency: 'high' }).then(() => ok++).catch(() => bad++)));
  return { ok, bad };
}
async function notifyJoin(S, P, out) { // 대기 중인 입장 요청 → 관리자에게 (요청마다 한 번)
  const R = (S.joinReqs || []).filter(x => x.status === '대기');
  const A = new Set(['u0', 'u1']); (S.accounts || []).forEach(a => { if (a.role && !['member', 'guest'].includes(a.role)) A.add(a.id); });
  const subs = Object.keys(P).filter(u => A.has(u) && P[u].on !== 0).flatMap(u => P[u].subs || []);
  for (const r of R) if (subs.length && await once(`join|${r.id}`)) out.sent.push(await send(subs, { title: '👋 앱 입장 요청이 왔어요', body: `${r.name}님이 들어오고 싶어 해요. 눌러서 승인해 주세요.`, tag: 'join', url: './index.html?go=join#app' }));
}
// 앱에 붙여넣은 일부 공개 방송 (S.ulVids) 중 오늘 이 예배 것
const vidSvc = t => /오후|다음세대/.test(t) ? 'sunpm' : /수요/.test(t) ? 'wed' : /금요/.test(t) ? 'fri' : /새벽/.test(t) ? 'dawn' : 'sun';
const pasted = (S, k, cs) => (S.ulVids || []).find(v => v.d === k.ds && vidSvc(v.t) === cs.id);
function findPost(S, G, b) { // 30분 안에 올라온 저장된 글만
  const fresh = ts => ts && Math.abs(Date.now() - ts) < 30 * 60000;
  if (b.gid === 'share') { const p = ((S.app || {}).posts || []).find(x => x.id === b.id); return p && fresh(p.ts) ? { who: p.anon ? '익명' : p.who, text: p.text, uid: p.by } : null; }
  const p = G && (G.posts || []).find(x => x[6] === b.id); return p && fresh(p[4]) ? { who: p[0], text: p[1], uid: p[5] } : null;
}

// 채팅 알림: 그 방 사람들(보낸 사람 제외). 채팅이 꺼진 방이면 false
async function notifyChat(S, P, out, cm, room, id) {
  if (String(room).startsWith('dm:')) { // 1:1 대화: 상대 한 명에게만, 내용 없이
    const [, x, y] = String(room).split(':');
    if (!x || !y || (cm.uid !== x && cm.uid !== y)) return false;
    const to = cm.uid === x ? y : x, pu = P[to], subs = pu && pu.on !== 0 && pu.chat !== 0 ? (pu.subs || []) : [];
    if (subs.length && await once(`chat|${id}`)) out.sent.push(await send(subs, { title: `💌 ${cm.name}님의 1:1 메시지`, body: '눌러서 확인해 주세요.', tag: 'npc-dm-' + cm.uid, url: './index.html#app' }));
    return true;
  }
  const G = (S.groups || []).find(g => g.id === room), mem = S.members || [], acc = S.accounts || [];
  if (!G || !G.ch2) return false;
  const all = G.cat === '전체'; // 교회 전체 방: 모두에게(소리 없이)
  const who = new Set(); const mids = new Set([...(G.members || []), G.leader].filter(Boolean));
  if (!all) mids.forEach(mid => { const m = mem.find(x => x.id === mid); if (m) acc.filter(a => (a.name || '').split(' ')[0] === m.name).forEach(a => who.add(a.id)); });
  const subs = Object.keys(P).filter(u => u !== cm.uid && P[u] && P[u].on !== 0 && P[u].chat !== 0 && (all || who.has(u))).flatMap(u => P[u].subs || []);
  const c = cm.card && cm.card.t, txt = String(cm.body || (c === 'st' ? '😊 스티커를 보냈어요' : c === 'map' ? '📍 장소를 보냈어요' : c === 'music' ? '🎵 찬양을 보냈어요' : (cm.files || []).length ? '📎 파일' : (cm.imgs || []).length ? (cm.imgs.length === 1 && /^\/?emo\/e\d\d\.webp$/.test(String(cm.imgs[0])) ? '😊 이모티콘을 보냈어요' : '📷 사진') : '')).slice(0, 40);
  if (subs.length && await once(`chat|${id}`)) out.sent.push(await send(subs, { title: `💬 ${G.name}`, body: `${cm.name}: ${txt}`, tag: 'npc-chat-' + G.id, silent: all, url: './index.html#app' }));
  return true;
}
// 예약 메시지: 보낼 시각이 지난 것을 채팅에 올리고 알림 (5분마다 cron이 부름)
async function runSched(S, P, out) {
  try {
    const r = await fetch(SB + '/rest/v1/chat_sched?sent=eq.false&send_at=lte.' + encodeURIComponent(new Date().toISOString()) + '&select=*&order=send_at.asc&limit=20', { headers: H });
    const L = await r.json(); if (!Array.isArray(L)) return;
    for (const x of L) {
      const c = await fetch(SB + '/rest/v1/chat_sched?id=eq.' + x.id + '&sent=eq.false', { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ sent: true }) });
      const cj = await c.json(); if (!Array.isArray(cj) || !cj.length) continue; // 이미 다른 곳에서 처리
      const G = (S.groups || []).find(g => g.id === x.room); if (!G || !G.ch2) continue;
      const row = { room: x.room, uid: x.uid, name: x.name, body: x.body, card: x.card || null, ts: new Date().toISOString() };
      const m = await fetch(SB + '/rest/v1/chat_msg', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(row) });
      const mj = await m.json(); const cm = Array.isArray(mj) && mj[0]; if (cm) await notifyChat(S, P, out, cm, x.room, cm.id);
    }
  } catch (e) { out.schedErr = String(e && e.message || e); }
}
// 새 기계에서 비밀번호 로그인(목사님·여영호 집사님) → 본인 폰에 알림. 저장된 로그인 기록에서만 확인(sql/lock6.sql). 표가 없으면 아무것도 안 해요
async function notifyPwIn(P, out) {
  try {
    if (!SK) return;
    const r = await fetch(SB + '/rest/v1/acct_pw_log?ok=eq.true&at=gte.' + encodeURIComponent(new Date(Date.now() - 20 * 60e3).toISOString()) + '&select=id,acct,ua&order=id.desc&limit=10', { headers: H });
    if (!r.ok) return; const L = await r.json(); if (!Array.isArray(L)) return;
    for (const x of L) { const p = P[x.acct], subs = p && p.on !== 0 ? (p.subs || []) : [];
      if (subs.length && await once(`pwin|${x.id}`)) out.sent.push(await send(subs, { title: '🔑 비밀번호로 PC 로그인이 있었어요', body: `${String(x.ua || '새 기계').slice(0, 40)} · 본인이 아니면 앱 「나의 방 → PC 로그인 비밀번호」에서 모두 로그아웃해 주세요.`, tag: 'npc-pwin', url: './index.html#app' })); }
  } catch (e) { out.pwErr = String(e && e.message || e); }
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const q = req.query || {}; let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  const V = vapid(); if (!V) return res.status(200).send('{"ok":false,"why":"no key"}');
  if (q.key) return res.status(200).send(JSON.stringify({ ok: true, key: V.pub }));
  webpush.setVapidDetails('mailto:neulpureun.church2026@gmail.com', V.pub, V.priv);
  const out = { ok: true, sent: [] };
  try {
    const S = await state(), P = S.push || {}, k = kst();
    if (q.cron) {
      await notifyJoin(S, P, out); // 요청한 폰이 바로 닫혀도 5분 안에는 알림이 가게
      await runSched(S, P, out); // 예약 메시지
      await notifyPwIn(P, out); // 목사님 로그인 알림(그 기계가 알리지 않아도 5분 안에)
      const cs = curSvc(S, k);
      if (cs) { // 예배 시간대: 유튜브 라이브 자동 감지
        const y = await ytLive(); out.yt = y.live;
        if (y.live) { const subs = subsOf(P, p => p.live); if (subs.length && await once(`live|${k.ds}|${cs.id}`)) out.sent.push({ live: 1, ...(await send(subs, liveMsg(y.title))) }); }
        else if (pasted(S, k, cs)) { const subs = subsOf(P, p => p.live); if (k.m >= hm(cs.start) - 5 && subs.length && await once(`live|${k.ds}|${cs.id}`)) out.sent.push({ live: 1, ...(await send(subs, liveMsg(pasted(S, k, cs).t))) }); }
        else if (!y.err) { const st = hm(cs.start); const manual = S.live && S.live.date === k.ds;
          if (!manual && k.m >= st + 10 && k.m < st + 30) { const B = boothUids(S); const subs = Object.keys(P).filter(u => B.has(u) && P[u].on !== 0).flatMap(u => P[u].subs || []);
            if (subs.length && await once(`nolive|${k.ds}|${cs.id}`)) out.sent.push({ warn: 1, ...(await send(subs, { title: '⚠ 방송이 자동으로 안 잡혔어요', body: `${cs.name} 시작 10분이 지났는데 유튜브 라이브가 안 보여요. 방송 중이면 눌러서 알려 주세요.`, tag: 'nolive', url: './index.html?go=live#app' })) }); } }
      }
      for (const v of (S.services || [])) {
        if (!v.start || !isToday(v, k)) continue;
        const st = hm(v.start);
        for (const off of [10, 30, 60]) {
          const due = st - off; if (!(k.m >= due && k.m < due + 15)) continue;
          const subs = subsOf(P, p => (v.id in p.svc ? p.svc[v.id] : 1) && p.off === off); if (!subs.length) continue;
          if (!(await once(`${k.ds}|${v.id}|${off}`))) continue;
          out.sent.push({ svc: v.id, off, ...(await send(subs, { title: `⛪ ${v.name} ${off === 60 ? '1시간' : off + '분'} 전이에요`, body: `${fmt(st)}에 시작해요. 오늘도 함께 예배드려요.`, tag: 'svc-' + v.id })) });
        }
      }
    } else if (b.type === 'live') {
      const subs = subsOf(P, p => p.live);
      const cs = curSvc(S, k); if (!cs) return res.status(200).send('{"ok":false,"why":"not service time"}');
      const v = pasted(S, k, cs), L = S.live && S.live.date === k.ds ? S.live : v ? { title: v.t } : null;
      if (!L) return res.status(200).send('{"ok":false,"why":"no live"}');
      if (subs.length && await once(`live|${k.ds}|${cs.id}`)) out.sent.push(await send(subs, liveMsg(L.title)));
    } else if (b.type === 'pwin') { // 목사님 비밀번호 로그인 알림
      await notifyPwIn(P, out);
    } else if (b.type === 'join') { // 새 입장 요청
      await notifyJoin(S, P, out);
    } else if (b.type === 'preq' && b.id) { // 기도·심방·상담 요청 → 담임목사님께만. 내용은 잠금 화면에 안 보이게 종류와 보낸 분만 알려 줌
      const q = (S.preqs || []).find(x => x.id === b.id);
      const ts = q && Date.parse(q.date + 'T00:00:00+09:00');
      if (!q || q.status !== '접수' || !(Date.now() - ts < 3 * 864e5)) return res.status(200).send('{"ok":false,"why":"no request"}');
      const pu = P.u1, subs = pu && pu.on !== 0 ? (pu.subs || []) : [];
      if (subs.length && await once(`preq|${q.id}`)) out.sent.push(await send(subs, { title: `🙏 ${q.kind} 요청이 왔어요`, body: `${q.by || '성도'}님이 보냈어요. 눌러서 확인해 주세요.`, tag: 'npc-preq', url: './index.html?go=todo#app' }));
    } else if ((b.type === 'mrep' || b.type === 'mrok') && /^[\w-]{3,40}$/.test(String(b.id || ''))) { // 사역 보고: 새 보고 → 담임목사님께, 확인 → 쓴 분께. 내용은 잠금 화면에 안 보이게 이름만 알려 줌. 저장된 데이터에서만 확인
      const x = ((S.mrep || {}).items || []).find(i => i.id === b.id), fresh = t => t && Date.now() - t < 3 * 3600e3;
      const url = './index.html?go=mrep&mid=' + encodeURIComponent(b.id) + '#app';
      if (b.type === 'mrep') {
        if (!x || x.ok || !fresh(x.ts)) return res.status(200).send('{"ok":false,"why":"no report"}');
        const pu = P.u1, subs = pu && pu.on !== 0 ? (pu.subs || []) : [];
        if (subs.length && await once(`mrep|${x.id}|${x.ts}`)) out.sent.push(await send(subs, { title: '📝 사역 보고가 올라왔어요', body: `${x.n || '담당자'}님의 보고예요. 눌러서 확인해 주세요.`, tag: 'npc-mrep', url }));
      } else {
        if (!x || !fresh(x.ok) || !x.u) return res.status(200).send('{"ok":false,"why":"no confirm"}');
        const pu = P[x.u], subs = pu && pu.on !== 0 ? (pu.subs || []) : [];
        if (subs.length && await once(`mrok|${x.id}|${x.ok}`)) out.sent.push(await send(subs, { title: '✔ 목사님이 사역 보고를 확인하셨어요', body: '눌러서 보기', tag: 'npc-mrok', url }));
      }
    } else if (b.type === 'chat' && b.id && b.room) { // 채팅 새 메시지 → 그 방 사람들(보낸 사람 빼고). 내용은 저장된 메시지에서만 가져옴
      const mr = await fetch(SB + '/rest/v1/chat_msg?id=eq.' + encodeURIComponent(b.id) + '&room=eq.' + encodeURIComponent(b.room) + '&select=uid,name,body,imgs,files,card,ts,del', { headers: H });
      const mj = await mr.json(); const cm = Array.isArray(mj) && mj[0];
      if (!cm || cm.del || !(Date.now() - Date.parse(cm.ts) < 10 * 60e3)) return res.status(200).send('{"ok":false,"why":"no msg"}');
      if (!await notifyChat(S, P, out, cm, b.room, b.id)) return res.status(200).send('{"ok":false,"why":"chat off"}');
    } else if (b.type === 'post' && b.id) { // 새 글 → 소리 없는 알림. 보낸 사람 말은 믿지 않고, 저장된 글에서만 내용을 가져옴
      const G = (S.groups || []).find(g => g.id === b.gid), mem = S.members || [], acc = S.accounts || [];
      const post = findPost(S, G, b); if (!post) return res.status(200).send('{"ok":false,"why":"no post"}');
      let who = null; // null = 교회 전체
      if (G && G.cat !== '전체') { who = new Set(); const mids = new Set([...(G.members || []), G.leader].filter(Boolean));
        mids.forEach(mid => { const m = mem.find(x => x.id === mid); if (m) acc.filter(a => (a.name || '').split(' ')[0] === m.name).forEach(a => who.add(a.id)); }); }
      const subs = Object.keys(P).filter(u => u !== post.uid && P[u] && P[u].on !== 0 && P[u].quiet !== 0 && (!who || who.has(u))).flatMap(u => P[u].subs || []);
      const where = b.gid === 'share' ? '나눔' : G ? (G.cat === '전체' ? '소통방' : G.name) : '소통방';
      const txt = String(post.text || '📷 사진').slice(0, 40);
      if (subs.length && await once(`post|${b.id}`)) out.sent.push(await send(subs, { title: `💬 ${where}에 새 글이 있어요`, body: (post.who ? post.who + ': ' : '') + txt, tag: 'npc-new', silent: true, url: './index.html#app' }));
    } else if (b.type === 'cmt' && b.id && b.gid) { // 내 글에 댓글 → 글쓴이에게만 소리 없는 알림. 내용은 저장된 데이터에서만 가져옴
      const G = (S.groups || []).find(g => g.id === b.gid); const c = G && (G.cmts || []).find(x => x.id === b.id);
      if (!c) return res.status(200).send('{"ok":false,"why":"no comment"}');
      const posts = G.posts || []; const post = posts.find((x, i) => Array.isArray(x) && (x[6] === c.k || (!x[6] && String(i) === c.k)));
      const uid = post && post[5]; if (!uid || uid === c.byU) return res.status(200).send('{"ok":true,"sent":[]}');
      const pu = P[uid]; const subs = pu && pu.on !== 0 && pu.quiet !== 0 ? (pu.subs || []) : [];
      if (subs.length && await once(`cmt|${c.id}`)) out.sent.push(await send(subs, { title: `💬 ${c.by}님이 내 글에 댓글을 남겼어요`, body: String(c.text || '').slice(0, 60), tag: 'npc-cmt', silent: true, url: './index.html#app' }));
    } else if (b.type === 'ask' && /^\d{1,12}$/.test(String(b.id || ''))) { // 홈페이지 문의 → 목사님·집사님(u0)께. 내용은 잠금 화면에 안 보이게 종류만. 저장된 표(web_ask)에서만 확인
      const r = await fetch(SB + '/rest/v1/web_ask?id=eq.' + b.id + '&select=id,kind,created_at', { headers: H }); const j = await r.json().catch(() => null); const x = Array.isArray(j) && j[0];
      if (!x || !(Date.now() - Date.parse(x.created_at) < 15 * 60e3)) return res.status(200).send('{"ok":false,"why":"no ask"}');
      const subs = ['u1', 'u0'].flatMap(u => P[u] && P[u].on !== 0 ? (P[u].subs || []) : []);
      if (subs.length && await once(`ask|${x.id}`)) out.sent.push(await send(subs, { title: '📮 홈페이지 문의가 왔어요', body: `${x.kind || '문의'} · 눌러서 확인해 주세요.`, tag: 'npc-ask', url: './index.html?go=ask#app' }));
    } else if (b.type === 'test' && b.uid && b.ep) {
      const p = P[b.uid]; const subs = (p && p.subs || []).filter(s => s.endpoint === b.ep);
      out.sent.push(await send(subs, { title: '🔔 예배 알림이 켜졌어요', body: '예배 시작 전에 이렇게 알려 드릴게요.', tag: 'test' }));
    }
  } catch (e) { out.ok = false; out.error = String(e && e.message || e); }
  res.status(200).send(JSON.stringify(out));
};
