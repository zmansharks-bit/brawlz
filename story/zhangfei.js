/* The Berserker: The Long Winter. Two ships raced south and one arrived. One of his two axes was his brother's */
const ULF = { cloth: '#9a4a2c', hair: '#c0622a', beard: 1, hat: 'cap', capCol: '#6b4a2a' };
const ULF_SAIL = ['#f0e4c6', '#b3563c'], HIS_SAIL = ['#e9dfc8', '#2f5d7c'];
/* he rows: the hands go round, and the oar with them */
function bzRow(c, t, F, mouth) {
  const u = t * 4.4, k = 0.5 + 0.5 * Math.sin(u), P = FILM_POSE.row1.map((v, i) => mix(v, FILM_POSE.row2[i], k)), lift = Math.cos(u) * 7;
  P[1] += lift; P[3] += lift;
  const j = F.hero(c, 'zhangfei', { x: 34, y: 4, pose: P, bare: 1, mouth, dead: 1 });
  return [j('mh'), k, lift];
}
function bzOar(c, [h, k, lift]) { const x = h[0] + 30 - k * 70 + 24, y = 22 - lift * 1.6; strokeLine(c, h[0] - 6, h[1] - 3, x, y, INK, 6); strokeLine(c, h[0] - 6, h[1] - 3, x, y, '#b07a44', 3.4); at(c, x, y, Math.atan2(y - h[1], x - h[0]), () => shape(c, [[-6, -3], [8, -6], [22, -5], [22, 5], [8, 6], [-6, 3]], '#b07a44', 1.8)); }

