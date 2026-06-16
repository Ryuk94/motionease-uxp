import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AuthPanel from '../../src/components/AuthPanel';
import uxpMock from '../mocks/uxp';

describe('AuthPanel', () => {
  beforeEach(() => {
    uxpMock.shell.openExternal.mockClear();
  });

  it('opens the browser and polls until authenticated', async () => {
    let authed = false;
    const api = { authStatus: jest.fn(async () => ({ authenticated: authed })) };
    const onAuthComplete = jest.fn();

    render(<AuthPanel api={api} onAuthComplete={onAuthComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /sign in to motionease/i }));

    // Browser handoff happened
    await waitFor(() => expect(uxpMock.shell.openExternal).toHaveBeenCalled());
    expect(uxpMock.shell.openExternal.mock.calls[0][0]).toMatch(/desktop-auth\?port=3847/);

    // Waiting state shown
    expect(screen.getByText(/waiting for sign-in/i)).toBeInTheDocument();

    // Flip to authenticated; the poll should fire onAuthComplete
    authed = true;
    await waitFor(() => expect(onAuthComplete).toHaveBeenCalled(), { timeout: 3000 });
  });

  it('lets the user cancel a pending sign-in', async () => {
    const api = { authStatus: jest.fn(async () => ({ authenticated: false })) };
    render(<AuthPanel api={api} onAuthComplete={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /sign in to motionease/i }));
    expect(await screen.findByText(/waiting for sign-in/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(await screen.findByRole('button', { name: /sign in to motionease/i })).toBeInTheDocument();
  });
});
