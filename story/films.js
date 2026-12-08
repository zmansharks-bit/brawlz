/* ----------------------------- story films -----------------------------
 * Short animated scenes in Story mode. This file holds the player, the cameras, the sounds, the sets and the people who are in more than one story;
 * every hero's own scenes are in a file of their own next to it. Loaded before script.js, so nothing here may use the game's names until a film plays.
 *
 * FILMS.hero = { open, turn, end }: before chapter I, before chapter V, after the final. Each is a list of shots:
 *   s          seconds
 *   arena      an arena of the game as the background. Without it the shot paints everything itself. Three arenas in a film at most
 *   cam        [[second, x, zoom, height of the ground on the screen], ...]
 *   draw       (c, t, F): the picture at second t. The ground is y = 0, up is negative. No Math.random: the same second is always the same picture
 *   say        [[from, to, who, words]]: not more than eight words
 *   snd        [[second, name in FILM_SND or a function]]. amb: [[name in FILM_AMB, volume]], sounds that go on for the whole shot
 *   shake      [[second, strength]]. fade: [in, out] seconds of black. A film always opens and closes with one */
const FILMS = {};

/* main hand, off hand (from the shoulder), lean, crouch, front foot, back foot, head tilt, angle of the weapon in each hand */
const FILM_POSE = {
  stand: [13, 34, -13, 34, 0.03, 0, 10, 0, -10, 0, 0, 0.9, 2.1],
  still: [8, 38, -6, 39, 0.02, 0, 7, 0, -7, 0, 0, 1, 2],
  sad: [9, 38, -5, 39, 0.16, 1, 8, 0, -7, 0, 0.42, 1.1, 1.9],
  hang: [10, 38, -2, 39, 0.1, 1, 8, 0, -8, 0, 0.2, 1.1, 1.9],
  roar: [34, -20, -34, -20, -0.24, 4, 22, 0, -22, 0, -0.42, -1.1, -2.1],
  gasp: [17, 26, -17, 25, -0.2, -1, 12, 0, -12, 0, -0.3, 0.3, 2.8],
  wide: [38, 4, -34, 6, -0.12, 1, 14, 0, -14, 0, -0.16, -0.7, -2.4],
  laugh: [18, 24, 12, 27, -0.22, 2, 13, 0, -12, 0, -0.4, 0.6, 1.2],
  laugh2: [16, 26, 10, 29, 0.12, 5, 13, 0, -12, 0, -0.1, 0.8, 1.4],
  wind: [16, 22, -28, -30, -0.24, 4, 20, 0, -18, 0, -0.05, 0.6, -2.4],
  fling: [-10, 30, 41, -6, 0.36, 7, 26, 0, -24, 0, 0, 1.4, 0.1],
  reach: [40, 12, -8, 36, 0.2, 2, 14, 0, -12, 0, 0.2, 0.2, 1.9],
  hold: [26, 2, 20, 8, 0.06, 1, 9, 0, -9, 0, 0.34, -1.3, -1.2],
  point: [39, 24, 30, 26, 0.5, 4, 14, 0, -18, 0, 0.1, 0.5, 1],
  row1: [38, 6, 34, 9, 0.42, 26, 30, 0, 24, 0, -0.1, 0, 0],
  row2: [12, 12, 8, 14, -0.42, 26, 30, 0, 24, 0, -0.25, 0, 0],
  wave: [14, -41, -14, 30, -0.06, 0, 12, 0, -12, 0, -0.1, -1.2, 2],
  sit: [24, 26, 16, 30, 0.14, 25, 28, 0, 20, 0, 0.1, 0.5, 1],
  sitsad: [22, 30, 14, 33, 0.3, 25, 28, 0, 20, 0, 0.4, 0.5, 1],
  eat: [17, 0, 26, 24, 0.16, 25, 28, 0, 20, 0, 0.12, 0, 0],
  tablet: [22, 12, 18, 18, 0.1, 1, 6, 0, -6, 0, 0.2, 0, 0],
  serve: [38, 14, 34, 17, 0.14, 1, 9, 0, -10, 0, 0.15, 0, 0],
  carry: [20, -32, -20, -32, 0, 3, 10, 0, -10, 0, 0, -1, -2],
  cheer: [18, -38, -18, -38, -0.1, 0, 8, 0, -8, 0, -0.2, 0, 0],
};

