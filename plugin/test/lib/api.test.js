import { createApi } from '../../src/lib/api';

function mockFetch(handler) {
  return jest.fn(async (url, opts) => handler(url, opts));
}

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return { ok, status, text: async () => JSON.stringify(body) };
}

describe('createApi', () => {
  it('throws without a fetch implementation', () => {
    expect(() => createApi({ fetchImpl: undefined, baseUrl: 'x' })).toThrow(/no fetch/);
  });

  it('builds correct URLs against the base', async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ status: 'ok' }));
    const api = createApi({ baseUrl: 'http://127.0.0.1:3847', fetchImpl });
    await api.health();
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:3847/health',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('serialises POST bodies and sets content-type', async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ jobId: 'j1', creditsRemaining: 3 }));
    const api = createApi({ baseUrl: 'http://h', fetchImpl });
    const res = await api.startRender({ compositionId: 'C' });
    expect(res).toEqual({ jobId: 'j1', creditsRemaining: 3 });
    const [, opts] = fetchImpl.mock.calls[0];
    expect(opts.method).toBe('POST');
    expect(opts.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(opts.body)).toEqual({ compositionId: 'C' });
  });

  it('throws an Error carrying status + server message on non-2xx', async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ error: 'Insufficient credits' }, { ok: false, status: 402 }));
    const api = createApi({ baseUrl: 'http://h', fetchImpl });
    await expect(api.startRender({})).rejects.toMatchObject({
      message: 'Insufficient credits',
      status: 402,
    });
  });

  it('tolerates empty and non-JSON bodies', async () => {
    const fetchImpl = mockFetch(() => ({ ok: true, status: 200, text: async () => '' }));
    const api = createApi({ baseUrl: 'http://h', fetchImpl });
    await expect(api.signOut()).resolves.toBeNull();
  });

  it('exposes a progress SSE url', () => {
    const api = createApi({ baseUrl: 'http://h', fetchImpl: mockFetch(() => jsonResponse({})) });
    expect(api.progressUrl('abc')).toBe('http://h/render/abc/progress');
  });
});
