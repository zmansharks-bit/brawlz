/* The big ending: The Cloth. Plays once, when all ten stories are won. Part one ends the games, part two opens the gate again.
 * The Centurion and Lucius are drawn by caoMan and caoLucius in caocao.js */

/* The whole cloth: ten strips sewn end to end, so the red stripe runs through. way(u): where it is at u, 0 to 1. flat: it lies on the sand */
function finCloth(c, way, wide, flat = 1) {
  const N = 50, A = [], B = [], S = [], Q = [], P = []; for (let i = 0; i <= N; i++) P.push(way(i / N));
  for (let i = 0; i <= N; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * wide / 2, ny = (b[0] - a[0]) / d * wide / 2 * flat, [x, y] = P[i];
    A.push([x - nx, y - ny]); B.push([x + nx, y + ny]); S.push([x - nx * 0.28, y - ny * 0.28]); Q.push([x + nx * 0.34, y + ny * 0.34]);
  }
  const seams = []; for (let i = 5; i < N; i += 5) seams.push([A[i], B[i]]);
  c.lineJoin = 'round'; shape(c, [...A, ...B.slice().reverse()], '#f4ecd8', 1.6); shape(c, [...S, ...Q.reverse()], '#b3261e', 0);
  for (const [a, b] of seams) strokeLine(c, ...a, ...b, 'rgba(70,52,36,0.5)', 0.9);
}
/* lying in soft waves from x0 to x1 */
const finLaid = (x0, x1, y) => u => [mix(x0, x1, u), y + Math.sin(u * 13) * 3.4];
/* held at x, y and flying out to the left. wind 0: it hangs straight down */
const finFly = (x, y, len, t, wind = 1) => u => [x - u * len * 0.82 * wind + Math.sin(t * 4 - u * 5) * 5 * u, y + u * len * mix(1, 0.4, wind) + Math.sin(t * 5 - u * 7) * 11 * u * wind];

