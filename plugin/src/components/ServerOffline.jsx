import React from 'react';
import { color, space, font, radius } from '../theme';
import { Icon } from './ui/Icon';
import { Button, Card } from './ui/primitives';

/**
 * ServerOffline.jsx — shown when the local render service can't be reached.
 * Gives the user concrete, ranked recovery steps instead of a dead-end error.
 */
export default function ServerOffline({ message, onRetry }) {
  return (
    <div
      className="me-fade-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        textAlign: 'center',
        padding: space.lg,
        gap: space.md,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 52,
          height: 52,
          borderRadius: radius.xl,
          background: color.dangerSoft,
          color: color.danger,
        }}
      >
        <Icon.Alert size={26} />
      </span>
      <div>
        <div style={{ fontSize: font.size.xl, fontWeight: font.weight.semibold, color: color.text }}>
          Render service offline
        </div>
        <div style={{ fontSize: font.size.md, color: color.textMuted, marginTop: 4, maxWidth: 260, lineHeight: 1.5 }}>
          {message || 'The MotionEase background service isn’t responding.'}
        </div>
      </div>

      <Card style={{ textAlign: 'left', width: '100%', maxWidth: 280 }}>
        <div style={{ fontSize: font.size.sm, fontWeight: font.weight.semibold, color: color.textMuted, marginBottom: space.sm }}>
          Try this
        </div>
        {[
          'Confirm MotionEase is installed on this machine.',
          'Open Services and start “MotionEase Render”.',
          'Restart Premiere Pro, then reopen this panel.',
        ].map((step, i) => (
          <div key={i} style={{ display: 'flex', gap: space.sm, marginBottom: 6 }}>
            <span
              style={{
                flexShrink: 0,
                width: 18,
                height: 18,
                borderRadius: '50%',
                background: color.bg3,
                color: color.textMuted,
                fontSize: font.size.xs,
                fontWeight: font.weight.bold,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {i + 1}
            </span>
            <span style={{ fontSize: font.size.sm, color: color.textMuted, lineHeight: 1.4 }}>{step}</span>
          </div>
        ))}
      </Card>

      <Button variant="subtle" icon={<Icon.Refresh size={14} />} onClick={onRetry}>
        Retry connection
      </Button>
    </div>
  );
}
