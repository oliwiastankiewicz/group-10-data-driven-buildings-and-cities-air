import { AxiosError } from 'axios';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { apiClient } from './api/client';
import { interventionsFixture } from './test/analysisFixtures';
import type { AnalysisQuery } from './api/contracts';

beforeEach(() => sessionStorage.clear());
const open = () => render(<MemoryRouter initialEntries={['/planning']}><App /></MemoryRouter>);
const query = (params: Record<string, string | number>): AnalysisQuery => ({
  scenario: String(params.scenario), hour: Number(params.hour), threshold: Number(params.threshold),
  activeInterventions: String(params.interventions || '').split(',').filter(Boolean), comparison: params.comparison as 'before' | 'after'
});

it('uses the server catalogue and cost in the plan summary and actual SVG download', async () => {
  apiClient.defaults.adapter = async (config) => {
    const request = query(config.params);
    const data = interventionsFixture(request);
    data.catalogue[0] = { ...data.catalogue[0], title: 'Server shade option', cost: '€123k' };
    data.estimated_cost_eur = request.activeInterventions.includes('shade') ? 123000 : 0;
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  let exported: Blob | undefined;
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: (blob: Blob) => { exported = blob; return 'blob:interventions-check'; } });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole('checkbox', { name: /Server shade option/ }));
  await user.click(screen.getByText('Details', { selector: 'summary' }));
  expect(screen.getByText('Total estimate: €123K')).toBeVisible();
  expect(screen.getByText(/Illustrative cooling effects and placeholder costs/)).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Export' }));
  const svg = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(exported!); });
  expect(svg).toContain('Illustrative cost estimate: €123,000');
  expect(svg).toContain('Server shade option');
  expect(svg).toContain('Air 36.0 °C');
  click.mockRestore();
});

it('hides an unavailable plan and recovers with a fresh catalogue on retry', async () => {
  let fail = true;
  apiClient.defaults.adapter = async (config) => {
    if (fail) throw new AxiosError('Offline');
    return { data: interventionsFixture(query(config.params)), status: 200, statusText: 'OK', headers: {}, config };
  };
  const user = userEvent.setup();
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Interventions analysis is unavailable');
  expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
  expect(screen.queryByRole('checkbox', { name: /Shade sails/ })).not.toBeInTheDocument();
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Retry Interventions analysis' }));
  expect(await screen.findByRole('checkbox', { name: /Shade sails/ })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
});
