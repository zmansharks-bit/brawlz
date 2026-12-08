/* The Centurion: Glory of the Legion. His fourth games, every morning. He knows how the Clerk walks, and from where.
 * Lucius is drawn here too (caoLucius), for the big ending in finale.js */

/* ---- him, his things ---- */
function caoHelmet(c, x, y, a, o = {}) {
  const R = 11, w = CHAR.caocao.wear, ol = n => { c.strokeStyle = INK; c.lineWidth = n; c.stroke(); };
  c.save(); c.translate(x, y); c.scale(o.f || 1, 1); c.rotate(a); c.scale(o.k || 1, o.k || 1);
  if (!o.plain) {
    c.beginPath(); c.moveTo(9, -R + 0.5); c.quadraticCurveTo(3, -R - 17, -13, -R - 9); c.lineTo(-16, -R + 4); c.quadraticCurveTo(-6, -R - 3, 6, -R + 1.5); c.closePath(); c.fillStyle = w.crest; c.fill(); ol(1.2);
    c.strokeStyle = w.crestLine; c.lineWidth = 0.9; for (let i = 0; i < 6; i++) { const t = i / 5; c.beginPath(); c.moveTo(6 - t * 15, -R + 1 - Math.sin(t * 2.6) * 2.5); c.lineTo(4 - t * 17, -R - 8 - Math.sin(t * 2.2) * 3); c.stroke(); }
  }
  c.fillStyle = o.plain ? '#8f958f' : '#aab1ba';
  c.beginPath(); c.moveTo(-R - 1.6, -2.2); c.quadraticCurveTo(-R - 0.6, -R - 3.4, 0, -R - 2.2); c.quadraticCurveTo(R + 1, -R - 1.6, R + 2.4, -3.6); c.closePath(); c.fill(); ol(1.4);
  c.beginPath(); c.moveTo(-R - 1.6, -2.2); c.lineTo(-R - 5.5, 4.5); c.lineTo(-R + 2, 3.4); c.closePath(); c.fill(); ol(1.2);
  c.beginPath(); c.moveTo(-5.5, -2.6); c.lineTo(1.2, -2.8); c.lineTo(0.4, 6.6); c.quadraticCurveTo(-3.2, 9.6, -6.4, 5.6); c.closePath(); c.fill(); ol(1.2);
  strokeLine(c, -R - 1.6, -2.6, R + 3.2, -3.9, o.plain ? '#6f6a5c' : '#d9ae3c', 2.4);
  if (o.plain) blob(c, 0, -R - 3.6, 2.4, 2.4, '#8f958f', 1.2);
  c.restore();
}
/* his sword in its sheath, hanging from x, y. belt: the belt it is on as well */
function caoSheath(c, x, y, a, belt) {
  at(c, x, y, a, () => {
    if (belt) { c.beginPath(); c.ellipse(0, 10, 8, 12, 0, 0, TAU); c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); c.strokeStyle = '#d9ae3c'; c.lineWidth = 2.8; c.stroke(); c.translate(6, 18); }
    strokeLine(c, 0, -13, 0, 0, INK, 5); strokeLine(c, 0, -12, 0, 0, '#f3ead2', 2.6); blob(c, 0, -14, 3.6, 3.2, '#d9ae3c', 1.3);
    shape(c, [[-4.4, 0], [4.4, 0], [3.8, 29], [0, 36], [-3.8, 29]], '#8a2a22', 1.6); shape(c, [[-5.6, -2], [5.6, -2], [5, 3], [-5, 3]], '#d9ae3c', 1.2); strokeLine(c, -4, 16, 4, 16, '#d9ae3c', 2);
  });
}
function caoSandal(c, x, y, f, k = 1) {
  c.save(); c.translate(x, y); c.scale(f * k, k);
  strokeLine(c, -4.4, 0.4, 8.4, 0.4, INK, 4.4); strokeLine(c, -4, 0.2, 8, 0.2, '#a3683a', 2.2);
  for (const [a, b, d, e] of [[-2.6, -3, 3.4, -3.6], [-2.8, -7, 2.6, -7.6], [-2.6, -11, 2.6, -11.6]]) strokeLine(c, a, b, d, e, '#a3683a', 1.7);
  c.restore();
}
/* The Centurion with his sandals on, and the sword at his belt when his hands are empty. Takes what F.hero takes, and:
 * head 1: no helmet, 2: the helmet sits at the angle hat. feet 0: no sandals. sheath 0: no sword */
