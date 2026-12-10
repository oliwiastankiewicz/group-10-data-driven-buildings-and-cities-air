import { SPR } from './sprites';
import {
  cellAt,
  decodeMask,
  heatCategory,
  isFreeAt,
  isHeatIsland,
  nearestLandmarkId,
  utciForCell
} from './rules';
import type { GameData, Landmark, Point } from './types';

const S = 4;
const SPEED = 12;
const AUTO = 14;
const MEMO = 3000;
const GAME_FONT = '"Solleone Pixelify Sans", sans-serif';

const REAL: Record<string, string> = {
  cappuccini: 'Monte dei Cappuccini',
  granmadre: 'the Gran Madre',
  vittorio: 'Piazza Vittorio',
  mole: 'the Mole',
  murazzi: 'the Murazzi',
  umberto: 'Ponte Umberto I',
  ponte_ve: 'Ponte Vittorio Emanuele I',
  jazz: 'Piazzale Valdo Fusi',
  po: 'the Po'
};

type Key = 'up' | 'down' | 'left' | 'right';
type Mode = 'loading' | 'title' | 'memorize' | 'play' | 'burned' | 'win';
type AutoRoute = 'safe' | 'fail' | null;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  smoke?: boolean;
}

interface GameState {
  mode: Mode;
  keys: Record<Key, boolean>;
  heatA: number;
  dataView: boolean;
  fx: Particle[];
  said: Record<string, number>;
  x: number;
  y: number;
  face: number;
  moving: boolean;
  trail: Point[];
  dist: number;
  sumU: number;
  nU: number;
  maxU: number;
  t0: number;
  auto: AutoRoute;
  ai: number;
  start: number;
  end: number;
  boss: number;
  cd: number;
  bubble: { text: string; until: number } | null;
}

interface GameElements {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  overlay: HTMLDivElement;
  facts: HTMLDivElement;
  feel: HTMLElement;
  time: HTMLElement;
  distance: HTMLElement;
  feelBar: HTMLElement;
  category: HTMLElement;
  startButton: HTMLButtonElement;
  dataButton: HTMLButtonElement;
  muteButton: HTMLButtonElement;
  legendThreshold: HTMLElement;
  legendSun: HTMLCanvasElement | null;
}

export interface GameAssets {
  data: GameData;
  base: CanvasImageSource;
  heat: CanvasImageSource;
}

export interface GameOptions {
  loadAssets?: () => Promise<GameAssets>;
}

export interface GameHandle {
  destroy: () => void;
}

const KEYMAP: Record<string, Key> = {
  arrowup: 'up',
  w: 'up',
  arrowdown: 'down',
  s: 'down',
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right'
};

function loadImage(source: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const image = new Image();
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      cleanup();
      image.removeAttribute('src');
      reject(signal.reason);
    };
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error(`Could not load ${source}`));
    };
    signal.addEventListener('abort', cancel, { once: true });
    image.src = source;
  });
}

async function defaultLoad(
  assetBase: string,
  signal: AbortSignal
): Promise<GameAssets> {
  const [data, base, heat] = await Promise.all([
    fetch(`${assetBase}data.json`, { signal }).then((response) => {
      if (!response.ok) throw new Error(`Game data: ${response.status}`);
      return response.json() as Promise<GameData>;
    }),
    loadImage(`${assetBase}base.png`, signal),
    loadImage(`${assetBase}heat.png`, signal)
  ]);
  return { data, base, heat };
}

