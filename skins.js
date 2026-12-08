/* Skins: looks a player earns by finishing rounds as a hero. They change the picture only, never reach, speed or damage.
 * Loaded before script.js, so nothing in here may use the game's names until something is drawn.
 *   SKIN_WEAPON[hero][1..4]  { n: name, d(Z): the whole weapon in the weapon's own space, +x is the blade, same length as the plain one }
 *   SKIN_OUTFIT[hero][1..4]  { n: name, a, b: colours [cloth, trim, extra] in the hero's own and second colours, and any of
 *                              hat(Z) instead of the usual headgear, hatB(Z) behind the head, over(Z) on the torso, back(Z) behind the body,
 *                              arm(Z, elbow, hand), leg(Z, knee, foot), aura(Z), noEye, noBeard }
 * In a mirror match the two fighters never wear the same one of a and b, so a and b have to look far apart.
 * Nothing here may glow red: red means an attack that cannot be blocked. */
let skinFlat = false; /* an outline is being drawn: no glows, see skinShade */
const SKIN_AT = { o: [0, 5, 25, 50, 100], w: [0, 10, 20, 50, 100] };
const SKIN_MAX = 5; /* looks of each kind, the plain one included */

/* ----------------------------- drawing kit -----------------------------
 * Paths and gradients are made once and kept. Glows are pictures made once: no shadowBlur */
const skPaths = {}, skGrads = {}, skGlows = {};
const SK_METAL = {
  gold: ['#fff3b0', '#eab52e', '#9c6612'], steel: ['#fafcfd', '#c0c8d0', '#7f8994'], blue: ['#d8ecff', '#6f9fd0', '#2c4f86'], dark: ['#7d8496', '#343946', '#14161e'],
  ice: ['#ffffff', '#a4e2f6', '#3f97c8'], jade: ['#dcf8dc', '#45b67c', '#14603f'], bronze: ['#f6d594', '#c98c3e', '#83521e'], bone: ['#fffcec', '#e8dab4', '#a8925f'],
  sun: ['#ffe98a', '#ffc22e', '#e0720f'], glass: ['#a7acd0', '#2b2c44', '#0c0c16'], rose: ['#ffe9ee', '#f2a08c', '#b3543e'], violet: ['#f0ddff', '#9b5ce2', '#48208c'], silver: ['#ffffff', '#dbe2ea', '#98a4b2'],
};
/* second colours: armour changes metal too, so two of the same hero are easy to tell apart. 1: helmets keep their gold, 2: all of it */
const skSwap = (k, all) => (!all ? k : k === 'steel' || k === 'silver' || k === 'bronze' ? 'dark' : all > 1 && (k === 'gold' || k === 'sun') ? 'silver' : k);
const skFxOff = { on: false }; /* true while only the outline is wanted (the red warning glow) */
const Z = {
  c: null, ink: '#1f1a17', now: 0, w: null, p: null, pose: null, swap: 0, drag: 0, fl: 0, ko: false,
  path(d) { return skPaths[d] || (skPaths[d] = new Path2D(d)); },
  /* metal for weapons (7 units either side of the blade's middle); big: for helmets and armour */
  m(k, big) {
    if (big && this.swap) k = skSwap(k, this.swap);
    const id = k + (big ? 1 : 0);
    if (skGrads[id]) return skGrads[id];
    const g = big ? this.c.createLinearGradient(-6, -18, 6, 12) : this.c.createLinearGradient(0, -7, 0, 7);
    SK_METAL[k].forEach((q, i) => g.addColorStop(i / 2, q));
    return (skGrads[id] = g);
  },
  f(d, fill, lw = 1.2) { const c = this.c, P = this.path(d); c.fillStyle = fill; c.fill(P); if (lw) { c.strokeStyle = this.ink; c.lineWidth = lw; c.stroke(P); } },
  s(d, col, lw = 1.2) { const c = this.c; c.strokeStyle = col; c.lineWidth = lw; c.stroke(this.path(d)); },
  l(x0, y0, x1, y1, col, w) { const c = this.c; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); },
  b(x0, y0, x1, y1, col, w, q = 2.2) { this.l(x0, y0, x1, y1, this.ink, w + q); this.l(x0, y0, x1, y1, col, w); },
  o(x, y, r, fill, lw = 1) { const c = this.c; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); if (lw) { c.strokeStyle = this.ink; c.lineWidth = lw; c.stroke(); } },
  gem(x, y, r, col) { this.o(x, y, r, col, 0.9); this.o(x - r * 0.3, y - r * 0.35, r * 0.34, '#fff', 0); },
  glow(x, y, r, rgb, a = 1) { if (skinFlat) return;
    if (skFxOff.on) return;
    let g = skGlows[rgb];
    if (!g) {
      g = skGlows[rgb] = document.createElement('canvas'); g.width = g.height = 64;
      const q = g.getContext('2d'), s = q.createRadialGradient(32, 32, 1, 32, 32, 32);
      s.addColorStop(0, `rgba(${rgb},0.9)`); s.addColorStop(0.4, `rgba(${rgb},0.42)`); s.addColorStop(1, `rgba(${rgb},0)`);
      q.fillStyle = s; q.fillRect(0, 0, 64, 64);
    }
    const c = this.c, k = c.globalAlpha;
    c.globalAlpha = k * a; c.drawImage(g, x - r, y - r, r * 2, r * 2); c.globalAlpha = k;
  },
  /* light along a blade */
  halo(x0, x1, rgb, w = 14, y0 = 0, y1 = y0) {
    if (skFxOff.on) return;
    const p = Math.sin(this.now * 0.005) * 1.6;
    this.l(x0, y0, x1, y1, `rgba(${rgb},0.2)`, w + 8 + p); this.l(x0, y0, x1, y1, `rgba(${rgb},0.34)`, w + p);
  },
  /* flames licking off a line from x0 to x1, h high towards -y. cols: outside, inside */
  fire(x0, x1, y, h, cols, n = 6) {
    if (skFxOff.on) return;
    const c = this.c, t = this.now * 0.009, s = (x1 - x0) / n;
    for (let k = 0; k < 2; k++) {
      c.fillStyle = cols[k]; c.beginPath();
      for (let i = 0; i < n; i++) {
        const x = x0 + s * (i + 0.5), q = h * (k ? 0.55 : 1) * (0.62 + 0.38 * Math.sin(t + i * 2.3) + 0.16 * Math.sin(t * 1.7 + i)), w = Math.abs(s) * (k ? 0.36 : 0.66);
        c.moveTo(x - w, y); c.quadraticCurveTo(x - w * 0.9, y - q * 0.5, x - s * 0.45, y - q); c.quadraticCurveTo(x + w * 0.5, y - q * 0.55, x + w, y);
      }
      c.fill();
    }
  },
  /* a streak of light that runs down the blade */
  shine(x0, x1, h, every = 1900) {
    const q = (this.now % every) / every * 2.4;
    if (q > 1) return;
    const x = x0 + (x1 - x0) * q; this.l(x, -h, x + h * 0.9, h, 'rgba(255,255,255,0.9)', 2.4);
  },
  star(x, y, r, at = 0, col = '#fffbe0') {
    const q = Math.sin(this.now * 0.0035 + at), c = this.c;
    if (q < 0.1) return;
    r *= q; c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? r * 0.26 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
    c.closePath(); c.fill();
  },
  /* small things drifting up round the body. (x, y) is the middle of the feet */
  rise(n, cols, r = 2, w = 26, h = 120) {
    if (skFxOff.on) return;
    const c = this.c, a0 = c.globalAlpha;
    for (let i = 0; i < n; i++) {
      const q = (this.now * 0.00042 * (1 + (i % 3) * 0.25) + i * 0.381) % 1;
      c.globalAlpha = a0 * Math.min(1, q * 6, (1 - q) * 2); c.fillStyle = cols[i % cols.length];
      c.beginPath(); c.arc(Math.sin(i * 2.4 + q * 5) * w * (0.5 + (i % 3) * 0.3), -q * h, r * (1 - q * 0.5), 0, TAU); c.fill();
    }
    c.globalAlpha = a0;
  },

  /* ---- costume pieces. The torso space: (0, 0) is the shoulder, 40 down to the hip, +x forward ---- */
  skirt(len, w0, w1, fill, deco) {
    const c = this.c, { hip, sh, kf, kb } = this.pose, a0 = Math.atan2(sh.x - hip.x, hip.y - sh.y);
    let dx = (kf.x + kb.x) / 2 - hip.x, dy = (kf.y + kb.y) / 2 - hip.y;
    if (Math.hypot(dx, dy) < 4) { dx = 0; dy = 1; }
    c.save(); c.rotate(-a0); c.translate(hip.x - sh.x, hip.y - sh.y); c.rotate(Math.atan2(dy, dx) - Math.PI / 2 + (this.pose.idl ? this.pose.idl.skirt : 0));
    c.beginPath(); c.moveTo(-w0, -4); c.lineTo(w0, -4); c.lineTo(w1, len); c.lineTo(-w1, len); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = this.ink; c.lineWidth = 1.4; c.stroke();
    if (deco) { c.clip(); deco(len, w1); }
    c.restore();
  },
  /* strips of leather or metal hanging from the belt */
  strips(len, fill, tip) { this.skirt(len, 7, 10.5, fill, (l, w) => { for (let i = -2; i <= 2; i++) this.l(i * 2.8, -4, i * 4.2, l, this.ink, 1); this.l(-w, l - 2, w, l - 2, tip, 3); }); },
  plate(fill, d = 'M-6-1L6-1L7 12Q7.4 24 5.6 34L-5.6 34Q-7.4 22-6.6 12Z') { this.f(d, fill, 1.4); },
  belt(col, buckle) { this.b(-5.6, 35, 5.6, 34.4, col, 3.6); if (buckle) this.o(1.4, 34.6, 2.5, buckle, 1); },
  /* round shoulder: three plates over each other */
  pauldron(fill, trim, s = 1) {
    for (let i = 2; i >= 0; i--) { const c = this.c; c.beginPath(); c.ellipse(-0.5, 1 + i * 3.4 * s, (9.6 - i) * s, 5.4 * s, 0, Math.PI, TAU); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = this.ink; c.lineWidth = 1.2; c.stroke(); this.l(-(9 - i) * s, 1 + i * 3.4 * s, (8 - i) * s, 1 + i * 3.4 * s, trim, 1.5); }
  },
  fur(col, dark) { this.f('M-12 2Q-14-5-7-6Q-3-10 2-7Q8-9 10-3Q14 1 10 5Q11 10 6 9Q3 13-1 10Q-5 13-8 9Q-13 9-12 2Z', col, 1.3); this.s('M-8 1L-9 6M-3-2L-4 6M2-1L2 7M6 0L8 5', dark, 1.3); },
  guard(a, b, col, trim, w = 6.6, from = 0.3, to = 0.86) {
    const c = this.c, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, x0 = L * from, x1 = L * to, h = w / 2 + 0.9, e = h * 0.74;
    c.save(); c.translate(a.x, a.y); c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    /* wide at the knee, narrow at the ankle, round at both ends */
    c.beginPath(); c.moveTo(x0, -h); c.lineTo(x1, -e); c.quadraticCurveTo(x1 + 2, 0, x1, e); c.lineTo(x0, h); c.quadraticCurveTo(x0 - 4.5, 0, x0, -h); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = this.ink; c.lineWidth = 1.2; c.stroke();
    this.l(x0 + 2.4, -h + 1.1, x0 + 2.4, h - 1.1, trim, 2); this.l(x1 - 1.8, -e + 0.9, x1 - 1.8, e - 0.9, trim, 1.6);
    c.restore();
  },
  /* a cloak that streams behind and lies down on the sand. cut: 1 ragged hem. dots: spots on it. hem: a broad border */
  cloak(col, edge, o = {}) {
    const c = this.c, p = this.p, pose = this.pose, { sh } = pose, now = this.now, len = o.len || 62, t = now * 0.008 + p.idx, n = 6;
    const lift = p.g ? 0 : clamp(p.vy, -12, 12), back = (o.wide || 10) + Math.max(0, clamp(p.vx * p.f, -6, 10)) * 3 + (p.st === ST.DASH ? 20 : 0) + (p.g ? 0 : 6);
    const rag = (p.st === ST.KO && p.rag) || p.fall, side = pose.hip.x < sh.x ? -1 : 1, floor = rag ? GROUND + 3 : Math.abs(p.spin || 0) < 0.3 && p.ry != null ? GROUND - p.ry + 3 : 1e9;
    const F = [], B = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      let x = sh.x - 2 - back * k * k + Math.sin(t + i * 0.9) * 3 * k, y = sh.y + 1 + len * k - (back * 0.35 + lift * 0.8) * k * k;
      const over = this.p.ry > 200 || rag ? Math.max(0, y - floor) : Math.max(0, y - 2); y -= over; x += side * over * 0.9;
      F.push([x + 4, y]); B.push([x - 8 - (o.flare || 12) * k + Math.sin(t * 1.3 + i) * 2 * k, y - (over ? 7 : 3) * k]);
    }
    const hem = [F[n], B[n]], at = (q, k) => [mix(hem[0][0], hem[1][0], q), mix(hem[0][1], hem[1][1], q) + k];
    c.beginPath(); for (const q of F) c.lineTo(q[0], q[1]);
    if (o.cut) for (let i = 1; i < 6; i++) { const q = at(i / 6, i % 2 ? -7 : 1); c.lineTo(q[0], q[1]); }
    for (let i = n; i >= 0; i--) c.lineTo(B[i][0], B[i][1]);
    c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = this.ink; c.lineWidth = 1.6; c.stroke();
    if (o.hem) { const q = B.slice(1), e = [...q, at(0.05, -2)]; c.beginPath(); for (const r of e) c.lineTo(r[0] + 1.6, r[1] - 1); c.strokeStyle = o.hem; c.lineWidth = o.hemW || 3; c.stroke(); }
    c.strokeStyle = edge; c.lineWidth = 1.5; c.beginPath(); for (const q of [0.35, 0.68]) { c.moveTo(mix(F[1][0], B[1][0], q), mix(F[1][1], B[1][1], q)); c.lineTo(mix(F[n - 1][0], B[n - 1][0], q), mix(F[n - 1][1], B[n - 1][1], q)); } c.stroke();
    if (o.dots) for (let i = 1; i < n; i++) for (const q of [0.2, 0.52, 0.82]) if ((i + q * 10 | 0) % 2 || o.many) { const x = mix(F[i][0], B[i][0], q), y = mix(F[i][1], B[i][1], q); if (o.star) this.star(x, y, 3.4, i * 2 + q * 9, o.dots); else this.o(x, y, o.r || 1.5, o.dots, 0); }
    return F;
  },
  /* feathers spread behind the shoulders, in the torso space */
  wing(n, len, cols, a0, a1, w = 5, x = -3, y = 6) {
    const c = this.c, beat = Math.sin(this.now * 0.003) * 0.05;
    for (let i = 0; i < n; i++) {
      const q = n > 1 ? i / (n - 1) : 0, a = mix(a0, a1, q) + beat * (1 - q), l = len * (1 - 0.35 * q);
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -w * 0.3); c.quadraticCurveTo(l * 0.6, -w, l, 0); c.quadraticCurveTo(l * 0.6, w, 0, w * 0.3); c.closePath();
      c.fillStyle = cols[i % cols.length]; c.fill(); c.strokeStyle = this.ink; c.lineWidth = 1.1; c.stroke(); this.l(4, 0, l * 0.86, 0, 'rgba(255,255,255,0.45)', 1); c.restore();
    }
  },
  /* rays of a sun behind the head */
  rays(n, r0, r1, col, from = 0, to = TAU) {
    const c = this.c, t = this.now * 0.0004; c.fillStyle = col; c.strokeStyle = this.ink; c.lineWidth = 0.9; c.beginPath();
    for (let i = 0; i < n; i++) { const full = to - from > 6, a = from + (to - from) * (full ? i / n : i / (n - 1)) + (full ? t : 0), q = full ? 0.15 : (to - from) / n * 0.48, r = i % 2 ? r1 * 0.84 : r1; c.moveTo(Math.cos(a - q) * r0, Math.sin(a - q) * r0); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a + q) * r0, Math.sin(a + q) * r0); }
    c.fill(); c.stroke();
  },
  /* a hood over the whole head with an opening for the eyes */
  hood(col, slit) { const c = this.c; c.save(); c.beginPath(); c.arc(0, 0, 9.7, 0, TAU); c.clip(); c.fillStyle = col; c.fillRect(-11, -11, 22, 22); c.fillStyle = '#f3ead2'; c.beginPath(); c.roundRect(-2.5, -4.6, 17, 7, 3.2); c.fill(); if (slit) { c.strokeStyle = this.ink; c.lineWidth = 1.4; c.stroke(); } c.restore(); },
  eye(x, y, col, rgb) { this.glow(x, y, 6, rgb, 0.8); this.f(`M${x - 3} ${y - 1.6}L${x + 3} ${y - 0.4}L${x + 2.4} ${y + 1.4}L${x - 2} ${y + 1}Z`, col, 0); },
  /* a ribbon, feather or tail that moves: drawn afresh, not kept */
  tail(x0, y0, x1, y1, x2, y2, col, lw = 5) { const c = this.c; for (const [q, e] of [[this.ink, 2.2], [col, 0]]) { c.strokeStyle = q; c.lineWidth = lw + e; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke(); } },
  plume(col, d, lw = 5) { this.s(d, this.ink, lw + 2.2); this.s(d, col, lw); },
};

/* ----------------------------- weapons ----------------------------- */
const SK_TWIN = 'M2-2.3L31-2.3L37 1.6L2 2.2Z', SK_CLAY = 'M6-5.4L74-4.4L95 0L74 4.4L6 5.4Z', SK_GLAD = 'M2-5Q14-3.4 24-5.2L37-5L50 0L37 5L24 5.2Q14 3.4 2 5Z';
const SK_KHO = 'M2-2.6L16-2.6C18-15 35-14 38 4L33 6.5C30-5.5 23-5 21.5 2.6L2 2.6Z', SK_STICK = 'M70 1.9L74.5-1.6L84.5-19.5L79.5-21.5L69.5-2.2Z';
const skGrip = (a, b, col, wrap, w = 3.6) => { Z.b(a, 0, b, 0, col, w); for (let x = a + 1.5; x < b - 1; x += 2.6) Z.l(x, -w * 0.45, x + 1.3, w * 0.45, wrap, 0.9); };
/* a claymore's guard and pommel */
const skClay = (metal, grip, wrap, gem) => {
  Z.b(-28, 0, 5, 0, grip, 4.2); for (let x = -25; x < 3; x += 4) Z.l(x, -2, x + 2.2, 2, wrap, 1.1);
  Z.o(-32, 0, 5.4, Z.m(metal), 1.5); Z.gem(-32, 0, 2.4, gem);
};
const skStick = (shaft, tape, w = 3.4) => { Z.b(-40, 0, 72, 0, shaft, w, 2.2); Z.l(-40, 0, -33, 0, tape, w + 1); };
/* the shepherd's staff: shaft colour, binding */
const skStaff = (tail, col, bind, w = 3.2) => { const d = 'M34 0C52-1 53 17 41 17Q34 17 34 10'; for (const [q, e] of [[Z.ink, 2.4], [col, 0]]) { Z.l(-tail, 0, 34, 0, q, w + e); Z.s(d, q, w + e); } Z.l(-5, 0, 6, 0, bind, w + 0.4); };

