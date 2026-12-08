/* The Shinobi: The Silent Oath. His master laid down his swords on this sand and never said why.
 * The old fight is painted by snbMemory. The Medjay's films use it too, so both sides remember the same thing */
const SNB_KNEEL = [14, 32, 10, 34, 0.12, 24, 18, 0, -25, -2, 0.3, 0, 0];
const SNB_SEIZA = [14, 30, 10, 33, 0.06, 24, -20, -2, -25, -2, 0.3, 0, 0];
const SNB_GUARD = [26, 12, -20, 8, 0.12, 5, 17, 0, -17, 0, 0, -0.5, -2.5];
const SNB_BOY = { k: 0.5, cloth: '#f3ead2', belt: '#1f8fb5', hair: '#1b171c', sleeve: 0 };

const snbGasp = () => { Sound.noise(0.9, 500, 1100, 0.6, 0.22); Sound.tone(210, 290, 0.5, 'triangle', 0.05); };
const snbDrum = () => Sound.tone(84, 40, 1.1, 'sine', 0.55);
const snbWater = () => { Sound.noise(1, 1500, 900, 1.2, 0.09); Sound.tone(480, 820, 0.7, 'sine', 0.03); };
const snbCrack = () => { Sound.noise(0.16, 2600, 900, 1, 0.3); Sound.tone(900, 420, 0.14, 'triangle', 0.14); };
const snbBlades = () => { if (!Sound.play('parry', { gain: 0.6 })) Sound.tone(1500, 1380, 0.3, 'triangle', 0.1); };