/* what a shot's draw gets as F */
const FILM = {
  now: 0, t: 0, cast: {}, calm: false,
  /* the pose at second t. keys: [[second, name or numbers, seconds it takes to get there], ...] */
  pose(keys, t) {
    if (typeof keys === 'string') return FILM_POSE[keys];
    if (typeof keys[0] === 'number') return keys;
    let P = null;
    for (const [t0, to, len = 0.4] of keys) {
      const Q = typeof to === 'string' ? FILM_POSE[to] : to;
      if (!P) P = Q; else if (t > t0) { const k = ease01(clamp((t - t0) / len, 0, 1)), A = P; P = Q.map((v, i) => mix(A[i], v, k)); }
    }
    return P;
  },
  key(keys, t) { return sampleKeys(keys, t)[0]; },
  /* the pose o.pose at second t, walking if o.walk says how far they have come, breathing if not */
  body(o, t) {
    const P = FILM.pose(o.pose || 'stand', t).slice();
    if (o.walk != null) { const d = o.walk * (o.gait || 1), [a, b] = sceneLegs(d); P[6] = a[0]; P[7] = a[1]; P[8] = b[0]; P[9] = b[1]; P[5] -= Math.abs(Math.sin(d * 0.11)) * 2.4; P[0] -= Math.sin(d * 0.11) * (o.arms ?? 5); P[2] += Math.sin(d * 0.11) * (o.arms ?? 5); }
    else if (!o.dead) { const b = Math.sin(t * 2.2 + (o.x || 0)); P[1] += b * 0.9; P[3] += b * 0.9; P[5] += b * 0.5; }
    return P;
  },
  /* A hero of the game. o: x, y, f (1 looks right), k size, pose, walk, bare (nothing in the hands), one (the off hand has lost its axe), mouth 0 to 1, lid (eyes shut), as (a second one of the same hero).
   * Returns where a joint is in the picture: j('oh') is [x, y] of the off hand */
  hero(c, who, o) {
    const id = who + (o.as || ''), p = FILM.cast[id] || (FILM.cast[id] = makePlayer(0, who)), x = o.x || 0, y = o.y || 0, f = o.f || 1, k = o.k || 1;
    Object.assign(p, { film: 1, st: ST.HELD, prop: FILM.body(o, FILM.t), f, g: true, bare: !!o.bare, axe: o.one ? 1 : 0, mouth: o.mouth || 0, lid: !!o.lid, vx: 0, spin: 0, piv: 0 });
    c.save(); c.translate(x, y); c.scale(k, k);
    const pose = drawFighter(c, p, FILM.now, 0, 0, 1), z = k * sizeOf(p);
    c.restore();
    return n => [x + pose[n].x * f * z, y + pose[n].y * z];
  },
  /* Anybody else. cloth, hair, beard, hat ('cap', 'hood'), robe (down to the ankles), bun, hold(c): something in the main hand, its palm at 0, 0 */
  man(c, o) {
    const p = FILM.cast.man || (FILM.cast.man = makePlayer(0, 'zhangfei')), x = o.x || 0, y = o.y || 0, f = o.f || 1, k = o.k || 1;
    Object.assign(p, { film: 1, st: ST.HELD, prop: FILM.body(o, FILM.t), f: 1 });
    const q = computePose(p, FILM.now), soft = '#4a423b', cloth = o.cloth || '#8a6a4a', R = SK.headR;
    c.save(); c.translate(x, y); c.scale(f * k, k); c.lineCap = c.lineJoin = 'round';
    if (!o.robe) { limb(c, q.hip, q.kb, q.fb, soft, 4.6); limb(c, q.hip, q.kf, q.ff, INK, 4.6); } else for (const s of [q.fb, q.ff]) strokeLine(c, s.x - 3, s.y - 1, s.x + 6, s.y - 1, INK, 4.4);
    limb(c, q.sh, q.oe, q.oh, soft, 4.2); if (o.sleeve !== 0) strokeLine(c, q.sh.x, q.sh.y + 2, q.oe.x, q.oe.y, INK, 9), strokeLine(c, q.sh.x, q.sh.y + 2, q.oe.x, q.oe.y, cloth, 6);
    const n = Math.atan2(q.sh.x - q.hip.x, q.hip.y - q.sh.y);
    if (o.robe) {
      const lo = Math.min(q.ff.x, q.fb.x), hi = Math.max(q.ff.x, q.fb.x);
      c.beginPath(); c.moveTo(q.sh.x - 5, q.sh.y); c.lineTo(q.sh.x + 6, q.sh.y); c.quadraticCurveTo(q.hip.x + 13, q.hip.y, Math.max(hi + 3, q.hip.x + 9), -5); c.lineTo(Math.min(lo - 4, q.hip.x - 9), -5); c.quadraticCurveTo(q.hip.x - 12, q.hip.y, q.sh.x - 5, q.sh.y); c.closePath();
    } else { c.save(); c.translate(q.hip.x, q.hip.y); c.rotate(n); c.beginPath(); c.moveTo(-5, -41); c.lineTo(6, -41); c.lineTo(8, 0); c.lineTo(11, 13); c.lineTo(-10, 13); c.lineTo(-7, 0); c.closePath(); c.restore(); }
    c.fillStyle = cloth; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    strokeLine(c, q.hip.x - 7, q.hip.y - 3, q.hip.x + 8, q.hip.y - 3, o.belt || '#3a2a1c', 3.2);
    strokeLine(c, q.sh.x, q.sh.y, q.hd.x, q.hd.y, INK, 4);
    c.save(); c.translate(q.hd.x, q.hd.y); if (q.ht) c.rotate(q.ht);
    const hair = o.hair || '#5c3a22';
    if (o.hat === 'hood') { c.beginPath(); c.moveTo(-11, 15); c.quadraticCurveTo(-19, -8, -7, -16); c.quadraticCurveTo(8, -19, 13, -6); c.lineTo(9, 13); c.closePath(); c.fillStyle = cloth; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.beginPath(); c.ellipse(5, 0, 7, 10, 0.06, 0, TAU); c.fillStyle = '#2c2723'; c.fill(); c.save(); c.clip(); blob(c, 7.4, 3, 6.4, 8, '#cdbfa4', 0); c.restore(); blob(c, 8, 0, 1.4, 1.5, INK, 0); }
    else {
      if (o.bun) blob(c, -11, -3, 5, 5, hair, 1.2);
      blob(c, 0, 0, R, R, PAPER_LIGHT, 3);
      c.beginPath(); c.arc(0, 0, R + 1, Math.PI * 0.86, Math.PI * 1.84); c.quadraticCurveTo(0, -7, -R, 5); c.closePath(); c.fillStyle = hair; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
      if (o.hat === 'cap') { c.beginPath(); c.moveTo(-R - 1, -3); c.quadraticCurveTo(-R, -R - 9, 0, -R - 7); c.quadraticCurveTo(R, -R - 5, R + 1, -5); c.closePath(); c.fillStyle = o.capCol || '#7a4722'; c.fill(); c.stroke(); strokeLine(c, -R - 1, -4, R + 1, -5.6, '#e6d3a8', 3); }
      if (o.lid) strokeLine(c, 3.2, 0, 7, 0.4, INK, 1.5); else blob(c, 5, -0.5, 1.7, 1.7, INK, 0);
      FILM.mouth(c, o.mouth);
      if (o.beard) { c.beginPath(); c.moveTo(6, 7.5); c.quadraticCurveTo(11, 13, 7, 19); c.quadraticCurveTo(0, 18, -8, 8); c.quadraticCurveTo(0, 11, 6, 7.5); c.closePath(); c.fillStyle = hair; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); }
    }
    c.restore();
    if (o.hold) { c.save(); c.translate(q.mh.x, q.mh.y); o.hold(c); c.restore(); }
    limb(c, q.sh, q.me, q.mh, INK, 4.6); if (o.sleeve !== 0) strokeLine(c, q.sh.x, q.sh.y + 2, q.me.x, q.me.y, INK, 9.4), strokeLine(c, q.sh.x, q.sh.y + 2, q.me.x, q.me.y, cloth, 6.2);
    blob(c, q.mh.x, q.mh.y, 3.2, 3.2, INK, 0); blob(c, q.oh.x, q.oh.y, 2.8, 2.8, INK, 0);
    c.restore();
    return m => [x + q[m].x * f * k, y + q[m].y * k];
  },
  mouth(c, a) { if (a > 0) blob(c, 6.6, 5.4, 1.4 + a * 1.4, 0.8 + a * 2.8, '#5a1a16', 1); },
  /* talking: the mouth opens and shuts between a and b */
  talk(t, a, b) { return t > a && t < b ? 0.25 + 0.6 * Math.abs(Math.sin(t * 9)) : 0; },

  /* the Clerk. Two normal steps, then a short one */
  clerk(c, o) { return FILM.man(c, { cloth: '#85817a', belt: '#5d564c', hat: 'hood', robe: 1, pose: 'tablet', hold: o.empty ? null : FILM.tablet, ...o }); },
  limp(d) { const n = Math.floor(d / 70), u = d - n * 70; return n * 57 + (u < 46 ? u : 46 + (u - 46) * 0.46); },
  tablet(c) { at(c, 4, -6, 0.25, () => { c.beginPath(); c.roundRect(-9, -12, 18, 24, 2); c.fillStyle = '#7a4a26'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); c.fillStyle = '#b98a3c'; c.fillRect(-6, -9, 12, 18); for (let i = 0; i < 4; i++) strokeLine(c, -4, -6 + i * 4, 3 - i % 2 * 2, -6 + i * 4, '#6b4718', 0.9); }); },

  /* the cloth: off-white, one red stripe, a torn end. It hangs from x, y in the direction a */
  strip(c, x, y, a = Math.PI / 2, len = 26, t = 0, wide = 7) {
    c.save(); c.translate(x, y); c.rotate(a); c.lineJoin = 'round';
    const w = u => Math.sin(t * 3 - u * 4) * u * 3.4, h = wide / 2, N = 6, top = [], low = [], s1 = [], s2 = [];
    for (let i = 0; i <= N; i++) { const u = i / N; top.push([u * len, w(u) - h]); low.push([u * len + (i === N ? 3 : 0), w(u) + h]); s1.push([u * len, w(u) - h * 0.28]); s2.push([u * len, w(u) + h * 0.34]); }
    shape(c, [...top, [len - 3.4, w(1) - h * 0.3], [len + 2.4, w(1) + 0.3], ...low.reverse()], '#f4ecd8', 1.2);
    shape(c, [...s1, ...s2.reverse()], '#b3261e', 0);
    c.restore();
  },
  /* an axe by its handle, blade on the side of +y. strip: the cloth is tied round it */
  axe(c, x, y, a, strip, t = 0) {
    at(c, x, y, a, () => { c.lineCap = 'round'; drawWeapon(c, 'haxe', 0, 0, 0, 1, FILM.now, INK); });
    if (strip) FILM.knot(c, x, y, a, t);
  },
  knot(c, x, y, a, t = 0) {
    const kx = x + Math.cos(a) * 7, ky = y + Math.sin(a) * 7;
    FILM.strip(c, kx, ky, Math.PI / 2 + 0.25, 17, t, 5.4); FILM.strip(c, kx, ky, Math.PI / 2 - 0.35, 12, t + 1, 5);
    at(c, kx, ky, a, () => { c.fillStyle = '#f4ecd8'; c.strokeStyle = INK; c.lineWidth = 1; c.fillRect(-3.2, -3, 6.4, 6); c.strokeRect(-3.2, -3, 6.4, 6); c.fillStyle = '#b3261e'; c.fillRect(-1, -3, 2, 6); });
  },

  /* ---- sets ---- */
  sky(c, a, b, y0 = -700, y1 = 0) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(-2000, -1500, 5000, 3000); },
  /* one line of waves and everything under it */
  swell(c, y, h, len, p, col, crest) {
    c.beginPath(); c.moveTo(-1200, 900);
    const W2 = x => y + Math.sin(x / len + p) * h + Math.sin(x / len * 2.3 - p * 1.4) * h * 0.3;
    for (let x = -1200; x <= 2200; x += 16) c.lineTo(x, W2(x));
    c.lineTo(2200, 900); c.closePath(); c.fillStyle = col; c.fill();
    if (crest) { c.strokeStyle = crest; c.lineWidth = 2.4; c.beginPath(); for (let x = -1200; x <= 2200; x += 16) c.lineTo(x, W2(x)); c.stroke(); }
    return W2;
  },
  /* a longship with a mast. x, y: the middle of it on the waterline. f: which way it sails. sail: its two colours. patch: the strip is sewn on. crew(c): drawn behind the rail, x from 0 (stern) to 110 (bow) */
  ship(c, o) {
    c.save(); c.translate(o.x, o.y); c.rotate((o.rot || 0) * (o.f || 1)); c.scale((o.f || 1) * (o.k || 1), o.k || 1); c.translate(-60, 0); c.lineJoin = c.lineCap = 'round';
    if (o.sail) {
      strokeLine(c, 62, 0, 62, -186, INK, 8); strokeLine(c, 62, 0, 62, -186, '#8a5a30', 4.6); strokeLine(c, 62, -184, -24, -44, INK, 1.2); strokeLine(c, 62, -184, 134, -52, INK, 1.2);
      const b = o.belly ?? 26, sail = () => { c.beginPath(); c.moveTo(6, -174); c.lineTo(118, -174); c.quadraticCurveTo(122 + b, -124, 112, -72); c.quadraticCurveTo(62 + b * 0.5, -62, 12, -72); c.quadraticCurveTo(10 + b, -124, 6, -174); c.closePath(); };
      sail(); c.fillStyle = o.sail[0]; c.fill(); c.save(); sail(); c.clip(); c.fillStyle = o.sail[1];
      for (let i = 0; i < 3; i++) { const u = 22 + i * 38; c.beginPath(); c.moveTo(u, -176); c.lineTo(u + 18, -176); c.quadraticCurveTo(u + 20 + b, -124, u + 16, -60); c.lineTo(u - 2, -60); c.quadraticCurveTo(u + b, -124, u, -176); c.closePath(); c.fill(); }
      c.restore(); sail(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke();
      if (o.patch) at(c, 70 + b * 0.7, -112, 0.12, () => { c.fillStyle = '#f4ecd8'; c.fillRect(-17, -9, 34, 18); c.fillStyle = '#b3261e'; c.fillRect(-17, -2.6, 34, 5.2); c.strokeStyle = INK; c.lineWidth = 1.6; c.strokeRect(-17, -9, 34, 18); c.setLineDash([3, 3]); c.lineWidth = 1; c.strokeRect(-14, -6.4, 28, 12.8); c.setLineDash([]); });
      strokeLine(c, 2, -175, 122, -175, INK, 6.4); strokeLine(c, 2, -175, 122, -175, '#8a5a30', 3.4);
    }
    if (o.crew) o.crew(c);
    bzShip(c, 0, 0, 0);
    if (o.over) o.over(c);
    c.restore();
  },
  /* the way in: a dark passage and the bright arena at the end of it. The light stands at x */
  tunnel(c, x = 700) {
    c.fillStyle = '#4b382c'; c.fillRect(-1500, -900, 4000, 1800);
    for (let r = 0; r < 7; r++) for (let i = -8; i < 16; i++) { c.strokeStyle = 'rgba(24,16,12,0.4)'; c.lineWidth = 2; c.strokeRect(i * 92 + (r % 2) * 46, -44 - r * 44, 92, 44); }
    const arch = k => { c.beginPath(); c.moveTo(x - 98 - k, 0); c.lineTo(x - 98 - k, -150); c.arc(x, -150, 98 + k, Math.PI, 0); c.lineTo(x + 98 + k, 0); c.closePath(); };
    arch(20); c.fillStyle = '#806048'; c.fill(); for (let i = 0; i <= 10; i++) { const a = Math.PI + i * Math.PI / 10; strokeLine(c, x + Math.cos(a) * 98, -150 + Math.sin(a) * 98, x + Math.cos(a) * 118, -150 + Math.sin(a) * 118, '#2a1d16', 2); }
    arch(0); c.save(); c.clip();
    FILM.sky(c, '#9cc8e8', '#fdf3d6', -260, -60); c.fillStyle = '#dcc7a2'; c.fillRect(x - 140, -118, 280, 60);
    for (let i = 0; i < 60; i++) blob(c, x - 104 + i % 15 * 15 + (i / 15 | 0) % 2 * 7, -108 + (i / 15 | 0) * 13, 4.4, 5, ['#b3563c', '#e6d3a8', '#5d7d9c', '#8a6a4a', '#c99a3c'][i * 7 % 5], 0);
    c.fillStyle = '#b99c70'; c.fillRect(x - 140, -62, 280, 30); c.fillStyle = '#f2dcab'; c.fillRect(x - 140, -34, 280, 40);
    c.restore();
    c.fillStyle = '#2b201a'; c.fillRect(-1500, 0, 4000, 700);
    const g = c.createLinearGradient(x, 0, x - 420, 0); g.addColorStop(0, 'rgba(255,232,180,0.85)'); g.addColorStop(1, 'rgba(255,232,180,0)');
    shape(c, [[x - 98, 0], [x + 98, 0], [x - 60, 150], [x - 620, 150]], g, 0);
  },
  /* shade in front of the people in it, darker away from the light */
  tunnelShade(c, x = 700) { const g = c.createLinearGradient(x, 0, x - 520, 0); g.addColorStop(0.18, 'rgba(20,12,8,0)'); g.addColorStop(1, 'rgba(20,12,8,0.4)'); c.fillStyle = g; c.fillRect(-1500, -900, 1500 + x - 98, 1800); },
  /* a warm light at x, y */
  light(c, x, y, r, a, rgb = '255,190,96') { const g = c.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); },
  /* the Clerk's room. The table stands from 440 to 640, its top at -56 */
  desk(c, t) {
    c.fillStyle = '#33261e'; c.fillRect(-1500, -900, 4000, 900); c.fillStyle = '#4a372a'; c.fillRect(-1500, 0, 4000, 700);
    for (const y of [-190, -136]) {
      for (let i = 0; i < 44; i++) { const h = 24 + i * 7 % 5 * 3, x = 120 + i * 17, a = i % 9 === 4 ? 0.2 : 0; at(c, x, y, a, () => { c.fillStyle = ['#7a4a26', '#8b5a30', '#694020'][i * 5 % 3]; c.fillRect(0, -h, 13, h); c.strokeStyle = '#1d1512'; c.lineWidth = 1.6; c.strokeRect(0, -h, 13, h); c.fillStyle = '#b98a3c'; c.fillRect(4, -h + 5, 5, 4); }); }
      c.fillStyle = '#5f432d'; c.fillRect(90, y, 800, 8); strokeLine(c, 90, y + 8, 890, y + 8, '#1d1512', 2);
    }
    FILM.light(c, 612, -92, 330, 0.34 + Math.sin(t * 9) * 0.012);
  },
  deskFront(c, t) {
    c.lineJoin = 'round'; shape(c, [[436, -57], [648, -57], [648, -47], [436, -47]], '#8b5a30', 2.2); for (const x of [448, 624]) shape(c, [[x, -47], [x + 12, -47], [x + 11, 0], [x + 1, 0]], '#6f4526', 2);
    /* the book, seen from the side a little from above */
    shape(c, [[486, -59], [536, -58], [586, -59], [578, -70], [536, -66], [494, -70]], '#f3e7c8', 1.8); strokeLine(c, 536, -66, 536, -58, INK, 1.2); for (let i = 0; i < 3; i++) strokeLine(c, 500 + i * 2, -67 + i * 2.6, 528, -64.6 + i * 2.2, '#7d705c', 0.9);
    /* an oil lamp */
    shape(c, [[628, -57], [646, -57], [650, -64], [640, -67], [629, -66], [622, -70]], '#b5652f', 1.8);
    const q = Math.sin(t * 11) * 0.8; c.beginPath(); c.moveTo(620, -70); c.quadraticCurveTo(618, -77, 622 + q, -84); c.quadraticCurveTo(627, -76, 625, -70); c.closePath(); c.fillStyle = '#ffb01f'; c.fill(); blob(c, 622.4, -72.6, 1.6, 2.4, '#fff3b8', 0);
    FILM.light(c, 622, -78, 40, 0.22);
  },
  /* the seat nobody sits in. The rail is at y = -70. ids: the heroes whose strips already hang there */
  rail(c, t, skip) {
    FILM.sky(c, '#8e3f2c', '#e89a56', -380, -60);
    for (const x of [150, 330, 630, 810]) { shape(c, [[x - 17, 0], [x + 17, 0], [x + 14, -330], [x - 14, -330]], '#e6d3ad', 2.4); for (const d of [-6, 0, 6]) strokeLine(c, x + d, -8, x + d * 0.8, -322, 'rgba(90,60,36,0.35)', 2); }
    /* the curtain, shut */
    c.fillStyle = '#7c1a1c'; c.fillRect(347, -330, 266, 330); for (let i = 0; i < 12; i++) { const x = 352 + i * 22 + Math.sin(t * 0.9 + i) * 1.4; shape(c, [[x, -330], [x + 11, -330], [x + 13, 0], [x - 2, 0]], i === 5 || i === 6 ? '#8f2224' : '#97282a', 0); } strokeLine(c, 480, -330, 480, 0, '#3f0c0e', 3);
    strokeLine(c, 340, -322, 620, -322, '#d9ae3c', 7);
    c.fillStyle = '#d8c096'; c.fillRect(-900, 0, 2800, 600); strokeLine(c, -900, 0, 1900, 0, INK, 2);
    for (let i = 0; i < 27; i++) { const x = 60 + i * 32; shape(c, [[x - 5, 0], [x + 5, 0], [x + 3.4, -34], [x + 5, -62], [x - 5, -62], [x - 3.4, -34]], '#efe2c4', 1.8); }
    shape(c, [[-900, -74], [1900, -74], [1900, -61], [-900, -61]], '#f6ecd2', 2.2);
    const P = sagaProgress();
    CHARACTERS.forEach((h, i) => { if (h.id !== skip && (P[h.id] | 0) >= SAGA_LEN) FILM.tied(c, FILM.railX(h.id), t + i); });
  },
  railX(id) { return 324 + CHARACTERS.findIndex(h => h.id === id) * 34; },
  tied(c, x, t, k = 1) { FILM.strip(c, x, -62, Math.PI / 2 + 0.06, 34 * k, t, 8); c.fillStyle = '#f4ecd8'; c.strokeStyle = INK; c.lineWidth = 1.4; c.fillRect(x - 5, -75, 10, 15); c.strokeRect(x - 5, -75, 10, 15); c.fillStyle = '#b3261e'; c.fillRect(x - 1.6, -75, 3.2, 15); },
  /* a long hall at night. The fire burns at x = 300 */
  hall(c, t) {
    c.fillStyle = '#2e1f17'; c.fillRect(-1500, -900, 4000, 900);
    for (let i = -10; i < 34; i++) { c.fillStyle = i % 2 ? '#38261b' : '#33221a'; c.fillRect(i * 44, -420, 42, 420); }
    for (const x of [60, 420, 780]) { shape(c, [[x - 11, 0], [x + 11, 0], [x + 11, -420], [x - 11, -420]], '#5a3b24', 2); for (let i = 0; i < 5; i++) { c.strokeStyle = '#c98a4a'; c.lineWidth = 2; c.beginPath(); c.arc(x, -80 - i * 30, 6, i % 2 ? 0 : Math.PI, i % 2 ? Math.PI : TAU); c.stroke(); } }
    for (const [x, a, b] of [[240, '#b3261e', '#f3e7c8'], [600, '#2a5db0', '#e8b62e']]) { blob(c, x, -190, 25, 25, a, 2.4); c.beginPath(); for (const q of [0, Math.PI]) { c.moveTo(x, -190); c.arc(x, -190, 23, q, q + Math.PI / 2); } c.fillStyle = b; c.fill(); blob(c, x, -190, 6, 6, '#aeb6bf', 1.6); }
    c.fillStyle = '#46301f'; c.fillRect(-1500, 0, 4000, 700);
    FILM.light(c, 300, -30, 460, 0.42 + Math.sin(t * 8) * 0.02 + Math.sin(t * 13) * 0.015);
  },
  fire(c, x, t) {
    for (let i = 0; i < 9; i++) blob(c, x - 34 + i * 8.5, -2, 7, 5, '#77706a', 1.6);
    strokeLine(c, x - 24, -5, x + 22, -11, INK, 9); strokeLine(c, x - 24, -5, x + 22, -11, '#6b4426', 6); strokeLine(c, x + 24, -5, x - 20, -12, INK, 9); strokeLine(c, x + 24, -5, x - 20, -12, '#7a4d2a', 6);
    for (const [col, k] of [['#e2571e', 1], ['#ff9d2e', 0.7], ['#ffe07a', 0.4]]) { c.beginPath(); c.moveTo(x - 24 * k, -8); for (let i = 0; i < 5; i++) { const u = x - 24 * k + (i + 0.5) * 9.6 * k, h = (26 + 24 * Math.sin((i + 0.5) / 5 * Math.PI) + Math.sin(t * 9 + i * 2.1) * 7) * k; c.lineTo(u, -8 - h); c.lineTo(u + 4.8 * k, -8 - h * 0.5); } c.lineTo(x + 24 * k, -8); c.closePath(); c.fillStyle = col; c.fill(); }
    for (let i = 0; i < 7; i++) { const u = (t * 0.5 + i / 7) % 1; blob(c, x + Math.sin(i * 4 + t * 2) * 18, -40 - u * 110, 1.6 * (1 - u), 1.6 * (1 - u), '#ffcf6a', 0); }
  },
  /* a table from x0 to x1, its top at -46 */
  table(c, x0, x1, cloth = '#f3ead2', hem = '#b3261e') {
    for (const x of [x0 + 10, x1 - 18]) shape(c, [[x, -40], [x + 8, -40], [x + 8, 0], [x, 0]], '#7a4d2a', 1.8);
    c.beginPath(); c.moveTo(x0, -46); c.lineTo(x1, -46); c.lineTo(x1 + 2, -24); for (let x = x1; x > x0; x -= 20) c.quadraticCurveTo(x - 5, -18, x - 10, -24), c.quadraticCurveTo(x - 15, -28, x - 20, -24); c.closePath(); c.fillStyle = cloth; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    strokeLine(c, x0 + 2, -31, x1 - 2, -31, hem, 2.6);
  },
  /* an empty chair seen from the front, behind the table */
  chair(c, x) { for (const [w, col] of [[7, INK], [4, '#a0622c']]) for (const [a, b, d, e] of [[-17, -86, -17, 0], [17, -86, 17, 0], [-17, -80, 17, -80], [-17, -66, 17, -66]]) strokeLine(c, x + a, b, x + d, e, col, w); },
  bowl(c, x, y, full = 1, t = 0) {
    if (full) blob(c, x, y - 11, 10.5, 3.4, '#b9702f', 1.4);
    c.beginPath(); c.moveTo(x - 12, y - 11); c.quadraticCurveTo(x - 10, y, x, y); c.quadraticCurveTo(x + 10, y, x + 12, y - 11); c.quadraticCurveTo(x, y - 6.4, x - 12, y - 11); c.closePath(); c.fillStyle = '#b5652f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.7; c.stroke();
    if (full) for (const i of [-1, 1]) { c.strokeStyle = 'rgba(255,250,235,0.5)'; c.lineWidth = 2; c.beginPath(); for (let u = 0; u < 5; u++) c.lineTo(x + i * 4 + Math.sin(t * 3 - u * 1.2 + i) * 2.4, y - 16 - u * 5); c.stroke(); }
  },
  bread(c, x, y, a = 0) { at(c, x, y, a, () => { blob(c, 0, -5.4, 13, 6.2, '#c98a3e', 1.7); for (const d of [-6, 0, 6]) strokeLine(c, d - 2, -8, d + 2, -4, '#8a5420', 1.6); }); },
  sackOf(c, x, y, a = 0) { at(c, x, y, a, () => { c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-20, -18, -7, -25); c.lineTo(-9, -32); c.lineTo(9, -32); c.lineTo(7, -25); c.quadraticCurveTo(20, -18, 15, 0); c.closePath(); c.fillStyle = '#d2b07a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); strokeLine(c, -7, -25, 7, -25, '#7a4d2a', 3); strokeLine(c, -7, -8, 1, -13, 'rgba(90,60,30,0.5)', 1.4); }); },
  shadow(c, x, r = 28) { blob(c, x, 3, r, 6, 'rgba(31,26,23,0.24)', 0); },
};

/* ---- sounds ---- */
/* one soft note: up in `a` seconds, gone after len. cut: how dark it is */
function filmNote(type, f, len, vol, a = 0.02, cut = 1800, wait = 0) {
  if (!Sound.ok()) return;
  const c = Sound.ctx, t = c.currentTime + wait, o = c.createOscillator(), g = c.createGain(), l = filterNode(c, 'lowpass', cut, 0.6, g);
  o.type = type; o.frequency.value = f; o.connect(l); g.connect(game && game.film && game.film.bus || Sound.mix.fx);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, len * 0.35)); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  o.start(t); o.stop(t + len + 0.05); o.onended = () => { g.disconnect(); l.disconnect(); };
}
const filmPluck = (f, vol = 0.12, wait = 0) => { filmNote('triangle', f, 1.7, vol, 0.006, 1500, wait); filmNote('sine', f * 2, 0.8, vol * 0.3, 0.006, 2400, wait); };
/* a few notes on a lyre: [[second, pitch], ...] */
const filmTune = (notes, vol) => () => { for (const [w, f] of notes) filmPluck(f, vol, w); };
const FILM_SND = {
  /* the horn that gets everybody up again: always the same two notes */
  horn() { for (const [f, w, l] of [[98, 0, 1], [146.8, 0.72, 2]]) { filmNote('sawtooth', f, l, 0.2, 0.09, 520, w); filmNote('sawtooth', f * 1.004, l, 0.14, 0.12, 760, w); filmNote('sine', f / 2, l, 0.16, 0.1, 400, w); } },
  step() { if (!Sound.play('sand', { gain: 0.9 })) Sound.noise(0.06, 420, 180, 1, 0.14); },
  boot() { Sound.tone(92, 48, 0.12, 'sine', 0.34); Sound.noise(0.05, 700, 260, 1.2, 0.14); },
  thunk() { Sound.tone(170, 60, 0.16, 'triangle', 0.5); Sound.noise(0.07, 1600, 400, 1.4, 0.4); Sound.play('stab', { gain: 0.7 }); },
  clink() { Sound.tone(1180, 1120, 0.14, 'sine', 0.1); Sound.tone(690, 660, 0.1, 'triangle', 0.1); },
  cloth() { if (!Sound.play('cloth', { gain: 1.6 })) Sound.noise(0.16, 900, 2200, 0.8, 0.1); },
  whoosh() { Sound.swing(true); },
  click() { if (!Sound.play('click')) Sound.noise(0.03, 3000, 2000, 2, 0.2); },
  pen() { for (let i = 0; i < 4; i++) setTimeout(() => game && game.film && Sound.noise(0.07, 3400, 2500, 2.4, 0.05), i * 120); },
  boom() { if (!Sound.play('boom')) Sound.tone(80, 30, 1.2, 'sine', 0.6); Sound.noise(1.6, 260, 60, 0.6, 0.5); },
  splash() { Sound.noise(0.5, 1100, 280, 0.6, 0.26); },
  wash() { Sound.noise(1.5, 260, 900, 0.5, 0.5); },
  roar() { Sound.roar(); Sound.tone(120, 74, 1.1, 'sawtooth', 0.2); },
  laugh() { for (let i = 0; i < 4; i++) setTimeout(() => { if (game && game.film) Sound.tone(150 - i * 8, 105, 0.12, 'sawtooth', 0.13); }, i * 170); },
  cheer() { Crowd.cheer(0.9); },
  splat() { Sound.noise(0.14, 900, 200, 1, 0.4); Sound.tone(180, 60, 0.1, 'sine', 0.3); },
};
/* sounds that go on: filter, pitch, sharpness, volume, how many times a second it swells and how much */
const FILM_AMB = { sea: ['lowpass', 620, 0.4, 0.16, 0.22, 0.5], wind: ['bandpass', 420, 1.6, 0.26, 0.13, 0.6], storm: ['lowpass', 900, 0.5, 0.34, 0.5, 0.35], fire: ['bandpass', 900, 0.5, 0.05, 3.1, 0.5], crowd: ['bandpass', 560, 0.7, 0.12, 0.3, 0.25] };
function filmAmb(F, list) {
  for (const n of F.amb.splice(0)) { glide(n.g.gain, 0, Sound.ctx.currentTime, 0.15); n.s.stop(Sound.ctx.currentTime + 0.8); n.lfo.stop(Sound.ctx.currentTime + 0.8); }
  if (!Sound.ok() || !F.bus) return;
  for (const [name, vol = 1] of list || []) {
    const c = Sound.ctx, [type, f, q, v, hz, depth] = FILM_AMB[name], s = c.createBufferSource(), g = gainNode(c, 0, F.bus), l = filterNode(c, type, f, q, g), lfo = c.createOscillator(), d = gainNode(c, v * vol * depth, g.gain);
    s.buffer = Sound.mix.noise; s.loop = true; s.connect(l); lfo.frequency.value = hz; lfo.connect(d); s.start(0, (hz * 7) % 2); lfo.start();
    glide(g.gain, v * vol, c.currentTime, 0.3); s.onended = () => { g.disconnect(); d.disconnect(); };
    F.amb.push({ s, g, lfo });
  }
}

