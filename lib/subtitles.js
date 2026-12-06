'use strict';

const fs = require('fs');
const path = require('path');

const SUBTITLES_DIR = path.join(__dirname, '..', 'subtitles');

const VARIANTS = [
  { suffix: '.badini', label: 'Kurdish - Badini' },
  { suffix: '.sorani', label: 'Kurdish - Sorani' },
  { suffix: '', label: 'Kurdish' },
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Parse a Stremio video id.
 * Movie:  tt1254207
 * Series: tt0903747:1:1   (imdb:season:episode)
 * Anime (Kitsu addon): kitsu:12345:3   (kitsu id:episode)
 *   Kitsu splits each anime season into its own entry, so kitsu-map.json
 *   maps a Kitsu id to { imdb, season }. Unmapped anime falls back to a
 *   subtitles/kitsu-<id>/ folder with E01.badini.srt style files.
 */
function loadKitsuMap() {
  try {
    return JSON.parse(fs.readFileSync(path.join(SUBTITLES_DIR, 'kitsu-map.json'), 'utf8'));
  } catch {
    return {};
  }
}

function parseVideoId(type, id) {
  if (!id || typeof id !== 'string') return null;
  const parts = id.split(':');

  if (parts[0] === 'kitsu') {
    const animeId = parts[1];
    const episode = parseInt(parts[2], 10);
    if (!animeId || Number.isNaN(episode)) return null;
    const mapped = loadKitsuMap()[animeId];
    if (mapped) {
      const imdb = typeof mapped === 'string' ? mapped : mapped.imdb;
      const season = typeof mapped === 'string' ? 1 : mapped.season || 1;
      if (/^tt\d+$/.test(imdb)) return { imdb, folder: imdb, season, episode, kind: 'series' };
    }
    return { imdb: null, folder: `kitsu-${animeId}`, season: 1, episode, kind: 'anime' };
  }

  const imdb = parts[0];
  if (!/^tt\d+$/.test(imdb)) return null;

  if (type === 'series' || parts.length >= 3) {
    const season = parseInt(parts[1], 10);
    const episode = parseInt(parts[2], 10);
    if (Number.isNaN(season) || Number.isNaN(episode)) return null;
    return { imdb, folder: imdb, season, episode, kind: 'series' };
  }
  return { imdb, folder: imdb, kind: 'movie' };
}

function candidateFiles(parsed) {
  const dir = path.join(SUBTITLES_DIR, parsed.folder);
  const candidates = [];

  if (parsed.kind === 'movie') {
    for (const v of VARIANTS) {
      candidates.push({ file: `movie${v.suffix}.srt`, label: v.label, variant: v.suffix.replace('.', '') || 'kurdish' });
      candidates.push({ file: `${parsed.imdb}${v.suffix}.srt`, label: v.label, variant: v.suffix.replace('.', '') || 'kurdish' });
    }
  } else if (parsed.kind === 'anime') {
    for (const v of VARIANTS) {
      candidates.push({ file: `E${pad2(parsed.episode)}${v.suffix}.srt`, label: v.label, variant: v.suffix.replace('.', '') || 'kurdish' });
      candidates.push({ file: `S01E${pad2(parsed.episode)}${v.suffix}.srt`, label: v.label, variant: v.suffix.replace('.', '') || 'kurdish' });
    }
  } else {
    const base = `S${pad2(parsed.season)}E${pad2(parsed.episode)}`;
    const baseShort = `S${parsed.season}E${parsed.episode}`;
    for (const v of VARIANTS) {
      candidates.push({ file: `${base}${v.suffix}.srt`, label: v.label, variant: v.suffix.replace('.', '') || 'kurdish' });
      if (baseShort !== base) {
        candidates.push({ file: `${baseShort}${v.suffix}.srt`, label: v.label, variant: v.suffix.replace('.', '') || 'kurdish' });
      }
    }
  }

  return candidates
    .map((c) => ({ ...c, fullPath: path.join(dir, c.file) }))
    .filter((c) => fs.existsSync(c.fullPath));
}

function getBaseUrl() {
  return (
    process.env.PUBLIC_BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.BASE_URL ||
    `http://127.0.0.1:${process.env.PORT || 7000}`
  ).replace(/\/+$/, '');
}

/**
 * Return Stremio subtitle objects for a video id.
 * Subtitle object: { id, url, lang, label }  (lang = ISO 639-2, Kurdish = "kur")
 */
function findSubtitles(type, id, baseUrl) {
  const parsed = parseVideoId(type, id);
  if (!parsed) return [];
  const base = (baseUrl || getBaseUrl()).replace(/\/+$/, '');

  return candidateFiles(parsed).map((c) => ({
    id: `${id}-${c.variant}`,
    url: `${base}/files/${parsed.folder}/${encodeURIComponent(c.file)}`,
    lang: 'kur',
    label: c.label,
  }));
}

/** Scan subtitles/ and return a catalogue of everything available. */
function scanCatalogue() {
  if (!fs.existsSync(SUBTITLES_DIR)) return [];
  const out = [];
  for (const imdb of fs.readdirSync(SUBTITLES_DIR).sort()) {
    const dir = path.join(SUBTITLES_DIR, imdb);
    if (!fs.statSync(dir).isDirectory()) continue;
    const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.srt')).sort();
    if (files.length) out.push({ imdb, files, count: files.length });
  }
  return out;
}

module.exports = { SUBTITLES_DIR, parseVideoId, candidateFiles, findSubtitles, scanCatalogue, getBaseUrl, pad2 };
