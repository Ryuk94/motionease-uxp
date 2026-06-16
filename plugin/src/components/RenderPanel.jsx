import React, { useReducer, useState, useEffect, useRef, useCallback } from 'react';
import { color, space, font, radius } from '../theme';
import { reducer, INITIAL, isActive, canStart } from '../lib/renderMachine';
import { parseProgress, parsePhase } from '../lib/progress';
import {
  parseJsonProps,
  formatDuration,
  estimateRemaining,
  basename,
  buildOutputFilename,
} from '../lib/format';
import { importClip, host } from '../lib/host';
import { useToast } from './ui/Toast';
import { Icon } from './ui/Icon';
import {
  Button,
  Field,
  Select,
  Textarea,
  TextInput,
  Card,
  ProgressRing,
  Skeleton,
  Badge,
} from './ui/primitives';

const PRORES_PROFILES = [
  { value: 'proxy', label: 'Proxy — fastest, smallest' },
  { value: 'light', label: 'LT — light' },
  { value: 'standard', label: 'Standard (recommended)' },
  { value: 'hq', label: 'HQ — high quality' },
  { value: '4444', label: '4444 — with alpha' },
];

const PHASE_LABEL = {
  bundling: 'Preparing bundle',
  rendering: 'Rendering frames',
  encoding: 'Encoding ProRes',
  stitching: 'Finalising',
};

