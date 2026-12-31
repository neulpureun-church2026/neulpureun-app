// 교회(안산 상록구 수암동 근처) 오늘 날씨 — Open-Meteo(무료, 열쇠 필요 없음), 10분 캐시
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=37.33&longitude=126.85&current=weather_code,temperature_2m,is_day,rain,showers,snowfall&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=1';
module.exports = async (req, res) => {
  try {
    const r = await fetch(URL);
    if (!r.ok) throw new Error('weather ' + r.status);
    const j = await r.json();
    const c = j.current || {}, d = j.daily || {};
    // 추운 날 예보 모델이 눈을 「비」로 내려줄 때가 있어요 → 여기서 눈으로 바꿔 보내요(앱·홈페이지가 예전 화면이어도 바로 맞게)
    const temp = Math.round(c.temperature_2m), min = Math.round((d.temperature_2m_min || [])[0]);
    const sn = c.snowfall || 0, rn = (c.rain || 0) + (c.showers || 0);
    let code = c.weather_code;
    const rainy = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
    if (rainy && ((sn > 0 && sn * 10 >= rn) || temp <= 2 || (temp <= 3 && min <= -3))) code = 71;
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=600');
    res.status(200).json({
      code, raw: c.weather_code, sn: c.snowfall || 0, rn: (c.rain || 0) + (c.showers || 0), temp: Math.round(c.temperature_2m), day: c.is_day === 1,
      max: Math.round((d.temperature_2m_max || [])[0]), min: Math.round((d.temperature_2m_min || [])[0]),
      pop: (d.precipitation_probability_max || [])[0] ?? null, t: c.time || ''
    });
  } catch (e) {
    res.setHeader('Cache-Control', 's-maxage=300');
    res.status(200).json({ code: null, err: String(e.message || e) });
  }
};
