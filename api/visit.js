// 우리교회 둘러 보기·교회 홈페이지: 저장된 자료 중 공개용(visit) 칸만 골라서 내려줘요. 다른 자료는 보내지 않아요.
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
const TEXT = ['hello', 'helloName', 'dress', 'parking', 'kids', 'lunch', 'phone', 'moreTitle', 'more', 'invite'];
const okUrl = u => typeof u === 'string' && u.startsWith(SB + '/storage/v1/object/public/photos/');
// 로그인한 운영 관리자·담임목사님 기기인지 확인(2026-12-24): 앱이 보낸 로그인 표(Authorization)로 서버 함수 is_admin·my_acct를 불러요.
// 이름·순위가 든 자료(?refall, ?clicks)는 이 확인이 통과해야만 내려줘요. 함수가 없거나 오류면 막아요.
async function isAdm(req) {
  const a = String((req.headers && req.headers.authorization) || '');
  if (!/^Bearer eyJ[\w.-]+$/.test(a)) return false;
  const call = async n => { const r = await fetch(SB + '/rest/v1/rpc/' + n, { method: 'POST', headers: { apikey: KEY, Authorization: a, 'Content-Type': 'application/json' }, body: '{}' }); return r.ok ? r.json() : null; };
  try { const [ad, ac] = await Promise.all([call('is_admin'), call('my_acct')]); return ad === true || ac === 'u0' || ac === 'u1'; } catch (_) { return false; }
}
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
  // 앱 없는 기기용 주보 보기(2026-12-28 집사님): QR로 들어온 분에게 주보 한 장을 내려요. 성도 생일(bday)은 빼고, 악보 그림(score·other)은 그 주보 날짜 당일(한국 시간)에만 보내요.
  if (q.paper !== undefined) {
    try {
      const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=pp:data->papers,bp:data->bulPics', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
      const j = await r.json(), L = (Array.isArray(j[0] && j[0].pp) ? j[0].pp : []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.d || '')) && x.D && typeof x.D === 'object');
      const BL = (Array.isArray(j[0] && j[0].bp) ? j[0].bp : []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.d || '')) && Array.isArray(x.urls));
      if (!L.length && !BL.length) return res.status(200).json({ none: true });
      const want = /^\d{4}-\d{2}-\d{2}$/.test(String(q.d || '')) ? String(q.d) : '';
      // 앱 없는 기기는 그 주보 날짜 당일(한국 시간)에만 봐요(집사님 2026-12-28). 다른 날은 주보 내용을 안 보내고 다음 날짜만 알려 줘요.
      // 열어 두는 시간(한국 시간, 집사님 2026-12-28): 주일·성탄은 오전 10시~오후 2시, 송구영신(12/31)은 저녁 8시~자정. 시간이 지나면 같은 날이어도 닫아요.
      const kn = new Date(Date.now() + 9 * 3600e3), hm = kn.getUTCHours() * 60 + kn.getUTCMinutes();
      const WIN = day.slice(5) === '12-31' ? [1200, 1440, '저녁 8시~자정'] : [600, 840, '오전 10시~오후 2시'];
      const svcDay = new Date(day + 'T00:00:00Z').getUTCDay() === 0 || ['12-25', '12-31'].includes(day.slice(5)); // 주일·성탄·송구영신에만 열어요 (집사님 2026-12-28: 평일에는 성도도 안 보이게)
      const inWin = svcDay && hm >= WIN[0] && hm < WIN[1];
      if (q.probe !== undefined) return res.status(200).json({ open: inWin && (L.some(x => x.d === day) || BL.some(x => x.d === day)), w: WIN[2] });
      const p = inWin ? L.find(x => x.d === day && (!want || want === day)) : null;
      // 사진으로 올린 한 장짜리 주보·순서지(bulPics)도 당일에만 보여요(집사님 2026-12-28).
      const bp = inWin ? BL.find(x => x.d === day && (!want || want === day)) : null;
      const pics = bp ? bp.urls.filter(u => typeof u === 'string' && /^https:\/\//.test(u)).slice(0, 6) : [];
      if (!p && !pics.length) { const nx = [...L, ...BL].map(x => x.d).filter(d => d > day).sort()[0]; return res.status(200).json({ off: true, next: nx || '', w: WIN[2] }); }
      if (!p) return res.status(200).json({ d: day, pics, t: bp.t });
      const D = { ...p.D }; delete D.bday;
      return res.status(200).json({ d: p.d, D, color: p.color, t: p.t, pics });
    } catch (e) { return res.status(200).json({ error: true }); }
  }
  // 홈페이지(home.html) 방문: 기기마다 만든 임의 번호만 하루 한 번 'home:날짜:번호'로 적어요. 이름은 받지 않아요.
  if (q.hp !== undefined) {
    try { if (/^[a-z0-9]{8,20}$/.test(String(q.hp))) await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ k: 'home:' + day + ':' + q.hp }) }); } catch (e) {}
    return res.status(200).json({ ok: true });
  }
  // 홈페이지에서 누른 것(2026-12-23): '날짜 · 종류 · 기기 임의 번호'를 하루 한 번만 적어요. 이름은 받지 않고, 정해 둔 종류만 받아요.
  const CK = ['video', 'pm', 'vid', 'yt', 'times', 'sermon', 'first', 'about', 'come', 'ask', 'newfam', 'asksend', 'tel', 'map', 'login', 'bible', 'prsapp', 'praise', 'insta', 'photo'];
  if (q.hc !== undefined) {
    try { if (/^[a-z0-9]{8,20}$/.test(String(q.hc)) && CK.includes(String(q.t))) await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ k: 'hck:' + day + ':' + q.t + ':' + q.hc }) }); } catch (e) {}
    return res.status(200).json({ ok: true });
  }
  // ?clicks=1 → 종류별 '누른 사람 수'(오늘 / 최근 7일 / 최근 30일). 숫자만 내려줘요.
  if (q.clicks !== undefined) {
    if (!(await isAdm(req))) return res.status(403).json({ e: 'forbidden' });
    try {
      const ago = n => new Date(Date.now() + 9 * 3600e3 - n * 864e5).toISOString().slice(0, 10), d7 = ago(6), d30 = ago(29);
      const out = { day, today: {}, d7: {}, d30: {} }, who = { today: new Set(), d7: new Set(), d30: new Set() }, add = (o, t) => { o[t] = (o[t] || 0) + 1; };
      for (const ym of [...new Set([day.slice(0, 7), d30.slice(0, 7)])]) for (let pg = 0; pg < 20; pg++) {
        const r = await fetch(SB + '/rest/v1/push_sent?select=k&k=like.' + encodeURIComponent('hck:' + ym + '-*') + '&order=k&limit=1000&offset=' + pg * 1000, { headers: H });
        const rows = await r.json(); if (!Array.isArray(rows)) throw 0;
        rows.forEach(x => { const a = String(x.k).split(':'), d = a[1], t = a[2], id = a[3]; if (!CK.includes(t) || !d || d < d30 || d > day) return; add(out.d30, t); who.d30.add(id); if (d >= d7) { add(out.d7, t); who.d7.add(id); } if (d === day) { add(out.today, t); who.today.add(id); } });
        if (rows.length < 1000) break;
      }
      out.people = { today: who.today.size, d7: who.d7.size, d30: who.d30.size };
      return res.status(200).json(out);
    } catch (e) { return res.status(200).json({ error: true }); }
  }
  // 초대장에 보낸 분 이름(2026-12-24): ?inv=코드 → 그 코드의 성도가 앱에서 이름을 보이게 둔 때에만 '보일 이름' 한 줄만 줘요.
  // 앱이 S.refName[코드] 에 적어 둔 글자만 읽어요(끄면 빈 글자). 다른 자료는 안 보내고, 코드가 없거나 꺼져 있으면 빈 답이에요.
  if (q.inv !== undefined) {
    try {
      const c = String(q.inv || '');
      if (!/^[a-z0-9]{5,8}$/.test(c)) return res.status(200).json({});
      const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=n:data->refName', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
      const j = await r.json(), m = (Array.isArray(j) && j[0] && j[0].n && typeof j[0].n === 'object') ? j[0].n : {};
      const by = Object.prototype.hasOwnProperty.call(m, c) && typeof m[c] === 'string' ? m[c].replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, 20) : '';
      return res.status(200).json(by ? { by } : {});
    } catch (e) { return res.status(200).json({}); }
  }
  // 전파왕 숫자: ?ref=코드 → 그 코드의 이번 달 숫자와 순위만(다른 사람 것은 안 줘요). ?refall=달 → 코드별 숫자(PC 순위표용)
  if (q.ref !== undefined || q.refall !== undefined) {
    if (q.refall !== undefined && !(await isAdm(req))) return res.status(403).json({ e: 'forbidden' });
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
    const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=v:data->visit,pm:data->pmsg,pr:data->praise,sp:data->spVids,hs:data->hpSerm,sm:data->sumry,pu:data->popups', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    const j = await r.json(), v = (j[0] && j[0].v) || {}, out = {};
    // 목사님 말씀: 목사님이 「🌐 홈페이지에도 보이기」를 켠 말씀 중 가장 최근 것 하나만(2026-12-22)
    try { const pm = (Array.isArray(j[0] && j[0].pm) ? j[0].pm : []).find(x => x && x.web === true && x.title); if (pm) out.pm = { title: String(pm.title).slice(0, 80), text: String(pm.body || '').slice(0, 4000), verse: String(pm.verse || '').slice(0, 300), ref: String(pm.refLabel || '').slice(0, 40), date: String(pm.date || '').slice(0, 10) }; } catch (e) {}
    // 예배 찬양: 찬양팀이 성도앱 「🎵 찬양 듣기」에 올린 것 중 오늘 이후 것만(제목·유튜브 번호만, 올린 사람 이름은 안 보내요) (2026-12-22)
    try {
      const ORD = ['주일 낮예배', '오후 다음세대 예배', '금요기도회', '성탄 예배', '송구영신 예배'], sv = x => (typeof x.svc === 'string' && x.svc) || '주일 낮예배';
      const P = (Array.isArray(j[0] && j[0].pr) ? j[0].pr : []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || '')) && x.date >= day && Array.isArray(x.items) && x.items.length);
      P.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : ORD.indexOf(sv(a)) - ORD.indexOf(sv(b)));
      out.praise = P.slice(0, 3).map(x => ({ date: x.date, svc: sv(x).slice(0, 20), items: x.items.slice(0, 12).map(it => ({ t: String((it && it.t) || '').replace(/\(참고 영상\)/g, '').trim().slice(0, 80), id: /^[\w-]{11}$/.test(String((it && it.id) || '')) ? it.id : '' })).filter(it => it.t) })).filter(x => x.items.length);
    } catch (e) {}
    // 특송: 올릴 때 「🌐 홈페이지에도 보이기」를 켠 것만, 최신 30개(유튜브 번호·날짜·예배만, 부른 분 이름은 안 보냄) (2026-12-28)
    try {
      const SPN = { sun: '주일오전예배', sunpm: '주일 오후 다음세대 예배', wed: '수요저녁예배', fri: '금요기도회', dawn: '새벽기도회', xmas: '성탄 예배', eve: '송구영신 예배' };
      out.sp = (Array.isArray(j[0] && j[0].sp) ? j[0].sp : []).filter(x => x && x.web !== false && /^[\w-]{11}$/.test(String(x.id || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(x.d || ''))).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0).slice(0, 100).map(x => ({ id: x.id, d: x.d, svc: SPN[x.svc] || '' }));
    } catch (e) {}
    // 홈페이지 전용 주일 설교: 집사님·목사님이 붙여 넣은 일부 공개 영상만, 최신 30개(번호·날짜·제목만) (2026-12-28)
    try {
      out.hs = (Array.isArray(j[0] && j[0].hs) ? j[0].hs : []).filter(x => x && /^[\w-]{11}$/.test(String(x.id || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(x.d || ''))).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0).slice(0, 30).map(x => ({ id: x.id, d: x.d, t: String(x.t || '').replace(/[<>]/g, '').trim().slice(0, 60) }));
    } catch (e) {}
    // 설교 요약 카드: 「홈페이지에도 보이기」가 켜진 것만, 최신 40개(본문·제목·설명) (2026-12-28)
    try {
      const SM = j[0] && j[0].sm && typeof j[0].sm === 'object' ? j[0].sm : {}, c = (t, n) => String(t || '').replace(/[<>]/g, '').slice(0, n);
      out.sm = Object.keys(SM).filter(k => /^[\w-]{11}$/.test(k) && SM[k] && SM[k].web !== false).sort((a, b) => (SM[b].ts || 0) - (SM[a].ts || 0)).slice(0, 40).reduce((o, k) => { o[k] = { bb: c(SM[k].bb, 40), t: c(SM[k].t, 40), one: c(SM[k].one, 150) }; return o }, {});
    } catch (e) {}
    // 팝업 공지: 「교회 전체」로 올린 팝업(방 전용 아님) 중 오늘이 기간 안인 것만, 최대 3개(제목·글·사진·바로가기만) (2026-12-29 집사님: 송구영신 예배 팝업을 홈페이지에도)
    try {
      const hs = u => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) && u.length < 600) ? u : '', c = (t, n) => String(t || '').replace(/[<>]/g, '').slice(0, n);
      out.pop = (Array.isArray(j[0] && j[0].pu) ? j[0].pu : []).filter(x => x && !x.gid && x.web !== false && /^\d{4}-\d{2}-\d{2}$/.test(String(x.from || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(x.to || '')) && x.from <= day && day <= x.to && (x.title || x.text || hs(x.img)))
        .sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(0, 3).map(x => ({ id: String(x.id || '').replace(/[^\w-]/g, '').slice(0, 20), t: c(x.title, 80), b: c(x.text, 600), img: hs(x.img), l: hs(x.link), to: x.to })).filter(x => x.id);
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
