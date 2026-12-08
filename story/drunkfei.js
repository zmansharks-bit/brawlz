/* The Reveler: The Last Amphora. Philon sang the other half of every song. He died before the last verse of the one about the goat */
const RVL_SONG = [392, 392, 440, 493.9, 587.3, 493.9, 440, 392, 440, 493.9, 440, 370, 392];
/* the notes from a up to b. The song has thirteen, and he always stops after twelve */
const rvlSing = (a, b, step, vol = 0.13) => filmTune(RVL_SONG.slice(a, b).map((f, i) => [i * step, f]), vol);
const rvlMap = (A, B, k) => A.map((v, i) => mix(v, B[i], k));
/* the pose P of somebody standing at X, with the main hand (or the other one: off) put at x, y of the picture */
function rvlTo(P, X, x, y, { k = 1, f = 1, Y = 0, off = 0 } = {}) {
  const Q = P.slice(), i = off ? 2 : 0;
  Q[i] = (x - X) / (k * f) - Math.sin(P[4]) * SK.torso; Q[i + 1] = (y - Y) / k + SK.hip - P[5] + Math.cos(P[4]) * SK.torso;
  return Q;
}
/* singing with both arms. u: how far the beat is */
const rvlSway = u => { const s = Math.sin(u); return [30 + s * 8, -14 - s * 16, -28 + s * 6, -6 + s * 18, s * 0.16, 3 + Math.abs(s) * 3, 11, 0, -11, 0, -0.2 + s * 0.12, 0, 0]; };

