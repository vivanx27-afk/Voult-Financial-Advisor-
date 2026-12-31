const { sendJson } = require('../lib/auth');

const INDICES = [
  { id: 'nifty',  name: 'NIFTY 50',  exchange: 'NSE',  region: 'India', flag: 'IN', symbol: '^NSEI',  tz: 'Asia/Kolkata' },
  { id: 'sensex', name: 'SENSEX',    exchange: 'BSE',  region: 'India', flag: 'IN', symbol: '^BSESN', tz: 'Asia/Kolkata' },
  { id: 'dow',    name: 'Dow Jones', exchange: 'DJIA', region: 'US',    flag: 'US', symbol: '^DJI',   tz: 'America/New_York' },
  { id: 'nasdaq', name: 'Nasdaq',    exchange: 'IXIC', region: 'US',    flag: 'US', symbol: '^IXIC',  tz: 'America/New_York' },
];

const RANGE_MAP = {
  '1d':  { yahooRange: '1d',  interval: '5m',  ttlMs: 60000 },
  '5d':  { yahooRange: '5d',  interval: '30m', ttlMs: 180000 },
  '1mo': { yahooRange: '1mo', interval: '1d',  ttlMs: 300000 },
};

const cache = new Map();

function downsample(points, maxCount) {
  if (points.length <= maxCount) return points;
  const step = (points.length - 1) / (maxCount - 1);
  const out = [];
  for (let i = 0; i < maxCount; i++) {
    out.push(points[Math.round(i * step)]);
  }
  return out;
}

