/* David: A Taller Door. The valley happened as it is written. The cloth the sword was wrapped in has called them both, and now they meet again */
const DVD_K = 0.56; /* Goliath is drawn at this size: at 0.56 one unit of his poses is one unit of the picture */
const DVD_SIT = [0.1, 84, 58, -42, 34, -44, 0.2, 0.3], DVD_SIT_FEET = [[58, 0], [76, 0]];
const DVD_DUCK = [0.62, 26, 46, -72, 12, -74, -0.1, 0.3], DVD_RUB = [0.14, 8, 55, -204, -14, -86, 0.2, 0.5];
/* the whole song: [second, pitch]. For a long time he has only had the first note */
const DVD_SONG = [[0, 293.7], [0.6, 349.2], [1.2, 440], [1.8, 392], [2.4, 349.2], [2.7, 392], [3, 329.6], [3.6, 261.6], [4.2, 293.7], [4.8, 349.2], [5.1, 329.6], [5.4, 293.7]];

/* Goliath. P: one of his poses or keys of them. o as in golDraw. d: how far he has walked */
function dvdGol(c, t, F, x, f, P, o = {}) {
  P = F.pose(P, t).slice(); if (o.palm) P.palm = o.palm;
  const s = DVD_K;
  c.save(); c.translate(x, o.up || 0); c.scale(s, s);
  if (!o.over) blob(c, 0, 5, 100, 13, 'rgba(31,26,23,0.24)', 0);
  golDraw(c, 0, f, P, F.now, o.d != null ? { ...o, st: o.st ?? 26, ph: o.d / s * Math.PI / 160 } : o);
  c.restore();
}
/* his staff, standing on the ground in his main hand */
function dvdStaff(c, j, y = 0, f = 1) { const h = j('mh'); at(c, h[0], h[1], -Math.PI / 2 - 0.05 * f, () => { c.scale(0.84, -0.84 * f); slingStaff(c, (y - h[1]) / 0.84 - 1, INK); }); blob(c, h[0], h[1], 3, 3, INK, 0); }
/* his lower arm again, in front of what he works on */
function dvdArm(c, j) { const a = j('me'), b = j('mh'); strokeLine(c, a[0], a[1], b[0], b[1], INK, 3.9); blob(c, b[0], b[1], 2.9, 2.9, INK, 0); }
/* a small wooden harp, held upright. ring: seconds since a string was touched */
function dvdHarp(c, x, y, a, ring) {
  at(c, x, y, a, () => {
    c.lineCap = c.lineJoin = 'round';
    for (const [col, w] of [[INK, 6.4], ['#a8713c', 3.6]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-9, 10); c.quadraticCurveTo(-17, -8, -10, -26); c.moveTo(9, 10); c.quadraticCurveTo(19, -8, 14, -30); c.moveTo(-14, -24); c.lineTo(18, -29); c.stroke(); }
    for (let i = 0; i < 5; i++) { const q = i === 2 && ring > 0 ? Math.sin(ring * 60) * 1.6 * Math.exp(-ring * 2.4) : 0; c.strokeStyle = '#f6ecd0'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6 + i * 3, 10); c.quadraticCurveTo(-7 + i * 4 + q, -8, -8 + i * 5.2, -25 - i * 0.8); c.stroke(); }
    c.beginPath(); c.roundRect(-13, 7, 26, 11, 4); c.fillStyle = '#8a5430'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); blob(c, 0, 12, 2.4, 2.4, '#3a2417', 0);
  });
}
/* a sheep. low: 1 when it eats or sleeps */
function dvdSheep(c, x, y, f, k, t, low = 0, lie = 0) {
  c.save(); c.translate(x, y); c.scale(f * k, k);
  if (!lie) for (const q of [-13, -7, 9, 14]) strokeLine(c, q, -16, q, 0, INK, 3.6);
  c.translate(0, lie ? 11 : 0);
  for (const [w, col] of [[2.4, INK], [0, '#f3ead6']]) for (const [a, b, r] of [[-15, -22, 9], [-7, -29, 10], [5, -30, 10], [14, -23, 9], [5, -17, 9], [-7, -16, 9]]) blob(c, a, b + Math.sin(t * 1.6 + x) * 0.5, r + w, r + w, col, 0);
  const hy = mix(-30, -14, low); blob(c, 24, hy, 5.4, 8, '#3a2f2a', 1.6, -0.5); strokeLine(c, 18, hy - 5, 13, hy - 3, '#3a2f2a', 4); blob(c, 21, hy - 8, 5, 4, '#f3ead6', 1.4); if (!lie) blob(c, 25, hy - 2, 1.2, 1.2, '#f6ecd0', 0);
  c.restore();
}
/* evening in the valley: one army cheers on the ridge, and what it cheers about lies below */
function dvdValley(c, t, F, quiet) {
  F.sky(c, '#5d4c7c', '#f6b277', -330, -90); blob(c, 250, -128, 26, 26, '#ffe3a8', 0); F.light(c, 250, -128, 190, 0.5, '255,214,150');
  shape(c, [[-900, 0], [-900, -120], [60, -150], [190, -104], [330, -90], [460, -110], [1900, -150], [1900, 0]], '#a56f6c', 0);
  shape(c, [[-900, 0], [-900, -60], [330, -66], [430, -96], [520, -128], [640, -140], [1900, -150], [1900, 0]], '#7d5058', 0);
  for (let i = 0; i < 26; i++) {
    const x = 505 + i * 14, y = x < 640 ? mix(-124, -140, (x - 505) / 135) : -140, hop = quiet ? 0 : Math.abs(Math.sin(t * 5 + i * 1.7)) * 5, a = quiet ? 4 : -9;
    strokeLine(c, x, y - hop, x, y - 12 - hop, '#33222a', 4); blob(c, x, y - 16 - hop, 3.2, 3.2, '#33222a', 0); for (const d of [-1, 1]) strokeLine(c, x, y - 10 - hop, x + d * 5, y - 10 + a - hop, '#33222a', 2);
    if (i % 3 === 0) strokeLine(c, x + 5, y - 4 - hop, x + 7, y - 34 - hop, '#33222a', 1.6);
    if (i % 8 === 3) { const w = Math.sin(t * 4 + i) * 2; strokeLine(c, x, y, x, y - 48, '#33222a', 2); shape(c, [[x, y - 48], [x + 18, y - 45 + w], [x, y - 36]], '#b3452e', 0); }
  }
  shape(c, [[-900, 400], [-900, -34], [300, -46], [520, -52], [1900, -56], [1900, 400]], '#a9805c', 0);
  for (let i = 0; i < 14; i++) blob(c, 120 + i * 67, -36 + i * 17 % 30, 9 + i % 3 * 4, 3, 'rgba(84,54,44,0.3)', 0);
  /* face down, as it is written. The cloak covers him */
  c.save(); c.translate(600, -14); blob(c, 10, 2, 150, 9, 'rgba(46,26,28,0.45)', 0);
  strokeLine(c, -150, 6, 110, 12, '#3a2420', 6); shape(c, [[-150, 1], [-178, 6], [-150, 11]], '#8d8078', 1.6);
  strokeLine(c, -74, -8, -122, -2, INK, 21); strokeLine(c, -74, -8, -122, -2, '#8a5a40', 16);
  for (const [a, b] of [[-9, 140], [-3, 128]]) { strokeLine(c, 60, a, b, -6, INK, 23); strokeLine(c, 60, a, b, -6, '#9a6a2c', 18); } blob(c, 146, -8, 8, 12, '#8a5a40', 2.2);
  c.beginPath(); c.moveTo(-76, 2); c.quadraticCurveTo(-78, -38, -38, -46); c.quadraticCurveTo(10, -50, 44, -34); c.quadraticCurveTo(82, -24, 92, 2); c.closePath(); c.fillStyle = '#7c2b26'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
  c.strokeStyle = 'rgba(40,14,14,0.5)'; c.lineWidth = 2; for (const q of [-30, 0, 34]) { c.beginPath(); c.moveTo(q - 8, -42 + Math.abs(q) * 0.2); c.quadraticCurveTo(q + 6, -20, q, 0); c.stroke(); }
  c.beginPath(); c.moveTo(-112, 2); c.quadraticCurveTo(-114, -34, -88, -35); c.quadraticCurveTo(-68, -34, -68, 2); c.closePath(); c.fillStyle = '#b07a30'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
  c.beginPath(); c.moveTo(-104, -32); c.quadraticCurveTo(-86, -54, -60, -28); c.quadraticCurveTo(-52, -18, -58, -6); c.quadraticCurveTo(-66, -32, -104, -32); c.closePath(); c.fillStyle = '#93302a'; c.fill(); c.stroke();
  strokeLine(c, -96, -26, -84, -30, '#f0c070', 3);
  c.restore();
}
/* the hill where he keeps his sheep, at night */
function dvdHill(c, t, F) {
  F.sky(c, '#141b40', '#4c5c92', -420, -20);
  for (let i = 0; i < 260; i++) { const x = i * 173 % 1500 - 260, y = -60 - i * 97 % 641, r = (0.8 + i % 4 * 0.35) * (0.85 + 0.25 * Math.sin(t * 2 + i)); blob(c, x, y, r, r, i % 7 ? '#e8ecff' : '#ffe9b8', 0); }
  blob(c, 250, -250, 20, 20, '#f6f1dc', 0); F.light(c, 250, -250, 120, 0.3, '220,228,255');
  shape(c, [[-900, 0], [-900, -60], [0, -70], [200, -44], [420, -74], [700, -40], [940, -66], [1900, -50], [1900, 0]], '#36477a', 0);
  c.beginPath(); c.moveTo(-900, 500); c.lineTo(-900, 60); c.quadraticCurveTo(120, 16, 360, 2); c.lineTo(640, 2); c.quadraticCurveTo(900, 14, 1900, 70); c.lineTo(1900, 500); c.closePath(); c.fillStyle = '#4b6a5c'; c.fill(); c.strokeStyle = '#7f9f88'; c.lineWidth = 2.4; c.stroke();
  for (let i = 0; i < 40; i++) { const x = 60 + i * 23, y = 14 + i * 19 % 40; strokeLine(c, x, y, x + 2 + Math.sin(t * 1.5 + i) * 1.5, y - 7, '#6b8c76', 1.8); }
}
const dvdRock = (c, x) => { c.beginPath(); c.moveTo(x - 24, 4); c.quadraticCurveTo(x - 25, -17, x - 10, -20); c.lineTo(x + 8, -21); c.quadraticCurveTo(x + 22, -14, x + 23, 4); c.closePath(); c.fillStyle = '#8890a0'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke(); strokeLine(c, x - 14, -13, x - 2, -15, '#b4bccb', 2.4); };
/* a gate in the arena wall, seen from the sand. x: the middle, h: how high the opening is. stone(y): draws what lies on top */
const DVD_GATE = 600;
function dvdGate(c, t, F, h, open) {
  const x = DVD_GATE, w = 104;
  F.sky(c, '#79b4e0', '#f7ecd0', -420, -40);
  for (const [a, b, r] of [[430, -330, 26], [760, -366, 30]]) for (let i = -2; i < 3; i++) blob(c, a + i * r * 0.9 + t * 3, b + Math.abs(i) * r * 0.22, r, r * (0.72 - Math.abs(i) * 0.14), 'rgba(255,255,255,0.8)', 0);
  /* the road and the hills behind the gate */
  shape(c, [[x - 140, 0], [x - 140, -66], [x - 40, -92], [x + 50, -60], [x + 140, -84], [x + 140, 0]], '#a9b98a', 0); shape(c, [[x - 140, 0], [x - 140, -24], [x + 140, -30], [x + 140, 0]], '#d9bd88', 0);
  const top = -h - 38, wall = (a, b, low = 0) => {
    c.save(); c.beginPath(); c.rect(a, open ? -h : top - 70, b - a, low || 700); c.clip(); c.fillStyle = '#e6d6b2'; c.fillRect(a, -700, b - a, 700);
    for (let r = 0; r < 14; r++) for (let i = -14; i < 34; i++) { c.strokeStyle = 'rgba(120,92,58,0.32)'; c.lineWidth = 1.8; c.strokeRect(i * 62 + r % 2 * 31, -30 - r * 30, 62, 30); }
    c.restore();
  };
  wall(-900, x - w); wall(x + w, 1900); if (!open) { wall(x - w - 1, x + w + 1, 72); strokeLine(c, -900, top - 70, 1900, top - 70, INK, 3); } else for (const [a, b] of [[-900, x - w], [x + w, 1900]]) strokeLine(c, a, -h, b, -h, INK, 2.6);
  for (const d of [-1, 1]) { const a = d < 0 ? x - w - 24 : x + w; c.fillStyle = '#f3e7c8'; c.fillRect(a, -h, 24, h); c.strokeStyle = INK; c.lineWidth = 2.2; c.strokeRect(a, -h, 24, h); for (let i = 1; i < h / 34; i++) strokeLine(c, a, -i * 34, a + 24, -i * 34, 'rgba(90,64,40,0.5)', 1.8); }
  c.fillStyle = '#e5cc98'; c.fillRect(-900, 0, 2800, 600); strokeLine(c, -900, 0, x - w, 0, 'rgba(90,64,40,0.6)', 2); strokeLine(c, x + w, 0, 1900, 0, 'rgba(90,64,40,0.6)', 2);
}
/* the long stone over the gate, its lower edge at y. words: what is cut into it */
function dvdLintel(c, y, words, chip) {
  const x = DVD_GATE, w = 136;
  shape(c, chip ? [[x - w, y], [x - w, y - 36], [x + w, y - 36], [x + w, y], [x + 82, y], [x + 72, y - 10], [x + 58, y - 14], [x + 46, y - 7], [x + 36, y]] : [[x - w, y], [x - w, y - 36], [x + w, y - 36], [x + w, y]], '#f6ecd2', 2.4);
  if (chip) { c.strokeStyle = '#5a4028'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 58, y - 14); c.lineTo(x + 65, y - 22); c.lineTo(x + 56, y - 28); c.lineTo(x + 62, y - 36); c.moveTo(x + 65, y - 22); c.lineTo(x + 84, y - 27); c.stroke(); }
  /* he only learned to write this year, and he took his time */
  if (words) { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 27px Georgia, "Times New Roman", serif'; [...words].forEach((l, i) => at(c, x + (i - (words.length - 1) / 2) * 31, y - 17 + (i % 2 ? 1 : -0.6), [0.03, -0.04, 0, 0.05, -0.02, 0.04, -0.03][i % 7], () => { c.fillStyle = '#fffaf0'; c.fillText(l, 1.2, 1.4); c.fillStyle = '#5a4028'; c.fillText(l, 0, 0); })); }
}
/* the Highlander down on one knee, busy with his boot. up: 1 when he looks up */
function dvdBoot(c, t, F, x, up) {
  const pull = Math.sin(t * 5) * (up ? 0 : 1.6);
  at(c, x + 62, -60, Math.PI / 2 + 0.06, () => drawWeapon(c, 'claymore', -30, 0, 0, 1, F.now, INK)); blob(c, x + 59, 2, 13, 3.6, '#c98a62', 0);
  F.shadow(c, x, 34);
  F.hero(c, 'guanyu', { x, f: -1, bare: 1, dead: 1, pose: [[0, [10, 43 + pull, 5, 43 - pull, 0.3, 17, 22, 0, -30, -2, 0.24, 0, 0]], ...(up ? [[up - 0.01, [14, 39, 8, 41, 0.2, 17, 22, 0, -30, -2, -0.05, 0, 0], 0.6]] : [])] });
}

