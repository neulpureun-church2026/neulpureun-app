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
const DATE = /\(\s*(?:20)?\d\d\s*[\/.\-]\s*\d\d?\s*[\/.\-]\s*\d\d?\s*\)/;
// 유튜브 RSS는 가끔 404가 나요 → 업로드 목록 RSS, 채널 화면 순서로 다시 시도
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
function parsePage(html, all) { // 보통은 제목에 날짜가 있는 영상만
  const out = [], re = /"(?:videoId|contentId)":"([\w-]{11})"[\s\S]{0,4000}?"title":\{(?:"runs":\[\{"text"|"content"|"simpleText"):"((?:[^"\\]|\\.)*)"/g;
  let m; while ((m = re.exec(html)) && out.length < 40) { let t = m[2]; try { t = JSON.parse('"' + t + '"'); } catch (_) {} if ((all || DATE.test(t)) && !out.some(x => x.id === m[1])) out.push({ id: m[1], title: t, published: '' }); }
  return out;
}
const get = async u => { const r = await fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9', Cookie: 'CONSENT=YES+1' } }); return r.ok ? r.text() : ''; };
// 성도앱 전용(?mem=1): 확인된 성도 기기(Supabase my_acct)만 일부 공개 영상까지 받아요. 홈페이지는 공개만 (2026-12-22)
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
async function member(req) {
  const h = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
  const jwt = (h.match(/^Bearer\s+([\w.-]{20,})$/) || [])[1]; if (!jwt) return false;
  try { const r = await fetch(SB + '/rest/v1/rpc/my_acct', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' }, body: '{}' }); if (!r.ok) return false; const v = await r.json(); return typeof v === 'string' && v.length > 0; } catch (e) { return false; }
}
module.exports = async (req, res) => {
  if (req.query && req.query.mem !== undefined) {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (!(await member(req))) return res.status(200).send(JSON.stringify({ videos: [], mem: false }));
    try { const L = await require('./ytapi.js').ytOwnUploads(); return res.status(200).send(JSON.stringify({ videos: L || [], mem: true, from: L ? 'account' : 'none' })); }
    catch (e) { return res.status(200).send(JSON.stringify({ videos: [], mem: true, error: String(e && e.message || e).slice(0, 80) })); }
  }
  const out = { videos: [], checked: new Date().toISOString() };
  const feeds = [
    ['feed', `https://www.youtube.com/feeds/videos.xml?channel_id=${CH}`],
    ['uploads', `https://www.youtube.com/feeds/videos.xml?playlist_id=UU${CH.slice(2)}`]
  ];
  for (const [from, url] of feeds) {
    try { const L = parse(await get(url)).slice(0, 15); if (L.length) { out.videos = L; out.from = from; break; } }
    catch (e) { out.error = String(e && e.message || e); }
  }
  if (!out.videos.length) { // 채널 화면: 일반 동영상(주일예배)과 생방송 탭을 합쳐요
    const all = !!(req.query && req.query.debug), seen = new Map();
    for (const tab of ['videos', 'streams']) {
      try { const L = parsePage(await get(`https://www.youtube.com/channel/${CH}/${tab}`), all); if (all) out[tab] = L.slice(0, 8).map(v => v.title); L.filter(v => DATE.test(v.title)).forEach(v => seen.set(v.id, v)); }
      catch (e) { out.error = String(e && e.message || e); }
    }
    out.videos = [...seen.values()]; if (out.videos.length) out.from = 'page';
  }
  // 빈 목록은 저장해 두지 않아요 (다음에 바로 다시 시도)
  res.setHeader('Cache-Control', out.videos.length ? 'public, s-maxage=600, stale-while-revalidate=300' : 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).send(JSON.stringify(out));
};
module.exports.parse = parse;
