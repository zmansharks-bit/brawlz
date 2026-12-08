/* The Highlander: For the Glen. He put his mark on a paper he could not read. The strip of cloth ties that paper shut */
const HGL = 1.15; /* he is drawn a little bigger than the others */
/* hands on the hips, sword upright in both hands, sword on the shoulder, sitting on a stone */
const HGL_PROUD = [17, 34, -15, 32, -0.1, 0, 12, 0, -12, 0, -0.12, 0, 0], HGL_UP = [24, 2, 20, 10, 0.02, 1, 10, 0, -10, 0, 0, -1.45, 0], HGL_SHOULDER = [17, 14, 12, 24, 0, 0, 10, 0, -10, 0, 0, -2.35, 0], HGL_SIT = [24, 24, 16, 28, 0.2, 25, 28, 0, 20, 0, 0.3, 0.5, 1];
const hglMap = (A, B, k) => A.map((v, i) => mix(v, B[i], k));
/* the pose P of somebody standing at X, with the main hand (or the other one: off) put at x, y of the picture */
function hglTo(P, X, x, y, { k = HGL, f = 1, Y = 0, off = 0 } = {}) {
  const Q = P.slice(), i = off ? 2 : 0;
  Q[i] = (x - X) / (k * f) - Math.sin(P[4]) * SK.torso; Q[i + 1] = (y - Y) / k + SK.hip - P[5] + Math.cos(P[4]) * SK.torso;
  return Q;
}
/* lines drawn with a pen, a staff or a sword: the first `len` (0 to 1) of them, in a box at x, y. Returns where the tip is */
const HGL_ABC = {
  A: [[[0, 1], [0.5, 0]], [[0.5, 0], [1, 1]], [[0.84, 0.64], [0.16, 0.64]]],
  N: [[[0, 1], [0.04, 0], [0.94, 1], [1, 0.02]]],
  G: [[[0.95, 0.16], [0.5, 0], [0.06, 0.34], [0.1, 0.8], [0.55, 1], [0.95, 0.82], [0.95, 0.56], [0.58, 0.56]]],
  U: [[[0, 0], [0.06, 0.74], [0.5, 1], [0.94, 0.74], [1, 0]]],
  S: [[[0.92, 0.14], [0.46, 0], [0.1, 0.24], [0.5, 0.48], [0.92, 0.74], [0.5, 1], [0.04, 0.88]]],
  X: [[[0, 1], [1, 0]], [[0, 0], [1, 1]]],
};
function hglInk(c, L, x, y, w, h, len, col, wide) {
  const P = q => [x + q[0] * w, y + q[1] * h], D = (a, b) => Math.hypot((b[0] - a[0]) * w, (b[1] - a[1]) * h);
  let left = len * L.reduce((n, l) => n + l.slice(1).reduce((m, q, i) => m + D(l[i], q), 0), 0), tip = P(L[0][0]);
  c.strokeStyle = col; c.lineWidth = wide; c.beginPath();
  for (const l of L) {
    if (left <= 0) break;
    c.moveTo(...(tip = P(l[0])));
    for (let i = 1; i < l.length && left > 0; i++) { const d = D(l[i - 1], l[i]), k = Math.min(1, left / d); tip = P([mix(l[i - 1][0], l[i][0], k), mix(l[i - 1][1], l[i][1], k)]); c.lineTo(...tip); left -= d; }
  }
  c.stroke();
  return tip;
}

/* ---- things ---- */
/* the paper, its middle at x, y. mark: how much of his X is on it */
function hglPaper(c, x, y, a, mark, k = 1) {
  at(c, x, y, a, () => {
    c.scale(k, k); shape(c, [[-17, -21], [17, -22], [18, 21], [-16, 22]], '#f6edd4', 1.6);
    for (let i = 0; i < 4; i++) strokeLine(c, -12, -15 + i * 5, 12 - i * 5 % 7, -15 + i * 5, '#8d806a', 1.5);
    if (mark > 0) hglInk(c, HGL_ABC.X, -8, 3, 16, 15, mark, '#1c3f8f', 3.4);
  });
}
/* rolled up, with the strip round it */
function hglRoll(c, x, y, a, t, tied = 1) {
  if (tied) hglTails(c, x, y, t);
  at(c, x, y, a, () => { c.beginPath(); c.roundRect(-17, -4.6, 34, 9.2, 3); c.fillStyle = '#f6edd4'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); blob(c, 16, 0, 2.6, 4.4, '#d9cba6', 1.2); if (tied) { c.fillStyle = '#f4ecd8'; c.fillRect(-4, -5.4, 8, 10.8); c.lineWidth = 1.1; c.strokeRect(-4, -5.4, 8, 10.8); c.fillStyle = '#b3261e'; c.fillRect(-1.3, -5.4, 2.6, 10.8); } });
}
function hglTails(c, x, y, t) { FILM.strip(c, x, y + 2, Math.PI / 2 + 0.3, 20, t, 5.6); FILM.strip(c, x, y + 2, Math.PI / 2 - 0.4, 14, t + 1, 5); }
const hglBelt = (c, j, t, f = 1) => { const h = j('hip'); hglRoll(c, h[0] - 3 * f, h[1] - 6, f > 0 ? -0.95 : -2.2, t); };
const hglQuill = c => { strokeLine(c, -4, 7, 9, -16, INK, 3.4); strokeLine(c, -4, 7, 9, -16, '#fbf6e6', 1.8); shape(c, [[5, -10], [15, -27], [2, -18]], '#fbf6e6', 1.2); };
/* the thin man in the tall hat */
function hglLaird(c, o) {
  const j = FILM.man(c, { cloth: '#39405a', belt: '#1f2333', hair: '#7a6a58', k: 1.08, f: -1, ...o }), h = j('hd'), f = o.f || -1, P = FILM.pose(o.pose, FILM.t);
  at(c, h[0], h[1], P[10] * f, () => { c.scale(1.08, 1.08); shape(c, [[-9, -7], [-11, -35], [11, -35], [9, -7]], '#2a2d38', 2); c.fillStyle = '#a98a3c'; c.fillRect(-9, -13, 18, 4.4); shape(c, [[-17, -8], [17, -8], [16, -4.6], [-16, -4.6]], '#2a2d38', 1.8); });
  return j;
}
const HGL_MORAG = { cloth: '#7b5f8c', belt: '#4a3a56', hair: '#dcd8cc', bun: 1, robe: 1, k: 0.94 };
function hglStick(c) { strokeLine(c, 0, -10, 5, 47, INK, 4.6); strokeLine(c, 0, -10, 5, 47, '#8a5a30', 2.6); }
function hglSheep(c, x, y, k, f, t, eat = 0) {
  c.save(); c.translate(x, y); c.scale(f * k, k);
  for (const q of [-13, -7, 8, 14]) strokeLine(c, q, -14, q, 0, INK, 4);
  for (const [bx, by, r] of [[-14, -22, 9], [-5, -28, 10], [7, -28, 10], [15, -22, 9], [0, -18, 13]]) blob(c, bx, by, r + 1.6, r + 0.6, INK, 0);
  for (const [bx, by, r] of [[-14, -22, 9], [-5, -28, 10], [7, -28, 10], [15, -22, 9], [0, -18, 13]]) blob(c, bx, by, r, r - 1, '#f7f2e4', 0);
  at(c, 20, -27 + eat * 12, eat * 0.8 + Math.sin(t * 3) * 0.05, () => { blob(c, -2, -5, 5, 2.6, '#3a332e', 1, 0.6); blob(c, 5, 1, 8.4, 5.6, '#3a332e', 1.4, 0.3); blob(c, 6, -1, 1.4, 1.5, '#fff', 0); });
  c.restore();
}
const hglSword = (c, x, y, a) => at(c, x, y, a, () => { c.scale(HGL, HGL); drawWeapon(c, 'claymore', 0, 0, 0, 1, FILM.now, INK); });
function hglBlock(c, x, w, h) { blob(c, x, 2, w * 0.62, 5, 'rgba(31,26,23,0.24)', 0); shape(c, [[x - w / 2, 0], [x - w / 2 + 2, -h], [x + w / 2 - 1, -h], [x + w / 2, 0]], '#d8bd94', 2); strokeLine(c, x - w / 2 + 5, -h + 4, x + w / 2 - 6, -h + 4, '#efdcb8', 2); }
const hglDust = (c, x, y, u, r, rgb = '214,184,140') => puffs(c, x, y, u, r, rgb);

