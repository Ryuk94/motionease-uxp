'use client';

/**
 * DesktopAuthClient.tsx
 *
 * Runs in the browser after the user is confirmed signed in.
 * Fetches the Clerk session token, POSTs it to the local server,
 * and shows success/error state.
 */

import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/nextjs';

interface Props {
  port: number;
  userEmail: string;
}

export default function DesktopAuthClient({ port, userEmail }: Props) {
  const { getToken } = useAuth();
  const [status, setStatus] = useState<'sending' | 'success' | 'error'>('sending');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        // Get a short-lived Clerk JWT (valid for ~60s, local server validates it)
        const token = await getToken({ template: 'motionease-desktop' });
        // 👆 Create this JWT template in your Clerk dashboard:
        //    - Name: motionease-desktop
        //    - Claims: { "email": "{{user.primary_email_address}}", "userId": "{{user.id}}" }
        //    - Lifetime: 86400 (24h) — local server uses it as a long-lived key

        if (!token) throw new Error('Could not obtain session token.');

        const res = await fetch(`http://127.0.0.1:${port}/auth-callback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });

        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Local server rejected the token.');
        }

        setStatus('success');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        setStatus('error');
      }
    })();
  }, [getToken, port]);

  return (
    <div style={pageStyle}>
      <div style={cardStyle}>
        <div style={logoStyle}>⚡</div>
        <h1 style={titleStyle}>MotionEase for Premiere</h1>

        {status === 'sending' && (
          <>
            <div style={spinnerStyle} />
            <p style={subtitleStyle}>Connecting to Premiere Pro…</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={checkStyle}>✅</div>
            <p style={subtitleStyle}>
              Signed in as <strong>{userEmail}</strong>
            </p>
            <p style={hintStyle}>You can close this tab and return to Premiere Pro.</p>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={errorIconStyle}>⚠️</div>
            <p style={subtitleStyle}>Connection failed</p>
            <p style={errorStyle}>{error}</p>
            <p style={hintStyle}>
              Make sure MotionEase is installed and running, then try again from the
              Premiere Pro panel.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// Inline styles (swap for your Tailwind/CSS modules in practice)
const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#0a0a0a',
  fontFamily: 'system-ui, sans-serif',
};
const cardStyle: React.CSSProperties = {
  background: '#1a1a1a',
  border: '1px solid #2a2a2a',
  borderRadius: 16,
  padding: '40px 48px',
  textAlign: 'center',
  maxWidth: 400,
  width: '100%',
};
const logoStyle: React.CSSProperties = { fontSize: 40, marginBottom: 12 };
const titleStyle: React.CSSProperties = { color: '#fff', fontSize: 22, fontWeight: 700, margin: '0 0 20px' };
const subtitleStyle: React.CSSProperties = { color: '#ccc', fontSize: 14, margin: '12px 0 4px' };
const hintStyle: React.CSSProperties = { color: '#666', fontSize: 12, marginTop: 12, lineHeight: 1.6 };
const errorStyle: React.CSSProperties = { color: '#ff6b6b', fontSize: 12, marginTop: 4 };
const checkStyle: React.CSSProperties = { fontSize: 36, marginTop: 8 };
const errorIconStyle: React.CSSProperties = { fontSize: 36, marginTop: 8 };
const spinnerStyle: React.CSSProperties = {
  width: 28, height: 28,
  border: '3px solid #333', borderTop: '3px solid #0070f3',
  borderRadius: '50%',
  margin: '16px auto 0',
  animation: 'spin 1s linear infinite',
};
