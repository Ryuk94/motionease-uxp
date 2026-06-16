/**
 * progress.js — parse Remotion CLI output into a 0–100 percentage.
 *
 * Remotion emits a variety of progress lines depending on phase, e.g.:
 *   "Rendered 45/90"           (frames)
 *   "Rendering (45/90)"
 *   "  50% "                   (bare percentage)
 *   "Encoded 30/90 frames"
 *
 * This module is shared in spirit with the server-side parser and is unit
 * tested against real-world sample lines.
 */

/**
 * Parse a chunk of stdout/stderr text and return the latest detectable
 * percentage (0–100), or null if none found.
 */
export function parseProgress(text) {
  if (!text) return null;
  const str = String(text);
  let latest = null;

  // 1) Fraction form: "45/90", "Rendered 45 / 90"
  const fractionRe = /(\d+)\s*\/\s*(\d+)/g;
  let m;
  while ((m = fractionRe.exec(str)) !== null) {
    const done = Number(m[1]);
    const total = Number(m[2]);
    if (total > 0 && done <= total) {
      latest = (done / total) * 100;
    }
  }

  // 2) Explicit percentage form: "50%", "12.5 %" — takes precedence if present.
  const pctRe = /(\d+(?:\.\d+)?)\s*%/g;
  while ((m = pctRe.exec(str)) !== null) {
    const pct = Number(m[1]);
    if (pct >= 0 && pct <= 100) latest = pct;
  }

  return latest;
}

/**
 * Classify a render phase from a line of output, for nicer UI labels.
 * Returns one of: 'bundling' | 'rendering' | 'encoding' | 'stitching' | null.
 */
export function parsePhase(text) {
  if (!text) return null;
  const s = String(text).toLowerCase();
  if (s.includes('bundl')) return 'bundling';
  if (s.includes('encod')) return 'encoding';
  if (s.includes('stitch') || s.includes('muxing')) return 'stitching';
  if (s.includes('render')) return 'rendering';
  return null;
}
