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
// 유튜브 RSS는 가끔 404가 나요 → 업로드 목록 RSS, 채널 화면 순서로 다시 시도
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
function parsePage(html) { // 제목에 (yy/mm/dd) 날짜가 있는 영상만
  const out = [], re = /"(?:videoId|contentId)":"([\w-]{11})"[\s\S]{0,4000}?"title":\{(?:"runs":\[\{"text"|"content"|"simpleText"):"((?:[^"\\]|\\.)*)"/g;
  let m; while ((m = re.exec(html)) && out.length < 30) { let t = m[2]; try { t = JSON.parse('"' + t + '"'); } catch (_) {} if (/\(\d\d\/\d\d\/\d\d\)/.test(t) && !out.some(x => x.id === m[1])) out.push({ id: m[1], title: t, published: '' }); }
  return out;
}
const get = async u => { const r = await fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9', Cookie: 'CONSENT=YES+1' } }); return r.ok ? r.text() : ''; };
module.exports = async (req, res) => {
  const out = { videos: [], checked: new Date().toISOString() };
  const tries = [
    ['feed', `https://www.youtube.com/feeds/videos.xml?channel_id=${CH}`, x => parse(x).slice(0, 15)],
    ['uploads', `https://www.youtube.com/feeds/videos.xml?playlist_id=UU${CH.slice(2)}`, x => parse(x).slice(0, 15)],
    ['streams', `https://www.youtube.com/channel/${CH}/streams`, parsePage],
    ['videos', `https://www.youtube.com/channel/${CH}/videos`, parsePage]
  ];
  for (const [from, url, read] of tries) {
    try { const L = read(await get(url)); if (L.length) { out.videos = L; out.from = from; break; } }
    catch (e) { out.error = String(e && e.message || e); }
  }
  // 빈 목록은 저장해 두지 않아요 (다음에 바로 다시 시도)
  res.setHeader('Cache-Control', out.videos.length ? 'public, s-maxage=600, stale-while-revalidate=300' : 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(JSON.stringify(out));
};
module.exports.parse = parse;
