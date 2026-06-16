/**
 * renderMachine.js — a tiny, pure reducer describing the render job lifecycle.
 *
 * Keeping the transitions in one pure function (no React, no fetch) means the
 * trickiest part of the UI — what state the panel should be in after each event
 * — is exhaustively unit-tested.
 *
 * States: idle → starting → rendering → (importing) → done | error | cancelled
 */

export const INITIAL = {
  status: 'idle',
  percent: 0,
  phase: null,
  jobId: null,
  outputPath: null,
  error: null,
  startedAt: null,
  finishedAt: null,
  creditsRemaining: null,
  importResult: null,
};

const ACTIVE = new Set(['starting', 'rendering', 'importing']);

export function isActive(state) {
  return ACTIVE.has(state.status);
}

export function canStart(state) {
  return state.status === 'idle' || state.status === 'done' || state.status === 'error' || state.status === 'cancelled';
}

export function reducer(state, action) {
  switch (action.type) {
    case 'START':
      return {
        ...INITIAL,
        status: 'starting',
        startedAt: action.now ?? Date.now(),
      };

    case 'STARTED':
      return {
        ...state,
        status: 'rendering',
        jobId: action.jobId,
        creditsRemaining: action.creditsRemaining ?? state.creditsRemaining,
      };

    case 'PROGRESS':
      if (!ACTIVE.has(state.status)) return state;
      return {
        ...state,
        status: state.status === 'starting' ? 'rendering' : state.status,
        percent: Math.max(state.percent, action.percent ?? state.percent),
        phase: action.phase ?? state.phase,
      };

    case 'IMPORTING':
      return { ...state, status: 'importing', percent: 100 };

    case 'COMPLETE':
      return {
        ...state,
        status: 'done',
        percent: 100,
        outputPath: action.outputPath ?? state.outputPath,
        creditsRemaining: action.creditsRemaining ?? state.creditsRemaining,
        importResult: action.importResult ?? state.importResult,
        finishedAt: action.now ?? Date.now(),
      };

    case 'ERROR':
      return {
        ...state,
        status: 'error',
        error: action.error || 'Render failed.',
        finishedAt: action.now ?? Date.now(),
      };

    case 'CANCEL':
      return {
        ...state,
        status: 'cancelled',
        finishedAt: action.now ?? Date.now(),
      };

    case 'RESET':
      return { ...INITIAL };

    default:
      return state;
  }
}