export function createGame(
  root: HTMLElement,
  options: GameOptions = {}
): GameHandle {
  const query = <T extends HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-game="${name}"]`);

  const overlay = query<HTMLDivElement>('overlay');
  const canvas = query<HTMLCanvasElement>('canvas');
  const context = canvas?.getContext('2d');
  if (!canvas || !context) {
    if (overlay) {
      overlay.innerHTML = '<div class="game-mode__card" role="alert"><h2>Canvas is unavailable</h2><p>This browser could not start the game.</p></div>';
    }
    return { destroy: () => undefined };
  }

  const facts = query<HTMLDivElement>('facts');
  const feel = query<HTMLElement>('feel');
  const time = query<HTMLElement>('time');
  const distance = query<HTMLElement>('distance');
  const feelBar = query<HTMLElement>('feel-bar');
  const category = query<HTMLElement>('category');
  const startButton = query<HTMLButtonElement>('start');
  const dataButton = query<HTMLButtonElement>('data-toggle');
  const muteButton = query<HTMLButtonElement>('mute');
  const legendThreshold = query<HTMLElement>('legend-threshold');
  const legendSun = query<HTMLCanvasElement>('legend-sun');

  if (
    !overlay ||
    !facts ||
    !feel ||
    !time ||
    !distance ||
    !feelBar ||
    !category ||
    !startButton ||
    !dataButton ||
    !muteButton ||
    !legendThreshold
  ) {
    return { destroy: () => undefined };
  }

  return mountGame(root, {
    canvas, context, overlay, facts, feel, time, distance, feelBar, category,
    startButton, dataButton, muteButton, legendThreshold, legendSun
  }, options);
}

function mountGame(root: HTMLElement, {
  canvas, context, overlay, facts, feel, time, distance, feelBar, category,
  startButton, dataButton, muteButton, legendThreshold, legendSun
}: GameElements, options: GameOptions): GameHandle {
  let data: GameData | null = null;
  let code: Uint8Array | null = null;
  let width = 0;
  let height = 0;
  let base: CanvasImageSource | null = null;
  let heat: CanvasImageSource | null = null;
  const fire: HTMLCanvasElement[] = [];
  const landmarks: Partial<Record<string, Landmark>> = {};
  let overlayTimer: number | undefined;
  let resultMarkup = '';
  const padBindings: {
    element: HTMLButtonElement;
    down: (event: Event) => void;
    up: () => void;
  }[] = [];
  let frameId = 0;
  let last = performance.now();
  let hudTime = 0;
  let disposed = false;
  let audio: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let muted = false;
  const abort = new AbortController();

  const state: GameState = {
    mode: 'loading',
    keys: { up: false, down: false, left: false, right: false },
    heatA: 0,
    dataView: false,
    fx: [],
    said: {},
    x: 0,
    y: 0,
    face: 1,
    moving: false,
    trail: [],
    dist: 0,
    sumU: 0,
    nU: 0,
    maxU: 0,
    t0: 0,
    auto: null,
    ai: 0,
    start: 0,
    end: 0,
    boss: 0,
    cd: 0,
    bubble: null
  };
  const padKeys = { ...state.keys };

  const cell = (x: number, y: number) =>
    code ? cellAt(code, width, height, x, y) : 0;
  const utci = (x: number, y: number) => utciForCell(cell(x, y));
  const free = (x: number, y: number) =>
    code ? isFreeAt(code, width, height, x, y) : false;
  const near = (x: number, y: number) =>
    nearestLandmarkId(data?.landmarks ?? [], x, y);

  function setOverlay(markup: string): void {
    if (overlay.contains(document.activeElement)) canvas.focus({ preventScroll: true });
    overlay.innerHTML = markup;
  }

  function clearOverlayTimer(): void {
    if (overlayTimer !== undefined) window.clearTimeout(overlayTimer);
    overlayTimer = undefined;
  }

  function scheduleOverlay(callback: () => void, delay: number): void {
    clearOverlayTimer();
    overlayTimer = window.setTimeout(() => {
      overlayTimer = undefined;
      callback();
    }, delay);
  }

  function audioOutput() {
    if (muted || disposed) return null;
    const AudioCtor = window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audio ??= new AudioCtor();
    if (!masterGain) {
      masterGain = audio.createGain();
      masterGain.connect(audio.destination);
    }
    return { audio, output: masterGain };
  }

  function tone(
    frequency: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.05,
    when = 0
  ): void {
    try {
      const sound = audioOutput();
      if (!sound) return;
      const { audio, output } = sound;
      const start = audio.currentTime + when;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(1e-4, start + duration);
      oscillator.connect(gain).connect(output);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      // Audio is optional; browsers may block it until a gesture.
    }
  }

  function sizzle(): void {
    try {
      const sound = audioOutput();
      if (!sound) return;
      const { audio, output } = sound;
      const sampleCount = Math.floor(audio.sampleRate * 0.9);
      const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let index = 0; index < sampleCount; index++) {
        channel[index] =
          (Math.random() * 2 - 1) * (1 - index / sampleCount) * 0.35;
      }
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 2500;
      source.buffer = buffer;
      source.connect(filter).connect(output);
      source.start();
    } catch {
      // Audio is optional.
    }
    [392, 330, 262, 196].forEach((frequency, index) =>
      tone(frequency, 0.18, 'sawtooth', 0.05, 0.12 * index)
    );
  }

  const jingle = () =>
    [262, 330, 392, 494, 587, 523].forEach((frequency, index) =>
      tone(frequency, 0.22, 'triangle', 0.07, 0.11 * index)
    );

  function buildFire(): void {
    const mask = code;
    if (!mask) return;
    for (let frame = 0; frame < 3; frame++) {
      const fireCanvas = document.createElement('canvas');
      fireCanvas.width = width * S;
      fireCanvas.height = height * S;
      const fireContext = fireCanvas.getContext('2d');
      if (!fireContext) continue;
      const colors = ['#ff3b1f', '#ff7a1a', '#ffb21f', '#e8231c', '#ffd23f'];
      const isIsland = (index: number) =>
        index >= 0 && index < mask.length && isHeatIsland(mask[index]);
      for (let index = 0; index < width * height; index++) {
        if (!isIsland(index)) continue;
        fireContext.fillStyle =
          colors[((index * 2654435761 + frame * 977) >>> 0) % 5];
        fireContext.fillRect(
          (index % width) * S,
          ((index / width) | 0) * S,
          S,
          S
        );
      }
      fireContext.fillStyle = '#2a1b18';
      for (let index = 0; index < width * height; index++) {
        if (!isIsland(index)) continue;
        const px = (index % width) * S;
        const py = ((index / width) | 0) * S;
        if (!isIsland(index - width)) fireContext.fillRect(px, py, S, 2);
        if (!isIsland(index + width)) {
          fireContext.fillRect(px, py + S - 2, S, 2);
        }
        if (index % width === 0 || !isIsland(index - 1)) {
          fireContext.fillRect(px, py, 2, S);
        }
        if (index % width === width - 1 || !isIsland(index + 1)) {
          fireContext.fillRect(px + S - 2, py, 2, S);
        }
      }
      fire.push(fireCanvas);
    }
  }

  async function load(): Promise<void> {
    setOverlay('<div class="game-mode__card" role="status"><h2>Loading Torino…</h2><p>Fetching the 5 m heat raster</p></div>');
    try {
      const assets = options.loadAssets
        ? await options.loadAssets()
        : await defaultLoad(`${import.meta.env.BASE_URL}game/`, abort.signal);
      if (disposed) return;
      data = assets.data;
      base = assets.base;
      heat = assets.heat;
      width = data.w;
      height = data.h;
      code = decodeMask(data.mask);
      if (code.length !== width * height) throw new Error('Invalid game mask size');
      data.landmarks.forEach((landmark) => {
        landmarks[landmark.id] = landmark;
      });
      buildFire();
      legendThreshold.textContent = data.thr.toFixed(1);
      legendSun?.getContext('2d')?.drawImage(SPR.sunFrame(16, 1, 0), 0, 0);
      showFacts(data);
    } catch {
      if (disposed) return;
      abort.abort();
      setOverlay('<div class="game-mode__card" role="alert"><h2>Map did not load</h2><p>Close game mode and open it again to retry.</p></div>');
      return;
    }
    title();
    last = performance.now();
    frameId = window.requestAnimationFrame(loop);
  }

  function showFacts(data: GameData): void {
    const stats = data.stats;
    const entries = [
      [
        `${stats.utci_min}–${stats.utci_max} °C`,
        'UTCI “feels-like” range on walkable ground at 15:00. Buildings are blank; the Po and its banks are the coolest.'
      ],
      [
        `${stats.islands} islands`,
        `Streets where the ${data.smooth_m} m average is at least ${data.thr} °C, in clusters of 1,000 m² or more. ${Math.round(stats.island_share * 100)}% of walkable ground.`
      ],
      [
        `${stats.suns} suns`,
        'About one burning sun per 2,000 m² of heat island, spread inside each island so big islands get more suns.'
      ],
      [
        `${stats.safe_len_m.toLocaleString()} m`,
        `The coolest safe route found on this map. The straight shortcut is ${stats.fail_len_m.toLocaleString()} m and runs into Piazza Vittorio's heat.`
      ]
    ];
    facts.replaceChildren(...entries.map(([label, text]) => {
      const entry = document.createElement('div');
      const heading = document.createElement('b');
      heading.textContent = label;
      entry.append(heading, text);
      return entry;
    }));
  }

  function title(): void {
    if (!data) return;
    state.mode = 'title';
    place(data.start);
    state.trail = [];
    state.dataView = false;
    syncData();
    setOverlay(`<div class="game-mode__card"><h2>Ready, Mario?</h2><p>The heat map flashes for <b>3 seconds</b>. Remember where the suns burn, then walk Mario from <b>X</b> to <b>O</b> without touching one.</p>
      <div class="game-mode__btns"><button data-action="start">Start: memorize!</button><button class="alt" data-action="safe">Watch the smart route</button><button class="alt" data-action="fail">Watch the shortcut</button></div></div>`);
  }

  function place(point: Point): void {
    state.x = point[1] + 0.5;
    state.y = point[0] + 0.5;
    state.face = 1;
    state.moving = false;
  }

  function run(auto: AutoRoute): void {
    if (!data || state.mode === 'loading') return;
    clearOverlayTimer();
    resultMarkup = '';
    place(data.start);
    Object.assign(state, {
      mode: 'memorize',
      t0: performance.now(),
      auto,
      ai: 1,
      trail: [[state.x, state.y]],
      dist: 0,
      sumU: 0,
      nU: 0,
      maxU: 0,
      cd: 0,
      fx: [],
      bubble: null,
      said: {},
      dataView: false,
      boss: 0
    });
    syncData();
    tone(523, 0.12);
    startButton.textContent = 'Restart';
  }

  function syncData(): void {
    startButton.disabled = state.mode === 'loading';
    dataButton.textContent = state.dataView ? 'Hide heat data' : 'Show heat data';
    dataButton.disabled =
      state.mode === 'loading' || state.mode === 'memorize' || state.mode === 'play';
  }

  function say(key: string, text: string, cooldown = 9000): void {
    const now = performance.now();
    if (state.said[key] && now - state.said[key] < cooldown) return;
    state.said[key] = now;
    state.bubble = { text, until: now + 2600 };
  }

  function loop(now: number): void {
    if (disposed) return;
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(delta, now);
    render(now);
    if (now - hudTime > 90) {
      hud(now);
      hudTime = now;
    }
    frameId = window.requestAnimationFrame(loop);
  }

  function update(delta: number, now: number): void {
    if (!data) return;
    const showAll =
      state.mode === 'memorize' ||
      state.mode === 'burned' ||
      state.mode === 'win' ||
      state.dataView;
    state.heatA += ((showAll ? 1 : 0) - state.heatA) * Math.min(1, delta * 9);

    if (state.mode === 'memorize') {
      const left = MEMO - (now - state.t0);
      const countdown = Math.ceil(left / 1000);
      if (state.cd !== countdown && left > 0) {
        state.cd = countdown;
        tone(countdown === 1 ? 880 : 660, 0.1);
        setOverlay(`<div class="game-mode__banner" role="status">Memorize the suns!</div><div class="game-mode__big">${countdown}</div>`);
      }
      if (left <= 0) {
        state.mode = 'play';
        state.cd = 0;
        state.start = now;
        syncData();
        tone(1046, 0.15);
        setOverlay('<div class="game-mode__toast" role="status">GO!</div>');
        scheduleOverlay(() => setOverlay(''), 700);
        say('go', 'Andiamo! The gig starts at 15:30!');
      }
      return;
    }

    if (state.mode !== 'play') {
      state.fx.forEach((particle) => {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.life -= delta;
      });
      state.fx = state.fx.filter((particle) => particle.life > 0);
      return;
    }

    let vx = 0;
    let vy = 0;
    let step = SPEED * delta;
    if (state.auto) {
      const path = state.auto === 'safe' ? data.safePath : data.failPath;
      const target = path[Math.min(state.ai, path.length - 1)];
      const targetX = target[1] + 0.5;
      const targetY = target[0] + 0.5;
      const targetDistance = Math.hypot(targetX - state.x, targetY - state.y);
      // Turning early can cut across a building corner and stall autopilot.
      if (targetDistance < 1e-6) {
        state.ai++;
      } else {
        vx = (targetX - state.x) / targetDistance;
        vy = (targetY - state.y) / targetDistance;
        step = Math.min(AUTO * delta, targetDistance);
      }
    } else {
      vx = Number(state.keys.right || padKeys.right) - Number(state.keys.left || padKeys.left);
      vy = Number(state.keys.down || padKeys.down) - Number(state.keys.up || padKeys.up);
      const magnitude = Math.hypot(vx, vy);
      if (magnitude) {
        vx /= magnitude;
        vy /= magnitude;
      }
    }

    state.moving = Boolean(vx || vy);
    if (vx) state.face = vx > 0 ? 1 : -1;
    while (step > 0 && state.mode === 'play') {
      const slice = Math.min(0.35, step);
      step -= slice;
      const nextX = state.x + vx * slice;
      const nextY = state.y + vy * slice;
      const oldX = state.x;
      const oldY = state.y;
      if (free(nextX, nextY)) {
        state.x = nextX;
        state.y = nextY;
      } else if (free(nextX, state.y)) {
        state.x = nextX;
      } else if (free(state.x, nextY)) {
        state.y = nextY;
      }
      const moved = Math.hypot(state.x - oldX, state.y - oldY);
      state.dist += moved;
      const currentUtci = utci(state.x, state.y);
      if (currentUtci && moved) {
        state.sumU += currentUtci * moved;
        state.nU += moved;
        state.maxU = Math.max(state.maxU, currentUtci);
      }
      const trailEnd = state.trail[state.trail.length - 1];
      if (Math.hypot(state.x - trailEnd[0], state.y - trailEnd[1]) > 0.6) {
        state.trail.push([state.x, state.y]);
      }
      if (isHeatIsland(cell(state.x, state.y))) return burn(now);
      if (
        Math.hypot(
          state.x - data.end[1] - 0.5,
          state.y - data.end[0] - 0.5
        ) < 1.6
      ) {
        return win(now);
      }
    }

    const currentUtci = utci(state.x, state.y) ?? 40;
    const where = near(state.x, state.y);
    if (currentUtci >= 44.2) {
      say(
        'hot',
        Math.random() < 0.5 ? 'Mamma mia, che caldo!' : 'My sandals are melting…'
      );
    } else if (currentUtci < 40.3) {
      say('cool', 'Ahh… a breeze from the Po!');
    }
    if (
      data.toret.some(
        (point) =>
          Math.hypot(point[1] + 0.5 - state.x, point[0] + 0.5 - state.y) < 4
      )
    ) {
      say('toret', 'A Toret! Acqua fresca!', 15000);
    }
    if (
      where === 'vittorio' &&
      landmarks.vittorio &&
      Math.hypot(
        landmarks.vittorio.c - state.x,
        landmarks.vittorio.r - state.y
      ) < 14
    ) {
      say('pan', 'Smells like frittata in here…', 15000);
    }
    if (
      where === 'granmadre' &&
      landmarks.granmadre &&
      Math.hypot(
        landmarks.granmadre.c - state.x,
        landmarks.granmadre.r - state.y
      ) < 12
    ) {
      say('gel', 'A gelato dome! Focus, Mario.', 15000);
    }
  }

  function burn(now: number): void {
    state.mode = 'burned';
    state.end = now;
    state.boss = now;
    state.bubble = null;
    sizzle();
    syncData();
    for (let index = 0; index < 26; index++) {
      state.fx.push({
        x: state.x,
        y: state.y - 4,
        vx: (Math.random() - 0.5) * 10,
        vy: -4 - Math.random() * 10,
        life: 1 + Math.random() * 1.5,
        smoke: true
      });
    }
    const currentUtci = utci(state.x, state.y) ?? 0;
    const place = REAL[near(state.x, state.y)] ?? 'a heat island';
    scheduleOverlay(() => {
      resultMarkup = `<div class="game-mode__card game-mode__card--bl"><h2>Mario alla griglia!</h2><p>He walked into a heat island near <b>${place}</b>, where it feels like <b>${currentUtci.toFixed(1)} °C</b>: ${heatCategory(currentUtci).toLowerCase()}.</p>
        <p>The map showed this sun for 3 seconds. Data is important: memorize it.</p>
        <div class="game-mode__btns"><button data-action="start">Try again</button><button class="alt" data-action="safe">Watch the smart route</button></div></div>`;
      if (!state.dataView) setOverlay(resultMarkup);
    }, 1100);
  }

  function win(now: number): void {
    if (!data) return;
    state.mode = 'win';
    state.end = now;
    state.bubble = {
      text: 'Che figata! It is freezing in here!',
      until: now + 4000
    };
    jingle();
    syncData();
    for (let index = 0; index < 60; index++) {
      state.fx.push({
        x: state.x + (Math.random() - 0.5) * 40,
        y: state.y - 30 - Math.random() * 20,
        vx: (Math.random() - 0.5) * 3,
        vy: 6 + Math.random() * 8,
        life: 3 + Math.random() * 2
      });
    }
    const average = state.sumU / Math.max(state.nU, 1e-6);
    const stars = average < 42.3 ? 3 : average < 43.2 ? 2 : 1;
    const metres = Math.round(state.dist * data.cell).toLocaleString();
    scheduleOverlay(() => {
      resultMarkup = `<div class="game-mode__card game-mode__card--br"><h2>Cool! Mario made the gig.</h2><div class="game-mode__stars" aria-label="${stars} of 3 stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <p><b>${((state.end - state.start) / 1000).toFixed(1)} s</b> · <b>${metres} m</b> walked · average feels-like <b>${average.toFixed(1)} °C</b>, hottest step <b>${state.maxU.toFixed(1)} °C</b>.</p>
        <p>Stars come from your average feels-like: under 42.3 °C earns three. Shady streets and the river beat the short way.</p>
        <div class="game-mode__btns"><button data-action="start">Play again</button><button class="alt" data-action="data">Show the heat data</button></div></div>`;
      if (!state.dataView) setOverlay(resultMarkup);
    }, 900);
  }

  function label(
    text: string,
    x: number,
    y: number,
    foreground = '#fff',
    background = 'rgba(26,18,16,.82)'
  ): void {
    context.font = `700 19px ${GAME_FONT}`;
    const textWidth = context.measureText(text).width + 14;
    context.fillStyle = background;
    context.fillRect(
      Math.round(x - textWidth / 2),
      y - 13,
      Math.round(textWidth),
      25
    );
    context.fillStyle = foreground;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, x, y + 1);
  }

  const landmarkPoint = (landmark: Landmark, dy = 0): [number, number] => [
    landmark.c * S + 2,
    landmark.r * S + 2 + dy
  ];

  function render(now: number): void {
    if (!data || !base || !heat || !code) return;
    context.imageSmoothingEnabled = false;
    context.drawImage(base, 0, 0);
    context.font = `700 22px ${GAME_FONT}`;
    context.fillStyle = 'rgba(120,96,64,.65)';
    context.textAlign = 'center';
    context.fillText('NO DATA, NO CLUE', 905, 120);
    context.fillText('NO DATA, NO CLUE', 150, 1070);
    if (state.heatA > 0.01) {
      context.globalAlpha = state.heatA * 0.62;
      context.drawImage(heat, 0, 0, width * S, height * S);
      context.globalAlpha = state.heatA * 0.95;
      if (fire.length === 3) {
        context.drawImage(fire[Math.floor(now / 130) % 3], 0, 0);
      }
      context.globalAlpha = 1;
    }

    data.ducks.forEach((duck, index) => {
      SPR.draw(
        context,
        SPR.DUCK,
        duck[1] * S - 6,
        duck[0] * S - 5 + Math.round(Math.sin(now / 400 + index) * 2),
        2,
        { flip: index % 2 === 1 }
      );
    });
    data.toret.forEach((toret) => {
      SPR.draw(context, SPR.TORET, toret[1] * S - 10, toret[0] * S - 26, 2);
    });

    if (landmarks.mole) {
      const [x, y] = landmarkPoint(landmarks.mole);
      SPR.mole(context, x, y + 4, 2, now);
      label('Mole-ometro', x, y + 20);
    }
    if (landmarks.granmadre) {
      const [x, y] = landmarkPoint(landmarks.granmadre);
      SPR.granMadre(context, x, y + 2, 2, now);
      label('La Gran Gelato', x, y + 18);
    }
    if (landmarks.vittorio) {
      const [x, y] = landmarkPoint(landmarks.vittorio);
      SPR.pan(context, x, y, 2, now);
      label('Piazza Frittata', x, y - 30);
    }
    if (landmarks.cappuccini) {
      const [x, y] = landmarkPoint(landmarks.cappuccini);
      SPR.church(context, x + 8, y + 8, 2);
      label('Monte dei Cappuccino', x + 4, y + 26);
    }
    if (landmarks.murazzi) label('Murazzi', ...landmarkPoint(landmarks.murazzi));
    if (landmarks.po) {
      label('Po', ...landmarkPoint(landmarks.po), '#d6ecff', 'rgba(16,50,110,.8)');
    }
    if (landmarks.umberto) {
      label('Ponte Umberto I', ...landmarkPoint(landmarks.umberto, 14));
    }
    if (landmarks.ponte_ve) {
      label('Ponte Vittorio', ...landmarkPoint(landmarks.ponte_ve, -16));
    }

    const [startX, startY] = [
      data.start[1] * S + 2,
      data.start[0] * S + 2
    ];
    const [endX, endY] = [data.end[1] * S + 2, data.end[0] * S + 2];
    SPR.club(context, endX, endY - 8, 2, now);
    SPR.draw(context, SPR.PENGUIN, endX + 26, endY - 30, 2);
    label('Cool Jazz Club', endX, endY - 56, '#36e0ff');
    SPR.draw(context, SPR.MONK, startX - 50, startY - 30, 2);
    if (now % 1400 < 700) {
      context.fillStyle = 'rgba(255,255,255,.8)';
      context.fillRect(startX - 30, startY - 40 - (now % 700) / 50, 3, 6);
    }
    context.lineWidth = 9;
    context.strokeStyle = '#2a1b18';
    context.beginPath();
    context.moveTo(startX - 14, startY - 14);
    context.lineTo(startX + 14, startY + 14);
    context.moveTo(startX + 14, startY - 14);
    context.lineTo(startX - 14, startY + 14);
    context.stroke();
    context.lineWidth = 5;
    context.strokeStyle = '#e2483a';
    context.stroke();
    context.lineWidth = 9;
    context.strokeStyle = '#2a1b18';
    context.beginPath();
    context.arc(endX, endY, 15, 0, 7);
    context.stroke();
    context.lineWidth = 5;
    context.strokeStyle = '#36e0ff';
    context.stroke();

    if (state.heatA > 0.01) {
      context.globalAlpha = Math.min(1, state.heatA * 1.2);
      data.suns.forEach((sun, index) => {
        const pop =
          state.mode === 'memorize'
            ? Math.min(1, Math.max(0, (now - state.t0 - index * 6) / 220))
            : 1;
        const count = 16;
        const scale = 2.5 * pop;
        if (scale <= 0) return;
        const bob = Math.sin(now / 160 + index) * 2;
        const image = SPR.sunFrame(
          count,
          Math.floor(now / 110) + index,
          sun[2]
        );
        context.drawImage(
          image,
          sun[1] * S + 2 - (count * scale) / 2,
          sun[0] * S + 2 - (count * scale) / 2 + bob,
          count * scale,
          count * scale
        );
      });
      context.globalAlpha = 1;
    }

    if (state.trail.length > 1 && state.mode !== 'memorize') {
      context.setLineDash([6, 6]);
      context.lineWidth = 4;
      context.strokeStyle =
        state.mode === 'burned' ? '#2a1b18' : 'rgba(255,255,255,.9)';
      context.beginPath();
      state.trail.forEach(([trailX, trailY], index) => {
        if (index) context.lineTo(trailX * S, trailY * S);
        else context.moveTo(trailX * S, trailY * S);
      });
      context.stroke();
      context.setLineDash([]);
    }

    drawMario(now);

    state.fx.forEach((particle) => {
      if (particle.smoke) {
        context.fillStyle = `rgba(60,60,60,${Math.min(0.7, particle.life / 2)})`;
        context.fillRect(particle.x * S - 5, particle.y * S - 5, 10, 10);
      } else {
        context.fillStyle = '#e9f6ff';
        context.fillRect(particle.x * S - 3, particle.y * S - 3, 6, 6);
        context.fillRect(particle.x * S - 1, particle.y * S - 6, 2, 12);
        context.fillRect(particle.x * S - 6, particle.y * S - 1, 12, 2);
      }
    });

    if (state.mode === 'burned' && now - state.boss < 2200) {
      const progress = Math.min(1, (now - state.boss) / 500);
      const count = 40;
      const scale = 5 * progress;
      const image = SPR.sunFrame(count, Math.floor(now / 90), 1);
      const bossX = Math.min(
        width * S - 110,
        Math.max(110, state.x * S)
      );
      const bossY = Math.max(110, state.y * S - 120);
      context.globalAlpha = Math.min(
        1,
        (2200 - (now - state.boss)) / 400
      );
      context.drawImage(
        image,
        bossX - (count * scale) / 2,
        bossY - (count * scale) / 2,
        count * scale,
        count * scale
      );
      label(
        'AH-HA-HA! SOLLEONE WINS!',
        bossX,
        bossY + (count * scale) / 2 + 16,
        '#ffd23f'
      );
      context.globalAlpha = 1;
    }
  }

  function drawMario(now: number): void {
    const x = state.x * S;
    const y = state.y * S;
    const walking =
      state.moving &&
      state.mode === 'play' &&
      Math.floor(now / 140) % 2 === 1;
    const burnt = state.mode === 'burned';
    context.fillStyle = 'rgba(0,0,0,.3)';
    context.beginPath();
    context.ellipse(x, y + 2, 13, 5, 0, 0, 7);
    context.fill();
    const bob = walking ? -2 : 0;
    SPR.draw(
      context,
      walking ? SPR.MARIO_B : SPR.MARIO,
      x - 14,
      y - 34 + bob,
      2,
      {
        flip: state.face < 0,
        pal: burnt ? SPR.CHAR : undefined
      }
    );
    const currentUtci = utci(state.x, state.y);
    if (state.mode === 'play' && currentUtci && currentUtci >= 44) {
      context.fillStyle = '#6cc4ff';
      const offset = (now / 12) % 14;
      context.fillRect(x + 14, y - 30 + offset, 3, 5);
      context.fillRect(x - 17, y - 24 + ((offset + 7) % 14), 3, 5);
    }
    if (state.bubble && now < state.bubble.until) {
      context.font = `700 18px ${GAME_FONT}`;
      const textWidth = context.measureText(state.bubble.text).width + 20;
      const bubbleX = Math.min(
        width * S - textWidth - 4,
        Math.max(4, x - textWidth / 2)
      );
      const bubbleY = y - 82;
      context.fillStyle = '#2a1b18';
      context.fillRect(bubbleX - 3, bubbleY - 3, textWidth + 6, 36);
      context.fillStyle = '#fff';
      context.fillRect(bubbleX, bubbleY, textWidth, 30);
      context.fillRect(x - 4, bubbleY + 30, 8, 8);
      context.fillStyle = '#2a1b18';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillText(state.bubble.text, bubbleX + 10, bubbleY + 16);
    }
  }

  function hud(now: number): void {
    if (!data) return;
    const currentUtci = utci(state.x, state.y);
    feel.textContent = currentUtci ? currentUtci.toFixed(1) : '--';
    feelBar.style.width = currentUtci
      ? `${Math.max(0, Math.min(100, ((currentUtci - 36) / 10.6) * 100))}%`
      : '0';
    category.textContent =
      state.mode === 'title'
        ? 'Press Start to begin'
        : currentUtci
          ? heatCategory(currentUtci)
          : '';
    const elapsed =
      state.mode === 'play'
        ? now - state.start
        : state.mode === 'burned' || state.mode === 'win'
          ? state.end - state.start
          : 0;
    time.textContent = (Math.max(0, elapsed) / 1000).toFixed(1);
    distance.textContent = Math.round(state.dist * data.cell).toLocaleString();
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (Object.hasOwn(KEYMAP, key)) {
      state.keys[KEYMAP[key]] = true;
      if (state.mode === 'play' || state.mode === 'memorize') {
        event.preventDefault();
      }
      return;
    }
    if (event.repeat) return;
    if (key === 'r') run(null);
    else if (key === 'p') run('safe');
    else if (key === 'f') run('fail');
    else if (key === ' ' || key === 'enter') {
      const target = event.target;
      if (target instanceof Element && target.closest('button, a')) return;
      if (state.mode === 'play' || state.mode === 'memorize' || state.mode === 'loading') return;
      event.preventDefault();
      run(null);
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (Object.hasOwn(KEYMAP, key)) state.keys[KEYMAP[key]] = false;
  };

  const onBlur = () => {
    state.keys = { up: false, down: false, left: false, right: false };
    Object.assign(padKeys, state.keys);
  };

  root.querySelectorAll<HTMLButtonElement>('button[data-k]').forEach((button) => {
    const key = button.dataset.k as Key | undefined;
    if (!key || !Object.hasOwn(padKeys, key)) return;
    const down = (event: Event) => {
      event.preventDefault();
      padKeys[key] = true;
    };
    const up = () => {
      padKeys[key] = false;
    };
    button.addEventListener('pointerdown', down);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((eventName) =>
      button.addEventListener(eventName, up)
    );
    padBindings.push({ element: button, down, up });
  });

  const onStart = () => run(null);
  const onData = () => {
    if (dataButton.disabled) return;
    state.dataView = !state.dataView;
    if (state.dataView) setOverlay('');
    else if (state.mode === 'title') title();
    else setOverlay(resultMarkup);
    syncData();
  };
  const onOverlayClick = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLButtonElement>('button[data-action]')?.dataset.action;
    if (action === 'data') onData();
    else if (action === 'start') run(null);
    else if (action === 'safe' || action === 'fail') run(action);
  };
  const onMute = () => {
    muted = !muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 1;
    muteButton.textContent = muted ? 'Sound off' : 'Sound on';
    muteButton.setAttribute('aria-pressed', String(muted));
  };

  startButton.addEventListener('click', onStart);
  dataButton.addEventListener('click', onData);
  muteButton.addEventListener('click', onMute);
  overlay.addEventListener('click', onOverlayClick);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  syncData();
  void load();

  return {
    destroy: () => {
      if (disposed) return;
      disposed = true;
      abort.abort();
      window.cancelAnimationFrame(frameId);
      clearOverlayTimer();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      startButton.removeEventListener('click', onStart);
      dataButton.removeEventListener('click', onData);
      muteButton.removeEventListener('click', onMute);
      overlay.removeEventListener('click', onOverlayClick);
      padBindings.forEach(({ element, down, up }) => {
        element.removeEventListener('pointerdown', down);
        ['pointerup', 'pointerleave', 'pointercancel'].forEach((eventName) =>
          element.removeEventListener(eventName, up)
        );
      });
      void audio?.close().catch(() => undefined);
      audio = null;
      masterGain = null;
    }
  };
}