/* which way is up on the screen, in the space that is being drawn now: smoke rises and the moon hangs, whatever he is doing */
const skLiubeiUp = () => { const m = Z.c.getTransform(), d = m.a * m.d - m.b * m.c || 1, x = m.c / d, y = -m.a / d, l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
/* solid puffs that leave x, y, drift by vx, vy, grow and shrink away */
const skLiubeiSmoke = (x, y, vx, vy, n, r, col, every = 2600) => {
  if (skFxOff.on || skinFlat) return;
  const c = Z.c, t = Z.now / every;
  for (const e of [1.2, 0]) {
    c.fillStyle = e ? Z.ink : col; c.beginPath();
    for (let i = 0; i < n; i++) { const q = (t + i / n) % 1, w = Math.sin(q * 7 + i) * 4 * q, l = Math.hypot(vx, vy) || 1, R = r * (0.45 + q) * Math.min(1, (1 - q) * 3), X = x + vx * q - vy / l * w, Y = y + vy * q + vx / l * w; if (R > 0.3) { c.moveTo(X + R + e, Y); c.arc(X, Y, R + e, 0, TAU); } }
    c.fill();
  }
};

const SKIN_WEAPON = {
  liubei: [null,
    /* the blade is still half in the bundle of straw it was smuggled in */
    { n: 'Last Straw', d() {
      Z.f(SK_TWIN, Z.m('silver'), 1.1); Z.l(17, -0.9, 30, -0.9, '#fff', 1);
      Z.f('M-11-3.4L-15-6L-11-1.4L-16-0.4L-11 1.4L-14 5.4L-9 3.4L7 4.4L14 7.4L11 3.2L16 2.6L12 0.4L17-2L11-2.4L14-7L7-4.4Z', '#e3bf62', 1.2); Z.s('M-9-1.4L9-2.2M-9 1L10 1.6', '#9a6c24', 1);
      Z.b(-2, -4, -2, 4, '#c0392b', 2.2, 1.6); Z.b(5.6, -4.6, 5.6, 4.6, '#c0392b', 2.2, 1.6); } },
    /* folded from one sheet, with a paper pinwheel for a guard */
    { n: 'Paper Cut', d() {
      Z.b(-10, 0, 0, 0, '#22345f', 3.6); Z.f('M2-2L8-6L13-3L19-6L24-3L30-5L37 1.6L28 4L2 3.4Z', '#fffdf4', 1.2); Z.f('M8-6L13-3L12 3.7L6 3.5ZM19-6L24-3L22 3.8L17 3.8ZM30-5L37 1.6L28 4Z', 'rgba(70,110,190,0.5)', 0); Z.s('M4 1.2L34 1.5', '#8b97b4', 0.9);
      const c = Z.c; c.save(); c.translate(4, 0); c.rotate(Z.now * 0.006); for (let i = 0; i < 4; i++) { Z.f('M0 0L0-10.4L7-5.6Z', i % 2 ? '#fffdf4' : '#e0483a', 1); c.rotate(Math.PI / 2); } Z.o(0, 0, 1.5, '#f0bc34', 0.8); c.restore(); } },
    /* an incense stick of bronze: it glows at the end and never burns down */
    { n: 'Slow Burn', d() {
      const [x, y] = skLiubeiUp(), g = 0.7 + 0.3 * Math.sin(Z.now * 0.005); skLiubeiSmoke(33, 0, x * 34, y * 34, 6, 3.6, '#e9e6ee', 1700);
      skGrip(-10, 0, '#23262c', '#e6b45a', 4); Z.f('M-2-6Q3-9 4-4L4 4Q3 9-2 6Q1 0-2-6Z', Z.m('bronze'), 1.1); Z.f('M3-3.6L29-3.4L37 1.6L28 3.6L3 3.2Z', Z.m('dark'), 1.2); Z.s('M7 0Q10-3 12 0T17 0T22 0', '#e6b45a', 1.3);
      Z.glow(32, 0, 13, '255,176,60', g); Z.f('M25-3.4L29-3.4L37 1.6L28 3.6L24 3.4L26 0Z', '#ffb13c', 0); Z.f('M28-2L30-1.6L35 1.6L28 2Z', '#fff3b8', 0); } },
    /* what was left over when he took the moon */
    { n: 'Moon Slivers', d() {
      Z.halo(9, 33, '170,205,255', 8, -2, -1); skGrip(-11, 0, '#1b2350', '#f6f1d0', 3.8); Z.tail(-11, 0, -16, 3, -19, 5 + Math.sin(Z.now * 0.008) * 3, '#d8402f', 2);
      Z.f('M0 5.6Q-3-5 6-8.6Q24-15 37 1.6Q22-6.4 11-1.4Q5 1.6 4 6Z', '#fdf8da', 1.3); Z.s('M3 1Q6-5 14-6.4Q24-7.6 31-2.6', '#d9cf9c', 1.3); Z.o(9, -6, 1.5, '#d9cf9c', 0); Z.o(18, -7.6, 1.1, '#d9cf9c', 0); Z.star(29, -5, 7, 1, '#fff'); Z.star(9, -8, 5, 3.4, '#fff'); } }],
  guanyu: [null,
    /* sheep shears, made for a very large sheep. They snip */
    { n: 'Big Shears', d() {
      const c = Z.c, a = 0.035 + 0.03 * Math.sin(Z.now * 0.004);
      for (const [q, w] of [[Z.ink, 6.4], ['#8f98a4', 3.6]]) Z.s('M12-5L-24-4.6Q-30-9-35-6Q-40 0-35 6Q-30 9-24 4.6L12 5', q, w);
      for (const d of [1, -1]) { c.save(); c.translate(8, 0); c.rotate(-d * a); c.scale(1, d); Z.f('M2-7.4L22-12L60-7L87-0.6L60 2L20 2L10-2.6L2-2.6Z', Z.m('silver'), 1.5); Z.s('M22-9.6L58-5.4L80-1.4', '#fff', 1.4); c.restore(); }
      Z.b(-18, 0, 4, 0, '#8a5a32', 7.4); for (let x = -16; x < 4; x += 4) Z.l(x, -3.6, x + 2, 3.6, '#d9a868', 1.2); for (const [x, y, r] of [[25, 9, 3.6], [30, 11, 3], [28, 6, 2.6]]) Z.o(x, y, r, '#fffaf0', 1); } },
    /* a pipe with an edge: the finger holes play by themselves */
    { n: 'High Note', d() {
      for (const d of [-1, 1]) { Z.b(4, 0, 11, d * 13, '#3a2418', 4.4); Z.f(`M7 ${d * 11}L14 ${d * 9}L21 ${d * 22}Q14 ${d * 27} 8 ${d * 24}Z`, '#3a2418', 1.4); Z.l(8, d * 13, 14.6, d * 11, '#fff6dc', 2.6); Z.s(`M9 ${d * 23.4}Q14 ${d * 25.6} 20 ${d * 21.6}`, '#f0bc34', 2.6); }
      Z.f('M5-5.4L74-4.4L95 0L74 4.4L5 5.4Z', Z.m('silver'), 1.5); Z.b(6, 0, 70, 0, '#3a2418', 4, 1); const n = (Z.now / 190 | 0) * 5 % 7;
      for (let i = 0; i < 7; i++) Z.o(15 + i * 8, 0, i === n ? 2.6 : 1.7, i === n ? '#ffe27a' : '#fff6dc', 0);
      Z.b(-28, 0, 4, 0, '#3a2418', 5); for (const x of [-26, -17, -8, 1]) Z.b(x, -2.4, x, 2.4, '#fff6dc', 2.4, 1); Z.f('M-28-3L-37-6.4Q-40 0-37 6.4L-28 3Z', '#fff6dc', 1.4);
      if (!skFxOff.on && !skinFlat) for (let i = 0; i < 2; i++) { const q = (Z.now * 0.0009 + i / 2) % 1, c = Z.c; c.save(); c.globalAlpha *= 1 - q; c.translate(22 + q * 30 + i * 22, -8 - q * 16); c.rotate(0.5); Z.b(2.4, 0, 2.4, -9, Z.ink, 1.4, 0); Z.l(2.4, -9, 6.4, -6.6, Z.ink, 1.8); Z.o(0, 0, 2.8, Z.ink, 0); c.restore(); } } },
    /* the key of the gate in Rome's wall. Rome would like it back */
    { n: 'Gate Key', d() {
      for (const [q, w] of [[Z.ink, 7.4], ['#c98c3e', 4.4]]) { Z.s('M-32-9A9 9 0 1 0-32 9A9 9 0 1 0-32-9Z', q, w); Z.l(-24, 0, 6, 0, q, w); }
      Z.s('M-38-7Q-42-3-41 2', '#f6d594', 1.6); for (let x = -20; x < 2; x += 5) Z.l(x, -2, x + 2.6, 2, '#6b3f12', 1.3);
      Z.f('M60 2L60 20L66 20L66 13L70 13L70 22L76 22L76 12L80 12L80 18L85 18L86 2Z', Z.m('bronze'), 1.5); Z.f('M6-5L76-4.6L95 0L76 4.6L6 5Z', Z.m('bronze'), 1.5); Z.l(14, -1.6, 78, -1.4, '#fff0c4', 1.5);
      for (const x of [5, 11]) Z.b(x, -8, x, 8, '#e0a850', 3.4); Z.b(58, -5, 58, 5, '#e0a850', 2.6); Z.shine(14, 84, 4, 2600); } },
    /* a blade of deep water, and something lives in it */
    { n: 'Deep Loch', d() {
      const c = Z.c, t = Z.now, q = (t * 0.00016) % 1, x = 22 + q * 50, up = Math.min(1, Math.sin(q * Math.PI) * 2.4);
      Z.halo(12, 86, '90,190,255', 13);
      /* the beast looks out, swims along and goes down again */
      c.save(); c.beginPath(); c.rect(0, -40, 100, 38); c.clip(); c.translate(x, 18 - 18 * up);
      for (const i of [1, 2, 3]) Z.o(-4 - i * 8.6, 0.6 + i + Math.sin(t * 0.006 - i) * 1.4, 5.6 - i * 0.7, '#2f7a5c', 1.4);
      for (const [k, w] of [[Z.ink, 6.4], ['#2f7a5c', 3.8]]) Z.s('M0 2Q6-6 3-13Q2-18 7-18.4L11-17', k, w); Z.o(6.6, -19, 1, '#fffbe0', 0); c.restore();
      const W = 'M6-7L30-6L44-7L74-5.6L95 0L74 5.6L44 7L30 6L6 7Z'; Z.f(W, '#1d5f9e', 1.6); c.save(); c.clip(Z.path(W));
      for (const [y, col, v, w] of [[-3.4, '#d8f4ff', 0.02, 1.6], [0.4, '#6fc0ea', 0.013, 1.8], [4, '#123f74', 0.008, 2.4]]) { c.save(); c.translate((t * v) % 16 - 16, y); Z.s('M0 0Q4-3 8 0T16 0T24 0T32 0T40 0T48 0T56 0T64 0T72 0T80 0T88 0T96 0T104 0T112 0', col, w); c.restore(); } c.restore();
      skClay('gold', '#4a2f5c', '#e3b6ff', '#6fd0ff'); for (const d of [-1, 1]) { Z.f(`M3 ${d * 2}L10 ${d * 4}L13 ${d * 12}L20 ${d * 17}L15 ${d * 19}L14 ${d * 25}L9 ${d * 20}L4 ${d * 13}Z`, Z.m('gold'), 1.4); Z.gem(11, d * 16, 2.4, '#6fd0ff'); }
      Z.star(90, 0, 8, 2, '#fff'); } }],
  zhangfei: [null,
    { n: 'Black Iron', d() {
      Z.b(-11, 0, 29, 0, '#5c2f1c', 3.6, 1.8); Z.l(-11, 0, -7, 0, '#d8dee6', 4.6); Z.f('M20-3.6L29-3.6Q32 5 34 14Q23 18.5 14 13Q20 9 20 2Z', Z.m('dark'), 1.4); Z.s('M16 13.4Q24 16.6 33 13.4', '#f2f6fa', 2); Z.s('M25 0L27 8M23 8L29 7', '#d8dee6', 1.3); } },
    { n: 'Wolf Jaw', d() {
      Z.b(-12, 0, 29, 0, Z.m('bone'), 3.8, 2); for (const x of [-6, 0, 6, 12]) Z.l(x, -2, x, 2, '#8a6a3c', 1.2); Z.s('M-12 0L-17 5M-12 0L-18 1', '#3f6f96', 2.2);
      Z.f('M18-6L30-5L34 14L30 12.4L28.4 16.6L25.6 13.8L23.4 17.4L21 13.6L17.4 16L14 11Q20 8 18-6Z', Z.m('bone'), 1.4); Z.o(26, 1.4, 2.4, '#2c6f9c', 1); Z.s('M21-3L19 5', '#8a6a3c', 1.3); } },
    { n: 'Rune Twin', d() {
      Z.b(-12, 0, 33, 0, '#2c2630', 4, 2); Z.o(-12, 0, 3, Z.m('gold'), 1); for (const x of [-4, 3, 10]) Z.l(x, 0, x + 3, 0, '#eab52e', 4.4);
      Z.f('M19-3L29-3Q32 5 35 14Q23 19 13 13Q20 9 19 2Z', Z.m('steel'), 1.4); Z.f('M19 3L29 3Q31-4 33-12Q23-16.5 14-11.5Q20-8 19-2Z', Z.m('steel'), 1.4); Z.f('M18-3.6L30-3.6L30 3.6L18 3.6Z', Z.m('gold'), 1.1);
      Z.s('M21 7L23 13M23 9L26 8M27 6L28 13M21-6L23-11M27-6L27-11M27-8L30-10', '#2f8fd0', 1.4); Z.s('M15 13.2Q24 17 34 13.6M16-11.6Q24-14.6 32-11.8', '#fff', 1.2); } },
    { n: 'Thunder Ice', d() {
      Z.glow(25, 4, 30, '130,215,255', 0.8); Z.b(-13, 0, 34, 0, '#1c3a66', 4.2, 2); for (const x of [-8, -1, 6]) Z.l(x, 0, x + 2.4, 0, '#f4cf5a', 4.8); Z.gem(-13, 0, 3.2, '#8fe2ff');
      Z.f('M18-3L24-9L30-3L34 2L31 5L35 14L30 13L27 19L22 14.6L17 18L17 13L12 11L20 7Z', Z.m('ice'), 1.4); Z.s('M30-2L24 6L28 13M24 6L18 11M22-4L24 6', '#fff', 1.3);
      if (!skFxOff.on) { const q = Math.floor(Z.now / 70) % 9; if (q < 5) { const d = ['M30-4L36-8L33-11L40-17', 'M33 14L39 15L37 19L43 22', 'M18 14L13 19L15 22L8 26', 'M24-8L22-14L26-16L23-23', 'M34 4L40 3L41 7L48 5'][q]; Z.s(d, 'rgba(60,140,240,0.6)', 4.4); Z.s(d, '#f4fdff', 1.8); } } } }],
  /* the Reveler's hand wraps. The last strokes of each are the knuckles */
  drunkfei: [null,
    { n: 'Bronze Fists', d() { Z.b(-15, 0, -2, 0, '#7d3f22', 6.4, 2.2); for (const x of [-13, -8]) Z.l(x, -3, x, 3, '#e8c15a', 2); Z.f('M-4-6.6L5-7Q10-4 10 0Q10 4 5 7L-4 6.6Z', Z.m('bronze'), 1.3); for (const y of [-4, 0, 4]) Z.o(7.6, y, 1.9, '#ffe9a8', 0.8); } },
    { n: 'Thorn Vines', d() {
      Z.b(-15, 0, -2, 0, '#6b4424', 6.4, 2.2); Z.f('M-4-6.6L6-6.8Q10 0 6 6.8L-4 6.6Z', '#8a5a32', 1.3); Z.s('M-15-3Q-11 5-7-2T1 3T7-4', '#2c5c22', 3.4); Z.s('M-15-3Q-11 5-7-2T1 3T7-4', '#67b84a', 2);
      for (const y of [-5, 0, 5]) Z.f(`M6 ${y - 2}L13 ${y}L6 ${y + 2}Z`, Z.m('bone'), 1); for (const [x, y] of [[-9, -5], [-7, -3.6], [-10, -2.6]]) Z.o(x, y, 1.9, '#7a3fb0', 0.7); } },
    { n: 'Lion Heads', d() {
      Z.b(-16, 0, -4, 0, '#7a2418', 6.8, 2.4); for (const x of [-14, -9]) Z.l(x, -4, x, 4, '#eab52e', 2.4);
      Z.f('M-6-6L-8-10L-3-8.6L-1-11.6L3-8.8L7-10L8-5L13-3L12 3L9 4L11 7L5 10L1 8.4L-2 11L-4 8L-8 9L-6 5L-9 1Z', '#a85a1c', 1.3); Z.f('M-3-5L5-6L11-2L12 1.6L6 2.6L11 5L5 7L-3 5Z', Z.m('gold'), 1.2); Z.o(4, -2.6, 1.3, '#2a1a10', 0); Z.l(7, 2.8, 10, 3.6, '#fff', 1.4); } },
    { n: 'Golden Touch', d() {
      Z.glow(3, 0, 23, '255,205,70', 0.75); Z.b(-17, 0, -3, 0, Z.m('gold'), 8, 2.4); for (const [x, q] of [[-14, '#8e3fd0'], [-9, '#2fb58a'], [-4.6, '#8e3fd0']]) Z.gem(x, 0, 2.2, q);
      Z.f('M-5-8L5-8.6Q12-6 12 0Q12 6 5 8.6L-5 8Z', Z.m('sun'), 1.4); for (const [y, q] of [[-5.2, '#2f8fe0'], [0, '#8e3fd0'], [5.2, '#2fb58a']]) Z.gem(9, y, 2.6, q); Z.s('M-2-5Q3-2-2 0T-2 5', '#9c6612', 1.2); Z.star(5, -7, 7, 0); Z.star(-12, 4, 6, 2.4); } }],
  caocao: [null,
    { n: 'Supper', d() { /* the cook has found a spit: onion, sausage, bread */
      skGrip(-9, -1, '#7a4a26', '#d8b070', 4); Z.o(-11, 0, 3.6, '#a9743c', 1.1); Z.f('M-1.5-7L2.6-6L2.6 6L-1.5 7Z', '#a9743c', 1.1); Z.f(SK_GLAD, Z.m('steel'), 1.2);
      Z.f('M6 0Q6-7.6 11-7.6Q16.4-7 17 0Q16.4 7 11 7.6Q6 7.6 6 0Z', '#b777b0', 1.3); Z.s('M11-7Q8 0 11 7M11-7Q15 0 11 7', '#f3dcee', 1.1);
      Z.f('M18-8Q22-10.6 24.6-7L26 6Q24 10.4 19.6 8Z', '#a64a24', 1.3); Z.s('M20.4-5L23.4-6M21-0.4L24-1.4M21.4 4.4L24.4 3.4', '#f0a860', 1.4);
      Z.f('M27 0Q27-8.6 33-8.6Q39 -8 39 0Q39 8 33 8.6Q27 8.6 27 0Z', '#e0a04a', 1.3); Z.s('M33-7L33 7M28.4 0L37.6 0', '#8a521c', 1.3); Z.l(30, -5, 31.6, -6, '#f8dc9c', 1.4);
      if (!skFxOff.on && !skinFlat) for (let i = 0; i < 2; i++) { const q = (Z.now * 0.0007 + i * 0.5) % 1; Z.l(14 + i * 14, -11 - q * 8, 16 + i * 14 + Math.sin(q * 6) * 2, -14 - q * 9, `rgba(255,255,255,${0.7 * (1 - q)})`, 2); } } },
    { n: 'Frozen Stiff', d() { /* it will not come out of the ice, so he swings the ice. A thistle got in too */
      skGrip(-9, -1, '#8a5a34', '#f4efe2', 4.4); Z.o(-11.5, 0, 3.8, Z.m('bronze'), 1.1);
      Z.f('M1-6.4L9-9L16-7L26-9.6L36-6L50 0L38 7L30 5.8L21 9L13 6.4L7 8.6L1 6.4Z', Z.m('ice'), 1.4);
      Z.f('M4-3.4L34-3L44 0L34 3L4 3.4Z', '#6d8fa8', 0); Z.l(6, 0, 38, 0, '#c9dbe6', 1.2);
      Z.l(13, 3, 22, -1, '#2f7a4a', 2); Z.o(24, -2, 3.2, '#3f8f58', 0.8); Z.f('M24.6-5L31-7.6L29.6-4L33-2L29.4-0.6L30 2.6L25.6 1Z', '#b04fd0', 0.8);
      Z.s('M9-7.4L12-4L10-1M34-5L37-2M16 6L19 3', '#fff', 1.4); Z.f('M-2-7.4L3-7.4L3 7.4L-2 7.4Z', Z.m('bronze'), 1.1); Z.f('M-2.6 7L3.4 7L1.6 13L0.4 8.6L-1 11Z', Z.m('ice'), 0.9); Z.star(40, -2, 6, 1); } },
    { n: 'Snapper', d() { /* a tortoise that has got hold of a sword and will not let go */
      Z.f('M-17 0Q-17-7-11-7.4Q-5-7-5 0Q-5 7-11 7.4Q-17 7-17 0Z', Z.m('bronze'), 1.3); Z.s('M-14-3L-11-5L-8-3L-8 3L-11 5L-14 3Z', '#5a3a12', 1.2);
      Z.b(-5, 0, 3, 0, '#7f9a3c', 5); Z.s('M-3-2L-3 2M0-2.2L0 2.2', '#4c6420', 1.2);
      Z.f(SK_GLAD, Z.m('silver'), 1.3); Z.s('M20 0L43 0', '#8f98a4', 1.5);
      const j = 0.05 + 0.09 * Math.max(0, Math.sin(Z.now * 0.005));
      at(Z.c, 1, 1, j, () => Z.f('M-1 1L17 1.4Q15 7.6 7 8Q0 8-1 1Z', '#93ad4c', 1.3));
      at(Z.c, 1, 0, -j, () => { Z.f('M-2 0Q-2-9 7-9.4Q16-9 20-2.4L20.6 3L16.4 0.4Z', '#93ad4c', 1.4); Z.f('M14.6-7Q19-4.6 20-2.4L20.6 3L16.4 0.4Z', '#e8d08a', 0.9); Z.o(8.6, -5, 2.4, '#ffd548', 0.9); Z.o(9.2, -4.8, 1.1, Z.ink, 0); Z.l(6, -7.4, 11.4, -6.4, Z.ink, 1.6); });
    } },
    { n: 'The Verdict', d() { /* the emperor's hand. The thumb cannot make up its mind */
      Z.halo(16, 44, '255,206,74', 13); skGrip(-11, -2, '#5c2180', '#f4cf5a', 4.4); Z.o(-13.5, 0, 4.2, Z.m('sun'), 1.2); Z.gem(-13.5, 0, 2.1, '#8e4fe0');
      Z.f('M8-5.6Q16-4 24-6.2L37-6L50 0L37 6L24 6.2Q16 4 8 5.6Z', Z.m('silver'), 1.4); Z.l(14, 0, 42, 0, '#eab52e', 2); Z.s('M20-3.2L23 0L20 3.2M27-3.4L30 0L27 3.4', '#b8680f', 1.3);
      const c = Z.c, q = Math.cos(Z.now * 0.0016), y = Math.sign(q) * Math.min(1, Math.abs(q) * 2.4);
      at(c, 5, 0, 0, () => { c.scale(1, y || 0.01); Z.f('M-3.4 0L-3-13Q-2.4-17 0.8-17Q4-16.6 4-13L4.4 0Z', Z.m('gold'), 1.2); });
      Z.f('M-4-4Q-4-8 0-8L10-8Q14-8 14-5.6L14 6Q14 8.4 10 8.4L0 8.4Q-4 8-4 4Z', Z.m('gold'), 1.4); Z.s('M4-4L14-4M4 0L14 0M4 4L14 4M4-7Q2 0 4 7.6', '#8a5a14', 1.4); Z.f('M-6-6L-2-7L-2 7L-6 6Z', '#f7f0df', 1.1);
      Z.shine(16, 44, 5); Z.star(45, 0, 9, 1); } }],
  zhaoyun: [null,
    { n: 'Bent Reed', d() { /* river reeds tied in the shape of the real thing, a thin copper edge on them */
      const d = 'M-9 0L15 0C17-13 33-13 35.4 1'; Z.s(d, Z.ink, 8.2); Z.s(d, '#5f9a3c', 5.8); Z.s('M-9-1.4L14-1.4C16-14.4 34-14.6 36.6 0', '#a8d05c', 1.6); Z.s('M-9 1.6L16.4 1.6C18-10 31-10.6 33.6 1', '#2f6a2c', 1.1);
      Z.s('M18-9C22-15.6 35-14 38.4 1', '#e09a4a', 2); for (const x of [-7, 3, 12]) Z.b(x, -3, x, 3, '#f1e3bd', 2, 1.4);
      Z.f('M33 0L38 0L42 7L39 6L38 10L35.6 6.6L32.6 10L32 6L28 6.6Z', '#cfe07a', 1.1); } },
    { n: 'Nine Lives', d() { /* the paw of a tomb cat. It has landed on its feet every time so far */
      const w = skinHand && skinHand.look, m = w ? '#f4efe2' : '#23232c', d = 'M0 0L14 0C16-11 28-13 32-4';
      skGrip(-9, 0, '#1f8f96', '#f4d878', 4.4); Z.o(-11, 0, 3.4, Z.m('gold'), 1); Z.s(d, Z.ink, 9.6); Z.s(d, w ? Z.ink : '#e8b42c', 8.2); Z.s(d, m, 6.6);
      Z.f('M33.6 2L37.6 1L39 8L35 5ZM29.6 3L33 3.4L33 9.6L29.6 6ZM25.6 1L29 3L27 8L25 4.6Z', '#fff8e0', 1);
      Z.f('M25-3Q24-11 32-11Q39.4-10 39-2Q39 4 36 3.4Q34 6 31 4.4Q28 6 27 3Q24.6 2 25-3Z', m, 1.3); if (!w) Z.s('M27-7Q31-11 36-7.6', '#e8b42c', 1.3); Z.s('M30 0.6L30.4 3.4M34.4 0L34.8 3', w ? Z.ink : '#e8b42c', 1.1);
      for (const x of [3, 8]) Z.b(x, -4, x, 4, '#f0b92e', 2.4, 1.4); } },
    { n: 'Sun Catch', d() { /* the hook carries a small sun, and it rolls */
      Z.glow(27, 1, 19, '255,196,60', 0.9); skGrip(-10, 1, '#16181f', '#e8b42c', 4.4); Z.f('M-10-4L-15-6L-13 0L-15 6L-10 4Z', Z.m('gold'), 1.1);
      Z.f('M2-3.4L15-3.4L15.6-9L19.6-8.4L20.6-13.4L25-11.8L28-15.6L30.4-11.4L35.4-11L35-6L39-3.4L38 4L33.6 6.5C31-6.4 24-5.6 22 3.4L2 3.4Z', '#128e94', 1.5); Z.s('M4-1L16-1C19-9.6 32-11 35.4 1', '#7af0dc', 1.8); for (const x of [5, 9, 13]) Z.l(x, -3, x, 3, '#eab52e', 1.5);
      skZhaoyunSun(27.6, 1.8, 5.8, Z.now * 0.003); } },
    { n: 'Eye of the Sun', d() { /* what he came to Rome for. It looks about, and it blinks */
      const c = Z.c, t = Z.now; Z.glow(27, -3, 32, '255,196,60', 0.9); Z.fire(15, 39, -11, 12, ['rgba(255,150,30,0.75)', 'rgba(255,240,160,0.95)'], 4);
      skGrip(-11, 1, '#1f5fb5', '#f4cf5a', 4.6); Z.f('M-11-3.6L-18-7L-15-2L-19 0L-15 2L-18 7L-11 3.6Z', Z.m('sun'), 1.1); Z.f('M4 0L3-5Q0-12-8-11Q-5-8-5-6Q-2-6-2-2L-2 2Q-2 6-5 6Q-5 8-8 11Q0 12 3 5Z', '#1f8fd0', 1.1);
      Z.f('M2-4L14-4C15-19 37-17 39 4L33 6.5C30-3.4 25-3 22.6 4L2 4Z', Z.m('sun'), 1.5); Z.s('M17-7C20-14.4 34-13.6 37 1', '#fff', 1.6);
      at(c, 27, -1, 0, () => { Z.rays(10, 8, 12.4, '#ffd548'); Z.o(0, 0, 8.4, Z.m('sun'), 1.3); if (t % 2900 < 150) Z.l(-6, 0, 6, 0, '#12396e', 2.2); else { Z.f('M-6.6 0Q0-6.4 6.6 0Q0 5.4-6.6 0Z', '#fff', 1.1); Z.o(Math.sin(t * 0.0013) * 2.6, -0.4, 2.5, '#12539a', 0); } Z.s('M-6.6-2.4Q0-8 6.6-2.4', '#12396e', 1.3); });
      Z.star(10, 0, 6, 0.6); } }],
  /* David: d draws the staff (Z.foot: how much of it is below the hand), the rest colours his sling */
  huangzhong: [null,
    { n: 'Olive Wood', cord: '#7fb0e8', hide: '#2f5fb8', stone: '#e4ddcf', d() { skStaff(Z.foot, '#c9a25a', '#2f5fb8'); for (const x of [12, 18, 24]) Z.l(x, -1.8, x + 2, 1.8, '#7a5a24', 1.2); Z.f('M30-2Q27-8 22-7Q25-3 30-2Z', '#7d9a3a', 0.9); } },
    { n: 'Almond Branch', cord: '#f2d8e0', hide: '#b0607c', stone: '#f6efe8', d() {
      skStaff(Z.foot, '#8a5a3c', '#f2d8e0', 3.6); Z.s('M14 0Q16-6 21-7M26 0Q28 5 25 8M-24 0Q-22 5-18 5', '#6b4028', 1.8); for (const [x, y] of [[21, -7], [25, 8], [46, 3], [42, 17], [-18, 5], [33, -2]]) { for (let i = 0; i < 5; i++) Z.o(x + Math.cos(i * 1.257) * 2.1, y + Math.sin(i * 1.257) * 2.1, 1.5, '#ffd9e6', 0.5); Z.o(x, y, 1.1, '#d04a7c', 0); } } },
    { n: 'Ram Horn', cord: '#e8bd48', hide: '#6b2f20', stone: '#e8bd48', d() {
      Z.b(-Z.foot, 0, 32, 0, '#4a2c1c', 4, 2.4); for (const x of [-22, 12, 20]) Z.l(x, 0, x + 3, 0, '#eab52e', 5); Z.l(-6, 0, 7, 0, '#a83a24', 4.6);
      Z.f('M29-5C50-9 60 8 49 18C41 25 29 18 33 10C35 6 41 8 40 12C45 10 45 3 30 4Z', Z.m('bone', 1), 1.6); Z.s('M36-5L36 1M43-3L41 4M49 2L45 7M51 9L46 10M48 16L44 13M41 19L40 14', '#8a6f3c', 1.4); Z.f('M27-5L31-5L31 5L27 5Z', Z.m('gold'), 1.1); } },
    { n: 'Morning Star', cord: '#fff0b0', hide: '#2f5fd0', stone: '#fff3a8', light: '255,232,140', d() {
      Z.glow(42, 8, 30, '255,226,120', 0.9); skStaff(Z.foot, Z.m('gold'), '#2450b8', 4.2); for (const x of [-26, -14, 14, 24]) Z.gem(x, 0, 2.3, '#3f8ae8');
      const c = Z.c, t = Z.now * 0.0012; c.save(); c.translate(42, 8); c.rotate(t); c.beginPath(); for (let i = 0; i < 12; i++) { const r = i % 2 ? 4 : 10, a = i * TAU / 12; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fillStyle = '#fff8cc'; c.fill(); c.strokeStyle = '#a86c14'; c.lineWidth = 1.2; c.stroke(); c.restore(); Z.o(42, 8, 2.6, '#fff', 0); Z.star(20, -4, 7, 1.4); Z.star(-16, 4, 6, 3.6); } }],
  enforcer: [null,
    { n: 'Black Ice', d() { skStick('#23262e', '#f4f4f0'); Z.l(8, 0, 20, 0, '#c8102e', 3.8); Z.l(24, 0, 46, 0, '#8fd8f2', 1.4); Z.f(SK_STICK, '#f4f4f0', 1.2); Z.l(75, -6.5, 80.5, -17, '#c8102e', 1.8); } },
    { n: 'Maple', d() {
      skStick('#c8552c', '#ffe3b0', 4); Z.s('M-30-1Q-10 1.6 6-1T40 1T68-1', '#7a2a14', 1.1); Z.l(8, 0, 20, 0, '#f4f4f0', 4.4); Z.f('M70 2.4L75-1L86-19L79-23L68.6-2.4Z', '#e8a03c', 1.4); Z.l(74, -5, 81, -18, '#fff0c8', 1.6);
      for (const [x, y, s] of [[34, 0, 5.4], [54, 0, 5]]) { const c = Z.c; c.beginPath(); MAPLE.forEach(([a, b]) => c.lineTo(x + b * s, y + a * s)); for (let i = MAPLE.length - 1; i >= 0; i--) c.lineTo(x + MAPLE[i][1] * s, y - MAPLE[i][0] * s); c.closePath(); c.fillStyle = '#fff0c8'; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 0.9; c.stroke(); } } },
    { n: 'Sawmill', d() {
      skStick(Z.m('steel'), '#c8102e', 4); for (const x of [-26, -6, 24, 50]) Z.b(x, 0, x + 4, 0, '#f0b83a', 5.4, 1.4); Z.l(6, 0, 18, 0, '#23262e', 5);
      Z.f('M69 3L75-1L77-2L80-1.4L79.4-6L83.4-6L82-10.6L86-11L84.4-15.4L88-16.6L85-20.6L79-23.4L68-3Z', Z.m('silver'), 1.4); Z.l(73, -4, 81, -19, '#7f8994', 1.4); for (const [x, y] of [[74.6, -5.6], [78, -12]]) Z.o(x, y, 1.4, '#f0b83a', 0.8); } },
    { n: 'Polar Crown', d() {
      Z.halo(20, 70, '120,220,255', 10); Z.glow(80, -12, 22, '150,230,255', 1); skStick(Z.m('ice'), Z.m('gold'), 4.6); for (const x of [-20, 22, 44, 62]) { Z.f(`M${x}-3.4L${x + 3}-8L${x + 6}-3.4Z`, '#dff8ff', 1); Z.b(x, 0, x + 5, 0, '#eab52e', 5, 1.4); } Z.l(4, 0, 17, 0, '#c8102e', 5);
      Z.f('M68 3L75-1L83-4L81-8L88-10L85-14L90-18L84-20L80-25L77-20L68-3Z', Z.m('ice', 1), 1.4); Z.s('M73-3L82-20M77-10L84-11', '#fff', 1.4); Z.shine(-14, 66, 3); Z.star(86, -17, 9, 0); Z.star(30, -5, 6, 2); } }],
  matador: [null,
    { n: 'Toledo', d() { skGrip(-9, 0, '#2a2028', '#e8c15a', 3.4); Z.s('M0 5Q-9 10-11 1', Z.ink, 3.8); Z.s('M0 5Q-9 10-11 1', '#dbe2ea', 2.2); Z.b(0.5, -6.4, 0.5, 6.4, '#dbe2ea', 2.8); Z.f('M2-2.8L42-1.8L51 1.6L42 2L2 2.8Z', Z.m('blue'), 1.2); Z.l(6, 0, 36, 0, '#f4d878', 1.2); } },
    { n: 'Rose Hilt', d() {
      skGrip(-9, 0, '#2f7a3c', '#bfe0a0', 3.6); Z.s('M0 5Q-10 12-12 1', Z.ink, 4); Z.s('M0 5Q-10 12-12 1', '#4f9a48', 2.4); Z.f('M-7 8L-12 11L-6 12Z', '#4f9a48', 0.9); Z.f('M3-3.2L42-2L51 1.6L42 2.4L3 3.2Z', Z.m('silver'), 1.2); Z.s('M12 0Q16-2 20 0T28 0T36 0', '#d0307e', 1.2);
      for (const [x, y, r, q] of [[1, 0, 6.2, '#c81e50'], [0, -1, 4.2, '#ee5a86'], [1, 0, 2, '#ffc0d2']]) Z.o(x, y, r, q, r > 5 ? 1.2 : 0.7); } },
    { n: 'Bull Horn', d() {
      skGrip(-10, 0, '#5c1a1a', '#f0d38a', 4); Z.o(-11.5, 0, 3, Z.m('gold'), 1); Z.f('M3-4L22-5.4L36-4L51 1.6L38 2.6L22 2L3 4Z', Z.m('bone'), 1.4); Z.f('M36-4L51 1.6L38 2.6Z', '#2a2024', 1); Z.l(8, -1.6, 32, -2.4, '#fff', 1.4);
      Z.f('M4-3L3 3Q0 6-2 4L-2-4Q0-6 4-3Z', '#3a2422', 1.1); Z.f('M1-4Q0-12 9-14Q6-8 4-4ZM1 4Q0 12 9 14Q6 8 4 4Z', Z.m('gold'), 1.1); } },
    { n: 'Sevilla Gold', d() {
      Z.halo(8, 46, '255,190,90', 10); skGrip(-11, 0, '#6a2a8a', '#ffe08a', 4); Z.gem(-13, 0, 3, '#e0508e');
      Z.f('M2-4L14-3L17-4.6L40-2.6L51 1.6L40 3L17 4L14 3L2 4Z', Z.m('sun'), 1.3); Z.l(8, 0, 42, 0.6, '#fff', 1.5);
      for (const d of [-1, 1]) for (const [x, y] of [[-7, 9], [-1, 12], [5, 9]]) { Z.l(0, 0, x, d * y, Z.ink, 4); Z.l(0, 0, x, d * y, '#ffd548', 2.2); Z.o(x, d * y, 2, '#e0508e', 0.9); }
      Z.o(0, 0, 4.4, Z.m('gold'), 1.2); Z.gem(0, 0, 2.4, '#e0508e'); Z.shine(8, 46, 3);
      if (!skFxOff.on) for (let i = 0; i < 4; i++) { const q = (Z.now * 0.0006 + i / 4) % 1, c = Z.c, a = c.globalAlpha; c.globalAlpha = a * (1 - q); c.save(); c.translate(44 - q * 46, Math.sin(q * 7 + i) * 8 - 4); c.rotate(q * 8 + i); c.beginPath(); c.ellipse(0, 0, 2.9, 1.7, 0, 0, TAU); c.fillStyle = i % 2 ? '#f0709c' : '#ffd0dc'; c.fill(); c.restore(); c.globalAlpha = a; } } }],
  calavera: [null,
    { n: 'Painted Club', d() { Z.b(-9, 0, 5, 0, '#2a8f8a', 3.6); for (const q of [-1, 1]) for (let x = 9.5; x < 32; x += 6.3) Z.f(`M${x} ${q * 4}L${x + 0.6} ${q * 9}L${x + 5.6} ${q * 9}L${x + 6.2} ${q * 4}Z`, '#1b1d26', 0.6); Z.f('M4-2.4L8-4.8L36-4.8L36 4.8L8 4.8L4 2.4Z', '#d8402f', 1.3); Z.s('M10 2.4L14-2.4L18 2.4L22-2.4L26 2.4L30-2.4L34 2.4', '#ffd24a', 1.8); } },
    { n: 'Jade Teeth', d() {
      skGrip(-10, 5, '#6b3d1e', '#f1e6cf', 4); Z.o(-11, 0, 3, Z.m('jade'), 1); for (const q of [-1, 1]) for (let x = 8; x < 33; x += 7) Z.f(`M${x} ${q * 4}L${x + 3.5} ${q * 10}L${x + 7} ${q * 4}Z`, Z.m('jade'), 1);
      Z.f('M4-3L8-5L36-5Q39 0 36 5L8 5L4 3Z', '#e6cf9a', 1.4); Z.s('M12-2L16-2L16 2L20 2L20-2L24-2L24 2L28 2L28-2L32-2', '#14603f', 1.6); } },
    { n: 'Night Jaguar', d() {
      skGrip(-10, 4, '#e0912c', '#2a1c14', 4.2); for (const q of [-1, 1]) for (let x = 7; x < 30; x += 5.6) Z.f(`M${x} ${q * 4.6}L${x + 2} ${q * 10}L${x + 5.6} ${q * 8.6}L${x + 5.6} ${q * 4.6}Z`, Z.m('glass'), 1);
      Z.f('M3-3.4L8-5.6L26-6L30-10L32-5.6L38-3L37 2L32 6L8 5.6L3 3.4Z', '#eba43c', 1.4); for (const [x, y] of [[10, -2], [14, 2.4], [18, -2.4], [22, 2.2], [26, -2.6]]) { Z.o(x, y, 1.7, '#3a2014', 0); Z.o(x, y, 0.7, '#eba43c', 0); } Z.o(32, -2, 1.5, '#4fe0a0', 0.8); Z.f('M38 0L33 1.4L34 4L36.6 2Z', '#fff', 0.7); } },
    { n: 'Marigold Fire', d() {
      Z.halo(8, 34, '255,170,40', 14); Z.fire(6, 37, -7, 13, ['rgba(255,140,24,0.8)', 'rgba(255,236,140,0.95)'], 5); skGrip(-11, 4, '#1d7a80', '#ffd24a', 4.4); Z.gem(-12.5, 0, 3.2, '#35c8b8');
      for (const q of [-1, 1]) for (let x = 7; x < 32; x += 6) Z.f(`M${x} ${q * 4.6}L${x + 3} ${q * 10.6}L${x + 6} ${q * 4.6}Z`, Z.m('violet'), 1);
      Z.f('M3-3.4L8-6L36-6Q40 0 36 6L8 6L3 3.4Z', Z.m('sun'), 1.4); drawMarigold(Z.c, 31, 0, 4.6, '#f39a1e', Z.ink); Z.o(14, 0, 4, '#fffdf6', 1); Z.o(12.8, -1, 1, '#17131a', 0); Z.o(15.4, -1, 1, '#17131a', 0); Z.s('M12 2L16 2', '#17131a', 0.9); Z.gem(22, 0, 2.4, '#35c8b8'); Z.star(26, -6, 7, 1); } }],
};

/* ----------------------------- outfits ----------------------------- */
/* what the usual clothes are dyed with: m cloth, t trim, x extra. The rest of the hero's wardrobe table stays as it is */
const SKIN_DYE = {
  liubei: (m, t) => ({ body: m, accent: t, hood: m }),
  guanyu: (m, t, x) => ({ body: m, kilt: m, band: x, line: t, sash: t, sashLine: m, bonnet: m, check: t, toorie: t }),
  zhangfei: (m, t, x) => ({ body: m, strap: x, cap: t, brim: x }),
  drunkfei: (m, t, x) => ({ body: m, accent: t, chiton: m, hem: t, robe: m, fold: x, trim: t }),
  caocao: (m, t, x) => ({ body: m, tunic: x, cape: m, capeEdge: x, crest: m, crestLine: 'rgba(20,10,10,0.5)' }),
  zhaoyun: (m, t, x) => ({ body: m, accent: t, kilt: m, cloth: m, bracer: x }),
  huangzhong: (m, t, x) => ({ body: m, accent: t, tunic: m, hem: t, band: t, belt: x }),
  enforcer: (m, t, x) => ({ body: m, accent: m, trim: t, shell: t, shellLine: m, glove: x }),
  matador: (m, t, x) => ({ body: m, accent: t, suit: m, trim: t, sash: x, cape: x }),
  calavera: (m, t, x) => ({ body: m, accent: t, coat: m, trim: t, sash: x, crown: t }),
};
/* his face and hair, where his wardrobe has colours for them */
const skReveler = () => { const c = Z.c, w = Z.w; if (!w.skin) return; c.save(); c.beginPath(); c.arc(0, 0, 9.6, 0, TAU); c.clip(); c.fillStyle = w.skin; c.fillRect(-11, -11, 22, 22); c.restore(); for (let i = 0; i < 5; i++) Z.o(Math.cos(2.5 + i * 0.34) * 10.5, Math.sin(2.5 + i * 0.34) * 10.5, 4, w.hair, 1.1); };
const skMail = () => { Z.plate('#8f98a4'); Z.s('M-6 5L6 5M-6.6 10L6.6 10M-6.6 15L6.6 15M-6.4 20L6.4 20M-6 25L6 25M-5.6 30L5.6 30', '#5c646e', 1.4); };
const skScales = (fill, line, y0 = 4) => { Z.plate(fill); for (let y = y0; y < 33; y += 5) Z.s(`M-6.4 ${y}Q-4 ${y + 5}-1.8 ${y}Q0.4 ${y + 5} 2.4 ${y}Q4.6 ${y + 5} 6.4 ${y}`, line, 1.1); };
const skMuscle = (fill, line) => { Z.plate(fill); Z.s('M-3 9Q1 13 5.4 9M0.8 11L0.8 29M-2.6 18L4.6 18M-2.4 24L4.2 24', line, 1.3); };
/* a straight-hanging tabard over armour */
const skTabard = (fill, trim) => { Z.f('M-4.6 2L4.8 2L5.4 34L-5.4 34Z', fill, 1.2); Z.l(-5, 32, 5, 32, trim, 2); };
const skSleeve = col => (Zz, a, b) => Z.guard(a, b, col, col, 6, 0.1, 0.6);
const skArm = (metal, trim) => (q, a, b) => Z.guard(a, b, Array.isArray(metal) ? Z.w[metal[0]] : SK_METAL[skSwap(metal, Z.w.look * 2)][1], trim, 5.4);
const skLeg = (metal, trim) => (q, a, b) => Z.guard(a, b, Array.isArray(metal) ? Z.w[metal[0]] : SK_METAL[skSwap(metal, Z.w.look * 2)][1], trim, 5.8, 0.06, 0.84);

/* ---- Centurion and Medjay ---- */
/* things on his back, in the torso space */
const skCaocaoBack = fn => { const { sh, hip } = Z.pose; at(Z.c, sh.x, sh.y, Math.atan2(sh.x - hip.x, hip.y - sh.y), fn); };
/* how far something that hangs has to turn to hang straight down, with a swing to it */
const skCaocaoHang = (k = 1) => { const { sh, hip } = Z.pose; return clamp(Math.atan2(hip.x - sh.x, hip.y - sh.y), -1.1, 1.1) + Z.drag * 0.07 * k + Math.sin(Z.now * 0.004 * k + Z.p.idx) * 0.09 * k; };
/* snow or petals coming down round him */
const skCaocaoFall = (n, cols, r, w, h, flat) => {
  if (skFxOff.on || skinFlat) return;
  const c = Z.c, a0 = c.globalAlpha;
  for (let i = 0; i < n; i++) {
    const q = (Z.now * 0.00026 * (1 + (i % 3) * 0.3) + i * 0.381) % 1, x = ((i * 0.618) % 1 * 2 - 1) * w + Math.sin(q * 9 + i) * 5;
    c.globalAlpha = a0 * Math.min(1, q * 6, (1 - q) * 5); c.fillStyle = cols[i % cols.length];
    c.beginPath(); c.ellipse(x, -h * (1 - q), r, flat ? r * (0.35 + 0.5 * Math.abs(Math.sin(q * 14 + i))) : r, i + q * 6, 0, TAU); c.fill();
  }
  c.globalAlpha = a0;
};
/* his helmet without the crest: bowl, neck guard, cheek guard, brow band */
const skCaocaoHelm = (metal, band) => { Z.f('M-12.6-2.2Q-12-14.4 0-13.6Q12-12.6 13.4-3.6Z', metal, 1.4); Z.f('M-12.6-2.2L-17 5L-9 3.6ZM-5.5-2.6L1.2-2.8L0.4 6.6Q-3.2 9.6-6.4 5.6Z', metal, 1.2); Z.l(-12.6, -2.6, 14.2, -3.9, band, 2.6); };
/* a legion's shield, small, its middle at 0, 0 */
const skCaocaoShield = (w, h, fill, trim) => {
  const c = Z.c; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 2.6); c.fillStyle = fill; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.roundRect(-w / 2 + 1.7, -h / 2 + 1.7, w - 3.4, h - 3.4, 1.4); c.strokeStyle = trim; c.lineWidth = 1.4; c.stroke();
  Z.l(-w / 2 + 2, 0, w / 2 - 2, 0, trim, 1.2); Z.o(0, 0, Math.min(w, h) * 0.17, trim, 0.9);
};
/* 0 to 1: the beetle's wing cases, open in the air and in a dash. Remembered for each fighter, for the picture only */
const skZhaoyunWings = new WeakMap();
const skZhaoyunOpen = () => {
  const p = Z.p, to = p.st !== ST.KO && p.st !== ST.DOWN && (!p.g || p.st === ST.DASH) ? 1 : 0, s = skZhaoyunWings.get(p) || { v: to, t: Z.now }, dt = clamp(Z.now - s.t, 0, 60);
  s.v += (to - s.v) * (1 - Math.exp(-dt * 0.016)); s.t = Z.now; skZhaoyunWings.set(p, s); return s.v;
};
/* his striped headcloth with the gold band */
const skZhaoyunCloth = (fill, line) => { Z.f('M10.5-4Q9-15-1-13.6Q-16-12-17 4L-19 18L-4.5 17Q-7.5 2-5-4Z', fill, 1.4); Z.s('M-15-3L-6-5M-17 3L-6 1.4M-17.6 8.6L-6 7.4M-18.4 14L-5 13M-11-10L-2-7.6M0-12.6L8-7.4', line, 2.2); Z.l(-5, -4.4, 10.7, -4.6, '#e8b42c', 2.8); };
/* the sun he pushes about: a ball with marks that roll */
const skZhaoyunSun = (x, y, r, turn) => { Z.o(x, y, r, '#ffb01f', 1.3); at(Z.c, x, y, turn, () => { const c = Z.c; c.strokeStyle = '#d9700f'; c.lineWidth = r * 0.2; c.beginPath(); c.arc(0, 0, r * 0.62, 0.3, 1.9); c.moveTo(-r * 0.55, -r * 0.28); c.arc(0, 0, r * 0.62, 3.6, 5.1); c.stroke(); }); Z.o(x - r * 0.3, y - r * 0.36, r * 0.27, '#fff0a8', 0); };
/* ---- end ---- */
/* the torso space for things worn on the back */
const skLiubeiBack = draw => { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); draw(c); c.restore(); };
/* one folded crane wing. k: how far it is up */
const skLiubeiWing = (k, s, paper) => { const c = Z.c; c.save(); c.translate(-3, 8); c.rotate(k); c.scale(s, s); Z.f('M0-4L-16-27L-41-34L-29-10L-8 6Z', paper, 1.5); Z.f('M0-4L-41-34L-25-12Z', 'rgba(20,24,60,0.22)', 0); Z.s('M-41-34L0-2M-16-27L-13-12M-29-10L-19-17', Z.ink, 0.9); c.restore(); };
/* his loot: the moon, tied up in rope, pulling at it. The rabbit is still at work in there */
const skLiubeiMoon = () => {
  const c = Z.c, { sh } = Z.pose, [x, y] = skLiubeiUp(), b = Math.sin(Z.now * 0.0021), h = (Z.ko ? 52 : 28) + b * 3, k = (Z.ko ? 0 : 25) + Z.drag * 1.4, X = sh.x + x * h + y * k, Y = sh.y + y * h - x * k;
  for (const [q, w] of [[Z.ink, 4], [Z.w.t, 2]]) Z.l(sh.x, sh.y + 2, X - x * 22, Y - y * 22, q, w);
  c.save(); c.translate(X, Y); c.rotate(Math.atan2(x, -y) + b * 0.06); c.scale(1.08, 1.08);
  Z.glow(0, 0, 52, Z.w.look ? '255,190,70' : '200,220,255', 0.9); Z.o(0, 0, 25, Z.w.x, 1.8); Z.f('M-14-20.6A25 25 0 1 0 22 11.8A27 27 0 0 1-14-20.6Z', 'rgba(120,90,40,0.2)', 0);
  const s = Z.w.look ? '#c9761c' : '#a89a66'; c.save(); c.translate(-5, -4); Z.f('M-13 14Q-17 4-9 1Q-12-5-13-15Q-8-14-6.6-5Q-6-14-1-16Q0-8-2-3Q2 0-1 4Q3 8 1 14Z', s, 0);
  c.save(); c.translate(-1, 7); c.rotate(0.25 - Math.abs(Math.sin(Z.now * 0.003)) * 0.7); Z.l(0, 0, 12, 0, s, 1.8); Z.l(13, -2.4, 13, 2.4, s, 4.4); c.restore(); c.restore();
  for (const [q, w] of [[Z.ink, 4.2], [Z.w.t, 2.4]]) Z.s('M-13-21Q-32 2-8 23.6M-24.6 4Q0 20 25 2', q, w); Z.b(-17, 11, -13, 15, Z.w.t, 5, 1.8);
  c.restore();
};
/* a lamb over the Highlander's shoulders. It looks about and blinks */
const skGuanyuLamb = () => {
  const c = Z.c, t = Z.now, wool = Z.w.look ? '#39343a' : '#fffaf0', face = Z.w.look ? '#f3ead2' : '#4a3a34', curl = Z.w.look ? '#6b636c' : '#d8c8a4';
  Z.b(-11, 4, -13, 19 + Z.fl * 0.5, face, 3.4); Z.b(-7, 4, -7.6, 21 - Z.fl * 0.5, face, 3.4);
  const B = [[-21, -4, 6], [-15, -10, 7], [-15, 0, 7], [-6, -8, 7], [-6, 2, 7], [4, -5, 7], [4, 2, 6]]; for (const e of [1.5, 0]) for (const [x, y, r] of B) Z.o(x, y, r + e, e ? Z.ink : wool, 0);
  Z.s('M-19-5Q-16-9-14-5M-11 1Q-8-3-6 1M-9-9Q-6-12-4-8M-18 2Q-16-1-14 3', curl, 1.4); c.save(); c.translate(-25, -7); c.rotate(Math.sin(t * 0.02) * (Math.sin(t * 0.0016) > 0.3 ? 0.5 : 0)); Z.o(-3, -1, 4, wool, 1.3); c.restore();
  c.save(); c.translate(15, -4); c.rotate(Math.sin(t * 0.0013) * 0.28); Z.f('M-2-5L-11-9Q-11-3-3-2Z', face, 1.2); Z.f('M-4-6Q2-9 7-4L13 1Q14 5 9 5.6Q1 6-4 3Z', face, 1.4); Z.o(-1, -6.4, 3.6, wool, 1);
  if (t % 2900 > 160 && !Z.ko) Z.o(4, -2, 1.5, Z.w.look ? '#1f1a17' : '#fff', 0); else Z.l(2.6, -2, 5.4, -1.6, Z.w.look ? '#1f1a17' : '#fff', 1.2); c.restore();
};
/* pipes on his back: the bag breathes */
const skGuanyuPipes = () => skLiubeiBack(c => {
  const k = 1 + 0.08 * Math.sin(Z.now * 0.004), up = Math.sin(Z.now * 0.004) * 0.02;
  for (const [a, l] of [[-1.72, 40], [-1.3, 46], [-0.2, 60]]) {
    c.save(); c.translate(-9, 8); c.rotate(a + up); Z.b(0, 0, 0, -l, '#3a2418', 4.6, 2.6); Z.b(0, -l * 0.4, 0, -l * 0.7, '#5a3826', 6, 2); for (const q of [0.38, 0.72]) Z.b(-3, -l * q, 3, -l * q, '#fff6dc', 2.4, 1.4);
    c.translate(0, -l); Z.f('M-3 2L-5.4-7L5.4-7L3 2Z', '#3a2418', 1.3); Z.b(-4.4, -7, 4.4, -7, '#fff6dc', 2.6, 1.6); c.restore();
  }
  Z.tail(-37, -1, -27, 6, -38, 12, Z.w.t, 1.8); Z.tail(-38, 12, -38, 20, -41 - Z.drag, 25 + Z.fl, Z.w.t, 3);
  c.save(); c.translate(-13, 17); c.rotate(0.35); c.scale(k, 2 - k); const B = 'M-13 0Q-14-12 0-13Q12-12 13 2Q12 15 0 15Q-12 14-13 0Z'; Z.f(B, Z.w.m, 1.6); c.clip(Z.path(B)); Z.s('M-14-5L14-5M-14 6L14 6M-6-14L-6 16M5-14L5 16', Z.w.x, 3); Z.s('M-14 0L14 0M-14 11L14 11M0-14L0 16M-11-14L-11 16M10-14L10 16', Z.w.t, 1.2); c.restore();
});
/* a sentry of Rome, still at his post */
const skGuanyuSentry = () => {
  const c = Z.c, t = Z.now; c.save(); c.translate(0, -23); c.scale(Math.sin(t * 0.0011) > 0 ? 0.88 : -0.88, 0.88); c.rotate(Z.drag * -0.04);
  Z.b(6, 0, 6, -23, '#8a5a32', 1.6, 1.4); Z.f('M4.4-22L6-28L7.6-22Z', '#dbe2ea', 0.9); Z.b(-1.6, 0, -1.6, -5, '#f1d3a8', 2, 1.4); Z.b(2, 0, 2, -5, '#f1d3a8', 2, 1.4); Z.f('M-4-4L-3-13L3-13L4-4Z', '#b3261e', 1.1); Z.o(0, -16, 3.6, '#f1d3a8', 1.1); Z.f('M-4.4-15Q-4-21 0.4-21Q4-21 4.6-16.6Z', '#dbe2ea', 1); Z.f('M-5-18Q-4-26 4-23.6L3-20Q-1-21-5-18Z', '#d8402f', 1); Z.f('M-7-12L-1-12L-1-3L-7-3Z', '#d8402f', 1.1); Z.o(-4, -7.6, 1.3, '#f0bc34', 0); c.restore();
};
/* his glen, carried on his back: peaks, a burn, pines and a croft with somebody at home */
const skGuanyuGlen = () => skLiubeiBack(c => {
  const w = Z.w.look, t = Z.now, rock = w ? '#8fb4dc' : '#6a5a86', side = w ? '#6b93c4' : '#4d4168', grass = w ? '#eef6ff' : '#3f8a4a', deep = w ? '#c4dcf4' : '#2c6638', pine = w ? '#3f6f9e' : '#1d4a30';
  if (!skFxOff.on && !skinFlat) { const a = t * 0.0013, x = -4 + Math.cos(a) * 42, y = -42 + Math.sin(a) * 6, f = Math.sin(t * 0.009) * 3; c.strokeStyle = Z.ink; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - 8, y - 2 - f); c.quadraticCurveTo(x - 3, y - 3, x, y + 1); c.quadraticCurveTo(x + 3, y - 3, x + 8, y - 2 - f); c.stroke(); }
  Z.f('M-54 14L-44-12L-38-8L-30-24L-18-2L-10 20Z', side, 1.5); Z.f('M-44-12L-38-8L-30-24L-24-13L-29-15L-32-9L-36-4L-40-5L-47 3Z', '#fff', 0.9);
  Z.f('M-40 18L-31-14L-25-18L-18-36L-13-40L-3-61L4-53L11-37L16-33L23-13L28-9L31 9L16 14Z', rock, 1.7); Z.f('M-3-61L4-53L11-37L16-33L23-13L28-9L31 9L10 12L6-14L9-26L0-44Z', side, 0); Z.f('M-3-61L4-53L11-37L14-34L8-37L5-29L0-39L-5-28L-9-36L-15-30L-17-38L-13-40Z', '#fff', 1.1);
  skLiubeiSmoke(-60, 0, 74, -8, 5, 5, '#fffdf6', 15000);
  Z.f('M-58 17Q-54 4-42 8Q-32-4-20 6Q-6 0 6 8L8 22Q-24 34-52 26Q-59 24-58 17Z', grass, 1.6); Z.s('M-52 20Q-40 12-30 18M-16 10Q-6 8 0 14', deep, 2.4);
  for (const [x, y, s] of [[-53, 13, 0.9], [-19, 7, 1.1], [-12, 5, 0.8]]) { c.save(); c.translate(x, y); c.scale(s, s); Z.f('M0-17L5-8L3-8L7 0L-7 0L-3-8L-5-8Z', pine, 1.2); c.restore(); }
  skLiubeiSmoke(-32, -5, -8, -17, 4, 2.2, '#fffdf6', 3000); Z.f('M-42 12L-42 4L-29 4L-29 12Z', '#f3ead2', 1.2); Z.f('M-45 5L-40-3L-31-3L-26 5Z', '#b5813c', 1.2); Z.glow(-36, 8, 9, '255,200,80', 0.8); Z.f('M-38 6L-34 6L-34 10L-38 10Z', '#ffd548', 0.8);
});