/* one ninjato by its grip. The master's have a pale band on the grip */
function snbSword(c, x, y, a, old) { at(c, x, y, a, () => { c.lineCap = 'round'; drawWeapon(c, 'twin', 0, 0, 0, 1, FILM.now, INK); if (old) strokeLine(c, -6.4, 0, -2.6, 0, '#efe2c0', 4.4); }); }
/* the two old scabbards, tied with the strip. The open end is at x, y. one, two: how far each blade is in (null: no blade) */
function snbCase(c, x, y, a, one, two, t) {
  at(c, x, y, a, () => {
    [[-3.3, one], [3.3, two]].forEach(([d, q]) => {
      if (q != null) snbSword(c, (q - 1) * 37, d, 0);
      shape(c, [[1, d - 2.9], [45, d - 2.9], [49, d + 0.4], [47, d + 2.9], [1, d + 2.9]], '#4b5566', 1.3); c.fillStyle = '#d9ae3c'; c.fillRect(1.4, d - 2.4, 2.6, 4.8);
    });
  });
  const kx = x + Math.cos(a) * 15, ky = y + Math.sin(a) * 15;
  FILM.strip(c, kx, ky, Math.PI / 2 + 0.25, 19, t, 6); FILM.strip(c, kx, ky, Math.PI / 2 - 0.4, 13, t + 1, 5.4);
  at(c, kx, ky, a, () => { c.fillStyle = '#f4ecd8'; c.strokeStyle = INK; c.lineWidth = 1.1; c.fillRect(-3.4, -7.2, 6.8, 14.4); c.strokeRect(-3.4, -7.2, 6.8, 14.4); c.fillStyle = '#b3261e'; c.fillRect(-1.1, -7.2, 2.2, 14.4); });
}
/* The Shinobi with the scabbards on his back. back: how far each blade is in ([1, 1], or null for a blade in his hand). open: the hood is down */
function snbHero(c, F, o) {
  const P = F.body(o, F.t), x = o.x || 0, y = o.y || 0, f = o.f || 1, sx = Math.sin(P[4]) * 40, sy = -52 + P[5] - Math.cos(P[4]) * 40, nk = P[4] * 1.1 + P[10] * 0.6, hx = sx + Math.sin(nk) * 16, hy = sy - Math.cos(nk) * 16;
  if (o.back) { c.save(); c.translate(x, y); c.scale(f, 1); snbCase(c, sx - 13, sy - 1, 1.74 + P[4] * 0.9, o.back[0], o.back[1], F.t); c.restore(); }
  if (!o.open) return F.hero(c, 'liubei', o);
  /* everything but the head, then a head without the hood */
  c.save(); c.beginPath(); c.rect(-3000, -3000, 6000, 6000);
  [[-40, -24], [18, -24], [18, 12], [-40, 12]].forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](x + f * (hx + a * Math.cos(P[10]) - b * Math.sin(P[10])), y + hy + a * Math.sin(P[10]) + b * Math.cos(P[10]))); c.closePath(); c.clip('evenodd');
  const j = F.hero(c, 'liubei', o); c.restore();
  c.save(); c.translate(x, y); c.scale(f, 1);
  blob(c, sx - 5, sy - 3, 10, 5.4, '#27324a', 1.8, 0.35);
  strokeLine(c, sx, sy, hx, hy, INK, 4); c.translate(hx, hy); c.rotate(P[10]);
  blob(c, -8, -13, 4.4, 5.4, '#1b171c', 0, -0.6); blob(c, 0, 0, 11, 11, PAPER_LIGHT, 3);
  c.beginPath(); c.arc(0, 0, 12, Math.PI * 0.82, Math.PI * 1.8); c.quadraticCurveTo(0, -6, -5, 1); c.quadraticCurveTo(-7, 5, -9, 7); c.closePath(); c.fillStyle = '#1b171c'; c.fill();
  if (o.lid) strokeLine(c, 3.2, 0, 7, 0.4, INK, 1.5); else blob(c, 5, -0.5, 1.7, 1.7, INK, 0);
  c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.arc(5, 3, 3, 0.35, 1.9); c.stroke();
  c.restore();
  return j;
}
/* a clay cup standing on x, y */
function snbCup(c, x, y, full) { shape(c, [[x - 5, y - 10], [x + 5, y - 10], [x + 3.6, y], [x - 3.6, y]], '#c27a42', 1.5); if (full) blob(c, x, y - 10, 4.6, 1.5, '#8fd0e6', 0.8); }
/* the water boy's jar, its middle at x, y */
function snbJar(c, x, y, a = 0, k = 1) {
  at(c, x, y, a, () => { c.scale(k, k); c.beginPath(); c.moveTo(-4, -15); c.lineTo(4, -15); c.lineTo(3.4, -10); c.bezierCurveTo(13, -7, 11, 9, 4, 12); c.lineTo(-4, 12); c.bezierCurveTo(-11, 9, -13, -7, -3.4, -10); c.closePath(); c.fillStyle = '#c9793c'; c.fill(); strokeLine(c, -8.6, -2, 8.6, -2, '#1f8fb5', 3.2); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); strokeLine(c, -4.6, -15, 4.6, -15, INK, 2.6); });
}
function snbLaurel(c, x, y, r, a = 0) {
  at(c, x, y, a, () => { c.strokeStyle = '#8a6414'; c.lineWidth = 2.4; c.beginPath(); c.arc(0, 0, r, -1.1, 4.24); c.stroke(); for (let i = 0; i < 15; i++) { const u = -1.1 + i * 0.381, d = i % 2 ? 2 : -2; blob(c, Math.cos(u) * (r + d), Math.sin(u) * (r + d), 5.2, 2.5, i % 2 ? '#f0c94c' : '#d9ae3c', 0.9, u + Math.PI / 2 + (i % 2 ? 0.45 : -0.45)); } });
}
const snbLeaf = (c, x, y, a) => at(c, x, y, a, () => { c.beginPath(); c.moveTo(-9, 0); c.quadraticCurveTo(-1, -6, 9, 0); c.quadraticCurveTo(-1, 6, -9, 0); c.fillStyle = '#f0c94c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke(); strokeLine(c, -9, 0, 6, 0, '#9a7418', 1); });

/* the hill with the grave. The ledge of the stone is at x 522 to 606, y -22. sun: 0 to 1, how much of it is on the stone */
function snbGrave(c, t, F, sun = 0) {
  F.sky(c, sun ? '#8fc0de' : '#9db7c6', sun ? '#fdeed2' : '#f0dcd6', -330, -40);
  if (sun) { blob(c, 380, -190, 22, 22, '#fff6d8', 0); F.light(c, 380, -190, 260, 0.6 * sun, '255,240,196'); }
  shape(c, [[-900, 0], [-900, -60], [60, -96], [230, -190], [262, -190], [430, -80], [700, -110], [900, -70], [1900, -96], [1900, 0]], '#b4c3cf', 0); shape(c, [[206, -176], [230, -190], [262, -190], [290, -171], [268, -164], [250, -174], [228, -162]], '#f7f7f4', 0);
  shape(c, [[-900, 0], [-900, -40], [100, -54], [420, -30], [760, -58], [1900, -44], [1900, 0]], '#9fb193', 0);
  /* the cherry tree behind the stone */
  c.lineCap = 'round'; for (const [x0, y0, x1, y1, w] of [[676, 4, 664, -96, 20], [664, -92, 610, -158, 12], [664, -92, 724, -170, 13], [630, -134, 566, -164, 7]]) strokeLine(c, x0, y0, x1, y1, '#6d514a', w);
  [[560, -172, 30], [600, -190, 40], [650, -206, 46], [706, -198, 46], [760, -184, 40], [620, -158, 28], [690, -160, 32], [528, -158, 20], [742, -150, 26]].forEach(([x, y, r], i) => blob(c, x + Math.sin(t * 0.8 + i) * 1.6, y, r, r * 0.7, ['#f4c3cd', '#f9d7dd', '#efb4c1'][i % 3], 0));
  c.fillStyle = '#b9c4a0'; c.fillRect(-900, 0, 2800, 600); strokeLine(c, -900, 0, 1900, 0, '#7f8f6c', 2.4); for (let i = 0; i < 40; i++) blob(c, 180 + i * 97 % 640, 6 + i * 13 % 34, 2.6, 1.3, '#f2bcc8', 0, i);
  blob(c, 566, 4, 62, 6, 'rgba(31,26,23,0.2)', 0);
  shape(c, [[516, 0], [612, 0], [606, -22], [522, -22]], '#a3a5a2', 2.2); shape(c, [[542, -22], [594, -22], [592, -34], [544, -34]], '#b2b4b0', 2.2); shape(c, [[550, -34], [586, -34], [584, -104], [568, -112], [552, -104]], '#bfc1bc', 2.4);
  for (const [a, b] of [[-1, 1], [1, -1]]) strokeLine(c, 568 + a * 8, -86, 568 + b * 8, -64, '#70736f', 2.6);
  blob(c, 553, -38, 6, 3, '#8ba06e', 0); blob(c, 600, -24, 8, 2.6, '#8ba06e', 0);
  if (sun) shape(c, [[550, -34], [562, -34], [562, -109], [552, -104]], `rgba(255,238,180,${0.75 * sun})`, 0);
}
function snbPetals(c, t) { for (let i = 0; i < 26; i++) { const u = (t * (0.11 + i % 5 * 0.012) + i * 0.137) % 1; at(c, 780 - i * 61 % 520 - u * 120 + Math.sin(t * 1.6 + i) * 12, -210 + u * 226, t * 1.4 + i, () => blob(c, 0, 0, 3.4, 1.9, i % 3 ? '#f7cbd4' : '#eea9b8', 0)); } }

/* ---- the old fight ---- */
const SNB_M1 = [[0, SNB_GUARD], [0.2, [-8, -26, 22, 8, -0.1, 5, 20, 0, -18, 0, 0, -2.3, -0.4], 0.25], [0.55, [40, 4, -12, 14, 0.36, 9, 26, 0, -22, 0, 0, 0.1, 2.5], 0.14], [0.9, SNB_GUARD, 0.3], [1.35, [8, -36, -6, -36, -0.1, 3, 20, 0, -18, 0, 0, -1.8, -2.2], 0.35], [1.9, [10, -33, -4, -33, 0, 3, 20, 0, -18, 0, 0.6, -1.7, -2.1], 0.16], [2.2, [25, -4, 17, 2, 0.16, 7, 20, 0, -20, 0, 0.5, 0, 0], 0.16], [2.36, [40, 18, 36, 25, 0.9, 24, 24, 0, -25, -2, -0.1, 0, 0], 0.26], [2.66, [17, 27, 13, 30, 0.2, 24, 24, 0, -25, -2, 0.4, 0, 0], 0.28], [3, [20, 22, -10, 36, 0, 2, 5, 0, -5, 0, 0, 0, 0], 0.45]];
const SNB_M2 = [[0, [18, -6, 20, 6, -0.1, 4, 16, 0, -16, 0, 0, -1.35, 0]], [0.5, [30, -8, 10, 10, -0.2, 6, 18, 0, -20, 0, 0, -1.1, 0], 0.14], [0.95, [18, -6, 20, 6, -0.1, 4, 16, 0, -16, 0, 0, -1.35, 0], 0.3], [1.3, [2, -42, 26, 4, -0.16, 3, 18, 0, -18, 0, 0.1, -1.9, 0], 0.4], [2.72, [34, 28, -16, 12, 0.8, 16, 28, 0, -24, 0, 0, 1, 0], 0.2], [3.3, [12, 35, -4, 37, 0.2, 2, 12, 0, -12, 0, 0.4, 1.2, 0], 0.5]];
/* u: seconds into the fight. dust: 0 to 1, how much flying sand hides. Always the same place: the master at 400, the teacher at 548, the jar at 462, the boy next to it.
 * 1.9 the master sees the boy. 2.2 he lets go of his swords. 2.4 he is on his knee. 2.7 he pulls. 2.9 the khopesh hits the jar. 3.4 he lies on his back */
function snbMemory(c, u, t, F, dust) {
  F.sky(c, '#c9c6bd', '#e9e3d4', -330, -120);
  c.fillStyle = '#b7ab96'; c.fillRect(-900, -236, 2800, 180);
  for (let r = 0; r < 5; r++) { strokeLine(c, -900, -200 + r * 30, 1900, -200 + r * 30, '#9c907c', 2); for (let i = 0; i < 64; i++) { const x = -20 + i * 19 + r % 2 * 9, b = Math.sin(t * 2 + i * 2.4 + r) * 0.8, col = ['#8f7f6a', '#d8ccb4', '#7c8790', '#a0705a', '#c3ac7c'][(i * 7 + r * 3) % 5]; blob(c, x, -208 + r * 30 + b, 6, 7, col, 0); blob(c, x, -217 + r * 30 + b, 4, 4.2, (i + r) % 3 ? '#6d5a48' : '#4a3d33', 0); } }
  shape(c, [[-900, -62], [1900, -62], [1900, 0], [-900, 0]], '#cdbfa5', 2); for (let i = 0; i < 26; i++) strokeLine(c, -100 + i * 52, -58, -100 + i * 52, -2, 'rgba(80,66,50,0.28)', 1.6); strokeLine(c, -900, -60, 1900, -60, '#8f816b', 4);
  c.fillStyle = '#e0d2b4'; c.fillRect(-900, -10, 2800, 700); strokeLine(c, -900, -10, 1900, -10, '#b09f80', 2); for (let i = 0; i < 34; i++) strokeLine(c, 60 + i * 137 % 900, 4 + i * 11 % 44, 76 + i * 137 % 900, 4 + i * 11 % 44, 'rgba(120,98,66,0.35)', 2);
  /* the boy's steps */
  const run = part01(u, 0.3, 1.85), bx0 = mix(770, 484, run), pull = ease01(part01(u, 2.66, 2.94)), down = ease01(part01(u, 3, 3.45));
  for (let i = 0; i < 12; i++) { const x = 764 - i * 24; if (x > bx0 + 8) blob(c, x, 5 + i % 2 * 5, 4.4, 1.9, 'rgba(96,74,46,0.6)', 0); }
  const old = (who, o) => { const id = who + 'old', p = F.cast[id] || (F.cast[id] = makePlayer(0, who)); p.look = 1; return F.hero(c, who, { ...o, as: 'old' }); };
  F.shadow(c, 548, 30); old('zhaoyun', { x: 548, f: -1, pose: F.pose(SNB_M2, u) });
  /* the jar */
  const jx = mix(690, 462, 1 - (1 - part01(u, 0, 1.5)) ** 2), hit = u > 2.9;
  if (!hit) snbJar(c, jx, -6, -Math.PI / 2 - (jx - 462) * 0.1, 0.62);
  else { blob(c, 462, 4, 26 * part01(u, 2.9, 3.4), 4.6, 'rgba(84,104,112,0.5)', 0); for (let i = 0; i < 7; i++) { const q = tossed(462, -5, (i - 3) * 1.1, -2.4 - i % 3, (u - 2.9) * 48, 1); at(c, q[0], q[1], i * 1.7 + q[2] * 0.2, () => shape(c, [[-5, -3], [4, -4], [5, 3], [-3, 4]], i === 3 ? '#1f8fb5' : '#c9793c', 1.3)); } }
  /* the boy behind the arms that pull him. Afterwards he kneels by the old man's head */
  const boy = () => { const x = mix(mix(bx0, 429, pull), 318, down), hop = Math.sin(down * Math.PI) * 16; F.man(c, { ...SNB_BOY, x, y: -hop, f: -1, walk: run > 0 && run < 1 ? (770 - bx0) / 0.5 : null, pose: F.pose([[0, [30, 4, 18, 8, 0.28, 2, 10, 0, -10, 0, 0, 0, 0]], [1.8, [26, 32, 20, 35, 0.2, 24, 18, 0, -25, -2, -0.2, 0, 0], 0.2], [2.66, [16, 8, 14, 12, 0.1, 22, 18, 0, -22, -2, -0.2, 0, 0], 0.2], [3.2, [20, 30, 14, 34, 0.35, 24, 12, 0, -25, -2, 0.4, 0, 0], 0.4]], u), mouth: u > 2 && u < 3.4 ? 0.7 : u > 0.3 && u < 2 ? 0.4 : 0 }); };
  if (dust < 1 && u > 0.3) boy();
  F.shadow(c, 400 - down * 64, 30 + down * 30);
  c.save(); c.translate(394, -7 * down); c.rotate(-Math.PI / 2 * down); c.translate(-394, 0);
  old('liubei', { x: 400, pose: F.pose(SNB_M1, u), bare: u > 2.2 });
  c.restore();
  if (u > 2.2) [[430, -96, 432, 5, 0.06, 0], [418, -92, 398, 14, 3.02, 0.06]].forEach(([x0, y0, x1, y1, a, w]) => { const q = part01(u, 2.2 + w, 2.46 + w); snbSword(c, mix(x0, x1, q), mix(y0, y1, q * q), a - (1 - q) * 1.9, 1); });
  if (dust > 0) {
    c.globalAlpha = dust; c.fillStyle = '#ddd2ba'; c.beginPath();
    for (let i = 0; i < 24; i++) { const x = 474 + i * 21, r = (i < 2 ? 26 + i * 8 : 44) + Math.sin(t * 1.3 + i * 1.9) * 4; c.moveTo(x + r, -r * 0.8); c.arc(x, -r * 0.8, r, 0, TAU); }
    c.rect(474, -44, 500, 64); c.fill();
    for (let i = 0; i < 18; i++) { const r = 16 + i % 4 * 6; blob(c, 482 + i * 27, -20 - i * 17 % 36 + Math.sin(t * 1.6 + i) * 4, r, r * 0.7, i % 2 ? 'rgba(240,232,212,0.5)' : 'rgba(190,174,146,0.35)', 0); }
    c.globalAlpha = 1;
  }
  /* long ago: most of the colour is gone */
  c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,0.4)'; c.fillRect(-900, -900, 2900, 1800); c.globalCompositeOperation = 'source-over';
}

/* the Medjay on his block by the gate, with the jar */
function snbSeat(c, x) { blob(c, x, 4, 40, 6, 'rgba(31,26,23,0.24)', 0); shape(c, [[x - 18, 0], [x + 14, 0], [x + 12, -23], [x - 16, -23]], '#c99a72', 2); strokeLine(c, x - 14, -17, x + 10, -17, 'rgba(255,240,214,0.5)', 1.6); }

FILMS.liubei = {
  open: [
    { s: 5.2, cam: [[0, 548, 2.8, 420], [5.2, 520, 1.75, 412]], amb: [['wind', 0.6]], snd: [[1.6, filmTune([[0, 220], [0.7, 233.1], [1.4, 174.6]], 0.09)]],
      draw(c, t, F) {
        snbGrave(c, t, F);
        snbCase(c, 527, -60, 1.36, null, null, t);
        F.shadow(c, 446, 36); snbSword(c, 466, 7, 0.05); snbSword(c, 474, 14, 0.02);
        F.hero(c, 'liubei', { x: 446, bare: 1, pose: [[0, SNB_SEIZA], [2.4, [14, 31, 10, 33, 0.42, 24, -20, -2, -25, -2, 0.4, 0, 0], 1.4]], lid: t > 3.4 });
        snbPetals(c, t);
      } },
    { s: 5.2, cam: [[0, 474, 1.75, 412], [5.2, 462, 1.95, 416]], amb: [['crowd', 0.5]], snd: [[0.65, snbBlades], [3, 'click'], [3.2, 'click'], [3.3, snbGasp]], fade: [0.4, 0.5],
      draw(c, t, F) { snbMemory(c, F.key([[0, 0], [1.5, 1.5], [2.5, 2.1], [3.9, 2.64], [5.2, 2.64]], t), t, F, 1); } },
    { s: 5.2, cam: [[0, 480, 2.8, 436], [5.2, 486, 3, 440]], amb: [['wind', 0.5]], snd: [[1.3, 'click'], [2.6, 'click']],
      say: [[3, 4.9, 'Shinobi', 'You never said why.']],
      draw(c, t, F) {
        snbGrave(c, t, F); F.shadow(c, 450, 36);
        const A = 0.12, one = ease01(part01(t, 0.4, 1.3)), two = ease01(part01(t, 1.8, 2.6)), K = [24, 0, -25, -2], lay = part01(t, 1.35, 1.8);
        /* the hand goes out with a blade, pushes it in, and comes back for the other */
        const px = t < 1.35 ? -37 + one * 37 : mix(0, -37, lay) + two * 37, P = [26 + px * 0.9, 18 + px * 0.1 - Math.sin(lay * Math.PI) * 10, 36, 25, 0.16, 24, ...K, t > 2.9 ? 0.05 : 0.35, 0, 0];
        F.hero(c, 'liubei', { x: 450, bare: 1, dead: 1, pose: t < 2.9 ? P : [[0, P], [2.9, [22, 24, 36, 25, 0.1, 24, ...K, 0.1, 0, 0], 0.6]] });
        snbCase(c, 481, -48, A, one, t > 1.6 ? two : null, t);
        blob(c, 493, -43, 3, 3, INK, 0);
        snbPetals(c, t + 5);
      } },
    { s: 4.6, cam: [[0, 590, 1.9, 420], [4.6, 620, 2.05, 424]], amb: [['crowd', 0.7]], snd: [[0.2, 'step'], [0.8, 'step'], [1.4, 'step'], [2.9, 'horn']], fade: [0.5, 0],
      say: [[1.9, 4.1, 'Clerk', 'The sand is that way.']],
      draw(c, t, F) {
        F.tunnel(c, 700);
        snbHero(c, F, { x: 548, bare: 1, back: [1, 1], pose: [[0, 'still'], [2, [8, 38, -6, 39, 0.02, 0, 7, 0, -7, 0, 0.14, 1, 2], 0.4], [3.2, [8, 38, -6, 39, -0.04, 0, 7, 0, -7, 0, -0.14, 1, 2], 0.5]] });
        const q = F.limp(Math.min(t, 1.8) * 118), go = t < 1.8;
        F.clerk(c, { x: 470 + q, f: go ? 1 : -1, walk: go ? q : null, arms: 0, gait: 1.1, pose: go ? 'tablet' : [[0, 'tablet'], [1.8, [20, 14, -38, 10, 0.06, 1, 6, 0, -6, 0, 0.16, 0, 0], 0.4]] });
        F.tunnelShade(c, 700);
      } },
    { s: 4.6, arena: 'dusk', cam: [[0, 462, 4.4, 444], [1.6, 468, 4.4, 444], [3.2, 500, 1.95, 430], [4.6, 506, 1.85, 428]], amb: [['crowd', 1]], snd: [[0.85, 'step'], [1.9, 'step'], [2.5, 'cheer'], [2.6, 'step']],
      draw(c, t, F) {
        /* one step, a wait, and then the rest */
        const d = F.key([[0, 8], [0.6, 30], [1.7, 30], [3.1, 118], [4.6, 118]], t), x = 396 + d, walk = d < 118 && (t < 0.6 || t > 1.7);
        const wall = () => { const g = c.createLinearGradient(330, 0, 434, 0); g.addColorStop(0, '#1d1410'); g.addColorStop(1, '#33251c'); shape(c, [[-900, -900], [430, -900], [430, 0], [-900, 0]], g, 0); };
        wall(); shape(c, [[-900, 0], [430, 0], [462, 300], [-900, 300]], '#2a1e17', 0); shape(c, [[430, -900], [446, -900], [446, 0], [430, 0]], '#c7a878', 2.2); for (let i = 0; i < 9; i++) strokeLine(c, 430, -24 - i * 26, 446, -24 - i * 26, INK, 1.6);
        if (x > 440) F.shadow(c, x, 30);
        const step = [10, 36, -8, 37, 0.1, 2, 30, 0, -12, 0, 0.2, 0, 0];
        snbHero(c, F, { x, bare: 1, back: [1, 1], walk: walk ? d * 1.1 : null, arms: 3, pose: [[0, 'still'], [0.5, step, 0.3], [1.7, 'still', 0.5], [3.2, [13, 35, -12, 35, -0.06, 0, 11, 0, -11, 0, -0.16, 0, 0], 0.7]] });
        /* what is still inside stays dark */
        c.save(); c.beginPath(); c.rect(-900, -900, 1330, 1500); c.clip(); c.fillStyle = 'rgba(20,13,9,0.55)'; c.fillRect(-900, -900, 1330, 1500); c.restore();
      } },
  ],

  turn: [
    { s: 4.6, arena: 'market', cam: [[0, 440, 1.75, 420], [4.6, 462, 2.15, 428]], amb: [['crowd', 0.25]], snd: [[0.6, 'step'], [1.2, 'step'], [1.8, 'step'], [2.4, 'step'], [3, 'step'], [3.6, 'step']],
      draw(c, t, F) {
        for (let i = 0; i < 6; i++) { const n = t - 0.6 - i * 0.6, x = 270 + i * 28; if (n < 0) continue; const y = 7 + i % 2 * 8; blob(c, x, y, 8, 3.4, '#8a4a2a', 0); blob(c, x - 7, y, 3.4, 2.4, '#8a4a2a', 0); blob(c, x, y + 2, 7, 1.2, 'rgba(255,214,160,0.5)', 0); if (n < 0.7) for (const d of [-1, 0, 1]) blob(c, x + d * (5 + n * 16), y - 4 - n * 14, 4 + n * 7, 3 + n * 6, `rgba(240,196,146,${0.7 * (1 - n / 0.7)})`, 0); }
        snbSeat(c, 520); snbJar(c, 566, -13);
        const j = mdjHero(c, F, { x: 520, bare: 1, band: 1, pose: [[0, 'sit'], [0.6, [17, -2, 20, 30, 0.04, 25, 28, 0, 20, 0, -0.15, 0, 0], 0.5], [1.7, 'sit', 0.6], [3.4, [24, 26, 16, 30, 0.1, 25, 28, 0, 20, 0, -0.1, 0, 0], 0.4]] }), h = j('mh');
        snbCup(c, h[0] + 4, h[1] + 4, 1);
      } },
    { s: 4.6, arena: 'market', cam: [[0, 530, 2.9, 440], [2, 526, 2.9, 440], [4.6, 496, 2.75, 438]], amb: [['crowd', 0.2]], snd: [[0.5, snbWater]],
      say: [[2.5, 4.4, 'Medjay', 'Sit. You walk loudly.']],
      draw(c, t, F) {
        snbSeat(c, 520); const up = t < 2.05, tip = ease01(Math.min(part01(t, 0, 0.5), 1 - part01(t, 1.5, 1.9))), L = [0.1, 25, 28, 0, 20, 0];
        if (!up) snbJar(c, 566, -13);
        const j = mdjHero(c, F, { x: 520, bare: 1, band: 1, dead: 1, pose: [[0, [24, 4, 37, 23, ...L, 0.2, 0, 0]], [0, [25, -6, 37, 23, ...L, 0.25, 0, 0], 0.5], [1.5, [25, 4, 37, 23, ...L, 0.2, 0, 0], 0.4], [1.9, [24, 26, 37, 23, ...L, 0.1, 0, 0], 0.3], [2.1, [24, 26, -38, 10, 0.04, 25, 28, 0, 20, 0, -0.05, 0, 0], 0.6]], mouth: F.talk(t, 2.6, 4) }), h = j('mh'), o = j('oh');
        if (t > 0.5 && t < 1.55) { strokeLine(c, h[0] + 16.5, h[1] + 12, o[0] + 5, o[1] - 5, '#8fd0e6', 3); }
        if (up) snbJar(c, h[0] + 2, h[1] + 8, 0.3 + tip * 1.6);
        snbCup(c, o[0] + (up ? 5 : mix(5, -3, part01(t, 2.1, 2.7))), o[1] + 5, t > 1);
      } },
    { s: 4.6, arena: 'market', cam: [[0, 466, 2.1, 428], [4.6, 456, 2.4, 434]], amb: [['crowd', 0.2]], snd: [[0.3, 'cloth']],
      say: [[1.8, 4.3, 'Shinobi', 'Why did he put them down?']],
      draw(c, t, F) {
        snbSeat(c, 520); snbJar(c, 566, -13);
        const o = mdjHero(c, F, { x: 520, bare: 1, band: 1, pose: [[0, [24, 26, -38, 10, 0.04, 25, 28, 0, 20, 0, -0.05, 0, 0]], [2.6, [24, 28, -38, 11, 0.1, 25, 28, 0, 20, 0, 0.3, 0, 0], 0.7]] })('oh');
        snbCup(c, o[0] - 3, o[1] + 5, 1);
        if (t > 0.15) { F.shadow(c, 420, 30); c.globalAlpha = part01(t, 0.15, 0.6); snbHero(c, F, { x: 420, bare: 1, back: [1 - 0.5 * ease01(part01(t, 0.7, 1.2)), 1], pose: [[0, [-12, -7, -10, 34, 0.14, 8, 18, 0, -18, 0, 0, 0, 0]], [0.7, [-10, -24, -10, 34, 0.1, 6, 17, 0, -17, 0, 0.04, 0, 0], 0.5]] }); c.globalAlpha = 1; }
        puffs(c, 420, -50, part01(t, -0.3, 1.5), 56, '92,84,96');
      } },
    { s: 5.4, cam: [[0, 462, 1.95, 416], [1.6, 462, 1.95, 416], [5.4, 470, 2.25, 436]], amb: [['wind', 0.3]], snd: [[0.4, 'wash'], [2.6, filmTune([[0, 174.6], [0.7, 220], [1.4, 261.6]], 0.09)]], fade: [0.4, 0.4],
      say: [[2.6, 4.8, 'Medjay', 'There was a child.']],
      draw(c, t, F) { snbMemory(c, 2.64, t, F, 1 - ease01(part01(t, 0.5, 2.4))); } },
    { s: 4.8, arena: 'market', cam: [[0, 470, 2.2, 430], [4.8, 470, 1.85, 424]], amb: [['crowd', 0.5]], snd: [[2.3, snbBlades], [2.9, 'horn']],
      say: [[0.6, 2.9, 'Medjay', 'Win, and ask me again.']],
      draw(c, t, F) {
        F.shadow(c, 388); F.shadow(c, 552); blob(c, 470, 5, 12, 3, 'rgba(31,26,23,0.25)', 0); snbCup(c, 470, 5, 1);
        const out = t > 2.35;
        mdjHero(c, F, { x: 552, f: -1, band: 1, pose: [[0, 'still'], [2, [18, -6, 22, 6, -0.1, 4, 16, 0, -16, 0, 0, -1.35, 0], 0.5]], mouth: F.talk(t, 0.7, 2.2) });
        snbHero(c, F, { x: 388, bare: !out, back: out ? [null, null] : [1, 1], pose: [[0, 'still'], [1.8, [-6, -14, -10, -13, 0, 3, 13, 0, -13, 0, 0.05, -1, -1], 0.4], [2.35, SNB_GUARD, 0.3]] });
      } },
  ],

  end: [
    { s: 5, arena: 'night', cam: [[0, 480, 1.9, 424], [5, 520, 2.1, 428]], amb: [['crowd', 0.8]], snd: [[0.2, 'cheer'], [0.6, 'step'], [1.1, 'step'], [1.6, 'step']],
      say: [[2.8, 4.6, 'Shinobi', 'Who was it?']],
      draw(c, t, F) {
        const d = 78 * part01(t, 0.4, 1.9), x = 420 + d; shape(c, [[360, -420], [440, -420], [560, 14], [280, 14]], 'rgba(255,224,150,0.16)', 0); blob(c, 420, 8, 140, 16, 'rgba(255,224,150,0.3)', 0);
        F.shadow(c, 594); F.shadow(c, x);
        mdjHero(c, F, { x: 594, f: -1, bare: 1, band: 1, pose: 'still' });
        const j = snbHero(c, F, { x, bare: 1, back: [1, 1], walk: d > 0 && d < 78 ? d : null, arms: 2, pose: [[0, [17, 32, -8, 37, 0.14, 1, 9, 0, -9, 0, 0.4, 0, 0]], [1.9, [17, 32, -8, 37, 0.02, 0, 9, 0, -9, 0, 0, 0, 0], 0.3]] }), h = j('mh');
        snbLaurel(c, h[0] + 2, h[1] + 13, 13, Math.sin(t * 2) * 0.06);
      } },
    { s: 5, arena: 'night', cam: [[0, 552, 2.6, 436], [5, 562, 2.85, 442]], snd: [[0.8, 'cloth'], [3.2, filmTune([[0, 220], [0.8, 261.6]], 0.08)]],
      say: [[1, 3, 'Medjay', 'About this tall.']],
      draw(c, t, F) {
        F.shadow(c, 594); F.shadow(c, 498);
        const h = snbHero(c, F, { x: 498, bare: 1, back: [1, 1], pose: [17, 32, -8, 37, 0.02, 0, 9, 0, -9, 0, mix(0.3, 0, ease01(part01(t, 2.9, 3.4))), 0, 0] })('mh');
        snbLaurel(c, h[0] + 2, h[1] + 13, 13);
        /* the hand stays level with the top of a small head, then goes to his own chest */
        mdjHero(c, F, { x: 594, f: -1, bare: 1, band: 1, pose: [[0, 'still'], [0.5, [27, 31, -6, 38, 0.06, 0, 7, 0, -7, 0, 0.35, 0, 0], 0.6], [3, [8, 12, -6, 38, 0, 0, 7, 0, -7, 0, 0.05, 0, 0], 0.7]], mouth: F.talk(t, 1.1, 2.2), palm: t > 0.9 && t < 3.1 });
      } },
    { s: 4.2, arena: 'night', cam: [[0, 530, 2.3, 430], [4.2, 530, 2.2, 430]], snd: [[1.3, snbDrum]],
      draw(c, t, F) {
        F.shadow(c, 594); F.shadow(c, 480);
        mdjHero(c, F, { x: 594, f: -1, bare: 1, band: 1, pose: [[0, [8, 12, -6, 38, 0, 0, 7, 0, -7, 0, 0.05, 0, 0]], [2.6, [8, 12, -6, 38, 0.16, 0, 7, 0, -7, 0, 0.35, 0, 0], 0.8]] });
        const h = snbHero(c, F, { x: 480, bare: 1, back: [1, 1], pose: [[0, [17, 32, -8, 37, 0.02, 0, 9, 0, -9, 0, 0, 0, 0]], [0.4, [4, 40, 0, 39, 1.32, 2, 7, 0, -7, 0, 0.1, 0, 0], 1]], lid: t > 1.2 })('mh');
        snbLaurel(c, h[0] + 2, h[1] + 13, 13);
      } },
    { s: 4.4, cam: [[0, 366, 2.4, 404], [4.4, 356, 2.65, 412]], amb: [['wind', 0.3]], snd: [[0.6, 'cloth'], [1.4, 'cloth']],
      say: [[1.8, 4.1, 'Clerk', 'Your master gave you his place.']],
      draw(c, t, F) {
        F.rail(c, t, 'liubei'); const X = F.railX('liubei'), on = t > 1.4;
        F.clerk(c, { x: X + 78, f: -1, pose: [[0, 'tablet'], [1, [22, 14, 18, 20, 0.46, 3, 8, 0, -8, 0, 0.1, 0, 0], 0.8]] });
        if (on) F.tied(c, X, t);
        const j = F.hero(c, 'liubei', { x: X - 46, bare: 1, pose: [[0, [30, 12, 24, 18, 0.14, 1, 9, 0, -9, 0, 0.3, 0, 0]], [0.5, [41, 22, 34, 22, 0.2, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.5], [2, [12, 37, -3, 39, 0.02, 1, 9, 0, -9, 0, 0.02, 0, 0], 0.7]] });
        if (!on) { const h = j('mh'); F.strip(c, h[0], h[1], Math.PI / 2, 30, t, 8); }
      } },
    { s: 7.4, cam: [[0, 520, 2.75, 436], [3, 516, 2.7, 432], [7.4, 510, 1.8, 414]], amb: [['wind', 0.4]], snd: [[0.9, 'click'], [2, 'clink'], [3.5, 'cloth'], [4.2, filmTune([[0, 174.6], [0.6, 220], [1.2, 261.6], [1.8, 293.7], [2.5, 349.2]], 0.1)]], fade: [0.5, 1.2],
      draw(c, t, F) {
        snbGrave(c, t, F, 0.15 + 0.85 * ease01(part01(t, 3, 5.5))); F.shadow(c, 486, 34);
        const K = [24, 18, 0, -25, -2], open = t > 3.75, rest = [14, 32, 10, 34, 0.06, ...K, 0.12, 0, 0];
        const j = snbHero(c, F, { x: 486, bare: 1, open, pose: [[0, [28, 24, 12, 33, 0.2, ...K, 0.3, 0, 0]], [0.3, [24, 36, 12, 33, 0.5, ...K, 0.2, 0, 0], 0.6], [1, [8, 34, 14, 30, 0.2, ...K, 0.3, 0, 0], 0.3], [1.35, [34, 27, 14, 30, 0.5, ...K, 0.2, 0, 0], 0.6], [2.1, rest, 0.6], [2.9, [7, -18, 1, -19, 0.02, ...K, 0.2, 0, 0], 0.5], [3.45, [-9, -8, -12, -6, 0.02, ...K, 0.05, 0, 0], 0.35], [4, rest, 0.7]], lid: t > 4.4 && t < 5.2 }), h = j('mh');
        if (t < 0.9) snbLeaf(c, h[0] + 6, h[1] - 1, -0.2); else snbLeaf(c, 533, -25, -0.06);
        if (t > 1.15 && t < 1.95) snbCup(c, h[0] + 4, h[1] + 5, 1); else if (t >= 1.95) snbCup(c, 548, -23, 1); else snbCup(c, 494, 10, 1);
        snbPetals(c, t);
      } },
  ],
};