/* ---- the player ---- */
const filmOf = (hero, part) => (FILMS[hero] && FILMS[hero][part]) || null;
/* plays a film over the match g, which waits, and then calls done */
function playFilm(g, hero, part, done) {
  const shots = filmOf(hero, part);
  if (!shots || game !== g || g.film) { done(); return; }
  const was = bgThemeId;
  for (const id of [...new Set(shots.map(s => s.arena).filter(Boolean))]) setArena(id); /* painted now, so no cut has to wait for its picture */
  const F = g.film = { shots, done, was, i: -1, t: 0, cue: 0, last: performance.now(), amb: [], bus: null };
  FILM.cast = {}; FILM.calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (Sound.ok()) F.bus = gainNode(Sound.ctx, 1, Sound.mix.fx);
  Music.hush(true);
  document.body.classList.add('film');
  $('intro').classList.remove('hidden');
  filmNext(F);
}
function filmNext(F) {
  F.i++; F.t = 0; F.cue = 0;
  const S = F.shots[F.i];
  if (!S) { endFilm(); return false; }
  if (S.arena) setArena(S.arena);
  filmAmb(F, S.amb);
  return true;
}
/* everything a film changed is put back. Also runs when the match is left in the middle of one */
function stopFilm(g) {
  const F = g && g.film;
  if (!F) return null;
  filmAmb(F, null);
  g.film = null; FILM.cast = {};
  if (F.bus) { glide(F.bus.gain, 0, Sound.ctx.currentTime, 0.06); setTimeout(() => F.bus.disconnect(), 900); }
  document.body.classList.remove('film');
  $('intro').classList.add('hidden');
  fx.shake = 0; fx.flash = 0;
  Music.hush(false);
  return F;
}
/* the last shot is over, or somebody pressed skip: one press ends the whole film */
function endFilm() {
  const F = stopFilm(game);
  if (!F) return;
  setArena(F.was);
  F.done();
}