const SKIN_OUTFIT = {
  liubei: [null,
    /* dressed as his own straw double: now nobody knows which one to hit */
    { n: 'Straw Man', a: ['#27324a', '#c0392b', '#e3bf62'], b: ['#eef0ea', '#2f74cf', '#8cc05a'],
      back() { skLiubeiBack(() => { const s = Z.fl, d = Z.drag; for (const [x, y] of [[-25, 10], [-27, 19], [-23, 28], [-16, 34]]) Z.tail(-3, 2, x * 0.7, y * 0.4, x - d, y + s * 0.6, Z.w.x, 3.4); }); },
      hat() {
        Z.hood(Z.w.m); Z.f('M-2.5-4.4L9.6-4.4L9.6 2.2L-2.5 2.2Z', Z.w.x, 1); Z.s('M-1.4-3L1.8 0.6M1.8-3L-1.4 0.6', Z.ink, 1.3);
        Z.f('M-22-1L-19-5L-3-21L-4-27L0-23L4-28L4-21L20-7L23-3L17-4.4L12-2.4L6-5L0-3L-7-4.6L-13-1.6Z', Z.w.x, 1.5); Z.s('M-1-20L-14-4M0-20L-5-6M2-20L5-7M3-20L14-6', 'rgba(90,50,10,0.6)', 1.2); Z.b(-3.4, -20, 4.4, -20.6, Z.w.t, 2.6, 1.4); },
      over() {
        Z.skirt(19, 6, 12, Z.w.x, (l, w) => { for (let x = -5; x < 6; x++) Z.l(x * 1.2, -4, x * 2.4, l, 'rgba(90,50,10,0.55)', 1); });
        Z.f('M-5-4L6-4L14 8L16 19L12 17L12 24L7 20L5 27L1 22L-3 28L-6 22L-11 27L-12 19L-18 22L-15 10Z', Z.w.x, 1.5); Z.s('M-3-2L-12 17M0-2L-6 20M2-2L1 20M4-2L7 18M5-1L12 14', 'rgba(90,50,10,0.6)', 1.2); Z.b(-6, -2, 7, -2, Z.w.t, 3.4, 1.8); Z.tail(5, -1, 9, 4, 10 - Z.drag * 0.5, 10 + Z.fl, Z.w.t, 2); Z.b(-5.4, 34.5, 5.4, 33.6, Z.w.t, 3.4, 1.6); } },
    /* a thousand folds: he is a paper crane */
    { n: 'Paper Crane', a: ['#22345f', '#f0bc34', '#e0483a'], b: ['#f2f4f8', '#2f74cf', '#ffffff'],
      back() { skLiubeiBack(() => { const k = Math.sin(Z.now * 0.004) * 0.12 + (Z.p.g ? 0 : Math.sin(Z.now * 0.018) * 0.4) - Z.drag * 0.03; skLiubeiWing(k + 0.5, 0.86, Z.w.x); skLiubeiWing(k - 0.12, 1.06, Z.w.x); Z.f('M-2 30L-27 44L-31 56L-9 46L4 37Z', Z.w.x, 1.4); Z.s('M-31 56L1 33', Z.ink, 0.9); }); },
      hat() { Z.hood(Z.w.m, 1); Z.f('M-5-9L-3-25L6-38L22-29L9-29L4-21L7-9Z', Z.w.x, 1.4); Z.f('M6-38L22-29L9-29Z', Z.w.t, 1.1); Z.f('M-5-9L-3-25L2-22L1-9Z', 'rgba(20,24,60,0.22)', 0); Z.f('M-16-1L-9-13L0-17L10-12L15-4L4-8Z', Z.w.x, 1.4); Z.f('M0-17L10-12L15-4L4-8Z', 'rgba(20,24,60,0.2)', 0); Z.s('M0-17L4-8L-9-13', Z.ink, 0.9); },
      over() { Z.skirt(18, 6, 12, Z.w.x, (l, w) => { for (let x = -2; x < 3; x++) Z.f(`M${x * 3}-4L${x * 3 + 2}-4L${x * 5 + 3} 19L${x * 5} 19Z`, 'rgba(20,24,60,0.24)', 0.7); }); Z.f('M-6 0L6 0L1 18L5 34L-5 34L-1 18Z', Z.w.x, 1.2); Z.f('M-14 7L-5-5L7-4L13 7L4 4L-1 11L-5 4Z', Z.w.x, 1.3); Z.f('M-5-5L7-4L-1 11Z', 'rgba(20,24,60,0.2)', 0); Z.belt(Z.w.t); } },
    /* he needs smoke, so he wears the temple's incense burner */
    { n: 'Temple Smoke', a: ['#2c2f3a', '#f0bc34', '#e9e6ee'], b: ['#f4f1ea', '#8a5ad0', '#b9aef0'],
      back() { const { sh, hip } = Z.pose, d = Z.drag * 4, up = hip.y - sh.y < 20 ? -0.6 : 1; /* lying down: it goes up, not into the sand */ skLiubeiSmoke(sh.x - 3, sh.y + 4, -40 - d, 50 * up, 15, 11, Z.w.x, 2600); skLiubeiSmoke(hip.x, hip.y - 4, -34 - d, 26 * up, 8, 8, Z.w.x, 2100); },
      hatB() { const [x, y] = skLiubeiUp(); skLiubeiSmoke(0, -26, x * 26 - 24 - Z.drag * 3, y * 26, 8, 7, Z.w.x, 2400); },
      hat() {
        const M = Z.w.look ? '#3fa878' : '#c98c3e', L = Z.w.look ? '#a6ecc6' : '#f6d594'; Z.hood(Z.w.m, 1);
        Z.f('M-8-13L-7-23L8-23L9-13Z', M, 1.3); Z.glow(0, -18, 13, '255,190,80', 0.9); for (const x of [-5, -0.6, 3.8]) Z.f(`M${x}-21L${x + 2.6}-21L${x + 2.6}-15L${x}-15Z`, '#ffcf5a', 0.8);
        Z.f('M-15-23Q-7-24-3-30L4-30Q8-24 16-23Q0-20-15-23Z', M, 1.3); Z.o(0.4, -32, 2.8, L, 1.1); Z.f('M-25-9Q-14-8-8-15L9-15Q15-8 26-10Q22-4 12-4Q0-2-11-3Q-21-3-25-9Z', M, 1.5); Z.s('M-20-7.4Q-11-8-6-13M21-8Q13-8 7-13M0-13L0-5', L, 1.3); },
      over() {
        const M = Z.w.look ? '#3fa878' : '#c98c3e', L = Z.w.look ? '#a6ecc6' : '#f6d594'; Z.strips(15, M, Z.w.t);
        Z.f('M-7 1L7 1L10 12Q11 26 5 33L-5 33Q-11 26-10 12Z', M, 1.5); Z.s('M-6 23Q-2 18 1 23T7 22M-8 12L8.6 12', L, 1.6); Z.glow(0, 17, 10, '255,190,80', 0.7); for (const x of [-6, -1.4, 3.4]) Z.o(x + 1, 17, 1.6, '#ffcf5a', 0.8);
        Z.belt(Z.w.t); for (const x of [-11, 10]) { Z.b(x, -1, x * 1.3, -9, M, 3.4, 2); Z.b(x * 1.3, -9, x * 0.8, -10, M, 3.4, 2); } Z.pauldron(M, L, 1.1); },
      arm(q, a, b) { Z.guard(a, b, Z.w.look ? '#3fa878' : '#c98c3e', Z.w.t, 5.6); }, leg(q, a, b) { Z.guard(a, b, Z.w.look ? '#3fa878' : '#c98c3e', Z.w.t, 6, 0.06, 0.84); } },
    /* a thief needs a dark night, so he stole the moon */
    { n: 'Stolen Moon', a: ['#1b2350', '#d8402f', '#fdf4cc'], b: ['#f4f1ea', '#2f74cf', '#ffb53c'],
      aura() { Z.glow(-6, -84, 84, Z.w.look ? '255,196,90' : '150,185,255', 0.45); if (!skinFlat && !skFxOff.on) for (let i = 0; i < 7; i++) Z.star(Math.sin(i * 2.4) * 46, -24 - i * 19, 6, i * 1.7, '#fffbe0'); },
      back() { skLiubeiMoon(); Z.cloak(Z.w.look ? '#f4f1ea' : '#1b2350', 'rgba(120,140,220,0.4)', { len: 62, cut: 1, hem: Z.w.look ? Z.w.t : '#5a6cc8', dots: Z.w.look ? Z.w.t : '#fffbe0', star: 1, many: 1, wide: 15, flare: 17 }); },
      hat() { /* a thief's cloth over the hood, tied under the chin */
        const k = Z.w.look ? '#2f74cf' : '#eef2ff', d = Z.w.look ? '#fff' : '#3a4fb0'; Z.hood(Z.w.m, 1);
        Z.f('M15-5.4L3-14.6Q-5-18-12-13L-19-15L-16-6Q-17 4-12 10L-4 9Q-9 1-4-6Q4-9 15-5.4Z', k, 1.4); Z.s('M-4 10Q-9 2-5-5.6', d, 1.4); Z.f('M-5 8L5 11.6L14 8L11 13L15 17L5 14.6L0 20L-1 13.6L-8 11Z', k, 1.3); for (const [x, y] of [[-12, -8], [-5, -12], [3, -10.6], [-12, 0], [-9, 6]]) Z.o(x, y, 1.6, d, 0); },
      over() { Z.skirt(17, 6, 10.5, Z.w.m, (l, w) => { Z.l(-w, l - 2, w, l - 2, Z.w.x, 3.4); Z.star(-4, 5, 4, 0, Z.w.x); Z.star(4, 8, 4, 2, Z.w.x); }); Z.plate(Z.w.m); Z.s('M4 8A7 7 0 1 0 4 20A8.4 8.4 0 0 1 4 8Z', Z.w.x, 2.4); Z.b(-5, 1, 5, 31, Z.w.t, 2.6, 1.6); Z.belt(Z.w.t, Z.w.x); },
      arm(q, a, b) { Z.guard(a, b, Z.w.m, Z.w.x, 5.4); }, leg(q, a, b) { Z.guard(a, b, Z.w.m, Z.w.x, 5.8, 0.06, 0.84); } }],
  guanyu: [null,
    /* one of the flock would not stay behind. In second colours it is the black sheep */
    { n: 'Wee Lamb', a: ['#6a5230', '#e09a3c', '#2f4a2a'], b: ['#5aa0e0', '#f4f4f0', '#1d4588'],
      hatB() { for (const [a, l] of [[-0.75, 17], [-0.45, 21], [-0.15, 18]]) { const c = Z.c; c.save(); c.translate(-8, -12); c.rotate(a); Z.b(0, 0, 0, -l, '#4a8a42', 1.8, 1.4); for (let i = 0; i < 4; i++) Z.o(i % 2 ? 2 : -2, -l + i * 3.2, 2.3, '#b06ad8', 0.8); c.restore(); } },
      over() { skGuanyuLamb(); } },
    /* the pipes go where he goes, and they never quite stop */
    { n: 'War Pipes', a: ['#8e1f24', '#f0c040', '#16305e'], b: ['#2a8fa0', '#f6f2e4', '#14434e'],
      back() { skGuanyuPipes(); },
      hat() { Z.l(9, 6, 3, 15, Z.ink, 5.4); Z.l(9, 6, 3, 15, '#3a2418', 3); Z.l(10.6, 4, 9, 6, '#fff6dc', 3); const c = Z.c; Z.f('M-21-4Q-25-17-6-19Q13-21 15-11Q15-7 11-6L-10-3Q-17 2-21-4Z', Z.w.m, 1.5); Z.s('M-17-6Q-8-13 8-13', 'rgba(0,0,0,0.25)', 2); Z.b(-11, -5, 11, -7.6, Z.w.t, 3.2, 1.6); for (let x = -9; x < 11; x += 5) Z.l(x, -5.2 - x * 0.1, x + 2, -5.4 - x * 0.1, Z.w.x, 3); Z.tail(2, -19, 12, -28, 18 - Z.drag, -18 + Z.fl, Z.w.t, 1.4); Z.o(18 - Z.drag, -16 + Z.fl, 4, Z.w.t, 1.2); Z.o(5, 4, 3.4, '#f0a08c', 0); },
      over() { Z.b(-5, 2, 5, 27, '#3a2418', 3.4, 2); Z.tail(0, 34, 2, 40, 4 - Z.drag * 0.5, 47 + Z.fl * 0.6, Z.w.t, 2.4); } },
    /* Rome built a wall to keep him out. He took it home. The sentry has had no new orders */
    { n: "Rome's Wall", a: ['#2f6b3c', '#f0c040', '#b4ab98'], b: ['#2a66c0', '#f4f4f0', '#c8694a'],
      back() { skLiubeiBack(() => { const L = 'rgba(40,24,16,0.55)'; Z.f('M-27 36L-27-14L-20-14L-20-8L-14-8L-14-14L-7-14L-7-8L-1-8L-1-14L6-14L6 36Z', Z.w.x, 1.6); Z.s('M-27-1L6-1M-27 8L6 8M-27 17L6 17M-27 26L6 26M-18-7L-18-1M-8-7L-8-1M-22-1L-22 8M-13-1L-13 8M-18 8L-18 17M-9 8L-9 17M-22 17L-22 26M-13 17L-13 26M-18 26L-18 36', L, 1.3); Z.plume('#4a9a50', 'M-26 36Q-28 24-23 20Q-19 14-24 8', 2); for (const [x, y] of [[-27, 28], [-21, 22], [-20, 15], [-25, 10]]) Z.o(x, y, 2.6, '#5cb05a', 0.9); Z.fire(-27, -20, -15, 13, ['#ff9d2e', '#ffe27a'], 2); }); },
      hatB() { skGuanyuSentry(); },
      hat() { Z.f('M-13-4L-14-24L-8-24L-8-19L-3-19L-3-24L3-24L3-19L8-19L8-24L14-24L13-5Q0-8-13-4Z', Z.w.x, 1.5); Z.s('M-13-13L13-13M-5-19L-5-13M5-19L5-13M-1-13L-1-6M8-13L8-6M-8-13L-8-5', 'rgba(40,24,16,0.55)', 1.3); },
      over() { Z.plate(Z.w.x); Z.s('M-7 9L7 9M-7 17L7 17M-7 25L7 25M0 1L0 9M-3 9L-3 17M3 17L3 25M-2 25L-2 33', 'rgba(40,24,16,0.55)', 1.2); Z.belt('#4a2c1c', '#f0c040'); Z.f('M-14 9L-14-9L-9-9L-9-5L-4-5L-4-9L2-9L2-5L7-5L7-9L12-9L12 9Z', Z.w.x, 1.5); Z.s('M-14 2L12 2M-6-5L-6 2M4-5L4 2M-1 2L-1 9', 'rgba(40,24,16,0.55)', 1.2); },
      arm(q, a, b) { Z.guard(a, b, Z.w.x, Z.w.t, 6.4); }, leg(q, a, b) { Z.guard(a, b, Z.w.x, Z.w.t, 6.4, 0.06, 0.84); } },
    /* they call him the mountain that walks. Somebody lives on it. Summer, or winter in second colours */
    { n: 'Walking Mountain', a: ['#2c6638', '#b06ad8', '#6a5a86'], b: ['#4a8fd8', '#ffffff', '#8fb4dc'],
      aura() { Z.glow(-6, -84, 88, Z.w.look ? '140,200,255' : '255,206,110', 0.55); Z.rise(12, Z.w.look ? ['#ffffff', '#d8eeff'] : ['#d49af0', '#fff3b0', '#8fd88a'], 2.4, 34, 150); },
      back() { Z.cloak(Z.w.look ? '#d8eeff' : '#4fa8dc', '#fff', { len: 66, cut: 1, hem: '#fff', hemW: 4, wide: 15, flare: 16 }); skGuanyuGlen(); },
      hat() { const g = Z.w.look ? '#eef6ff' : '#3f8a4a', h = Z.w.look ? '#a8d0f4' : '#b06ad8'; Z.f('M-13-3Q-16-11-9-13Q-4-17 3-15Q11-15 12-9Q15-5 11-5Q0-8-13-3Z', g, 1.5); for (const [x, y, r] of [[-12, -7, 2.6], [-7, -12, 2.8], [0, -14, 2.8], [7, -12.6, 2.8], [11, -8, 2.4], [-2, -9, 2.2]]) Z.o(x, y, r, h, 1); },
      over() { const g = Z.w.look ? '#eef6ff' : '#3f8a4a', h = Z.w.look ? '#a8d0f4' : '#b06ad8'; Z.plate(Z.w.x); Z.s('M-5 10L0 16L-3 23L3 30M5 8L2 14', 'rgba(20,20,50,0.5)', 1.5); Z.f('M-15 6Q-17-6-7-8Q2-12 9-6Q16-2 12 7L8 5L5 12L1 7L-3 14L-6 8L-11 12Z', g, 1.5); for (const [x, y] of [[-10, -3], [-4, -6], [2, -4], [8, -2], [-7, 3], [4, 3]]) Z.o(x, y, 2.5, h, 0.9); Z.belt('#4a2c1c', Z.w.look ? '#fff' : '#f0c040'); },
      arm(q, a, b) { Z.guard(a, b, Z.w.x, Z.w.look ? '#fff' : '#3f8a4a', 6.4); }, leg(q, a, b) { Z.guard(a, b, Z.w.x, Z.w.look ? '#fff' : '#3f8a4a', 6.6, 0.06, 0.84); } }],
  zhangfei: [null,
    { n: 'Deep Sea', a: ['#d8a020', '#e8b42c', '#7a4a1c'], b: ['#2a4a90', '#d02f3c', '#f4f4f0'],
      hat() { Z.f('M-9-6Q-10-19 1-19Q11-18 11-8Z', Z.w.t, 1.4); Z.f('M-24 3Q-16-8-10-9L12-11Q17-10 20-6Q4-7-10-3Q-17-1-24 3Z', Z.w.t, 1.4); Z.s('M1-19L0-9M-10-8L11-10', 'rgba(31,26,23,0.45)', 1.2); },
      over() { Z.skirt(15, 7, 11, Z.w.m, l => Z.l(1, -4, 1.4, l, Z.w.x, 1.4)); Z.plate(Z.w.m); Z.s('M2 0L2.4 34', Z.w.x, 1.6); for (const y of [8, 17, 26]) Z.b(-1, y, 5, y, Z.w.x, 1.6, 1); Z.f('M-9-3L8-3L7 4L-8 5Z', Z.w.t, 1.2); } },
    { n: 'Wolf Skin', a: ['#8a7a62', '#b9ab8e', '#5a3a22'], b: ['#263c7c', '#c0283a', '#f1ece0'],
      back() { Z.cloak(Z.w.look ? '#d9dde4' : '#6d6a68', Z.w.look ? '#98a0ac' : '#47423f', { len: 56, cut: 1, wide: 12, flare: 15 }); },
      hat() { const a = Z.w.look ? '#e8ecf2' : '#7d7977', b = Z.w.look ? '#a4acb8' : '#4c4745'; Z.f('M-14 9Q-18-4-12-12L-14-22L-4-16L1-23L6-14L19-9L22-5L18-3L8-4Q-3-5-5 4L-7 10Z', a, 1.5); Z.f('M-11-14L-12-19L-6-15ZM1-17L2-20L4-15Z', b, 0); Z.s('M-10-6L-12 4M-6-10L-9-4', b, 1.6); Z.f('M9-4L10.6-0.4L12.4-4L14.6-0.6L16.4-3.6Z', '#fff', 0.8); Z.o(20.6, -6.6, 1.7, Z.ink, 0); Z.f('M6-10L11-9L7-7.4Z', '#ffc53d', 0.6); },
      over() { const a = Z.w.look ? '#e8ecf2' : '#8d8987'; Z.fur(a, '#5c5653'); Z.belt('#3a2a1c', '#c9d0d8'); } },
    { n: 'Raider', a: ['#b98a4a', '#b5542c', '#e8c868'], b: ['#24408c', '#d02f3c', '#f4f4f0'],
      back() { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(mix(sh.x, hip.x, 0.46) - 8, mix(sh.y, hip.y, 0.46)); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); c.scale(0.86, 1); Z.o(0, 0, 21, Z.w.t, 1.8); c.fillStyle = Z.w.x; for (const a of [0, Math.PI]) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 18.6, a, a + Math.PI / 2); c.fill(); } c.strokeStyle = '#c3ccd6'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.stroke(); Z.o(0, 0, 5.6, Z.m('silver', 1), 1.4); c.restore(); },
      hat() { Z.f('M-12 8Q-16-4-12-5L-4-5L-5 9L-9 13Z', '#8f98a4', 1.2); Z.s('M-13 0L-5 0M-13 5L-5 5', '#5c646e', 1.2); Z.f('M-12.4-4Q-12-18 0-20Q12-18 12.6-5L9-5.4L13 1.4L9 4L3 2L2-4.4Z', Z.m('steel', 1), 1.5); Z.s('M3-1.6Q7-5 11-1.6Q8 2.6 3.6 0.4Z', Z.ink, 1.6); Z.s('M-12-5L12-6.4M0-19.6L1-6', Z.w.x, 2.4); },
      over() { Z.skirt(18, 7, 10.5, '#8f98a4', (l, w) => { for (let y = 1; y < l; y += 4) Z.l(-w, y, w, y, '#5c646e', 1.2); }); skMail(); Z.b(-5, 3, 4, 32, '#5a3a22', 3); Z.belt('#5a3a22', '#eab52e'); Z.pauldron(Z.w.m, Z.w.x, 1); }, arm: skArm('steel', '#d8b04a'), leg: skLeg(['t'], '#d8b04a') },
    { n: 'Storm Jarl', a: ['#e8eef4', '#f0bc34', '#3a7fb0'], b: ['#1c2f74', '#f0bc34', '#c0283a'],
      aura() { Z.glow(0, -70, 76, '130,215,255', 0.55); Z.rise(14, ['#ffffff', '#bfeaff', '#e8faff'], 2.6, 36, 150); if (!skFxOff.on) { const q = Math.floor(Z.now / 90) % 13; if (q < 2) { const d = ['M-34-120L-26-100L-36-92L-26-64L-34-58L-28-38', 'M36-128L28-104L37-96L26-70L34-60L30-44'][q]; Z.s(d, 'rgba(90,170,255,0.55)', 5); Z.s(d, '#f6fdff', 2); } } },
      back() { Z.cloak(Z.w.x, 'rgba(255,255,255,0.35)', { len: 68, cut: 1, hem: '#ffffff', hemW: 6, wide: 17, flare: 20 }); },
      hatB() { Z.f('M-6-9Q-22-12-31-28L-22-25L-24-34L-15-27L-14-35Q-6-24-1-12Z', '#ffffff', 1.4); Z.s('M-8-13L-22-23M-6-16L-15-27', '#8fb8d8', 1.2); },
      hat() { Z.f('M-12.4-4Q-13-19 0-21Q12-19 12.6-5L9-5.4L13 1.4L9 4L3 2L2-4.4Z', Z.m('gold', 1), 1.5); Z.s('M3-1.6Q7-5 11-1.6Q8 2.6 3.6 0.4Z', Z.ink, 1.6); Z.f('M-4-8Q-12-20-8-38L-3-31L-1-37L3-28L5-32Q7-18 3-8Z', '#ffffff', 1.4); Z.s('M-3-12L-5-30M1-12L1-27', '#8fb8d8', 1.2); Z.gem(6.4, -10, 2.4, '#4fb8ff'); Z.l(-12, -5, 2, -5.6, '#9c6612', 1.6); },
      over() { Z.strips(19, Z.w.m, Z.w.t); skScales(Z.m('gold', 1), '#8a5a14'); Z.fur('#ffffff', '#a8c4d8'); Z.gem(3.4, 14, 3.2, '#4fb8ff'); Z.belt('#24406e', '#4fb8ff'); }, arm: skArm('gold', '#ffffff'), leg: skLeg('gold', '#ffffff') }],
  /* the Reveler. His body is drawn by his own code; these only add a hat, things behind him and round his neck, so they fit him fat or thin */
  drunkfei: [null,
    { n: 'Harvest', a: ['#5f9a3c', '#f2d98a', '#3a6a24'], b: ['#4a8fe0', '#f4f0e4', '#1b4a91'],
      hat() { skReveler(); Z.f('M-9-6Q-8-18 1-18Q10-17 10-8Z', '#e8c46a', 1.3); Z.f('M-19-2Q-12-8 0-9Q13-11 20-9Q12-4 0-4Q-11-3-19-2Z', '#e8c46a', 1.4); Z.s('M-9-8L10-10', Z.w.m, 2.8); Z.s('M-5-12L-6-17M0-12L0-17M5-12L5-16M-14-4L-10-6M12-7L16-8', '#b0862e', 1); for (const [x, y] of [[-10, -6], [-12.6, -3.6], [-9, -2.6]]) Z.o(x, y, 2.2, '#7a3fb0', 0.8); },
      over() { Z.s('M-8 2Q-1 12 7 2', '#2c5c22', 4.6); Z.s('M-8 2Q-1 12 7 2', '#67b84a', 2.8); } },
    { n: 'Leopard', a: ['#c86a24', '#f6e2b0', '#8a3f10'], b: ['#2f74cf', '#f6f2e4', '#1b4a91'],
      back() { Z.cloak(Z.w.look ? '#eef2f8' : '#eebb54', Z.w.look ? '#a8b4c8' : '#b57a24', { len: 58, cut: 1, dots: '#3a2418', many: 1, r: 2.1, wide: 14, flare: 17 }); },
      hat() { skReveler(); const a = Z.w.look ? '#eef2f8' : '#eebb54'; Z.f('M-14 8Q-17-4-12-13Q-15-21-8-19L-3-16L3-17Q8-22 9-15L16-10L18-6L12-4Q-2-6-6 4L-8 9Z', a, 1.5); for (const [x, y] of [[-10, -3], [-7, -10], [-11, 3], [-1, -11], [4, -13]]) Z.o(x, y, 1.5, '#3a2418', 0); Z.o(9, -10, 1.3, '#2f8f4a', 0.7); Z.o(16.6, -7.4, 1.7, Z.ink, 0); Z.f('M8-4.6L9.4-1L11-4.6L13-1.4L14-4.6Z', '#fff', 0.7); },
      over() { const a = Z.w.look ? '#eef2f8' : '#eebb54'; Z.f('M-9-3Q0-6 8-2Q9 5 3 9L0 15L-3 8Q-9 5-9-3Z', a, 1.3); for (const [x, y] of [[-5, 1], [0, 3], [4, 0]]) Z.o(x, y, 1.4, '#3a2418', 0); } },
    { n: 'Satyr', a: ['#8e2f4e', '#f0c040', '#5a1a30'], b: ['#2a62b8', '#bfe0f4', '#163a74'],
      back() { Z.cloak(Z.w.look ? '#cfe6f6' : '#3f7a34', Z.w.look ? '#7fa8cc' : '#26521f', { len: 62, cut: 1, dots: '#8a4fc0', many: 1, r: 2.9, hem: '#7fc85a', wide: 15, flare: 18 }); },
      hatB() { Z.f('M-2-9Q-5-27-21-27Q-32-25-30-14Q-29-8-23-9Q-26-14-23-18Q-17-21-13-7Z', Z.m('bone', 1), 1.5); Z.s('M-7-19L-3-16M-13-25L-11-19M-22-26L-21-20M-29-20L-24-18M-30-12L-25-12', '#8a6f3c', 1.4); },
      hat() { skReveler(); Z.f('M-11 2Q-14-12-4-14Q8-16 11-6Q4-10-2-7Q-8-5-7 4Z', '#4a2c1c', 1.3); Z.f('M3-9Q5-27 20-29Q32-27 30-16Q28-11 23-13Q26-17 23-21Q15-21 12-7Z', Z.m('bone', 1), 1.5); Z.s('M6-18L11-16M13-26L15-20M23-28L22-22M30-20L25-19', '#8a6f3c', 1.4); Z.f('M-9-1L-18-4L-12 4Z', '#e8b88a', 1.2); for (const [x, y] of [[-8, -9], [-2, -11], [5, -11]]) Z.f(`M${x} ${y}q-4-4 0-7q4 3 0 7Z`, '#67b84a', 0.9); },
      over() { Z.s('M-9 1Q-1 14 8 1', '#26521f', 5.6); Z.s('M-9 1Q-1 14 8 1', '#67b84a', 3.4); for (const [x, y] of [[-5, 6], [-1, 8.4], [3, 6.4]]) Z.o(x, y, 2.6, '#8a4fc0', 0.9); } },
    { n: 'Wine God', a: ['#5a1f9a', '#ffd548', '#36107a'], b: ['#2f86f0', '#ffe88a', '#58b4ff'],
      aura() { Z.glow(0, -68, 78, '186,110,255', 0.5); Z.rise(14, ['#c88aff', '#ffd548', '#8e3fd0'], 3.2, 34, 150); },
      back() { Z.cloak(Z.w.x, 'rgba(255,255,255,0.2)', { len: 68, dots: '#fff0a8', star: 1, hem: '#ffd548', hemW: 4.4, wide: 18, flare: 22 }); },
      hatB() { Z.glow(0, -4, 34, '255,214,90', 0.9); Z.rays(16, 14, 27, '#ffd548'); },
      hat() { skReveler(); Z.f('M-11 2Q-14-12-4-14Q8-16 11-6Q4-10-2-7Q-8-5-7 4Z', '#3a2014', 1.3); for (let i = 0; i < 8; i++) { const a = -3.3 + i * 0.36, x = Math.cos(a) * 12.6, y = Math.sin(a) * 12.6, c = Z.c; c.save(); c.translate(x, y); c.rotate(a + (i % 2 ? 0.7 : -0.5)); Z.f('M-2 0Q2-4 8 0Q2 4-2 0Z', Z.m('sun'), 1); c.restore(); } for (const [x, y] of [[-13, -2], [-10, 1], [-15, 2], [-12, 5], [-13.4, 9]]) Z.gem(x, y, 2.7, '#9a4fe8'); Z.gem(6.6, -11, 2.8, '#9a4fe8'); },
      over() { Z.f('M-9-3Q0-7 9-3L8 3Q0 13-9 4Z', Z.m('gold', 1), 1.3); for (const [x, y] of [[-5, 2], [0, 5], [4.6, 2]]) Z.gem(x, y, 1.9, '#9a4fe8'); } }],
  caocao: [null,
    /* a legionary carries his whole house on a pole, and the camp broom on his helmet */
    { n: 'Marching Pack', a: ['#a8402a', '#e8c878', '#6e2418'], b: ['#2c6f9e', '#f1ead6', '#173f5e'],
      back() { skCaocaoBack(() => {
        const c = Z.c, { sh, hip } = Z.pose, lie = clamp((Math.atan2(hip.x - sh.x, hip.y - sh.y) - 0.6) / 0.7, 0, 1), h = skCaocaoHang() * (1 - lie); c.rotate(lie * 0.85); /* on his back: the pack lies past his head, not under the sand */
        Z.b(13, 13, -29, -33, '#a9743c', 3.2); Z.b(-35, -22, -18, -37, '#a9743c', 3);
        at(c, -19, -35, h, () => { Z.b(0, 0, 0, 7, '#6b4a22', 1.4, 1.4); Z.f('M-5 7Q-8 17 0 19Q8 17 5 7Z', '#8a5a34', 1.2); });
        at(c, -27, -29, h * 0.7, () => { Z.f('M-9 4L8 4L10 24Q0 29-11 24Z', '#c08a50', 1.5); Z.f('M-9 4L8 4L7 13L-1 16L-9 13Z', '#98642f', 1.2); Z.o(-1, 14.6, 1.7, '#ffdf8a', 0.8); Z.b(-10, 0, 9, 0, Z.w.t, 8, 2.6); Z.l(-5, -3.6, -5, 3.6, Z.w.x, 2); Z.l(4, -3.6, 4, 3.6, Z.w.x, 2); });
        at(c, -35, -21, h * 1.4, () => { Z.b(0, 0, 0, 10, '#6b4a22', 2, 1.8); Z.o(0, 17, 8.4, Z.m('bronze', 1), 1.5); Z.o(0, 17, 5.2, '#4a3420', 0); Z.l(-3, 14, -1, 13, '#f6d594', 1.4); }); }); },
      hatB() { Z.f('M8-11L12-29L6-28.6L5-31L-1-30L-3-32L-9-30L-12-31L-17-27.6L-20-28L-13-8Z', '#e3bf62', 1.4); Z.s('M6-13L9-27M2-14L4-28M-2-14L-2-29M-6-14L-8-28M-10-13L-14-27', '#9a6f22', 1.3); Z.s('M9.4-18.6Q-3-22-16-18', '#8a2f1e', 2); },
      hat() { skCaocaoHelm(Z.m('steel', 1), '#b98a34'); Z.s('M7-13.4Q-4-18-13-9', Z.ink, 4.8); Z.s('M7-13.4Q-4-18-13-9', Z.w.m, 2.6); },
      over() { Z.b(-4, 3, 4.6, 32, '#6b4a22', 2.6, 1.6); Z.f('M-8-3Q0-7 8-2L7 4Q0 8-8 4Z', Z.w.t, 1.3); Z.f('M3 4L9 6L7 15L2 10Z', Z.w.t, 1.2); Z.s('M-6 0Q0 3 7 0', Z.w.x, 1.2); } },
    /* a winter on the wall up north: hood over the helmet, wool socks in his sandals */
    { n: 'Wall Duty', a: ['#b8301f', '#ecdfc0', '#7f5a38'], b: ['#23a08c', '#eef1f2', '#46506a'],
      aura() { skCaocaoFall(9, ['#ffffff', '#eef6fb'], 2, 34, 140); },
      back() { Z.cloak(Z.w.x, 'rgba(0,0,0,0.28)', { len: 64, wide: 12, flare: 17, hem: Z.w.t, hemW: 6.5 }); },
      hatB() { Z.f('M10-9Q9-27-5-31Q-19-32-25-21L-17-6Z', Z.w.m, 1.4); Z.s('M6-13L3-24M1-14L-5-27M-4-14L-13-26', 'rgba(20,10,10,0.45)', 1.2); Z.f('M4-25Q-2-34-12-33Q-23-32-25.6-21Q-23-19-20.4-23Q-17-21-14-26Q-10-23-6-27Q-2-23 4-25Z', '#fff', 1.2); },
      hat() {
        skCaocaoHelm(Z.m('steel', 1), '#d9ae3c'); Z.f('M9-12Q3-17-6-15.4Q-17-18-24-9Q-18-8-19 1Q-20 11-15 18L-2 17Q-9 8-8-1Q-6-9 9-12Z', Z.w.x, 1.5); Z.plume(Z.w.t, 'M8-11.6Q-6-11.6-8 0Q-8.6 9-3 14', 3.4);
        Z.f('M11.4-4L15-4.4L13.6 3.6ZM-24-9L-19-8.4L-22 0Z', '#dff4fc', 0.9);
        const q = (Z.now * 0.0005 + Z.p.idx * 0.4) % 1; if (q < 0.6 && !Z.ko && !skFxOff.on && !skinFlat) for (let i = 0; i < 3; i++) Z.o(14 + q * 22 + i * 3.4, 5 - q * 8 - i * 1.6, 2.2 + q * 4 - i * 0.5, `rgba(255,255,255,${0.55 * (1 - q / 0.6)})`, 0); },
      over() { Z.f('M-9-2L8-2L11 24Q0 30-12 24Z', Z.w.x, 1.5); Z.s('M-4 8L-6 25M2 8L3 26M7 8L8 24', 'rgba(0,0,0,0.3)', 1.4); Z.s('M-11.4 23.4Q0 28.6 10.6 23.4', Z.w.t, 4); Z.fur(Z.w.t, '#b8a888'); Z.o(6, 5, 3, Z.m('gold', 1), 1.1); },
      arm: (q, a, b) => Z.guard(a, b, Z.w.t, Z.w.m, 7, 0.45, 0.95),
      leg: (q, a, b) => { Z.guard(a, b, Z.w.t, Z.w.m, 9.4, 0.3, 0.98); at(Z.c, mix(a.x, b.x, 0.66), mix(a.y, b.y, 0.66), Math.atan2(b.y - a.y, b.x - a.x), () => { Z.l(0, -3.4, 0, 3.4, Z.w.m, 2.4); Z.l(7, -3, 7, 3, '#6b4a22', 2); }); } },
    /* the legion's tortoise: a shell of shields, and a helmet that looks out from under it */
    { n: 'The Tortoise', a: ['#b5291f', '#f0c24a', '#5f7a2c'], b: ['#24479c', '#e6edf4', '#3c3f4c'],
      back() { skCaocaoBack(() => {
        const c = Z.c, r = Math.sin(Z.now * 0.01) * 0.02 * Math.abs(Z.drag);
        Z.f('M-2-10Q-27-8-29 18Q-28 42-4 46L4 30L4 0Z', Z.w.x, 1.6);
        for (let i = 4; i >= 0; i--) { const a = 4.35 - i * 0.6; at(c, -5 + Math.cos(a) * 20, 18 + Math.sin(a) * 25, a + Math.PI / 2 + r * (i + 1), () => skCaocaoShield(21, 18, Z.w.m, Z.w.t)); } }); },
      hatB() { for (let i = 0; i < 4; i++) { const a = -1.32 - i * 0.5; at(Z.c, Math.cos(a) * 18, Math.sin(a) * 18, a + Math.PI / 2, () => skCaocaoShield(10, 14, Z.w.m, Z.w.t)); } },
      hat() { const g = Z.w.look ? '#8d94a6' : '#93ad4c', d = Z.w.look ? '#4c5264' : '#56702a';
        Z.f('M-12.6-2.2L-18 6L-9 4ZM-5.5-2.6L2-2.8L1 7Q-3.2 10.4-7 6Z', g, 1.2); Z.f('M-13-2Q-14-15 0-16Q10-17 14-12Q21-12 22-7Q22-2.6 17-2.4L-13-2Z', g, 1.5); Z.s('M-8-5L-9-10L-4-13L0-10L-2-5Z', d, 1.5); Z.s('M21.4-6Q16-4.4 11.6-6.6', Z.ink, 1.3); Z.o(19.4, -9, 0.9, Z.ink, 0);
        if ((Z.now + Z.p.idx * 900) % 3400 < 160 || Z.ko) Z.s('M5.4-10.6Q8.4-8.4 11.6-10.6', Z.ink, 1.8); else { Z.o(8.6, -11, 3.3, '#fff3b0', 1.1); Z.o(9.6, -10.2, 1.4, Z.ink, 0); Z.f('M4.8-11.4Q5.4-15.4 8.6-15.2Q12-15 12.2-11.6Z', d, 1); } },
      over() { Z.strips(17, Z.w.m, Z.w.t); Z.plate(Z.w.look ? '#e6edf4' : '#e8d08a'); Z.s('M1-1L1 34M-6 8L6.6 8M-6.6 17L7 17M-6 26L6 26', Z.w.look ? '#7b8494' : '#9a7426', 1.4); Z.belt(Z.w.x, Z.w.t); at(Z.c, -1, 5, 0.12, () => skCaocaoShield(18, 17, Z.w.m, Z.w.t)); },
      arm: skArm('bronze', '#f6d594'), leg: skLeg('bronze', '#f6d594') },
    /* he never leaves the arena: he wears it. Lamps in the arches, the awning out, and the crowd on its feet */
    { n: 'Full House', a: ['#7a1fa0', '#ffd548', '#f7f0df'], b: ['#0f8a5a', '#ffe88a', '#2a2d3a'],
      aura() { Z.glow(0, -74, 80, '255,206,84', 0.5); skCaocaoFall(13, ['#f7a8c4', '#fff4e0', '#ffd548'], 3, 42, 165, 1); },
      back() { Z.cloak(Z.w.m, 'rgba(0,0,0,0.3)', { len: 66, hem: '#ffd548', hemW: 5, wide: 14, flare: 15 }); },
      hatB() { const c = Z.c, n = 8, b = Math.sin(Z.now * 0.003) * 1.6;
        for (let i = 0; i < n; i++) { const a = -3.1 + i * 0.37, e = a + 0.37, m = (a + e) / 2, R = 38; c.beginPath(); c.moveTo(0, -8); c.lineTo(Math.cos(a) * R, -8 + Math.sin(a) * R); c.quadraticCurveTo(Math.cos(m) * (R - 6 + b), -8 + Math.sin(m) * (R - 6 + b), Math.cos(e) * R, -8 + Math.sin(e) * R); c.closePath(); c.fillStyle = i % 2 ? '#fbf4e0' : Z.w.m; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 1.3; c.stroke(); }
        for (let i = 0; i <= n; i++) { const a = -3.1 + i * 0.37; Z.o(Math.cos(a) * 38, -8 + Math.sin(a) * 38, 2, '#ffd548', 0.9); }
        Z.glow(0, -22, 26, '255,214,90', 0.8);
        const col = ['#e07a3a', '#3f9ad0', '#f4e4b8', '#62a852']; for (let i = 0; i < 7; i++) { const y = -24 - Math.abs(Math.sin(Z.now * 0.006 - i * 0.7)) * 4 - (i < 4 ? 6 : 0); Z.b(-15 + i * 5, y + 8, -15 + i * 5, y + 3, col[i % 4], 3, 1.6); Z.o(-15 + i * 5, y, 2.4, '#f0c8a0', 0.9); } },
      hat() { const s = Z.w.look ? '#3b3f52' : '#f3e6c8', d = Z.w.look ? '#6f7690' : '#b99a62', L = Z.ko ? '#5a4630' : '#ffc84a';
        Z.f('M-12.6-2.2L-17 5L-9 3.6ZM-5.5-2.6L1.2-2.8L0.4 6.6Q-3.2 9.6-6.4 5.6Z', Z.m('gold', 1), 1.2);
        Z.f('M-15-3L-18-31L-1-30L0-26L4-25.6L5-21L18-20L15-4Q0-1-15-3Z', s, 1.5); Z.s('M-16-11.6Q0-9.6 16-12M-17-20.6Q0-18.6 17-20', d, 1.6);
        Z.f('M-12.6-4.4L-12.8-8Q-11-11-9-8L-9-4.2ZM-5.6-4L-5.6-7.6Q-3.8-10.6-2-7.6L-2-3.8ZM1.6-3.8L1.6-7.6Q3.4-10.6 5.2-7.6L5.2-4ZM8.8-4.2L8.8-8Q10.8-11 12.4-8L12.4-4.6ZM-13.8-13.4L-14-17Q-12-20-10.2-17L-10-13.2ZM-6.4-12.8L-6.4-16.4Q-4.4-19.4-2.6-16.4L-2.6-12.6ZM1.2-12.6L1.2-16.4Q3-19.4 4.8-16.4L4.8-12.6ZM8.6-12.8L8.8-16.4Q10.8-19.4 12.6-16.4L12.4-13.2ZM-14.6-22.6L-14.8-26Q-13-28.6-11.2-26L-11-22.4ZM-7.2-22L-7.2-25.4Q-5.4-28-3.6-25.4L-3.6-21.8Z', L, 0.9);
        Z.l(-15, -2.8, 16, -3.9, '#ffd548', 3); },
      over() { Z.strips(18, Z.w.x, '#ffd548'); skMuscle(Z.m('gold', 1), '#8a5a14'); Z.f('M-7-2L1-3L7 30L1 34Z', Z.w.m, 1.2); Z.s('M-3-1L4 31', '#ffd548', 1.5); Z.b(-5.4, 33.4, 5.4, 32.6, Z.w.m, 4); Z.gem(1, 33, 2.2, '#fff3b0'); Z.pauldron(Z.m('gold', 1), Z.w.m, 1.2); }, arm: skArm('gold', '#fff3b0'), leg: skLeg('gold', '#fff3b0') }],
  zhaoyun: [null,
    /* he was the water boy once. The jar still rides on his head, and he has not spilled it yet */
    { n: 'Water Boy', a: ['#f3e4c0', '#3f86b8', '#b5602c'], b: ['#2d4a7c', '#f0c86a', '#f0c86a'],
      hatB() { const p = Z.p, c = Z.c, up = Z.ko || p.g ? 0 : clamp(p.vy * 0.9 + 4, 0, 11), tip = Z.ko ? -0.5 : Math.sin(Z.now * 0.004 + p.idx) * 0.07 - Z.drag * 0.035, b = Z.w.look;
        at(c, -2, -13 - up, tip, () => {
          Z.f('M-5-27L-6-33Q0-36 6-33L5-27Q15-23 14-12Q12-2 5 1L-5 1Q-12-2-14-12Q-15-23-5-27Z', b ? '#2fa08c' : '#c8713a', 1.6); Z.s('M-13.4-15Q0-10 13.4-15M-12.6-9Q0-4 12.6-9', b ? '#f0c86a' : '#fbe9c4', 2); Z.s('M-11-18Q-10-22-6-24', b ? '#b4f0dc' : '#f0b080', 2);
          Z.f('M-6-33Q0-36.4 6-33Q0-30.4-6-33Z', '#58b8e8', 1); Z.f('M5-29Q12-30 11-22L8.6-23Q9-27 5-26.6Z', b ? '#2fa08c' : '#c8713a', 1.1);
          if (!skFxOff.on && !skinFlat && (up > 1 || Math.abs(Z.drag) > 2)) for (let i = 0; i < 4; i++) { const q = (Z.now * 0.0022 + i * 0.27) % 1; Z.o(-4 + i * 3 - q * Z.drag * 3, -35 - Math.sin(q * 3.1) * 8, 1.9, '#7accf2', 0.7); } });
        Z.b(-8, -13.4, 6, -14.4, '#f7f0dc', 4.4); },
      over() { at(Z.c, -5, 1, 0.12 + Z.drag * 0.08 + Z.fl * 0.03, () => { Z.f('M-4-2L4-2L5 23L3.4 26L1 23L-1.4 26L-4 23L-6 25Z', Z.w.t, 1.3); Z.s('M-4.6 17L4.4 17M-4.4 13L4.2 13', Z.w.look ? '#2d4a7c' : '#fbf4e0', 1.6); }); Z.b(-7, 0, 6.6, 0.4, Z.w.t, 5); Z.b(4, 4, -5, 33, '#6b4a22', 2, 1.4); at(Z.c, -7, 34, skCaocaoHang(), () => { Z.b(0, 0, 0, 5, '#6b4a22', 1.4, 1.2); Z.f('M-6 5L6 5Q6 14 0 14Q-6 14-6 5Z', Z.w.look ? '#2fa08c' : '#c8713a', 1.3); }); } },
    /* every tomb has a cat that thinks it owns the place */
    { n: 'Tomb Cat', a: ['#23232c', '#f0b92e', '#1f9a90'], b: ['#f6f1e4', '#2f6fd8', '#2f6fd8'],
      back() { skCaocaoBack(() => { const t = Z.now * 0.0032 + Z.p.idx, c = Z.c, d = Z.drag, k = Math.sin(t) * 5, f = Math.sin(t * 1.7) * 5; for (const [q, w] of [[Z.ink, 8.4], [Z.w.m, 5.6]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(-3, 37); c.bezierCurveTo(-34 - d * 2, 48, -14 - d * 2 + k, 12, -31 - d * 3 + k, 2 + f * 0.4); c.quadraticCurveTo(-38 - d * 3 + k, -6, -29 - d * 3 + k + f, -11); c.stroke(); } Z.o(-25 - d * 1.5 + k * 0.5, 22, 4.4, Z.w.t, 1.2); }); },
      hatB() { Z.f('M-11-3L-13-24L-1-11Z', Z.w.m, 1.4); Z.f('M-9-9L-11-19L-5-11Z', Z.w.t, 0); },
      hat() { const w = Z.w.look, e = w ? '#2f6fd8' : '#ffd548';
        Z.f('M-6-3Q-17 3-16 18L-3 18Q-8 8-4 1Z', Z.w.m, 1.3); Z.s('M-13 5L-6 4M-15 10L-6 9.6M-15.4 15L-5 15', Z.w.t, 2.2);
        Z.f('M-12 3Q-14-13 1-13.6Q11-13 12.6-3Q18-1 17 4Q16 8 11 8Q6 12.6-1 11.4Q-10 11-12 3Z', Z.w.m, 1.5); Z.f('M-3-11.6L3-27L10-9.6Z', Z.w.m, 1.4); Z.f('M0.4-13L3.4-21.4L6.6-12Z', Z.w.t, 0);
        if (Z.ko) Z.s('M3-5L9 1M9-5L3 1', e, 2); else { Z.f('M1-1.6Q5-7 11-2Q6 2 1-1.6Z', e, 1); Z.l(6.6, -4, 6.6, -0.4, Z.ink, 1.8); Z.s('M1-1.6L-4-1M5 1L3 5', e, 1.5); }
        Z.f('M14.6-1.4L18-0.4L16 2Z', w ? '#e08a8a' : '#f0b92e', 0.6); Z.s('M11 4L21 8M10 5.6L18 12', w ? '#8a8272' : '#f6ecd0', 1.1); Z.s('M15.6 2.6Q14 6 11 5.4', w ? Z.ink : '#f0b92e', 1);
        Z.c.strokeStyle = Z.ink; Z.c.lineWidth = 3.4; Z.c.beginPath(); Z.c.arc(-11, -15, 3.6, 0, TAU); Z.c.stroke(); Z.c.strokeStyle = '#f0b92e'; Z.c.lineWidth = 1.8; Z.c.stroke(); Z.gem(0, -10, 2.4, Z.w.x); }, noEye: 1,
      over() { Z.skirt(19, 7, 11, Z.w.look ? '#2f6fd8' : '#f3e6c4', (l, w) => { Z.f('M0-4L6-4L9 22L1 22Z', Z.w.x, 0.8); Z.l(-w, l - 2, w, l - 2, '#f0b92e', 3); }); Z.f('M-10-3Q0-7 9-3Q10 10 0 13Q-10 10-10-3Z', '#f0b92e', 1.3); Z.s('M-8 2Q0 13 7 2', Z.w.x, 2.4); Z.o(1, 14, 3.4, '#ffe07a', 1.2); Z.l(1, 14, 1, 16.6, Z.ink, 1.4); Z.belt('#f0b92e', Z.w.x); },
      arm: (q, a, b) => Z.guard(a, b, Z.w.m, '#f0b92e', 6, 0.3, 0.9), leg: (q, a, b) => Z.guard(a, b, Z.w.m, '#f0b92e', 6.4, 0.2, 0.94) },
    /* the beetle that rolls the sun over the sky. Its wing cases open when he leaves the ground */
    { n: 'Sun Roller', a: ['#f4e8cc', '#12a0a0', '#e8b42c'], b: ['#2a2140', '#8a3fc0', '#d8dfe8'],
      back() { const o = skZhaoyunOpen(); skCaocaoBack(() => { const c = Z.c, g = Z.w.look ? '#d8dfe8' : '#f4c84a', f = Math.sin(Z.now * 0.05);
        if (o > 0.05) for (const k of [0, 1]) at(c, -4, 5, 0.2 + o * (0.85 + k * 0.5 + f * 0.16 * (k ? -1 : 1)), () => { c.save(); c.globalAlpha *= 0.72 * o; Z.f('M0 0Q-17 18-9 50Q-2 60 4 50Q10 24 0 0Z', Z.w.look ? '#e6d4ff' : '#fff0b0', 1.2); Z.s('M0 4L-3 50M-1 12Q-9 24-8 40M1 12Q6 24 4 42', Z.w.look ? '#9b6cd0' : '#d99a2c', 1.1); c.restore(); });
        for (const k of [1, 0]) at(c, -2, 1, 0.1 + k * 0.16 + o * (1.1 + k * 0.85), () => { Z.f('M1-4Q-19-3-20 19Q-18 39-4 47Q4 34 4 4Z', k ? g : Z.w.t, 1.6); if (!k) { Z.s('M-1 1Q-12 18-5 42M-7 1Q-17 18-9 37', Z.w.look ? '#4a1c74' : '#0a5c62', 1.5); Z.s('M-11 2Q-17 9-16 20', Z.w.look ? '#dcb4ff' : '#9af4e4', 2.4); Z.s('M3 0Q4 34-4 46', g, 1.8); } }); }); },
      hatB() { const g = Z.w.look ? '#5c2c8c' : '#0d7a80'; Z.glow(0, -27, 24, '255,196,60', Z.ko ? 0.3 : 0.9); skZhaoyunSun(0, -27, 9.6, Z.p.st === ST.KO ? 0 : (Z.p.rx || 0) * 0.04 * (Z.p.f || 1) + Z.now * 0.0008); for (const s of ['M-6-11L-15-19L-12-31L-9-30', 'M6-11L14-18L12-31L9-30']) Z.plume(g, s, 3.6); Z.s('M-15-19L-19-20M-14-25L-18-27M14-18L18-19M13-25L17-27', Z.ink, 2.6); },
      hat() { const g = Z.w.look ? '#d8dfe8' : '#f0c040'; Z.f('M-5-4Q-15 2-15 17L-3 17Q-8 6-4 0Z', Z.w.m, 1.3); Z.s('M-13 5L-6 4.4M-14 10L-6 9.6M-14.6 14.6L-5 14.4', Z.w.t, 2.2);
        Z.f('M-13 1Q-15-14 0-15L5-17.4L7.4-13.4L12.4-14L12.6-9.4L17-7.4L13.4-3.6L-5-4Q-8 0-8 4Z', Z.w.t, 1.5); Z.s('M-10-5Q-8-11 0-11.6', '#ffffff90', 2); Z.s('M-6-4.4Q0-9 12-5.4', g, 1.8); Z.l(-5, -4, 11, -4.2, g, 2.6); Z.s('M6.6 1.8L4 5.4M8-0.4L11 0.4', '#12396e', 1.3); },
      over() { const g = Z.w.look ? '#d8dfe8' : '#f0c040'; Z.skirt(19, 7, 11, Z.w.m, (l, w) => { Z.f('M0-4L6-4L9 22L1 22Z', Z.w.t, 0.8); Z.l(-w, l - 2, w, l - 2, g, 3); }); Z.plate(Z.w.t); Z.s('M-6 14Q0 18 6.6 14M-6.4 20Q0 24 6.6 20M-6 26Q0 30 6 26', g, 1.6); Z.f('M-10-3Q0-7 9-3Q10 10 0 13Q-10 10-10-3Z', g, 1.3); Z.s('M-7 2Q0 12 6 2', Z.w.t, 2.4); Z.belt(g, '#ffb01f'); },
      arm: (q, a, b) => Z.guard(a, b, Z.w.t, Z.w.x, 5.8), leg: (q, a, b) => { Z.guard(a, b, Z.w.t, Z.w.x, 6, 0.1, 0.9); at(Z.c, a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), () => Z.f('M8 3.4L12 8L14 3.2ZM15 3L19 7.4L21 2.8Z', Z.w.t, 1)); } },
    /* the boat that carries the sun by day, and (second colours) the moon by night. The oars never stop */
    { n: 'Sun Boat', a: ['#fffaf0', '#ffd548', '#1a3a9a'], b: ['#1b2250', '#f4f7ff', '#b4b0ea'],
      aura() { Z.glow(0, -84, 86, Z.w.look ? '190,214,255' : '255,196,66', 0.6); Z.rise(9, Z.w.look ? ['#ffffff', '#cfe0ff'] : ['#fff0a8', '#ffc53d', '#fffbe0'], 2.3, 34, 150); },
      back() { Z.cloak(Z.w.x, 'rgba(0,0,0,0.18)', { len: 66, wide: 15, flare: 20, hem: Z.w.t, hemW: 4, dots: Z.w.look ? '#ffffff' : '#ffe88a', star: 1, many: 1 }); },
      hatB() { const c = Z.c, b = Z.w.look, d = Z.drag;
        at(c, 0, -17, Math.sin(Z.now * 0.0022) * 0.07, () => { c.scale(0.9, 0.9);
          for (const [y, col, w] of [[-4, b ? '#8fb4f0' : '#2f9ad8', 4.6], [1, b ? '#dbe6ff' : '#8fe0f0', 3]]) { const s = Z.now * 0.006 + y; for (const [q, e] of [[Z.ink, 2], [col, 0]]) { c.strokeStyle = q; c.lineWidth = w + e; c.beginPath(); c.moveTo(-14, y); c.bezierCurveTo(-26 - d, y + 6 + Math.sin(s) * 5, -34 - d * 2, y - 8 + Math.sin(s - 1) * 5, -46 - d * 3, y + 2 + Math.sin(s - 2) * 6); c.stroke(); } }
          Z.glow(0, -19, 36, b ? '200,220,255' : '255,196,60', 1); at(c, 0, -19, 0, () => Z.rays(16, 12, 21, b ? '#dbe6f8' : '#ffd548'));
          Z.o(0, -19, 13, b ? '#eef3fb' : '#ffac1c', 1.6); if (b) { Z.o(-4, -22, 2.6, '#c4d0e4', 0); Z.o(4, -15, 3.4, '#c4d0e4', 0); Z.o(5, -24, 1.6, '#c4d0e4', 0); } else Z.o(-4, -23, 4, '#ffe07a', 0); }); },
      hat() { skZhaoyunCloth(Z.w.look ? '#dfe8fa' : Z.m('gold', 1), Z.w.look ? '#2c3a90' : '#1f7ad0'); Z.f('M9-5Q8-13 13-14Q17-11 13-5Z', Z.m('jade', 1), 1.1); Z.s('M2 0Q5-2.6 9-0.6M5 2L3 5.6', '#12396e', 1.4); Z.b(5, 11, 6, 19, Z.w.look ? '#2c3a90' : '#1f7ad0', 2.8, 1.8);
        const c = Z.c, b = Z.w.look, blue = b ? '#3a4aa0' : '#1f7ad0';
        at(c, 0, -17, Math.sin(Z.now * 0.0022) * 0.07, () => { c.scale(0.9, 0.9);
          for (let i = 0; i < 5; i++) at(c, -16 + i * 8, 0, Z.ko ? 0.3 : Math.sin(Z.now * 0.004 - i * 0.2) * 0.55, () => { Z.b(0, 0, 0, 7, b ? '#dbe4f4' : '#c8762c', 1.8, 1.8); Z.f('M-1.8 6L1.8 6L2 11L-2 11Z', b ? '#ffffff' : '#ffe07a', 1); });
          Z.f('M-25-8Q-33-13-33-25Q-38-27-37-32Q-30-34-27-27Q-27-16-18-11Q0-5 18-11Q27-16 27-27Q30-34 37-32Q38-27 33-25Q33-13 25-8Q15 4 0 4Q-15 4-25-8Z', b ? '#b4c2dc' : '#f0b02c', 1.6);
          Z.s('M-23-6.6Q0 1.4 23-6.6', blue, 2.8); Z.s('M-28-15L-32-14M-27-21L-32.6-20.6M28-15L32-14M27-21L32.6-20.6', blue, 2); Z.s('M-18-10Q0-4 18-10', b ? '#ffffff' : '#fff0a8', 1.3); }); },
      over() { const u = Z.w.look ? '#8fb4f0' : '#1f8fd0'; Z.skirt(21, 7, 12, Z.w.m, (l, w) => { Z.f('M-1-4L6-4L10 24L0 24Z', Z.m('gold', 1), 0.8); for (const y of [3, 9, 15]) Z.l(0, y, 9, y, u, 2.2); Z.l(-w, l - 2, w, l - 2, Z.w.t, 3.6); }); skScales(Z.m('gold', 1), u); Z.f('M-11-3Q0-8 10-3Q12 12 0 15Q-12 12-11-3Z', Z.m('sun', 1), 1.4); Z.s('M-8 2Q0 14 7 2', u, 2.6); Z.belt(u, Z.w.t); }, arm: skArm('gold', '#1f9ad0'), leg: skLeg('gold', '#1f9ad0') }],
  huangzhong: [null,
    { n: 'Wool Coat', a: ['#b5763c', '#f4ecd8', '#5f3a1e'], b: ['#9a3a6a', '#f4ecd8', '#4a2a18'],
      over() { Z.f('M-8-3Q-10 2-8 7Q-10 12-8 17Q-10 22-7 27L-1 28Q1 22-1 17Q1 12-1 7Q1 2 0-3Z', '#f4ecd8', 1.3); Z.f('M3-3L8-2Q9 4 8 8Q10 13 8 18Q9 23 7 27L4 27Z', '#f4ecd8', 1.2); Z.s('M-5 2q1.6 2 3 0M-6 9q1.6 2 3 0M-4 16q1.6 2 3 0M-6 22q1.6 2 3 0', '#b59a6c', 1.2); },
      arm: skSleeve('#f4ecd8') },
    { n: 'Harp Player', a: ['#2f8f8a', '#f0c860', '#f4ecd8'], b: ['#8e2f6e', '#f0c860', '#f4ecd8'],
      back() { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); for (const [q, w] of [[Z.ink, 6], ['#d8963c', 3.6]]) Z.s('M-8 30Q-26 26-24 6Q-24-2-30-4M-8 30Q-4 14-10 2Q-12-4-8-8', q, w); Z.s('M-24 3L-10 3', Z.ink, 4); Z.s('M-24 3L-10 3', '#f0c860', 2); Z.s('M-21 4L-18 24M-17 4L-14 27M-13 4L-10 28', '#fffbe0', 1.1); c.restore(); },
      hat() { Z.f('M-6-4Q-15 4-12 19L-3 17Q-7 6-3 0Z', Z.w.x, 1.3); Z.s('M-12 8L-5 8M-12.6 13L-5 13', Z.w.m, 2.2); Z.f('M-13-3Q-15-17 0-18Q13-17 13-6Q0-11-13-3Z', Z.w.x, 1.4); Z.s('M-12-7Q0-16 11-10M-8-13Q0-19 8-14', Z.w.m, 2.2); Z.s('M-13-3.4Q0-11 13-6', Z.w.t, 2.8); Z.s('M4 3Q7 5.6 9 2.6', Z.ink, 1.2); },
      over() { Z.s('M-4 3L-5 30M2 3L3 30', Z.w.x, 2); Z.s('M-6 1Q0 8 6 1', Z.w.t, 3); } },
    { n: 'Giant Helmet', a: ['#b5662c', '#e8c15a', '#8a2a20'], b: ['#7a2a5c', '#e8c15a', '#f4f0e4'],
      hatB() { Z.f('M-12-8Q-30-12-28-34Q-12-46 10-34Q14-24 8-14Z', Z.w.x, 1.5); Z.s('M-14-12L-25-24M-9-14L-18-34M-3-16L-6-39M3-16L5-37', 'rgba(31,26,23,0.4)', 1.4); },
      hat() { Z.f('M-16 9Q-20-18 0-21Q17-19 18-4L18 1L10 0L12 12L6 14L2 3L-2 4L-5 15Z', Z.m('bronze', 1), 1.7); Z.s('M-16-3Q0-12 18-4M-13 2Q-12-12 0-18', '#7a4a16', 1.5); Z.f('M9-1L14-1L13 8L10.6 8Z', Z.m('bronze', 1), 1.2); for (const [x, y] of [[-13, 8], [-10, 11], [-7, 13]]) Z.o(x, y, 1.1, '#ffe9a8', 0.6); },
      over() { Z.strips(19, '#7a3f1c', Z.w.t); skScales(Z.m('bronze', 1), '#7a4a16'); Z.pauldron(Z.m('bronze', 1), '#ffe0a0', 1.15); Z.belt(Z.w.x, '#e8c15a'); Z.b(4, 0, -6, 32, '#5f3a1e', 2.4, 1.6); }, arm: skArm('bronze', '#ffe0a0'), leg: skLeg('bronze', '#ffe0a0') },
    { n: 'The King', a: ['#2450c8', '#ffd548', '#f7f3e8'], b: ['#a02470', '#ffd548', '#f7f3e8'],
      aura() { Z.glow(0, -70, 76, '255,232,150', 0.6); if (!skFxOff.on) for (const [x, y, q] of [[-32, -120, 0], [30, -104, 1.6], [-38, -62, 3], [34, -50, 4.4], [4, -152, 2.2]]) Z.star(x, y, 9, q, '#fff3a8'); },
      back() { Z.cloak(Z.w.m, 'rgba(255,255,255,0.25)', { len: 70, dots: '#ffd548', r: 2.4, hem: '#ffffff', hemW: 7, wide: 18, flare: 22 }); },
      hat() { davidHair(Z.c, { band: '#ffd548' }, Z.ink, 11, Z.drag, Z.fl); Z.f('M-13-6L-17-26L-9-18L-6-31L0-20L7-32L9-18L17-25L13-7Q0-13-13-6Z', Z.m('sun', 1), 1.5); for (const [x, y, q] of [[-8, -12, '#e0508e'], [0, -14.4, '#3f8ae8'], [8, -12.4, '#35b880']]) Z.gem(x, y, 2.4, q); for (const [x, y] of [[-17, -26], [-6, -31], [7, -32], [17, -25]]) Z.o(x, y, 2.1, '#fff', 0.9); Z.s('M3 3Q6 5.8 9 2.8', Z.ink, 1.2); },
      over() { Z.skirt(27, 7.4, 13, Z.w.x, (l, w) => { Z.l(-w, l - 3, w, l - 3, '#ffd548', 5); Z.l(-w, l - 9, w, l - 9, Z.w.m, 2); Z.l(1, -4, 2, l, '#ffd548', 2.4); }); Z.plate(Z.w.x); Z.s('M1 0L1.4 33', '#ffd548', 2.4); Z.belt('#ffd548', '#3f8ae8'); Z.f('M-13-2Q0-9 11-2Q13 5 8 8Q0 13-9 9Q-14 5-13-2Z', '#ffffff', 1.4); for (const [x, y] of [[-8, 2], [-3, 5.6], [3, 5], [7, 1]]) Z.l(x, y, x, y + 2.4, Z.ink, 1.6); Z.gem(4, 10, 3, '#ffd548'); }, arm: skArm('gold', '#ffffff') }],
  enforcer: [null,
    { n: 'Pond Hockey', a: ['#8e1a24', '#f0d8a0', '#6b4424'], b: ['#f0ead8', '#2a4f9a', '#6b4424'],
      hat() { Z.f('M-12-3Q-13-18 0-19Q12-18 12.6-5Z', Z.w.m, 1.4); Z.s('M-11-11Q0-16 11-12', Z.w.t, 3.2); Z.b(-12.4, -3.6, 12.6, -5.4, Z.w.t, 4.6); Z.o(-1, -21.6, 5, Z.w.t, 1.3); Z.s('M-3-24L-1-21M1-24L0-20', 'rgba(31,26,23,0.4)', 1); },
      over() { const s = Z.fl, d = Z.drag; Z.tail(-5, 1, -14, 4, -21 - d, 14 + s, Z.w.t, 5); Z.b(-7, 0, 7, 0, Z.w.t, 5.4); Z.s('M-18 6L-15 10', Z.w.m, 2.4); } },
    { n: 'Lumberjack', a: ['#c8202c', '#1f1a1c', '#8a5a32'], b: ['#f4efe4', '#3a6a4a', '#8a5a32'],
      hat() { Z.f('M-12 0Q-14-19 0-20Q12-19 13-6Z', Z.w.look ? '#3a6a4a' : '#7a2a1c', 1.4); Z.f('M-14-6Q-8-13 0-11Q9-14 15-9Q16-3 11-3Q0-5-11-1Q-15-2-14-6Z', '#c9a878', 1.4); Z.f('M-12-2Q-16 4-12 12Q-7 14-4 8Q-3 2-5-2Z', '#c9a878', 1.4); Z.s('M-9-8L-8-4M-2-9L-2-5M6-10L6-6M-10 3L-9 9', '#8a6a3c', 1.4); },
      over() { Z.plate(Z.w.m); Z.s('M-3 0L-3 34M2.6 0L2.8 34M-6 7L6 7M-6.6 15L6.6 15M-6.4 23L6.4 23M-6 30L6 30', Z.w.t, 2.2); Z.f('M-10-4Q0-8 9-4L10 5L-10 6Z', Z.w.m, 1.4); Z.s('M-6-4L-6 5M0-6L0 5M5-5L6 5M-10 1L10 0', Z.w.t, 2); Z.belt('#5a3a22', '#e8c15a'); Z.f('M3-5L10-2L6 4L1 1Z', '#c9a878', 1.1); }, arm: skSleeve('#c9a878') },
    { n: 'Net Keeper', a: ['#d01830', '#ffffff', '#23262e'], b: ['#f8f6f0', '#c8102e', '#2a5fc0'],
      hat() { const a = Z.w.look ? '#2a5fc0' : '#f8f6f0', b = Z.w.look ? '#ffffff' : '#d01830'; Z.f('M-13 3Q-15-17 1-18Q13-17 15-5L16 4L11 13L2 13L-5 8Z', a, 1.6); Z.f('M-13-2Q-8-17 1-18L9-15Q0-10-3 0L-5 8L-13 3Z', b, 1.2); Z.f('M1-4Q8-7 14-3L14 1Q8 3 2 1Z', '#1b1d24', 1.2); Z.s('M5-5L5 2M9-5.4L9 2M1-1.6L14-1.6', '#dbe2ea', 1.3); for (const [x, y] of [[6, 6], [9, 6.4], [6, 9.4], [9, 9.6]]) Z.o(x, y, 0.95, Z.ink, 0); Z.f('M4-16L6-12L10-13L8-9L11-7L6-7L4-9L2-7L3-11L0-12Z', b, 0.8); }, noEye: 1,
      over() { Z.f('M-9-1Q0-5 8-1L11 18L9 34L-9 34L-11 16Z', Z.w.m, 1.6); Z.f('M-5 8L6 8L7 24L-6 24Z', Z.w.t, 1.2); Z.s('M-9 29L9 29', Z.w.t, 3); Z.s('M0.6 10L3 14L6 13.4L4 17L1 22L-2 17L-4.6 13.4L-1.6 14Z', Z.w.m, 1.8); Z.f('M-14-5Q-2-10 12-5L13 5L-14 6Z', Z.w.m, 1.4); Z.l(-13, 2.6, 12, 1.8, Z.w.t, 2.4); },
      leg(q, a, b) { Z.guard(a, b, Z.w.t, Z.w.m, 11, -0.16, 0.84); }, arm(q, a, b) { Z.guard(a, b, Z.w.m, Z.w.t, 9, 0.1, 0.8); } },
    { n: 'Ice King', a: ['#b81232', '#dff6ff', '#8fd8f2'], b: ['#ffffff', '#7fd4f4', '#3f9ad0'],
      aura() { Z.glow(0, -66, 78, '140,222,255', 0.6); Z.rise(15, ['#ffffff', '#c8f0ff', '#8fd8f2'], 2.6, 38, 150); },
      back() { Z.cloak(Z.w.m, 'rgba(120,200,240,0.6)', { len: 60, cut: 1, hem: '#ffffff', hemW: 7, wide: 17, flare: 21 }); },
      hatB() { Z.f('M-13-4L-22-28L-13-19L-11-38L-3-22L3-42L7-22L16-34L13-5Z', Z.m('ice', 1), 1.5); Z.s('M-11-34L-9-14M3-38L2-16M-20-25L-12-10M15-30L10-12', '#fff', 1.4); },
      hat() { Z.f('M12-4Q11-15 0-14Q-14-13-13 2L-9 8L-3 6L-2-3.6Z', Z.w.look ? '#eaf8ff' : '#dff6ff', 1.5); Z.s('M-12-5Q0-13 12-7', '#eab52e', 3.4); for (const [x, y] of [[-7, -8.4], [0, -10], [7, -9]]) Z.gem(x, y, 1.9, '#3f9ae0'); Z.f('M-1.6-3L14-4L15 3L-0.6 3Z', 'rgba(110,205,245,0.7)', 1.1); Z.f('M-5 7L10 6L9 12L6 18L4 13L1 21L-1 13L-4 15Z', '#f4fcff', 1.2); },
      over() { Z.plate(Z.w.m); Z.f('M0 6L4 12L2 16L5 22L0 28L-5 22L-2 16L-4 12Z', Z.m('ice', 1), 1.2); Z.f('M-12 5L-18-13L-9-5L-5-15L0-5L7-14L8-3L15-8L11 6Z', Z.m('ice', 1), 1.4); Z.fur('#ffffff', '#a8d0e4'); Z.belt('#eab52e', '#3f9ae0'); }, arm: skArm('ice', '#ffffff'), leg: skLeg('ice', '#eab52e') }],
  matador: [null,
    { n: 'Emerald', a: ['#1a7a52', '#f0c850', '#d8382a'], b: ['#1c1a24', '#f4f4f8', '#e8409a'],
      over() { Z.s('M-4 4Q0 7-3 10T-3 17M-5 21Q-2 18 1 21', Z.w.t, 1.6); for (const [x, y] of [[-3, 5], [-1, 12], [-4, 18]]) Z.o(x, y, 1.5, Z.w.t, 0.5); Z.s('M-6 1L5 0', Z.w.t, 2.4); }, hatB() { Z.o(-13, 2, 4.8, Z.w.x, 1.2); Z.o(-13, 2, 2, '#ffd0dc', 0); } },
    { n: 'Cavalier', a: ['#2a4a9a', '#f4e2b0', '#d02f20'], b: ['#26222c', '#f090c0', '#f04aa0'],
      back() { Z.cloak(Z.w.m, 'rgba(0,0,0,0.3)', { len: 38, hem: Z.w.t, wide: 12, flare: 16 }); },
      hatB() { const s = Z.fl; const c = Z.c; c.save(); c.rotate(s * 0.02); Z.f('M0-14Q-14-34-34-24Q-40-18-36-10Q-30-18-22-16Q-10-14-4-10Z', '#ffffff', 1.4); c.restore(); Z.s('M-4-13Q-18-26-32-18', '#b8b0a4', 1.2); },
      hat() { Z.f('M-9-6Q-9-19 1-19Q11-19 10-8Z', '#2a1c22', 1.4); Z.f('M-21-9Q-10-3 1-5Q13-7 22-13Q20-3 10-2Q-12 1-21-9Z', '#2a1c22', 1.4); Z.s('M-9-7Q0-5 10-9', Z.w.x, 3); Z.gem(6, -9, 2.2, '#ffd548'); Z.s('M5 4.6Q9 2.6 12 4.4M6 8L7 11', '#2a1c22', 1.6); },
      over() { Z.f('M-8-4Q0-7 8-3L7 4L3 2L0 6L-3 2L-7 5Z', '#ffffff', 1.2); } },
    { n: 'Black Bull', a: ['#7a1f1c', '#e0a83c', '#e03a24'], b: ['#17151c', '#dbe2ea', '#f04aa0'],
      hatB() { Z.f('M-6-10Q-22-8-24-26Q-14-18-3-17Z', Z.m('bone', 1), 1.5); Z.f('M-24-26L-22-17L-19-20Z', '#2a2024', 0); },
      hat() { const h = Z.w.look ? '#f1ece4' : '#2a2226'; Z.f('M-12 5Q-15-13-2-16Q9-17 13-8L21 1Q23 8 17 9Q11 12 6 8Q-2 13-12 5Z', h, 1.6); Z.f('M2-13Q8-16 14-30Q22-16 9-9Z', Z.m('bone', 1), 1.5); Z.f('M14-30L17.6-21L12-23Z', '#2a2024', 0); Z.f('M-9-9L-19-6L-11-3Z', h, 1.3); Z.eye(9, -4, '#ffd548', '255,200,60'); Z.o(18, 3.6, 1.2, '#8a5a5a', 0); Z.s('M17 8Q20 13 22 8', '#ffd548', 2); Z.s('M-4-14Q1-10 5-13', Z.w.t, 2); }, noEye: 1,
      over() { Z.plate(Z.w.m); Z.s('M-5 6L5 12M-5 13L5 19M-5 20L5 26M5 6L-5 12M5 13L-5 19M5 20L-5 26', Z.w.t, 1.4); Z.b(-5.6, 32, 5.6, 31.6, Z.w.x, 5); Z.pauldron('#2a2226', Z.w.t, 1.15); }, arm: skArm(['t'], '#2a2226'), leg: skLeg(['t'], '#2a2226') },
    { n: 'Suit of Lights', a: ['#f0b42c', '#fff6cc', '#e02a2a'], b: ['#1a1820', '#ffe08a', '#ff4aa8'],
      aura() { Z.glow(0, -68, 76, '255,200,90', 0.5); if (skFxOff.on) return; const c = Z.c, a = c.globalAlpha; for (let i = 0; i < 12; i++) { const q = (Z.now * 0.00034 + i * 0.381) % 1; c.globalAlpha = a * Math.min(1, q * 6, (1 - q) * 3); c.save(); c.translate(Math.sin(i * 2.4 + q * 5) * (18 + i % 3 * 9), -150 + q * 148); c.rotate(i + q * 7); c.beginPath(); c.ellipse(0, 0, 3.8, 2.2, 0, 0, TAU); c.fillStyle = i % 3 ? '#f2608e' : '#ffd0dc'; c.fill(); c.restore(); } c.globalAlpha = a; },
      hatB() { const c = Z.c; c.save(); c.translate(-2, -8); Z.rays(13, 10, 31, '#ffd548', -2.9, -0.5); for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.4; Z.gem(Math.cos(a) * 20, Math.sin(a) * 20, 2.2, i % 2 ? '#e0508e' : '#fff3b0'); } c.restore(); },
      hat() { Z.f('M-12-3Q-21-6-15-13Q-11-17-5-14Q0-17 5-14Q11-18 16-13Q19-8 11-5Q0-8-12-3Z', Z.m('sun', 1), 1.5); Z.f('M-11-5L-3-5L-4 5Q-9 4-10 1Z', '#1b171c', 0); for (const x of [-9, -3, 3, 9]) Z.gem(x, -10.6, 1.6, '#e0508e'); Z.o(-13, 3, 4.6, '#d01f48', 1.2); Z.o(-13, 3, 1.9, '#ffb0c8', 0); },
      over() { Z.star(-3, 8, 5, 0); Z.s('M-5 4Q-1 8-4 12T-4 20M-6 22L2 24', Z.w.t, 2); for (const [x, y, q] of [[-3, 6, '#e0508e'], [-2, 13, '#3f9ae8'], [-4, 19, '#e0508e']]) Z.gem(x, y, 1.8, q); Z.star(4, 20, 6, 2.4); Z.pauldron(Z.m('sun', 1), '#fff6cc', 1.2); } }],
  calavera: [null,
    { n: 'Music Man', a: ['#22242c', '#dbe2ea', '#d8402f'], b: ['#f4ead6', '#8a4fc0', '#2a8f8a'],
      hat() { paintSkull(Z.c, Z.ink, Z.w.t === '#dbe2ea' ? '#d8402f' : Z.w.t, Z.ko); Z.f('M-8-7Q-6-27 1-27Q8-27 9-9Z', Z.w.m, 1.4); Z.f('M-27-15Q-20-3 0-5Q20-7 27-19Q27-7 14-3Q-16 4-27-15Z', Z.w.m, 1.5); Z.s('M-25-12Q-16-1 0-2Q18-4 25-14', Z.w.t, 2); Z.s('M-7-10Q0-8 8-12', Z.w.x, 3); Z.s('M-2-22L0-15L3-22', Z.w.t, 1.6); },
      over() { Z.f('M1 0L7-1L8 6L5 4L3 7Z', Z.w.x, 1.1); for (const y of [9, 14, 19]) Z.o(2.4, y, 1.5, Z.w.t, 0.7); } },
    { n: 'Jaguar', a: ['#c8782a', '#ffd24a', '#1f8a80'], b: ['#f6f0e4', '#7a4fb0', '#7a4fb0'],
      back() { Z.cloak(Z.w.look ? '#f1ecf6' : '#e8a43c', Z.w.look ? '#b8a8cc' : '#a8641c', { len: 52, cut: 1, dots: '#2f1c14', many: 1, r: 2, wide: 12, flare: 14 }); },
      hat() { paintSkull(Z.c, Z.ink, Z.w.t, Z.ko); const a = Z.w.look ? '#f1ecf6' : '#eba43c'; Z.f('M-14 10Q-19-6-12-14Q-15-23-7-20L-2-17L4-18Q9-24 11-16L20-12L23-7L18-5L7-7Q-5-7-6 4L-8 11Z', a, 1.5); for (const [x, y] of [[-11, -4], [-8, -12], [-12, 4], [-1, -12], [4, -14]]) Z.o(x, y, 1.6, '#2f1c14', 0); Z.o(12, -12, 1.5, '#35c880', 0.8); Z.o(21, -8.6, 1.9, Z.ink, 0); Z.f('M9-6.6L11-1.6L13-6.4L16-2L18-5.6Z', '#fff', 0.9); Z.f('M-5 9L9 9L8 14L-3 14Z', a, 1.2); Z.f('M1 9.4L3 6L5 9.4L7 6.6L8.4 9.4Z', '#fff', 0.7); },
      over() { Z.s('M-7 1Q0 11 7 1', Z.ink, 4.4); Z.s('M-7 1Q0 11 7 1', Z.w.x, 2.6); for (const [x, y] of [[-4, 5], [0, 7], [4, 5]]) Z.f(`M${x - 1.6} ${y}L${x} ${y + 5}L${x + 1.6} ${y}Z`, '#fff', 0.8); } },
    { n: 'Eagle', a: ['#2a5fa8', '#f4c040', '#f4efe2'], b: ['#fbf4e4', '#9a5ae0', '#7a3fc0'],
      back() { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); Z.wing(6, 48, Z.w.look ? ['#f4efe2', '#9a5ae0'] : ['#7a4a26', '#f4efe2'], -2.5, -4.1, 6, -3, 6); c.restore(); },
      hatB() { for (const [a, b] of [[-26, -18], [-24, -28], [-16, -35]]) Z.f(`M-4-8Q${a + 4} ${b - 4} ${a} ${b}Q${a + 8} ${b + 10}-8-2Z`, Z.w.look ? '#c8a4f0' : '#d8402f', 1.2); },
      hat() { paintSkull(Z.c, Z.ink, Z.w.t, Z.ko); Z.f('M-13 8Q-17-12-2-18Q10-20 17-12L27-8Q28-1 23 2Q24-4 17-5L6-7Q-5-6-6 5L-8 10Z', '#f7f3e8', 1.5); Z.f('M15-12L27-8Q28-1 23 2Q24-4 15-5Z', Z.m('gold', 1), 1.3); Z.o(10, -11.4, 2.3, '#ffd548', 0.9); Z.o(10.6, -11.4, 1.1, '#17131a', 0); Z.s('M-10-2L-12 6M-8-8L-11-3M-3-12L-7-9', '#a89c88', 1.4); Z.f('M-5 9L11 8L8 14L-3 14Z', Z.m('gold', 1), 1.2); },
      over() { Z.strips(17, Z.w.m, Z.w.t); skScales(Z.w.m, Z.w.t); Z.belt(Z.w.x, '#35c8b8'); Z.f('M-10-3Q0-7 9-3Q9 8 0 10Q-10 8-10-3Z', Z.m('gold', 1), 1.3); Z.gem(0.6, 3.4, 2.8, '#35c8b8'); }, arm: skArm('gold', '#35c8b8'), leg: skLeg('gold', '#35c8b8') },
    { n: 'Feather King', a: ['#127a70', '#ffd24a', '#e0407e'], b: ['#fffaf0', '#a35cf0', '#a35cf0'],
      aura() { Z.glow(0, -72, 82, '255,176,60', 0.55); Z.rise(13, ['#ffb030', '#ffd24a', '#ff8a30'], 3, 34, 150); },
      back() { Z.cloak(Z.w.look ? '#7a3fc8' : '#e0407e', 'rgba(0,0,0,0.25)', { len: 62, cut: 1, hem: '#ffd24a', hemW: 5, dots: '#ffd24a', r: 2.4, wide: 15, flare: 18 }); },
      hatB() {
        const c = Z.c, cols = Z.w.look ? ['#a35cf0', '#e0c8ff', '#7a3fc8'] : ['#1fae7a', '#37d49a', '#1590a0'], sw = Math.sin(Z.now * 0.004) * 0.03 - Z.drag * 0.012;
        for (let i = 0; i < 11; i++) { const a = -3.5 + i * 0.28 + sw, l = 34 + 12 * Math.sin(i / 10 * Math.PI); c.save(); c.rotate(a); Z.f(`M8-2Q${l - 8}-7 ${l} 0Q${l - 8} 7 8 2Z`.replace(/(\d+\.\d{2})\d+/g, '$1'), cols[i % 3], 1.2); Z.o(l - 6, 0, 2.5, '#ffd24a', 0.8); Z.o(l - 6, 0, 1.1, '#d8402f', 0); c.restore(); }
      },
      hat() { paintSkull(Z.c, Z.ink, Z.w.look ? '#a35cf0' : '#f39a1e', Z.ko); Z.f('M-13 2Q-15-12-8-14L-4-18L0-14L4-19L8-14Q13-12 13-5Q0-10-8-5L-9 4Z', Z.m('sun', 1), 1.5); for (const [x, y, q] of [[-8, -8, '#35c8b8'], [0, -11, '#e0407e'], [8, -9, '#35c8b8']]) Z.gem(x, y, 2.3, q); Z.o(-10, 5, 4, Z.m('gold', 1), 1.1); Z.gem(-10, 5, 1.9, '#35c8b8'); },
      over() { Z.strips(18, Z.w.m, '#ffd24a'); skScales(Z.m('gold', 1), '#127a70'); Z.belt(Z.w.x, '#35c8b8'); Z.f('M-12-3Q0-8 11-3Q12 12 0 15Q-13 12-12-3Z', Z.m('sun', 1), 1.4); Z.s('M-9 1Q0 13 8 1', '#35c8b8', 3); Z.o(0, 4, 3.6, '#fffdf6', 1); Z.o(-1.2, 3.4, 0.9, '#17131a', 0); Z.o(1.3, 3.4, 0.9, '#17131a', 0); }, arm: skArm('gold', '#e0407e'), leg: skLeg('gold', '#e0407e') }],
};

