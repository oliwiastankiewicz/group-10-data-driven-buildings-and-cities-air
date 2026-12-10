import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import GameMode from './GameMode';

const engineMock = vi.hoisted(() => ({
  createGame: vi.fn(() => ({ destroy: vi.fn() }))
}));

vi.mock('../game/engine', () => ({ createGame: engineMock.createGame }));

beforeEach(() => {
  engineMock.createGame.mockClear();
});

it('mounts one engine and destroys it on unmount', () => {
  const { unmount } = render(<GameMode onExit={() => undefined} />);
  expect(engineMock.createGame).toHaveBeenCalledTimes(1);
  const handle = engineMock.createGame.mock.results[0].value;
  unmount();
  expect(handle.destroy).toHaveBeenCalledTimes(1);
});

it('focuses the close button and closes from the button or Escape', async () => {
  const user = userEvent.setup();
  const onExit = vi.fn();
  render(<GameMode onExit={onExit} />);

  const close = screen.getByRole('button', { name: 'Close game mode' });
  expect(close).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: 'Game mode' })).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: 'Sound on' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Game mode' })).toHaveFocus();
  await user.click(close);
  expect(onExit).toHaveBeenCalledTimes(1);

  await user.keyboard('{Escape}');
  expect(onExit).toHaveBeenCalledTimes(2);
});

it('labels the fixed game dataset as separate from the analysis model', () => {
  render(<GameMode onExit={() => undefined} />);
  expect(
    screen.getByRole('dialog', { name: 'Mario vs il Solleone game' })
  ).toBeVisible();
  expect(screen.getByText(/8 July 2026/)).toBeVisible();
  expect(screen.getByText(/15:00/)).toBeVisible();
  expect(screen.getByText(/44\.6 °C/)).toBeVisible();
  expect(screen.getByText(/separate from the analysis model/i)).toBeVisible();
});

it('pairs every StrictMode mount with its own cleanup', () => {
  const { unmount } = render(
    <StrictMode>
      <GameMode onExit={() => undefined} />
    </StrictMode>
  );
  expect(engineMock.createGame).toHaveBeenCalledTimes(2);
  const [first, second] = engineMock.createGame.mock.results.map(
    (result) => result.value
  );
  expect(first.destroy).toHaveBeenCalledTimes(1);
  expect(second.destroy).not.toHaveBeenCalled();

  unmount();
  expect(first.destroy).toHaveBeenCalledTimes(1);
  expect(second.destroy).toHaveBeenCalledTimes(1);
});
