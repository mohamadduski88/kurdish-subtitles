'use strict';

/**
 * Fetch English subtitles for a whole series (or a movie) from OpenSubtitles,
 * organised and ready to translate.
 *
 * Usage:
 *   node tools/fetch-english.js --imdb tt0903747
 *   node tools/fetch-english.js --imdb tt0903747 --seasons 1-2
 *   node tools/fetch-english.js --imdb tt1375666 --type movie
 *
 * Needs a free OpenSubtitles API key:
 *   1. Make a free account at https://www.opensubtitles.com
 *   2. Get an API key at https://www.opensubtitles.com/consumers
 *   3. Run:  OPENSUBTITLES_API_KEY=yourkey node tools/fetch-english.js --imdb tt0903747
 *
 * Optional (raises your daily download limit): OPENSUBTITLES_USERNAME and
 * OPENSUBTITLES_PASSWORD. Never put these in chat or in a public repo.
 *
 * Output: english/<imdb>/S01E01.en.srt ... plus a PACK.txt report.
 */

const fs = require('fs');
const path = require('path');

const API = 'https://api.opensubtitles.com/api/v1';
const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return args;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseSeasons(spec, available) {
  if (!spec) return available;
  const wanted = new Set();
  for (const part of String(spec).split(',')) {
    const range = part.trim().match(/^(\d+)-(\d+)$/);
    if (range) {
      for (let s = +range[1]; s <= +range[2]; s++) wanted.add(s);
    } else if (/^\d+$/.test(part.trim())) wanted.add(+part.trim());
  }
  return available.filter((s) => wanted.has(s));
}

async function getJson(url, headers) {
  const res = await fetch(url, { headers });
  if (res.status === 429) throw new Error('OpenSubtitles rate limit hit (429). Wait a while, then run again — already-downloaded episodes are skipped.');
  if (!res.ok) throw new Error(`Request failed: ${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

/** Episode list comes from Cinemeta (Stremio's free metadata service) — no key needed. */
async function getEpisodes(imdb) {
  const data = await getJson(`https://v3-cinemeta.strem.io/meta/series/${imdb}.json`, {});
  const meta = data && data.meta;
  if (!meta || !Array.isArray(meta.videos)) throw new Error(`Cinemeta has no episode list for ${imdb}. Check the IMDb id.`);
  return meta.videos
    .filter((v) => v.season > 0 && v.episode > 0)
    .map((v) => ({ season: v.season, episode: v.episode, title: v.title || '' }))
    .sort((a, b) => a.season - b.season || a.episode - b.episode);
}

async function login(headers) {
  const username = process.env.OPENSUBTITLES_USERNAME;
  const password = process.env.OPENSUBTITLES_PASSWORD;
  if (!username || !password) return null;
  const res = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    console.warn('OpenSubtitles login failed; continuing with the API key only (lower download limit).');
    return null;
  }
  const data = await res.json();
  return data.token || null;
}

function pickBest(results) {
  const items = (results && results.data) || [];
  if (!items.length) return null;
  const score = (item) => {
    const a = item.attributes || {};
    let s = a.download_count || 0;
    if (a.hearing_impaired) s -= 5000; // prefer clean dialogue over [sound] captions
    if (a.from_trusted) s += 2000;
    if (a.ai_translated || a.machine_translated) s -= 10000; // never translate from a machine translation
    return s;
  };
  return items.slice().sort((a, b) => score(b) - score(a))[0];
}

async function downloadOne(headers, imdbNumeric, ep) {
  const params = new URLSearchParams({
    languages: 'en',
    order_by: 'download_count',
    order_direction: 'desc',
  });
  if (ep) {
    params.set('parent_imdb_id', String(imdbNumeric));
    params.set('season_number', String(ep.season));
    params.set('episode_number', String(ep.episode));
    params.set('type', 'episode');
  } else {
    params.set('imdb_id', String(imdbNumeric));
    params.set('type', 'movie');
  }

  const results = await getJson(`${API}/subtitles?${params}`, headers);
  const best = pickBest(results);
  if (!best) return { ok: false, reason: 'no English subtitle found' };

  const file = (best.attributes.files || [])[0];
  if (!file) return { ok: false, reason: 'subtitle entry has no file' };

  const dlRes = await fetch(`${API}/download`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: file.file_id }),
  });
  if (dlRes.status === 429) throw new Error('OpenSubtitles download limit hit (429). Wait, then run again — finished episodes are skipped.');
  if (!dlRes.ok) return { ok: false, reason: `download request failed (${dlRes.status})` };
  const dl = await dlRes.json();
  if (!dl.link) return { ok: false, reason: 'no download link returned (daily limit may be reached)' };

  const subRes = await fetch(dl.link);
  if (!subRes.ok) return { ok: false, reason: `subtitle file download failed (${subRes.status})` };
  const text = await subRes.text();
  return { ok: true, text, release: best.attributes.release || file.file_name || '', remaining: dl.remaining };
}

