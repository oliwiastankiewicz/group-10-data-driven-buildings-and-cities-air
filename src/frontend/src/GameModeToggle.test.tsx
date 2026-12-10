import { beforeEach, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

beforeEach(() => sessionStorage.clear());

it('opens the game overlay and returns to the same map state on close', async () => {
  const user = userEvent.setup();
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  render(
    <MemoryRouter initialEntries={['/connectivity']}>
      <App />
    </MemoryRouter>,
    { container: root }
  );

  const map = screen.getByLabelText('Map of central Torino');
  const canvas = map.querySelector('canvas');
  const scenario = screen.getByLabelText('Scenario');
  await user.selectOptions(scenario, 'typical');
  const corridor = await screen.findByLabelText('Corridor');
  await user.selectOptions(corridor, 'r2');
  const time = screen.getByRole('slider', { name: 'Hour of day' });
  time.focus();
  await user.keyboard('{ArrowLeft}');

  const toggle = screen.getByRole('button', { name: 'Game mode' });
  async function openGame() {
    await user.click(toggle);
    const dialog = await screen.findByRole('dialog', { name: 'Mario vs il Solleone game' });
    expect(dialog).toBeVisible();
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(root).toHaveAttribute('inert');
    return within(dialog);
  }

  function expectWorkspaceUnchanged() {
    expect(screen.queryByRole('dialog', { name: 'Mario vs il Solleone game' })).not.toBeInTheDocument();
    expect(root).not.toHaveAttribute('inert');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveFocus();
    expect(screen.getByLabelText('Map of central Torino')).toBe(map);
    expect(map.querySelector('canvas')).toBe(canvas);
    expect(screen.getByLabelText('Corridor')).toHaveValue('r2');
    expect(scenario).toHaveValue('typical');
    expect(time).toHaveAttribute('aria-valuenow', '14.5');
  }

  await user.click((await openGame()).getByRole('button', { name: 'Close game mode' }));
  expectWorkspaceUnchanged();

  await openGame();
  await user.keyboard('{Escape}');
  expectWorkspaceUnchanged();

  await user.click((await openGame()).getByRole('button', { name: 'Game mode' }));
  expectWorkspaceUnchanged();
});
