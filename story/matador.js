/* The Matador: A Suit of Lights. He ran the deliveries for a workshop of seamstresses. The suit was an order nobody paid for, and he has never met a bull */
const MT_SUIT = '#5b2a6e', MT_GOLD = '#e0b43c', MT_RED = '#c8202a', MT_CHAIR = 0.11;
const MT_CHIMES = filmTune([[0, 1046.5], [0.14, 1318.5], [0.3, 1568]], 0.05);
/* himself in his working clothes, the seamstresses, old Doña Pilar */
const MT_HIM = { cloth: '#efe6d2', hair: '#1f1a17', bun: 1, belt: MT_RED };
const MT_GIRLS = [['#4f7a8a', '#3a2418', 1], ['#b3563c', '#6b4426', 0.95], ['#6f8a4a', '#1f1a17', 1.02], ['#c08a3c', '#8a4a26', 0.96], ['#8a5a7c', '#2a1c14', 1]].map(([cloth, hair, k]) => ({ cloth, hair, k, bun: 1 }));
const mtSew = (t, i) => { const u = 0.5 + 0.5 * Math.sin(t * 3.4 + i * 1.9); return [20 + u * 9, 15 - u * 17, 20, 17, 0.16, 25, 28, 0, 20, 0, 0.24 - u * 0.08, 0, 0]; };

/* the red cloth on its rod, held at x, y. sw: how far the hem hangs behind the hand. long: down to the hem */
function mtCloth(c, x, y, a, sw, t, long = 72, rod = 54) {
  const n = 8, ca = Math.cos(a), sa = Math.sin(a), top = [], bot = [], d = ca < 0 ? -1 : 1; sw = clamp(sw, -long * 0.9, long * 0.9);
  for (let i = 0; i <= n; i++) { const q = i / n, u = 4 + q * (rod - 4), px = x + ca * u, py = y + sa * u; top.push([px, py]); bot.push([px + sw * (0.75 + q * 0.25) + (q - 0.4) * 22 * ca + Math.sin(t * 4 + i) * 1.6, Math.min(-1, py + Math.sqrt(long * long - sw * sw * 0.9) + (i % 2 ? 3 : 0))]); }
  const E = top[n], G = bot[n], A = top[0], B = bot[0];
  c.beginPath(); c.moveTo(E[0], E[1]); c.quadraticCurveTo(E[0] + sw * 0.3 + 10 * d, (E[1] + G[1]) / 2, G[0] + 7 * d, G[1] - 5); c.lineTo(G[0] - 5 * d, G[1]); c.closePath(); c.fillStyle = '#e8b93a'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.4; c.stroke();
  c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(E[0], E[1]); c.quadraticCurveTo(E[0] + sw * 0.25 + 3 * d, (E[1] + G[1]) / 2, G[0], G[1]);
  for (let i = n - 1; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]);
  c.quadraticCurveTo(A[0] + sw * 0.25 - 3 * d, (A[1] + B[1]) / 2, A[0], A[1]); c.closePath(); c.fillStyle = MT_RED; c.fill(); c.lineWidth = 1.8; c.stroke();
  c.strokeStyle = '#8e1219'; c.lineWidth = 2; for (const i of [1, 3, 5, 7]) { c.beginPath(); c.moveTo(mix(top[i][0], bot[i][0], 0.12), mix(top[i][1], bot[i][1], 0.12)); c.quadraticCurveTo(top[i][0] + sw * 0.25, (top[i][1] + bot[i][1]) / 2, mix(top[i][0], bot[i][0], 0.92), mix(top[i][1], bot[i][1], 0.92)); c.stroke(); }
  strokeLine(c, x - ca * 7, y - sa * 7, x + ca * (rod + 3), y + sa * (rod + 3), INK, 4.6); strokeLine(c, x - ca * 7, y - sa * 7, x + ca * (rod + 3), y + sa * (rod + 3), '#c8985a', 2.6); blob(c, x, y, 3.4, 3.4, INK, 0);
}
/* how far the hem is behind, from where the hand was a moment ago */
function mtLag(F, keys, t, k = 1.5) { const P = F.pose(keys, t), Q = F.pose(keys, Math.max(0, t - 0.16)); return (Q[0] + 46 * Math.cos(Q[11]) - P[0] - 46 * Math.cos(P[11])) * k; }