/* ----------------------------- what script.js calls ----------------------------- */
const skinLooks = {};
/* the hero as dressed in outfit k, in their own (0) or second (1) colours */
function skinDressed(id, look, k) {
  const key = id + look + k;
  if (skinLooks[key]) return skinLooks[key];
  const S = SKIN_OUTFIT[id] && SKIN_OUTFIT[id][k], base = look ? SECOND[id] : CHAR[id];
  if (!S) return base || CHAR[id];
  const [m, t, x = t] = look ? S.b : S.a, dye = SKIN_DYE[id](m, t, x);
  const wear = { ...base.wear, ...dye, m, t, x, look, S, slit: !!look, hd: look ? '#1c2f78' : '#17181f' };
  if (id === 'matador') wear.fold = 'rgba(30,0,10,0.4)';
  return (skinLooks[key] = Object.assign(Object.create(CHAR[id]), { body: dye.body, accent: dye.accent || base.accent, wear }));
}
function skinSet(c, ch, p, pose, now, ink) {
  Z.c = c; Z.ink = ink; Z.now = now; Z.w = ch.wear; Z.p = p; Z.pose = pose; Z.ko = p.st === ST.KO;
  Z.drag = clamp(p.vx * p.f, -4, 8); Z.fl = Math.sin(now * 0.012 + p.idx) * 2;
  c.lineCap = 'round'; c.lineJoin = 'round';
}
/* one part of an outfit: 'aura', 'back', 'over', 'hatB', 'hat'. True when this outfit has it */
function skinPart(what, c, ch, p, pose, now, ink) {
  const S = ch.wear && ch.wear.S;
  if (!S || !S[what]) return false;
  c.save(); skinSet(c, ch, p, pose, now, ink);
  if (what === 'over') { c.translate(pose.sh.x, pose.sh.y); c.rotate(Math.atan2(pose.sh.x - pose.hip.x, pose.hip.y - pose.sh.y)); }
  Z.swap = ch.wear.look ? what === 'over' ? 2 : 1 : 0;
  S[what](Z);
  Z.swap = 0;
  c.restore();
  return true;
}
/* armour on a limb: 'arm' from elbow to hand, 'leg' from knee to foot */
function skinLimb(what, c, ch, p, pose, now, ink, a, b) {
  const S = ch.wear && ch.wear.S;
  if (!S || !S[what]) return;
  c.save(); skinSet(c, ch, p, pose, now, ink); S[what](Z, a, b); c.restore();
}

