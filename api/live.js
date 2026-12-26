// 늘푸른교회 유튜브 채널이 지금 라이브 중인지 확인 (API 키 없이, 60초 캐시)
const CH = 'UCajaGZFHIIVx7akKz_Mf_2g';
function parse(html) {
  const vd = (html.match(/\\?"videoDetails\\?":\{\\?"videoId\\?":\\?"([\w-]{11})/) || [])[1] || (html.match(/\\?"currentVideoEndpoint\\?":\{[^}]*?\\?"videoId\\?":\\?"([\w-]{11})/) || [])[1];
  const og = (html.match(/<meta property="og:url" content="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/) || [])[1];
  const canon = (html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/) || [])[1];
  const id = vd || og || canon || null;
  const liveNow = /"isLiveNow":true/.test(html) || /"isLive":true/.test(html);
  const upcoming = /"isUpcoming":true/.test(html);
  const title = ((html.match(/<meta name="title" content="([^"]*)"/) || html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return { live: !!(liveNow && !upcoming && (id || /twoColumnWatchNextResults/.test(html))), id, title };
}
module.exports = async (req, res) => {
  let out = { live: false, id: null, title: '', checked: new Date().toISOString() };
  try {
    const pub = !!(req.query && req.query.pub); /* 홈페이지용: 공개 방송만(교회 계정으로 찾는 일부 공개 방송은 건너뜀) */
    const own = pub ? null : await require('./ytapi.js').ytOwnLive();
    if (own && own.live) { Object.assign(out, own, { via: 'account' }); res.setHeader('Cache-Control', 'public, s-maxage=30'); res.setHeader('Content-Type', 'application/json; charset=utf-8'); return res.status(200).send(JSON.stringify(out)); }
    if (own && own.err) out.acctErr = own.err;
    const r = await fetch(`https://www.youtube.com/channel/${CH}/live`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language': 'ko-KR,ko;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' },
      redirect: 'follow'
    });
    const html = await r.text();
    Object.assign(out, parse(html));
    if (req.query && req.query.debug) out.debug = { status: r.status, url: r.url, len: html.length, consent: /consent\.youtube|before you continue/i.test(html), liveNow: (html.match(/"isLiveNow":(true|false)/) || [])[0] || null, isLive: (html.match(/"isLive":(true|false)/) || [])[0] || null, canon: (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || null, vid: (html.match(/"videoId":"([\w-]{11})"/) || [])[1] || null, liveBadge: /BADGE_STYLE_TYPE_LIVE_NOW|"LIVE"/.test(html), og: (html.match(/<meta property="og:url" content="([^"]+)"/) || [])[1] || null, vdIdx: html.indexOf('videoDetails'), around: (() => { const i = html.indexOf('"isLive":true'); return i < 0 ? null : html.slice(Math.max(0, i - 300), i + 40).replace(/[^\x20-\x7e]/g, '?'); })() };
  } catch (e) { out.error = String(e && e.message || e); }
  res.setHeader('Cache-Control', req.query && req.query.debug ? 'no-store' : 'public, s-maxage=60, stale-while-revalidate=30');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(JSON.stringify(out));
};
module.exports.parse = parse;
