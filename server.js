'use strict';

const path = require('path');
const express = require('express');
const { getRouter } = require('stremio-addon-sdk');
const addonInterface = require('./addon');
const { SUBTITLES_DIR, scanCatalogue, getBaseUrl } = require('./lib/subtitles');

const app = express();
const PORT = process.env.PORT || 7000;

// Stremio needs CORS on every addon response.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  next();
});

// Addon logo (used by the manifest and Stremio's addon catalog).
app.use(express.static(path.join(__dirname, 'public')));

// The .srt files themselves. The addon JSON points Stremio at these URLs.
app.use(
  '/files',
  express.static(SUBTITLES_DIR, {
    setHeaders(res) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
    },
  })
);

app.get('/health', (req, res) => res.json({ ok: true, subtitles: scanCatalogue() }));

app.get('/catalogue.json', (req, res) => res.json({ titles: scanCatalogue() }));

app.get('/', (req, res) => {
  const base = getBaseUrl();
  const manifestUrl = `${base}/manifest.json`;
  const titles = scanCatalogue();
  const list = titles.length
    ? titles.map((t) => `<li><code>${t.imdb}</code> — ${t.count} subtitle file(s)</li>`).join('')
    : '<li>No subtitles yet. Add .srt files under subtitles/&lt;imdb-id&gt;/</li>';

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kurdish Subtitles — Stremio addon</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6}
code{background:#eee;padding:2px 6px;border-radius:4px;word-break:break-all}
a.btn{display:inline-block;background:#5b2ee5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600}</style>
</head><body>
<h1>Kurdish Subtitles</h1>
<p>A Stremio addon with Kurdish (Badini / Sorani) subtitles for movies and series.</p>
<p><a class="btn" href="stremio://${manifestUrl.replace(/^https?:\/\//, '')}">Install in Stremio</a></p>
<p>Or copy this address into Stremio's search bar:</p>
<p><code>${manifestUrl}</code></p>
<h2>Available now</h2>
<ul>${list}</ul>
</body></html>`);
});

// Stremio addon routes: /manifest.json and /subtitles/{type}/{id}.json
app.use(getRouter(addonInterface));

app.listen(PORT, () => {
  const base = getBaseUrl();
  console.log('');
  console.log('  Kurdish Subtitles addon is running.');
  console.log('');
  console.log(`  Install in Stremio with this address:`);
  console.log(`  ${base}/manifest.json`);
  console.log('');
  console.log('  In Stremio: paste that address into the search bar at the top,');
  console.log('  press Enter, then click Install.');
  console.log('');
  console.log('  Keep this window open while you watch. Press Ctrl+C to stop.');
  console.log('');
});
