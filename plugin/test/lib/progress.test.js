import { parseProgress, parsePhase } from '../../src/lib/progress';

describe('parseProgress', () => {
  it('parses fraction form', () => {
    expect(parseProgress('Rendered 45/90')).toBeCloseTo(50);
    expect(parseProgress('Rendering (30 / 120)')).toBeCloseTo(25);
  });
  it('parses explicit percentages and prefers them', () => {
    expect(parseProgress('  50% ')).toBe(50);
    expect(parseProgress('12.5 %')).toBe(12.5);
  });
  it('uses the latest value in a multi-match chunk', () => {
    expect(parseProgress('10/100 ... 40/100')).toBeCloseTo(40);
  });
  it('ignores nonsense fractions', () => {
    expect(parseProgress('Rendered 95/0')).toBeNull();
  });
  it('returns null for non-progress text', () => {
    expect(parseProgress('Bundling composition')).toBeNull();
    expect(parseProgress('')).toBeNull();
    expect(parseProgress(null)).toBeNull();
  });
});

describe('parsePhase', () => {
  it('classifies known phases', () => {
    expect(parsePhase('Bundling...')).toBe('bundling');
    expect(parsePhase('Rendered 1/10 frames')).toBe('rendering');
    expect(parsePhase('Encoding to ProRes')).toBe('encoding');
    expect(parsePhase('Stitching frames')).toBe('stitching');
  });
  it('returns null for unknown text', () => {
    expect(parsePhase('hello')).toBeNull();
    expect(parsePhase('')).toBeNull();
  });
});
