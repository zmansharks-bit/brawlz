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
/* David and the Enforcer: something that hangs. Inside fn, +y is down on the screen however the rest is turned */
const skDavidHang = (x, y, at, fn, swing = 0.16) => { const c = Z.c, T = c.getTransform(), k = T.a * T.d - T.b * T.c < 0 ? -1 : 1; c.save(); c.translate(x, y); c.rotate(Math.atan2(T.a * k, -T.c * k) - Math.PI / 2 + Math.sin(Z.now * 0.005 + at) * swing); fn(); c.restore(); };
/* a six-pointed star of two triangles */
const skDavidStar = (x, y, r, a, fill, line, lw = 1.2) => {
  const c = Z.c; c.save(); c.translate(x, y); c.rotate(a); c.beginPath();
  for (let i = 0; i < 12; i++) { const q = i % 2 ? r * 0.577 : r, b = i * Math.PI / 6; c.lineTo(Math.cos(b) * q, Math.sin(b) * q); }
  c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = lw; c.stroke();
  if (r > 9) { c.beginPath(); for (const d of [0, 1]) { for (let i = 0; i < 3; i++) { const b = d * Math.PI / 3 + i * TAU / 3; c[i ? 'lineTo' : 'moveTo'](Math.cos(b) * r * 0.86, Math.sin(b) * r * 0.86); } c.closePath(); } c.lineWidth = lw * 0.8; c.stroke(); }
  c.restore();
};
/* long thin beams of a bright star */
const skDavidBeams = (x, y, r, a, col, n = 4) => { if (skFxOff.on || skinFlat) return; const c = Z.c; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i % 2 ? r * 0.1 : r * (i % 4 ? 0.66 : 1), b = i * Math.PI / n; c.lineTo(Math.cos(b) * q, Math.sin(b) * q); } c.closePath(); c.fill(); c.restore(); };
/* harp strings from [x, y] to [x, y]. One after the other is plucked and shakes */
const skDavidStrings = (L, col, lw = 1.1) => {
  const c = Z.c, t = Z.now / 420, k = Math.floor(t) * 3 % L.length, u = t % 1;
  L.forEach(([x0, y0, x1, y1], i) => {
    const on = i === k, q = on ? Math.sin(Z.now * 0.09) * 3.4 * (1 - u) : 0, d = Math.hypot(x1 - x0, y1 - y0);
    if (on && !skinFlat) Z.l(x0, y0, x1, y1, `rgba(150,235,255,${(0.55 * (1 - u)).toFixed(2)})`, 6);
    c.strokeStyle = on ? '#ffffff' : col; c.lineWidth = on ? lw + 0.8 : lw; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) / d * q * 2, (y0 + y1) / 2 - (x1 - x0) / d * q * 2, x1, y1); c.stroke();
  });
};
/* northern lights standing on a line of points: a curtain that always reaches for the top of the screen. cols: foot, middle, top as 'r,g,b' */
const skEnfLights = (P, h, cols) => {
  if (skFxOff.on || skinFlat) return;
  const c = Z.c, T = c.getTransform(), m = Math.hypot(T.a, T.c) || 1, k = T.a * T.d - T.b * T.c < 0 ? -1 : 1, ux = T.c / m * k, uy = -T.a / m * k, t = Z.now * 0.002, n = P.length - 1;
  const top = P.map(([x, y], i) => { const q = h * (0.3 + 0.7 * Math.sin(Math.PI * (i + 0.5) / (n + 1))) * (0.66 + 0.24 * Math.sin(t * 1.7 + i * 1.1) + 0.14 * Math.sin(t * 2.9 - i * 1.9)), s = Math.sin(t + i * 0.6) * h * 0.12; return [ux * q + uy * s, uy * q - ux * s]; });
  for (let j = 6; j > 0; j--) {
    const f = j / 6; c.fillStyle = `rgba(${cols[j > 4 ? 2 : j > 2 ? 1 : 0]},${j > 4 ? 0.2 : 0.27})`; c.beginPath(); c.moveTo(P[0][0], P[0][1]);
    for (let i = 0; i < n; i++) { const a = [P[i][0] + top[i][0] * f, P[i][1] + top[i][1] * f], b = [P[i + 1][0] + top[i + 1][0] * f, P[i + 1][1] + top[i + 1][1] * f]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.lineTo(P[n][0], P[n][1]); for (let i = n - 1; i > 0; i--) c.lineTo(P[i][0], P[i][1]); c.fill();
  }
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 1.2; c.beginPath(); P.forEach(([x, y], i) => { if (i && i < n) { c.moveTo(x, y); c.lineTo(x + top[i][0] * 0.62, y + top[i][1] * 0.62); } }); c.stroke();
};
/* a small oil lantern on its string, hung from (x, y) */
const skEnfLamp = (x, y, at, s = 1) => skDavidHang(x, y, at, () => {
  const c = Z.c; c.scale(s, s); Z.l(0, 0, 0, 7, Z.ink, 1.6); Z.glow(0, 13, 21, '255,196,84', 0.95 + 0.05 * Math.sin(Z.now * 0.02 + at));
  Z.f('M-4.4 9L4.4 9L5.2 18L-5.2 18Z', '#ffd868', 1.4); Z.f('M0 10.4Q3 14 1.6 16.8L-1.6 16.8Q-3 14 0 10.4Z', '#fffbe8', 0); Z.f('M-5.6 9.4L0 5L5.6 9.4ZM-6 18L6 18L5 20.6L-5 20.6Z', '#3a2c28', 1);
}, 0.24);
/* half a moose's antler, root at 0, growing towards +x and up */
const SK_MOOSE = 'M-1 2Q2-8 10-11Q13-15 11-25Q15-24 16-17Q20-24 18-35Q23-32 23.6-22Q29-29 30-40Q34-34 31.6-23Q38-28 42-36Q44-28 38-18Q43-19 48-24Q47-14 36-8Q24 1 13-3Q7-3 5 4Z';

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
    /* the axe went into the log and never came out again */
    { n: 'Stuck Log', d() {
      Z.b(-11, 0, 29, 0, '#9a6a3c', 3.8, 2); Z.l(-11, 0, -7, 0, '#b5402c', 4.8); Z.f('M19-3.8L30-3.8L33 12L14 12Q19 8 19 2Z', Z.m('steel'), 1.3);
      Z.f('M11 8.6L34 7.6Q38.4 12.6 35 19.4L12 20Q7.6 14.6 11 8.6Z', '#f1ece0', 1.5); Z.s('M15 11.6L18 11.4M22 17L26 16.8M14 16.8L16.6 16.7M29 10.4L31 10.3', '#5a4a40', 1.6); Z.f('M34 7.6Q38.8 8 38.6 13.4Q38.4 19.6 35 19.4Q31 19 31 13.4Q31 8 34 7.6Z', '#dfa75e', 1.3); Z.s('M35 10.6Q33 13.4 35 16.4', '#9a6230', 1.2); Z.s('M18 8.6L21 14L24 8.4', Z.ink, 1.4); } },
    /* the bear's own hands */
    { n: 'Bear Paws', d() {
      Z.b(-12, 0, 24, 0, '#5c3a22', 3.8, 2); for (const x of [-8, -4]) Z.l(x, -2, x + 2, 2, '#e0b45a', 1.5);
      for (const x of [16, 21.6, 27.2, 32.4]) Z.f(`M${x - 2.6} 7Q${x + 3} 14 ${x - 3.6} 20.6Q${x + 6} 18 ${x + 2.8} 6Z`, '#fff6dc', 1.2);
      Z.f('M5-4L8-5.6L13-5Q20-10 28-7.6Q36-5 36.4 2L13 6L10 4.4L7 5.4L7.6 1.6L4 0.6Z', '#80502c', 1.5); for (const x of [15.4, 21.4, 27.4, 33]) Z.o(x, 5.4, 3.9, '#93602f', 1.2); Z.f('M12 2Q12-5 22-6Q33-5 35 2Q24 5 12 2Z', '#80502c', 0); Z.s('M15-2L13 1.6M20-3.6L18.6 0M26-3.6L25 0', '#50301a', 1.4); Z.b(5, -4.6, 5, 4.6, '#e0b45a', 2, 1.6); } },
    /* he rows with one hand and drops anchor with the other */
    { n: 'Two Anchors', d() {
      Z.o(-14.4, 0, 3.8, 'rgba(0,0,0,0)', 4.2); { const c = Z.c; c.strokeStyle = '#c3ccd6'; c.lineWidth = 1.9; c.beginPath(); c.arc(-14.4, 0, 3.8, 0, TAU); c.stroke(); }
      Z.b(-10, 0, 31, 0, '#7f93aa', 4.2, 2.2); skGrip(-9, 5, '#d9b878', '#7a5628', 4.6); Z.b(9.6, -7.4, 9.6, 7.4, '#a8693a', 3.8, 2.2); for (const y of [-7.4, 7.4]) Z.o(9.6, y, 2.2, Z.m('gold'), 1);
      Z.f('M37 0Q36 17 12 19.6Q24 12 28 0Q24-12 12-19.6Q36-17 37 0Z', '#aebccb', 1.5); for (const q of ['M11 20L15 8.6Q22 9 25 14Z', 'M11-20L15-8.6Q22-9 25-14Z']) Z.f(q, '#e6edf4', 1.4);
      Z.s('M35.4 3Q33 13 20 17.2M35.4-3Q33-13 20-17.2', '#ffffff', 1.7); Z.l(25, -2.6, 25, 2.6, '#eab52e', 2.6); Z.f('M31-5.4L32.6-1.8L36.4-1.4L33.6 1.2L34.4 5L31 3L27.6 5L28.4 1.2L25.6-1.4L29.4-1.8Z', '#f08a3c', 1); } },
    /* one of his two axes was his brother's. The sky they sailed under is still in the blade */
    { n: 'Ulf\'s Axe', d() {
      const c = Z.c, t = Z.now * 0.0016, H = 'M17-4L22-9L31-7Q33 4 37 15Q24 22 11 15Q18 9 18 3Z';
      Z.glow(25, 6, 32, '96,240,180', 0.8);
      if (!skFxOff.on && !skinFlat) for (const [k, col, w] of [[0, 'rgba(90,240,180,0.35)', 9], [1, 'rgba(190,130,255,0.5)', 4.4]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(36, 15); c.bezierCurveTo(28, 22 + k * 2, 18, 22 + Math.sin(t * 3 + k) * 2, 11, 17); c.quadraticCurveTo(4, 14 + Math.sin(t * 3) * 3, -4, 20 + Math.sin(t * 3 + k) * 4); c.stroke(); }
      Z.b(-13, 0, 30, 0, '#cfc6b4', 4, 2); for (const x of [-9, -5.6, -2.2]) Z.l(x, -2, x + 1.6, 2, '#b3563c', 1.8); Z.o(-13, 0, 3.2, Z.m('gold'), 1); Z.l(10, -2.4, 10, 2.4, '#eab52e', 2.6);
      Z.f(H, '#142250', 1.5);
      c.save(); c.clip(Z.path(H)); for (let k = 0; k < 3; k++) { c.strokeStyle = ['#2fd09a', '#8ff5c8', '#b48aff'][k]; c.lineWidth = [5, 2.2, 2.6][k]; c.beginPath(); for (let i = 0; i < 7; i++) c.lineTo(9 + i * 5, [8, 7, 1][k] + Math.sin(t * 2 + i * 1.1 + k) * 2.6); c.stroke(); } c.restore();
      Z.s('M12 15Q24 20.6 36 14.6', '#f2fffa', 2); Z.f('M18-4L31-4L31 3L18 3Z', Z.m('gold'), 1.1); c.save(); c.translate(24.6, 1.6); c.scale(0.4, 0.4); skZhangfeiShip('#3a2410', '#3a2410'); c.restore(); Z.star(34, 14, 7, 1, '#eafff6'); } }],
  /* the Reveler's fists. The last strokes of each are what hits */
  drunkfei: [null,
    /* he reached for the last drop, twice */
    { n: 'Bottoms Up', d() {
      Z.b(-16, 0, -6, 0, '#b9763f', 6, 2.2); Z.s('M-14-3L-12 3M-10-3L-8 3', '#6b3d1e', 1.5);
      Z.s('M-3-8Q-2-15 4-14Q8-13 6-7', Z.ink, 5); Z.s('M-3-8Q-2-15 4-14Q8-13 6-7', '#d9763c', 2.6); Z.f('M-7.6-8.6L-5-7.6Q3-10 9-7Q12 0 9 7Q3 10-5 7.6L-7.6 8.6Q-9.6 0-7.6-8.6Z', '#d9763c', 1.5); Z.f('M-0.6-8.7Q2.4-8.9 5-8.3Q7 0 5 8.3Q2.4 8.9-0.6 8.7Q1.6 0-0.6-8.7Z', '#2a1c18', 0); Z.s('M2-5.6L4-3.6L2-1.6L4 0.4L2 2.4L4 4.4', '#f2b06a', 1.1); Z.f('M9-6.4Q12.6-6 12.6 0Q12.6 6 9 6.4Q10.6 0 9-6.4Z', '#f4b070', 1.2); Z.s('M-7.4 5Q-10 7-9.6 11', '#7a2468', 2.2); } },
    /* both knockers of the door he came through. The rings swing */
    { n: 'Knock Knock', d() {
      const c = Z.c, a = skDrunkfeiDown() + Math.sin(Z.now * 0.007) * 0.3;
      Z.b(-16, 0, -4, 0, '#2f7f78', 6.8, 2.4); for (const x of [-14, -9]) Z.o(x, 0, 1.9, '#f2cf6a', 0.9);
      Z.f('M-6-6L-8-10L-3-9L0-12L3-9.4L7-10.4L8.6-6L12-4L11 0L12 4L8.6 6L7 10.4L3 9.4L0 12L-3 9L-8 10L-6 6L-8.6 0Z', Z.m('bronze'), 1.4); Z.f('M-4-5.6Q4-8 9-4.6Q11 0 9 4.6Q4 8-4 5.6Z', Z.m('gold'), 1.1); Z.o(3, -3.4, 1.2, '#2a1a10', 0); Z.o(3, 3.4, 1.2, '#2a1a10', 0); Z.o(8, 0, 2.2, '#3a2416', 0);
      c.save(); c.translate(8, 0); c.rotate(a - Math.PI / 2); for (const [col, w] of [[Z.ink, 5], ['#f6d27a', 2.6]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, 7, 6.4, 0, TAU); c.stroke(); } Z.o(0, 13.4, 2.6, '#ffe9a8', 1); c.restore(); } },
    /* the goat lends him a pair for butting */
    { n: 'Gilded Horns', d() {
      Z.b(-17, 0, -4, 0, '#8e2f4e', 6.8, 2.4); Z.s('M-16-3Q-13 4-10-2T-4 3', '#7fc85a', 2.2);
      for (const q of [-1, 1]) { Z.f(q < 0 ? 'M7-3Q11-14 0-18Q-11-19-13-10Q-8-14-3-11Q1-9-1-4Z' : 'M7 3Q11 14 0 18Q-11 19-13 10Q-8 14-3 11Q1 9-1 4Z', '#f5c542', 1.4); Z.s(q < 0 ? 'M8-10L3-7M4-16L1-10.6M-3-18L-3-11.6M-9-16L-7-12.4' : 'M8 10L3 7M4 16L1 10.6M-3 18L-3 11.6M-9 16L-7 12.4', '#9c6612', 1.3); }
      Z.f('M-5-6.6L5-7.2Q12-4 12 0Q12 4 5 7.2L-5 6.6Z', '#f6eedd', 1.4); Z.s('M-3-3L1-2M-3 3L1 2', '#b8a888', 1.2); Z.gem(7, 0, 2.6, '#9a4fe8'); } },
    /* two glasses on his fists. However he swings, the wine stays level */
    { n: 'Not a Drop', d() {
      const c = Z.c, a = skDrunkfeiDown();
      Z.glow(3, 0, 25, '205,130,255', 0.8); Z.b(-18, 0, -6, 0, Z.m('gold'), 7.4, 2.4); for (const x of [-15, -10.6]) Z.gem(x, 0, 2.2, '#9a4fe8');
      Z.o(2, 0, 11, '#efe4fb', 0); Z.o(1, 0, 5, '#3a2a30', 0);
      c.save(); c.beginPath(); c.arc(2, 0, 10.4, 0, TAU); c.clip(); c.translate(2, 0); c.rotate(a - Math.PI / 2);
      for (const [col, y] of [['#d05ae0', -3.4], ['#7a1f96', -1]]) { c.fillStyle = col; c.beginPath(); c.moveTo(-13, 14); for (let x = -13; x <= 13; x += 3.25) c.lineTo(x, y + Math.sin(Z.now * 0.008 + x * 0.36) * 1.5); c.lineTo(13, 14); c.fill(); }
      for (let i = 0; i < 3; i++) { const q = (Z.now * 0.0007 + i * 0.34) % 1; Z.o(i * 4 - 4, 9 - q * 9, 1.1, '#f3c8ff', 0); } c.restore();
      c.strokeStyle = Z.ink; c.lineWidth = 1.6; c.beginPath(); c.arc(2, 0, 11, 0, TAU); c.stroke(); Z.s('M-4-6.6Q0-10 5-8.6', '#ffffff', 2.2);
      Z.f('M-9-6.4L-5-8.4L-1-13L-2-6L-5 0L-2 6L-1 13L-5 8.4L-9 6.4Z', Z.m('gold'), 1.2); for (const y of [-5.4, 0, 5.4]) Z.o(12.4 - Math.abs(y) * 0.36, y, 2.2, Z.m('sun'), 1); Z.star(7, -7, 7, 0); } }],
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
    /* the bell every lamb knows */
    { n: 'Supper Bell', cord: '#f4ecd8', hide: '#a3542c', stone: '#e4ddcf', d() {
      skStaff(Z.foot, '#c9a25a', '#8a4a24', 3.8); for (const x of [14, 21, -20]) Z.s(`M${x}-1.8Q${x + 3} 0 ${x + 1} 1.8`, '#7a5a24', 1.2);
      Z.f('M14 2Q10 9 4 9Q7 3 14 2ZM46 2Q54 0 56-7Q48-7 46 2Z', '#7d9a3a', 1);
      Z.b(27, 0, 31, -6, '#c9a25a', 2.4); skDavidHang(31, -7, 0, () => { Z.l(0, 0, 0, 5, Z.ink, 3); Z.l(0, 0, 0, 5, '#d8483a', 1.5); Z.o(0.4, 18.4, 2.3, '#5f3a1e', 1); Z.f('M-2.6 5Q0 3 2.6 5Q5.6 8 5.4 13L7.6 17.4L-7.6 17.4L-5.4 13Q-5.6 8-2.6 5Z', Z.m('gold', 1), 1.5); Z.l(-5.4, 14, 5.4, 14, '#8a5410', 1.2); Z.l(-2.4, 7.6, -2.8, 12, '#fffbe0', 1.6); }, 0.42); } },
    /* the sharp end of Goliath's spear, whose shaft was like a weaver's beam */
    { n: 'Giant\'s Toothpick', cord: '#e0a05a', hide: '#5a2a1a', stone: '#b9bec6', d() {
      Z.b(-Z.foot, 0, 24, 0, '#8a5a34', 6, 2.6); Z.l(-Z.foot + 2, -1.6, 22, -1.6, '#b9834e', 1.2); Z.f(`M${-Z.foot - 1}-4L${-Z.foot + 4}-1L${-Z.foot - 1} 0L${-Z.foot + 3} 2L${-Z.foot - 1} 4Z`, '#e8c890', 0);
      for (const x of [-24, -20, 10, 14]) { Z.b(x, -3.4, x + 2, 3.4, '#c23a2a', 2, 1.4); } Z.l(-5, 0, 6, 0, '#4a2a18', 6.6);
      Z.f('M18-5L27-5.4L31-14Q46-11 53 0Q46 11 31 14L27 5.4L18 5Z', Z.m('steel', 1), 1.8); Z.f('M27 0L52 0Q45 10 32 12.4L28.4 4.4Z', 'rgba(50,62,78,0.42)', 0); Z.l(22, 0, 51, 0, '#4a5561', 1.4); Z.s('M32-11.6Q43-9 49-2', '#fff', 1.6); Z.f('M18-6L22-6L22 6L18 6Z', '#cf9233', 1.2); } },
    /* a crook strung like a harp: the sling cord is the string that is missing */
    { n: 'High Note', cord: '#c8f4ff', hide: '#3a3484', stone: '#d8f6ff', light: '140,225,255', d() {
      Z.glow(32, 11, 25, '120,215,255', 0.75); const d = 'M30 0C54-5 58 21 42 22Q34 22 33 15M33 15L5 2';
      skDavidStrings([[11, 1, 14, 6], [17, 1, 21, 9], [23, 1, 27, 12], [29, 0, 34, 15], [35, 0, 40, 21], [41, 2, 45, 20]], '#e8fbff', 1.3);
      for (const [q, e] of [[Z.ink, 2.6], ['#352f6e', 0]]) { Z.l(-Z.foot, 0, 32, 0, q, 4 + e); Z.s(d, q, 3.8 + e); } Z.s('M34-1C50-3 53 17 43 20', '#8f88e0', 1.2);
      for (const x of [11, 17, 23, 29]) Z.o(x, -2.6, 1.7, '#ffd86a', 0.9); for (const x of [-26, -14]) Z.l(x, 0, x + 3, 0, '#ffd86a', 5); Z.l(-5, 0, 6, 0, '#ffd86a', 4.4); Z.o(33, 15, 2.6, '#ffd86a', 1.1);
      if (!skFxOff.on && !skinFlat) { const u = Z.now % 1260 / 1260, c = Z.c; c.strokeStyle = `rgba(170,238,255,${(0.8 * (1 - u)).toFixed(2)})`; c.lineWidth = 1.6; for (const r of [8, 14]) { c.beginPath(); c.arc(34, 11, r + u * 16, -0.8, 0.9); c.stroke(); } } } },
    /* the star that comes up before the sun, caught in a shepherd's crook. The five smooth stones are set in the shaft, and light runs up from one to the next */
    { n: 'Morning Star', cord: '#fff0b0', hide: '#2f5fd0', stone: '#fff3a8', light: '255,232,140', d() {
      const t = Z.now * 0.001, X = 45, Y = 7, beat = 1 + Math.sin(t * 3.4) * 0.07, at = t * 5 % 8;
      Z.glow(X, Y, 29 * beat, '255,206,80', 0.7); Z.glow(X, Y, 18, '255,252,225', 1);
      skDavidBeams(X, Y, 40 * beat, t * 0.35, 'rgba(255,240,160,0.95)', 4); skDavidBeams(X, Y, 27 * beat, -t * 0.5 + 0.4, '#fffdf0', 3);
      for (const [q, w] of [[Z.ink, 7.4], ['#eab52e', 4.8], ['#fff3b0', 1.4]]) { Z.l(-Z.foot, 0, 31, 0, q, w); Z.s('M31 0C54-5 59 24 42 25Q32 25 31 16', q, w); }
      Z.l(-Z.foot + 6, 0, 26, 0, '#1d3fae', 3); for (let x = -Z.foot + 8; x < 26; x += 5) Z.l(x, 1.8, x + 2.6, -1.8, '#ffd86a', 1.1);
      Z.f(`M${-Z.foot + 6}-4L${-Z.foot - 3} 0L${-Z.foot + 6} 4Z`, Z.m('sun', 1), 1.2); Z.f('M27-5.6L31-3.4L31 3.4L27 5.6L25 0Z', Z.m('sun', 1), 1.2); Z.o(31, 16, 3, '#ffe98a', 1.1);
      [-30, -19, -9, 10, 20].forEach((x, i) => { const on = Math.abs(at - i) < 0.9; if (on) Z.glow(x, 0, 12, '255,244,180', 1); Z.o(x, 0, 3.3, on ? '#fffce0' : '#bfe0ff', 1.2); Z.o(x - 1, -1, 1.1, '#fff', 0); });
      skDavidStar(X, Y, 14.4 * beat, t * 0.9, '#fffbe0', '#b8740e', 1.5); Z.o(X, Y, 3.6, '#fff', 0);
      /* star dust falls off it, down the screen */
      if (!skFxOff.on && !skinFlat) skDavidHang(X, Y, 0, () => { const c = Z.c, a = c.globalAlpha; for (let i = 0; i < 9; i++) { const u = (t * 0.7 + i * 0.381) % 1; c.globalAlpha = a * (1 - u); Z.o(Math.sin(i * 2.4 + u * 4) * 13, 8 + u * 42, 2.1 * (1 - u * 0.6), i % 2 ? '#fff8cc' : '#ffd24a', 0); } c.globalAlpha = a; }, 0); } }],
  enforcer: [null,
    /* the neck, the stare and the bill of the worst-tempered bird in Canada */
    { n: 'Long Neck', d() {
      for (const y of [-5, 5, 0]) Z.f(`M-30-1L-43 ${y - 2.4}L-44 ${y + 2.4}L-30 1Z`, y ? '#4a3a30' : '#f4efe2', 1.1);
      Z.b(-34, 0, 26, 0, '#94734f', 5); for (let x = -30; x < 24; x += 7) Z.s(`M${x}-2.4Q${x + 4} 0 ${x} 2.4`, '#f0dfbe', 1.4); Z.b(24, 0, 70, 0, '#23212a', 5); Z.l(28, -1.2, 66, -1.2, '#5a566a', 1.1); Z.s('M23-3L29-1L24 0.6L29 2.4L23 3', '#f0dfbe', 1.6);
      Z.f('M77-10L80.6-11.6L89-21Q87.6-25 83-22.6L75-12Z', '#e8a23c', 1.4); Z.l(79, -13, 86, -21.4, Z.ink, 1.1);
      Z.f('M66 3.4Q75 4 79-3Q83-9 79.6-12.4Q75-15 71-9Q69-3.4 65-3Z', '#23212a', 1.4); Z.f('M69 1.4Q75 1 77.4-4.6Q74-7 71.6-3.4Q71-0.6 69 1.4Z', '#fbf8ee', 0.8); Z.o(76.4, -9.6, 1.7, '#fff', 0); Z.o(76.8, -9.8, 0.9, '#000', 0); Z.l(73.6, -10.6, 77, -12, '#8a849c', 1.2); } },
    /* he does the neighbours' driveway too */
    { n: 'Snow Shovel', d() {
      Z.b(-39, -6, -39, 6, '#8a4a24', 4.4); skStick('#c98f4e', '#8a4a24', 4.4); Z.l(-28, -1, 60, -1, '#eec384', 1.1); Z.l(8, 0, 20, 0, '#c8102e', 5); Z.b(62, 0, 69, 0, '#4a5058', 5.4, 1.8);
      Z.f('M67-3Q59-6 62-13Q60-21 67-22Q69-30 77-27L82-20L71 0Z', '#ffffff', 1.5); Z.s('M66-9Q67-13 71-13M70-18Q71-22 75-22', '#b9d4e6', 1.5);
      Z.f('M64 5L72 5.6L88-17L80-25L66-7Z', '#b0713a', 1.6); Z.s('M69 2L82-19.6', '#7a4a22', 1.2); Z.f('M86-14.4L90-18.6L80.4-27.4L77.4-22.6Z', Z.m('steel', 1), 1.3);
      if (!skFxOff.on && !skinFlat) skDavidHang(68, -22, 0, () => { for (let i = 0; i < 5; i++) { const u = (Z.now * 0.0007 + i * 0.37) % 1; Z.o(Math.sin(i * 2.3 + u * 3) * 8, 4 + u * 40, 2.2 * (1 - u * 0.7), '#ffffff', 0); } }, 0); } },
    /* a shed antler for a blade, and a lamp to find the puck by */
    { n: 'Lamplighter', d() {
      skStick('#6a4228', '#e8d2a4', 4.6); Z.s('M-30-1Q-10 1.6 6-1T40 1T60-1', '#a8764a', 1.1); Z.l(6, 0, 20, 0, '#c8102e', 5.2); for (const x of [58, 62, 66]) Z.b(x, -3, x + 2, 3, '#e8d2a4', 1.8, 1.4);
      Z.f('M62 3.4L72 4Q80-6 87-24Q85-29 76-31Q79-26 78-22Q72-28 62-27Q70-22 72-16Q65-20 56-17Q65-14 67-7L62-3.4Z', '#f0dcae', 1.7); Z.s('M69 0Q77-8 82-23M75-10L68-15M79-18L72-24', '#a8845a', 1.4);
      skEnfLamp(48, 2, 1.2, 0.86); } },
    /* walrus ivory, with the northern lights still hanging from it */
    { n: 'Northern Lights', d() {
      const P = []; for (let x = -24; x < 74; x += 9) P.push([x, 0]); P.push([78, -10], [84, -20]);
      skEnfLights(P, 46, ['60,245,150', '40,205,215', '150,90,255']); Z.glow(80, -11, 28, '110,255,200', 1);
      skStick(Z.m('bone'), '#1d6a78', 5); for (const x of [-22, 24, 36, 48, 60]) { Z.l(x, -2.2, x, 2.2, '#1d6a78', 1.4); Z.o(x + 5, 0, 1.2, '#1d6a78', 0); } Z.l(4, 0, 18, 0, '#1d6a78', 5.4); Z.l(6, 0, 16, 0, '#7dffc8', 1.2);
      Z.f('M66 4L74 1.6L91-19.6Q87-27 79-25L66-4Z', Z.m('ice', 1), 1.6); Z.f('M70 0L75-1.6L87-19Q84-22 80.4-21Z', '#8dffcf', 0); Z.s('M72-2L82.6-19', '#ffffff', 1.7); Z.shine(-14, 66, 3); Z.star(86, -19, 11, 0, '#f0fff8'); Z.star(40, -5, 7, 2, '#d8ffee'); Z.star(4, 4, 6, 4, '#e6d8ff'); } }],
  matador: [null,
    /* the workshop he ran errands for: a needle as long as a sword, still threaded */
    { n: 'Long Needle', d() {
      const s = Math.sin(Z.now * 0.004) * 2.4; Z.tail(11, 0, 4, 14 + s, -8, 11 + s * 0.6, '#f0b83a', 1.5); Z.tail(-8, 11 + s * 0.6, -18, 9, -22, 16 + s, '#f0b83a', 1.5);
      Z.f('M3-1.6Q9-5 18-2.8L43-1.5L51 1.6L43 1.9L18 2.8Q9 5 3 1.6Z', Z.m('silver'), 1.3); Z.f('M7.5 0Q11-2 17 0Q11 2 7.5 0Z', Z.ink, 0); Z.l(20, -0.8, 42, -0.2, '#ffffff', 1.2); Z.l(11, 0.4, 11.4, 4, '#f0b83a', 1.5);
      Z.f('M-8-3.4L0-3.4L0 3.4L-8 3.4Z', '#2f6fb8', 1.1); Z.s('M-6-3L-5 3M-4-3L-3 3M-2-3L-1 3', '#9cc8f0', 0.9); for (const x of [-10.4, 0]) Z.f(x ? 'M-10.6-5L-7.8-5L-7.8 5L-10.6 5Z' : 'M-0.4-6L2.8-6L2.8 6L-0.4 6Z', '#d09a58', 1.2); } },
    /* what the front row threw, with a sword left in it */
    { n: 'Bouquet', d() {
      const s = Math.sin(Z.now * 0.004) * 2; for (const [y, k] of [[6, 1], [-4, 0.4]]) Z.tail(-5, 0, -12, y + s, -19 * (0.8 + k * 0.2), y * 2 + s, '#8fd0f0', 2.4);
      Z.s('M-14-5L-2 0M-15 0L-2 0M-14 5L-2 0', Z.ink, 4); Z.s('M-14-5L-2 0M-15 0L-2 0M-14 5L-2 0', '#4f9a48', 2); Z.f('M4-3L42-1.8L51 1.6L42 2.2L4 3Z', Z.m('silver'), 1.2); Z.s('M10-2Q15 5 20-0.6T30 0T39 0.6', Z.ink, 3); Z.s('M10-2Q15 5 20-0.6T30 0T39 0.6', '#4f9a48', 1.6); Z.f('M18 1L21 6L24 1ZM28-1L31-6L34-1Z', '#6fc05a', 0.9);
      Z.f('M-7-2L3-11L7-7L5 0L7 7L3 11L-7 2Z', '#fff6e4', 1.2); Z.s('M-5 0L3-7M-5 0L3 7', '#d8c8a8', 1); Z.b(-6.4, -2.2, -6.4, 2.2, '#8fd0f0', 2.6);
      skMatadorRose(5, -7.4, 4, '#f07aa8', '#ffd0e0'); skMatadorRose(5, 7.4, 4, '#ffd24a', '#fff3b0'); skMatadorRose(8.4, 0, 4.4, '#d81e44', '#ff8aa4'); skMatadorRose(2, 0.4, 3.6, '#ffffff', '#f0dcc4'); } },
    /* a horn from the bull that burns */
    { n: 'Hot Horn', d() {
      const b = skinHand && skinHand.look === 1, F = b ? ['rgba(60,150,255,0.85)', 'rgba(224,250,255,0.95)'] : ['rgba(255,146,20,0.88)', 'rgba(255,240,150,0.96)'];
      Z.halo(16, 46, b ? '120,200,255' : '255,180,60', 8); Z.fire(14, 48, -3, 13, F, 6); Z.f('M2-4.8Q20-6.4 34-4L51 1.6Q36 4.4 22 3.6Q10 4 2 4.8Z', Z.m('bone'), 1.4); Z.f('M30-4.6L34-4L51 1.6Q40 4.4 30 4Q34 0 30-4.6Z', '#3a2420', 1); Z.s('M36-1.4L46 1.4M33 1.6L41 2.4', b ? '#9fe0ff' : '#ffb52e', 1.5); Z.s('M8-5Q10 0 8 4.4M12-5.2Q14 0 12 4', '#a8925f', 1.2); Z.s('M15-3Q23-4 29-2.6', '#ffffff', 1.5);
      skGrip(-10, 0, '#8a5a2c', '#f0d890', 4); Z.f('M-1-7.4Q4-8 4-5L4 5Q4 8-1 7.4Q1 0-1-7.4Z', '#e3bf62', 1.2); Z.s('M0-4.6L3.6-4M0.6-1.4L3.8-1M0.6 1.6L3.8 2M0 4.6L3.4 5', '#8a5a2c', 1); Z.f('M-10-2L-17-6L-14-1L-18 1L-14 2.6L-16 7L-10 2Z', '#e3bf62', 1); } },
    /* it fell, he caught it */
    { n: 'Shooting Star', d() {
      Z.halo(8, 46, '150,200,255', 9); Z.glow(46, 1, 17, '255,240,170', 0.9);
      if (skMatadorFx()) { const c = Z.c, a = c.globalAlpha; for (let i = 0; i < 7; i++) { const q = (Z.now * 0.0011 + i / 7) % 1; c.globalAlpha = a * (1 - q); Z.o(44 - q * 60, Math.sin(i * 2.6) * (3 + q * 10), 2.1 * (1 - q * 0.6), i % 2 ? '#fff3b0' : '#a8dcff', 0); } c.globalAlpha = a; }
      skGrip(-10, 0, '#1d2a6b', '#ffe08a', 3.8); Z.f('M-15 0L-12-1.4L-11-5L-10-1.4L-7 0L-10 1.4L-11 5L-12 1.4Z', Z.m('gold'), 1);
      Z.f('M3-4Q22-3.4 38-2.6L51 1.6L38 3Q22 3 3 4Z', Z.m('ice'), 1.3); Z.l(8, 0, 44, 0.8, '#ffffff', 1.9); Z.f('M2-13L4-3.6L13 0L4 3.6L2 13L0 3.6L-5 0L0-3.6Z', Z.m('sun', 1), 1.3); Z.o(2, 0, 2, '#ffffff', 0); Z.shine(10, 44, 3, 1500); Z.star(48, 1.6, 8, 0); Z.star(24, -3, 5, 2); } }],
  calavera: [null,
    /* a cob nobody managed to chew */
    { n: 'Hard Corn', d() {
      for (const q of [-1, 1]) for (let i = 0; i < 5; i++) Z.o(13 + i * 5, q * (i > 3 ? 5 : 6.6), 3.3, i === (q > 0 ? 1 : 3) ? '#5a48a8' : '#f8b62c', 1.1);
      Z.f('M8-5Q24-7 33-4.6Q41 0 33 4.6Q24 7 8 5Z', '#f8b62c', 1.1); for (const [y, x0] of [[-2.7, 12], [2.7, 14.4]]) for (let i = 0; i < 5; i++) Z.o(x0 + i * 4.9, y, 2.5, i === (y > 0 ? 3 : 1) ? '#5a48a8' : '#ffdc62', 0.8);
      skGrip(-10, 3, '#8fae4a', '#4f7a2c', 4); Z.f('M2-3Q14-5 20-11Q4-14-3-4ZM2 3Q14 5 20 11Q4 14-3 4Z', '#8fc04a', 1.2); Z.f('M0-3Q10-3 18 0Q10 3 0 3Q-3 0 0-3Z', '#b8dc6a', 1.1); Z.s('M1-5Q10-7 15-10M1 5Q10 7 15 10M2 0L14 0', '#4f8a30', 1); } },
    /* every tooth a boiled sweet */
    { n: 'Sweet Tooth', d() {
      const s = Math.sin(Z.now * 0.005) * 2; Z.tail(-9, 0, -16, 6 + s, -21, 2 + s * 2, '#ffd24a', 2.4); Z.tail(-9, 0, -14, -6 + s, -20, -8 + s, '#35b8a0', 2.4);
      for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const x = 7.5 + i * 7, col = ['#ff6aa0', '#ffb52e', '#5fd08a', '#7ab8ff'][(i + (q > 0 ? 2 : 0)) % 4]; Z.f(q < 0 ? ['M7.5-4L9-10.4L13-9L14-4Z', 'M14.5-4L16-10.4L20-9L21-4Z', 'M21.5-4L23-10.4L27-9L28-4Z', 'M28.5-4L30-10.4L34-9L35-4Z'][i] : ['M7.5 4L9 10.4L13 9L14 4Z', 'M14.5 4L16 10.4L20 9L21 4Z', 'M21.5 4L23 10.4L27 9L28 4Z', 'M28.5 4L30 10.4L34 9L35 4Z'][i], col, 1); Z.l(x + 2.2, q * 6, x + 2.6, q * 8.6, '#ffffff', 1.2); }
      skGrip(-10, 5, '#f0408a', '#ffffff', 3.8); Z.f('M4-2.6L8-5L36-5Q39 0 36 5L8 5L4 2.6Z', '#fffaf0', 1.4); Z.f('M9-4.4L14-4.4L10 4.4L6.6 4.4ZM19-4.4L24-4.4L20 4.4L15 4.4ZM29-4.4L34-4.4L30 4.4L25 4.4Z', '#f0408a', 0); } },
    /* the old goddess with knives for wings */
    { n: 'Glass Butterfly', d() {
      const b = skinHand && skinHand.look === 1, q = b ? '#8fd8f4' : '#ff9a24'; 
      for (const d of ['M5-2Q6-10 13-11L15-9L19-11L21-7L22-3ZM21-3L24-8.6L28-8L30-9.4L35-4L34-2Z', 'M5 2Q6 10 13 11L15 9L19 11L21 7L22 3ZM21 3L24 8.6L28 8L30 9.4L35 4L34 2Z']) Z.f(d, '#1b1722', 1.3);
      Z.f('M8-3.4Q9-8 13-8.6L13.6-3.4ZM15.2-3.4L15.6-7L18-8L19-3.4ZM24-3.4L25.4-6.4L28-6L28-3.4ZM29.6-3.4L30-6.4L32.6-3.4ZM8 3.4Q9 8 13 8.6L13.6 3.4ZM15.2 3.4L15.6 7L18 8L19 3.4ZM24 3.4L25.4 6.4L28 6L28 3.4ZM29.6 3.4L30 6.4L32.6 3.4Z', q, 0); Z.s('M6.6-7.6Q9-10 13-10M24.6-7.6L28-7M6.6 7.6Q9 10 13 10', '#c8d4ee', 1);
      skGrip(-11, 5, '#2a1c18', q, 4); Z.f('M4-2.6Q20-5 33-3Q36 0 33 3Q20 5 4 2.6Z', '#241a20', 1.3); for (let x = 9; x < 30; x += 4) Z.o(x, 0, 1.2, '#fffaf0', 0); Z.o(34, 0, 3.4, '#fffdf6', 1.1); Z.o(34.6, -1.2, 0.9, '#17131a', 0); Z.o(34.6, 1.2, 0.9, '#17131a', 0); Z.shine(8, 34, 8, 2300); } },
    /* the one at the end of the table that nobody had lit */
    { n: 'Last Candle', d() {
      const b = skinHand && skinHand.look === 1; Z.halo(10, 30, b ? '170,190,255' : '255,190,70', 12); Z.glow(35, 0, 20, b ? '170,210,255' : '255,210,90', 1);
      if (skMatadorFx()) { const c = Z.c, f = Math.sin(Z.now * 0.02) * 1.2; for (const [k, col] of [[1, b ? '#5f9aff' : '#ffa01f'], [0.55, '#fff9d8']]) { c.fillStyle = col; c.beginPath(); c.moveTo(31, -4 * k); c.quadraticCurveTo(35, -5.4 * k, 31 + 11 * k, f * k); c.quadraticCurveTo(35, 5.4 * k, 31, 4 * k); c.fill(); } }
      for (const q of ['M7-4L9-10.4L13.6-4ZM14-4L16-10.4L20.6-4ZM21-4L23-10.4L27.6-4Z', 'M7 4L9 10.4L13.6 4ZM14 4L16 10.4L20.6 4ZM21 4L23 10.4L27.6 4Z']) Z.f(q, Z.m('glass', 1), 1);
      Z.f('M4-5L28-5Q33-5 31-2L32 0L31 3Q32 5 27 5L4 5Z', '#fff6dc', 1.4); Z.f('M30-4.4Q22-5-0.4 -4.4L20-1.6Q22-0.4 24-2L30-2ZM31 1.4L23 1Q20 2.6 15 1.8Q14 4 18 4L30 4Z', '#f0d8a0', 0); Z.l(30, 0, 33, 0, Z.ink, 1.4); drawMarigold(Z.c, 10, 0, 4, b ? '#a35cf0' : MARIGOLD, Z.ink);
      Z.s('M-3 2Q-5 10 2 8', Z.ink, 3.8); Z.s('M-3 2Q-5 10 2 8', '#eab52e', 1.9); skGrip(-11, 3, b ? '#4a3a8a' : '#7a2350', '#ffd24a', 4.2); Z.f('M2-9Q5-9 5-6L5 6Q5 9 2 9Q3 0 2-9Z', Z.m('gold', 1), 1.2); Z.gem(-12, 0, 2.8, '#35c8b8'); } }],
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
/* things carried on the back, in the torso space. deep: how far they stick out. Lying on them presses them flat instead of into the sand */
const skZhangfeiPack = (deep, draw) => {
  const c = Z.c, p = Z.p, { sh, hip } = Z.pose, a = Math.atan2(sh.x - hip.x, hip.y - sh.y), s = -Math.sin(a), rag = (p.st === ST.KO && p.rag) || p.fall;
  const k = s > 0.3 && Math.abs(p.spin || 0) < 0.3 ? clamp(((rag ? GROUND : p.ry > 200 ? GROUND - p.ry : 0) + 9 - Math.max(sh.y, hip.y)) / (deep * s), 0.3, 1) : 1;
  c.save(); c.translate(sh.x, sh.y); c.rotate(a); c.scale(k, 1); draw(c); c.restore();
};
/* how awake the bear is: 0 asleep, 1 one lid up, 2 furious. It goes with his own fury, and a beaten man's bear dozes off again */
const skZhangfeiBear = () => (Z.ko ? 0 : FURY.at.filter(k => Z.p.hp <= Z.p.maxHp * k).length >= 2 ? 2 : Z.p.hp <= Z.p.maxHp * FURY.at[0] ? 1 : 0);
/* a small longship, its keel at 0, 0 */
const skZhangfeiShip = (hull, sail) => { Z.f('M-9-3Q-11-7-9-10Q-7-4-4-3L5-3Q8-4 9-11L12-9Q11-3 6 1L-5 1Q-8 0-9-3Z', hull, 0); Z.l(0, -2, 0, -15, hull, 1.4); Z.f('M-5-14L5-14Q8-9 5-5L-5-5Q-2-9-5-14Z', sail, 0); };
/* which way is down, as an angle in the space being drawn in */
const skDrunkfeiDown = () => { const m = Z.c.getTransform(), s = m.a * m.d - m.b * m.c < 0 ? -1 : 1; return Math.atan2(m.a * s, -m.c * s); };
/* one of the pirates who tried to rob the wine god. He turned them into dolphins */
const skDrunkfeiDolphin = (x, y, a, k, fill, back) => { const c = Z.c; c.save(); c.translate(x, y); c.scale(back ? -k : k, k); c.rotate(a); Z.f('M19 3L13 0Q11-6 3-7Q1-13-5-14Q-3-10-4-6Q-11-4-15 2L-23-1Q-21 4-17 5Q-20 9-20 13Q-14 11-12 6Q-5 5 1 5Q1 10-3 13Q5 12 7 5L13 5Z', fill, 1.5); Z.o(10, -1, 1.2, Z.ink, 0); c.restore(); };
const skMail = () => { Z.plate('#8f98a4'); Z.s('M-6 5L6 5M-6.6 10L6.6 10M-6.6 15L6.6 15M-6.4 20L6.4 20M-6 25L6 25M-5.6 30L5.6 30', '#5c646e', 1.4); };
const skScales = (fill, line, y0 = 4) => { Z.plate(fill); for (let y = y0; y < 33; y += 5) Z.s(`M-6.4 ${y}Q-4 ${y + 5}-1.8 ${y}Q0.4 ${y + 5} 2.4 ${y}Q4.6 ${y + 5} 6.4 ${y}`, line, 1.1); };
const skMuscle = (fill, line) => { Z.plate(fill); Z.s('M-3 9Q1 13 5.4 9M0.8 11L0.8 29M-2.6 18L4.6 18M-2.4 24L4.2 24', line, 1.3); };
/* a straight-hanging tabard over armour */
const skTabard = (fill, trim) => { Z.f('M-4.6 2L4.8 2L5.4 34L-5.4 34Z', fill, 1.2); Z.l(-5, 32, 5, 32, trim, 2); };
const skSleeve = col => (Zz, a, b) => Z.guard(a, b, col, col, 6, 0.1, 0.6);
const skArm = (metal, trim) => (q, a, b) => Z.guard(a, b, Array.isArray(metal) ? Z.w[metal[0]] : SK_METAL[skSwap(metal, Z.w.look * 2)][1], trim, 5.4);
const skLeg = (metal, trim) => (q, a, b) => Z.guard(a, b, Array.isArray(metal) ? Z.w[metal[0]] : SK_METAL[skSwap(metal, Z.w.look * 2)][1], trim, 5.8, 0.06, 0.84);
/* the lamb that always gets lost, across his shoulders. wool, shade, face */
const skDavidLamb = (wool, shade, face) => {
  const t = Z.now * 0.001, kick = Math.sin(t * 5) * Math.max(0, Math.sin(t * 0.9)) * 2, ear = Math.max(0, Math.sin(t * 2.2 + 1) - 0.8) * 16;
  Z.c.translate(1, -1); Z.c.scale(1.2, 1.16);
  for (const [x, y, d] of [[-17, 3, -1], [-12, 5, -0.4], [6, 5, 0.3], [10, 4, 1]]) { const ex = x + d * 2 + kick * d; Z.b(x, y, ex, y + 11, face, 2.8, 2); Z.l(ex, y + 10.4, ex, y + 12, Z.ink, 3.4); }
  Z.f('M-22-2Q-29-3-28-9Q-24-12-20-8Z', wool, 1.4);
  Z.f('M-21 5Q-27 3-25-3Q-28-10-21-12Q-19-19-11-17Q-6-20 0-16Q7-18 10-12Q17-9 13-2Q14 5 6 5Q1 9-5 6Q-11 10-15 6Q-19 8-21 5Z', wool, 1.7); Z.s('M-20-3q2.4 3 4.6 0M-13-9q2.4 3 4.6 0M-12 1q2.4 3 4.6 0M-4-4q2.4 3 4.6 0M1 1q2.4 3 4.6 0', shade, 1.5);
  Z.f('M9-11Q16-14 20-8L24-2Q25 3 20 3.4Q14 4 11-1Z', face, 1.5); Z.f(`M11-9Q4 ${-9 - ear * 0.4} 3 ${-4 - ear}Q8 ${-2 - ear * 0.4} 12-6Z`, face, 1.3);
  Z.o(9.6, -11.4, 3.6, wool, 1.2); Z.o(13.6, -12.6, 3.2, wool, 1.2); Z.o(12, -10.6, 3, wool, 0);
  if (t % 3.1 < 0.12) Z.l(16, -5, 18.6, -5, Z.ink, 1.2); else { Z.o(17.2, -5, 1.9, '#fff', 0.7); Z.o(17.8, -5, 1, '#000', 0); } Z.o(23, -0.4, 1, Z.ink, 0);
};
/* Goliath's own helmet on David's head: he looks out between the cheek guards */
const skDavidBrass = () => {
  const c = Z.c, m = Z.m('bronze', 1), l = Z.w.look ? '#8a92a4' : '#ffe0a0', d = Z.w.look ? '#14161e' : '#7a4a16';
  c.rotate(0.1 + Math.sin(Z.now * 0.004) * 0.035 + Z.drag * 0.012); c.translate(0, -2);
  Z.f('M-20-16Q-39-2-37 24L-27 15Q-29 0-17-10ZM-21-14Q-34-50 4-52Q26-52 34-42L22-28Q0-38-12-20Z', Z.w.x, 1.8); Z.s('M-31 2L-26 2M-33 11L-28 11M-27-12L-19-9M-25-26L-15-19M-15-40L-8-27M-1-48L0-32M14-49L10-31M26-45L18-30', 'rgba(20,10,8,0.45)', 1.8);
  Z.f('M-21 8Q-28-32 2-33Q27-31 25-9L26-5L12-6Q4-6 3 2L8 21L-1 25Q-9 18-11 12L-24 15Z', m, 2);
  Z.s('M-22-5Q0-18 25-9', d, 4); Z.s('M-22-5Q0-18 25-9', l, 1.6); Z.s('M-15-12Q-14-25-2-29', l, 3); for (const [x, y] of [[-17, 10], [-10, 8], [-4, 13], [0, 20]]) Z.o(x, y, 1.6, l, 0.8);
  Z.f('M14-8L18.4-8L17.4 7L14.6 7Z', m, 1.3);
};
/* the harp that hung over his bed: the wind plays it at midnight. Its arms are the horns of an old goat */
const skDavidHarp = () => {
  const c = Z.c, { sh, hip } = Z.pose, gold = Z.w.look ? '#8a4ad8' : '#ffd86a';
  c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y) - 0.2); c.translate(-25, -2); c.scale(1.08, 1.08);
  Z.glow(0, -8, 48, '110,205,255', 0.75);
  for (const s of [-1, 1]) { const d = s < 0 ? 'M-9 30Q-28 12-21-18Q-17-38-34-52' : 'M9 30Q28 12 21-18Q17-38 34-52'; Z.s(d, Z.ink, 9.4); Z.s(d, '#e8dab4', 6.6); for (const [x, y] of [[17.6, 20], [21.6, 12], [23.4, 4], [23.4, -4], [22.2, -12], [21, -20], [21, -28], [23, -36], [27, -44]]) Z.l(s * (x - 3), y - 1, s * (x + 3.2), y + 1, '#94784a', 1.7); }
  skDavidStrings([-12.5, -7.5, -2.5, 2.5, 7.5, 12.5].map((x, i) => [x, -24, x * 0.62, 26]), '#dff8ff', 1.5);
  Z.b(-25, -26, 25, -26, gold, 5); for (const x of [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5]) Z.o(x, -29, 1.9, gold, 1); Z.o(-27, -26, 3.6, gold, 1.3); Z.o(27, -26, 3.6, gold, 1.3);
  Z.f('M-14 24L14 24Q16 38 0 41Q-16 38-14 24Z', '#7a4526', 1.7); Z.o(0, 31, 3.6, '#2a1610', 1);
  if (!skFxOff.on && !skinFlat) for (let i = 0; i < 2; i++) { const u = (Z.now / 2520 + i / 2) % 1; c.strokeStyle = `rgba(160,236,255,${(0.75 * (1 - u)).toFixed(2)})`; c.lineWidth = 2; c.beginPath(); c.arc(0, -10, 30 + u * 34, -2.5, -0.64); c.stroke(); }
  c.restore();
};
/* The king's cloak is the sky he used to sleep under: night at the collar, dawn at the hem (b: the same sky at noon), with the lion of Judah in its stars.
 * It moves like Z.cloak, but is as wide as a tent */
