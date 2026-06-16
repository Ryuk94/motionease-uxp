import React, { useState, useEffect, useRef } from 'react';
import { color, gradient, space, font, radius } from '../theme';
import { DESKTOP_AUTH_URL } from '../config';
import { host } from '../lib/host';
import { Icon } from './ui/Icon';
import { Button, Spinner } from './ui/primitives';

/**
 * AuthPanel.jsx — the signed-out experience.
 *
 * Opens the system browser to motionease.app/desktop-auth, then polls the local
 * server until the browser hands back a session. The poll lives here but uses
 * the injected `api` so it's testable.
 */
const AUTH_TIMEOUT_MS = 3 * 60 * 1000;

export default function AuthPanel({ api, onAuthComplete }) {
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState(null);
  const pollRef = useRef(null);
  const timeoutRef = useRef(null);

  const stop = () => {
    clearInterval(pollRef.current);
    clearTimeout(timeoutRef.current);
    pollRef.current = null;
    timeoutRef.current = null;
  };

  useEffect(() => () => stop(), []);

  const startSignIn = async () => {
    setError(null);
    setPolling(true);

    const url = `${DESKTOP_AUTH_URL}?port=3847`;
    await host.openExternal(url);

    pollRef.current = setInterval(async () => {
      try {
        const data = await api.authStatus();
        if (data && data.authenticated) {
          stop();
          setPolling(false);
          onAuthComplete();
        }
      } catch {
        /* keep polling */
      }
    }, 2000);

    timeoutRef.current = setTimeout(() => {
      stop();
      setPolling(false);
      setError('Sign-in timed out. Please try again.');
    }, AUTH_TIMEOUT_MS);
  };

  const cancel = () => {
    stop();
    setPolling(false);
  };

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
        padding: space.xl,
        gap: space.md,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 64,
          height: 64,
          borderRadius: radius.xl,
          background: gradient.brand,
          color: '#fff',
          boxShadow: '0 8px 28px rgba(109,94,252,0.4)',
        }}
      >
        <Icon.Bolt size={30} />
      </span>

      <div>
        <h1 style={{ fontSize: 22, fontWeight: font.weight.bold, color: color.text, letterSpacing: '-0.4px' }}>
          Render locally. <br /> Import instantly.
        </h1>
        <p style={{ fontSize: font.size.lg, color: color.textMuted, marginTop: space.sm, maxWidth: 280, lineHeight: 1.55 }}>
          Sign in to render your MotionEase templates on this machine and drop the
          ProRes straight onto your timeline.
        </p>
      </div>

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: space.sm,
            color: color.danger,
            fontSize: font.size.md,
            background: color.dangerSoft,
            border: `1px solid ${color.danger}40`,
            borderRadius: radius.md,
            padding: '8px 12px',
          }}
        >
          <Icon.Alert size={15} />
          {error}
        </div>
      )}

      {polling ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: space.md, marginTop: space.sm }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: space.sm, color: color.textMuted, fontSize: font.size.lg }}>
            <Spinner size={16} color={color.brand} />
            Waiting for sign-in…
          </div>
          <p style={{ fontSize: font.size.sm, color: color.textFaint, maxWidth: 240, lineHeight: 1.5 }}>
            Complete sign-in in your browser, then come back to Premiere.
          </p>
          <Button variant="ghost" size="sm" onClick={cancel}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button size="lg" fullWidth icon={<Icon.External size={16} />} onClick={startSignIn} style={{ maxWidth: 280, marginTop: space.sm }}>
          Sign in to MotionEase
        </Button>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: color.textFaint, fontSize: font.size.xs, marginTop: space.xs }}>
        <Icon.Shield size={12} />
        Secured by your browser session — no passwords stored locally.
      </div>
    </div>
  );
}
