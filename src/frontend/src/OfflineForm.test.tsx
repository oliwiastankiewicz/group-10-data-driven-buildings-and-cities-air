import { AxiosError } from 'axios';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { apiClient } from './api/client';
import { placeFields } from './components/OfflineForm';

const originalAdapter = apiClient.defaults.adapter;
beforeEach(() => sessionStorage.clear());
afterEach(() => { apiClient.defaults.adapter = originalAdapter; });

const route = (distance: number, utci: number) => ({ distance_m: distance, travel_time_min: distance / 80, mean_pet_c: utci });

it('reads place names and longitude, latitude pairs', () => {
  expect(placeFields('start', ' Lo scugnizzo ')).toEqual({ start_name: 'Lo scugnizzo' });
  expect(placeFields('end', '7.6930, 45.0612')).toEqual({ end_lon: 7.693, end_lat: 45.0612 });
});

it('offers the quick form when chat is unavailable and runs the coolest route without the AI service', async () => {
  const forms: unknown[] = [];
  apiClient.defaults.adapter = async (config) => {
    if (config.url === '/chat') {
      throw new AxiosError('Unavailable', 'ERR_BAD_RESPONSE', config, undefined,
        { data: { detail: 'Chat is unavailable' }, status: 503, statusText: 'Error', headers: {}, config });
    }
    forms.push(JSON.parse(config.data));
    return {
      data: {
        success: true, task: 'coolest_route', results: {
          thermal_raster_used: 'UTCI_20260708_1500.tif',
          routes: { shortest: route(839, 43.82), coolest: route(858, 43.72) },
          comparison: { additional_distance_m: 18.95, additional_travel_time_min: 0.24, thermal_difference_c: -0.1 }
        }
      }, status: 200, statusText: 'OK', headers: {}, config
    };
  };
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  const panel = screen.getByRole('tabpanel', { name: 'Chat' });
  await user.type(within(panel).getByLabelText('Message'), 'Coolest route?');
  await user.click(within(panel).getByRole('button', { name: 'Send' }));
  await user.click(await within(panel).findByRole('button', { name: 'Use the quick form instead' }));

  await user.selectOptions(within(panel).getByLabelText('Question'), 'coolest_route');
  await user.selectOptions(within(panel).getByLabelText('Leaving at'), '09');
  await user.click(within(panel).getByRole('button', { name: 'Run' }));

  expect(await within(panel).findByText(/19 m longer and 0.1 °C cooler/)).toBeVisible();
  expect(within(panel).getByText('43.7 °C')).toBeVisible();
  expect(forms[0]).toEqual({
    task: 'coolest_route', start_lon: 7.693038, start_lat: 45.061286, end_name: 'Mamma mia',
    departure_time: '2026-07-08T09:00:00+02:00'
  });
});

it('shows errors returned by the form service', async () => {
  apiClient.defaults.adapter = async (config) => ({
    data: { success: false, task: 'comfortable_hours', error: "No destination matching 'Atlantis' was found." },
    status: 200, statusText: 'OK', headers: {}, config
  });
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/thermal']}><App /></MemoryRouter>);
  await user.click(screen.getByRole('tab', { name: 'Chat' }));
  const panel = screen.getByRole('tabpanel', { name: 'Chat' });
  await user.click(within(panel).getByRole('button', { name: 'Quick form' }));
  const place = within(panel).getByLabelText('Place');
  await user.clear(place);
  await user.type(place, 'Atlantis');
  await user.click(within(panel).getByRole('button', { name: 'Run' }));
  expect(await within(panel).findByRole('alert')).toHaveTextContent("No destination matching 'Atlantis' was found.");
});