/* a wooden chair from the side, whoever sits on it looks along f. One leg is short: with somebody on it, it leans by a */
function mtChair(c, x, f = 1, a = 0, shawl = 0) {
  c.save(); c.translate(x, 0); c.scale(f, 1); c.rotate(a);
  for (const [col, w] of [[INK, 7], ['#a0622c', 4]]) for (const q of [[-15, 0, -19, -76], [17, 0, 15, -26], [-17, -26, 18, -26], [-18, -66, -18, -60]]) strokeLine(c, ...q, col, w);
  shape(c, [[-18, -30], [19, -30], [20, -24], [-17, -24]], '#d9b45e', 1.6);
  if (shawl) { shape(c, [[-24, -76], [-14, -78], [-8, -46], [-12, -36], [-18, -42], [-26, -34], [-28, -48]], '#8a7fa0', 1.8); strokeLine(c, -22, -50, -13, -50, '#c9c0da', 2); for (const s of [-1, 1]) { blob(c, -18 + s * 5, -66, 5, 3.4, INK, 0, s * 0.4); strokeLine(c, -18, -65, -18 + s * 4, -55, INK, 3); } }
  c.restore();
}
/* the suit on a wooden dummy */
function mtDummy(c, x) {
  strokeLine(c, x, 0, x, -50, INK, 7); strokeLine(c, x, 0, x, -50, '#8a5a30', 4); strokeLine(c, x - 14, 0, x + 14, 0, INK, 6);
  blob(c, x, -104, 5, 8, '#c8985a', 1.8);
  shape(c, [[x - 15, -94], [x + 15, -94], [x + 12, -52], [x - 12, -52]], MT_SUIT, 2); shape(c, [[x - 5, -94], [x + 5, -94], [x + 3, -54], [x - 3, -54]], '#f7f0df', 1.2); strokeLine(c, x, -90, x, -62, MT_RED, 2.4);
  for (const s of [-1, 1]) { strokeLine(c, x + s * 14, -90, x + s * 23, -58, INK, 11); strokeLine(c, x + s * 14, -90, x + s * 23, -58, MT_SUIT, 7.6); strokeLine(c, x + s * 21.6, -63, x + s * 23, -58, MT_GOLD, 8); blob(c, x + s * 16, -92, 8, 4.6, MT_GOLD, 1.4); for (let i = 0; i < 4; i++) blob(c, x + s * 8.6, -84 + i * 8, 1.8, 1.8, MT_GOLD, 0.6); }
}
/* the laurel on its board, the middle of it at x, y */
function mtLaurel(c, x, y, r, a) { at(c, x, y, a, () => { const w = r * 1.5; shape(c, [[-w, -w], [w, -w], [w, w], [-w, w]], '#6b2230', r > 30 ? 4 : 2); shape(c, [[-w * 0.9, -w * 0.9], [w * 0.9, -w * 0.9], [w * 0.9, w * 0.9], [-w * 0.9, w * 0.9]], '#8f3040', 0); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const q = Math.PI / 2 + s * (0.2 + i * 0.34); blob(c, Math.cos(q) * r, Math.sin(q) * r, r * 0.3, r * 0.14, i % 2 ? '#f3cf5a' : '#dba92e', 1.5, q + s * 1.15); } blob(c, 0, r, r * 0.16, r * 0.16, MT_RED, 1.4); }); }
/* the workshop. eve: lamplight, no sun in the window */
function mtRoom(c, t, F, eve) {
  c.fillStyle = eve ? '#d9ad78' : '#f1e3c6'; c.fillRect(-1500, -900, 4000, 900); c.fillStyle = eve ? '#b8875a' : '#dcc39a'; c.fillRect(-1500, -34, 4000, 34);
  for (const y of [-262, -318]) { c.fillStyle = '#7a4d2a'; c.fillRect(-1500, y, 4000, 13); }
  /* window, shutters */
  for (const x of [250, 620]) { c.fillStyle = eve ? '#2f3a66' : '#a6d6ee'; c.fillRect(x - 34, -218, 68, 84); if (eve) for (const [a, b] of [[-18, -196], [12, -180], [20, -204]]) blob(c, x + a, b, 1.4, 1.4, '#fff', 0); else blob(c, x, -136, 34, 12, '#8fb56a', 0); strokeLine(c, x, -218, x, -134, '#7a4d2a', 4); strokeLine(c, x - 34, -176, x + 34, -176, '#7a4d2a', 4); c.strokeStyle = INK; c.lineWidth = 2.4; c.strokeRect(x - 34, -218, 68, 84); for (const s of [-1, 1]) shape(c, [[x + s * 36, -220], [x + s * 58, -216], [x + s * 58, -136], [x + s * 36, -132]], '#4f8a8a', 2); }
  /* rolls of cloth on a shelf */
  for (let i = 0; i < 9; i++) { blob(c, 366 + i * 20, -178, 9, 9, ['#c8202a', '#e0b43c', '#4f7a8a', '#f7f0df', '#8a5a7c'][i * 3 % 5], 1.7); blob(c, 366 + i * 20, -178, 2.6, 2.6, INK, 0); } c.fillStyle = '#8a5a30'; c.fillRect(350, -169, 192, 7); strokeLine(c, 350, -162, 542, -162, INK, 1.6);
  c.fillStyle = '#b5643c'; c.fillRect(-1500, 0, 4000, 700); for (let i = -10; i < 30; i++) strokeLine(c, i * 60, 0, 480 + (i * 60 - 480) * 2.2, 220, 'rgba(70,30,16,0.3)', 2); strokeLine(c, -1500, 0, 2500, 0, INK, 2); strokeLine(c, -1500, 24, 2500, 24, 'rgba(70,30,16,0.3)', 2);
  if (!eve) shape(c, [[586, -218], [654, -218], [560, 80], [430, 80]], 'rgba(255,248,214,0.25)', 0);
}
/* the sewing table and the women behind it, from x0 on */
function mtRow(c, t, F, x0, n, o = {}) {
  for (let i = 0; i < n; i++) F.man(c, { ...MT_GIRLS[i % 5], x: x0 + 26 + i * 58, f: 1, pose: o.pose || mtSew(t, i), mouth: o.mouth || 0 });
  const x1 = x0 + n * 58 + 14;
  shape(c, [[x0, -46], [x1, -46], [x1, -38], [x0, -38]], '#b07a44', 2); for (const x of [x0 + 8, x1 - 18]) shape(c, [[x, -38], [x + 10, -38], [x + 9, 0], [x + 1, 0]], '#8a5a30', 1.8);
  for (let i = 0; i < n; i++) { const x = x0 + 48 + i * 58, col = ['#f7f0df', '#e0b43c', '#4f7a8a', '#f0a6b8', '#c8202a'][i % 5]; c.beginPath(); c.moveTo(x - 14, -45); c.quadraticCurveTo(x - 8, -56, x, -54); c.quadraticCurveTo(x + 12, -54, x + 14, -45); c.lineTo(x + 11, -26); c.lineTo(x + 2, -30); c.lineTo(x - 8, -25); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); }
}
/* the workshop from the street. lit: how many windows have a light in them. The door is at x = 640 */
const MT_WIN = [[330, -86], [430, -86], [530, -86], [330, -206], [430, -206], [530, -206], [640, -206]];
function mtHouse(c, t, F, lit, night) {
  F.sky(c, night ? '#1d2450' : '#5b5f96', night ? '#6a5a8c' : '#f2b287', -420, -20);
  if (night) { for (let i = 0; i < 30; i++) blob(c, 60 + i * 137 % 860, -330 - i * 53 % 90, 1.3, 1.3, '#fff6d8', 0); blob(c, 850, -320, 18, 18, '#fff2d8', 0); }
  for (const [x, w, h] of [[60, 190, 190], [740, 220, 210], [-130, 180, 150]]) { c.fillStyle = night ? '#6d6a94' : '#d9b6a4'; c.fillRect(x, -h, w, h); shape(c, [[x - 8, -h], [x + w / 2, -h - 34], [x + w + 8, -h]], night ? '#5a3a50' : '#a86048', 0); }
  c.fillStyle = night ? '#9a94b8' : '#f5e6d2'; c.fillRect(270, -262, 440, 262); c.strokeStyle = INK; c.lineWidth = 2.6; c.strokeRect(270, -262, 440, 262); c.fillStyle = night ? '#6f84a8' : '#6fa0b4'; c.fillRect(271, -24, 438, 23);
  shape(c, [[252, -260], [284, -304], [696, -304], [728, -260]], night ? '#7a4450' : '#b9603c', 2.4); for (let i = 0; i < 14; i++) strokeLine(c, 290 + i * 31, -302, 270 + i * 34, -262, 'rgba(60,24,16,0.4)', 2);
  MT_WIN.forEach(([x, y], i) => { const on = i < lit; c.fillStyle = on ? '#ffd873' : night ? '#2a2c4c' : '#5d6584'; c.fillRect(x - 19, y - 28, 38, 56); if (on) { blob(c, x + (i % 2 ? 5 : -4), y + 8, 6.4, 6.4, '#6b3a20', 0); c.fillStyle = '#6b3a20'; c.beginPath(); c.ellipse(x + (i % 2 ? 5 : -4), y + 28, 11, 13, 0, Math.PI, 0); c.fill(); } strokeLine(c, x, y - 28, x, y + 28, '#5c3a22', 3); strokeLine(c, x - 19, y - 4, x + 19, y - 4, '#5c3a22', 3); c.strokeStyle = INK; c.lineWidth = 2.2; c.strokeRect(x - 19, y - 28, 38, 56); for (const s of [-1, 1]) { c.fillStyle = night ? '#3f6878' : '#4f8a8a'; c.fillRect(x + s * 28 - 8, y - 29, 16, 58); c.strokeRect(x + s * 28 - 8, y - 29, 16, 58); } if (on) F.light(c, x, y, 78, 0.45, '255,214,120'); });
  shape(c, [[606, 0], [606, -104], [674, -104], [674, 0]], '#7a4a26', 2.6); for (const x of [623, 640, 657]) strokeLine(c, x, -102, x, -2, '#54301a', 2); blob(c, 618, -50, 4, 5, '#d9ae3c', 1.4);
  at(c, 640, -126, 0, () => { c.fillStyle = '#f7ecd0'; c.fillRect(-30, -13, 60, 22); c.strokeStyle = INK; c.lineWidth = 1.8; c.strokeRect(-30, -13, 60, 22); for (const s of [-1, 1]) { c.strokeStyle = INK; c.beginPath(); c.arc(-12, -2 + s * 4.4, 3.2, 0, TAU); c.stroke(); strokeLine(c, -9, -2 + s * 3, 14, -2 - s * 4, INK, 2.2); } });
  c.fillStyle = night ? '#5c4f74' : '#c99a78'; c.fillRect(-1500, 0, 4000, 700); strokeLine(c, -1500, 0, 2500, 0, INK, 2.2); for (let i = 0; i < 34; i++) blob(c, 40 + i * 83 % 900, 12 + i * 29 % 60, 13, 4, 'rgba(60,30,30,0.16)', 0);
}
/* the landlord: black coat, black hat, moustache */
function mtLord(c, F, o) {
  const j = F.man(c, { cloth: '#3f3a4c', hair: '#77706a', belt: '#8a6a2c', ...o }), h = j('hd'), f = o.f || 1;
  c.save(); c.translate(h[0], h[1]); c.scale(f, 1); c.rotate(0.04);
  shape(c, [[-10, -8], [-9, -25], [10, -25], [11, -8]], '#26222c', 1.8); strokeLine(c, -19, -8, 20, -8, INK, 5); strokeLine(c, -9, -12, 10, -12, '#8f2f3c', 3); strokeLine(c, 2, 4, 13, 5.6, '#77706a', 3.6);
  c.restore(); return j;
}
function mtKey(c, x, y, a, k = 1) { at(c, x, y, a, () => { c.scale(k, k); for (const [col, w] of [[INK, 5.4], ['#e0b43c', 2.8]]) { strokeLine(c, 5, 0, 24, 0, col, w); strokeLine(c, 17, 0, 17, 6, col, w); strokeLine(c, 23, 0, 23, 7, col, w); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, 0, 5.4, 0, TAU); c.stroke(); } }); }
/* the delivery tag on its string */
function mtTag(c, x, y, a, k = 1) { at(c, x, y, a, () => { c.scale(k, k); strokeLine(c, 0, 0, 8, 0, INK, 1.4); shape(c, [[8, 0], [13, -6], [32, -6], [32, 6], [13, 6]], '#f0d9a0', 1.6); blob(c, 13, 0, 1.4, 1.4, INK, 0); strokeLine(c, 17, -2, 29, -2, '#8a3a2c', 1.5); strokeLine(c, 17, 2, 25, 2, '#8a3a2c', 1.5); }); }
/* the suit catches the light */
function mtGlitter(c, x, t, n = 8) { for (let i = 0; i < n; i++) { const u = (t * 0.8 + i * 0.37) % 1, s = Math.sin(u * Math.PI) * 5.4, px = x - 13 + i * 11 % 27, py = -58 - i * 17 % 36; shape(c, [[px, py - s], [px + s * 0.22, py - s * 0.22], [px + s, py], [px + s * 0.22, py + s * 0.22], [px, py + s], [px - s * 0.22, py + s * 0.22], [px - s, py], [px - s * 0.22, py - s * 0.22]], '#fffbe0', 0); } }

