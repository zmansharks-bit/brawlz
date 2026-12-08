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
    { n: 'Red Lacquer', d() { skGrip(-9, 0, '#b3261e', '#f0c95a'); Z.o(0.8, 0, 4.6, Z.m('gold'), 1.1); Z.f(SK_TWIN, Z.m('silver'), 1); Z.l(5, 0.9, 30, 0.9, '#b3261e', 1.2); } },
    { n: 'Blue Wave', d() {
      skGrip(-10, 0, '#173a72', '#e8eef6'); Z.tail(-10, 0, -14, 4, -17, 3 + Math.sin(Z.now * 0.008) * 3, '#e8eef6', 2); Z.f('M-1-5.4L2.6-5.4L3.6 0L2.6 5.4L-1 5.4L-2 0Z', Z.m('silver'), 1.1);
      Z.f('M2-3.2L28-3.6L37 1.6L2 2.8Z', Z.m('blue'), 1.1); Z.s('M5 1.4Q8-1.6 11 1.2Q14-1.6 17 1Q20-1.6 23 1Q26-1.4 30 0.6', '#fff', 1.2); } },
    { n: 'Oni Fang', d() {
      skGrip(-10, 0, '#191419', '#d0453a'); Z.f('M3-3Q4-9-2-11Q0-6-3-4L-3 4Q0 6-2 11Q4 9 3 3Z', Z.m('bone'), 1.1);
      Z.f('M2-3.4L8-3.8L10-6.4L13-3.8L17-3.8L19-6.2L22-3.8L26-3.6L28-5.6L31-2.8L37 1.6L28 3.6L2 3.2Z', Z.m('dark'), 1.2); Z.l(4, 1.6, 31, 1.7, '#e2574a', 1.5); Z.gem(0, 0, 2, '#e2574a'); } },
    { n: 'Dragon Fire', d() {
      Z.halo(8, 34, '90,190,255', 9); Z.fire(8, 37, -1, 12, ['rgba(64,150,255,0.8)', 'rgba(214,246,255,0.95)'], 5);
      skGrip(-11, 0, '#12213f', '#f4cf5a', 4); Z.o(-12, 0, 2.8, Z.m('gold'), 1);
      Z.f('M2-3.4L29-3.6L37 1.6L29 3.6L2 3.4Z', Z.m('gold'), 1.2); Z.s('M11 0Q14-2 17 0T23 0T29 0', '#8a5410', 1);
      Z.f('M-3-4.6L-6-9L1-6.6L9-6L13-2.6L9-1.4L12.6 1.6L8 5L0 6L-5 8.6L-3 4Z', Z.m('sun'), 1.2); Z.o(4.4, -3, 1.2, '#1e62c8', 0.6); Z.shine(12, 33, 3); } }],
  guanyu: [null,
    { n: 'Blue Steel', d() {
      skClay('silver', '#8c2420', '#f0d9a0', '#2f74cf'); Z.f(SK_CLAY, Z.m('blue'), 1.5); Z.l(13, 0, 64, 0, 'rgba(240,248,255,0.85)', 1.6);
      for (const d of [-1, 1]) { Z.b(5, 0, 12, d * 14, '#dbe2ea', 3); Z.o(13, d * 16.4, 3.4, '#2f74cf', 1.3); } } },
    { n: 'Thistle', d() {
      skClay('silver', '#2f6b3c', '#cfe8c4', '#9a5ae0'); Z.f(SK_CLAY, Z.m('silver'), 1.5); Z.s('M12 0Q20-3 28 0T44 0T60 0T74 0', '#3f8a4a', 1.5); for (const x of [20, 36, 52]) Z.o(x, x === 36 ? 1.4 : -1.4, 1.7, '#9a5ae0', 0);
      for (const d of [-1, 1]) { Z.b(4, 0, 11, d * 12, '#4a9a50', 3.2); Z.f(`M8 ${d * 12}L16 ${d * 11}L14 ${d * 16}L18 ${d * 21}L13 ${d * 19}L11.5 ${d * 24}L9.6 ${d * 19}L5 ${d * 21}L8 ${d * 16}Z`, '#a868ea', 1.2); } } },
    { n: 'Standing Stone', d() {
      skClay('dark', '#3a3f46', '#a8f0c0', '#58e0a0'); const p = 0.6 + 0.4 * Math.sin(Z.now * 0.004);
      Z.f('M5-7L22-6L26-7.4L44-5.8L49-7L70-5.4L76-6L95 0L75 6.2L70 5.4L52 7L46 5.6L28 7.2L22 6L5 7Z', Z.m('dark'), 1.6);
      Z.halo(16, 72, '80,230,160', 4); const r = `rgba(150,255,205,${(0.55 + 0.45 * p).toFixed(2)})`; Z.s('M14-3L14 3M14 0L19-3M25-3L29 3M29-3L25 3M36 3L36-3L40 0L36 1M47-3L47 3L52 3M59-3L63 0L59 3M69-2.6L69 2.6L73 0Z', r, 1.6);
      for (const d of [-1, 1]) { Z.f(`M3 ${d * 2}L10 ${d * 3}L17 ${d * 17}L14 ${d * 22}L7 ${d * 18}Z`, '#6b7480', 1.5); Z.s(`M11 ${d * 10}L13 ${d * 17}`, r, 1.5); } } },
    { n: 'Northern Light', d() {
      Z.halo(12, 88, '70,240,170', 15); Z.fire(12, 94, -3, 17, ['rgba(52,214,150,0.72)', 'rgba(206,255,226,0.9)'], 8);
      skClay('gold', '#143a5c', '#f4cf5a', '#35d6a0'); Z.f('M6-7L34-5.6L40-7L74-5.4L95 0L74 5.4L40 7L34 5.6L6 7Z', Z.m('ice'), 1.6); Z.s('M12 0Q17-4 22 0T32 0T42 0T52 0T62 0T72 0M12 0Q17 4 22 0T32 0T42 0T52 0T62 0T72 0', '#157a5c', 1.1);
      for (const d of [-1, 1]) { Z.f(`M3 ${d * 2}L9 ${d * 3}Q20 ${d * 9} 23 ${d * 21}Q16 ${d * 15} 12 ${d * 15}Q14 ${d * 20} 12 ${d * 25}Q5 ${d * 16} 3 ${d * 2}Z`, Z.m('gold'), 1.4); Z.gem(8, d * 9, 2.2, '#35d6a0'); }
      Z.shine(12, 84, 5); Z.star(88, 0, 8, 2); } }],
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
    { n: 'Officer', d() { skGrip(-9, -1, '#8a1f1c', '#f0d38a', 4); Z.o(-11, 0, 3.6, Z.m('silver'), 1.1); Z.f('M-1.5-7L2.6-6L2.6 6L-1.5 7Z', Z.m('silver'), 1.1); Z.f(SK_GLAD, Z.m('blue'), 1.2); Z.l(6, 0, 42, 0, '#f4d878', 1.6); } },
    { n: 'Eagle', d() {
      skGrip(-9, -1, '#f1ead6', '#a8925f', 4.2); Z.f('M-14-3L-9-4L-8 0L-9 4L-14 2L-16 0Z', Z.m('gold'), 1.1); Z.f('M3 0L2-5Q-1-12-8-12Q-4-9-5-7Q-2-6-2-2L-2 2Q-2 6-5 7Q-4 9-8 12Q-1 12 2 5Z', Z.m('gold'), 1.2);
      Z.f(SK_GLAD, Z.m('silver'), 1.3); Z.s('M8 0Q11-3 14 0T20 0T26 0T32 0M36-2L40 0L36 2', '#b5842a', 1.4); } },
    { n: 'She-Wolf', d() {
      skGrip(-9, -1, '#22202a', '#c8ced8', 4.2); Z.o(-11.5, 0, 4, Z.m('silver'), 1.2); Z.gem(-11.5, 0, 1.8, '#f0b030');
      Z.f('M3-5.4L9-7L14-4.4L20-7.2L26-4.6L32-7L38-4.6L50 0L38 4.6L32 7L26 4.6L20 7.2L14 4.4L9 7L3 5.4Z', Z.m('dark'), 1.3); Z.s('M12 0L42 0M12-2.6Q20-5 26-2.4T38-2.6', '#dfe6ee', 1.2);
      Z.f('M-3-5L-4-10L1-7L5-9.6L6-5L13-2L12 2L5 4.4L0 8L-3 5Z', Z.m('silver'), 1.2); Z.o(4.6, -2.4, 1.3, '#f0a020', 0.6); } },
    { n: 'Sun of Rome', d() {
      Z.halo(8, 44, '255,206,74', 14); skGrip(-10, -1, '#5c2180', '#f4cf5a', 4.4); Z.o(-13, 0, 4.4, Z.m('sun'), 1.2); Z.gem(-13, 0, 2.2, '#8e4fe0');
      Z.f('M2-6.6Q14-4 24-6.4L37-6L50 0L37 6L24 6.4Q14 4 2 6.6Z', Z.m('sun'), 1.4); Z.s('M10 0L40 0', '#fff', 2); Z.s('M14-3L18 0L14 3M22-3.4L26 0L22 3.4M30-3L34 0L30 3', '#b8680f', 1.3);
      for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.35; Z.l(1 + Math.cos(a) * 6, Math.sin(a) * 6, 1 + Math.cos(a) * 11, Math.sin(a) * 11, Z.ink, 3.6); Z.l(1 + Math.cos(a) * 6, Math.sin(a) * 6, 1 + Math.cos(a) * 10.4, Math.sin(a) * 10.4, '#ffd548', 2); }
      Z.o(1, 0, 6.4, Z.m('gold'), 1.2); Z.gem(1, 0, 3, '#fff3b0'); Z.shine(10, 44, 5); Z.star(45, 0, 9, 1); } }],
  zhaoyun: [null,
    { n: 'Blue Enamel', d() { Z.b(-8, 0, 1, 0, '#f1e3bd', 4, 1.8); Z.f('M-11-3L-8-3L-8 3L-11 3ZM0-3.6L3-3.6L3 3.6L0 3.6Z', Z.m('gold'), 0.9); Z.f(SK_KHO, Z.m('blue'), 1.8); Z.s('M19-5C21-12.5 33-11.5 36 2', '#f4d878', 2); } },
    { n: 'Cobra', d() {
      skGrip(-9, 1, '#1d7a52', '#f4d878', 4.4); Z.o(-11, 0, 3.2, Z.m('gold'), 1); Z.f('M2-3.4L15-3.4C16-17 36-16 38 4L33 6.5C30-4.5 24-4 22 3.4L2 3.4Z', Z.m('jade'), 1.6); Z.s('M19-6C21-13 33-12 36 1', '#f4d878', 2.2);
      Z.f('M34 8L31 3L34-4L39-3L38 5Z', Z.m('gold'), 1.1); Z.o(36, 0, 1.2, '#1a1410', 0); for (const x of [5, 9, 13]) Z.l(x, -3, x, 3, '#f4d878', 1.2); } },
    { n: 'Scarab', d() {
      skGrip(-10, 1, '#16181f', '#e8b42c', 4.4); Z.f('M-10-4L-15-6L-13 0L-15 6L-10 4Z', Z.m('gold'), 1.1); Z.f('M2-3.4L15-3.4L16-9L20-8L21-13L25-11.4L28-14.4L30-10.6L35-10L34.6-5.6L38.6-3L38 4L33 6.5C30-5.5 24-4.4 22 3.4L2 3.4Z', Z.m('dark'), 1.4); Z.s('M19-5C22-10.4 32-9.6 35 2', '#eab52e', 1.8);
      Z.f('M6-2Q0-9-5-6Q-1-4 1-1L1 1Q-1 4-5 6Q0 9 6 2Z', Z.m('gold'), 1); Z.gem(7, 0, 4.6, '#20a8a0'); Z.l(3.4, 0, 11, 0, '#0c5c58', 1); } },
    { n: 'Eye of the Sun', d() {
      Z.glow(27, -4, 30, '255,196,60', 0.85); Z.fire(16, 38, -11, 11, ['rgba(255,150,30,0.75)', 'rgba(255,240,160,0.95)'], 4);
      skGrip(-11, 1, '#1f5fb5', '#f4cf5a', 4.6); Z.f('M-11-3.6L-18-7L-15-2L-19 0L-15 2L-18 7L-11 3.6Z', Z.m('sun'), 1.1);
      Z.f('M2-4L14-4C15-19 37-17 39 4L33 6.5C30-3.4 25-3 22.6 4L2 4Z', Z.m('sun'), 1.5); Z.s('M18-6C20-13.4 33-12.6 36.4 1', '#fff', 1.8); Z.f('M3-6L8-4L8 4L3 6Z', '#1f8fd0', 1); Z.f('M10-1.6Q14-5 18-1.6Q14 2 10-1.6Z', '#fff', 0.9); Z.o(14, -1.6, 1.5, '#12539a', 0); Z.star(34, -9, 8, 0.6); } }],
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

