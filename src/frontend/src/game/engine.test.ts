import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from './engine';
import type { GameAssets } from './engine';
import type { GameData } from './types';

const fakeContext = new Proxy({} as CanvasRenderingContext2D, {
  get(_target, property) {
    if (property === 'measureText') return () => ({ width: 10 });
    return () => undefined;
  },
  set() {
    return true;
  }
});

function gameRoot(): HTMLDivElement {
  const root = document.createElement('div');
  root.innerHTML = `
    <canvas data-game="canvas" width="1040" height="1120"></canvas>
    <div data-game="overlay"></div>
    <div data-game="facts"></div>
    <b data-game="feel"></b>
    <b data-game="time"></b>
    <b data-game="distance"></b>
    <i data-game="feel-bar"></i>
    <div data-game="category"></div>
    <button data-game="start"></button>
    <button data-game="data-toggle"></button>
    <button data-game="mute"></button>
    <span data-game="legend-threshold"></span>
    <canvas data-game="legend-sun" width="16" height="16"></canvas>
    <div class="game-mode__pad">
      <button data-k="up"></button>
      <button data-k="left"></button>
      <button data-k="down"></button>
      <button data-k="right"></button>
    </div>
  `;
  document.body.append(root);
  return root;
}

function fixtureAssets(): GameAssets {
  const data: GameData = {
    w: 8,
    h: 5,
    cell: 5,
    crs: 'EPSG:32632',
    origin: [0, 0],
    time: '2026-07-08T15:00',
    thr: 44.6,
    smooth_m: 35,
    start: [2, 1],
    end: [2, 6],
    landmarks: [{ id: 'jazz', r: 0, c: 0, utci: 45.1 }],
    toret: [],
    ducks: [],
    suns: [[2, 3, 0]],
    safePath: [[2, 1], [1, 1], [1, 6], [2, 6]],
    failPath: [[2, 1], [2, 6]],
    stats: {
      utci_min: 36.2,
      utci_max: 46.6,
      utci_mean: 42.9,
      islands: 1,
      suns: 1,
      island_share: 0.5,
      pct_above_thr: 0.5,
      safe_len_m: 10,
      fail_len_m: 10,
      fail_hit: [0, 0],
      safe_mean_utci: 41,
      fail_mean_utci: 41
    },
    mask: ''
  };
  const mask = new Uint8Array(data.w * data.h).fill(72);
  mask[2 * data.w + 3] = 244;
  data.mask = btoa(String.fromCharCode(...mask));
  const image = document.createElement('canvas');
  image.width = data.w * 4;
  image.height = data.h * 4;
  return { data, base: image, heat: image };
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 0;
  destination = {};
  close = vi.fn(async () => undefined);

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createOscillator() {
    return {
      type: 'square',
      frequency: { value: 0 },
      connect: () => this.createGainProxy(),
      start: () => undefined,
      stop: () => undefined
    };
  }

  createGain() {
    return this.createGainProxy();
  }

  private createGainProxy() {
    return {
      gain: {
        setValueAtTime: () => undefined,
        exponentialRampToValueAtTime: () => undefined
      },
      connect: () => this.createGainProxy()
    };
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    fakeContext
  );
  FakeAudioContext.instances = [];
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createGame', () => {
  it('returns a safe no-op handle when the canvas has no drawing context', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const root = gameRoot();
    const game = createGame(root, { loadAssets: async () => fixtureAssets() });
    expect(() => game.destroy()).not.toThrow();
  });

  it('mounts one engine, starts the frame loop and cleans everything on destroy', async () => {
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame');
    const clearTimeout = vi.spyOn(window, 'clearTimeout');
    const root = gameRoot();

    const game = createGame(root, { loadAssets: async () => fixtureAssets() });
    const overlay = root.querySelector('[data-game="overlay"]')!;
    await vi.advanceTimersByTimeAsync(0);
    expect(overlay).toHaveTextContent('Ready, Mario?');
    expect(vi.getTimerCount()).toBe(1);
    overlay.querySelector<HTMLButtonElement>('[data-action="fail"]')!.click();
    await vi.advanceTimersByTimeAsync(100);
    expect(overlay).toHaveTextContent('Memorize the suns!3');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(overlay).toHaveTextContent('Memorize the suns!2');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(overlay).toHaveTextContent('Memorize the suns!1');
    await vi.advanceTimersByTimeAsync(950);
    expect(overlay).toHaveTextContent('GO!');
    await vi.advanceTimersByTimeAsync(250);
    expect(vi.getTimerCount()).toBe(2); // One frame and the pending burn card.
    game.destroy();
    game.destroy();

    expect(cancelFrame).toHaveBeenCalledTimes(1);
    expect(clearTimeout).toHaveBeenCalled();
    expect(removeListener.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['keydown', 'keyup', 'blur'])
    );
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0].close).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(overlay).not.toHaveTextContent('Mario alla griglia!');
  });

  it('does not touch the DOM after destroy while assets are still loading', async () => {
    const root = gameRoot();
    let resolveAssets: ((assets: GameAssets) => void) | undefined;
    const loading = new Promise<GameAssets>((resolve) => {
      resolveAssets = resolve;
    });

    const game = createGame(root, { loadAssets: () => loading });
    game.destroy();
    resolveAssets?.(fixtureAssets());
    await vi.advanceTimersByTimeAsync(0);

    expect(root.querySelector('[data-game="overlay"]')?.textContent).not.toContain(
      'Ready, Mario?'
    );
    expect(vi.getTimerCount()).toBe(0);
  });
});
