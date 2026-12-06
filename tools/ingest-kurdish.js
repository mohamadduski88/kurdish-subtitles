'use strict';

/**
 * Put finished Kurdish translations into the addon.
 *
 * Reads Gemini's replies from gemini-pack/<imdb>/<episode>/ku-part-XX.txt
 * (or a single full .srt per episode from incoming-kurdish/<imdb>/),
 * rebuilds each file using the ENGLISH timings so sync can never drift,
 * validates it, and writes subtitles/<imdb>/S01E01.badini.srt.
 *
 * Usage:
 *   node tools/ingest-kurdish.js --imdb tt0903747 --dialect badini
 *   node tools/ingest-kurdish.js --imdb tt0903747 --dialect sorani
 */

const fs = require('fs');
const path = require('path');
const { parseSrt, buildSrt, validateCues, rebuildWithEnglishTimings, stripAiWrapper } = require('../lib/srt');

const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return args;
}

function readTranslatedCues(imdb, base) {
  // Preferred: Gemini parts.
  const partsDir = path.join(ROOT, 'gemini-pack', imdb, base);
  if (fs.existsSync(partsDir)) {
    const parts = fs.readdirSync(partsDir).filter((f) => /^ku-part-\d+\.txt$/.test(f)).sort();
    if (parts.length) {
      const expected = fs.readdirSync(partsDir).filter((f) => /^part-\d+\.txt$/.test(f)).length;
      if (parts.length < expected) {
        return { error: `only ${parts.length} of ${expected} parts translated (missing ku-part files)` };
      }
      const cues = [];
      for (const part of parts) {
        const text = stripAiWrapper(fs.readFileSync(path.join(partsDir, part), 'utf8'));
        cues.push(...parseSrt(text));
      }
      return { cues };
    }
  }
  // Fallback: one full translated .srt dropped in incoming-kurdish/<imdb>/.
  const single = path.join(ROOT, 'incoming-kurdish', imdb, `${base}.srt`);
  if (fs.existsSync(single)) {
    return { cues: parseSrt(stripAiWrapper(fs.readFileSync(single, 'utf8'))) };
  }
  return { error: 'no Kurdish translation found yet' };
}

function main() {
  const args = parseArgs(process.argv);
  const imdb = String(args.imdb || '').trim();
  const dialect = args.dialect === 'sorani' ? 'sorani' : 'badini';

  if (!/^tt\d+$/.test(imdb)) {
    console.error('Give me an IMDb id. Example: node tools/ingest-kurdish.js --imdb tt0903747 --dialect badini');
    process.exit(1);
  }

  const englishDir = path.join(ROOT, 'english', imdb);
  if (!fs.existsSync(englishDir)) {
    console.error(`No English pack at english/${imdb}/ — timings are taken from there, so fetch it first.`);
    process.exit(1);
  }

  const outDir = path.join(ROOT, 'subtitles', imdb);
  fs.mkdirSync(outDir, { recursive: true });

  const files = fs.readdirSync(englishDir).filter((f) => f.endsWith('.en.srt')).sort();
  let added = 0;
  const waiting = [];

  for (const file of files) {
    const base = file.replace(/\.en\.srt$/, '');
    const outName = base === 'movie' ? `movie.${dialect}.srt` : `${base}.${dialect}.srt`;
    const outPath = path.join(outDir, outName);

    const translated = readTranslatedCues(imdb, base);
    if (translated.error) {
      waiting.push(`${base} (${translated.error})`);
      continue;
    }

    const englishCues = parseSrt(fs.readFileSync(path.join(englishDir, file), 'utf8'));
    const { cues, warnings } = rebuildWithEnglishTimings(englishCues, translated.cues);
    warnings.forEach((w) => console.warn(`${base}: WARNING — ${w}`));

    const problems = validateCues(cues);
    const serious = problems.filter((p) => !p.includes('characters') && !p.includes('lines'));
    if (serious.length) {
      console.error(`${base}: NOT added — ${serious[0]}`);
      waiting.push(`${base} (validation failed)`);
      continue;
    }
    problems.slice(0, 3).forEach((p) => console.warn(`${base}: note — ${p}`));

    fs.writeFileSync(outPath, buildSrt(cues), 'utf8');
    added++;
    console.log(`${base}: added to the addon as subtitles/${imdb}/${outName} (${cues.length} cues)`);
  }

  console.log(`\nAdded ${added} episode(s)/movie to the addon.`);
  if (waiting.length) {
    console.log('Still waiting for translation:');
    waiting.forEach((w) => console.log(`  - ${w}`));
  }
  if (added) console.log('\nA locally running addon picks these up immediately. If the addon is hosted online, redeploy it and the new Kurdish subtitles will appear in Stremio.');
}

main();