const SKIN_OUTFIT = {
  liubei: [null,
    { n: 'Violet Scarf', a: ['#3b3444', '#9a5ae0'], b: ['#ece6f4', '#8a44d8'],
      over() { const t = Z.w.t, s = Z.fl, d = Z.drag; for (const [q, e] of [[Z.ink, 2.4], [t, 0]]) { const c = Z.c; c.strokeStyle = q; c.lineWidth = 5.4 + e; c.beginPath(); c.moveTo(-4, 1); c.quadraticCurveTo(-18 - d, -2 + s, -34 - d * 2, 8 + s * 2); c.moveTo(-4, 3); c.quadraticCurveTo(-15 - d, 8 + s, -25 - d * 1.6, 20 + s); c.stroke(); } Z.b(-6, 0, 6, 0, t, 5.6); Z.b(-5, 17, 5, 16, t, 2, 1); } },
    { n: 'Fox Mask', a: ['#26304a', '#e8752c', '#fffaf0'], b: ['#f3ece0', '#e8752c', '#2a2430'],
      hatB() { Z.f('M-9-5L-15-20L-2-11Z', Z.w.x, 1.3); Z.f('M1-10L7-22L11-7Z', Z.w.x, 1.3); Z.f('M3.6-11L7-18L9-8Z', '#e8752c', 0); Z.f('M-8-8L-12.6-16L-5-11Z', '#e8752c', 0); },
      hat() { Z.hood(Z.w.m, 1); Z.f('M-4-9Q5-12 10-6L18 2.6Q18 5 15 5L9 8Q2 10-3 4Z', Z.w.x, 1.3); Z.s('M3-8L5-4M7-8L7.4-4.6', '#d8402f', 1.6); Z.s('M-1 3L4 3.4M0 6L5 5.4', '#d8402f', 1.4); Z.f('M3-1.6L8.6-0.2L4 1Z', Z.w.x === '#fffaf0' ? '#1f1a17' : '#ffc53d', 0); Z.o(16.8, 3.4, 1.6, '#1f1a17', 0); }, noEye: 1,
      over() { const d = Z.drag, s = Z.fl; Z.tail(-5, 34, -20 - d, 50 + s, -32 - d, 32 + s * 2, '#e8752c', 8); Z.o(-32 - d, 32 + s * 2, 4.4, '#fffaf0', 1); Z.b(-5, 34.5, 5, 33.5, '#e8752c', 3); Z.b(-6, 1, 6, 1, '#e8752c', 4.4); } },
    { n: 'Samurai', a: ['#a52a20', '#e8b42c', '#1d2233'], b: ['#f2efe6', '#e8b42c', '#4a86b8'],
      hat() {
        Z.hood('#17161c'); Z.f('M-11-3L-18 8L-12 10L-5 8L-4-3Z', Z.w.m, 1.2); Z.s('M-13 1L-4 1M-15.4 5L-5 5', Z.w.t, 1.3); Z.f('M-12-3Q-12-16 0-16Q12-16 13-4L17-1.6L-12-3Z', Z.w.x, 1.4); Z.s('M-6-4Q-6-13 0-15.6M4-4Q5-12 0-15.6', Z.w.t, 1.1);
        Z.f('M4-8Q-5-19 2-30Q2-18 8-13Q16-17 18-28Q22-14 12-7Z', Z.m('gold', 1), 1.3); Z.f('M2 3L10 2.6L12 6L7 11L1 8Z', Z.w.m, 1.2); Z.s('M5 6L10 5.4', '#fff', 1.2); },
      over() { Z.strips(17, Z.w.m, Z.w.t); Z.plate(Z.w.x); for (let y = 8; y < 33; y += 5) Z.l(-6, y, 6, y, y % 2 ? Z.w.t : Z.w.m, 2); Z.belt(Z.w.t); Z.f('M-13-3L9-4L11 13L-12 14Z', Z.w.m, 1.4); Z.s('M-12.6 2L9.6 1M-12.4 7L10.4 6', Z.w.t, 1.6); },
      arm: skArm(['x'], '#e8b42c'), leg: skLeg(['m'], '#e8b42c') },
    { n: 'Dragon Lord', a: ['#15171f', '#f0bc34', '#1f7a6a'], b: ['#fbf8f0', '#f0bc34', '#3f9ae0'],
      aura() { Z.glow(-2, -66, 70, '90,190,255', 0.5); Z.rise(12, ['#8fd8ff', '#e8fbff', '#ffd548'], 2.6, 30, 140); },
      back() { Z.cloak(Z.w.x, 'rgba(0,0,0,0.3)', { len: 66, hem: Z.w.t, hemW: 4, dots: Z.w.t, r: 2.2, wide: 16, flare: 18 }); },
      hatB() { Z.plume('#f0bc34', 'M-4-10Q-14-18-26-14Q-32-11-33-4', 3.6); Z.plume('#f0bc34', 'M-5-9Q-10-25-24-30', 3.6); },
      hat() {
        Z.f('M-11-2Q-13-15 0-16Q11-16 14-8L24-5L25-1L15-1L14 1L-11 4Z', Z.m('gold', 1), 1.4); Z.f('M-11 2L-18 10L-8 11L4 10L14 8L21 3L12 2Z', Z.m('gold', 1), 1.3); Z.f('M13 1L14.6 4L16 1L18 4L19.4 0.6Z', '#fff', 0.7);
        Z.s('M-9-10L-15-13M-10-5L-17-6M-10 2L-16 2', Z.w.x, 2.6); Z.eye(7, -6, '#e8fbff', '90,190,255'); Z.o(23, -4, 1, '#1f1a17', 0); Z.tail(22, -1, 30, 2, 34, 6 + Z.fl, '#f0bc34', 1.6); },
      noEye: 1, over() { Z.strips(20, Z.w.m, Z.w.t); skScales(Z.w.m, Z.w.t); Z.belt(Z.w.t, '#3fb8ff'); Z.pauldron(Z.w.m, Z.w.t, 1.25); Z.f('M-10-4L-18-13L-7-8ZM6-5L13-14L11-3Z', Z.m('gold', 1), 1.1); }, arm: skArm('gold', '#15171f'), leg: skLeg('gold', '#15171f') }],
  guanyu: [null,
    { n: 'Hunter', a: ['#6a5230', '#e09a3c', '#2f4a2a'], b: ['#5aa0e0', '#f4f4f0', '#1d4588'],
      over() { Z.b(-3, 3, 3.6, 33, Z.w.x, 3.4); Z.f('M-10 33L-1 33L0 42L-5 46L-10 42Z', '#8a5a32', 1.3); Z.s('M-7 43L-7 48M-5 44L-5 50M-3 43L-3 48', '#f1e3bd', 1.6); },
      hatB() { Z.f('M-6-10Q-10-30-24-34Q-24-18-9-8Z', Z.w.t, 1.2); Z.s('M-8-11Q-12-24-22-32', Z.ink, 1); } },
    { n: 'Clan Chief', a: ['#8e1f24', '#f0c040', '#1f3f2a'], b: ['#2f6fc0', '#f6f2e4', '#16305e'],
      hatB() { for (const [a, b] of [[-14, -38], [-5, -42], [4, -38]]) { Z.f(`M${a * 0.4 - 2}-10Q${a - 6}-26 ${a} ${b}Q${a + 6}-26 ${a * 0.4 + 2}-10Z`, '#f6f2e4', 1.2); Z.f(`M${a - 2.6} ${b + 9}L${a} ${b}L${a + 2.6} ${b + 9}Z`, '#3a2a1c', 0); } },
      back() { Z.cloak(Z.w.m, Z.w.x, { len: 58, hem: Z.w.t, wide: 12 }); }, over() { Z.fur('#a98a64', '#6b5030'); Z.o(4, 4, 3.4, Z.m('gold', 1), 1.1); Z.gem(4, 4, 1.5, Z.w.m); } },
    { n: 'Iron Knight', a: ['#235c38', '#f0c040', '#b3261e'], b: ['#2a66c0', '#f4f4f0', '#f4f4f0'],
      hatB() { Z.tail(-1, -13, -16, -36 + Z.fl, -34 - Z.drag, -10 + Z.fl, Z.w.x, 8); },
      hat() { Z.f('M-12 8L-12.6-6Q-11-17 0-18Q11-16 13-5L16 1L12 10L3 12L-7 12Z', Z.m('silver', 1), 1.6); Z.l(1, -3, 14.6, -1.8, Z.ink, 2.8); Z.s('M3-17L4-4M-12-2L-1-3L0 12', '#5c646e', 1.4); for (const [x, y] of [[7, 3], [10.4, 3.6], [6.6, 6.6], [10, 7]]) Z.o(x, y, 0.95, Z.ink, 0); Z.s('M-12 8L-7 12L3 12L12 10', Z.w.t, 1.8); }, noEye: 1, noBeard: 1,
      over() { Z.skirt(24, 7, 12, '#8f98a4', (l, w) => { for (let y = 1; y < l; y += 4) Z.l(-w, y, w, y, '#5c646e', 1.2); Z.f('M-7-4L7-4L8 18L-8 18Z', Z.w.m, 1); Z.l(-8, 16, 8, 16, Z.w.t, 2); }); skMail(); skTabard(Z.w.m, Z.w.t); Z.s('M-4 7L4 19M4 7L-4 19', '#fff', 2.6); Z.belt('#4a2c1c', '#f0c040'); Z.pauldron(Z.m('silver', 1), '#7f8994', 1.1); },
      arm: skArm('steel', '#eef3f7'), leg: skLeg('steel', '#eef3f7') },
    { n: 'Stag King', a: ['#1c4a34', '#f4c83c', '#7a4a24'], b: ['#2f86e0', '#f4f8ff', '#e6eef8'],
      aura() { Z.glow(0, -70, 74, '80,235,165', 0.5); Z.rise(13, ['#a8ffd6', '#52e0a0', '#fff3b0'], 2.6, 32, 150); },
      back() { Z.cloak(Z.w.x, 'rgba(40,20,10,0.4)', { len: 68, cut: 1, hem: Z.w.t, wide: 17, flare: 20 }); },
      hatB() { for (const [q, w] of [[Z.ink, 6], ['#ffd548', 3.6]]) Z.s('M-5-11Q-16-18-18-38M-13-21L-27-27M-17-30L-27-39M5-11Q14-18 15-38M11-21L25-26M14-30L24-40', q, w); },
      hat() { Z.f('M-12-4L-13-14L-8-10L-5-18L-1-11L4-19L6-11L11-15L12-6Q0-10-12-4Z', Z.m('gold', 1), 1.4); for (const [x, y] of [[-7, -8], [0, -9.6], [7, -8.8]]) Z.gem(x, y, 1.9, '#35d090'); },
      over() { Z.skirt(25, 7.5, 13, Z.w.m, (l, w) => { for (const y of [5, 13]) Z.l(-w, y, w, y, Z.w.t, 1.6); for (const x of [-6, 0, 6]) Z.l(x, -4, x * 1.4, l, Z.w.t, 1.2); Z.l(-w, l - 2, w, l - 2, Z.w.t, 4); }); skScales(Z.m('gold', 1), '#8a5a14'); Z.fur('#f3ead2', '#b59a6c'); Z.belt('#4a2c1c', '#35d090'); Z.gem(3, 13, 3.4, '#35d090'); }, arm: skArm('gold', '#1c4a34'), leg: skLeg('gold', '#7a4a24') }],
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
    { n: 'Veteran', a: ['#2a2a32', '#c9a227', '#8a2a22'], b: ['#2f9a58', '#f4f4f0', '#0e4a28'],
      hatB() { Z.f('M-13-8Q-19-28 0-31Q19-28 13-8Z', Z.w.look ? '#f4f4f0' : '#c0392b', 1.4); Z.s('M-11-12L-15-21M-6-14L-9-27M0-14L0-30M6-14L9-27M11-12L15-21', 'rgba(31,26,23,0.45)', 1.2); },
      hat() { Z.f('M-12.6-2.2Q-12-14.4 0-13.6Q12-12.6 13.4-3.6Z', Z.m('steel', 1), 1.4); Z.f('M-12.6-2.2L-17 5L-9 3.6ZM-5.5-2.6L1.2-2.8L0.4 6.6Q-3.2 9.6-6.4 5.6Z', Z.m('steel', 1), 1.2); Z.l(-12.6, -2.6, 14.2, -3.9, '#d9ae3c', 2.4); Z.s('M-6-8Q0-12 8-8', '#d9ae3c', 1.4); },
      over() { for (const [x, y] of [[-2, 10], [2.6, 10], [-2, 18], [2.6, 18]]) Z.o(x, y, 2.3, Z.m('gold', 1), 0.9); Z.s('M-4 4L-2 10L-2 18M4 4L2.6 10L2.6 18', '#5a3a22', 1.2); } },
    { n: 'Lion Guard', a: ['#a8321e', '#e8b04a', '#5a1c10'], b: ['#1f7a52', '#f4f0e0', '#0c3f2a'],
      hat() { const a = Z.w.look ? '#f1ece0' : '#e2a64a', b = Z.w.look ? '#c8c0ae' : '#a4581e'; Z.f('M-13 13L-20 9L-17 3L-22-3L-17-7L-20-15L-12-15L-10-23L-3-18L4-24L7-16Q0-8-2 0L-5 12Z', b, 1.4); Z.f('M-9-6Q-9-17 0-17L7-17L18-11L21-6L18-3.6L9-5Q0-6-4 1Z', a, 1.4); Z.f('M-6-14Q-9-20-3-19L0-15Z', a, 1.2); Z.f('M9-4.6L10.6-0.6L12.4-4.2L14.8-0.8L16.6-3.8Z', '#fff', 0.8); Z.o(19.6, -7.6, 1.9, Z.ink, 0); Z.o(9, -12, 1.4, Z.ink, 0); },
      over() { const a = Z.w.look ? '#f1ece0' : '#e2a64a'; Z.f('M-10-3Q0-7 8-2L7 5L10 15L6 17L2 9L-3 9L-6 18L-10 15L-8 5Z', a, 1.3); Z.s('M6 15L7 18M8.6 14L10 17M-9 15L-9 18M-7 16L-6 19', '#fff', 1.2); } },
    { n: 'Silver Mask', a: ['#4a2a8a', '#dbe2ea', '#261048'], b: ['#2fa878', '#f4f4f0', '#0c4a38'],
      hatB() { Z.tail(-2, -14, -18, -42 + Z.fl, -35 - Z.drag, -8 + Z.fl, Z.w.m, 9); },
      hat() { Z.f('M-12-2Q-13-16 0-17Q12-16 13-4L14.6 1L12.6 3L12 8Q8 12.6 2 12L-5 8L-12 4Z', Z.m('silver', 1), 1.5); Z.s('M-12-3Q0-10 13-5M-4-4L-5 8', Z.ink, 1.3); Z.s('M-9-9Q-6-13-3-9T3-10T9-10', '#7f8994', 1.5); Z.l(4.6, -1.4, 10, -1, Z.ink, 2.4); Z.l(6, 6.6, 11, 6, Z.ink, 1.4); }, noEye: 1,
      over() { Z.strips(17, Z.w.m, '#dbe2ea'); skMuscle(Z.m('silver', 1), '#6b7683'); Z.b(-5, 33, 5, 32.4, Z.w.m, 3.4); Z.pauldron(Z.m('silver', 1), Z.w.m, 1.05); }, arm: skArm('silver', '#8f98a4'), leg: skLeg('silver', '#8f98a4') },
    { n: 'Emperor', a: ['#7a1fa0', '#ffd548', '#f7f0df'], b: ['#12904f', '#ffe88a', '#f7f0df'],
      aura() { Z.glow(0, -70, 78, '255,206,84', 0.55); Z.rise(11, ['#ffe88a', '#fff7d0', '#ffd548'], 2.4, 32, 145); },
      back() { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); Z.wing(6, 50, Z.w.look ? ['#ffffff', '#b8e6c8'] : ['#ffd548', '#f0b030'], -2.45, -3.75, 6, -3, 7); c.restore(); Z.cloak(Z.w.m, 'rgba(0,0,0,0.3)', { len: 66, hem: '#ffd548', hemW: 5, wide: 13 }); },
      hatB() { Z.glow(0, -3, 34, '255,214,90', 0.9); Z.rays(14, 14, 26, '#ffd548'); },
      hat() { Z.f('M-11 2Q-13-12-2-13.6Q9-14 11-6Q2-9-4-6Q-7-3-7 3Z', '#5a3a22', 1.2); for (let i = 0; i < 8; i++) { const a = -3.25 + i * 0.36, c = Z.c; c.save(); c.translate(Math.cos(a) * 11.6, Math.sin(a) * 11.6); c.rotate(a + 1.2); Z.f('M-2 0Q2-3.6 8 0Q2 3.6-2 0Z', Z.m('sun'), 0.9); c.restore(); } Z.gem(8, -9, 2.3, Z.w.m); },
      over() { Z.strips(18, Z.w.x, '#ffd548'); skMuscle(Z.m('gold', 1), '#8a5a14'); Z.s('M-5 14Q-2 9 1 13Q4 9 6 14', '#fff3b0', 1.8); Z.b(-5.4, 33.4, 5.4, 32.6, Z.w.m, 4); Z.gem(1, 33, 2.2, '#fff3b0'); Z.pauldron(Z.m('gold', 1), Z.w.m, 1.2); }, arm: skArm('gold', '#fff3b0'), leg: skLeg('gold', '#fff3b0') }],
  zhaoyun: [null,
    { n: 'Desert Guard', a: ['#e2bc78', '#b5482c', '#7a3f1c'], b: ['#2f5fc0', '#e8bd48', '#e8bd48'],
      hatB() { Z.f('M-5-11Q-8-30 0-36Q5-26-1-11Z', '#f6f2e4', 1.2); Z.s('M-3-12Q-4-26 0-34', Z.w.t, 1.4); },
      over() { const s = Z.fl; Z.tail(-5, 2, -16, 4, -25, 14 + s * 2, Z.w.t, 5); Z.b(-6.4, 0, 6.4, 0, Z.w.t, 5.4); Z.b(-4, 4, 4.6, 32, Z.w.x, 2.4, 1.4); } },
    { n: 'Falcon', a: ['#fbf4e0', '#1f8fb5', '#c86a24'], b: ['#1c429c', '#e8bd48', '#e8bd48'],
      hat() { Z.f('M-5-4Q-14 2-13 18L-3 17Q-7 6-3 0Z', Z.w.t, 1.3); Z.s('M-11 5L-5 5M-12.6 10L-5 10', '#f4d878', 1.8); Z.f('M-12 5Q-15-14 1-16Q11-15 13-5L22-1Q22 6 17 8Q18 4 13 5Q8 11 1 9Q-5 11-12 5Z', Z.w.look ? '#f0c860' : '#8a5a34', 1.5); Z.f('M1 9Q0 1 5-2L13 1L13 5Q8 11 1 9Z', '#fbf4e0', 0.9); Z.f('M12-5L22-1Q22 6 17 8Q18 3 12 3Z', Z.m('gold', 1), 1.2); Z.o(8, -3.4, 2.5, '#ffd548', 1); Z.o(8.6, -3.4, 1.2, '#17131a', 0); Z.s('M6-0.6Q5 4 2 5.6', Z.ink, 1.8); }, noEye: 1,
      back() { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); Z.wing(4, 34, [Z.w.t, Z.w.x], -3.3, -4.2, 4.8, -2, 5); c.restore(); } },
    { n: 'Jackal', a: ['#17181f', '#e8b42c', '#1f9a90'], b: ['#2b5fd8', '#f4d878', '#f4f4f0'],
      hatB() { Z.f('M-10-6L-14-32L-2-13Z', Z.w.hd, 1.4); Z.f('M-9-11L-12-25L-5-14Z', '#e8b42c', 0); },
      hat() { Z.f('M-4-5Q-16 2-14 20L-2 18Q-7 6-2 0Z', Z.w.hd, 1.3); Z.s('M-12 5L-4 5M-13.4 10L-5 10M-13.6 15L-4 15', '#e8b42c', 2); Z.f('M-11 5Q-14-13 0-14L8-13L12-6L27 0L27 4L14 7Q4 12-4 9Z', Z.w.hd, 1.5); Z.f('M-2-12L2-35L9-12Z', Z.w.hd, 1.4); Z.f('M1-14L3-27L6-14Z', '#e8b42c', 0); Z.s('M13 3L26 3', '#e8b42c', 1.2); Z.f('M4-6L11-4L5-2Z', '#ffd548', 0.7); Z.s('M5-2L1 2', '#ffd548', 1.4); Z.o(26.4, 1, 1.6, '#e8b42c', 0); }, noEye: 1,
      over() { Z.skirt(20, 7, 11.5, Z.w.m, (l, w) => { Z.f('M0-4L6-4L9 22L1 22Z', Z.m('gold', 1), 0.8); Z.l(-w, l - 2, w, l - 2, '#e8b42c', 3); Z.s('M3 2L5 18', Z.w.x, 1.8); }); skScales(Z.w.x, '#e8b42c'); Z.f('M-10-3Q0-7 9-3Q10 10 0 13Q-10 10-10-3Z', Z.m('gold', 1), 1.3); Z.s('M-7 2Q0 12 6 2', Z.w.x, 2); Z.belt('#e8b42c', Z.w.x); }, arm: skArm('gold', '#1f9a90'), leg: skLeg('gold', '#1f9a90') },
    { n: 'Sun King', a: ['#fffaf0', '#ffd548', '#1f9ad0'], b: ['#1a48c0', '#ffd548', '#1a48c0'],
      aura() { Z.glow(0, -74, 82, '255,196,66', 0.6); Z.rise(11, ['#fff0a8', '#ffc53d', '#fffbe0'], 2.5, 34, 150); },
      back() { const c = Z.c, { sh, hip } = Z.pose; c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y)); Z.wing(7, 58, Z.w.look ? ['#1a48c0', '#b8d0ff', '#1a48c0'] : ['#1f9ad0', '#ffd548', '#f4f0e4'], -2.35, -4.1, 6.4, -3, 7); c.restore(); },
      hatB() { Z.glow(0, -34, 26, '255,206,80', 1); Z.o(0, -35, 9.6, '#ffb31f', 1.5); Z.o(-2.4, -37.4, 3, '#ffe07a', 0); Z.f('M-5-14Q-20-22-15-42Q-12-28-2-24L2-24Q12-28 15-42Q20-22 5-14Z', Z.m('gold', 1), 1.3); },
      hat() { Z.f('M11-4Q9-15-1-14Q-16-14-17 4L-20 20L-4 18Q-8 4-4-4Z', Z.w.look ? '#e8f0ff' : Z.m('gold', 1), 1.5); Z.s('M-15-4L-6-5M-17 2L-6 2M-18 8L-6 8M-19 14L-5 14M-9-11L-3-6', Z.w.look ? '#1a48c0' : '#1f8fd0', 2.6); Z.l(-5, -4.4, 11, -4.8, '#ffd548', 3); Z.f('M9-5Q8-13 13-14Q17-11 13-5Z', Z.m('jade', 1), 1.1); Z.s('M2 0Q5-2.6 9-0.6M5 2L3 5.6', '#12396e', 1.4); Z.b(5, 11, 6, 19, Z.w.x, 2.8, 1.8); },
      over() { Z.skirt(21, 7, 12, Z.w.m, (l, w) => { Z.f('M-1-4L6-4L10 24L0 24Z', Z.m('gold', 1), 0.8); for (const y of [3, 9, 15]) Z.l(0, y, 9, y, '#1f8fd0', 2.2); Z.l(-w, l - 2, w, l - 2, '#ffd548', 3.6); }); skScales(Z.m('gold', 1), '#1f7ab0'); Z.f('M-11-3Q0-8 10-3Q12 12 0 15Q-12 12-11-3Z', Z.m('sun', 1), 1.4); Z.s('M-8 2Q0 14 7 2', '#1f8fd0', 2.6); Z.s('M-5 0Q0 8 4 0', '#d0453a', 1.8); Z.belt('#1f8fd0', '#ffd548'); }, arm: skArm('gold', '#1f9ad0'), leg: skLeg('gold', '#1f9ad0') }],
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