function caoMan(c, F, o) {
  let j; const f = o.f || 1, k = o.k || 1;
  if (o.head) {
    c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip(); j = F.hero(c, 'caocao', o); c.restore();
    const h = j('hd'), tilt = F.pose(o.pose || 'stand', F.t)[10];
    c.save(); c.beginPath(); c.rect(-3000, -3000, 8000, 6000); c.save(); c.translate(h[0], h[1]); c.scale(f * k, k); c.rotate(tilt); c.rect(-32, -40, 56, 51); c.restore(); c.clip('evenodd'); F.hero(c, 'caocao', o); c.restore();
    c.save(); c.translate(h[0], h[1]); c.scale(f * k, k); c.rotate(tilt);
    blob(c, 0, 0, 11, 11, PAPER_LIGHT, 3);
    c.beginPath(); c.arc(0, 0, 11.4, Math.PI * 0.92, Math.PI * 1.74); c.quadraticCurveTo(-1, -6, -7, -2); c.lineTo(-9, 4); c.closePath(); c.fillStyle = '#7d766c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
    if (o.lid) strokeLine(c, 3.2, 0, 7, 0.4, INK, 1.5); else blob(c, 5, -0.5, 1.7, 1.7, INK, 0);
    strokeLine(c, 2.6, -4.6, 8, -3.8, '#7d766c', 1.6); F.mouth(c, o.mouth);
    if (o.head === 2) caoHelmet(c, 0, -1.5, o.hat || 0);
    c.restore();
    for (const [e, w] of [['me', 'mh']]) { const s = j('sh'), b = j(e), q = j(w); c.strokeStyle = INK; c.lineWidth = 4.6 * k; c.beginPath(); c.moveTo(...s); c.lineTo(...b); c.lineTo(...q); c.stroke(); blob(c, q[0], q[1], 3.2 * k, 3.2 * k, INK, 0); }
  } else j = F.hero(c, 'caocao', o);
  if (o.feet !== 0) for (const n of ['fb', 'ff']) caoSandal(c, ...j(n), f, k);
  if (o.bare && o.sheath !== 0) { const h = j('hip'); caoSheath(c, h[0] + 3 * f, h[1] + 2, 0.5 * f); }
  return j;
}
/* a wreath of gold leaves, seen a little from above. part 1: only the front half (it is on somebody's head) */
function caoLaurel(c, x, y, a = 0, k = 1, part = 0) {
  at(c, x, y, a, () => {
    c.scale(k, k);
    for (const back of part ? [0] : [1, 0]) {
      const s0 = back ? Math.PI : 0;
      c.beginPath(); c.ellipse(0, 0, 13, 5.4, 0, s0, s0 + Math.PI); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); c.strokeStyle = back ? '#a9781c' : '#d9a52c'; c.lineWidth = 2; c.stroke();
      for (let i = 0; i < 8; i++) { const u = s0 + (i + 0.5) / 8 * Math.PI, lx = Math.cos(u) * 13, ly = Math.sin(u) * 5.4, d = lx < 0 ? -1 : 1; at(c, lx, ly, d * (i % 2 ? -0.95 : 0.5) + (d < 0 ? Math.PI : 0), () => blob(c, 3, 0, 4.8, 2.1, back ? '#c48f22' : i % 2 ? '#ffdc6e' : '#efbc3c', 1.1)); }
    }
  });
}
/* his strip, folded square */
function caoSquare(c, x, y) { c.fillStyle = '#f4ecd8'; c.strokeStyle = INK; c.lineWidth = 1.4; c.fillRect(x - 6, y - 6, 12, 12); c.strokeRect(x - 6, y - 6, 12, 12); c.fillStyle = '#b3261e'; c.fillRect(x - 1.8, y - 6, 3.6, 12); strokeLine(c, x - 6, y, x + 6, y, 'rgba(31,26,23,0.35)', 0.9); }

/* ---- Lucius: a mop of light brown hair that stands up, freckles, a small ear ---- */
const LUCIUS = { cloth: '#a8483a', belt: '#5c3a22', hair: '#b9783a', k: 0.9 };
/* robe 1: in the Clerk's robe with the hood down. off 0 to 1: the hood comes down. helm: a recruit's helmet too big for him, that much up in the air */
function caoLucius(c, F, o) {
  const p = { ...LUCIUS, ...(o.robe ? { cloth: '#85817a', belt: '#5d564c' } : {}), ...o }, f = p.f || 1, k = p.k, tilt = F.pose(p.pose || 'stand', F.t)[10];
  if (o.off != null && o.off <= 0) return F.clerk(c, { ...p, hair: undefined });
  const j = F.man(c, p), h = j('hd');
  c.save(); c.translate(h[0], h[1]); c.scale(f * k, k); c.rotate(tilt); c.lineCap = c.lineJoin = 'round';
  /* a mop that will not lie down */
  c.beginPath(); c.moveTo(-9.5, 6); c.quadraticCurveTo(-16, 3, -13, -3); c.quadraticCurveTo(-17, -8, -10.5, -11); c.quadraticCurveTo(-10, -16, -4.5, -14); if (o.helm == null) c.quadraticCurveTo(-5, -20, 1.5, -21); c.quadraticCurveTo(-1, -17, 1, -14.6); c.quadraticCurveTo(7, -16.5, 9, -11); c.quadraticCurveTo(13.5, -9, 11, -3.6); c.quadraticCurveTo(8.6, -7.4, 5.6, -5.4); c.quadraticCurveTo(3.4, -8, 0.4, -4.6); c.quadraticCurveTo(-3, -7, -4.8, -1.6); c.quadraticCurveTo(-8, 0, -9.5, 6); c.closePath();
  c.fillStyle = p.hair; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke();
  blob(c, -6.2, 2.6, 2.3, 3, PAPER_LIGHT, 1.1);
  for (const [x, y] of [[3, 3.6], [5.4, 4.4], [7.6, 3.2]]) blob(c, x, y, 0.75, 0.75, '#c07a3e', 0);
  if (o.helm != null) caoHelmet(c, -1.5, -3.5 - o.helm, -0.16 - o.helm * 0.02, { plain: 1, k: 1.16 });
  if (o.robe) {
    /* the hood: over his face, and then a fold round the neck */
    const q = ease01(clamp(o.off ?? 1, 0, 1));
    c.save(); c.translate(-7, 13); c.rotate(-1.5 * q); c.scale(1, 1 - 0.45 * q); c.globalAlpha = 1;
    c.beginPath(); c.moveTo(-4, 3); c.quadraticCurveTo(-12, -20, 0, -28); c.quadraticCurveTo(8 - 4 * q, -31, 11 - 8 * q, -24); c.quadraticCurveTo(-1, -14, 4, 2); c.closePath(); c.fillStyle = p.cloth; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.restore();
    strokeLine(c, -7, 14, 6, 14.6, INK, 6.4); strokeLine(c, -7, 14, 6, 14.6, '#9a958c', 3.6);
  }
  c.restore();
  return j;
}

