export default async function handler(req, res) {
  const vpsUrl = req.query.url;
  const path = req.query.path || '/health';

  if (!vpsUrl) return res.status(400).json({ error: 'url parameter required' });

  // Hanya izinkan path tertentu
  if (!['/health', '/qr', '/groups', '/sources', '/templates'].includes(path)) return res.status(400).json({ error: 'invalid path' });

  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(`${vpsUrl}${path}`, { signal: ctrl.signal });
    const data = await r.json();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(data);
  } catch (e) {
    res.status(502).json({ error: 'VPS tidak merespons', detail: e.message });
  }
}
