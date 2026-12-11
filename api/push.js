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
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
async function state() { const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=data', { headers: H }); const j = await r.json(); return (j[0] && j[0].data) || {}; }
async function once(k) {
  const r = await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation,resolution=ignore-duplicates' }, body: JSON.stringify({ k }) });
  if (!r.ok) return false; const j = await r.json(); return Array.isArray(j) && j.length > 0;
}
const kst = () => { const d = new Date(Date.now() + 9 * 3600e3); return { ds: d.toISOString().slice(0, 10), m: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay(), date: d.getUTCDate() }; };
const hm = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const fmt = m => { const h = Math.floor(m / 60); return `${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}`; };
const isToday = (v, k) => v.date ? v.date === k.ds : (v.days || []).includes(k.dow) && (!v.nth || Math.ceil(k.date / 7) === v.nth);
const DEF = { sun: 1, sunpm: 1, wed: 1, fri: 1, dawn: 0 };
const pref = p => ({ svc: Object.assign({}, DEF, p.svc || {}), off: p.off || 30, live: p.live !== 0 });
const subsOf = (P, f) => Object.keys(P).filter(u => P[u] && P[u].on !== 0 && (P[u].subs || []).length && f(pref(P[u]))).flatMap(u => P[u].subs);
async function send(subs, msg) {
  let ok = 0, bad = 0;
  await Promise.all(subs.map(s => webpush.sendNotification(s, JSON.stringify(msg), { TTL: 3600, urgency: 'high' }).then(() => ok++).catch(() => bad++)));
  return { ok, bad };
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
      const L = S.live; if (!L || L.date !== k.ds) return res.status(200).send('{"ok":false,"why":"no live"}');
      const subs = subsOf(P, p => p.live);
      if (subs.length && await once(`live|${L.date}|${L.start}`)) out.sent.push(await send(subs, { title: '🔴 예배 방송이 시작됐어요', body: (L.title || '예배 실황') + ' · 눌러서 함께 예배드려요', tag: 'live' }));
    } else if (b.type === 'test' && b.uid && b.ep) {
      const p = P[b.uid]; const subs = (p && p.subs || []).filter(s => s.endpoint === b.ep);
      out.sent.push(await send(subs, { title: '🔔 예배 알림이 켜졌어요', body: '예배 시작 전에 이렇게 알려 드릴게요.', tag: 'test' }));
    }
  } catch (e) { out.ok = false; out.error = String(e && e.message || e); }
  res.status(200).send(JSON.stringify(out));
};
