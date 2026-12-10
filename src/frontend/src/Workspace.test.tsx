import { beforeEach, expect, it } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

beforeEach(() => sessionStorage.clear());
export function openWorkspace(path = '/thermal') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

it('opens one map in 2D and switches modes without losing the map or shared inputs', async () => {
  const user = userEvent.setup();
  openWorkspace();
  expect(screen.getByRole('button', { name: '2D' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const map = screen.getByLabelText('Map of central Torino');
  const canvas = map.querySelector('canvas');
  await user.selectOptions(screen.getByLabelText('Scenario'), 'typical');
  await user.keyboard('{Tab}');
  // jsdom has no WebGL; the browser outcome check verifies 3D rendering.
  expect(screen.getByRole('button', { name: '3D' })).toBeDisabled();
  const time = screen.getByRole('slider', { name: 'Hour of day' });
  time.focus();
  await user.keyboard('{ArrowLeft}');
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  expect(screen.getByLabelText('Map of central Torino')).toBe(map);
  expect(map.querySelector('canvas')).toBe(canvas);
  expect(screen.getByLabelText('Scenario')).toHaveValue('typical');
  expect(time).toHaveAttribute('aria-valuenow', '14.5');
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  expect(screen.getByLabelText('Map of central Torino')).toBe(map);
  expect(screen.queryByText('Simulated scenario')).not.toBeInTheDocument();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
});

it('offers relevant layers per mode and keeps detailed analysis out of the default panel', async () => {
  const user = userEvent.setup();
  openWorkspace();
  await user.click(screen.getByRole('button', { name: 'Layers' }));
  expect(
    screen.getByRole('checkbox', { name: 'Temperature field' })
  ).toBeChecked();
  expect(
    screen.getByRole('checkbox', { name: 'Cooling routes' })
  ).not.toBeChecked();
  await user.click(screen.getByRole('checkbox', { name: 'Buildings' }));
  expect(screen.getByRole('checkbox', { name: 'Buildings' })).not.toBeChecked();
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  await user.click(screen.getByRole('button', { name: 'Layers' }));
  expect(
    screen.getByRole('checkbox', { name: 'Temperature field' })
  ).not.toBeChecked();
  expect(
    screen.getByRole('checkbox', { name: 'Cooling routes' })
  ).toBeChecked();
  expect(screen.getByLabelText('Corridor')).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Corridor'), 'r2');
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  await user.selectOptions(screen.getByLabelText('Cooling location'), 'n03');
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  expect(screen.getByLabelText('Corridor')).toHaveValue('r2');
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByLabelText('Cooling location')).toHaveValue('n03');
  expect(screen.getByRole('table', { hidden: true })).not.toBeVisible();
  await user.click(screen.getByText('Details', { selector: 'summary' }));
  expect(screen.getByRole('table')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Hide panel' }));
  expect(
    screen.getByRole('button', { name: 'Show panel' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Cooling location')).not.toBeVisible();
});

it('keeps preferences and provenance in dismissible utilities and resets the workspace', async () => {
  const user = userEvent.setup();
  openWorkspace('/settings');
  const settings = screen.getByRole('dialog', { name: 'Settings' });
  await user.selectOptions(
    within(settings).getByLabelText('Temperature units'),
    'F'
  );
  fireEvent.change(within(settings).getByLabelText(/Comfort threshold/), {
    target: { value: '30' }
  });
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText('97.5 °F')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  await user.click(screen.getByRole('button', { name: 'Settings' }));
  expect(screen.getByLabelText('Temperature units')).toHaveValue('F');
  expect(
    within(screen.getByRole('dialog')).getByLabelText(/Comfort threshold/)
  ).toHaveValue('30');
  await user.click(screen.getByRole('button', { name: 'Reset all settings' }));
  expect(screen.getByLabelText('Temperature units')).toHaveValue('C');
  expect(screen.getByLabelText('Scenario')).toHaveValue('heatwave');
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Info' }));
  expect(
    within(screen.getByRole('dialog', { name: 'Info' })).getByText(
      /deterministic sample data/i
    )
  ).toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(
    screen.queryByText(/deterministic sample data/i)
  ).not.toBeInTheDocument();
});

it.each([
  ['/thermal', 'Thermal'],
  ['/connectivity', 'Connectivity'],
  ['/planning', 'Interventions'],
  ['/thermal', 'Thermal']
])('opens legacy URL %s as the corresponding map mode', (path, label) => {
  openWorkspace(path);
  expect(screen.getByRole('tab', { name: label })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  expect(screen.getByLabelText('Map of central Torino')).toBeInTheDocument();
});

it('recomputes thermal details and intervention previews without extra pages', async () => {
  const user = userEvent.setup();
  openWorkspace();
  await user.click(screen.getByText('Details', { selector: 'summary' }));
  const chart = screen.getByRole('img', { name: 'Hourly temperatures' });
  const profile = chart.querySelector('polyline')!.getAttribute('points');
  await user.selectOptions(screen.getByLabelText('Scenario'), 'typical');
  expect(chart.querySelector('polyline')!.getAttribute('points')).not.toBe(
    profile
  );
  expect(screen.getByText('32.0 °C', { selector: 'dd' })).toBeInTheDocument();
  const strip = screen.getByRole('group', {
    name: 'Piazza Castello hourly availability'
  });
  const fills = Array.from(strip.querySelectorAll('rect')).map((r) =>
    r.getAttribute('fill')
  );
  fireEvent.change(screen.getByRole('slider', { name: /Comfort threshold/ }), {
    target: { value: '26' }
  });
  expect(
    Array.from(strip.querySelectorAll('rect')).map((r) =>
      r.getAttribute('fill')
    )
  ).not.toEqual(fills);
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  await user.click(screen.getByRole('button', { name: 'Select all' }));
  expect(screen.getByRole('checkbox', { name: /Shade sails/ })).toBeChecked();
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  expect(screen.getByRole('checkbox', { name: /Shade sails/ })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(
    screen.getByRole('checkbox', { name: /Shade sails/ })
  ).not.toBeChecked();
});
