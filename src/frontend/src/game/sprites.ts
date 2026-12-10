// Shared pixel-art for "Mario vs il Solleone".
type Palette = Record<string, string>;

interface DrawOptions {
  flip?: boolean;
  pal?: Palette;
}

const PAL: Palette = {
  k: '#2a1b18',
  h: '#2f3b5c',
  b: '#e2483a',
  s: '#f3c49c',
  S: '#d9976d',
  g: '#16161c',
  w: '#ffffff',
  y: '#ffd23f',
  f: '#18b3a6',
  p: '#ff6f91',
  c: '#c9a066',
  d: '#7a4a2a',
  r: '#a3202b',
  t: '#ff8fb0',
  m: '#7b4a2b',
  M: '#5a3420',
  C: '#a0632f',
  o: '#ff9a1f',
  v: '#2e8b3a',
  V: '#1d5e27',
  B: '#6cc4ff'
};

const MARIO = [
  '....kkkkkk....',
  '...khhhhhhk...',
  '...kbbbbbbk...',
  '.kkhhhhhhhhkk.',
  '..kssssssssk..',
  '..kgwggggwgk..',
  '..kssssssssk..',
  '..kssrrrrssk..',
  '..kSsrttrsSk..',
  '...kssssssk...',
  '..kyyfyypyyk..',
  '.ksyypyyyfysk.',
  '.ksyfyyyypysk.',
  '..kcccccccck..',
  '..kccckkccck..',
  '...ksk..ksk...',
  '...kwk..kwk...',
  '..kddk..kddk..'
];

const MARIO_B = MARIO.slice(0, 15).concat([
  '...ksk..kddk..',
  '...kwk........',
  '..kddk........'
]);

const MONK = [
  '...kkkkkk...',
  '..kmmmmmmk..',
  '.kmmssssmmk.',
  '.kmsgssgsmk.',
  '.kmssssssmk.',
  '.kmsSrrSsmk.',
  '..kmmmmmmk..',
  '.kmmmmmmmmk.',
  'kmmmmmmkwwk.',
  'kmmwmmmkCCk.',
  'kmmwmmmmkk..',
  '.kmwmmmmmk..',
  '.kmmmmmmmk..',
  '.kmmmmmmmk..',
  '..kmmmmmk...',
  '..kddkddk...'
];

const PENGUIN = [
  '...kkkkkk...',
  '..kkkkkkkk..',
  '.kkggggggkk.',
  '.kkgwggwgkk.',
  '.kkkkookkkk.',
  '.kkwwoowwkk.',
  '.kkwwwwwwkk.',
  'kkkwwbbwwkkk',
  'kkkwwwwwwkkk',
  'kkkwwwwwwkkk',
  '.kkwwwwwwkk.',
  '.kkwwwwwwkk.',
  '..kwwwwwwk..',
  '..kkwwwwkk..',
  '...kkkkkk...',
  '..ooo..ooo..'
];

const TORET = [
  '..v....v..',
  '..vv..vv..',
  '...vvvv...',
  '..vVvvVv..',
  '..vvvvvv..',
  '...vvvvBB.',
  '...vvvv.B.',
  '...vvvv..B',
  '..vvvvvv..',
  '...vvvv...',
  '...vVvv...',
  '...vvvv...',
  '..vvvvvv..',
  '.vvvvvvvv.'
];

const DUCK = ['..yy..', '.ygwg.', 'yyyyoo', 'yyyyy.', '.yyy..'];

const CHAR: Palette = {
  s: '#3a3a3a',
  S: '#2a2a2a',
  y: '#444',
  f: '#555',
  p: '#4a4a4a',
  c: '#333',
  d: '#222',
  w: '#ff5a2a',
  h: '#1a1a1a',
  b: '#3d2a24',
  t: '#ff5a2a',
  r: '#111'
};

function draw(
  context: CanvasRenderingContext2D,
  rows: string[],
  x: number,
  y: number,
  scale = 2,
  options: DrawOptions = {}
): void {
  const width = rows[0].length;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    for (let column = 0; column < width; column++) {
      const character =
        rows[rowIndex][options.flip ? width - 1 - column : column];
      if (character === '.') continue;
      context.fillStyle = options.pal?.[character] ?? PAL[character];
      context.fillRect(
        Math.round(x + column * scale),
        Math.round(y + rowIndex * scale),
        scale,
        scale
      );
    }
  }
}

