// 우리교회 둘러 보기: 저장된 자료 중 공개용(visit) 칸만 골라서 내려줘요. 다른 자료는 보내지 않아요.
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
const TEXT = ['hello', 'helloName', 'dress', 'parking', 'kids', 'lunch', 'phone', 'moreTitle', 'more'];
const okUrl = u => typeof u === 'string' && u.startsWith(SB + '/storage/v1/object/public/photos/');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // 방문 수: 이름 없이 기기마다 만든 임의 번호만 하루 한 번 push_sent 표에 적어요.
  const SK = process.env.SUPABASE_SERVICE_KEY || '';
  const q = req.query || {}, H = SK ? (SK.startsWith('eyJ') ? { apikey: SK, Authorization: 'Bearer ' + SK } : { apikey: SK }) : { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (q.hit !== undefined) {
    try {
      if (/^[a-z0-9]{8,20}$/.test(String(q.hit))) await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ k: 'visit:' + day + ':' + q.hit }) });
      // 전파왕: 성도 코드(r)가 있으면 '그 달 · 그 코드 · 그 기기'를 한 번만 적어요. 이름·연락처는 받지 않아요.
      if (/^[a-z0-9]{8,20}$/.test(String(q.hit)) && /^[a-z0-9]{5,8}$/.test(String(q.r || ''))) await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ k: 'ref:' + day.slice(0, 7) + ':' + q.r + ':' + q.hit }) });
    } catch (e) {}
    return res.status(200).json({ ok: true });
  }
  // 홈페이지(home.html) 방문: 기기마다 만든 임의 번호만 하루 한 번 'home:날짜:번호'로 적어요. 이름은 받지 않아요.
  if (q.hp !== undefined) {
    try { if (/^[a-z0-9]{8,20}$/.test(String(q.hp))) await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ k: 'home:' + day + ':' + q.hp }) }); } catch (e) {}
    return res.status(200).json({ ok: true });
  }
  // 전파왕 숫자: ?ref=코드 → 그 코드의 이번 달 숫자와 순위만(다른 사람 것은 안 줘요). ?refall=달 → 코드별 숫자(PC 순위표용)
  if (q.ref !== undefined || q.refall !== undefined) {
    try {
      const m = /^\d{4}-\d{2}$/.test(String(q.m || q.refall || '')) ? String(q.m || q.refall) : day.slice(0, 7);
      const r = await fetch(SB + '/rest/v1/push_sent?select=k&k=like.' + encodeURIComponent('ref:' + m + ':*') + '&limit=20000', { headers: H });
      const rows = await r.json(), cnt = {};
      (Array.isArray(rows) ? rows : []).forEach(x => { const c = String(x.k).split(':')[2]; if (c) cnt[c] = (cnt[c] || 0) + 1; });
      if (q.refall !== undefined) return res.status(200).json({ m, cnt });
      const c = String(q.ref || ''), n = cnt[c] || 0, rank = n ? 1 + Object.values(cnt).filter(v => v > n).length : 0;
      return res.status(200).json({ m, n, rank, of: Object.keys(cnt).length });
    } catch (e) { return res.status(200).json({ error: true }); }
  }
  if (q.count !== undefined) {
    try {
      const n = async like => { const r = await fetch(SB + '/rest/v1/push_sent?select=k&k=like.' + like, { headers: { ...H, Prefer: 'count=exact', Range: '0-0' } }); const t = String(r.headers.get('content-range') || '').split('/')[1]; if (!/^\d+$/.test(t || '')) throw 0; return +t; };
      let home = null, homeTotal = null; try { home = await n('home:' + day + ':*'); homeTotal = await n('home:*'); } catch (e) {}
      return res.status(200).json({ today: await n('visit:' + day + ':*'), total: await n('visit:*'), home, homeTotal });
    } catch (e) { return res.status(200).json({ error: true }); }
  }
  try {
    const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=v:data->visit,pm:data->pmsg,pr:data->praise', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    const j = await r.json(), v = (j[0] && j[0].v) || {}, out = {};
    // 목사님 말씀: 목사님이 「🌐 홈페이지에도 보이기」를 켠 말씀 중 가장 최근 것 하나만(2026-12-22)
    try { const pm = (Array.isArray(j[0] && j[0].pm) ? j[0].pm : []).find(x => x && x.web === true && x.title); if (pm) out.pm = { title: String(pm.title).slice(0, 80), text: String(pm.body || '').slice(0, 1500), verse: String(pm.verse || '').slice(0, 300), ref: String(pm.refLabel || '').slice(0, 40), date: String(pm.date || '').slice(0, 10) }; } catch (e) {}
    // 예배 찬양: 찬양팀이 성도앱 「🎵 찬양 듣기」에 올린 것 중 오늘 이후 것만(제목·유튜브 번호만, 올린 사람 이름은 안 보내요) (2026-12-22)
    try {
      const ORD = ['주일 낮예배', '오후 다음세대 예배', '금요기도회', '성탄 예배', '송구영신 예배'], sv = x => (typeof x.svc === 'string' && x.svc) || '주일 낮예배';
      const P = (Array.isArray(j[0] && j[0].pr) ? j[0].pr : []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || '')) && x.date >= day && Array.isArray(x.items) && x.items.length);
      P.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : ORD.indexOf(sv(a)) - ORD.indexOf(sv(b)));
      out.praise = P.slice(0, 3).map(x => ({ date: x.date, svc: sv(x).slice(0, 20), items: x.items.slice(0, 12).map(it => ({ t: String((it && it.t) || '').replace(/\(참고 영상\)/g, '').trim().slice(0, 80), id: /^[\w-]{11}$/.test(String((it && it.id) || '')) ? it.id : '' })).filter(it => it.t) })).filter(x => x.items.length);
    } catch (e) {}
    TEXT.forEach(k => { if (typeof v[k] === 'string') out[k] = v[k].slice(0, 1500); });
    // 인스타: @아이디 또는 instagram.com 주소만 받아서 아이디만 뽑아 안전한 주소로 다시 만들어요
    const ig = String(v.insta || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
    if (/^[A-Za-z0-9._]{1,30}$/.test(ig)) out.insta = 'https://www.instagram.com/' + ig + '/';
    if (okUrl(v.photo)) out.photo = v.photo;
    out.pics = (Array.isArray(v.pics) ? v.pics : []).filter(okUrl).slice(0, 6);
    res.status(200).json(out);
  } catch (e) { res.status(200).json({ pics: [] }); }
};
