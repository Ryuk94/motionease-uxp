import React from 'react';
import { color, gradient, space, font, radius } from '../theme';
import { Icon } from './ui/Icon';
import { IconButton, Badge } from './ui/primitives';

/**
 * Header.jsx — the panel's top bar: wordmark, credits pill, sign-out.
 */
export default function Header({ user, credits, onSignOut }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: `${space.md}px ${space.lg}px`,
        background: gradient.header,
        borderBottom: `1px solid ${color.border}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: space.sm }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 26,
            height: 26,
            borderRadius: radius.md,
            background: gradient.brand,
            color: '#fff',
          }}
        >
          <Icon.Bolt size={15} />
        </span>
        <span style={{ fontSize: font.size.xl, fontWeight: font.weight.bold, letterSpacing: '-0.3px', color: color.text }}>
          MotionEase
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: space.sm }}>
        {user && credits != null && credits !== '…' && (
          <Badge tone={credits > 0 ? 'brand' : 'danger'} icon={<Icon.Coin size={12} />}>
            {credits} {credits === 1 ? 'credit' : 'credits'}
          </Badge>
        )}
        {user && (
          <IconButton label="Sign out" onClick={onSignOut}>
            <Icon.Logout size={15} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
