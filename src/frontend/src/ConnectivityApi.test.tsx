import { AxiosError } from 'axios';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { apiClient } from './api/client';
import { connectivityFixture } from './test/analysisFixtures';

beforeEach(() => sessionStorage.clear());
const open = () => render(<MemoryRouter initialEntries={['/connectivity']}><App /></MemoryRouter>);

it('uses backend corridor status and connected hours in the panel and actual SVG download', async () => {
  const data = connectivityFixture({ scenario: 'heatwave', hour: 15, threshold: 32, activeInterventions: [], comparison: 'before' });
  data.state.routes[0] = { ...data.state.routes[0], temp: 34.5, passable: false, credit: 0 };
  data.state.passableRoutes = 1;
  data.state.barriers = 4;
  data.connected_hours = 4.25;
  apiClient.defaults.adapter = async (config) => ({ data, status: 200, statusText: 'OK', headers: {}, config });
  let exported: Blob | undefined;
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: (blob: Blob) => { exported = blob; return 'blob:connectivity-check'; } });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  open();
  expect(await screen.findByText('1 / 5')).toBeVisible();
  expect(screen.getByText('4.3 h')).toBeVisible();
  expect(screen.getByText('0 cooling spaces reachable from Home')).toBeVisible();
  expect(screen.getByText(/620 m · 34.5 °C/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Export' }));
  const svg = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(exported!); });
  expect(svg).toContain('1/5 routes open · 4.3 connected hours');
  const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(parsed.querySelector('polyline')?.getAttribute('stroke')).toBe('#c65b4b');
  expect(svg).toContain('0 cooling spaces reachable from Home');
  click.mockRestore();
});

it('reports network failure and recovers on retry without presenting local results', async () => {
  let fail = true;
  apiClient.defaults.adapter = async (config) => {
    if (fail) throw new AxiosError('Offline');
    const data = connectivityFixture({ scenario: 'heatwave', hour: 15, threshold: 32, activeInterventions: [], comparison: 'before' });
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  const user = userEvent.setup();
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Connectivity analysis is unavailable');
  expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
  expect(screen.queryByText('2 / 5')).not.toBeVisible();
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Retry Connectivity analysis' }));
  expect(await screen.findByText('2 / 5')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
});
