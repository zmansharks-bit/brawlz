/* The Calavera: The Long Table. He sets a place for all his dead. He is the last of the family, so nobody sets one for him */
const CV_TUNE = [[0, 196], [0.35, 246.9], [0.7, 293.7], [1.05, 392], [1.6, 329.6], [1.95, 293.7], [2.3, 246.9], [2.8, 261.6], [3.15, 329.6], [3.5, 392], [4.1, 440], [4.6, 392]];
const CV_SOFT = filmTune([[0, 1046.5], [0.16, 1318.5]], 0.045);

/* the long table, its top at -47, and the runner over it: off-white, one red stripe, torn at the right end. cloth: how much of it is laid out */
function cvTable(c, x0, x1, t = 0, cloth = 1) {
  for (let x = x0 + 12; x < x1 - 10; x += Math.max(120, (x1 - x0 - 30) / Math.max(1, Math.round((x1 - x0) / 180)))) shape(c, [[x - 5, -42], [x + 5, -42], [x + 4, 0], [x - 4, 0]], '#7a4d2a', 1.8);
  shape(c, [[x1 - 17, -42], [x1 - 7, -42], [x1 - 8, 0], [x1 - 16, 0]], '#7a4d2a', 1.8);
  shape(c, [[x0, -47], [x1, -47], [x1, -38], [x0, -38]], '#a0622c', 2);
  if (cloth <= 0) return;
  const X = mix(x0, x1 + 3, cloth), w = Math.sin(t * 2) * 0.8;
  const edge = [[X, -48], [X + 5, -43], [X - 1, -39], [X + 6, -34], [X, -30], [X + 4 + w, -24]];
  shape(c, [[x0 - 3, -48], ...edge, [x0 - 3, -24 + w]], '#f4ecd8', 2); shape(c, [[x0 - 2, -38], [X, -38], [X + 4, -35], [X + 3, -32.6], [x0 - 2, -32.6]], '#b3261e', 0);
}
/* a plate seen from the side, upside down or with something good on it */
function cvPlate(c, x, y, down) {
  if (down) { shape(c, [[x - 17, y], [x - 11, y - 7], [x + 11, y - 7], [x + 17, y]], '#f7f3e6', 1.9); shape(c, [[x - 7, y - 7], [x - 6, y - 10], [x + 6, y - 10], [x + 7, y - 7]], '#e3dcc8', 1.5); strokeLine(c, x - 14, y - 2.4, x + 14, y - 2.4, '#2f6fa8', 2); return; }
  shape(c, [[x - 18, y - 7], [x + 18, y - 7], [x + 8, y], [x - 8, y]], '#f7f3e6', 1.9); strokeLine(c, x - 15, y - 5, x + 15, y - 5, '#2f6fa8', 2);
}
function cvFood(c, x, y, i = 0) { blob(c, x - 5, y - 10, 6.4, 4.6, ['#c98a3e', '#b9502f', '#d9a03a'][i % 3], 1.4); blob(c, x + 6, y - 10, 5, 4, ['#6f9a3c', '#d9a03a', '#b9502f'][i % 3], 1.3); }
function cvCard(c, x, y) { shape(c, [[x - 9, y], [x - 7, y - 13], [x + 7, y - 13], [x + 9, y]], '#fff6dc', 1.5); strokeLine(c, x - 4.6, y - 8.6, x + 4.6, y - 8.6, '#8a3a2c', 1.5); strokeLine(c, x - 5, y - 4.6, x + 2, y - 4.6, '#8a3a2c', 1.3); }
/* the napkin, folded like a small red cape on its rod */
function cvNapkin(c, x, y, k = 1) { c.save(); c.translate(x, y); c.scale(k, k); shape(c, [[-9, -17], [11, -15], [15, 0], [8, -2], [2, 0], [-4, -2], [-12, 0]], '#c8202a', 1.6); for (const d of [-4, 3]) strokeLine(c, d, -14, d * 1.5, -3, '#8e1219', 1.5); strokeLine(c, -13, -18, 14, -15, INK, 3.4); strokeLine(c, -13, -18, 14, -15, '#c8985a', 1.8); c.restore(); }
/* one of the family: 1 uncle, 2 the one with the guitar, 3 aunt, 7 Grandmother. a: how much of them is there. Seated, unless P says otherwise */
function cvKin(c, i, x, f, t, a = 1, P = {}) {
  if (a <= 0) return;
  const b = Math.sin(t * 2.6 + i * 1.7), s = i === 7 ? 12 : 25;
  c.save(); c.globalAlpha *= a; drawDead(c, DEAD_KIN[i], x, (1 - a) * 12, f, { m: [22, 15 + b], o: [15, 18 - b], lean: 0.08 + b * 0.02, cr: s + b * 0.6, ff: [20, 0], fb: [12, 0], ht: b * 0.05, ...P }); c.restore();
}
/* Grandmother on her feet, d: how far she has walked */
const cvWalk = d => { const l = sceneLegs(d * 1.3); return { m: [16, 18], o: [4, 26], lean: 0.16, cr: 3, ff: l[0], fb: l[1], ht: 0.05 }; };
/* marigold petals in the air */
function cvPetals(c, t, x0, x1, n) { for (let i = 0; i < n; i++) { const u = (t * 0.12 + i * 0.377) % 1; at(c, x0 + i * 97 % (x1 - x0) + Math.sin(t + i) * 14, -230 + u * 236, i + t, () => blob(c, 0, 0, 3.2, 1.8, i % 3 ? '#f39a1e' : '#ffd24a', 0.6)); } }

