// 우리교회 둘러 보기: 저장된 자료 중 공개용(visit) 칸만 골라서 내려줘요. 다른 자료는 보내지 않아요.
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
const TEXT = ['hello', 'helloName', 'dress', 'parking', 'kids', 'lunch', 'phone', 'moreTitle', 'more'];
const okUrl = u => typeof u === 'string' && u.startsWith(SB + '/storage/v1/object/public/photos/');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=v:data->visit', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    const j = await r.json(), v = (j[0] && j[0].v) || {}, out = {};
    TEXT.forEach(k => { if (typeof v[k] === 'string') out[k] = v[k].slice(0, 1500); });
    if (okUrl(v.photo)) out.photo = v.photo;
    out.pics = (Array.isArray(v.pics) ? v.pics : []).filter(okUrl).slice(0, 6);
    res.status(200).json(out);
  } catch (e) { res.status(200).json({ pics: [] }); }
};
