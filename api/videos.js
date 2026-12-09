// 늘푸른교회 유튜브 채널 최신 영상 목록 (RSS, 10분 캐시)
const CH = 'UCajaGZFHIIVx7akKz_Mf_2g';
const un = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function parse(xml) {
  return xml.split('<entry>').slice(1).map(e => ({
    id: (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1],
    title: un((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1]),
    published: (e.match(/<published>([^<]+)<\/published>/) || [])[1] || ''
  })).filter(v => v.id);
}
module.exports = async (req, res) => {
  let out = { videos: [], checked: new Date().toISOString() };
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CH}`, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'ko-KR' } });
    out.videos = parse(await r.text()).slice(0, 15);
    if (req.query && req.query.debug) out.status = r.status;
  } catch (e) { out.error = String(e && e.message || e); }
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=300');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(JSON.stringify(out));
};
module.exports.parse = parse;