/* ---- very close: the cuff. The middle of the picture is 480, 0 ---- */
const MT_TEAR = [[2, -62], [17, -46], [5, -33], [24, -18], [8, -3], [26, 14], [6, 29], [18, 44], [3, 62]];
/* a hand: the arm comes from x0, y0, the fingers point on from x, y */
function mtHand(c, x0, y0, x, y, k = 1) {
  const a = Math.atan2(y - y0, x - x0); strokeLine(c, x0, y0, x, y, INK, 30 * k);
  at(c, x, y, a, () => { blob(c, 0, 0, 21 * k, 19 * k, INK, 0); for (const i of [-1, 0, 1]) strokeLine(c, 8 * k, i * 11 * k, (42 - Math.abs(i) * 5) * k, i * 11 * k, INK, 10.5 * k); strokeLine(c, -4 * k, 14 * k, 16 * k, 30 * k, INK, 11 * k); });
}
/* sewn: how much of the last, crooked stitch is there. open: how far the lining hangs out of the cuff */
function mtCuff(c, sewn, open) {
  if (open) { const X = 60 + open; shape(c, [[30, -62], ...MT_TEAR.map(q => [X + q[0], q[1]]), [30, 62]], '#f4ecd8', 3); c.save(); c.beginPath(); c.moveTo(30, -62); for (const q of MT_TEAR) c.lineTo(X + q[0], q[1]); c.lineTo(30, 62); c.closePath(); c.clip(); c.fillStyle = '#b3261e'; c.fillRect(0, -14, 400, 30); c.restore(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); mtPrints(c, X - 20, 38, 0.5); }
  shape(c, [[-700, -104], [10, -88], [10, 92], [-700, 120]], MT_SUIT, 4);
  c.strokeStyle = '#7d4a92'; c.lineWidth = 5; for (const y of [-40, 30]) { c.beginPath(); c.moveTo(-700, y - 10); c.quadraticCurveTo(-300, y + 14, -60, y); c.stroke(); }
  for (let i = 0; i < 4; i++) { blob(c, -120 - i * 92, -4, 17, 17, MT_GOLD, 3); blob(c, -124 - i * 92, -9, 5, 5, '#fff0b0', 0); }
  shape(c, [[4, -92], [62, -88], [62, 92], [4, 96]], MT_GOLD, 4); for (let i = 0; i < 5; i++) { c.strokeStyle = '#a8761c'; c.lineWidth = 4; c.beginPath(); c.arc(34, -68 + i * 34, 11, 0.4, 5); c.stroke(); }
  for (let i = 0; i < 7; i++) { strokeLine(c, -26, -74 + i * 19, -4, -70 + i * 19, INK, 8); strokeLine(c, -26, -74 + i * 19, -4, -70 + i * 19, '#fff6dc', 4.6); }
  if (sewn > 0) { const x = mix(-34, 4, sewn), y = mix(54, 82, sewn); strokeLine(c, -34, 54, x, y, INK, 8.6); strokeLine(c, -34, 54, x, y, '#fff6dc', 5); }
}
/* marks of small fingers */
function mtPrints(c, x, y, a) { at(c, x, y, a, () => { for (const [u, v] of [[0, 0], [10, -5], [20, -3]]) blob(c, u, v, 4.2, 6, 'rgba(112,72,40,0.55)', 0); }); }
function mtBench(c, col = '#c98f58', line = 'rgba(80,44,20,0.3)') { c.fillStyle = col; c.fillRect(-1500, -900, 4000, 1800); for (let i = -5; i < 6; i++) strokeLine(c, -1500, i * 74 + 22, 2500, i * 74 + 22, line, 3); }