export default function RenderPanel({ api, user }) {
  const toast = useToast();
  const [state, dispatch] = useReducer(reducer, INITIAL);

  // ── Form + metadata ──────────────────────────────────────────
  const [compositions, setCompositions] = useState(null); // null = loading
  const [compositionId, setCompositionId] = useState('');
  const [bundleUrl, setBundleUrl] = useState('');
  const [inputProps, setInputProps] = useState('{\n  "title": "Hello World",\n  "color": "#6d5efc"\n}');
  const [proResProfile, setProResProfile] = useState('standard');
  const [outputDir, setOutputDir] = useState('');
  const [credits, setCredits] = useState(user?.creditsRemaining ?? null);
  const [history, setHistory] = useState([]);
  const [now, setNow] = useState(Date.now());

  const esRef = useRef(null);

  // ── Load compositions / bundle / output dir on mount ─────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api.compositions();
        if (!alive) return;
        const list = (data && data.compositions) || [];
        setCompositions(list);
        if (list.length) setCompositionId(list[0].id);
      } catch {
        if (alive) setCompositions([]);
      }
    })();

    api.bundleUrl().then((d) => alive && setBundleUrl(d?.url || '')).catch(() => {});
    api.defaultOutputDir().then((d) => alive && setOutputDir(d?.path || '')).catch(() => {});

    return () => {
      alive = false;
      if (esRef.current) esRef.current.close();
    };
  }, [api]);

  // ── Live clock while a render is active (for elapsed + ETA) ───
  useEffect(() => {
    if (!isActive(state)) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [state.status]);

  const elapsedMs = state.startedAt ? (state.finishedAt || now) - state.startedAt : 0;
  const remainingMs = isActive(state) ? estimateRemaining(state.percent, elapsedMs) : null;

  // ── Start a render ───────────────────────────────────────────
  const startRender = useCallback(async () => {
    const parsed = parseJsonProps(inputProps);
    if (!parsed.ok) {
      toast.push({ tone: 'error', title: 'Invalid input props', message: parsed.error });
      return;
    }

    dispatch({ type: 'START' });

    let jobId;
    try {
      const res = await api.startRender({
        compositionId,
        bundleUrl,
        inputProps: parsed.value,
        proResProfile,
        outputDir: outputDir || undefined,
        filename: buildOutputFilename(compositionId),
      });
      jobId = res.jobId;
      if (res.creditsRemaining != null) setCredits(res.creditsRemaining);
      dispatch({ type: 'STARTED', jobId, creditsRemaining: res.creditsRemaining });
    } catch (err) {
      dispatch({ type: 'ERROR', error: err.message });
      toast.push({ tone: 'error', title: 'Couldn’t start render', message: err.message });
      return;
    }

    // Stream progress over SSE
    const es = new EventSource(api.progressUrl(jobId));
    esRef.current = es;

    es.addEventListener('progress', (e) => {
      try {
        const data = JSON.parse(e.data);
        const percent = data.percent != null ? data.percent : parseProgress(data.line);
        const phase = data.phase || parsePhase(data.line);
        if (percent != null) dispatch({ type: 'PROGRESS', percent, phase });
      } catch {
        /* ignore malformed frame */
      }
    });

    es.addEventListener('complete', async (e) => {
      es.close();
      let data = {};
      try { data = JSON.parse(e.data); } catch {}
      if (data.creditsRemaining != null) setCredits(data.creditsRemaining);

      dispatch({ type: 'IMPORTING' });
      const importResult = await importClip(data.outputPath);
      dispatch({
        type: 'COMPLETE',
        outputPath: data.outputPath,
        creditsRemaining: data.creditsRemaining,
        importResult,
      });

      setHistory((h) => [
        { id: jobId, path: data.outputPath, at: Date.now(), inserted: importResult.inserted },
        ...h,
      ].slice(0, 6));

      if (importResult.inserted) {
        toast.push({ tone: 'success', title: 'Imported to timeline', message: basename(data.outputPath) });
      } else if (importResult.imported) {
        toast.push({ tone: 'success', title: 'Added to project', message: 'Drag it onto your sequence when ready.' });
      } else {
        toast.push({ tone: 'info', title: 'Render complete', message: basename(data.outputPath) });
      }
    });

    es.addEventListener('error', (e) => {
      es.close();
      let msg = 'The render process failed.';
      try { msg = JSON.parse(e.data).error || msg; } catch {}
      dispatch({ type: 'ERROR', error: msg });
      toast.push({ tone: 'error', title: 'Render failed', message: msg });
    });
  }, [api, compositionId, bundleUrl, inputProps, proResProfile, outputDir, toast]);

  // ── Cancel ───────────────────────────────────────────────────
  const cancelRender = useCallback(async () => {
    if (esRef.current) esRef.current.close();
    await api.cancelRender(state.jobId || 'current').catch(() => {});
    dispatch({ type: 'CANCEL' });
    toast.push({ tone: 'info', title: 'Render cancelled' });
  }, [api, state.jobId, toast]);

  const reset = () => dispatch({ type: 'RESET' });

  const active = isActive(state);
  const compsLoading = compositions === null;
  const noComps = Array.isArray(compositions) && compositions.length === 0;
  const noCredits = credits === 0;
  const canRender = canStart(state) && !!compositionId && !!bundleUrl && !noCredits;

  // ── Active render view ───────────────────────────────────────
  if (active || state.status === 'done' || state.status === 'cancelled') {
    return (
      <RenderProgress
        state={state}
        elapsedMs={elapsedMs}
        remainingMs={remainingMs}
        onCancel={cancelRender}
        onReset={reset}
        onReveal={() => host.revealFile(state.outputPath)}
      />
    );
  }

  // ── Form view ────────────────────────────────────────────────
  return (
    <div className="me-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
      <Field label="Composition">
        {compsLoading ? (
          <Skeleton height={34} />
        ) : noComps ? (
          <EmptyComps />
        ) : (
          <Select value={compositionId} onChange={(e) => setCompositionId(e.target.value)}>
            {compositions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label || c.id}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <Field label="Input props" hint="Template variables passed to your composition (JSON).">
        <Textarea rows={5} value={inputProps} onChange={(e) => setInputProps(e.target.value)} />
      </Field>

      <div style={{ display: 'flex', gap: space.md }}>
        <div style={{ flex: 1 }}>
          <Field label="ProRes profile">
            <Select value={proResProfile} onChange={(e) => setProResProfile(e.target.value)}>
              {PRORES_PROFILES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      <Field label="Output folder" hint={outputDir ? undefined : 'Defaults to Desktop / MotionEase Renders.'}>
        <TextInput
          value={outputDir}
          onChange={(e) => setOutputDir(e.target.value)}
          placeholder="Desktop / MotionEase Renders"
        />
      </Field>

      <div style={{ marginTop: space.sm }}>
        <Button
          size="lg"
          fullWidth
          disabled={!canRender}
          icon={<Icon.Play size={16} />}
          onClick={startRender}
        >
          {noCredits ? 'Out of credits' : 'Render locally'}
        </Button>
        {!bundleUrl && !compsLoading && (
          <p style={{ fontSize: font.size.xs, color: color.textFaint, textAlign: 'center', marginTop: 6 }}>
            Waiting for the render bundle to become available…
          </p>
        )}
      </div>

      {history.length > 0 && <RecentRenders history={history} onReveal={(p) => host.revealFile(p)} />}
    </div>
  );
}

/* ── Active render progress view ─────────────────────────────── */
function RenderProgress({ state, elapsedMs, remainingMs, onCancel, onReset, onReveal }) {
  const done = state.status === 'done';
  const cancelled = state.status === 'cancelled';
  const importing = state.status === 'importing';

  const ringLabel = done ? '100%' : `${Math.round(state.percent)}%`;
  const phaseText = importing
    ? 'Importing to Premiere'
    : PHASE_LABEL[state.phase] || (state.status === 'starting' ? 'Starting render' : 'Rendering');

  return (
    <div
      className="me-fade-in"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: space.lg, paddingTop: space.sm }}
    >
      <ProgressRing
        percent={done ? 100 : state.percent}
        label={done ? '' : ringLabel}
        sublabel={done ? '' : phaseText}
      />

      {done ? (
        <div style={{ textAlign: 'center' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: color.successSoft,
              color: color.success,
              marginTop: -92,
            }}
          >
            <Icon.Check size={24} />
          </span>
          <div style={{ fontSize: font.size.xl, fontWeight: font.weight.semibold, color: color.text, marginTop: space.lg }}>
            Render complete
          </div>
          <div style={{ fontSize: font.size.sm, color: color.textMuted, marginTop: 2 }}>
            {state.importResult?.inserted
              ? 'Placed on your timeline at the playhead.'
              : state.importResult?.imported
              ? 'Added to your project bin.'
              : 'Saved to your output folder.'}
            {' · '}
            {formatDuration(elapsedMs)}
          </div>
        </div>
      ) : cancelled ? (
        <div style={{ textAlign: 'center', marginTop: -88 }}>
          <div style={{ fontSize: font.size.xl, fontWeight: font.weight.semibold, color: color.text, marginTop: 96 }}>
            Render cancelled
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: space.xl, color: color.textMuted, fontSize: font.size.md }}>
          <Stat label="Elapsed" value={formatDuration(elapsedMs)} />
          <Stat label="Remaining" value={remainingMs == null ? '—' : `~${formatDuration(remainingMs)}`} />
        </div>
      )}

      {state.outputPath && done && (
        <Card style={{ width: '100%', display: 'flex', alignItems: 'center', gap: space.sm }}>
          <Icon.Film size={16} />
          <span
            style={{
              flex: 1,
              fontSize: font.size.sm,
              color: color.textMuted,
              fontFamily: font.mono,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {basename(state.outputPath)}
          </span>
        </Card>
      )}

      <div style={{ display: 'flex', gap: space.sm, width: '100%' }}>
        {done || cancelled ? (
          <>
            {done && (
              <Button variant="subtle" icon={<Icon.Folder size={15} />} onClick={onReveal} style={{ flex: 1 }}>
                Reveal file
              </Button>
            )}
            <Button icon={<Icon.Play size={15} />} onClick={onReset} style={{ flex: 1 }}>
              Render another
            </Button>
          </>
        ) : (
          <Button variant="danger" fullWidth icon={<Icon.X size={15} />} onClick={onCancel} disabled={importing}>
            {importing ? 'Importing…' : 'Cancel render'}
          </Button>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: font.size.xs, color: color.textFaint, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        {label}
      </div>
      <div style={{ fontSize: font.size.xl, fontWeight: font.weight.semibold, color: color.text, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </div>
    </div>
  );
}

function EmptyComps() {
  return (
    <Card style={{ textAlign: 'center', padding: space.lg }}>
      <div style={{ color: color.textMuted, fontSize: font.size.md }}>No compositions yet</div>
      <div style={{ color: color.textFaint, fontSize: font.size.sm, marginTop: 4 }}>
        Create a template on motionease.app to see it here.
      </div>
    </Card>
  );
}

function RecentRenders({ history, onReveal }) {
  return (
    <div style={{ marginTop: space.lg }}>
      <div style={{ fontSize: font.size.sm, fontWeight: font.weight.semibold, color: color.textMuted, marginBottom: space.sm }}>
        Recent renders
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {history.map((h) => (
          <div
            key={h.id}
            onClick={() => onReveal(h.path)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: space.sm,
              padding: '7px 10px',
              background: color.surface,
              border: `1px solid ${color.border}`,
              borderRadius: radius.md,
              cursor: 'pointer',
            }}
          >
            <Icon.Film size={14} />
            <span
              style={{
                flex: 1,
                fontSize: font.size.sm,
                color: color.textMuted,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {basename(h.path)}
            </span>
            {h.inserted && <Badge tone="success">on timeline</Badge>}
          </div>
        ))}
      </div>
    </div>
  );
}