async function main() {
  const args = parseArgs(process.argv);
  const imdb = String(args.imdb || '').trim();
  const type = args.type === 'movie' ? 'movie' : 'series';

  if (!/^tt\d+$/.test(imdb)) {
    console.error('Give me an IMDb id like tt0903747. Example: node tools/fetch-english.js --imdb tt0903747');
    process.exit(1);
  }

  const apiKey = process.env.OPENSUBTITLES_API_KEY;
  if (!apiKey) {
    console.error(
      [
        'No OpenSubtitles API key found.',
        '',
        'Get a free one (2 minutes):',
        '  1. Make a free account: https://www.opensubtitles.com',
        '  2. Create an API key:   https://www.opensubtitles.com/consumers',
        '  3. Run this again with the key in front:',
        `     OPENSUBTITLES_API_KEY=yourkey node tools/fetch-english.js --imdb ${imdb}`,
        '',
        'Keep the key private — do not send it in chat or put it in a public GitHub repo.',
      ].join('\n')
    );
    process.exit(1);
  }

  const headers = {
    'Api-Key': apiKey,
    'User-Agent': 'KurdishSubtitlesAddon v1.0.0',
    'Content-Type': 'application/json',
  };
  const token = await login(headers);
  if (token) headers.Authorization = `Bearer ${token}`;

  const outDir = path.join(ROOT, 'english', imdb);
  fs.mkdirSync(outDir, { recursive: true });
  const imdbNumeric = parseInt(imdb.replace('tt', ''), 10);

  const report = [`English subtitle pack for ${imdb} (${type})`, `Fetched: ${new Date().toISOString()}`, ''];

  if (type === 'movie') {
    const target = path.join(outDir, 'movie.en.srt');
    if (fs.existsSync(target)) {
      console.log('movie.en.srt already exists, skipping.');
      report.push('movie: already downloaded');
    } else {
      const r = await downloadOne(headers, imdbNumeric, null);
      if (r.ok) {
        fs.writeFileSync(target, r.text, 'utf8');
        console.log(`movie: downloaded (${r.release})`);
        report.push(`movie: OK (${r.release})`);
      } else {
        console.log(`movie: FAILED — ${r.reason}`);
        report.push(`movie: FAILED — ${r.reason}`);
      }
    }
  } else {
    const all = await getEpisodes(imdb);
    const seasonsAvailable = [...new Set(all.map((e) => e.season))];
    const seasons = parseSeasons(args.seasons, seasonsAvailable);
    const episodes = all.filter((e) => seasons.includes(e.season));
    console.log(`${imdb}: ${all.length} episodes in ${seasonsAvailable.length} season(s). Fetching seasons: ${seasons.join(', ')}`);

    let done = 0;
    let skipped = 0;
    const missing = [];
    for (const ep of episodes) {
      const name = `S${pad2(ep.season)}E${pad2(ep.episode)}.en.srt`;
      const target = path.join(outDir, name);
      if (fs.existsSync(target)) {
        skipped++;
        continue;
      }
      const r = await downloadOne(headers, imdbNumeric, ep);
      if (r.ok) {
        fs.writeFileSync(target, r.text, 'utf8');
        done++;
        console.log(`${name}: OK${r.remaining !== undefined ? ` (${r.remaining} downloads left today)` : ''}`);
        report.push(`${name}: OK (${r.release})`);
      } else {
        missing.push(name);
        console.log(`${name}: FAILED — ${r.reason}`);
        report.push(`${name}: FAILED — ${r.reason}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 350)); // be gentle with the API
    }
    report.push('', `Downloaded now: ${done}. Already had: ${skipped}. Missing: ${missing.length}${missing.length ? ' — ' + missing.join(', ') : ''}`);
    console.log(`\nDone. Downloaded ${done}, already had ${skipped}, missing ${missing.length}.`);
  }

  fs.writeFileSync(path.join(outDir, 'PACK.txt'), report.join('\n') + '\n', 'utf8');
  console.log(`\nEnglish pack is in: english/${imdb}/`);
  console.log('Next step: node tools/prepare-for-gemini.js --imdb ' + imdb + ' --dialect badini');
}

main().catch((err) => {
  console.error('\nStopped:', err.message);
  process.exit(1);
});
