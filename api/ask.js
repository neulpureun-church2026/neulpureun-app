// 홈페이지 문의하기(2026-12-22): home.html 「문의하기」 → web_ask 표(sql/ask.sql). 서버 열쇠로만 넣고, 목사님·집사님 기기만 읽어요.
// 스팸 막기: 숨은 칸(web)·3초 안에 보내기 거절·같은 곳(IP)에서 2분에 한 번·하루 30개까지. IP는 그대로 저장하지 않고 섞은 값만 잠깐 써요.
const crypto = require('crypto');
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co';
const SK = process.env.SUPABASE_SERVICE_KEY || '';
const H = SK.startsWith('eyJ') ? { apikey: SK, Authorization: 'Bearer ' + SK } : { apikey: SK };
const KINDS = ['예배·시간 안내', '처음 방문·새가족', '상담·기도 요청', '기타'];
const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
async function once(k) {
  const r = await fetch(SB + '/rest/v1/push_sent', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation,resolution=ignore-duplicates' }, body: JSON.stringify({ k }) });
  if (!r.ok) return false; const j = await r.json(); return Array.isArray(j) && j.length > 0;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!SK) return res.status(200).json({ ok: false, why: 'server' });
  let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b) } catch (e) { b = {} } }
  if (clean(b.web)) return res.status(200).json({ ok: true }); // 숨은 칸을 채운 것은 기계 → 받은 척만
  const kind = KINDS.includes(b.kind) ? b.kind : '기타', name = clean(b.name).slice(0, 30), contact = clean(b.contact).slice(0, 40), body = clean(b.body).slice(0, 2000);
  const st = Number(b.st) || 0;
  if (!st || Date.now() - st < 3000) return res.status(200).json({ ok: false, why: 'fast' });
  if (body.length < 5) return res.status(200).json({ ok: false, why: 'short' });
  if ((name || contact) && b.agree !== true) return res.status(200).json({ ok: false, why: 'agree' });
  if ((body.match(/https?:\/\//gi) || []).length > 2) return res.status(200).json({ ok: false, why: 'spam' });
  try {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '0';
    const ih = crypto.createHash('sha256').update('npc-ask|' + ip).digest('hex').slice(0, 16);
    if (!(await once('askip|' + ih + '|' + Math.floor(Date.now() / 120000)))) return res.status(200).json({ ok: false, why: 'wait' });
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const c = await fetch(SB + '/rest/v1/web_ask?select=id&created_at=gte.' + encodeURIComponent(day + 'T00:00:00+09:00'), { headers: { ...H, Prefer: 'count=exact', Range: '0-0' } });
    const n = +(String(c.headers.get('content-range') || '').split('/')[1] || 0);
    if (n >= 30) return res.status(200).json({ ok: false, why: 'many' });
    const r = await fetch(SB + '/rest/v1/web_ask', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ kind, name: name || null, contact: contact || null, body, agree: !!(name || contact) }) });
    if (!r.ok) return res.status(200).json({ ok: false, why: 'save' });
    const j = await r.json(), id = Array.isArray(j) && j[0] && j[0].id;
    if (id) { try { await fetch('https://' + req.headers.host + '/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'ask', id: String(id) }) }); } catch (e) {} }
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(200).json({ ok: false, why: 'save' }); }
};
