// 찬양 제목으로 유튜브 영상 찾기 (API 키 없이). 피아버전(F.I.A) 우선, 다음은 아이자야씩스티원. 하루 캐시
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
function parse(html) {
  const out = [], re = /"videoRenderer":\{"videoId":"([\w-]{11})"[\s\S]*?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;
  let m; while ((m = re.exec(html)) && out.length < 12) { let t = m[2]; try { t = JSON.parse('"' + t + '"'); } catch (_) {} if (!out.some(x => x.id === m[1])) out.push({ id: m[1], title: t }); }
  return out;
}
const norm = s => String(s || '').toLowerCase().replace(/[\s\[\]()<>【】.,!?'"~\-+&|·]/g, '');
module.exports = async (req, res) => {
  const q = String((req.query || {}).q || '').trim().slice(0, 80), pref = String((req.query || {}).p || '피아버전');
  const out = { q, id: null, title: '', list: [] };
  if (!q) { res.status(400).json(out); return; }
  try {
    const tries = [`${q} ${pref}`, `${q} 아이자야씩스티원`, `${q} F.I.A`, `${q} 찬양`];
    for (const s of tries) {
      const r = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(s) + '&hl=ko&gl=KR', { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9', Cookie: 'CONSENT=YES+1' } });
      const L = parse(await r.text());
      if (!out.list.length) out.list = L.slice(0, 5);
      const k = norm(q).slice(0, 6);
      const fia = L.find(x => /피아|f\.?i\.?a/i.test(x.title) && norm(x.title).includes(k));
      const any = L.find(x => norm(x.title).includes(k));
      const iz = L.find(x => /아이자야|isaiah\s*6\s*(ty)?\s*(one|1)/i.test(x.title) && norm(x.title).includes(k));
      const pick = fia || iz || (s === tries[tries.length - 1] ? (any || L[0]) : null);
      if (pick) { out.id = pick.id; out.title = pick.title; out.fia = !!fia; out.iz = !fia && !!iz; break; }
    }
  } catch (e) { out.error = String(e && e.message || e); }
  res.setHeader('Cache-Control', out.id ? 'public, s-maxage=86400, stale-while-revalidate=86400' : 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(JSON.stringify(out));
};