/* the table on its back, carried over the head: from x0 to x1, its board at y */
function cvLoad(c, F, x0, x1, y0, y1) {
  const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
  at(c, x0, y0, a, () => { for (const x of [10, L / 2, L - 14]) shape(c, [[x - 4, -8], [x + 5, -8], [x + 4, -46], [x - 3, -46]], '#7a4d2a', 1.8); shape(c, [[0, -9], [L, -9], [L, 0], [0, 0]], '#a0622c', 2);
    /* the rolled up runner */
    blob(c, L * 0.74, -18, 22, 9.4, '#f4ecd8', 1.8); strokeLine(c, L * 0.74 - 20, -18, L * 0.74 + 20, -18, '#b3261e', 4); F.sackOf(c, L * 0.27, -8, 0); });
}

/* ---- the big supper ---- */
/* darker than the arena is, so that the candles count. Before anybody is drawn */
function cvNight(c, F) { c.fillStyle = 'rgba(14,14,52,0.36)'; c.fillRect(-1500, -900, 4000, 1500); F.light(c, 250, -60, 280, 0.34); F.light(c, 620, -60, 280, 0.34); }
const CV_SEATS = [['drunkfei', 100], ['zhangfei', 168], ['enforcer', 236], ['guanyu', 304], ['zhaoyun', 508], ['liubei', 576], ['huangzhong', 644], ['matador', 712], ['caocao', 780]], CV_GRAN = 372, CV_HIS = 440, CV_LAST = 834;
/* who: other poses for one of them. host: draws him, behind the others. plate: his own is the right way up. last: the candle nobody has lit yet */
function cvSupper(c, t, F, o = {}) {
  blob(c, 450, 6, 420, 9, 'rgba(10,8,20,0.3)', 0);
  if (o.host) o.host();
  cvKin(c, 7, CV_GRAN, 1, t, 0.95, o.gran);
  CV_SEATS.forEach(([id, x], i) => { const w = (o.who || {})[id] || {}; F.hero(c, id, { x, bare: 1, pose: o.eat ? [[0, 'sit'], [0.3 + i * 0.37 % 1.4, 'eat', 0.35], [1.5 + i * 0.37 % 1.4, 'sit', 0.35], [3.2 + i * 0.29 % 1.2, 'eat', 0.35], [4.5 + i * 0.29 % 1.2, 'sit', 0.35]] : 'sit', ...w }); });
  cvTable(c, 56, 850, t, o.short ? 0.985 : 1);
  for (const [, x] of CV_SEATS) { cvPlate(c, x + 24, -48); cvFood(c, x + 24, -48, x); }
  cvPlate(c, CV_GRAN + 22, -48); cvFood(c, CV_GRAN + 22, -48, 1); cvPlate(c, CV_HIS + 24, -48, !o.plate);
  if (o.plate) cvNapkin(c, CV_HIS + 24, -54, 1.3);
  for (let i = 0; i < 11; i++) drawCandle(c, 90 + i * 68, -47, 1, F.now);
  c.save(); c.translate(CV_LAST, -47); c.scale(1.35, 1.35); drawCandle(c, 0, 0, o.last || 0, F.now); c.restore();
  /* and one on the sand for every other name */
  for (let i = 0; i < 46; i++) { c.save(); c.translate(14 + i * 21, 16 + i * 7 % 3 * 9); c.scale(0.62, 0.62); drawCandle(c, 0, 0, 1, F.now + i * 90); c.restore(); }
}
/* the Clerk and the book he reads from. shut: it is closed, under his arm. Returns his joints */
function cvReader(c, t, F, shut, o = {}) {
  return F.clerk(c, { x: 890, f: -1, hold: q => { if (shut) { shape(q, [[-9, -14], [8, -14], [8, 12], [-9, 12]], '#7a3a26', 2); strokeLine(q, 5, -12, 5, 10, '#f3e7c8', 3); } else { shape(q, [[-16, -10], [-1, -6], [14, -12], [18, 2], [1, 7], [-14, 4]], '#f3e7c8', 1.8); strokeLine(q, 0, -6, 1, 6, INK, 1.4); for (const d of [-4, 0]) { strokeLine(q, -11, d - 2, -4, d, '#7d705c', 1.2); strokeLine(q, 5, d - 1, 12, d - 4, '#7d705c', 1.2); } } }, pose: [20, 8 + Math.sin(t * 1.4), 22, 14, 0.06, 1, 6, 0, -6, 0, shut ? 0.1 : 0.34, 0, 0], ...o });
}

