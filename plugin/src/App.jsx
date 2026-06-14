import React, { useState, useEffect, useCallback } from 'react';
import AuthPanel from './components/AuthPanel';
import RenderPanel from './components/RenderPanel';
import StatusBar from './components/StatusBar';
import { LOCAL_SERVER_URL } from './config';

const POLL_INTERVAL_MS = 2500;

export default function App() {
  const [serverOnline, setServerOnline] = useState(false);
  const [authState, setAuthState] = useState('checking'); // 'checking' | 'authenticated' | 'unauthenticated'
  const [user, setUser] = useState(null);
  const [serverError, setServerError] = useState(null);

  // Check server health + auth status on mount and periodically
  const checkServerStatus = useCallback(async () => {
    try {
      const res = await fetch(`${LOCAL_SERVER_URL}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error('Server returned non-OK');
      setServerOnline(true);
      setServerError(null);

      // Check auth
      const authRes = await fetch(`${LOCAL_SERVER_URL}/auth-status`);
      const authData = await authRes.json();
      if (authData.authenticated) {
        setAuthState('authenticated');
        setUser(authData.user);
      } else {
        setAuthState('unauthenticated');
        setUser(null);
      }
    } catch (err) {
      setServerOnline(false);
      setAuthState('unauthenticated');
      setServerError(
        err.name === 'TimeoutError'
          ? 'Local render server not running. Is MotionEase installed?'
          : 'Cannot connect to local render server.'
      );
    }
  }, []);

  useEffect(() => {
    checkServerStatus();
    const interval = setInterval(checkServerStatus, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [checkServerStatus]);

  const handleSignOut = async () => {
    await fetch(`${LOCAL_SERVER_URL}/auth-signout`, { method: 'POST' });
    setAuthState('unauthenticated');
    setUser(null);
  };

  return (
    <div style={styles.root}>
      {/* Header */}
      <div style={styles.header}>
        <span style={styles.logo}>⚡ MotionEase</span>
        {user && (
          <button style={styles.signOutBtn} onClick={handleSignOut}>
            Sign out
          </button>
        )}
      </div>

      {/* Body */}
      <div style={styles.body}>
        {!serverOnline ? (
          <div style={styles.offlineMsg}>
            <p style={styles.offlineIcon}>⚠️</p>
            <p style={styles.offlineText}>
              {serverError || 'Connecting to local render server…'}
            </p>
          </div>
        ) : authState === 'checking' ? (
          <div style={styles.centeredMsg}>Checking authentication…</div>
        ) : authState === 'unauthenticated' ? (
          <AuthPanel onAuthComplete={checkServerStatus} />
        ) : (
          <RenderPanel user={user} />
        )}
      </div>

      {/* Footer status bar */}
      <StatusBar serverOnline={serverOnline} user={user} />
    </div>
  );
}

const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    background: '#1e1e1e',
    color: '#e8e8e8',
    fontFamily: "'Adobe Clean', 'Segoe UI', sans-serif",
    fontSize: 13,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    borderBottom: '1px solid #3a3a3a',
    background: '#2a2a2a',
  },
  logo: {
    fontWeight: 700,
    fontSize: 15,
    letterSpacing: '-0.3px',
  },
  signOutBtn: {
    background: 'transparent',
    border: '1px solid #555',
    color: '#aaa',
    borderRadius: 4,
    padding: '2px 8px',
    cursor: 'pointer',
    fontSize: 11,
  },
  body: {
    flex: 1,
    overflow: 'auto',
    padding: 14,
  },
  offlineMsg: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 10,
    textAlign: 'center',
  },
  offlineIcon: { fontSize: 32 },
  offlineText: { color: '#aaa', fontSize: 12, maxWidth: 240, lineHeight: 1.5 },
  centeredMsg: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    color: '#888',
  },
};
