import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import App from '../../src/components/App';

/** A fully stubbed API the App can be driven with. */
function makeApi(overrides = {}) {
  return {
    health: jest.fn(async () => ({ status: 'ok' })),
    authStatus: jest.fn(async () => ({ authenticated: false })),
    signOut: jest.fn(async () => ({ ok: true })),
    compositions: jest.fn(async () => ({ compositions: [{ id: 'Hello', label: 'Hello' }] })),
    bundleUrl: jest.fn(async () => ({ url: 'https://cdn/bundle/index.html' })),
    defaultOutputDir: jest.fn(async () => ({ path: '/Desktop/MotionEase Renders' })),
    startRender: jest.fn(),
    cancelRender: jest.fn(async () => ({ ok: true })),
    progressUrl: (id) => `http://h/render/${id}/progress`,
    ...overrides,
  };
}

describe('App routing', () => {
  it('shows the offline recovery view when the server is unreachable', async () => {
    const api = makeApi({ health: jest.fn(async () => { throw new Error('down'); }) });
    render(<App api={api} />);
    // "Try this" + the retry button are unique to the recovery view.
    expect(await screen.findByText(/try this/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument();
  });

  it('shows the auth panel when online but signed out', async () => {
    const api = makeApi();
    render(<App api={api} />);
    expect(await screen.findByText(/sign in to motionease/i)).toBeInTheDocument();
  });

  it('shows the render panel when authenticated', async () => {
    const api = makeApi({
      authStatus: jest.fn(async () => ({
        authenticated: true,
        user: { email: 'a@b.com', creditsRemaining: 7 },
      })),
    });
    render(<App api={api} />);
    expect(await screen.findByText(/render locally/i)).toBeInTheDocument();
    // Credits badge from the header
    expect(await screen.findByText(/7 credits/i)).toBeInTheDocument();
  });

  it('signs out and returns to the auth panel', async () => {
    let authed = true;
    const api = makeApi({
      authStatus: jest.fn(async () => ({
        authenticated: authed,
        user: { email: 'a@b.com', creditsRemaining: 7 },
      })),
      signOut: jest.fn(async () => { authed = false; return { ok: true }; }),
    });
    render(<App api={api} />);
    await screen.findByText(/render locally/i);

    fireEvent.click(screen.getByLabelText(/sign out/i));
    await waitFor(() => expect(api.signOut).toHaveBeenCalled());
    expect(await screen.findByText(/sign in to motionease/i)).toBeInTheDocument();
  });
});
