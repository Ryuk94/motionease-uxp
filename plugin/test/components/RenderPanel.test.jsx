import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import RenderPanel from '../../src/components/RenderPanel';
import { ToastProvider } from '../../src/components/ui/Toast';

function makeApi(overrides = {}) {
  return {
    compositions: jest.fn(async () => ({ compositions: [{ id: 'Hello', label: 'Hello World' }] })),
    bundleUrl: jest.fn(async () => ({ url: 'https://cdn/bundle/index.html' })),
    defaultOutputDir: jest.fn(async () => ({ path: '/Desktop/MotionEase Renders' })),
    startRender: jest.fn(async () => ({ jobId: 'job-1', creditsRemaining: 4 })),
    cancelRender: jest.fn(async () => ({ ok: true })),
    progressUrl: (id) => `http://h/render/${id}/progress`,
    ...overrides,
  };
}

function renderPanel(api, user = { email: 'a@b.com', creditsRemaining: 5 }) {
  return render(
    <ToastProvider>
      <RenderPanel api={api} user={user} />
    </ToastProvider>
  );
}

describe('RenderPanel', () => {
  it('loads compositions and enables the render button', async () => {
    const api = makeApi();
    renderPanel(api);
    expect(await screen.findByRole('option', { name: 'Hello World' })).toBeInTheDocument();
    await waitFor(() => expect(api.bundleUrl).toHaveBeenCalled());
    const btn = screen.getByRole('button', { name: /render locally/i });
    await waitFor(() => expect(btn).not.toBeDisabled());
  });

  it('blocks rendering with invalid JSON props', async () => {
    const api = makeApi();
    const { container } = renderPanel(api);
    await screen.findByRole('option', { name: 'Hello World' });

    const textarea = container.querySelector('textarea');
    fireEvent.change(textarea, { target: { value: '{not json' } });
    fireEvent.click(screen.getByRole('button', { name: /render locally/i }));

    expect(await screen.findByText(/invalid input props/i)).toBeInTheDocument();
    expect(api.startRender).not.toHaveBeenCalled();
  });

  it('runs a full render: start → progress → complete → import to timeline', async () => {
    const api = makeApi();
    renderPanel(api);
    await screen.findByRole('option', { name: 'Hello World' });
    await waitFor(() => expect(screen.getByRole('button', { name: /render locally/i })).not.toBeDisabled());

    fireEvent.click(screen.getByRole('button', { name: /render locally/i }));

    await waitFor(() => expect(api.startRender).toHaveBeenCalled());
    const es = global.FakeEventSource.last();
    expect(es.url).toBe('http://h/render/job-1/progress');

    act(() => es.emit('progress', { percent: 25, line: 'Rendered 1/4' }));
    expect(await screen.findByText('25%')).toBeInTheDocument();

    act(() => es.emit('progress', { percent: 80 }));
    expect(await screen.findByText('80%')).toBeInTheDocument();

    await act(async () => {
      es.emit('complete', { outputPath: '/Desktop/out.mov', creditsRemaining: 3 });
    });

    expect(await screen.findByText(/render complete/i)).toBeInTheDocument();
    // Imported into the (mocked) Premiere timeline
    expect(await screen.findByText(/imported to timeline/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /render another/i })).toBeInTheDocument();
  });

  it('surfaces a render error from the stream', async () => {
    const api = makeApi();
    renderPanel(api);
    await screen.findByRole('option', { name: 'Hello World' });
    await waitFor(() => expect(screen.getByRole('button', { name: /render locally/i })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /render locally/i }));
    await waitFor(() => expect(api.startRender).toHaveBeenCalled());

    const es = global.FakeEventSource.last();
    await act(async () => es.emit('error', { error: 'npx not found' }));

    expect(await screen.findByText(/npx not found/i)).toBeInTheDocument();
  });

  it('cancels an in-flight render', async () => {
    const api = makeApi();
    renderPanel(api);
    await screen.findByRole('option', { name: 'Hello World' });
    await waitFor(() => expect(screen.getByRole('button', { name: /render locally/i })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: /render locally/i }));
    await waitFor(() => expect(api.startRender).toHaveBeenCalled());

    const cancelBtn = await screen.findByRole('button', { name: /cancel render/i });
    fireEvent.click(cancelBtn);
    await waitFor(() => expect(api.cancelRender).toHaveBeenCalledWith('job-1'));
    // Appears in both the progress view and a toast — assert at least one.
    await waitFor(() => expect(screen.getAllByText(/render cancelled/i).length).toBeGreaterThan(0));
  });

  it('disables rendering when out of credits', async () => {
    const api = makeApi();
    renderPanel(api, { email: 'a@b.com', creditsRemaining: 0 });
    await screen.findByRole('option', { name: 'Hello World' });
    expect(await screen.findByRole('button', { name: /out of credits/i })).toBeDisabled();
  });
});
