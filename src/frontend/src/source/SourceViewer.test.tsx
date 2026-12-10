import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const name = String(url).includes('UTCI')
        ? 'outputs/UTCI/UTCI_20260708_1500.tif'
        : 'inputs/DEM.tif';
      const b = readFileSync(resolve(process.cwd(), '../../data', name));
      return new Response(b);
    })
  );
});
afterEach(() => vi.unstubAllGlobals());
it('opens actual supplied data by default with source values and explicit unavailable network', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>
  );
  await screen.findByText(/^403 × 448 pixels/);
  expect(screen.queryByLabelText('Scenario')).not.toBeInTheDocument();
  expect(
    screen.getByLabelText('File timestamp').querySelectorAll('option')
  ).toHaveLength(23);
  await user.clear(screen.getByLabelText('Column'));
  await user.type(screen.getByLabelText('Column'), '100');
  await user.clear(screen.getByLabelText('Row'));
  await user.type(screen.getByLabelText('Row'), '100');
  expect(screen.getByText('38.605 °C')).toBeVisible();
  expect(screen.getByText('E 396377.5 · N 4991687.5')).toBeVisible();
  expect(
    screen.getByText(/No verified walking network is bundled/)
  ).toBeVisible();
  const map = screen.getByLabelText(/Source raster map/);
  map.focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByLabelText('Column')).toHaveValue(101);
  await user.click(
    screen.getByRole('link', { name: 'Open sample application' })
  );
  await waitFor(() =>
    expect(screen.getByLabelText('Scenario')).toBeInTheDocument()
  );
});

it('shows a failed source download and retries without substituting sample analysis', async () => {
  const user = userEvent.setup();
  const original = globalThis.fetch;
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockImplementation(original)
  );
  render(
    <MemoryRouter initialEntries={['/data']}>
      <App />
    </MemoryRouter>
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('404');
  expect(screen.queryByLabelText('Scenario')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry source raster' }));
  await screen.findByLabelText(/Source raster map/);
});

it('ignores a stale raster when the selected timestamp changes mid-request', async () => {
  const user = userEvent.setup();
  const pending: {
    url: string;
    signal: AbortSignal;
    resolve: (response: Response) => void;
  }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          pending.push({
            url: String(input),
            signal: init?.signal as AbortSignal,
            resolve
          });
        })
    )
  );
  render(
    <MemoryRouter initialEntries={['/data']}>
      <App />
    </MemoryRouter>
  );
  await waitFor(() => expect(pending).toHaveLength(1));
  await user.selectOptions(
    screen.getByLabelText('File timestamp'),
    '2026-07-08T16:00'
  );
  await waitFor(() => expect(pending).toHaveLength(2));
  expect(pending[0].signal.aborted).toBe(true);
  expect(pending[0].url).not.toBe(pending[1].url);

  const latest = readFileSync(
    resolve(process.cwd(), '../../data/outputs/UTCI/UTCI_20260708_1600.tif')
  );
  pending[1].resolve(new Response(latest));
  await screen.findByText(/^403 × 448 pixels/);

  await user.clear(screen.getByLabelText('Column'));
  await user.type(screen.getByLabelText('Column'), '100');
  await user.clear(screen.getByLabelText('Row'));
  await user.type(screen.getByLabelText('Row'), '100');
  expect(screen.getByText('38.864 °C')).toBeVisible();

  const stale = readFileSync(
    resolve(process.cwd(), '../../data/outputs/UTCI/UTCI_20260708_1500.tif')
  );
  pending[0].resolve(new Response(stale));
  await new Promise((done) => setTimeout(done, 100));
  expect(screen.getByText('38.864 °C')).toBeVisible();
  expect(screen.queryByText('38.605 °C')).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
