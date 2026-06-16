import { importClip } from '../../src/lib/host';

// Build a self-contained ppro double per test.
function makePpro({ withSequence = true } = {}) {
  const inserted = [];
  const items = [];
  const project = {
    importFiles: jest.fn(async (paths) => {
      paths.forEach((p) => items.push({ getMediaPath: () => p }));
    }),
    getInsertionBin: () => ({}),
    rootItem: {
      get children() {
        const obj = { numItems: items.length };
        items.forEach((it, i) => { obj[i] = it; });
        return obj;
      },
    },
    activeSequence: withSequence
      ? {
          getPlayerPosition: () => ({ seconds: 2 }),
          videoTracks: [{ insertClip: (item, at) => inserted.push({ item, at }) }],
        }
      : null,
  };
  return { app: { project }, __inserted: inserted };
}

describe('importClip', () => {
  it('reports no-host when ppro is unavailable', async () => {
    const r = await importClip('/x.mov', { ppro: null });
    expect(r).toMatchObject({ ok: false, reason: 'no-host', imported: false });
  });

  it('reports no-path when filePath is missing', async () => {
    const r = await importClip('', { ppro: makePpro() });
    expect(r.reason).toBe('no-path');
  });

  it('imports and inserts at the playhead', async () => {
    const ppro = makePpro();
    const r = await importClip('/renders/out.mov', { ppro });
    expect(ppro.app.project.importFiles).toHaveBeenCalledWith(
      ['/renders/out.mov'],
      false,
      expect.anything(),
      false
    );
    expect(r).toMatchObject({ ok: true, imported: true, inserted: true });
    expect(ppro.__inserted).toHaveLength(1);
    expect(ppro.__inserted[0].at).toBe(2);
  });

  it('imports without inserting when there is no active sequence', async () => {
    const ppro = makePpro({ withSequence: false });
    const r = await importClip('/out.mov', { ppro });
    expect(r).toMatchObject({ ok: true, imported: true, inserted: false });
  });

  it('respects insertIntoTimeline=false', async () => {
    const ppro = makePpro();
    const r = await importClip('/out.mov', { ppro, insertIntoTimeline: false });
    expect(r.imported).toBe(true);
    expect(r.inserted).toBe(false);
    expect(ppro.__inserted).toHaveLength(0);
  });

  it('captures errors instead of throwing', async () => {
    const bad = { app: { project: { importFiles: () => { throw new Error('disk full'); }, getInsertionBin: () => ({}) } } };
    const r = await importClip('/out.mov', { ppro: bad });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/disk full/);
  });
});
