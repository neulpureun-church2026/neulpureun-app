// 성경 읽어 주기: 개역개정(대한성서공회 허락, 침례 표기) 한 절씩 구글 AI 음성으로 읽기
// 만든 음성은 Supabase Storage('photos' 버킷의 tts/ 폴더)에 저장 → 새로 배포해도 다시 만들지 않음
// (CDN 저장분은 배포할 때마다 비워져서 창고가 따로 필요해요. 폴더를 지우면 다음에 들을 때 다시 만들어요.)
// 필요: Vercel 환경변수 GOOGLE_TTS_KEY (Google Cloud Text-to-Speech API 키)
const B = require('./_gae.json'); // [[책이름, [[절...]...]]...]
const VOICES = { m: 'ko-KR-Chirp3-HD-Charon', m2: 'ko-KR-Chirp3-HD-Orus', m3: 'ko-KR-Chirp3-HD-Iapetus', m4: 'ko-KR-Chirp3-HD-Algenib', f: 'ko-KR-Chirp3-HD-Aoede' };
const RATE = { m2: 0.92, m3: 0.9, m4: 0.92 }; // 성경 낭독은 조금 천천히
const crypto = require('crypto');
const SB = 'https://qxsuzijipgtbnveyhukb.supabase.co';
const KEY = (require('fs').readFileSync(require('path').join(__dirname, '..', 'config.js'), 'utf8').match(/key:\s*"([^"]+)"/) || [])[1];
// 파일 이름은 서버 비밀값으로 섞어서 밖에서 추측할 수 없게
const fileName = id => 'tts/' + crypto.createHmac('sha256', process.env.VAPID_SEED || process.env.GOOGLE_TTS_KEY || '').update(id).digest('hex') + '.mp3';
async function load(path) {
  try { const r = await fetch(`${SB}/storage/v1/object/public/photos/${path}`); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; } catch (_) { return null; }
}
async function store(path, buf) {
  try {
    const r = await fetch(`${SB}/storage/v1/object/photos/${path}`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'audio/mpeg' }, body: buf });
    return r.ok ? '' : r.status + ' ' + (await r.text()).slice(0, 200);
  } catch (e) { return String(e && e.message || e); }
}
const audio = (res, buf, from) => {
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  res.setHeader('X-Tts', from);
  res.status(200).send(buf);
};
const say = t => String(t)
  .replace(/(\d+)\s*[~∼〜\-–—]\s*(\d+)/g, '$1에서 $2')
  .replace(/[~∼〜]/g, ' ').replace(/[()\[\]「」『』]/g, ' ').replace(/\s+/g, ' ').trim();
module.exports = async (req, res) => {
  const q = req.query || {}, key = process.env.GOOGLE_TTS_KEY;
  if (q.check) { // 열쇠와 음성 창고가 되는지 확인
    res.setHeader('Cache-Control', 'no-store');
    const p = fileName('check'), err = (await load(p)) ? '' : await store(p, Buffer.from('ID3check'));
    res.status(200).json({ ok: !!key, store: !err && !!(await load(p)), error: err || undefined }); return;
  }
  if (!key) { res.status(503).send('no key'); return; }
  const b = +q.b, c = +q.c, book = B[b];
  let text = null;
  if (book && book[1][c]) text = q.v === 't' ? `${book[0]} ${c + 1}장` : book[1][c][+q.v];
  if (!text) { res.status(404).send('not found'); return; }
  const vc = VOICES[q.vc] ? q.vc : 'm', name = VOICES[vc];
  const path = fileName([vc, b, c, q.v === 't' ? 't' : +q.v, say(text)].join('|'));
  const saved = await load(path);
  if (saved) { audio(res, saved, 'stored'); return; }
  try {
    const call = ac => fetch('https://texttospeech.googleapis.com/v1/text:synthesize?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text: say(text) }, voice: { languageCode: 'ko-KR', name }, audioConfig: ac })
    });
    let r = await call(RATE[vc] ? { audioEncoding: 'MP3', speakingRate: RATE[vc] } : { audioEncoding: 'MP3' });
    if (!r.ok && RATE[vc]) r = await call({ audioEncoding: 'MP3' }); // 속도 조절이 안 되는 목소리면 기본 속도로
    const j = await r.json();
    if (!r.ok || !j.audioContent) { res.setHeader('Cache-Control', 'no-store'); res.status(502).json({ error: (j.error && j.error.message) || 'tts failed' }); return; }
    const buf = Buffer.from(j.audioContent, 'base64');
    await store(path, buf);
    audio(res, buf, 'new');
  } catch (e) { res.setHeader('Cache-Control', 'no-store'); res.status(500).json({ error: String(e && e.message || e) }); }
};
