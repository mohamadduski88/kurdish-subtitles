'use strict';

/**
 * Turn an English subtitle pack into small, Gemini-ready pieces.
 * A whole season is far too much for one AI message, so each episode is
 * split into chunks of 120 subtitle cues. Send one part file at a time,
 * save Gemini's answer, then run the ingest tool.
 *
 * Usage:
 *   node tools/prepare-for-gemini.js --imdb tt0903747 --dialect badini
 *   node tools/prepare-for-gemini.js --imdb tt0903747 --dialect sorani
 *   node tools/prepare-for-gemini.js --imdb tt1375666 --type movie --dialect badini
 *
 * Output: gemini-pack/<imdb>/S01E01/part-01.txt, part-02.txt, ...
 *         Save Gemini's replies as: gemini-pack/<imdb>/S01E01/ku-part-01.txt, ...
 */

const fs = require('fs');
const path = require('path');
const { parseSrt, buildSrt, chunkCues } = require('../lib/srt');

const ROOT = path.join(__dirname, '..');
const CUES_PER_PART = 120;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  const imdb = String(args.imdb || '').trim();
  const dialect = args.dialect === 'sorani' ? 'sorani' : 'badini';

  if (!/^tt\d+$/.test(imdb)) {
    console.error('Give me an IMDb id. Example: node tools/prepare-for-gemini.js --imdb tt0903747 --dialect badini');
    process.exit(1);
  }

  const promptFile = path.join(ROOT, 'prompts', `gemini-${dialect}.txt`);
  const prompt = fs.readFileSync(promptFile, 'utf8').trim();

  const inDir = path.join(ROOT, 'english', imdb);
  if (!fs.existsSync(inDir)) {
    console.error(`No English pack found at english/${imdb}/ — run the fetch tool first.`);
    process.exit(1);
  }

  const files = fs.readdirSync(inDir).filter((f) => f.endsWith('.en.srt')).sort();
  if (!files.length) {
    console.error(`No .en.srt files in english/${imdb}/ yet.`);
    process.exit(1);
  }

  const outRoot = path.join(ROOT, 'gemini-pack', imdb);
  fs.mkdirSync(outRoot, { recursive: true });

  const summary = [
    `Gemini translation pack — ${imdb} — dialect: ${dialect}`,
    '',
    'HOW TO USE',
    '1. Open one part-XX.txt file. Copy EVERYTHING in it.',
    '2. Paste it to Gemini and send. Gemini replies with translated subtitles only.',
    '3. Save Gemini\'s whole reply as ku-part-XX.txt in the same folder',
    '   (part-01.txt -> ku-part-01.txt, part-02.txt -> ku-part-02.txt, ...).',
    '4. Do every part of an episode before moving to the next episode.',
    '5. When an episode is finished, tell Muse — or run:',
    `   node tools/ingest-kurdish.js --imdb ${imdb} --dialect ${dialect}`,
    '',
    'EPISODES IN THIS PACK',
  ];

  for (const file of files) {
    const base = file.replace(/\.en\.srt$/, '');
    const cues = parseSrt(fs.readFileSync(path.join(inDir, file), 'utf8'));
    const chunks = chunkCues(cues, CUES_PER_PART);
    const epDir = path.join(outRoot, base);
    fs.mkdirSync(epDir, { recursive: true });

    chunks.forEach((chunk, idx) => {
      // Renumber inside the chunk so Gemini sees clean 1..N numbering.
      const renumbered = chunk.map((c) => ({ ...c }));
      const partName = `part-${String(idx + 1).padStart(2, '0')}.txt`;
      const body = `${prompt}\n\n--- SUBTITLES TO TRANSLATE (${base}, part ${idx + 1} of ${chunks.length}) ---\n\n${buildSrt(renumbered)}`;
      fs.writeFileSync(path.join(epDir, partName), body, 'utf8');
    });

    summary.push(`${base}: ${cues.length} cues, ${chunks.length} part(s)`);
    console.log(`${base}: ${cues.length} cues -> ${chunks.length} part(s)`);
  }

  fs.writeFileSync(path.join(outRoot, 'START-HERE.txt'), summary.join('\n') + '\n', 'utf8');
  console.log(`\nPack ready in gemini-pack/${imdb}/ — open START-HERE.txt first.`);
}

main();