// Procedural pixel sun: a sun with a lion's mane of flames ("Sol-leone").
function sun(size: number, frame = 0, mood = 0): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const middle = (size - 1) / 2;
  const flameRadius = size * 0.29;
  const spikes = 7 + (mood % 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - middle;
      const dy = y - middle;
      const distance = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const maneRadius =
        size * 0.4 +
        size * 0.085 * Math.sin(spikes * angle + frame * 0.9 + mood);
      let color: string | null = null;
      if (distance < flameRadius) {
        color = dx + dy > flameRadius * 0.8 ? '#f5b22e' : '#ffd93b';
      } else if (distance < flameRadius + Math.max(0.9, size / 40)) {
        color = '#7a1d0f';
      } else if (distance < maneRadius) {
        color =
          distance < (flameRadius + maneRadius) / 2
            ? '#ff8a1f'
            : (x + y + frame) % 3
              ? '#e8331c'
              : '#ffb21f';
      }
      if (color) {
        context.fillStyle = color;
        context.fillRect(x, y, 1, 1);
      }
    }
  }
  const eye = (ex: number, ey: number, radius: number, angle: number) => {
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(ex, ey, radius, 0, 7);
    context.fill();
    context.fillStyle = '#111';
    const pupilRadius = Math.max(0.8, radius * 0.45);
    context.fillRect(
      Math.round(ex + Math.cos(angle) * radius * 0.45 - pupilRadius / 2),
      Math.round(ey + Math.sin(angle) * radius * 0.45 - pupilRadius / 2),
      Math.ceil(pupilRadius),
      Math.ceil(pupilRadius)
    );
  };
  eye(middle - size * 0.11, middle - size * 0.06, Math.max(1.3, size * 0.085), frame * 1.3);
  eye(middle + size * 0.12, middle - size * 0.08, Math.max(1, size * 0.06), -frame * 1.7 + 2);
  context.fillStyle = '#7a1d0f';
  const mouthWidth = Math.round(size * 0.3);
  const mouthX = Math.round(middle - mouthWidth / 2);
  const mouthY = Math.round(middle + size * 0.08);
  context.fillRect(mouthX, mouthY, mouthWidth, Math.max(1, Math.round(size * 0.07)));
  context.fillStyle = '#ff5d8f';
  context.fillRect(
    mouthX + Math.round(mouthWidth * 0.55),
    mouthY + 1,
    Math.max(1, Math.round(size * 0.1)),
    Math.max(1, Math.round(size * 0.1))
  );
  return canvas;
}

const sunFrames: Record<string, HTMLCanvasElement> = {};
function sunFrame(size: number, frame: number, mood: number): HTMLCanvasElement {
  const key = `${size}:${frame % 6}:${mood % 4}`;
  return (sunFrames[key] ??= sun(size, frame % 6, mood % 4));
}

function rect(context: CanvasRenderingContext2D, scale: number, x0: number, y0: number) {
  return (x: number, y: number, width: number, height: number, color: string) => {
    context.fillStyle = color;
    context.fillRect(
      Math.round(x0 + x * scale),
      Math.round(y0 + y * scale),
      Math.round(width * scale),
      Math.round(height * scale)
    );
  };
}

// Mole Antonelliana as a giant thermometer.
function mole(
  context: CanvasRenderingContext2D,
  cx: number,
  by: number,
  scale: number,
  time = 0
): void {
  const r = rect(context, scale, cx - 8 * scale, by - 40 * scale);
  r(1, 31, 14, 9, '#2a1b18');
  r(2, 32, 12, 8, '#d8c39a');
  for (let index = 0; index < 4; index++) r(3 + index * 3, 34, 2, 4, '#6b5a44');
  for (let index = 0; index < 9; index++) {
    r(2 + index * 0.5, 22 + index, 12 - index, 1, index % 2 ? '#8e97a3' : '#a3adb8');
  }
  r(6, 4, 4, 18, '#2a1b18');
  r(7, 4, 2, 18, '#ffffff');
  const level = 4 + Math.round(4 + 3 * Math.sin(time / 600));
  r(7, level, 2, 22 - level, '#e8331c');
  for (let index = 6; index < 21; index += 3) r(9, index, 1, 1, '#2a1b18');
  r(5, 25, 6, 4, '#e8331c');
  r(7, 1, 2, 3, '#2a1b18');
}