/* whose weapon is being drawn. Returns whose it was before */
let skinHand = null;
function skinHands(p) { const was = skinHand; skinHand = p; return was; }
const skinArms = (p, type) => { const L = p && p.wsk && SKIN_WEAPON[p.c]; return L && CHAR[p.c].weapon === type ? L[p.wsk] : null; };
/* a scene also draws the loser's weapon: one that is not skinHand's own kind is looked up with the other fighter */
const skinArm = type => (!skinHand || CHAR[skinHand.c].weapon === type ? skinArms(skinHand, type) : game && game.players[skinHand.idx] === skinHand ? skinArms(game.players[1 - skinHand.idx], type) : null);
/* A look that is not unlocked yet is a mystery: the hero screen shows its name and its outline, nothing else. hidO: the whole hero, hidW: only the weapon.
 * Drawn on a sheet of its own, filled with one colour and laid on top, because canvas filters do not work in Safari */
const SKIN_DARK = '#0b0908', SKIN_RIM = 'rgba(233,192,76,0.9)';
let skinSheets = null;
function skinShade(c, draw) {
  const w = c.canvas.width, h = c.canvas.height, T = c.getTransform(), [a, b] = skinSheets || (skinSheets = [0, 1].map(() => document.createElement('canvas').getContext('2d')));
  for (const q of [a, b]) { if (q.canvas.width !== w || q.canvas.height !== h) { q.canvas.width = w; q.canvas.height = h; } q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, w, h); }
  a.save(); a.setTransform(T); skinFlat = true; try { draw(a); } finally { skinFlat = false; } a.restore();
  a.setTransform(1, 0, 0, 1, 0, 0); a.globalAlpha = 1;
  /* a see-through shine has no outline: what is half clear goes, what is nearly solid becomes solid */
  for (const op of ['destination-in', 'source-over']) { a.globalCompositeOperation = op; for (let i = 0; i < 3; i++) a.drawImage(a.canvas, 0, 0); }
  b.drawImage(a.canvas, 0, 0);
  for (const [q, col] of [[a, SKIN_DARK], [b, SKIN_RIM]]) { q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'source-over'; }
  const d = Math.max(1, w / 260);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 8; i++) c.drawImage(b.canvas, Math.cos(i * Math.PI / 4) * d, Math.sin(i * Math.PI / 4) * d);
  c.drawImage(a.canvas, 0, 0); c.restore();
}
function skinWeapon(c, type, now, ink, tail) {
  const S = skinArm(type);
  if (!S) return false;
  if (skinHand && skinHand.hidW && !skinHand.hidO) {
    const p = skinHand;
    p.hidW = 0; /* it draws itself the plain way, on the sheet */
    try { skinShade(c, q => skinWeapon(q, type, now, ink, tail)); } finally { p.hidW = 1; }
    return true;
  }
  Z.c = c; Z.ink = ink; Z.now = now; Z.foot = tail || 56;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; S.d(Z); c.restore();
  return true;
}
/* David's sling and stones: 'cord', 'hide', 'stone' */
const skinSling = (what, plain) => { const S = skinArm('sling'); return S ? (skinHand && skinHand.hidW ? SKIN_DARK : S[what]) : plain; };
function skinStoneGlow(c, x, y, r) { const S = skinArm('sling'); if (S && S.light && !(skinHand && skinHand.hidW)) { Z.c = c; Z.glow(x, y, r * 2.8, S.light, 0.9); } }

