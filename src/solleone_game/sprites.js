// Shared pixel-art for "Mario vs il Solleone" — used by the game and the cast sheet.
window.SPR = (() => {
  const PAL = {
    k: '#2a1b18', h: '#2f3b5c', b: '#e2483a', s: '#f3c49c', S: '#d9976d', g: '#16161c', w: '#ffffff',
    y: '#ffd23f', f: '#18b3a6', p: '#ff6f91', c: '#c9a066', d: '#7a4a2a', r: '#a3202b', t: '#ff8fb0',
    m: '#7b4a2b', M: '#5a3420', C: '#a0632f', o: '#ff9a1f', v: '#2e8b3a', V: '#1d5e27', B: '#6cc4ff', a: '#f2b230', A: '#b97d12'
  };
  const MARIO = [
    '....kkkkkk....', '...khhhhhhk...', '...kbbbbbbk...', '.kkhhhhhhhhkk.', '..kssssssssk..', '..kgwggggwgk..',
    '..kssssssssk..', '..kssrrrrssk..', '..kSsrttrsSk..', '...kssssssk...', '..kyyfyypyyk..', '.ksyypyyyfysk.',
    '.ksyfyyyypysk.', '..kcccccccck..', '..kccckkccck..', '...ksk..ksk...', '...kwk..kwk...', '..kddk..kddk..'];
  const MARIO_B = MARIO.slice(0, 15).concat(['...ksk..kddk..', '...kwk........', '..kddk........']);
  const MARIO_SAX = MARIO.map((r, i) => r + ['....', '....', '....', '....', '....', '....', '....', '....', '....',
    '..a.', '.aa.', 'kAa.', 'ksa.', '.aaa', '.aAa', '..a.', '....', '....'][i]);
  const MONK = [
    '...kkkkkk...', '..kmmmmmmk..', '.kmmssssmmk.', '.kmsgssgsmk.', '.kmssssssmk.', '.kmsSrrSsmk.', '..kmmmmmmk..',
    '.kmmmmmmmmk.', 'kmmmmmmkwwk.', 'kmmwmmmkCCk.', 'kmmwmmmmkk..', '.kmwmmmmmk..', '.kmmmmmmmk..', '.kmmmmmmmk..',
    '..kmmmmmk...', '..kddkddk...'];
  const PENGUIN = [
    '...kkkkkk...', '..kkkkkkkk..', '.kkggggggkk.', '.kkgwggwgkk.', '.kkkkookkkk.', '.kkwwoowwkk.', '.kkwwwwwwkk.',
    'kkkwwbbwwkkk', 'kkkwwwwwwkkk', 'kkkwwwwwwkkk', '.kkwwwwwwkk.', '.kkwwwwwwkk.', '..kwwwwwwk..', '..kkwwwwkk..',
    '...kkkkkk...', '..ooo..ooo..'];
  const TORET = [
    '..v....v..', '..vv..vv..', '...vvvv...', '..vVvvVv..', '..vvvvvv..', '...vvvvBB.', '...vvvv.B.', '...vvvv..B',
    '..vvvvvv..', '...vvvv...', '...vVvv...', '...vvvv...', '..vvvvvv..', '.vvvvvvvv.'];
  const DUCK = ['..yy..', '.ygwg.', 'yyyyoo', 'yyyyy.', '.yyy..'];
  const CHAR = { s: '#3a3a3a', S: '#2a2a2a', y: '#444', f: '#555', p: '#4a4a4a', c: '#333', d: '#222', w: '#ff5a2a', h: '#1a1a1a', b: '#3d2a24', t: '#ff5a2a', r: '#111' };

  function draw(ctx, rows, x, y, sc = 2, opt = {}) {
    const pal = Object.assign({}, PAL, opt.pal || {}), w = rows[0].length;
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < w; i++) {
      const ch = rows[j][opt.flip ? w - 1 - i : i]; if (ch === '.') continue;
      ctx.fillStyle = pal[ch]; ctx.fillRect(Math.round(x + i * sc), Math.round(y + j * sc), sc, sc);
    }
  }
  // Procedural pixel sun: a sun with a lion's mane of flames ("Sol-leone") and crazy eyes.
  function sun(N, f = 0, mood = 0) {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
    const m = (N - 1) / 2, Rf = N * 0.29, spikes = 7 + (mood % 3);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x - m, dy = y - m, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
      const Rm = N * 0.40 + N * 0.085 * Math.sin(spikes * th + f * 0.9 + mood);
      let col = null;
      if (d < Rf) col = dx + dy > Rf * 0.8 ? '#f5b22e' : '#ffd93b';
      else if (d < Rf + Math.max(0.9, N / 40)) col = '#7a1d0f';
      else if (d < Rm) col = d < (Rf + Rm) / 2 ? '#ff8a1f' : (((x + y + f) % 3) ? '#e8331c' : '#ffb21f');
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
    const eye = (ex, ey, r, a) => {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex, ey, r, 0, 7); g.fill();
      g.fillStyle = '#111'; const pr = Math.max(0.8, r * 0.45);
      g.fillRect(Math.round(ex + Math.cos(a) * r * 0.45 - pr / 2), Math.round(ey + Math.sin(a) * r * 0.45 - pr / 2), Math.ceil(pr), Math.ceil(pr));
    };
    eye(m - N * 0.11, m - N * 0.06, Math.max(1.3, N * 0.085), f * 1.3);
    eye(m + N * 0.12, m - N * 0.08, Math.max(1, N * 0.06), -f * 1.7 + 2);
    g.fillStyle = '#7a1d0f'; const mw = Math.round(N * 0.3), mx = Math.round(m - mw / 2), my = Math.round(m + N * 0.08);
    g.fillRect(mx, my, mw, Math.max(1, Math.round(N * 0.07)));
    g.fillStyle = '#ff5d8f'; g.fillRect(mx + Math.round(mw * 0.55), my + 1, Math.max(1, Math.round(N * 0.1)), Math.max(1, Math.round(N * 0.1)));
    return c;
  }
  const sunFrames = {};
  function sunFrame(N, f, mood) { const k = N + ':' + (f % 6) + ':' + (mood % 4); return sunFrames[k] || (sunFrames[k] = sun(N, f % 6, mood % 4)); }

  // ---------- landmarks (drawn with chunky rects, sc = canvas px per art px) ----------
  function R(g, sc, x0, y0) { return (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x0 + x * sc), Math.round(y0 + y * sc), Math.round(w * sc), Math.round(h * sc)); }; }
  function mole(g, cx, by, sc, t = 0) {           // Mole Antonelliana as a giant thermometer
    const r = R(g, sc, cx - 8 * sc, by - 40 * sc);
    r(1, 31, 14, 9, '#2a1b18'); r(2, 32, 12, 8, '#d8c39a'); for (let i = 0; i < 4; i++) r(3 + i * 3, 34, 2, 4, '#6b5a44');
    for (let j = 0; j < 9; j++) r(2 + j * 0.5, 22 + j, 12 - j, 1, j % 2 ? '#8e97a3' : '#a3adb8');
    r(6, 4, 4, 18, '#2a1b18'); r(7, 4, 2, 18, '#ffffff');
    const lvl = 4 + Math.round(4 + 3 * Math.sin(t / 600)); r(7, lvl, 2, 22 - lvl, '#e8331c');
    for (let j = 6; j < 21; j += 3) r(9, j, 1, 1, '#2a1b18');
    r(5, 25, 6, 4, '#e8331c'); r(7, 1, 2, 3, '#2a1b18');
  }
  function granMadre(g, cx, by, sc, t = 0) {      // Gran Madre with a melting strawberry-gelato dome
    const r = R(g, sc, cx - 12 * sc, by - 22 * sc);
    r(0, 19, 24, 3, '#9b948a'); r(1, 18, 22, 1, '#b9b2a6');
    for (let i = 0; i < 6; i++) r(3 + i * 3.4, 11, 2, 7, '#f1ece2');
    r(1, 10, 22, 1, '#d9d2c4');
    for (let j = 0; j < 4; j++) r(2 + j * 2.5, 9 - j, 20 - j * 5, 1, '#e8e1d3');
    for (let j = 0; j < 6; j++) { const w = [6, 10, 12, 14, 14, 14][j]; r(12 - w / 2, j, w, 1, '#ff9fbf'); }
    r(8, 1, 2, 1, '#fff'); r(13, 3, 1, 1, '#5a2a1a'); r(10, 4, 1, 1, '#5a2a1a'); r(15, 2, 1, 1, '#5a2a1a');
    const drip = 1 + Math.round((Math.sin(t / 500) + 1) * 1.2);
    r(6, 6, 1, drip + 1, '#ff9fbf'); r(11, 6, 1, drip + 2, '#ff9fbf'); r(16, 6, 1, drip, '#ff9fbf');
    r(11, -2, 2, 2, '#e2232f'); r(12, -3, 1, 1, '#2e8b3a');
  }
  function pan(g, cx, cy, sc, t = 0) {            // Piazza Vittorio as a frying pan
    const r = R(g, sc, cx - 13 * sc, cy - 7 * sc);
    r(2, 1, 16, 12, '#2a2a2e'); r(1, 2, 18, 10, '#2a2a2e'); r(3, 2, 14, 10, '#45454c'); r(19, 6, 7, 2, '#3a2416');
    [[5, 4], [11, 6]].forEach(([x, y]) => { r(x, y, 5, 4, '#fff'); r(x - 1, y + 1, 7, 2, '#fff'); r(x + 2, y + 1, 2, 2, '#ffb21f'); });
    const s = Math.floor(t / 180) % 3;
    for (let i = 0; i < 3; i++) r(5 + i * 4, -2 - ((i + s) % 3), 1, 2, '#ffffffaa');
  }
  function church(g, cx, by, sc) {                 // Santa Maria al Monte, Monte dei Cappuccini
    const r = R(g, sc, cx - 10 * sc, by - 18 * sc);
    r(0, 9, 20, 9, '#efe3c8'); r(0, 9, 20, 1, '#c9b48a'); r(8, 12, 4, 6, '#6b4a2a'); r(2, 11, 3, 3, '#7aa6c9'); r(15, 11, 3, 3, '#7aa6c9');
    for (let j = 0; j < 5; j++) r(5 + j, 8 - j, 10 - 2 * j, 1, '#b5552f'); r(9, 0, 2, 4, '#2a1b18'); r(8, 1, 4, 1, '#2a1b18');
  }
  function club(g, cx, by, sc, t = 0) {            // Cool Jazz Club: an igloo with a neon sign
    const r = R(g, sc, cx - 14 * sc, by - 18 * sc);
    for (let j = 0; j < 12; j++) { const w = Math.round(2 * Math.sqrt(144 - (11 - j) ** 2)); r(14 - w / 2, 6 + j, w, 1, j % 3 ? '#e9f6ff' : '#bfe3f7'); }
    r(11, 12, 6, 6, '#16324f'); r(12, 13, 4, 5, '#0d2236');
    const on = Math.floor(t / 400) % 2;
    r(3, 0, 22, 5, '#1d1440'); r(4, 1, 20, 3, on ? '#36e0ff' : '#1fa6c9');
    r(25, 2, 1, 1, '#fff'); r(26, 1, 1, 3, '#fff'); r(25, 2, 3, 1, '#fff');
  }
  return { PAL, MARIO, MARIO_B, MARIO_SAX, MONK, PENGUIN, TORET, DUCK, CHAR, draw, sunFrame, mole, granMadre, pan, church, club };
})();