async function fetchIndex(def, cfg) {
  const hosts = ['query2.finance.yahoo.com', 'query1.finance.yahoo.com'];
  let res = null;
  let lastErr = null;
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(def.symbol)}?range=${cfg.yahooRange}&interval=${cfg.interval}&includePrePost=false`;
      const attempt = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(7500),
      });
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastErr = new Error(`${def.symbol} HTTP ${attempt.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  if (!res) throw lastErr || new Error(`${def.symbol} fetch failed`);
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`${def.symbol} empty result`);

  const meta = result.meta || {};
  const extractPoints = (resObj) => {
    const timestamps = Array.isArray(resObj.timestamp) ? resObj.timestamp : [];
    const quotes = resObj.indicators?.quote?.[0] || {};
    const closes = Array.isArray(quotes.close) ? quotes.close : [];
    const out = [];
    for (let i = 0; i < timestamps.length; i++) {
      const p = closes[i];
      if (typeof p === 'number' && Number.isFinite(p)) {
        out.push({ t: timestamps[i], p: Math.round(p * 100) / 100 });
      }
    }
    return out;
  };

  let points = extractPoints(result);
  let activeMeta = meta;
  let isFallbackSession = false;

  // Before/right after the opening bell (e.g. 9:15 AM IST), 1d has < 6 points.
  // Fetch the last 5d at 5m/15m and keep the most recent full trading day's curve.
  if (cfg.yahooRange === '1d' && points.length < 6) {
    try {
      const fbUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(def.symbol)}?range=5d&interval=15m&includePrePost=false`;
      const fbRes = await fetch(fbUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(7500),
      });
      if (fbRes.ok) {
        const fbData = await fbRes.json();
        const fbResult = fbData?.chart?.result?.[0];
        if (fbResult) {
          const allPts = extractPoints(fbResult);
          if (allPts.length) {
            const byDay = new Map();
            for (const pt of allPts) {
              const dk = new Date(pt.t * 1000).toLocaleDateString('en-CA', { timeZone: def.tz });
              if (!byDay.has(dk)) byDay.set(dk, []);
              byDay.get(dk).push(pt);
            }
            const days = Array.from(byDay.keys()).sort();
            let chosenDay = days[days.length - 1];
            // If today only has 1-2 ticks, use the previous completed session
            if (byDay.get(chosenDay).length < 6 && days.length > 1) {
              chosenDay = days[days.length - 2];
            }
            const chosenPts = byDay.get(chosenDay) || [];
            if (chosenPts.length >= 6) {
              points = chosenPts;
              activeMeta = fbResult.meta || meta;
              isFallbackSession = true;
            }
          }
        }
      }
    } catch {
      // Keep original result if fallback fails
    }
  }

  const lastPoint = points.length ? points[points.length - 1] : null;
  const price = isFallbackSession && lastPoint
    ? lastPoint.p
    : (Number.isFinite(meta.regularMarketPrice)
      ? meta.regularMarketPrice
      : lastPoint ? lastPoint.p : null);
  if (price === null) throw new Error(`${def.symbol} missing price`);

  const baseClose = isFallbackSession
    ? (points[0] ? points[0].p : price)
    : cfg.yahooRange === '1d'
      ? (Number.isFinite(activeMeta.chartPreviousClose) ? activeMeta.chartPreviousClose : activeMeta.previousClose)
      : (Number.isFinite(activeMeta.chartPreviousClose) ? activeMeta.chartPreviousClose : (points[0] ? points[0].p : price));
  const prevClose = Number.isFinite(baseClose) ? baseClose : price;
  const change = price - prevClose;
  const changePct = prevClose ? (change / prevClose) * 100 : 0;

  let high = !isFallbackSession && Number.isFinite(meta.regularMarketDayHigh) && cfg.yahooRange === '1d' ? meta.regularMarketDayHigh : null;
  let low = !isFallbackSession && Number.isFinite(meta.regularMarketDayLow) && cfg.yahooRange === '1d' ? meta.regularMarketDayLow : null;
  if (high === null || low === null) {
    const vals = points.map((pt) => pt.p);
    if (vals.length) {
      high = Math.max(...vals);
      low = Math.min(...vals);
    }
  }

  const open = points.length ? points[0].p : prevClose;
  const sessionTs = lastPoint ? lastPoint.t * 1000 : Date.now();
  const sessionDate = new Date(sessionTs).toLocaleDateString('en-CA', { timeZone: def.tz });

  return {
    id: def.id,
    name: def.name,
    exchange: def.exchange,
    region: def.region,
    flag: def.flag,
    symbol: def.symbol,
    tz: def.tz,
    price: Math.round(price * 100) / 100,
    prevClose: Math.round(prevClose * 100) / 100,
    change: Math.round(change * 100) / 100,
    changePct: Math.round(changePct * 100) / 100,
    open: Math.round(open * 100) / 100,
    high: high !== null ? Math.round(high * 100) / 100 : null,
    low: low !== null ? Math.round(low * 100) / 100 : null,
    sessionDate,
    isFallbackSession,
    points: downsample(points, 88),
  };
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  let rangeKey = '1d';
  try {
    const parsed = new URL(req.url || '/api/markets', 'http://localhost');
    const r = (parsed.searchParams.get('range') || '1d').toLowerCase();
    if (RANGE_MAP[r]) rangeKey = r;
  } catch {
    rangeKey = '1d';
  }
  const cfg = RANGE_MAP[rangeKey];

  const cached = cache.get(rangeKey);
  if (cached && Date.now() - cached.t < cfg.ttlMs) {
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    return sendJson(res, 200, cached.payload);
  }

  try {
    const settled = await Promise.allSettled(INDICES.map((def) => fetchIndex(def, cfg)));
    const markets = settled
      .filter((s) => s.status === 'fulfilled')
      .map((s) => s.value);

    if (!markets.length) {
      throw new Error('All market feeds unavailable');
    }

    const payload = {
      status: 'ok',
      range: rangeKey,
      updatedAt: new Date().toISOString(),
      markets,
    };
    cache.set(rangeKey, { t: Date.now(), payload });

    const sMaxAge = rangeKey === '1d' ? 60 : 180;
    res.setHeader('Cache-Control', `s-maxage=${sMaxAge}, stale-while-revalidate=120`);
    return sendJson(res, 200, payload);
  } catch (err) {
    console.error('markets:', err && err.message ? err.message : err);
    return sendJson(res, 502, { status: 'error', error: 'Market data unavailable right now.' });
  }
};