const MT_SHAKE = [[0, [20, 4, 14, 14, 0.05, 1, 12, 0, -12, 0, 0, -0.1, 0]], [0.35, [8, -38, 2, -34, -0.14, 0, 12, 0, -12, 0, -0.16, -0.75, 0], 0.4], [0.85, [38, -2, 12, 22, 0.16, 5, 18, 0, -16, 0, 0, 0.1, 0], 0.18], [1.6, [-34, -8, -8, 30, -0.1, 3, 14, 0, -16, 0, -0.04, 0.05, 0], 0.45], [2.3, [41, -8, -18, 24, 0.14, 6, 24, 0, -20, 0, 0, -0.04, 0], 0.4], [3.1, [10, -40, -20, 10, -0.16, 0, 8, 0, -10, 0, -0.1, -0.55, 0], 0.4], [3.7, [36, 8, -26, -6, 0.04, 8, 26, 0, -20, 0, -0.06, 0.12, 0], 0.2], [4.8, [30, -4, -24, 22, -0.1, 0, 8, 0, -7, 0, -0.16, 0, 0], 0.5]];

FILMS.matador = {
  open: [
    { s: 5.8, cam: [[0, 420, 1.6, 412], [5.8, 470, 1.75, 420]], snd: [[0.05, filmTune([[0, 196], [0.4, 246.9], [0.85, 293.7], [1.6, 246.9], [2.3, 329.6], [3.1, 293.7], [3.7, 392]], 0.07)], [0.85, 'cloth'], [1.7, 'cloth'], [2.4, 'cloth'], [3.7, 'cloth'], [4.9, 'cloth']],
      draw(c, t, F) {
        mtRoom(c, t, F); mtDummy(c, 700);
        mtRow(c, t, F, 210, 4);
        const x = 538; F.shadow(c, x); const j = F.man(c, { ...MT_HIM, x, pose: MT_SHAKE }), h = j('mh'), a = F.pose(MT_SHAKE, t)[11], back = ease01((x + 16 - h[0]) / 32); /* the rod swings over his head to the other side */
        mtCloth(c, h[0], h[1], mix(a, -Math.PI - a, back), mtLag(F, MT_SHAKE, t), t, 66);
        /* the dust flies out */
        for (const t0 of [0.9, 2.45, 3.75]) { const u = part01(t, t0, t0 + 0.9); if (u > 0 && u < 1) for (let i = 0; i < 9; i++) blob(c, x + 84 + i * 13 % 46 + u * (30 + i * 6), -70 + i * 17 % 60 - u * 22, 3 + u * 6, 3 + u * 5, `rgba(150,116,76,${0.42 * (1 - u)})`, 0); }
      } },
    { s: 3, cam: [[0, 650, 2.5, 440], [3, 660, 2.9, 446]], snd: [[0.8, 'cloth'], [2, 'cloth']],
      draw(c, t, F) {
        mtRoom(c, t, F); mtDummy(c, 690);
        mtChair(c, 638, 1, -MT_CHAIR);
        const u = 0.5 + 0.5 * Math.cos(t * 3.6), P = [26 - u * 12, 14 - u * 17, 29, 17, 0.5, 19, 24, 0, 16, 0, 0.16, 0, 0], j = mtPilar(c, F, { x: 639, pose: P }), h = j('mh');
        c.strokeStyle = '#fff6dc'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(667, -60); c.quadraticCurveTo((667 + h[0]) / 2, (h[1] - 60) / 2 + 7, h[0], h[1]); c.stroke(); strokeLine(c, h[0] - 3, h[1] + 3, h[0] + 4, h[1] - 5, '#e8eef2', 1.8);
      } },
    { s: 3.6, cam: [[0, 478, 1.5, 264], [3.6, 474, 1.75, 246]], snd: [[0.9, 'cloth'], [2, 'cloth'], [2.5, 'cloth']], say: [[1.7, 3.5, 'Pilar', 'There. Perfect.']],
      draw(c, t, F) {
        mtBench(c); c.save(); c.translate(480, 0);
        const k = ease01(part01(t, 0.35, 1.1)); mtCuff(c, k, 16);
        if (t < 1.5) { const x = mix(-34, 4, k) + 50 * ease01(part01(t, 1.1, 1.5)), y = mix(54, 82, k) + 30 * ease01(part01(t, 1.1, 1.5)); strokeLine(c, mix(-34, 4, k), mix(54, 82, k), x + 18, y + 8, '#fff6dc', 3); strokeLine(c, x - 4, y - 2, x + 46, y + 20, INK, 6.4); strokeLine(c, x - 4, y - 2, x + 46, y + 20, '#e8eef2', 3.4); mtHand(c, x + 260, y + 170, x + 74, y + 36, 0.8); }
        else { const q = ease01(part01(t, 1.5, 1.95)), p = t > 1.95 && t < 3 ? Math.abs(Math.sin((t - 1.95) * 6)) * 16 : 0; mtHand(c, 250, 250, mix(96, 34, q), mix(130, 106, q) + p, 0.8); }
        c.restore();
      } },
    { s: 4.6, cam: [[0, 490, 1.6, 420], [4.6, 510, 1.8, 428]], amb: [['wind', 0.25]], snd: [[1.3, 'click'], [1.9, 'thunk'], [2.6, filmTune([[0, 220], [0.6, 207.7], [1.2, 164.8]], 0.08)]], fade: [0.5, 0.5],
      draw(c, t, F) {
        mtHouse(c, t, F, 0);
        const x = 596 + 110 * part01(t, 2.5, 4.6), out = t > 2.5;
        MT_GIRLS.slice(0, 3).forEach((g, i) => { F.shadow(c, 318 + i * 46, 20); F.man(c, { ...g, robe: 1, x: 318 + i * 46, pose: [[0, 'hang'], [1.9 + i * 0.15, 'sad', 0.6]] }); });
        F.shadow(c, 506, 24); mtChair(c, 506, -1, 0, 1);
        F.shadow(c, 454); F.man(c, { ...MT_HIM, x: 454, pose: [[0, [32, 34, -6, 38, 0.1, 0, 9, 0, -8, 0, -0.04, 0, 0]], [2.2, [32, 32, -5, 39, 0.16, 1, 9, 0, -8, 0, 0.4, 0, 0], 0.7]] });
        F.shadow(c, x); const j = mtLord(c, F, { x, f: 1, walk: out ? x - 596 : null, arms: 2, pose: [[0, [22, 38, -8, 36, 0.14, 2, 9, 0, -9, 0, 0.16, 0, 0]], [1.9, [14, 6, -8, 36, -0.06, 0, 9, 0, -9, 0, -0.1, 0, 0], 0.5]] }), h = j('mh');
        mtKey(c, h[0], h[1], t < 1.9 ? Math.sin(Math.min(t, 1.3) * 5) * 0.3 - 0.1 : -1.2, 0.8);
      } },
    { s: 4, cam: [[0, 522, 1.75, 420], [1.5, 516, 1.9, 424], [3.2, 496, 3.05, 452], [4, 496, 3.1, 454]], amb: [['crowd', 0.6]], snd: [[0.4, MT_CHIMES], [2.7, MT_CHIMES]], say: [[0.7, 2.5, 'Clerk', 'Profession?']], fade: [0.4, 0],
      draw(c, t, F) {
        F.tunnel(c, 720); F.clerk(c, { x: 580, f: -1, pose: [[0, 'tablet'], [0.6, [24, 8, 18, 18, 0.06, 1, 6, 0, -6, 0, 0, 0, 0], 0.4]] });
        const j = F.hero(c, 'matador', { x: 462, bare: 1, pose: [18, 33, -12, 34, -0.08, -1, 8, 0, -9, 0, -0.1, 0, 0] }), h = j('mh'); mtTag(c, h[0] - 2, h[1] - 4, 1.5 + Math.sin(t * 2) * 0.1, 0.7);
        F.tunnelShade(c, 720); mtGlitter(c, 462, t);
      } },
    { s: 5.4, cam: [[0, 490, 2.5, 440], [2.7, 490, 2.5, 440], [3.6, 520, 1.8, 422], [5.4, 570, 1.8, 422]], amb: [['crowd', 0.6]], snd: [[0.9, 'cloth'], [2.3, 'pen'], [2.9, 'horn'], [3.8, 'boot'], [4.4, 'boot'], [5, 'boot']], say: [[1.3, 3.1, 'Matador', 'Matador. Obviously.']],
      draw(c, t, F) {
        F.tunnel(c, 720); const d = 66 * part01(t, 3.6, 5.4), hid = t > 1 && t < 4.1, x = 462 + d;
        F.clerk(c, { x: 580, f: t > 4.5 ? 1 : -1, pose: [[0, 'tablet'], [4.2, [22, 12, 18, 18, 0.14, 1, 6, 0, -6, 0, 0.34, 0, 0], 0.4]] });
        const j = F.hero(c, 'matador', { x, bare: 1, walk: d > 0 && d < 66 ? d : null, arms: 2, mouth: F.talk(t, 1.3, 2.5), pose: [[0, [18, 33, -12, 34, -0.08, -1, 8, 0, -9, 0, -0.1, 0, 0]], [0.15, [22, 26, 14, 28, 0.14, 1, 8, 0, -9, 0, 0.42, 0, 0], 0.4], [0.85, [-16, 28, -12, 32, -0.1, -1, 9, 0, -9, 0, -0.16, 0, 0], 0.3], [3.2, [14, 35, -12, 34, -0.08, -1, 8, 0, -9, 0, -0.16, 0, 0], 0.6]] }), h = j('mh');
        /* he hides it, and it slips out again */
        if (!hid) mtTag(c, h[0] - 2, h[1] - 4, 1.5 + Math.sin(t * (t > 4 ? 6 : 2)) * 0.25, 0.7);
        F.tunnelShade(c, 720); mtGlitter(c, x, t);
      } },
  ],

  turn: [
    { s: 4.6, arena: 'market', cam: [[0, 500, 1.9, 424], [4.6, 500, 2.1, 430]], amb: [['fire', 0.6]], snd: [[0.9, 'step'], [1.4, 'step'], [1.9, 'step'], [3, 'cloth']],
      draw(c, t, F) {
        const x = mix(690, 592, part01(t, 0.4, 2.1)), walk = t > 0.4 && t < 2.1;
        mtSupper(c, t, F, { him: mtMend(t), host: { x, walk: walk ? 690 - x : null, arms: 3, pose: [[0, 'still'], [2.2, 'sit', 0.7]] } });
      } },
    { s: 3.8, arena: 'market', cam: [[0, 448, 2.8, 468], [3.8, 444, 3, 474]], amb: [['fire', 0.5]], say: [[1.1, 3.4, 'Matador', 'I have never met a bull.']],
      draw(c, t, F) { mtSupper(c, t, F, { him: t < 1.8 ? mtMend(t) : mtMend(1.8), head: t > 2.5 ? ease01(part01(t, 2.5, 3)) : 0, mouth: F.talk(t, 1.1, 2.6), host: {} }); } },
    { s: 5.4, arena: 'market', cam: [[0, 548, 2.5, 456], [3, 540, 2.5, 456], [4, 490, 2.3, 450], [5.4, 486, 2.3, 450]], amb: [['fire', 0.5]], snd: [[0.6, MT_CHIMES], [3.9, 'cloth']], say: [[1.8, 4.3, 'Calavera', 'She knows. She says: smaller stitches.']],
      draw(c, t, F) {
        const lean = ease01(part01(t, 0.3, 0.9)) * (1 - ease01(part01(t, 1.4, 1.9))), q = t > 4.1;
        mtSupper(c, t, F, { near: lean, him: q ? [24 + Math.sin(t * 22) * 2.4, 6 + Math.cos(t * 22) * 2, 27, 11, 0.34, 25, 28, 0, 20, 0, 0.42, 0, 0] : mtMend(1.8), head: q ? 0 : 1, host: { mouth: F.talk(t, 1.8, 3.7), pose: [[0, 'sit'], [0.3, [17, -10, 16, 30, 0.34, 25, 28, 0, 20, 0, 0.3, 0, 0], 0.5], [1.4, 'sit', 0.5]] } });
      } },
    { s: 5.4, cam: [[0, 520, 1.35, 258], [5.4, 540, 1.65, 254]], snd: [[0.5, 'cloth'], [2.1, filmTune([[0, 98], [0.02, 146.8]], 0.16)]], say: [[2.3, 5, 'Matador', 'One cloth. Torn. By small hands.']],
      draw(c, t, F) {
        mtBench(c, '#8f5a34', 'rgba(50,24,12,0.35)'); c.save(); c.translate(460, 0);
        const open = 70 * ease01(part01(t, 0.1, 0.9)) + 14, gap = 190 * (1 - ease01(part01(t, 0.8, 2.1))), X = 60 + open + gap;
        const R = [...MT_TEAR.map(q => [X + q[0], q[1]]), [900, 62], [900, -62]]; shape(c, R, '#f4ecd8', 3); c.save(); c.beginPath(); R.forEach(q => c.lineTo(q[0], q[1])); c.closePath(); c.clip(); c.fillStyle = '#b3261e'; c.fillRect(0, -14, 1000, 30); c.restore(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); mtPrints(c, X + 40, 40, -0.4); mtPrints(c, X + 36, -38, 0.2);
        mtCuff(c, 1, open);
        mtHand(c, X + 330, 320, X + 150, 92, 0.85);
        if (t > 2.1) F.light(c, 60 + open + 12, 0, 120, 0.5 * Math.exp((2.1 - t) * 0.9), '255,236,170');
        c.restore();
      } },
    { s: 5.2, arena: 'market', cam: [[0, 500, 2, 428], [5.2, 490, 1.75, 420]], amb: [['fire', 0.4], ['crowd', 0.5]], snd: [[0.9, 'horn'], [2.4, MT_CHIMES]], say: [[2.2, 4.4, 'Matador', 'Señora. Excuse us.']],
      draw(c, t, F) {
        const B = [18, 28, -26, 20, 0.95, 5, 10, 0, -16, 0, 0.3, 0, 0];
        mtSupper(c, t, F, { him: [[0, 'sit'], [1.3, 'still', 0.6], [2.2, B, 0.5], [3.6, 'still', 0.6]], mouth: F.talk(t, 2.6, 3.6), host: { pose: [[0, 'sit'], [1.4, 'still', 0.6], [3.3, [10, 36, -8, 36, 0.34, 2, 9, 0, -9, 0, 0.3, 0, 0], 0.4], [4.2, 'still', 0.5]] } });
      } },
  ],

  end: [
    { s: 5.6, cam: [[0, 520, 2.3, 446], [2, 520, 2.3, 446], [5.6, 520, 2.7, 462]], amb: [['fire', 0.3]], snd: [[0.1, 'pen'], [2, 'cloth'], [4.2, 'pen'], [4.9, 'pen']], say: [[0.5, 2, 'Clerk', 'Profession?'], [2.8, 4.4, 'Matador', 'Tailor.']],
      draw(c, t, F) {
        F.desk(c, t);
        F.clerk(c, { x: 602, f: -1, empty: 1, pose: [27, 12 + (t > 4.1 ? Math.sin(t * 24) * 1.2 : 0), 20, 16, 0.2, 8, 8, 0, -4, 0, t > 4 ? 0.4 : t > 2.1 && t < 3 ? 0.34 : 0.08, 0, 0], hold: q => { strokeLine(q, 1, 2, 11, -16, INK, 3); strokeLine(q, 1, 2, 11, -16, '#f3ead2', 1.6); } });
        const down = t > 2, j = F.hero(c, 'matador', { x: 466, bare: 1, mouth: F.talk(t, 2.8, 3.5), pose: [[0, [14, 32, -12, 34, -0.04, 0, 9, 0, -9, 0, 0, 0, 0]], [0.9, [20, 10, -10, 35, 0.04, 0, 9, 0, -9, 0, 0.24, 0, 0], 0.5], [1.6, [39, 16, -10, 34, 0.3, 2, 12, 0, -14, 0, 0.2, 0, 0], 0.4], [2.3, [12, 35, -8, 37, -0.02, 0, 8, 0, -8, 0, -0.04, 0, 0], 0.6]] }), h = j('mh');
        F.deskFront(c, t); if (down) mtTag(c, 494, -68, 0.06, 1); else mtTag(c, h[0], h[1], t > 1 ? 1.2 : 1.6, 0.8);
      } },
    { s: 4.4, cam: [[0, 590, 2.3, 404], [4.4, 596, 2.5, 410]], amb: [['wind', 0.3]], snd: [[0.9, 'cloth'], [3.1, 'cloth']],
      draw(c, t, F) {
        F.rail(c, t, 'matador'); const X = F.railX('matador'), on = t > 0.9, a = t < 3.1 ? 0.3 : 0.3 * (1 - ease01(part01(t, 3.1, 3.4)));
        if (on) at(c, X, -68, a, () => { c.translate(0, 68); F.tied(c, 0, t); });
        const j = F.hero(c, 'matador', { x: X - 44, bare: 1, pose: [[0, [34, 18, 26, 20, 0.14, 1, 9, 0, -9, 0, 0.3, 0, 0]], [0.2, [41, 20, 35, 22, 0.16, 1, 9, 0, -9, 0, 0.34, 0, 0], 0.4], [1.3, [10, 36, -5, 38, -0.1, -1, 9, 0, -9, 0, 0.1, 0, 0], 0.5], [1.9, [12, -2, -2, 34, -0.12, -1, 9, 0, -9, 0, 0.46, 0, 0], 0.4], [2.7, [42, 22, -2, 36, 0.2, 1, 9, 0, -9, 0, 0.36, 0, 0], 0.4], [3.6, [12, 36, -4, 38, 0, 0, 9, 0, -9, 0, 0.1, 0, 0], 0.5]] });
        if (!on) { const h = j('mh'); F.strip(c, h[0], h[1], Math.PI / 2, 30, t, 8); }
      } },
    { s: 5.6, cam: [[0, 500, 2.2, 436], [5.6, 480, 2.2, 436]], snd: [[0.4, 'clink'], [1.95, 'cloth'], [2.1, 'whoosh'], [3, MT_CHIMES], [4.7, 'boot'], [5.2, 'boot']], say: [[3.1, 4.9, 'Matador', 'Good evening.']],
      draw(c, t, F) {
        c.fillStyle = '#7d5a4c'; c.fillRect(-1500, -900, 4000, 900); for (let i = -10; i < 30; i++) { c.fillStyle = 'rgba(40,20,20,0.12)'; c.fillRect(i * 60, -900, 30, 860); } c.fillStyle = '#4c3226'; c.fillRect(-1500, -34, 4000, 34); c.fillStyle = '#5f4030'; c.fillRect(-1500, 0, 4000, 700); strokeLine(c, -1500, 0, 2500, 0, INK, 2);
        c.fillStyle = '#e88f5c'; c.fillRect(600, -186, 70, 90); blob(c, 640, -118, 14, 14, '#ffe2a0', 0); strokeLine(c, 635, -186, 635, -96, '#3a241a', 4); c.strokeStyle = '#3a241a'; c.lineWidth = 6; c.strokeRect(600, -186, 70, 90);
        /* every key of the street hangs on his wall */
        c.fillStyle = '#5a3a28'; c.fillRect(440, -176, 120, 12); for (let i = 0; i < 5; i++) mtKey(c, 456 + i * 22, -158, Math.PI / 2, 0.7);
        const took = t > 2.25, K = [[0, [12, 34, -14, 32, 0, 0, 9, 0, -9, 0, 0, 1.2, 0]], [1.3, [8, 4, -16, 28, -0.08, 1, 14, 0, -14, 0, -0.04, -0.4, 0], 0.5], [1.85, [42, -2, -20, 26, 0.16, 4, 20, 0, -18, 0, 0, 0.05, 0], 0.24], [2.35, [-24, 8, 20, 4, -0.08, 1, 12, 0, -14, 0, -0.08, 0.1, 0], 0.4], [3, [-18, 32, 26, -6, -0.04, 0, 9, 0, -9, 0, 0, 1.2, 0], 0.5]], d = 70 * part01(t, 4.5, 5.6);
        mtLord(c, F, { x: 570, f: -1, mouth: t > 3.6 ? 0.7 : 0, pose: [[0, [20, 16, 16, 18, 0.08, 1, 9, 0, -9, 0, 0.1, 0, 0]], [1.2, [40, 26, 34, 28, 0.34, 3, 12, 0, -12, 0, 0.16, 0, 0], 0.7], [2.3, [30, 14, 26, 18, -0.04, 1, 9, 0, -9, 0, 0.3, 0, 0], 0.3], [3.4, [38, 26, -14, 20, 0.16, 2, 9, 0, -9, 0, 0.4, 0, 0], 0.4]] });
        shape(c, [[466, -52], [582, -52], [582, -44], [466, -44]], '#9a6231', 2.2); for (const x of [474, 566]) shape(c, [[x, -44], [x + 9, -44], [x + 8, 0], [x + 1, 0]], '#7a4722', 1.8);
        for (const [x, n] of [[528, 5], [516, 3], [540, 4]]) for (let i = 0; i < n; i++) blob(c, x, -54 - i * 3.6, 7, 2.6, '#f0c648', 1.3);
        if (!took) mtKey(c, 482, -55, 0, 0.85);
        const x = 424 - d, j = F.hero(c, 'matador', { x, f: d ? -1 : 1, bare: 1, walk: d ? d : null, arms: 0, mouth: F.talk(t, 3.1, 4.1), pose: d ? [26, 14, -18, 32, 0, 0, 0, 0, 0, 0, 0, 0, 0] : K }), h = j('mh'), o = j('oh');
        const a = F.pose(K, t)[11];
        if (d) { mtKey(c, h[0], h[1], Math.PI / 2 + Math.sin(t * 7) * 0.3, 0.9); mtCloth(c, o[0], o[1], 1.2, 8, t, 34, 34); }
        else { if (t > 2.5) mtKey(c, o[0], o[1], Math.PI / 2 + Math.sin(t * 6) * 0.4 * Math.exp(2.5 - t), 0.9); mtCloth(c, h[0], h[1], t > 2.35 && t < 3.1 ? mix(0.1, 1.5, ease01(part01(t, 2.35, 3))) : a, mtLag(F, K, t, 0.9), t, t < 1.3 || t > 3 ? 40 : mix(40, 78, ease01(Math.min(part01(t, 1.3, 1.8), 1 - part01(t, 2.5, 3)))), 60 + 46 * ease01(Math.min(part01(t, 1.4, 1.8), 1 - part01(t, 2.3, 2.8)))); }
      } },
    { s: 3.6, cam: [[0, 490, 1.2, 440], [3.6, 490, 1.28, 444]], snd: [[0.5, 'click'], [0.9, 'click'], [1.25, 'click'], [1.6, 'click'], [1.9, 'click'], [2.2, 'click'], [2.5, 'click']],
      draw(c, t, F) { mtHouse(c, t, F, [0.5, 0.9, 1.25, 1.6, 1.9, 2.2, 2.5].filter(q => t > q).length, 1); } },
    { s: 5.8, cam: [[0, 590, 2, 424], [5.8, 570, 2.1, 428]], snd: [[0.8, 'clink'], [3.1, 'cloth'], [3.6, filmTune([[0, 196], [0.4, 246.9], [0.8, 293.7], [1.3, 392]], 0.08)]],
      draw(c, t, F) {
        mtRoom(c, t, F, 1); const x = mix(676, 610, part01(t, 1.9, 2.8));
        mtRow(c, t, F, 330, 4);
        F.shadow(c, 610, 24); mtChair(c, 610, 1, -MT_CHAIR * ease01(part01(t, 3.2, 3.6)));
        F.hero(c, 'matador', { x, f: t > 1.9 && t < 2.75 ? -1 : 1, bare: 1, walk: t > 1.9 && t < 2.8 ? 676 - x : null, arms: 3, pose: [[0, [30, -32, 24, -30, 0.02, -2, 8, 0, -8, 0, -0.3, 0, 0]], [1, [10, 36, -8, 37, -0.1, 0, 9, 0, -9, 0, -0.1, 0, 0], 0.4], [1.35, [12, 34, -10, 35, -0.12, 0, 9, 0, -9, 0, 0.14, 0, 0], 0.3], [1.9, 'still', 0.2], [2.9, [20, 28, 14, 31, 0.1, 25, 28, 0, 20, 0, 0, 0, 0], 0.5], [3.6, [20, 27, 14, 31, -0.14, 25, 28, 0, 20, 0, -0.36, 0, 0], 0.6]] });
        mtLaurel(c, 712, -134, 16, 0.3);
        F.light(c, 540, -150, 300, 0.2);
      } },
    /* from her chair, which leans, it hangs straight */
    { s: 4.2, cam: [[0, 480, 1.5, 270], [4.2, 480, 1.9, 270]], snd: [[0.5, filmTune([[0, 329.6], [0.5, 293.7], [1.1, 246.9], [1.8, 196]], 0.09)]], fade: [0, 1.1],
      draw(c, t, F) {
        const a = -0.3 * ease01(part01(t, 0.3, 1.5));
        at(c, 480, 0, a, () => { c.fillStyle = '#d9ad78'; c.fillRect(-1500, -1500, 3000, 3000); c.fillStyle = '#7a4d2a'; c.fillRect(-1500, -150, 3000, 24); strokeLine(c, -1500, -126, 1500, -126, INK, 3); c.fillStyle = '#7a4d2a'; c.fillRect(-100, 92, 200, 900); c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(-100, 92, 200, 900); for (const x of [-40, 30]) strokeLine(c, x, 100, x, 900, '#54301a', 4); c.fillStyle = '#2f3a66'; c.fillRect(190, -90, 120, 170); c.strokeRect(190, -90, 120, 170); strokeLine(c, 250, -90, 250, 80, '#54301a', 6); mtLaurel(c, 0, 0, 54, 0.3); });
        F.light(c, 480, 0, 260, 0.3, '255,232,160');
      } },
  ],
};

