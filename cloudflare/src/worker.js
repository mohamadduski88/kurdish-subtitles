import catalogue from './catalogue.json';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

function manifest(origin) {
  return {
    id: 'com.mohamad.kurdish.subtitles',
    version: '1.0.0',
    name: 'Kurdish Subtitles',
    description: 'Kurdish (Badini / Sorani) subtitles for movies and series, translated by Mohamad.',
    logo: `${origin}/logo.png`,
    background: `${origin}/logo.png`,
    resources: ['subtitles'],
    types: ['movie', 'series'],
    idPrefixes: ['tt', 'kitsu:'],
    catalogs: [],
  };
}

function landing(origin) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kurdish Subtitles - Stremio Addon</title>
<style>
  body{font-family:system-ui,sans-serif;background:#0f0f17;color:#eee;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
  .card{max-width:520px;padding:32px;text-align:center}
  h1{font-size:28px;margin:16px 0 8px} p{color:#b9b9c9;line-height:1.5}
  a.btn{display:inline-block;margin-top:18px;background:#7c3aed;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600}
  code{background:#1c1c2a;padding:2px 6px;border-radius:6px;word-break:break-all}
  img{width:96px;height:96px}
</style></head><body><div class="card">
<img src="/logo.png" alt="Kurdish Subtitles logo">
<h1>Kurdish Subtitles</h1>
<p>Kurdish (Badini / Sorani) subtitles for movies and series in Stremio, translated by Mohamad.</p>
<p>Install address:<br><code>${origin}/manifest.json</code></p>
<a class="btn" href="stremio://${origin.replace(/^https?:\/\//, '')}/manifest.json">Install in Stremio</a>
</div></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...CORS } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const pathname = decodeURIComponent(url.pathname);

    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });

    if (pathname === '/') return landing(origin);
    if (pathname === '/manifest.json') return json(manifest(origin));
    if (pathname === '/health') return json({ ok: true, addon: 'kurdish-subtitles', videos: Object.keys(catalogue.videos).length });
    if (pathname === '/catalogue.json') return json(catalogue);

    // Stremio subtitles protocol:
    //   /subtitles/{type}/{videoId}.json
    //   /subtitles/{type}/{videoId}/{extra}.json
    const subMatch = pathname.match(/^\/subtitles\/(movie|series)\/(.+?)(?:\/[^/]+)?\.json$/);
    if (subMatch) {
      const [, type, videoId] = subMatch;
      const found = catalogue.videos[`${type}:${videoId}`] || [];
      const subtitles = found.map((s) => ({
        id: s.id,
        url: `${origin}${s.path}`,
        lang: 'kur',
        label: s.label,
      }));
      return json({ subtitles });
    }

    // Static assets: subtitle files + logo.
    if (pathname.startsWith('/files/') || pathname === '/logo.png') {
      const assetRes = await env.ASSETS.fetch(request);
      const headers = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
      if (pathname.endsWith('.srt')) headers.set('Content-Type', 'text/plain; charset=utf-8');
      return new Response(assetRes.body, { status: assetRes.status, headers });
    }

    return json({ error: 'Not found' }, 404);
  },
};
