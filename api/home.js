// 교회 홈페이지(www.neulpureunchurch.com/): home.html 에 목사님이 앱(둘러 보기)에서 고친 글을 미리 넣어서 보내요.
// 그래야 네이버·구글 검색 로봇(자바스크립트를 잘 안 돌리는 로봇 포함)이 인사말·안내 글을 읽을 수 있어요.
// 자료를 못 가져와도 기본 글을 넣어서 그대로 보내요(홈페이지가 멈추지 않게). 화면에서는 home.html 의 스크립트가 다시 최신 글로 채워요.
const fs = require('fs'), path = require('path');
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co', KEY = 'sb_publishable_4FQUx4h8X9666cQWHYGsmQ_qioXY11x';
const FALL = { hello: '샬롬.\n계절이 바뀌어도 시들지 않는 "늘푸른교회"를 꿈꾸며, 당신의 믿음과 삶이 늘푸른교회를 통해 날마다 푸르게 자라나길 소망합니다.\n하나님 안에서 참된 쉼과 회복을 누리며, 함께 걸어가는 믿음의 여정에 당신을 초대합니다.', dress: '편한 옷차림으로 오세요', parking: '주차는 교회로 전화해 주세요', kids: '주일 오후 1:30 다음세대 예배', lunch: '주일 예배 후 함께 식사해요', moreTitle: '새가족 안내', more: '주일 예배는 누구나 오실 수 있어요. 예배를 드려 보시고 원하시면 등록 카드를 써 주세요. 부담 갖지 마세요.' };
const FIC = { dress: '<path d="M8 3 4 6l2 4 2-1v12h8V9l2 1 2-4-4-3c0 2-2 3-4 3S8 5 8 3Z"/>', parking: '<path d="M5 17V11l2-5h10l2 5v6M5 17h14M5 17v2M19 17v2M7 13h1M16 13h1"/>', kids: '<circle cx="12" cy="9" r="5"/><path d="M10 9h.01M14 9h.01M10 11.5c1 .8 3 .8 4 0M8 20c1-3 2.5-4 4-4s3 1 4 4"/>', lunch: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10"/>' };
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let RAW = null;
function fill(html, v) {
  const T = k => { const x = typeof v[k] === 'string' ? v[k].trim().slice(0, 1500) : ''; return x || (v.__ok ? '' : FALL[k] || ''); };
  const rows = [['옷차림', 'dress'], ['주차', 'parking'], ['아이와 함께', 'kids'], ['점심', 'lunch']].filter(x => T(x[1]))
    .map(x => `<div class="fr"><svg class="ic" viewBox="0 0 24 24">${FIC[x[1]]}</svg><b>${x[0]}</b><span>${esc(T(x[1]))}</span></div>`).join('');
  return html
    .replace('<p id="helloT"></p>', `<p id="helloT">${esc(T('hello') || FALL.hello)}</p>`)
    .replace('<div id="firstRows"></div>', `<div id="firstRows">${rows}</div>`)
    .replace('<span id="moreT">새가족 안내</span>', `<span id="moreT">${esc(T('moreTitle') || FALL.moreTitle)}</span>`)
    .replace('<p id="moreP"></p>', `<p id="moreP">${esc(T('more'))}</p>`);
}
module.exports = async (req, res) => {
  try { RAW = RAW || fs.readFileSync(path.join(process.cwd(), 'home.html'), 'utf8'); }
  catch (e) { res.statusCode = 302; res.setHeader('Location', '/home.html'); return res.end(); }
  let v = {};
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(SB + '/rest/v1/app_state?id=eq.main&select=v:data->visit', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY }, signal: ctl.signal });
    clearTimeout(t); const j = await r.json(); if (Array.isArray(j) && j[0] && j[0].v && typeof j[0].v === 'object') v = Object.assign({}, j[0].v, { __ok: 1 });
  } catch (e) {}
  let html = RAW; try { html = fill(RAW, v); } catch (e) {}
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
  res.status(200).send(html);
};
