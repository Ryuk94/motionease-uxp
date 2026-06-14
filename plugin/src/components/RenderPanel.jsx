/**
 * RenderPanel.jsx
 *
 * Main panel shown to authenticated users.
 * Lets them pick a composition, set output options, trigger a Remotion render,
 * stream progress, and auto-import the result into the active Premiere sequence.
 */
import React, { useState, useRef, useEffect } from 'react';
import { LOCAL_SERVER_URL } from '../config';

// UXP Premiere Pro API
const ppro = (() => {
  try { return require('ppro'); } catch { return null; }
})();

export default function RenderPanel({ user }) {
  const [compositions, setCompositions] = useState([]);
  const [compositionId, setCompositionId] = useState('');
  const [bundleUrl, setBundleUrl] = useState('');
  const [inputProps, setInputProps] = useState('{\n  "text": "Hello World",\n  "color": "#0070f3"\n}');
  const [proResProfile, setProResProfile] = useState('standard');
  const [outputDir, setOutputDir] = useState('');
  const [jobState, setJobState] = useState('idle'); // idle | rendering | done | error
  const [progress, setProgress] = useState(0);
  const [jobError, setJobError] = useState(null);
  const [lastOutputPath, setLastOutputPath] = useState(null);
  const [credits, setCredits] = useState(user?.creditsRemaining ?? '…');
  const eventSourceRef = useRef(null);

  // Fetch compositions, bundle URL, and output dir on mount
  useEffect(() => {
    // Fetch compositions
    fetch(`${LOCAL_SERVER_URL}/compositions`)
      .then(r => r.json())
      .then(d => {
        setCompositions(d.compositions || []);
        if (d.compositions?.length > 0) {
          setCompositionId(d.compositions[0].id);
        }
      })
      .catch(() => setCompositions([]));

    // Fetch bundle URL
    fetch(`${LOCAL_SERVER_URL}/bundle-url`)
      .then(r => r.json())
      .then(d => setBundleUrl(d.url || ''))
      .catch(() => {});

    // Fetch output dir
    fetch(`${LOCAL_SERVER_URL}/default-output-dir`)
      .then(r => r.json())
      .then(d => setOutputDir(d.path || ''))
      .catch(() => {});
  }, []);

  const startRender = async () => {
    // Validate JSON props
    let parsedProps;
    try {
      parsedProps = JSON.parse(inputProps);
    } catch {
      setJobError('Input props must be valid JSON.');
      return;
    }

    setJobState('rendering');
    setProgress(0);
    setJobError(null);
    setLastOutputPath(null);

    try {
      const res = await fetch(`${LOCAL_SERVER_URL}/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId,
          bundleUrl,
          inputProps: parsedProps,
          proResProfile,
          outputDir: outputDir || undefined,
          filename: `motionease-${compositionId}-${Date.now()}.mov`,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Render request failed');
      }

      const { jobId } = await res.json();

      // Open SSE stream for progress
      const evtSource = new EventSource(`${LOCAL_SERVER_URL}/render/${jobId}/progress`);
      eventSourceRef.current = evtSource;

      evtSource.addEventListener('progress', (e) => {
        const data = JSON.parse(e.data);
        setProgress(Math.round(data.percent));
      });

      evtSource.addEventListener('complete', async (e) => {
        const data = JSON.parse(e.data);
        evtSource.close();
        setJobState('done');
        setProgress(100);
        setLastOutputPath(data.outputPath);
        setCredits(data.creditsRemaining);

        // Auto-import into Premiere Pro
        if (ppro && data.outputPath) {
          await importToTimeline(data.outputPath);
        }
      });

      evtSource.addEventListener('error', (e) => {
        evtSource.close();
        let msg = 'Render failed.';
        try { msg = JSON.parse(e.data).error; } catch {}
        setJobState('error');
        setJobError(msg);
      });
    } catch (err) {
      setJobState('error');
      setJobError(err.message);
    }
  };

  const cancelRender = async () => {
    if (eventSourceRef.current) eventSourceRef.current.close();
    // Best-effort cancel — server will clean up the spawned process
    await fetch(`${LOCAL_SERVER_URL}/render/current/cancel`, { method: 'POST' }).catch(() => {});
    setJobState('idle');
    setProgress(0);
  };

  const importToTimeline = async (filePath) => {
    if (!ppro) return;
    try {
      const project = ppro.app.project;
      // Import the file into the project bin
      await project.importFiles(
        [filePath],
        false,  // suppressUI
        project.getInsertionBin(),
        false   // importAsNumberedStills
      );

      // Optionally insert at playhead in the active sequence
      const seq = ppro.app.project.activeSequence;
      if (seq) {
        const playhead = seq.getPlayerPosition();
        const videoTrack = seq.videoTracks[0];
        if (videoTrack) {
          // Find the imported clip in the project
          const items = project.rootItem.children;
          for (let i = 0; i < items.numItems; i++) {
            const item = items[i];
            if (item.getMediaPath && item.getMediaPath() === filePath) {
              videoTrack.insertClip(item, playhead.seconds);
              break;
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to import to timeline:', err);
    }
  };

  const isRendering = jobState === 'rendering';

  return (
    <div style={styles.container}>
      {/* Credits */}
      <div style={styles.creditsRow}>
        <span style={styles.creditsLabel}>Credits remaining:</span>
        <span style={styles.creditsValue}>{credits}</span>
      </div>

      {/* Composition selector */}
      <label style={styles.label}>Composition</label>
      <select
        style={styles.select}
        value={compositionId}
        onChange={e => setCompositionId(e.target.value)}
        disabled={isRendering || compositions.length === 0}
      >
        {compositions.length === 0 ? (
          <option disabled>Loading compositions…</option>
        ) : (
          compositions.map(c => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))
        )}
      </select>

      {/* Input props (JSON) */}
      <label style={styles.label}>Input Props (JSON)</label>
      <textarea
        style={styles.textarea}
        value={inputProps}
        onChange={e => setInputProps(e.target.value)}
        disabled={isRendering}
        spellCheck={false}
        rows={5}
      />

      {/* ProRes profile */}
      <label style={styles.label}>ProRes Profile</label>
      <select
        style={styles.select}
        value={proResProfile}
        onChange={e => setProResProfile(e.target.value)}
        disabled={isRendering}
      >
        <option value="proxy">Proxy (fastest)</option>
        <option value="standard">Standard</option>
        <option value="hq">HQ</option>
        <option value="4444">4444 (with alpha)</option>
      </select>

      {/* Output directory */}
      <label style={styles.label}>Output Folder</label>
      <input
        style={styles.input}
        type="text"
        value={outputDir}
        onChange={e => setOutputDir(e.target.value)}
        placeholder="Default: Desktop/MotionEase Renders"
        disabled={isRendering}
      />

      {/* Progress bar */}
      {isRendering && (
        <div style={styles.progressSection}>
          <div style={styles.progressBar}>
            <div style={{ ...styles.progressFill, width: `${progress}%` }} />
          </div>
          <span style={styles.progressLabel}>{progress}%</span>
        </div>
      )}

      {/* Status messages */}
      {jobState === 'done' && lastOutputPath && (
        <div style={styles.successMsg}>
          ✅ Render complete! Imported to timeline.
          <br />
          <span style={styles.filePath}>{lastOutputPath}</span>
        </div>
      )}
      {jobState === 'error' && jobError && (
        <div style={styles.errorMsg}>❌ {jobError}</div>
      )}

      {/* Action buttons */}
      <div style={styles.buttonRow}>
        {isRendering ? (
          <button style={styles.cancelBtn} onClick={cancelRender}>
            Cancel Render
          </button>
        ) : (
          <button
            style={styles.renderBtn}
            onClick={startRender}
            disabled={credits === 0 || !bundleUrl || !compositionId}
          >
            {credits === 0 ? 'No Credits' : '▶ Render Locally'}
          </button>
        )}
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  creditsRow: {
    display: 'flex',
    justifyContent: 'space-between',
    background: '#2a2a2a',
    borderRadius: 4,
    padding: '6px 10px',
    marginBottom: 4,
  },
  creditsLabel: { color: '#888', fontSize: 11 },
  creditsValue: { color: '#4ade80', fontWeight: 600, fontSize: 12 },
  label: { color: '#ccc', fontSize: 11, marginTop: 4 },
  select: {
    background: '#2a2a2a',
    border: '1px solid #444',
    color: '#e8e8e8',
    borderRadius: 4,
    padding: '6px 8px',
    width: '100%',
    fontSize: 12,
  },
  textarea: {
    background: '#1a1a1a',
    border: '1px solid #444',
    color: '#e8e8e8',
    borderRadius: 4,
    padding: '6px 8px',
    width: '100%',
    fontSize: 11,
    fontFamily: 'monospace',
    resize: 'vertical',
  },
  input: {
    background: '#2a2a2a',
    border: '1px solid #444',
    color: '#e8e8e8',
    borderRadius: 4,
    padding: '6px 8px',
    width: '100%',
    fontSize: 12,
  },
  progressSection: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  progressBar: {
    flex: 1,
    height: 6,
    background: '#333',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    background: '#0070f3',
    transition: 'width 0.3s ease',
  },
  progressLabel: { color: '#888', fontSize: 11, minWidth: 30 },
  successMsg: {
    background: '#0d2d0d',
    border: '1px solid #2a6b2a',
    borderRadius: 4,
    padding: '8px 10px',
    fontSize: 11,
    color: '#4ade80',
    lineHeight: 1.6,
  },
  filePath: { color: '#888', wordBreak: 'break-all' },
  errorMsg: {
    background: '#2d0d0d',
    border: '1px solid #6b2a2a',
    borderRadius: 4,
    padding: '8px 10px',
    fontSize: 11,
    color: '#ff6b6b',
  },
  buttonRow: { marginTop: 8 },
  renderBtn: {
    background: '#0070f3',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    padding: '10px 0',
    width: '100%',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  cancelBtn: {
    background: '#3a1010',
    color: '#ff8888',
    border: '1px solid #6b2a2a',
    borderRadius: 6,
    padding: '10px 0',
    width: '100%',
    fontSize: 13,
    cursor: 'pointer',
  },
};
