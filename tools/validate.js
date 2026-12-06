'use strict';

/** Check every Kurdish subtitle in the addon for timing/format problems. */

const fs = require('fs');
const path = require('path');
const { parseSrt, validateCues } = require('../lib/srt');
const { SUBTITLES_DIR, scanCatalogue } = require('../lib/subtitles');

function main() {
  const catalogue = scanCatalogue();
  if (!catalogue.length) {
    console.log('No subtitles in the addon yet.');
    return;
  }
  let bad = 0;
  for (const title of catalogue) {
    for (const file of title.files) {
      const text = fs.readFileSync(path.join(SUBTITLES_DIR, title.imdb, file), 'utf8');
      const cues = parseSrt(text);
      const problems = validateCues(cues);
      const serious = problems.filter((p) => p.includes('No subtitle cues') || p.includes('empty') || p.includes('not after'));
      if (serious.length) {
        bad++;
        console.error(`${title.imdb}/${file}: BROKEN — ${serious.join('; ')}`);
      } else {
        console.log(`${title.imdb}/${file}: OK (${cues.length} cues)${problems.length ? `, ${problems.length} readability note(s)` : ''}`);
      }
    }
  }
  console.log(bad ? `\n${bad} file(s) need fixing.` : '\nAll subtitle files are valid.');
  if (bad) process.exit(1);
}

main();
