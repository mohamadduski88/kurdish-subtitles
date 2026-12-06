# Kurdish Subtitles — Stremio addon

A Stremio addon that serves **Kurdish subtitles (Badini / Sorani)** for movies and series.

Kurdish subtitles barely exist for most shows, so this project makes them:

```
You name a series
      |
      v
Muse prepares the English subtitles for every season
      |
      v
You send them to Gemini, episode part by episode part
      |
      v
You send the Kurdish replies back to Muse
      |
      v
Muse checks them, fixes the timing, and puts them in the addon
      |
      v
You watch in Stremio with Kurdish subtitles
```

## Install in Stremio (test it right now)

The addon already contains one test subtitle for **Big Buck Bunny** (a free test movie in Stremio).

**On your Zorin PC:**

1. Save this whole folder somewhere easy, like your Home folder.
2. Right-click `run-addon.sh` → Properties → Permissions → tick **Allow executing file as program**.
3. Double-click `run-addon.sh` → **Run in Terminal**. A black window opens and stays open. That is the addon running.
4. Open Stremio. Click the search bar at the very top.
5. Paste this address and press Enter:

   ```
   http://127.0.0.1:7000/manifest.json
   ```

6. Click **Install**.
7. Search for **Big Buck Bunny**, play it, open the subtitles menu, and pick **Kurdish - Badini**. If Kurdish lines appear in the first seconds, everything works.

Keep the black window open while you watch. Closing it stops the addon. Run `run-addon.sh` again next time.

> This local address only works on the same PC. To use the addon on your phone/tablet too, publish it (see "Put it online" below) — Muse will do that part with you.

## How a new series gets added

Tell Muse the series name, for example: *"do Breaking Bad, all seasons, Badini"*.

Then, step by step:

1. **Muse prepares the English pack** — every episode's English subtitle, checked and organised (`english/<imdb-id>/S01E01.en.srt`, ...). If an episode has no English subtitle anywhere, Muse tells you which ones are missing instead of guessing.
2. **Muse splits it for Gemini** — a whole season is too much for one AI message, so each episode becomes small parts of 120 lines (`gemini-pack/<imdb-id>/S01E01/part-01.txt`, ...). Each part file already contains the translation instructions at the top.
3. **You translate** — copy one part file, paste it to Gemini, save Gemini's reply as `ku-part-01.txt` in the same folder. Repeat. Send the finished parts back to Muse (or drop them in the folder and say "done").
4. **Muse puts them in the addon** — every Kurdish file is rebuilt using the English timings, so the subtitles can never drift out of sync even if Gemini changed a timestamp. Bad files are caught and reported, never silently added.
5. **You watch** — a locally running addon picks new files up immediately (no restart needed); if it's hosted online, Muse redeploys it. The new episodes then show Kurdish subtitles in Stremio.

## Badini or Sorani?

- **Badini** = the Kurmanji spoken in Dohuk/Sheladize. Best if you want it to sound like home.
- **Sorani** = the Kurdish written in Erbil/Sulaymaniyah. Most written Kurdish subtitles online are Sorani.

The addon can carry both for the same episode — in Stremio you just pick the one you want. Tell Muse which one Gemini should produce.

## Public addon (online for everyone)

The public version runs on Render (free tier) from the GitHub repo
`mohamadduski88/kurdish-subtitles`. Every time Muse adds new Kurdish
subtitles and pushes them to GitHub, Render redeploys automatically and
the public addon updates for everyone — no reinstall needed.

Install the public addon in Stremio from its manifest address
(also shown on the addon's home page):

```
https://kurdish-subtitles.onrender.com/manifest.json
```

Note on the free tier: Render sleeps after 15 minutes without traffic, so
the very first subtitle load after a quiet period can take about a minute
while it wakes up. Open the subtitles menu again if it looks empty.

Why not GitHub Pages? Checked 2026-12-06: this GitHub account's Pages
redirect to the custom domain mohamadduski.qd.je over plain http, and its
HTTPS certificate is blocked — Stremio needs clean HTTPS for a public
addon, so Render is the public host. The static export
(`npm run build-static`) is kept as a backup option if that domain's
certificate is fixed later.

## Folder guide

| Folder / file | What it is |
|---|---|
| `subtitles/<imdb-id>/` | Finished Kurdish subtitles the addon serves. `S01E01.badini.srt`, `movie.sorani.srt`, ... |
| `english/<imdb-id>/` | English packs waiting to be translated. |
| `gemini-pack/<imdb-id>/` | Small parts to paste into Gemini, and your `ku-part-*.txt` replies. |
| `incoming-kurdish/<imdb-id>/` | Alternative: drop a whole translated `.srt` per episode here. |
| `prompts/` | The exact instructions Gemini gets for Badini and Sorani. |
| `tools/` | The scripts Muse runs: fetch, prepare, ingest, validate, build-static. |
| `run-addon.sh` / `run-addon.bat` | Start the addon on Linux / Windows. |

## Commands (Muse runs these; you rarely need to)

```bash
npm start                                                    # run the addon
node tools/fetch-english.js --imdb tt0903747                 # all seasons, English
node tools/fetch-english.js --imdb tt0903747 --seasons 1-2   # only seasons 1-2
node tools/prepare-for-gemini.js --imdb tt0903747 --dialect badini
node tools/ingest-kurdish.js --imdb tt0903747 --dialect badini
npm run validate                                             # check every Kurdish file
STATIC_BASE_URL=https://YOU.github.io/kurdish-subtitles npm run build-static
```

## How Stremio finds the right subtitle

Stremio identifies movies by IMDb id (`tt1254207`) and episodes as `tt0903747:1:1` (id:season:episode). The addon answers Stremio's subtitle request for that exact id with the matching Kurdish file, labelled `kur` (the ISO 639-2 code for Kurdish), so it appears in the subtitle picker as Kurdish.

Anime played through Stremio's Kitsu addon uses `kitsu:` ids instead. The addon accepts those too: `subtitles/kitsu-map.json` maps each Kitsu entry to its IMDb id and season (Muse fills this in when you pick an anime), and the same Kurdish files are served.

## A note on the English subtitles

English packs come from OpenSubtitles using a free API key (Muse will walk you through getting one — never send the key in chat). Translations you make for your own viewing are yours; the English source files stay out of any public repo (they are in `.gitignore`).
