const { sendJson } = require('../lib/auth');

const RSS_URL = 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms';
const tag = (xml, name) =>
  ((xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`)) || [])[1] || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .trim();

let cache = { t: 0, items: [] };

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    if (Date.now() - cache.t > 600000 || !cache.items.length) {
      const upstream = await fetch(RSS_URL, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) throw new Error(`RSS HTTP ${upstream.status}`);
      const xml = await upstream.text();
      const items = xml
        .split('<item>')
        .slice(1, 9)
        .map((chunk) => {
          const pub = tag(chunk, 'pubDate');
          return {
            title: tag(chunk, 'title'),
            description: tag(chunk, 'description'),
            link: tag(chunk, 'link'),
            pubDate: pub ? new Date(pub).toLocaleDateString('en-CA') : '',
          };
        })
        .filter((item) => item.link.startsWith('https://'));

      if (!items.length) throw new Error('empty feed');
      cache = { t: Date.now(), items };
    }

    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300');
    return sendJson(res, 200, { status: 'ok', items: cache.items });
  } catch (err) {
    console.error('news:', err && err.message ? err.message : err);
    return sendJson(res, 502, { status: 'error' });
  }
};