/* ---- the front row ---- */
const CAO_MAN = 560, CAO_TOGA = ['#5d7d9c', '#e9d9ae', '#b3563c', '#6f9a3c', '#8a6a9c', '#c99a3c'], CAO_HAIR = ['#3a2a1c', '#8a4a26', '#2a1c14', '#b98a3c'];
function caoMelon(c, x, y) { blob(c, x, y, 13, 11, '#6f9a3c', 1.8); for (const d of [-7, 0, 7]) { c.strokeStyle = '#4a6f26'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(x, y, Math.abs(d) + 0.5, 10, 0, d < 0 ? Math.PI / 2 : -Math.PI / 2, d < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); } }
function caoSplat(c, x, y, n) {
  blob(c, x, y + 2, 25, 4, '#e0474a', 0);
  for (const d of [-1, 1]) at(c, x + d * 13, y, d * 0.5, () => { c.beginPath(); c.arc(0, 0, 11, Math.PI, TAU); c.closePath(); c.fillStyle = '#e0474a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 11, Math.PI, TAU); c.stroke(); c.strokeStyle = '#6f9a3c'; c.lineWidth = 3; c.stroke(); for (const q of [-5, 0, 5]) blob(c, q, -4, 1, 1.5, INK, 0); });
  for (let i = 0; i < 8; i++) { const q = tossed(x, y - 4, (i - 3.5) * 1.1, -3 - i % 3, n, -y); if (q[2] < 26) blob(c, q[0], q[1], 2.2, 1.9, '#e0474a', 0); }
}
/* The sand, the wall and the first rows at noon. drop: the second the man lets go of his melon. empty: he is the only one there. hush: the second they all go quiet */
function caoFront(c, t, F, drop, empty, hush = 99) {
  F.sky(c, '#e3d3ad', '#d3bf93', -420, -100);
  for (let r = 0; r < 4; r++) {
    const y = -324 + r * 46; c.fillStyle = r % 2 ? '#cdb78b' : '#dac69b'; c.fillRect(-900, y, 3000, 46); strokeLine(c, -900, y, 2100, y, 'rgba(90,64,40,0.4)', 1.6);
    if (!empty) for (let i = -8; i < 46; i++) { const x = i * 27 + r % 2 * 13, u = Math.sin(t * 5 + i * 2.3 + r) * 1.6; blob(c, x, y + 30 + u, 9, 14, CAO_TOGA[(i * 5 + r * 3 + 60) % 6], 0); blob(c, x, y + 12 + u, 5.6, 6, ['#d9a679', '#b98259', '#8f5f3e'][(i * 7 + r + 70) % 3], 0); blob(c, x, y + 9 + u, 5.6, 3.6, CAO_HAIR[(i + r + 12) % 4], 0); }
  }
  c.fillStyle = 'rgba(226,210,172,0.36)'; c.fillRect(-900, -324, 3000, 190);
  const held = t < drop, n = t - drop, fan = (x, i, l, r, shout) => { c.save(); c.translate(x, -142); c.scale(1.3, 1.3); drawFan(c, 0, 0, CAO_TOGA[(i * 5 + 60) % 6], CAO_HAIR[(i + 8) % 4], l, r, shout); c.restore(); };
  if (!empty) for (let i = -4; i < 17; i++) { if (i === 6) continue; const x = CAO_MAN + (i - 6) * 54 + Math.sign(i - 6) * 12, u = Math.sin(t * 6 + i * 1.9) * 0.3, q = ease01(part01(t, hush, hush + 0.5)), a = mix(0.1 + i % 3 * 0.16, 2.7, q); fan(x, i, -a + u * (1 - q), a + u * (1 - q), q < 0.5 && (i + Math.floor(t * 2)) % 3 === 0); }
  fan(CAO_MAN, 2, held ? -2.5 : -0.75, held ? 2.5 : 0.75, !held && n < 1.6);
  /* wall, red cloths, sand */
  shape(c, [[-900, -138], [2100, -138], [2100, -10], [-900, -10]], '#eadcb9', 0); for (let r = 0; r < 3; r++) for (let i = -10; i < 24; i++) { c.strokeStyle = 'rgba(90,64,40,0.2)'; c.lineWidth = 1.6; c.strokeRect(i * 78 + r % 2 * 39, -127 + r * 39, 78, 39); }
  shape(c, [[-900, -144], [2100, -144], [2100, -132], [-900, -132]], '#f8efd8', 2);
  for (const x of [170, 330, 650, 810]) { shape(c, [[x - 20, -132], [x + 20, -132], [x + 20, -76], [x, -87], [x - 20, -76]], '#a8322a', 1.8); c.strokeStyle = '#e0b040'; c.lineWidth = 3; c.beginPath(); c.arc(x, -110, 8, 0, TAU); c.stroke(); }
  c.fillStyle = '#ecd7a6'; c.fillRect(-900, -10, 3000, 700); c.fillStyle = 'rgba(120,86,44,0.2)'; c.fillRect(-900, -10, 3000, 7);
  for (let i = 0; i < 30; i++) blob(c, i * 67 % 1300 - 100, 12 + i * 29 % 60, 6, 1.4, 'rgba(150,112,60,0.3)', 0);
  const y = Math.min(-8, -154 + 700 * Math.max(0, n) ** 2);
  if (y < -8) caoMelon(c, CAO_MAN, y); else caoSplat(c, CAO_MAN, -6, (n - 0.456) * 48);
}

/* every morning: sandals, belt, helmet, bow. u: how far it is, 0 to 6 */
function caoMorning(c, u, F) {
  c.fillStyle = '#cbb48a'; c.fillRect(-900, -900, 3000, 900); c.fillStyle = '#9c5a3e'; c.fillRect(-900, -52, 3000, 52); strokeLine(c, -900, -52, 2100, -52, '#6f3a28', 3);
  c.fillStyle = '#8b7355'; c.fillRect(-900, 0, 3000, 700); strokeLine(c, -900, 0, 2100, 0, INK, 2); for (let i = -6; i < 16; i++) strokeLine(c, i * 90 + 30, 0, i * 110 - 60, 200, 'rgba(50,34,22,0.35)', 2);
  /* morning light from a small window */
  shape(c, [[262, -196], [316, -196], [316, -138], [262, -138]], '#fdf3d0', 3); strokeLine(c, 289, -196, 289, -138, '#6b4a2a', 4); strokeLine(c, 262, -167, 316, -167, '#6b4a2a', 4);
  shape(c, [[262, -138], [316, -138], [520, 60], [380, 60]], 'rgba(255,240,190,0.2)', 0);
  /* the door, three hooks, one laurel */
  shape(c, [[694, 0], [694, -160], [770, -160], [770, 0]], '#f6e6b4', 4); shape(c, [[684, 0], [684, -170], [694, -170], [694, 0]], '#6b4a2a', 2);
  shape(c, [[534, -190], [662, -190], [662, -178], [534, -178]], '#6b4a2a', 2); for (const x of [556, 598, 640]) { c.strokeStyle = INK; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x, -184); c.lineTo(x, -172); c.arc(x + 4, -172, 4, Math.PI, 0, true); c.stroke(); }
  at(c, 558, -156, Math.PI / 2, () => caoLaurel(c, 0, 0, 0, 1.1));
  /* peg, table, stool */
  if (u < 2) caoSheath(c, 478, -122, 0, 1); blob(c, 478, -124, 3.4, 3.4, '#6b4a2a', 1.6);
  shape(c, [[488, -58], [536, -58], [536, -51], [488, -51]], '#a0622c', 2); for (const x of [492, 526]) shape(c, [[x, -51], [x + 6, -51], [x + 6, 0], [x, 0]], '#7a4d2a', 1.8);
  if (u < 3.2) caoHelmet(c, 508, -67, 0);
  const w = part01(u, 2.2, 3.7), d = 96 * w, q = F.limp(d) / F.limp(96) * 96;
  F.clerk(c, { x: 704 - q, f: -1, walk: w > 0 && w < 1 ? q : null, arms: 0, pose: F.pose([[0, 'tablet'], [4, [20, 20, 16, 25, 0.5, 4, 7, 0, -7, 0, 0.4, 0, 0], 0.4], [4.9, 'tablet', 0.5]], u) });
  const on = u > 3.9, P = F.pose([[0, [13, 33, -11, 34, 0.05, 0, 9, 0, -9, 0, 0, 0, 0]], [0.1, [32, 32, 30, 34, 0.72, 5, 24, -19, -8, 0, 0.1, 0, 0], 0.4], [1.2, [13, 33, -11, 34, 0.02, 0, 10, 0, -9, 0, 0, 0, 0], 0.4], [1.6, [36, -12, -11, 34, 0.06, 0, 10, 0, -9, 0, -0.1, 0, 0], 0.35], [2.05, [9, 33, 6, 35, 0.02, 0, 10, 0, -9, 0, 0.3, 0, 0], 0.35], [2.7, [40, 20, 36, 22, 0.24, 2, 12, 0, -9, 0, 0.16, 0, 0], 0.4], [3.25, [10, -26, 6, -25, 0, 0, 10, 0, -9, 0, 0.1, 0, 0], 0.55], [4, [8, 38, -6, 39, 0, -1, 6, 0, -6, 0, 0, 0, 0], 0.35]], u);
  const j = caoMan(c, F, { x: 442, bare: 1, dead: 1, head: on ? 0 : 1, feet: u > 1 ? 1 : 0, sheath: u > 2.4 ? 1 : 0, pose: P }), h = j('mh');
  if (u > 2 && u <= 2.4) caoSheath(c, h[0], h[1], 0, 1);
  if (u >= 3.2 && !on) caoHelmet(c, h[0] - 2, h[1] - 5, 0);
  shape(c, [[458, -19], [486, -19], [486, -14], [458, -14]], '#b07a44', 1.8); for (const x of [461, 479]) shape(c, [[x, -14], [x + 4, -14], [x + 4, 4], [x, 4]], '#7a4d2a', 1.6);
}
/* out he marches, sword at the shoulder, and the man drops his melon */
const CAO_MARCH = [15, 12, -7, 36, 0, -1, 7, 0, -6, 0, 0, -1.4, 2];
function caoMarch(c, t, F) { caoFront(c, t, F, 2.1); const x = 336 + t * 66; F.shadow(c, x); caoMan(c, F, { x, walk: x - 336, arms: 0, pose: CAO_MARCH }); }

/* the Reveler sits on the sand */
const CAO_REV = [26, 24, -22, 40, -0.16, 40, 46, 0, 30, 0, 0.04, 0, 0], CAO_KNEEL = [24, 22, 18, 26, 0.12, 25, 18, 0, -22, 0, 0.2, 0, 0], CAO_SIT = [26, 22, 22, 25, 0.16, 41, 46, 0, 32, 0, 0.4, 0, 0];
const caoNail = (c, x, y, a = 0) => at(c, x, y, a, () => { strokeLine(c, -5, 0, 10, 0, INK, 3.4); strokeLine(c, -5, 0, 8, 0, '#b9bec4', 1.6); strokeLine(c, -5, -3, -5, 3, INK, 2.8); });

FILMS.caocao = {
  open: [
    { s: 6, cam: [[0, 518, 1.88, 428]], amb: [['wind', 0.15]], snd: [[1, 'click'], [2.4, 'click'], [3.9, 'click']], say: [[4.1, 5.9, 'Clerk', 'Your fourth games, Centurion.']],
      draw(c, t, F) { caoMorning(c, t, F); } },
    { s: 4, cam: [[0, 440, 1.6, 412], [4, 530, 1.6, 412]], amb: [['crowd', 1]], snd: [[0.1, 'cheer'], [0.4, 'boot'], [0.83, 'boot'], [1.26, 'boot'], [1.7, 'boot'], [2.13, 'boot'], [2.55, 'splat'], [2.99, 'boot'], [3.42, 'boot']],
      draw(c, t, F) { caoMarch(c, t, F); } },
    { s: 3.6, cam: [[0, 518, 1.88, 428]], amb: [['wind', 0.15]], snd: [[0.6, 'click'], [1.43, 'click'], [2.32, 'click']], say: [[2.2, 3.55, 'Clerk', 'Your fourth games, Centurion.']],
      draw(c, t, F) { caoMorning(c, t * 1.68, F); } },
    { s: 3.2, cam: [[0, 453, 1.6, 412], [3.2, 526, 1.6, 412]], amb: [['crowd', 1]], snd: [[0.05, 'boot'], [0.48, 'boot'], [0.91, 'boot'], [1.35, 'boot'], [1.78, 'boot'], [1.97, 'splat'], [2.6, 'boot']],
      draw(c, t, F) { caoMarch(c, t + 0.6, F); } },
    { s: 6.4, cam: [[0, 470, 1.6, 412], [2, 500, 1.7, 416], [3.4, 504, 1.72, 416], [6.4, 506, 1.95, 436]], amb: [['crowd', 0.35]], snd: [[0.2, 'boot'], [0.63, 'boot'], [1.06, 'boot'], [1.5, 'boot'], [3.35, 'splat'], [4.1, 'horn']], fade: [0, 1],
      draw(c, t, F) {
        /* this time he stops first, and waits for it */
        caoFront(c, t, F, 2.9, 0, 1.5); const d = 66 * Math.min(t, 1.55), x = 370 + d; F.shadow(c, x);
        const up = [15, 13, -7, 37, -0.06, -1, 7, 0, -7, 0, -0.5, -1.4, 2], dn = [15, 13, -7, 37, 0.06, 0, 7, 0, -7, 0, 0.4, -1.4, 2];
        caoMan(c, F, { x, walk: t < 1.55 ? d : null, arms: 0, pose: [[0, CAO_MARCH], [1.7, up, 0.5], [3.1, dn, 0.3], [4.8, up, 0.8]] });
      } },
  ],

  turn: [
    { s: 4.6, arena: 'market', cam: [[0, 480, 1.85, 440], [4.6, 490, 2.05, 440]], amb: [['fire', 0.4]], snd: [[0.2, 'step'], [0.7, 'step'], [1.2, 'step']], say: [[2, 3.9, 'Centurion', 'That is mine.']],
      draw(c, t, F) {
        const d = 78 * part01(t, 0, 1.4), x = 362 + d; F.shadow(c, 556, 40); F.shadow(c, x);
        const j = F.hero(c, 'drunkfei', { x: 556, f: -1, bare: 1, pose: [[0, CAO_REV], [2.4, [24, 22, -22, 40, -0.2, 40, 46, 0, 30, 0, -0.24, 0, 0], 0.5]], mouth: 0.15 }), h = j('hd');
        caoLaurel(c, h[0] + 1, h[1] - 12, -0.34 + Math.sin(t * 1.7) * 0.04, 1.15, 1);
        caoMan(c, F, { x, bare: 1, walk: d < 78 && t > 0 ? d : null, arms: 3, pose: [[0, [10, 37, -6, 38, 0.03, 0, 8, 0, -8, 0, 0.1, 0, 0]], [1.5, [37, 20, -6, 38, 0.12, 1, 12, 0, -10, 0, 0.3, 0, 0], 0.5]], mouth: F.talk(t, 2, 2.9) });
      } },
    { s: 4.6, arena: 'market', cam: [[0, 500, 2.5, 432], [4.6, 504, 2.75, 430]], amb: [['fire', 0.4]], snd: [[0.8, 'clink'], [3.6, 'clink']], say: [[1, 3.8, 'Reveler', 'Mark it. So you know tomorrow.']],
      draw(c, t, F) {
        F.shadow(c, 556, 40); F.shadow(c, 452, 34);
        const j = F.hero(c, 'drunkfei', { x: 556, f: -1, bare: 1, pose: [[0, [12, -14, 10, 20, -0.1, 40, 46, 0, 30, 0, 0, 0, 0]], [0.2, [41, 4, 34, 18, 0.06, 40, 46, 0, 30, 0, 0, 0, 0], 0.7]], mouth: F.talk(t, 1, 2.6) }), h = j('mh'), n = j('oh'), got = t > 3.6;
        const m = caoMan(c, F, { x: 452, bare: 1, sheath: 0, pose: [[0, CAO_KNEEL], [2.9, [39, 14, 34, 22, 0.24, 25, 18, 0, -22, 0, 0.1, 0, 0], 0.6], [3.7, CAO_KNEEL, 0.7]] });
        const a = got ? m('mh') : h, b = got ? m('oh') : n; caoLaurel(c, a[0] + (got ? 5 : -5), a[1], 0.1, 1.2); caoNail(c, b[0], b[1], got ? -0.6 : Math.PI - 0.5);
      } },
    { s: 4.4, arena: 'market', cam: [[0, 486, 2.8, 428], [4.4, 484, 3.1, 428]], snd: [[1.5, 'pen']],
      draw(c, t, F) {
        F.shadow(c, 556, 40); F.shadow(c, 452, 34);
        F.hero(c, 'drunkfei', { x: 560, f: -1, bare: 1, pose: CAO_REV });
        /* the laurel in one hand, the nail in the other. One scratch. Then he turns it round */
        const s = t > 1.5 && t < 2 ? (t - 1.5) * 14 : t >= 2 ? 7 : 0;
        const m = caoMan(c, F, { x: 452, bare: 1, sheath: 0, pose: [[0, CAO_KNEEL], [0.1, [24, 15, 31, 17, 0.14, 25, 18, 0, -22, 0, 0.3, 0, 0], 0.4], [2.3, [30, 8, 34, 10, 0.1, 25, 18, 0, -22, 0, 0.24, 0, 0], 0.5], [3.1, [26, 2, 32, 4, 0.2, 25, 18, 0, -22, 0, 0.34, 0, 0], 0.7]] }), b = m('oh'), a = m('mh');
        caoLaurel(c, b[0] + 4, b[1], 0.1 + (t > 2.5 ? Math.sin((t - 2.5) * 1.5) * 0.5 : 0), 1.3); caoNail(c, a[0], a[1] + s * 0.5, -0.5);
      } },
    { s: 5, cam: [[0, 480, 1.02, 262], [1.2, 480, 1.1, 272], [5, 484, 3, 640]], snd: [[2.2, filmTune([[0, 110]], 0.1)]],
      draw(c, t, F) {
        /* the inside of it */
        F.sky(c, '#5e3026', '#2c1a16', -300, 300);
        const X = 480, RX = 330, RY = 120, H = 92, leaf = (u, y, s, col) => at(c, X + Math.cos(u) * RX, y + Math.sin(u) * RY, u + 1.2 * s, () => { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(30, -22, 66, 0); c.quadraticCurveTo(30, 22, 0, 0); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.stroke(); strokeLine(c, 6, 0, 54, 0, 'rgba(110,70,10,0.5)', 1.6); });
        for (let i = 0; i < 25; i++) { const u = Math.PI * (1 + i / 24); leaf(u, -50, i % 2 ? 0.5 : -0.5, i % 2 ? '#d9a52c' : '#efbc3c'); }
        const wall = () => { c.beginPath(); c.ellipse(X, -50, RX, RY, 0, Math.PI, TAU); c.lineTo(X + RX, -50 + H); c.ellipse(X, -50 + H, RX, RY, 0, TAU, Math.PI, true); c.closePath(); };
        wall(); const g = c.createLinearGradient(X - RX, 0, X + RX, 0); for (const [u, q] of [[0, '#8a5f18'], [0.3, '#e0b040'], [0.55, '#ffe08a'], [0.8, '#d9a52c'], [1, '#7a5214']]) g.addColorStop(u, q); c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
        /* one fresh line first. Then the light gets to the others */
        c.save(); wall(); c.clip(); c.lineCap = 'butt';
        for (let r = 0; r < 4; r++) for (let i = 1; i < 88; i++) {
          const u = Math.PI * (1 + i / 88), x = X + Math.cos(u) * RX, y = -50 + Math.sin(u) * RY + 8 + r * 21, mine = r === 2 && i === 46, a = mine ? 1 : clamp((t - 0.9) * 1.5 - Math.abs(i - 46) / 30 - Math.abs(r - 2) * 0.12, 0, 1);
          if (r === 3 && i > 78) continue;
          if (a > 0) { c.globalAlpha = a; const w = 1 + 1.4 * Math.abs(Math.sin(u)); strokeLine(c, x, y, x, y + 15, mine ? '#fffbe6' : '#5a3a0c', w + (mine ? 0.8 : 0)); if (!mine) strokeLine(c, x + w, y, x + w, y + 15, 'rgba(255,240,180,0.5)', 0.8); }
        }
        c.globalAlpha = 1; c.restore();
        /* the near side, from outside */
        c.beginPath(); c.ellipse(X, -50, RX, RY, 0, Math.PI, 0, true); c.lineTo(X + RX, -50 + H); c.ellipse(X, -50 + H, RX, RY, 0, 0, Math.PI); c.closePath(); c.fillStyle = '#b5821f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
        for (let i = 0; i < 25; i++) { const u = Math.PI * (i + 0.5) / 25; leaf(u, -50 + H * 0.45, i % 2 ? 0.6 : -0.6, i % 2 ? '#efbc3c' : '#ffdc6e'); }
      } },
    { s: 5.8, arena: 'market', cam: [[0, 492, 2.3, 440], [5.8, 488, 2.6, 440]], amb: [['fire', 0.3]], snd: [[2, 'click'], [2.2, 'cloth'], [4.6, 'horn']], say: [[2.5, 4.8, 'Reveler', 'I stopped counting. It helps.']],
      draw(c, t, F) {
        /* side by side on the sand */
        F.shadow(c, 452, 40); F.shadow(c, 530, 40);
        const fix = ease01(part01(t, 1.5, 2));
        const m = caoMan(c, F, { x: 520, f: -1, bare: 1, sheath: 0, head: t < 2.1 ? 2 : 0, hat: 0.42 * (1 - fix), pose: [[0, CAO_SIT], [2.1, [26, 22, 22, 25, 0.1, 41, 46, 0, 32, 0, 0.12, 0, 0], 0.6]], lid: t > 0.4 && t < 1 }), h = m('mh');
        caoLaurel(c, h[0] - 4, h[1] + 2, 0.1, 1);
        F.hero(c, 'drunkfei', { x: 432, f: 1, bare: 1, pose: [[0, [24, 26, -22, 40, -0.1, 40, 46, 0, 30, 0, 0.1, 0, 0]], [0.7, [42, -10, -16, 40, 0.34, 40, 46, 0, 30, 0, -0.1, 0, 0], 0.7], [2.2, [24, 26, -22, 40, -0.1, 40, 46, 0, 30, 0, 0.1, 0, 0], 0.7]], mouth: F.talk(t, 2.6, 4) * 0.7 });
      } },
  ],

  end: [
    { s: 5, arena: 'night', cam: [[0, 490, 1.85, 440], [5, 494, 2.1, 440]], amb: [['crowd', 1.2], ['fire', 0.5]], snd: [[0.1, 'cheer'], [1.2, 'boom']], say: [[1.8, 4.2, 'Clerk', 'What do you ask, champion?']],
      draw(c, t, F) {
        F.shadow(c, 440); F.shadow(c, 534, 24);
        caoMan(c, F, { x: 440, bare: 1, pose: [8, 38, -6, 39, -0.02, -1, 6, 0, -6, 0, t > 3 ? -0.04 : 0, 0, 0] });
        const j = F.clerk(c, { x: 534, f: -1, empty: 1, k: 0.96, pose: [[0, [22, 12, 18, 16, 0.06, 1, 7, 0, -7, 0, 0.1, 0, 0]], [0.3, [34, -26, 30, -24, 0.1, -1, 9, 0, -8, 0, -0.2, 0, 0], 0.9], [3.6, [30, -10, 26, -8, 0.08, 1, 9, 0, -8, 0, 0, 0, 0], 0.9]] }), h = j('mh');
        caoLaurel(c, h[0] - 4, h[1] - 4, 0, 1.25); F.light(c, h[0] - 4, h[1] - 4, 46, 0.4, '255,226,130');
      } },
    { s: 6, cam: [[0, 470, 2.5, 410], [6, 480, 2.3, 406]], amb: [['crowd', 0.3]], snd: [[1.3, 'cloth'], [2.9, 'cloth'], [4.1, 'step'], [4.7, 'step']],
      draw(c, t, F) {
        F.rail(c, t, 'caocao'); const X = F.railX('caocao'), on = t > 2.9, b = 26 * ease01(part01(t, 3.9, 5));
        if (on) F.tied(c, X, t);
        F.clerk(c, { x: 552 + b, f: -1, k: 0.96, walk: b > 0 && b < 26 ? -b * 1.4 : null, arms: 0, pose: [[0, 'tablet'], [1.4, [20, 14, 16, 19, -0.04, 0, 7, 0, -7, 0, 0.1, 0, 0], 0.5], [3.8, [14, 12, 11, 16, -0.14, 0, 7, 0, -7, 0, 0, 0, 0], 0.5]] });
        /* out of the belt, perfectly square; unfolded; tied on */
        const j = caoMan(c, F, { x: X - 44, bare: 1, pose: [[0, [8, 34, 4, 36, 0.04, 0, 8, 0, -8, 0, 0.3, 0, 0]], [0.2, [27, 6, 22, 10, 0.06, 0, 8, 0, -8, 0, 0.3, 0, 0], 0.7], [2.1, [41, 20, 35, 21, 0.2, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.5], [3.3, [8, 38, -6, 39, 0, -1, 6, 0, -6, 0, 0, 0, 0], 0.7]] }), h = j('mh'), u = ease01(part01(t, 1.3, 1.8));
        if (!on) { if (u > 0) F.strip(c, h[0] + 2, h[1], Math.PI / 2, 10 + 22 * u, t, 8); else caoSquare(c, h[0] + 3, h[1] - 5); }
      } },
    { s: 4.4, arena: 'night', cam: [[0, 520, 1.42, 440]], snd: [[0.1, 'boot'], [0.45, 'boot'], [0.65, 'boot'], [1.2, 'boot'], [1.55, 'boot'], [1.75, 'boot'], [2.3, 'boot'], [2.65, 'boot'], [2.85, 'boot'], [3.4, 'boot'], [3.75, 'boot'], [3.95, 'boot']],
      draw(c, t, F) {
        const q = F.limp(20 + t * 63.6); F.shadow(c, 330); F.shadow(c, 430 + q);
        caoShield(c, 330, t); caoMan(c, F, { x: 330, bare: 1, pose: [[0, CAO_REST], [1, CAO_REST.map((v, i) => i === 10 ? 0.14 : v), 0.4]] });
        F.clerk(c, { x: 430 + q, f: 1, k: 0.96, walk: q, arms: 0, gait: 1.15, pose: [20, 14, 16, 19, 0.24, 2, 0, 0, 0, 0, 0.2, 0, 0] });
      } },
    { s: 4.8, arena: 'night', cam: [[0, 486, 2.6, 444], [4.8, 490, 2.9, 450]], snd: [[0.5, 'thunk'], [0.85, 'thunk'], [1.05, 'thunk'], [1.6, 'thunk'], [1.95, 'thunk'], [2.15, 'thunk'], [2.7, 'thunk'], [3.05, 'thunk'], [3.25, 'thunk']], say: [[1.5, 3.9, 'Centurion', 'Left. Right. Left.']],
      draw(c, t, F) {
        /* his hand does it by itself: two and a short one */
        let tap = 0; for (const a of [0.5, 0.85, 1.05, 1.6, 1.95, 2.15, 2.7, 3.05, 3.25]) tap = Math.max(tap, 1 - Math.abs(t - a + 0.1) / 0.1);
        const P = CAO_REST.slice(); P[1] -= 7 * Math.max(0, tap); P[10] = t < 0.9 ? 0.1 : 0.1 + 0.36 * ease01(part01(t, 0.9, 1.3)) - 0.42 * ease01(part01(t, 3.4, 4));
        F.shadow(c, 466); caoShield(c, 466, t); caoMan(c, F, { x: 466, bare: 1, dead: 1, pose: P, mouth: F.talk(t, 1.6, 3.4) * 0.5 });
      } },
    { s: 4.8, cam: [[0, 420, 1.75, 416], [4.8, 560, 1.75, 416]], amb: [['wind', 0.5]], snd: [[0.1, 'boot'], [0.45, 'boot'], [0.65, 'boot'], [1.2, 'boot'], [1.55, 'boot'], [1.75, 'boot'], [2.3, 'boot'], [2.65, 'boot'], [2.85, 'boot'], [3.4, 'boot'], [3.75, 'boot'], [3.95, 'boot']], fade: [0.5, 0.5],
      draw(c, t, F) {
        F.sky(c, '#b9b4aa', '#dedad0', -300, -20);
        c.beginPath(); c.moveTo(-900, 0); for (let i = 0; i < 30; i++) c.lineTo(-900 + i * 100, -50 - i * 7 % 5 * 9); c.lineTo(2100, 0); c.closePath(); c.fillStyle = '#b5b0a5'; c.fill();
        /* the camp */
        for (const x of [180, 330, 480, 630, 780, 930]) { shape(c, [[x - 46, 0], [x, -62], [x + 46, 0]], '#c9c3b6', 2); shape(c, [[x - 9, 0], [x, -38], [x + 9, 0]], '#948e83', 1.4); }
        c.fillStyle = '#a7a196'; c.fillRect(-900, 0, 3000, 700); strokeLine(c, -900, 0, 2100, 0, '#6d675e', 2);
        const d = 14 + t * 52, spear = q => { strokeLine(q, -10, 16, 22, -62, INK, 3.6); strokeLine(q, -10, 16, 22, -62, '#9a8a72', 1.8); shape(q, [[19, -60], [25, -58], [28, -78]], '#b9bec4', 1.2); };
        for (let i = 3; i >= 0; i--) { const x = 372 + i * 58 + d; F.shadow(c, x, 22); const j = F.man(c, { x, k: 1.04, walk: d, arms: 3, cloth: '#9c5a50', hair: '#5c4a3a', pose: [12, 18, -8, 35, 0, -1, 0, 0, 0, 0, 0, 0, 0], hold: spear }), h = j('hd'); caoHelmet(c, h[0], h[1], 0, { plain: 1, k: 1.04 }); }
        /* two steps and a short one */
        const q = F.limp(d * 70 / 57), x = 296 + q; F.shadow(c, x, 20);
        caoLucius(c, F, { x, walk: q * 1.2 + 14, arms: 4, pose: [12, 18, -10, 34, 0.1, -1, 0, 0, 0, 0, 0.05, 0, 0], hold: spear, helm: 2.4 * Math.abs(Math.sin(q * 0.13)), mouth: 0.15 });
        c.fillStyle = 'rgba(196,190,178,0.2)'; c.fillRect(-900, -900, 3000, 1800);
      } },
    { s: 6, arena: 'night', cam: [[0, 520, 1.9, 440], [6, 500, 1.5, 440]], amb: [['wind', 0.3]], snd: [[2.15, 'thunk'], [3.2, filmTune([[0, 196], [0.7, 174.6], [1.4, 220]], 0.09)]], say: [[0.8, 2.4, 'Centurion', 'Lucius?']], fade: [0.3, 1.4],
      draw(c, t, F) {
        F.shadow(c, 420); F.shadow(c, 600);
        caoShield(c, 388, t); caoMan(c, F, { x: 420, bare: 1, pose: [[0, [8, 38, -6, 39, 0, -1, 6, 0, -6, 0, 0, 0, 0]], [0.6, [24, 28, -6, 39, 0.1, 0, 12, 0, -8, 0, 0, 0, 0], 0.6]], mouth: F.talk(t, 0.8, 1.5) * 0.6 });
        /* he has stopped, his back to the Centurion */
        const j = F.clerk(c, { x: 600, f: 1, k: 0.96, empty: t > 1.7, pose: [[0, [20, 14, 16, 19, 0.16, 1, 7, 0, -7, 0, 0.1, 0, 0]], [1, [18, 14, 15, 18, -0.04, -1, 6, 0, -6, 0, -0.1, 0, 0], 0.3], [1.7, [9, 37, -4, 38, 0.04, 1, 6, 0, -6, 0, 0.3, 0, 0], 0.8]] }), h = j('mh');
        if (t > 1.7) { const n = t - 1.7, y = Math.min(-7, -76 + 360 * n * n); at(c, 625 + Math.min(n, 0.44) * 16, y, 0.25 + Math.min(n, 0.44) * 3, () => F.tablet(c)); }
        return h;
      } },
  ],
};
/* his shield stands on the sand in front of him, one hand on the edge */
const CAO_REST = [23, 11, -6, 39, 0, -1, 6, 0, -6, 0, 0.02, 0, 0];
function caoShield(c, x) { drawScutum(c, x + 27, -39, 0, 1, CHAR.caocao.wear, INK); }
