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
const skMail = () => { Z.plate('#8f98a4'); Z.s('M-6 5L6 5M-6.6 10L6.6 10M-6.6 15L6.6 15M-6.4 20L6.4 20M-6 25L6 25M-5.6 30L5.6 30', '#5c646e', 1.4); };
const skScales = (fill, line, y0 = 4) => { Z.plate(fill); for (let y = y0; y < 33; y += 5) Z.s(`M-6.4 ${y}Q-4 ${y + 5}-1.8 ${y}Q0.4 ${y + 5} 2.4 ${y}Q4.6 ${y + 5} 6.4 ${y}`, line, 1.1); };
const skMuscle = (fill, line) => { Z.plate(fill); Z.s('M-3 9Q1 13 5.4 9M0.8 11L0.8 29M-2.6 18L4.6 18M-2.4 24L4.2 24', line, 1.3); };
/* a straight-hanging tabard over armour */
const skTabard = (fill, trim) => { Z.f('M-4.6 2L4.8 2L5.4 34L-5.4 34Z', fill, 1.2); Z.l(-5, 32, 5, 32, trim, 2); };
const skSleeve = col => (Zz, a, b) => Z.guard(a, b, col, col, 6, 0.1, 0.6);
const skArm = (metal, trim) => (q, a, b) => Z.guard(a, b, Array.isArray(metal) ? Z.w[metal[0]] : SK_METAL[skSwap(metal, Z.w.look * 2)][1], trim, 5.4);
const skLeg = (metal, trim) => (q, a, b) => Z.guard(a, b, Array.isArray(metal) ? Z.w[metal[0]] : SK_METAL[skSwap(metal, Z.w.look * 2)][1], trim, 5.8, 0.06, 0.84);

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