FILMS.huangzhong = {
  open: [
    { s: 5, cam: [[0, 480, 1.42, 408], [5, 470, 1.55, 412]], amb: [['crowd', 0.45], ['wind', 0.3]], snd: [[0.3, 'cheer']],
      draw(c, t, F) {
        dvdValley(c, t, F);
        c.beginPath(); c.moveTo(-900, 400); c.lineTo(-900, -6); c.lineTo(260, -4); c.bezierCurveTo(380, -4, 440, 26, 700, 30); c.lineTo(1900, 34); c.lineTo(1900, 400); c.closePath(); c.fillStyle = '#6d4a40'; c.fill();
        const j = F.hero(c, 'huangzhong', { x: 318, y: 0, k: 1.4, bare: 1, pose: [[0, 'hang'], [2.6, 'sad', 1.2]] });
        const h = j('oh'); drawSling(c, h[0], h[1], Math.PI / 2 + Math.sin(t * 1.6) * 0.1, 0, { empty: true, len: 24 });
      } },
    { s: 6.2, cam: [[0, 500, 2.2, 420], [3.2, 500, 2.3, 424], [6.2, 500, 2.2, 432]], amb: [['wind', 0.25]], snd: [[0.9, filmTune([[0, 293.7]], 0.16)]], fade: [0.6, 0.4],
      draw(c, t, F) {
        dvdHill(c, t, F); dvdSheep(c, 386, 2, 1, 0.9, t, 1, 1); dvdSheep(c, 596, 4, -1, 0.95, t, 0.2 + 0.2 * Math.sin(t)); dvdRock(c, 480);
        const G = [32, 18, 25, 25, 0.1, 25, 28, 0, 20, 0, 0.2, 0, 0], a = G.slice(), b = G.slice(), up = G.slice(), low = G.slice();
        a[0] = 25; a[1] = 14; b[0] = 33; b[1] = 12; up[0] = 34; up[1] = 24; up[4] = -0.04; up[10] = -0.5; low[0] = 30; low[1] = 26; low[4] = 0.2; low[10] = 0.62;
        const j = F.hero(c, 'huangzhong', { x: 482, bare: 1, pose: [[0, G], [0.7, a, 0.2], [1.1, G, 0.4], [1.8, b, 0.4], [2.3, G, 0.3], [2.7, up, 0.7], [4.6, low, 0.8]], lid: t > 5 });
        const h = j('oh'); dvdHarp(c, h[0] + 6, h[1] - 6, 0.12, t - 0.9); blob(c, h[0], h[1], 2.6, 2.6, INK, 0); dvdArm(c, j);
        if (t > 0.9 && t < 2.2) { const u = t - 0.9; c.strokeStyle = `rgba(255,236,180,${0.8 * (1 - u / 1.3)})`; c.lineWidth = 1.8; c.beginPath(); c.arc(h[0] + 6, h[1] - 14, 22 + u * 34, 0, TAU); c.stroke(); }
      } },
    { s: 4.6, cam: [[0, 528, 2.1, 430], [4.6, 524, 2.45, 450]], amb: [['fire', 0.4]], snd: [[0.7, 'cloth'], [2.1, 'cloth'], [3.3, 'horn']], fade: [0.4, 0],
      draw(c, t, F) {
        c.fillStyle = '#5b463a'; c.fillRect(-900, -900, 2800, 900); for (let r = 0; r < 8; r++) for (let i = -4; i < 20; i++) { c.strokeStyle = 'rgba(30,18,14,0.35)'; c.lineWidth = 2; c.strokeRect(i * 70 + r % 2 * 35, -34 - r * 34, 70, 34); }
        c.fillStyle = '#6f5644'; c.fillRect(-900, 0, 2800, 600); F.light(c, 680, -70, 380, 0.5 + Math.sin(t * 9) * 0.015);
        const got = t > 2.1, up = ease01(part01(t, 2.1, 3));
        const j = F.hero(c, 'huangzhong', { x: 486, bare: 1, pose: [[0, [32, 28, 18, 36, 0.2, 1, 9, 0, -9, 0, 0.36, 0, 0]], [0.4, [42, 30, 22, 36, 0.3, 2, 9, 0, -9, 0, 0.4, 0, 0], 0.5], [1.1, [34, 34, 24, 36, 0.24, 2, 9, 0, -9, 0, 0.42, 0, 0], 0.5], [2.1, [33, 2, 18, 36, 0.08, 1, 9, 0, -9, 0, 0.3, 0, 0], 0.9]] });
        /* a long stone shelf, and the sword on it: longer than he is */
        shape(c, [[372, -40], [716, -40], [716, -28], [372, -28]], '#b9a58c', 2.2); for (const x of [392, 670]) shape(c, [[x, -28], [x + 26, -28], [x + 22, 0], [x + 4, 0]], '#9a8670', 2);
        strokeLine(c, 384, -48, 426, -48, INK, 10); strokeLine(c, 386, -48, 426, -48, '#8a5430', 6.4); blob(c, 384, -48, 7, 7, '#d99a35', 2); shape(c, [[424, -62], [433, -62], [433, -40], [424, -40]], '#d99a35', 2);
        shape(c, [[560, -55], [640, -54], [662, -47], [640, -41], [560, -41]], '#c5cbd2', 2);
        c.beginPath(); c.moveTo(434, -59); for (let i = 1; i < 8; i++) c.lineTo(434 + i * 22, -58 - i % 2 * 2 + (got ? 0 : Math.sin(t * 3 + i) * 0.3)); c.lineTo(594, -40); c.lineTo(434, -40); c.closePath(); c.fillStyle = '#f4ecd8'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
        shape(c, [[434, -52], [591, -52], [592, -46], [434, -46]], '#b3261e', 0); for (let i = 0; i < 6; i++) strokeLine(c, 450 + i * 24, -58, 444 + i * 24, -41, 'rgba(90,64,40,0.5)', 1.5);
        const h = j('mh'); if (got) F.strip(c, h[0], h[1], Math.PI / 2 - 0.1, mix(18, 32, up), t, 8); else F.strip(c, 520, -41, Math.PI / 2, 12, t, 8);
        dvdArm(c, j);
        shape(c, [[686, -40], [704, -40], [708, -47], [698, -50], [687, -49], [680, -53]], '#b5652f', 1.8); blob(c, 680, -59, 3, 6, '#ffb01f', 0); blob(c, 680, -57, 1.5, 3, '#fff3b8', 0);
        const w = ease01(part01(t, 3.5, 4.6)); if (w) { c.fillStyle = `rgba(255,244,214,${w})`; c.fillRect(-900, -900, 2800, 2000); }
      } },
    { s: 4.2, arena: 'dusk', cam: [[0, 470, 2.1, 430], [4.2, 480, 1.7, 424]], amb: [['crowd', 0.8]], snd: [[0.8, 'boom'], [1.7, 'boom'], [2.6, 'boom']], shake: [[0.8, 4], [1.7, 7], [2.6, 11]],
      draw(c, t, F) {
        /* a shadow with a crest on its helmet comes over the sand, one step at a time */
        const u = mix(mix(1000, 800, ease01(part01(t, 0.5, 0.9))), mix(0, -330, ease01(part01(t, 2.3, 2.8))) + 590, ease01(part01(t, 1.4, 1.9)));
        c.fillStyle = 'rgba(58,34,30,0.46)'; c.beginPath(); c.moveTo(1600, -38); c.lineTo(u + 170, -34); c.quadraticCurveTo(u + 118, -32, u + 112, -12); c.lineTo(u + 88, -10); c.quadraticCurveTo(u + 70, -20, u + 44, -17); for (let i = 0; i < 25; i++) { const a = -1.75 - i * 0.12, r = i > 1 && i < 15 ? 1.22 : 1; c.lineTo(u + 44 + Math.cos(a) * 38 * r, 2 + Math.sin(a) * 19 * r); } c.quadraticCurveTo(u + 66, 22, u + 88, 14); c.lineTo(u + 112, 14); c.quadraticCurveTo(u + 118, 34, u + 170, 36); c.lineTo(1600, 40); c.closePath(); c.fill();
        const dark = ease01(part01(t, 2.3, 2.8)), blink = t > 0.35 && t < 0.55 || t > 0.75 && t < 0.95;
        F.shadow(c, 440, 22);
        const j = F.hero(c, 'huangzhong', { x: 440, bare: 1, pose: [[0, [24, -18, -4, 38, -0.08, 0, 9, 0, -9, 0, 0.1, 0, 0]], [1.1, [13, 34, -6, 38, 0, 0, 9, 0, -9, 0, 0, 0, 0], 0.5], [2.7, [16, 28, -10, 34, -0.2, 2, 8, 0, -14, 0, -0.5, 0, 0], 0.5]], lid: blink, mouth: t > 3 ? 0.4 : 0 }), h = j('oh');
        F.strip(c, h[0], h[1], Math.PI / 2 + 0.1, 26, t, 7); blob(c, h[0], h[1], 2.6, 2.6, INK, 0);
        if (dark) { c.fillStyle = `rgba(58,34,30,${0.32 * dark})`; c.fillRect(-900, -900, 2800, 2000); }
      } },
    { s: 6, cam: [[0, 548, 1.42, 444], [6, 552, 1.5, 450]], amb: [['crowd', 0.15]], snd: [[0.3, 'step']],
      say: [[1.5, 3.1, 'David', 'Does it hurt?'], [3.8, 5.7, 'Goliath', 'Only the gate.']],
      draw(c, t, F) {
        dvdGate(c, t, F, 190); dvdLintel(c, -190, '', 1);
        shape(c, [[664, 12], [668, -2], [682, -5], [692, 3], [690, 13]], '#f6ecd2', 2); for (let i = 0; i < 7; i++) { const u = (t * 0.6 + i / 7) % 1; blob(c, 640 + i * 6, -176 + u * 170, 1.8, 1.8, `rgba(160,132,94,${0.9 * (1 - u)})`, 0); }
        const R = DVD_RUB.slice(), r = t < 3.4 ? 1 : 0; R[2] += Math.sin(t * 5) * 4 * r; R[3] += Math.cos(t * 5) * 3 * r;
        dvdGol(c, t, F, 596, -1, [[0, R], [4.2, GOL_POSE.stand, 0.8]], { mood: t > 5 ? 2 : t < 1.2 ? 1 : 0, palm: t < 4.2 ? 10 : 0 });
        F.shadow(c, 450, 24); const j = F.hero(c, 'huangzhong', { x: 450, bare: 1, pose: [13, 34, -6, 38, -0.08, 0, 9, 0, -9, 0, -0.42, 0, 0], mouth: F.talk(t, 1.5, 2.4) }), h = j('oh');
        F.strip(c, h[0], h[1], Math.PI / 2 + 0.1, 26, t, 7);
      } },
  ],

  turn: [
    { s: 4.6, arena: 'market', cam: [[0, 480, 1.7, 420], [4.6, 474, 2.2, 436]], amb: [['crowd', 0.4]], snd: [[0.6, 'cloth'], [1.8, 'cloth'], [3, 'cloth']],
      draw(c, t, F) {
        const g = ease01(part01(t, 0.2, 1));
        if (t < 1) { at(c, 602, -60, Math.PI / 2 + 0.06, () => drawWeapon(c, 'claymore', -30, 0, 0, 1, F.now, INK)); F.shadow(c, 540, 34); F.hero(c, 'guanyu', { x: 540, f: -1, bare: 1, dead: 1, pose: FILM_POSE.still.map((v, i) => mix(v, [10, 43 + Math.sin(t * 5) * 1.6, 5, 43 - Math.sin(t * 5) * 1.6, 0.3, 17, 22, 0, -30, -2, 0.24, 0, 0][i], g)) }); }
        else dvdBoot(c, t, F, 540, 0);
        F.shadow(c, 416, 22); const j = F.hero(c, 'huangzhong', { x: 416, bare: 1, pose: [[0, [-23, 13, -7, 38, 0, 0, 8, 0, -7, 0, -0.25, 0, 0]], [0.4, [-23, 13, -7, 38, 0.02, 0, 8, 0, -7, 0, 0.02, 0, 0], 0.7]] });
        dvdStaff(c, j); const h = j('oh'); drawSling(c, h[0], h[1], Math.PI / 2 + Math.sin(t * 2) * 0.08, 0, { empty: true, len: 22 });
        /* straight across, from his eyes to that forehead */
        const u = part01(t, 2.3, 3.4); if (u) { const a = j('hd'); c.setLineDash([5, 6]); strokeLine(c, a[0] + 14, a[1], mix(a[0] + 14, 506, u), mix(a[1], -89, u), '#fff6dc', 2.4); c.setLineDash([]); }
      } },
    { s: 3.8, arena: 'market', cam: [[0, 440, 2.7, 458], [3.8, 440, 3, 470]], amb: [['crowd', 0.15]], snd: [[0.2, 'whoosh'], [1.1, 'whoosh']],
      draw(c, t, F) {
        dvdBoot(c, t, F, 540, 0);
        const spin = t < 1.5, q = TAU * (1.75 - 1.25 * t) , hang = Math.PI / 2 + Math.sin((t - 1.5) * 7) * 0.5 * Math.exp(-(t - 1.5) * 2);
        F.shadow(c, 416, 22); const j = F.hero(c, 'huangzhong', { x: 416, bare: 1, pose: [[0, [-23, 13, 25, 14, 0.05, 1, 10, 0, -9, 0, 0, 0, 0]], [1.5, [-23, 13, 30, 8, 0, 0, 10, 0, -9, 0, 0.1, 0, 0], 0.5], [2.1, [-23, 13, 32, 4, -0.08, 0, 10, 0, -9, 0, 0.36, 0, 0], 0.5]] });
        dvdStaff(c, j); const h = j('oh'); drawSling(c, h[0], h[1], spin ? 0 : hang, spin ? q || 0.01 : 0, { flat: 1, len: 27, blur: 0.6, dir: -1 }); blob(c, h[0], h[1], 2.8, 2.8, INK, 0);
      } },
    { s: 2.4, cam: [[0, 600, 1.9, 384], [2.4, 600, 2, 384]], amb: [['wind', 0.5]], draw(c, t, F) { dvdValley(c, t, F, 1); } },
    { s: 5, arena: 'market', cam: [[0, 444, 2.9, 440], [1.3, 444, 2.9, 440], [2.6, 470, 2, 432], [5, 470, 2.1, 436]], amb: [['crowd', 0.15]], snd: [[0.75, 'click']],
      say: [[2.1, 4.7, 'David', 'I always know where to aim.']],
      draw(c, t, F) {
        dvdBoot(c, t, F, 540, 1);
        F.shadow(c, 416, 22); const j = F.hero(c, 'huangzhong', { x: 416, bare: 1, pose: [[0, [-23, 13, 32, 4, -0.08, 0, 10, 0, -9, 0, 0.36, 0, 0]], [0.3, [-23, 13, 30, 12, 0, 0, 10, 0, -9, 0, 0.4, 0, 0], 0.4], [1.4, [-23, 13, 0, 38, 0.1, 1, 10, 0, -9, 0, 0.42, 0, 0], 0.8]], mouth: F.talk(t, 2.1, 3.7) * 0.7 });
        dvdStaff(c, j); const h = j('oh'); drawSling(c, h[0], h[1], Math.PI / 2, 0, { empty: t > 0.4, len: 24 });
        if (t > 0.4) { const u = t - 0.4, y = -44 + 360 * u * u; drawStone(c, 443 + Math.max(0, Math.min(8, (u - 0.33) * 22)), y < -4 ? y : -4 - Math.abs(Math.sin((u - 0.33) * 13)) * 9 * Math.exp(-(u - 0.33) * 6), 4.6); }
      } },
    { s: 7, arena: 'market', cam: [[0, 420, 1.32, 428], [2.2, 400, 1.4, 430], [7, 400, 1.62, 436]], amb: [['crowd', 0.25]], snd: [[0.1, 'boot'], [0.9, 'boot'], [2.05, 'boom'], [5.5, 'horn']], shake: [[0.1, 3], [0.9, 4], [2.05, 13]],
      say: [[4.1, 6.7, 'Goliath', 'Nobody stays down here. I checked.']],
      draw(c, t, F) {
        dvdBoot(c, t, F, 560, 0.01);
        const x = mix(160, 314, part01(t, 0, 1.1)), hop = t > 2.05 ? Math.max(0, Math.sin((t - 2.05) * 9)) * 13 * (t < 2.4) : 0, s = ease01(part01(t, 1.2, 2.05)), feet = s ? { step: [mix(-22, 58, s), -Math.sin(s * Math.PI) * 8], step2: [mix(26, 76, s), 0] } : {};
        const down = [0.5, 80, 138, -10, 36, -42, 0.3, 0], give = [0.3, 82, 122, -52, 36, -44, 0.16, 0.2], pick = t > 3.35 && t < 4.75;
        const P = [[0, GOL_POSE.walk], [1.1, DVD_SIT, 0.95], [2.7, down, 0.6], [3.4, give, 0.6], [5, DVD_SIT, 0.8]];
        dvdGol(c, t, F, x, 1, P, { ...feet, ...(t < 1.1 ? { d: x } : {}), st: 26 * (1 - part01(t, 0.8, 1.1)), mood: t > 4.2 ? 2 : 0, palm: 12 });
        F.shadow(c, 454, 22); const turn = t > 1.4 ? -1 : 1;
        const j = F.hero(c, 'huangzhong', { x: 454, y: -hop, f: turn, bare: 1, pose: [[0, [-23, 13, 0, 38, 0.1, 1, 10, 0, -9, 0, 0.42, 0, 0]], [1.4, [-23, 13, 0, 38, -0.04, 0, 10, 0, -9, 0, -0.3, 0, 0], 0.4], [2.6, [-23, 13, 0, 38, 0.04, 0, 10, 0, -9, 0, 0.05, 0, 0], 0.5], [4, [-23, 13, 34, 30, 0.14, 1, 10, 0, -9, 0, 0.2, 0, 0], 0.5], [5.2, [-23, 13, 22, 20, 0, 0, 10, 0, -9, 0, 0.1, 0, 0], 0.6]] });
        dvdStaff(c, j, -hop, turn); const h = j('oh'), G = F.pose(P, t);
        if (pick) drawStone(c, x + G[2] - 8, G[3] + 2 - 9 * part01(t, 3.4, 3.7), 4.6); else if (t >= 4.75) drawStone(c, h[0] - 2, h[1] - 5, 4.6); else drawStone(c, 440, -4 - hop * 0.6, 4.6);
        if (t > 2.05 && t < 3.2) for (const d of [-1, 1]) puffs(c, x - 20 + d * 70, -6, (t - 2.05) / 1.15, 26, '214,150,110');
      } },
  ],

  end: [
    { s: 2.8, cam: [[0, 530, 2.3, 446], [2.8, 530, 2.5, 456]], amb: [['fire', 0.3]], snd: [[0.2, 'pen']],
      draw(c, t, F) {
        F.desk(c, t);
        F.clerk(c, { x: 602, f: -1, empty: 1, pose: [27, 12 + (t < 1 ? Math.sin(t * 24) * 1.2 : 0), 20, 16, 0.2, 8, 8, 0, -4, 0, t < 1.2 ? 0.4 : 0.1, 0, 0], hold: dvdPen });
        F.hero(c, 'huangzhong', { x: 462, bare: 1, pose: [[0, [16, 30, -6, 38, 0.1, 0, 10, 0, -10, 0, 0.2, 0, 0]], [0.8, [43, 14, -6, 36, 0.3, 1, 12, 0, -14, 0, 0.24, 0, 0], 0.5]] });
        F.deskFront(c, t);
      } },
    { s: 5.2, cam: [[0, 480, 1, 270], [5.2, 480, 1.08, 270]], amb: [['fire', 0.3]], snd: [[2.1, 'pen'], [2.8, 'pen'], [3.4, 'pen'], [4, 'pen']],
      say: [[0.6, 2.7, 'David', 'He has a name. Same size.']],
      draw(c, t) {
        c.fillStyle = '#4a372a'; c.fillRect(-900, -900, 2800, 1800); shape(c, [[160, -260], [800, -250], [812, 330], [148, 330]], '#f3e7c8', 4); strokeLine(c, 236, -250, 232, 330, 'rgba(179,86,60,0.5)', 2.5);
        for (let i = 0; i < 5; i++) strokeLine(c, 260, -118 + i * 72, 770, -118 + i * 72, 'rgba(90,64,40,0.22)', 2);
        const ink = (s, px, y, k, x1) => { c.save(); c.beginPath(); c.rect(250, y - 80, k * x1, 110); c.clip(); c.font = `700 ${px}px Georgia, "Times New Roman", serif`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#33241a'; c.fillText(s, 262, y); c.restore(); };
        ink('DAVID', 66, -122, 1, 500); ink('six cubits and a span', 27, -50, 1, 500);
        const s = part01(t, 2.1, 2.5), k = part01(t, 2.8, 4.5), pen = (x, y) => { strokeLine(c, x, y, x + 62, y - 104, INK, 9); strokeLine(c, x + 5, y - 9, x + 62, y - 104, '#fffaf0', 5); shape(c, [[x + 30, y - 50], [x + 84, y - 150], [x + 92, y - 96], [x + 52, y - 52]], '#f6f0e0', 3); };
        if (s) strokeLine(c, 258, -58, mix(258, 544, s), -60, '#33241a', 3.6);
        ink('GOLIATH', 66, 26, k, 400);
        const back = ease01(part01(t, 1.9, 2.4)), y = 20 + Math.sin(t * 2) * 2 + back * 320, x = 330 - back * 160;
        strokeLine(c, x - 230, y + 290, x - 64, y + 70, INK, 44); strokeLine(c, x - 64, y + 70, x - 18, y - 2, INK, 34); blob(c, x - 22, y + 2, 26, 24, INK, 0); strokeLine(c, x - 14, y - 10, x + 8, y - 56, INK, 15);
        if (t > 1.9) pen(...(t < 2.1 ? [mix(700, 258, part01(t, 1.9, 2.1)), -58] : t < 2.5 ? [mix(258, 544, s), -60] : t < 2.8 ? [mix(544, 258, part01(t, 2.5, 2.8)), mix(-60, 10, part01(t, 2.5, 2.8))] : t < 4.5 ? [250 + k * 360, 4 + Math.sin(t * 22) * 16] : [mix(610, 690, part01(t, 4.5, 5)), 30]));
      } },
    { s: 4.8, cam: [[0, 480, 1.5, 446], [1.2, 480, 1.5, 446], [4.8, 486, 1.62, 466]], amb: [['wind', 0.3]], snd: [[0.35, 'step'], [0.85, 'step'], [1.9, 'cloth'], [3.2, 'cloth'], [3.4, filmTune([[0, 293.7], [0.5, 349.2]], 0.1)]],
      draw(c, t, F) {
        const X = F.railX('huangzhong'), up = ease01(part01(t, 1.3, 2.3)), U = 108, on = t > 3.2;
        c.save(); c.translate(0, -U - 8); F.rail(c, t, 'huangzhong'); if (on) F.tied(c, X, t); c.restore();
        /* the wall under the seat: from the sand the rail is far too high for him */
        c.fillStyle = '#e2cfa6'; c.fillRect(-900, -U - 8, 2800, U + 8); for (let r = 0; r < 4; r++) for (let i = -4; i < 20; i++) { c.strokeStyle = 'rgba(120,92,58,0.35)'; c.lineWidth = 1.8; c.strokeRect(i * 66 + r % 2 * 33, -29 - r * 29, 66, 29); }
        shape(c, [[-900, -U - 12], [1900, -U - 12], [1900, -U - 2], [-900, -U - 2]], '#f6ecd2', 2); c.fillStyle = '#e0c48e'; c.fillRect(-900, 0, 2800, 600); strokeLine(c, -900, 0, 1900, 0, INK, 2);
        const x = X - 34, jump = t < 1.1 ? Math.max(0, Math.sin(t * 6.3)) * 13 : 0, y = -jump - up * U, gx = x - 84, palm = [0.12, 10, 82, -up * U + 9, -14, -86, mix(0.3, -0.06, up), 1], wait = GOL_POSE.look.slice(); wait[2] = 30; wait[3] = -84; wait[4] = -14; wait[5] = -86; wait[7] = 0.6;
        const low = [0.66, 44, 82, 8, 10, -40, 0.1, 1], rise = t < 1.3 ? low : low.map((v, i) => mix(v, palm[i], up));
        if (t >= 1.3) rise[3] = -up * U + 9;
        dvdGol(c, t, F, gx, 1, t < 1.3 ? [[0, wait], [0.6, low, 0.7]] : rise, { mood: on ? 2 : 0, palm: 8 });
        if (up < 0.5) F.shadow(c, x, 22);
        const j = F.hero(c, 'huangzhong', { x, y, bare: 1, pose: [[0, [22, -38, 14, -39, 0, 0, 7, 0, -7, 0, -0.35, 0, 0]], [1.1, [14, 30, -12, 32, 0, 3, 8, 0, -8, 0, -0.1, 0, 0], 0.3], [2.3, [40, 3, 32, 5, 0.1, 1, 7, 0, -7, 0, 0.16, 0, 0], 0.5], [3.7, [12, 36, -3, 38, 0, 0, 7, 0, -7, 0, 0.1, 0, 0], 0.5]] });
        if (!on) { const h = j('mh'); F.strip(c, h[0], h[1], Math.PI / 2, 28, t, 8); blob(c, h[0], h[1], 2.8, 2.8, INK, 0); }
      } },
    { s: 4.4, cam: [[0, 600, 1.75, 662], [4.4, 600, 1.62, 636]], amb: [['wind', 0.2]], snd: [[0.4, 'clink'], [0.9, 'clink'], [1.4, 'clink'], [1.9, 'clink'], [2.4, 'clink'], [3.3, 'boom']], shake: [[3.3, 5]],
      draw(c, t, F) {
        dvdGate(c, t, F, 275, 1);
        const set = ease01(part01(t, 2.9, 3.3)), y = -281 + 6 * set + (set ? 0 : Math.sin(t * 17) * 0.8);
        for (const x of [512, 688]) { strokeLine(c, x, -146, x, 20, INK, 8); strokeLine(c, x, -146, x, 20, '#a8713c', 4.6); } shape(c, [[470, -155], [730, -155], [730, -146], [470, -146]], '#b98a4c', 2); strokeLine(c, 512, -130, 688, -20, '#8a5a30', 4);
        dvdLintel(c, y, 'GOLIATH');
        const hit = Math.max(0, Math.sin(t * 12.57 + 1.2)), man = (x, f, cloth, hair, beard) => { const w = t < 2.8 ? hit : 0; F.man(c, { x, y: -155, f, k: 1, dead: 1, cloth, hair, beard, hat: 'cap', capCol: '#8a6a4a', pose: [[0, [mix(14, 32, w), mix(-20, -14, w), 20, -30, 0.06, 1, 9, 0, -9, 0, -0.35, 0, 0]], [2.9, [12, 34, -8, 36, -0.04, 0, 9, 0, -9, 0, -0.3, 0, 0], 0.5]], hold: q => at(q, 0, 0, t > 2.9 ? 1.2 : mix(-1.8, -0.5, w), () => { strokeLine(q, -5, 0, 17, 0, INK, 4.6); strokeLine(q, -5, 0, 17, 0, '#a8713c', 2.6); shape(q, [[13, -8], [22, -8], [22, 8], [13, 8]], '#8f96a0', 1.6); }) }); };
        man(526, -1, '#8a9a5c', '#5c3a22', 1); man(674, 1, '#b3704c', '#3a2417', 0);
        F.hero(c, 'guanyu', { x: 600, y: -155, bare: 1, dead: 1, pose: [[0, [20, -36 + Math.sin(t * 17) * 0.8, -20, -36 + Math.sin(t * 17) * 0.8, 0, 3, 17, 0, -17, 0, -0.1, 0, 0]], [3.4, [14, 33, -14, 33, -0.1, 0, 12, 0, -12, 0, -0.45, 0, 0], 0.6]] });
        if (t > 3.3 && t < 4.2) for (const x of [490, 710]) puffs(c, x, -276, (t - 3.3) / 0.9, 16, '226,208,170');
      } },
    { s: 5, cam: [[0, 572, 1.22, 448], [5, 582, 1.24, 450]], amb: [['wind', 0.15]], snd: [[0.1, 'boot'], [1, 'boot'], [1.9, 'boot'], [3.6, filmTune([[0, 293.7], [0.5, 349.2], [1, 440]], 0.1)]],
      say: [[2.3, 4.2, 'David', 'You can stand up.']],
      draw(c, t, F) {
        dvdGate(c, t, F, 275); dvdLintel(c, -275, 'GOLIATH');
        const x = mix(420, 600, part01(t, 0, 2.1));
        /* he comes along the road behind the wall, bent down for a gate that is no longer there */
        c.save(); c.beginPath(); c.rect(DVD_GATE - 104, -275, 208, 400); c.clip();
        dvdGol(c, t, F, x, 1, [[0, DVD_DUCK], [3.2, [0, 0, 30, -88, -14, -88, -0.1, 0.35], 1.1]], { d: t < 2.1 ? x : null, st: 26 * (1 - part01(t, 1.8, 2.1)), mood: t > 4 ? 2 : 0 });
        c.restore();
        F.shadow(c, 762, 22); const j = F.hero(c, 'huangzhong', { x: 762, y: 6, f: -1, bare: 1, pose: [[0, [-23, 13, -6, 38, 0, 0, 8, 0, -8, 0, -0.2, 0, 0]], [3.2, [-23, 13, -6, 38, -0.08, 0, 8, 0, -8, 0, -0.45, 0, 0], 0.9]], mouth: F.talk(t, 2.3, 3.3) }); dvdStaff(c, j, 6, -1);
      } },
    { s: 8.4, cam: [[0, 452, 2.1, 430], [3, 452, 1.95, 430], [8.4, 440, 1.2, 446]], amb: [['wind', 0.2]], fade: [0.6, 1.4],
      /* the harp, and one deep voice half a line behind */
      snd: [[0.6, filmTune(DVD_SONG, 0.14)], [1.8, () => { for (const [w, f] of DVD_SONG) if (w < 5) filmNote('triangle', f / 4, 0.85, 0.2, 0.12, 420, w); }]],
      draw(c, t, F) {
        dvdHill(c, t, F); dvdSheep(c, 600, 4, -1, 0.95, t, 0.1 + 0.1 * Math.sin(t)); dvdSheep(c, 660, 8, -1, 0.85, t, 1, 1); dvdSheep(c, 220, 10, 1, 0.9, t, 1, 1);
        const sway = Math.sin(t * 2.6) * 0.03, G = DVD_SIT.slice(); G[0] += sway; G[6] += sway * 2;
        dvdGol(c, t, F, 336, 1, G, { up: 2, step: DVD_SIT_FEET[0], step2: DVD_SIT_FEET[1], mood: 2 });
        dvdRock(c, 480);
        const q = Math.sin(t * 5.2) * 4, j = F.hero(c, 'huangzhong', { x: 482, bare: 1, pose: [31 + q, 14 + Math.cos(t * 10.4) * 2, 25, 25, 0.06 + sway, 25, 28, 0, 20, 0, 0.1 + sway * 3, 0, 0], lid: t > 2.4 }), h = j('oh');
        dvdHarp(c, h[0] + 6, h[1] - 6, 0.12, (t * 1.67) % 1 + 0.02); blob(c, h[0], h[1], 2.6, 2.6, INK, 0); dvdArm(c, j);
      } },
  ],
};
function dvdPen(q) { strokeLine(q, 1, 2, 11, -16, INK, 3); strokeLine(q, 1, 2, 11, -16, '#f3ead2', 1.6); }