const SK_LEO = [[0.2, 0.62], [0.32, 0.4], [0.45, 0.34], [0.55, 0.52], [0.72, 0.42], [0.87, 0.62], [0.76, 0.8], [0.56, 0.76]];
const skDavidSky = () => {
  const c = Z.c, p = Z.p, { sh, hip } = Z.pose, t = Z.now * 0.006 + p.idx, day = Z.w.look, n = 8, F = [], B = [], lie = (p.st === ST.KO && p.rag) || p.fall, side = hip.x < sh.x ? -1 : 1;
  const floor = lie ? GROUND + 3 : 2, lift = p.g ? 0 : clamp(p.vy, -12, 12), back = 9 + Math.max(0, clamp(p.vx * p.f, -6, 10)) * 3 + (p.st === ST.DASH ? 20 : 0) + (p.g ? 0 : 8);
  for (let i = 0; i <= n; i++) {
    const k = i / n; let x = sh.x + 1 - back * k * k + Math.sin(t + i * 0.7) * 2.4 * k, y = sh.y + 88 * k - (back * 0.35 + lift * 0.9) * k * k;
    const over = Math.max(0, y - floor); y -= over; x += side * over * 0.9;
    F.push([x + 5, y]); B.push([x - 9 - 50 * k ** 0.72 - 9 * k ** 4 + Math.sin(t * 1.3 + i * 0.8) * 3 * k, y - (lie ? 9 : 5) * k]);
  }
  const at = (k, q) => { const a = Math.min(n - 1, Math.floor(k * n)), u = k * n - a; return [mix(mix(F[a][0], F[a + 1][0], u), mix(B[a][0], B[a + 1][0], u), q), mix(mix(F[a][1], F[a + 1][1], u), mix(B[a][1], B[a + 1][1], u), q)]; };
  const hem = () => { for (let i = 0; i < 5; i++) { const m = at(1, (i + 0.5) / 5), e = at(1, (i + 1) / 5); c.quadraticCurveTo(m[0], m[1] + (lie ? 1 : 3) + Math.sin(t * 1.4 + i) * 1.6, e[0], e[1] - 1.4); } };
  const g = c.createLinearGradient(sh.x, sh.y, sh.x + (lie ? side * 80 : -26), sh.y + (lie ? 8 : 78));
  (day ? ['#fffdf2', '#c8f2fa', '#58c4ea', '#1f7fd0'] : ['#0b1450', '#2a2aa0', '#b040a8', '#ff9a4a']).forEach((q, i) => g.addColorStop([0, 0.42, 0.78, 1][i], q));
  c.beginPath(); c.moveTo(F[0][0], F[0][1]); for (const q of F) c.lineTo(q[0], q[1]); hem(); for (let i = n; i >= 0; i--) c.lineTo(B[i][0], B[i][1]); c.closePath(); c.fillStyle = g; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 2; c.stroke();
  /* folds, the gold hem, the lion */
  c.lineWidth = 5; c.strokeStyle = day ? 'rgba(20,90,170,0.16)' : 'rgba(6,8,50,0.25)'; c.beginPath(); for (const q of [0.22, 0.48, 0.74]) for (let i = 3; i <= 9; i++) { const [x, y] = at(i / 10, q); c[i > 3 ? 'lineTo' : 'moveTo'](x, y); } c.stroke();
  for (const [q, w] of [[Z.ink, 7], ['#ffc52e', 4.6], ['#fff0a0', 1.3]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(F[n][0], F[n][1] - 1); hem(); c.stroke(); }
  const S = SK_LEO.map(([k, q]) => at(k, q)); c.strokeStyle = day ? '#ffffff' : 'rgba(255,246,190,0.75)'; c.lineWidth = 1.2; c.beginPath(); for (const [x, y] of S) c.lineTo(x, y); c.lineTo(S[3][0], S[3][1]); c.stroke();
  c.fillStyle = day ? '#fff3a0' : '#fffbe0'; c.beginPath(); [...S, at(0.36, 0.86), at(0.62, 0.14), at(0.84, 0.2), at(0.9, 0.9), at(0.66, 0.95)].forEach(([x, y], i) => { const r = (i < 8 ? 4 : 2.6) + 1.4 * Math.sin(Z.now * 0.004 + i * 1.9); for (let j = 0; j < 8; j++) { const q = j % 2 ? 1 : r, a = j * Math.PI / 4; c[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }); c.fill();
  const u = Z.now % 2100 / 600; if (u < 1 && !skFxOff.on && !skinFlat) { const [x0, y0] = at(0.2 + u * 0.66, 0.2 + u * 0.6), [x1, y1] = at(0.14 + u * 0.5, 0.14 + u * 0.46); Z.l(x0, y0, x1, y1, 'rgba(255,255,255,0.9)', 2.2); Z.o(x0, y0, 2.6, '#fff', 0); }
};
/* the five smooth stones are stars now: they wheel slowly behind his head */
const skDavidFive = () => {
  if (skFxOff.on) return;
  const c = Z.c, t = Z.now * 0.0007, R = 41, Y = -7;
  if (!skinFlat) { c.lineWidth = 3; for (let i = 0; i < 5; i++) { const a = t + i * TAU / 5; for (const [d, al] of [[0.95, 0.3], [0.6, 0.45], [0.3, 0.6]]) { c.strokeStyle = `rgba(255,226,120,${al})`; c.beginPath(); c.arc(0, Y, R, a - d, a); c.stroke(); } } }
  for (let i = 0; i < 5; i++) { const a = t + i * TAU / 5, x = Math.cos(a) * R, y = Y + Math.sin(a) * R, r = 8 + Math.sin(Z.now * 0.005 + i * 2) * 0.7; Z.glow(x, y, 19, '255,226,120', 0.95); skDavidStar(x, y, r, -t * 3 + i, '#fffce4', '#b8740e', 1.1); }
};
/* the lion he beat as a boy is his collar: the mane stands out round his neck, the face rests on his chest */
const skDavidLion = () => {
  const c = Z.c, t = Z.now * 0.003;
  for (const [n, r, col] of [[12, 25, '#d9841c'], [10, 18, '#ffc43c']]) {
    const s = (Math.PI + 1.1) / n; c.beginPath(); c.moveTo(Math.cos(-0.55) * r * 0.6, 8 + Math.sin(-0.55) * r * 0.6);
    for (let i = 0; i < n; i++) { const a = -0.55 + i * s, q = r + (i % 2 ? 3 : 0) + Math.sin(t + i * 1.7) * 0.9, m = a + s * 0.5; c.lineTo(Math.cos(m) * q, 8 + Math.sin(m) * q * 0.86); c.lineTo(Math.cos(a + s) * r * 0.76, 8 + Math.sin(a + s) * r * 0.66); }
    c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = r > 20 ? 1.8 : 1; c.stroke();
  }
  c.save(); c.translate(9, 20); c.scale(1.2, 1.2); Z.o(-6, -5, 2.8, '#ffc43c', 1.2); Z.o(6, -5, 2.8, '#ffc43c', 1.2); Z.f('M-7-3Q0-8 7-3Q8 4 4.6 8Q0 12-4.8 8Q-8.4 4-7-3Z', '#ffe094', 1.4); Z.f('M-4 4.4Q0 2 4 4.4Q4.4 9 0 9.8Q-4.4 9-4 4.4Z', '#fffaea', 0); Z.f('M-2.4 2.6L2.4 2.6L0 5.6Z', '#4a2210', 0); Z.o(-3.4, -0.6, 1.2, '#4a2210', 0); Z.o(3.4, -0.6, 1.2, '#4a2210', 0); Z.s('M-5.6-3.2L-1.8-1.4M5.6-3.2L1.8-1.4M0 5.4L0 7M-2.4 8Q-1 8.6 0 7Q1 8.6 2.4 8', '#4a2210', 1.2); c.restore();
};
/* the goose that moved into his helmet. He is too polite to ask her to leave */
const skEnfGoose = () => {
  const c = Z.c, t = Z.now * 0.001, p = Z.p, mad = p.st === ST.ATK, up = !p.g && !Z.ko, flap = up ? 0.75 + Math.sin(t * 24) * 0.5 : 0, look = Math.sin(t * 1.3) * 2.4; c.translate(0, -5); c.scale(0.88, 0.88);
  const hx = mad ? 31 : 12 + look, hy = mad ? -36 : -55 + Math.sin(t * 2.1) * 1.2 + (Z.ko ? 10 : 0);
  Z.f('M-15-21L-27-28L-25-22L-28-18L-14-17Z', '#3a2f2a', 1.4); Z.f('M-16-18L-23-18L-17-14Z', '#f8f4e8', 1);
  Z.f('M-18-18Q-16-30-2-31Q12-31 13-21Q12-12-3-12Q-16-12-18-18Z', '#a07c56', 1.7); Z.f('M4-29Q14-29 13-20Q11-13 4-13Q8-21 4-29Z', '#eddcba', 0);
  c.save(); c.translate(3, -25); c.rotate(flap); Z.f(up ? 'M3 2Q-12-9-34-5L-28-1L-33 2L-25 4L-27 8L-14 8Q0 8 3 2Z' : 'M3 0Q-6-6-19-1L-23 4L-16 4L-18 8Q-4 11 3 0Z', '#7a5a3e', 1.5); Z.s(up ? 'M-2 2L-24 0M-4 5L-20 5' : 'M-2 2Q-9 1-15 3M-4 5L-12 6', '#d8bd94', 1.3); c.restore();
  const bx = mad ? 18 : 17, by = mad ? -42 : -36; for (const [q, w] of [[Z.ink, 8], ['#23212a', 5.4]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(8, -24); c.bezierCurveTo(bx, by + 6, hx - (mad ? 10 : 10), hy + (mad ? -2 : 13), hx, hy); c.stroke(); }
  c.save(); c.translate(hx, hy); if (mad) c.rotate(0.15);
  if (mad) { Z.f('M4-3L16-5L15-1L5 0Z', '#3a3742', 1.1); Z.f('M4 1L14 4L13 6.4L3 3.6Z', '#3a3742', 1.1); Z.l(6, 0.6, 13, 0.8, '#f08a9a', 1.8); } else Z.f('M4-2.4L14.6 0L14 2.4L4 3Z', '#3a3742', 1.2);
  Z.f('M-5.4 0Q-5-6 1-6Q6.4-5.6 6.4 0Q6 5 0 5Q-5 5-5.4 0Z', '#23212a', 1.2); Z.f('M-3.4-1Q-1-2 0.6 1.6Q2.4 4 1 5.2Q-4.6 5-3.4-1Z', '#fbf8ee', 0); Z.o(3, -1.8, 1.5, '#fff', 0); Z.o(3.4, -1.7, 0.8, '#000', 0); if (mad) Z.l(0.6, -4.4, 5, -3, '#8a849c', 1.2); c.restore();
};
/* his usual helmet: shell, stripe, visor */
const skEnfShell = (shell, line) => { Z.f('M12-4Q11-14.6 0-13.6Q-14.2-13-13.2 2L-9 6.6L-3 4.6L-2-3.6Z', shell, 1.4); Z.s('M-12.4-4.6Q-2-17.6 10.4-6.6', line, 2.8); Z.o(-6.4, 0.4, 1.5, Z.ink, 0); Z.f('M-1.6-4L13.6-4.6L14.6 2.6L-0.6 2.8Z', 'rgba(165,215,240,0.5)', 1); Z.l(-3, 4.6, 5.2, 9.2, Z.ink, 1.2); };
/* a cabin up to its eaves in snow. The fire is lit, and he is looking out of the window */
const skEnfCabin = () => {
  const c = Z.c, w = Z.w, log = w.look ? '#5f6f80' : '#9a6236', hi = w.look ? '#93a5b6' : '#cf9560';
  if (!skFxOff.on && !skinFlat) for (let i = 0; i < 5; i++) { const u = (Z.now * 0.00045 + i / 5) % 1; c.globalAlpha = 0.85 * (1 - u); Z.o(-11 - u * (10 + Z.drag * 5) + Math.sin(u * 7 + i) * 3, -42 - u * 30, 3 + u * 6, '#e9edf2', 0.8); } c.globalAlpha = 1;
  Z.f('M-16-22L-16-41L-6-41L-6-24Z', '#8d8a88', 1.6); Z.s('M-16-35L-6-35M-16-29L-6-29M-11-41L-11-35M-13-35L-13-29', '#55504e', 1.1); Z.f('M-18-40Q-18-45-11-45Q-4-45-4-40Z', '#fff', 1.3);
  Z.f('M-16-12L16-12L16 12L-16 12Z', log, 1.7); for (const y of [-6, 0, 6]) { Z.l(-15.4, y, 15.4, y, Z.ink, 1.2); Z.l(-15, y + 1.8, 15, y + 1.8, hi, 1); } for (const y of [-9, -3, 3, 9]) { Z.o(-16, y, 3, '#e6bd84', 1.2); Z.o(16, y, 3, '#e6bd84', 1.2); }
  Z.glow(5, 0, 17, '255,196,90', 0.9); Z.f('M-4-8L13-8L13 8L-4 8Z', '#ffdf90', 1.7); c.save(); c.beginPath(); c.rect(-3.2, -7.2, 15.4, 14.4); c.clip(); Z.o(0, 0, 10, '#f7eed8', 1.2); c.restore(); Z.f('M-9-9L-4-9L-4 9L-9 9Z', w.t, 1.3); Z.b(-5, 9, 14, 9, w.t, 2);
  Z.f('M-25-10L0-32L25-10L20-6L0-21L-20-6Z', w.t, 1.6); Z.f('M-27-13Q-28-17-22-19L-4-36Q0-39 4-36L22-19Q28-17 27-13Q25-8 21-12Q17-8 14-14Q10-15 8-19Q4-20 0-25Q-4-19-8-19Q-11-13-15-14Q-18-8-21-11Q-25-8-27-13Z', '#ffffff', 1.6); Z.s('M-19-17L-4-31M6-31L16-21', '#c4dcea', 1.6);
  for (const [x, l] of [[-23, 7], [-18.6, 4], [23, 8], [18.6, 5]]) Z.f(`M${x - 1.8}-10L${x + 1.8}-10L${x} ${l - 8}Z`, '#d4f0fb', 0.9);
};
/* the aurora as hair, cloak and breath. The old story says it is a ball game up there, played with the skull of a walrus */
const skEnfSky = () => (Z.w.look ? ['170,100,255', '90,130,255', '70,235,225'] : ['60,245,150', '40,205,215', '150,90,255']);
const skEnfWalrus = near => {
  const iv = '#fff6de', e = Z.w.look ? '#d8b4ff' : '#a6ffd8';
  if (!near) { Z.f('M11-8Q24 8 17 31Q11 14 6-4Z', '#d9c69a', 1.7); return; }
  skEnfShell(Z.w.look ? '#5a34b0' : '#f4f4f0', Z.w.look ? '#f4f4f0' : '#c8102e');
  Z.f('M-17-2Q-23-19-11-26Q0-32 10-26Q15-27 20-21Q26-18 25-10Q23-4 16-5Q11-7 6-6Q-2-8-6-4L-9 5Q-15 6-17-2Z', iv, 1.9);
  Z.f('M-2-19Q7-23 10-16Q9-9 2-10Q-4-12-2-19Z', '#16222c', 1.4); Z.glow(4, -15.6, 11, skEnfSky()[0], 1); Z.o(4.4, -15.4, 2.5, e, 0); Z.f('M20-19Q24-18 23-14Q19-14 20-19Z', '#4a3a2c', 0.8);
  Z.s('M-15-12Q-14-21-6-24M-13-1L-12-6M13-21Q16-17 14-12', '#bda676', 1.6); for (const [x, y] of [[17, -11], [20, -9], [16, -8]]) Z.o(x, y, 0.8, '#8a744a', 0);
  Z.f('M12-8Q24-10 23-4Q27 16 13 36Q16 14 12-8Z', iv, 1.8); Z.s('M19-2Q21 12 16 26', '#d2bd8c', 1.6); Z.b(13.4, -5.4, 22.6, -5, Z.w.look ? '#8a5ae0' : '#1d8a88', 2.6, 1.6);
};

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

/* ---- the Matador's and the Calavera's looks ---- */
/* sweets, sparks and steam: never in an outline */
const skMatadorFx = () => !skFxOff.on && !skinFlat;
/* drawn onto the cape as it hangs or flies in this frame. at(u, v): across and down, 0 to 1. Only from arm() with the far hand: that comes after the cape and before the body */
const skMatadorCape = (hand, draw) => {
  const L = Z.p.clo, N = CAPE.n, M = CAPE.m;
  if (hand !== Z.pose.oh || !L || L.now !== Z.now) return;
  draw((u, v) => {
    const a = u * (N - 1), b = v * (M - 1), i = Math.min(N - 2, a | 0), m = Math.min(M - 2, b | 0), p = a - i, q = b - m, P = (n, k) => L.pt[k * N + n];
    const A = P(i, m), B = P(i + 1, m), C = P(i, m + 1), D = P(i + 1, m + 1);
    return [mix(mix(A.x, B.x, p), mix(C.x, D.x, p), q), mix(mix(A.y, B.y, p), mix(C.y, D.y, p), q)];
  });
};
/* a piece sewn onto it, corners in cape space */
const skMatadorPatch = (at, pts, col, thread) => {
  const c = Z.c; c.beginPath(); for (const [u, v] of pts) c.lineTo(...at(u, v)); c.closePath(); c.fillStyle = col; c.fill();
  c.strokeStyle = thread; c.lineWidth = 1.5; c.setLineDash([2.4, 2.6]); c.stroke(); c.setLineDash([]);
};
/* one flame on a wick, always upright in the space it is drawn in */
const skMatadorFlame = (x, y, r, cols, at = 0) => {
  if (!skMatadorFx()) return;
  const c = Z.c, t = Z.now * 0.011 + at, s = Math.sin(t) * r * 0.35 - Z.drag * r * 0.12, h = r * (2.5 + 0.5 * Math.sin(t * 1.7));
  for (const [k, col] of [[1, cols[0]], [0.56, cols[1]]]) { const w = r * k; c.fillStyle = col; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * 1.1, y - h * k * 0.5, x + s * k, y - h * k); c.quadraticCurveTo(x + w * 1.2, y - h * k * 0.5, x + w, y); c.quadraticCurveTo(x, y + w * 1.3, x - w, y); c.fill(); }
};
const skMatadorRose = (x, y, r, col, lit) => { Z.o(x, y, r, col, 1); Z.o(x - r * 0.1, y - r * 0.1, r * 0.56, lit, 0); Z.o(x + r * 0.05, y, r * 0.24, col, 0); };
/* the hen somebody threw. She has settled in, and flaps when he goes down */
const skMatadorHen = () => {
  const c = Z.c, t = Z.now * 0.001, up = Z.ko || !Z.p.g || Z.p.st === ST.HIT, w = up ? Math.sin(Z.now * 0.04) * 0.9 - 0.5 : 0, look = Math.sin(t * 1.1) > 0.82 ? -1 : 1, h = Z.w.look ? '#8a5230' : '#fffaf0', d = Z.w.look ? '#5c321c' : '#d9cdb4';
  Z.f('M-9 1Q-18-5-17-14Q-10-12-5-8Q1-7 4-12Q11-10 10-2Q7 5-9 1Z', h, 1.4); Z.s('M-15-11L-9-5M-16-7L-10-3', d, 1.3);
  c.save(); c.translate(6, -12); c.scale(look, 1); Z.f('M-2.6-4Q-2-8 0-6.4Q1.4-9 2.6-6Q4.6-7 4-3.6Z', '#e0402e', 0.9); Z.o(0.6, -1, 4.3, h, 1.3); Z.f('M4-2L9.4-0.4L4 1.4Z', '#f4a92c', 0.9); Z.o(3.6, 3.2, 1.6, '#e0402e', 0.6); Z.o(2, -1.8, 1, '#17131a', 0); c.restore();
  c.save(); c.translate(-1, -5); c.rotate(w); Z.f('M2-2Q-4-5-12-2Q-9 4-2 4Q3 3 2-2Z', h, 1.2); Z.s('M-8-0.6L-2 1', d, 1.2); c.restore();
};
/* rows of cut paper along a limb, from a to b */
const skCalaveraFringe = (a, b, cols, w, from = 0, to = 1) => {
  const c = Z.c, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = 3, s = L * (to - from) / n;
  c.save(); c.translate(a.x, a.y); c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  for (let i = n - 1; i >= 0; i--) { const x = L * from + s * i, e = x + s + 2.6; c.beginPath(); c.moveTo(x, -w * 0.7); for (const [q, k] of [[-1.15, 1], [-0.55, 0.62], [0, 1], [0.55, 0.62], [1.15, 1]]) c.lineTo(mix(x, e, k), q * w); c.lineTo(x, w * 0.7); c.closePath(); c.fillStyle = cols[i % cols.length]; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 1; c.stroke(); }
  c.restore();
};
const skCalaveraPaper = () => (Z.w.look ? ['#3f7fe0', '#ffffff', '#7a4fd0', '#8fe0e8'] : ['#f0408a', '#ffd24a', '#ff8a2a', '#35b8a0']);
const skCalaveraSweet = (x, y, a, col) => { const c = Z.c; c.save(); c.translate(x, y); c.rotate(a); Z.f('M-2-0.5L-6-3L-6 3L-2 0.5ZM2-0.5L6-3L6 3L2 0.5Z', col, 0.8); Z.o(0, 0, 3, col, 0.9); Z.s('M-1.4-1.8Q1 0-1 2', '#fff', 1); c.restore(); };
/* the space of the torso, for things on his back: (0, 0) is the shoulder, 40 down to the hip, +x forward. When he lies on them they stand up instead, and nothing goes into the sand */
const skCalaveraBack = draw => {
  const c = Z.c, { sh, hip } = Z.pose, a = Math.atan2(sh.x - hip.x, hip.y - sh.y), rag = (Z.ko && Z.p.rag) || Z.p.fall;
  c.save(); if (rag) { c.beginPath(); c.rect(sh.x - 400, GROUND - 600, 800, 612); c.clip(); }
  c.translate(sh.x, sh.y); c.rotate(a); if (rag && hip.y > GROUND - 22 && Math.sin(a) < -0.5) c.scale(-1, 1);
  draw(c); c.restore();
};
const skCalaveraWing = (cols, spot) => {
  Z.f('M0 8Q-18 10-30 18Q-41 28-36 38Q-29 46-19 38Q-6 28 0 12Z', cols[1], 1.6); Z.f('M-3 12Q-18 14-27 22Q-33 29-29 34Q-23 37-17 31Q-7 23-3 12Z', cols[0], 0); Z.s('M-3 12L-30 29M-3 12L-22 36M-3 12L-13 33', cols[1], 1.7);
  Z.f('M0 8Q-4-12-26-32Q-44-46-55-42Q-61-34-54-18Q-46 2-30 12Q-14 18 0 12Z', cols[1], 1.6); Z.f('M-3 7Q-8-9-26-25Q-40-35-47-33Q-50-26-45-15Q-38 1-26 7Q-12 12-3 7Z', cols[0], 0); Z.s('M-3 7L-49-35M-3 7L-49-20M-3 7L-40-3M-3 7L-29-30', cols[1], 1.9);
  for (const [x, y, r] of [[-53, -37, 1.7], [-55.4, -30, 1.5], [-53, -22, 1.6], [-49.6, -14, 1.4], [-45, -6, 1.6], [-38, 3.4, 1.4], [-47, -39, 1.4], [-40, -37.6, 1.3], [-34.6, 26, 1.3], [-36, 33, 1.4], [-32, 39, 1.4], [-24, 39, 1.3]]) Z.o(x, y, r, spot, 0);
};
/* the flowers of the altar's arch, painted once: 96 by 72, four times as sharp */
const skCalaveraArches = {};
const skCalaveraArch = () => {
  const b = Z.w.look, k = b + Z.ink; let g = skCalaveraArches[k]; if (g) return g;
  g = skCalaveraArches[k] = document.createElement('canvas'); g.width = 384; g.height = 288; const c = g.getContext('2d'); c.scale(4, 4); c.lineJoin = 'round';
  for (let i = 0; i < 13; i++) { const a = -3.5 + i * 0.293; drawMarigold(c, 48 + Math.cos(a) * 40, 50 + Math.sin(a) * 42, i % 2 ? 5 : 6.4, i % 4 === 2 ? (b ? '#4fb0d8' : '#d83a86') : b ? '#a35cf0' : MARIGOLD, Z.ink); }
  return g;
};
/* one of the small ones that come back every year */
const skCalaveraFly = (x, y, s, cols, i) => { const c = Z.c, k = 0.35 + 0.65 * Math.abs(Math.sin(Z.now * 0.009 + i * 2)); for (const d of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(d * 0.3); c.scale(d * k * s, s); Z.f('M0 0Q2-8 8-8Q10-2 4 1Q8 4 5 7Q1 6 0 1Z', cols[0], 1.3); c.restore(); } Z.l(x, y - 3 * s, x, y + 4 * s, Z.ink, 1.8); };
/* a head of the family, looking over his shoulder. hat: 0 Grandmother's bun, 1 sombrero, 2 straw hat */
const skCalaveraKin = (x, y, s, hat, down) => {
  const c = Z.c, ink = Z.w.look ? '#4a3a8a' : '#a8560f', b = Z.w.look ? '#e6f4ff' : '#fff0b8', t = Z.w.look ? '#9a7af0' : '#ffb52e';
  Z.glow(x, y, 17 * s, Z.w.look ? '170,200,255' : '255,200,80', 0.8); c.save(); c.translate(x, y); c.rotate(down ? 0.5 : Math.sin(Z.now * 0.003 + hat * 2) * 0.14); c.scale(s, s); const was = Z.ink; Z.ink = ink;
  if (!hat) Z.o(-6, -8, 4.6, t, 1.3); Z.f('M-8-1Q-8-9 0-9Q8-9 8-1Q8 4 5 5L4 9L-3 9L-4 5Q-8 4-8-1Z', b, 1.5); Z.o(-1.6, -1, 2.3, ink, 0); Z.o(4.2, -1, 2, ink, 0); Z.s('M-2 6L4 6M1 4.6L1 8', ink, 1);
  if (hat) Z.f(hat < 2 ? 'M-17-9Q-12-4-6-6Q-5-18 0-18Q6-18 7-7Q12-5 17-11Q14-1 0-3Q-13-1-17-9Z' : 'M-12-6L-6-7L-5-13L5-13L6-7L12-6L11-3L-11-3Z', t, 1.4);
  Z.ink = was; c.restore();
};
/* ---- end ---- */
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
    /* he went out for wood in the long winter. The bird came along */
    { n: 'Firewood', a: ['#c98a3e', '#b5402c', '#f3ead2'], b: ['#27408c', '#f0ece0', '#c0283a'],
      back() { skZhangfeiPack(34, c => {
        const j = clamp((Z.p.vy || 0) * 0.3, -3, 3); c.translate(0, j);
        Z.b(-9, -24, -8, 34, '#6b4424', 3); Z.b(-31, 33, -6, 33, '#6b4424', 3); Z.s('M-12-18L-30-38M-24-31L-34-31M-20-27L-19-38', Z.ink, 4.6); Z.s('M-12-18L-30-38M-24-31L-34-31M-20-27L-19-38', '#8a6038', 2.4);
        for (const [x, y, r] of [[-16, 25, 7], [-29, 26, 6.4], [-15, 11, 7], [-28.6, 13, 6.8], [-16, -3, 7], [-29, -0.6, 6.4], [-17, -17, 7], [-28.6, -13, 5.6]]) { Z.o(x, y, r, '#f1ece0', 1.5); Z.o(x, y, r - 1.9, '#dfa75e', 0); Z.o(x, y, r * 0.34, '#b5783c', 0); }
        Z.f('M-35-15Q-34-21-27-20Q-24-27-16-26Q-8-25-9-17Q-12-21-16-20Q-21-21-23-15Q-30-18-35-15Z', '#ffffff', 1.3); }); },
      hat() {
        const c = Z.c, up = Z.p.af >= 0 || !Z.p.g || Z.p.hit > 0, f = Math.sin(Z.now * 0.04), hop = Math.max(0, Math.sin(Z.now * 0.002) - 0.9) * 20;
        Z.f('M-11.5-4.5Q-12-19-1-19.5Q11-17 11.5-6Z', Z.w.t, 1.3); Z.s('M-8-7L-6-16M-3-8L-2-17M3-8L2-17M8-8L6-15', 'rgba(31,26,23,0.3)', 1.2); Z.b(-11.5, -5, 11.5, -6.6, Z.w.x, 4.2); Z.f('M-11-13Q-12-22-3-23Q8-25 11-15Q12-11 8-12Q6-9 3-13Q0-10-3-14Q-7-10-11-13Z', '#ffffff', 1.3);
        if (Z.ko) return; /* it has left */
        c.save(); c.translate(up ? -8 : -1, (up ? -35 + f * 1.4 : -24 - hop)); Z.f('M-5-3L-13-1L-12-4L-5-6Z', '#3f6f96', 1); Z.f('M-6-3Q-6-9 0-9Q2-12 5-11Q9-10 8-6Q7 0 1 0Q-5 0-6-3Z', '#ffd23f', 1.3); Z.f('M1-9Q2-12.6 5-12Q8.6-11 8.4-8Q4-9 1-9Z', '#2c4f86', 0.8); Z.f('M8-8.6L11.6-7.4L8-6.6Z', '#5a4a40', 0.6); Z.o(5.6, -7.8, 1, '#17131a', 0);
        c.translate(-2, -5); c.scale(1, up ? f : 0.5); Z.f('M3 0Q-2-11-9-9Q-7-2-3 2Z', '#5f9ac8', 1); c.restore();
      },
      over() { Z.skirt(17, 7.5, 11.5, Z.w.m, (l, w) => { Z.l(1, -4, 1.4, l, Z.w.x, 2.4); Z.l(-w, l - 2, w, l - 2, Z.w.x, 4.6); }); Z.plate(Z.w.m); Z.s('M2 4L2.4 34', Z.w.x, 3); Z.s('M-6 2Q-1 14-5 31', '#6b4424', 3); Z.belt('#3a2a1c', '#e8c15a'); Z.f('M-11 3Q-13-4-6-6Q0-9 6-6Q12-4 10 2Q7 6 4 3Q1 8-2 4Q-6 8-11 3Z', '#ffffff', 1.3); },
      arm: (q, a, b) => Z.guard(a, b, Z.w.t, Z.w.x, 6.6, 0.4, 0.98), leg: (q, a, b) => Z.guard(a, b, '#6b4a30', '#ffffff', 6.4, 0.3, 0.9) },
    /* a bear shirt with the bear still in it. Hurt him and it wakes up */
    { n: 'Sleeping Bear', a: ['#b9ab8e', '#4f7f9c', '#80502c'], b: ['#27408c', '#c0283a', '#f4f2ea'],
      back() { Z.cloak(Z.w.x, Z.w.look ? '#b4bccb' : '#50301a', { len: 60, cut: 1, wide: 14, flare: 20 }); },
      hat() {
        const c = Z.c, n = skZhangfeiBear(), L = Z.w.look, a = Z.w.x, d = L ? '#b4bccb' : '#50301a', s = L ? '#dfe3ea' : '#c08a56', br = Math.sin(Z.now * 0.0026), t = Z.now * 0.0004 % 1;
        c.save(); c.translate(0, n ? -1 : br * 0.7); c.rotate(n > 1 ? -0.2 : n ? -0.06 : 0.05);
        for (const [x, y] of [[-12, -23], [1, -27]]) { Z.o(x, y + (n > 1 ? 2 : 0), 5, a, 1.5); Z.o(x + 0.6, y + 0.8 + (n > 1 ? 2 : 0), 2.3, d, 0); }
        if (n > 1) { Z.f('M5-7L20-2L16 1L8-1Z', a, 1.3); Z.f('M6-9L24-9L20-3Z', '#5a1f2c', 0); Z.f('M10-2.4L12-6L14-1.4L16-5L18-1.6Z', '#ffffff', 0.7); }
        Z.f('M-14 11Q-21-3-17-15Q-13-26-1-25Q7-25 11-18Q22-19 27-13Q29-8 24-6L9-5Q-1-7-4-1Q-5 6-7 12L-10 8Z', a, 1.6);
        Z.f('M13-16Q22-17.6 26-13Q28-8.6 24-7L13-7Q10-11 13-16Z', s, 0); Z.o(25.4, -13, 3, '#231a18', 0.8); Z.s('M14-6.6Q20-9.6 25-7.4', Z.ink, 1.3); Z.s('M-13-6L-14 2M-9-10L-11-3M-12-15L-8-18', d, 1.8);
        if (n > 1) { for (const x of [12, 17, 21.6]) Z.f(`M${x - 1.6}-6.8L${x}-2.4L${x + 1.8}-6.8Z`, '#ffffff', 0.7); Z.glow(7, -15, 8, '255,200,60', 0.9); Z.f('M2.6-18.6L11-14.6Q8-11.6 4-13.6Z', '#ffc53d', 1); Z.o(7.4, -14.8, 1.3, '#17131a', 0); Z.s('M1-20L11-16', Z.ink, 2); }
        else if (n) { Z.f('M3-15L11-15Q8-11.4 4-13Z', '#ffc53d', 0.9); Z.o(8, -14, 1.1, '#17131a', 0); Z.s('M2-15L11.6-15', Z.ink, 2); }
        else { Z.s('M3-15Q6.6-11.6 10.6-14.6', Z.ink, 1.9); if (!skFxOff.on && !skinFlat && !Z.ko) { const k = c.globalAlpha; for (const o of [0, 0.5]) { const q = (t + o) % 1; c.globalAlpha = k * Math.sin(q * Math.PI) * 0.85; Z.o(30 + q * 12, -14 - q * 14, 2 + q * 4, '#ffffff', 0.8); } c.globalAlpha = k; } }
        c.restore();
      },
      over() {
        const a = Z.w.x, d = Z.w.look ? '#b4bccb' : '#50301a', s = Math.sin(Z.now * 0.004) * 0.06 - Z.drag * 0.03, c = Z.c;
        Z.s('M-3.6 3L3.4 31', '#5a3a22', 2.6); Z.belt('#3a2a1c', '#c9d0d8'); Z.f('M-13 5Q-14-5-6-7Q4-10 10-4Q13 2 9 6Q0 2-13 5Z', a, 1.4);
        for (const [x, y, k] of [[-6, 2, 0.9], [6, 1, 1]]) { c.save(); c.translate(x, y); c.rotate(s * k); c.scale(k, k); for (const q of [-3.4, 0, 3.4]) Z.f(`M${q - 1.3} 24L${q + 1} 31L${q + 1.8} 24Z`, '#fff6dc', 0.9); Z.f('M-4-3L4.6-3Q4 8 5 15Q8 20 5 25Q0 28-5 25Q-7 20-4.6 15Q-4 6-4-3Z', a, 1.4); Z.s('M-1 4L-1.6 10M2 9L1.6 15', d, 1.4); c.restore(); }
      }, leg: (q, a, b) => Z.guard(a, b, Z.w.x, Z.w.look ? '#b4bccb' : '#e0b45a', 7, 0.3, 0.94) },
    /* no crew, so he wears the ship: dragon, sail, planks and shields */
    { n: 'One-Man Ship', a: ['#b07a44', '#2f6f9c', '#f3ead2'], b: ['#3b3230', '#e0622c', '#ffd98a'],
      back() { skZhangfeiPack(44, c => {
        const b = 5 + clamp((Z.p.vx || 0) * Z.p.f, -5, 10) * -1.1 + Math.sin(Z.now * 0.003) * 2, f = Z.fl;
        Z.b(-16, 34, -16, -58, '#8a5a30', 4, 2.4);
        c.beginPath(); c.moveTo(-42, -42); c.lineTo(10, -42); c.quadraticCurveTo(10 - b * 2, -12, 5, 18); c.quadraticCurveTo(-16, 23 + f, -39, 18); c.quadraticCurveTo(-42 - b * 2, -12, -42, -42); c.closePath(); c.fillStyle = Z.w.x; c.fill();
        c.save(); c.clip(); c.strokeStyle = Z.w.t; c.lineWidth = 7.6; c.beginPath(); for (const x of [-37, -22, -7, 8]) { c.moveTo(x, -44); c.quadraticCurveTo(x - b * 2, -12, x + (x + 16) * -0.1, 24); } c.stroke(); c.restore();
        c.strokeStyle = Z.ink; c.lineWidth = 1.8; c.stroke(); Z.b(-45, -42, 13, -42, '#8a5a30', 3.4, 2.4);
        Z.tail(-18, -60, -28 - Z.drag, -64 + f, -38 - Z.drag * 1.4, -57 + f * 1.6, Z.w.t, 3.4); Z.o(-16, -59, 3.2, Z.m('gold', 1), 1.2); }); },
      hatB() { const w = Z.w.look ? '#4a3d38' : '#b07a44'; Z.s('M-7-12Q-17-10-18 2Q-18 9-24 9Q-29 7-26 3', Z.ink, 8.4); Z.s('M-7-12Q-17-10-18 2Q-18 9-24 9Q-29 7-26 3', w, 5.4); },
      hat() {
        const w = Z.w.look ? '#4a3d38' : '#c08a50', g = Z.m('gold');
        Z.f('M-8-17L-15-25L-5-21L-6-30L2-22L4-29L8-20Z', Z.w.t, 1.3); Z.f('M-12.6 3Q-16-9-10-16Q-3-23 8-21Q14-25 18-20L28-16Q33-12 29-8L24-10L18-7L11-6Q0-8-5-3L-7 5Z', w, 1.6);
        Z.f('M9-6.4L18-7.4L24-3L20-1L11-3Z', w, 1.3); Z.f('M18-8L20-4.6L22-9ZM23-9.6L25-6L27-9Z', '#fff6dc', 0.7); Z.o(28, -14, 1.2, Z.ink, 0); Z.o(12.6, -15.6, 3.2, '#fff3c0', 1.2); Z.o(13.6, -15.4, 1.4, '#17131a', 0);
        Z.s('M-10-4Q-12-11-5-14Q2-16 3-11Q2-7-2-10', g, 2); Z.s('M18-16L24-14', g, 1.6);
      },
      over() {
        const c = Z.c, w = Z.w.look ? '#4a3d38' : '#c08a50', l = Z.w.look ? '#1f1715' : '#7a4d26';
        Z.plate(w); Z.s('M-6.4 6Q0 9 6.6 6M-6.6 12Q0 15 7 12M-6.8 18Q0 21 7 18M-6.6 24Q0 27 6.6 24', l, 1.5); for (const y of [4, 10, 16, 22]) Z.o(0.6, y, 0.9, '#f0c850', 0);
        Z.skirt(16, 8, 11, w, (n, q) => { Z.l(-q, 6, q, 6, l, 1.4); Z.l(-q, 12, q, 12, l, 1.4); });
        for (const [x, col, e] of [[-10, Z.w.t, Z.w.x], [9.6, Z.w.t, Z.w.x], [-0.4, Z.w.x, Z.w.t]]) { Z.o(x, 35, 7.4, col, 1.6); c.fillStyle = e; c.beginPath(); c.moveTo(x, 35); c.arc(x, 35, 6.4, 0, 1.57); c.moveTo(x, 35); c.arc(x, 35, 6.4, 3.14, 4.71); c.fill(); Z.o(x, 35, 2.3, Z.m('gold', 1), 1); }
        Z.s('M-9-1Q0 6 9-1', Z.ink, 5.4); Z.s('M-9-1Q0 6 9-1', '#e0c48a', 3.2);
      }, arm: (q, a, b) => Z.guard(a, b, '#e0c48a', '#9a7440', 5.4, 0.3, 0.8), leg: (q, a, b) => Z.guard(a, b, Z.w.look ? '#4a3d38' : '#c08a50', '#f0c850', 5.8, 0.06, 0.84) },
    /* the fjord on his head, the sky down his back, and Ulf's ship still racing him home. Own colours: northern lights. Second: midnight sun */
    { n: 'The Way Home', a: ['#1d2f66', '#3fdca4', '#b48aff'], b: ['#f6e7d0', '#f08a3c', '#f7b0a0'],
      aura() { const L = Z.w.look; Z.glow(-4, -76, 84, L ? '255,196,110' : '90,235,175', 0.5); Z.rise(13, L ? ['#fff3d0', '#ffd27a'] : ['#ffffff', '#bff5e0', '#d8c8ff'], 2.3, 38, 150); },
      back() {
        const L = Z.w.look, c = Z.c, F = Z.cloak(L ? '#f7a860' : '#17265c', L ? 'rgba(255,240,200,0.5)' : 'rgba(180,200,255,0.14)', { len: 70, wide: 20, flare: 28, dots: L ? '#fff3d0' : '#ffffff', star: 1, hem: L ? '#fff0c8' : '#8ff5c8', hemW: 4 }), n = F.length, t = Z.now * 0.003;
        for (const [k, col, w] of L ? [[0, '#fbd08a', 6], [1, '#e87898', 5]] : [[0, '#2fc893', 7], [1, '#9a72f0', 4.6]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = 1; i < n - 1; i++) c.lineTo(F[i][0] - 6 - i * (2.6 + k * 1.5) + Math.sin(t + i * 1.4 + k * 2) * 2.2, F[i][1] - 1); c.stroke(); }
      },
      hatB() {
        const L = Z.w.look, c = Z.c, t = Z.now * 0.0024, dr = Z.drag, y = x => -25 - x * 0.12 + Math.sin(t + x * 0.085) * 4 * Math.min(1, x / 20) + dr * x * 0.06, w = x => Math.min(1, (x + 4) / 16, (60 - x) / 26);
        if (L) { Z.glow(2, -20, 34, '255,214,120', 0.9); Z.o(3, -22, 14, '#ffd45e', 1.3); }
        for (const [a, b, col, lw] of L ? [[9, 7, '#f08a3c', 1.4], [5, 2, '#ffd27a', 0], [-1, 6, '#e87898', 0]] : [[10, 7, '#1fa87c', 1.4], [6, 1, '#6ff0bc', 0], [-1, 6, '#9a72f0', 0]]) { c.beginPath(); for (let x = 0; x <= 60; x += 6) c.lineTo(-x, y(x) - a * w(x)); for (let x = 60; x >= 0; x -= 6) c.lineTo(-x, y(x) + b * w(x)); c.closePath(); c.fillStyle = col; c.fill(); if (lw) { c.strokeStyle = Z.ink; c.lineWidth = lw; c.stroke(); } }
        const x = 34 + Math.sin(Z.now * 0.0007) * 8; c.save(); c.translate(-x, y(x) - 8); c.rotate(Math.sin(t) * 0.12); c.scale(1.15, 1.15); Z.s('M-9-3Q-11-7-9-10Q-7-4-4-3L5-3Q8-4 9-11L12-9Q11-3 6 1L-5 1Q-8 0-9-3ZM-5-14L5-14Q8-9 5-5L-5-5Q-2-9-5-14Z', Z.ink, 2.6); skZhangfeiShip(L ? '#7a3f34' : '#fff6d8', L ? '#fff6e0' : '#ffd98a'); c.restore();
      },
      hat() {
        const L = Z.w.look;
        Z.f('M-13-3L-17-15L-12-21L-9-17L-4-31L1-23L4-26L9-15L12-18L15-8L13-4Q0-9-13-3Z', L ? '#7a6aa8' : '#3a5a9c', 1.6); Z.f('M-15.6-16.6L-12-21L-9-17L-4-31L1-23L4-26L7-19.6L4-21L1-17L-3-22L-7-13L-11-17Z', '#ffffff', 0.8); Z.f('M10-16L12-18L13.6-13L11.6-14Z', '#ffffff', 0);
        Z.b(-12, -4, 12.4, -5.6, L ? '#e8dcc8' : '#24406e', 4); for (const x of [-8, -2, 4, 9]) { Z.glow(x, -8, 5, '255,214,110', 0.9); Z.l(x, -8.8, x, -7.4, '#ffe08a', 2.4); }
      },
      over() {
        const L = Z.w.look, k = L ? '#c8503c' : '#f4f8ff';
        Z.skirt(20, 7.5, 12.5, Z.w.m, (l, w) => { Z.s('M-12 8L-9 5L-6 8L-3 5L0 8L3 5L6 8L9 5L12 8', k, 1.7); Z.l(-w, l - 3, w, l - 3, Z.w.t, 5); });
        Z.plate(Z.w.m); Z.f('M0.6 11L3 15.4L6.6 14L5 18L6.6 22L3 20.6L0.6 25L-1.8 20.6L-5.4 22L-3.8 18L-5.4 14L-1.8 15.4Z', k, 0); Z.o(0.6, 18, 1.4, Z.w.m, 0); Z.s('M-5 29L-2.6 27L0 29L2.6 27L5 29', k, 1.4); Z.belt('#4a3222', '#f0c850'); Z.fur('#ffffff', L ? '#d8b89c' : '#a8c4d8'); Z.o(5, 5, 3, Z.m('gold', 1), 1.1);
      }, arm: (q, a, b) => Z.guard(a, b, Z.w.m, Z.w.t, 6, 0.3, 0.86), leg: (q, a, b) => Z.guard(a, b, '#ffffff', Z.w.t, 6.2, 0.1, 0.86) }],
  /* the Reveler. His body is drawn by his own code; these only add a hat, things behind him and round his neck, so they fit him fat or thin */
  drunkfei: [null,
    /* he pulled the tablecloth off and everything came with it */
    { n: 'Tablecloth', a: ['#8d46c4', '#e8b93a', '#5d2a8a'], b: ['#e0902c', '#f4f0e4', '#9a5614'],
      back() {
        const L = Z.w.look, c = Z.c, F = Z.cloak(L ? '#2f74cf' : '#f7f0dd', L ? '#8fc0f4' : '#d0563c', { len: 68, wide: 20, flare: 36, hem: L ? '#f7f0dd' : '#d0563c', hemW: 3.6, dots: L ? '#f7f0dd' : '#a8407c', r: 2.2 }), e = F[F.length - 1], m = F[3], s = Z.fl;
        c.save(); c.translate(e[0] - 30, e[1] - 4); c.rotate(s * 0.08); Z.l(0, 0, 0, 5, Z.ink, 1.4); Z.f('M-6 5L6 5Q5 11 1 12L1 15L4 16L-4 16L-1 15L-1 12Q-5 11-6 5Z', '#c9683a', 1.2); c.restore();
        c.save(); c.translate(m[0] - 20, m[1] + 2); c.rotate(0.3 + s * 0.05); Z.o(0, 0, 8.4, '#c9683a', 1.5); Z.o(0, 0, 5.8, '#2a1c18', 0); Z.f('M-5 0Q-1-4 3 0L6-2.6L6 2.6L3 0Q-1 4-5 0Z', '#f2b06a', 0); c.restore();
      },
      hat() { skReveler(); const s = Z.fl * 0.4, H = 'M-13-7Q-25-4-26-9Q-25-14-13-12M13-9Q25-8 25-13Q24-18 13-14'; Z.s(H, Z.ink, 5.4); Z.s(H, '#d9763c', 2.8); Z.b(-1, -20, -1, -27, '#d9763c', 4); Z.f('M-9-26Q-1-30 7-27L7-30Q-1-33-9-30Z', '#d9763c', 1.4); Z.f('M-17-4Q-15-17-1-20Q13-19 16.6-7Q0-10-17-4Z', '#d9763c', 1.6); Z.f('M-14.6-8.4Q-12-13-8-15.6Q0-18 8-16.6Q12-14 14.4-10.6Q0-13-14.6-8.4Z', '#2a1c18', 0); Z.s('M-9-11.6L-6-14.4L-4-11.8L-1-15L1-12.4L4-15.4L6-12.8L9-14.6', '#f2b06a', 1.5); Z.s('M-10-5Q-11 0-10 3M9.6-7Q10-5 9.6-3', '#7a2468', 2.4); Z.o(-10, 5 + s, 1.6, '#7a2468', 0); },
      over() { const a = Z.w.look ? '#2f74cf' : '#f7f0dd', b = Z.w.look ? '#f7f0dd' : '#d0563c'; Z.f('M-11 0Q0-7 9 0Q4 7-1 6Q-8 7-11 0Z', a, 1.4); Z.f('M2 4L12 0L14 8L4 8Z', a, 1.3); Z.f('M2 6L8 13L1 17L-1 8Z', a, 1.3); Z.l(12, 1.6, 13.4, 7, b, 2); Z.l(6.6, 13, 2, 15.4, b, 2); Z.o(1.6, 5.6, 3, a, 1.2); } },
    /* it was somebody's bedroom. He left in a hurry, with the nightcap and the door */
    { n: 'Wrong Door', a: ['#f0e4cc', '#9a4fd0', '#c8b48c'], b: ['#2f74cf', '#f6f2e4', '#1b4a91'],
      back() { skZhangfeiPack(38, c => {
        const L = Z.w.look, d = L ? '#f0b83c' : '#2f9a8c', l = L ? '#a8741c' : '#1c6258', s = Math.sin(Z.now * 0.004) * 0.16 + Z.drag * 0.03;
        c.rotate(-0.09); Z.f('M-38-40L-30-42L-27-37L-22-44L9-44L9-12L12-4L8 2L9 44L-38 44Z', d, 2); Z.s('M-27-36L-27 44M-15-43L-15 44M-3-43L-3 44', l, 2); for (const y of [-29, 30]) { Z.b(-37, y, 4, y, '#5c6470', 4.4, 2); for (const x of [-32, -21, -9]) Z.o(x, y, 1.3, '#dfe5ec', 0); }
        Z.f('M-31-18L-22-18L-22-5L-31-5Z', '#1b1420', 1.5); Z.s('M-26.5-18L-26.5-5', '#5c6470', 1.8);
        c.save(); c.translate(-38, 30); c.rotate(s); Z.b(0, 0, -8, 1, '#5c6470', 4, 2); c.restore(); c.save(); c.translate(-32, 8); c.rotate(s * 2); Z.o(0, 5, 4.4, 'rgba(0,0,0,0)', 4.4); c.strokeStyle = '#f6d27a'; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 5, 4.4, 0, TAU); c.stroke(); c.restore(); }); },
      hat() {
        skReveler(); const c = Z.c, s = Z.fl, d = Z.drag, v = clamp(Z.p.vy || 0, -8, 8), x = -27 - d, y = 4 + s - v * 1.6, a = Z.w.look ? '#f6f2e4' : '#9a4fd0', b = Z.w.look ? '#f0b83c' : '#f0e4cc';
        c.beginPath(); c.moveTo(-11.6, -4); c.quadraticCurveTo(-12, -22, 0, -24); c.quadraticCurveTo(-12, -34, -22 - d * 0.5, -20 - v * 0.5); c.quadraticCurveTo(-27 - d, -10 + s, x, y); c.quadraticCurveTo(-18 - d * 0.6, -6, -14, -14); c.lineTo(-11.6, -4); c.moveTo(0, -24); c.quadraticCurveTo(12, -20, 11.6, -7); c.lineTo(-11.6, -4); c.quadraticCurveTo(-14, -18, 0, -24); c.closePath(); c.strokeStyle = Z.ink; c.lineWidth = 3; c.stroke(); c.fillStyle = a; c.fill();
        Z.s('M-10-10Q0-15 11-12M-8-18Q0-21 7-19', b, 3); Z.b(-12, -4, 12, -6.4, b, 4.4); Z.o(x, y + 2, 4.6, b, 1.4);
      },
      over() { const c = Z.c; Z.s('M-7-2Q2 12 8 1', '#5c6470', 2.2); c.save(); c.translate(2, 6); c.rotate(Math.sin(Z.now * 0.005) * 0.2 - Z.drag * 0.04); for (const [q, w] of [[Z.ink, 4.8], ['#f6d27a', 2.6]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.arc(0, 4, 3.6, 0, TAU); c.moveTo(0, 8); c.lineTo(0, 19); c.lineTo(5, 19); c.moveTo(0, 15); c.lineTo(4, 15); c.stroke(); } c.restore(); } },
    /* the song never says whether the goat got home. So he carries her */
    { n: 'Goat Song', a: ['#8e2f6e', '#f0c040', '#561a46'], b: ['#2a7fd0', '#f4f0e4', '#163a74'],
      hatB() {
        const c = Z.c, L = Z.w.look, a = L ? '#54443e' : '#fbf6ea', d = L ? '#2e2420' : '#cbbd9f', t = Z.now, ch = Math.sin(t * 0.012) * 1.1, n = Math.sin(t * 0.002) * 0.07 - Z.drag * 0.015, e = Z.drag * 0.05 + Math.sin(t * 0.005) * 0.12;
        Z.f('M-40 9L-48 3L-46 12L-39 15Z', a, 1.4); Z.s('M-33 22L-35 33M-27 22L-27 35', Z.ink, 6.6); Z.s('M-33 22L-35 33M-27 22L-27 35', a, 4); Z.s('M-35 33L-35.4 36M-27 34L-27 37', L ? '#e8c15a' : '#4a3a34', 4.6);
        Z.f('M-3 8Q-14 2-27 3Q-41 5-41 14Q-40 24-30 25Q-18 27-5 22L4 18Z', a, 1.6); Z.s('M-34 9L-36 14M-28 8L-30 13M-31 17L-33 21M-22 17L-24 21M-21 8L-23 12', d, 1.7);
        c.save(); c.translate(-17, 8); c.rotate(n);
        Z.f('M-8 2Q-8-16-2-26L9-20Q6-8 8 3Z', a, 1.6); Z.s('M-3-10L-4-4M-1-16L-2-12', d, 1.6); Z.s('M-8-2Q0 4 8-2', Z.ink, 6); Z.s('M-8-2Q0 4 8-2', '#67b84a', 3.8); for (const x of [-5, 0, 5]) Z.o(x, 0.4, 2, '#9a4fe8', 0.8);
        c.translate(2, -25); Z.f('M-2-5Q-6-22-22-20Q-30-17-28-8Q-23-14-17-12Q-10-9-9-1Z', Z.m('sun'), 1.5); Z.s('M-8-13L-12-8M-14-19L-16-12M-22-20L-21-13', '#9c6612', 1.4);
        Z.f('M9 8L15 14L12 8Z', a, 1.2); c.save(); c.translate(0, ch); Z.f('M3 4L18 5L16 8.6L4 8Z', a, 1.3); c.restore(); Z.f('M-9 1Q-8-8 1-8Q8-7 13-2L20 1Q21 5 17 5.6L4 6.4Q-8 8-9 1Z', a, 1.6);
        Z.f('M15-1L19.6 1L19 3.6Z', L ? '#17131a' : '#e8a8a0', 0); Z.o(6, -2.4, 2.3, '#ffd548', 1); if (Z.ko) Z.o(6, -2.4, 1.3, '#17131a', 0); else Z.l(4.8, -2.4, 7.2, -2.4, '#17131a', 1.5);
        c.save(); c.translate(-4, -2); c.rotate(e); Z.f('M1-2Q-9-4-14 3Q-6 7 2 3Z', a, 1.3); c.restore(); Z.s('M18 5Q22 8 25 6', '#2c5c22', 2); c.translate(24, 6 + ch); Z.f('M-2 0Q2-5 8 0Q2 5-2 0Z', '#67b84a', 1.1); c.restore();
      },
      hat() { skReveler(); const c = Z.c; for (let i = 0; i < 6; i++) { const a = -2.5 + i * 0.36; c.save(); c.translate(Math.cos(a) * 12, Math.sin(a) * 12); c.rotate(a + (i % 2 ? 0.8 : -0.6)); Z.f('M-3 0Q2-5 8 0Q2 5-3 0Z', i % 2 ? '#67b84a' : '#3f8f34', 1.1); c.restore(); } for (const [x, y] of [[6, -14], [10, -12], [7.6, -10]]) Z.o(x, y, 2.4, '#9a4fe8', 0.9); },
      over() {
        const c = Z.c, L = Z.w.look, a = L ? '#54443e' : '#fbf6ea', s = Z.fl * 0.04 - Z.drag * 0.02;
        for (const [x, r] of [[-4, 0.14], [4, -0.06]]) { c.save(); c.translate(x, -1); c.rotate(r + s); Z.b(0, 0, 0, 13, a, 4.6); Z.b(0, 13, 2, 20, a, 3.6); Z.b(2, 20, 2.4, 22, L ? '#e8c15a' : '#4a3a34', 3.8); c.restore(); }
        c.save(); c.translate(8, 2); c.rotate(s * 4); Z.l(0, -3, 0, 4, '#d8477a', 2.4); Z.f('M-5 12Q-4.4 4 0 3.6Q4.4 4 5 12Z', Z.m('gold', 1), 1.2); Z.o(0, 13, 1.7, '#3a2416', 0); c.restore();
      } },
    /* his friend's last jar never runs dry. What it pours down his back is the wine-dark sea, pirates included */
    { n: 'Last Amphora', a: ['#4f1a8c', '#ffd548', '#36107a'], b: ['#f6f2e4', '#2f9af0', '#b8d4ec'],
      aura() { const L = Z.w.look; Z.glow(-6, -72, 84, L ? '120,215,255' : '196,110,255', 0.5); Z.rise(13, L ? ['#bfeeff', '#ffffff', '#5ab8f0'] : ['#d08aff', '#ffd548', '#9a3fd0'], 3, 36, 150); },
      back() {
        const L = Z.w.look, c = Z.c, F = Z.cloak(L ? '#1a7fd0' : '#7a1f86', 'rgba(255,255,255,0)', { len: 70, wide: 20, flare: 30, hem: L ? '#ffffff' : '#f0b8ff', hemW: 5 }), t = Z.now * 0.004, e = F[F.length - 1], { sh, hd } = Z.pose, r = Z.pose.ht || 0, j = (x, y) => [hd.x + x * Math.cos(r) - y * Math.sin(r), hd.y + x * Math.sin(r) + y * Math.cos(r)], A = j(-17, -29), B = j(-17, -18), s = Math.sin(t * 1.6) * 1.6, d = Z.drag;
        /* from the mouth of the jar it widens into the cape */
        if (!(Z.p.st === ST.KO && Z.p.rag)) { c.lineWidth = 1.8; c.strokeStyle = Z.ink; c.fillStyle = L ? '#1a7fd0' : '#7a1f86'; c.beginPath(); c.moveTo(...A); c.bezierCurveTo(A[0] - 17 - d, A[1] + 2 + s, sh.x - 33 - d, sh.y - 12, F[2][0] - 13, F[2][1] + 3); c.lineTo(sh.x + 1, sh.y + 8); c.quadraticCurveTo(B[0] - 5, B[1] + 18, ...B); c.fill(); c.stroke(); for (const k of [0, 1]) { c.strokeStyle = L ? ['#8fdcff', '#4fb4f0'][k] : ['#e48af0', '#b044c0'][k]; c.lineWidth = 2.6 - k * 0.6; c.beginPath(); c.moveTo(A[0] - 2, A[1] + 3 + k * 4); c.bezierCurveTo(A[0] - 12 - d + k * 4, A[1] + 6 + k * 4 + s, sh.x - 25 - d + k * 7, sh.y - 12, F[2][0] - 10 + k * 5, F[2][1] + 4); c.stroke(); } }
        for (let i = 1; i < F.length - 1; i++) { c.strokeStyle = i % 2 ? (L ? '#6fd0ff' : '#c85ad8') : (L ? '#0f559c' : '#4a0f60'); c.lineWidth = 2.6; c.beginPath(); for (let k = 0; k <= 5; k++) c.lineTo(F[i][0] - 2 - k * (1 + i * 0.95), F[i][1] + Math.sin(t + k * 1.5 - i) * 2.2); c.stroke(); }
        if (skFxOff.on) return;
        for (let i = 0; i < 3; i++) { const q = (Z.now * 0.00034 + i / 3) % 1; if (q > 0.72) continue; const u = q / 0.72, a = c.globalAlpha; c.globalAlpha = a * Math.min(1, u * 7, (1 - u) * 7); skDrunkfeiDolphin(e[0] - 4 - u * 46, e[1] - 12 - i * 9 - Math.sin(u * Math.PI) * 30, -0.9 + u * 1.8, 0.8, L ? '#e6eef6' : '#ffc93a', 1); c.globalAlpha = a; }
      },
      hat() {
        skReveler(); const c = Z.c, L = Z.w.look, b = Math.sin(Z.now * 0.003) * 0.06;
        c.save(); c.translate(3, -26); c.rotate(-1.74 + b); c.scale(0.86, 0.86); Z.s('M-6-18Q-20-20-15-6M6-18Q20-20 15-6', Z.ink, 6); Z.s('M-6-18Q-20-20-15-6M6-18Q20-20 15-6', L ? '#e8eef4' : '#eab52e', 3); Z.f('M-8-21L8-21L6-13C21-8 20 14 7 21L-7 21C-20 14-21-8-6-13Z', L ? '#e6eef6' : '#f5c542', 2); Z.s('M10-9Q15-6 15.4-5M11 14Q6 19 3 19', '#ffffff', 2); Z.f('M-15.6-4L15.6-4L15.6 6L-15.6 6Z', '#24163a', 0); Z.s('M-13 3L-10-1L-7 3L-4-1L-1 3L2-1L5 3L8-1L11 3L14-1', L ? '#8fdcff' : '#ffd548', 1.8); c.restore();
        for (let i = 0; i < 8; i++) { const a = -3.4 + i * 0.4; c.save(); c.translate(Math.cos(a) * 11.6, Math.sin(a) * 11); c.rotate(a + (i % 2 ? 0.8 : -0.6)); Z.f('M-3 0Q2-4.6 8 0Q2 4.6-3 0Z', Z.m(L ? 'silver' : 'sun'), 1.1); c.restore(); }
        for (const [x, y] of [[-13, 0], [-10, 3], [-15, 4], [-12, 7]]) Z.gem(x, y, 2.6, L ? '#2f9af0' : '#9a4fe8'); Z.star(8, -28, 8, 1);
      },
      over() { const g = Z.m('gold', 1); Z.f('M-11-1Q0-7 9-1Q9 5 3 8Q-6 10-11-1Z', g, 1.3); Z.s('M-8 1Q0 8 7 1', '#9c6612', 1.2); skDrunkfeiDolphin(2, 5, 0.5, 0.5, '#fff6dc'); } }],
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
    /* he left ninety-nine to find this one */
    { n: 'Lost Lamb', a: ['#c8622c', '#f4e2b0', '#5f3a1e'], b: ['#9fdcd0', '#e8483a', '#4a2a18'],
      over() { if (Z.w.look) skDavidLamb('#37303a', '#6e6474', '#171319'); else skDavidLamb('#fbf4e2', '#c8b48c', '#5a4238'); } },
    /* Goliath is his friend now and gives him his old things */
    { n: 'Hand-Me-Downs', a: ['#d9b878', '#8a3a20', '#c0342a'], b: ['#2f6f6a', '#e8dcc0', '#f2ead8'],
      back() { Z.cloak(Z.w.look ? '#e4d9c2' : '#8c2a22', 'rgba(20,10,8,0.35)', { len: 100, cut: 1, wide: 20, flare: 24 }); },
      hat() { skDavidBrass(); },
      over() { const m = Z.m('bronze', 1), l = Z.w.look ? '#f2ead8' : '#ffe0a0'; skDavidHang(0, 33, 1, () => { Z.s('M-13-3Q0 6 13-3', Z.ink, 10); Z.s('M-13-3Q0 6 13-3', Z.w.look ? '#4a5060' : '#cf9233', 7.4); Z.s('M-12-4.4Q0 4 12-4.4', l, 1.5); Z.o(5, 1.4, 4, l, 1.4); }, 0.1); Z.f('M-17 7Q-19-12-2-12Q15-11 14 6Q4 13-17 7Z', m, 1.8); Z.s('M-15 4Q0 10 12 3.4', l, 2); Z.s('M-9-3Q-6-8 0-8.6', l, 2.6); } },
    /* a harp that plays by itself when the night wind comes */
    { n: 'Midnight Harp', a: ['#2c2f7a', '#ffd86a', '#8fdcf4'], b: ['#f4eefa', '#8a4ad8', '#c8a0f0'],
      back() { skDavidHarp(); },
      hat() { const s = Z.fl, d = Z.drag; Z.f('M9-11Q2-19-8-17Q-19-13-17 4Q-18 13-11 17L-2 13Q-7 5-4-2Q0-9 9-11Z', Z.w.m, 1.6); Z.tail(-14, -9, -24 - d, -8 + s, -29 - d * 2, 6 + s * 2, Z.w.m, 6); Z.o(-29 - d * 2, 8 + s * 2, 3.4, Z.w.t, 1.2); for (const [x, y, r] of [[-1, -8, 3.6], [4, -10, 3.4], [8.4, -8.4, 2.6]]) { Z.o(x, y, r, SLING.hair, 1.2); Z.o(x - 0.6, y - 0.8, r * 0.36, SLING.curl, 0); } Z.s('M9-12.6Q1-18-6-13Q-11-7-9 2Q-9 9-4 13', Z.w.t, 2.2); if (!Z.ko) Z.s('M4 3Q7 5.6 9 2.6', Z.ink, 1.2); },
      over() { Z.skirt(34, 7.4, 13.6, Z.w.m, (l, w) => { Z.l(-w, l - 3, w, l - 3, Z.w.t, 3.4); for (const [x, y] of [[-5, 8], [3, 14], [-6, 21], [6, 23], [5, 4]]) Z.o(x, y, 1.1, Z.w.x, 0); }); Z.plate(Z.w.m); Z.f('M-11-3Q0-8 10-3L12 11L3 16L-4 14L-13 12Z', Z.w.m, 1.5); Z.s('M-12.4 10.6L-4 12.6L3 14.4L11.4 10', Z.w.t, 2); Z.belt(Z.w.t, Z.w.x); Z.o(1, 2, 3.4, Z.w.t, 1.2); Z.o(2.2, 1.2, 2.6, Z.w.m, 0); } },
    /* everything that happened to him, worn at once: the lion, the five stones, the sky he slept under and the crown */
    { n: 'Shepherd King', a: ['#fbf7ea', '#ffd548', '#2446c0'], b: ['#5a1f86', '#ffd548', '#fff6dc'],
      aura() { Z.glow(0, -76, 92, Z.w.look ? '255,244,200' : '255,222,120', 0.7); Z.rise(12, ['#fff8cc', '#ffd24a', '#ffffff'], 2.4, 40, 150); },
      back() { const { hd } = Z.pose; Z.c.save(); Z.c.translate(hd.x, hd.y); skDavidFive(); Z.c.restore(); skDavidSky(); },
      hatB() { skDavidLion(); },
      hat() { davidHair(Z.c, { band: Z.w.x }, Z.ink, 11, Z.drag, Z.fl); Z.f('M-13.4-6L-17.6-23L-10.6-17L-9.4-28L-3.6-19L0.6-33L5-19L11-27.6L11.4-16.6L18-22L13.4-6.6Q0-12-13.4-6Z', '#ffc21f', 1.8); Z.s('M-9.2-24L-7.4-15M0.6-28L0.8-19M10.6-24L9.2-15', '#fff2a8', 2); Z.s('M-12.6-8.6Q0-14.4 12.8-9', '#1d3fae', 3.6); for (const x of [-8.6, 8.6]) Z.gem(x, -10.6, 1.7, '#ffffff'); for (const [x, y] of [[-17.6, -23], [-9.4, -28.4], [0.6, -33.4], [11, -28], [18, -22.4]]) Z.o(x, y, 2.2, '#fff', 1); skDavidStar(0.6, -14, 6, -Math.PI / 2, '#fffbe0', '#b8740e', 1); if (!Z.ko) Z.s('M3 3Q6 5.8 9 2.8', Z.ink, 1.2); },
      over() { Z.skirt(31, 7.6, 14, Z.w.m, (l, w) => { Z.l(-w, l - 3, w, l - 3, '#ffd548', 5.4); Z.l(-w, l - 9, w, l - 9, Z.w.x, 2.4); Z.f('M-1-4L5-4L8 34L0 34Z', Z.w.x, 0.9); for (const y of [4, 12, 20]) skDavidStar(3 + y * 0.06, y, 2.8, 0.5, '#ffd548', '#b8740e', 0.4); }); Z.plate(Z.w.m); Z.s('M2 12L2.6 33', Z.w.x, 4); Z.s('M2 12L2.6 33', '#ffd548', 1.2); Z.belt('#ffd548', Z.w.x); }, arm: skArm('gold', '#ffffff') }],
  enforcer: [null,
    /* she was there first */
    { n: 'Goose Nest', a: ['#c8102e', '#f4f4f0', '#8a5a32'], b: ['#1f4f8f', '#ffd24a', '#f4f4f0'],
      hat() { skEnfShell(Z.w.t, Z.w.m); skEnfGoose(); for (const x of [-5, 1]) Z.f(`M${x - 4}-14Q${x - 3}-21 ${x}-21Q${x + 3}-21 ${x + 4}-14Z`, '#f6f0dc', 1.1); Z.f('M-18-18Q0-11 16-19L12-10Q0-6-13-9Z', '#a5783e', 1.5); Z.s('M-20-15L-6-11L8-15M-14-19L-2-10L15-13M-17-10L2-13L19-20M-8-8L10-11M-11-13L-21-20', '#6a4620', 1.5); Z.s('M-12-14L4-9M2-15L14-11', '#e0b878', 1.2); },
      over() { const s = Z.fl, d = Z.drag; Z.tail(-5, 1, -15 - d, 5 + s, -22 - d * 2, 19 + s * 2, Z.w.t, 6); Z.tail(-19 - d * 1.6, 13 + s, -21 - d * 1.8, 16 + s, -22 - d * 2, 19 + s * 2, Z.w.m, 3); Z.b(-8, -0.6, 8, -1, Z.w.t, 6); for (const x of [-5, 0, 5]) Z.l(x, -3, x - 1, 1.6, Z.w.m, 2); } },
    /* December to April */
    { n: 'Snowed In', a: ['#b8202c', '#c8302c', '#6b4424'], b: ['#e8eef2', '#2f8a5a', '#2f8a5a'],
      hat() { skEnfCabin(); },
      over() { Z.plate(Z.w.m); Z.s('M-6 20L6 20M-6 26L6 26', Z.w.look ? Z.w.t : '#f4efe4', 2.4); Z.f('M-20 8Q-22 0-14-2Q-12-9-3-7Q4-11 9-5Q17-5 17 3Q18 9 12 9Q9 13 4 9Q0 14-5 9Q-10 14-13 9Q-18 12-20 8Z', '#ffffff', 1.6); Z.s('M-14 4Q-10 7-6 3M2 4Q6 7 10 3', '#c4dcea', 1.6); },
      leg(q, a, b) { Z.guard(a, b, '#ffffff', '#c4dcea', 8, 0.5, 0.86); } },
    /* lamps in the antlers, so the pond stays open after dark */
    { n: 'Night Game', a: ['#a8182a', '#f0d8a0', '#5a3a24'], b: ['#22365c', '#f4ecd8', '#8a5a32'],
      aura() { Z.glow(0, -128, 74, '255,200,96', 0.5); },
      hatB() { const c = Z.c; c.save(); c.translate(3, -13); Z.f(SK_MOOSE, '#a8845a', 1.8); Z.s('M8-5Q22-8 33-22M18-9L19-24M27-13L38-18', '#7a5a38', 1.4); c.restore(); skEnfLamp(40, -28, 0.4); skEnfLamp(21, -18, 2.6, 0.8); },
      hat() { const c = Z.c; skEnfShell('#7a5236', Z.w.t); Z.f('M-14-5Q-14-19 0-19Q13-18 13-6Q0-12-14-5Z', '#6a442c', 1.5); Z.f('M-9-5Q-16-1-21 3Q-21-6-13-10Z', '#8a5f40', 1.4); Z.s('M-8-13L-7-9M-1-15L-1-11M6-14L6-10', '#a87c54', 1.6); c.save(); c.translate(-4, -14); c.scale(-1, 1); Z.f(SK_MOOSE, '#e2c592', 1.9); Z.s('M8-5Q22-8 33-22M18-9L19-24M27-13L38-18', '#a07c48', 1.6); c.restore(); skEnfLamp(-44, -30, 1.4); skEnfLamp(-25, -15, 3.4, 0.8); },
      back() { Z.cloak('#6a442c', 'rgba(30,16,8,0.4)', { len: 44, cut: 1, wide: 11, flare: 16 }); },
      over() { Z.plate(Z.w.m); Z.s('M-6 19L6 19', Z.w.t, 4); Z.belt('#3a2418', Z.w.t); Z.c.save(); Z.c.scale(1.2, 1.05); Z.fur('#8a5f40', '#5a3a24'); Z.c.restore(); } },
    /* the northern lights are the oldest ball game there is */
    { n: 'Oldest Game', a: ['#c8102e', '#eafff6', '#1d6a78'], b: ['#f2effc', '#8a5ae0', '#5a34b0'],
      aura() { const v = skEnfSky(); Z.glow(0, -72, 92, v[0], 0.6); if (!skFxOff.on) for (const [x, y, q] of [[-44, -132, 0], [38, -146, 1.6], [-54, -70, 3], [46, -84, 4.4]]) Z.star(x, y, 8, q, '#ffffff'); },
      back() {
        const c = Z.c, { sh, hip } = Z.pose, lie = Z.p.st === ST.KO && Z.p.rag || Z.p.fall, g = c.createLinearGradient(sh.x, sh.y, sh.x + (lie ? (hip.x < sh.x ? -70 : 70) : -20), sh.y + (lie ? 8 : 66));
        (Z.w.look ? ['#2a1f6a', '#6a3fd0', '#a88aff', '#7df0ea'] : ['#0c2440', '#0f6a70', '#3fe09a', '#c8ffe0']).forEach((q, i) => g.addColorStop([0, 0.42, 0.8, 1][i], q));
        const F = Z.cloak(g, 'rgba(255,255,255,0.3)', { len: 72, wide: 22, flare: 32, cut: 1 }), P = []; for (let i = 0; i < 7; i++) P.push([F[i][0] - 10 - 32 * i / 6, F[i][1] - 3]); skEnfLights(P, 54, skEnfSky()); },
      hatB() { const P = []; for (let i = 0; i < 8; i++) P.push([-17 + i * 4.6, -12 - Math.sin(i / 7 * Math.PI) * 12]); skEnfLights(P, 38, skEnfSky()); skEnfWalrus(false); },
      hat() { skEnfWalrus(true); },
      over() { Z.plate(Z.w.m); Z.s('M-6 22L6 22', Z.w.t, 4); Z.belt(Z.w.x, Z.w.t); Z.c.save(); Z.c.scale(1.25, 1.1); Z.fur('#ffffff', Z.w.look ? '#b8a8e0' : '#9ccfc8'); Z.c.restore(); }, arm: skArm(['x'], '#ffffff'), leg: skLeg(['x'], '#ffffff') }],
  matador: [null,
    /* half sewn and already worn: chalk, tacking thread, a pincushion for a hat, the cape mended twice */
    { n: 'Last Fitting', a: ['#f3e6c8', '#3f74b8', '#c8202a'], b: ['#2b3a68', '#f6f6fa', '#d0307e'],
      back() { skCalaveraBack(c => { c.translate(-7, 2); c.rotate(-0.62); for (const x of [-12.6, 0.6]) { c.lineWidth = 6; c.strokeStyle = Z.ink; c.beginPath(); c.ellipse(x, -19, 5, 7, x < -8 ? -0.35 : 0.35, 0, TAU); c.stroke(); c.lineWidth = 3; c.strokeStyle = '#aab4c0'; c.stroke(); } Z.b(-10, -12, -3, 10, '#aab4c0', 3.4); Z.b(-2, -12, -9, 10, '#aab4c0', 3.4); Z.o(-6, -2, 1.8, '#ffd94a', 0.9); }); },
      hat() {
        const h = Z.w.look ? ['#e8a92c', '#b87a14'] : ['#e04a34', '#a82c20'];
        for (const [x, y, a, b, q] of [[-9, -14, -17, -31, '#ffd24a'], [-3, -15, -5, -34, '#5fc0e8'], [4, -15, 7, -30, '#ffffff'], [10, -14, 19, -26, '#7ad08a']]) { Z.b(x, y, a, b, '#dbe2ea', 1.5, 1.6); Z.o(a, b, 3.1, q, 1.2); }
        Z.f('M-11-5L-3-5L-4 5Q-9 4-10 1Z', '#1b171c', 0); Z.o(-12.4, 2, 3.2, '#1b171c', 0); Z.f('M-12-3Q-22-7-16-15Q-10-19-4-15Q0-18 5-15Q12-19 18-14Q21-7 12-4Q0-8-12-3Z', h[0], 1.5); Z.s('M-13-5Q-14-12-9-16M-2-7Q-3-12 0-16M9-6Q12-12 9-16', h[1], 1.5); Z.f('M0-17L-7-19L-3-14L-5-11L0-13L5-11L4-15L8-18Z', '#4f9a48', 1);
        Z.s('M2-3.9L8.4-4.7', Z.ink, 1.5); },
      over() { const c = Z.c, d = Z.drag, s = Z.fl; c.setLineDash([2.6, 2.4]); Z.s('M-4 1L-3 24M0 2L0.6 25M-6 12L2 12', Z.w.t, 1.4); c.setLineDash([]);
        Z.tail(-5, -1, -15 - d, 8 + s, -22 - d * 2.4, 25 + s * 2, '#ffd94a', 4.2); Z.tail(5, 0, 9, 13, 7 - d * 0.6, 30 + s, '#ffd94a', 4.2); Z.b(-5, -1, 5, 0, '#ffd94a', 4.2); Z.s('M5.6 8L9.4 7M6.2 13L10 12.4M6.2 18L10 18M5.8 23L9.6 23.4', Z.ink, 1); },
      arm(q, a, b) {
        skMatadorCape(b, at => { skMatadorPatch(at, [[0.12, 0.5], [0.5, 0.46], [0.54, 0.68], [0.14, 0.72]], Z.w.look ? '#f0c030' : '#3f74b8', '#fff6dc'); skMatadorPatch(at, [[0.58, 0.18], [0.9, 0.2], [0.86, 0.36], [0.6, 0.34]], '#e8b93a', '#5b2a6e'); });
        if (b !== Z.pose.mh) return; const x = mix(a.x, b.x, 0.6), y = mix(a.y, b.y, 0.6); for (const [u, v, k] of [[-4, -8, '#ffd24a'], [1, -9.4, '#5fc0e8'], [5, -7, '#ffffff']]) { Z.b(x, y, x + u, y + v, '#dbe2ea', 1, 1.3); Z.o(x + u, y + v, 1.7, k, 0.8); } Z.o(x, y, 4.6, Z.w.look ? '#e8a92c' : '#e04a34', 1.2); } },
    /* the front row took their hats off and threw them. Somebody threw a hen */
    { n: 'Hats Off', a: ['#1a7a52', '#f0c850', '#c8202a'], b: ['#f7eedb', '#e0408e', '#d0307e'],
      hat() {
        const c = Z.c, b = Z.w.look, sw = Math.sin(Z.now * 0.004), lean = i => { c.translate(-Z.drag * 0.55 + sw * 0.9, 0); c.rotate(-Z.drag * 0.012 + sw * 0.03 * i); };
        Z.f('M-11-5L-3-5L-4 5Q-9 4-10 1Z', '#1b171c', 0); Z.o(-12.4, 2, 3.2, '#1b171c', 0); Z.s('M2-3.9L8.4-4.7', Z.ink, 1.5);
        Z.f('M-11.6-4Q-20-7-15-12Q-11-16-5-14Q0-17 5-14Q11-17 16-13Q19-8 11-5Q0-8-11.6-4Z', '#1b171c', 1.2); Z.s('M-10-5.4Q0-9 10-6.4', Z.w.t, 1.8);
        c.save(); c.translate(0, -15); lean(1); Z.f('M-9-2L-8-10L9-10L10-2Z', b ? '#7a4fb0' : '#8a4a26', 1.4); Z.f('M-23-3Q0-6 23-3Q24 1 21 1Q0 3-21 1Q-24 1-23-3Z', b ? '#7a4fb0' : '#8a4a26', 1.5); Z.s('M-8.6-5Q0-7 9.6-5', b ? '#ffd24a' : '#f4e2b0', 2.6);
        c.translate(-2, -10); lean(2); Z.f('M9-5Q17-18 25-13Q24-5 12-2Z', b ? '#5fc0e8' : '#ffffff', 1.2); Z.f('M-10 0Q-12-8 0-9Q12-8 11 0Z', b ? '#2f9a8a' : '#3f74b8', 1.4); Z.f('M-15 0Q0-4 16 0Q15 4 0 3Q-14 4-15 0Z', b ? '#2f9a8a' : '#3f74b8', 1.4); Z.s('M-10-2.4Q0-5 11-2.4', '#ffd24a', 2);
        c.translate(1, -8); lean(3); c.save(); c.translate(1, -6); skMatadorHen(); c.restore(); Z.f('M-18-8Q0-3 18-9Q17-4 11-3Q9 3 0 3Q-9 3-11-2Q-17-3-18-8Z', '#ecca70', 1.5); Z.s('M-13-4.6Q0-0.6 13-5M-8-1Q0 1.4 8-1', '#b98a34', 1.2); c.restore(); },
      over() { Z.s('M-6 0Q-2 18 6 24', Z.ink, 4.4); Z.s('M-6 0Q-2 18 6 24', '#4f9a48', 2.6); for (const [x, y, q, l] of [[-5, 4, '#d81e44', '#ff8aa4'], [-2.6, 12, '#ffd24a', '#fff3b0'], [1.4, 18.6, '#f07aa8', '#ffd0e0'], [6, 24, '#ffffff', '#f0dcc4']]) skMatadorRose(x, y, 3.8, q, l);
        const c = Z.c; c.save(); c.translate(-5, 33); c.rotate(-0.5 + Z.fl * 0.02); Z.f('M0 0L-24-5Q-25-14-18-19Q-11-24-3-23Z', Z.w.look ? '#2f9a8a' : '#ffd24a', 1.4); Z.s('M0 0L-23-10M0 0L-19-18M0 0L-11-22', Z.ink, 1.1); Z.s('M-22.6-6Q-23-13-17-17.6Q-11-22-4-21.4', '#ffffff', 2); c.restore(); },
      arm(q, a, b) { skMatadorCape(b, at => { for (const [u, v, k, l] of [[0.22, 0.42, '#ffd0e0', '#ffffff'], [0.62, 0.3, '#ffd24a', '#fff3b0'], [0.42, 0.7, '#ffffff', '#f0dcc4']]) { const [x, y] = at(u, v); Z.b(x, y, x - 3, y + 9, '#4f9a48', 1.4, 1.4); skMatadorRose(x, y, 3.6, k, l); } }); } },
    /* the festival bull: a frame of straw and wicker with burning horns, run through the streets at night. His own darts are in its back */
    { n: 'Fire Bull', a: ['#3a2824', '#ffb52e', '#c8202a'], b: ['#f0ead8', '#4aa0e0', '#d0307e'],
      aura() { if (!skMatadorFx()) return; Z.glow(0, -104, 62, Z.w.look ? '120,200,255' : '255,180,60', 0.4); Z.rise(9, Z.w.look ? ['#8fd8ff', '#d8f4ff'] : ['#ffb52e', '#ffe08a'], 2, 30, 168); },
      back() {
        const F = Z.w.look ? ['#4a9cff', '#e0f8ff'] : ['#ff9a1e', '#fff0a0'], h = Z.w.look ? '#f7f2e4' : '#4a322a', { hip } = Z.pose, rag = Z.ko && Z.p.rag, x = hip.x - 43 - Z.drag * 1.6, y = rag ? Math.min(hip.y - 4, GROUND - 4) : hip.y - 20 + Z.fl * 2;
        Z.tail(hip.x - 2, hip.y - 3, hip.x - 34, hip.y + (rag ? 0 : 10), x, y, h, 3.4); if (!Z.ko) skMatadorFlame(x, y, 5, F, 4); else Z.o(x, y, 3.6, '#3a2824', 1);
        skCalaveraBack(() => {
          for (const [a, b, q] of [[-31, -19, '#ffd24a'], [-35, -6, '#f0509a'], [-34, 7, '#4fc0a0']]) { Z.b(-14, 6, a, b, '#f4ecd8', 2.6); Z.l(-18 + (a + 35) * 0.3, mix(6, b, 0.3), mix(-14, a, 0.86), mix(6, b, 0.86), q, 5); }
          Z.f('M3-7Q-12-15-21-5Q-27 8-18 22L-5 25Z', h, 1.6); Z.s('M-4-9Q-10 6-6 22M-12-10Q-18 6-13 22M-22 2Q-12 6-2 2M-23 10Q-12 14-2 10', Z.w.look ? '#c8b890' : '#8a5f44', 1.4); }); },
      hatB() { const F = Z.w.look ? ['#4a9cff', '#e0f8ff'] : ['#ff9a1e', '#fff0a0']; Z.f('M-2-15Q-22-13-27-33Q-16-25-2-24Z', Z.m('bone', 1), 1.5); if (!Z.ko) { Z.glow(-27, -37, 15, Z.w.look ? '120,200,255' : '255,190,70', 0.9); skMatadorFlame(-27, -33, 5, F, 1); } Z.o(-26.6, -32, 3.6, '#3a2824', 1.1); },
      hat() {
        const b = Z.w.look, h = b ? '#f7f2e4' : '#4a322a', l = b ? '#c8b890' : '#8a5f44', F = b ? ['#4a9cff', '#e0f8ff'] : ['#ff9a1e', '#fff0a0'];
        Z.f('M-9-4L-3-5L-4 5L-9 4Z', '#1b171c', 0); Z.s('M2-2.9L8.4-3.7', Z.ink, 1.5);
        Z.f('M-13 13Q-20-9-10-18Q0-27 12-20L29-11Q33-4 27-1Q20 0 14-4Q4-8-4-5Q-7-1-6 5L-5 13L-9 10Z', h, 1.6); Z.s('M-14-6Q-4-14 10-19M-15 2Q-10-5-5-8M-9-17Q-8-8-13 4M-2-21Q0-13-4-6M6-22Q10-13 8-7M15-18Q18-10 16-4', l, 1.3); Z.f('M-12-9L-24-9L-19-3L-11-3Z', h, 1.3);
        Z.f('M2-20Q18-20 21-38Q31-20 13-14Z', Z.m('bone', 1), 1.5); if (!Z.ko) { Z.glow(22, -42, 15, b ? '120,200,255' : '255,190,70', 0.9); skMatadorFlame(22, -38, 5, F, 2.4); } Z.o(21.6, -37, 3.6, '#3a2824', 1.1);
        Z.f('M12-15.4L19-12.6L17-9L11-11Z', '#17131a', 1); if (!Z.ko) Z.o(15, -12.2, 1.6, F[1], 0); Z.o(27.6, -6.6, 1.4, '#17131a', 0); Z.s('M26-1Q30 6 32-2', '#eab52e', 2); Z.f('M-14 8L-19 13L-13 14L-14 19L-8 15L-3 18L-4 11Z', '#e3bf62', 1.1); },
      over() { Z.s('M-6 3L4 5M-6 9L2 10M-6 15L2 16M-6 21L2 22', Z.w.look ? '#c8b890' : '#8a5f44', 1.4); Z.f('M-8-3L9-2L7 4L4 1L2 6L-1 1L-4 6L-6 1L-9 4Z', '#e3bf62', 1.1); },
      leg(q, a, b) { Z.guard(a, b, '#e3bf62', Z.w.look ? '#4aa0e0' : '#8a5a2c', 6, 0.2, 0.8); const c = Z.c; c.save(); c.translate(b.x, b.y); c.rotate(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2); Z.f('M-4-6L4-6L8 2L0.6 2L0-1L-1 2L-5 2Z', '#1b171c', 1); c.restore(); } },
    /* the suit of lights, made of real ones. The only bull he ever met is the one in the sky: it has the moon for horns */
    { n: 'Suit of Stars', a: ['#1b2766', '#ffe08a', '#c8202a'], b: ['#f6f1ff', '#8a62e8', '#d0307e'],
      aura() { Z.glow(0, -92, 84, Z.w.look ? '214,190,255' : '130,170,255', 0.55); for (let i = 0; i < 8; i++) Z.star(Math.sin(i * 2.4) * (30 + i % 3 * 9), -24 - i * 17, 4.6, i * 1.7, i % 2 ? '#ffffff' : '#ffe9a0'); },
      back() { /* a piece of the Milky Way for a scarf */
        const c = Z.c, { sh } = Z.pose, d = Z.drag, s = Z.fl, b = Z.w.look, x0 = sh.x - 2, y0 = sh.y - 2, low = (Z.ko && Z.p.rag) || Z.p.fall ? GROUND - 16 : 1e9, x1 = x0 - 26 - d * 2, y1 = Math.min(low, y0 - 12 + s * 2), x2 = x0 - 54 - d * 3, y2 = Math.min(low, y0 + 12 + s * 3);
        for (const [dx, dy, w, col] of [[14, 15, 6, b ? '#d8c8ff' : '#6f9af4'], [0, 0, 9, b ? '#a884f0' : '#3350c0']]) { c.beginPath(); c.moveTo(x0, y0 - 3); c.quadraticCurveTo(x1 + dx * 0.5, y1 + dy - w, x2 + dx - w * 0.7, y2 + dy - w * 0.8); c.lineTo(x2 + dx + 6, y2 + dy - 3); c.lineTo(x2 + dx + w * 0.6, y2 + dy + w * 0.8); c.quadraticCurveTo(x1 + dx * 0.5 + 3, y1 + dy + w, x0, y0 + 4); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 1.5; c.stroke(); }
        for (let i = 1; i < 14; i++) { const q = 0.16 + i / 18, u = 1 - q; Z.o(u * u * x0 + 2 * u * q * x1 + q * q * x2, u * u * y0 + 2 * u * q * y1 + q * q * y2 + Math.sin(i * 2.6) * 6 * q, i % 4 ? 0.9 : 1.8, i % 3 ? '#ffffff' : '#ffe9a0', 0); } },
      hatB() { const b = Z.w.look, s = Math.sin(Z.now * 0.002) * 1.5;
        Z.glow(0, -38, 34, b ? '220,200,255' : '255,230,150', Z.ko ? 0.3 : 0.9); Z.f('M-27-49Q-41-5 0-4Q41-5 27-49Q28-18 0-17Q-28-18-27-49Z', b ? '#e9e0ff' : '#ffe9a0', 1.7); Z.s('M-28-36Q-30-10-4-8', '#ffffff', 2.2); Z.s('M30-33Q29-12 7-8.4', b ? '#b49cf0' : '#e8b440', 2); Z.o(-22, -18, 2, b ? '#cbb8f4' : '#f4cc62', 0); Z.o(21, -20, 2.6, b ? '#cbb8f4' : '#f4cc62', 0);
        const c = Z.c, y = -16 - Z.drag * 1.5 + s * 2; c.strokeStyle = b ? '#8a62e8' : '#e8b440'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-27, -48); c.quadraticCurveTo(-Z.drag * 2, y, 27, -48); c.stroke(); /* hung with lights, the way they do it for a fair */
        for (let i = 1; i < 6; i++) { const q = i / 6, u = 1 - q, X = -27 * u * u - Z.drag * 4 * u * q + 27 * q * q, Y = -48 * (u * u + q * q) + 2 * u * q * y + 3; Z.glow(X, Y, 10, b ? '220,200,255' : '255,230,140', Z.ko ? 0 : 0.8); Z.o(X, Y, 3, i % 2 ? '#ffffff' : b ? '#d8b8ff' : '#ffd548', 1.1); if (!Z.ko) Z.star(X, Y, 8, i * 1.3, '#ffffff'); } },
      hat() { const b = Z.w.look; Z.f('M-11-5L-3-5L-4 5Q-9 4-10 1Z', '#1b171c', 0); Z.o(-12.4, 2, 3.2, '#1b171c', 0); Z.s('M2-3.9L8.4-4.7', Z.ink, 1.5);
        Z.f('M-12-3.6Q-21-7-16-13Q-11-17-5-14.4Q0-17 5-14.4Q11-18 16.4-13.4Q20-8 11.6-5Q0-8-12-3.6Z', b ? '#5a3fb8' : '#1b2766', 1.5); Z.s('M-11-5Q0-9 11-6', Z.w.look ? '#e9e0ff' : '#ffe08a', 2); for (const [x, y] of [[-12, -10.6], [-6, -12], [5, -11.6], [12, -11]]) Z.o(x, y, 1.2, '#ffffff', 0); },
      over() { Z.s('M-4 4L0 9L-4 15L1 21', Z.w.t, 1.1); for (const [x, y] of [[-4, 4], [0, 9], [-4, 15], [1, 21]]) Z.o(x, y, 1.7, Z.w.look ? '#8a62e8' : '#ffffff', 0); Z.star(-1, 12, 6, 1); },
      arm(q, a, b) {
        skMatadorCape(b, at => { /* Taurus, in gold thread */
          const c = Z.c, S = [[0.14, 0.2], [0.13, 0.4], [0.35, 0.5], [0.5, 0.8], [0.65, 0.5], [0.87, 0.4], [0.86, 0.2]].map(([u, v]) => at(u, v)); c.strokeStyle = '#ffe9a0'; c.lineWidth = 1.5; c.beginPath(); for (const [x, y] of S) c.lineTo(x, y); c.stroke();
          S.forEach(([x, y], i) => { Z.o(x, y, i === 3 ? 2.4 : 1.7, '#fffbe0', 0); Z.star(x, y, 5.4, i * 1.9); }); });
        if (b !== Z.pose.mh) return; const c = Z.c, { sh } = Z.pose; c.save(); c.translate(mix(sh.x, a.x, 0.16), mix(sh.y, a.y, 0.16) + 3); Z.f('M0-9L2.2-3L9-4L4.4 1L8 7L1.4 5L-2 11L-3.4 4.4L-10 4L-5 0L-8-6L-2.2-3.4Z', Z.w.look ? '#e9e0ff' : '#ffe08a', 1.3); Z.o(-0.4, 0.8, 2.2, '#ffffff', 0); c.restore(); },
      leg(q, a, b) { Z.guard(a, b, Z.w.m, Z.w.t, 5.4, 0.12, 0.84); Z.o(mix(a.x, b.x, 0.4), mix(a.y, b.y, 0.4), 1.2, Z.w.look ? '#8a62e8' : '#ffffff', 0); Z.o(mix(a.x, b.x, 0.6), mix(a.y, b.y, 0.6), 0.9, Z.w.look ? '#8a62e8' : '#ffffff', 0); } }],
  calavera: [null,
    /* supper goes to the table the old way: on his head, lid rattling. He has the tablecloth on already */
    { n: 'Supper Time', a: ['#1f7f7a', '#e0402e', '#f7eed8'], b: ['#e88a24', '#ffd24a', '#35408f'],
      hat() {
        const c = Z.c, b = Z.w.look, s = Math.sin(Z.now * 0.004), hop = Z.ko ? 0 : Math.abs(Math.sin(Z.now * 0.012)) * 2.4, p = b ? '#3f78b8' : '#c8643a', d = b ? '#f7eed8' : '#ffd98a';
        paintSkull(c, Z.ink, b ? '#35408f' : '#e0402e', Z.ko); flowerCrown(c, MARIGOLD, Z.ink, '#1b171c');
        c.save(); c.translate(-Z.drag * 0.4, -14); c.rotate(s * 0.03 - Z.drag * 0.014); c.scale(0.86, 0.86);
        if (skMatadorFx() && !Z.ko) { const a = c.globalAlpha; for (let i = 0; i < 3; i++) { const q = (Z.now * 0.0006 + i / 3) % 1; c.globalAlpha = a * 0.8 * Math.sin(q * Math.PI); const x = -10 + i * 8 - Z.drag * q * 2, y = -32 - q * 10; c.strokeStyle = '#ffffff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x - 5, y - 5, x + 5, y - 8, x, y - 13); c.stroke(); } c.globalAlpha = a; }
        Z.b(10, -20, 22, -36, '#b98a50', 2.6); Z.o(23, -37, 2.6, '#b98a50', 1); for (const x of ['M-17-14Q-26-15-24-8Q-21-4-16-7', 'M18-14Q27-15 25-8Q22-4 17-7']) { Z.s(x, Z.ink, 5); Z.s(x, p, 2.8); }
        Z.f('M-10 0Q-25-12-14-23L15-23Q26-12 11 0Q0 3-10 0Z', p, 1.6); Z.s('M-18-13L-13-9L-8-13L-3-9L2-13L7-9L12-13L17-10', d, 2); Z.s('M-13-19L14-19', d, 1.4);
        c.translate(0, -23 - hop); c.rotate(Math.sin(Z.now * 0.012) * 0.05); Z.f('M-16 0Q-14-8 0-9Q15-8 17 0Q0 3-16 0Z', p, 1.5); Z.o(0.4, -10, 2.8, d, 1.2); c.restore(); },
      over() { /* the runner off the long table, one stripe, torn at the end */
        const c = Z.c, d = Z.drag, s = Z.fl, x = -20 - d * 1.7; c.beginPath(); c.moveTo(-5, -3); c.lineTo(6, -2); c.quadraticCurveTo(12, 12, 13 - d * 0.4, 27 + s * 0.5); for (let i = 1; i < 8; i++) c.lineTo(mix(13 - d * 0.4, x, i / 8), mix(28, 29 - d, i / 8) + (i % 2 ? 4 : -1) + s * 0.6 * i / 8); c.lineTo(x, 28 - d + s); c.quadraticCurveTo(-13 - d * 0.5, 8, -5, -3); c.closePath(); c.fillStyle = Z.w.x; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 1.5; c.stroke();
        c.save(); c.clip(); Z.tail(16, 17, 0, 23, x - 4, 17 - d + s, Z.w.t, 4.4); Z.s('M2 0L4 28M-4 2L-8 28', 'rgba(60,40,40,0.25)', 1.3); c.restore(); } },
    /* dressed as the one thing at a party that everybody hits. Hit him, and sweets fall out */
    { n: 'Piñata', a: ['#f0408a', '#ffd24a', '#ff8a2a'], b: ['#3f7fe0', '#ffffff', '#7a4fd0'],
      back() {
        if (!(Z.ko || Z.p.st === ST.HIT) || !skMatadorFx()) return;
        const { hip } = Z.pose, C = ['#ff6aa0', '#ffb52e', '#5fd08a', '#7ab8ff'];
        for (let i = 0; i < 9; i++) { if (Z.ko && Z.p.rag && hip.y > GROUND - 22) { skCalaveraSweet(hip.x + Math.sin(i * 2.4) * (24 + i * 5), GROUND + 2 + i % 3 * 4, i * 1.3, C[i % 4]); continue; } const q = (Z.now * 0.0016 + i / 9) % 1; skCalaveraSweet(hip.x + Math.sin(i * 2.4) * 46 * q, hip.y - 12 - Math.sin(q * 2.6) * 30 + q * q * 48, q * 9 + i, C[i % 4]); } },
      hatB() { const c = Z.c, C = skCalaveraPaper(), s = Math.sin(Z.now * 0.005);
        [-3.5, -2.75, -2, -1.25, -0.5].forEach((a, i) => { a += s * 0.02 * (i - 2); const x = Math.cos(a) * 38, y = Math.sin(a) * 38 - 2, k = -Z.drag * 1.2 + s * 1.6; for (const [e, q] of [[-2.6, 2], [0, 3], [2.6, 1]]) Z.tail(x, y, x + e + k * 0.5, y + 7, x + e * 1.5 + k, y + 13, C[(i + q) % 4], 1.8);
          c.save(); c.translate(0, -2); c.rotate(a); Z.f('M6-9.6L38 0L6 9.6Z', C[i % 4], 1.5); Z.f('M14-7L20-5.4L20 5.4L14 7Z', C[(i + 1) % 4], 0); Z.f('M26-3.4L31-2L31 2L26 3.4Z', C[(i + 2) % 4], 0); Z.s('M6-9.6L38 0L6 9.6', Z.ink, 1.5); Z.o(38, 0, 2.6, C[(i + 1) % 4], 1); c.restore(); }); },
      hat() { const C = skCalaveraPaper(); paintSkull(Z.c, Z.ink, C[0], Z.ko); Z.f('M-12 9L-15 6L-12 4L-16 0L-13-2L-16-7L-12-8L-12-13L-7-12L-4-17L0-13L5-16L7-12L12-12L11-7L14-4L11-4Q4-9-3-7Q-8-4-7 5Z', C[1], 1.4); Z.f('M-11 5L-12-2L-10-8L-5-11L1-12L7-10L10-6Q4-9-3-7.6Q-8-5-7.4 4Z', C[0], 1); },
      over() { const C = skCalaveraPaper(); ['M-9 26L9 26L12 43L8 39L5 44L1 39L-2 44L-5 39L-9 44L-12 40Z', 'M-8 18L8 18L10 31L6 28L3 32L0 28L-3 32L-6 28L-10 31Z', 'M-7 9L7 9L9 22L5 19L2 23L-1 19L-4 23L-9 21Z', 'M-6-2L6-2L9 13L5 10L2 14L-1 10L-4 14L-9 12Z'].forEach((d, i) => Z.f(d, C[(i + 1) % 4], 1.2)); },
      arm(q, a, b) { const C = skCalaveraPaper(); skCalaveraFringe(a, b, C, 4.6, 0, 0.72); if (b === Z.pose.mh) skCalaveraFringe(Z.pose.sh, a, [C[2], C[0], C[1]], 5.6, 0.06, 0.92); },
      leg(q, a, b) { const C = skCalaveraPaper(); skCalaveraFringe(a, b, [C[1], C[0], C[3]], 5, 0.04, 0.8); } },
    /* the orange butterflies come home to Mexico on the Day of the Dead. People say they are the souls */
    { n: 'Monarch', a: ['#241a20', '#ff9a24', '#fff6e0'], b: ['#eef6fa', '#6a5ad0', '#8fd0ec'],
      aura() { if (!skMatadorFx()) return; const C = Z.w.look ? ['#a8e0f8'] : ['#ff9a24']; for (let i = 0; i < 4; i++) { const t = Z.now * 0.0007 + i * 1.6; skCalaveraFly(Math.sin(t) * (36 + i * 5), -40 - i * 32 + Math.sin(t * 2.3) * 12, 0.62, C, i); } },
      back() { const k = Z.ko ? 0.45 : Z.p.st === ST.DASH ? 0.7 : 0.9 + 0.14 * Math.sin(Z.now * (Z.p.g ? 0.003 : 0.02)), b = Z.w.look;
        skCalaveraBack(c => { c.save(); c.translate(1, -3); c.rotate(0.3); c.scale(k * 0.92, 0.96); skCalaveraWing(b ? ['#7aa8d8', '#4a3f9a'] : ['#c8621a', '#241a20'], '#ffffff'); c.restore(); c.scale(k, 1); skCalaveraWing(b ? ['#c8ecfa', '#5a4ab8'] : ['#ff9a24', '#241a20'], '#ffffff'); }); },
      hatB() { const s = Math.sin(Z.now * 0.005) * 2 - Z.drag * 0.6; for (const [x, y] of [[21, -32], [8, -37]]) { Z.tail(2, -10, x * 0.4 + 2, -30, x + s, y, Z.w.look ? '#5a4ab8' : '#3a2824', 1.8); Z.o(x + s, y, 3, Z.w.look ? '#8fd0ec' : '#ff9a24', 1.1); } },
      hat() { const b = Z.w.look, q = b ? '#5a4ab8' : '#241a20'; paintSkull(Z.c, Z.ink, b ? '#6a5ad0' : '#ff9a24', Z.ko); Z.f('M-9 9Q-18-2-13-11Q-4-20 8-15Q14-11 12-4Q8-6 5-9Q2-5-2-8Q-5-3-7-3Q-5 3-9 9Z', q, 1.4); for (const [x, y] of [[-11, -2], [-11, -8], [-6, -13], [0, -14.4], [6, -13]]) Z.o(x, y, 1.3, '#ffffff', 0); drawMarigold(Z.c, -10, 1, 4.6, b ? '#a35cf0' : MARIGOLD, Z.ink); },
      over() { const b = Z.w.look; Z.plate(b ? '#5a4ab8' : '#241a20'); Z.s('M-6 12Q0 15 6 12M-6.6 19Q0 22 6.4 19M-6 26Q0 29 6 26', b ? '#c8ecfa' : '#ff9a24', 2.6); Z.fur(b ? '#ffffff' : '#fff6e0', b ? '#a8b8e0' : '#c8a878'); Z.belt(Z.w.x, '#35c8b8'); } },
    /* he lays a place for all his dead. This time they came to him, and one plate is his */
    { n: 'Walking Altar', a: ['#4a2068', '#f39a1e', '#e0407e'], b: ['#fffaf0', '#9a5ae0', '#35a8c0'],
      aura() { Z.glow(-8, -92, 88, Z.w.look ? '180,190,255' : '255,186,70', 0.55); if (!skMatadorFx()) return; const c = Z.c, a = c.globalAlpha; for (let i = 0; i < 12; i++) { const q = (Z.now * 0.00032 + i * 0.381) % 1; c.globalAlpha = a * Math.min(1, q * 6, (1 - q) * 3); c.save(); c.translate(Math.sin(i * 2.4 + q * 5) * (24 + i % 3 * 10), -q * 150); c.rotate(i + q * 7); c.beginPath(); c.ellipse(0, 0, 3.8, 2.1, 0, 0, TAU); c.fillStyle = Z.w.look ? (i % 3 ? '#a87af0' : '#e0d0ff') : i % 3 ? '#f39a1e' : '#ffd24a'; c.fill(); c.restore(); } c.globalAlpha = a; },
      back() {
        const b = Z.w.look, F = b ? ['#5f9aff', '#f0faff'] : ['#ffa01f', '#fff6c0'], bob = i => Math.sin(Z.now * 0.0026 + i * 2) * 2.4;
        skCalaveraBack(c => {
          if (Z.ko) c.scale(0.7, 0.8);
          for (const [col, w] of [[Z.ink, 5], ['#8a5a30', 2.8]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(-6, -24, 40, 42, 0, -3.9, 0.12); c.stroke(); }
          /* three steps with a cut paper cloth on each */
          [[-18, -10, 16], [-31, 4, 16], [-44, 18, 18]].forEach(([x, y, h], i) => { c.beginPath(); c.rect(x, y, -x - 3, h); c.fillStyle = [b ? '#35a8c0' : '#e0407e', b ? '#ffffff' : '#ffd24a', b ? '#7a4fd0' : '#2a9f98'][i]; c.fill(); c.strokeStyle = Z.ink; c.lineWidth = 1.4; c.stroke(); for (let u = x + 5; u < -6; u += 8) Z.o(u, y + 8, 2, 'rgba(30,16,40,0.55)', 0); Z.b(x - 2, y, -3, y, '#8a5a30', 2.4); });
          for (const [x, y, i] of [[-40, 17, 0], [-27, 3, 1]]) { Z.b(x, y, x, y - 8, '#fff6dc', 4); if (!Z.ko) { Z.glow(x, y - 13, 12, b ? '170,210,255' : '255,200,80', 0.9); skMatadorFlame(x, y - 10, 2.8, F, i * 2); } }
          c.drawImage(skCalaveraArch(), -54, -74, 96, 72);
          skCalaveraKin(-35, -54 + bob(0), 0.95, 1, Z.ko); skCalaveraKin(22, -58 + bob(1), 0.85, 2, Z.ko); skCalaveraKin(-46, -24 + bob(2), 0.9, 0, Z.ko); }); },
      hatB() { const b = Z.w.look; Z.o(0, -3, 21, '#fffdf6', 1.6); const c = Z.c; c.strokeStyle = b ? '#9a5ae0' : '#2f6fa8'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, -3, 17.4, 0, TAU); c.stroke(); },
      hat() { const b = Z.w.look; paintSkull(Z.c, Z.ink, b ? '#9a5ae0' : '#f39a1e', Z.ko); flowerCrown(Z.c, b ? '#a35cf0' : MARIGOLD, Z.ink, '#1b171c'); },
      over() { const b = Z.w.look; Z.strips(18, b ? '#9a5ae0' : '#e0407e', '#ffd24a'); Z.f('M-10-3Q0-7 10-3L12 8L9 6L7 12L4 8L1 14L-2 8L-5 12L-8 6L-12 8Z', b ? '#35a8c0' : '#ffd24a', 1.3); for (const [x, y] of [[-6, 2], [0, 4], [6, 2]]) Z.o(x, y, 1.6, b ? '#fffaf0' : '#4a2068', 0); Z.belt('#ffd24a', '#35c8b8'); }, arm: skArm('gold', '#e0407e'), leg: skLeg('gold', '#35c8b8') }],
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
