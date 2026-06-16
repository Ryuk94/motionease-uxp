/**
 * theme.js — MotionEase design tokens
 *
 * A single source of truth for colour, spacing, typography, motion and
 * elevation. Components consume these tokens instead of hard-coding values so
 * the panel stays visually consistent and is trivial to re-theme.
 */

export const color = {
  // Surfaces (Premiere's darkest theme as the baseline, slightly refined)
  bg0: '#161617',
  bg1: '#1c1c1f',
  bg2: '#232327',
  bg3: '#2c2c31',
  surface: '#1f1f23',
  surfaceHover: '#26262b',
  border: '#34343b',
  borderStrong: '#42424a',

  // Text
  text: '#ececf1',
  textMuted: '#9b9ba6',
  textFaint: '#6c6c78',

  // Brand — electric indigo → violet
  brand: '#6d5efc',
  brandHover: '#7d70ff',
  brandPressed: '#5b4ee0',
  brandSoft: 'rgba(109, 94, 252, 0.14)',
  brandRing: 'rgba(109, 94, 252, 0.45)',

  // Semantic
  success: '#3ddc84',
  successSoft: 'rgba(61, 220, 132, 0.12)',
  warning: '#f5b942',
  warningSoft: 'rgba(245, 185, 66, 0.12)',
  danger: '#ff5d6c',
  dangerSoft: 'rgba(255, 93, 108, 0.12)',
  info: '#4aa8ff',
};

export const gradient = {
  brand: 'linear-gradient(135deg, #6d5efc 0%, #9b6dff 100%)',
  brandGlow: 'linear-gradient(135deg, rgba(109,94,252,0.9) 0%, rgba(155,109,255,0.9) 100%)',
  header: 'linear-gradient(180deg, #232327 0%, #1c1c1f 100%)',
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
};

export const font = {
  family: "'Adobe Clean', 'Inter', 'Segoe UI', system-ui, sans-serif",
  mono: "'SF Mono', 'Cascadia Code', 'Roboto Mono', monospace",
  size: { xs: 10, sm: 11, md: 12, lg: 13, xl: 15, xxl: 20 },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
};

export const shadow = {
  sm: '0 1px 2px rgba(0,0,0,0.4)',
  md: '0 4px 16px rgba(0,0,0,0.45)',
  brand: '0 6px 20px rgba(109, 94, 252, 0.35)',
};

export const motion = {
  fast: '120ms cubic-bezier(0.4, 0, 0.2, 1)',
  base: '200ms cubic-bezier(0.4, 0, 0.2, 1)',
  slow: '320ms cubic-bezier(0.4, 0, 0.2, 1)',
};
