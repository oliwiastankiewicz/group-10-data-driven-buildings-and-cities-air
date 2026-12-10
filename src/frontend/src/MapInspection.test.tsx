import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal('PointerEvent', MouseEvent);
});
afterEach(() => vi.unstubAllGlobals());
function pick(canvas: HTMLCanvasElement, x: number, y: number) {
  fireEvent.pointerDown(canvas, { clientX: x, clientY: y });
  fireEvent.pointerUp(canvas, { clientX: x, clientY: y });
}
it('selects map nodes/routes, excludes filtered paths, and retains context in the canvas fallback', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/connectivity']}>
      <App />
    </MemoryRouter>
  );
  const canvas = screen
    .getByLabelText('Map of central Torino')
    .querySelector('canvas')!;
  // 800×600 fallback projection: 600/104 px per world unit, centered at (2,4).
  pick(canvas, 538, 352); // r2 heading south toward Valentino
  expect(screen.getByLabelText('Corridor')).toHaveValue('r2');
  expect(screen.getByText('Piazza → Parco del Valentino')).toBeInTheDocument();
  expect(screen.getByText(/1,480 m · 34.2 °C/)).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByText(/1,480 m · 34.2 °C/)).toBeVisible();
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  pick(canvas, 388, 277); // Piazza Castello
  expect(screen.getByText('36.9 °C · Above threshold')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Interventions' }));
  expect(screen.getByText('36.9 °C · Above threshold')).toBeVisible();
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  await user.click(screen.getByRole('checkbox', { name: 'Heat barriers' }));
  pick(canvas, 296, 202); // r3, now hidden
  expect(screen.getByLabelText('Corridor')).toHaveValue('r2');
  expect(screen.getByText('36.9 °C · Above threshold')).toBeVisible();
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByLabelText('Cooling location')).toHaveValue('n01');
  expect(
    screen.getByLabelText('Map of central Torino').querySelector('canvas')
  ).toBe(canvas);
  await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
  await user.selectOptions(screen.getByLabelText('Scenario'), 'typical');
  expect(screen.getByText('32.5 °C · Above threshold')).toBeVisible();
  // At 15:00 the same corridor is now open in Typical summer.
  pick(canvas, 538, 352);
  expect(screen.getByText(/1,480 m · 29.8 °C/)).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: 'Open routes' }));
  pick(canvas, 296, 202);
  expect(screen.getByLabelText('Corridor')).toHaveValue('r2');
  await user.click(screen.getByRole('button', { name: 'Layers' }));
  await user.click(screen.getByRole('checkbox', { name: 'Cooling nodes' }));
  pick(canvas, 584, 467); // hidden Valentino node
  await user.click(screen.getByRole('tab', { name: 'Thermal' }));
  expect(screen.getByLabelText('Cooling location')).toHaveValue('n01');
});

it('keeps the highlighted corridor selected on its shared segment', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/connectivity']}>
      <App />
    </MemoryRouter>
  );
  const canvas = screen
    .getByLabelText('Map of central Torino')
    .querySelector('canvas')!;
  const corridor = await screen.findByRole('combobox', { name: 'Corridor' });
  pick(canvas, 296, 202); // Piazza → Giardini Reali, on its distinct leg
  expect(corridor).toHaveValue('r3');
  pick(canvas, 325, 219); // the highlighted path overlaps r1 here
  expect(corridor).toHaveValue('r3');
  expect(screen.getByText('Piazza → Giardini Reali')).toBeVisible();

  pick(canvas, 538, 352); // a visibly distinct corridor remains pickable
  expect(corridor).toHaveValue('r2');
  pick(canvas, 296, 202);
  await user.click(screen.getByRole('checkbox', { name: 'Heat barriers' }));
  pick(canvas, 325, 219); // r3 is hidden, so only the open route can win
  expect(corridor).toHaveValue('r1');
});

it('shows hover data independently of pinned selection and clears on drag, leave and filters', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/connectivity']}><App /></MemoryRouter>);
  const canvas = screen.getByLabelText('Map of central Torino').querySelector('canvas')!;
  await user.selectOptions(await screen.findByLabelText('Corridor'), 'r1');
  fireEvent.pointerMove(canvas, {clientX:538, clientY:352});
  expect(within(screen.getByRole('tooltip')).getByText(/1,480 m · 34.2 °C/)).toBeVisible();
  expect(screen.getByRole('tooltip')).toHaveTextContent('Piazza → Parco del Valentino');
  expect(screen.getByLabelText('Corridor')).toHaveValue('r1');
  fireEvent.pointerDown(canvas, {clientX:538,clientY:352});
  fireEvent.pointerMove(canvas, {clientX:550,clientY:352});
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  fireEvent.pointerUp(canvas, {clientX:550,clientY:352});
  expect(screen.getByLabelText('Corridor')).toHaveValue('r1');
  await user.click(screen.getByRole('button',{name:'Reset camera'}));
  pick(canvas,538,352);
  expect(screen.getByLabelText('Corridor')).toHaveValue('r2');
  fireEvent.pointerMove(canvas, {clientX:538,clientY:352});
  expect(screen.getByRole('tooltip')).toHaveTextContent('Heat barrier');
  await user.click(screen.getByRole('checkbox',{name:'Heat barriers'}));
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  fireEvent.pointerMove(canvas, {clientX:538,clientY:352});
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  fireEvent.pointerMove(canvas, {clientX:388,clientY:277});
  expect(screen.getByRole('tooltip')).toHaveTextContent('36.9 °C · Above threshold');
  fireEvent.pointerLeave(canvas);
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});