// Gran Madre with a melting strawberry-gelato dome.
function granMadre(
  context: CanvasRenderingContext2D,
  cx: number,
  by: number,
  scale: number,
  time = 0
): void {
  const r = rect(context, scale, cx - 12 * scale, by - 22 * scale);
  r(0, 19, 24, 3, '#9b948a');
  r(1, 18, 22, 1, '#b9b2a6');
  for (let index = 0; index < 6; index++) r(3 + index * 3.4, 11, 2, 7, '#f1ece2');
  r(1, 10, 22, 1, '#d9d2c4');
  for (let index = 0; index < 4; index++) {
    r(2 + index * 2.5, 9 - index, 20 - index * 5, 1, '#e8e1d3');
  }
  for (let index = 0; index < 6; index++) {
    const width = [6, 10, 12, 14, 14, 14][index];
    r(12 - width / 2, index, width, 1, '#ff9fbf');
  }
  r(8, 1, 2, 1, '#fff');
  r(13, 3, 1, 1, '#5a2a1a');
  r(10, 4, 1, 1, '#5a2a1a');
  r(15, 2, 1, 1, '#5a2a1a');
  const drip = 1 + Math.round((Math.sin(time / 500) + 1) * 1.2);
  r(6, 6, 1, drip + 1, '#ff9fbf');
  r(11, 6, 1, drip + 2, '#ff9fbf');
  r(16, 6, 1, drip, '#ff9fbf');
  r(11, -2, 2, 2, '#e2232f');
  r(12, -3, 1, 1, '#2e8b3a');
}

// Piazza Vittorio as a frying pan.
function pan(
  context: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  time = 0
): void {
  const r = rect(context, scale, cx - 13 * scale, cy - 7 * scale);
  r(2, 1, 16, 12, '#2a2a2e');
  r(1, 2, 18, 10, '#2a2a2e');
  r(3, 2, 14, 10, '#45454c');
  r(19, 6, 7, 2, '#3a2416');
  [
    [5, 4],
    [11, 6]
  ].forEach(([x, y]) => {
    r(x, y, 5, 4, '#fff');
    r(x - 1, y + 1, 7, 2, '#fff');
    r(x + 2, y + 1, 2, 2, '#ffb21f');
  });
  const steam = Math.floor(time / 180) % 3;
  for (let index = 0; index < 3; index++) {
    r(5 + index * 4, -2 - ((index + steam) % 3), 1, 2, '#ffffffaa');
  }
}

// Santa Maria al Monte, Monte dei Cappuccini.
function church(
  context: CanvasRenderingContext2D,
  cx: number,
  by: number,
  scale: number
): void {
  const r = rect(context, scale, cx - 10 * scale, by - 18 * scale);
  r(0, 9, 20, 9, '#efe3c8');
  r(0, 9, 20, 1, '#c9b48a');
  r(8, 12, 4, 6, '#6b4a2a');
  r(2, 11, 3, 3, '#7aa6c9');
  r(15, 11, 3, 3, '#7aa6c9');
  for (let index = 0; index < 5; index++) {
    r(5 + index, 8 - index, 10 - 2 * index, 1, '#b5552f');
  }
  r(9, 0, 2, 4, '#2a1b18');
  r(8, 1, 4, 1, '#2a1b18');
}

// Cool Jazz Club: an igloo with a neon sign.
function club(
  context: CanvasRenderingContext2D,
  cx: number,
  by: number,
  scale: number,
  time = 0
): void {
  const r = rect(context, scale, cx - 14 * scale, by - 18 * scale);
  for (let index = 0; index < 12; index++) {
    const width = Math.round(2 * Math.sqrt(144 - (11 - index) ** 2));
    r(14 - width / 2, 6 + index, width, 1, index % 3 ? '#e9f6ff' : '#bfe3f7');
  }
  r(11, 12, 6, 6, '#16324f');
  r(12, 13, 4, 5, '#0d2236');
  const on = Math.floor(time / 400) % 2;
  r(3, 0, 22, 5, '#1d1440');
  r(4, 1, 20, 3, on ? '#36e0ff' : '#1fa6c9');
  r(25, 2, 1, 1, '#fff');
  r(26, 1, 1, 3, '#fff');
  r(25, 2, 3, 1, '#fff');
}

export const SPR = {
  MARIO,
  MARIO_B,
  MONK,
  PENGUIN,
  TORET,
  DUCK,
  CHAR,
  draw,
  sunFrame,
  mole,
  granMadre,
  pan,
  church,
  club
};
