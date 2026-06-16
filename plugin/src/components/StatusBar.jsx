import React from 'react';
import { color, space, font } from '../theme';

/**
 * StatusBar.jsx — slim footer showing live connection + signed-in identity.
 */
export default function StatusBar({ server, user }) {
  const map = {
    online: { dot: color.success, text: 'Render service connected', pulse: false },
    connecting: { dot: color.warning, text: 'Connecting to render service…', pulse: true },
    offline: { dot: color.danger, text: 'Render service offline', pulse: false },
  };
  const s = map[server] || map.connecting;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: space.sm,
        padding: `6px ${space.lg}px`,
        borderTop: `1px solid ${color.border}`,
        background: color.bg0,
        fontSize: font.size.xs,
        color: color.textFaint,
      }}
    >
      <span
        className={s.pulse ? 'me-pulse' : undefined}
        style={{ width: 7, height: 7, borderRadius: '50%', background: s.dot, flexShrink: 0 }}
      />
      <span style={{ flex: 1 }}>{s.text}</span>
      {user && user.email && (
        <span
          style={{
            color: color.textFaint,
            maxWidth: 170,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {user.email}
        </span>
      )}
    </div>
  );
}
