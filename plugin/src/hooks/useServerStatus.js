import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * useServerStatus — polls the local render server for liveness + auth state.
 *
 * Returns a discriminated status the UI can switch on, plus a `refresh()` to
 * force an immediate re-check (used right after sign-in / sign-out).
 *
 * `server`: 'connecting' | 'online' | 'offline'
 * `auth`:   'checking' | 'authenticated' | 'unauthenticated'
 */
export function useServerStatus(api, { intervalMs = 2500 } = {}) {
  const [server, setServer] = useState('connecting');
  const [auth, setAuth] = useState('checking');
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);
  const mounted = useRef(true);
  const everConnected = useRef(false);

  const check = useCallback(async () => {
    try {
      await api.health();
      if (!mounted.current) return;
      everConnected.current = true;
      setServer('online');
      setError(null);

      try {
        const data = await api.authStatus();
        if (!mounted.current) return;
        if (data && data.authenticated) {
          setAuth('authenticated');
          setUser(data.user || null);
        } else {
          setAuth('unauthenticated');
          setUser(null);
        }
      } catch {
        if (!mounted.current) return;
        setAuth('unauthenticated');
      }
    } catch (err) {
      if (!mounted.current) return;
      setServer('offline');
      setAuth('unauthenticated');
      setUser(null);
      setError(
        err && err.name === 'TimeoutError'
          ? 'The MotionEase render service isn’t responding.'
          : 'Can’t reach the local render service.'
      );
    }
  }, [api]);

  useEffect(() => {
    mounted.current = true;
    check();
    const id = setInterval(check, intervalMs);
    return () => {
      mounted.current = false;
      clearInterval(id);
    };
  }, [check, intervalMs]);

  return { server, auth, user, error, refresh: check, setUser };
}

export default useServerStatus;
