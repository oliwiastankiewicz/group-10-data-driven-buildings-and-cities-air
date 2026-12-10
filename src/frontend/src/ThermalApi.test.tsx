import { AxiosError, type AxiosResponse } from 'axios';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { apiClient } from './api/client';
import { thermalFixture } from './test/analysisFixtures';
import type { AnalysisQuery } from './api/contracts';

beforeEach(() => sessionStorage.clear());
const open = () => render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
const query = (params: Record<string, string | number>): AnalysisQuery => ({
  scenario: String(params.scenario), hour: Number(params.hour), threshold: Number(params.threshold),
  activeInterventions: String(params.interventions || '').split(',').filter(Boolean), comparison: params.comparison as 'before' | 'after'
});

it('renders backend values in readouts, chart and downloaded SVG without recomputing them locally', async () => {
  apiClient.defaults.adapter = async (config) => {
    const data = thermalFixture(query(config.params));
    data.state.air = 29.7;
    data.state.usableShare = 0.88;
    data.state.nodes[2] = { ...data.state.nodes[2], temp: 24.3, usable: true };
    data.series[2].values = Array(25).fill(24.3);
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  let exported: Blob | undefined;
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: (blob: Blob) => { exported = blob; return 'blob:thermal-check'; } });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  open();
  expect(await screen.findByText('29.7 °C', { selector: 'dd' })).toBeVisible();
  expect(screen.getByText('88%', { selector: 'dd' })).toBeVisible();
  await user.selectOptions(screen.getByLabelText('Cooling location'), 'n03');
  expect(screen.getByText('24.3 °C · Usable')).toBeVisible();
  await user.click(screen.getByText('Details', { selector: 'summary' }));
  const third = screen.getByRole('img', { name: 'Hourly temperatures' }).querySelectorAll('polyline')[2];
  expect(new Set(third.getAttribute('points')!.split(' ').map((point) => point.split(',')[1])).size).toBe(1);
  await user.click(screen.getByRole('button', { name: 'Export' }));
  expect(exported).toBeDefined();
  const svg = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(exported!); });
  expect(svg).toContain('Air 29.7 °C · Usable 88%');
  expect(svg).toContain('267.6');
  expect(svg).toContain('Sample data');
  click.mockRestore();
});

it('hides results and disables export during loading or failure, then retries', async () => {
  let fail!: (error: Error) => void;
  apiClient.defaults.adapter = () => new Promise((_resolve, reject) => { fail = reject; });
  const user = userEvent.setup();
  open();
  expect(screen.getByRole('status')).toHaveTextContent('Loading Thermal');
  expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
  expect(screen.queryByText('36.4 °C', { selector: 'dd' })).not.toBeVisible();
  await act(async () => fail(new AxiosError('Offline')));
  expect(await screen.findByRole('alert')).toHaveTextContent('Thermal analysis is unavailable');
  apiClient.defaults.adapter = async (config) => ({ data: thermalFixture(query(config.params)), status: 200, statusText: 'OK', headers: {}, config });
  await user.click(screen.getByRole('button', { name: 'Retry Thermal analysis' }));
  expect(await screen.findByText('36.4 °C', { selector: 'dd' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
});

it('ignores a superseded request when scenario responses arrive out of order', async () => {
  const finishes = new Map<string, () => void>();
  apiClient.defaults.adapter = (config) => new Promise<AxiosResponse>((resolve) => {
    finishes.set(config.params.scenario, () => resolve({ data: thermalFixture(query(config.params)), status: 200, statusText: 'OK', headers: {}, config }));
  });
  open();
  fireEvent.change(screen.getByLabelText('Scenario'), { target: { value: 'typical' } });
  await waitFor(() => expect(finishes.has('typical')).toBe(true));
  await act(async () => finishes.get('typical')!());
  expect(await screen.findByText('32.0 °C', { selector: 'dd' })).toBeVisible();
  await act(async () => finishes.get('heatwave')!());
  expect(screen.getByText('32.0 °C', { selector: 'dd' })).toBeVisible();
  expect(screen.queryByText('36.4 °C', { selector: 'dd' })).not.toBeInTheDocument();
});
