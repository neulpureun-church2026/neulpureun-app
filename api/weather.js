// 교회(안산 상록구 수암동 근처) 오늘 날씨 — Open-Meteo(무료, 열쇠 필요 없음), 30분 캐시
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=37.33&longitude=126.85&current=weather_code,temperature_2m,is_day,rain,showers,snowfall&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=1';
module.exports = async (req, res) => {
  try {
    const r = await fetch(URL);
    if (!r.ok) throw new Error('weather ' + r.status);
    const j = await r.json();
    const c = j.current || {}, d = j.daily || {};
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json({
      code: c.weather_code, sn: c.snowfall || 0, rn: (c.rain || 0) + (c.showers || 0), temp: Math.round(c.temperature_2m), day: c.is_day === 1,
      max: Math.round((d.temperature_2m_max || [])[0]), min: Math.round((d.temperature_2m_min || [])[0]),
      pop: (d.precipitation_probability_max || [])[0] ?? null, t: c.time || ''
    });
  } catch (e) {
    res.setHeader('Cache-Control', 's-maxage=300');
    res.status(200).json({ code: null, err: String(e.message || e) });
  }
};
