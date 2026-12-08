/* The Enforcer: Third Period. He is only ever sent on to hit people, and nobody passes to him */
const ENF_RED = '#c8102e', ENF_BLUE = '#3565a3';
/* a stance with both hands on the stick and its blade flat on the ice. hx: the lower hand. lift: how far the blade is off the ice */
function enfOn(lean = 0.16, cr = 8, hx = 25, ht = 0.1, ff = 18, fb = -15, lift = 0) {
  const a = 0.82, x = hx + 7 - Math.sin(lean) * 40, y = -53 - lift + 52 - cr + Math.cos(lean) * 40;
  return [x, y, x - 30 * Math.cos(a), y - 30 * Math.sin(a), lean, cr, ff, 0, fb, 0, ht, a, 0];
}
/* the same, skating. d: how far */
function enfSkate(d, lean = 0.34, hx = 32, ht = -0.1) { const P = enfOn(lean, 12 + Math.sin(d * 0.05) * 1.5, hx, ht), a = skateFoot(d / 130, 1), b = skateFoot(d / 130 + 0.5, 1); P[6] = a[0] + 4; P[7] = a[1]; P[8] = b[0] - 2; P[9] = b[1]; return P; }
/* the strip where the tape should be. x, y, a: the hand and the way the stick points, f the side the blade is on */
function enfTape(c, F, x, y, a, f, t, k = 1) {
  at(c, x, y, a, () => { c.scale(1, f); c.fillStyle = '#f4ecd8'; c.strokeStyle = INK; c.lineWidth = 1.2; c.fillRect(24, -3.4, 24 * k, 6.8); c.strokeRect(24, -3.4, 24 * k, 6.8); for (let i = 0; i < 4 * k; i++) strokeLine(c, 26.5 + i * 6, 3, 28.5 + i * 6, -3, '#b3261e', 2); });
  if (k === 1) F.strip(c, x + Math.cos(a) * 30, y + Math.sin(a) * 30 + 3, Math.PI / 2 + 0.2 * f, 12, t, 5);
}
/* the Enforcer. o.strip: the cloth is on his stick */
function enfHero(c, t, F, o) { const f = o.f || 1, j = F.hero(c, 'enforcer', o); if (o.strip && !o.bare) { const h = j('mh'), P = F.pose(o.pose, t); enfTape(c, F, h[0], h[1], f > 0 ? P[11] : Math.PI - P[11], f, t); } return j; }
const enfBlades = (c, j, f) => { for (const n of ['ff', 'fb']) { const q = j(n); strokeLine(c, q[0] - f * 5, q[1] + 2.6, q[0] + f * 9, q[1] + 2.6, INK, 3.4); strokeLine(c, q[0] - f * 5, q[1] + 2.6, q[0] + f * 9, q[1] + 2.6, '#d5dde4', 1.6); } };
/* one of the other heroes with a spare stick and skates */
function enfGuest(c, t, F, id, o) {
  const f = o.f || 1, j = F.hero(c, id, { ...o, bare: 1 }), h = j('mh'), g = j('oh'), P = F.pose(o.pose, t);
  if (o.stick !== 0) { at(c, h[0], h[1], 0, () => { c.scale(f, 1); drawWeapon(c, 'stick', 0, 0, P[11], 1, F.now, INK); }); for (const q of [h, g]) blob(c, q[0], q[1], 3.2, 3.2, INK, 0); }
  enfBlades(c, j, f); return j;
}
/* a player. col: the sweater */
function enfMate(c, t, F, o) {
  const P = F.pose(o.pose, t), k = o.k || 1, f = o.f || 1, j = F.man(c, { cloth: o.col || ENF_RED, belt: '#f4f4f0', hat: 'cap', capCol: o.col || ENF_RED, ...o, hold: o.stick === 0 ? null : q => drawWeapon(q, 'stick', 0, 0, P[11], 1, F.now, INK) });
  if (o.skates !== 0) enfBlades(c, j, f * k);
  return j;
}
const ENF_KID = { hair: '#e6c25c', bun: 1, k: 0.76 };
const enfCoach = (c, o) => FILM.man(c, { cloth: '#4c5a6b', belt: '#2c3440', hair: '#b9b2a6', beard: 1, hat: 'cap', capCol: '#2c3440', ...o });
const enfPuck = (c, x, y = -2, a = 0) => { blob(c, x, y, 8, 3.6, '#17171a', 1.2, a); blob(c, x - 1, y - 1.2, 5, 1.2, 'rgba(255,255,255,0.35)', 0, a); };
/* a goal, open towards f. push: how far the net is out */
function enfNet(c, x, f, push = 0) {
  c.save(); c.translate(x, 0); c.scale(f, 1); c.lineCap = c.lineJoin = 'round';
  const side = () => { c.beginPath(); c.moveTo(10, 7); c.lineTo(10, -72); c.lineTo(-10, -80); c.quadraticCurveTo(-46 - push, -78, -50 - push * 1.6, -40); c.lineTo(-62, -2); c.closePath(); };
  blob(c, -22, 4, 50, 6, 'rgba(48,58,86,0.2)', 0); side(); c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill(); c.save(); side(); c.clip(); c.strokeStyle = 'rgba(48,58,86,0.45)'; c.lineWidth = 1.1; c.beginPath(); for (let i = -14; i < 14; i++) { c.moveTo(i * 9 - push, -90); c.lineTo(i * 9 + 48, 12); c.moveTo(i * 9 - push, 12); c.lineTo(i * 9 + 48, -90); } c.stroke(); c.restore();
  c.strokeStyle = '#b9b2b0'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(-10, -80); c.quadraticCurveTo(-46, -78, -50, -40); c.lineTo(-62, -2); c.lineTo(10, 7); c.stroke();
  for (const [w, col] of [[9, INK], [5.6, '#d8402f']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-10, -6); c.lineTo(-10, -80); c.lineTo(10, -72); c.lineTo(10, 7); c.stroke(); }
  c.restore();
}
/* a bench from x0 to x1, its seat where people sit */
const enfBench = (c, x0, x1) => { shape(c, [[x0, -27], [x1, -27], [x1, -20], [x0, -20]], '#b98a4c', 2); for (const x of [x0 + 10, x1 - 18]) shape(c, [[x, -20], [x + 8, -20], [x + 8, 0], [x, 0]], '#8a5a30', 1.8); };
/* hot sand turned into a rink: ice over the floor of the arena, snow along the wall */
function enfIce(c, t) {
  const g = c.createLinearGradient(0, -60, 0, 80); g.addColorStop(0, '#c9deee'); g.addColorStop(1, '#8fb2cf'); c.fillStyle = g; c.fillRect(-900, -58, 2800, 700);
  c.beginPath(); c.moveTo(-900, -52); for (let x = -900; x < 1900; x += 46) c.quadraticCurveTo(x + 23, -67 - (x * 7 + 9000) % 5, x + 46, -55); c.lineTo(1900, -50); c.closePath(); c.fillStyle = '#eef5fa'; c.fill();
  c.strokeStyle = 'rgba(200,60,50,0.4)'; c.lineWidth = 6; c.beginPath(); c.moveTo(480, -50); c.lineTo(480, 120); c.stroke(); c.strokeStyle = 'rgba(62,104,168,0.35)'; c.lineWidth = 4; c.beginPath(); c.ellipse(480, 10, 130, 32, 0, 0, TAU); c.stroke();
  for (let i = 0; i < 46; i++) { const x = i * 137 % 1200 - 120, y = -44 + i * 29 % 120; strokeLine(c, x, y, x + 24 + i % 5 * 9, y + i % 3 - 1, i % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(52,84,124,0.2)', 1.4); }
  c.fillStyle = '#fff'; for (let i = 0; i < 30; i++) { const y = (i * 61 + t * 26) % 420 - 360, x = (i * 149 + Math.sin(t + i) * 14) % 1000; blob(c, x, y, 1.5, 1.5, 'rgba(255,255,255,0.8)', 0); }
}
function enfBarrel(c, x, y, a, k = 1) { at(c, x, y, a, () => { c.scale(k, k); c.beginPath(); c.moveTo(-15, -22); c.quadraticCurveTo(-23, 0, -15, 22); c.lineTo(15, 22); c.quadraticCurveTo(23, 0, 15, -22); c.closePath(); c.fillStyle = '#a0622c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke(); for (const q of [-7, 2, 10]) strokeLine(c, q, -20, q * 1.2, 20, 'rgba(60,32,14,0.45)', 1.5); for (const q of [-13, 13]) strokeLine(c, -19, q, 19, q, '#59616b', 3.6); blob(c, 0, -22, 15, 4, '#4a2c17', 1.8); }); }
/* Goliath in goal. There is no goal left to see */
function enfGiant(c, t, F, x, f, P, mood) {
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x - 78, -98, 156, 96); c.strokeStyle = 'rgba(48,58,86,0.4)'; c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i <= 13; i++) { c.moveTo(x - 78 + i * 12, -98); c.lineTo(x - 78 + i * 12, -2); } for (let i = 1; i < 8; i++) { c.moveTo(x - 78, -98 + i * 12); c.lineTo(x + 78, -98 + i * 12); } c.stroke();
  for (const [w, col] of [[9, INK], [5.6, '#d8402f']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x - 78, -2); c.lineTo(x - 78, -98); c.lineTo(x + 78, -98); c.lineTo(x + 78, -2); c.stroke(); }
  c.save(); c.translate(x, 2); c.scale(0.56, 0.56); blob(c, 0, 5, 110, 12, 'rgba(31,40,66,0.25)', 0); golDraw(c, 0, f, F.pose(P, t), F.now, { step: [58, 0], step2: [76, 0], mood }); c.restore();
}
const ENF_SIT = [0.06, 84, 52, -44, 30, -46, 0.1, 0.3];
/* a glove with its thumb up */
function enfThumb(c, x, y, a = 0) { at(c, x, y, a, () => { strokeLine(c, -1, -6, -2, -19, INK, 8.6); strokeLine(c, -1, -6, -2, -18, '#e8364f', 5.4); c.beginPath(); c.roundRect(-8, -8, 17, 15, 5); c.fillStyle = ENF_RED; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); for (const q of [-3.5, 0.5, 4]) strokeLine(c, 2, q - 1, 8, q - 1, INK, 1.2); strokeLine(c, -6, 8, 7, 8, '#f4f4f0', 4); }); }
/* sat down hard on the sand */
const ENF_FLOOR = [17, 34, -21, 33, -0.18, 45, 44, 0, 36, 0, 0, 1, 2];
function enfStickDown(c, F, x, y, tape, t) { at(c, x, y, 0.02, () => drawWeapon(c, 'stick', 0, 0, 0, 1, F.now, INK)); if (tape) enfTape(c, F, x, y, 0.02, 1, t, 0.99); }

FILMS.enforcer = {
  open: [
    { s: 5, arena: 'rink', cam: [[0, 520, 2, 440], [5, 560, 2.5, 456]], amb: [['crowd', 0.5]], snd: [[0.4, 'cloth'], [1.2, 'cloth'], [2, 'cloth'], [2.75, 'clink'], [3, 'clink']],
      say: [[3, 4.8, 'Coach', 'Go hit somebody.']],
      draw(c, t, F) {
        const tap = Math.max(0, Math.sin((t - 2.6) * 12.6)) * (t > 2.6 && t < 3.15), in1 = ease01(part01(t, 1.6, 2.4));
        enfCoach(c, { x: mix(526, 555, in1), y: -8, walk: t > 1.6 && t < 2.4 ? in1 * 29 : null, pose: [[0, 'still'], [2, [38, -8, -8, 38, 0.1, 0, 8, 0, -8, 0, 0.2, 0, 0], 0.5], [3.4, 'still', 0.5]].map(q => Array.isArray(q[1]) ? [q[0], q[1].map((v, i) => i === 1 ? v + tap * 8 : v), q[2]] : q), mouth: F.talk(t, 3, 4.2) });
        enfBench(c, 360, 640);
        for (const [x, hair] of [[400, '#8a4a26'], [462, '#3a2417']]) enfMate(c, t, F, { x, hair, stick: 0, pose: [[0, 'sit'], [1.5 + x % 3, 'sitsad', 0.6], [3.4, 'sit', 0.6]] });
        const w = t < 2.6 ? t * 5 : 13, up = t > 3.3, X = 590, P = [33 + Math.cos(w) * 5, 25 + Math.sin(w) * 8, 10, 27, 0.12, 25, 28, 0, 20, 0, 0.36, 0, 0];
        const j = F.hero(c, 'enforcer', { x: X, bare: 1, dead: 1, pose: up ? [[0, P], [3.3, [24, 26, 10, 27, 0.02, 25, 28, 0, 20, 0, -0.1, 0, 0], 0.3]] : P });
        const h = j('oh'), m = j('mh'), k = clamp(t / 2.6, 0.15, 1); at(c, h[0], h[1], 0.06, () => drawWeapon(c, 'stick', 0, 0, 0, 1, F.now, INK)); enfTape(c, F, h[0], h[1], 0.06, 1, t, k);
        if (t < 2.6) { const x = h[0] + 24 + 24 * k, y = h[1] + 2; F.strip(c, x, y, Math.atan2(m[1] - y, m[0] - x), Math.hypot(m[0] - x, m[1] - y) + 8, t, 6); }
        for (const q of [h, m]) blob(c, q[0], q[1], 4.6, 4.6, ENF_RED, 1.4);
      } },
    { s: 5.4, arena: 'rink', cam: [[0, 512, 1.4, 430], [3.6, 528, 1.42, 430], [5.4, 620, 1.5, 432]], amb: [['crowd', 0.6]], snd: [[0.2, 'click'], [0.6, 'clink'], [1, 'click'], [1.5, 'clink'], [1.9, 'click'], [2.4, 'clink'], [2.8, 'click'], [3.9, 'whoosh']],
      draw(c, t, F) {
        enfNet(c, 824, -1);
        const K = [[0, 344], [0.2, 344], [0.8, 494], [1, 494], [1.6, 608], [1.9, 608], [2.5, 494], [2.8, 494], [3.4, 344], [3.9, 344], [5.4, 1020]], px = F.key(K, t), hit = (a, b) => t > a && t < b ? Math.sin((t - a) / (b - a) * Math.PI) * 9 : 0;
        /* they pass it to each other. He stands in front of an empty net */
        F.shadow(c, 250, 24); enfMate(c, t, F, { x: 250, hair: '#8a4a26', pose: enfOn(0.16, 8, 25 + hit(0, 0.4) + hit(3.7, 4.1), 0.05) });
        F.shadow(c, 398, 24); enfMate(c, t, F, { x: 398, y: -3, hair: '#3a2417', pose: enfOn(0.16, 8, 25 + hit(0.8, 1.2) + hit(2.6, 3), 0.05) });
        const tap = Math.max(0, Math.sin(t * 7)) * 11 * (t < 4.1), X = 726;
        F.shadow(c, X, 26); enfHero(c, t, F, { x: X, f: -1, strip: 1, dead: 1, pose: t < 4.1 ? enfOn(0.12, 7, 25, 0, 18, -15, tap) : [[0, enfOn(0.12, 7, 25, 0)], [4.4, enfOn(0.22, 10, 27, 0.4), 0.4]], mouth: t < 4 && Math.sin(t * 3.5) > 0.5 ? 0.5 : 0 });
        F.shadow(c, 520, 18); enfMate(c, t, F, { x: 532, y: 6, ...ENF_KID, pose: enfOn(0.16, 8, 25 + hit(1.7, 2.1), 0.05) });
        enfPuck(c, px, t > 3.9 ? mix(-2, 16, part01(t, 3.9, 4.6)) : 0); if (t > 3.9) strokeLine(c, px - 14, 14, px - 60, 12, 'rgba(48,58,86,0.35)', 2);
      } },
    { s: 4.2, cam: [[0, 380, 1.5, 420], [2.2, 520, 1.6, 420], [4.2, 560, 1.75, 424]], amb: [['wind', 0.7]], snd: [[0.3, 'cloth'], [1, 'cloth'], [2.2, 'thunk'], [2.7, 'thunk'], [3.1, 'splash'], [3.3, 'horn']],
      draw(c, t, F) {
        F.sky(c, '#7fb2d8', '#f3ead8', -330, -60); blob(c, 690, -190, 18, 18, '#fffaea', 0); F.light(c, 690, -190, 120, 0.5, '255,246,220');
        for (const [y, col, n] of [[-120, '#a9b6cc', 0], [-84, '#8399b4', 3]]) { c.beginPath(); c.moveTo(-900, -40); for (let i = 0; i < 24; i++) c.lineTo(-900 + i * 120, y - (i * 7 + n) % 5 * 18 + (i + n) % 3 * 16); c.lineTo(2200, -40); c.closePath(); c.fillStyle = col; c.fill(); }
        for (let i = 0; i < 60; i++) { const x = i * 26 - 200, h = 20 + i * 11 % 14; shape(c, [[x - 8, -38], [x, -38 - h], [x + 8, -38]], '#6f938e', 0); }
        c.fillStyle = '#dbe9f0'; c.fillRect(-900, -40, 3000, 700); strokeLine(c, -900, -39, 2100, -39, '#f8fafa', 4); for (let i = 0; i < 40; i++) { const x = i * 113 % 1300 - 100, y = -30 + i * 23 % 80; strokeLine(c, x, y, x + 40, y + 1, i % 2 ? 'rgba(255,255,255,0.8)' : 'rgba(70,104,140,0.18)', 1.6); }
        const d = 290 * Math.min(1, (1 - (1 - part01(t, 0, 2.4)) ** 2 * 0.35 - 0.65 * (1 - part01(t, 0, 2.4)))), x = 250 + d, px = Math.min(668, 418 + t * 95), fall = t > 3.1 ? 420 * (t - 3.1) ** 2 + 30 * (t - 3.1) : 0, hole = part01(t, 3, 3.2);
        /* cracks run out from under his feet */
        const g = part01(t, 2.15, 3); if (g) { c.strokeStyle = '#4f7d9c'; c.lineWidth = 2.4; for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + 0.3, L = (60 + i * 37 % 50) * g; c.beginPath(); c.moveTo(x, 4); c.lineTo(x + Math.cos(a) * L * 0.5 + 6, 4 + Math.sin(a) * L * 0.16 - 3); c.lineTo(x + Math.cos(a) * L, 4 + Math.sin(a) * L * 0.28); c.stroke(); } }
        if (hole) blob(c, x, 5, 50 * hole, 13 * hole, '#2b5876', 2.4);
        enfPuck(c, px, 0);
        if (fall < 190) { c.save(); if (fall) { c.beginPath(); c.rect(-900, -900, 3000, 907); c.clip(); } else F.shadow(c, x, 26); enfHero(c, t, F, { x, y: fall, strip: 1, dead: 1, pose: t < 2.2 ? enfSkate(d) : [[0, enfSkate(d)], [2.2, enfOn(0.05, 6, 25, 0.42), 0.25], [2.85, enfOn(-0.06, 4, 23, -0.1), 0.15]], mouth: t > 2.9 ? 0.5 : 0 }); c.restore(); }
        if (hole && t > 3.15) for (let i = 0; i < 12; i++) { const q = tossed(x + (i - 5.5) * 6, 0, (i - 5.5) * 0.8, -7 - i * 5 % 4, (t - 3.15) * 48, 0); if (q[2] < (t - 3.15) * 48 + 0.1 && q[1] < -1) blob(c, q[0], q[1], 3, 3.6, '#a9d2e6', 1); }
      } },
    { s: 4.6, arena: 'dusk', cam: [[0, 480, 1.4, 426], [1.4, 480, 1.4, 426], [2.6, 480, 2.5, 452], [4.6, 480, 2.8, 460]], snd: [[0.62, 'boom'], [2.95, 'clink'], [3.5, 'step']], shake: [[0.62, 10]],
      draw(c, t, F) {
        const y = t < 0.62 ? -470 * (1 - (t / 0.62) ** 2) : 0, hit = t > 0.62, n = (t - 2.95) * 48;
        if (hit) F.shadow(c, 496, 36);
        enfStickDown(c, F, 345, hit ? -14 : y - 60, 1, t);
        const bonk = t > 2.95 ? 0.35 * Math.exp((2.95 - t) * 5) : 0, look = t > 1.1 && t < 2.6 ? Math.sin((t - 1.1) * 4.2) * 0.3 : 0, P = ENF_FLOOR.slice(); P[10] = look + bonk;
        const j = F.hero(c, 'enforcer', { x: 480, y, bare: 1, pose: hit ? P : [30, -24, -30, -26, -0.1, 4, 20, -14, -14, -8, -0.2, 0, 0], mouth: hit ? 0 : 0.8, lid: t > 2.95 && t < 3.2 }), h = j('hd');
        if (t > 0.62 && t < 1.7) for (const d of [-1, 1]) puffs(c, 476 + d * 34, -4, (t - 0.62) / 1.08, 24, '226,204,154');
        /* and the puck */
        const top = h[1] - 17; if (t > 2.6 && n < 0) enfPuck(c, h[0], top + (1 - ((t - 2.6) / 0.35) ** 2) * -300, 0.2); else if (n >= 0) { const q = tossed(h[0], top, -1.5, -4.5, n, 3); enfPuck(c, q[0], q[1], q[1] < -4 ? n * 0.2 : 0); }
      } },
    { s: 5.2, arena: 'dusk', cam: [[0, 520, 2.1, 440], [5.2, 526, 2.35, 450]], snd: [[0.2, 'step'], [0.6, 'step'], [4.2, 'horn']], amb: [['crowd', 0.15]],
      say: [[1.3, 2.7, 'Enforcer', 'Is there a ref?'], [3.2, 5, 'Clerk', 'There is a list.']],
      draw(c, t, F) {
        const q = F.limp(part01(t, 0, 0.95) * 74); F.shadow(c, 640 - q, 22);
        F.clerk(c, { x: 644 - q, f: -1, walk: t < 0.95 ? q : null, arms: 0, pose: [[0, 'tablet'], [0.9, [26, 12, 20, 18, 0.4, 2, 6, 0, -8, 0, 0.3, 0, 0], 0.6], [3, [26, 8, 20, 16, 0.3, 2, 6, 0, -8, 0, 0.4, 0, 0], 0.4]] });
        enfStickDown(c, F, 345, -14, 1, t); F.shadow(c, 496, 36); const P = ENF_FLOOR.slice(); P[10] = -0.3;
        F.hero(c, 'enforcer', { x: 480, bare: 1, pose: [[0, ENF_FLOOR], [0.6, P, 0.5], [3.9, ENF_FLOOR, 0.6]], mouth: F.talk(t, 1.3, 2.2) }); enfPuck(c, 428, -1);
      } },
  ],

  turn: [
    { s: 4.6, arena: 'night', cam: [[0, 440, 1.75, 426], [4.6, 460, 1.55, 422]], amb: [['wind', 0.4]], snd: [[0.5, 'splash'], [1.1, 'wash'], [2.6, 'clink'], [2.9, 'clink']],
      say: [[1.9, 4.3, 'Berserker', 'FROZEN WATER! FOR MY FRIEND!']],
      draw(c, t, F) {
        enfIce(c, t);
        for (const [x, y, a] of [[250, -24, 0], [296, -24, 0], [342, -24, 0], [272, -68, 0], [320, -68, 0], [296, -112, 0], [196, -18, 1.57]]) enfBarrel(c, x, y, a);
        const tip = ease01(part01(t, 0.3, 0.8)), done = t > 1.9, pour = part01(t, 0.6, 0.8) * (1 - part01(t, 1.5, 1.8)), X = 440;
        blob(c, X + 78, 3, 66 * part01(t, 0.7, 1.7) + 1, 9 * part01(t, 0.7, 1.7) + 1, done ? '#e9f5fc' : '#6ba7cf', 0);
        F.shadow(c, X, 30);
        const j = F.hero(c, 'zhangfei', { x: X, bare: 1, pose: [[0, [36, -2, 31, 14, -0.1, 3, 14, 0, -14, 0, 0, 0, 0]], [0.3, [38, -10, 30, 8, 0.06, 2, 14, 0, -14, 0, 0.1, 0, 0], 0.5], [1.75, 'roar', 0.3], [3.5, 'wide', 0.6]], mouth: F.talk(t, 1.9, 3.8) }), h = j('mh');
        if (!done) { const bx = h[0] + 12, by = h[1] + 2; if (pour) { c.beginPath(); c.moveTo(bx + 14, by + 8); c.quadraticCurveTo(bx + 34, by + 14, bx + 34, 0); c.lineTo(bx + 34 - 18 * pour, 0); c.quadraticCurveTo(bx + 20, by + 34, bx + 4, by + 18); c.closePath(); c.fillStyle = '#7db6dc'; c.fill(); c.strokeStyle = '#d8eefa'; c.lineWidth = 2; c.stroke(); } enfBarrel(c, bx, by, 0.3 + tip * 1.7); blob(c, h[0], h[1], 3.4, 3.4, INK, 0); }
        else { const q = tossed(X + 50, -90, -3, -7, (t - 1.75) * 48, 18); enfBarrel(c, q[0] - 80, q[1], Math.min(q[2], 30) * 0.262 * -0.8); for (let i = 0; i < 5; i++) { const u = (t * 0.9 + i * 0.23) % 1; drawGlint(c, X + 36 + i * 22, 2 - i % 2 * 5, 9 * Math.sin(u * Math.PI)); } }
      } },
    { s: 5, arena: 'night', cam: [[0, 500, 1.5, 430], [5, 530, 1.6, 434]], amb: [['crowd', 0.4]], snd: [[0.3, 'whoosh'], [0.8, 'whoosh'], [1.3, 'whoosh'], [1.75, 'thunk'], [2.7, 'clink']],
      draw(c, t, F) {
        enfIce(c, t);
        const GX = 690, look = ENF_SIT.slice(), pat = ENF_SIT.slice(); look[6] = 0.55; pat[2] = 40; pat[3] = -70 + Math.sin(t * 9) * 5; pat[6] = 0.1;
        enfGiant(c, t, F, GX, -1, [[0, ENF_SIT], [2.1, look, 0.4], [3.4, pat, 0.5]], t > 3.5 ? 2 : t > 2.1 ? 1 : 0);
        const go = 1.5, X = 360, spin = t > 0.15 && t < go; F.shadow(c, X, 22);
        const duck = [30, -14, -22, -22, 0.4, 24, 18, 0, -18, 0, 0.4, 0, 0], j = F.hero(c, 'huangzhong', { x: X, bare: 1, pose: [[0, [24, 8, -8, -38, -0.06, 2, 14, 0, -14, 0, 0, 0, 0]], [go - 0.1, [10, 24, 34, -18, 0.26, 4, 20, 0, -18, 0, 0, 0, 0], 0.15], [1.93, duck, 0.2], [3.1, [13, 34, -8, 37, 0, 0, 10, 0, -10, 0, 0, 0, 0], 0.5]] }); enfBlades(c, j, 1);
        const h = j('oh'); drawSling(c, h[0], h[1], spin ? -0.1 : t < go ? -0.6 : Math.PI / 2, spin ? -t * 13 - 0.01 : 0, { empty: true, flat: 0.42, len: 34, blur: 0.8 });
        if (t < go) { if (spin) { const q = -t * 13; enfPuck(c, h[0] + Math.cos(q) * 35, h[1] + Math.sin(q) * 15 - 2); } else enfPuck(c, h[0] + 28, h[1] - 18); }
        else if (t < 1.75) { const u = (t - go) / 0.25, x = mix(X + 40, GX - 48, u); enfPuck(c, x, mix(-100, -62, u)); strokeLine(c, x - 14, mix(-100, -62, u) - 3, x - 60, mix(-100, -62, u) - 12, 'rgba(255,255,255,0.8)', 3); }
        else { const q = tossed(GX - 48, -62, -12, -10, (t - 1.75) * 48, 2); enfPuck(c, Math.max(180, q[0] - Math.max(0, (t - 1.75) * 48 - q[2]) * 3), q[1], q[1] < -3 ? t * 14 : 0); if (t < 2.2) for (let i = 0; i < 5; i++) { const a = 2 + i * 0.55, u = (t - 1.75) / 0.45; strokeLine(c, GX - 48 + Math.cos(a) * (8 + u * 18), -62 + Math.sin(a) * (8 + u * 18), GX - 48 + Math.cos(a) * (16 + u * 24), -62 + Math.sin(a) * (16 + u * 24), `rgba(255,236,170,${1 - u})`, 3); } }
      } },
    { s: 5, arena: 'night', cam: [[0, 330, 1.75, 430], [1.6, 440, 1.75, 430], [2.6, 440, 1.75, 430], [5, 600, 1.95, 436]], amb: [['crowd', 0.4]], snd: [[0.2, 'cloth'], [0.8, 'cloth'], [1.6, 'whoosh'], [2.4, 'cloth'], [3.6, 'cloth']],
      draw(c, t, F) {
        enfIce(c, t);
        const d = Math.min(t, 1.6) * 130, x = 240 + d, px = 240 + t * 130 + 99;
        if (t < 1.66) { F.shadow(c, x, 24); enfGuest(c, t, F, 'liubei', { x, dead: 1, pose: enfSkate(d) }); }
        if (t > 1.5) puffs(c, 448, -52, (t - 1.5) / 1.5, 46, '112,116,134');
        enfPuck(c, px);
        /* his first time on skates. He has decided that backwards is correct */
        if (t > 1.7) { const u = part01(t, 1.7, 5), X = mix(150, 640, u), w = Math.sin(t * 2.4); F.shadow(c, X, 28); const j = F.hero(c, 'zhangfei', { x: X, f: -1, bare: 1, dead: 1, pose: [14, 22 + w, -15, 22 + w, -0.12 + w * 0.03, 1, 7 + w * 3, 0, -8 - w * 3, 0, -0.22, 0, 0], lid: t > 2.8 && t < 4.4 }); enfBlades(c, j, -1); for (const q of [0, 8]) strokeLine(c, X - 24 - q, 3 + q * 0.5, X - 100 - q * 4, 3 + q * 0.5, 'rgba(255,255,255,0.7)', 2); }
      } },
    { s: 5, arena: 'night', cam: [[0, 318, 1.72, 430], [1.8, 330, 1.72, 430], [3.9, 620, 2.6, 440], [5, 630, 2.8, 444]], amb: [['crowd', 0.15]], snd: [[1.9, 'click'], [2.2, 'cloth'], [4, 'clink']],
      draw(c, t, F) {
        enfIce(c, t);
        /* the giant is looking at the stars, and the goal is open */
        const up = ENF_SIT.slice(); up[0] = -0.16; up[6] = -0.3; up[2] = 24; up[3] = -34; up[4] = -10; up[5] = -40; enfGiant(c, t, F, 160, 1, up, 2);
        const back = t > 1.15, X = 372, push = t > 1.7 && t < 2.2 ? Math.sin((t - 1.7) / 0.5 * Math.PI) * 10 : 0; F.shadow(c, X, 28);
        enfGuest(c, t, F, 'zhangfei', { x: X, f: back ? 1 : -1, pose: t < 1.6 ? [[0, enfOn(0.16, 8, 25, 0.1)], [0.4, enfOn(0.1, 7, 25, -0.15), 0.3]] : enfOn(0.16 + push * 0.012, 8, 25 + push, -0.05), mouth: t > 2.3 ? 0.4 : 0 });
        F.shadow(c, 700, 26); enfHero(c, t, F, { x: 700, f: -1, strip: 1, pose: [[0, enfOn(0.1, 6, 25, -0.05)], [3.6, enfOn(0.16, 8, 25, 0.4), 0.5]] });
        const k = part01(t, 1.9, 4), px = t < 1.15 ? 273 : t < 1.9 ? mix(273, 473, ease01(part01(t, 1.15, 1.6))) : mix(473, 600, 1 - (1 - k) ** 2); enfPuck(c, px);
        if (t > 1.9 && t < 3.6) strokeLine(c, px - 12, 0, px - 12 - 40 * (1 - k), 0, 'rgba(255,255,255,0.8)', 2);
      } },
    { s: 5, arena: 'night', cam: [[0, 570, 2.2, 446], [5, 600, 2.8, 466]], amb: [['wind', 0.15]], snd: [[1.6, filmTune([[0, 261.6], [0.4, 329.6], [0.8, 392]], 0.1)], [4, 'horn']],
      say: [[1.5, 3.8, 'Enforcer', 'You passed. To me.']],
      draw(c, t, F) {
        enfIce(c, t);
        blob(c, 534, -15, 20, 4, 'rgba(31,26,23,0.24)', 0); enfBlades(c, F.hero(c, 'huangzhong', { x: 534, y: -18, bare: 1, pose: 'still' }), 1);
        F.shadow(c, 462, 26); enfGuest(c, t, F, 'zhangfei', { x: 462, stick: 0, pose: [[0, 'still'], [3, [16, 20, -16, 20, -0.12, 0, 12, 0, -12, 0, -0.1, 0, 0], 0.5]], mouth: t > 3 ? 0.4 : 0 });
        F.shadow(c, 660, 26); enfHero(c, t, F, { x: 660, f: -1, strip: 1, pose: [[0, enfOn(0.16, 8, 25, 0.46)], [1, enfOn(0.08, 5, 24, -0.05), 0.5]], mouth: F.talk(t, 1.5, 3) * 0.8, lid: t > 0.7 && t < 0.85 || t > 3.3 && t < 3.45 });
        enfPuck(c, 560);
      } },
  ],

  end: [
    { s: 5, cam: [[0, 530, 2.25, 444], [3.3, 535, 2.4, 452], [3.8, 566, 3.1, 488], [5, 568, 3.2, 494]], amb: [['fire', 0.3]], snd: [[0.2, 'pen'], [0.8, 'pen'], [3.5, 'click']],
      say: [[1.5, 3.4, 'Enforcer', 'So when\'s the final horn?']],
      draw(c, t, F) {
        F.desk(c, t); const snap = t > 3.5, w = t < 3.4 ? Math.sin(t * 24) * 1.2 : 0;
        const j = F.clerk(c, { x: 598, f: -1, empty: 1, pose: [[0, [24, -2, 20, 16, 0.12, 4, 8, 0, -4, 0, 0.2, 0, 0]], [3, [24, -6, 20, 4, 0, 2, 8, 0, -4, 0, -0.1, 0, 0], 0.4]], hold: q => { if (!snap) enfPen(q); else { strokeLine(q, 1, 3, 5, -6, INK, 3); strokeLine(q, 1, 3, 5, -6, '#f3ead2', 1.6); } } });
        if (snap) { const n = (t - 3.5) * 48, h = j('mh'), q = tossed(h[0] - 6, h[1] - 8, -0.8, -5, n, 60); at(c, q[0], q[1], Math.min(q[2], n) * 0.35, () => { strokeLine(c, -6, 0, 6, 0, INK, 3); strokeLine(c, -6, 0, 6, 0, '#f3ead2', 1.6); }); for (const a of [-2.6, -1.9, -1.2]) if (n < 12) strokeLine(c, h[0] + Math.cos(a) * 14, h[1] - 8 + Math.sin(a) * 14, h[0] + Math.cos(a) * 22, h[1] - 8 + Math.sin(a) * 22, '#ffe9a8', 2.4); }
        const i = F.hero(c, 'enforcer', { x: 456, bare: 1, pose: [[0, [42, 24 + w, -10, 32, 0.4, 3, 12, 0, -16, 0, 0.34, 0, 0]], [1.1, [20, 24, -10, 34, 0.06, 1, 12, 0, -12, 0, 0, 0, 0], 0.5]], mouth: F.talk(t, 1.5, 3) });
        if (t < 1.1) { const h = i('mh'); at(c, h[0], h[1], 0, () => enfPen(c)); }
        F.deskFront(c, t);
      } },
    { s: 4, cam: [[0, 0, 2.3, 400], [4, 0, 2.5, 406]], amb: [['wind', 0.3]], snd: [[0.9, 'cloth'], [1.7, 'cloth'], [2.9, 'cloth']],
      draw(c, t, F) {
        const X = F.railX('enforcer'), on = t > 2.9; c.translate(-X + 20, 0);
        F.rail(c, t, 'enforcer'); if (on) F.tied(c, X, t);
        /* press it on, pull away. It comes along. Again. The third time it stretches, and lets go */
        const press = [40, 20, 6, 34, 0.18, 1, 9, 0, -9, 0, 0.3, 0, 0], off = [20, 2, 6, 34, -0.06, 1, 9, 0, -12, 0, 0.1, 0, 0], far = [2, -8, 14, 4, -0.34, 4, 16, 0, -20, 0, 0.1, 0, 0];
        at(c, X - 88, -60, 1.35, () => drawWeapon(c, 'stick', -24, 0, 0, 1, F.now, INK));
        const j = F.hero(c, 'enforcer', { x: X - 46, bare: 1, pose: [[0, off], [0.15, press, 0.4], [0.8, off, 0.25], [1.1, press, 0.3], [1.6, off, 0.22], [1.95, press, 0.3], [2.35, far, 0.5], [2.95, [12, 33, -10, 33, -0.16, 1, 12, 0, -12, 0, 0.1, 0, 0], 0.35]] }), h = j('mh');
        if (!on) { if (t > 2.3) F.strip(c, X, -67, Math.atan2(h[1] + 67, h[0] - X), Math.hypot(h[0] - X, h[1] + 67) + 2, 0, 7); else F.strip(c, h[0], h[1], Math.PI / 2 - 0.2 + Math.sin(t * 19) * 0.4 * (t > 0.8 && t < 1.1 || t > 1.6 && t < 1.95), 28, t * 2, 8); blob(c, h[0], h[1], 4.6, 4.6, ENF_RED, 1.4); }
        if (on && t < 3.3) for (const a of [-0.6, 0, 0.6]) strokeLine(c, X + Math.cos(a) * 12, -67 + Math.sin(a) * 12, X + Math.cos(a) * 22, -67 + Math.sin(a) * 22, '#fff6dc', 2.6);
      } },
    { s: 4.8, arena: 'rink', cam: [[0, 440, 1.4, 430], [4.8, 470, 1.48, 432]], amb: [['crowd', 1]], snd: [[0.2, 'cloth'], [0.9, 'cloth'], [1.6, 'cloth'], [2.3, 'cloth'], [3.2, 'cheer']],
      say: [[1.3, 3.2, 'Coach', 'HIT HIM!']],
      draw(c, t, F) {
        enfRinkBack(c, t, F);
        const d = 120 * part01(t, 0, 3.6), x = 360 + d; F.shadow(c, 620, 26);
        /* the other team's man waves to somebody in the crowd */
        enfMate(c, t, F, { x: 620, col: ENF_BLUE, hair: '#3a2417', stick: 0, pose: [12, 34, 14 + Math.sin(t * 7) * 6, -40, -0.04, 0, 9, 0, -9, 0, -0.25, 0, 0] });
        F.shadow(c, x, 26); enfHero(c, t, F, { x, dead: 1, pose: t < 3.4 ? enfSkate(d) : [[0, enfSkate(d)], [3.4, enfOn(0.5, 18, 36, -0.35, 24, -26), 0.5]] }); enfPuck(c, x + 104 + Math.sin(t * 5) * 3);
      } },
    { s: 4.6, arena: 'rink', cam: [[0, 560, 1.8, 436], [0.6, 570, 1.8, 436], [2, 740, 1.9, 438], [4.6, 790, 1.8, 436]], amb: [['crowd', 1]], snd: [[0.5, 'click'], [1.4, 'click'], [2.3, 'whoosh'], [2.62, 'cloth'], [2.8, 'cheer']], shake: [[2.6, 4]],
      draw(c, t, F) {
        const goal = t > 2.6, b = goal ? 18 * Math.exp((2.6 - t) * 1.6) * Math.abs(Math.cos((t - 2.6) * 7)) : 0;
        enfNet(c, 890, -1, b);
        F.shadow(c, 858, 24); enfMate(c, t, F, { x: 858, y: -10, f: -1, col: ENF_BLUE, hair: '#8a4a26', stick: 0, pose: [[0, 'wide'], [2.45, [30, 24, -26, 22, 0.3, 22, 30, 0, -30, 0, 0.5, 0, 0], 0.3]] });
        blob(c, 620, -11, 26, 5, 'rgba(31,26,23,0.24)', 0); enfMate(c, t, F, { x: 620, y: -14, col: ENF_BLUE, hair: '#3a2417', stick: 0, pose: [[0, [12, 34, 14, -40, -0.04, 0, 9, 0, -9, 0, -0.25, 0, 0]], [0.9, 'gasp', 0.3]] });
        const push = t > 0.3 && t < 0.8 ? Math.sin((t - 0.3) * TAU) * 9 : 0; F.shadow(c, 480, 26);
        enfHero(c, t, F, { x: 480, dead: 1, pose: t < 0.85 ? enfOn(0.3, 12, 30 + push, -0.1, 22, -20) : [[0, enfOn(0.3, 12, 30, -0.1, 22, -20)], [1, enfOn(0.12, 7, 25, -0.1), 0.5]] });
        const wind = t > 1.9 && t < 2.3 ? Math.sin((t - 1.9) / 0.4 * Math.PI) : 0, hit = t > 2.2 && t < 2.55 ? Math.sin((t - 2.2) / 0.35 * Math.PI) * 12 : 0, X = 740;
        F.shadow(c, X, 20); enfMate(c, t, F, { x: X, y: 4, f: t < 1.8 ? -1 : 1, ...ENF_KID, pose: goal && t > 2.9 ? [[0, enfOn()], [2.9, [18, -38, -18, -38, -0.1, 0, 8, 0, -8, 0, -0.2, -1.2, 0], 0.25]] : enfOn(0.2, 9, 26 - wind * 10 + hit, 0.1, 18, -15, wind * 14), mouth: t > 2.9 ? 0.8 : 0 });
        const px = t < 0.5 ? 586 : t < 1.4 ? mix(586, 665, part01(t, 0.5, 1.4)) : t < 2.35 ? mix(665, 815, ease01(part01(t, 1.7, 2))) : mix(815, 918, part01(t, 2.35, 2.6)); enfPuck(c, px, t > 2.35 ? mix(2, -16, part01(t, 2.35, 2.6)) + 14 * part01(t, 2.7, 2.9) : 2);
        if (t > 0.5 && t < 1.4) strokeLine(c, px - 12, 2, px - 50, 2, 'rgba(48,58,86,0.4)', 2);
      } },
    { s: 4.2, arena: 'rink', cam: [[0, 480, 1.9, 420], [4.2, 480, 1.9, 420]], amb: [['crowd', 1.2]], snd: [[0.1, 'cheer'], [0.55, 'boot'], [0.75, 'boot'], [0.95, 'boot'], [1.15, 'boot'], [2.2, 'cheer'], [3.5, 'horn']], shake: [[0.55, 4], [0.75, 4], [0.95, 5], [1.15, 6]],
      draw(c, t, F) {
        F.shadow(c, 480, 80);
        const flat = ease01(part01(t, 0.45, 0.65));
        at(c, mix(480, 536, flat), -8 * flat, -flat * Math.PI / 2, () => F.hero(c, 'enforcer', { x: 0, bare: 1, pose: [[0, 'stand'], [0.1, 'gasp', 0.25]], mouth: 0.4 }));
        /* [from side, lands at x, y, turned, when, what they look like] */
        [[-1, 428, -16, 1.5, 0.3, { hair: '#8a4a26' }], [1, 538, -20, -1.48, 0.5, { hair: '#3a2417' }], [-1, 432, -38, 1.62, 0.7, { hair: '#c0622a', beard: 1 }], [1, 524, -50, -1.52, 0.9, { ...ENF_KID }]].forEach(([s, x, y, r, t0, o], i) => {
          if (t < t0 - 0.25) return; const u = part01(t, t0 - 0.25, t0 + 0.25), hv = u === 1 ? Math.sin(t * 8 + i * 2) * 1.2 : 0;
          at(c, mix(x + s * 260, x, u), mix(0, y, u) - Math.sin(u * Math.PI) * 60 + hv, r * ease01(u), () => enfMate(c, t, F, { x: 0, ...o, stick: 0, dead: 1, pose: [26, -32, 14 + Math.sin(t * 9 + i) * 4, -38, 0, 0, 10 + Math.sin(t * 11 + i) * 4, 0, -8, 0, 0, 0, 0], mouth: 0.6 }));
        });
        const up = ease01(part01(t, 2, 2.4)); if (up) { const y = mix(-50, -104, up); strokeLine(c, 480, -56, 480, y + 10, INK, 12); strokeLine(c, 480, -56, 480, y + 10, ENF_RED, 8); enfThumb(c, 480, y, Math.sin(t * 5) * 0.06); }
      } },
    { s: 4.8, arena: 'dusk', cam: [[0, 480, 1.9, 420], [1.6, 480, 1.9, 420], [4.8, 512, 2.4, 436]], snd: [[2.9, 'splat'], [3.3, 'laugh']], amb: [['crowd', 0.6]],
      say: [[1.2, 2.9, 'Enforcer', 'Oh, come on.']],
      draw(c, t, F) {
        F.shadow(c, 540, 62); const lo = ease01(part01(t, 1.9, 2.6)); let h;
        at(c, 590, -7, -Math.PI / 2, () => { h = F.hero(c, 'enforcer', { x: 0, bare: 1, dead: 1, pose: [mix(43, 12, lo), mix(6, 36, lo), 4, 40, 0, 0, 3, 0, -2, 0, t > 1 ? 0.3 : 0, 0, 0], mouth: F.talk(t, 1.2, 2.2) })('mh'); });
        if (t < 1.95) enfThumb(c, 590 + h[1], -7 - h[0] - 2);
        const y = -330 + 330 * part01(t, 2.45, 2.9) ** 2, hit = t > 2.9, n = (t - 2.9) * 48, mx = 438;
        if (t > 2.45 && !hit) { blob(c, mx, y - 12, 15, 13, '#6f9a3c', 2); strokeLine(c, mx, y - 24, mx, y, '#4a6f26', 2); }
        if (hit) { blob(c, mx, 2, 26, 5, '#e0474a', 0); for (const d of [-1, 1]) at(c, mx + d * 13, 0, d * 0.5, () => { c.beginPath(); c.arc(0, 0, 13, Math.PI, TAU); c.closePath(); c.fillStyle = '#e0474a'; c.fill(); c.strokeStyle = '#6f9a3c'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 13, Math.PI, TAU); c.stroke(); for (const q of [-6, 0, 6]) blob(c, q, -5, 1.1, 1.8, INK, 0); }); for (let i = 0; i < 8; i++) { const q = tossed(mx, -8, (i - 3.5) * 1.5, -4 - i % 3, n, 3); if (q[2] < 30) blob(c, q[0], q[1], 2.6, 2.2, '#e0474a', 0); } }
      } },
  ],
};
/* home: the bench along the boards, and the smallest player free in front of the net */
function enfRinkBack(c, t, F) {
  const lean = ease01(part01(t, 2.6, 3.6));
  c.save(); c.translate(-176, -30); c.scale(0.84, 0.84); enfBench(c, 330, 560);
  for (const [x, hair] of [[372, '#8a4a26'], [424, '#3a2417'], [476, '#c0622a']]) enfMate(c, t, F, { x, hair, stick: 0, pose: FILM_POSE.sit.map((v, i) => i === 4 ? v + lean * 0.4 : i === 10 ? v - lean * 0.3 : v), mouth: lean * 0.5 });
  enfCoach(c, { x: 546, pose: [26, -10 + Math.sin(t * 9) * 3, -22, -8, 0.06 + lean * 0.2, 0, 10, 0, -10, 0, -0.05, 0, 0], mouth: F.talk(t, 1.3, 2.6) });
  c.restore();
  enfNet(c, 890, -1); F.shadow(c, 762, 20); enfMate(c, t, F, { x: 762, y: 4, f: -1, ...ENF_KID, pose: enfOn(0.16, 8, 25, 0, 18, -15, Math.max(0, Math.sin(t * 7)) * 9) });
}
function enfPen(q) { strokeLine(q, 1, 2, 11, -16, INK, 3); strokeLine(q, 1, 2, 11, -16, '#f3ead2', 1.6); }
