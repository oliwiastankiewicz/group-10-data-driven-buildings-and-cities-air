import { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { apiClient } from './api/client';

const originalAdapter = apiClient.defaults.adapter;
beforeEach(() => sessionStorage.clear());
afterEach(() => { apiClient.defaults.adapter = originalAdapter; });

it('keeps the map, inputs and conversation while switching chat and analysis', async () => {
  const requests: unknown[] = [];
  apiClient.defaults.adapter = async (config) => {
    requests.push(JSON.parse(config.data));
    return { data: { reply: 'Try the shaded route.', session_id: JSON.parse(config.data).session_id, demo_data: true }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
  const map = screen.getByLabelText('Map of central Torino');
  const canvas = map.querySelector('canvas');
  await user.selectOptions(screen.getByLabelText('Scenario'), 'typical');
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  await user.type(screen.getByLabelText('Message'), 'Find me a cool route');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Try the shaded route.')).toBeVisible();
  expect(requests[0]).toMatchObject({ message: 'Find me a cool route', user_role: 'citizen' });
  await user.click(screen.getByRole('tab', { name: 'Analysis' }));
  expect(screen.getByLabelText('Map of central Torino')).toBe(map);
  expect(map.querySelector('canvas')).toBe(canvas);
  expect(screen.getByLabelText('Scenario')).toHaveValue('typical');
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  expect(screen.getByText('Try the shaded route.')).toBeVisible();
});

it('renders assistant Markdown as readable headings and tables', async () => {
  apiClient.defaults.adapter = async (config) => ({
    data: {
      reply: '### Cooler walk\n\n| Route | Mean UTCI |\n| --- | --- |\n| Shaded | 43.4 °C |',
      session_id: JSON.parse(config.data).session_id,
      demo_data: true
    },
    status: 200, statusText: 'OK', headers: {}, config
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  const panel = screen.getByRole('tabpanel', { name: 'Chat' });
  await user.type(within(panel).getByLabelText('Message'), 'Which route is cooler?');
  await user.click(within(panel).getByRole('button', { name: 'Send' }));
  expect(await within(panel).findByRole('heading', { name: 'Cooler walk' })).toBeVisible();
  expect(within(panel).getByRole('table')).toBeVisible();
  expect(within(panel).getByRole('columnheader', { name: 'Mean UTCI' })).toBeVisible();
});


it('shows pending state and prevents duplicate sends until the response arrives', async () => {
  let finish!: (value: AxiosResponse) => void;
  apiClient.defaults.adapter = (config) => new Promise((resolve) => {
    finish = (value) => resolve({ ...value, data: { ...value.data, session_id: JSON.parse(config.data).session_id }, config });
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  await user.type(screen.getByLabelText('Message'), 'Help with shade');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(within(screen.getByRole('tabpanel', { name: 'Chat' })).getByRole('status')).toHaveTextContent('ShadePath is thinking');
  expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
  expect(screen.getByLabelText('Message')).toBeDisabled();
  await act(async () => finish({ data: { reply: 'Use the porticoes.', demo_data: true }, status: 200, statusText: 'OK', headers: {}, config: {} } as AxiosResponse));
  expect(within(screen.getByRole('tabpanel', { name: 'Chat' })).queryByRole('status')).not.toBeInTheDocument();
});

it.each([503, 0, 400])('keeps the draft after error %s and lets the user retry', async (status) => {
  let fail = true;
  apiClient.defaults.adapter = async (config) => {
    if (fail) throw new AxiosError('Transport failed', 'ERR_NETWORK', config, undefined,
      status ? { data: {}, status, statusText: 'Error', headers: {}, config } : undefined);
    return { data: { reply: 'Recovered reply.', session_id: JSON.parse(config.data).session_id, demo_data: true }, status: 200, statusText: 'OK', headers: {}, config };
  };
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  await user.type(screen.getByLabelText('Message'), 'Please help');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(await within(screen.getByRole('tabpanel', { name: 'Chat' })).findByRole('alert')).toHaveTextContent(status === 400 ? 'could not be sent' : 'unavailable');
  expect(screen.getByLabelText('Message')).toHaveValue('Please help');
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(await screen.findByText('Recovered reply.')).toBeVisible();
  expect(within(screen.getByRole('tabpanel', { name: 'Chat' })).queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Message')).toHaveValue('');
});
