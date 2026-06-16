import React, { useMemo } from 'react';
import { color, font, space } from '../theme';
import { createApi } from '../lib/api';
import { useServerStatus } from '../hooks/useServerStatus';
import { ToastProvider, useToast } from './ui/Toast';
import Header from './Header';
import StatusBar from './StatusBar';
import ServerOffline from './ServerOffline';
import AuthPanel from './AuthPanel';
import RenderPanel from './RenderPanel';
import { Spinner } from './ui/primitives';

/**
 * App — composition root. Owns the API client + server-status poller and routes
 * between the offline / auth / render experiences.
 */
function Shell({ api }) {
  const toast = useToast();
  const { server, auth, user, error, refresh, setUser } = useServerStatus(api);

  const handleSignOut = async () => {
    try {
      await api.signOut();
    } catch {
      /* best effort */
    }
    setUser(null);
    refresh();
    toast.push({ tone: 'info', title: 'Signed out' });
  };

  let body;
  if (server === 'offline') {
    body = <ServerOffline message={error} onRetry={refresh} />;
  } else if (server === 'connecting' || auth === 'checking') {
    body = <Loading />;
  } else if (auth === 'unauthenticated') {
    body = <AuthPanel api={api} onAuthComplete={refresh} />;
  } else {
    body = <RenderPanel api={api} user={user} />;
  }

  return (
    <div style={styles.root}>
      <Header user={user} credits={user?.creditsRemaining ?? null} onSignOut={handleSignOut} />
      <div style={styles.body}>{body}</div>
      <StatusBar server={server} user={user} />
    </div>
  );
}

export default function App({ api: injectedApi } = {}) {
  // Allow tests to inject an API; default to the real local-server client.
  const api = useMemo(() => injectedApi || createApi(), [injectedApi]);
  return (
    <ToastProvider>
      <Shell api={api} />
    </ToastProvider>
  );
}

function Loading() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        gap: space.md,
        color: color.textMuted,
      }}
    >
      <Spinner size={22} color={color.brand} />
      <span style={{ fontSize: font.size.md }}>Connecting…</span>
    </div>
  );
}

const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    background: color.bg0,
    color: color.text,
    fontFamily: font.family,
    fontSize: font.size.lg,
  },
  body: {
    flex: 1,
    overflow: 'auto',
    padding: space.lg,
  },
};