FILMS.zhangfei = {
  open: [
    { s: 5, cam: [[0, 470, 1.12, 400], [5, 500, 1.2, 400]], amb: [['sea', 1]], snd: [[0.3, 'splash'], [1.5, 'laugh'], [1.8, 'splash'], [3.2, 'splash'], [3.5, 'laugh']],
      say: [[1.1, 3.6, 'Ulf', 'Race you south!']],
      draw(c, t, F) {
        F.sky(c, '#7fb4d8', '#e6f1ee', -360, -60);
        blob(c, 720, -250, 24, 24, '#fff6cf', 0); F.light(c, 720, -250, 150, 0.5, '255,246,207');
        for (const [x, y, r] of [[180, -262, 34], [470, -300, 26], [880, -236, 30]]) for (let i = -2; i < 3; i++) blob(c, x + i * r * 0.9 + t * 4, y + Math.abs(i) * r * 0.22, r, r * (0.72 - Math.abs(i) * 0.14), 'rgba(255,255,255,0.85)', 0);
        /* the fjord they come from */
        shape(c, [[-900, 0], [-900, -190], [-120, -150], [-40, -196], [60, -120], [130, -138], [230, -40], [260, 0]], '#8aa7ae', 0); shape(c, [[-900, 0], [-900, -110], [-80, -96], [20, -60], [90, -70], [170, 0]], '#6f9099', 0);
        F.swell(c, -62, 5, 70, t * 0.9, '#4f9cba', '#d8eef2');
        const far = t * 13, b = Math.sin(t * 1.7);
        F.ship(c, { x: 560 + far, y: -42 + b * 5, rot: b * 0.05, k: 0.86, sail: ULF_SAIL, patch: 1, crew: q => F.man(q, { ...ULF, x: -8, y: 2, f: -1, pose: [[0, 'stand'], [0.8, 'wave', 0.3]], mouth: F.talk(t, 1.1, 3.4) || (t > 3.4 ? 0.8 : 0), hold: u => F.axe(u, 0, 0, -1.2 + Math.sin(t * 8) * 0.25) }) });
        F.swell(c, -26, 7, 90, -t * 1.1 + 1, '#3f8cae', '#cfe8ee');
        const d = Math.sin(t * 1.5 + 1); let oar;
        F.ship(c, { x: 350 + t * 17, y: 12 + d * 6, rot: -d * 0.055, k: 1.12, sail: HIS_SAIL, crew: q => { oar = bzRow(q, t, F, t > 1.5 ? 0.5 + 0.4 * Math.sin(t * 11) : 0.2); }, over: q => bzOar(q, oar) });
        F.swell(c, 36, 8, 110, t * 1.3 + 2, '#2f7597', '#bfe0ea');
      } },
    { s: 5.4, cam: [[0, 480, 1.1, 396]], amb: [['storm', 1], ['wind', 0.8]], snd: [[0.45, 'boom'], [1.9, 'wash'], [2.2, 'boom']], shake: [[0.45, 5], [2.2, 8]], fade: [0.25, 0.6],
      draw(c, t, F) {
        const fl = F.calm ? 0 : Math.max(0.9 * Math.exp((0.4 - t) * 5) * (t > 0.4), 0.7 * Math.exp((1.1 - t) * 6) * (t > 1.1));
        F.sky(c, '#141c28', '#3d4c58', -400, -40);
        for (let i = 0; i < 9; i++) blob(c, i * 150 - 120 + t * 10, -300 + i % 3 * 22, 130, 44, i % 2 ? '#1a2330' : '#222d3a', 0);
        if (fl > 0.12) { c.globalAlpha = clamp(fl * 1.4, 0, 1); c.strokeStyle = '#f4f8ff'; c.lineWidth = 4; c.beginPath(); for (const q of t < 1.1 ? [[700, -330], [676, -250], [706, -232], [668, -130], [690, -118], [664, -50]] : [[200, -330], [226, -240], [196, -220], [232, -90]]) c.lineTo(q[0], q[1]); c.stroke(); c.globalAlpha = 1; }
        const calm = 1 - 0.55 * part01(t, 3, 5), b = Math.sin(t * 2.2) * calm, d = Math.sin(t * 2 + 1.4) * calm;
        F.swell(c, -70, 13 * calm, 90, t * 1.6, '#2b4a5c', '#6f92a0');
        if (t < 2.5) F.ship(c, { x: 660, y: -44 + b * 15, rot: b * 0.2, k: 0.86, sail: ULF_SAIL, patch: 1, belly: 40, crew: q => F.man(q, { ...ULF, x: -6, y: 2, f: -1, pose: 'wide', mouth: 0.7 }) });
        F.swell(c, -22, 15 * calm, 120, -t * 1.7 + 1, '#233f50', '#5f8494');
        F.ship(c, { x: 330, y: 14 + d * 13, rot: -d * 0.15, k: 1.12, sail: HIS_SAIL, belly: 40 * calm, crew: q => F.hero(q, 'zhangfei', { x: 92, y: 4, f: 1, bare: 1, pose: [[0, 'wide'], [3.3, 'reach', 0.5], [4.6, 'hang', 0.8]], mouth: t > 3.3 && t < 4.2 ? 0.9 : 0 }) });
        F.swell(c, 44, 16 * calm, 140, t * 1.8 + 2, '#1a303f', '#4d7080');
        /* the big one goes by and hides everything */
        const u = mix(1500, -1700, part01(t, 1.5, 3.5));
        if (t > 1.5 && t < 3.5) { c.save(); c.translate(u, 0); c.beginPath(); c.moveTo(-760, 700); c.bezierCurveTo(-560, 90, -520, -560, 60, -520); c.bezierCurveTo(560, -540, 640, 60, 1000, 700); c.closePath(); c.fillStyle = '#1c3646'; c.fill(); c.strokeStyle = '#a9c6cf'; c.lineWidth = 12; c.stroke(); for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(140,178,190,0.35)'; c.lineWidth = 5; c.beginPath(); c.moveTo(-600 + i * 60, 500); c.bezierCurveTo(-420 + i * 70, 60, -380 + i * 80, -330 + i * 30, 60 + i * 30, -420 + i * 50); c.stroke(); } c.restore(); }
        c.strokeStyle = 'rgba(190,212,222,0.4)'; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i < 110; i++) { const x = (i * 97 - t * 620 % 1400 + 2800) % 1400 - 200, y = (i * 53 + t * 900) % 620 - 420; c.moveTo(x, y); c.lineTo(x - 9, y + 20); } c.globalAlpha = calm; c.stroke(); c.globalAlpha = 1;
        if (fl) { c.fillStyle = `rgba(226,236,255,${fl * 0.45})`; c.fillRect(-2000, -1500, 5000, 3000); }
      } },
    { s: 5.6, cam: [[0, 500, 1.8, 372], [2.4, 480, 2, 376], [5.6, 462, 2.7, 440]], amb: [['sea', 0.5], ['wind', 0.35]], snd: [[1.5, 'splash'], [2.2, 'cloth'], [3.1, filmTune([[0, 220], [0.6, 261.6], [1.2, 196]], 0.1)]], fade: [0.6, 0.5],
      draw(c, t, F) {
        F.sky(c, '#a9b6ba', '#d5dcda', -300, -30);
        F.swell(c, -40, 2.4, 80, t * 0.5, '#b3c2c6'); F.swell(c, -12, 2.6, 90, -t * 0.5, '#9db0b6');
        const px = mix(640, 548, ease01(part01(t, 0, 1.7))), up = ease01(part01(t, 1.9, 2.7)), rock = Math.sin(t * 1.2) * 1.2;
        c.save(); c.translate(0, rock);
        const j = F.hero(c, 'zhangfei', { x: 452, y: 8, bare: t < 0, one: t < 1.9, pose: [[0, [24, 26, 8, 30, 0.2, 2, 12, 0, -10, 0, 0.2, 0.6, 1.9]], [0.9, [41, 22, 10, 34, 0.75, 8, 16, 0, -12, 0, 0.1, 0.5, 1.6], 0.7], [1.8, [8, 37, 32, 0, 0.1, 1, 10, 0, -10, 0, 0.36, 1.2, -1.25], 0.9], [3.9, [8, 38, 25, 6, 0.18, 2, 10, 0, -10, 0, 0.55, 1.2, -1.25], 1.1]], lid: t > 4.5 });
        if (t >= 1.9) { const h = j('oh'); F.knot(c, h[0], h[1], -1.25 + 0.25 * (1 - up), t); }
        /* the side of his own ship */
        shape(c, [[-400, -22], [492, -22], [508, -34], [516, -32], [510, 2], [484, 44], [-400, 44]], '#a86a35', 2.6); for (let i = 0; i < 3; i++) strokeLine(c, -400, -10 + i * 12, 506 - i * 8, -10 + i * 12, '#7a4722', 1.6); strokeLine(c, -400, -20, 493, -20, '#c98a4a', 3);
        for (const x of [300, 345, 390, 435]) blob(c, x, -2, 13, 13, x % 2 ? '#b3261e' : '#f3e7c8', 2), blob(c, x, -2, 3.6, 3.6, '#aeb6bf', 1.3);
        c.restore();
        F.swell(c, 14, 2.6, 70, t * 0.6 + 1, '#8ba2aa', '#c9d6d8');
        /* a plank with his brother's axe in it */
        at(c, px, 10 + Math.sin(t * 1.5) * 2, Math.sin(t * 1.1) * 0.05, () => { shape(c, [[-34, -5], [30, -6], [36, -1], [32, 5], [-36, 5]], '#9a6231', 2); strokeLine(c, -26, 0, 24, -1, '#6f4526', 1.2); if (t < 1.9) F.axe(c, -6, -29, 1.35, 1, t); });
        F.swell(c, 22, 2.6, 60, -t * 0.7 + 2, 'rgba(120,146,156,0.86)');
      } },
    { s: 4.6, cam: [[0, 420, 1.35, 400], [4.6, 560, 1.5, 404]], amb: [['crowd', 0.7]], snd: [[0.2, 'boot'], [0.85, 'boot'], [1.5, 'boot'], [2.1, 'horn'], [2.15, 'boot'], [2.8, 'boot'], [3.45, 'boot'], [4.1, 'boot']], fade: [0.5, 0],
      draw(c, t, F) {
        F.tunnel(c, 700);
        const d = t * 62, q = F.limp(t * 74);
        F.clerk(c, { x: 690 - q, f: -1, walk: q, arms: 0, gait: 1.1 });
        const j = F.hero(c, 'zhangfei', { x: 330 + d, walk: d, arms: 3, pose: [[0, [14, 33, -13, 32, 0.12, 1, 0, 0, 0, 0, 0.12, 0.7, 2.2]], [2.2, [14, 33, -13, 32, 0.04, 0, 0, 0, 0, 0, -0.12, 0.7, 2.2]]] }), h = j('oh');
        F.knot(c, h[0], h[1], 2.2, t);
        F.tunnelShade(c, 700);
      } },
    { s: 3.1, arena: 'dusk', cam: [[0, 480, 2.1, 436], [0.7, 480, 2, 436], [1.1, 490, 1.75, 428], [3.1, 490, 1.6, 426]], amb: [['crowd', 1]], snd: [[0.2, 'cheer'], [0.85, 'roar']], shake: [[0.9, 12], [1.4, 9], [1.9, 7]],
      say: [[0.9, 2.9, 'Berserker', 'WHO IS FIRST?']],
      draw(c, t, F) {
        const go = t > 0.85; F.shadow(c, 480, 34);
        const j = F.hero(c, 'zhangfei', { x: 480, pose: [[0, 'stand'], [0.1, 'gasp', 0.5], [0.8, 'roar', 0.14]], mouth: go ? 0.9 + 0.1 * Math.sin(t * 40) : 0 }), h = j('oh'), m = j('hd');
        F.knot(c, h[0], h[1], t < 0.8 ? 2.4 : -2.1, t);
        if (go) for (let i = 0; i < 4; i++) { const u = ((t - 0.85) * 1.5 + i / 4) % 1; c.strokeStyle = `rgba(31,26,23,${0.75 * (1 - u)})`; c.lineWidth = 4; c.beginPath(); c.arc(m[0] + 8, m[1] - 2, 26 + u * 190, -1.05, 0.35); c.stroke(); }
      } },
    { s: 2.3, cam: [[0, 480, 1.9, 420], [2.3, 480, 2, 420]], amb: [['crowd', 0.3]], snd: [[0.75, 'splat']], shake: [[0, 5]],
      draw(c, t, F) {
        c.fillStyle = '#d9c398'; c.fillRect(-900, -900, 3000, 1800); for (let r = 0; r < 5; r++) { c.fillStyle = r % 2 ? '#cdb487' : '#dcc7a0'; c.fillRect(-900, -260 + r * 56, 3000, 56); strokeLine(c, -900, -260 + r * 56, 2100, -260 + r * 56, 'rgba(90,64,40,0.5)', 2); }
        const back = 0.2 * (1 - part01(t, 0.3, 1)), col = [['#5d7d9c', '#3a2a1c'], ['#e9d9ae', '#8a4a26'], ['#b3563c', '#2a1c14'], ['#6f9a3c', '#5c3a22'], ['#8a6a9c', '#b98a3c']];
        for (let i = 0; i < 9; i++) at(c, 300 + i * 46, -100, -back, () => drawFan(c, 0, 0, col[i * 3 % 5][0], col[i * 3 % 5][1], -2.6, 2.6, t < 0.5));
        col.forEach(([a, b], i) => { const me = i === 2, l = me ? -2 + (t < 0.35 ? 0 : 0.2) : t < 1 ? -0.5 : -2.4; at(c, 340 + i * 70, -30, -back * 1.3, () => { c.scale(1.35, 1.35); drawFan(c, 0, 0, a, b, l, -l, me ? t > 0.3 : t < 1); }); });
        const y = Math.min(-11, -54 + 260 * Math.max(0, t - 0.35) ** 2), hit = t > 0.76;
        shape(c, [[-900, -2], [2100, -2], [2100, 300], [-900, 300]], '#efe2c4', 2.4); for (let i = -8; i < 22; i++) strokeLine(c, i * 90 + 20, 10, i * 90 + 20, 300, 'rgba(90,64,40,0.35)', 2);
        if (!hit) { blob(c, 480, y, 17, 14, '#6f9a3c', 2); for (const d of [-9, 0, 9]) { c.strokeStyle = '#4a6f26'; c.lineWidth = 2; c.beginPath(); c.ellipse(480, y, Math.abs(d) + 0.5, 13, 0, d < 0 ? Math.PI / 2 : -Math.PI / 2, d < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); } }
        else { blob(c, 480, -3, 30, 4, '#e0474a', 0); for (const d of [-1, 1]) at(c, 480 + d * 15, -5, d * 0.5, () => { c.beginPath(); c.arc(0, 0, 14, Math.PI, TAU); c.closePath(); c.fillStyle = '#e0474a'; c.fill(); c.strokeStyle = '#6f9a3c'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 14, Math.PI, TAU); c.stroke(); for (const q of [-6, 0, 6]) blob(c, q, -5, 1.1, 1.8, INK, 0); }); const n = (t - 0.76) * 48; for (let i = 0; i < 8; i++) { const q = tossed(480, -8, (i - 3.5) * 1.5, -4 - i % 3, n, 3); if (q[2] < 30) blob(c, q[0], q[1], 2.6, 2.2, '#e0474a', 0); } }
      } },
  ],

  turn: [
    { s: 4.6, arena: 'market', cam: [[0, 360, 2, 420], [4.6, 520, 2, 420]], amb: [['fire', 0.6]], snd: [[0.9, 'clink'], [2.2, 'step'], [2.7, 'step'], [3.5, 'clink']],
      draw(c, t, F) {
        const x = mix(384, 520, ease01(part01(t, 1.7, 3.1))), walk = t > 1.7 && t < 3.1;
        bzTable(c, t, F, t > 0.9, t > 3.5, 0, o => F.hero(c, 'calavera', { x, f: 1, bare: 1, walk: walk ? x : null, arms: 0, pose: [[0, 'tablet'], [0.4, 'serve', 0.4], [1.1, 'tablet', 0.4], [3, 'serve', 0.4], [3.7, 'still', 0.5]] }), j => { if (t < 0.9 || (t > 1.6 && t < 3.5)) { const h = j('mh'); F.bowl(c, h[0] + 6, Math.min(-46, h[1] + 4), 1, t); } });
      } },
    { s: 4.6, arena: 'market', cam: [[0, 400, 1.55, 412], [4.6, 290, 2.3, 440]], amb: [['fire', 0.5]], snd: [[0.2, 'laugh'], [1.3, 'laugh']],
      say: [[1.9, 4.3, 'Calavera', 'Who rowed the other ship?']],
      draw(c, t, F) {
        bzTable(c, t, F, 1, 1, 0, () => F.hero(c, 'calavera', { x: 640, f: -1, bare: 1, pose: 'still' }));
        const ha = t < 2.6, u = 0.5 + 0.5 * Math.sin(t * 12), L = FILM_POSE.laugh.map((v, i) => mix(v, FILM_POSE.laugh2[i], u * 0.5)), k = ease01(part01(t, 2.3, 3.2)), x = mix(190, 262, ease01(part01(t, 0, 1.3)));
        F.shadow(c, x); const j = F.hero(c, 'zhangfei', { x, walk: t < 1.3 ? x : null, pose: L.map((v, i) => mix(v, FILM_POSE.still[i], k)), mouth: ha ? 0.35 + 0.5 * u : 0 }), h = j('oh');
        F.knot(c, h[0], h[1], mix(L[12], FILM_POSE.still[12], k), t);
      } },
    { s: 3.2, arena: 'market', cam: [[0, 300, 1.9, 428], [0.75, 320, 1.9, 428], [1.1, 470, 1.7, 420], [3.2, 480, 1.74, 420]], snd: [[0.75, 'whoosh'], [1.12, 'thunk']], shake: [[1.12, 9]],
      say: [[0.5, 2.6, 'Berserker', 'He is LATE!']],
      draw(c, t, F) {
        const hit = t > 1.12, n = (t - 1.12) * 48, fly = part01(t, 0.78, 1.12);
        bzTable(c, t, F, 1, 1, hit ? Math.exp(-n * 0.12) * Math.abs(Math.sin(n * 0.35)) * 16 : 0, () => F.hero(c, 'calavera', { x: 640, f: -1, bare: 1, pose: 'still' }));
        F.shadow(c, 262); const j = F.hero(c, 'zhangfei', { x: 262, one: t > 0.78, pose: [[0, 'still'], [0.1, 'wind', 0.4], [0.68, 'fling', 0.14], [1.9, [12, 35, 10, 30, 0.14, 2, 18, 0, -16, 0, 0.06, 1, 1.4], 0.7]], mouth: F.talk(t, 0.5, 1.7) });
        if (t <= 0.78) { const h = j('oh'); F.knot(c, h[0], h[1], t < 0.68 ? mix(2, -2.4, ease01(part01(t, 0.1, 0.5))) : -0.5, t); }
        else if (!hit) F.axe(c, mix(310, BZ_AXE[0], fly), mix(-92, BZ_AXE[1], fly) - Math.sin(fly * Math.PI) * 26, fly * TAU * 1.5 + BZ_AXE[2] - TAU * 1.5, 1, t * 3);
        else F.axe(c, BZ_AXE[0], BZ_AXE[1], BZ_AXE[2] + Math.sin(n * 0.9) * 0.16 * Math.exp(-n * 0.09), 1, t);
      } },
    { s: 6.6, arena: 'market', cam: [[0, 330, 1.75, 424], [3.6, 500, 2, 432], [5, 530, 2.8, 470], [6.6, 530, 2.95, 476]], amb: [['fire', 0.5]], snd: [[0.4, 'step'], [1, 'step'], [1.6, 'step'], [2.2, 'step'], [2.8, 'step'], [3.4, 'step'], [4.7, 'cloth'], [5.1, filmTune([[0, 220], [0.6, 261.6]], 0.09)]],
      draw(c, t, F) {
        const d = 222 * part01(t, 0.2, 3.7), got = t > 4.6, x = 262 + d;
        bzTable(c, t, F, 1, 1, 0, () => F.hero(c, 'calavera', { x: 640, f: -1, bare: 1, pose: 'still' }));
        F.shadow(c, x);
        if (!got) F.axe(c, ...BZ_AXE, 1, t * 0.6);
        const R = [10, 36, BZ_AXE[0] - 490, 36, 0.26, 1, 10, 0, -9, 0, 0.3, 1.1, BZ_AXE[2]];
        const j = F.hero(c, 'zhangfei', { x, one: !got, walk: d > 0 && d < 222 ? d : null, arms: 2, pose: [[0, 'hang'], [3.6, R, 0.6], [4.6, [9, 38, 24, 8, 0.12, 1, 9, 0, -9, 0, 0.42, 1.1, -1.2], 0.8]], lid: t > 5.6 });
        if (got) { const h = j('oh'); F.knot(c, h[0], h[1], mix(BZ_AXE[2] - TAU * (BZ_AXE[2] > 2), -1.2, ease01(part01(t, 4.6, 5.4))), t); }
      } },
    { s: 4.4, arena: 'market', cam: [[0, 575, 2.5, 452], [4.4, 572, 3, 476]], amb: [['fire', 0.5]], snd: [[0.9, 'click'], [1.5, filmTune([[0, 196], [0.5, 261.6], [1, 329.6]], 0.09)], [2.7, 'horn']],
      say: [[1.1, 3.5, 'Calavera', 'Then I will keep it warm.']],
      draw(c, t, F) {
        const lit = t > 0.9;
        bzTable(c, t, F, 1, 1, 0, () => F.hero(c, 'calavera', { x: 640, f: -1, bare: 1, pose: [[0, 'still'], [0.2, [42, 24, -2, 38, 0.3, 2, 10, 0, -10, 0, 0.2, 0, 0], 0.5], [1.3, 'still', 0.7]] }), null, lit ? 1 : 0);
        F.shadow(c, 484); const j = F.hero(c, 'zhangfei', { x: 478, pose: [9, 38, 22, 10, 0.1, 1, 9, 0, -9, 0, t > 1.6 ? 0.12 : 0.4, 1.1, -1.2] }), h = j('oh'); F.knot(c, h[0], h[1], -1.2, t);
        if (lit) F.light(c, 590, -64, 80, 0.4 * ease01(part01(t, 0.9, 1.4)));
      } },
  ],

  end: [
    { s: 6, cam: [[0, 520, 2.2, 440], [6, 530, 2.5, 456]], amb: [['fire', 0.3]], snd: [[0.2, 'pen'], [0.8, 'pen'], [1.5, 'boot']],
      say: [[1.5, 3, 'Berserker', 'Write Ulf.'], [3.5, 5.8, 'Clerk', 'Only those who fell here.']],
      draw(c, t, F) {
        F.desk(c, t);
        F.clerk(c, { x: 602, f: -1, empty: 1, pose: [27, 12 + (t < 1.5 ? Math.sin(t * 24) * 1.2 : 0), 20, 16, 0.2, 8, 8, 0, -4, 0, (t < 1.5 ? 0.4 : 0.1) + (t > 3.2 && t < 4.6 ? Math.sin(t * 8) * 0.12 : 0), 0, 0], hold: q => { strokeLine(q, 1, 2, 11, -16, INK, 3); strokeLine(q, 1, 2, 11, -16, '#f3ead2', 1.6); } });
        const j = F.hero(c, 'zhangfei', { x: 456, one: 1, bare: 1, pose: [[0, [20, 30, -8, 36, 0.16, 1, 12, 0, -12, 0, 0.1, 1, 2]], [1.2, [42, 26, -10, 34, 0.5, 3, 12, 0, -20, 0, -0.1, 1, 2], 0.3], [5, [40, 27, -8, 36, 0.46, 3, 12, 0, -20, 0, 0.2, 1, 2], 0.6]], mouth: F.talk(t, 1.5, 2.3) });
        F.axe(c, j('hip')[0] - 4, j('hip')[1] + 2, 1.9, 1, t);
        F.deskFront(c, t);
      } },
    { s: 4, cam: [[0, 480, 2.5, 456]], amb: [['fire', 0.3]], snd: [[2.6, 'pen'], [3.2, 'pen']],
      say: [[1.7, 3.4, 'Berserker', 'Bread, then.']],
      draw(c, t, F) {
        F.desk(c, t);
        F.clerk(c, { x: 602, f: -1, empty: 1, pose: [27, 12 + (t > 2.6 ? Math.sin(t * 24) * 1.2 : 0), 20, 16, 0.2, 8, 8, 0, -4, 0, t > 2.5 ? 0.4 : 0.1, 0, 0], hold: q => { strokeLine(q, 1, 2, 11, -16, INK, 3); strokeLine(q, 1, 2, 11, -16, '#f3ead2', 1.6); } });
        const j = F.hero(c, 'zhangfei', { x: 452, bare: 1, pose: [[0, [40, 27, -8, 36, 0.46, 3, 12, 0, -20, 0, 0.2, 1, 2]], [0.1, [14, 33, -12, 34, -0.1, -2, 12, 0, -14, 0, 0, 1, 2], 0.8], [1, [9, 39, -5, 40, 0.16, 3, 10, 0, -10, 0, 0.36, 1, 2], 0.8]], lid: t > 0.9 && t < 1.7, mouth: F.talk(t, 1.8, 2.5) * 0.6 });
        F.axe(c, j('hip')[0] - 4, j('hip')[1] + 2, 1.9, 1, t);
        F.deskFront(c, t);
      } },
    { s: 3.4, cam: [[0, 420, 2.3, 400], [3.4, 400, 2.6, 410]], amb: [['wind', 0.3]], snd: [[0.6, 'cloth'], [1.5, 'cloth'], [1.8, filmTune([[0, 196], [0.45, 261.6], [0.9, 293.7]], 0.09)]],
      draw(c, t, F) {
        F.rail(c, t, 'zhangfei');
        const X = F.railX('zhangfei'), on = t > 1.5;
        if (on) F.tied(c, X, t);
        const j = F.hero(c, 'zhangfei', { x: X - 46, bare: 1, pose: [[0, [30, 12, 24, 18, 0.14, 1, 9, 0, -9, 0, 0.3, 0, 0]], [0.5, [41, 22, 34, 22, 0.2, 1, 9, 0, -9, 0, 0.35, 0, 0], 0.5], [2.1, [12, 37, -3, 39, 0.06, 1, 9, 0, -9, 0, 0.3, 0, 0], 0.7]] });
        F.axe(c, j('hip')[0] - 4, j('hip')[1] + 2, 1.9, 0, t);
        if (!on) { const h = j('mh'); F.strip(c, h[0], h[1], Math.PI / 2, 30, t, 8); }
      } },
    { s: 2.8, cam: [[0, 500, 1.35, 404], [2.8, 540, 1.35, 404]], amb: [['sea', 0.8]], snd: [[0.5, 'splash'], [1.9, 'splash']],
      draw(c, t, F) {
        F.sky(c, '#5f7fa6', '#f3d3a6', -330, -60); blob(c, 250, -84, 22, 22, '#fff0c4', 0); F.light(c, 250, -84, 170, 0.5, '255,226,170');
        for (const [y, col, n] of [[-150, '#8fa5b4', 0], [-96, '#6b8593', 3]]) { c.beginPath(); c.moveTo(-900, 0); for (let i = 0; i < 24; i++) c.lineTo(-900 + i * 130, y - (i * 7 + n) % 5 * 20 + (i + n) % 3 * 14); c.lineTo(2200, 0); c.closePath(); c.fillStyle = col; c.fill(); }
        F.swell(c, -50, 2.6, 80, t * 0.6, '#5d8ea6', '#e0eef0'); const b = Math.sin(t * 1.3); let oar;
        F.ship(c, { x: 450 + t * 22, y: 20 + b * 2, rot: b * 0.015, k: 1.3, sail: HIS_SAIL, crew: q => { for (const [x, y, a] of [[70, -4, 0], [98, -4, 0.06], [84, -26, -0.05], [110, -20, 0.14], [-6, -8, 0]]) F.sackOf(q, x, y, a); oar = bzRow(q, t * 0.7, F, 0); }, over: q => bzOar(q, oar) });
        F.swell(c, 14, 3, 90, -t * 0.8, '#447a94', '#cfe4ea'); F.swell(c, 48, 4, 110, t * 0.8, '#366a84', '#b9d5de');
      } },
    { s: 4.2, arena: 'fjord', cam: [[0, 380, 1.45, 436], [4.2, 560, 1.45, 436]], amb: [['sea', 0.5]], snd: [[0.3, 'step'], [0.9, 'step'], [1.5, 'step'], [2.1, 'step'], [2.7, 'step'], [3.3, 'step'], [3.9, 'step']],
      draw(c, t, F) {
        const d = t * 46, x = 340 + d, bob = -Math.abs(Math.sin(d * 0.11)) * 2.4, kid = (x, o) => { F.shadow(c, x, 16); F.man(c, { x, k: 0.6, walk: x * 1.6, pose: 'cheer', mouth: 0.6, ...o }); };
        kid(x + 96 + Math.sin(t * 2) * 8, { cloth: '#5d7d9c', hair: '#e0bf62', bun: 1 }); kid(x + 142 + t * 5, { cloth: '#b3563c', hair: '#8a4a26' }); kid(x - 92, { cloth: '#6f8a4a', hair: '#e0bf62' });
        F.shadow(c, x, 40);
        F.sackOf(c, x - 36, -98 + bob, -0.5); F.sackOf(c, x - 50, -76 + bob, -0.3);
        F.man(c, { x: x - 22, y: -104 + bob, k: 0.55, f: 1, pose: 'sit', cloth: '#c99a3c', hair: '#c0622a', bun: 1, mouth: 0.5 });
        F.hero(c, 'zhangfei', { x, bare: 1, walk: d, arms: 0, pose: [26, -30, -24, -30, 0.05, 3, 0, 0, 0, 0, 0, 0, 0] });
        F.sackOf(c, x + 30, -116 + bob, 0.25); F.sackOf(c, x + 34, -144 + bob, 0.1);
        F.man(c, { x: x + 30, y: -170 + bob, k: 0.55, f: 1, pose: [[0, 'sit'], [0.6, [20, -34, -14, -34, 0, 25, 28, 0, 20, 0, -0.2, 0, 0], 0.3]], cloth: '#8a5a7c', hair: '#5c3a22', mouth: 0.7 });
      } },
    { s: 4.2, cam: [[0, 520, 1.65, 418], [4.2, 560, 1.9, 426]], amb: [['fire', 1.3]], snd: [[0.8, 'clink']],
      say: [[2.2, 4, 'Child', 'Where is Ulf?']],
      draw(c, t, F) {
        F.hall(c, t); F.fire(c, 300, t);
        bzHall(c, t, F, 0);
        const X = 560, down = t > 0.85;
        const j = F.hero(c, 'zhangfei', { x: X, bare: 1, pose: [[0, [34, 10, 26, 16, 0.1, 1, 10, 0, -10, 0, 0.2, 0, 0]], [0.5, [38, 34, 14, 36, 0.4, 6, 12, 0, -12, 0, 0.2, 0, 0], 0.4], [1.2, 'hang', 0.6]] });
        bzBoard(c, t, F, down); if (!down) { const h = j('mh'); F.axe(c, h[0], h[1], 0.3, 0); }
        F.man(c, { x: 700, f: -1, k: 0.62, cloth: '#5d7d9c', hair: '#e0bf62', bun: 1, pose: [[0, 'still'], [1.5, [30, -6, -6, 36, 0.1, 0, 7, 0, -7, 0, -0.1, 0, 0], 0.4], [3.1, [4, 38, -6, 38, -0.06, 0, 7, 0, -7, 0, -0.3, 0, 0], 0.4]], mouth: F.talk(t, 2.2, 3.1) });
      } },
    { s: 7, cam: [[0, 574, 2.5, 452], [3.6, 576, 2.5, 448], [7, 520, 1.45, 412]], amb: [['fire', 1.2]], snd: [[4.1, filmTune([[0, 196], [0.5, 261.6], [1, 293.7], [1.6, 329.6], [2.3, 261.6]], 0.1)]],
      say: [[3.7, 5.6, 'Berserker', 'He won.']], fade: [0, 1.2],
      draw(c, t, F) {
        F.hall(c, t); F.fire(c, 300, t);
        bzHall(c, t, F, 1);
        const s = ease01(part01(t, 2.2, 3.1));
        F.hero(c, 'zhangfei', { x: 560 - 6 * s, bare: 1, pose: [[0, 'hang'], [0.3, 'gasp', 0.7], [1.5, 'hang', 0.7], [2.2, 'sitsad', 0.9], [3.3, 'sit', 0.5]], mouth: t > 0.6 && t < 1.8 ? 0.8 : F.talk(t, 3.7, 4.4) * 0.5 });
        bzBoard(c, t, F, 1);
        F.man(c, { x: 700 - 22 * ease01(part01(t, 4.8, 5.8)), f: -1, k: 0.62, cloth: '#5d7d9c', hair: '#e0bf62', bun: 1, walk: t > 4.8 && t < 5.8 ? t * 40 : null, pose: [4, 38, -6, 38, 0, 0, 7, 0, -7, 0, -0.2, 0, 0] });
      } },
  ],
};

