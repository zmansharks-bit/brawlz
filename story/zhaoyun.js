/* The Medjay: Guardian of the Sands. He was the water boy in the old fight. The fight itself, the jar and the boy are in liubei.js (snbMemory), so both stories show the same one */
const MDJ_READY = [18, -6, 22, 6, -0.1, 4, 16, 0, -16, 0, 0, -1.35, 0];
const MDJ_SOLDIER = { cloth: '#a8322a', hair: '#4a2f1c', hat: 'cap', capCol: '#aab1ba', belt: '#c9a227' };
/* a heavy stone door */
const mdjDoor = () => { Sound.noise(1.4, 190, 90, 0.8, 0.5); Sound.tone(62, 44, 1.2, 'triangle', 0.3); };
const mdjDrip = () => Sound.tone(1250, 1900, 0.09, 'sine', 0.07);
const mdjHum = () => { filmNote('sine', 174.6, 3.4, 0.14, 0.8, 900); filmNote('triangle', 349.2, 3.4, 0.05, 1.1, 1200); };
const mdjCrowd = () => Sound.noise(2.2, 420, 600, 0.7, 0.07);

/* The Medjay. bare: the khopesh hangs from his belt. band: the strip is round his wrist. palm: the hand is held flat. smile: 0 to 1 */
function mdjHero(c, F, o) {
  const P = F.body(o, F.t), x = o.x || 0, y = o.y || 0, f = o.f || 1;
  if (o.bare && !o.empty) { c.save(); c.translate(x, y); c.scale(f, 1); at(c, -5, -50 + P[5], 2.15, () => drawWeapon(c, 'khopesh', 0, 0, 0, 1, F.now, INK)); c.restore(); }
  const j = F.hero(c, 'zhaoyun', o), h = j('mh'), e = j('me'), d = j('hd');
  if (o.palm) strokeLine(c, h[0] - f * 3, h[1], h[0] + f * 9, h[1], INK, 4.4);
  if (o.band) mdjBand(c, h[0], h[1], e[0], e[1], F.t);
  if (o.smile) { c.save(); c.translate(d[0], d[1]); c.scale(f, 1); c.rotate(P[10]); c.globalAlpha *= clamp(o.smile, 0, 1); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(4.6, 1.8, 5, 0.2, 2); c.stroke(); c.restore(); }
  return j;
}
/* the strip round the wrist of the hand at hx, hy */
function mdjBand(c, hx, hy, ex, ey, t) {
  const x = mix(hx, ex, 0.3), y = mix(hy, ey, 0.3);
  FILM.strip(c, x, y, Math.PI / 2 + 0.3, 15, t, 5); FILM.strip(c, x, y, Math.PI / 2 - 0.3, 10, t + 1, 4.6);
  at(c, x, y, Math.atan2(hy - ey, hx - ex), () => { c.fillStyle = '#f4ecd8'; c.strokeStyle = INK; c.lineWidth = 1; c.fillRect(-3.6, -3.8, 7.2, 7.6); c.strokeRect(-3.6, -3.8, 7.2, 7.6); c.fillStyle = '#b3261e'; c.fillRect(-1.1, -3.8, 2.2, 7.6); });
}
/* the Eye of the Sun: a gold disc with rays and a painted eye, its middle at x, y */
function mdjEye(c, x, y, k, t) {
  FILM.light(c, x, y, 46 * k, 0.5 + Math.sin(t * 2) * 0.06, '255,214,110');
  c.save(); c.translate(x, y); c.scale(k, k);
  for (let i = 0; i < 12; i++) at(c, 0, 0, i * TAU / 12, () => shape(c, [[-2.6, -11], [2.6, -11], [0, -17]], '#f0c94c', 1));
  blob(c, 0, 0, 12, 12, '#e8b62e', 1.8); blob(c, 0, 0, 9.4, 9.4, '#f7d766', 0);
  c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(0, -8, 8, 0); c.quadraticCurveTo(0, 5.4, -8, 0); c.closePath(); c.fillStyle = '#f7f5ef'; c.fill(); c.strokeStyle = '#17607f'; c.lineWidth = 1.7; c.stroke(); blob(c, 0, -0.8, 2.6, 2.8, '#17607f', 0);
  strokeLine(c, 1, 3, 2, 7.4, '#17607f', 1.5);
  c.restore();
}
function mdjTorch(c, t) { strokeLine(c, 0, 10, 0, -18, INK, 5); strokeLine(c, 0, 10, 0, -18, '#7a4d2a', 3); for (const [col, k] of [['#e2571e', 1], ['#ffb01f', 0.6]]) { c.beginPath(); c.moveTo(-6 * k, -17); c.quadraticCurveTo(-8 * k, -27 * k - 8, Math.sin(t * 12) * 3, -17 - 22 * k); c.quadraticCurveTo(8 * k, -27 * k - 8, 6 * k, -17); c.closePath(); c.fillStyle = col; c.fill(); } FILM.light(c, 0, -24, 70, 0.3); }

