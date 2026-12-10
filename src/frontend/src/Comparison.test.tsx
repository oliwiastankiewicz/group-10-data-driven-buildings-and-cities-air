import { beforeEach, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

beforeEach(() => sessionStorage.clear());
it('shares a selected intervention across views and compares baseline without replacing the map', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/planning']}>
      <App />
    </MemoryRouter>
  );
  expect(
    screen.queryByRole('button', { name: 'Before' })
  ).not.toBeInTheDocument();
  const map = screen.getByLabelText('Map of central Torino');
  const canvas = map.querySelector('canvas');
  await user.click(await screen.findByRole('button', { name: 'Select all' }));
  expect(screen.getByRole('button', { name: 'After' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByText('35.3 °C', { selector: 'dd' })).toBeInTheDocument();
  expect(screen.getByText('70%', { selector: 'dd' })).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Cooling location'), 'n01');
  expect(screen.getByText('29.8 °C · Usable')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Before' }));
  expect(screen.getByText('36.4 °C', { selector: 'dd' })).toBeInTheDocument();
  expect(screen.getByText('36.9 °C · Above threshold')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  expect(
    within(screen.getByRole('tabpanel')).getByText('2 / 5')
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'After' }));
  expect(
    within(screen.getByRole('tabpanel')).getByText('5 / 5')
  ).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Corridor'), 'r2');
  expect(screen.getByText(/1,480 m · 29.0 °C/)).toBeInTheDocument();
  await user.click(screen.getByText('Details', { selector: 'summary' }));
  expect(
    screen.getByRole('button', { name: 'Home → Piazza → Park 15:00: usable' })
  ).toBeInTheDocument();
  expect(map.querySelector('canvas')).toBe(canvas);
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  await user.click(screen.getByText('Details', { selector: 'summary' }));
  expect(
    screen.getByRole('button', { name: 'Baseline 15:00: above threshold' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'With selection 15:00: usable' })
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(
    screen.queryByRole('button', { name: 'Before' })
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByText('36.4 °C', { selector: 'dd' })).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  expect(screen.getByText('2 / 5')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  expect(screen.getByText('8 / 12')).toBeInTheDocument();
});

it('previews an individual toggle and removes comparison when the last selection is cleared', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/planning']}>
      <App />
    </MemoryRouter>
  );
  await user.click(await screen.findByRole('checkbox', { name: /Shade sails/ }));
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByText('36.0 °C', { selector: 'dd' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Before' }));
  expect(screen.getByText('36.4 °C', { selector: 'dd' })).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  await user.click(screen.getByRole('checkbox', { name: /Shade sails/ }));
  expect(
    screen.queryByRole('button', { name: 'After' })
  ).not.toBeInTheDocument();
});

it('matches the selected location and hourly availability at the comfort threshold', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/planning']}>
      <App />
    </MemoryRouter>
  );
  await user.click(await screen.findByRole('checkbox', { name: /Street trees/ }));
  await user.click(screen.getByRole('checkbox', { name: /Cooling refuge/ }));
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  const time = screen.getByRole('slider', { name: 'Hour of day' });
  time.focus();
  await user.keyboard('{ArrowRight}{ArrowRight}');
  fireEvent.change(screen.getByRole('slider', { name: /Comfort threshold/ }), {
    target: { value: '27' }
  });
  await user.selectOptions(screen.getByLabelText('Cooling location'), 'n03');
  expect(screen.getByText('27.0 °C · Usable')).toBeVisible();

  await user.click(screen.getByText('Details', { selector: 'summary' }));
  const availability = within(
    screen.getByRole('group', { name: 'Parco del Valentino hourly availability' })
  );
  expect(
    availability.getByRole('button', { name: 'Parco del Valentino 16:00: usable' })
  ).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Before' }));
  expect(screen.getByText('30.7 °C · Above threshold')).toBeVisible();
  expect(
    availability.getByRole('button', {
      name: 'Parco del Valentino 16:00: above threshold'
    })
  ).toBeVisible();
});