/* where the thrown axe sticks in the table: x, y of the handle, angle */
const BZ_AXE = [520, -68, 1.15];
/* the Calavera's table. one, two: the bowls are down. jump: how high the bread is. host: draws him behind the table; held(j): what he carries */
function bzTable(c, t, F, one, two, jump, host, held, lit = 0) {
  F.chair(c, 424); F.chair(c, 558);
  blob(c, 510, 5, 130, 7, 'rgba(31,26,23,0.22)', 0);
  const j = host();
  F.table(c, 392, 612);
  F.bread(c, 474, -46 - jump, jump * 0.02); F.bread(c, 494, -46 - jump * 0.7, -jump * 0.03);
  if (one) F.bowl(c, 424, -46 - jump * 0.4, 1, t);
  if (two) F.bowl(c, 558, -46 - jump * 0.8, 1, t);
  drawCandle(c, 404, -46, 1, F.now); drawCandle(c, 450, -46, 1, F.now); drawCandle(c, 590, -46, lit, F.now);
  for (const [x, i] of [[412, 0], [436, 1], [507, 1], [602, 0]]) drawMarigold(c, x, -44, 4 + i);
  if (held) held(j);
}
/* the others in the hall, at the far end of the board */
function bzHall(c, t, F, hush) {
  shape(c, [[356, -24], [760, -24], [760, -18], [356, -18]], '#7a4d2a', 1.8);
  [['#8a6a4a', '#5c3a22', 1], ['#9a4a5c', '#e0bf62', 0], ['#4f7a6a', '#8a4a26', 1]].forEach(([cloth, hair, beard], i) => F.man(c, { x: 376 + i * 46, y: 2, k: i === 1 ? 0.94 : 1, cloth, hair, beard, bun: !beard, pose: hush && t < 5.5 ? (i === 2 ? 'sitsad' : 'sit') : [[0, 'sit'], [0.2 + i * 0.3, 'eat', 0.3], [1.1 + i * 0.3, 'sit', 0.3], [2 + i * 0.2, 'eat', 0.3], [3.2, 'sit', 0.3]] }));
}
/* the board in front of them, his brother's bowl and axe on it */
function bzBoard(c, t, F, axe) {
  shape(c, [[380, -50], [680, -50], [680, -43], [380, -43]], '#a0622c', 2); for (const x of [398, 654]) shape(c, [[x, -43], [x + 9, -43], [x + 9, 0], [x, 0]], '#7a4d2a', 1.8);
  for (const x of [412, 456, 504]) F.bowl(c, x, -50, 1, t); F.bread(c, 434, -50); F.bread(c, 480, -50); F.bread(c, 538, -50);
  F.bowl(c, 602, -50, 1, t + 1); if (axe) F.axe(c, 628, -53, -0.06, 0);
}
