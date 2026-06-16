import { reducer, INITIAL, isActive, canStart } from '../../src/lib/renderMachine';

const at = (state, action) => reducer(state, action);

describe('renderMachine', () => {
  it('starts a render and resets prior state', () => {
    const s = at({ ...INITIAL, error: 'old' }, { type: 'START', now: 1000 });
    expect(s.status).toBe('starting');
    expect(s.startedAt).toBe(1000);
    expect(s.error).toBeNull();
    expect(s.percent).toBe(0);
  });

  it('transitions starting → rendering on STARTED', () => {
    let s = at(INITIAL, { type: 'START', now: 1 });
    s = at(s, { type: 'STARTED', jobId: 'job-1', creditsRemaining: 9 });
    expect(s.status).toBe('rendering');
    expect(s.jobId).toBe('job-1');
    expect(s.creditsRemaining).toBe(9);
  });

  it('PROGRESS is monotonic and ignored when inactive', () => {
    let s = at({ ...INITIAL, status: 'rendering', percent: 40 }, { type: 'PROGRESS', percent: 30 });
    expect(s.percent).toBe(40); // never goes backwards
    s = at(s, { type: 'PROGRESS', percent: 70, phase: 'encoding' });
    expect(s.percent).toBe(70);
    expect(s.phase).toBe('encoding');

    const done = at({ ...INITIAL, status: 'done', percent: 100 }, { type: 'PROGRESS', percent: 10 });
    expect(done.percent).toBe(100);
  });

  it('PROGRESS promotes starting → rendering', () => {
    const s = at({ ...INITIAL, status: 'starting' }, { type: 'PROGRESS', percent: 5 });
    expect(s.status).toBe('rendering');
  });

  it('handles IMPORTING then COMPLETE', () => {
    let s = at({ ...INITIAL, status: 'rendering', percent: 80 }, { type: 'IMPORTING' });
    expect(s.status).toBe('importing');
    expect(s.percent).toBe(100);
    s = at(s, {
      type: 'COMPLETE',
      outputPath: '/out.mov',
      creditsRemaining: 4,
      importResult: { inserted: true },
      now: 5000,
    });
    expect(s.status).toBe('done');
    expect(s.outputPath).toBe('/out.mov');
    expect(s.importResult.inserted).toBe(true);
    expect(s.finishedAt).toBe(5000);
  });

  it('handles ERROR and CANCEL', () => {
    const e = at({ ...INITIAL, status: 'rendering' }, { type: 'ERROR', error: 'boom', now: 9 });
    expect(e.status).toBe('error');
    expect(e.error).toBe('boom');

    const c = at({ ...INITIAL, status: 'rendering' }, { type: 'CANCEL', now: 9 });
    expect(c.status).toBe('cancelled');
  });

  it('RESET returns to initial', () => {
    expect(at({ ...INITIAL, status: 'done', percent: 100 }, { type: 'RESET' })).toEqual(INITIAL);
  });

  describe('predicates', () => {
    it('isActive covers in-flight states', () => {
      expect(isActive({ status: 'starting' })).toBe(true);
      expect(isActive({ status: 'rendering' })).toBe(true);
      expect(isActive({ status: 'importing' })).toBe(true);
      expect(isActive({ status: 'idle' })).toBe(false);
      expect(isActive({ status: 'done' })).toBe(false);
    });
    it('canStart covers terminal/idle states', () => {
      ['idle', 'done', 'error', 'cancelled'].forEach((status) =>
        expect(canStart({ status })).toBe(true)
      );
      expect(canStart({ status: 'rendering' })).toBe(false);
    });
  });
});