/* Doña Pilar: small, grey, round glasses and a shawl */
function mtPilar(c, F, o) {
  const j = F.man(c, { cloth: '#8a7fa0', hair: '#d4cfc8', bun: 1, k: 0.86, robe: 1, belt: '#f4efe2', ...o }), h = j('hd');
  for (const [x, r] of [[2, 4.4], [9, 3.6]]) { c.strokeStyle = '#c9982c'; c.lineWidth = 1.5; c.beginPath(); c.arc(h[0] + x * 0.86, h[1] + 2, r, 0, TAU); c.stroke(); }
  return j;
}
/* he sews at his own cuff */
function mtMend(t) { const u = 0.5 + 0.5 * Math.sin(t * 3.2); return [30 - u * 12, 8 - u * 22, 30, 12, 0.2, 25, 28, 0, 20, 0, 0.36, 0, 0]; }
/* the two of them at the long table, her chair between them. him: his pose, head: he looks up, near: how far the candle leans to the chair */
function mtSupper(c, t, F, o) {
  F.chair(c, 508); blob(c, 508, 4, 130, 7, 'rgba(31,26,23,0.22)', 0);
  const P = F.pose(o.him, t).slice(); if (o.head) P[10] = mix(P[10], 0, o.head);
  F.hero(c, 'calavera', { x: 592, f: -1, bare: 1, pose: 'sit', ...o.host });
  const j = F.hero(c, 'matador', { x: 424, bare: 1, pose: P, mouth: o.mouth || 0 });
  cvTable(c, 388, 628, t); F.bread(c, 548, -47); F.bowl(c, 482, -47, 1, t); drawCandle(c, 400, -47, 1, F.now); at(c, 524, -47, -(o.near || 0) * 0.14, () => drawCandle(c, 0, 0, 1, F.now)); drawCandle(c, 616, -47, 1, F.now); drawMarigold(c, 508, -50, 5);
  if (P[5] > 20 && P[3] < 20) { const h = j('mh'), q = j('oh'); c.strokeStyle = '#fff6dc'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(q[0] - 7, q[1] - 3); c.quadraticCurveTo((h[0] + q[0]) / 2 - 3, (h[1] + q[1]) / 2 + 6, h[0], h[1]); c.stroke(); strokeLine(c, h[0] - 3, h[1] + 4, h[0] + 3, h[1] - 6, '#e8eef2', 2); }
}