/* the family table at home */
const CV_HOME = [[1, 300], [3, 396], [2, 492], [7, 588]];
function cvHome(c, t, F, got, host, kin = {}) {
  blob(c, 480, 5, 250, 8, 'rgba(20,8,30,0.3)', 0);
  host();
  CV_HOME.forEach(([i, x], n) => cvKin(c, i, x, 1, t, ease01(clamp((got(n) - 0.75) / 0.6, 0, 1)), i === 2 ? { it: 'guitar', a: -0.5, m: [4 + Math.sin(t * (kin.hush ? 0 : 8)) * 3, 18], o: [32, 2], ...kin[2] } : kin[i]));
  cvTable(c, 258, 712, t);
  CV_HOME.forEach(([, x], n) => { if (got(n) > 0) { cvPlate(c, x + 24, -48); cvFood(c, x + 24, -48, n); } });
  for (const x of [276, 366, 462, 558, 654]) drawCandle(c, x, -47, 1, F.now); for (const [x, r] of [[286, 5], [378, 4], [450, 5], [545, 5], [666, 5]]) drawMarigold(c, x, -50, r);
  F.light(c, 480, -60, 280, 0.18);
}

const CV_SET = [0.5, 1.9, 3.3, 4.7]; /* when he puts down which plate */

FILMS.calavera = {
  open: [
    { s: 6.4, arena: 'marigold', cam: [[0, 350, 1.9, 428], [1, 360, 1.9, 428], [6.4, 550, 1.9, 428]], amb: [['fire', 0.5]], snd: [[0.1, filmTune(CV_TUNE, 0.09)], ...CV_SET.map(q => [q, 'clink'])],
      draw(c, t, F) {
        const n = CV_SET.filter(q => t > q).length, go = n ? ease01(part01(t, CV_SET[n - 1] + 0.25, CV_SET[n - 1] + 1.1)) : 0, x = 286 + 96 * Math.max(0, n - 1) + (n < 4 ? 96 : 62) * go;
        const k = Math.max(...CV_SET.map(q => ease01(part01(t, q - 0.3, q)) * (1 - ease01(part01(t, q, q + 0.25))))); let j;
        cvHome(c, t, F, i => t - CV_SET[i], () => { j = F.hero(c, 'calavera', { x, bare: 1, walk: go > 0 && go < 1 ? x : null, arms: 0, pose: FILM_POSE.tablet.map((v, i) => mix(v, FILM_POSE.serve[i], k)) }); }, { 1: { m: t < 3.2 ? [20, -16 + Math.sin(t * 7) * 5] : [22, 15] } });
        const h = j('mh'); if (n < 4) { const y = Math.min(-48, h[1] + 4); cvPlate(c, h[0] + 2, y); cvFood(c, h[0] + 2, y, n); }
        cvPetals(c, t, 200, 800, 14);
      } },
    { s: 4.6, arena: 'marigold', cam: [[0, 636, 2.6, 452], [4.6, 644, 2.9, 462]], amb: [['fire', 0.4]], snd: [[0.2, filmTune([[0, 392], [0.35, 329.6], [0.8, 293.7]], 0.08)], [3, 'clink']],
      draw(c, t, F) {
        const down = t > 3; let j;
        cvHome(c, t, F, () => 9, () => { j = F.hero(c, 'calavera', { x: 648, f: t > 0.5 && t < 1.5 ? -1 : 1, bare: 1, pose: [[0, 'tablet'], [0.5, [28, 8, 24, 12, 0.1, 1, 6, 0, -6, 0, 0, 0, 0], 0.4], [1.5, [30, 10, 26, 13, 0.06, 0, 6, 0, -6, 0, -0.14, 0, 0], 0.3], [2.1, [22, 10, 18, 14, 0.12, 1, 6, 0, -6, 0, 0.4, 0, 0], 0.4], [2.6, [34, 36, 28, 38, 0.18, 2, 6, 0, -6, 0, 0.4, 0, 0], 0.4], [3.4, [8, 37, -4, 38, 0.1, 1, 7, 0, -7, 0, 0.34, 0, 0], 0.6]] }); }, { hush: 1, 7: { ht: t > 2 ? -0.16 : 0.05, m: t > 3.4 ? [30, 8] : [22, 15] } });
        const h = j('mh'); if (down) cvPlate(c, 688, -48, 1); else cvPlate(c, h[0] + (t > 0.5 && t < 1.5 ? -3 : 3), Math.min(-48, h[1] + 4), t > 2.45);
      } },
    { s: 5.4, cam: [[0, 380, 1.65, 424], [5.4, 600, 1.65, 424]], amb: [['wind', 0.25]], snd: [[0.2, 'step'], [0.45, 'step'], [0.8, 'step'], [1.05, 'step'], [1.4, 'step'], [1.7, 'step'], [2, 'step'], [2.3, 'step'], [2.6, 'step'], [2.95, 'step'], [3.3, 'step'], [3.7, 'step'], [4.1, 'step'], [4.4, 'boot'], [4.7, 'step']], say: [[1.5, 3.9, 'Calavera', 'Mind the step, uncle.']], fade: [0.5, 0.4],
      draw(c, t, F) {
        F.sky(c, '#2a2358', '#c4748a', -330, -10); for (let i = 0; i < 34; i++) blob(c, 40 + i * 137 % 1000, -320 + i * 71 % 190, 1.4, 1.4, '#fff2d8', 0); blob(c, 720 + t * 10, -190, 24, 24, '#fff2d8', 0); F.light(c, 720 + t * 10, -190, 110, 0.35, '255,240,210');
        shape(c, [[-900, 0], [-900, -60], [40, -96], [180, -50], [330, -118], [470, -60], [640, -104], [820, -46], [1900, -90], [1900, 0]], '#6d4678', 0);
        for (const [x, k] of [[170, 1], [428, 0.7], [760, 1.1], [905, 0.8]]) for (let i = -3; i < 4; i++) strokeLine(c, x, 2, x + i * 11 * k, -(34 - Math.abs(i) * 5) * k, '#3f6a68', 8 * k);
        const S = 450, d = 62 * t, x = 400 + d, B = 216, u = x - B, lift = q => -15 * ease01(part01(q, S - 9, S + 9));
        /* the road, and one step up */
        shape(c, [[-900, 0], [S, 0], [S, -15], [1900, -15], [1900, 400], [-900, 400]], '#d9a884', 2.4); strokeLine(c, S, -15, S, 0, '#7d5566', 5); for (let i = 0; i < 26; i++) blob(c, 60 + i * 83 % 1000, 14 + i * 31 % 50, 12, 3.4, 'rgba(110,60,70,0.22)', 0);
        /* the uncle, or at least his footprints */
        for (let i = 0; i * 26 < u - 60; i++) { const q = 60 + i * 26, y = (q > S ? -11 : 4) + i % 2 * 5; c.globalAlpha = clamp((u - q) / 8, 0, 1); blob(c, q, y, 8, 3, '#ffb52e', 1); blob(c, q + 9.6, y, 2.4, 2.6, '#ffb52e', 1); c.globalAlpha = 1; }
        const b1 = -Math.abs(Math.sin(d * 0.11)) * 2.4, b2 = -Math.abs(Math.sin(d * 0.11 + 1.3)) * 4.4;
        F.hero(c, 'calavera', { x, y: lift(x), bare: 1, walk: d, arms: 0, mouth: F.talk(t, 1.5, 3), pose: [[0, [15, -36, -15, -36, 0.02, 2, 0, 0, 0, 0, 0, 0, 0]]] });
        cvLoad(c, F, u - 14, x + 34, -128 + lift(u) + b2, -128 + lift(x) + b1);
      } },
    { s: 5.6, cam: [[0, 520, 1.7, 426], [5.6, 560, 1.7, 426]], amb: [['crowd', 0.5]], snd: [[0.75, 'thunk'], [2.05, 'thunk'], [3.3, 'cloth']], shake: [[0.75, 5], [2.05, 7]], say: [[2.5, 4.4, 'Clerk', 'How many guests?']],
      draw(c, t, F) {
        F.tunnel(c, 820);
        /* forward, back, forward: the legs of the table do not fit under the gate. Then he bends his knees */
        const X = [[0, 470], [0.75, 506], [1.35, 478], [2.05, 506], [2.4, 498], [3.9, 498], [5.6, 566]], x = F.key(X, t), low = 30 * ease01(part01(t, 3.3, 3.9)), bonk = Math.max(0, Math.exp((0.75 - t) * 9) * (t > 0.75), Math.exp((2.05 - t) * 9) * (t > 2.05)), mv = t < 2.4 || t > 3.9;
        F.clerk(c, { x: 668, f: -1, pose: [[0, 'tablet'], [2.3, [24, 8, 18, 18, 0.06, 1, 6, 0, -6, 0, 0, 0, 0], 0.4], [4, 'tablet', 0.4]] });
        F.hero(c, 'calavera', { x, bare: 1, walk: mv ? x * 1.1 : null, arms: 0, pose: [15, -35, -15, -35, 0.02 - bonk * 0.12, 2 + low * 0.9, 9, 0, -9, 0, t > 2.5 && t < 3.3 ? 0.14 : 0, 0, 0] });
        const y = -128 + low; cvLoad(c, F, x - 230, x + 34, y + bonk * 7, y + bonk * 4);
        /* the gate, in front */
        shape(c, [[540, -900], [606, -900], [606, -152], [540, -152]], '#806048', 2.6); for (let i = 0; i < 6; i++) strokeLine(c, 540, -186 - i * 34, 606, -186 - i * 34, '#4b382c', 2.4); shape(c, [[532, -166], [614, -166], [614, -150], [532, -150]], '#a3805f', 2.4);
        if (bonk > 0.05) for (let i = 0; i < 7; i++) blob(c, 538 - i * 5, -150 + (1 - bonk) * (30 + i * 9), 2.6, 2.6, '#c9a883', 0.8);
        F.tunnelShade(c, 820);
      } },
    { s: 5.6, arena: 'dusk', cam: [[0, 410, 2.3, 436], [2.2, 600, 2.5, 440], [2.8, 600, 2.5, 440], [5.6, 500, 1.35, 424]], amb: [['crowd', 0.8]], snd: [[0.3, 'cloth'], [1.3, 'cloth'], [3.9, 'horn']], say: [[2.8, 4.7, 'Calavera', 'All of them.']],
      draw(c, t, F) {
        const k = part01(t, 0.1, 2.2), X = mix(350, 653, k); blob(c, 500, 5, 170, 8, 'rgba(31,26,23,0.22)', 0);
        F.hero(c, 'calavera', { x: X - 44, bare: 1, walk: k > 0 && k < 1 ? X : null, arms: 0, mouth: F.talk(t, 2.8, 3.8), pose: [[0, [32, 36, 26, 38, 0.2, 3, 9, 0, -9, 0, 0.3, 0, 0]], [2.3, 'still', 0.4], [2.8, [38, 6, -36, 8, -0.1, 0, 10, 0, -10, 0, -0.14, 0, 0], 0.5]] });
        cvTable(c, 350, 650, t, k); if (k < 1) { const q = 10 - k * 4; blob(c, X, -46 - q, q, q, '#f4ecd8', 1.8); blob(c, X, -46 - q, q * 0.4, q * 0.4, '#b3261e', 0); }
      } },
  ],

  turn: [
    { s: 5.6, arena: 'market', cam: [[0, 490, 2, 428], [5.6, 480, 2.15, 432]], amb: [['fire', 0.4]], snd: [[0.8, 'cloth'], [1.9, CV_SOFT], [3.9, CV_SOFT]], say: [[0.9, 2.8, 'Matador', 'Señora.']],
      draw(c, t, F) {
        const u = part01(t, 1.8, 3.1), x = mix(588, 446, u), at1 = u >= 1;
        /* she stands on his other side, and hurries round to where the bow is */
        F.shadow(c, 520); F.shadow(c, 366);
        cvKin(c, 7, x, t < 1.8 || u < 1 ? -1 : -1, t, 0.95, u > 0 && !at1 ? cvWalk(588 - x) : at1 ? { cr: 2 + 12 * Math.sin(Math.PI * part01(t, 3.8, 4.8)), m: [18, 26], o: [-16, 26], ff: [9, 0], fb: [-9, 0], lean: 0.06 + 0.2 * Math.sin(Math.PI * part01(t, 3.8, 4.8)), ht: 0.05 } : { cr: 1, m: [8, 34], o: [4, 34], ff: [7, 0], fb: [-7, 0], lean: 0.02, ht: t > 1 ? 0.1 : 0 });
        F.hero(c, 'calavera', { x: 520, f: t > 1.2 && t < 2.1 ? 1 : -1, bare: 1, pose: [[0, 'still'], [1.2, [12, 34, -8, 36, 0.04, 0, 8, 0, -8, 0, 0.14, 0, 0], 0.3], [2.4, [9, 37, -6, 38, 0.06, 0, 7, 0, -7, 0, 0.24, 0, 0], 0.4]] });
        F.hero(c, 'matador', { x: 366, bare: 1, mouth: F.talk(t, 0.9, 1.7), pose: [[0, 'still'], [0.5, [17, 28, -28, 18, 0.95, 5, 10, 0, -18, 0, 0.3, 0, 0], 0.6], [3.2, [12, 34, -8, 36, 0, 0, 9, 0, -9, 0, 0, 0, 0], 0.6]] });
      } },
    { s: 5, arena: 'market', cam: [[0, 350, 2.2, 440], [0.4, 350, 2.2, 440], [5, 580, 2.2, 440]], amb: [['fire', 0.4]], snd: [[0.6, 'step'], [1.2, 'step'], [1.8, 'step'], [2.4, 'step'], [3, 'step'], [3.6, 'step'], [4.2, 'step']],
      draw(c, t, F) { const d = 254 * part01(t, 0.2, 4.8), u = Math.sin(d * 0.0785); cvCards(c, t, F, 0, () => F.hero(c, 'matador', { x: 322 + d, bare: 1, walk: d > 0 && d < 254 ? d : null, arms: 0, mouth: Math.max(0, u) * 0.45, pose: [30, 14 + u * 7, -14, 30, 0.14, 0, 9, 0, -9, 0, 0.34, 0, 0] })); } },
    { s: 4.8, arena: 'market', cam: [[0, 600, 2.5, 450], [2, 622, 2.7, 456], [4.8, 632, 2.8, 460]], amb: [['fire', 0.4]], snd: [[1.6, filmTune([[0, 220], [0.5, 207.7]], 0.09)]], say: [[1.8, 4.2, 'Matador', 'And who sets yours?']],
      draw(c, t, F) { cvCards(c, t, F, t > 2 && t < 3.4, () => { F.hero(c, 'calavera', { x: 706, f: -1, bare: 1, pose: [[0, 'still'], [2.6, [10, 36, -10, 34, -0.1, 0, 7, 0, -9, 0, 0.1, 0, 0], 0.5]] }); F.hero(c, 'matador', { x: 576, bare: 1, mouth: F.talk(t, 1.8, 3), pose: [[0, [30, 16, -14, 30, 0.14, 0, 9, 0, -9, 0, 0.34, 0, 0]], [0.4, [40, 28, -10, 34, 0.22, 1, 9, 0, -9, 0, 0.4, 0, 0], 0.4], [1.5, [22, 28, -10, 34, 0.04, 0, 9, 0, -9, 0, -0.04, 0, 0], 0.5]] }); }); } },
    { s: 5.6, arena: 'market', cam: [[0, 662, 2.6, 452], [3.2, 666, 2.8, 460], [5.6, 640, 2.2, 440]], amb: [['fire', 0.5]], snd: [[1.4, 'click'], [3.7, 'horn']], say: [[2.4, 4.6, 'Calavera', 'There is a fight on.']],
      draw(c, t, F) {
        let j; cvCards(c, t, F, 0, () => {
          cvKin(c, 7, 754, -1, t, 0.95, { cr: 1, m: [8, 34], o: [4, 34], ff: [7, 0], fb: [-7, 0], lean: 0.04, ht: t > 2.6 ? 0.2 : 0 });
          j = F.hero(c, 'calavera', { x: 706, f: -1, bare: 1, mouth: t > 0.3 && t < 0.9 ? 0.7 : F.talk(t, 2.4, 3.6), pose: [[0, [10, 36, -10, 34, -0.1, 0, 7, 0, -9, 0, 0.06, 0, 0]], [0.9, [35, 8, -6, 36, 0.14, 1, 8, 0, -8, 0, 0.34, 0, 0], 0.4], [4.2, 'still', 0.5]] });
          F.hero(c, 'matador', { x: 576, bare: 1, pose: [[0, [22, 28, -10, 34, 0.04, 0, 9, 0, -9, 0, -0.04, 0, 0]], [4, [10, 36, -8, 37, 0.1, 0, 9, 0, -9, 0, 0.36, 0, 0], 0.5]] });
        });
        /* a taper, for a candle that is already lit */
        if (t > 1 && t < 4.3) { const h = j('mh'); strokeLine(c, h[0], h[1], h[0] - 13, h[1] + 9, INK, 3.6); strokeLine(c, h[0], h[1], h[0] - 13, h[1] + 9, '#fbf1d8', 2); blob(c, h[0] - 15, h[1] + 8, 3, 4, '#ffb01f', 1); }
      } },
  ],

  end: [
    { s: 5.4, arena: 'night', cam: [[0, 250, 1.9, 428], [5.4, 720, 1.9, 428]], amb: [['fire', 0.8], ['crowd', 0.25]], snd: [[0.1, filmTune(CV_TUNE, 0.07)]],
      draw(c, t, F) { cvNight(c, F); cvReader(c, t, F, 0); cvSupper(c, t, F, { host: () => F.hero(c, 'calavera', { x: CV_HIS, bare: 1, pose: [9, 36, 2, 37, 0.04, 0, 7, 0, -7, 0, 0.1, 0, 0] }) }); } },
    { s: 5.4, arena: 'night', cam: [[0, 820, 2.1, 432], [5.4, 826, 2.4, 442]], amb: [['fire', 0.3]], snd: [[0.6, 'thunk']], say: [[2.2, 4.9, 'Centurion', 'You missed one. Lucius.']],
      draw(c, t, F) {
        cvNight(c, F); cvReader(c, t, F, t > 0.6, { pose: [[0, [20, 8, 22, 14, 0.06, 1, 6, 0, -6, 0, 0.34, 0, 0]], [0.4, [14, 20, 18, 18, 0.06, 1, 6, 0, -6, 0, 0.1, 0, 0], 0.3], [3.3, [12, 22, 16, 20, -0.06, 0, 6, 0, -6, 0, -0.04, 0, 0], 0.15]] });
        cvSupper(c, t, F, { who: { caocao: { mouth: F.talk(t, 2.2, 4.2), pose: [[0, 'sit'], [1.2, [20, 34, -6, 37, 0.06, 0, 8, 0, -8, 0, 0, 0, 0], 0.8], [2.3, [26, 30, -5, 38, 0.06, 0, 8, 0, -8, 0, t > 3.2 ? 0.2 : 0, 0, 0], 0.5]] } } });
      } },
    { s: 4.6, arena: 'night', cam: [[0, 840, 2.7, 452], [4.6, 840, 3, 462]], amb: [['fire', 0.25]], snd: [[2.6, 'click'], [2.9, filmTune([[0, 196], [0.6, 293.7], [1.1, 392]], 0.08)]],
      draw(c, t, F) {
        cvNight(c, F); const sh = t > 0.9 && t < 2.6 ? Math.sin(t * 34) * 1.6 : 0, lit = ease01(part01(t, 2.6, 3)), j = F.clerk(c, { x: 890, f: -1, empty: 1, pose: [[0, [12, 22, 16, 20, -0.06, 0, 6, 0, -6, 0, -0.04, 0, 0]], [0.6, [33 + sh, 13 + sh * 0.7, 8, 34, 0.18, 1, 6, 0, -6, 0, 0.2, 0, 0], 0.7], [3.3, [12, 28, 8, 34, 0.1, 1, 6, 0, -6, 0, 0.4, 0, 0], 0.7]] });
        cvSupper(c, t, F, { last: lit, who: { caocao: { pose: [[0, [26, 30, -5, 38, 0.06, 0, 8, 0, -8, 0, 0.2, 0, 0]]] } } });
        const h = j('mh'); if (t > 0.5 && t < 3.4) { strokeLine(c, h[0], h[1], h[0] - 12, h[1] + 8, INK, 3.4); strokeLine(c, h[0], h[1], h[0] - 12, h[1] + 8, '#fbf1d8', 1.9); blob(c, h[0] - 14, h[1] + 6, 2.8, 4, '#ffb01f', 1); }
        if (lit) F.light(c, CV_LAST, -66, 90, 0.3 * lit);
      } },
    { s: 3.4, cam: [[0, 616, 2.3, 402], [3.4, 622, 2.5, 408]], amb: [['wind', 0.3]], snd: [[0.6, 'cloth'], [1.4, 'cloth']],
      draw(c, t, F) {
        F.rail(c, t, 'calavera'); const X = F.railX('calavera'), on = t > 1.4; if (on) F.tied(c, X, t);
        const j = F.hero(c, 'calavera', { x: X - 46, bare: 1, pose: [[0, [30, 12, 24, 18, 0.14, 1, 9, 0, -9, 0, 0.3, 0, 0]], [0.5, [41, 22, 35, 22, 0.2, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.5], [2, [10, 37, -3, 39, 0.04, 0, 9, 0, -9, 0, 0.2, 0, 0], 0.6]] }), s = j('sh');
        /* what is left of the runner, over his shoulder */
        F.strip(c, s[0] - 4, s[1] - 2, Math.PI / 2 + 0.2, 44, t * 0.5, 13); if (!on) { const h = j('mh'); F.strip(c, h[0], h[1], Math.PI / 2, 30, t, 8); }
      } },
    { s: 4.8, arena: 'night', cam: [[0, 452, 2.2, 440], [1.6, 452, 2.4, 446], [4.8, 460, 3.2, 466]], amb: [['fire', 0.5]], snd: [[0.3, 'step'], [0.8, 'step'], [1.7, CV_SOFT], [2.2, filmTune([[0, 196], [0.5, 246.9], [1, 293.7], [1.6, 392]], 0.07)]],
      draw(c, t, F) {
        cvNight(c, F); const x = mix(530, CV_HIS, part01(t, 0, 1.4)), w = t < 1.4;
        cvSupper(c, t, F, { plate: 1, last: 1, short: 1, gran: { ht: t > 1.6 ? -0.2 : 0.04 }, host: () => F.hero(c, 'calavera', { x, f: w ? -1 : 1, bare: 1, walk: w ? 530 - x : null, arms: 3, pose: [[0, 'still'], [1.4, [12, 32, -10, 32, -0.08, -1, 7, 0, -7, 0, 0.14, 0, 0], 0.3], [2.4, [12, 14, 6, 17, 0.06, 1, 7, 0, -7, 0, 0.42, 0, 0], 0.7]] }) });
      } },
    { s: 7.4, arena: 'night', cam: [[0, 690, 2.2, 440], [2.4, 680, 2.1, 438], [3.5, 480, 2, 434], [7.4, 480, 1.35, 416]], amb: [['fire', 0.7]], snd: [[1.6, filmTune(CV_TUNE, 0.09)], [4.6, 'laugh']], say: [[0.9, 3, 'Matador', 'Eat. It gets cold.']], fade: [0, 1.2],
      draw(c, t, F) {
        cvNight(c, F); cvReader(c, t, F, 1);
        /* he looks at the ceiling. There is no ceiling */
        cvSupper(c, t, F, { plate: 1, last: 1, short: 1, eat: 1, who: { matador: { mouth: F.talk(t, 0.9, 2), pose: [[0, [20, 28, 14, 31, -0.14, 25, 28, 0, 20, 0, -0.5, 0, 0]], [3, 'sit', 0.5], [4, 'eat', 0.5], [5, 'sit', 0.5]] } }, gran: t > 2.6 && t < 5 ? { m: [34, 14 + Math.abs(Math.sin(t * 7)) * -9], ht: -0.06 } : {}, host: () => F.hero(c, 'calavera', { x: CV_HIS, bare: 1, pose: [[0, [12, 14, 6, 17, 0.06, 1, 7, 0, -7, 0, 0.3, 0, 0]], [1, [12, 18, 4, 22, 0, 0, 7, 0, -7, 0, -0.04, 0, 0], 0.4], [3.8, 'sit', 0.8], [5.2, 'eat', 0.5], [6.2, 'sit', 0.4]] }) });
      } },
  ],
};

/* the table in the arena: plates with name cards, and at the end one without */
function cvCards(c, t, F, draught, people) {
  blob(c, 470, 5, 200, 8, 'rgba(31,26,23,0.22)', 0);
  people();
  cvTable(c, 290, 676, t);
  [326, 406, 486, 566].forEach((x, i) => { cvPlate(c, x, -48); cvFood(c, x, -48, i); cvCard(c, x + 27, -48); });
  cvPlate(c, 626, -48, 1);
  for (const x of [300, 369, 449, 529, 656]) at(c, x, -47, draught ? Math.sin(t * 19 + x) * 0.16 : 0, () => drawCandle(c, 0, 0, draught && Math.sin(t * 23 + x) > 0.7 ? 0 : 1, F.now));
}
