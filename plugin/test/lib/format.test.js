import {
  clamp,
  formatPercent,
  formatDuration,
  estimateRemaining,
  basename,
  shortenPath,
  parseJsonProps,
  buildOutputFilename,
} from '../../src/lib/format';

describe('clamp', () => {
  it('bounds within range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });
  it('returns min for NaN', () => {
    expect(clamp(NaN, 2, 10)).toBe(2);
  });
});

describe('formatPercent', () => {
  it('rounds and clamps to 0-100', () => {
    expect(formatPercent(49.6)).toBe(50);
    expect(formatPercent(-5)).toBe(0);
    expect(formatPercent(150)).toBe(100);
    expect(formatPercent('33.2')).toBe(33);
  });
});

describe('formatDuration', () => {
  it('formats seconds, minutes and hours', () => {
    expect(formatDuration(5000)).toBe('5s');
    expect(formatDuration(65000)).toBe('1:05');
    expect(formatDuration(3661000)).toBe('1:01:01');
  });
  it('handles invalid input', () => {
    expect(formatDuration(null)).toBe('0s');
    expect(formatDuration(-100)).toBe('0s');
  });
});

describe('estimateRemaining', () => {
  it('returns null when there is no signal', () => {
    expect(estimateRemaining(0, 1000)).toBeNull();
    expect(estimateRemaining(50, 0)).toBeNull();
  });
  it('estimates remaining time linearly', () => {
    // 25% done in 10s → ~30s remaining
    expect(estimateRemaining(25, 10000)).toBeCloseTo(30000, -2);
  });
});

describe('basename', () => {
  it('handles windows and posix paths', () => {
    expect(basename('C:\\Users\\x\\out.mov')).toBe('out.mov');
    expect(basename('/home/x/out.mov')).toBe('out.mov');
    expect(basename('')).toBe('');
  });
});

describe('shortenPath', () => {
  it('keeps short paths intact', () => {
    expect(shortenPath('/a/b.mov', 42)).toBe('/a/b.mov');
  });
  it('truncates long paths but keeps the filename', () => {
    const long = '/very/long/nested/directory/structure/here/finalfile.mov';
    const out = shortenPath(long, 30);
    expect(out).toContain('finalfile.mov');
    expect(out.length).toBeLessThanOrEqual(31);
  });
});

describe('parseJsonProps', () => {
  it('accepts empty input as empty object', () => {
    expect(parseJsonProps('')).toEqual({ ok: true, value: {} });
    expect(parseJsonProps('   ')).toEqual({ ok: true, value: {} });
  });
  it('parses valid objects', () => {
    expect(parseJsonProps('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
  });
  it('rejects arrays and primitives', () => {
    expect(parseJsonProps('[1,2]').ok).toBe(false);
    expect(parseJsonProps('42').ok).toBe(false);
  });
  it('reports parse errors', () => {
    const r = parseJsonProps('{bad}');
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Invalid JSON/);
  });
});

describe('buildOutputFilename', () => {
  it('produces a safe, stamped .mov name', () => {
    const name = buildOutputFilename('My Comp!', new Date('2026-01-02T03:04:05Z'));
    expect(name).toBe('motionease-My-Comp--2026-01-02_03-04-05.mov');
  });
  it('falls back when composition id missing', () => {
    expect(buildOutputFilename('', new Date('2026-01-02T03:04:05Z'))).toMatch(/^motionease-render-/);
  });
});