/* ---- his glen: by day, and at dusk when it is empty ---- */
function hglGlen(c, t, dusk) {
  FILM.sky(c, dusk ? '#6d6f9c' : '#8fbfe2', dusk ? '#f2b483' : '#eef4e6', -330, -70);
  if (dusk) { blob(c, 250, -112, 20, 20, '#ffe2ae', 0); FILM.light(c, 250, -112, 170, 0.5, '255,214,150'); }
  else for (const [x, y] of [[220, -268], [620, -290], [960, -250]]) for (let i = -2; i < 3; i++) blob(c, x + i * 24 + t * 4, y + Math.abs(i) * 5, 28, 18 - Math.abs(i) * 3, 'rgba(255,255,255,0.8)', 0);
  const hill = (pts, col) => { c.beginPath(); c.moveTo(-900, 10); c.lineTo(-900, pts[0][1]); pts.forEach((q, i) => { const n = pts[i + 1]; if (n) c.quadraticCurveTo(q[0], q[1], (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); else c.lineTo(...q); }); c.lineTo(2200, 10); c.closePath(); c.fillStyle = col; c.fill(); };
  hill([[-900, -100], [60, -90], [230, -196], [370, -96], [500, -84], [640, -206], [780, -92], [960, -190], [1160, -90], [2200, -120]], dusk ? '#7e7a9e' : '#a3b8cc');
  hill([[-900, -70], [0, -120], [260, -84], [480, -54], [740, -78], [960, -130], [1300, -80], [2200, -80]], dusk ? '#75618c' : '#a488b8');
  hill([[-900, -60], [180, -70], [420, -40], [700, -48], [980, -80], [2200, -60]], dusk ? '#667a5c' : '#9cba74');
  /* two crofts. Nobody is at home at dusk */
  for (const [x, y, k] of [[300, -44, 1], [742, -46, 0.85]]) {
    c.save(); c.translate(x, y); c.scale(k, k);
    shape(c, [[-38, 0], [-38, -26], [38, -26], [38, 0]], dusk ? '#b7a59a' : '#efe8d8', 2); shape(c, [[-46, -24], [-30, -50], [30, -50], [46, -24]], dusk ? '#7c6440' : '#b8934e', 2); shape(c, [[-6, 0], [-6, -19], [6, -19], [6, 0]], '#6b4426', 1.4); shape(c, [[16, -10], [16, -19], [26, -19], [26, -10]], dusk ? '#3d3640' : '#ffd987', 1.4);
    if (!dusk) for (let i = 0; i < 4; i++) { const u = (t * 0.22 + i / 4) % 1; blob(c, 22 + Math.sin(u * 5) * 5 + u * 14, -54 - u * 46, 4 + u * 8, 4 + u * 7, `rgba(255,255,255,${0.6 * (1 - u)})`, 0); }
    c.restore();
  }
  c.fillStyle = dusk ? '#7c8a5e' : '#b5ca80'; c.fillRect(-900, -14, 3200, 800); c.fillStyle = dusk ? '#93805f' : '#d9cc98'; c.fillRect(-900, 6, 3200, 34);
  for (let i = 0; i < 70; i++) { const x = -500 + i * 31, y = i % 2 ? -9 : 50 + i % 5 * 7; if (i % 3) blob(c, x, y, 8, 3.4, dusk ? '#7d5f8e' : '#b07cc0', 0); else for (const d of [-3, 0, 3]) strokeLine(c, x + d, y, x + d * 1.8 + Math.sin(t * 1.6 + i) * 1.4, y - 9, dusk ? '#5c6c48' : '#7fa052', 1.8); }
}
/* the sign. k: how deep it is in the ground */
function hglSign(c, x, y, down) {
  c.save(); c.beginPath(); c.rect(x - 70, y - 260, 140, 260); c.clip(); c.translate(x, y + down);
  strokeLine(c, 0, 20, 0, -84, INK, 9); strokeLine(c, 0, 20, 0, -84, '#8a5a30', 5.6);
  shape(c, [[-36, -82], [36, -84], [37, -50], [-35, -48]], '#f1e3bd', 2.2); c.fillStyle = '#b3261e'; c.font = `800 30px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SOLD', 1, -65);
  c.restore();
}
/* somebody pushing a handcart */
function hglCart(c, x, t, o) {
  const y = 22;
  strokeLine(c, x + 22, y - 48, x + 66, y - 34, INK, 5.6); strokeLine(c, x + 22, y - 48, x + 66, y - 34, '#8a5a30', 3.2);
  shape(c, [[x + 54, y - 40], [x + 140, y - 40], [x + 132, y - 18], [x + 62, y - 18]], '#a3703e', 2);
  FILM.sackOf(c, x + 78, y - 38, -0.1); at(c, x + 116, y - 40, 0.12, () => { for (const q of [-11, 11]) strokeLine(c, q, 0, q, -34, '#7a4d2a', 3.6); strokeLine(c, -11, -30, 11, -30, '#7a4d2a', 3.6); strokeLine(c, -11, -17, 11, -17, '#7a4d2a', 5); });
  if (o.kid) FILM.man(c, { x: x + 98, y: y - 30, k: 0.6, f: -1, pose: 'sitsad', cloth: '#c99a3c', hair: '#b5602c', bun: 1 });
  at(c, x + 98, y - 15, x / 16, () => { blob(c, 0, 0, 16, 16, 'rgba(0,0,0,0)', 5.4); for (let i = 0; i < 3; i++) strokeLine(c, Math.cos(i * 1.05) * 14, Math.sin(i * 1.05) * 14, -Math.cos(i * 1.05) * 14, -Math.sin(i * 1.05) * 14, '#7a4d2a', 3); blob(c, 0, 0, 3.4, 3.4, INK, 0); });
  FILM.man(c, { x, y, walk: x, arms: 0, pose: [22, 22, 18, 24, 0.24, 3, 0, 0, 0, 0, 0.3, 0, 0], ...o });
}

/* ---- sounds ---- */
const hglKnock = () => { Sound.tone(240, 120, 0.09, 'triangle', 0.4); Sound.noise(0.05, 1800, 700, 1.6, 0.3); };
const hglTap = () => { Sound.tone(1650, 1500, 0.07, 'triangle', 0.12); Sound.noise(0.03, 3600, 2400, 2, 0.12); };
const hglClang = () => { Sound.tone(620, 560, 0.5, 'triangle', 0.22); Sound.tone(1490, 1400, 0.4, 'sine', 0.1); Sound.noise(0.06, 2600, 900, 1.4, 0.35); };
const hglWheels = () => { for (let i = 0; i < 5; i++) setTimeout(() => game && game.film && Sound.noise(0.16, 380, 210, 1.4, 0.09), i * 300); };
/* pipes far away: a drone and a few notes over it */
const hglPipeTune = () => { for (const f of [110, 220.8]) filmNote('sawtooth', f, 5, 0.035, 0.5, 700); [[0.3, 440], [0.8, 493.9], [1.1, 554.4], [1.6, 440], [2.1, 659.3], [2.8, 554.4], [3.2, 440]].forEach(([w, f]) => filmNote('sawtooth', f, w === 3.2 ? 1.4 : 0.6, 0.045, 0.03, 1700, w)); };

/* the Clerk's book from above, open in the middle at x = 480. over: between the pages and whoever leans on them */
function hglDeskTop(c) { c.fillStyle = '#7d5230'; c.fillRect(-900, -900, 3000, 1800); for (let i = -9; i < 9; i++) strokeLine(c, -900, i * 52 + 20, 2100, i * 52 + 26, 'rgba(50,28,14,0.4)', 2.4); FILM.light(c, 700, -330, 560, 0.4); }
function hglLeaf(c, u, col, w = 206) { /* a leaf of the book: u = -1 lies on the left, 1 on the right, between them it stands up */ const x = 480 + u * w, up = (1 - Math.abs(u)) * 46; shape(c, [[480, -270], [x, -270 - up], [x, -6 - up], [480, -6]], col, 2.6); }
function hglLines(c, x0, n) { for (let i = 0; i < n; i++) strokeLine(c, x0, -240 + i * 24, x0 + 130 + i * 37 % 34, -240 + i * 24, 'rgba(90,76,56,0.55)', 3); }
/* a hand and its arm, close up. from: where the arm comes from. sleeve: a colour */
function hglHand(c, x, y, fx, fy, sleeve, point = 1) {
  const a = Math.atan2(y - fy, x - fx), L = Math.hypot(x - fx, y - fy) - 46;
  at(c, x, y, a, () => { strokeLine(c, -46 - L, 0, -46, 0, INK, 30); blob(c, -40, 0, 24, 21, INK, 0); strokeLine(c, -34, -4, 0, 0, INK, 12); if (!point) for (const d of [-13, 4, 13]) strokeLine(c, -34, d, -4 - Math.abs(d) * 0.4, d * 1.3, INK, 11); else strokeLine(c, -36, 12, -18, 16, INK, 12); if (sleeve) { shape(c, [[-70 - L, -30], [-74, -26], [-64, 0], [-74, 28], [-70 - L, 34]], sleeve, 3); } });
}

/* the standing stone, its foot at 560. n: how many names are on it */
const HGL_NAMES = ['CALLUM', 'ISLA', 'EWAN', 'FLORA', 'HAMISH', 'MAIRI', 'RORY', 'ELSPETH', 'MORAG', 'ANGUS'];
function hglStone(c, n) {
  blob(c, 562, 2, 84, 9, 'rgba(31,26,23,0.25)', 0);
  shape(c, [[488, 4], [496, -150], [506, -256], [544, -282], [592, -270], [616, -240], [628, -120], [634, 4]], '#a9aaa8', 3); shape(c, [[616, -240], [628, -120], [634, 4], [612, 4], [608, -130], [598, -262]], '#8b8d8e', 0);
  for (const [x, y] of [[504, -34], [512, -216], [600, -12], [530, -4]]) blob(c, x, y, 9, 5, '#93a860', 0);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 22px ${HEAD}`;
  for (let i = 0; i < Math.ceil(n); i++) { const y = -246 + i * 24, w = c.measureText(HGL_NAMES[i]).width; c.save(); c.beginPath(); c.rect(556 - w / 2, y - 14, w * Math.min(1, n - i), 28); c.clip(); c.fillStyle = '#e2e2dc'; c.fillText(HGL_NAMES[i], 557, y + 1.4); c.fillStyle = '#35373a'; c.fillText(HGL_NAMES[i], 556, y); c.restore(); }
}
const HGL_KIN = [{ cloth: '#4f7a6a', hair: '#8a4a26', beard: 1 }, { cloth: '#9a4a4c', hair: '#c0622a', bun: 1 }, { cloth: '#5d7d9c', hair: '#5c3a22', hat: 'cap', capCol: '#2f4f86' }];

FILMS.guanyu = {
  open: [
    { s: 5.4, cam: [[0, 480, 1.9, 424], [5.4, 478, 2.2, 440]], amb: [['wind', 0.25]], snd: [[1.5, 'pen'], [2.3, 'pen'], [3.9, 'cloth']],
      say: [[0.5, 3.2, 'Man', 'Just a receipt. For the sheep.']],
      draw(c, t, F) {
        hglGlen(c, t); hglSheep(c, 620, -2, 0.9, -1, t, 0.5 + 0.5 * Math.sin(t * 1.3)); hglSheep(c, 330, -4, 0.8, 1, t + 2, 1);
        const m = Math.min(1, part01(t, 1.5, 2.1) * 0.5 + part01(t, 2.3, 2.9) * 0.5), off = ease01(part01(t, 3.1, 3.7)), pump = t > 3.9 ? Math.sin((t - 3.9) * 13) * 6 * part01(t, 3.9, 4.1) : 0;
        const px = mix(480, 538, off), py = mix(-92, -58, off), hand = [475, -78 + pump], on = ease01(part01(t, 3.3, 3.9));
        F.shadow(c, 424, 32); F.shadow(c, 521);
        /* the pen goes along the two lines of the X */
        const u = m < 0.5 ? [m * 2, 1 - m * 2] : [m * 2 - 1, m * 2 - 1], back = t > 2.1 && t < 2.3 ? part01(t, 2.1, 2.3) : 0, tip = [px - 8 + (back ? 1 - back : u[0]) * 16, py + 3 + (back ? 0 : u[1]) * 15];
        const A = [14, 33, -14, 33, 0.02, 0, 12, 0, -12, 0, 0.06, 0, 0], W1 = hglTo([0, 0, -15, 33, 0.14, 2, 14, 0, -12, 0, 0.16, 0, 0], 424, tip[0] - 4, tip[1] - 6), S1 = hglTo([0, 0, -16, 32, 0, 0, 14, 0, -12, 0, -0.14, 0, 0], 424, ...hand);
        const write = ease01(part01(t, 0.8, 1.4)), L0 = [12, 34, 34, 20, 0.1, 1, 9, 0, -9, 0, 0.14, 0, 0];
        const j = F.hero(c, 'guanyu', { x: 424, k: HGL, bare: 1, pose: hglMap(hglMap(A, W1, write), S1, on) });
        hglPaper(c, px, py, off * 0.5, m, 1.1);
        const Lp = hglTo(hglTo(L0, 521, px + 14, py + 12, { k: 1.08, f: -1, off: 1 }), 521, ...hand, { k: 1.08, f: -1 });
        hglLaird(c, { x: 521, pose: hglMap(hglTo(hglTo(L0, 521, px + 14, py + 12, { k: 1.08, f: -1, off: 1 }), 521, px + 12, py + 18, { k: 1.08, f: -1 }), Lp, on), mouth: F.talk(t, 0.6, 2.4) });
        if (t > 0.7 && t < 3.5) { const h = j('mh'); at(c, h[0], h[1], 0, () => hglQuill(c)); }
      } },
    { s: 4, cam: [[0, 500, 1.75, 430], [4, 490, 1.95, 440]], amb: [['wind', 0.3]], snd: [[0.55, hglKnock], [1.25, hglKnock], [1.95, hglKnock]], shake: [[0.55, 3], [1.25, 3], [1.95, 4]],
      draw(c, t, F) {
        hglGlen(c, t);
        const n = [0.55, 1.25, 1.95].filter(q => t > q).length, next = [0.55, 1.25, 1.95, 99][n], last = [-9, 0.55, 1.25, 1.95][n], lift = n > 2 ? 0 : 1 - ease01(part01(t, next - 0.16, next)) * 1, w = Math.min(lift, n ? ease01(part01(t, last, last + 0.4)) : 1);
        hglSheep(c, 352, -4, 0.9, 1, t);
        hglSign(c, 520, 4, -26 + n * 9 - (n < 3 ? 0 : 1));
        F.shadow(c, 420, 32); F.shadow(c, 590);
        const top = -110 + n * 9, rest = [12, 34, -10, 34, 0, 0, 10, 0, -10, 0, 0, 0, 0], hit = hglTo([0, 0, -12, 30, 0.12, 0, 14, 0, -12, 0, -0.1, 0, 0], 590, 548, top + 16, { k: 1.08, f: -1 }), up = [14, -36, -14, 30, -0.1, 0, 14, 0, -12, 0, -0.1, 0, 0];
        const P = n > 2 ? hglMap(hit, rest, ease01(part01(t, 2.1, 2.7))) : hglMap(hit, up, w), a = n > 2 ? mix(0, 2, ease01(part01(t, 2.1, 2.7))) : -w * 1.2;
        hglLaird(c, { x: 590, pose: P, hold: q => at(q, 0, 0, a, () => { strokeLine(q, -4, 0, 25, -12, INK, 5); strokeLine(q, -4, 0, 25, -12, '#a3703e', 3); at(q, 26, -12, -0.45, () => { q.fillStyle = '#7a4d2a'; q.strokeStyle = INK; q.lineWidth = 2; q.fillRect(-7, -12, 14, 24); q.strokeRect(-7, -12, 14, 24); }); }) });
        F.hero(c, 'guanyu', { x: 420, k: HGL, bare: 1, pose: [[0, 'stand'], [0.3, HGL_PROUD, 0.5], [2.4, [17, 34, -15, 32, 0.06, 0, 12, 0, -12, 0, 0.18, 0, 0], 0.3], [2.8, HGL_PROUD, 0.3], [3.2, [17, 34, -15, 32, 0.06, 0, 12, 0, -12, 0, 0.18, 0, 0], 0.3]] });
      } },
    { s: 6.2, cam: [[0, 420, 1.6, 412], [3, 470, 1.7, 418], [6.2, 486, 1.9, 424]], amb: [['wind', 0.6]], snd: [[0.1, hglWheels], [1.6, hglWheels], [3.7, filmTune([[0, 220], [0.6, 196], [1.2, 164.8]], 0.09)]], fade: [0.4, 0],
      draw(c, t, F) {
        hglGlen(c, t, 1); hglSign(c, 660, -4, 0);
        F.shadow(c, 520, 32);
        F.hero(c, 'guanyu', { x: 520, k: HGL, f: -1, bare: 1, pose: [[0, HGL_PROUD], [0.2, 'wave', 0.4], [1.5, 'stand', 0.7], [4, 'sad', 0.9]] });
        hglCart(c, 390 + t * 84, t, { cloth: '#4f7a6a', hair: '#8a4a26', beard: 1, kid: 1 });
        const b = 250 + t * 84; F.shadow(c, b); F.man(c, { x: b, y: 22, walk: b, arms: 2, cloth: '#9a4a4c', hair: '#c0622a', bun: 1, pose: [14, 28, -12, 34, 0.18, 1, 0, 0, 0, 0, 0.3, 0, 0] }); F.sackOf(c, b - 20, -42, -0.5); hglSheep(c, b - 64, 24, 0.85, 1, t, 0.2);
        /* the old woman stops, looks at him, and goes on */
        const d = 76 * Math.min(t, 3.6) + 40 * Math.max(0, t - 5.6), x = 152 + d;
        F.man(c, { ...HGL_MORAG, x, y: 24, walk: t < 3.6 || t > 5.6 ? d : null, arms: 1, pose: [[0, [24, 12, 2, 34, 0.3, 4, 8, 0, -8, 0, 0.2, 0, 0]], [3.6, [24, 12, 2, 34, 0.24, 4, 8, 0, -8, 0, -0.35, 0, 0], 0.4], [5.3, [24, 12, 2, 34, 0.3, 4, 8, 0, -8, 0, 0.3, 0, 0], 0.4]], hold: hglStick });
      } },
    { s: 4.8, cam: [[0, 470, 2.4, 446], [2.4, 480, 2.4, 446], [3.2, 490, 1.8, 440], [4.8, 490, 1.75, 440]], amb: [['wind', 0.5]], snd: [[0.8, 'cloth'], [1.7, 'cloth'], [2.95, 'whoosh']], shake: [[2.95, 5]],
      say: [[3.3, 4.6, 'Highlander', 'Right.']],
      draw(c, t, F) {
        hglGlen(c, t, 1); F.shadow(c, 450, 34);
        const own = t > 2.75, H = [530 - 20, -84], tied = t > 0.8, put = part01(t, 1.5, 2);
        const base = [0, 0, 18, 14, 0.08, 1, 10, 0, -10, 0, 0.36, 0, 0], both = hglTo(base, 450, 488, -84), tuck = hglTo(hglTo([0, 0, 0, 0, 0.1, 1, 10, 0, -10, 0, 0.4, 0, 0], 450, 462, -62), 450, 470, -84, { off: 1 }), grab = hglTo(hglTo([0, 0, 0, 0, 0.16, 5, 18, 0, -16, 0, 0.1, Math.PI / 2, 0], 450, ...H), 450, H[0], H[1] - 19, { off: 1 });
        if (!own) hglSword(c, ...H, Math.PI / 2);
        const j = F.hero(c, 'guanyu', { x: 450, k: HGL, bare: !own, pose: own ? [[0, grab], [2.8, [...HGL_UP], 0.3]] : [[0, both], [0.4, hglTo(base, 450, 480, -80), 0.2], [0.7, both, 0.2], [1.4, tuck, 0.5], [2.1, grab, 0.5]], dead: t > 2 && t < 2.8 });
        if (t < 2) { const h = j('mh'), o = j('oh'), q = j('hip'), k = ease01(put); hglRoll(c, mix(o[0] + 10, q[0] - 3, k), mix(o[1], q[1] - 6, k), mix(-0.1, -0.95, k), t, tied); if (!tied) F.strip(c, h[0], h[1], 1.4, 26, t, 6); } else hglBelt(c, j, t);
        /* the ground the sword was in */
        if (t < 2.9) { c.fillStyle = '#93805f'; c.fillRect(H[0] - 12, 6, 24, 33); c.fillStyle = '#7c8a5e'; c.fillRect(H[0] - 12, 0, 24, 6); }
        shape(c, [[H[0] - 20, 5], [H[0] - 10, -5], [H[0] + 2, -3], [H[0] + 12, -6], [H[0] + 20, 5]], '#6f5a3e', 1.6);
        if (t > 2.85) for (let i = 0; i < 7; i++) { const q = tossed(H[0], -4, (i - 3) * 1.2, -5 - i % 3 * 1.4, (t - 2.85) * 48, -6); blob(c, q[0], q[1], 3, 2.4, '#6f5a3e', 1); }
      } },
    { s: 5.6, cam: [[0, 420, 1.55, 432], [2.2, 440, 1.55, 432], [3.4, 560, 1.9, 440], [5.6, 570, 2, 444]], snd: [[0.2, 'boot'], [0.6, 'boot'], [0.85, hglClang], [1.6, hglClang], [2.5, 'boot'], [2.9, 'boot'], [3.3, 'boot'], [4.5, 'horn']], shake: [[0.85, 7], [1.6, 12]], amb: [['crowd', 0.4]],
      say: [[3.7, 5.4, 'Clerk', 'Sign here.']],
      draw(c, t, F) {
        /* the way in, cut through the middle: daylight on the left, the passage on the right */
        F.sky(c, '#8fc0e4', '#fbf0d2', -300, -40); c.fillStyle = '#ecd6a4'; c.fillRect(-900, 0, 1400, 600);
        c.fillStyle = '#6a5140'; c.fillRect(410, -900, 1900, 900); for (let r = 0; r < 8; r++) for (let i = 0; i < 14; i++) { c.strokeStyle = 'rgba(34,22,16,0.4)'; c.lineWidth = 2; c.strokeRect(410 + i * 84 + r % 2 * 42, -42 - r * 42, 84, 42); }
        c.fillStyle = '#4a382c'; c.fillRect(380, 0, 1900, 700); const g = c.createLinearGradient(380, 0, 640, 0); g.addColorStop(0, 'rgba(255,236,190,0.8)'); g.addColorStop(1, 'rgba(255,236,190,0)'); c.fillStyle = g; c.fillRect(380, 0, 260, 60);
        F.light(c, 700, -170, 250, 0.4); drawCandle(c, 742, -118, 1, F.now); shape(c, [[726, -118], [758, -118], [754, -110], [730, -110]], '#8a6a4a', 1.8);
        const x = F.key([[0, 236], [0.8, 342], [1.05, 320], [1.35, 320], [1.58, 344], [1.8, 318], [2.25, 318], [3.4, 500], [9, 500]], t), low = ease01(part01(t, 1.85, 2.25)), up = ease01(part01(t, 3.2, 3.6)), moving = t < 0.8 || (t > 1.35 && t < 1.58) || (t > 2.25 && t < 3.4);
        const jolt = t > 0.85 ? Math.exp((0.85 - t) * 6) : 0, jolt2 = t > 1.6 ? Math.exp((1.6 - t) * 6) : 0, lvl = [26, 12, 14, 18, 0.34, 13, 12, 0, -10, 0, -0.1, 0, 0], end = [26, 6, 14, 14, 0.06, 2, 12, 0, -12, 0, 0.12, 0, 0];
        F.clerk(c, { x: 668, f: -1, pose: [[0, 'tablet'], [3.6, [40, 8, 16, 20, 0.12, 1, 6, 0, -6, 0, 0.1, 0, 0], 0.4]] });
        const P = hglMap(hglMap(HGL_UP, lvl, low), end, up).slice(); P[11] = mix(mix(mix(-1.45 - (jolt + jolt2) * 0.4, 0.02, low), -0.12, up), -1.5, ease01(part01(t, 3.75, 4.15))); P[4] -= (jolt + jolt2) * 0.2; if (t > 4.3) P[4] -= 0.14 * ease01(part01(t, 4.3, 4.7));
        const j = F.hero(c, 'guanyu', { x, k: HGL, walk: moving ? x / HGL : null, arms: 0, pose: P }); hglBelt(c, j, t);
        /* the wall over the door */
        const hop = t > 1.6 ? Math.exp((1.6 - t) * 5) * 3 : 0; shape(c, [[376, -900], [432, -900], [432, -150], [376, -150]], '#8d6f56', 2.6); for (let i = 0; i < 6; i++) strokeLine(c, 376, -196 - i * 40, 432, -196 - i * 40, '#4a382c', 2); shape(c, [[368, -170 - hop], [440, -170 - hop], [440, -148 - hop], [368, -148 - hop]], '#b8946e', 2.6);
        hglDust(c, 372, -196, part01(t, 0.85, 1.4), 15); hglDust(c, 374, -196, part01(t, 1.6, 2.4), 24);
        if (t > 1.6) for (let i = 0; i < 6; i++) { const q = tossed(372 - i * 4, -190, -1 - i * 0.7, -2 - i % 3, (t - 1.6) * 48, 3); blob(c, q[0], q[1], 3 + i % 3, 2.6 + i % 2, '#b8946e', 1.2); }
      } },
  ],

  turn: [
    { s: 4.4, arena: 'market', cam: [[0, 500, 2.1, 436], [4.4, 480, 1.95, 432]], amb: [['crowd', 0.2]], snd: [[0.9, 'boot'], [1.5, 'boot'], [2.1, 'boot'], [2.7, 'boot'], [3.3, 'boot']], shake: [[0.9, 2], [1.5, 3], [2.1, 4], [2.7, 5], [3.3, 6]],
      draw(c, t, F) {
        const x = mix(190, 400, part01(t, 1.9, 3.5)), s = ease01(part01(t, 0.6, 2.8));
        /* his shadow gets here first */
        c.save(); c.globalAlpha = 0.42; c.fillStyle = '#2a0f14'; c.translate(mix(150, 500, s), 0); c.scale(1.28, 1.28); c.beginPath(); c.ellipse(6, -132, 22, 8, 0.05, 0, TAU); c.ellipse(6, -118, 13, 14, 0, 0, TAU); c.moveTo(-22, -100); c.lineTo(26, -100); c.lineTo(22, -54); c.lineTo(32, -26); c.lineTo(16, -26); c.lineTo(16, 0); c.lineTo(6, 0); c.lineTo(4, -26); c.lineTo(-4, -26); c.lineTo(-8, 0); c.lineTo(-18, 0); c.lineTo(-14, -26); c.lineTo(-28, -26); c.lineTo(-18, -54); c.fill(); c.restore();
        hglBlock(c, 552, 44, 21);
        const u = Math.sin(t * 5) * (t < 2 ? 1 : 0), j = F.hero(c, 'huangzhong', { x: 545, f: -1, bare: 1, pose: [[0, [24 + u * 3, 12 - u * 4, 20, 20, 0.2, 27, 26, 0, 16, 0, 0.36, 0, 0]], [2.1, [24, 16, 20, 20, 0.12, 27, 26, 0, 16, 0, 0.1, 0, 0], 0.4], [2.7, [22, 22, 18, 24, -0.06, 27, 26, 0, 16, 0, -0.42, 0, 0], 0.7]] });
        hglSling(c, j);
        if (s > 0) { const g = c.createLinearGradient(300, 0, 620, 0); c.globalAlpha = s * 0.3; g.addColorStop(0, '#2a0f14'); g.addColorStop(1, 'rgba(42,15,20,0)'); c.fillStyle = g; c.fillRect(0, -300, 620, 420); c.globalAlpha = 1; }
        F.shadow(c, x, 34); const h = F.hero(c, 'guanyu', { x, k: HGL, bare: 1, walk: t < 3.5 && t > 1.9 ? x / HGL : null, arms: 3, pose: 'still' }); hglBelt(c, h, t);
      } },
    { s: 5, arena: 'market', cam: [[0, 470, 2.4, 446], [5, 480, 2.75, 462]], amb: [['crowd', 0.2]], snd: [[0.7, 'cloth'], [3.7, 'cloth']],
      say: [[1.3, 3.8, 'Highlander', 'Read that. If ye\'ve nothin\' on.']],
      draw(c, t, F) {
        const k = ease01(part01(t, 0.6, 1.2)), got = t > 3.7, back = ease01(part01(t, 3.8, 4.4)), turn = ease01(part01(t, 0, 0.4));
        hglBlock(c, 552, 44, 21); F.shadow(c, 440, 34);
        const away = [12, 33, -10, 34, -0.04, 0, 9, 0, -9, 0, -0.2, 0, 0], give = hglTo([0, 0, 10, 36, -0.04, 0, 9, 0, -9, 0, -0.28 + Math.sin(t * 1.6) * 0.1, 0, 0], 440, 474, -72, { f: -1 }), itch = [8, -14 + Math.sin(t * 16) * 2, -8, 36, -0.04, 0, 9, 0, -9, 0, -0.1, 0, 0];
        const j = F.hero(c, 'guanyu', { x: 440, k: HGL, f: -1, bare: 1, pose: hglMap(hglMap(away, give, k), itch, back), mouth: F.talk(t, 1.4, 3.1) });
        const h = j('mh'), take = ease01(part01(t, 2.9, 3.6)), D = [0, 0, 18, 26, 0.12, 27, 26, 0, 16, 0, -0.3, 0, 0], rest = [22, 24, 18, 26, 0.04, 27, 26, 0, 16, 0, -0.36, 0, 0], hold = [26, 10, 20, 18, 0.14, 27, 26, 0, 16, 0, 0.2, 0, 0];
        const d = F.hero(c, 'huangzhong', { x: 545, f: -1, bare: 1, pose: hglMap(hglMap(rest, hglTo(D, 545, 509, -71, { k: 0.84, f: -1 }), take), hold, ease01(part01(t, 3.8, 4.5))) }), m = d('mh');
        const q = j('hip'); if (got) hglRoll(c, m[0] - 8, m[1], 0, t); else hglRoll(c, mix(q[0] + 3, h[0] + 14, k), mix(q[1] - 6, h[1], k), mix(0.95, 0, k), t);
      } },
    { s: 5.2, arena: 'market', cam: [[0, 500, 2.5, 448], [2.4, 498, 2.7, 456], [5.2, 498, 2.8, 460]], snd: [[0.5, 'cloth'], [2.5, filmTune([[0, 196], [0.5, 146.8]], 0.1)]],
      say: [[3, 4.9, 'David', 'This is your mark.']],
      draw(c, t, F) {
        F.shadow(c, 428, 34); F.hero(c, 'guanyu', { x: 428, k: HGL, f: -1, bare: 1, pose: [[0, 'hang'], [2.9, 'sad', 0.8]] });
        hglBlock(c, 552, 44, 21);
        const P = [496, -66], f = F.key([[0, 0], [0.5, 0], [0.9, 1], [1, 1.01], [1.4, 2], [1.5, 2.01], [2, 3], [2.5, 4], [9, 4]], t), q = f >= 3 ? [mix(12, 0, f - 3), mix(-5, 12, f - 3)] : [mix(-12, 12, f % 1), -15 + Math.floor(f) * 5];
        const D = hglTo([0, 0, 0, 0, 0.12, 27, 26, 0, 16, 0, t > 2.9 ? mix(0.22, -0.34, ease01(part01(t, 2.9, 3.6))) : 0.22, 0, 0], 545, P[0] + q[0] + 3, P[1] + q[1] + 3, { k: 0.84, f: -1 });
        hglPaper(c, ...P, -0.04, 1, 1.05); F.strip(c, P[0] + 14, P[1] + 20, 1.7, 22, t, 6);
        F.hero(c, 'huangzhong', { x: 545, f: -1, bare: 1, dead: 1, pose: hglTo(D, 545, P[0] + 17, P[1] + 14, { k: 0.84, f: -1, off: 1 }), mouth: F.talk(t, 3, 4) });
      } },
    { s: 4.8, arena: 'market', cam: [[0, 470, 2.1, 436], [4.8, 466, 2.5, 452]], snd: [[0.95, 'thunk'], [1, 'boom']], shake: [[0.95, 14]],
      say: [[2.4, 4.2, 'Highlander', 'Aye. I ken.']],
      draw(c, t, F) {
        const k = ease01(part01(t, 0.5, 0.95)) ** 2, n = (t - 0.95) * 48, hop = t > 0.95 ? Math.max(0, 22 * Math.sin(Math.min(Math.PI, n * 0.16))) : 0;
        hglBlock(c, 404, 50, 27); hglBlock(c, 552, 44, 21); F.shadow(c, 510, 24);
        F.hero(c, 'guanyu', { x: 412, k: HGL, bare: 1, pose: t < 0.95 ? hglMap(FILM_POSE.hang, HGL_SIT, k) : [[0, HGL_SIT], [1.3, FILM_POSE.sitsad, 0.7]], mouth: F.talk(t, 2.5, 3.3) * 0.6 });
        const j = F.hero(c, 'huangzhong', { x: 510, y: -hop, f: -1, bare: 1, pose: t > 0.95 && t < 1.5 ? 'gasp' : [[0, 'still'], [1.5, [14, 26, 4, 36, 0.04, 0, 7, 0, -7, 0, 0, 0, 0], 0.4]] }), h = j('mh');
        hglPaper(c, h[0] - 4, h[1] + 12, 0.1, 1, 0.8);
        hglDust(c, 372, -6, part01(t, 0.95, 1.9), 26); hglDust(c, 440, -6, part01(t, 0.95, 1.8), 22);
      } },
    { s: 6.2, cam: [[0, 410, 1.66, 298], [1.5, 430, 1.6, 292], [2.4, 560, 1.36, 272], [6.2, 560, 1.36, 272]], amb: [['crowd', 0.2]], snd: [[0.3, 'step'], [0.7, 'step'], [1.1, 'step'], [2.1, 'wash'], [2.9, 'wash'], [3.9, 'wash'], [5.1, 'horn']],
      draw(c, t, F) {
        /* the sand, seen from a little higher up */
        F.sky(c, '#8c3a44', '#f0a866', -300, -90); c.fillStyle = '#c98560'; c.fillRect(-900, -96, 3000, 76); for (let i = -6; i < 20; i++) strokeLine(c, i * 96, -96, i * 96, -20, 'rgba(96,44,32,0.4)', 2); strokeLine(c, -900, -96, 2100, -96, '#f0b98a', 6);
        c.fillStyle = '#e2ad78'; c.fillRect(-900, -20, 3000, 700); strokeLine(c, -900, -20, 2100, -20, '#8a4a36', 3); for (let i = 0; i < 60; i++) blob(c, -100 + i * 137 % 1300, 4 + i * 53 % 170, 12, 2, 'rgba(160,96,60,0.25)', 0);
        const cut = (n, x, y, w, h, wide) => { hglInk(c, HGL_ABC.A, x, y + wide * 0.22, w, h, n, '#f7d3a0', wide); return hglInk(c, HGL_ABC.A, x, y, w, h, n, '#8a4e30', wide * 0.8); };
        const small = part01(t, 0.3, 1.4), tip = cut(small, 400, 24, 30, 34, 5.4), big = part01(t, 2.1, 4.5), T = cut(big, 590, 10, 180, 118, 15);
        F.shadow(c, 340, 24);
        const D = t < 1.6 ? hglTo([0, 0, -6, 36, 0.2, 2, 10, 0, -9, 0, 0.3, 0, 0], 340, 372, -44, { k: 0.84 }) : null;
        const far = t > 1.6 ? 1 : 0, j = F.hero(c, 'huangzhong', { x: 340, bare: 1, pose: D || [[0, hglTo(FILM_POSE.still, 340, 366, -44, { k: 0.84 })], [4.7, hglTo([0, 0, -18, -38, -0.06, 0, 8, 0, -8, 0, -0.2, 0, 0], 340, 366, -44, { k: 0.84 }), 0.4]], mouth: t > 4.6 ? 0.6 : 0 }), h = far ? [366, -40] : j('mh'), e = far ? [370, 4] : tip;
        /* his crook, the hook at the top */
        const a = Math.atan2(h[1] - e[1], h[0] - e[0]); if (!far) at(c, e[0], e[1], a, () => { for (const [col, w] of [[INK, 5.4], ['#b07a44', 3.2]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.lineTo(104, 0); c.quadraticCurveTo(122, 2, 120, 14); c.quadraticCurveTo(112, 22, 106, 12); c.stroke(); } });
        else at(c, 366, 4, -Math.PI / 2, () => { for (const [col, w] of [[INK, 5.4], ['#b07a44', 3.2]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.lineTo(104, 0); c.quadraticCurveTo(122, 2, 120, 14); c.quadraticCurveTo(112, 22, 106, 12); c.stroke(); } });
        /* he walks with the point of the sword in the sand */
        const end = ease01(part01(t, 4.6, 5)), go = ease01(part01(t, 1.3, 2.05)), X = mix(490, T[0] - 104, go), Y = mix(14, T[1], go), work = t > 1.3 && big < 1, S = [26, 23, 16, 14, 0.14, 2, 12, 0, -12, 0, 0.24, 0.84, 0];
        blob(c, X, Y + 3, 36, 7, 'rgba(31,26,23,0.24)', 0);
        const w = F.hero(c, 'guanyu', { x: X, y: Y, k: HGL, walk: work ? (X + Y) : null, arms: 0, pose: t < 2.1 ? hglMap([...HGL_SHOULDER.slice(0, 10), 0.3, -2.35, 0], S, ease01(part01(t, 1.5, 2.05))) : hglMap(S, [...HGL_UP.slice(0, 10), -0.14, -1.45, 0], end) }); hglBelt(c, w, t);
        if (big > 0 && big < 1) for (let i = 0; i < 5; i++) { const u = (t * 2.6 + i / 5) % 1; blob(c, T[0] + (i - 2) * 6 * u, T[1] - u * 16, 5 * (1 - u) + 2, 4 * (1 - u) + 1, `rgba(247,211,160,${0.9 * (1 - u)})`, 0); }
      } },
  ],

  end: [
    { s: 5.4, cam: [[0, 490, 1.2, 420], [1.8, 530, 1.3, 430], [5.4, 530, 1.36, 434]], amb: [['fire', 0.3]], snd: [[0.2, 'cloth'], [0.7, 'cloth'], [1.2, 'cloth'], [2, filmTune([[0, 130.8], [0.4, 196]], 0.1)], [3.2, 'thunk'], [3.22, 'boom']], shake: [[3.2, 10]],
      say: [[3.5, 5.2, 'Clerk', 'Not that page.']],
      draw(c, t, F) {
        hglDeskTop(c); const u = i => mix(-1, 1, ease01(part01(t, 0.2 + i * 0.5, 0.75 + i * 0.5))), shut = mix(-1, 1, ease01(part01(t, 3.02, 3.2))), done = t > 1.75;
        shape(c, [[shut > -1 ? 470 : 262, -280], [698, -280], [698, 6], [shut > -1 ? 470 : 262, 6]], '#5a2f1c', 3.4);
        if (!done) { hglLeaf(c, -1, '#f3e7c8'); hglLines(c, 296, 10); hglLeaf(c, 1, '#f3e7c8'); hglLines(c, 506, 9); }
        /* page one is a sheet of bronze with one line cut in it */
        if (t > 1.2) {
          if (t > 1.7) { const g = c.createLinearGradient(480, -270, 690, 0); g.addColorStop(0, '#e6b56a'); g.addColorStop(0.5, '#b97f38'); g.addColorStop(1, '#8a5722'); hglLeaf(c, 1, g); for (const x of [494, 672]) for (const y of [-256, -20]) blob(c, x, y, 5, 5, '#f3d08c', 1.8);
            c.font = `800 46px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [d, col] of [[2, '#f7dca2'], [0, '#4a2a0e']]) { c.fillStyle = col; c.fillText('BOUT I', 584 + d, -152 + d); }
            const s = part01(t, 1.8, 2.7); if (s > 0 && s < 1) { c.save(); c.beginPath(); c.rect(482, -268, 202, 260); c.clip(); shape(c, [[440 + s * 300, -280], [480 + s * 300, -280], [420 + s * 300, 10], [380 + s * 300, 10]], 'rgba(255,246,214,0.5)', 0); c.restore(); } }
          if (shut === -1) hglLeaf(c, -1, '#7a4226');
        }
        if (!done) for (let i = 2; i >= 0; i--) if (u(i) > -1 && u(i) < 1) { hglLeaf(c, u(i), '#fbf2d8'); }
        const pull = t > 3.25 && t < 5 ? Math.sin(t * 34) * 4 : 0, hx = t < 1.75 ? mix(330, 620, (u(t < 0.75 ? 0 : t < 1.25 ? 1 : 2) + 1) / 2) : mix(620, mix(540, 636, part01(t, 2.3, 3)), ease01(part01(t, 1.8, 2.3))), hy = t < 1.75 ? -30 - 50 * Math.sin(part01(t % 0.5, 0.2, 0.5) * Math.PI) : mix(-30, -128, ease01(part01(t, 1.8, 2.3)));
        hglHand(c, hx + pull, hy, 380 + pull, 330);
        if (shut > -1) { hglLeaf(c, shut, shut > 0 ? '#6b3620' : '#7a4226', 214); if (shut > 0.9) { c.strokeStyle = '#d9ae3c'; c.lineWidth = 4; c.strokeRect(500, -252, 174, 228); blob(c, 587, -138, 22, 22, '#d9ae3c', 2); } const q = 480 + shut * 130; hglHand(c, q, -190 - (1 - Math.abs(shut)) * 40, 1040, -240, '#85817a', 0); }
        if (t > 3.2) for (let i = 0; i < 6; i++) { const k = part01(t, 3.2, 3.6); if (k < 1) strokeLine(c, 600 + Math.cos(i + 0.4) * (60 + k * 60), 14 + Math.sin(i + 0.4) * 14 * (1 + k), 600 + Math.cos(i + 0.4) * (80 + k * 80), 14 + Math.sin(i + 0.4) * 22 * (1 + k), `rgba(255,240,200,${1 - k})`, 5); }
      } },
    { s: 4.4, cam: [[0, 490, 1.9, 440], [4.4, 470, 2.15, 450]], amb: [['fire', 0.3]], snd: [[0.9, 'pen'], [2.9, 'click']],
      draw(c, t, F) {
        F.desk(c, t); F.clerk(c, { x: 640, f: -1, pose: [22, 20, 18, 24, 0.14, 3, 8, 0, -4, 0, 0.2, 0, 0] });
        /* David has found a box to stand on */
        shape(c, [[346, 0], [348, -30], [402, -30], [404, 0]], '#8b5a30', 2); strokeLine(c, 348, -15, 403, -15, '#5f3d20', 2);
        const nod = t > 2.5 && t < 3.7 ? Math.max(0, Math.sin((t - 2.5) * 10.5)) * 0.34 : 0;
        F.hero(c, 'huangzhong', { x: 374, y: -30, bare: 1, pose: [10, 36, -6, 38, 0.1, 0, 7, 0, -7, 0, 0.05 + nod, 0, 0] });
        const look = t > 1.6 && t < 3.6, f = look ? -1 : 1, lean = 0.3, X = 462, P = hglTo(hglTo([0, 0, 0, 0, lean, 4, 14, 0, -16, 0, 0.3, 0, 0], X, 518 + (t < 1.5 ? part01(t, 0.9, 1.3) * 7 : 7), -70 - (t < 0.8 ? 10 * (1 - part01(t, 0.4, 0.8)) : 0) - (t < 1.5 ? 5 * part01(t, 0.9, 1.3) : 5)), X, 490, -62, { off: 1 });
        if (look) { const q = [8, 36, -30, 12, 0.02, 1, 10, 0, -12, 0, 0.12, 0, 0]; const j = F.hero(c, 'guanyu', { x: X, k: HGL, f, bare: 1, pose: q }), h = j('oh'); at(c, h[0], h[1], 0, () => hglQuill(c)); }
        else { const j = F.hero(c, 'guanyu', { x: X, k: HGL, f, bare: 1, pose: P }), h = j('mh'); at(c, h[0], h[1], 0, () => hglQuill(c)); hglTongue(c, j('hd')); }
        F.deskFront(c, t);
      } },
    { s: 5.4, cam: [[0, 470, 1.5, 480], [5.4, 490, 1.25, 420]], amb: [['fire', 0.3]], snd: [[0.9, 'pen'], [1.6, 'pen'], [2.3, 'pen'], [2.9, 'pen'], [3.5, 'pen'], [4.5, filmTune([[0, 261.6], [0.3, 329.6], [0.6, 392]], 0.1)]],
      draw(c, t, F) {
        hglDeskTop(c); shape(c, [[250, -330], [716, -330], [716, 60], [250, 60]], '#f6ebcd', 3); strokeLine(c, 716, -330, 716, 60, '#c9b98e', 8);
        /* the others in the book. Now and then somebody has signed with a cross */
        for (let i = 0; i < 3; i++) { strokeLine(c, 290, -300 + i * 28, 480 + i * 47 % 90, -300 + i * 28, 'rgba(90,76,56,0.5)', 3.4); hglInk(c, HGL_ABC.X, 630, -310 + i * 28, 16, 15, 1, 'rgba(90,76,56,0.6)', 3); }
        strokeLine(c, 280, -70, 690, -70, 'rgba(90,76,56,0.35)', 2);
        /* it was going to be an X. The first line of it becomes an A */
        let tip = [302 + 29, -158]; const name = [...'ANGUS'], W1 = 58, T0 = [0.9, 1.6, 2.25, 2.95, 3.55, 4.2];
        name.forEach((l, i) => { const k = i ? part01(t, T0[i], T0[i + 1] - 0.08) : 0.39 + 0.61 * part01(t, T0[0], T0[1] - 0.08); if (k > 0) tip = hglInk(c, HGL_ABC[l], 302 + i * 76, -158 + [0, 6, -3, 5, -2][i], W1, 82 - i * 3, k, '#1c3f8f', 9); });
        if (t > 4.3) { const u = ease01(part01(t, 4.2, 4.5)); blob(c, 690, -92, 7 * u, 6 * u, '#1c3f8f', 0); }
        const go = ease01(part01(t, 4.4, 5)), j = Math.sin(t * 30) * (t > 0.9 && t < 4.2 ? 1.2 : 0), hx = tip[0] + go * 60, hy = tip[1] + j + go * 110;
        at(c, hx, hy, 0, () => { strokeLine(c, 0, 0, 78, -104, INK, 8); strokeLine(c, 2, -2, 78, -104, '#fbf6e6', 4.6); shape(c, [[44, -52], [104, -150], [32, -86]], '#fbf6e6', 2.4); });
        hglHand(c, hx + 20, hy - 22, hx + 170, 300 + go * 110, 0, 0);
      } },
    { s: 3.8, cam: [[0, 400, 2.2, 412], [3.8, 380, 2.45, 424]], amb: [['wind', 0.3]], snd: [[0.6, 'cloth'], [1.2, 'cloth'], [1.8, 'cloth'], [2.2, filmTune([[0, 196], [0.45, 261.6], [0.9, 293.7]], 0.09)]],
      draw(c, t, F) {
        F.rail(c, t, 'guanyu'); const X = F.railX('guanyu'), on = t > 0.9, n = [0.9, 1.4, 1.8].filter(q => t > q).length, tug = t > 0.9 && t < 2.1 ? Math.abs(Math.sin((t - 0.9) * 7)) : 0;
        if (on) { F.tied(c, X, t); hglKnot(c, X, -68, n); }
        const A = hglTo(hglTo([0, 0, 0, 0, 0.16 - tug * 0.16, 2, 12, 0, -12, 0, 0.32, 0, 0], X - 52, X - 8 - tug * 12, -70), X - 52, X - 12 - tug * 10, -62, { off: 1 });
        const j = F.hero(c, 'guanyu', { x: X - 52, k: HGL, bare: 1, pose: hglMap(A, HGL_PROUD, ease01(part01(t, 2.2, 2.9))) });
        if (!on) { const h = j('mh'); F.strip(c, h[0], h[1], Math.PI / 2, 32, t, 8); }
      } },
    { s: 5.2, cam: [[0, 556, 2.1, 640], [1, 556, 2.1, 640], [3, 520, 1.9, 440], [5.2, 510, 1.95, 440]], amb: [['wind', 0.25]], snd: [[0.6, hglTap], [1, hglTap], [1.4, hglTap], [1.8, hglTap], [2.2, hglTap], [2.6, hglTap], [3, hglTap], [4.3, 'click']],
      draw(c, t, F) {
        hglGlen(c, t); const n = 8 + part01(t, 0, 3.05); hglStone(c, n);
        const give = ease01(part01(t, 3.4, 4.1)), got = t > 4.3, tap = t < 3.1 ? Math.max(0, Math.sin(t * 15.7 - 1.6)) : 0, X = 486, hit = [mix(532, 582, n - 8), -54];
        F.shadow(c, 398, 34);
        const H = F.hero(c, 'guanyu', { x: 398, k: HGL, bare: 1, pose: hglMap(hglMap([10, 37, -6, 38, 0.06, 0, 9, 0, -9, 0, 0.14, 0, 0], hglTo([0, 0, -8, 38, 0.1, 1, 9, 0, -9, 0, 0.3, 0, 0], 398, 438, -68), ease01(part01(t, 3.7, 4.2))), [26, 14, 14, 24, 0.06, 0, 9, 0, -9, 0, 0.4, 0, 0], ease01(part01(t, 4.5, 5.1))) });
        F.shadow(c, X); const work = t < 3.3, k = 0.94, M = work ? hglTo(hglTo([0, 0, 0, 0, 0.3, 8, 10, 0, -8, 0, 0.1, 0, 0], X, hit[0] - 22 - tap * 14, hit[1] - 4 - tap * 8, { k }), X, hit[0] - 14, hit[1], { k, off: 1 }) : null;
        const j = F.man(c, { ...HGL_MORAG, x: X, f: work ? 1 : -1, pose: M || hglMap([16, 30, -8, 34, 0.14, 4, 8, 0, -8, 0, 0, 0, 0], hglTo([0, 0, -8, 34, 0.2, 4, 8, 0, -8, 0, -0.3, 0, 0], X, 448, -70, { k, f: -1 }), got ? 1 - ease01(part01(t, 4.4, 4.9)) : give) });
        const h = j('mh'), o = j('oh');
        if (work) { hglChisel(c, o[0], o[1], 0); hglMallet(c, h[0], h[1], -0.2 - tap * 0.5); } else { const q = got ? H('mh') : h; hglChisel(c, q[0], q[1], got ? -0.5 : Math.PI); if (got) hglMallet(c, ...H('oh'), 0.3); }
      } },
    { s: 7.6, cam: [[0, 640, 1.4, 456], [3.4, 600, 1.4, 456], [7.6, 570, 1.36, 452]], amb: [['wind', 0.25]], snd: [[0.2, 'step'], [0.8, 'step'], [1.4, 'step'], [4.1, hglPipeTune], [5.3, 'cloth']], fade: [0, 1.2],
      say: [[3.2, 5.2, 'Highlander', 'Ye\'ll need a bigger paper.']],
      draw(c, t, F) {
        hglGlen(c, t); hglStone(c, 10);
        HGL_KIN.forEach((o, i) => { const x = [330, 376, 290][i]; F.shadow(c, x); F.man(c, { ...o, x, pose: t > 5.5 ? [[0, 'still'], [5.5 + i * 0.1, 'cheer', 0.3]] : 'still', mouth: t > 5.6 ? 0.6 : 0 }); });
        F.man(c, { x: 408, k: 0.62, cloth: '#c99a3c', hair: '#b5602c', bun: 1, pose: [[0, 'still'], [5.4, 'cheer', 0.3]] }); F.man(c, { ...HGL_MORAG, x: 426, y: 4, pose: [22, 12, 2, 34, 0.2, 4, 8, 0, -8, 0, -0.1, 0, 0], hold: hglStick });
        F.shadow(c, 470, 34); F.hero(c, 'guanyu', { x: 468, y: 6, k: HGL, bare: 1, pose: [[0, HGL_PROUD], [3, [17, 34, -15, 32, 0.08, 0, 12, 0, -12, 0, 0.06, 0, 0], 0.4], [5, HGL_PROUD, 0.4]], mouth: F.talk(t, 3.3, 4.6) });
        const x = mix(890, 740, part01(t, 0, 2)), eat = ease01(part01(t, 4.8, 5.2)), gone = t > 5.3, read = [26, 8, 22, 14, 0.08, 1, 9, 0, -9, 0, 0.3, 0, 0], up = [24, 18, 20, 22, -0.1, 0, 9, 0, -9, 0, -0.34, 0, 0];
        F.shadow(c, x); const j = hglLaird(c, { x, walk: t < 2 ? x : null, arms: 0, pose: t < 2 ? read : [[0, read], [2.3, up, 0.4], [3.2, read, 0.4], [3.9, up, 0.4], [5.4, [17, 26, -17, 25, -0.16, 0, 12, 0, -12, 0, 0.3, 0, 0], 0.25]] }), h = j('mh');
        /* the sheep has read enough */
        const sx = mix(660, 671, ease01(part01(t, 4.3, 4.9))); if (!gone) hglPaper(c, h[0] - 7, h[1] + 3, 0.06, 1, 0.95);
        hglSheep(c, sx, 11, 1.1, 1, t + (gone ? Math.sin(t * 14) * 0.6 : 0), gone ? 0 : -0.75 * eat); const got = ease01(part01(t, 5.3, 5.6)); if (gone) at(c, mix(h[0] - 15, sx + 37, got), mix(h[1] - 5, -14, got), (0.3 + Math.sin(t * 14) * 0.2) * got, () => hglPaper(c, 8, 8, 0.2, 1, 0.75 * (1 - part01(t, 5.5, 7) * 0.6)));
      } },
  ],
};

const hglSling = (c, j) => { const a = j('mh'), b = j('oh'); c.strokeStyle = '#8a5a30'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(a[0] - 10, a[1] + 26, a[0] - 4, a[1] + 30); c.quadraticCurveTo(b[0], b[1] + 30, b[0], b[1]); c.stroke(); blob(c, a[0] - 4, a[1] + 29, 7, 4, '#b5733c', 1.6); };
const hglTongue = (c, h) => blob(c, h[0] + 14, h[1] + 8, 3.4, 2.4, '#e0707a', 1.1, 0.4);
/* a knot meant for ships */
function hglKnot(c, x, y, n) { for (let i = 0; i < n; i++) for (const d of [-1, 1]) at(c, x + d * (4 + i * 3), y - i * 2, d * (0.5 + i * 0.5), () => { c.beginPath(); c.ellipse(d * 7, 0, 9, 5, 0, 0, TAU); c.strokeStyle = INK; c.lineWidth = 6.4; c.stroke(); c.strokeStyle = '#f4ecd8'; c.lineWidth = 4; c.stroke(); c.strokeStyle = '#b3261e'; c.lineWidth = 1.3; c.stroke(); }); blob(c, x, y, 7 + n, 6 + n, '#f4ecd8', 1.6); strokeLine(c, x - 1, y - 5 - n, x + 1, y + 5 + n, '#b3261e', 3); }
const hglChisel = (c, x, y, a) => at(c, x, y, a, () => { strokeLine(c, -9, 0, 15, 0, INK, 5.6); strokeLine(c, -9, 0, 15, 0, '#c3c9d0', 3); });
const hglMallet = (c, x, y, a) => at(c, x, y, a, () => { strokeLine(c, 0, 8, 0, -12, INK, 4.6); strokeLine(c, 0, 8, 0, -12, '#b07a44', 2.6); c.beginPath(); c.roundRect(-9, -22, 18, 12, 3); c.fillStyle = '#8a5a30'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); });
