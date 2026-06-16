import React, { useState } from 'react';
import { color, gradient, radius, space, font, shadow, motion } from '../../theme';

/**
 * primitives.jsx — the MotionEase component kit.
 * Small, composable, themeable building blocks used across the panel.
 */

/* ── Button ──────────────────────────────────────────────────── */
export function Button({
  children,
  variant = 'primary', // primary | ghost | danger | subtle
  size = 'md', // sm | md | lg
  fullWidth = false,
  disabled = false,
  loading = false,
  icon = null,
  style,
  ...rest
}) {
  const [hover, setHover] = useState(false);
  const [active, setActive] = useState(false);

  const sizes = {
    sm: { padding: '5px 10px', fontSize: font.size.sm, height: 28 },
    md: { padding: '8px 14px', fontSize: font.size.lg, height: 34 },
    lg: { padding: '11px 18px', fontSize: font.size.xl, height: 44 },
  };

  const variants = {
    primary: {
      base: { background: gradient.brand, color: '#fff', border: '1px solid transparent', boxShadow: hover ? shadow.brand : shadow.sm },
      hoverBg: gradient.brandGlow,
    },
    ghost: {
      base: { background: 'transparent', color: color.textMuted, border: `1px solid ${color.border}` },
      hoverBg: color.surfaceHover,
    },
    subtle: {
      base: { background: color.bg2, color: color.text, border: `1px solid ${color.border}` },
      hoverBg: color.bg3,
    },
    danger: {
      base: { background: color.dangerSoft, color: color.danger, border: `1px solid ${color.danger}55` },
      hoverBg: 'rgba(255, 93, 108, 0.2)',
    },
  };

  const v = variants[variant] || variants.primary;
  const s = sizes[size] || sizes.md;
  const isDisabled = disabled || loading;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setActive(false); }}
      onMouseDown={() => setActive(true)}
      onMouseUp={() => setActive(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
        width: fullWidth ? '100%' : 'auto',
        padding: s.padding,
        minHeight: s.height,
        fontSize: s.fontSize,
        fontWeight: font.weight.semibold,
        fontFamily: font.family,
        borderRadius: radius.md,
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        opacity: isDisabled ? 0.5 : 1,
        transform: active && !isDisabled ? 'translateY(1px)' : 'none',
        transition: `background ${motion.fast}, box-shadow ${motion.base}, transform ${motion.fast}`,
        ...v.base,
        ...(hover && !isDisabled ? { background: v.hoverBg } : null),
        ...style,
      }}
      {...rest}
    >
      {loading && <Spinner size={14} />}
      {!loading && icon}
      {children}
    </button>
  );
}