function drawFilm(c, ts) {
  const F = game.film, now = performance.now();
  if (F.still == null) { F.t += clamp((now - F.last) / 1000, 0, 0.1); F.last = now; } else F.t = F.still;
  while (F.still == null && F.t >= F.shots[F.i].s) if (!filmNext(F)) return;
  const S = F.shots[F.i], t = F.t, L = S.snd || [];
  for (; F.still == null && F.cue < L.length && t >= L[F.cue][0]; F.cue++) { const f = L[F.cue][1]; (typeof f === 'function' ? f : FILM_SND[f])(); }
  let start = 0; for (let i = 0; i < F.i; i++) start += F.shots[i].s;
  FILM.t = t; FILM.now = (start + t) * 1000 + 1;
  const { dpr, scale, ox, oy } = view, keys = S.cam, q = FILM.calm ? keys[keys.length - 1].slice(1) : sampleKeys(keys.map(k => [k[0], k[1], k[2], k[3] || 410]), t), [x, z] = q, gy = q[2] || 410;
  let sx = 0, sy = 0;
  if (!FILM.calm) for (const [a, pow] of S.shake || []) if (t > a) { const k = pow * Math.exp((a - t) * 4); if (k > 0.2) { sx += Math.sin(t * 91) * k; sy += Math.cos(t * 77) * k; } }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#0c0806'; c.fillRect(0, 0, canvas.width, canvas.height);
  if (S.arena) {
    /* the arena is one painted picture: stay inside it, or its edge would show */
    const zz = Math.max(1.04, z), px = clamp((W / 2 - x * zz) / (1 - zz), 0, W), py = clamp((gy - GROUND * zz) / (1 - zz), 0, H);
    c.translate(dpr * (ox + (px + sx) * scale), dpr * (oy + (py + sy) * scale)); c.scale(zz, zz); c.translate(-dpr * (ox + px * scale), -dpr * (oy + py * scale));
    c.drawImage(bgCanvas, 0, 0);
    if (!sceneStill) drawSceneMotion(c, FILM.now);
    c.transform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy); c.translate(0, GROUND);
  } else { c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy); c.translate(W / 2 + sx, gy + sy); c.scale(z, z); c.translate(-x, 0); }
  c.lineCap = c.lineJoin = 'round';
  c.save();
  try { S.draw(c, t, FILM); } catch (e) { if (!F.bad) { F.bad = 1; console.error('[Brawlz film]', e); } }
  c.restore();
  /* black bars, and what is being said in the lower one */
  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy); c.globalAlpha = 1;
  const fade = S.fade || [0, 0], fin = fade[0] || (F.i ? 0 : 0.7), fout = fade[1] || (F.i === F.shots.length - 1 ? 0.9 : 0), dark = Math.max(fin ? 1 - t / fin : 0, fout ? 1 - (S.s - t) / fout : 0);
  if (dark > 0) { c.fillStyle = `rgba(12,8,6,${clamp(dark, 0, 1)})`; c.fillRect(-3000, -3000, 7000, 7000); }
  c.fillStyle = '#0c0806'; c.fillRect(-3000, -3000, 7000, 3050); c.fillRect(-3000, H - 66, 7000, 3000);
  for (const [a, b, who, txt] of S.say || []) {
    if (t < a || t > b) continue;
    c.globalAlpha = clamp(Math.min((t - a) / 0.14, (b - t) / 0.2), 0, 1); c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = `700 19px ${HEAD}`; const name = who.toUpperCase(), w1 = c.measureText(name).width + 14;
    c.font = `600 29px ${HEAD}`; const w2 = c.measureText(txt).width, x0 = W / 2 - (w1 + w2) / 2;
    c.fillStyle = '#f6ecd0'; c.fillText(txt, x0 + w1, H - 33);
    c.font = `700 19px ${HEAD}`; c.fillStyle = '#e9c04c'; c.fillText(name, x0, H - 32);
    c.globalAlpha = 1;
  }
  c.restore();
}

/* for the console: does every film keep to the rules at the top of this file? */
function filmCheck() {
  const bad = [];
  for (const [id, parts] of Object.entries(FILMS)) for (const [part, shots] of Object.entries(parts)) {
    const len = shots.reduce((n, s) => n + s.s, 0), say = m => bad.push(`${id}.${part}: ${m}`);
    if (len < 15 || len > 32) say(`${len} seconds`);
    if (new Set(shots.map(s => s.arena).filter(Boolean)).size > 3) say('more than three arenas');
    shots.forEach((s, i) => {
      if (s.arena && !ARENAS.some(a => a.id === s.arena)) say(`shot ${i}: no arena ${s.arena}`);
      for (const l of s.say || []) if (l[3].split(/\s+/).length > 8 || l[1] > s.s) say(`shot ${i}: "${l[3]}"`);
      (s.snd || []).forEach((q, n) => { if ((typeof q[1] !== 'function' && !FILM_SND[q[1]]) || q[0] >= s.s || (n && q[0] < s.snd[n - 1][0])) say(`shot ${i}: sound ${n}`); });
      for (const q of s.amb || []) if (!FILM_AMB[q[0]]) say(`shot ${i}: ${q[0]}`);
    });
  }
  return bad;
}
