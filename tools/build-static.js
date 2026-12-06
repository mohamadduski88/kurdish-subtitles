'use strict';

/**
 * Export a static version of the addon for GitHub Pages (free hosting that
 * works on phone, tablet and PC — no server to keep running).
 *
 * Usage:
 *   STATIC_BASE_URL=https://YOURNAME.github.io/kurdish-subtitles node tools/build-static.js
 *
 * Output: dist-static/ — push that folder's contents to a GitHub repo with
 * Pages enabled, then install in Stremio from:
 *   https://YOURNAME.github.io/kurdish-subtitles/manifest.json
 */

const fs = require('fs');
const path = require('path');
const { SUBTITLES_DIR, scanCatalogue } = require('../lib/subtitles');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-static');

function main() {
  const base = (process.env.STATIC_BASE_URL || '').replace(/\/+$/, '');
  if (!base || !/^https:\/\//.test(base)) {
    console.error('Set STATIC_BASE_URL to your GitHub Pages address first. Example:');
    console.error('  STATIC_BASE_URL=https://mohamadduski88.github.io/kurdish-subtitles node tools/build-static.js');
    process.exit(1);
  }

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  // Manifest (same shape as the Node addon).
  const manifest = {
    id: 'com.mohamad.kurdish.subtitles',
    version: '1.0.0',
    name: 'Kurdish Subtitles',
    description: 'Kurdish (Badini / Sorani) subtitles for movies and series, translated by Mohamad.',
    logo: `${base}/logo.png`,
    background: `${base}/logo.png`,
    resources: ['subtitles'],
    types: ['movie', 'series'],
    idPrefixes: ['tt', 'kitsu:'],
    catalogs: [],
  };
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  // Bypass Jekyll processing on GitHub Pages (keeps every file, incl. colon-named JSON).
  fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
  const logoSrc = path.join(ROOT, 'public', 'logo.png');
  if (fs.existsSync(logoSrc)) fs.copyFileSync(logoSrc, path.join(OUT, 'logo.png'));

  const labelFor = (file) =>
    file.includes('.badini.') ? 'Kurdish - Badini' : file.includes('.sorani.') ? 'Kurdish - Sorani' : 'Kurdish';

  const catalogue = scanCatalogue();
  let jsonCount = 0;

  for (const title of catalogue) {
    // Copy the .srt files.
    const filesDir = path.join(OUT, 'files', title.imdb);
    fs.mkdirSync(filesDir, { recursive: true });
    for (const file of title.files) {
      fs.copyFileSync(path.join(SUBTITLES_DIR, title.imdb, file), path.join(filesDir, file));
    }

    // Group files by video id and write one subtitles JSON per video.
    const byVideo = new Map();
    for (const file of title.files) {
      let videoId;
      let type;
      const ep = file.match(/^S(\d+)E(\d+)(?:\.(?:badini|sorani))?\.srt$/i);
      if (ep) {
        videoId = `${title.imdb}:${parseInt(ep[1], 10)}:${parseInt(ep[2], 10)}`;
        type = 'series';
      } else {
        videoId = title.imdb;
        type = 'movie';
      }
      if (!byVideo.has(videoId)) byVideo.set(videoId, { type, subtitles: [] });
      byVideo.get(videoId).subtitles.push({
        id: `${videoId}-${file}`,
        url: `${base}/files/${title.imdb}/${encodeURIComponent(file)}`,
        lang: 'kur',
        label: labelFor(file),
      });
    }

    for (const [videoId, entry] of byVideo) {
      const dir = path.join(OUT, 'subtitles', entry.type);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${videoId}.json`), JSON.stringify({ subtitles: entry.subtitles }, null, 2));
      jsonCount++;
    }
  }

  // Anime: expand kitsu-map.json into kitsu video-id responses.
  let kitsuMap = {};
  try {
    kitsuMap = JSON.parse(fs.readFileSync(path.join(SUBTITLES_DIR, 'kitsu-map.json'), 'utf8'));
  } catch {}
  for (const [kitsuId, mapped] of Object.entries(kitsuMap)) {
    const imdb = typeof mapped === 'string' ? mapped : mapped.imdb;
    const season = typeof mapped === 'string' ? 1 : mapped.season || 1;
    const title = catalogue.find((t) => t.imdb === imdb);
    if (!title) continue;
    const byEpisode = new Map();
    for (const file of title.files) {
      const ep = file.match(/^S(\d+)E(\d+)(?:\.(?:badini|sorani))?\.srt$/i);
      if (!ep || parseInt(ep[1], 10) !== season) continue;
      const episode = parseInt(ep[2], 10);
      if (!byEpisode.has(episode)) byEpisode.set(episode, []);
      byEpisode.get(episode).push({
        id: `kitsu:${kitsuId}:${episode}-${file}`,
        url: `${base}/files/${imdb}/${encodeURIComponent(file)}`,
        lang: 'kur',
        label: labelFor(file),
      });
    }
    const dir = path.join(OUT, 'subtitles', 'series');
    fs.mkdirSync(dir, { recursive: true });
    for (const [episode, subtitles] of byEpisode) {
      fs.writeFileSync(path.join(dir, `kitsu:${kitsuId}:${episode}.json`), JSON.stringify({ subtitles }, null, 2));
      jsonCount++;
    }
  }

  // Landing page.
  fs.writeFileSync(
    path.join(OUT, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kurdish Subtitles — Stremio addon</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6}
code{background:#eee;padding:2px 6px;border-radius:4px;word-break:break-all}
a.btn{display:inline-block;background:#5b2ee5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600}</style>
</head><body><h1>Kurdish Subtitles</h1>
<p>Kurdish (Badini / Sorani) subtitles for Stremio.</p>
<p><a class="btn" href="stremio://${base.replace(/^https?:\/\//, '')}/manifest.json">Install in Stremio</a></p>
<p>Or paste this into Stremio's search bar:</p><p><code>${base}/manifest.json</code></p>
</body></html>`
  );

  console.log(`Static addon built in dist-static/ (${jsonCount} subtitle response(s), ${catalogue.length} title(s)).`);
  console.log(`Install address: ${base}/manifest.json`);
}

main();
