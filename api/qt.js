// 성서유니온 '오늘의 묵상'에서 매일성경 제목·본문 범위·찬송 번호 읽기 (6시간 캐시)
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36';
const strip = h => h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
function parse(html) {
  const t = strip(html);
  const m = t.match(/매일성경\s*(\d{4})\.(\d{2})\.(\d{2})\s*\([^)]*\)\s*(.{1,60}?)\s*본문\s*:\s*([가-힣0-9 ]+?)\s*\([A-Za-z0-9 ]+\)\s*([\d:]+)\s*-\s*([\d:]+)\s*찬송가\s*(\d+)\s*장/);
  if (!m) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, title: m[4].trim(), book: m[5].trim(), from: m[6], to: m[7], hymn: +m[8] };
}
module.exports = async (req, res) => {
  const q = req.query || {};
  const out = { ok: false, checked: new Date().toISOString() };
  const urls = ['https://sum.su.or.kr:8888/bible/today', 'https://sum.su.or.kr:8888/bible/today/' ];
  for (const u of urls) {
    try {
      const r = await fetch(u + (q.d ? `?base_de=${encodeURIComponent(q.d)}` : ''), { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' }, redirect: 'follow' });
      const html = await r.text();
      const p = parse(html);
      if (q.debug) { const t = strip(html); const i = t.indexOf('찬송'); out.debug = (out.debug || []).concat([{ u, status: r.status, len: html.length, around: i >= 0 ? t.slice(Math.max(0, i - 300), i + 80) : t.slice(0, 400), forms: (html.match(/<form[\s\S]{0,300}/gi) || []).slice(0, 2), dates: (html.match(/[\w]*(?:date|_de|day)[\w]*=/gi) || []).slice(0, 15), ajax: (html.match(/(?:url\s*:\s*|\$\.(?:get|post|ajax)\(\s*)['"][^'"]+['"]/g) || []).slice(0, 10) }]); }
      if (p) { Object.assign(out, p, { ok: true }); break; }
    } catch (e) { out.error = String(e && e.message || e); }
  }
  res.setHeader('Cache-Control', q.debug ? 'no-store' : 'public, s-maxage=21600, stale-while-revalidate=3600');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(JSON.stringify(out));
};
module.exports.parse = parse;
