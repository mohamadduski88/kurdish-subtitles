'use strict';

/**
 * Publish the public addon to Stremio's Community Addons catalog.
 * Run only after the public manifest URL is live and verified.
 *
 * Usage:
 *   node tools/publish-central.js https://kurdish-subtitles.onrender.com/manifest.json
 */

const { publishToCentral } = require('stremio-addon-sdk');

async function main() {
  const url = process.argv[2];
  if (!url || !/^https:\/\/.+\/manifest\.json$/.test(url)) {
    console.error('Give me the live public manifest URL. Example:');
    console.error('  node tools/publish-central.js https://kurdish-subtitles.onrender.com/manifest.json');
    process.exit(1);
  }

  // Verify the manifest is reachable and valid before publishing:
  // Stremio silently ignores broken addons in the catalog.
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Manifest fetch failed: HTTP ${res.status}`);
  const manifest = await res.json();
  if (manifest.id !== 'com.mohamad.kurdish.subtitles') {
    throw new Error(`Unexpected addon id at that URL: ${manifest.id}`);
  }
  console.log(`Manifest OK: ${manifest.name} v${manifest.version} (${manifest.id})`);

  await publishToCentral(url);
  console.log(`Published to Stremio's addon catalog: ${url}`);
  console.log('It should now appear under Community Addons in Stremio (catalog updates can take a little while).');
}

main().catch((err) => {
  console.error('Publish failed:', err.message);
  process.exit(1);
});