/* ---- things ---- */
function rvlNote(c, x, y, k, a = 1, two = 0) {
  c.save(); c.globalAlpha *= clamp(a, 0, 1); c.translate(x, y); c.scale(k, k);
  for (const [col, w] of [[PAPER_LIGHT, 4.4], [INK, 1.9]]) { const e = w > 3 ? 1.6 : 0; blob(c, 0, 0, 4 + e, 3 + e, col, 0, -0.4); strokeLine(c, 3.2, -1, 3.2, -15, col, w); if (two) { blob(c, 11, 2, 4 + e, 3 + e, col, 0, -0.4); strokeLine(c, 14.2, 1, 14.2, -13, col, w); strokeLine(c, 3.2, -14, 14.2, -12, col, w + 1.6); } else strokeLine(c, 3.2, -15, 9, -10, col, w); }
  c.restore();
}
/* notes that float up from x, y while he sings. until: when he stops */
function rvlNotes(c, t, x, y, until = 99, drift = 1) { for (let i = 0; i < 24; i++) { const a = i * 0.42 + 0.1, u = (t - a) / 2.2; if (a < until && u > 0 && u < 1) rvlNote(c, x + (i * 37 % 70 - 20) * drift * u + Math.sin(u * 7 + i) * 7, y - u * 100, 1.1 + u * 0.4, Math.min(u * 8, (1 - u) * 2.5), i % 3 === 1); } }
function rvlCup(c, x, y, full = 0, a = 0) { at(c, x, y, a, () => { if (full) blob(c, 0, -13, 9, 2.6 * full, '#6b1230', 0); c.beginPath(); c.moveTo(-10, -14); c.quadraticCurveTo(-8, -5, -2, -4); c.lineTo(-2, -2); c.lineTo(-6, 0); c.lineTo(6, 0); c.lineTo(2, -2); c.lineTo(2, -4); c.quadraticCurveTo(8, -5, 10, -14); c.quadraticCurveTo(0, full ? -10 : -11.6, -10, -14); c.closePath(); c.fillStyle = '#c9683a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.7; c.stroke(); strokeLine(c, -7.4, -8.6, 7.4, -8.6, INK, 1.6); for (const d of [-1, 1]) { c.lineWidth = 2; c.beginPath(); c.arc(d * 10.4, -10.4, 3.2, d > 0 ? -1.6 : 1.6, d > 0 ? 1.6 : 4.8); c.stroke(); } }); }
/* Philon's jar, its middle at x, y. stop: the strip is still in its neck, and pulled that far */
function rvlJar(c, x, y, a, t, stop = -1, k = 1) { at(c, x, y, a, () => { c.scale(k, k); if (stop >= 0) { shape(c, [[-5, -19], [-6, -26], [6, -26], [5, -19]], '#f4ecd8', 1.5); c.fillStyle = '#b3261e'; c.fillRect(-1.6, -26, 3.2, 7); } drawAmphora(c); if (stop === 0) FILM.strip(c, 4, -24, 0.5 - a, 18, t, 6); }); }
function rvlStool(c, x) { for (const [a, b] of [[-11, -15], [11, 15]]) { strokeLine(c, x + a, -26, x + b, 0, INK, 6); strokeLine(c, x + a, -26, x + b, 0, '#a0622c', 3.4); } shape(c, [[x - 19, -31], [x + 19, -31], [x + 17, -24], [x - 17, -24]], '#b5733c', 2); }
/* a goat in chalk, its feet at x, y. len: how much of it is drawn */
const RVL_GOAT = [[[-13, -17], [-16, -21]], [[-13, -17], [8, -17], [14, -25], [21, -22], [15, -18], [10, -9], [-12, -9], [-13, -17]], [[-11, -9], [-12, 0]], [[-6, -9], [-6, 0]], [[5, -9], [5, 0]], [[9, -9], [11, 0]], [[14, -25], [9, -32], [4, -32]], [[17, -20], [17, -14]]];
function rvlGoat(c, x, y, k, len = 1, col = '#f7f2e6', w = 2) {
  let n = len * RVL_GOAT.length, tip = [x, y]; c.strokeStyle = col; c.lineWidth = w; c.beginPath();
  for (const l of RVL_GOAT) { if (n <= 0) break; const m = Math.min(1, n) * (l.length - 1); n--; c.moveTo(x + l[0][0] * k, y + l[0][1] * k); for (let i = 1; i < l.length && m > i - 1; i++) { const q = Math.min(1, m - i + 1); tip = [x + mix(l[i - 1][0], l[i][0], q) * k, y + mix(l[i - 1][1], l[i][1], q) * k]; c.lineTo(...tip); } }
  c.stroke(); return tip;
}
/* the wall of goats, one for every time it was morning. The place for the next one is at 150, -84 */
function rvlGoats(c, x0, x1) { for (let i = Math.floor((150 - x1) / 44); i * 44 < 150 - x0; i++) for (let r = 0; r < 5; r++) { if (i < 0 || (i === 0 && r < 2)) continue; const n = i * 5 + r; rvlGoat(c, 150 - i * 44 + n * 7 % 5 - 2, -48 - r * 36 + n * 3 % 5 - 2, 0.92 + n % 3 * 0.06, 1, n % 4 ? 'rgba(247,242,230,0.92)' : 'rgba(247,242,230,0.7)', 2.1); } }

/* ---- sets ---- */
/* the tavern in Athens. The table stands from 400 to 560, the hatch to the cellar is at 262 */
function rvlTavern(c, t, shelf = 1) {
  c.fillStyle = '#c98e58'; c.fillRect(-900, -900, 3000, 900); c.fillStyle = '#a8673c'; c.fillRect(-900, -62, 3000, 62); strokeLine(c, -900, -62, 2100, -62, '#6f3f22', 3);
  for (let i = -14; i < 34; i++) { c.strokeStyle = '#7c4626'; c.lineWidth = 2.6; c.beginPath(); for (const q of [[0, -68], [0, -84], [18, -84], [18, -74], [9, -74]]) c.lineTo(i * 26 + q[0], q[1]); c.stroke(); }
  /* a window: night, the hill and a temple on it */
  shape(c, [[300, -118], [300, -206], [376, -206], [376, -118]], '#24365e', 3.4); shape(c, [[302, -120], [302, -140], [330, -154], [374, -146], [374, -120]], '#16233f', 0); for (let i = 0; i < 5; i++) strokeLine(c, 322 + i * 8, -152, 322 + i * 8, -166, '#e8dcc0', 2.6); shape(c, [[317, -166], [338, -175], [359, -166]], '#e8dcc0', 0); for (const [x, y] of [[312, -194], [346, -188], [366, -198], [328, -182]]) blob(c, x, y, 1.4, 1.4, '#fff6cf', 0);
  /* jars on a shelf. Not when the wall is needed for a shadow play */
  if (shelf) { strokeLine(c, 640, -136, 820, -136, INK, 8); strokeLine(c, 640, -136, 820, -136, '#8a5a30', 5); } if (shelf) for (let i = 0; i < 5; i++) at(c, 660 + i * 35, -156, 0, () => { c.scale(0.86, 0.86); drawAmphora(c); });
  c.fillStyle = '#8f6240'; c.fillRect(-900, 0, 3000, 700); for (let i = 0; i < 5; i++) strokeLine(c, -900, 14 + i * 24, 2100, 14 + i * 24, 'rgba(60,34,18,0.4)', 2);
  FILM.light(c, 480, -110, 420, 0.3 + Math.sin(t * 8) * 0.014);
}
/* two who came to listen. glum: the song has stopped */
function rvlFolk(c, t, glum) { [['#5d7d9c', '#3a2a1c', 1], ['#8f9c4e', '#b98a3c', 0]].forEach(([cloth, hair, beard], i) => { const x = 690 + i * 52, u = Math.abs(Math.sin(t * 8.3 + i)); rvlStool(c, x - 4); FILM.man(c, { x, f: -1, cloth, hair, beard, bun: !beard, pose: glum ? [22, 26, 16, 28, 0.1, 25, 28, 0, 20, 0, -0.1, 0, 0] : [22 - u * 4, 2 + u * 3, 14 + u * 6, 6 - u * 2, 0.08, 25, 28, 0, 20, 0, -0.2, 0, 0], mouth: glum ? 0.35 : 0.3 + u * 0.4 }); }); }
function rvlTable(c) { for (const x of [412, 538]) shape(c, [[x, -42], [x + 10, -42], [x + 9, 0], [x + 1, 0]], '#7a4d2a', 1.8); shape(c, [[398, -47], [562, -47], [562, -39], [398, -39]], '#a0622c', 2.2); }
/* two rooms in Rome with a wall between them, at 482 */
function rvlRooms(c, t) {
  c.fillStyle = '#a67a50'; c.fillRect(-2500, -900, 2982, 900); c.fillStyle = '#8c6240'; c.fillRect(-2500, -26, 2982, 26); c.fillStyle = '#5b6a94'; c.fillRect(482, -900, 1800, 900); c.fillStyle = '#4c5980'; c.fillRect(482, -26, 1800, 26);
  c.fillStyle = '#6f4c32'; c.fillRect(-2500, 0, 2982, 700); c.fillStyle = '#3f4766'; c.fillRect(482, 0, 1800, 700);
  shape(c, [[760, -120], [760, -190], [816, -190], [816, -120]], '#1e2b50', 3); blob(c, 794, -164, 12, 12, '#fff3cf', 0); blob(c, 789, -167, 11, 11, '#1e2b50', 0); shape(c, [[762, 0], [816, 0], [700, 90], [600, 90]], 'rgba(190,210,255,0.16)', 0);
  FILM.light(c, 330, -90, 330, 0.36 + Math.sin(t * 8) * 0.015);
}
/* the wall. hole: somebody came through it. boards: it has been mended, nearly */
function rvlWall(c, t, hole = 0, boards = 0) {
  const up = hole ? -164 : 0; shape(c, [[470, -900], [494, -900], [494, up], [488, up + (hole ? 10 : 0)], [480, up - (hole ? 4 : 0)], [470, up + (hole ? 6 : 0)]], '#b8805a', 2.6);
  for (let i = 0; i < 26; i++) { const y = -i * 14; if (y - 2 < up || !hole) strokeLine(c, 471, y, 493, y, '#6b4430', 1.6); }
  if (hole) { shape(c, [[470, 0], [470, -10], [477, -16], [484, -7], [494, -12], [494, 0]], '#b8805a', 2); if (boards) for (const [y, a] of [[-150, 0.06], [-122, -0.05], [-46, 0.04], [-20, -0.05]]) at(c, 482, y, a, () => { c.fillStyle = '#b5824a'; c.strokeStyle = INK; c.lineWidth = 2; c.fillRect(-22, -11, 44, 21); c.strokeRect(-22, -11, 44, 21); for (const d of [-16, 16]) blob(c, d, 0, 1.8, 1.8, INK, 0); }); }
}
/* his candle, on a small table */
function rvlCandle(c) { shape(c, [[318, -40], [362, -40], [360, -34], [320, -34]], '#8a5a30', 1.8); strokeLine(c, 340, -34, 340, 0, INK, 6); strokeLine(c, 340, -34, 340, 0, '#8a5a30', 3.4); drawCandle(c, 340, -40, 1, FILM.now); }
function rvlBed(c) { for (const x of [588, 742]) shape(c, [[x, -22], [x + 9, -22], [x + 9, 0], [x, 0]], '#6b4426', 1.8); shape(c, [[584, -32], [756, -32], [756, -20], [584, -20]], '#d8cfb8', 2); shape(c, [[742, -20], [742, -62], [758, -62], [758, -20]], '#7a4d2a', 2); shape(c, [[676, -35], [742, -35], [742, -20], [672, -20]], '#8a3b3b', 1.8); }
const rvlPillow = (c, x, y, a) => at(c, x, y, a, () => { c.beginPath(); c.roundRect(-9, -17, 18, 34, 8); c.fillStyle = '#f4eedd'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); });
/* a legionary as stiff as a post. a: how far he has gone over */
function rvlPost(c, x, a, i, t) {
  at(c, x + 8, 0, a, () => {
    const j = FILM.man(c, { x: -8, dead: 1, cloth: '#b3261e', belt: '#c99a3c', hair: '#5c3a22', pose: [8, 38, -6, 39, 0, 0, 5, 0, -5, 0, 0, 0, 0], mouth: a > 0.05 ? 0.8 : 0 }), h = j('hd');
    at(c, h[0], h[1], 0, () => { c.beginPath(); c.arc(0, -2, 12.6, Math.PI, TAU); c.lineTo(15, 1); c.lineTo(-13, 3); c.closePath(); c.fillStyle = '#b8bec6'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); shape(c, [[-9, 2], [-13, 11], [-5, 9]], '#b8bec6', 1.6); blob(c, 0, -16, 3, 3.4, '#d9ae3c', 1.4); });
    c.beginPath(); c.roundRect(-6, -78, 21, 54, 4); c.fillStyle = '#a3241f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); blob(c, 4.5, -51, 4.4, 4.4, '#d9ae3c', 1.6); strokeLine(c, 4.5, -72, 4.5, -30, '#d9ae3c', 1.8);
  });
}

/* ---- sounds ---- */
const rvlPop = () => { Sound.tone(300, 900, 0.07, 'sine', 0.5); Sound.noise(0.04, 1800, 900, 1.4, 0.3); };
const rvlPour = () => { for (let i = 0; i < 6; i++) setTimeout(() => game && game.film && Sound.tone(420 + i * 60, 500 + i * 60, 0.1, 'sine', 0.07), i * 130); };
const rvlCrash = () => { Sound.noise(0.5, 900, 160, 0.7, 0.5); for (let i = 0; i < 5; i++) setTimeout(() => game && game.film && Sound.tone(900 - i * 120, 700 - i * 100, 0.12, 'triangle', 0.16), i * 90); };
const rvlChalk = () => { for (let i = 0; i < 4; i++) setTimeout(() => game && game.film && Sound.noise(0.09, 4200, 3000, 3, 0.07), i * 200); };
const rvlSkid = () => Sound.noise(0.45, 2400, 4600, 3, 0.16);

FILMS.drunkfei = {
  open: [
    { s: 4.8, cam: [[0, 590, 1.68, 434], [4.8, 560, 1.8, 440]], snd: [[0.15, rvlSing(0, 12, 0.38)]],
      draw(c, t, F) {
        rvlTavern(c, t); rvlFolk(c, t); rvlStool(c, 606); rvlTable(c);
        const u = t * 8.27, hop = Math.abs(Math.sin(u / 2)) * 4;
        F.hero(c, 'drunkfei', { x: 480, y: -47 - hop, dead: 1, pose: rvlSway(u / 2), mouth: 0.3 + 0.5 * Math.abs(Math.sin(u)) });
        rvlJar(c, 424, -68, 0, t, 0); rvlCup(c, 522, -47, 1); rvlCup(c, 548, -47, 1);
        rvlNotes(c, t, 510, -160);
      } },
    { s: 4.8, cam: [[0, 500, 2, 460], [1.7, 500, 2.05, 462], [4.8, 530, 2.3, 452]], snd: [[0.1, rvlSing(4, 12, 0.2)], [3.9, 'clink']],
      draw(c, t, F) {
        const stop = t > 1.65, u = Math.min(t, 1.65) * 8.27;
        rvlTavern(c, t); rvlFolk(c, t, stop); rvlStool(c, 606); rvlTable(c);
        const S = rvlSway(u / 2), FZ = [34, -6, -26, 4, -0.1, 2, 11, 0, -11, 0, -0.1, 0, 0];
        F.hero(c, 'drunkfei', { x: 470, y: -47, dead: 1, pose: stop ? [[0, rvlSway(1.65 * 8.27 / 2)], [1.65, FZ, 0.12], [2.6, [22, 22, -10, 34, 0.06, 1, 10, 0, -10, 0, 0.42, 0, 0], 0.9], [3.8, [20, 28, -8, 36, 0.14, 2, 10, 0, -10, 0, 0.55, 0, 0], 0.7]] : S, mouth: stop ? (t < 2.5 ? 0.7 : 0) : 0.3 + 0.5 * Math.abs(Math.sin(u)) });
        rvlJar(c, 424, -68, 0, t, 0); rvlCup(c, 522, -47, 1); rvlCup(c, 548, -47, 1);
        /* the last note never comes: the one before it drops */
        if (!stop) rvlNotes(c, t + 2, 506, -160); else if (t < 3.1) { const q = t - 2.1; rvlNote(c, 532, -158 + Math.max(0, q) ** 2 * 220, 1.8, Math.min(1, (3.1 - t) * 4)); }
      } },
    { s: 5, cam: [[0, 370, 2, 440], [3, 360, 1.9, 436], [5, 330, 1.75, 430]], snd: [[0.7, 'cloth'], [1.6, 'cloth'], [2.9, rvlPop], [3.5, 'whoosh'], [4.05, rvlCrash]], shake: [[2.9, 5], [4.05, 11]],
      draw(c, t, F) {
        rvlTavern(c, t);
        /* the hatch, its lid open */
        shape(c, [[210, 2], [218, -44], [306, -44], [314, 2]], '#8a5a30', 2.4); for (const x of [240, 262, 284]) strokeLine(c, x, -42, x, 0, '#5f3d20', 2); blob(c, 262, -32, 5, 5, 'rgba(0,0,0,0)', 2.6);
        shape(c, [[204, 2], [320, 2], [332, 22], [192, 22]], '#1d120c', 2.6);
        rvlFolk(c, t, 1); rvlStool(c, 606); rvlTable(c); rvlCup(c, 522, -47, 1); rvlCup(c, 548, -47, 1);
        const pull = t > 0.6 && t < 1.2 ? Math.sin(part01(t, 0.6, 1.2) * Math.PI) * 0.6 : t > 1.5 && t < 2.2 ? Math.sin(part01(t, 1.5, 2.2) * Math.PI) * 0.85 : t > 2.4 ? ease01(part01(t, 2.4, 2.88)) : 0, off = t > 2.9, shake = pull > 0.5 ? Math.sin(t * 50) * 0.8 : 0;
        const run = ease01(part01(t, 2.9, 3.6)), fall = part01(t, 3.55, 4.05), X = mix(372, 292, run) - fall * 26, Y = fall * fall * 190, rot = -fall * 1.5 - run * 0.14;
        c.save(); c.beginPath(); c.rect(-900, -900, 3000, 900 + (fall > 0 ? 14 : 400)); c.clip();
        at(c, X, Y, rot, () => {
          /* the jar is held in front of him, the strip is pulled up and back */
          const J = [32, -62], lean = -0.06 - pull * 0.34, H = off ? [-22, -128] : [J[0] - 6 - pull * 30 + shake, J[1] - 34 - pull * 18], P = rvlTo(rvlTo([0, 0, 0, 0, off ? -0.34 : lean, 3 + pull * 5, 14, 0, -14, 0, off ? -0.4 : 0.2 - pull * 0.4, 0, 0], 0, ...H), 0, J[0] - 8, J[1] + 4, { off: 1 });
          if (!off) { const a = Math.atan2(H[1] - J[1] + 22, H[0] - J[0]); F.strip(c, J[0], J[1] - 22, a, Math.hypot(H[0] - J[0], H[1] - J[1] + 22), 0, 7); }
          const j = F.hero(c, 'drunkfei', { x: 0, dead: 1, walk: off && fall === 0 ? -(372 - X) * 1.3 : null, arms: 0, pose: P, mouth: off ? 0.9 : 0 }), h = j('mh');
          rvlJar(c, ...J, 0.1, t, off ? -1 : 1); blob(c, J[0] - 10, J[1] + 2, 5, 4.4, '#b5733c', 1.6);
          if (off) F.strip(c, h[0], h[1], 0.2, 30, t * 3, 7);
        });
        c.restore();
        if (off && t < 3.3) for (let i = 0; i < 7; i++) { const a = i * 0.9 - 2.8, k = part01(t, 2.9, 3.2); if (k < 1) strokeLine(c, 396 + Math.cos(a) * (10 + k * 14), -96 + Math.sin(a) * (10 + k * 14), 396 + Math.cos(a) * (18 + k * 24), -96 + Math.sin(a) * (18 + k * 24), '#fff3cf', 3); }
        puffs(c, 262, -4, part01(t, 4.05, 4.9), 30, '226,196,150');
      } },
    { s: 4.8, arena: 'dusk', cam: [[0, 560, 1.75, 432], [1.2, 500, 1.5, 428], [2.2, 470, 1.45, 426], [4.8, 520, 1.55, 430]], amb: [['crowd', 0.6]], snd: [[0.3, 'boot'], [0.7, 'boot'], [1.1, 'whoosh'], [1.6, 'thunk'], [1.85, 'boot'], [2.05, 'boot'], [2.25, 'boot'], [2.45, 'boot'], [2.65, 'boot'], [3, 'thunk']], shake: [[1.6, 9], [3, 5]],
      draw(c, t, F) {
        const N = 6, x0 = 330, gap = 44, T = i => 1.6 + i * 0.2;
        for (let i = N - 1; i >= 0; i--) { const last = i === N - 1, k = part01(t, T(i), T(i) + (last ? 0.5 : 0.42)) ** 2, b = last && t > T(i) + 0.5 ? Math.exp((T(i) + 0.5 - t) * 8) * Math.abs(Math.sin((t - T(i)) * 14)) * 0.1 : 0; if (!k) F.shadow(c, x0 + i * gap, 20); rvlPost(c, x0 + i * gap, k * (last ? 1.5 : 1.16 + i * 0.02) - b, i, t); }
        /* the Centurion does not step back */
        F.shadow(c, 720); F.hero(c, 'caocao', { x: 722, f: -1, pose: [[0, [10, 36, -10, 34, -0.03, 0, 7, 0, -7, 0, 0, 1.2, 2]], [3.2, [10, 36, -10, 34, 0.05, 0, 7, 0, -7, 0, 0.34, 1.2, 2], 0.5]] });
        const f = part01(t, 1.05, 1.6), down = t > 1.6;
        if (f > 0 && !down) at(c, mix(270, 306, f), mix(-420, -62, f * f), 0.5 + f * 1.07, () => { F.hero(c, 'drunkfei', { x: 0, y: 46, dead: 1, pose: [30, -24, -32, -14 + Math.sin(t * 30) * 8, 0, 2, 18, -6, -16, -4, -0.2, 0, 0], mouth: 1 }); rvlJar(c, 26, -82, 0, t); });
        if (down) { const k = ease01(part01(t, 1.6, 1.9)); rvlLie(c, t, F, 226, -62 * (1 - k), 0); }
        puffs(c, 280, -8, part01(t, 1.6, 2.4), 34, '236,216,170'); puffs(c, 650, -8, part01(t, 3, 3.8), 26, '236,216,170');
      } },
    { s: 4.4, arena: 'dusk', cam: [[0, 300, 2.5, 440], [4.4, 310, 2.7, 440]], amb: [['crowd', 0.7]], snd: [[1.3, 'clink'], [3, 'laugh'], [3.4, 'cheer']],
      say: [[1.4, 3.6, 'Reveler', 'Is this the good tavern?']],
      draw(c, t, F) {
        F.hero(c, 'caocao', { x: 418, f: -1, pose: [[0, [10, 36, -10, 34, 0.05, 0, 7, 0, -7, 0, 0.3, 1.2, 2]], [3.2, [10, 36, -10, 34, 0.05, 0, 7, 0, -7, 0, 0.5, 1.2, 2], 0.3]] });
        for (let i = 3; i >= 0; i--) rvlPost(c, 352 + i * 44, 1.22 + Math.sin(t * 2 + i) * 0.015, i, t);
        rvlLie(c, t, F, 226, 0, ease01(part01(t, 0.5, 1.2)), F.talk(t, 1.5, 2.9));
      } },
  ],

  turn: [
    { s: 5.4, cam: [[0, 490, 1.4, 424], [5.4, 490, 1.48, 426]], snd: [[0.2, rvlSing(0, 12, 0.4, 0.07)]],
      draw(c, t, F) {
        rvlRooms(c, t); rvlWall(c, t); rvlCandle(c); rvlBed(c);
        const u = t * 7.85; F.hero(c, 'drunkfei', { x: 410, y: -Math.abs(Math.sin(u / 2)) * 3, dead: 1, pose: rvlSway(u / 2).map((v, i) => i === 0 ? v * 0.7 : v), mouth: 0.3 + 0.5 * Math.abs(Math.sin(u)) });
        rvlNotes(c, t, 446, -126, 99, 0.6); rvlNotes(c, t - 0.5, 530, -110, 99, 1.6);
        rvlMan(c, F, 650, t, 0);
      } },
    { s: 3.6, cam: [[0, 620, 2.1, 440], [1, 630, 2.2, 444], [3.6, 600, 2.4, 450]], snd: [[0.05, rvlSing(9, 12, 0.3, 0.07)], [1.8, 'thunk']], shake: [[1.9, 5]],
      say: [[1.9, 3.5, 'Highlander', 'AND? THE GOAT?']],
      draw(c, t, F) { rvlRooms(c, t); rvlWall(c, t); rvlBed(c); if (t < 0.9) rvlNotes(c, t + 1, 530, -110, 99, 1.4); rvlMan(c, F, 650, t, 1); } },
    { s: 4.8, cam: [[0, 480, 1.6, 430], [1.6, 440, 1.6, 430], [3.2, 270, 1.7, 432], [4.8, 240, 1.72, 434]], snd: [[0.3, 'boot'], [0.6, 'boot'], [0.9, 'boom'], [0.95, rvlCrash], [3, filmTune([[0, 130.8]], 0.16)]], shake: [[0.9, 15]],
      draw(c, t, F) {
        const hole = t > 0.9, x = F.key([[0, 620], [0.9, 506], [1.6, 412], [2.6, 412], [3.2, 392], [9, 392]], t), n = (t - 0.9) * 48;
        rvlRooms(c, t); rvlGoats(c, -200, 160); rvlBed(c); if (!hole) rvlWall(c, t);
        rvlCandle(c); F.hero(c, 'drunkfei', { x: 270, pose: [[0, 'still'], [0.95, 'gasp', 0.15], [2.4, 'hang', 0.8]], mouth: hole && t < 2 ? 0.7 : 0 });
        F.hero(c, 'guanyu', { x, k: 1.15, f: -1, bare: 1, walk: t < 1.6 || (t > 2.6 && t < 3.2) ? -x : null, arms: t < 1.6 ? 0 : 3, pose: [[0, [30, 8, 26, 14, 0.3, 3, 12, 0, -12, 0, 0.2, 0, 0]], [1.6, 'stand', 0.5], [2.6, [12, 34, -8, 36, -0.08, 0, 9, 0, -9, 0, -0.3, 0, 0], 0.8]] });
        if (hole) { rvlWall(c, t, 1); for (let i = 0; i < 16; i++) { const q = tossed(474, -20 - i * 9, -1.4 - i * 5 % 7 * 0.8, -3 - i % 4, n, 4); at(c, q[0], q[1], q[2] * 0.2 + i, () => { c.fillStyle = '#b8805a'; c.strokeStyle = INK; c.lineWidth = 1.6; c.fillRect(-8, -5, 16, 10); c.strokeRect(-8, -5, 16, 10); }); } }
        puffs(c, 470, -50, part01(t, 0.9, 2.1), 56, '226,196,160'); puffs(c, 440, -110, part01(t, 0.95, 2), 40, '226,196,160');
      } },
    { s: 5.2, cam: [[0, 120, 1.75, 432], [5.2, -420, 1.75, 432]], snd: [[0.1, filmTune([[0, 110], [1.6, 103.8], [3.2, 98]], 0.16)], [0.5, 'step'], [1.2, 'step'], [1.9, 'step'], [2.6, 'step'], [3.3, 'step'], [4, 'step'], [4.7, 'step']],
      say: [[1.8, 4.6, 'Highlander', 'How long have ye been here?']],
      draw(c, t, F) {
        const x = 150 - t / 5.2 * 540; rvlRooms(c, t); rvlGoats(c, x - 420, 160); F.light(c, x - 30, -100, 260, 0.34);
        const j = F.hero(c, 'guanyu', { x, k: 1.15, f: -1, bare: 1, walk: -x / 1.15, arms: 0, pose: [30, -6, -8, 36, 0, 0, 0, 0, 0, 0, -0.22, 0, 0], mouth: F.talk(t, 1.9, 3.6) }), h = j('mh'); drawCandle(c, h[0], h[1] + 5, 1, F.now);
      } },
    { s: 5.8, cam: [[0, 190, 2.4, 446], [2.6, 206, 2.5, 450], [5.8, 222, 2.7, 460]], snd: [[0.2, rvlChalk], [1.1, rvlChalk], [3, filmTune([[0, 196], [0.6, 185]], 0.1)], [4.7, 'horn']],
      say: [[3, 5, 'Reveler', 'Since this morning.']],
      draw(c, t, F) {
        rvlRooms(c, t); rvlGoats(c, -200, 160); F.light(c, 190, -90, 220, 0.2);
        const tip = rvlGoat(c, 148, -84, 1.05, part01(t, 0.2, 2.1), '#fffdf4', 2.6), turn = t > 2.5, P = rvlTo([0, 0, -6, 36, 0.1, 1, 9, 0, -9, 0, 0, 0, 0], 196, tip[0] + 5, tip[1] + 1, { f: -1 });
        F.hero(c, 'guanyu', { x: 294, k: 1.15, f: -1, bare: 1, pose: [[0, 'hang'], [4, 'sad', 0.8]] });
        const j = F.hero(c, 'drunkfei', { x: 196, f: turn ? 1 : -1, dead: t < 2.3, pose: !turn ? (t < 2.15 ? P : rvlMap(P, [16, 28, -6, 36, 0.06, 1, 9, 0, -9, 0, 0.2, 0, 0], ease01(part01(t, 2.15, 2.5)))) : [[0, [16, 28, -6, 36, 0.06, 1, 9, 0, -9, 0, 0.2, 0, 0]], [2.6, [18, 26, -10, 34, -0.06, 0, 9, 0, -9, 0, -0.12, 0, 0], 0.5], [4.4, 'sad', 0.9]], mouth: F.talk(t, 3.1, 4.2) * 0.7 }), h = j('mh');
        if (!turn) strokeLine(c, h[0] - 1, h[1], h[0] - 7, h[1] - 1, '#fffdf4', 4.4);
      } },
  ],

  end: [
    { s: 4.6, cam: [[0, 530, 2.1, 440], [4.6, 540, 2.35, 450]], amb: [['fire', 0.3]], snd: [[0.2, 'pen'], [1.75, rvlSkid]], shake: [[1.75, 3]],
      say: [[1, 3.4, 'Reveler', 'One last verse. At home.']],
      draw(c, t, F) {
        F.desk(c, t); const slip = ease01(part01(t, 1.7, 1.95)), fix = ease01(part01(t, 3.2, 3.9)), s = slip * (1 - fix);
        F.clerk(c, { x: 602, f: -1, empty: 1, pose: [mix(27, 43, s), 12 + (t < 1 ? Math.sin(t * 24) * 1.2 : 0) + s * 2, 20, 16, 0.2 + s * 0.16, 8, 8, 0, -4, 0, t > 1.7 ? -0.2 : 0.3, 0, 0], hold: q => { strokeLine(q, 1, 2, 11, -16, INK, 3); strokeLine(q, 1, 2, 11, -16, '#f3ead2', 1.6); } });
        F.hero(c, 'drunkfei', { x: 450, pose: [[0, 'stand'], [0.8, [30, 4, -14, 32, 0.06, 1, 12, 0, -12, 0, -0.1, 0, 0], 0.4], [2, [26, 12, -14, 32, 0, 1, 12, 0, -12, 0, -0.16, 0, 0], 0.5]], mouth: F.talk(t, 1.1, 2.8) });
        F.deskFront(c, t);
      } },
    { s: 1.6, cam: [[0, 480, 1.25, 420], [1.6, 480, 1.32, 424]], snd: [[0.05, rvlSkid], [0.95, 'clink']],
      draw(c, t, F) {
        /* the page: a straight line of writing, and then the word "last" */
        c.fillStyle = '#7d5230'; c.fillRect(-900, -900, 3000, 1800); for (let i = -9; i < 9; i++) strokeLine(c, -900, i * 52 + 20, 2100, i * 52 + 26, 'rgba(50,28,14,0.4)', 2.4); F.light(c, 700, -330, 560, 0.4);
        shape(c, [[260, -310], [700, -310], [700, 30], [260, 30]], '#f6ebcd', 3);
        for (let r = 0; r < 5; r++) { c.strokeStyle = '#4a4038'; c.lineWidth = 3.6; c.beginPath(); for (let x = 0; x < (r < 4 ? 330 - r * 43 % 60 : 130); x += 5) c.lineTo(310 + x, -266 + r * 36 + Math.sin(x * 0.5 + r) * 5 * (x % 45 > 36 ? 0 : 1)); c.stroke(); }
        const k = ease01(part01(t, 0.05, 0.5)), L = []; for (let i = 0; i <= 30 * k; i++) { const u = i / 30; L.push([440 + u * 330, -122 + u * 110 + Math.sin(u * 16) * 16 * (1 - u)]); } c.strokeStyle = '#2a2420'; c.lineWidth = 7; c.beginPath(); L.forEach(q => c.lineTo(...q)); c.stroke();
        const e = L[L.length - 1], j = t > 0.5 ? Math.sin(t * 60) * 2 : 0; if (t > 0.45) for (const [x, y, r] of [[610, -20, 9], [654, -70, 6], [560, 4, 5]]) blob(c, x, y, r, r * 0.9, '#2a2420', 0);
        at(c, e[0] + j, e[1], 0, () => { strokeLine(c, 0, 0, 70, -96, INK, 8); strokeLine(c, 2, -2, 70, -96, '#fbf6e6', 4.6); strokeLine(c, 90, -10, 420, 60, INK, 28); shape(c, [[100, -38], [440, 20], [440, 120], [92, 28]], '#85817a', 3); blob(c, 62, -22, 26, 22, INK, 0); for (const d of [-14, 0, 14]) strokeLine(c, 50, -22 + d, 24, -30 + d * 0.7, INK, 11); });
      } },
    { s: 4.2, cam: [[0, 430, 2.2, 412], [4.2, 420, 2.4, 418]], amb: [['wind', 0.3]], snd: [[0.6, 'cloth'], [1.6, 'cloth'], [2.6, filmTune([[0, 196], [0.45, 261.6], [0.9, 293.7]], 0.09)]],
      draw(c, t, F) {
        F.rail(c, t, 'drunkfei'); const X = F.railX('drunkfei'), x = X - 48, on = t > 1.5, B = [12, 35, -8, 36, 0.04, 0, 10, 0, -10, 0, 0, 0, 0];
        if (on) F.tied(c, X, t);
        const kiss = rvlTo([0, 0, 8, 28, 0.02, 0, 10, 0, -10, 0, 0.2, 0, 0], x, x + 19, -100), tie = rvlTo(rvlTo([0, 0, 0, 0, 0.16, 1, 10, 0, -10, 0, 0.3, 0, 0], x, X - 5, -70), x, X - 12, -66, { off: 1 });
        const j = F.hero(c, 'drunkfei', { x, pose: [[0, B], [0.1, kiss, 0.4], [0.95, tie, 0.45], [2, B, 0.4], [2.5, [10, 30, -38, -4, 0.8, 5, 16, 0, -12, 0, 0.3, 0, 0], 0.5], [3.7, B, 0.4]] });
        if (!on) { const h = j('mh'); F.strip(c, h[0] + 3, h[1], Math.PI / 2, 32, t, 8); }
      } },
    { s: 5.2, cam: [[0, 480, 2, 440], [5.2, 510, 2.2, 448]], snd: [[0.5, rvlPour], [1.5, rvlPour], [2.8, 'clink']],
      say: [[2.7, 5, 'Reveler', 'Right, Philon. From the top.']],
      draw(c, t, F) {
        rvlTavern(c, t); rvlStool(c, 606); rvlStool(c, 380); const push = ease01(part01(t, 2.4, 3)), p1 = t > 0.5 && t < 1.2, p2 = t > 1.5 && t < 2.1, tilt = ease01(part01(t, 0.25, 0.5)) * (1 - ease01(part01(t, 2.1, 2.35))), cx = t < 1.35 ? 486 : 460, X = 386;
        const jx = mix(428, mix(444, 434, ease01(part01(t, 1.2, 1.5))), tilt), jy = mix(-68, -90, tilt), put = t > 2.35, A = [0, 0, 18, 30, 0.02, 25, 28, 0, 20, 0, 0.12, 0, 0], pour = rvlTo(A, X, jx - 10, jy + 4), shove = rvlTo([0, 0, 18, 30, 0.5, 25, 28, 0, 20, 0, -0.1, 0, 0], X, 448 + push * 6, -54), rest = [30, 10, 16, 30, 0.02, 25, 28, 0, 20, 0, -0.1, 0, 0];
        F.hero(c, 'drunkfei', { x: X, dead: 1, pose: put ? rvlMap(rvlMap(pour, shove, ease01(part01(t, 2.35, 2.55))), rest, ease01(part01(t, 3, 3.5))) : pour, mouth: F.talk(t, 2.8, 4.4) });
        rvlTable(c);
        rvlCup(c, 462 + push * 86, -47, t > 1.7 ? 1 : 0); drawCandle(c, 520, -47, 1, F.now); rvlCup(c, 490, -47, t > 0.7 ? 1 : 0);
        if (p1 || p2) { c.strokeStyle = '#6b1230'; c.lineWidth = 3; c.beginPath(); c.moveTo(jx + 21, jy - 3); c.quadraticCurveTo(cx + 4, jy + 4, cx + 4, -58); c.stroke(); }
        rvlJar(c, jx, jy, tilt * 1.5, t);
      } },
    { s: 7.6, cam: [[0, 520, 1.6, 446], [7.6, 545, 1.74, 456]], snd: [[0.3, rvlSing(0, 13, 0.42)], [5.36, filmTune([[0, 493.9], [0.02, 587.3], [0.6, 784]], 0.08)], [5.9, 'click']],
      draw(c, t, F) {
        rvlTavern(c, t, 0);
        /* the candle throws a picture on the wall: a hill, a house, and a goat on its way up */
        c.save(); c.beginPath(); c.ellipse(640, -148, 128 * ease01(part01(t, 0.2, 1)), 80 * ease01(part01(t, 0.2, 1)), 0, 0, TAU); c.fillStyle = '#f6cf86'; c.fill(); c.clip();
        const hy = x => -88 - ease01((x - 520) / 190) * 50, home = part01(t, 5.5, 5.9), D = '#5a3018'; c.beginPath(); c.moveTo(480, 0); for (let x = 480; x < 800; x += 8) c.lineTo(x, hy(x)); c.lineTo(800, 0); c.closePath(); c.fillStyle = D; c.fill();
        c.save(); c.translate(-32, 22); shape(c, [[694, -140], [694, -196], [764, -196], [764, -140]], D, 0); shape(c, [[686, -194], [729, -226], [772, -194]], D, 0); shape(c, [[702, -146], [702, -184], [702 + 26 * (1 - home), -184], [702 + 26 * (1 - home), -146]], '#fff0bc', 0); shape(c, [[740, -168], [740, -182], [754, -182], [754, -168]], '#fff0bc', 0); c.restore();
        const gx = mix(532, 684, part01(t, 0.6, 5.3)), s = t < 5.3 ? Math.sin(t * 9) * 4 : 0;
        if (t < 5.6) { c.globalAlpha = 1 - part01(t, 5.2, 5.6); at(c, gx, hy(gx) - 1 - Math.abs(s) * 0.3, -0.2, () => { blob(c, 0, -15, 14, 7.4, D, 0); strokeLine(c, -9, -12, -9 + s, 1, D, 3.4); strokeLine(c, -6, -12, -6 - s, 1, D, 3.4); strokeLine(c, 8, -12, 8 + s, 1, D, 3.4); strokeLine(c, 10, -12, 10 - s, 1, D, 3.4); strokeLine(c, 10, -18, 16, -27, D, 6); blob(c, 19, -28, 6.6, 4, D, 0, 0.3); strokeLine(c, 20, -25, 20, -17, D, 2.4); c.strokeStyle = D; c.lineWidth = 2.8; c.beginPath(); c.moveTo(16, -30); c.quadraticCurveTo(13, -40, 5, -38); c.stroke(); strokeLine(c, -13, -18, -17, -23, D, 3); }); c.globalAlpha = 1; }
        c.restore();
        rvlStool(c, 606); rvlStool(c, 400); const u = Math.min(t, 5.4) * 7.48, w = Math.sin(u / 2), X = 408, done = ease01(part01(t, 5.9, 6.6));
        const S = [28 + w * 6, -12 - w * 12, -24, 4 + w * 12, w * 0.1, 25, 28, 0, 20, 0, -0.16 + w * 0.1, 0, 0], E = rvlTo([0, 0, 14, 30, 0.1, 25, 28, 0, 20, 0, -0.1, 0, 0], X, 436, -112);
        const j = F.hero(c, 'drunkfei', { x: X, dead: t < 5.9, pose: rvlMap(S, E, done), mouth: t < 5.8 ? (t > 5.3 ? 0.9 : 0.3 + 0.5 * Math.abs(Math.sin(u))) : 0.2 }), h = j('mh');
        rvlTable(c); drawCandle(c, 520, -47, 1, F.now); if (done < 0.5) rvlCup(c, 490, -47, 1); else rvlCup(c, h[0] + 4, h[1] + 4, 1); rvlCup(c, 548, -47, 1); rvlJar(c, 456, -68, 0, t);
        rvlNotes(c, t, 432, -112, 5.4, 0.5);
      } },
    { s: 5.8, cam: [[0, 430, 2.3, 446], [5.8, 440, 2.6, 456]], amb: [['fire', 0.2]], snd: [[0.5, 'cloth'], [2.4, rvlPour], [4.3, 'clink']],
      say: [[0.9, 2.7, 'Highlander', 'About time.']],
      draw(c, t, F) {
        rvlRooms(c, t); rvlGoats(c, -200, 160); const out = ease01(part01(t, 0.4, 0.9)), hx = 660 - out * 212, hy = -78, full = t > 2.9, tilt = ease01(part01(t, 2, 2.4)) * (1 - ease01(part01(t, 3.3, 3.6))), cl = ease01(part01(t, 3.8, 4.3)), X = 366;
        /* a very large hand from next door */
        const jx = mix(394, 420, tilt), jy = mix(-66, -114, tilt), A = [0, 0, 0, 0, 0.04, 1, 10, 0, -10, 0, 0.06, 0, 0], to = [hx - 26, hy - 12], L = rvlTo(A, X, mix(X + 22, to[0] + 1, cl), mix(-86, to[1] + 8, cl));
        rvlWall(c, t, 1, 1);
        strokeLine(c, hx + 400, hy - 14, hx + 8, hy + 1, INK, 13);
        const P = rvlMap(rvlTo(rvlTo(A, X, jx - 9, jy + 4), X, X - 18, -62, { off: 1 }), rvlTo(L, X, X - 16, -60, { off: 1 }), ease01(part01(t, 3.5, 3.8)));
        const j = F.hero(c, 'drunkfei', { x: X, dead: 1, pose: [...P.slice(0, 10), t > 0.5 ? 0.02 : 0.1, 0, 0], mouth: t > 4.2 ? 0.5 : 0 }), m = j('mh'), o = j('oh'), mine = t > 3.65;
        if (full && tilt > 0.5 || (t > 2.4 && t < 3.3)) { c.strokeStyle = '#6b1230'; c.lineWidth = 3; c.beginPath(); c.moveTo(jx + 21, jy - 2); c.quadraticCurveTo(hx - 2, jy + 4, hx - 2, hy - 14); c.stroke(); }
        if (!mine) { rvlCup(c, o[0] - 2, o[1] + 4, 1); rvlJar(c, jx, jy, tilt * 1.5, t); } else { rvlJar(c, o[0] - 2, o[1] + 14, 0, t); rvlCup(c, m[0] + 5, m[1] + 3, 1); }
        rvlCup(c, hx - 2, hy - 2, full ? 1 : 0); blob(c, hx + 5, hy + 1, 10, 9.4, INK, 0); for (const d of [-5, 0, 5]) strokeLine(c, hx + 4, hy + d, hx - 5, hy + 1 + d * 0.7, INK, 4.6);
        if (t > 4.3 && t < 4.7) for (let i = 0; i < 6; i++) { const a = -2.6 + i * 0.42, k = part01(t, 4.3, 4.7); strokeLine(c, hx - 14 + Math.cos(a) * (14 + k * 14), hy - 14 + Math.sin(a) * (14 + k * 14), hx - 14 + Math.cos(a) * (20 + k * 22), hy - 14 + Math.sin(a) * (20 + k * 22), '#fff3cf', 2.6); }
      } },
  ],
};

/* flat on his face, feet at x. up: the arm with the jar is up */
function rvlLie(c, t, F, x, y, up, mouth = 0) {
  let h; at(c, x, y - 9, Math.PI / 2, () => { const j = F.hero(c, 'drunkfei', { x: 0, y: 0, dead: 1, pose: rvlMap([-20, 14, 14, -26, 0, 0, 3, 0, -3, 0, 0.1, 0, 0], [-40, 6, 14, -26, 0, 0, 3, 0, -3, 0, -0.5, 0, 0], up), mouth }); h = j('mh'); });
  const X = x - h[1], Y = y - 9 + h[0]; rvlJar(c, X, Y - 16, Math.sin(t * 3) * 0.04, t);
}
/* the Highlander on his bed, a pillow on each ear. wake: the second shot, where the song stops */
function rvlMan(c, F, x, t, wake) {
  const P = [17, -17, -17, -17, 0.08, 22, 28, 0, 20, 0, 0.16 + (wake && t > 0.9 ? 0 : Math.sin(t * 7.8) * 0.08), 0, 0], up = wake ? [[0, P], [1, [18, -8, -18, -8, -0.02, 22, 28, 0, 20, 0, -0.1, 0, 0], 0.15], [1.7, [34, 2, -30, 8, -0.1, 0, 14, 0, -12, 0, -0.2, 0, 0], 0.2]] : P, drop = wake ? part01(t, 1.72, 2.1) : 0;
  const j = F.hero(c, 'guanyu', { x: x - (wake ? 70 * ease01(part01(t, 1.7, 1.9)) : 0), k: 1.15, f: -1, bare: 1, pose: up, mouth: wake ? F.talk(t, 1.9, 3.2) * 1.2 : 0 });
  for (const [n, d] of [['mh', -1], ['oh', 1]]) { const h = j(n); if (!drop) rvlPillow(c, h[0], h[1] + 2, d * 0.12); else rvlPillow(c, x + d * 30, Math.min(-40 + (d < 0 ? 30 : 0), -130 + drop * 110), d * (0.12 + drop * 1.3)); }
}
