// 성경 읽어 주기: 개역개정(대한성서공회 허락, 침례 표기) 한 절씩 구글 AI 음성으로 읽기
// 같은 절은 CDN에 1년 저장 → 한 번 만든 음성은 다시 돈이 들지 않음
// 필요: Vercel 환경변수 GOOGLE_TTS_KEY (Google Cloud Text-to-Speech API 키)
const B = require('./_gae.json'); // [[책이름, [[절...]...]]...]
const VOICES = { m: 'ko-KR-Chirp3-HD-Charon', m2: 'ko-KR-Chirp3-HD-Orus', m3: 'ko-KR-Chirp3-HD-Iapetus', m4: 'ko-KR-Chirp3-HD-Algenib', f: 'ko-KR-Chirp3-HD-Aoede' };
const RATE = { m2: 0.92, m3: 0.9, m4: 0.92 }; // 성경 낭독은 조금 천천히
const say = t => String(t)
  .replace(/(\d+)\s*[~∼〜\-–—]\s*(\d+)/g, '$1에서 $2')
  .replace(/[~∼〜]/g, ' ').replace(/[()\[\]「」『』]/g, ' ').replace(/\s+/g, ' ').trim();
module.exports = async (req, res) => {
  const q = req.query || {}, key = process.env.GOOGLE_TTS_KEY;
  if (q.check) { res.setHeader('Cache-Control', 'no-store'); res.status(200).json({ ok: !!key }); return; }
  if (!key) { res.status(503).send('no key'); return; }
  const b = +q.b, c = +q.c, book = B[b];
  let text = null;
  if (book && book[1][c]) text = q.v === 't' ? `${book[0]} ${c + 1}장` : book[1][c][+q.v];
  if (!text) { res.status(404).send('not found'); return; }
  const name = VOICES[q.vc] || VOICES.m;
  try {
    const call = ac => fetch('https://texttospeech.googleapis.com/v1/text:synthesize?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text: say(text) }, voice: { languageCode: 'ko-KR', name }, audioConfig: ac })
    });
    let r = await call(RATE[q.vc] ? { audioEncoding: 'MP3', speakingRate: RATE[q.vc] } : { audioEncoding: 'MP3' });
    if (!r.ok && RATE[q.vc]) r = await call({ audioEncoding: 'MP3' }); // 속도 조절이 안 되는 목소리면 기본 속도로
    const j = await r.json();
    if (!r.ok || !j.audioContent) { res.setHeader('Cache-Control', 'no-store'); res.status(502).json({ error: (j.error && j.error.message) || 'tts failed' }); return; }
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.status(200).send(Buffer.from(j.audioContent, 'base64'));
  } catch (e) { res.setHeader('Cache-Control', 'no-store'); res.status(500).json({ error: String(e && e.message || e) }); }
};
