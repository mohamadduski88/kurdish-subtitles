'use strict';

/**
 * Build the Cloudflare Worker bundle (fallback public host, no card needed).
 * Generates cloudflare/src/catalogue.json and copies subtitle files +
 * logo into cloudflare/public/ (served as Worker static assets).
 *
 * Usage: node tools/build-cloudflare.js
 */

const fs = require('fs');
const path = require('path');
const { SUBTITLES_DIR, scanCatalogue } = require('../lib/subtitles');

const ROOT = path.join(__dirname, '..');
const CF = path.join(ROOT, 'cloudflare');
const SRC = path.join(CF, 'src');
const PUBLIC = path.join(CF, 'public');

function variantOf(file) {
  if (/\.badini\.srt$/i.test(file)) return { variant: 'badini', label: 'Kurdish - Badini' };
  if (/\.sorani\.srt$/i.test(file)) return { variant: 'sorani', label: 'Kurdish - Sorani' };
  return { variant: 'kurdish', label: 'Kurdish' };
}

function main() {
  fs.rmSync(PUBLIC, { recursive: true, force: true });
  fs.mkdirSync(path.join(PUBLIC, 'files'), { recursive: true });
  fs.mkdirSync(SRC, { recursive: true });

  const videos = {}; // "movie:tt1254207" | "series:tt0903747:1:1" | "series:kitsu:4242:1" -> [{id,path,label}]
  const byImdbEpisode = {}; // imdb -> "s:e" -> [{file, variant, label}]

  const addVideo = (key, folder, file, subIdBase) => {
    const { variant, label } = variantOf(file);
    const destDir = path.join(PUBLIC, 'files', folder);
    fs.mkdirSync(destDir, { recursive: true });
    fs.copyFileSync(path.join(SUBTITLES_DIR, folder, file), path.join(destDir, file));
    if (!videos[key]) videos[key] = [];
    if (!videos[key].some((s) => s.path === `/files/${folder}/${file}`)) {
      videos[key].push({ id: `${subIdBase}-${variant}`, path: `/files/${folder}/${file}`, label });
    }
  };

  for (const { imdb: folder, files } of scanCatalogue()) {
    for (const file of files) {
      const seriesMatch = file.match(/^S(\d+)E(\d+)/i);
      const animeMatch = file.match(/^E(\d+)/i);
      if (/^movie/i.test(file) || file.toLowerCase().startsWith(folder.toLowerCase())) {
        addVideo(`movie:${folder}`, folder, file, folder);
      } else if (seriesMatch) {
        const season = parseInt(seriesMatch[1], 10);
        const episode = parseInt(seriesMatch[2], 10);
        addVideo(`series:${folder}:${season}:${episode}`, folder, file, `${folder}:${season}:${episode}`);
        if (!byImdbEpisode[folder]) byImdbEpisode[folder] = {};
        const k = `${season}:${episode}`;
        if (!byImdbEpisode[folder][k]) byImdbEpisode[folder][k] = [];
        byImdbEpisode[folder][k].push(file);
      } else if (animeMatch && folder.startsWith('kitsu-')) {
        const kitsuId = folder.replace('kitsu-', '');
        const episode = parseInt(animeMatch[1], 10);
        addVideo(`series:kitsu:${kitsuId}:${episode}`, folder, file, `kitsu:${kitsuId}:${episode}`);
      }
    }
  }

  // Kitsu anime mapping expansion (kitsu id -> imdb season).
  const kitsuMapPath = path.join(SUBTITLES_DIR, 'kitsu-map.json');
  if (fs.existsSync(kitsuMapPath)) {
    const map = JSON.parse(fs.readFileSync(kitsuMapPath, 'utf8'));
    for (const [kitsuId, target] of Object.entries(map)) {
      const imdb = typeof target === 'string' ? target : target.imdb;
      const season = typeof target === 'string' ? 1 : target.season || 1;
      const eps = byImdbEpisode[imdb] || {};
      for (const [k, files] of Object.entries(eps)) {
        const [s, e] = k.split(':').map(Number);
        if (s !== season) continue;
        for (const file of files) {
          addVideo(`series:kitsu:${kitsuId}:${e}`, imdb, file, `kitsu:${kitsuId}:${e}`);
        }
      }
    }
  }

  fs.writeFileSync(path.join(SRC, 'catalogue.json'), JSON.stringify({ videos }, null, 2));
  const logoSrc = path.join(ROOT, 'public', 'logo.png');
  if (fs.existsSync(logoSrc)) fs.copyFileSync(logoSrc, path.join(PUBLIC, 'logo.png'));

  console.log(`Cloudflare bundle built: ${Object.keys(videos).length} video response(s).`);
  console.log('Deploy with: cd cloudflare && npx wrangler deploy');
}

main();
