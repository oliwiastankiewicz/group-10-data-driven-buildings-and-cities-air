import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { WorkspaceModeTabs } from './WorkspaceModeTabs';

it('navigates from focus while a route update is still pending', async () => {
  const user = userEvent.setup();
  const navigate = vi.fn();
  render(<WorkspaceModeTabs mode="thermal" onSelect={navigate} />);
  screen.getByRole('tab', {name:'Thermal'}).focus();
  await user.keyboard('{End}{ArrowRight}{End}{ArrowLeft}{Home}');
  expect(navigate.mock.calls.map(([path]) => path)).toEqual(['/planning', '/thermal', '/planning', '/connectivity', '/thermal']);
  expect(screen.getByRole('tab', {name:'Thermal'})).toHaveFocus();
});
