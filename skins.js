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