/* ----------------------------- rounds played, what is open, what is worn -----------------------------
 * Kept on this device as { hero: [rounds, outfit, weapon] }. Anything odd in there counts as nothing */
const SKIN_KEY = 'bz_skins_v1';
let skinRec = {};
const skinInt = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0);
function skinLoad() {
  try {
    const v = JSON.parse(localStorage.getItem(SKIN_KEY));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    const R = {};
    for (const id in SKIN_WEAPON) if (Array.isArray(v[id])) R[id] = [skinInt(v[id][0], 1e6), skinInt(v[id][1], SKIN_MAX - 1), skinInt(v[id][2], SKIN_MAX - 1)];
    skinRec = R;
  } catch (e) { /* private mode, or not readable */ }
}
skinLoad();
/* back into the plain outfit */
function skinPlain(id) { skinOf(id)[1] = 0; skinSave(); }
function skinSave() { try { localStorage.setItem(SKIN_KEY, JSON.stringify(skinRec)); } catch (e) { /* private mode */ } }
const skinOf = id => skinRec[id] || (SKIN_WEAPON[id] ? (skinRec[id] = [0, 0, 0]) : [0, 0, 0]);
const skinOpen = (id, kind, k) => skinOf(id)[0] >= SKIN_AT[kind][k];
const skinList = kind => (kind === 'o' ? SKIN_OUTFIT : SKIN_WEAPON);
const skinName = (id, kind, k) => (k && skinList(kind)[id] ? skinList(kind)[id][k].n : 'Classic');
const skinWorn = (id, kind) => { const k = skinOf(id)[kind === 'o' ? 1 : 2]; return skinOpen(id, kind, k) ? k : 0; };
/* outfit and weapon as one small number, 0 to 24. That is all that travels online */
const skinMine = id => skinWorn(id, 'o') * SKIN_MAX + skinWorn(id, 'w');
function skinWear(p, v) { v = skinInt(v, SKIN_MAX * SKIN_MAX - 1); p.osk = v / SKIN_MAX | 0; p.wsk = v % SKIN_MAX; }
const skinCode = p => (p.osk | 0) * SKIN_MAX + (p.wsk | 0);
/* two of the same hero: the second one always gets the other set of colours, on every screen */
function skinMirror(g) { const [a, b] = g.players; if (a && b && a.c === b.c && ((a.look | 0) === (b.look | 0) || ((a.osk || b.osk) && (a.look === 1) === (b.look === 1)))) b.look = a.look === 1 ? 0 : 1; }

