/**
 * api.js — typed client for the MotionEase local render server.
 *
 * Every network call lives here so components stay declarative and so the whole
 * surface can be unit-tested by injecting a fake `fetch`. Nothing in this file
 * touches UXP, the DOM, or React.
 */

import { LOCAL_SERVER_URL } from '../config';

const DEFAULT_TIMEOUT = 4000;

/** AbortSignal.timeout isn't available everywhere — provide a safe fallback. */
function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

export function createApi({
  baseUrl = LOCAL_SERVER_URL,
  fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
} = {}) {
  if (!fetchImpl) {
    throw new Error('createApi: no fetch implementation available');
  }

  async function request(path, { method = 'GET', body, timeout = DEFAULT_TIMEOUT } = {}) {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: timeout ? timeoutSignal(timeout) : undefined,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  return {
    baseUrl,

    /** Liveness check used by the status poller. */
    health: () => request('/health', { timeout: 3000 }),

    /** Current auth state: { authenticated, user? }. */
    authStatus: () => request('/auth-status'),

    /** Sign out — clears the stored session on the server. */
    signOut: () => request('/auth-signout', { method: 'POST' }),

    /** The user's available compositions: { compositions: [{ id, label }] }. */
    compositions: () => request('/compositions'),

    /** Current Remotion bundle URL: { url }. */
    bundleUrl: () => request('/bundle-url'),

    /** Default render output directory: { path }. */
    defaultOutputDir: () => request('/default-output-dir'),

    /** Start a render job. Returns { jobId, creditsRemaining }. */
    startRender: (payload) =>
      request('/render', { method: 'POST', body: payload, timeout: 15000 }),

    /** Cancel a job ('current' targets the active one). */
    cancelRender: (jobId = 'current') =>
      request(`/render/${jobId}/cancel`, { method: 'POST' }),

    /** SSE endpoint URL for a job's progress stream. */
    progressUrl: (jobId) => `${baseUrl}/render/${jobId}/progress`,
  };
}

export default createApi;
