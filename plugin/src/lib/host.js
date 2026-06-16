/**
 * host.js — thin, defensively-loaded wrappers around the UXP + Premiere Pro
 * host APIs.
 *
 * Outside of Premiere (tests, webpack dev, the browser) `require('uxp')` and
 * `require('ppro')` don't exist, so every accessor degrades gracefully and
 * reports capability via `isAvailable`. This keeps host-specific branching out
 * of the React components and makes the import logic unit-testable by injecting
 * a fake `ppro`.
 */

// Static requires so webpack maps them to the configured UXP externals.
// Wrapped because these modules only exist inside the Premiere host runtime.
let uxp = null;
let pproModule = null;
try { uxp = require('uxp'); } catch { /* not in host */ }
try { pproModule = require('ppro'); } catch { /* not in host */ }

export const host = {
  get uxpAvailable() {
    return !!uxp;
  },
  get pproAvailable() {
    return !!pproModule;
  },

  /** Open a URL in the user's default browser. Returns true on success. */
  async openExternal(url) {
    try {
      if (uxp && uxp.shell && uxp.shell.openExternal) {
        await uxp.shell.openExternal(url);
        return true;
      }
    } catch (err) {
      console.warn('openExternal failed:', err);
    }
    // Dev fallback
    console.log('[host] openExternal:', url);
    return false;
  },

  /** Reveal a file in Explorer / Finder, if the host exposes it. */
  async revealFile(filePath) {
    try {
      if (uxp && uxp.shell && uxp.shell.openPath) {
        await uxp.shell.openPath(filePath);
        return true;
      }
    } catch (err) {
      console.warn('revealFile failed:', err);
    }
    return false;
  },
};

/**
 * Import a rendered clip into the active Premiere project and (optionally)
 * insert it at the playhead of the active sequence.
 *
 * Extracted as a pure-ish function that takes an injectable `ppro` so it can be
 * exercised by tests with a mock host. Returns a result object instead of
 * throwing so the UI can surface partial success.
 */
export async function importClip(filePath, options = {}) {
  // An explicit `ppro` in options wins (including `null`, to simulate no host).
  const ppro = 'ppro' in options ? options.ppro : pproModule;
  const insertIntoTimeline = options.insertIntoTimeline !== false;

  if (!ppro) {
    return { ok: false, reason: 'no-host', imported: false, inserted: false };
  }
  if (!filePath) {
    return { ok: false, reason: 'no-path', imported: false, inserted: false };
  }

  const result = { ok: false, imported: false, inserted: false };
  try {
    const project = ppro.app.project;
    await project.importFiles(
      [filePath],
      false, // suppressUI
      project.getInsertionBin(),
      false // importAsNumberedStills
    );
    result.imported = true;

    if (insertIntoTimeline) {
      const seq = project.activeSequence;
      if (seq) {
        const playhead = seq.getPlayerPosition();
        const videoTrack = seq.videoTracks && seq.videoTracks[0];
        const items = project.rootItem.children;
        if (videoTrack && items) {
          for (let i = 0; i < items.numItems; i++) {
            const item = items[i];
            if (item.getMediaPath && item.getMediaPath() === filePath) {
              videoTrack.insertClip(item, playhead.seconds);
              result.inserted = true;
              break;
            }
          }
        }
      }
    }
    result.ok = true;
    return result;
  } catch (err) {
    result.error = err.message || String(err);
    return result;
  }
}