/* page one of the book, in bronze, its middle at x, y. won 0 to 1: the second word changes */
function finPage(c, x, y, a, won = 0) {
  at(c, x, y, a, () => {
    c.beginPath(); c.roundRect(-25, -19, 50, 38, 3); const g = c.createLinearGradient(-25, -19, 25, 19); g.addColorStop(0, '#8f5a24'); g.addColorStop(0.45, '#d9994a'); g.addColorStop(1, '#945c24'); c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
    c.strokeStyle = 'rgba(60,32,8,0.6)'; c.lineWidth = 1; c.strokeRect(-21.5, -15.5, 43, 31); for (const q of [-19, 19]) for (const r of [-13, 13]) blob(c, q, r, 1.2, 1.2, '#5a3410', 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 12px ${HEAD}`;
    const w = (s, yy, al, col) => { if (al <= 0) return; c.globalAlpha = al; c.fillStyle = 'rgba(255,224,160,0.6)'; c.fillText(s, 0.6, yy + 0.8); c.fillStyle = col; c.fillText(s, 0, yy); c.globalAlpha = 1; };
    w('LUCIUS', -6, 1, '#331a06'); w('LOST', 8, 1 - won * 2, '#331a06'); w('WON', 8, won * 2 - 1, '#331a06');
    if (won > 0 && won < 1) FILM.light(c, 0, 8, 24, Math.sin(won * Math.PI) * 0.95, '255,244,190');
  });
}
/* Everybody but the Centurion. [hero, x, looks, y: how far back, pose]. Empty hands */
function finCrowd(c, F, list, o = {}) { for (const [id, x, f, y = 0, pose = 'still', q] of list) { c.save(); c.translate(0, y); F.shadow(c, x, 24); c.restore(); F.hero(c, id, { x, f, y, bare: 1, pose, ...o, ...q }); } }
const finLook = (a, lean = 0.02) => [8, 38, -6, 39, lean, 0, 8, 0, -8, 0, a, 0, 0];
/* a sky with nothing in the way. a: how much of it is there yet */
function finStars(c, t, a) {
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const g = c.createLinearGradient(0, -460, 0, -20); g.addColorStop(0, '#101a48'); g.addColorStop(0.7, '#304384'); g.addColorStop(1, '#5d70a8'); c.fillStyle = g; c.fillRect(-900, -900, 2800, 900);
  at(c, 430, -290, -0.3, () => { c.scale(7, 1); FILM.light(c, 0, 0, 84, 0.34, '190,204,255'); FILM.light(c, 12, 6, 40, 0.2, '230,226,255'); });
  for (let i = 0; i < 260; i++) { const x = (i * 197.3) % 1300 - 160, y = -24 - (i * i * 13.7 + i * 61) % 430, r = i % 13 === 0 ? 3 : i % 4 === 0 ? 1.9 : 1.2; c.globalAlpha = a * (0.65 + 0.35 * Math.sin(t * (1 + i % 5 * 0.5) + i)); blob(c, x, y, r, r, i % 7 === 0 ? '#ffe9c0' : '#f2f5ff', 0); }
  c.globalAlpha = a;
  /* the arena, dark, only its rim */
  c.beginPath(); c.moveTo(-900, 0); c.lineTo(-900, -150); for (let i = 0; i <= 40; i++) { const x = -100 + i * 29, y = -84 - ((x - 480) / 580) ** 2 * 66; c.lineTo(x, y); c.lineTo(x, y - 7); c.lineTo(x + 18, y - 7); c.lineTo(x + 18, y); } c.lineTo(1900, -150); c.lineTo(1900, 0); c.closePath(); c.fillStyle = '#1b2348'; c.fill();
  for (let i = 0; i < 28; i++) { const x = -60 + i * 40, y = -62 - ((x - 480) / 580) ** 2 * 66; c.beginPath(); c.arc(x, y, 8, Math.PI, 0); c.lineTo(x + 8, y + 20); c.lineTo(x - 8, y + 20); c.closePath(); c.fillStyle = '#2d3a6c'; c.fill(); }
  const s = c.createLinearGradient(0, -10, 0, 120); s.addColorStop(0, '#7f86a6'); s.addColorStop(1, '#5b6288'); c.fillStyle = s; c.fillRect(-900, -10, 2800, 600);
  c.restore();
}
/* the line he draws: from the back to the front */
function finLine(c, x, k) { if (k <= 0) return; const X = mix(x - 11, x + 20, k), Y = mix(-15, 27, k), w = mix(1, 4, k); shape(c, [[x - 12, -15], [x - 10, -15], [X + w, Y], [X - w, Y]], '#85765f', 0); strokeLine(c, x - 9.6, -15, X + w + 1, Y, '#efe4ca', 1.2); }
/* The open gate, from x to x + 150. part 0 is behind the people, 1 the pier they come out from behind */
function finGate(c, x, part) {
  const pier = (q, w) => { shape(c, [[q, -8], [q, -150], [q + w, -150], [q + w, -8]], '#f3e6c4', 2.2); for (const y of [-118, -82, -46]) strokeLine(c, q, y, q + w, y, 'rgba(90,64,40,0.35)', 1.6); };
  if (part) { pier(x + 150, 34); shape(c, [[x + 184, -10], [x + 184, -131], [x + 700, -131], [x + 700, -10]], '#eadcb9', 0); return; }
  shape(c, [[x - 34, -150], [x + 184, -150], [x + 176, -176], [x - 26, -176]], '#f8efd8', 2.2); blob(c, x + 75, -163, 9, 9, '#e0b040', 2); blob(c, x + 75, -163, 4.4, 4.4, '#f8efd8', 1.4);
  c.fillStyle = '#bfe0f0'; c.fillRect(x, -150, 150, 100); for (const [q, h] of [[14, 34], [62, 50], [108, 30]]) shape(c, [[x + q, -50], [x + q, -50 - h], [x + q + 18, -62 - h], [x + q + 36, -50 - h], [x + q + 36, -50]], '#e6bd94', 1.6);
  c.fillStyle = '#f3dfae'; c.fillRect(x, -52, 150, 46); c.strokeStyle = INK; c.lineWidth = 2.2; c.strokeRect(x, -150, 150, 142);
  pier(x - 34, 34);
  /* the door, wide open */
  const L = [[0, -8, 0, -146], [-38, 2, -38, -152], [0, -146, -38, -152], [0, -78, -38, -76], [0, -12, -38, -3], [-13, -5, -13, -148], [-26, -2, -26, -150]]; for (const [w, col] of [[7, INK], [4, '#8a5a30']]) for (const [a, b, d, e] of L) strokeLine(c, x + a, b, x + d, e, col, w);
}
const finBroom = q => { strokeLine(q, -9, -34, 10, 42, INK, 4.4); strokeLine(q, -9, -34, 10, 42, '#b07a44', 2.6); shape(q, [[7, 38], [14, 36], [22, 56], [4, 60]], '#d9b25a', 1.6); strokeLine(q, 10, 42, 10, 57, '#9a7a30', 1.2); strokeLine(q, 13, 41, 17, 56, '#9a7a30', 1.2); };

FILMS.finale = {
  one: [
    { s: 4.6, cam: [[0, 396, 2.3, 410], [4.6, 436, 1.75, 400]], amb: [['wind', 0.7]], snd: [[0.4, 'cloth'], [1.5, 'step'], [2, 'step'], [3.5, 'clink']],
      draw(c, t, F) {
        F.rail(c, t); CHARACTERS.forEach((h, i) => F.tied(c, F.railX(h.id), t + i)); /* all ten */
        const b = 36 * part01(t, 1.3, 2.3), x = 306 - b; F.shadow(c, x);
        const j = F.hero(c, 'matador', { x, bare: 1, walk: b > 0 && b < 36 ? -b : null, arms: 2, pose: [[0, [32, 14, -6, 38, 0.1, 1, 9, 0, -9, 0, 0.1, 0, 0]], [1.2, [10, 34, -6, 38, -0.05, 0, 9, 0, -9, 0, -0.1, 0, 0], 0.5], [2.3, [10, 34, -6, 38, 0, 0, 9, 0, -9, 0, 0.36, 0, 0], 0.5], [3.1, [22, -12, -6, 38, -0.04, 0, 9, 0, -9, 0, 0, 0, 0], 0.5]] }), h = j('mh');
        if (t > 3.2) { strokeLine(c, h[0], h[1] + 2, h[0] + 5, h[1] - 18, INK, 3); strokeLine(c, h[0], h[1] + 2, h[0] + 5, h[1] - 17, '#e6ebf0', 1.6); c.strokeStyle = '#b3261e'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(h[0] + 5, h[1] - 16); c.quadraticCurveTo(h[0] + 22, h[1] + 4 + Math.sin(t * 3) * 3, h[0] + 12, h[1] + 24); c.stroke(); const s = Math.max(0, 1 - Math.abs(t - 3.7) * 3) * 9; if (s) { strokeLine(c, h[0] + 5 - s, h[1] - 18, h[0] + 5 + s, h[1] - 18, '#fffdf0', 1.6); strokeLine(c, h[0] + 5, h[1] - 18 - s, h[0] + 5, h[1] - 18 + s, '#fffdf0', 1.6); } }
      } },
    { s: 5, arena: 'night', cam: [[0, 350, 1.3, 440], [1.2, 360, 1.3, 440], [3.2, 590, 1.22, 450], [5, 590, 1.22, 450]], amb: [['fire', 0.5]], snd: [[1.4, 'boot'], [1.75, 'boot'], [1.95, 'boot'], [2.6, 'boom']], shake: [[2.6, 5]],
      draw(c, t, F) {
        const up = -0.35;
        /* Goliath in the way out */
        c.save(); c.translate(836, -8); c.scale(0.7, 0.7); blob(c, 0, 4, 112, 14, 'rgba(31,26,23,0.3)', 0); golDraw(c, 0, -1, GOL_POSE.stand, F.now); c.restore();
        finCrowd(c, F, [['guanyu', 138, 1, -22, finLook(0.2)], ['zhangfei', 222, 1, -22, finLook(0.2)], ['calavera', 308, 1, -22, finLook(0.3)], ['zhaoyun', 456, -1, -22, finLook(0.3)], ['liubei', 520, -1, -22, finLook(0.3)], ['enforcer', 586, -1, -22, finLook(0.1)]]);
        finCloth(c, finLaid(232, 552, 4), 15, 0.6);
        finCrowd(c, F, [['drunkfei', 180, 1, -10, finLook(0.2)], ['matador', 264, 1, -10, finLook(0.34)], ['huangzhong', 622, -1, -12, finLook(0)]]);
        c.save(); c.translate(0, -12); F.shadow(c, 380); c.restore(); caoMan(c, F, { x: 380, y: -12, bare: 1, pose: [[0, finLook(0.3)], [1.3, finLook(0), 0.4]] });
        const d = 120 * part01(t, 1.3, 2.7), q = F.limp(d) * 1.7, x = 528 + q; c.save(); c.translate(0, -5); F.shadow(c, x, 24); c.restore();
        F.clerk(c, { x, y: -5, f: 1, k: 0.9, walk: d > 0 && d < 120 ? q : null, arms: 0, pose: [[0, 'tablet'], [1.2, [20, 14, 16, 19, 0.2, 1, 7, 0, -7, 0, 0.2, 0, 0], 0.3], [2.7, [16, 10, 13, 14, -0.16, 0, 9, 0, -9, 0, up, 0, 0], 0.3]] });
      } },
    { s: 5.2, arena: 'night', cam: [[0, 500, 2.7, 440], [5.2, 506, 3.1, 440]], snd: [[0.8, 'cloth'], [2.1, 'clink']], say: [[2.7, 5, 'Lucius', 'If it ends, I do.']],
      draw(c, t, F) {
        F.shadow(c, 490, 24); const off = part01(t, 0.7, 1.4);
        const j = caoLucius(c, F, { x: 490, robe: 1, off, empty: 1, pose: [[0, [8, 37, -5, 38, 0.06, 1, 7, 0, -7, 0, 0.3, 0, 0]], [0.1, [8, -26, -8, -22, 0.04, 1, 7, 0, -7, 0, 0.2, 0, 0], 0.5], [0.9, [8, 34, 2, 34, 0.08, 1, 7, 0, -7, 0, 0.3, 0, 0], 0.7], [1.8, [33, 8, 27, 12, 0, 0, 8, 0, -8, 0, -0.08, 0, 0], 0.6]], mouth: F.talk(t, 2.8, 4) * 0.6 });
        if (t > 1.6) { const h = j('mh'); finPage(c, h[0] + 16, h[1] - 6, 0.04); blob(c, h[0] - 4, h[1] + 1, 3, 3, INK, 0); }
      } },
    { s: 4.6, arena: 'night', cam: [[0, 470, 2, 440], [4.6, 486, 2.2, 440]], amb: [['wind', 0.2]], snd: [[0.8, 'cloth'], [1.1, 'step'], [2.6, 'boot']],
      draw(c, t, F) {
        finCrowd(c, F, [['drunkfei', 366, 1, -10, finLook(0.1)], ['matador', 644, -1, -10, finLook(0.1)]]);
        F.shadow(c, 590, 24); const l = caoLucius(c, F, { x: 590, f: -1, robe: 1, pose: [14, 22, 9, 25, 0, 1, 7, 0, -7, 0, 0.1, 0, 0] }), h = l('mh'); finPage(c, h[0] - 4, h[1] + 4, 0);
        const k = ease01(part01(t, 0.8, 1.6)); finLine(c, 470, k); const x = 404 + 50 * ease01(part01(t, 2, 2.8)); F.shadow(c, x);
        caoMan(c, F, { x, dead: t < 2, walk: t > 2 && t < 2.8 ? x - 404 : null, arms: 0, bare: t > 1.95, pose: [[0, [12, 34, -6, 38, 0, 0, 8, 0, -8, 0, 0.1, 0.9, 0]], [0.2, [33, 29, -8, 36, 0.4, 7, 20, 0, -12, 0, 0.3, 0.95, 0], 0.5], [0.8, [36, 32, -8, 36, 0.46, 10, 20, 0, -12, 0, 0.3, 1.12, 0], 0.7], [1.65, [10, 30, -6, 38, 0.02, 0, 8, 0, -8, 0, 0, 1.4, 0], 0.5], [2.6, [8, 38, -6, 39, 0, -1, 7, 0, -6, 0, 0, 0, 0], 0.3]] });
      } },
    { s: 5, arena: 'night', cam: [[0, 470, 5, 410]], snd: [[2, 'boot']], say: [[2.9, 4.7, 'Centurion', 'I yield.']],
      draw(c, t, F) {
        /* the sandals that never took a step back */
        finLine(c, 464, 1); const u = ease01(part01(t, 1.3, 2)), v = ease01(part01(t, 2.15, 2.75)), x = 456 - 13 * u - 13 * v;
        F.shadow(c, x, 20); if (u > 0.1) blob(c, 464, 0.5, 8, 1.5, 'rgba(110,88,60,0.55)', 0);
        caoMan(c, F, { x, dead: 1, bare: 1, pose: [8, 38, -6, 39, 0, -1, 465 - 26 * v - x, -7 * Math.sin(v * Math.PI), 449 - 26 * u - x, -8 * Math.sin(u * Math.PI), 0.1, 0, 0] });
        if (t > 2) for (let i = 0; i < 5; i++) { const n = part01(t, 2, 2.7); if (n < 1) blob(c, 423 + (i - 2) * 5 * (1 + n), -2 - n * 5, 2.4 * (1 - n), 1.6 * (1 - n), '#d4c9b2', 0); }
      } },
    { s: 7, arena: 'night', cam: [[0, 548, 2.55, 440], [1.9, 550, 2.65, 440], [3, 520, 1.7, 440], [5.6, 492, 1.3, 442], [7, 490, 1.26, 444]], amb: [['wind', 0.3]], snd: [[0.6, 'clink'], [2.3, 'cloth'], [3.2, 'horn'], [4.3, filmTune([[0, 196], [0.5, 261.6], [1, 329.6], [1.5, 392]], 0.09)]], fade: [0, 0.8],
      draw(c, t, F) {
        /* the word changes, he picks up the cloth, and the torches go out */
        const dark = ease01(part01(t, 3.5, 4.6)); if (t > 3.2) { c.fillStyle = `rgba(8,12,40,${0.6 * part01(t, 3.2, 3.6)})`; c.fillRect(-900, -900, 2800, 1700); } finStars(c, t, dark);
        const look = t > 4.2 ? -0.42 : 0.05, L = [[0, finLook(0.05)], [4.2, finLook(look, -0.06), 0.8]];
        finCrowd(c, F, [['guanyu', 196, 1, -10, L], ['zhangfei', 282, 1, -10, L], ['calavera', 366, 1, -10, L], ['zhaoyun', 656, -1, -10, L], ['liubei', 716, -1, -10, L], ['enforcer', 782, -1, -10, L]]);
        finCrowd(c, F, [['drunkfei', 238, 1, 4, L], ['matador', 324, 1, 4, L], ['huangzhong', 686, -1, 4, L]]);
        F.shadow(c, 428); caoMan(c, F, { x: 428, bare: 1, pose: [[0, finLook(0)], [4.2, finLook(-0.36, -0.04), 0.8]] });
        const got = t > 2.4, up = ease01(part01(t, 2.6, 3.3));
        if (!got) finCloth(c, finLaid(484, 594, 3), 10, 0.6);
        F.shadow(c, 560, 24);
        const j = caoLucius(c, F, { x: 560, f: -1, robe: 1, pose: [[0, [33, 8, 27, 12, 0, 0, 8, 0, -8, 0, 0.24, 0, 0]], [1.2, [30, 12, 25, 16, -0.08, 0, 8, 0, -8, 0, 0.1, 0, 0], 0.3], [1.9, [30, 40, -6, 36, 0.62, 18, 14, 0, -12, 0, 0.2, 0, 0], 0.5], [2.55, [12, -40, -8, 36, -0.06, -1, 8, 0, -8, 0, -0.3, 0, 0], 0.75]], mouth: t > 1 && t < 1.9 ? 0.5 : t > 3.4 ? 0.2 : 0 }), h = j('mh');
        if (t < 1.95) { finPage(c, h[0] - 16, h[1] - 6, -0.04, part01(t, 0.4, 1.1)); blob(c, h[0] + 4, h[1] + 1, 3, 3, INK, 0); }
        if (got) { const lie = finLaid(484, 594, 3), fly = finFly(h[0], h[1], 112, t); finCloth(c, u => { const a = lie(1 - u), b = fly(u), k = ease01(clamp(up * 1.6 - u * 0.6, 0, 1)), q = ease01(part01(t, 2.4, 2.55)); return [mix(a[0], b[0], Math.max(k, q * (1 - u) ** 3)), mix(a[1], b[1], Math.max(k, q * (1 - u) ** 3))]; }, 11); blob(c, h[0], h[1], 3.2, 3.2, INK, 0); }
      } },
  ],

  two: [
    { s: 4.4, cam: [[0, 600, 1.6, 412], [4.4, 560, 1.68, 412]], amb: [['wind', 0.15]], snd: [[0.5, 'cloth'], [1.4, 'cloth'], [2.3, 'cloth'], [3.2, 'cloth']],
      draw(c, t, F) { caoFront(c, t, F, 99, 1); finGate(c, 690, 0); finGate(c, 690, 1); F.shadow(c, 440, 24); finSweep(c, t, F, 440); } },
    { s: 6.4, cam: [[0, 630, 1.75, 414], [6.4, 650, 1.85, 416]], snd: [[0.2, 'step'], [0.7, 'step'], [1.2, 'step'], [1.7, 'step'], [2.2, 'step'], [2.7, 'step'], [3.4, 'cloth'], [4.2, 'cloth'], [5, 'cloth']], say: [[0.7, 3.1, 'Lucius', 'Nobody has to be here.']],
      draw(c, t, F) {
        caoFront(c, t, F, 99, 1); finGate(c, 690, 0);
        F.shadow(c, 440, 24); const j = caoLucius(c, F, { x: 440, f: 1, pose: [17, 18, 12, 26, 0, 0, 8, 0, -8, 0, 0, 0, 0], hold: finBroom, mouth: F.talk(t, 0.8, 2.4) });
        const walk = (id, from, to, t0, v, P, q) => { const d = clamp((t - t0) * v, 0, from - to), x = from - d; F.shadow(c, x); F.hero(c, id, { x, f: -1, bare: 1, walk: d > 0 && d < from - to ? d : null, pose: P, ...q }); };
        /* "After you." "No, after you." */
        const e = Math.sin(t * 3), you = (q, off) => { const k = ease01(clamp(q * 1.6, 0, 1)); return [mix(9, 33, k), mix(18, 26, k), ...off, mix(0, 0.3, k), 1 + k, 9, 0, -9, 0, mix(-0.05, 0.16, k), 0, 0]; };
        F.shadow(c, 806); F.hero(c, 'matador', { x: 806, y: -2, f: -1, bare: 1, dead: 1, pose: you(e, [-8, 34]) });
        F.shadow(c, 716); F.hero(c, 'enforcer', { x: 716, y: -2, f: 1, bare: 1, dead: 1, pose: you(-e, [-32, 12]) });
        walk('guanyu', 880, 590, -0.1, 64, finLook(0.04), { y: 5 }); walk('drunkfei', 770, 510, -0.2, 64, [14, 33, -13, 32, -0.08 + Math.sin(t * 2.4) * 0.08, 1, 10, 0, -10, 0, 0.05, 0, 0], { y: 8 });
        finGate(c, 690, 1);
        return j;
      } },
    { s: 4.4, arena: 'dusk', cam: [[0, 490, 1.4, 440], [4.4, 490, 1.5, 440]], amb: [['crowd', 0.25]], snd: [[1.7, 'roar'], [2.9, 'laugh'], [3.3, 'laugh']], shake: [[1.7, 8]], say: [[1.7, 3.6, 'Berserker', 'WHO IS FIRST?']],
      draw(c, t, F) {
        const R = t > 1.7, ha = t > 2.6, s = i => [[0, finLook(i % 2 ? 0.34 : -0.14)], [0.5 + i * 0.1, finLook(i % 2 ? 0.05 : 0.3), 0.4], [1.8, 'gasp', 0.2], [2.5 + i * 0.05, i % 2 ? 'cheer' : 'laugh', 0.3]], m = { mouth: ha ? 0.35 + 0.4 * Math.abs(Math.sin(t * 10)) : 0 };
        finCrowd(c, F, [['guanyu', 206, 1, 0, s(0)], ['calavera', 268, 1, 0, s(1)], ['zhaoyun', 328, 1, 0, s(2)], ['drunkfei', 390, 1, 0, s(3)]], m);
        finCrowd(c, F, [['huangzhong', 596, -1, 0, s(1)], ['liubei', 650, -1, 0, s(2)], ['enforcer', 710, -1, 0, s(3)], ['matador', 772, -1, 0, s(4)]], m);
        F.shadow(c, 544); caoMan(c, F, { x: 544, f: -1, bare: 1, pose: [[0, finLook(0.2)], [0.8, finLook(0), 0.4]] });
        F.shadow(c, 466); F.hero(c, 'zhangfei', { x: 466, f: 1, pose: [[0, finLook(0.2)], [1.2, 'gasp', 0.4], [1.65, 'roar', 0.14], [3.5, 'stand', 0.5]], mouth: R && t < 3.4 ? 0.9 : 0 });
      } },
    { s: 4.8, arena: 'dusk', cam: [[0, 400, 1.95, 440], [4.8, 560, 1.95, 440]], amb: [['crowd', 0.4]], snd: [[0.1, 'boot'], [0.45, 'boot'], [0.65, 'boot'], [1.2, 'boot'], [1.55, 'boot'], [1.75, 'boot'], [2.3, 'boot'], [2.65, 'boot'], [2.85, 'boot'], [3.4, 'boot'], [3.75, 'boot'], [3.95, 'boot']],
      draw(c, t, F) {
        /* two steps and a short one, both of them */
        finCrowd(c, F, [['matador', 226, 1, -12, finLook(0)], ['drunkfei', 284, 1, -12, finLook(0)], ['huangzhong', 706, -1, -12, finLook(0)], ['guanyu', 764, -1, -12, finLook(0)]]);
        const q = F.limp(14 + t * 52); F.shadow(c, 340 + q); F.shadow(c, 424 + q, 22);
        caoMan(c, F, { x: 340 + q, walk: q * 1.15, arms: 6, bare: 1, pose: [8, 37, -6, 38, 0, -1, 0, 0, 0, 0, 0, 0, 0] });
        const j = caoLucius(c, F, { x: 424 + q, walk: q * 1.15, arms: 0, pose: [38, -12, -8, 35, -0.04, -1, 0, 0, 0, 0, -0.1, 0, 0], mouth: 0.2 }), h = j('mh');
        finCloth(c, finFly(h[0], h[1], 52, t, 0.16), 11); blob(c, ...h, 3.2, 3.2, INK, 0);
      } },
    { s: 4.6, arena: 'dusk', cam: [[0, 480, 2.3, 440]], amb: [['crowd', 1]], snd: [[0.9, 'cloth'], [1.75, 'boom'], [1.8, 'horn'], [2.1, 'cheer']], shake: [[1.75, 16]],
      draw(c, t, F) {
        /* it drops, and the games are on */
        const n = Math.max(0, t - 0.9), y = Math.min(0, -128 + 190 * n * n), k = part01(t, 1.55, 1.75), land = part01(y, -50, 0);
        if (land > 0.98) finCloth(c, finLaid(428, 548, 4), 11, 0.6); else finCloth(c, u => { const a = [480 + Math.sin(t * 5 - u * 6) * 7 * u, y + u * 62]; return a[1] > -3 ? [a[0] + (a[1] + 3) * (u > 0.5 ? 1 : -0.6), -3 + Math.sin(u * 20) * 1.5] : a; }, 11);
        if (t < 1.4) { const h = part01(t, 1, 1.35) * 50; strokeLine(c, 560, -190 - h, 481, -129 - h, INK, 5); strokeLine(c, 560, -190 - h, 514, -154.5 - h, INK, 12); strokeLine(c, 560, -190 - h, 515, -155 - h, '#a8483a', 8.6); blob(c, 481, -128 - h, t < 0.9 ? 4.6 : 6, 4.4, INK, 0); }
        if (k > 0) { c.fillStyle = `rgba(12,8,6,${0.34 * k})`; c.fillRect(-900, -900, 2800, 1700); c.save(); c.translate(480, -86); const z = (1 + (1 - k) ** 2 * 4) * (1 + 0.012 * Math.max(0, t - 1.75)); c.scale(z, z); c.globalAlpha = k; drawLogo(c, 0, 0, 96); c.restore(); }
      } },
  ],
};
/* Lucius with a broom, and nobody to tell him to */
function finSweep(c, t, F, x) { const s = Math.sin(t * 3.5); caoLucius(c, F, { x, f: 1, pose: [25 + s * 7, 20, 14 + s * 5, 27, 0.16 + s * 0.04, 2, 10, 0, -9, 0, 0.24, 0, 0], hold: finBroom }); for (let i = 0; i < 5; i++) { const u = (t * 0.557 + 0.4 + i * 0.05) % 1; if (u < 0.5) blob(c, x + 46 + u * 60 + i * 5, -3 - Math.sin(u * 6) * 7, 4 * (1 - u * 2), 3 * (1 - u * 2), 'rgba(190,156,98,0.7)', 0); } }