/* the shape of the niche the Eye was taken from */
function mdjNiche(c, x, y, k) { c.beginPath(); c.moveTo(x - 40 * k, y); c.quadraticCurveTo(x, y - 44 * k, x + 40 * k, y); c.quadraticCurveTo(x, y + 36 * k, x - 40 * k, y); c.closePath(); }
/* the tomb. A pillar at x = 400 (mdjPillar, drawn last), the niche at 560, the broken door at 700 and the desert behind it */
function mdjTomb(c, t, F, cloth = 1) {
  F.sky(c, '#8fc4de', '#fbe9bd', -260, 0); blob(c, 800, -170, 18, 18, '#fffbe6', 0); F.light(c, 800, -170, 120, 0.6, '255,248,214');
  shape(c, [[700, 0], [760, -34], [860, -14], [1000, -44], [1900, -10], [1900, 0]], '#e6c27c', 0);
  c.fillStyle = '#d8ac5e'; c.fillRect(-1500, -900, 2204, 900);
  for (let r = 0; r < 8; r++) { strokeLine(c, -1500, -r * 44, 700, -r * 44, 'rgba(122,82,34,0.4)', 2); for (let i = 0; i < 12; i++) strokeLine(c, -40 + i * 78 + r % 2 * 39 - 200, -r * 44, -40 + i * 78 + r % 2 * 39 - 200, -r * 44 - 44, 'rgba(122,82,34,0.26)', 2); }
  /* a painted border */
  c.fillStyle = '#f0d79c'; c.fillRect(-1500, -178, 2200, 22); for (let i = 0; i < 42; i++) shape(c, [[-160 + i * 20, -158], [-150 + i * 20, -175], [-140 + i * 20, -158]], ['#1f8fb5', '#b3563c', '#3a7a5a'][i % 3], 0); strokeLine(c, -1500, -156, 700, -156, '#8a5a22', 2.4); strokeLine(c, -1500, -178, 700, -178, '#8a5a22', 2.4);
  mdjNiche(c, 560, -108, 0.66); c.fillStyle = '#5f3f1c'; c.fill(); c.strokeStyle = '#f0d79c'; c.lineWidth = 5; c.stroke(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  if (cloth) F.strip(c, 548, -102, 0.05, 24, t * 0.4, 6);
  /* the broken edge of the door */
  shape(c, [[686, -900], [712, -900], [704, -170], [716, -140], [698, -112], [708, -70], [694, -30], [704, 0], [682, 0]], '#b98a44', 2.4);
  c.fillStyle = '#c99a50'; c.fillRect(-1500, 0, 4000, 700); strokeLine(c, -1500, 0, 700, 0, INK, 2); c.fillStyle = '#ecca86'; c.fillRect(704, 0, 1400, 700);
  shape(c, [[704, 0], [704, 60], [430, 60], [560, 0]], 'rgba(255,240,190,0.4)', 0);
  shape(c, [[722, 10], [748, -16], [780, -10], [768, 14]], '#c99a50', 2); shape(c, [[664, 12], [676, 0], [694, 4], [690, 16]], '#c99a50', 2);
}
function mdjPillar(c) { shape(c, [[368, 4], [432, 4], [428, -10], [372, -10]], '#c08d48', 2.2); shape(c, [[374, -10], [426, -10], [424, -900], [376, -900]], '#e2ba70', 2.4); for (const x of [384, 416]) strokeLine(c, x, -14, x, -900, 'rgba(122,82,34,0.3)', 2); for (const [y, col] of [[-44, '#1f8fb5'], [-52, '#b3563c'], [-128, '#1f8fb5'], [-136, '#b3563c']]) { c.fillStyle = col; c.fillRect(376, y, 48, 5); } shape(c, [[400, -70], [408, -84], [400, -104], [392, -84]], '#3a7a5a', 1.4); }
/* an open desert. noon or the last light */
function mdjDesert(c, t, F, dusk) {
  F.sky(c, dusk ? '#4f6a9c' : '#5ba6d2', dusk ? '#f8b873' : '#f3edd4', -330, -50);
  const [sx, sy] = dusk ? [690, -74] : [480, -138]; blob(c, sx, sy, 24, 24, '#fff8d8', 0); F.light(c, sx, sy, 190, 0.6, dusk ? '255,214,140' : '255,250,220');
  for (const [x, w] of [[260, 96], [372, 56], [800, 74]]) { shape(c, [[x - w, -34], [x, -34 - w * 1.1], [x + w, -34]], dusk ? '#c58f62' : '#e0bd7c', 0); shape(c, [[x, -34 - w * 1.1], [x + w, -34], [x + w * 0.24, -34]], dusk ? '#a06f58' : '#c99f60', 0); }
  for (const [y, h, col, p] of [[-30, 9, dusk ? '#d9a064' : '#ecca88', 0], [-14, 7, dusk ? '#cf9356' : '#e6bf78', 2], [4, 1.5, dusk ? '#dfa766' : '#f0d292', 4]]) F.swell(c, y, h, 120, p, col);
  for (let i = 0; i < 16; i++) { const x = (i * 131 + t * 60) % 900 + 60; strokeLine(c, x, 12 + i * 7 % 40, x + 22, 11 + i * 7 % 40, 'rgba(255,244,210,0.5)', 1.6); }
}
/* what stands on the shelf of the vault: the Eye at 462, the master's swords at 520, and a hook with nothing on it at 700 */
function mdjVault(c, t, F, eye = 1) {
  c.fillStyle = '#4a3b36'; c.fillRect(-1500, -900, 4000, 900); for (let r = 0; r < 8; r++) for (let i = 0; i < 14; i++) { c.strokeStyle = 'rgba(20,14,12,0.35)'; c.lineWidth = 2; c.strokeRect(40 + i * 74 + r % 2 * 37, -44 - r * 44, 74, 44); }
  shape(c, [[240, -900], [390, -900], [760, 0], [420, 0]], 'rgba(255,230,170,0.2)', 0);
  c.fillStyle = '#6b5446'; c.fillRect(-1500, 0, 4000, 700); strokeLine(c, -1500, 0, 2500, 0, '#1d1512', 2);
  /* a chest and jars under the shelf */
  shape(c, [[560, 0], [626, 0], [626, -30], [560, -30]], '#7a4d2a', 2); strokeLine(c, 560, -20, 626, -20, '#d9ae3c', 3); blob(c, 740, -15, 14, 15, '#a3623a', 2); blob(c, 500, -12, 12, 12, '#8fa0a8', 2);
  shape(c, [[430, -58], [880, -58], [880, -50], [430, -50]], '#93643c', 2); for (const x of [446, 640, 860]) shape(c, [[x, -50], [x + 8, -50], [x + 8, 0], [x, 0]], '#6f4526', 1.8);
  shape(c, [[650, -152], [880, -152], [880, -144], [650, -144]], '#93643c', 2);
  shape(c, [[453, -58], [471, -58], [467, -64], [457, -64]], '#5f6f8c', 1.6); if (eye) mdjEye(c, 462, -78, 0.84, t);
  /* two swords on a stand, with dust and a web: nobody has touched them for years */
  shape(c, [[496, -58], [546, -58], [543, -63], [499, -63]], '#7a4d2a', 1.6); for (const x of [506, 534]) strokeLine(c, x, -62, x, -90, INK, 5.4), strokeLine(c, x, -62, x, -90, '#a0622c', 3);
  for (const y of [-72, -85]) { snbSword(c, 503, y, 0, 1); for (const [x, w] of [[518, 5], [529, 3.4]]) blob(c, x, y - 2.4, w, 1.4, 'rgba(226,218,202,0.85)', 0); for (const x of [506, 534]) strokeLine(c, x, y + 3.6, x + 4, y + 1, '#a0622c', 2.4); }
  c.strokeStyle = 'rgba(236,230,216,0.6)'; c.lineWidth = 0.9; c.beginPath(); for (const q of [0, 5, 10]) { c.moveTo(534 + q * 0.6, -84 + q); c.quadraticCurveTo(540, -76 + q * 0.6, 546 - q * 0.4, -60 - q * 0.2); } c.moveTo(538, -84); c.lineTo(546, -58); c.stroke();
  blob(c, 584, -70, 12, 12, '#aeb6bf', 1.8); blob(c, 584, -70, 4, 4, '#d9ae3c', 1.2);
  /* the hook */
  c.lineWidth = 6; c.strokeStyle = INK; const hook = () => { c.beginPath(); c.moveTo(700, -144); c.lineTo(700, -124); c.arc(693, -124, 7, 0, Math.PI * 0.95); c.stroke(); }; hook(); c.lineWidth = 3.4; c.strokeStyle = '#d9ae3c'; hook();
  at(c, 698, -96, -0.03 + Math.sin(t * 1.1) * 0.02, () => { shape(c, [[-25, -9], [25, -9], [25, 9], [-25, 9]], '#f3e7c8', 1.8); c.font = `700 15px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText('CLOTH', 0, 1); });
  blob(c, 628, -72, 11, 14, '#b5652f', 1.8); blob(c, 628, -88, 7, 2.6, '#8a4a22', 1.4);
  for (let i = 0; i < 22; i++) blob(c, 400 + (i * 67 + t * 7) % 320, -150 + (i * 41 + t * (4 + i % 3)) % 146, 1.1, 1.1, 'rgba(255,240,200,0.6)', 0);
}
/* the old Shinobi's face from the front. wink: 0 to 1. look: where his eyes are, -1 to 1 */
function mdjFace(c, wink, look) {
  for (const [a, b, d] of [[86, 10, 1], [78, 30, 0.6]]) { c.strokeStyle = INK; c.lineWidth = 17; c.beginPath(); c.moveTo(-58, -30); c.quadraticCurveTo(-a, -20 + b * d, -a - 22, b); c.stroke(); c.strokeStyle = '#c0392b'; c.lineWidth = 12; c.stroke(); }
  blob(c, 0, 0, 66, 70, '#dde3ea', 5); c.strokeStyle = 'rgba(70,80,96,0.35)'; c.lineWidth = 3; for (const y of [34, 48]) { c.beginPath(); c.moveTo(-50, y - 4); c.quadraticCurveTo(0, y + 12, 50, y - 4); c.stroke(); }
  c.beginPath(); c.roundRect(-52, -22, 104, 38, 17); c.fillStyle = PAPER_LIGHT; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke();
  c.beginPath(); c.moveTo(-62, -30); c.quadraticCurveTo(0, -42, 62, -30); c.lineTo(60, -45); c.quadraticCurveTo(0, -58, -60, -45); c.closePath(); c.fillStyle = '#c0392b'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
  for (const s of [-1, 1]) {
    const q = s > 0 ? wink : 0, x = s * 24;
    strokeLine(c, x - 12, -15 + q * 4 - (s < 0 ? wink * 3 : 0), x + 12, -15 + q * 4 - (s < 0 ? wink * 3 : 0), '#b9b4aa', 5.4); /* white brows */
    if (q > 0.7) { c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x - 12, 3); c.quadraticCurveTo(x, -7, x + 12, 3); c.stroke(); }
    else blob(c, x + look * 5, -1, 6.6, 8.4 * (1 - q), INK, 0), blob(c, x + look * 5 + 2, -4, 2, 2.2 * (1 - q), '#fff', 0);
    c.strokeStyle = 'rgba(31,26,23,0.6)'; c.lineWidth = 2; for (const d of [-1, 0, 1]) { c.beginPath(); c.moveTo(s * 40, d * 3); c.lineTo(s * (45 + wink * 3), d * (6 + wink * 2)); c.stroke(); }
  }
}

FILMS.zhaoyun = {
  open: [
    { s: 5.4, cam: [[0, 540, 1.6, 414], [3, 520, 1.7, 416], [5.4, 450, 2.7, 436]], amb: [['fire', 0.4]], snd: [[0.2, 'boot'], [0.75, 'boot'], [1.3, 'boot'], [1.85, 'boot'], [2.5, 'step'], [3.2, 'step'], [4, filmTune([[0, 220], [0.6, 207.7]], 0.08)]],
      draw(c, t, F) {
        mdjTomb(c, t, F);
        [[610, 0], [520, 1]].forEach(([x0, i]) => { const d = t * 86, x = x0 + d; F.shadow(c, x, 24); const j = F.man(c, { ...MDJ_SOLDIER, x, walk: d, arms: 0, pose: i ? [20, -8, -10, 34, 0.08, 0, 0, 0, 0, 0, 0, 0, 0] : [26, 12, 22, 16, 0.08, 0, 0, 0, 0, 0, 0.1, 0, 0], hold: i ? q => mdjTorch(q, t) : null }), h = j('mh'); if (!i) mdjEye(c, h[0] + 6, h[1] - 8, 0.9, t); else for (let n = 0; n < 5; n++) { const u = (t * 0.6 + n / 5) % 1; blob(c, h[0] - u * 50, h[1] - 42 - u * 60, 5 + u * 13, 4 + u * 10, `rgba(84,70,60,${0.4 * (1 - u)})`, 0); } });
        const b = F.man(c, { ...SNB_BOY, x: 426 + 12 * ease01(part01(t, 2.4, 3.2)), pose: [[0, [16, 14, 12, 18, 0.06, 6, 8, 0, -8, 0, 0, 0, 0]], [2.5, [16, 14, 12, 18, 0.26, 2, 10, 0, -8, 0, -0.05, 0, 0], 0.6]], mouth: t > 3.6 ? 0.4 : 0 })('mh');
        snbJar(c, b[0] + 3, b[1] + 2, 0.1, 0.62); mdjPillar(c);
      } },
    { s: 3.8, cam: [[0, 560, 2.9, 570], [3.8, 560, 4.3, 722]], amb: [['wind', 0.2]], snd: [[0.8, mdjDrip], [2.2, mdjDrip]],
      draw(c, t, F) {
        mdjTomb(c, t, F);
        mdjNiche(c, 560, -108, 1.05); c.fillStyle = '#6f4a22'; c.fill(); c.strokeStyle = '#f0d79c'; c.lineWidth = 9; c.stroke(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
        c.save(); mdjNiche(c, 560, -108, 1.05); c.clip(); shape(c, [[600, -150], [640, -150], [560, -60], [500, -60]], 'rgba(255,232,170,0.34)', 0); c.strokeStyle = '#4d3216'; c.lineWidth = 2; c.beginPath(); c.arc(560, -110, 13, 0, TAU); c.stroke(); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; strokeLine(c, 560 + Math.cos(a) * 14, -110 + Math.sin(a) * 14, 560 + Math.cos(a) * 18, -110 + Math.sin(a) * 18, '#4d3216', 2); } c.restore();
        F.strip(c, 541, -99, -0.08, 40, t * 0.5, 11);
      } },
    { s: 5.4, cam: [[0, 450, 2.7, 436], [5.4, 458, 2.7, 440]], amb: [['wind', 0.25]], snd: [[2.3, 'step'], [2.8, 'step'], [4.1, 'cloth']],
      draw(c, t, F) {
        mdjTomb(c, t, F, t < 1.9);
        if (t < 1.5) { const b = F.man(c, { ...SNB_BOY, x: 438 - 38 * part01(t, 0.8, 1.4), f: t > 0.8 ? -1 : 1, walk: t > 0.8 ? (t - 0.8) * 127 : null, pose: [16, 14, 12, 18, 0.1, 2, 8, 0, -8, 0, 0.1, 0, 0] })('mh'); snbJar(c, b[0] + (t > 0.8 ? -3 : 3), b[1] + 2, 0.1, 0.62); }
        const d = 62 * part01(t, 2.2, 3.1), on = t > 4.1;
        if (t > 2.15) { if (d > 24) F.shadow(c, 410 + d); const j = mdjHero(c, F, { x: 410 + d, bare: 1, band: on, walk: d > 0 && d < 62 ? d : null, arms: 0, pose: [[0, [6, 37, 4, 38, 0.04, 0, 7, 0, -7, 0, 0.05, 0, 0]], [3.1, [25, 12, 18, 4, 0.06, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.5], [3.7, [25, 12, 19, 10, 0.06, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.35], [4.2, [25, 12, 12, 24, 0.06, 1, 9, 0, -9, 0, 0.3, 0, 0], 0.35], [4.7, [13, 33, -8, 36, 0, 0, 9, 0, -9, 0, -0.06, 0, 0], 0.5]] }), h = j('oh'); if (!on) F.strip(c, h[0], h[1], Math.PI / 2, 24, t, 7); }
        mdjPillar(c);
        /* the light of many days goes by */
        if (t > 1.2 && t < 2.5) { const u = part01(t, 1.2, 2.5) * 3 % 1, x = mix(760, 60, u); shape(c, [[x, -600], [x + 120, -600], [x - 60, 200], [x - 230, 200]], `rgba(255,244,200,${0.4 * Math.sin(u * Math.PI)})`, 0); c.fillStyle = `rgba(40,24,30,${0.34 * Math.cos(u * Math.PI) ** 2 * Math.sin(part01(t, 1.2, 2.5) * Math.PI)})`; c.fillRect(-900, -900, 2800, 1800); }
      } },
    { s: 4.2, cam: [[0, 430, 1.9, 420], [4.2, 540, 2.2, 426]], amb: [['wind', 0.9]], snd: [[0.4, 'step'], [1.1, 'step'], [1.8, 'step'], [2.5, 'step'], [3.2, 'step']],
      draw(c, t, F) {
        mdjDesert(c, t, F);
        /* the hot air bends him, less and less as he gets nearer */
        const d = t * 46, x = 400 + d, a = F.calm ? 0 : 11 * (1 - part01(t, 0.6, 3.6));
        F.shadow(c, x, 28);
        for (let y = -150; y < 12; y += a > 0.1 ? 8 : 200) { c.save(); c.beginPath(); c.rect(x - 120, y, 240, a > 0.1 ? 8.5 : 200); c.clip(); c.translate(Math.sin(y * 0.065 + t * 6) * a * clamp((-y + 10) / 70, 0.15, 1), 0); mdjHero(c, F, { x, band: 1, walk: d, arms: 3, pose: [13, 33, -12, 33, 0.1, 1, 0, 0, 0, 0, 0.06, 1, 0] }); c.restore(); }
        for (let i = 0; i < 5; i++) { c.strokeStyle = 'rgba(255,255,240,0.3)'; c.lineWidth = 3; c.beginPath(); for (let u = 0; u < 22; u++) c.lineTo(180 + u * 34, -8 - i * 9 + Math.sin(u * 0.9 + t * 6 + i) * 2.4); c.stroke(); }
      } },
    { s: 4.6, cam: [[0, 560, 1.9, 420], [4.6, 600, 2, 422]], amb: [['crowd', 0.7]], snd: [[0.3, 'boot'], [0.9, 'boot'], [1.5, 'boot'], [2.1, 'boot'], [2.7, 'boot'], [3.2, 'horn']], fade: [0.4, 0],
      say: [[1.4, 3.8, 'Medjay', 'One thing. Then I leave.']],
      draw(c, t, F) {
        F.tunnel(c, 700);
        /* the list is longer than the Clerk */
        const h = F.clerk(c, { x: 610, f: -1, empty: 1, pose: [[0, [30, -6, 14, 22, 0.02, 0, 7, 0, -7, 0, 0, 0, 0]], [2.6, [24, 4, 14, 22, 0.1, 0, 7, 0, -7, 0, 0.2, 0, 0], 0.6]] })('mh');
        const w = Math.sin(t * 2) * 2; shape(c, [[h[0] - 13, h[1] - 4], [h[0] + 10, h[1] - 4], [h[0] + 10 + w, -8], [h[0] + 2, 4], [h[0] - 46, 5], [h[0] - 46, -1], [h[0] - 15 + w, -4]], '#f3e7c8', 1.8); strokeLine(c, h[0] - 15, h[1] - 4, h[0] + 12, h[1] - 4, '#8b5a30', 5); blob(c, h[0] - 47, 1, 5, 5, '#e2d0a4', 1.8);
        for (let i = 0, y = h[1] + 4; y < -12; i++, y += 7) { blob(c, h[0] - 9, y, 1.8, 1.8, ['#d9ae3c', '#b3261e', '#1f8fb5'][i % 3], 0); strokeLine(c, h[0] - 5, y, h[0] + 3 + i % 3 * 1.6, y, '#6b5a44', 1.6); }
        const d = t * 50; mdjHero(c, F, { x: 452 + d, bare: 1, band: 1, walk: d, arms: 4, pose: [11, 35, -10, 35, 0.06, 0, 0, 0, 0, 0, -0.04, 0, 0], mouth: F.talk(t, 1.5, 3) });
        F.tunnelShade(c, 700);
      } },
  ],

  turn: [
    { s: 4.6, arena: 'market', cam: [[0, 510, 2.3, 430], [1.6, 530, 2.9, 440], [4.6, 528, 3, 442]], amb: [['crowd', 0.3]], snd: [[0.3, snbWater]],
      say: [[2.3, 4.3, 'Medjay', 'I ran the wrong way.']],
      draw(c, t, F) {
        F.shadow(c, 440); snbHero(c, F, { x: 440, bare: 1, back: [1, 1], pose: [[0, 'still'], [2.7, [8, 38, -6, 39, 0.08, 0, 7, 0, -7, 0, 0.12, 0, 0], 0.5]] });
        snbSeat(c, 520); snbJar(c, 568, -13);
        const s = t > 0.8 && t < 2.2 ? Math.sin(t * 34) * 1.3 : Math.sin(t * 30) * 0.5, j = mdjHero(c, F, { x: 520, bare: 1, band: 1, pose: F.pose([[0, 'sit'], [0.3, [19, -1, 18, 30, 0.04, 25, 28, 0, 20, 0, -0.1, 0, 0], 0.6], [1.9, [27, 18, 22, 22, 0.2, 25, 28, 0, 20, 0, 0.35, 0, 0], 0.7]], t).map((v, i) => i < 2 ? v + s * (i ? 0.7 : 1) : v), mouth: F.talk(t, 2.4, 3.8) * 0.7 }), h = j('mh');
        snbCup(c, h[0] + 4, h[1] + 4, 1);
        if (t > 0.9 && t < 2.2) for (let i = 0; i < 2; i++) { const u = (t * 1.6 + i * 0.5) % 1; blob(c, h[0] + 8 + u * 5, h[1] - 4 + u * u * 50, 1.5, 2.3, '#8fd0e6', 0.6); }
      } },
    { s: 5.2, cam: [[0, 600, 1.75, 432], [0.5, 600, 1.75, 432], [3.9, 492, 2.1, 436], [5.2, 478, 2.25, 438]], amb: [['crowd', 0.4]], snd: [[0.4, 'whoosh'], [1.6, snbBlades], [2.8, 'step'], [4.2, 'whoosh']], fade: [0.4, 0],
      draw(c, t, F) { snbMemory(c, F.key([[0, 0.12], [4.2, 1.86], [5.2, 2.14]], t), t, F, 0); } },
    { s: 4.4, cam: [[0, 474, 2.3, 438], [2.4, 466, 2.3, 438], [4.4, 450, 2.6, 440]], amb: [['wind', 0.3]], snd: [[1.3, 'click'], [1.55, 'click'], [2.5, 'whoosh'], [3.1, snbCrack]], shake: [[3.1, 6]],
      draw(c, t, F) { snbMemory(c, F.key([[0, 2.14], [1.4, 2.5], [2.4, 2.68], [3.1, 2.91], [4.4, 3.3]], t), t, F, 0); } },
    { s: 5, cam: [[0, 340, 2.5, 432], [1.5, 326, 2.9, 436], [1.51, 480, 1.85, 432], [5, 480, 1.95, 436]], snd: [[0.2, mdjCrowd], [3.1, filmTune([[0, 349.2], [0.14, 440]], 0.1)]], fade: [0, 0.5],
      draw(c, t, F) {
        if (t < 1.51) { snbMemory(c, 4, t, F, 0); return; }
        /* what the boy saw */
        c.fillStyle = '#e0d2b4'; c.fillRect(-900, -900, 2900, 1800); for (let i = 0; i < 46; i++) strokeLine(c, 200 + i * 149 % 560, -200 + i * 37 % 250, 214 + i * 149 % 560, -200 + i * 37 % 250, 'rgba(120,98,66,0.35)', 2.4);
        blob(c, 474, -74, 92, 78, 'rgba(90,70,44,0.28)', 0);
        const n = ease01(part01(t, 1.9, 2.7)), w = ease01(Math.min(part01(t, 3.05, 3.2), 1 - part01(t, 3.85, 4.05)));
        at(c, 480, -92 + Math.sin(t * 2.2) * 1.4, -0.72 + n * 0.3, () => mdjFace(c, w, 1 - n));
        c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,0.5)'; c.fillRect(-900, -900, 2900, 1800); c.globalCompositeOperation = 'source-over';
      } },
    { s: 5.4, arena: 'market', cam: [[0, 478, 2.4, 434], [2, 478, 2.4, 434], [5.4, 478, 2, 426]], amb: [['crowd', 0.5]], snd: [[2.1, snbBlades], [2.35, snbBlades], [4, 'horn']], fade: [0.4, 0],
      say: [[3, 4.9, 'Shinobi', 'Then be worth it.']],
      draw(c, t, F) {
        const out = t > 2.15; F.shadow(c, 408); F.shadow(c, 548);
        mdjHero(c, F, { x: 548, f: -1, bare: t < 4.2, band: 1, pose: [[0, [8, 38, -6, 39, 0.1, 0, 7, 0, -7, 0, 0.4, 0, 0]], [2.1, 'still', 0.5], [3.7, [-4, 36, 10, 30, 0.04, 2, 12, 0, -12, 0, 0, 1.9, 0], 0.4], [4.25, MDJ_READY, 0.4]] });
        /* the blades go up in front of his face, crossed, and come down again */
        snbHero(c, F, { x: 408, bare: !out, back: out ? [null, null] : [1, 1], pose: [[0, 'still'], [1.6, [-6, -14, -10, -13, 0, 3, 13, 0, -13, 0, 0.05, -1, -1], 0.45], [2.15, [24, 2, 20, 5, 0, 0, 9, 0, -9, 0, 0, -1.25, -1.9], 0.4], [2.9, [24, 2, 20, 5, 0.22, 0, 9, 0, -9, 0, 0.3, -1.05, -1.7], 0.5], [4.2, SNB_GUARD, 0.5]] });
      } },
  ],

  end: [
    { s: 3.4, cam: [[0, 500, 2.4, 404], [3.4, 496, 2.65, 412]], amb: [['wind', 0.3]], snd: [[0.6, 'cloth'], [1.8, 'cloth']],
      draw(c, t, F) {
        F.rail(c, t, 'zhaoyun'); const X = F.railX('zhaoyun'), on = t > 1.9; if (on) F.tied(c, X, t);
        const j = mdjHero(c, F, { x: X - 46, bare: 1, band: t < 0.75, pose: [[0, [25, 12, 18, 8, 0.08, 1, 9, 0, -9, 0, 0.35, 0, 0]], [0.6, [25, 12, 10, 24, 0.08, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.4], [1.1, [41, 22, 34, 22, 0.2, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.5], [2.4, [12, 37, -3, 39, 0.02, 1, 9, 0, -9, 0, 0.2, 0, 0], 0.6]] });
        if (t >= 0.75 && !on) { const h = j(t < 1.3 ? 'oh' : 'mh'); F.strip(c, h[0], h[1], Math.PI / 2, 28, t, 8); }
      } },
    { s: 5, cam: [[0, 400, 1.8, 420], [1, 400, 1.8, 420], [5, 440, 2.35, 432]], snd: [[0.2, mdjDoor], [1.3, 'step'], [1.8, 'step'], [2.3, 'step']],
      say: [[1.6, 3.8, 'Clerk', 'One thing, as agreed.']], fade: [0.3, 0],
      draw(c, t, F) {
        mdjVault(c, t, F); const d = 78 * part01(t, 1.1, 2.6), q = F.limp(t * 46), k = t < 1.6;
        F.clerk(c, { x: 256 + Math.min(q, F.limp(1.6 * 46)), walk: k ? q : null, arms: 0, gait: 1.1 });
        F.shadow(c, 346 + d); mdjHero(c, F, { x: 346 + d, bare: 1, walk: d > 0 && d < 78 ? d : null, arms: 4, pose: [[0, [10, 36, -10, 36, 0.04, 0, 9, 0, -9, 0, 0, 0, 0]], [3, [22, 2, -8, 37, 0.12, 1, 11, 0, -11, 0, 0.2, 0, 0], 0.9]] });
        const o = 1 - ease01(part01(t, 0.2, 1.5)); if (o > 0) { c.fillStyle = `rgba(14,9,8,${0.72 * o})`; c.fillRect(-900, -900, 2900, 1800); }
        shape(c, [[-900, -900], [150 + 60 * o, -900], [150 + 60 * o, 700], [-900, 700]], '#2a201c', 2);
      } },
    { s: 5.2, cam: [[0, 468, 2.9, 466], [0.8, 468, 2.9, 466], [1.9, 518, 4, 560], [3, 522, 4, 560], [4.1, 698, 3, 590], [5.2, 698, 3.1, 600]], snd: [[2.1, filmTune([[0, 220], [0.5, 174.6]], 0.08)], [4.2, filmTune([[0, 138.6]], 0.1)]],
      draw(c, t, F) { mdjVault(c, t, F); } },
    { s: 4.6, cam: [[0, 474, 2.7, 440], [4.6, 482, 3, 446]], snd: [[0.5, mdjHum]],
      draw(c, t, F) {
        mdjVault(c, t, F); F.shadow(c, 432);
        mdjHero(c, F, { x: 432, bare: 1, pose: [[0, [24, -6, -8, 37, 0.1, 1, 12, 0, -11, 0, 0.2, 0, 0]], [0.9, [40, -18, -8, 37, 0.28, 2, 14, 0, -12, 0, 0.1, 0, 0], 1], [2.6, [37, -17, -8, 37, 0.2, 2, 14, 0, -12, 0, 0.36, 0, 0], 0.6], [3.5, [41, -17, -8, 37, 0.34, 2, 14, 0, -12, 0, 0, 0, 0], 0.7]], palm: 1 });
      } },
    { s: 5.2, cam: [[0, 600, 1.8, 420], [1.8, 590, 1.9, 420], [5.2, 538, 2.9, 440]], amb: [['crowd', 0.2]], snd: [[0.4, 'step'], [1, 'step'], [1.6, 'step'], [2.6, 'click'], [3.3, filmTune([[0, 261.6], [0.6, 349.2]], 0.09)]], fade: [0.5, 0],
      draw(c, t, F) {
        F.tunnel(c, 700);
        c.save(); c.beginPath(); c.rect(602, -900, 196, 1500); c.clip(); const d = t * 62; mdjHero(c, F, { x: 690 + d, bare: 1, walk: d, pose: [11, 35, -10, 35, 0.06, 0, 0, 0, 0, 0, 0, 0, 0] }); c.restore();
        /* he sleeps against the wall, the old swords on his knees */
        const L = [46, 36, 0, 28, 0], X = 560; F.light(c, 536, -40, 130, 0.5); F.shadow(c, X - 16, 40);
        const j = snbHero(c, F, { x: X, f: -1, bare: 1, pose: [[0, [20, 30, 12, 33, -0.2, ...L, 0.7, 0, 0]], [1.9, [20, 30, 12, 33, -0.2, ...L, 0.1, 0, 0], 0.3], [2.5, [27, 22, 20, 26, -0.06, ...L, 0.5, 0, 0], 0.6], [4, [27, 22, 20, 26, -0.1, ...L, -0.05, 0, 0], 0.6]], lid: t < 1.9 }), up = 8 * ease01(part01(t, 2.6, 3.2));
        snbSword(c, X - 6, -29 - up, Math.PI + 0.02, 1); snbSword(c, X - 10, -23 - up, Math.PI + 0.1, 1); for (const n of ['mh', 'oh']) { const h = j(n); blob(c, h[0], h[1], 3.2, 3.2, INK, 0); }
      } },
    { s: 6.4, cam: [[0, 400, 1.8, 418], [4, 540, 2.3, 430], [5.4, 590, 3, 446], [6.4, 622, 3, 446]], amb: [['wind', 0.6]], snd: [[0.4, 'step'], [1.1, 'step'], [1.8, 'step'], [2, filmTune([[0, 196], [0.6, 246.9], [1.2, 293.7], [1.9, 392], [2.6, 293.7]], 0.1)], [2.5, 'step'], [3.2, 'step']], fade: [0.5, 1.1],
      say: [[1.8, 4.4, 'Medjay', 'The Eye can wait until tomorrow.']],
      draw(c, t, F) {
        mdjDesert(c, t, F, 1); const d = t * 36, x = 390 + d; F.shadow(c, x, 28);
        mdjHero(c, F, { x, bare: 1, walk: d, arms: 6, smile: t < 1.8 ? 0 : t < 3.6 && F.talk(t, 1.9, 3.5) ? 0 : part01(t, 3.5, 3.9), mouth: F.talk(t, 1.9, 3.5), pose: [[0, [11, 35, -10, 35, 0.06, 0, 0, 0, 0, 0, 0.1, 0, 0]], [3.4, [11, 35, -10, 35, 0, 0, 0, 0, 0, 0, -0.12, 0, 0], 0.7]] });
      } },
  ],
};
