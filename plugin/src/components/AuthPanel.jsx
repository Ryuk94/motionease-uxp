/**
 * AuthPanel.jsx
 *
 * Shows a "Sign In" button that opens the user's browser to motionease.app/desktop-auth.
 * The local server handles the callback and stores the token.
 * We poll /auth-status until authentication completes.
 */
import React, { useState, useEffect, useRef } from 'react';
import { LOCAL_SERVER_URL, DESKTOP_AUTH_URL } from '../config';

// UXP shell API — lets us open a browser window
const shell = (() => {
  try {
    return require('uxp').shell;
  } catch {
    return null; // dev fallback outside UXP
  }
})();

export default function AuthPanel({ onAuthComplete }) {
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState(null);
  const pollRef = useRef(null);

  const startSignIn = async () => {
    setError(null);
    setPolling(true);

    // Open browser to the Clerk login page
    const authUrl = `${DESKTOP_AUTH_URL}?port=3847`;
    if (shell) {
      await shell.openExternal(authUrl);
    } else {
      // Dev fallback: log the URL
      console.log('Open in browser:', authUrl);
    }

    // Poll the local server until it receives the auth callback
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${LOCAL_SERVER_URL}/auth-status`);
        const data = await res.json();
        if (data.authenticated) {
          clearInterval(pollRef.current);
          setPolling(false);
          onAuthComplete();
        }
      } catch {
        // Server not ready yet — keep polling
      }
    }, 2000);

    // Stop polling after 3 minutes (user abandoned login)
    setTimeout(() => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        setPolling(false);
        setError('Sign-in timed out. Please try again.');
      }
    }, 3 * 60 * 1000);
  };

  // Cleanup on unmount
  useEffect(() => () => clearInterval(pollRef.current), []);

  return (
    <div style={styles.container}>
      <div style={styles.icon}>⚡</div>
      <h2 style={styles.title}>MotionEase</h2>
      <p style={styles.subtitle}>
        Render motion graphics locally and import directly into your timeline.
      </p>

      {error && <p style={styles.error}>{error}</p>}

      {polling ? (
        <div style={styles.pollingMsg}>
          <div style={styles.spinner} />
          <p>Waiting for sign-in…</p>
          <p style={styles.smallHint}>Complete sign-in in your browser, then return here.</p>
          <button
            style={styles.cancelBtn}
            onClick={() => {
              clearInterval(pollRef.current);
              setPolling(false);
            }}
          >
            Cancel
          </button>
        </div>
      ) : (
        <button style={styles.signInBtn} onClick={startSignIn}>
          Sign in to MotionEase
        </button>
      )}

      <p style={styles.hint}>
        Your browser will open to complete authentication securely.
      </p>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 12,
    textAlign: 'center',
    padding: 20,
  },
  icon: { fontSize: 40 },
  title: { fontSize: 18, fontWeight: 700, color: '#fff' },
  subtitle: { color: '#aaa', fontSize: 12, maxWidth: 260, lineHeight: 1.5 },
  signInBtn: {
    background: '#0070f3',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    padding: '10px 24px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: 8,
  },
  pollingMsg: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
    color: '#ccc',
    fontSize: 13,
  },
  spinner: {
    width: 20,
    height: 20,
    border: '2px solid #444',
    borderTop: '2px solid #0070f3',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  smallHint: { color: '#888', fontSize: 11 },
  cancelBtn: {
    background: 'transparent',
    border: '1px solid #555',
    color: '#aaa',
    borderRadius: 4,
    padding: '4px 12px',
    cursor: 'pointer',
    fontSize: 11,
    marginTop: 4,
  },
  error: { color: '#ff6b6b', fontSize: 12 },
  hint: { color: '#666', fontSize: 11, marginTop: 4 },
};