const skinMore = n => `${n} more round${n === 1 ? '' : 's'}`;
/* a finished round, won or lost: counts it for the hero and leaves the line for the win screen in g.skin = [words, something new] */
function skinPlayed(g, id) {
  if (g.skinR === g.round || !SKIN_WEAPON[id]) return;
  g.skinR = g.round;
  skinLoad(); /* another tab may have counted too */
  const R = skinOf(id), n = ++R[0], won = g.skinWon || (g.skinWon = []);
  skinSave();
  for (const [kind, word] of [['o', 'outfit'], ['w', 'weapon']]) { const k = SKIN_AT[kind].indexOf(n); if (k > 0) won.push(`${word}: ${skinName(id, kind, k)}`); }
  const next = skinNext(id);
  g.skin = won.length ? [`New ${won.join(', ')}`, 1] : next ? [`${skinMore(next[0])} for a new ${next[1]}`, 0] : null;
}
/* [rounds to go, what] */
function skinNext(id) {
  const n = skinOf(id)[0], o = SKIN_AT.o.find(q => q > n), w = SKIN_AT.w.find(q => q > n);
  if (!o && !w) return null;
  return o === w ? [o - n, 'outfit and weapon'] : !w || o < w ? [o - n, 'outfit'] : [w - n, 'weapon'];
}

