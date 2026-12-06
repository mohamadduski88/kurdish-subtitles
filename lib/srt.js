'use strict';

/** Minimal, dependency-free SRT parser / builder / validator. */

function parseSrt(text) {
  const clean = String(text || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!clean) return [];

  const blocks = clean.split(/\n\s*\n/);
  const cues = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    if (!lines.length) continue;

    let i = 0;
    // Optional numeric index line
    if (/^\d+$/.test(lines[0].trim())) i = 1;

    const timeLine = lines[i] || '';
    const m = timeLine.match(/(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if (!m) continue;

    const textLines = lines.slice(i + 1).filter((l) => l.trim() !== '');
    cues.push({
      start: m[1].replace('.', ','),
      end: m[2].replace('.', ','),
      text: textLines.join('\n'),
    });
  }
  return cues;
}

function buildSrt(cues) {
  return (
    cues
      .map((cue, idx) => `${idx + 1}\n${cue.start} --> ${cue.end}\n${cue.text.trim()}`)
      .join('\n\n') + '\n'
  );
}

function timeToMs(t) {
  const m = String(t).match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
}

function validateCues(cues) {
  const problems = [];
  if (!cues.length) problems.push('No subtitle cues found (file is empty or not SRT).');

  let prevEnd = -1;
  cues.forEach((cue, idx) => {
    const n = idx + 1;
    if (!cue.text.trim()) problems.push(`Cue ${n}: empty text.`);
    const start = timeToMs(cue.start);
    const end = timeToMs(cue.end);
    if (end <= start) problems.push(`Cue ${n}: end time is not after start time.`);
    if (start < prevEnd) problems.push(`Cue ${n}: overlaps the previous cue.`);
    prevEnd = Math.max(prevEnd, end);

    const lines = cue.text.split('\n');
    if (lines.length > 2) problems.push(`Cue ${n}: ${lines.length} lines (subtitles should be max 2 lines).`);
    lines.forEach((line) => {
      const visible = line.replace(/<[^>]+>/g, '');
      if (visible.length > 48) problems.push(`Cue ${n}: line is ${visible.length} characters (long lines are hard to read).`);
    });
  });
  return problems;
}

/**
 * Rebuild a translated SRT using the English file's timings.
 * Gemini (or any translator) sometimes changes timestamps or cue numbers;
 * taking only the translated text, cue by cue, and re-applying the English
 * timings guarantees the Kurdish file stays in sync.
 */
function rebuildWithEnglishTimings(englishCues, translatedCues) {
  const warnings = [];
  if (translatedCues.length !== englishCues.length) {
    warnings.push(
      `Cue count mismatch: English has ${englishCues.length} cues, translation has ${translatedCues.length}. ` +
        'Matching by position; check the episodes where Gemini merged or split lines.'
    );
  }
  const cues = englishCues.map((en, i) => {
    const tr = translatedCues[i];
    return {
      start: en.start,
      end: en.end,
      text: tr && tr.text.trim() ? tr.text.trim() : en.text,
    };
  });
  return { cues, warnings };
}

/** Strip markdown fences / chat chatter that AI tools sometimes add. */
function stripAiWrapper(text) {
  let t = String(text || '').replace(/^\uFEFF/, '');
  t = t.replace(/```(?:srt)?\s*/gi, '').replace(/```/g, '');
  // Keep everything from the first cue number + timestamp onwards.
  const firstCue = t.search(/(^|\n)\s*1\s*\n\s*\d{2}:\d{2}:\d{2}/);
  if (firstCue > 0) t = t.slice(firstCue);
  return t.trim() + '\n';
}

function chunkCues(cues, size) {
  const chunks = [];
  for (let i = 0; i < cues.length; i += size) chunks.push(cues.slice(i, i + size));
  return chunks;
}

module.exports = { parseSrt, buildSrt, validateCues, rebuildWithEnglishTimings, stripAiWrapper, chunkCues, timeToMs };