/* ── IconButton ──────────────────────────────────────────────── */
export function IconButton({ label, children, style, ...rest }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 28,
        height: 28,
        borderRadius: radius.sm,
        border: `1px solid ${hover ? color.border : 'transparent'}`,
        background: hover ? color.surfaceHover : 'transparent',
        color: hover ? color.text : color.textMuted,
        cursor: 'pointer',
        transition: `all ${motion.fast}`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ── Card ────────────────────────────────────────────────────── */
export function Card({ children, style, padded = true }) {
  return (
    <div
      style={{
        background: color.surface,
        border: `1px solid ${color.border}`,
        borderRadius: radius.lg,
        padding: padded ? space.md : 0,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/* ── Field (label + control wrapper) ─────────────────────────── */
export function Field({ label, hint, children, htmlFor }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: space.md }}>
      <label
        htmlFor={htmlFor}
        style={{
          fontSize: font.size.sm,
          fontWeight: font.weight.medium,
          color: color.textMuted,
          letterSpacing: '0.2px',
        }}
      >
        {label}
      </label>
      {children}
      {hint && <span style={{ fontSize: font.size.xs, color: color.textFaint }}>{hint}</span>}
    </div>
  );
}

const controlBase = {
  width: '100%',
  background: color.bg1,
  border: `1px solid ${color.border}`,
  color: color.text,
  borderRadius: radius.md,
  padding: '8px 10px',
  fontSize: font.size.lg,
  fontFamily: font.family,
  transition: `border-color ${motion.fast}, box-shadow ${motion.fast}`,
};

function useFocusRing() {
  const [focus, setFocus] = useState(false);
  const focusStyle = focus
    ? { borderColor: color.brand, boxShadow: `0 0 0 3px ${color.brandSoft}` }
    : null;
  return {
    focusStyle,
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
  };
}

export function TextInput({ style, ...rest }) {
  const { focusStyle, onFocus, onBlur } = useFocusRing();
  return (
    <input
      onFocus={onFocus}
      onBlur={onBlur}
      style={{ ...controlBase, ...focusStyle, ...style }}
      {...rest}
    />
  );
}

export function Textarea({ style, ...rest }) {
  const { focusStyle, onFocus, onBlur } = useFocusRing();
  return (
    <textarea
      spellCheck={false}
      onFocus={onFocus}
      onBlur={onBlur}
      style={{
        ...controlBase,
        fontFamily: font.mono,
        fontSize: font.size.md,
        lineHeight: 1.5,
        resize: 'vertical',
        ...focusStyle,
        ...style,
      }}
      {...rest}
    />
  );
}

export function Select({ style, children, ...rest }) {
  const { focusStyle, onFocus, onBlur } = useFocusRing();
  return (
    <select
      onFocus={onFocus}
      onBlur={onBlur}
      style={{ ...controlBase, cursor: 'pointer', appearance: 'none', ...focusStyle, ...style }}
      {...rest}
    >
      {children}
    </select>
  );
}

/* ── Badge ───────────────────────────────────────────────────── */
export function Badge({ children, tone = 'neutral', icon }) {
  const tones = {
    neutral: { bg: color.bg2, fg: color.textMuted, bd: color.border },
    brand: { bg: color.brandSoft, fg: color.brand, bd: `${color.brand}55` },
    success: { bg: color.successSoft, fg: color.success, bd: `${color.success}40` },
    warning: { bg: color.warningSoft, fg: color.warning, bd: `${color.warning}40` },
    danger: { bg: color.dangerSoft, fg: color.danger, bd: `${color.danger}40` },
  };
  const t = tones[tone] || tones.neutral;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        borderRadius: radius.pill,
        background: t.bg,
        color: t.fg,
        border: `1px solid ${t.bd}`,
        fontSize: font.size.xs,
        fontWeight: font.weight.semibold,
        letterSpacing: '0.2px',
      }}
    >
      {icon}
      {children}
    </span>
  );
}

/* ── Spinner ─────────────────────────────────────────────────── */
export function Spinner({ size = 18, color: c = '#fff' }) {
  return (
    <span
      className="me-spin"
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        borderRadius: '50%',
        border: `2px solid ${color.border}`,
        borderTopColor: c,
        flexShrink: 0,
      }}
    />
  );
}

/* ── ProgressRing (SVG circular progress) ────────────────────── */
export function ProgressRing({ percent = 0, size = 132, stroke = 9, label, sublabel }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = circ - (clamped / 100) * circ;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="me-ring" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6d5efc" />
            <stop offset="100%" stopColor="#9b6dff" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color.bg3} strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#me-ring)"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: `stroke-dashoffset ${motion.slow}` }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span style={{ fontSize: 26, fontWeight: font.weight.bold, color: color.text, fontVariantNumeric: 'tabular-nums' }}>
          {label}
        </span>
        {sublabel && (
          <span style={{ fontSize: font.size.sm, color: color.textMuted, marginTop: 2 }}>{sublabel}</span>
        )}
      </div>
    </div>
  );
}

/* ── Skeleton ────────────────────────────────────────────────── */
export function Skeleton({ width = '100%', height = 14, style }) {
  return <div className="me-skeleton" style={{ width, height, ...style }} />;
}