/* the two rows on the hero screen. A locked one shows its name and its outline, and is not kept */
const skinTry = { o: 0, w: 0 };
function skinStep(kind, d) {
  const id = selectedChar, k = ((skinTry[kind] || skinWorn(id, kind)) + d + SKIN_MAX) % SKIN_MAX;
  if (skinOpen(id, kind, k)) { skinTry[kind] = 0; skinLoad(); skinOf(id)[kind === 'o' ? 1 : 2] = k; skinSave(); } else skinTry[kind] = k;
  skinSync();
}
function skinSync() {
  const id = selectedChar, n = skinOf(id)[0];
  for (const row of document.querySelectorAll('[data-skin]')) {
    const kind = row.dataset.skin, k = skinTry[kind] || skinWorn(id, kind), open = skinOpen(id, kind, k), next = SKIN_AT[kind].find(q => q > n);
    row.querySelector('.val').textContent = skinName(id, kind, k);
    row.classList.toggle('locked', !open);
    row.nextElementSibling.textContent = !open ? `Play ${skinMore(SKIN_AT[kind][k] - n)}` : next ? `Next: ${skinMore(next - n)}` : '';
    row.nextElementSibling.classList.toggle('locked', !open);
  }
  syncProgress();
  for (const pv of [...previews, sagaPv, guidePv]) if (pv.p && pv.p.c === id) skinWear(pv.p, skinMine(id));
  if (stagePv.p && stagePv.p.c === id) { stagePv.p.osk = skinTry.o || skinWorn(id, 'o'); stagePv.p.wsk = skinTry.w || skinWorn(id, 'w'); stagePv.p.hidO = skinTry.o ? 1 : 0; stagePv.p.hidW = skinTry.w ? 1 : 0; }
}
function skinSetup() {
  for (const row of document.querySelectorAll('[data-skin]')) for (const [q, d] of [['.l', -1], ['.val', 1], ['.r', 1]]) row.querySelector(q).addEventListener('click', () => skinStep(row.dataset.skin, d));
}
/* the line on the win screen, above the result */
function skinNote(c, g, x, y) {
  const S = g.skin;
  if (!S) return;
  c.save(); c.textAlign = 'left'; c.textBaseline = 'middle';
  if (S[1]) { fitFont(c, S[0], '800', 26, 400); const w = c.measureText(S[0]).width; c.fillStyle = '#e9c04c'; c.fillRect(x - 10, y - 18, w + 20, 36); c.fillStyle = '#17110e'; c.fillText(S[0], x, y + 1); }
  else { c.font = `700 20px ${HEAD}`; c.fillStyle = '#b9ab8a'; c.fillText(S[0], x, y); }
  c.restore();
}
