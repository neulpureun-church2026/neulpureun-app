// 우리교회 둘러 보기: 저장된 자료 중 공개용(visit) 칸만 골라서 내려줘요. 다른 자료는 보내지 않아요.
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
const TEXT = ['hello', 'helloName', 'dress', 'parking', 'kids', 'lunch', 'phone', 'moreTitle', 'more'];
const okUrl = u => typeof u === 'string' && u.startsWith(SB + '/storage/v1/object/public/photos/');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // 방문 수: 이름 없이 기기마다 만든 임의 번호만 하루 한 번 push_sent 표에 적어요.
  const q = req.query || {}, H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (q.hit !== undefined) {
    try {
      if (/^[a-z0-9]{8,20}$/.test(String(q.hit))) await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ k: 'visit:' + day + ':' + q.hit }) });
    } catch (e) {}
    return res.status(200).json({ ok: true });
  }
  if (q.count !== undefined) {
    try {
      const n = async like => { const r = await fetch(SB + '/rest/v1/push_sent?select=k&k=like.' + like, { headers: { ...H, Prefer: 'count=exact', Range: '0-0' } }); const t = String(r.headers.get('content-range') || '').split('/')[1]; if (!/^\d+$/.test(t || '')) throw 0; return +t; };
      return res.status(200).json({ today: await n('visit:' + day + ':*'), total: await n('visit:*') });
    } catch (e) { return res.status(200).json({ error: true }); }
  }
  try {
    const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=v:data->visit', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    const j = await r.json(), v = (j[0] && j[0].v) || {}, out = {};
    TEXT.forEach(k => { if (typeof v[k] === 'string') out[k] = v[k].slice(0, 1500); });
    if (okUrl(v.photo)) out.photo = v.photo;
    out.pics = (Array.isArray(v.pics) ? v.pics : []).filter(okUrl).slice(0, 6);
    res.status(200).json(out);
  } catch (e) { res.status(200).json({ pics: [] }); }
};
