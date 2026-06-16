/**
 * format.js — pure formatting helpers.
 *
 * Deliberately free of any UXP / DOM dependency so they can be unit-tested in a
 * plain Node environment.
 */

/** Clamp a number into [min, max]. */
export function clamp(n, min, max) {
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** Round a 0–100 percentage to a whole number, clamped. */
export function formatPercent(pct) {
  return Math.round(clamp(Number(pct) || 0, 0, 100));
}

/** Human-readable elapsed/remaining duration from milliseconds: "1:05", "12s". */
export function formatDuration(ms) {
  if (ms == null || Number.isNaN(ms) || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (m > 0) return `${m}:${String(s).padStart(2, '0')}`;
  return `${s}s`;
}

/**
 * Estimate remaining time given progress and elapsed time.
 * Returns null when there isn't enough signal yet (progress <= 0).
 */
export function estimateRemaining(percent, elapsedMs) {
  const p = clamp(Number(percent) || 0, 0, 100);
  if (p <= 1 || !elapsedMs) return null;
  const totalEstimate = (elapsedMs / p) * 100;
  return Math.max(0, totalEstimate - elapsedMs);
}

/** Extract just the file name from a full path (handles both / and \\). */
export function basename(filePath) {
  if (!filePath) return '';
  const parts = String(filePath).split(/[\\/]/);
  return parts[parts.length - 1] || '';
}

/** Shorten a long path for display: keep the drive root and the file name. */
export function shortenPath(filePath, maxLen = 42) {
  if (!filePath) return '';
  const str = String(filePath);
  if (str.length <= maxLen) return str;
  const name = basename(str);
  const head = str.slice(0, Math.max(0, maxLen - name.length - 4));
  return `${head}…/${name}`;
}

/** Validate a JSON string, returning { ok, value, error }. */
export function parseJsonProps(text) {
  if (!text || !text.trim()) return { ok: true, value: {} };
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: 'Input props must be a JSON object.' };
    }
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err.message}` };
  }
}

/** Build a safe, timestamped output filename for a composition. */
export function buildOutputFilename(compositionId, date = new Date()) {
  const safe = String(compositionId || 'render').replace(/[^a-z0-9_-]/gi, '-');
  const stamp = date
    .toISOString()
    .replace(/[:.]/g, '-')
    .replace('T', '_')
    .slice(0, 19);
  return `motionease-${safe}-${stamp}.mov`;
}
