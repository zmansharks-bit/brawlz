'use strict';

/* =========================================================================
 * Brawlz — real-time 1v1 stickman duels in the Arena of Nations (browser, peer-to-peer).
 * Based on "Stick Brawl (스틱 브롤)", Copyright 2025–2026 Hwangjae Lee (meetrick),
 * github.com/meetrick/stick_brawl, licensed under Apache-2.0 (see LICENSE and NOTICE).
 * Changes in this fork: renamed and restyled as Brawlz; English text; new heroes, arena, menus,
 * story mode and duel mechanics; separate room prefix; global ranking upload disabled.
 * 모든 그래픽은 Canvas API로, 모든 효과음은 Web Audio로 코드에서 생성한다.
 * ========================================================================= */

/* ----------------------------- 상수 ----------------------------- */
const W = 960, H = 540, GROUND = 462;
const TICK_MS = 1000 / 60;
/* the fight runs a little slower than the screen refresh so moves are easier to read and react to */
const GAME_SPEED = 0.8, SIM_MS = TICK_MS / GAME_SPEED;
const PEER_PREFIX = 'brawlz-duel-v7-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BASE_HP = 100;
const GRAVITY = 0.8, MOVE_SPEED = 4.6, JUMP_V = 15.5;
/* Jump held: from step 5 in the air it keeps pushing until the jump will be twice as high, or reach the top of the screen. A tap is over before that */
const JUMP_HOLD = [5, 16], JUMP_PUSH = 1.5, JUMP_TOP = 300;
/* 2.5D 스테이지(4방향): x=좌우, z=전후(화면 위아래), y=점프 높이. 캐릭터는 정면으로 그리고 z로만 깊이감. */
const Z_MIN = -70, Z_MAX = 70, Z_HIT = 40;
const DEPTH = 0.85; /* z → 화면 Y (대각 스큐 없음) */
const toScreen = (x, y, z) => ({ sx: x, sy: y + z * DEPTH });
const groundSy = z => GROUND + z * DEPTH;
const DASH_SPEED = 13, DASH_FRAMES = 12, DASH_INV = 10, DASH_CD = 40;
const INTRO_FRAMES = 90, KO_FRAMES = 180, FIGHT_BANNER = 45;
/* first-round intro: fighter 1 walks in (0..IN_A), fighter 2 walks in (..IN_B), both salute under the VS card (..IN_VS), then "Round 1" */
const IN_A = 80, IN_B = 160, IN_VS = 215, INTRO1_FRAMES = 270;
const introLen = g => (g.round === 1 && g.mode !== 'story' ? INTRO1_FRAMES : INTRO_FRAMES);
const inIntro1 = () => !!game && game.mode !== 'story' && game.phase === PHASE.INTRO && game.round === 1;
/* stamina cost of each action (the blue bar): mashing empties it and leaves you winded */
const STA = { n: 12, n2: 12, n3: 24, lp: 12, sw: 18, j: 8, k: 12, p: 6, bh: 20, grab: 14, dash: 8 };
const KO_SLOW = 30; /* the first sim frames after a knockout run at half speed (slow-motion finish) */
const HURT_W = 36, HURT_H = 114;
const NET_TIMEOUT = 8000;
const PHASE = { INTRO: 0, FIGHT: 1, KO: 2, WIN: 3 };
/* a finished match leaves the knockout banner up for WIN_AT frames, then the win screen takes over;
 * its buttons appear WIN_UI_AT frames into the winner's victory move */
const WIN_AT = 112, WIN_UI_AT = 64;
const ST = { IDLE: 0, WALK: 1, AIR: 2, ATK: 3, HIT: 4, DASH: 5, KO: 6, GUARD: 7, BLOCK: 8, GRAB: 9, HELD: 10, DOWN: 11 };
/* Duel moves: grab phases. REACH = trying to grab, HOLD = got them (can be broken), FWD/BACK = throws,
 * PUNISH = lift-and-slam on a dazed opponent, EXEC/EXEC2 = executions on a beaten opponent. */
const GP = { REACH: 1, HOLD: 2, FWD: 3, BACK: 4, PUNISH: 5, EXEC: 6, EXEC2: 7, STRIKE: 8 };
/* a match is best of 5 (first to 3 rounds); a launched fighter can be juggled a few times before dropping */
const WIN_ROUNDS = 3, MATCH_END_FRAMES = 150, JUGGLE_MAX = 4;
/* Air combos. A launched fighter shoots up fast (LAUNCH_V, with LAUNCH_RISE times normal gravity), then drifts down
 * slowly: never faster than LAUNCH_FALL, plus JUGGLE_SINK for every juggle hit after the first, so long juggles end
 * by themselves. Each juggle hit pops them back up by JUGGLE_POP (a little less every time). While helpless in the
 * air their hit area stretches down and out by JUGGLE_BOX, so follow-ups connect. */
const LAUNCH_V = 19.6, LAUNCH_RISE = 1.6, LAUNCH_FLOAT = 0.5, LAUNCH_FALL = 3.2, JUGGLE_SINK = 1.3;
const JUGGLE_POP = 8.2, JUGGLE_POP_STEP = 0.8, JUGGLE_BOX_X = 12, JUGGLE_BOX_Y = 45;
const GRAB_FROM = 16, GRAB_TO = 21, GRAB_TOTAL = 46, GRAB_RANGE = 62, HOLD_FRAMES = 64, TECH_WINDOW = 24;
const FWD_REL = 15, FWD_TOTAL = 42, BACK_REL = 30, BACK_TOTAL = 54, LIFT_TOTAL = 62, DOWN_FRAMES = 36, FINISH_FRAMES = 200;
const METER_MAX = 100, GUARD_MAX = 100, PARRY_WINDOW = 10, GUARD_RANGE = 280;
const SK = { hip: 52, torso: 40, neck: 5, headR: 11, upper: 22, fore: 22, thigh: 28, shin: 27 };
const INK = '#1f1a17', PAPER = '#e6ddc5', PAPER_LIGHT = '#f3ead2', RED = '#a8322a';
/* type: a bold condensed sans for titles, banners and labels; the system font for running text */
const HEAD = '"Barlow Condensed","Avenir Next Condensed","DIN Condensed","Roboto Condensed","Arial Narrow",sans-serif';
const SANS = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const TAU = Math.PI * 2;

/* ----------------------------- 무기 / 캐릭터 정의 -----------------------------
 * 무기 판정은 손 위치에서 무기 각도 방향으로 [from, to] 구간의 캡슐(반지름 r)로 계산.
 * off는 날 중심선이 자루에서 수직으로 벗어난 정도(언월도처럼 한쪽으로 넓은 날).
 * grip2가 있으면 양손 무기: 뒷손은 자루 위 grip2 지점을 잡는다(IK).
 * tip보다 손에 가까운 자루 부분에 맞으면 약한 타격(데미지·넉백 절반)이 된다. 긴 무기는 품 안으로 파고들면 약하다.
 */
const WEAPONS = {
  /* dual: one in each hand. fist: worn on the hand, so it always points along the forearm. nodrop: stays on when the fighter is knocked out */
  twin:      { from: 4,  to: 36,  r: 7,  off: 0, grip2: null, tip: 0, dual: true },
  khopesh:   { from: 2,  to: 30,  r: 9,  off: 3, grip2: null, tip: 0 },
  haxe:      { from: 0,  to: 30,  r: 10, off: 4, grip2: null, tip: 0, dual: true },
  cestus:    { from: -6, to: 10,  r: 9,  off: 0, grip2: null, tip: 0, dual: true, fist: true, nodrop: true },
  /* 장무기는 가운데를 쥐어 from이 음수: 품 안(자루)과 끝(날)을 모두 때릴 수 있다. tip 미만은 약한 자루 타격. */
  /* 관우: 중간 그립 · 사거리↓ 기동↑. tip 미만은 자루 약타. */
  glaive:    { from: -30, to: 68,  r: 14, off: 4, grip2: -16, tip: 28, back: -38 },
  serpent:   { from: -22, to: 86,  r: 8,  off: 0, grip2: -24, tip: 46, back: -42 },
  sevenstar: { from: 4,  to: 46,  r: 10, off: 1, grip2: null, tip: 0 },
  spear:     { from: -18, to: 80,  r: 9,  off: 0, grip2: -20, tip: 40, back: -36 },
  pike:      { from: -16, to: 74,  r: 7,  off: 0, grip2: -20, tip: 38, back: -34 },
  halberd:   { from: -20, to: 84, r: 11, off: 0, grip2: -20, tip: 42, back: -40 },
  dory:      { from: -22, to: 86,  r: 8,  off: 0, grip2: -24, tip: 46, back: -42 },
  /* hockey stick: `rest` is how far along the shaft the blade's heel is; while idle the stick tilts so that point stays on the ground */
  stick:     { from: -18, to: 76,  r: 9,  off: -3, grip2: -20, tip: 0, back: -34, rest: 70 },
  saber:     { from: 4,  to: 48,  r: 9,  off: 1, grip2: null, tip: 0 },
  bow:       { from: 0,  to: 0,   r: 0,  off: 0, grip2: null, tip: 0 },
  /* 황충 장궁: 시위 사격 + 활대로 내려치는 근접 판정 */
  longbow:   { from: -10, to: 42, r: 11, off: 0, grip2: null, tip: 0 },
  /* the Matador's sword and the Calavera's club. What the other hand carries (cape, dart-thrower) is drawn by drawOffGear */
  estoque:   { from: 4,  to: 48,  r: 7,  off: 0, grip2: null, tip: 0 },
  macana:    { from: 4,  to: 34,  r: 9,  off: 0, grip2: null, tip: 0 },
};

/* both feet of a fighter standing ready: front x, y, back x, y */
const STANCE = [14, 0, -12, 0];

/* 키프레임: [frame, handX, handY, weaponAngle] (어깨 기준, 오른쪽을 바라볼 때 좌표) */
const CHARACTERS = [
  {
    id: 'liubei', name: 'Shinobi', weapon: 'twin', weaponName: 'Twin Ninjato',
    desc: 'Fast four-hit chain, the third hit goes low · quickest attacks in the arena · short reach',
    hp: 1.0, speed: 1.18, jump: 1.06, body: '#27324a', accent: '#c0392b', fx: '#4a5fd0',
    stats: { HP: 2, Speed: 4, Power: 2, 'Atk Spd': 5, Reach: 2 },
    idle: { main: [18, 14, -0.9], off: [10, 18, -0.4], lean: 0 },
    guard: { main: [16, -4, -1.2], off: [12, 2, -1.9], lean: -0.12 },
    /* a flick of the front blade */
    attack: {
      name: 'Paper Cut', total: 28, lunge: [9, 1.2], legBase: STANCE,
      legs: [[6, 20, 0, -18, 0], [10, 22, 0, -20, 0], [14, 32, 0, -28, 0], [20, 28, 0, -24, 0]], dip: [[6, 14], [10, 16], [14, 14], [20, 10]],
      main: [[6, 2, 6, -2.4], [10, -4, 4, -2.8], [14, 35, -15, -0.2], [17, 30, -26, -0.9], [21, 26, -12, -0.9]], off: [[6, -16, 14, 2.6], [14, -24, 6, 2.8], [21, -20, 10, 2.6]],
      lean: [[6, 0.2], [10, 0.16], [14, 0.3], [20, 0.2]],
      hits: [{ from: 14, to: 17, arm: 'main', dmg: 6, kb: 3.4, up: 2 }],
    },
    special: {
      name: 'Shadow Flurry', desc: 'Drives forward and slashes five times with both swords',
      total: 40, lunge: [[5, 5], [15, 4], [25, 4]],
      main: [[3, -6, -30, -2.4], [7, 34, 16, 0.9], [13, -6, -28, -2.3], [17, 36, 10, 0.7], [24, -4, -32, -2.5], [30, 38, 6, 0.4], [34, 32, 14, 0.8]],
      off: [[5, 10, 18, -0.4], [8, -10, -26, -2.3], [12, 36, 6, 0.5], [19, -10, -24, -2.2], [23, 36, 4, 0.4], [27, 20, 18, 0.2]],
      lean: [[7, 0.25], [12, 0.3], [17, 0.3], [23, 0.3], [30, 0.35], [34, 0.3]],
      hits: [
        { from: 4, to: 7, arm: 'main', dmg: 4, kb: 2.5, up: 1 },
        { from: 9, to: 12, arm: 'off', dmg: 4, kb: 2.5, up: 1 },
        { from: 14, to: 17, arm: 'main', dmg: 4, kb: 2.5, up: 1 },
        { from: 20, to: 23, arm: 'off', dmg: 4, kb: 2.5, up: 1 },
        { from: 25, to: 30, arm: 'main', dmg: 8, kb: 9, up: 5 },
      ],
    },
  },
  {
    id: 'guanyu', name: 'Highlander', weapon: 'glaive', weaponName: 'Lochaber Axe',
    desc: 'Toughest hero · slowest swings, biggest hits · a light hit will not stop the end of a swing',
    hp: 1.12, speed: 0.9, jump: 1.0, body: '#1f5e33', accent: '#2f8a4d', fx: '#1f9e7a',
    stats: { HP: 5, Speed: 2, Power: 5, 'Atk Spd': 1, Reach: 3 },
    idle: { main: [14, 8, -1.15], off: [0, 0, 0], lean: 0 },
    guard: { main: [12, -6, -1.4], lean: -0.12 },
    /* a slow chop off the shoulder */
    attack: {
      name: 'Peat Cutter', total: 45, noWeak: true, lunge: [17, 4], legBase: STANCE,
      legs: [[8, 10, 0, -22, 0], [17, 8, -8, -26, 0], [22, 32, 0, -30, 0], [36, 30, 0, -28, 0]], dip: [[8, 4], [17, 8], [22, 10], [27, 14], [36, 10]],
      main: [[8, -8, -28, -2.3], [17, -16, -24, -2.75], [20, 8, -36, -1.2], [22, 33, -12, -0.1], [26, 30, 10, 0.75], [36, 28, 10, 0.75]],
      lean: [[8, -0.16], [17, -0.26], [22, 0.22], [27, 0.32], [36, 0.28]],
      hits: [{ from: 22, to: 26, arm: 'main', dmg: 12, kb: 10, up: 5 }],
    },
    special: {
      name: 'Highland Reel', desc: 'Swings the axe in a full circle to cut front and back, then chops down (can\'t be staggered)',
      total: 48, lunge: [[14, 4], [32, 5.5]], armor: [4, 40],
      main: [[8, -12, -26, -2.5], [14, 32, -2, 0.1], [18, 26, 16, 1.1], [22, -4, 22, 2.3], [26, -28, 0, 3.14], [30, -12, -28, 4.0], [34, 12, -32, 4.7], [38, 30, 10, 7.0], [44, 30, 10, 7.0]],
      lean: [[8, -0.18], [14, 0.2], [22, 0], [30, -0.12], [38, 0.28], [44, 0.28]],
      hits: [
        { from: 12, to: 26, arm: 'main', dmg: 14, kb: 2.5, up: 8 },
        { from: 30, to: 40, arm: 'main', dmg: 18, kb: 12, up: 6 },
      ],
    },
  },
  {
    id: 'zhangfei', name: 'Berserker', weapon: 'haxe', weaponName: 'Twin Hand Axes',
    desc: 'Two short axes · wins up close · stronger grabs',
    hp: 1.08, speed: 1.12, jump: 1.05, body: '#b9ab8e', accent: '#8fb8d8', fx: '#5aa0d8',
    stats: { HP: 4, Speed: 4, Power: 3, 'Atk Spd': 3, Reach: 2 },
    idle: { main: [24, 18, -0.7], off: [-15, 20, -2.2], lean: 0.04 },
    guard: { main: [17, -5, -1.35], off: [12, 4, -1.0], lean: -0.12 },
    attack: {
      name: 'Kindling', total: 24, lunge: [4, 3.2],
      main: [[4, -6, -33, -2.3], [8, 33, -4, 0.0], [11, 28, 16, 0.9]],
      lean: [[4, -0.12], [8, 0.28], [11, 0.3]],
      hits: [{ from: 6, to: 10, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    },
    special: {
      name: 'War Cry', desc: 'An earth-shaking roar that dazes anyone near who is standing on the ground (unblockable)',
      total: 46, armor: [4, 14], roar: { f: 14, range: 170, stun: 58, dmg: 4 },
      main: [[8, 4, -20, -1.9], [14, 27, -30, -1.1], [30, 27, -30, -1.1]],
      off: [[8, -4, -18, -1.9], [14, -25, -28, -2.0], [30, -25, -28, -2.0]],
      lean: [[8, -0.25], [14, 0.15], [30, 0.15]],
      hits: [],
    },
  },
  {
    id: 'drunkfei', name: 'Reveler', weapon: 'cestus', weaponName: 'Cestus (bound fists)',
    desc: 'Bound fists, shortest reach · steps in with every punch · hits harder as the Revelry meter fills',
    drunk: true, storyOf: 'zhangfei',
    hp: 1.04, speed: 0.92, jump: 0.92, body: '#f2ede0', accent: '#2a5db0', fx: '#8e44ad',
    stats: { HP: 3, Speed: 2, Power: 4, 'Atk Spd': 3, Reach: 1 },
    idle: { main: [25, 2, 0], off: [12, 11, 0], lean: 0.06 },
    guard: { main: [17, -10, 0], off: [13, -3, 0], lean: -0.08 },
    attack: {
      name: 'First Toast', total: 26, lunge: [5, 6.4],
      main: [[5, 12, -24, 0], [10, 43, -10, 0], [13, 40, -8, 0]],
      off: [[5, 16, 8, 0], [10, -8, 12, 0], [13, -6, 12, 0]],
      lean: [[5, -0.2], [10, 0.34], [13, 0.3]],
      hits: [{ from: 9, to: 12, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    },
    special: {
      name: 'Bacchanal', desc: 'Whirls with both fists out (can\'t be staggered), then takes a deep breath and roars to daze anyone near who is standing on the ground',
      total: 92, armor: [4, 42], drive: [8, 38, 3.4],
      roar: { f: 68, range: 170, stun: 40, dmg: 4 },
      main: [[5, -36, 0, 0], [10, 43, -4, 0], [16, -40, 4, 0], [20, 43, -2, 0], [27, -40, 2, 0], [31, -30, -12, 0], [36, 43, -6, 0], [43, 38, 0, 0], [54, -12, 14, 0], [66, -14, 8, 0], [68, 26, -22, 0], [80, 26, -22, 0]],
      off: [[5, 30, 6, 0], [10, -40, 4, 0], [14, 43, -4, 0], [20, -40, 2, 0], [26, 43, -4, 0], [31, 10, 10, 0], [36, -34, 10, 0], [43, -26, 12, 0], [54, 8, 16, 0], [66, 6, 14, 0], [68, -24, -20, 0], [80, -24, -20, 0]],
      lean: [[5, -0.1], [10, 0.22], [16, -0.06], [20, 0.22], [26, -0.04], [31, -0.15], [36, 0.42], [43, 0.35], [54, -0.2], [66, -0.4], [68, 0.2], [80, 0.15]],
      hits: [
        { from: 8, to: 12, arm: 'main', dmg: 5, kb: 4, up: 2 },
        { from: 12, to: 16, arm: 'off', dmg: 5, kb: 4, up: 2 },
        { from: 18, to: 22, arm: 'main', dmg: 5, kb: 4, up: 2 },
        { from: 24, to: 28, arm: 'off', dmg: 6, kb: 6, up: 3 },
        { from: 34, to: 42, arm: 'main', dmg: 12, kb: 13, up: 6 },
      ],
    },
  },
  {
    id: 'caocao', name: 'Centurion', weapon: 'sevenstar', weaponName: 'Gladius',
    desc: 'Tricky chain that ends low · archers in the crowd shoot on command · special brings down a catapult stone',
    hp: 1.1, speed: 1.06, jump: 1.0, body: '#b22222', accent: '#c9a227', fx: '#c9962a',
    stats: { HP: 4, Speed: 3, Power: 3, 'Atk Spd': 4, Reach: 5 },
    idle: { main: [18, 12, -1.0], off: [-10, 26, 0], lean: 0 },
    guard: { main: [14, -4, -1.35], off: [-6, 10, 0], lean: -0.12 },
    /* drilled like the first rank of a legion: blade up, straight cut, dead stop */
    attack: {
      name: 'First Rank', total: 30, lunge: [12, 4], legBase: STANCE,
      legs: [[6, 12, -12, -14, 0], [11, 14, -14, -14, 0], [15, 28, 0, -22, 0], [22, 26, 0, -20, 0]],
      main: [[7, 6, -36, -1.6], [12, 2, -38, -1.8], [16, 40, -14, -0.1], [20, 40, -10, 0]],
      off: [[6, -12, 16, 0], [22, -12, 16, 0]], lean: [[7, -0.08], [12, -0.1], [16, 0.14], [22, 0.12]],
      hits: [{ from: 16, to: 19, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    },
    special: {
      /* arm out, thumb sideways while the ring follows them. At f the thumb turns down, the ring stays put and the stone is on its way */
      name: 'Thumbs Down', desc: 'A catapult stone lands where they stand. It cannot be blocked',
      total: 56, armor: [8, 40], thumb: 40, call: { f: 40, kind: 'stone', life: 26, half: 46, dmg: 24 },
      main: [[8, -4, 32, 1.4], [48, -4, 32, 1.4]],
      off: [[6, 8, 4, 0], [12, 43, -8, 0], [38, 43, -8, 0], [41, 43, -2, 0], [50, 42, -2, 0]],
      lean: [[8, -0.08], [38, -0.1], [42, 0.06], [50, 0.04]],
      hits: [],
    },
  },
  {
    id: 'zhaoyun', name: 'Medjay', weapon: 'khopesh', weaponName: 'Khopesh',
    desc: 'Fastest on foot · dashes recharge quickest · quick cuts with a short hooked sword',
    hp: 0.98, speed: 1.28, jump: 1.2, body: '#f7f5ef', accent: '#1f8fb5', fx: '#1fa3a3',
    stats: { HP: 2, Speed: 5, Power: 2, 'Atk Spd': 5, Reach: 2 },
    idle: { main: [12, 24, -0.95], off: [29, 2, 0], lean: 0 },
    guard: { main: [16, -6, -1.35], off: [20, 4, 0], lean: -0.12 },
    attack: {
      name: 'First Ray', total: 20, lunge: [3, 4],
      main: [[3, -14, 22, 2.5], [5, 30, 0, 0], [7, 34, -14, -0.4], [9, 24, -26, -1.2]],
      off: [[3, 22, 8, 0], [6, -14, 8, 0], [9, -16, 10, 0]],
      lean: [[3, 0.08], [6, 0.26], [9, 0.18]],
      hits: [{ from: 4, to: 7, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    },
    special: {
      name: 'Sandstorm Rush', desc: 'Dashes forward while invincible and cuts three times with the hooked blade',
      total: 34, drive: [3, 20, 7.5], inv: 12,
      main: [[3, -14, 20, 2.5], [6, 34, -8, -0.3], [9, 18, -32, -1.5], [12, 36, 8, 0.4], [15, -12, 22, 2.4], [19, 40, 0, 0], [26, 30, -20, -0.9]],
      off: [[4, -18, 8, 0], [24, -18, 8, 0]],
      lean: [[3, 0.1], [6, 0.35], [12, 0.35], [19, 0.4], [26, 0.3]],
      hits: [
        { from: 4, to: 7, arm: 'main', dmg: 7, kb: 2, up: 1 },
        { from: 10, to: 13, arm: 'main', dmg: 7, kb: 2, up: 1 },
        { from: 16, to: 20, arm: 'main', dmg: 10, kb: 10, up: 6 },
      ],
    },
  },
  {
    id: 'lubu', name: 'Halberdier', weapon: 'halberd', weaponName: 'Halberd',
    desc: 'Longest reach · hits hurt even through a block · slow · weak up close',
    hp: 1.03, speed: 0.95, jump: 1.04, body: '#b3261e', accent: '#f7f5ef', fx: '#d4692a',
    stats: { HP: 3, Speed: 2, Power: 4, 'Atk Spd': 1, Reach: 5 },
    idle: { main: [16, 8, -0.7], off: [0, 0, 0], lean: 0 },
    guard: { main: [14, -6, -1.45], lean: -0.12 },
    /* a straight thrust and a dead stop */
    attack: {
      name: 'Tick', total: 44, lunge: [16, 4], legBase: STANCE,
      legs: [[7, 6, 0, -8, 0], [17, 6, 0, -8, 0], [21, 28, 0, -14, 0], [33, 28, 0, -14, 0]], dip: [[7, -1], [17, 0], [21, 4], [33, 4]],
      main: [[7, -14, -6, 0], [17, -20, -6, 0], [21, 42, -6, 0], [33, 42, -6, 0]],
      lean: [[7, 0], [17, -0.04], [21, 0.14], [33, 0.14]],
      hits: [{ from: 21, to: 24, arm: 'main', dmg: 10, kb: 8, up: 3 }],
    },
    special: {
      name: 'Avalanche', desc: 'Charges while spinning the halberd nonstop, sweeping enemies front and back (can\'t be staggered)',
      total: 62, armor: [0, 50], drive: [6, 44, 4.5], noWeak: true,
      main: [[6, 20, 0, -1.57, 30], [12, 20, 2, 1.57, 30], [18, 20, 2, 4.71, 30], [24, 20, 2, 7.85, 30], [30, 20, 2, 11.0, 30], [36, 20, 2, 14.1, 30], [42, 20, 2, 17.3, 30], [48, 34, 8, 19.4, 0], [54, 34, 8, 19.4, 0]],
      lean: [[6, 0.1], [44, 0.1], [48, 0.35]],
      hits: [
        { from: 8, to: 12, arm: 'main', dmg: 4, kb: 2, up: 1 },
        { from: 12, to: 16, arm: 'butt', dmg: 4, kb: 2, up: 1 },
        { from: 18, to: 22, arm: 'main', dmg: 4, kb: 2, up: 1 },
        { from: 24, to: 28, arm: 'butt', dmg: 4, kb: 2, up: 1 },
        { from: 30, to: 34, arm: 'main', dmg: 4, kb: 2, up: 1 },
        { from: 36, to: 40, arm: 'butt', dmg: 4, kb: 2, up: 1 },
        { from: 45, to: 51, arm: 'main', dmg: 10, kb: 13, up: 7 },
      ],
    },
  },
  {
    id: 'huangzhong', name: 'Deadeye', weapon: 'longbow', weaponName: 'Longbow',
    desc: 'Shoots arrows from range (duck or block them) · kicks you away up close',
    hp: 1.01, speed: 0.98, jump: 0.94, body: '#3f6b3a', accent: '#c9a227', fx: '#4f9a3f',
    stats: { HP: 3, Speed: 3, Power: 3, 'Atk Spd': 4, Reach: 5 },
    idle: { main: [22, 4, -0.2], off: [8, 14, 0], lean: 0 },
    guard: { main: [16, -4, -0.55], off: [6, 8, 0], lean: -0.1 },
    /* the tip of the bow in the face */
    attack: {
      name: 'Nock', total: 34, limb: true, noWeak: true, lunge: [12, 3], legBase: STANCE,
      legs: [[6, 12, 0, -14, 0], [13, 12, -6, -18, 0], [17, 28, 0, -24, 0], [26, 26, 0, -22, 0]], dip: [[6, 2], [17, 8], [26, 6]],
      main: [[6, 8, -8, -0.1], [13, -6, -10, -0.1], [17, 41, -12, -0.06], [21, 39, -10, -0.04], [27, 24, 0, -0.2]], off: [[6, 14, 8, 0], [17, -18, 8, 0], [27, -4, 12, 0]],
      lean: [[6, -0.06], [13, -0.14], [17, 0.28], [26, 0.2]],
      hits: [{ from: 17, to: 20, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    },
    special: {
      name: 'Triple Shot', desc: 'Fires three arrows in a row that pierce enemies ahead',
      total: 52, armor: [4, 40],
      fire: [14, 26, 38], arrow: { dmg: 8, speed: 13, life: 170, vy: -0.2 },
      main: [[6, 36, -8, 0], [14, 36, -8, 0], [18, 34, -4, 0], [26, 36, -8, 0], [30, 34, -4, 0], [38, 36, -8, 0], [44, 32, -2, 0]],
      off: [[6, 32, -6, 0], [12, 2, -10, 0], [14, 2, -10, 0], [18, 28, -4, 0], [24, 2, -10, 0], [26, 2, -10, 0], [30, 28, -4, 0], [36, 2, -10, 0], [38, 2, -10, 0], [44, 22, -2, 0]],
      lean: [[6, -0.08], [14, -0.12], [26, -0.12], [38, -0.12], [44, -0.05]],
      hits: [],
    },
  },
  {
    id: 'enforcer', name: 'Enforcer', weapon: 'stick', weaponName: 'Hockey Stick',
    desc: 'Shoves, trips and body checks · slides a puck along the ground · throws slam you into the wall',
    hp: 1.04, speed: 0.95, jump: 0.98, body: '#c8102e', accent: '#f4f4f0', fx: '#e63946',
    stats: { HP: 3, Speed: 2, Power: 4, 'Atk Spd': 2, Reach: 3 },
    idle: { main: [16, 26, 1.0], off: [0, 0, 0], lean: 0.04 },
    guard: { main: [16, -4, -1.3], lean: -0.12 },
    /* the blade flicks up at the visor */
    attack: {
      name: 'High Stick', total: 42, lunge: [14, 4], legBase: STANCE,
      legs: [[7, 22, 0, -20, 0], [15, 20, 0, -24, 0], [20, 30, 0, -30, -4], [32, 26, 0, -24, 0]], dip: [[7, 10], [15, 14], [20, 10], [24, 6], [32, 8]],
      main: [[7, 10, 20, 1.0], [15, 0, 20, 1.15], [18, 26, 14, 0.5], [20, 35, 0, 0.0], [23, 34, -20, -0.5], [32, 30, -18, -0.5]],
      lean: [[7, 0.16], [15, 0.2], [20, 0.2], [24, 0.04], [32, 0.08]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 9, kb: 5, up: 3 }],
    },
    special: {
      name: 'Body Check', desc: 'Lowers the shoulder and charges through anything (can\'t be staggered) for one crushing hit',
      total: 44, armor: [2, 28], noWeak: true, drive: [8, 24, 9],
      main: [[4, 8, -4, -1.5, 28], [10, 30, -6, -1.5, 28], [26, 34, -6, -1.5, 28]],
      lean: [[4, -0.2], [8, 0.45], [26, 0.5], [32, 0.2]],
      hits: [{ from: 9, to: 25, arm: 'main', dmg: 20, kb: 14, up: 7 }],
    },
  },
  {
    id: 'matador', name: 'Matador', weapon: 'estoque', weaponName: 'Sword and Cape',
    desc: 'Holds out a cape · swing at it and he cuts you · grab it and he cannot break free',
    hp: 1.04, speed: 1.04, jump: 1.0, body: '#5b2a6e', accent: '#e0b43c', fx: '#d0342c',
    stats: { HP: 3, Speed: 3, Power: 3, 'Atk Spd': 4, Reach: 3 },
    idle: { main: [16, 10, -0.5], off: [27, 8, 0.3], lean: -0.03 }, /* the cape hangs half folded in front of him. Wide open and held high is only ever the bait */
    guard: { main: [15, -6, -1.25], off: [24, 12, 0.35], lean: -0.12 },
    attack: {
      name: 'Good Afternoon', total: 22, lunge: [4, 5],
      main: [[4, -14, -8, 0.05], [8, 43, -8, -0.02], [12, 39, -6, 0.02]],
      off: [[4, 24, 14, 0.5], [8, 22, 18, 0.5], [12, 24, 16, 0.45]],
      lean: [[4, -0.14], [8, 0.24], [12, 0.2]],
      hits: [{ from: 6, to: 10, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    },
    special: {
      name: 'Encore', desc: 'Three whirling turns forward with sword and cape',
      total: 46, lunge: [[5, 6], [15, 6], [25, 7]],
      main: [[3, -26, -14, -2.7], [7, 38, -4, -0.1], [10, 4, 26, 1.5], [13, -28, 0, 3.3], [17, 38, 4, TAU], [20, 4, 28, TAU + 1.5], [23, -28, -6, TAU + 3.2], [28, 42, -8, TAU * 2 - 0.05], [34, 38, 2, TAU * 2 + 0.2]],
      off: [[3, 30, 4, 0.2], [8, -26, 2, 3.0], [13, 34, -8, TAU], [18, -26, 0, TAU + 3.1], [23, 34, -10, TAU * 2], [28, -28, -8, TAU * 2 + 3.2], [34, -28, -4, TAU * 2 + 3.1]],
      lean: [[3, -0.1], [7, 0.16], [13, -0.08], [17, 0.18], [23, -0.1], [28, 0.32], [34, 0.26]],
      hits: [
        { from: 5, to: 9, arm: 'main', dmg: 7, kb: 2, up: 1 },
        { from: 15, to: 19, arm: 'main', dmg: 7, kb: 2, up: 1 },
        { from: 26, to: 31, arm: 'main', dmg: 10, kb: 11, up: 6 },
      ],
    },
  },
  {
    id: 'calavera', name: 'Calavera', weapon: 'macana', weaponName: 'Darts and Club',
    desc: 'Throws darts from range · short club up close · calls a ghost that fights in front of him',
    hp: 1.0, speed: 0.96, jump: 0.98, body: '#1d4a52', accent: '#f39a1e', fx: '#f39a1e',
    stats: { HP: 2, Speed: 3, Power: 2, 'Atk Spd': 3, Reach: 4 },
    idle: { main: [20, 14, -0.6], off: [-18, 0, -2.0], lean: -0.05 },
    guard: { main: [16, -4, -1.3], off: [-12, 4, -1.9], lean: -0.13 },
    attack: {
      name: 'Lay the Cloth', total: 22, lunge: [4, 5],
      main: [[4, -16, -8, -2.9], [8, 37, -10, -0.15], [12, 26, 4, 0.5]],
      lean: [[4, -0.12], [8, 0.24], [12, 0.22]],
      hits: [{ from: 6, to: 10, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    },
    /* a candle lifted high, a long hop back, and the ghost rises where he stood (callGhost) */
    special: {
      name: 'Never Alone', desc: 'Hops back and calls a ghost that fights in front of him',
      total: 30, inv: 16, hop: [6, 7, -5], ghost: { f: 16 }, noWeak: true,
      main: [[5, 10, 20, 0.8], [12, 34, -20, -0.9], [24, 34, -18, -0.9]],
      off: [[5, -16, 4, -2.0], [12, 26, -26, -1.2], [24, 26, -24, -1.2]],
      lean: [[5, 0.16], [12, -0.2], [24, -0.14]],
      hits: [],
    },
  },
];

/* 스토리 모드 병졸. 메뉴에는 나오지 않고 CHAR에만 등록된다. 공격 직전 예고 동작(긴 선딜)이 있어 피하기 쉽다. */
const SABER_IDLE = { main: [18, 12, -1.0], off: [-10, 26, 0], lean: 0 };
const SABER_GUARD = { main: [14, -4, -1.35], off: [-6, 10, 0], lean: -0.12 };
const SOLDIERS = [
  {
    id: 'sword', name: 'Swordsman', weapon: 'saber', hp: 0.28, speed: 0.78, jump: 0.8, chain: 99,
    soldier: true, body: '#6b5a45', accent: '#a8322a',
    idle: SABER_IDLE, guard: SABER_GUARD,
    attack: {
      total: 40, lunge: [14, 3],
      main: [[12, -8, -30, -2.6], [16, 36, -4, -0.2], [19, 30, 20, 1.2]],
      lean: [[12, -0.15], [16, 0.2], [19, 0.25]],
      hits: [{ from: 13, to: 19, arm: 'main', dmg: 6, kb: 5, up: 2 }],
    },
  },
  {
    id: 'pike', name: 'Pikeman', weapon: 'pike', hp: 0.32, speed: 0.72, jump: 0.8, chain: 99,
    soldier: true, body: '#6b5a45', accent: '#a8322a',
    idle: { main: [14, 8, -0.25], off: [0, 0, 0], lean: 0 }, guard: { main: [14, -6, -1.45], lean: -0.12 },
    attack: {
      total: 46, lunge: [16, 4],
      main: [[14, -12, 6, -0.08], [18, 40, 10, 0.05], [26, 40, 10, 0.05]],
      lean: [[14, -0.15], [18, 0.35], [26, 0.35]],
      hits: [{ from: 16, to: 21, arm: 'main', dmg: 7, kb: 6, up: 2 }],
    },
  },
  {
    id: 'archer', name: 'Archer', weapon: 'bow', hp: 0.2, speed: 0.8, jump: 0.8, chain: 99,
    soldier: true, body: '#6b5a45', accent: '#a8322a',
    idle: { main: [20, 6, -0.3], off: [6, 16, 0], lean: 0 }, guard: { main: [16, -2, -0.4], off: [6, 10, 0], lean: -0.1 },
    attack: {
      total: 44, fire: 30,
      main: [[8, 38, -6, 0], [30, 38, -6, 0], [34, 36, -4, 0]],
      off: [[8, 34, -6, 0], [26, 4, -8, 0], [30, 4, -8, 0], [33, 24, -4, 0]],
      lean: [[8, -0.08], [30, -0.1]],
      hits: [],
    },
  },
  {
    id: 'elite', name: 'Enemy Captain', weapon: 'saber', hp: 1.0, speed: 0.95, jump: 0.95, chain: 2,
    soldier: true, elite: true, body: '#6b5a45', accent: '#a8322a',
    idle: SABER_IDLE, guard: SABER_GUARD,
    attack: {
      total: 28, lunge: [8, 4],
      main: [[6, -8, -30, -2.6], [10, 36, -4, -0.2], [13, 30, 20, 1.2]],
      lean: [[6, -0.12], [10, 0.2], [13, 0.25]],
      hits: [{ from: 7, to: 13, arm: 'main', dmg: 12, kb: 8, up: 3 }],
    },
  },
];
for (const s of SOLDIERS) s.special = { ...s.attack, name: s.name, desc: '' };

const FACTIONS = {
  yellow: { name: 'Bandits', body: '#b8962a', band: '#e8c547' },
  dong:   { name: 'Black Legion', body: '#6b2a1e', helm: '#2b2b2b' },
  yuan:   { name: 'Golden Host', body: '#7d6e48', helm: '#9a7a2a' },
  wei:    { name: 'Royal Army', body: '#2f4f8f', helm: '#1f1f2a' },
  shu:    { name: 'Forest Rebels', body: '#2e7d3a', helm: '#5a3a22' },
};

/* 영웅별 3단 콤보의 2타·3타. 1타는 각 캐릭터의 attack.
 * hop: [프레임, 위로 속도, 앞으로 속도] 도약 / rot: 몸 전체 회전 키프레임 / wave: 검기 투사체 / noWeak: 회전 공격은 자루 타격 감쇠 없음 / fin: 마무리(줌인·큰 경직) */
const COMBOS = {
  liubei: [
    {
      /* the rear blade, held in reverse, unfolds across the ribs */
      name: 'Paper Fold', total: 28, lunge: [[9, 4.4]], legBase: STANCE,
      legs: [[6, 24, 0, -20, 0], [10, 24, 0, -18, 0], [14, 30, 0, -30, 0], [20, 26, 0, -26, 0]], dip: [[6, 12], [14, 16], [20, 12]],
      main: [[6, 16, -2, -1.4], [14, -16, 10, -2.6], [21, -4, 12, -1.4]], off: [[6, 14, 4, 2.9], [10, 10, 6, 3.1], [14, 38, 6, 0.3], [17, 32, 22, 1.2], [21, 20, 22, 1.4]],
      lean: [[6, 0.12], [10, 0.08], [14, 0.32], [20, 0.26]],
      hits: [{ from: 14, to: 17, arm: 'off', dmg: 6, kb: 4, up: 2 }],
    },
    {
      /* both points raised, brought straight down */
      name: 'Twin Rain', total: 36, fin: true, lunge: [[9, 2.2]],
      main: [[6, 4, -41, -1.7], [10, 2, -42, -1.9], [14, 35, -4, 0.5], [17, 29, 22, 1.2], [24, 29, 22, 1.2]],
      off: [[6, -4, -40, -1.6], [10, -6, -40, -1.8], [14, 30, -8, 0.4], [17, 24, 24, 1.1], [24, 24, 24, 1.1]],
      lean: [[6, -0.12], [10, -0.2], [14, 0.32], [17, 0.42], [24, 0.36]],
      hits: [
        { from: 13, to: 17, arm: 'main', dmg: 8, kb: 8, up: 4 },
        { from: 13, to: 17, arm: 'off', dmg: 8, kb: 9, up: 5 },
      ],
    },
  ],
  guanyu: [
    {
      /* the axe swings back round, flat and wide */
      name: 'Barn Door', total: 45, noWeak: true, lunge: [[16, 7]], legBase: STANCE,
      legs: [[8, 24, 0, -14, 0], [17, 22, 0, -24, 0], [22, 36, 0, -26, 0], [36, 34, 0, -26, 0]], dip: [[8, 8], [17, 10], [22, 12], [36, 10]],
      main: [[8, -16, 4, 2.6], [17, -26, -2, 3.1], [20, 8, 0, 1.6], [22, 36, 4, 0.1], [26, 34, -8, -0.4], [36, 30, -8, -0.5]],
      lean: [[8, 0.06], [17, -0.2], [22, 0.26], [36, 0.16]],
      hits: [{ from: 22, to: 26, arm: 'main', dmg: 12, kb: 9, up: 4 }],
    },
  ],
  zhangfei: [
    {
      name: 'Split', total: 24, lunge: [[4, 3.2]],
      main: [[4, 14, 14, -0.6], [11, 2, 20, -0.5]],
      off: [[4, -8, -33, -2.3], [8, 33, 2, 0.1], [11, 28, 20, 1.0]],
      lean: [[4, -0.1], [8, 0.3], [11, 0.32]],
      hits: [{ from: 6, to: 10, arm: 'off', dmg: 7, kb: 4, up: 2 }],
    },
    {
      name: 'Twin Timber', total: 40, fin: true, lunge: [[12, 3.2]],
      main: [[7, -4, -38, -2.5], [12, -8, -37, -2.9], [16, 32, -10, -0.3], [20, 30, 20, 0.9], [28, 30, 20, 0.9]],
      off: [[7, -12, -36, -2.6], [12, -15, -34, -3.0], [16, 28, -14, -0.4], [20, 25, 23, 1.0], [28, 25, 23, 1.0]],
      lean: [[7, -0.2], [12, -0.26], [16, 0.3], [20, 0.42], [28, 0.36]],
      hits: [
        { from: 15, to: 20, arm: 'main', dmg: 9, kb: 8, up: 4 },
        { from: 15, to: 20, arm: 'off', dmg: 9, kb: 9, up: 5 },
      ],
    },
  ],
  drunkfei: [
    {
      name: 'Second Toast', total: 28, lunge: [[5, 7]],
      main: [[5, 18, -6, 0], [10, 4, 10, 0], [13, 6, 10, 0]],
      off: [[5, -30, -14, 0], [10, 42, 0, 0], [13, 34, 14, 0]],
      lean: [[5, -0.24], [10, 0.32], [13, 0.36]],
      hits: [{ from: 8, to: 12, arm: 'off', dmg: 7, kb: 4, up: 2 }],
    },
    {
      /* jar: he swings the amphora itself with both hands (see drawFighter). The jar survives */
      name: 'Blessing of the Jar', total: 42, fin: true, jar: true, lunge: [[12, 6]],
      main: [[6, 14, 8, 0], [12, -2, -40, 0], [16, 34, -20, 0], [20, 36, 12, 0], [28, 34, 12, 0]],
      off: [[6, 10, 14, 0], [12, -8, -38, 0], [16, 28, -24, 0], [20, 29, 16, 0], [28, 27, 16, 0]],
      lean: [[6, 0.16], [12, -0.24], [16, 0.26], [20, 0.46], [28, 0.4]],
      hits: [{ from: 15, to: 20, arm: 'main', dmg: 18, kb: 10, up: 5 }],
    },
  ],
  caocao: [
    {
      /* from the hip */
      name: 'Second Rank', total: 30, lunge: [[12, 4]], legBase: STANCE,
      legs: [[7, 12, 0, -16, 0], [12, 14, -6, -20, 0], [16, 32, 0, -30, 0], [22, 30, 0, -28, 0]], dip: [[7, 6], [16, 10], [22, 9]],
      main: [[7, -20, 22, 0.05], [12, -24, 22, 0.05], [16, 43, 8, 0.02], [20, 41, 9, 0.02]],
      off: [[7, 14, 6, 0], [12, 16, 6, 0], [16, -14, 14, 0], [22, -14, 14, 0]], lean: [[7, 0.02], [12, -0.06], [16, 0.22], [22, 0.2]],
      hits: [{ from: 16, to: 19, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    },
    {
      /* blade up and palm out for silence, a long pause, then down it comes */
      name: 'Decree', total: 60, fin: true, lunge: [[25, 7]], legBase: STANCE,
      legs: [[8, 8, 0, -8, 0], [24, 8, 0, -8, 0], [27, 18, -14, -14, 0], [30, 32, 0, -26, 0], [52, 30, 0, -26, 0]], dip: [[8, -2], [24, -2], [30, 10], [34, 16], [52, 14]],
      main: [[9, 4, -43, -1.5], [24, 2, -43, -1.62], [27, 8, -42, -1.4], [31, 38, -10, 0.1], [34, 32, 18, 1.0], [52, 30, 18, 1.0]],
      off: [[9, 34, -10, 0], [24, 36, -12, 0], [31, -12, 14, 0], [52, -12, 16, 0]], lean: [[9, -0.06], [24, -0.12], [31, 0.28], [34, 0.36], [52, 0.3]],
      hits: [{ from: 30, to: 35, arm: 'main', dmg: 18, kb: 9, up: 4 }],
    },
  ],
  zhaoyun: [
    {
      name: 'Second Ray', total: 22, lunge: [[3, 3]],
      main: [[4, 18, -30, -1.5], [7, 34, 0, 0.2], [10, 10, 26, 1.6]],
      off: [[4, 18, 8, 0], [7, -14, 8, 0], [10, -16, 10, 0]],
      lean: [[4, 0], [7, 0.28], [10, 0.28]],
      hits: [{ from: 5, to: 8, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    },
    {
      name: 'Glint at Midday', total: 36, fin: true, glint: true, lunge: [[9, 3.6]],
      main: [[6, 2, -42, -1.6], [10, 2, -43, -1.7], [14, 35, -6, 0.1], [17, 28, 22, 1.0], [24, 28, 22, 1.0]],
      off: [[6, 26, -4, 0], [10, 28, -4, 0], [14, -14, 10, 0], [24, -16, 12, 0]],
      lean: [[6, -0.12], [10, -0.18], [14, 0.32], [17, 0.4], [24, 0.34]],
      hits: [{ from: 12, to: 17, arm: 'main', dmg: 16, kb: 10, up: 5 }],
    },
  ],
  lubu: [
    {
      /* the same line, half a hand lower */
      name: 'Tock', total: 44, lunge: [[16, 6]], legBase: STANCE,
      legs: [[7, 6, 0, -8, 0], [17, 6, 0, -8, 0], [21, 34, 0, -18, 0], [33, 34, 0, -18, 0]], dip: [[7, 4], [17, 6], [21, 10], [33, 10]],
      main: [[7, -14, 8, 0], [17, -20, 8, 0], [21, 42, 8, 0], [33, 42, 8, 0]],
      lean: [[7, 0], [17, -0.04], [21, 0.18], [33, 0.18]],
      hits: [{ from: 21, to: 24, arm: 'main', dmg: 10, kb: 8, up: 3 }],
    },
  ],
  huangzhong: [
    {
      /* a flat boot in the belly. It sends them off even in the middle of a chain */
      name: 'Knock', total: 40, noWeak: true, chase: true, drive: [7, 14, 6], legBase: STANCE,
      legs: [[5, 20, 0, -16, 0], [9, 8, -14, -10, 0], [13, 14, -42, -8, 0], [17, 52, -52, -10, 0], [22, 50, -50, -10, 0], [28, 18, 0, -12, 0]], dip: [[5, 4], [13, 0], [17, 0], [28, 4]],
      main: [[5, 18, 2, -0.3], [17, 8, -10, -0.5], [28, 18, 2, -0.3]], off: [[5, 8, 12, 0], [17, -26, -4, 0], [28, 0, 14, 0]],
      lean: [[5, 0.1], [13, -0.1], [17, -0.38], [22, -0.34], [28, 0]],
      hits: [{ from: 17, to: 21, arm: 'foot', dmg: 7, kb: 10, up: 2, keepKb: true }],
    },
  ],
  enforcer: [
    {
      /* the shaft in both hands, into the chest */
      name: 'Cross-Check', total: 42, noWeak: true, chase: true, drive: [9, 18, 7], legBase: STANCE,
      legs: [[7, 18, 0, -26, 0], [13, 18, 0, -30, 0], [20, 36, 0, -38, -4], [32, 30, 0, -28, 0]], dip: [[7, 10], [13, 14], [20, 14], [32, 10]],
      main: [[7, 8, -2, -1.5, 28], [15, 0, -4, -1.5, 28], [20, 41, -8, -1.5, 28], [26, 39, -8, -1.5, 28], [34, 20, 4, -1.0, 14]],
      lean: [[7, -0.04], [15, -0.14], [20, 0.38], [32, 0.2]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 9, kb: 9, up: 2 }],
    },
  ],
  matador: [
    {
      /* the cape stick across the ribs */
      name: 'Good Evening', total: 22, lunge: [[4, 7]],
      main: [[4, 6, 20, 1.2], [8, -18, 18, 2.2], [12, -18, 18, 2.2]],
      off: [[4, -22, -12, 3.68 - TAU], [8, 40, 2, 0.1], [12, 30, 16, 0.7]],
      lean: [[4, -0.1], [8, 0.28], [12, 0.26]],
      hits: [{ from: 6, to: 10, arm: 'staff', dmg: 6, kb: 4, up: 2 }],
    },
    {
      /* sword to the sky on tiptoe, a pause, down it comes */
      name: 'Eyes Up Here', total: 38, fin: true, lunge: [[12, 7]],
      main: [[6, 4, -43, -1.6], [11, 2, -43.5, -1.65], [15, 36, -8, -0.1], [18, 28, 22, 0.9], [27, 28, 22, 0.9]],
      off: [[6, 26, 12, 0.4], [11, 26, 10, 0.35], [15, 20, 18, 0.6], [27, 22, 16, 0.5]],
      lean: [[6, -0.1], [11, -0.16], [15, 0.3], [18, 0.4], [27, 0.34]], dip: [[6, -3.5], [11, -3.8], [15, 6], [27, 8]],
      hits: [{ from: 13, to: 18, arm: 'main', dmg: 17, kb: 10, up: 5 }],
    },
  ],
  calavera: [
    {
      name: 'Light the Candle', total: 22, lunge: [[4, 5]],
      main: [[4, 8, 30, 1.1], [8, 34, -2, -0.5], [12, 26, -26, -1.2]],
      lean: [[4, 0.18], [8, 0.14], [12, -0.06]],
      hits: [{ from: 6, to: 10, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    },
    {
      /* raised in both hands, pressed down like a grinding stone */
      name: 'Stone and Maize', total: 38, fin: true, lunge: [[12, 6]],
      main: [[6, 2, -42, -1.9], [11, -4, -42, -2.3], [15, 35, -4, 0.2], [18, 30, 24, 1.1], [27, 30, 24, 1.1]],
      off: [[6, -6, -40, -2.2], [11, -10, -40, -2.6], [15, 30, -10, -1.4], [18, 24, 20, -1.2], [27, 24, 20, -1.2]],
      lean: [[6, -0.12], [11, -0.2], [15, 0.3], [18, 0.42], [27, 0.36]],
      hits: [{ from: 13, to: 18, arm: 'main', dmg: 16, kb: 10, up: 5 }],
    },
  ],
};

const CHAR = {};
/* c3 and c4 are chain hits 3 and 4. fa, ba: light with toward / away. fs, bh, la: heavy with toward / away / down. j, as: light and heavy in the air.
 * rd: the red finisher. ag: the air grab, Grapplers only */
const MOVE_PROP = {
  n: 'attack', n2: 'attack2', n3: 'attack3', s: 'special', k: 'kick', j: 'airKick', p: 'punch', lp: 'lowPoke', sw: 'sweep', bh: 'backHeavy', la: 'launcher',
  fa: 'fwdLight', ba: 'backLight', fs: 'fwdHeavy', as: 'airHeavy', c3: 'chain3', c4: 'chain4', rd: 'finisher', ag: 'airGrab',
  dl: 'dartLight', dh: 'dartHeavy', /* the Calavera's A and S while his ghost is out */
};
/* fire: 프레임 숫자 | {f} | [프레임...] — 시위를 놓는 순간(들) */
const fireFrames = mv => {
  if (mv == null || mv.fire == null) return [];
  const f = mv.fire;
  if (Array.isArray(f)) return f.map(v => (typeof v === 'object' ? v.f : v));
  return [typeof f === 'object' ? f.f : f];
};
/* 무기 키프레임: [frame, handX, handY, 각도, 쥐는위치]. 쥐는위치 g>0이면 손이 자루 가운데 쪽으로 옮겨가 봉술처럼 돌릴 수 있다.
 * 끝 각도는 idle 각도와 같은 방향(2π 배수 차이)으로 맞춰 휘두른 방향 그대로 자연스럽게 돌아오게 한다. */
const nearAngle = (base, ref) => base + TAU * Math.round((ref - base) / TAU);
function buildMoveKeys(ch, mv) {
  const i = ch.idle;
  const norm = k => (k.length >= 5 ? k : [...k, 0]);
  const main = mv.main.map(norm);
  const last = main.length ? main[main.length - 1][3] : i.main[2];
  mv.mainK = [[0, ...i.main, 0], ...main, [mv.total, i.main[0], i.main[1], nearAngle(i.main[2], last), 0]];
  const ob = mv.offBase || i.off;
  const offLast = mv.off && mv.off.length ? mv.off[mv.off.length - 1][3] : ob[2];
  mv.offK = mv.off ? [[0, ...ob], ...mv.off, [mv.total, ob[0], ob[1], nearAngle(ob[2], offLast)]] : null;
  mv.rotK = mv.rot ? [[0, 0], ...mv.rot, [mv.total, nearAngle(0, mv.rot[mv.rot.length - 1][1])]] : null;
  mv.leanK = [[0, i.lean], ...mv.lean, [mv.total, i.lean]];
  mv.lunges = !mv.lunge ? [] : Array.isArray(mv.lunge[0]) ? mv.lunge : [mv.lunge];
  const fireEnd = fireFrames(mv);
  mv.lastHitEnd = mv.hits.length ? Math.max(...mv.hits.map(h => h.to))
    : fireEnd.length ? Math.max(...fireEnd)
    : mv.roar ? mv.roar.f : mv.call ? mv.call.f : mv.snatch ? mv.snatch[1] : mv.toss ? mv.toss.f : mv.puck ? mv.puck.f : mv.cape ? mv.cape.off : mv.ghost ? mv.ghost.f : 0;
  mv.dipK = mv.dip ? [[0, 0], ...mv.dip, [mv.total, 0]] : null;
  mv.legK = mv.legs ? [[0, ...mv.legBase], ...mv.legs, [mv.total, ...mv.legBase]] : null;
  mv.arms = [...new Set(mv.hits.map(h => h.arm))];
  return mv;
}

/* 발차기는 모든 캐릭터 공통: 무기는 막기 자세로 쥔 채 앞발로 찬다. 가드 게이지(gd)를 크게 깎아 막기만 하는 상대를 깬다. */
const KICK = {
  total: 22, guardArms: true, lunge: [6, 5], main: [],
  lean: [[5, -0.12], [8, -0.3], [13, -0.25]],
  legs: [[3, 6, -26], [7, 50, -54], [12, 48, -52]], legBase: [14, 0],
  hits: [{ from: 6, to: 11, arm: 'foot', dmg: 6, kb: 11, up: 4, gd: 22 }],
};
const AIR_KICK = {
  total: 30, guardArms: true, air: true, dive: [5, 7, 3], main: [],
  lean: [[3, 0.05], [7, -0.45], [24, -0.45]],
  legs: [[3, 8, -30], [7, 50, -26], [24, 50, -26]], legBase: [12, -12], tuck: [-6, -30],
  hits: [{ from: 6, to: 22, arm: 'foot', dmg: 8, kb: 8, up: 5, gd: 30 }],
};
/* 체술 버튼의 주먹: 무기는 막기 자세로 쥐고 반대 손으로 짧게 지른다. 아주 빨라서 품 안에 들어온 상대를 끊어낸다. */
const PUNCH = {
  total: 14, guardArms: true, offPunch: true, lunge: [3, 2.5], main: [],
  offBase: [6, 14, 0], off: [[2, -2, 6, 0], [5, 40, -6, 0], [8, 38, -6, 0]],
  lean: [[2, -0.05], [5, 0.22], [8, 0.18]],
  hits: [{ from: 4, to: 7, arm: 'fist', dmg: 3, kb: 3, up: 1, gd: 10 }],
};
/* 양손 무기(창·언월도)는 한 손을 떼고 지르므로 주먹이 늦다. 품 안 약점을 완전히 지우지 않게 한다. */
const PUNCH_TWO_HANDED = {
  total: 20, lunge: [6, 2.5],
  off: [[4, -2, 6, 0], [8, 40, -6, 0], [11, 38, -6, 0]],
  lean: [[4, -0.05], [8, 0.22], [11, 0.18]],
  hits: [{ from: 7, to: 10, arm: 'fist', dmg: 3, kb: 3, up: 1, gd: 10 }],
};
/* Crouching attacks (hold down): both hit LOW, so a standing block does not stop them. */
const LOW_POKE = {
  total: 18, crouch: true, noWeak: true, lunge: [4, 2.5],
  main: [[3, -4, 30, 0.9], [6, 30, 40, 0.3], [10, 28, 40, 0.34]],
  lean: [[3, 0.1], [6, 0.34], [10, 0.3]],
  hits: [{ from: 5, to: 9, arm: 'main', dmg: 5, kb: 4, up: 1, lv: 'l' }],
};
const SWEEP = {
  total: 26, crouch: true, guardArms: true, lunge: [5, 3], main: [],
  lean: [[4, -0.15], [8, -0.5], [14, -0.45]],
  legs: [[3, 10, -8], [8, 58, -3], [14, 56, -3]], legBase: [14, 0],
  hits: [{ from: 7, to: 12, arm: 'foot', dmg: 7, kb: 5, up: 6, lv: 'l', trip: true }],
};
/* down + heavy: a rising swing that pops the opponent into the air, where further hits juggle them.
 * It is the only attack that launches, and its recovery is long: missed or blocked, it leaves a real opening. */
const LAUNCHER = {
  total: 30, noWeak: true, lunge: [6, 3],
  main: [[4, -8, 30, 1.0], [8, 30, -6, -0.7], [11, 22, -36, -1.35], [16, 18, -36, -1.4]],
  lean: [[4, 0.3], [8, 0.1], [11, -0.2], [16, -0.15]],
  hits: [{ from: 7, to: 11, arm: 'main', dmg: 8, kb: 1.6, up: 12, lv: 'm', launch: true }],
};
const COMBO_WINDOW = 18;
const RED_FLASH = 24, FEINT_AT = 10; /* a feint never comes before this step, so there is always something to see */
/* how long a blocked hit holds the blocker */
const blockStun = h => Math.round(8 + h.dmg * 0.45);

/* first frame on which a move can hurt (first hit, arrow, roar, call to the crowd, air grab, thrown jar or puck, open cape, the ghost) */
const firstActive = mv => Math.min(999, ...mv.hits.map(h => h.from), ...fireFrames(mv),
  mv.call ? mv.call.f : 999, mv.roar ? mv.roar.f : 999, mv.snatch ? mv.snatch[0] : 999, mv.toss ? mv.toss.f : 999, mv.puck ? mv.puck.f : 999, mv.cape ? mv.cape.on : 999, mv.ghost ? mv.ghost.f : 999);

/* Slow, readable wind-ups. `pre` extra frames go in before the swing: the fighter reaches the cocked pose early,
 * holds it, then swings at the old speed. `post` adds recovery at the end. Every frame number in the move shifts with it. */
const MOVE_TRACKS = ['main', 'off', 'legs', 'lean', 'rot', 'dip'];
function retime(src, pre, post = 0) {
  const mv = JSON.parse(JSON.stringify(src));
  pre = Math.max(0, Math.round(pre));
  const firsts = [mv.main, mv.off, mv.legs].filter(a => a && a.length).map(a => a[0][0]);
  const w = Math.max(1, Math.min(...firsts, firstActive(mv)));
  const cock = w + Math.round(pre * 0.65);
  const ev = f => (f < w ? Math.round(f * cock / w) : f + pre);
  const keys = arr => {
    const out = [];
    let held = false;
    for (const k of arr) {
      if (k[0] <= w) out.push([k[0] === w ? cock : Math.round(k[0] * cock / w), ...k.slice(1)]);
      else {
        if (!held && out.length && pre > 0 && out[out.length - 1][0] < w + pre) out.push([w + pre, ...out[out.length - 1].slice(1)]);
        held = true;
        out.push([k[0] + pre, ...k.slice(1)]);
      }
    }
    return out;
  };
  for (const k of MOVE_TRACKS) if (mv[k] && mv[k].length) mv[k] = keys(mv[k]);
  for (const h of mv.hits) { h.from += pre; h.to += pre; }
  if (mv.lunge) mv.lunge = (Array.isArray(mv.lunge[0]) ? mv.lunge : [mv.lunge]).map(([f, v]) => [ev(f), v]);
  if (mv.hop) mv.hop[0] = ev(mv.hop[0]);
  if (mv.dive) mv.dive[0] = ev(mv.dive[0]);
  if (mv.land) mv.land += pre;
  if (mv.call) mv.call.f += pre;
  if (mv.toss) mv.toss.f += pre;
  if (mv.puck) mv.puck.f += pre;
  if (mv.roar) mv.roar.f += pre;
  if (mv.fire != null) {
    const sh = f => (typeof f === 'object' ? { ...f, f: f.f + pre } : f + pre);
    mv.fire = Array.isArray(mv.fire) ? mv.fire.map(sh) : sh(mv.fire);
  }
  if (mv.drive) mv.drive = [ev(mv.drive[0]), mv.drive[1] + pre, mv.drive[2]];
  if (mv.inv) mv.inv += pre;
  mv.total += pre + post;
  /* armour only covers the swing itself, not the whole wind-up */
  if (mv.armor && !mv.call) mv.armor = [Math.max(ev(mv.armor[0]), firstActive(mv) - 10), mv.armor[1] + pre];
  return mv;
}

/* Duel kits. Every fighter has their own light chain (the same key pressed again and again walks through `chain`),
 * their own heavy (n3), and a trait; some also have a back+heavy projectile. The numbers are in MOVESET. */
/* Factions: a shared perk for each group of fighters. */
const FACS = {
  heavy: { name: 'Heavy Hitters', fill: [1.1, 0.5], perk: 'Slow on their feet, slowest attacks, biggest hits. Near the end of a big swing, a hit will not stop them. Throws slam into the wall.' },
  grappler: { name: 'Grapplers', fill: [2, 0.5], perk: 'Faster, stronger grabs that are harder to break. The only ones who grab in the air.' },
  ranged: { name: 'Ranged', fill: [1, 0.5], perk: 'Away + heavy reaches across the arena.' },
  skirmisher: { name: 'Skirmishers', fill: [0.9, 0.5], perk: 'Quickest attacks. Short reach. Dashes recharge fast.' },
  brawler: { name: 'Brawlers', fill: [1.5, 0.5], perk: 'After they block a hit, their own next hit does more damage.' },
};
const FACTION_OF = { liubei: 'skirmisher', zhaoyun: 'skirmisher', guanyu: 'heavy', lubu: 'heavy', zhangfei: 'grappler', drunkfei: 'grappler', caocao: 'ranged', huangzhong: 'ranged', enforcer: 'heavy', matador: 'brawler', calavera: 'ranged' };
/* Every hero fights for a country: [flag code, country]. */
const NATION = {
  liubei: ['jp', 'Japan'], guanyu: ['sct', 'Scotland'], zhangfei: ['no', 'Norway'], drunkfei: ['gr', 'Greece'], caocao: ['it', 'Italy'],
  zhaoyun: ['eg', 'Egypt'], lubu: ['ch', 'Switzerland'], huangzhong: ['en', 'England'], enforcer: ['ca', 'Canada'],
  matador: ['es', 'Spain'], calavera: ['mx', 'Mexico'],
};
/* Signature: doing a fighter's own thing three times fills the special gauge at once. */
const SIG = {
  liubei: { on: 'chain', text: 'Land the last hit of your chain 3 times' },
  guanyu: { on: 'armor', text: 'Shrug off 3 hits during your armoured swings' },
  zhangfei: { on: 'grab', text: 'Land 3 grabs' },
  drunkfei: { on: 'down', text: 'Knock them off their feet 3 times' },
  caocao: { on: 'shot', text: 'Hit them with the crowd 3 times' },
  zhaoyun: { on: 'dodge', text: 'Dash through 3 attacks' },
  lubu: { on: 'heavy', text: 'Land 3 heavies' },
  huangzhong: { on: 'shot', text: 'Land 3 aimed shots' },
  enforcer: { on: 'punish', text: 'Punish 3 mistakes: hit them while they recover or are dazed' },
  matador: { on: 'back', text: 'Hit back after a block, or cut them with the cape, 3 times' },
  calavera: { on: 'shot', text: 'Land 3 darts' },
};
const KITS = {
  liubei:     { style: 'Rushdown', chain: ['n', 'n2', 'c3', 'c4'], sta: 0.75 },
  guanyu:     { style: 'Bruiser', chain: ['n', 'n2', 'c3'] },
  zhangfei:   { style: 'Axes and grabs', chain: ['n', 'n2', 'c3'] },
  drunkfei:   { style: 'Wildcard', chain: ['n', 'n2', 'c3'] },
  caocao:     { style: 'Tactician', chain: ['n', 'n2', 'c3'] },
  zhaoyun:    { style: 'Hit and run', chain: ['n', 'n2', 'c3'], freeDash: true },
  lubu:       { style: 'Guard breaker', chain: ['n', 'n2', 'c3'], crush: 1.3 },
  huangzhong: { style: 'Sharpshooter', chain: ['n', 'n2', 'c3'] },
  enforcer:   { style: 'Rough and tough', chain: ['n', 'n2', 'c3'] },
};
/* Speed and damage of every duel move.
 *   t     the step its first hit comes out (the wind-up before it is what the opponent reacts to)
 *   dmg   damage of the whole move, shared out over its hits
 *   lv    hit height: h high, m mid, l low, o overhead
 *   adv   how far ahead (+) or behind (-) the attacker is when it is blocked. The recovery is worked out from this
 *   late  a leaping heavy connects this many steps after its first active one, and recovers that much longer
 *   from  keyframes, or the field of a shared move, when the move has no table of its own
 * FAC_MOVES holds what a faction shares, MOVESET what belongs to one hero. */
const FAC_MOVES = {
  skirmisher: { lp: { t: 15, dmg: 5 }, j: { t: 7, dmg: 6 }, n3: { t: 26, dmg: 16 }, la: { t: 22, dmg: 7 }, s: { t: 12 }, adv: -5,
    fa: { t: 18, dmg: 6 }, ba: { t: 16, dmg: 6 }, fs: { t: 24, dmg: 9 }, as: { t: 14, dmg: 10 }, rd: { t: 42, dmg: 20 } },
  ranged:     { lp: { t: 16, dmg: 5 }, j: { t: 8, dmg: 6 }, n3: { t: 30, dmg: 18 }, la: { t: 24, dmg: 8 }, s: { t: 22 }, adv: -5,
    fa: { t: 20, dmg: 7 }, ba: { t: 17, dmg: 6 }, fs: { t: 28, dmg: 10 }, as: { t: 16, dmg: 12 }, rd: { t: 44, dmg: 22 } },
  grappler:   { lp: { t: 16, dmg: 5 }, j: { t: 8, dmg: 7 }, n3: { t: 30, dmg: 18 }, la: { t: 25, dmg: 8 }, s: { t: 22 }, adv: -5,
    fa: { t: 20, dmg: 8 }, ba: { t: 17, dmg: 6 }, fs: { t: 28, dmg: 10 }, as: { t: 16, dmg: 13 }, rd: { t: 44, dmg: 22 } },
  heavy:      { lp: { t: 20, dmg: 7 }, j: { t: 9, dmg: 8 }, n3: { t: 36, dmg: 22 }, la: { t: 29, dmg: 10 }, s: { t: 26 }, adv: -10,
    fa: { t: 24, dmg: 11 }, ba: { t: 22, dmg: 9 }, fs: { t: 34, dmg: 13 }, as: { t: 20, dmg: 15 }, rd: { t: 51, dmg: 26 } },
};
/* Every hero's own moves, written at full length, so every number is a real step.
 * legs: [frame, front foot x, y, back foot x, y]. dip: how far the body sinks. land: the step an air move goes to when it touches the ground. */
const MOVESET = {
  liubei: {
    n: { t: 14, dmg: 6 }, n2: { t: 14, dmg: 6 },
    /* drops to a knee and slices the ankles */
    c3: { t: 15, dmg: 5, lv: 'l', from: {
      name: 'Reed Stem', total: 28, crouch: true, noWeak: true, lunge: [[10, 3]], legBase: STANCE,
      legs: [[6, 24, 0, -24, 0], [11, 24, 0, -30, 0], [15, 34, 0, -34, 0], [22, 30, 0, -32, 0]], dip: [[6, 4], [15, 12], [22, 10]],
      main: [[6, -14, 12, 2.6], [11, -20, 8, 2.9], [15, 40, 22, 0.35], [18, 24, 34, 0.9], [22, 10, 32, 1.4]], off: [[6, 14, 0, -1.2], [15, -20, -8, -2.6], [22, -20, -2, -2.5]],
      lean: [[6, 0.18], [11, 0.12], [15, 0.36], [22, 0.3]],
      hits: [{ from: 15, to: 18, arm: 'main', dmg: 5, kb: 4, up: 1 }],
    } },
    /* one blade from above, one from below: they slide together like doors */
    c4: { t: 17, dmg: 9, lv: 'm', from: {
      name: 'Shut the Screen', total: 42, noWeak: true, lunge: [[12, 4]], legBase: STANCE,
      legs: [[6, 16, 0, -16, 0], [12, 16, -8, -20, 0], [17, 34, 0, -32, 0], [30, 30, 0, -28, 0]], dip: [[6, 4], [12, 4], [17, 14], [30, 10]],
      main: [[7, -14, -36, -1.8], [12, -18, -36, -2.0], [17, 38, -8, 0.15], [21, 37, 4, 0.02], [30, 34, 6, 0]], off: [[7, -20, 28, 2.0], [12, -24, 28, 2.2], [17, 37, 20, -0.15], [21, 37, 11, -0.02], [30, 33, 12, 0]],
      lean: [[7, -0.1], [12, -0.16], [17, 0.34], [30, 0.28]],
      hits: [{ from: 17, to: 21, arm: 'main', dmg: 4, kb: 10, up: 2 }, { from: 17, to: 21, arm: 'off', dmg: 5, kb: 11, up: 3 }],
    } },
    /* yanked forward blade first, as if somebody pulled a string */
    fa: { from: {
      name: 'Kite String', total: 36, noWeak: true, drive: [11, 18, 4], legBase: STANCE,
      legs: [[5, 12, 0, -14, 0], [10, 8, 0, -18, 0], [14, -10, -8, -36, -14], [18, 22, -4, -44, -8], [22, 36, 0, -34, 0], [28, 28, 0, -26, 0]], dip: [[5, 8], [10, 10], [14, 8], [18, 14], [22, 18], [28, 12]],
      main: [[5, 18, 4, -0.2], [10, 30, 0, -0.1], [13, 43, -2, 0], [18, 43, 2, 0.02], [24, 34, 14, 0.4]], off: [[5, 4, 14, -0.8], [10, -8, 14, 2.6], [14, -38, 2, 3.1], [20, -38, 0, 3.1], [26, -24, 10, 2.8]],
      lean: [[5, -0.1], [10, -0.18], [14, 0.6], [18, 0.66], [22, 0.4], [28, 0.26]],
      hits: [{ from: 18, to: 20, arm: 'main', dmg: 6, kb: 3, up: 2 }],
    } },
    /* drifts back and leaves a cut where he stood */
    ba: { from: {
      name: 'Falling Leaf', total: 38, noWeak: true, lunge: [[5, 2], [15, -11]], legBase: STANCE,
      legs: [[6, 22, 0, -18, 0], [12, 22, 0, -18, 0], [16, 22, -20, -10, -26], [21, 10, -26, -22, -16], [27, 22, 0, -22, 0]], dip: [[6, 16], [12, 20], [16, -2], [21, -6], [27, 16]],
      main: [[6, 4, 22, 2.0], [12, 0, 24, 2.2], [16, 20, 4, 1.2], [21, 26, -14, -1.0], [27, 18, 4, -1.0]], off: [[6, -10, -12, -2.6], [12, -14, -16, -2.9], [16, 41, -12, -0.1], [20, 36, 10, 0.7], [26, 10, 22, 1.2]],
      lean: [[6, 0.24], [12, 0.26], [16, -0.1], [21, -0.36], [27, 0.1]],
      hits: [{ from: 16, to: 19, arm: 'off', dmg: 6, kb: 6, up: 2 }],
    } },
    /* a tiny stab at the toes */
    lp: { from: {
      name: 'Cricket Bite', total: 28, crouch: true, noWeak: true, lunge: [10, 1.3], legBase: STANCE,
      legs: [[5, 20, 0, -24, 0], [11, 18, 0, -26, 0], [15, 26, 0, -24, 0], [23, 24, 0, -24, 0]], dip: [[5, 8], [11, 12], [15, 8], [23, 8]],
      main: [[5, 14, -6, -1.4], [15, 10, -8, -1.6], [23, 14, -2, -1.3]], off: [[5, -8, 10, 0.6], [11, -12, 8, 0.6], [15, 37, 24, 0.5], [17, 36, 24, 0.5], [20, 12, 14, 0.5]],
      lean: [[5, 0.16], [11, 0.12], [15, 0.34], [20, 0.2]],
      hits: [{ from: 15, to: 17, arm: 'off', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* both blades split wide */
    j: { from: {
      name: 'Swallow Tail', total: 36, air: true, dive: [7, 4, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 16, -34, -2, -32], [9, 20, -30, -22, -6], [28, 18, -28, -26, -4]],
      main: [[3, 14, -6, -2.2], [6, 12, -10, -2.4], [9, 38, 12, 0.5], [13, 34, 22, 0.8], [28, 33, 23, 0.85]], off: [[3, 12, -10, -0.9], [6, 10, -14, -0.8], [9, -34, -16, -2.7], [28, -36, -18, -2.7]],
      lean: [[4, 0], [6, -0.06], [9, 0.4], [28, 0.4]],
      hits: [{ from: 7, to: 28, arm: 'main', dmg: 6, kb: 8, up: 5 }],
    } },
    /* crossed blades ram the guard, then part it. The parting decides the turn */
    fs: { from: {
      name: 'Door Without Hinges', total: 50, noWeak: true, drive: [16, 26, 4.3], legBase: STANCE,
      legs: [[7, 20, 0, -22, 0], [16, 18, 0, -26, 0], [20, 30, -8, -36, -4], [24, 36, 0, -34, 0], [40, 32, 0, -30, 0]], dip: [[7, 16], [16, 20], [24, 14], [40, 12]],
      main: [[7, 12, 10, -1.0], [16, 8, 10, -1.0], [24, 31, 8, -0.8], [28, 30, 6, -0.9], [32, 32, -26, -0.9], [40, 28, -26, -1.0]], off: [[7, 12, -12, 1.0], [16, 8, -12, 1.0], [24, 31, -18, 0.8], [28, 30, -14, 0.9], [32, 34, 24, 0.7], [40, 30, 26, 0.9]],
      lean: [[7, 0.1], [16, 0.06], [24, 0.46], [28, 0.46], [32, 0.2], [40, 0.18]],
      hits: [{ from: 24, to: 27, arm: 'main', dmg: 4, kb: 1, up: 1 }, { from: 30, to: 34, arm: 'off', dmg: 5, kb: 5, up: 2 }],
    } },
    /* a rising spiral, the blades trailing like fins */
    la: { from: {
      name: 'Carp Climbs the Falls', total: 58, noWeak: true, lunge: [17, 4], legBase: STANCE,
      legs: [[7, 24, 0, -24, 0], [17, 24, 0, -26, 0], [22, 16, 0, -12, 0], [26, 4, -8, -2, -16], [31, -2, -14, 6, -4], [38, 10, 0, -10, 0], [46, 12, 0, -12, 0]], dip: [[7, 28], [17, 34], [22, 8], [26, -6], [31, -8], [38, 4], [46, 0]],
      main: [[7, -20, 22, 2.3], [17, -26, 18, 2.6], [22, 34, 6, -0.1], [25, 28, -30, -1.2], [28, -6, -42, -2.0], [32, -26, -30, -2.8], [40, -22, -6, -3.4]], off: [[7, -26, 12, 2.6], [17, -32, 6, 2.9], [22, 6, 26, 0.8], [25, 34, 4, 0], [28, 26, -32, -1.1], [32, 6, -42, -1.6], [40, 12, -30, -1.4]],
      lean: [[7, 0.3], [17, 0.4], [22, 0.1], [26, -0.14], [32, 0.06], [40, 0]],
      hits: [{ from: 22, to: 26, arm: 'main', dmg: 7, kb: 1.6, up: 12, launch: true }],
    } },
    /* rolls up into a ball, opens with two points down */
    as: { from: {
      name: 'Dropped Lantern', total: 56, air: true, fin: true, noWeak: true, dive: [14, 2.5, 15], land: 30, legBase: [12, -12, -10, -6],
      legs: [[4, 16, -36, 4, -34], [13, 16, -36, 6, -34], [16, 12, -34, -14, -32], [29, 12, -34, -14, -32], [31, 24, 0, -26, 0], [48, 22, 0, -22, 0]], dip: [[4, 4], [13, 4], [16, 0], [29, 0], [31, 30], [48, 22]],
      rot: [[2, 0], [12, TAU], [50, TAU]],
      main: [[4, 12, 18, 0.6], [12, 12, 18, 0.6], [16, 22, 34, 1.4], [29, 22, 34, 1.4], [31, 28, 26, 1.3], [46, 28, 26, 1.3]], off: [[4, 6, 20, 0.8], [12, 6, 20, 0.8], [16, 8, 36, 1.6], [29, 8, 36, 1.6], [31, 10, 30, 1.6], [46, 10, 30, 1.6]],
      lean: [[4, 0.6], [12, 0.5], [16, 0.2], [29, 0.2], [31, 0.5], [48, 0.36]],
      hits: [{ from: 14, to: 28, arm: 'main', dmg: 10, kb: 9, up: 4 }],
    } },
    /* puts one blade away with a click, then draws it through them */
    rd: { from: {
      name: 'Last Page', total: 80, fin: true, noWeak: true, ub: true, chase: true, click: 16, drive: [37, 44, 20], legBase: STANCE,
      legs: [[6, 14, 0, -14, 0], [16, 12, 0, -14, 0], [22, 28, 0, -26, 0], [36, 30, 0, -30, 0], [39, 16, -14, -34, 0], [42, 42, 0, -44, 0], [68, 40, 0, -42, 0]], dip: [[6, 6], [16, 8], [22, 24], [36, 30], [42, 24], [68, 22]],
      main: [[6, 26, 0, 2.6], [11, 22, 12, 2.75], [16, 4, 25, 2.8], [36, 0, 25, 2.8], [39, 10, 22, 2.4], [42, 43, 0, 0], [46, 32, -28, -0.9], [68, 30, -28, -0.9]], off: [[6, -8, 22, 2.7], [16, -8, 26, 2.8], [36, -10, 26, 2.8], [42, -28, 14, 2.9], [68, -26, 16, 2.9]],
      lean: [[6, 0.02], [16, 0], [22, 0.3], [36, 0.42], [42, 0.5], [68, 0.4]],
      hits: [{ from: 42, to: 46, arm: 'main', dmg: 20, kb: 11, up: 4 }],
    } },
  },
  /* round swings that start from the back foot */
  guanyu: {
    n: { t: 22, dmg: 11, armor: 4, adv: -12 }, n2: { t: 22, dmg: 11, armor: 4, adv: -12 }, s: { t: 27, dmg: 28 },
    /* the butt of the axe into the belly. He walks in as far as he has to */
    c3: { t: 22, dmg: 7, lv: 'm', from: {
      name: 'Haft Drive', total: 48, noWeak: true, chase: true, drive: [12, 20, 7], legBase: STANCE,
      legs: [[8, 14, 0, -20, 0], [13, 10, -8, -26, 0], [18, 20, -10, -24, 0], [22, 36, 0, -32, 0], [34, 34, 0, -30, 0]], dip: [[8, 6], [13, 8], [22, 14], [34, 12]],
      main: [[8, -10, 4, -3.1], [17, -18, 4, -3.14], [22, 34, 10, -3.12], [28, 33, 10, -3.1], [38, 10, 4, -2.2]],
      lean: [[8, -0.14], [17, -0.22], [22, 0.34], [34, 0.28]],
      hits: [{ from: 22, to: 26, arm: 'butt', dmg: 8, kb: 10, up: 2 }],
    } },
    /* shoulder first, the axe dragging behind */
    fa: { t: 25, dmg: 10, from: {
      name: 'Shoulder the Gate', total: 48, noWeak: true, drive: [12, 26, 5], legBase: STANCE,
      legs: [[7, 18, 0, -22, 0], [12, 16, 0, -26, 0], [16, 26, -12, -26, 0], [20, 8, 0, -30, -8], [25, 40, 0, -34, 0], [34, 36, 0, -32, 0]], dip: [[7, 10], [12, 14], [18, 10], [25, 16], [34, 12]],
      main: [[7, -8, 12, -2.6], [13, -22, 22, -3.4], [25, -30, 22, -3.5], [34, -24, 20, -3.4]],
      lean: [[7, -0.1], [12, -0.14], [18, 0.36], [25, 0.62], [34, 0.5]],
      hits: [{ from: 25, to: 29, arm: 'body', dmg: 11, kb: 4, up: 2 }],
    } },
    /* one step back and a push with the shaft */
    ba: { from: {
      name: 'Off My Land', total: 46, noWeak: true, lunge: [[10, 6.5], [22, -11]], legBase: STANCE,
      legs: [[8, 12, 0, -18, 0], [15, 24, 0, -18, 0], [22, 30, 0, -24, 0], [27, 22, -10, -34, 0], [34, 18, 0, -28, 0]], dip: [[8, 6], [22, 8], [34, 8]],
      main: [[8, 2, 2, -1.75, 24], [16, -2, 4, -1.8, 24], [22, 42, -8, -1.35, 24], [27, 41, -10, -1.3, 24], [35, 18, 2, -1.3, 10]],
      lean: [[8, -0.06], [16, -0.12], [22, 0.26], [28, -0.1], [35, -0.16]],
      hits: [{ from: 22, to: 26, arm: 'main', dmg: 9, kb: 8, up: 2 }],
    } },
    /* the blade skims the sand towards him, like a sickle */
    lp: { from: {
      name: 'Nettle Reap', total: 36, crouch: true, noWeak: true, lunge: [13, 1], legBase: STANCE,
      legs: [[7, 22, 0, -24, 0], [20, 30, 0, -28, 0], [30, 28, 0, -26, 0]], dip: [[7, 2], [14, 2], [20, 8], [30, 6]],
      main: [[7, -4, -4, -2.1], [14, -12, 0, -2.5], [17, 14, -8, -1.1], [20, 36, 26, 0.3], [25, 18, 32, 0.36], [30, 10, 24, 0.1]],
      lean: [[7, 0.02], [14, -0.1], [20, 0.36], [25, 0.2]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 7, kb: 4, up: 1, lv: 'l' }],
    } },
    /* one heavy boot, kilt flying */
    j: { from: {
      name: 'Loose Boot', total: 36, air: true, dive: [9, 6, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 8, -38, -10, -22], [8, 10, -40, -12, -24], [10, 46, -20, -18, -30], [28, 46, -18, -18, -32]],
      main: [[5, -6, -22, -2.4], [10, -18, -14, -2.9], [28, -18, -12, -2.9]],
      lean: [[5, 0.12], [8, 0.1], [10, -0.36], [28, -0.36]],
      hits: [{ from: 9, to: 28, arm: 'foot', dmg: 8, kb: 8, up: 5 }],
    } },
    /* leans back until the axe touches the sand behind him, then brings the mountain over */
    n3: { t: 38, dmg: 25, from: {
      name: 'The Falling Ben', total: 80, fin: true, noWeak: true, lunge: [34, 6], legBase: STANCE,
      legs: [[10, 14, 0, -26, 0], [24, 24, -12, -26, 0], [33, 26, -14, -26, 0], [38, 40, 0, -34, 0], [66, 38, 0, -34, 0]], dip: [[10, 4], [24, 14], [33, 16], [38, 12], [43, 20], [66, 18]],
      main: [[10, 0, -38, -1.9], [18, -24, -24, -3.2], [25, -32, 2, -4.2], [33, -31, 6, -4.35], [36, -4, -42, -2.3], [38, 32, -24, -0.5], [42, 33, 14, 0.7], [66, 30, 16, 0.75]],
      lean: [[10, -0.14], [25, -0.5], [33, -0.56], [38, 0.22], [42, 0.5], [66, 0.42]],
      hits: [{ from: 38, to: 43, arm: 'main', dmg: 25, kb: 11, up: 5 }],
    } },
    /* the shaft across his chest. He walks, they move */
    fs: { t: 35, dmg: 15, armor: 10, from: {
      name: 'Cattle Drive', total: 58, noWeak: true, drive: [22, 37, 2.8], legBase: STANCE,
      legs: [[8, 22, 0, -22, 0], [21, 22, 0, -24, 0], [25, 2, -14, -14, 0], [29, 28, 0, -28, 0], [32, 0, -12, -10, 0], [35, 34, 0, -32, 0], [48, 32, 0, -30, 0]], dip: [[8, 12], [21, 14], [28, 6], [35, 12], [48, 10]],
      main: [[8, 14, -2, -1.9, 26], [21, 8, 0, -2.2, 26], [28, 24, -4, -2.25, 26], [35, 34, -2, -2.25, 26], [48, 30, 0, -2.2, 26]],
      lean: [[8, -0.06], [21, -0.14], [28, 0.2], [35, 0.36], [48, 0.28]],
      hits: [{ from: 35, to: 39, arm: 'main', dmg: 15, kb: 9, up: 3 }],
    } },
    /* blade in the sand, one boot on it like a spade, and heave */
    la: { t: 30, dmg: 10, from: {
      name: 'Peat Spade', total: 70, noWeak: true, lunge: [25, 3], legBase: STANCE,
      legs: [[8, 16, 0, -18, 0], [14, 34, -30, -18, 0], [19, 36, -10, -18, 0], [25, 34, -8, -20, 0], [30, 24, 0, -22, 0], [34, 16, 0, -18, 0], [58, 16, 0, -18, 0]], dip: [[8, 4], [14, 2], [19, 18], [25, 20], [30, 10], [34, 0], [58, 0]],
      main: [[9, 18, 4, 1.0], [14, 16, 0, 1.0], [19, 18, 10, 0.86], [25, 16, 10, 0.84], [28, 30, 6, 0.35], [30, 34, -6, -0.2], [33, 24, -32, -1.1], [36, 8, -40, -1.8], [58, 6, -38, -1.9]],
      lean: [[9, 0.14], [14, 0.12], [19, 0.34], [25, 0.3], [30, 0.1], [35, -0.24], [58, -0.18]],
      hits: [{ from: 30, to: 34, arm: 'main', dmg: 10, kb: 1.6, up: 12, launch: true }],
    } },
    /* falls like a rock, axe head first */
    as: { from: {
      name: 'Crag Drop', total: 62, air: true, fin: true, noWeak: true, dive: [20, 5, 16], land: 36, legBase: [12, -12, -10, -6],
      legs: [[8, 16, -36, -10, -34], [19, 18, -40, -8, -38], [22, 4, -38, -20, -34], [35, 4, -38, -20, -34], [37, 30, 0, -30, 0], [54, 26, 0, -26, 0]], dip: [[35, 0], [37, 32], [54, 20]],
      main: [[8, 6, -38, -1.5], [19, -6, -40, -2.0], [22, 28, 14, 1.2], [35, 28, 14, 1.2], [37, 32, 18, 0.72], [52, 28, 16, 0.72]],
      lean: [[8, -0.12], [19, -0.26], [22, 0.6], [35, 0.6], [37, 0.6], [54, 0.36]],
      hits: [{ from: 20, to: 34, arm: 'main', dmg: 15, kb: 9, up: 4 }],
    } },
    /* a long breath of frost, one complete turn, one cut */
    rd: { t: 52, dmg: 30, from: {
      name: 'The Long Winter', total: 90, fin: true, noWeak: true, ub: true, chase: true, frost: [6, 26], turn: [27, 43], drive: [47, 54, 20], legBase: STANCE,
      legs: [[8, 18, 0, -18, 0], [25, 18, 0, -18, 0], [29, 8, 0, -8, 0], [42, 8, 0, -8, 0], [46, 16, 0, -30, 0], [49, 16, -20, -34, 0], [52, 42, 0, -42, 0], [78, 40, 0, -40, 0]], dip: [[8, 4], [25, 8], [30, 0], [42, 2], [46, 18], [52, 20], [78, 18]],
      main: [[8, 18, 6, -1.35], [24, 16, 10, -1.3], [29, 40, 2, -0.06], [42, 40, 2, -0.06], [46, -24, -10, -2.7], [48, -28, -8, -2.9], [52, 42, 8, 0.04], [57, 28, 28, 0.6], [78, 26, 28, 0.62]],
      lean: [[8, 0.12], [24, 0.2], [30, 0], [42, 0], [47, -0.36], [52, 0.46], [78, 0.4]],
      hits: [{ from: 52, to: 56, arm: 'main', dmg: 30, kb: 11, up: 4 }],
    } },
  },
  zhangfei: {
    n: { t: 17, dmg: 8 }, n2: { t: 17, dmg: 8 },
    /* a low leap with one axe out in front */
    fa: { from: {
      name: 'Wolf Bound', total: 40, noWeak: true, drive: [12, 20, 4.5], legBase: STANCE,
      legs: [[6, 18, 0, -18, 0], [11, 18, 0, -22, 0], [14, 24, -24, -34, -18], [17, 36, -18, -38, -22], [20, 38, 0, -36, -4], [28, 34, 0, -32, 0]], dip: [[6, 22], [11, 26], [14, 10], [17, 12], [20, 20], [28, 14]],
      main: [[6, -16, -20, -2.3], [11, -24, -20, -2.6], [16, 20, -30, -1.2], [20, 42, 2, 0.1], [24, 36, 16, 0.7]], off: [[6, 18, 14, -0.4], [11, 22, 10, -0.2], [16, -24, -6, 2.8], [20, -34, 4, 2.9], [27, -24, 14, 2.8]],
      lean: [[6, 0.14], [11, 0.2], [16, 0.5], [20, 0.5], [27, 0.36]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 8, kb: 4, up: 2 }],
    } },
    /* both beards reach out over them, then he leans back and hauls on them like oars */
    ba: { from: {
      name: 'Pull the Oar', total: 40, noWeak: true, lunge: [[6, 2], [17, -10]], legBase: STANCE,
      legs: [[6, 22, 0, -16, 0], [13, 24, 0, -16, 0], [17, 30, 0, -22, 0], [22, 34, -6, -22, 0], [30, 28, 0, -20, 0]], dip: [[6, 4], [13, 6], [17, 8], [22, 14], [30, 10]],
      main: [[7, 12, -30, -1.7], [13, 10, -34, -1.9], [17, 42, -14, 0.1], [21, 22, 4, 0.5], [26, -4, 14, 0.4]], off: [[7, 4, -28, -1.8], [13, 2, -32, -2.0], [17, 41, -6, 0.2], [21, 18, 10, 0.6], [26, -10, 18, 0.4]],
      lean: [[7, 0.06], [13, 0.02], [17, 0.1], [21, -0.36], [28, -0.4]],
      hits: [{ from: 17, to: 20, arm: 'main', dmg: 6, kb: 6, up: 2 }],
    } },
    /* a backhand with the blunt side of the axe */
    lp: { from: {
      name: 'Shin Splinter', total: 30, crouch: true, noWeak: true, lunge: [11, 0.8], legBase: STANCE,
      legs: [[6, 22, 0, -22, 0], [26, 24, 0, -22, 0]], dip: [[6, 2], [16, 8], [24, 4]],
      main: [[7, -4, 14, 2.6], [12, -10, 12, 2.9], [16, 40, 26, 0.42], [20, 38, 26, 0.3]], off: [[7, 18, 4, -1.0], [12, 20, 2, -1.1], [16, -20, 10, 2.6], [24, -18, 14, 2.6]],
      lean: [[7, 0.14], [12, 0.12], [16, 0.32], [22, 0.28]],
      hits: [{ from: 16, to: 20, arm: 'main', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* one flap of both arms, one axe chops */
    j: { from: {
      name: 'Gull Cut', total: 32, air: true, dive: [8, 6, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 12, -32, -4, -30], [10, 22, -20, -22, -14], [24, 22, -18, -22, -12]],
      main: [[3, 30, 12, 0.4], [7, 24, -36, -1.2], [11, 38, 16, 0.5], [24, 35, 22, 0.7]], off: [[3, -30, 14, 2.8], [7, -28, -32, -2.0], [11, -34, 10, 2.8], [24, -32, 16, 2.7]],
      lean: [[4, 0.1], [7, -0.08], [11, 0.3], [24, 0.3]],
      hits: [{ from: 8, to: 24, arm: 'main', dmg: 7, kb: 8, up: 5 }],
    } },
    /* hooks both beards over the guard, then tears it open. The tear decides the turn */
    fs: { from: {
      name: 'Shield Biter', total: 56, noWeak: true, drive: [19, 30, 4.2], legBase: STANCE,
      legs: [[8, 18, 0, -20, 0], [19, 18, 0, -24, 0], [23, 22, -16, -28, 0], [28, 36, 0, -32, 0], [44, 34, 0, -32, 0]], dip: [[8, 8], [19, 10], [28, 12], [36, 18], [44, 14]],
      main: [[8, 30, -18, -0.9], [19, 28, -20, -1.1], [28, 38, -16, -0.1], [32, 36, -10, 0.1], [36, 24, -34, -1.1], [44, 20, -34, -1.2]], off: [[8, -30, -14, -2.2], [19, -32, -16, -2.1], [28, 37, -8, 0.1], [32, 35, -2, 0.3], [36, 26, 28, 1.2], [44, 22, 30, 1.3]],
      lean: [[8, -0.1], [19, -0.16], [28, 0.34], [32, 0.36], [36, -0.04], [44, 0]],
      hits: [{ from: 28, to: 31, arm: 'main', dmg: 4, kb: 1, up: 1 }, { from: 33, to: 37, arm: 'off', dmg: 6, kb: 4, up: 2 }],
    } },
    /* arms wide, hangs a beat, both axes down */
    as: { from: {
      name: 'Mast Breaker', total: 58, air: true, fin: true, noWeak: true, dive: [16, 4, 15], land: 32, legBase: [12, -12, -10, -6],
      legs: [[8, 18, -34, -14, -34], [15, 20, -36, -18, -36], [18, 14, -28, -18, -16], [31, 14, -28, -18, -16], [33, 26, 0, -26, 0], [50, 22, 0, -22, 0]], dip: [[31, 0], [33, 28], [50, 18]],
      main: [[8, 30, -32, -0.9], [15, 32, -32, -0.9], [18, 34, 18, 0.9], [31, 34, 18, 0.9], [33, 32, 26, 0.8], [48, 30, 26, 0.8]], off: [[8, -30, -32, -2.2], [15, -32, -32, -2.2], [18, 26, 24, 1.1], [31, 26, 24, 1.1], [33, 24, 30, 0.9], [48, 22, 30, 0.9]],
      lean: [[8, -0.12], [15, -0.22], [18, 0.4], [31, 0.4], [33, 0.6], [50, 0.4]],
      hits: [{ from: 16, to: 30, arm: 'main', dmg: 13, kb: 9, up: 4 }],
    } },
    /* knocks the axes together behind his back, howls at the sky, then chops in from both sides */
    rd: { from: {
      name: 'The Last Log', total: 82, fin: true, noWeak: true, ub: true, chase: true, howl: [20, 37], drive: [39, 46, 20], legBase: STANCE,
      legs: [[6, 24, 0, -22, 0], [37, 28, 0, -28, 0], [41, 14, -18, -32, 0], [44, 40, 0, -38, 0], [70, 38, 0, -38, 0]], dip: [[6, 12], [18, 14], [24, 6], [37, 8], [44, 20], [70, 18]],
      main: [[5, -26, 12, 2.6], [8, -30, 20, 2.2], [11, -24, 8, 2.9], [14, -30, 20, 2.2], [17, -24, 10, 2.8], [23, 30, -28, -1.0], [37, 32, -30, -1.1], [40, 8, -42, -1.6], [44, 40, -4, 0.25], [48, 34, 12, 0.6], [70, 30, 16, 0.7]],
      off: [[5, -32, 4, 2.9], [8, -28, 26, 3.2], [11, -36, 2, 2.8], [14, -28, 26, 3.2], [17, -36, 4, 2.8], [23, -30, -28, -2.1], [37, -32, -30, -2.0], [40, -22, 32, 2.2], [44, 38, 18, -0.35], [48, 36, 12, -0.1], [70, 30, 18, 0]],
      lean: [[6, 0.3], [17, 0.3], [23, -0.3], [37, -0.36], [44, 0.4], [70, 0.34]],
      hits: [{ from: 44, to: 48, arm: 'main', dmg: 22, kb: 11, up: 4 }],
    } },
    c3: { t: 18, dmg: 9, lv: 'm', from: {
      name: 'Both Bite', total: 28, lunge: [[5, 3.4]],
      main: [[5, -20, 16, 2.7], [9, 34, 6, 0.0], [13, 30, 10, 0.2]],
      off: [[5, -26, 8, 2.9], [9, 31, 16, 0.2], [13, 27, 20, 0.4]],
      lean: [[5, -0.12], [9, 0.32], [13, 0.3]],
      hits: [
        { from: 8, to: 11, arm: 'main', dmg: 4, kb: 7, up: 3 },
        { from: 8, to: 11, arm: 'off', dmg: 5, kb: 8, up: 3 },
      ],
    } },
    la: { from: { ...LAUNCHER, name: 'Wall of the Fjord', lunge: [5, 4], dip: [[4, 16], [8, 8], [11, -2], [16, -2]], off: [[4, -14, 30, 1.1], [8, 25, 0, -0.6], [11, 14, -37, -1.3], [16, 11, -37, -1.35]] } },
  },
  drunkfei: {
    n: { t: 17, dmg: 7 }, n2: { t: 17, dmg: 7 }, s: { t: 16 },
    /* slips over backwards, and his leg takes theirs */
    c3: { t: 20, dmg: 8, lv: 'l', from: {
      name: 'Spilled Cup', total: 46, crouch: true, noWeak: true, lunge: [15, 5], legBase: STANCE,
      legs: [[5, 4, 0, -18, 0], [10, 22, -12, -10, 0], [15, 10, -4, -14, 0], [20, 60, -5, -8, -2], [25, 58, -5, -8, -2], [34, 26, 0, -20, 0]], dip: [[5, -16], [10, -18], [15, -2], [20, 16], [27, 16], [34, 4]],
      main: [[5, 20, -20, 0], [10, 30, -28, 0], [15, 16, -36, 0], [20, 24, -32, 0], [26, 26, -26, 0], [34, 22, 6, 0]], off: [[5, -14, -10, 0], [10, -30, -24, 0], [15, -34, -6, 0], [20, -26, 26, 0], [26, -24, 28, 0], [34, 4, 14, 0]],
      lean: [[5, 0.24], [10, 0.1], [15, -0.3], [20, -0.85], [26, -0.8], [34, 0]],
      hits: [{ from: 20, to: 25, arm: 'foot', dmg: 8, kb: 5, up: 6, trip: true }],
    } },
    /* stumbles in shoulder first, then looks round: wrong house */
    fa: { t: 21, from: {
      name: 'Wrong Door', total: 42, noWeak: true, drive: [9, 21, 5], legBase: STANCE,
      legs: [[5, 20, -14, -16, 0], [9, 4, 0, -20, 0], [13, 30, -8, -20, 0], [17, 8, 0, -30, -10], [21, 38, 0, -32, 0], [27, 32, 0, -26, 0], [34, 14, 0, -14, 0]], dip: [[5, 2], [9, 6], [21, 14], [27, 10], [34, 0]],
      main: [[5, 14, -24, 0], [9, 30, -14, 0], [14, 10, 20, 0], [21, -18, 22, 0], [26, -18, 20, 0], [31, 26, -24, 0], [37, 26, -20, 0]], off: [[5, -20, -20, 0], [9, -32, -10, 0], [14, -14, 18, 0], [21, -28, 6, 0], [26, -28, 8, 0], [31, -22, -26, 0], [37, -20, -20, 0]],
      lean: [[5, -0.2], [9, -0.1], [14, 0.4], [21, 0.74], [26, 0.7], [31, -0.14], [37, -0.1]],
      hits: [{ from: 21, to: 25, arm: 'body', dmg: 8, kb: 4, up: 2 }],
    } },
    /* lurches back with a loose backhand */
    ba: { t: 18, from: {
      name: 'Pardon Me', total: 40, noWeak: true, lunge: [[9, 5], [18, -10]], legBase: STANCE,
      legs: [[6, 8, 0, -16, 0], [13, 24, 0, -14, 0], [18, 26, 0, -20, 0], [22, 20, -14, -30, 0], [28, 12, 0, -26, 0]], dip: [[6, 2], [13, 8], [18, 6], [22, 2], [28, 8]],
      main: [[6, -4, -8, 0], [13, -16, -2, 0], [18, 43, -10, 0], [22, 30, -32, 0], [28, 10, -38, 0]], off: [[6, 14, 14, 0], [13, 16, 18, 0], [18, -22, 14, 0], [22, -34, 0, 0], [28, -32, 6, 0]],
      lean: [[6, 0.1], [13, 0.26], [18, 0.12], [22, -0.34], [28, -0.4]],
      hits: [{ from: 18, to: 21, arm: 'main', dmg: 6, kb: 6, up: 2 }],
    } },
    /* both arms swept across, as if clearing a table */
    j: { from: {
      name: 'Tablecloth', total: 36, air: true, dive: [8, 4.5, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 14, -34, 2, -32], [10, 26, -18, -6, -30], [28, 26, -14, -6, -28]],
      main: [[4, -26, -22, 0], [7, -34, -16, 0], [10, 40, 12, 0], [14, 38, 22, 0], [28, 36, 24, 0]], off: [[4, -20, -32, 0], [7, -28, -28, 0], [10, 42, 2, 0], [14, 34, 28, 0], [28, 30, 30, 0]],
      lean: [[4, -0.16], [7, -0.22], [10, 0.42], [28, 0.46]],
      hits: [{ from: 8, to: 28, arm: 'main', dmg: 7, kb: 8, up: 5 }],
    } },
    /* falls forward through four rolling punches. The last one decides the turn */
    fs: { from: {
      name: 'Everybody Dance', total: 66, noWeak: true, drive: [19, 43, 2.4], legBase: STANCE,
      legs: [[7, 22, -16, -14, 0], [13, 10, 0, -14, 0], [19, 4, 0, -22, -14], [28, 28, 0, -24, 0], [33, 8, -12, -8, 0], [38, 28, 0, -24, 0], [43, 36, 0, -32, 0], [54, 32, 0, -28, 0]], dip: [[7, 0], [13, 6], [19, 4], [28, 10], [33, 5], [38, 11], [43, 14], [54, 10]],
      main: [[7, 20, -32, 0], [13, 30, -18, 0], [20, -10, -32, 0], [28, 43, -8, 0], [31, 10, 22, 0], [34, -12, -26, 0], [38, 43, -2, 0], [41, 8, 22, 0], [54, -8, 14, 0]], off: [[7, -20, -30, 0], [13, -32, -16, 0], [20, 14, 14, 0], [28, -12, -30, 0], [33, 43, -6, 0], [36, 4, 22, 0], [39, -24, -28, 0], [43, 43, 4, 0], [48, 40, 14, 0], [54, 34, 18, 0]],
      lean: [[7, 0.1], [13, -0.24], [20, -0.3], [28, 0.28], [33, 0.34], [38, 0.4], [43, 0.54], [54, 0.4]],
      hits: [{ from: 28, to: 30, arm: 'main', dmg: 2, kb: 2, up: 1 }, { from: 33, to: 35, arm: 'off', dmg: 2, kb: 2, up: 1 }, { from: 38, to: 40, arm: 'main', dmg: 2, kb: 2, up: 1 }, { from: 43, to: 47, arm: 'off', dmg: 4, kb: 4, up: 2 }],
    } },
    /* feet first, and then he treads them like a vat of grapes */
    as: { from: {
      name: 'Grape Stomp', total: 58, air: true, fin: true, noWeak: true, dive: [16, 5, 15], land: 32, legBase: [12, -12, -10, -6],
      legs: [[5, 20, -20, -2, -34], [10, 8, -36, 14, -22], [15, 22, -36, 8, -34], [18, 27, 2, 15, 2], [31, 27, 2, 15, 2], [33, 18, 0, -8, 0], [37, 18, -26, -8, 0], [41, 18, 0, -8, -24], [45, 18, -24, -8, 0], [49, 16, 0, -10, 0]], dip: [[31, 0], [33, 24], [37, 8], [41, 10], [45, 8], [49, 8]],
      main: [[8, 26, -34, 0], [15, 30, -32, 0], [18, 28, -34, 0], [31, 28, -34, 0], [33, 34, -4, 0], [41, 34, -14, 0], [49, 30, -2, 0]], off: [[8, -26, -34, 0], [15, -30, -32, 0], [18, -28, -34, 0], [31, -28, -34, 0], [33, -34, -4, 0], [41, -34, -14, 0], [49, -20, 4, 0]],
      lean: [[8, 0.1], [15, 0.08], [18, -0.18], [31, -0.18], [33, 0.28], [37, 0.06], [41, -0.06], [45, 0.06], [49, 0]],
      hits: [{ from: 16, to: 30, arm: 'foot', dmg: 13, kb: 9, up: 4 }],
    } },
    /* two fingers up for horns, paws the sand twice, then charges head down */
    rd: { from: {
      name: 'Bull of Crete', total: 82, fin: true, noWeak: true, ub: true, chase: true, horns: [5, 60], drive: [36, 46, 20], legBase: STANCE,
      legs: [[6, 18, 0, -18, 0], [10, 18, 0, -8, -10], [14, 18, 0, -34, -2], [18, 18, 0, -8, -10], [22, 18, 0, -34, -2], [27, 18, 0, -18, 0], [35, 14, 0, -26, 0], [38, 28, -14, -26, 0], [41, 4, 0, -34, -8], [44, 40, 0, -38, 0], [70, 36, 0, -34, 0]], dip: [[6, 12], [27, 14], [35, 20], [44, 20], [70, 14]],
      main: [[6, 20, -22, 0], [35, 20, -21, 0], [44, 29, -10, 0], [56, 29, -10, 0], [70, 20, 14, 0]], off: [[6, 3, -30, 0], [35, 4, -30, 0], [44, 18, -24, 0], [56, 18, -24, 0], [70, 8, 16, 0]],
      lean: [[6, 0.4], [14, 0.46], [18, 0.4], [22, 0.46], [35, 0.34], [44, 0.92], [56, 0.8], [70, 0.4]],
      hits: [{ from: 44, to: 48, arm: 'body', dmg: 22, kb: 11, up: 4 }],
    } },
    lp: { from: { ...LOW_POKE, name: 'Dropped Coin', lunge: [3, 5], main: [[3, 6, 26, 0], [6, 36, 32, 0], [10, 33, 32, 0]] } },
    la: { from: { ...LAUNCHER, name: 'Cork Pop', lunge: [3, 7], main: [[4, 6, 34, 0], [8, 34, 2, 0], [11, 22, -38, 0], [16, 16, -41, 0]], off: [[4, 14, 16, 0], [8, -10, 14, 0], [16, -12, 14, 0]], dip: [[3, 20], [5, 22], [7, 0], [16, 0]] } },
  },
  /* sword drill with the gladius. The vine staff raps faces and toes */
  caocao: {
    n: { t: 16, dmg: 8 }, n2: { t: 16, dmg: 8 }, s: { t: 40 },
    /* down on one knee, as the back row would */
    c3: { t: 16, dmg: 7, lv: 'l', from: {
      name: 'Third Rank', total: 34, crouch: true, noWeak: true, lunge: [[11, 4]], legBase: STANCE,
      legs: [[6, 22, 0, -24, 0], [12, 24, 0, -30, 0], [16, 34, 0, -34, 0], [26, 32, 0, -34, 0]], dip: [[6, 4], [16, 10], [26, 10]],
      main: [[7, -18, 16, 0.3], [12, -22, 14, 0.3], [16, 41, 22, 0.32], [20, 39, 23, 0.34]], off: [[7, 14, 10, 0], [16, -12, 14, 0], [26, -12, 14, 0]],
      lean: [[7, 0.02], [12, -0.04], [16, 0.3], [26, 0.26]],
      hits: [{ from: 16, to: 19, arm: 'main', dmg: 7, kb: 4, up: 1 }],
    } },
    /* two stamping steps and a thrust */
    fa: { dmg: 8, from: {
      name: 'Forward March', total: 40, noWeak: true, drive: [5, 19, 2], legBase: STANCE,
      legs: [[4, 18, -26, -12, 0], [8, 22, 0, -14, 0], [11, 6, 0, -2, -2], [14, 22, -28, -16, 0], [19, 36, 0, -30, 0], [27, 34, 0, -28, 0]], dip: [[4, 0], [8, 6], [11, 0], [14, 0], [19, 10], [27, 8]],
      main: [[5, -8, 12, -0.5], [14, -20, 6, -0.04], [17, -20, 6, 0], [20, 43, 0, 0], [25, 42, 1, 0]], off: [[4, 18, 2, 0], [9, -10, 16, 0], [14, 24, -2, 0], [20, -16, 12, 0], [27, -14, 14, 0]],
      lean: [[4, -0.04], [14, -0.08], [20, 0.26], [27, 0.22]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    } },
    /* one step back, the staff across the cheek */
    ba: { dmg: 7, from: {
      name: 'Fall Back', total: 38, staff: 1, noWeak: true, lunge: [[8, 7], [16, -11]], legBase: STANCE,
      legs: [[6, 20, -10, -14, 0], [12, 22, 0, -14, 0], [17, 22, -8, -30, 0], [24, 14, 0, -26, 0]], dip: [[7, 4], [17, 4], [24, 6]],
      main: [[7, -2, 18, -1.0], [17, -14, 22, -0.8], [26, 4, 16, -1.0]], off: [[7, -22, -24, -2.7], [12, -24, -26, -2.9], [17, 42, -12, -0.1], [20, 34, 8, 0.7], [26, 14, 18, 0.9]],
      lean: [[7, 0.04], [12, 0.1], [17, -0.2], [24, -0.26]],
      hits: [{ from: 17, to: 21, arm: 'staff', dmg: 6, kb: 6, up: 2 }],
    } },
    lp: { from: {
      name: 'Toe the Line', total: 30, crouch: true, staff: 1, noWeak: true, lunge: [11, 3], legBase: STANCE,
      legs: [[6, 22, 0, -20, 0], [26, 22, 0, -20, 0]], dip: [[6, 0], [16, 8], [26, 4]],
      main: [[7, -4, 18, -1.0], [24, -4, 18, -1.0]], off: [[7, 14, -20, -1.4], [12, 12, -24, -1.7], [16, 40, 14, 0.62], [20, 38, 18, 0.7]],
      lean: [[7, 0], [12, -0.02], [16, 0.3], [22, 0.26]],
      hits: [{ from: 16, to: 20, arm: 'staff', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* a slap with the flat of the blade */
    j: { from: {
      name: 'Short Notice', total: 32, air: true, dive: [8, 4, 3], legBase: [12, -12, -10, -6],
      legs: [[6, 20, -26, -8, -10], [24, 18, -22, -14, -8]],
      main: [[4, -14, -32, -2.4], [7, -12, -34, -2.2], [10, 36, 14, 0.5], [13, 34, 20, 0.8], [24, 33, 22, 0.85]], off: [[5, 20, -4, 0], [10, -22, -2, 0], [24, -22, 0, 0]],
      lean: [[5, -0.14], [10, 0.28], [24, 0.28]],
      hits: [{ from: 8, to: 24, arm: 'main', dmg: 6, kb: 8, up: 5 }],
    } },
    /* the shoulder plate first, then the boot. The boot decides the turn */
    fs: { from: {
      name: 'Open the Gate', total: 56, noWeak: true, drive: [18, 31, 4.2], legBase: STANCE,
      legs: [[8, 20, 0, -24, 0], [18, 20, 0, -28, 0], [22, 26, -12, -30, 0], [27, 34, 0, -30, 0], [32, 18, -38, -14, 0], [36, 46, -50, -16, 0], [40, 44, -48, -16, 0], [46, 24, 0, -16, 0]],
      dip: [[8, 12], [18, 14], [28, 12], [33, 2], [40, 2], [46, 6]], lean: [[8, -0.12], [18, -0.18], [24, 0.42], [30, 0.5], [34, -0.14], [40, -0.24], [46, 0.06]],
      main: [[8, -20, 14, 2.5], [18, -24, 14, 2.6], [30, -26, 14, 2.7], [36, -16, 22, 2.2], [42, -8, 22, 1.4]], off: [[8, 8, 16, 0], [20, 10, 12, 0], [30, 6, 14, 0], [36, -16, 10, 0], [42, -12, 14, 0]],
      hits: [{ from: 28, to: 31, arm: 'body', dmg: 4, kb: 2, up: 1 }, { from: 36, to: 40, arm: 'foot', dmg: 6, kb: 6, up: 2 }],
    } },
    /* the gladius goes up like a flagpole */
    la: { from: {
      name: 'Raise the Standard', total: 60, noWeak: true, lunge: [21, 2], legBase: STANCE,
      legs: [[8, 24, 0, -22, 0], [20, 26, 0, -24, 0], [25, 18, 0, -16, 0], [28, 8, 0, -8, 0], [50, 8, 0, -8, 0]], dip: [[8, 20], [20, 24], [25, 2], [28, -3], [50, -3]],
      main: [[9, -6, 26, 1.2], [20, -10, 26, 1.3], [24, 32, 2, -0.5], [27, 16, -38, -1.5], [30, 12, -42, -1.57], [50, 12, -42, -1.57]], off: [[9, 10, 16, 0], [20, 8, 18, 0], [26, 8, -2, 0], [29, -12, 14, 0], [50, -12, 14, 0]],
      lean: [[9, 0.3], [20, 0.36], [25, 0.08], [28, -0.06], [50, -0.06]],
      hits: [{ from: 24, to: 28, arm: 'main', dmg: 8, kb: 1.6, up: 12, launch: true }],
    } },
    /* point down, both hands on the hilt, like a nail in a door */
    as: { from: {
      name: 'Nail the Notice', total: 58, air: true, fin: true, noWeak: true, dive: [16, 3, 15], land: 32, legBase: [12, -12, -10, -6],
      legs: [[8, 14, -30, -4, -34], [15, 14, -36, -8, -36], [31, 14, -34, -10, -34], [33, 24, 0, -24, 0], [50, 20, 0, -20, 0]], dip: [[31, 0], [33, 26], [37, 20], [40, 26], [50, 16]],
      main: [[8, 12, -36, 1.5], [15, 12, -40, 1.57], [18, 22, 22, 1.5], [31, 22, 22, 1.5], [33, 26, 22, 1.45], [37, 26, 18, 1.45], [40, 26, 24, 1.45], [48, 26, 22, 1.4]], off: [[8, 8, -38, 0], [15, 8, -42, 0], [18, 20, 16, 0], [31, 20, 16, 0], [33, 24, 14, 0], [37, 22, -14, 0], [40, 25, 16, 0], [48, 22, 14, 0]],
      lean: [[8, -0.16], [15, -0.2], [18, 0.24], [31, 0.24], [33, 0.44], [50, 0.3]],
      hits: [{ from: 16, to: 30, arm: 'main', dmg: 12, kb: 9, up: 4 }],
    } },
    /* to attention with a fist on the chest, the blade comes down level, one step, one thrust */
    rd: { from: {
      name: 'Final Order', total: 82, fin: true, noWeak: true, ub: true, chase: true, drive: [39, 46, 20], legBase: STANCE,
      legs: [[6, 5, 0, -5, 0], [18, 5, 0, -5, 0], [24, 22, 0, -24, 0], [38, 22, 0, -28, 0], [41, 14, -20, -32, 0], [44, 42, 0, -42, 0], [70, 40, 0, -40, 0]], dip: [[6, -3], [18, -3], [24, 10], [38, 14], [44, 20], [70, 18]],
      main: [[6, 16, 4, -1.57], [18, 16, 2, -1.57], [24, -26, -6, 0], [38, -32, -6, 0], [44, 43, 2, 0], [50, 42, 4, 0.02], [70, 38, 10, 0.2]], off: [[6, 18, 8, 0], [10, 8, 12, 0], [18, 8, 12, 0], [24, 38, -8, 0], [38, 40, -8, 0], [44, -26, -2, 0], [70, -24, 4, 0]],
      lean: [[6, -0.08], [18, -0.08], [24, -0.1], [38, -0.2], [44, 0.42], [70, 0.36]],
      hits: [{ from: 44, to: 48, arm: 'main', dmg: 22, kb: 11, up: 4 }],
    } },
  },
  zhaoyun: {
    n: { t: 14, dmg: 6 }, n2: { t: 14, dmg: 6 },
    /* slides in on one knee, under anything high, and slices on the way past */
    fa: { t: 19, from: {
      name: 'Dune Runner', total: 38, crouch: true, noWeak: true, drive: [8, 21, 4], legBase: STANCE,
      legs: [[4, 22, -10, -20, 0], [8, 36, 0, -24, -2], [24, 40, 0, -30, -2], [32, 24, 0, -20, 0]], dip: [[5, 2], [9, 12], [24, 12], [32, 2]],
      main: [[6, 2, -10, -2.6], [14, -14, -16, -3.0], [19, 40, 0, 0.05], [23, 28, 22, 1.1], [28, 2, 26, 1.9]], off: [[6, 34, -10, 0], [14, 38, -12, 0], [19, -18, -12, 0], [28, -26, -6, 0]],
      lean: [[6, -0.24], [15, -0.3], [19, 0.1], [26, 0.04]],
      hits: [{ from: 19, to: 23, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    } },
    /* a skip back on light feet. The blade flashes where his chest was */
    ba: { from: {
      name: 'Heat Shimmer', total: 38, noWeak: true, lunge: [[5, 2], [15, -11]], legBase: STANCE,
      legs: [[6, 12, 0, -10, 0], [12, 14, 0, -12, 0], [16, 24, -18, -14, -8], [20, 18, -20, -24, -10], [25, 18, 0, -18, 0]], dip: [[6, 6], [12, 10], [16, 0], [20, -2], [25, 6]],
      main: [[6, 6, 18, 2.4], [12, -2, 16, 2.8], [16, 42, -16, -0.2], [19, 30, -32, -1.2], [26, 16, -14, -1.2]], off: [[6, 30, -4, 0], [12, 32, -6, 0], [16, -16, 6, 0], [22, 26, -2, 0]],
      lean: [[6, 0.1], [12, 0.12], [16, -0.1], [20, -0.22], [26, -0.1]],
      hits: [{ from: 16, to: 19, arm: 'main', dmg: 6, kb: 6, up: 2 }],
    } },
    /* the arm sways back like a snake, then darts */
    lp: { from: {
      name: 'Asp Bite', total: 28, crouch: true, noWeak: true, lunge: [10, 2], legBase: STANCE,
      legs: [[5, 24, 0, -18, 0], [11, 18, 0, -24, 0], [15, 30, 0, -28, 0], [23, 28, 0, -26, 0]], dip: [[5, 2], [15, 8], [23, 4]],
      main: [[5, 12, -8, -0.6], [8, 4, -14, 0.2], [11, 8, -4, 0.7], [15, 41, 22, 0.5], [18, 39, 23, 0.5], [21, 18, 4, -0.2]], off: [[5, 26, -2, 0], [11, 24, 4, 0], [15, -18, -4, 0], [23, -12, 4, 0]],
      lean: [[5, 0], [11, -0.06], [15, 0.36], [19, 0.3]],
      hits: [{ from: 15, to: 18, arm: 'main', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* both arms open like wings, one wide sweep */
    j: { from: {
      name: 'Ibis Wing', total: 36, air: true, dive: [7, 4, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 20, -30, -6, -6], [10, 26, -22, -26, -4], [24, 24, -20, -28, -4]],
      main: [[3, -28, -4, 3.0], [6, -22, -34, -2.2], [10, 40, 8, 0.4], [13, 36, 20, 0.8], [24, 34, 24, 0.9]], off: [[3, 30, -8, 0], [6, 34, -22, 0], [10, -38, -14, 0], [24, -38, -16, 0]],
      lean: [[4, -0.1], [6, -0.12], [10, 0.36], [24, 0.36]],
      hits: [{ from: 7, to: 28, arm: 'main', dmg: 6, kb: 8, up: 5 }],
    } },
    /* the hook catches the edge of the guard and hauls it down. A push of less than nothing: they come closer */
    fs: { from: {
      name: 'Ferryman\'s Hook', total: 48, noWeak: true, drive: [16, 25, 5.4], legBase: STANCE,
      legs: [[7, 10, 0, -14, 0], [16, 10, 0, -16, 0], [20, 22, -16, -24, 0], [24, 38, 0, -30, 0], [30, 34, 0, -26, 0], [40, 30, 0, -24, 0]], dip: [[7, 2], [16, 4], [24, 10], [30, 24], [40, 18]],
      main: [[7, -10, -32, -2.2], [16, -14, -34, -2.4], [24, 42, -14, 0.1], [26, 41, -10, 0.3], [31, 16, 20, 1.2], [40, 12, 22, 1.3]], off: [[7, 32, -8, 0], [16, 36, -10, 0], [24, 30, -4, 0], [31, 8, 20, 0], [40, 6, 20, 0]],
      lean: [[7, -0.14], [16, -0.2], [24, 0.4], [30, -0.12], [40, -0.06]],
      hits: [{ from: 24, to: 28, arm: 'main', dmg: 9, kb: -5, up: 1 }],
    } },
    /* scoops them up with a wave of sand */
    la: { from: {
      name: 'Rising Nile', total: 58, noWeak: true, sand: true, lunge: [18, 3], legBase: STANCE,
      legs: [[7, 28, 0, -20, 0], [18, 30, 0, -24, 0], [23, 18, 0, -14, 0], [27, 10, 0, -10, -4], [46, 10, 0, -10, 0]], dip: [[7, 26], [18, 30], [23, 6], [27, -3], [46, -2]],
      main: [[7, -20, 24, 2.4], [18, -26, 20, 2.6], [22, 30, 8, 0], [25, 30, -26, -1.1], [28, 14, -42, -1.7], [46, 12, -42, -1.7]], off: [[7, 26, 6, 0], [18, 28, 8, 0], [23, 4, 8, 0], [28, -26, -2, 0], [46, -26, 0, 0]],
      lean: [[7, 0.26], [18, 0.32], [22, 0.16], [27, -0.2], [46, -0.16]],
      hits: [{ from: 22, to: 26, arm: 'main', dmg: 7, kb: 1.6, up: 12, launch: true }],
    } },
    /* folds his arms, then a steep slant down on them */
    as: { from: {
      name: 'Falcon Stoop', total: 56, air: true, fin: true, noWeak: true, dive: [14, 7.5, 13], land: 30, legBase: [12, -12, -10, -6],
      legs: [[7, 10, -30, 0, -32], [13, 8, -34, -2, -34], [16, -14, -10, -24, -14], [29, -14, -10, -24, -14], [31, 30, 0, -30, 0], [48, 24, 0, -24, 0]], dip: [[29, 0], [31, 28], [48, 18]],
      main: [[7, 14, 6, -1.9], [13, 12, 4, -2.0], [16, 38, 20, 0.6], [29, 38, 20, 0.6], [31, 36, 26, 0.65], [46, 32, 26, 0.7]], off: [[7, 10, 8, 0], [13, 8, 8, 0], [16, -32, -20, 0], [29, -32, -20, 0], [31, -30, -10, 0], [46, -24, 2, 0]],
      lean: [[7, -0.1], [13, -0.16], [16, 0.66], [29, 0.66], [31, 0.5], [48, 0.34]],
      hits: [{ from: 14, to: 28, arm: 'main', dmg: 10, kb: 9, up: 4 }],
    } },
    /* blade and open palm held out level like a pair of scales. The scales tip, and that is the verdict */
    rd: { from: {
      name: 'Weighing of the Heart', total: 80, fin: true, noWeak: true, ub: true, chase: true, drive: [37, 44, 20], legBase: STANCE,
      legs: [[7, 5, 0, -5, 0], [35, 5, 0, -5, 0], [39, 14, -20, -24, 0], [42, 42, 0, -40, 0], [68, 40, 0, -38, 0]], dip: [[7, -3], [35, -3], [42, 20], [68, 18]],
      main: [[7, -42, -4, -3.14], [13, -42, 2, -3.14], [18, -42, -5, -3.14], [26, -42, -2, -3.14], [34, -36, -24, -2.7], [37, -34, -26, -2.7], [42, 42, 4, 0.05], [46, 26, 28, 1.1], [68, 22, 28, 1.2]],
      off: [[7, 42, -4, 0], [13, 42, -10, 0], [18, 42, -3, 0], [26, 42, -6, 0], [34, 36, 24, 0], [37, 34, 26, 0], [42, -26, -6, 0], [68, -24, 0, 0]],
      lean: [[7, 0], [26, 0], [34, 0.1], [37, 0.06], [42, 0.42], [68, 0.34]],
      hits: [{ from: 42, to: 46, arm: 'main', dmg: 20, kb: 11, up: 4 }],
    } },
    c3: { t: 16, dmg: 10, lv: 'l', from: {
      name: 'Sunset', total: 24, crouch: true, lunge: [[4, 3]],
      main: [[4, 14, -14, -1.1], [8, 33, 30, 0.45], [12, 16, 36, 0.9]],
      off: [[4, 18, 8, 0], [8, -16, 6, 0], [12, -18, 8, 0]],
      lean: [[4, 0.05], [8, 0.36], [12, 0.3]],
      hits: [{ from: 6, to: 10, arm: 'main', dmg: 10, kb: 4, up: 1 }],
    } },
  },
  /* straight lines, right angles and a dead stop between positions. The shaft is weak up close */
  lubu: {
    n: { t: 21, dmg: 10 }, n2: { t: 21, dmg: 10 },
    /* a parade-ground kick: marches up and puts them back at arm's length */
    c3: { t: 22, dmg: 9, lv: 'm', from: {
      name: 'Chime', total: 48, noWeak: true, chase: true, drive: [6, 17, 9], legBase: STANCE,
      legs: [[5, 14, -24, -10, 0], [9, 20, 0, -14, 0], [13, 4, 0, -16, 0], [18, 14, -38, -6, 0], [22, 54, -56, -6, 0], [29, 54, -56, -6, 0], [35, 14, 0, -8, 0]], dip: [[5, -2], [13, 0], [22, 0], [35, 0]],
      main: [[6, 18, 4, -1.57], [35, 18, 4, -1.57]],
      lean: [[6, 0], [18, -0.04], [22, -0.2], [29, -0.2], [35, 0]],
      hits: [{ from: 22, to: 26, arm: 'foot', dmg: 9, kb: 13, up: 2 }],
    } },
    /* three exact steps and a thrust */
    fa: { from: {
      name: 'Sentry Round', total: 46, noWeak: true, drive: [3, 20, 2], legBase: STANCE,
      legs: [[3, 18, -18, -8, 0], [6, 20, 0, -8, 0], [9, 4, 0, 8, -18], [12, -8, 0, 18, 0], [15, 10, -20, 4, 0], [19, 30, 0, -14, 0], [24, 34, 0, -20, 0], [36, 34, 0, -20, 0]], dip: [[4, -2], [19, 0], [24, 6], [36, 6]],
      main: [[4, 4, 0, -0.5], [8, -12, -22, 0.2], [19, -18, -24, 0.24], [24, 39, 10, 0.16], [32, 39, 10, 0.16]],
      lean: [[4, 0], [19, -0.04], [24, 0.2], [34, 0.18]],
      hits: [{ from: 24, to: 28, arm: 'main', dmg: 11, kb: 4, up: 2 }],
    } },
    /* one step back, and the shaft comes down like a barrier */
    ba: { from: {
      name: 'State Your Business', total: 46, noWeak: true, lunge: [[10, 3], [22, -11]], legBase: STANCE,
      legs: [[7, 8, 0, -8, 0], [17, 10, 0, -8, 0], [22, 14, 0, -16, 0], [26, 8, -10, -26, 0], [31, 10, 0, -16, 0]], dip: [[7, -2], [22, 2], [31, 0]],
      main: [[7, 24, -8, -1.57, 22], [17, 24, -12, -1.65, 22], [21, 38, -10, -0.6, 22], [23, 40, -8, 0, 22], [32, 40, -8, 0, 22]],
      lean: [[7, 0], [17, -0.04], [22, 0.06], [32, -0.04]],
      hits: [{ from: 22, to: 26, arm: 'main', dmg: 9, kb: 7, up: 2 }],
    } },
    /* the hook snicks an ankle */
    lp: { from: {
      name: 'Low Toll', total: 36, crouch: true, noWeak: true, lunge: [13, 1], legBase: STANCE,
      legs: [[7, 22, 0, -22, 0], [32, 22, 0, -22, 0]], dip: [[7, 2], [20, 8], [30, 4]],
      main: [[7, 10, -4, 0.3, 12], [15, 2, -6, 0.4, 12], [20, 38, 22, 0.26, 12], [22, 36, 24, 0.28, 12], [25, 16, 24, 0.3, 12], [30, 14, 22, 0.3, 12]],
      lean: [[7, 0], [15, 0], [20, 0.26], [25, 0.06]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 7, kb: 4, up: 1, lv: 'l' }],
    } },
    /* a stiff kick with a clank */
    j: { from: {
      name: 'Cowbell', total: 36, air: true, dive: [9, 6, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 10, -20, 4, -10], [8, 10, -22, 4, -10], [10, 50, -22, 0, 2], [28, 50, -20, 0, 2]],
      main: [[5, 16, -2, -1.57], [28, 16, -2, -1.57]],
      lean: [[5, 0], [8, 0], [10, -0.2], [28, -0.2]],
      hits: [{ from: 9, to: 28, arm: 'foot', dmg: 8, kb: 8, up: 5 }],
    } },
    /* up to twelve o'clock, stop, then down */
    n3: { t: 36, dmg: 22, from: {
      name: 'Twelfth Bell', total: 78, fin: true, noWeak: true, lunge: [31, 5], legBase: STANCE,
      legs: [[7, 5, 0, -5, 0], [30, 5, 0, -5, 0], [33, 18, -16, -10, 0], [36, 34, 0, -20, 0], [64, 34, 0, -20, 0]], dip: [[7, -3], [30, -3], [36, 8], [40, 12], [64, 12]],
      main: [[6, 14, -10, -1.57], [10, 14, -24, -1.57], [15, 8, -42, -1.57], [32, 8, -42, -1.62], [36, 37, -16, -0.2], [39, 36, 2, 0.35], [64, 36, 2, 0.35]],
      lean: [[7, 0], [32, -0.06], [36, 0.2], [40, 0.28], [64, 0.26]],
      hits: [{ from: 36, to: 41, arm: 'main', dmg: 22, kb: 11, up: 5 }],
    } },
    /* the shaft goes into the guard like the bar of a gate. Everyone pays */
    fs: { from: {
      name: 'Toll Gate', total: 58, noWeak: true, drive: [22, 35, 4.6], legBase: STANCE,
      legs: [[7, 8, 0, -12, 0], [21, 8, 0, -14, 0], [25, 18, -18, -10, 0], [29, 20, 0, -20, 0], [32, 22, -12, -20, 0], [34, 36, 0, -24, 0], [48, 34, 0, -24, 0]], dip: [[7, 0], [21, 2], [34, 10], [48, 8]],
      main: [[7, 4, 6, -1.57, 30], [21, -4, 6, -1.57, 30], [30, 6, 2, -1.1, 30], [34, 40, -4, -1.1, 30], [46, 39, -4, -1.1, 30]],
      lean: [[7, 0], [21, -0.1], [30, 0.06], [34, 0.26], [46, 0.22]],
      hits: [{ from: 34, to: 38, arm: 'main', dmg: 13, kb: 9, up: 3 }],
    } },
    /* the hook catches and hoists, straight up */
    la: { from: {
      name: 'Alpine Lift', total: 70, noWeak: true, lunge: [23, 3], legBase: STANCE,
      legs: [[8, 24, 0, -20, 0], [23, 26, 0, -22, 0], [29, 14, 0, -14, 0], [33, 6, 0, -6, 0], [54, 6, 0, -6, 0]], dip: [[8, 22], [23, 24], [29, 4], [33, -3], [54, -3]],
      main: [[8, 10, 12, 0.5, 10], [17, 24, 14, 0.36, 10], [23, 22, 14, 0.36, 10], [29, 36, 8, 0.15, 10], [31, 30, -18, -0.7, 10], [34, 14, -40, -1.5, 10], [54, 14, -40, -1.5, 10]],
      lean: [[8, 0.16], [23, 0.2], [29, 0.08], [34, -0.04], [54, -0.04]],
      hits: [{ from: 29, to: 33, arm: 'main', dmg: 10, kb: 1.6, up: 12, launch: true }],
    } },
    /* flat against the shaft, point down, sliding down it as he lands */
    as: { from: {
      name: 'North Face', total: 62, air: true, fin: true, noWeak: true, dive: [20, 9, 15], land: 36, legBase: [12, -12, -10, -6],
      legs: [[8, 16, -20, 6, -24], [19, 18, -16, 10, -22], [35, 18, -16, 10, -22], [38, 28, 0, -6, 0], [54, 20, 0, -12, 0]], dip: [[35, 0], [38, 26], [44, 28], [54, 10]],
      main: [[8, 16, -20, -1.5, 10], [14, 20, -26, 0, 20], [19, 22, -30, 1.45, 20], [22, 22, -12, 1.5, 10], [35, 22, -12, 1.5, 10], [38, 26, -22, 1.5, 10], [46, 26, -22, 1.5, 10]],
      lean: [[8, 0], [19, 0.04], [35, 0.04], [38, 0.08], [54, 0.04]],
      hits: [{ from: 20, to: 34, arm: 'main', dmg: 15, kb: 9, up: 4 }],
    } },
    /* the halberd hangs like a pendulum: tick, tock, and then all the way round */
    rd: { from: {
      name: 'Last Chime', total: 89, fin: true, noWeak: true, ub: true, chase: true, drive: [46, 53, 20], legBase: STANCE,
      legs: [[6, 6, 0, -6, 0], [45, 6, 0, -8, 0], [48, 16, -20, -24, 0], [51, 42, 0, -34, 0], [77, 40, 0, -34, 0]], dip: [[6, -3], [44, -3], [51, 18], [77, 16]],
      main: [[5, 24, -34, 0.6], [8, 24, -36, 1.0], [10, 24, -36, 1.0], [15, 24, -36, 2.1], [17, 24, -36, 2.1], [22, 24, -36, 1.0], [24, 24, -36, 1.0], [30, 20, -36, 2.4], [36, -4, -40, 3.3], [45, -16, -36, 3.9], [51, 42, 4, 6.32], [56, 36, 16, 6.7], [77, 34, 18, 6.72]],
      lean: [[6, 0], [30, 0], [45, -0.16], [51, 0.4], [77, 0.34]],
      hits: [{ from: 51, to: 55, arm: 'main', dmg: 26, kb: 11, up: 4 }],
    } },
  },
  /* limb: the bow is held so that one end of it points where he swings. stab: an arrow in his fist */
  huangzhong: {
    n: { t: 17, dmg: 7 }, n2: { t: 17, dmg: 7, adv: -10 },
    /* snaps an arrow off after them. They are free by then: it can be ducked or blocked */
    c3: { t: 24, from: {
      name: 'Quick Loose', total: 46, shotLv: 'h', fire: 24, arrow: { dmg: 7, speed: 13, life: 60, vy: -0.15 }, legBase: STANCE,
      legs: [[7, 18, 0, -20, 0], [24, 20, 0, -24, 0], [38, 18, 0, -20, 0]], dip: [[7, 4], [24, 8], [38, 4]],
      main: [[7, 26, 0, 0], [13, 36, -6, 0], [24, 37, -6, 0], [30, 34, -2, 0]], off: [[5, -10, -18, 0], [8, -12, -22, 0], [14, 30, -6, 0], [21, 0, -8, 0], [24, -2, -8, 0], [27, -20, -10, 0], [38, 0, 8, 0]],
      lean: [[7, 0.04], [14, 0], [24, -0.14], [30, -0.04]],
      hits: [],
    } },
    /* two quick steps and a jab with the arrow */
    fa: { from: {
      name: 'Short Draw', total: 40, noWeak: true, stab: true, drive: [6, 19, 2.8], legBase: STANCE,
      legs: [[5, 16, -10, -16, 0], [9, 26, 0, -22, 0], [13, 4, 0, -12, -8], [20, 36, 0, -32, 0], [29, 30, 0, -26, 0]], dip: [[5, 4], [9, 8], [13, 6], [20, 14], [29, 8]],
      main: [[5, 26, 2, -0.3], [14, 28, 0, -0.3], [20, -22, 4, -0.5], [28, -18, 6, -0.4]], off: [[5, -8, -18, -1.2], [10, -18, -4, 0.1], [16, -20, 2, 0], [20, 43, 2, 0.04], [24, 41, 4, 0.06], [30, 16, 10, 0.2]],
      lean: [[5, 0.1], [14, 0.06], [20, 0.4], [28, 0.28]],
      hits: [{ from: 20, to: 24, arm: 'staff', dmg: 7, kb: 4, up: 2 }],
    } },
    /* a hop back, swatting with the bow */
    ba: { from: {
      name: 'Mind the Gap', total: 40, noWeak: true, limb: true, lunge: [[6, 1], [16, -11]], legBase: STANCE,
      legs: [[6, 18, 0, -16, 0], [12, 20, 0, -16, 0], [17, 24, -16, -12, -22], [22, 14, -22, -24, -14], [28, 20, 0, -20, 0]], dip: [[6, 10], [12, 16], [17, 0], [22, -4], [28, 12]],
      main: [[6, -6, -20, -2.4], [12, -10, -22, -2.7], [17, 36, -14, -0.1], [20, 30, 10, 0.8], [28, 20, 10, 0.6]], off: [[6, 12, 8, 0], [17, -22, 4, 0], [28, -8, 14, 0]],
      lean: [[6, 0.08], [12, 0.14], [17, -0.08], [22, -0.28], [28, 0]],
      hits: [{ from: 17, to: 20, arm: 'main', dmg: 6, kb: 6, up: 2 }],
    } },
    /* stabs an arrow at their foot, as if pegging down a tent */
    lp: { from: {
      name: 'Tent Peg', total: 30, crouch: true, noWeak: true, stab: true, lunge: [11, 3], legBase: STANCE,
      legs: [[6, 22, 0, -22, 0], [16, 30, 0, -26, 0], [26, 26, 0, -24, 0]], dip: [[6, 0], [16, 10], [26, 4]],
      main: [[6, 10, 4, -0.6], [16, -18, 6, -0.8], [26, 0, 6, -0.5]], off: [[6, 12, -28, 0.9], [12, 12, -34, 0.9], [16, 36, 20, 0.8], [20, 35, 21, 0.8], [24, 24, 6, 0.6]],
      lean: [[6, 0], [12, -0.06], [16, 0.4], [22, 0.3]],
      hits: [{ from: 16, to: 20, arm: 'staff', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* a peck with the tip of the bow */
    j: { from: {
      name: 'Magpie', total: 34, air: true, limb: true, dive: [8, 5, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 12, -30, 0, -28], [10, 2, -24, -16, -16], [26, 2, -22, -18, -14]],
      main: [[4, 8, -28, -0.6], [7, 4, -30, 0.2], [10, 32, 10, 0.8], [26, 31, 14, 0.85]], off: [[5, -24, -20, 0], [10, -32, -10, 0], [26, -32, -12, 0]],
      lean: [[4, -0.06], [7, -0.1], [10, 0.4], [26, 0.42]],
      hits: [{ from: 8, to: 26, arm: 'main', dmg: 6, kb: 8, up: 5 }],
    } },
    /* both hands on one end, and the whole bow comes down like a branch */
    n3: { from: {
      name: 'Yew Tree', total: 64, fin: true, noWeak: true, limb: true, lunge: [26, 6], legBase: STANCE,
      legs: [[8, 10, 0, -16, 0], [24, 12, -8, -20, 0], [30, 36, 0, -30, 0], [54, 32, 0, -28, 0]], dip: [[8, 2], [24, 0], [30, 10], [34, 18], [54, 14]],
      main: [[8, 0, -38, -1.7], [17, -8, -38, -2.1], [25, -10, -38, -2.3], [30, 36, -12, -0.1], [34, 33, 14, 0.7], [54, 30, 14, 0.7]], off: [[8, -4, -32, 0], [25, -12, -32, 0], [30, 28, -8, 0], [34, 25, 12, 0], [54, 22, 12, 0]],
      lean: [[8, -0.12], [25, -0.3], [30, 0.28], [34, 0.44], [54, 0.36]],
      hits: [{ from: 30, to: 35, arm: 'main', dmg: 18, kb: 10, up: 5 }],
    } },
    /* the bow held across, and out they go */
    fs: { from: {
      name: 'Closing Time', total: 52, noWeak: true, drive: [17, 29, 5], legBase: STANCE,
      legs: [[7, 18, 0, -20, 0], [16, 18, 0, -22, 0], [20, 4, -12, -14, 0], [24, 26, 0, -24, -6], [28, 36, 0, -32, 0], [42, 34, 0, -30, 0]], dip: [[7, 8], [16, 10], [28, 14], [42, 10]],
      main: [[7, 14, -14, 0], [16, 8, -12, 0], [28, 41, -12, 0], [42, 38, -10, 0]], off: [[7, 10, 12, 0], [16, 4, 14, 0], [28, 38, 12, 0], [42, 34, 12, 0]],
      lean: [[7, -0.1], [16, -0.16], [28, 0.36], [42, 0.28]],
      hits: [{ from: 28, to: 33, arm: 'fist', dmg: 10, kb: 14, up: 0 }],
    } },
    /* the tip of the bow flicks up under the chin */
    la: { from: {
      name: 'Hat Off', total: 60, noWeak: true, limb: true, lunge: [18, 2], legBase: STANCE,
      legs: [[7, 24, 0, -20, 0], [19, 26, 0, -22, 0], [24, 18, 0, -16, 0], [28, 8, 0, -12, -4], [48, 8, 0, -10, 0]], dip: [[7, 22], [19, 26], [24, 6], [28, -3], [48, -2]],
      main: [[7, 2, 26, 1.1], [19, -2, 28, 1.2], [24, 29, 10, 0], [27, 22, -32, -1.2], [31, 16, -40, -1.5], [48, 14, -40, -1.5]], off: [[7, -10, 12, 0], [19, -14, 10, 0], [26, -14, 14, 0], [34, 10, -30, 0], [48, 10, -30, 0]],
      lean: [[7, 0.28], [19, 0.34], [24, 0.1], [28, -0.16], [48, -0.12]],
      hits: [{ from: 24, to: 28, arm: 'main', dmg: 8, kb: 1.6, up: 12, launch: true }],
    } },
    /* looses an arrow down past his boots. He does not dive, the arrow does */
    as: { from: {
      name: 'Rookfall', total: 58, air: true, fin: true, shotLv: 'o', fire: 16, aim: 1.0, arrow: { dmg: 12, speed: 16, life: 60, down: true }, land: 32, legBase: [12, -12, -10, -6],
      legs: [[7, 2, -38, -14, -30], [16, -2, -40, -18, -32], [31, 10, -30, -14, -20], [33, 24, 0, -24, 0], [50, 20, 0, -20, 0]], dip: [[31, 0], [33, 24], [50, 14]],
      main: [[6, 24, 10, 0.6], [10, 24, 30, 1.0], [16, 24, 30, 1.0], [22, 22, 26, 0.6], [33, 24, 4, 0]], off: [[6, -14, -20, 0], [10, 10, 10, 0], [14, -4, -12, 0], [16, -6, -14, 0], [20, -24, -26, 0], [33, -10, 10, 0]],
      lean: [[6, 0.16], [10, 0.3], [16, 0.32], [24, 0.1], [33, 0.36], [50, 0.2]],
      hits: [],
    } },
    /* rummages for that one arrow, kisses it, and draws to the ear. It crosses in a blink, at belt height, so ducking does not help */
    rd: { from: {
      name: 'Old Grudge', total: 82, fin: true, noWeak: true, ub: true, shoots: true, stab: [12, 24], nock: 24, kiss: [16, 30], legBase: STANCE,
      legs: [[7, 10, 0, -14, 0], [21, 10, 0, -14, 0], [28, 28, 0, -30, 0], [70, 28, 0, -30, 0]], dip: [[7, 2], [21, 2], [28, 22], [70, 22]],
      main: [[6, 18, 22, 0.1], [20, 18, 22, 0.1], [26, 35, 6, 0], [44, 36, 4, 0], [70, 34, 8, 0]], off: [[4, -16, -18, -2.2], [7, -20, -12, -2.2], [9, -14, -20, -2.2], [11, -20, -12, -2.2], [13, -10, -26, -1.4], [17, 16, -16, -0.5], [20, 16, -16, -0.5], [24, 32, 6, 0], [30, 0, 2, 0], [44, -5, 2, 0], [46, -22, -2, 0], [70, -12, 8, 0]],
      lean: [[7, -0.08], [12, -0.1], [18, 0.06], [28, -0.1], [44, -0.18], [50, -0.02], [70, 0]],
      hits: [{ from: 44, to: 48, arm: 'arrow', dmg: 22, kb: 10, up: 4 }],
    } },
  },
  /* everything on skates: long glides, one knee always bent */
  enforcer: {
    n: { t: 20, dmg: 9 }, n2: { t: 20, dmg: 9 }, s: { t: 25 },
    /* glides in alongside and hooks a skate round the heel */
    c3: { t: 24, dmg: 9, lv: 'l', from: {
      name: 'Slew Foot', total: 50, crouch: true, noWeak: true, chase: true, drive: [10, 20, 6], legBase: STANCE,
      legs: [[8, 10, 0, -22, 0], [14, -14, -12, -8, 0], [20, 24, -30, -10, 0], [24, 60, -5, -10, 0], [28, 46, -2, -10, 0], [36, 26, 0, -16, 0]], dip: [[8, 4], [14, -4], [20, -6], [24, 8], [36, 4]],
      main: [[8, 10, 2, 0.8], [14, 2, -14, 1.5], [20, -18, -2, 2.4], [24, -22, 0, 2.6], [30, -14, -12, 2.1], [36, 8, 0, 0.9]],
      lean: [[8, 0.2], [14, 0.1], [20, -0.2], [24, -0.5], [30, -0.4], [38, 0]],
      hits: [{ from: 24, to: 28, arm: 'foot', dmg: 9, kb: 5, up: 6, trip: true }],
    } },
    /* two long glides, stick first */
    fa: { from: {
      name: 'Forecheck', total: 46, noWeak: true, drive: [8, 20, 1.4], legBase: STANCE,
      legs: [[5, 20, 0, -30, 0], [10, 26, 0, -42, -10], [14, 4, 0, -10, 0], [18, 24, 0, -44, -12], [24, 36, 0, -36, 0], [34, 30, 0, -28, 0]], dip: [[5, 12], [10, 14], [14, 8], [18, 16], [24, 18], [34, 12]],
      main: [[6, 12, 18, 0.72, 16], [18, -2, 16, 0.5, 16], [24, 40, 8, 0.22, 16], [29, 39, 10, 0.26, 16], [36, 20, 18, 0.6, 8]],
      lean: [[5, 0.2], [18, 0.26], [24, 0.46], [34, 0.3]],
      hits: [{ from: 24, to: 28, arm: 'main', dmg: 11, kb: 4, up: 2 }],
    } },
    /* glides backwards while one hand jabs the stick out */
    ba: { from: {
      name: 'Poke Check', total: 46, offPunch: true, noWeak: true, lunge: [[8, 2], [22, -11]], legBase: STANCE,
      legs: [[8, 18, 0, -20, 0], [17, 18, 0, -22, 0], [22, 26, 0, -22, 0], [28, 30, -8, -20, 0], [36, 18, 0, -18, 0]], dip: [[8, 8], [17, 12], [22, 10], [28, 14], [36, 8]],
      main: [[8, -4, 14, 0.3], [17, -18, 4, -0.05], [22, 43, -8, -0.12], [26, 42, -8, -0.1], [34, 14, 16, 0.6]], off: [[8, 10, 14, 0], [17, 16, 8, 0], [22, -30, -8, 0], [28, -30, -6, 0], [36, -6, 14, 0]],
      lean: [[8, 0.14], [17, 0.06], [22, 0.2], [28, -0.06], [36, 0]],
      hits: [{ from: 22, to: 25, arm: 'main', dmg: 9, kb: 6, up: 2 }],
    } },
    /* the blade goes round a heel and tugs. A push of less than nothing: they come closer */
    lp: { from: {
      name: 'Hook the Heel', total: 36, crouch: true, noWeak: true, lunge: [13, 1], legBase: STANCE,
      legs: [[7, 24, 0, -22, 0], [20, 30, 0, -28, 0], [26, 22, 0, -26, 0]], dip: [[7, 4], [20, 8], [28, 6]],
      main: [[7, 6, 14, 0.5], [13, 4, 4, 0.2], [17, 22, 4, 0.2], [20, 38, 24, 0.3], [25, 10, 26, 0.34], [30, 8, 22, 0.5]],
      lean: [[7, 0.06], [14, 0.1], [20, 0.36], [25, 0.02]],
      hits: [{ from: 20, to: 24, arm: 'main', dmg: 7, kb: -2, up: 1, lv: 'l' }],
    } },
    /* a skate kicks out */
    j: { from: {
      name: 'Loose Skate', total: 36, air: true, dive: [9, 6, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 2, -34, -14, -18], [8, 0, -36, -16, -18], [10, 48, -16, -26, -14], [28, 48, -14, -26, -14]],
      main: [[5, 14, 10, 0.8], [10, 24, -20, -0.7], [28, 24, -22, -0.8]],
      lean: [[5, 0.16], [8, 0.14], [10, -0.24], [28, -0.24]],
      hits: [{ from: 9, to: 28, arm: 'foot', dmg: 8, kb: 8, up: 5 }],
    } },
    /* turns a hip and keeps going. Into the wall it dazes them */
    fs: { t: 33, from: {
      name: 'Into the Boards', total: 56, noWeak: true, drive: [20, 36, 5.6], legBase: STANCE,
      legs: [[7, 16, 0, -30, 0], [19, 18, 0, -34, 0], [24, 30, 0, -40, -8], [29, 22, 0, -8, 0], [33, 36, 0, -12, 0], [46, 34, 0, -16, 0]], dip: [[7, 14], [19, 18], [33, 18], [46, 14]],
      main: [[8, 8, 0, 2.3], [19, 2, 2, 2.7], [27, -10, 10, 2.9], [33, -14, 12, 3.0], [46, -12, 12, 2.9]],
      lean: [[7, 0.3], [19, 0.36], [26, 0.1], [33, -0.42], [46, -0.34]],
      hits: [{ from: 33, to: 38, arm: 'body', dmg: 13, kb: 15, up: 0, slam: 40 }],
    } },
    /* lays the blade flat under them and flips it, like a pass over a stick */
    la: { t: 28, dmg: 10, from: {
      name: 'Saucer Pass', total: 68, noWeak: true, lunge: [22, 3], legBase: STANCE,
      legs: [[8, 26, 0, -24, 0], [22, 30, 0, -28, 0], [28, 24, 0, -24, 0], [32, 18, 0, -26, -8], [52, 16, 0, -20, 0]], dip: [[8, 18], [22, 24], [28, 10], [32, 0], [52, 0]],
      main: [[8, 0, 20, 1.0], [14, 12, 24, 0.5], [17, 6, 24, 0.5], [22, 12, 24, 0.5], [26, 30, 22, 0.3], [28, 36, 6, -0.1], [31, 30, -24, -0.8], [34, 22, -34, -1.1], [52, 18, -32, -1.0]],
      lean: [[8, 0.3], [22, 0.36], [28, 0.16], [33, -0.16], [52, -0.1]],
      hits: [{ from: 28, to: 32, arm: 'main', dmg: 10, kb: 1.6, up: 12, launch: true }],
    } },
    /* both skates, straight down */
    as: { from: {
      name: 'Ice Breaker', total: 62, air: true, fin: true, noWeak: true, skates: true, dive: [20, 5, 16], land: 36, legBase: [12, -12, -10, -6],
      legs: [[8, 14, -34, 0, -32], [19, 18, -40, 4, -38], [22, 24, 2, 10, 2], [35, 24, 2, 10, 2], [37, 28, 0, -20, 0], [54, 22, 0, -20, 0]], dip: [[35, 0], [37, 28], [54, 16]],
      main: [[8, 20, -30, -0.5, 30], [19, 22, -38, 0, 34], [35, 22, -38, 0, 34], [38, 24, 4, 0.3, 20], [52, 18, 20, 0.8]],
      lean: [[8, 0.1], [19, 0.14], [22, -0.1], [35, -0.1], [37, 0.34], [54, 0.2]],
      hits: [{ from: 20, to: 34, arm: 'foot', dmg: 15, kb: 9, up: 4 }],
    } },
    /* knees bent, two hands, all the way over */
    n3: { t: 35, dmg: 22, from: {
      name: 'Lumberjack Chop', total: 76, fin: true, lunge: [30, 5], legBase: STANCE,
      legs: [[9, 10, 0, -18, 0], [20, 14, -10, -22, 0], [30, 14, -12, -24, 0], [35, 38, 0, -32, 0], [62, 34, 0, -30, 0]], dip: [[9, 8], [20, 2], [30, 2], [35, 12], [40, 18], [62, 14]],
      main: [[9, -10, -26, -2.3], [20, -14, -32, -2.6], [30, -14, -34, -2.7], [33, 6, -42, -1.5], [35, 34, -16, -0.25], [39, 33, 14, 0.6], [62, 30, 14, 0.62]],
      lean: [[9, -0.16], [20, -0.28], [30, -0.32], [35, 0.28], [39, 0.44], [62, 0.34]],
      hits: [{ from: 35, to: 40, arm: 'main', dmg: 22, kb: 10, up: 5 }],
    } },
    /* taps the sand three times, asking for the pass, then swings from the heels */
    rd: { t: 50, from: {
      name: 'Sudden Death', total: 88, fin: true, noWeak: true, ub: true, chase: true, drive: [45, 52, 20], legBase: STANCE,
      legs: [[6, 22, 0, -22, 0], [26, 22, 0, -22, 0], [34, 26, -10, -26, 0], [44, 28, -14, -28, 0], [50, 42, 0, -38, 0], [56, 36, 0, -36, -8], [76, 34, 0, -34, 0]], dip: [[6, 12], [26, 12], [34, 6], [44, 8], [50, 18], [76, 12]],
      main: [[5, 18, 8, 0.6], [8, 20, 18, 0.9], [11, 18, 6, 0.5], [14, 20, 18, 0.9], [17, 18, 6, 0.5], [20, 20, 18, 0.9], [26, 16, 18, 1.1], [31, -12, 8, 2.7], [36, -20, -20, 3.9], [44, -22, -24, 4.05], [47, -2, 10, 2.1], [50, 32, 14, 0.35], [53, 40, -8, -0.2], [58, 22, -38, -1.3], [76, 16, -38, -1.6]],
      lean: [[6, 0.2], [26, 0.22], [36, -0.2], [44, -0.3], [50, 0.4], [58, 0.16], [76, 0.12]],
      hits: [{ from: 50, to: 54, arm: 'main', dmg: 26, kb: 11, up: 4 }],
    } },
  },
};
/* away + S for the five heroes without a projectile: each has a trick of their own. Written at full length, so every number is a real step.
 *   arc    [takes off, can be hit again, lands, height, how far behind them]
 *   evade  [from, to]: cannot be hit, and cannot be feinted, or it would be a free escape
 *   once   the armour takes one blow. If it did, the answer does `paid` damage
 *   anti   damage against a jump, a gap closer or a charge
 *   cord   spin, out: steps the axe whirls overhead and flies. len: how far. back: in his hand again */
const HERO_TOOL = {
  /* a deep crouch, a somersault over their head, both blades from behind */
  liubei: { t: 38, dmg: 12, from: {
    name: 'Over the Moon Gate', total: 60, fin: true, noWeak: true, arc: [14, 24, 34, 150, 62], drive: [36, 41, 6], legBase: STANCE,
    legs: [[6, 22, 0, -22, 0], [13, 24, 0, -26, 0], [17, 14, -34, 0, -30], [31, 14, -34, 0, -30], [34, 26, 0, -26, 0], [40, 36, 0, -36, 0], [54, 34, 0, -34, 0]],
    dip: [[6, 28], [13, 38], [17, 4], [31, 4], [34, 30], [40, 20], [54, 18]], lean: [[6, 0.3], [13, 0.5], [17, 0.5], [31, 0.5], [35, -0.1], [40, 0.38], [54, 0.3]],
    rot: [[14, 0], [17, 0.6], [31, 5.9], [34, TAU]],
    main: [[6, -22, 18, 2.6], [13, -28, 12, 2.8], [18, 12, 20, 0.6], [31, 12, 20, 0.6], [36, -26, -24, -2.5], [40, 38, 6, 0.3], [44, 30, 24, 1.0], [54, 28, 24, 1.0]],
    off: [[6, -28, 10, 2.9], [13, -34, 4, 3.0], [18, 8, 22, 0.8], [31, 8, 22, 0.8], [36, -32, 6, -3.4], [40, 38, -4, -0.3], [44, 34, -14, -0.7], [54, 32, -12, -0.7]],
    hits: [{ from: 38, to: 42, arm: 'main', dmg: 6, kb: 9, up: 3 }, { from: 38, to: 42, arm: 'off', dmg: 6, kb: 9, up: 3 }],
  } },
  /* leans out of reach, palm up, while the air ripples round him. Then one cut back in */
  zhaoyun: { t: 28, dmg: 12, from: {
    name: 'Mirage', total: 50, fin: true, noWeak: true, evade: [6, 18], lunge: [4, -6], drive: [22, 29, 10], legBase: STANCE,
    legs: [[6, 34, 0, -24, 0], [20, 36, 0, -24, 0], [24, 10, -16, -28, 0], [28, 40, 0, -40, 0], [44, 38, 0, -38, 0]],
    dip: [[6, 16], [20, 20], [28, 20], [44, 18]], lean: [[6, -0.52], [20, -0.6], [28, 0.4], [44, 0.34]],
    main: [[6, -26, 10, 2.5], [20, -32, 4, 2.8], [28, 41, 4, -0.1], [31, 26, 26, 1.1], [44, 22, 26, 1.2]],
    off: [[6, 36, -14, 0], [20, 38, -14, 0], [28, -22, 4, 0], [44, -22, 6, 0]],
    hits: [{ from: 28, to: 32, arm: 'main', dmg: 12, kb: 10, up: 3 }],
  } },
  /* butt of the axe on the sand, chest out: go on, then */
  guanyu: { t: 36, dmg: 12, from: {
    name: 'Stand Fast', total: 60, fin: true, noWeak: true, armor: [6, 30], once: true, paid: 22, drive: [32, 37, 3], legBase: STANCE,
    legs: [[3, 20, -14, -20, 0], [6, 30, 0, -30, 0], [29, 30, 0, -30, 0], [33, 16, -10, -30, 0], [37, 40, 0, -40, 0], [54, 38, 0, -38, 0]],
    dip: [[6, 14], [29, 14], [37, 20], [54, 18]], lean: [[6, -0.1], [27, -0.12], [31, -0.34], [37, 0.36], [54, 0.32]],
    main: [[6, 24, -4, -1.57], [27, 24, -4, -1.57], [31, -14, -16, -2.7], [36, 30, -6, -0.35], [38, 36, 8, 0.12], [43, 28, 22, 0.7], [54, 26, 22, 0.75]],
    hits: [{ from: 36, to: 40, arm: 'main', dmg: 12, kb: 12, up: 4 }],
  } },
  /* a step back, down on one knee with the butt on the sand, then the point comes down and stays out */
  lubu: { t: 30, dmg: 12, from: {
    name: 'Hedgehog', total: 60, fin: true, noWeak: true, lunge: [4, -3], legBase: STANCE,
    legs: [[7, 24, 0, -24, 0], [12, 30, 0, -32, 0], [52, 30, 0, -32, 0]], dip: [[7, 8], [12, 28], [52, 28]], lean: [[7, -0.2], [12, -0.06], [26, -0.08], [30, 0.14], [52, 0.12]],
    main: [[7, 10, -20, -1.4], [12, 22, 4, -1.5], [26, 22, 4, -1.5], [30, 38, 12, -0.22, -24], [46, 38, 12, -0.22, -24], [54, 24, 10, -0.6]],
    hits: [{ from: 30, to: 43, arm: 'main', dmg: 12, kb: 12, up: 4, anti: 18 }],
  } },
  /* whirls one axe over his head on the cord, throws it, and hauls in whatever the beard catches */
  zhangfei: { t: 30, dmg: 5, from: {
    name: 'Mooring Line', total: 60, noWeak: true, cord: { spin: [6, 25], out: [26, 38], len: 98, back: 52 }, legBase: STANCE,
    legs: [[6, 22, 0, -22, 0], [24, 22, 0, -24, 0], [30, 34, 0, -34, 0], [40, 32, 0, -34, 0], [50, 36, 0, -24, 0]], dip: [[6, 6], [24, 8], [30, 12], [50, 16]], lean: [[6, -0.08], [24, -0.16], [30, 0.2], [39, 0.2], [48, -0.34], [54, -0.2]],
    main: [[6, 4, -42, -0.4], [24, 0, -42, -0.4], [26, -16, -34, -0.4], [30, 36, -24, 0], [39, 38, -26, 0], [47, -2, 12, 0], [53, 12, 14, 0]],
    off: [[6, -16, 18, -2.2], [30, -26, 10, -2.4], [39, 30, 8, -1.4], [47, 14, 12, -1.4], [53, -8, 16, -2]],
    hits: [{ from: 30, to: 38, arm: 'cord', dmg: 5, kb: 2, up: 0, lv: 'h', pull: 70 }],
  } },
};
/* The Matador's cape. capeMeets: something coming from x runs into the open cape. It only covers his front: further than 20 behind him it is no use.
 * caped: somebody has just swung at it and is on their way past him, until he cuts */
const capeOf = p => (p.st === ST.ATK && p.af >= 0 && p.mv === 'bh' ? moveOf(p).cape : null);
const capeOpen = p => { const C = capeOf(p); return !!C && p.af >= C.on && p.af <= C.off; };
const capeMeets = (p, x) => capeOpen(p) && (x - p.x) * p.f >= -20;
const caped = p => {
  const o = game && game.players.length === 2 && game.players[p.idx] === p && p.st === ST.HIT ? game.players[1 - p.idx] : null, C = o && capeOf(o);
  return C && o.af >= C.ans && o.af < C.cut ? o : null;
};
/* where a flip comes down: behind them, in front if there is no room behind, or well short of them if they are too far off */
function arcGoal(p, opp) {
  const past = moveOf(p).arc[4], d = opp.x >= p.x ? 1 : -1, over = opp.x + d * past;
  if (Math.abs(over - p.x) > 200) return p.x + d * 80;
  return over >= 24 && over <= W - 24 ? over : clamp(opp.x - d * past, 24, W - 24);
}
const arcing = p => p.st === ST.ATK && p.mv === 'bh' && !!moveOf(p).arc && p.af >= moveOf(p).arc[0] && p.af <= moveOf(p).arc[2];
/* the axe on the cord, seen from his feet: [x, y, angle], or null while it is in his hand */
function cordEnd(p, pose) {
  const C = moveOf(p).cord, f = p.af, { x, y } = pose.mh;
  if (!C || f < C.spin[0] || f >= C.back) return null;
  if (f < C.out[0]) { const a = (f - C.spin[0]) ** 1.25 * 0.36; return [x + Math.cos(a) * 34, y - 6 + Math.sin(a) * 9, Math.cos(a) < 0 ? Math.PI : 0]; }
  /* on a hero plate in the menu there is no room for the whole throw */
  const len = game && game.players[p.idx] === p ? C.len : 40, k = f <= C.out[1] ? (f - C.out[0]) / (C.out[1] - C.out[0]) : (C.back - f) / (C.back - C.out[1]);
  return [x + 8 + len * k, y, f <= C.out[1] ? (1 - k) * -TAU : 0];
}
/* builds one duel move: wind-up from t, damage from dmg, recovery from adv */
function fitMove(src, M, adv) {
  const mv = retime(src, M.t - firstActive(src), 0);
  if (M.name) mv.name = M.name;
  if (M.dmg) {
    const sum = mv.hits.reduce((n, h) => n + h.dmg, 0);
    let left = M.dmg;
    mv.hits.forEach((h, i) => { h.dmg = i === mv.hits.length - 1 ? left : Math.max(1, Math.round(M.dmg * h.dmg / sum)); left -= h.dmg; });
  }
  if (M.lv) for (const h of mv.hits) h.lv = M.lv;
  if (adv == null || !mv.hits.length) return mv;
  const last = mv.hits.reduce((a, b) => (b.to >= a.to ? b : a));
  mv.total = last.to + Math.max(8, blockStun(last) - (last.to - last.from) - adv);
  /* keys that no longer fit before the end go */
  for (const k of MOVE_TRACKS) if (mv[k]) mv[k] = mv[k].filter(a => a[0] < mv.total - 4);
  if (M.armor) mv.armor = [M.t - M.armor, M.t]; else delete mv.armor;
  return mv;
}
/* D in the air, Grapplers only: catches somebody who is off the ground and rides them down. One track with three parts:
 * the snatch and a miss up to `land`, the helpless landing up to `miss`, then the ride from `ride`, which lands on `down` */
const AIR_GRAB = {
  total: 76, air: true, snatch: [8, 13], land: 20, miss: 34, ride: 40, down: 48, airMin: 16, half: 66, dmg: 14, legBase: [12, -12, -10, -6], hits: [],
};
const AIR_GRABS = {
  /* sits on them like a sled, one axe in the air, and slides to a stop */
  zhangfei: { ...AIR_GRAB, name: 'Sled Ride', slide: 8,
    main: [[5, -24, -32, -2.2], [8, 34, -22, -0.9], [13, 40, 2, 0.2], [19, 34, 14, 0.5], [22, 22, 30, 0.8], [33, 18, 16, -0.6], [40, 14, -34, -1.2], [44, 4, -42, -1.7], [52, 12, -41, -1.3], [58, 0, -42, -1.8], [64, 12, -36, -1.2]],
    off: [[5, -30, -20, 2.6], [8, 30, -10, -0.6], [13, 40, 10, 0.3], [19, 30, 20, 0.6], [22, 10, 34, 0.9], [33, 8, 18, -0.6], [40, 26, 16, 0.2], [48, 30, 20, 0.3], [64, 26, 18, 0.2]],
    legs: [[5, 8, -34, -16, -22], [13, 20, -26, -22, -12], [19, 14, -18, -14, -8], [21, 26, 0, -26, 0], [33, 16, 0, -14, 0], [40, 40, -30, 36, -24], [48, 46, -24, 42, -18], [62, 46, -24, 42, -18], [69, 18, 0, -16, 0]],
    dip: [[19, 0], [21, 26], [33, 4], [40, 24], [48, 28], [62, 28], [70, 6]], lean: [[5, -0.2], [13, 0.5], [19, 0.4], [21, 0.6], [33, 0.1], [40, -0.2], [48, -0.36], [62, -0.3], [70, 0]] },
  /* hugs them, dozes off and lands on top */
  drunkfei: { ...AIR_GRAB, name: 'Soft Landing', slide: 2, nap: [46, 66],
    main: [[5, -10, -38, 0], [8, 38, -14, 0], [13, 34, 8, 0], [19, 34, 14, 0], [22, 20, 34, 0], [33, 16, 16, 0], [40, 30, 8, 0], [48, 22, 14, 0], [64, 22, 14, 0]],
    off: [[5, -24, -30, 0], [8, 38, 0, 0], [13, 32, 14, 0], [19, 30, 20, 0], [22, 8, 36, 0], [33, 6, 18, 0], [40, 28, 14, 0], [48, 26, 16, 0], [64, 26, 16, 0]],
    legs: [[5, 8, -34, -16, -22], [13, 20, -26, -22, -12], [19, 14, -18, -14, -8], [21, 26, 0, -26, 0], [33, 16, 0, -14, 0], [40, 8, -6, -8, -4], [48, 8, 22, -6, 24], [64, 8, 22, -6, 24], [71, 18, 0, -18, 0]],
    dip: [[19, 0], [21, 26], [33, 4], [40, 12], [48, 26], [64, 26], [71, 12]], lean: [[5, -0.2], [13, 0.5], [19, 0.4], [21, 0.7], [33, 0.1], [40, 0.1], [64, 0.1], [71, 0.3]],
    rot: [[39, 0], [40, 0.4], [47, 1.5], [64, 1.5], [71, 0]] },
};
/* riding somebody down, or sitting on them once they have landed */
const riding = p => p.st === ST.ATK && p.mv === 'ag' && p.af >= AIR_GRAB.ride;
/* back + heavy: a projectile with a long wind-up and a long recovery (the thrower is open if it misses or is jumped) */
const BACK_HEAVY = {
  /* points the vine staff and the archers in the crowd shoot. The ring stays where the opponent stood */
  caocao: {
    name: 'Word to the Stands', t: 28, post: 0, total: 48, staff: 1, call: { f: 28, kind: 'volley', life: 34, half: 36, dmg: 12 },
    main: [[8, 4, 32, 1.2], [40, 4, 32, 1.2]],
    off: [[6, 20, -22, -1.5], [12, 20, -38, -1.5], [17, 24, -36, -1.0], [23, 14, -40, -1.8], [28, 40, -18, -0.35], [40, 40, -16, -0.3]],
    lean: [[12, -0.14], [23, -0.18], [28, 0.12], [40, 0.1]],
    hits: [],
  },
  huangzhong: {
    name: 'Aimed Shot', t: 30, post: 18, total: 34, fire: 22, arrow: { dmg: 12, speed: 12, life: 150, vy: -0.3 },
    main: [[4, 34, -8, 0], [22, 34, -8, 0], [26, 32, -4, 0]],
    off: [[4, 30, -6, 0], [18, 2, -10, 0], [22, 2, -10, 0], [26, 22, -4, 0]],
    lean: [[4, -0.08], [22, -0.12], [26, -0.04]],
    hits: [],
  },
  drunkfei: {
    name: 'Amphora Toss', t: 30, post: 16, total: 34, toss: { f: 15, vx: 8.5, vy: -6, dmg: 11 }, guardArms: true, offPunch: true,
    main: [], offBase: [6, 14, 0],
    off: [[8, -20, -8, 0], [15, 26, -30, 0], [20, 34, -6, 0]],
    lean: [[8, -0.3], [15, 0.2], [20, 0.3]],
    hits: [],
  },
  enforcer: {
    name: 'Slapshot', t: 32, post: 16, total: 34, puck: { f: 14, speed: 12.5, dmg: 10, life: 80 },
    main: [[8, -12, -22, 3.98], [12, 4, 20, 2.2], [14, 22, 24, 0.95], [18, 34, 4, 0.1], [24, 30, -6, -0.3]],
    lean: [[8, -0.15], [12, 0.25], [14, 0.4], [18, 0.3], [24, 0.15]],
    hits: [],
  },
};

/* ----- the Matador and the Calavera -----
 * Kept in one block. Full-length tables: every number is a real step. The arm 'staff' is the stick of the folded cape */
Object.assign(KITS, {
  matador:  { style: 'Counter fighter', chain: ['n', 'n2', 'c3'] },
  calavera: { style: 'Ghost caller', chain: ['n', 'n2', 'c3'] },
});
FAC_MOVES.brawler = { lp: { t: 16, dmg: 5 }, j: { t: 8, dmg: 6 }, n3: { t: 30, dmg: 17 }, la: { t: 24, dmg: 8 }, s: { t: 16 }, adv: -5,
  fa: { t: 20, dmg: 7 }, ba: { t: 17, dmg: 6 }, fs: { t: 27, dmg: 10 }, as: { t: 16, dmg: 12 }, rd: { t: 44, dmg: 22 } };
Object.assign(MOVESET, {
  matador: {
    n: { t: 15, dmg: 7 }, n2: { t: 15, dmg: 6 },
    c3: { t: 17, dmg: 8, lv: 'm', from: {
      /* a full turn with the cloth flying, and the flat of the blade */
      name: 'Good Night', total: 28, lunge: [[4, 6]],
      main: [[5, -30, -4, -3.2], [9, 39, -2, -0.1], [13, 28, 16, 0.7]],
      off: [[5, 28, 8, 0.3], [9, 20, 18, 0.6], [13, 24, 14, 0.45]],
      lean: [[5, -0.14], [9, 0.26], [13, 0.2]],
      hits: [{ from: 7, to: 11, arm: 'main', dmg: 8, kb: 9, up: 3 }],
    } },
    /* two parade steps, then a thrust */
    fa: { from: {
      name: 'Grand Entrance', total: 40, noWeak: true, drive: [8, 20, 6], legBase: STANCE,
      legs: [[5, 18, -22, -8, 0], [10, 18, 0, -14, 0], [15, 0, 0, 14, -22], [20, 36, 0, -34, 0], [28, 30, 0, -28, 0]], dip: [[5, -3], [15, -2], [20, 14], [28, 10]],
      main: [[6, 10, -18, -1.45], [13, 2, -20, -1.5], [16, -14, 2, -0.1], [20, 42, 10, 0.16], [25, 37, 13, 0.18]], off: [[6, 28, 6, 0.25], [20, 22, 20, 0.55], [28, 25, 14, 0.4]],
      lean: [[6, -0.14], [15, -0.14], [20, 0.3], [28, 0.22]],
      hits: [{ from: 20, to: 23, arm: 'main', dmg: 7, kb: 4, up: 2 }],
    } },
    /* a step back, and the folded cloth flicked over the top at their nose */
    ba: { from: {
      name: 'Mind the Cloth', total: 40, noWeak: true, lunge: [[6, 3], [17, -11]], legBase: STANCE,
      legs: [[6, 20, 0, -16, 0], [13, 22, 0, -16, 0], [17, 28, 0, -22, 0], [22, 18, -12, -30, 0], [28, 18, 0, -22, 0]], dip: [[6, 4], [17, 8], [28, 6]],
      main: [[6, -10, 20, 2.1], [17, -20, 14, 2.5], [28, -8, 18, 2.0]], off: [[6, -8, -26, 4.5 - TAU], [13, -28, -14, 3.7 - TAU], [17, 41, -14, -0.1], [21, 36, 4, 0.4], [28, 22, 20, 0.8]],
      lean: [[6, -0.04], [13, -0.12], [17, 0.18], [22, -0.2], [28, -0.16]],
      hits: [{ from: 17, to: 20, arm: 'staff', dmg: 6, kb: 6, up: 2 }],
    } },
    /* down on one knee, the flat of the blade over their toes */
    lp: { from: {
      name: 'Shoe Shine', total: 30, crouch: true, noWeak: true, lunge: [11, 1.3], legBase: STANCE,
      legs: [[5, 20, 0, -26, 0], [16, 26, 0, -28, 0], [24, 24, 0, -26, 0]], dip: [[5, 6], [11, 10], [16, 10], [24, 8]],
      main: [[6, 2, 22, 1.7], [11, -8, 22, 2.1], [16, 36, 25, 0.42], [19, 24, 32, 0.6], [24, 18, 26, 0.6]], off: [[6, 26, 4, 0.2], [16, 24, 2, 0.15], [24, 26, 6, 0.25]],
      lean: [[6, 0.1], [11, 0.06], [16, 0.34], [24, 0.24]],
      hits: [{ from: 16, to: 19, arm: 'main', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* one hand to his hat, a tap on theirs with the sword */
    j: { from: {
      name: 'Tip of the Hat', total: 38, air: true, dive: [8, 4, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 8, -24, -8, -20], [10, 6, -10, -20, -22], [28, 6, -10, -20, -22]],
      main: [[4, 10, -22, -1.3], [6, 8, -26, -1.5], [8, 36, 10, 0.4], [12, 34, 20, 0.7], [28, 34, 20, 0.7]], off: [[4, 18, -14, -0.4], [8, 20, -8, 0.1], [28, 20, -8, 0.1]],
      lean: [[4, -0.06], [8, 0.24], [28, 0.24]],
      hits: [{ from: 8, to: 28, arm: 'main', dmg: 6, kb: 8, up: 5 }],
    } },
    /* walks straight through them: shoulder first, sword upright, the cloth held low */
    fs: { from: {
      name: 'Right of Way', total: 50, noWeak: true, drive: [16, 29, 5], legBase: STANCE,
      legs: [[7, 12, 0, -16, 0], [16, 12, 0, -22, 0], [20, 28, -8, -28, 0], [23, 4, 0, -6, -10], [27, 36, 0, -32, 0], [40, 32, 0, -30, 0]], dip: [[7, 2], [16, 10], [27, 14], [40, 10]],
      main: [[7, 12, 2, -1.5], [16, 6, 6, -1.6], [27, 0, 10, -1.9], [40, 6, 10, -1.7]], off: [[7, 26, 12, 0.4], [16, 24, 14, 0.45], [27, 18, 22, 0.7], [40, 24, 14, 0.45]],
      lean: [[7, -0.14], [16, -0.1], [22, 0.34], [27, 0.5], [40, 0.36]],
      hits: [{ from: 27, to: 31, arm: 'body', dmg: 10, kb: 9, up: 3 }],
    } },
    /* hooks the stick under them and helps them up, further than they wanted */
    la: { from: {
      name: 'Up You Get', total: 60, noWeak: true, lunge: [19, 4], legBase: STANCE,
      legs: [[7, 22, 0, -22, 0], [18, 24, 0, -24, 0], [24, 26, 0, -22, 0], [28, 10, 0, -8, 0], [46, 10, 0, -10, 0]], dip: [[7, 18], [18, 24], [24, 8], [28, -3], [46, 0]],
      main: [[7, 4, 14, -1.9], [18, -14, 6, -2.6], [26, -22, 6, -2.8], [46, -14, 8, -2.4]], off: [[7, 2, 32, 1.4], [18, -8, 34, 1.8], [21, 14, 34, 1.0], [24, 36, 14, 0.1], [28, 28, -30, -0.8], [46, 22, -32, -0.9]],
      lean: [[7, 0.26], [18, 0.34], [24, 0.14], [28, -0.16], [46, -0.1]],
      hits: [{ from: 24, to: 28, arm: 'staff', dmg: 8, kb: 1.6, up: 12, launch: true }],
    } },
    /* the cape spread behind him like a sail, the point straight down */
    as: { from: {
      name: 'From the Balcony', total: 58, air: true, fin: true, noWeak: true, sail: true, dive: [16, 2.5, 15], land: 32, legBase: [12, -12, -10, -6],
      legs: [[6, 10, -28, -8, -24], [15, 8, -32, -10, -30], [18, 4, -14, -16, -22], [31, 4, -14, -16, -22], [33, 26, 0, -26, 0], [50, 22, 0, -22, 0]], dip: [[31, 0], [33, 28], [50, 18]],
      main: [[6, 14, -32, -1.2], [10, 16, -28, 0.4], [15, 18, -20, 1.5], [18, 18, 26, 1.5], [31, 18, 26, 1.5], [33, 26, 16, 1.35], [48, 24, 16, 1.35]], off: [[6, -24, -24, 3.5 - TAU], [16, -22, -34, 3.5 - TAU], [31, -22, -34, 3.5 - TAU], [35, 20, 4, 0.3], [48, 25, 10, 0.35]],
      lean: [[6, -0.08], [15, -0.1], [18, 0.16], [31, 0.16], [33, 0.4], [50, 0.26]],
      hits: [{ from: 16, to: 30, arm: 'main', dmg: 12, kb: 9, up: 4 }],
    } },
    /* the cape wound round himself, one slow turn, one long step, one thrust */
    rd: { from: {
      name: 'Final Flourish', total: 82, fin: true, noWeak: true, ub: true, chase: true, turn: [12, 32], drive: [39, 46, 20], legBase: STANCE,
      legs: [[8, 6, 0, -4, 0], [32, 6, 0, -4, 0], [37, 14, 0, -28, 0], [40, 18, -18, -32, 0], [44, 44, 0, -42, 0], [70, 42, 0, -40, 0]], dip: [[8, -3], [32, -3], [37, 12], [44, 20], [70, 18]],
      main: [[8, 10, -36, -1.5], [30, 8, -38, -1.5], [37, -20, -2, 0], [44, 44, -2, 0], [70, 42, 0, 0.02]], off: [[6, 24, 10, 1.2], [12, 14, 10, 2.8], [32, 14, 10, 2.8], [38, 22, 12, 0.6], [44, 22, 18, 0.5], [70, 24, 14, 0.4]],
      lean: [[8, -0.08], [32, -0.08], [37, -0.16], [44, 0.42], [70, 0.34]],
      hits: [{ from: 44, to: 48, arm: 'main', dmg: 22, kb: 11, up: 4 }],
    } },
  },
  calavera: {
    n: { t: 16, dmg: 7 }, n2: { t: 16, dmg: 7 }, n3: { dmg: 16 }, s: { t: 16 },
    c3: { t: 17, dmg: 7, lv: 'm', from: {
      /* both hands and the club show them out */
      name: 'Open the Door', total: 28, lunge: [[4, 6]],
      main: [[5, -2, 8, -1.2], [9, 40, -2, -1.5], [13, 38, 0, -1.5]],
      off: [[5, -6, 2, -2.2], [9, 38, 10, -1.7], [13, 36, 12, -1.7]],
      lean: [[5, -0.16], [9, 0.32], [13, 0.28]],
      hits: [{ from: 7, to: 11, arm: 'main', dmg: 6, kb: 13, up: 2 }],
    } },
    /* two welcoming steps and a tap */
    fa: { dmg: 7, from: {
      name: 'Come In, Come In', total: 40, noWeak: true, drive: [8, 20, 6], legBase: STANCE,
      legs: [[5, 22, -8, -12, 0], [10, 22, 0, -16, 0], [15, 4, 0, 10, -10], [20, 34, 0, -32, 0], [28, 28, 0, -26, 0]], dip: [[5, 4], [15, 6], [20, 12], [28, 8]],
      main: [[6, 32, 10, -0.9], [11, 24, 2, -1.2], [15, 4, -22, -1.8], [20, 38, 0, 0], [25, 30, 14, 0.6]], off: [[6, -24, 8, -2.3], [20, -28, 2, -2.6], [28, -22, 4, -2.2]],
      lean: [[6, 0.14], [12, -0.04], [20, 0.3], [28, 0.2]],
      hits: [{ from: 20, to: 23, arm: 'main', dmg: 6, kb: 4, up: 2 }],
    } },
    /* a long hop back and a backhand. `shed`: petals fall where he stood */
    ba: { dmg: 5, from: {
      name: 'Petal Step', total: 40, noWeak: true, shed: 15, lunge: [[6, 2], [15, -13]], legBase: STANCE,
      legs: [[6, 20, 0, -20, 0], [13, 22, 0, -20, 0], [17, 24, -18, -14, -20], [22, 12, -16, -22, -8], [27, 20, 0, -22, 0]], dip: [[6, 12], [13, 16], [17, 0], [22, -2], [27, 12]],
      main: [[6, 4, -10, -2.2], [13, -14, -6, -3.0], [17, 40, -14, -0.2], [21, 32, 6, 0.5], [27, 22, 12, 0]], off: [[6, -20, 8, -2.2], [17, -28, -8, -2.7], [27, -20, 2, -2.1]],
      lean: [[6, 0.14], [13, 0.16], [17, 0.04], [22, -0.26], [27, 0.04]],
      hits: [{ from: 17, to: 20, arm: 'main', dmg: 5, kb: 6, up: 2 }],
    } },
    /* the club brushes the sand like a broom */
    lp: { from: {
      name: 'Sweep the Step', total: 30, crouch: true, noWeak: true, lunge: [11, 1.6], legBase: STANCE,
      legs: [[5, 20, 0, -24, 0], [16, 28, 0, -26, 0], [24, 24, 0, -24, 0]], dip: [[5, 6], [16, 10], [24, 8]],
      main: [[6, 4, 26, 1.6], [11, -8, 26, 2.0], [16, 36, 24, 0.5], [20, 22, 34, 0.9], [24, 12, 32, 1.2]], off: [[6, -20, 0, -2.2], [16, -26, -8, -2.6], [24, -20, 0, -2.2]],
      lean: [[6, 0.2], [11, 0.16], [16, 0.38], [24, 0.26]],
      hits: [{ from: 16, to: 19, arm: 'main', dmg: 5, kb: 4, up: 1, lv: 'l' }],
    } },
    /* arms out like a paper bird, one flat tap from above */
    j: { from: {
      name: 'Paper Bird', total: 38, air: true, dive: [8, 4, 3], legBase: [12, -12, -10, -6],
      legs: [[5, 14, -26, -10, -18], [9, 2, -16, -24, -18], [28, 2, -16, -24, -18]],
      main: [[4, 24, -26, -0.9], [6, 22, -30, -1.0], [8, 37, 8, 0.35], [12, 36, 16, 0.5], [28, 36, 16, 0.5]], off: [[4, -24, -14, -2.5], [8, -38, -10, -2.9], [28, -38, -10, -2.9]],
      lean: [[4, 0], [8, 0.42], [28, 0.42]],
      hits: [{ from: 8, to: 28, arm: 'main', dmg: 6, kb: 8, up: 5 }],
    } },
    /* shoulder first, the club across his chest */
    fs: { dmg: 9, from: {
      name: 'Make Room', total: 52, noWeak: true, drive: [17, 30, 5], legBase: STANCE,
      legs: [[7, 20, 0, -22, 0], [17, 20, 0, -26, 0], [21, 30, -8, -30, 0], [24, 6, 0, -8, -8], [28, 36, 0, -32, 0], [42, 32, 0, -30, 0]], dip: [[7, 12], [17, 16], [28, 14], [42, 10]],
      main: [[7, 16, 8, -1.3], [17, 10, 12, -1.5], [28, 24, 10, -1.7], [42, 20, 12, -1.5]], off: [[7, -14, 10, -2.0], [17, -18, 8, -2.2], [28, -28, 4, -2.6], [42, -20, 4, -2.2]],
      lean: [[7, -0.08], [17, -0.14], [23, 0.34], [28, 0.5], [42, 0.36]],
      hits: [{ from: 28, to: 32, arm: 'body', dmg: 9, kb: 9, up: 3 }],
    } },
    /* the club curls up from the sand like smoke */
    la: { from: {
      name: 'Smoke Rises', total: 60, noWeak: true, lunge: [19, 4], legBase: STANCE,
      legs: [[7, 22, 0, -24, 0], [18, 24, 0, -26, 0], [24, 24, 0, -22, 0], [29, 10, 0, -10, -4], [46, 12, 0, -12, 0]], dip: [[7, 20], [18, 26], [24, 8], [29, -2], [46, 0]],
      main: [[7, -2, 30, 1.7], [18, -16, 28, 2.2], [21, 16, 34, 1.0], [24, 37, 6, -0.1], [27, 30, -26, -1.0], [31, 6, -42, -1.8], [46, 6, -40, -1.8]], off: [[7, -20, 4, -2.2], [18, -26, 0, -2.5], [28, -26, 12, -2.5], [46, -20, 6, -2.2]],
      lean: [[7, 0.3], [18, 0.38], [24, 0.14], [29, -0.14], [46, -0.06]],
      hits: [{ from: 24, to: 28, arm: 'main', dmg: 8, kb: 1.6, up: 12, launch: true }],
    } },
    /* falls with the club under him */
    as: { dmg: 11, from: {
      name: 'Home by Dark', total: 58, air: true, fin: true, noWeak: true, dive: [16, 2.5, 15], land: 32, legBase: [12, -12, -10, -6],
      legs: [[6, 16, -34, -4, -30], [15, 18, -38, 0, -34], [18, 10, -34, -14, -30], [31, 10, -34, -14, -30], [33, 28, 0, -26, 0], [50, 24, 0, -22, 0]], dip: [[31, 0], [33, 30], [50, 18]],
      main: [[6, 16, -34, -1.2], [10, 22, -28, 0.2], [15, 20, -10, 1.3], [18, 18, 34, 1.45], [31, 18, 34, 1.45], [33, 28, 22, 1.2], [48, 26, 22, 1.2]], off: [[6, -20, -18, -2.3], [16, -28, -20, -2.4], [31, -28, -20, -2.4], [35, -24, 0, -2.3], [48, -20, 2, -2.1]],
      lean: [[6, -0.06], [15, 0.1], [18, 0.34], [31, 0.34], [33, 0.5], [50, 0.3]],
      hits: [{ from: 16, to: 30, arm: 'main', dmg: 11, kb: 9, up: 4 }],
    } },
    /* one sweep lays a path of petals (`road`), he walks down it, one full swing */
    rd: { dmg: 21, from: {
      name: 'The Long Road', total: 82, fin: true, noWeak: true, ub: true, chase: true, road: 12, drive: [35, 46, 20], legBase: STANCE,
      legs: [[7, 20, 0, -20, 0], [18, 26, 0, -24, 0], [26, 14, 0, -14, 0], [34, 10, 0, -22, 0], [38, 26, -10, -20, 0], [41, 2, 0, -2, -12], [44, 40, 0, -38, 0], [70, 38, 0, -36, 0]], dip: [[7, 12], [18, 18], [26, 2], [34, 8], [44, 16], [70, 14]],
      main: [[7, -4, 28, 1.8], [12, -10, 28, 2.0], [19, 40, 14, 0.2], [24, 36, -8, -0.3], [32, -16, -26, -2.5], [40, -22, -26, -2.8], [42, 8, -40, -1.5], [44, 38, -10, -0.1], [49, 26, 26, 0.9], [70, 24, 26, 0.9]], off: [[7, -20, 4, -2.2], [19, -28, 0, -2.6], [32, 12, 6, -1.2], [40, 14, 6, -1.2], [44, -26, 4, -2.6], [70, -24, 6, -2.4]],
      lean: [[7, 0.24], [12, 0.2], [19, 0.4], [26, 0], [34, -0.18], [40, -0.2], [44, 0.34], [49, 0.46], [70, 0.36]],
      hits: [{ from: 44, to: 48, arm: 'main', dmg: 21, kb: 11, up: 4 }],
    } },
  },
});
/* The Matador's away + S: the cape. One track with two parts. The bait: open from `on` to `off`, then he folds it, open to anything, until `miss`.
 * The answer, when a blow has met the cape: from `ans` he lets them run past, turns on `turn`, and the cut lands on `cut` (see capeCatch) */
HERO_TOOL.matador = { t: 9, from: {
  name: 'After You', total: 99, fin: true, noWeak: true, cape: { on: 9, off: 32, miss: 66, ans: 69, turn: 78, cut: 83, dmg: 14 }, legBase: STANCE,
  legs: [[7, 6, 0, -3, 0], [32, 6, 0, -3, 0], [38, 16, 0, -14, 0], [56, 16, 0, -14, 0], [65, 14, 0, -12, 0], [69, 6, 0, -3, 0], [75, 8, 0, -6, 0], [78, 14, 0, -14, 0], [83, 38, 0, -34, 0], [93, 30, 0, -26, 0]],
  dip: [[7, -3], [32, -3], [38, 7], [56, 5], [65, 2], [69, -3], [76, -3.5], [83, 15], [93, 9]],
  main: [[7, -16, 18, 2.3], [32, -18, 16, 2.4], [40, -6, 28, 1.9], [54, -4, 28, 1.9], [65, 16, 10, -0.5], [69, -18, 16, 2.4], [75, -26, -4, 3.1], [79, -20, -26, 3.8], [81, 6, -40, 4.9], [83, 41, -6, TAU], [87, 34, 14, TAU + 0.5], [93, 28, 14, TAU + 0.4]],
  /* a shake of the cloth every 8 steps */
  off: [[8, 43, -10, 0.02], [10, 42, -17, -0.12], [12, 43, -6, 0.12], [14, 43, -10, 0.02], [16, 43, -10, 0.02], [18, 42, -17, -0.12], [20, 43, -6, 0.12], [22, 43, -10, 0.02], [24, 43, -10, 0.02], [26, 42, -17, -0.12], [28, 43, -6, 0.12], [32, 43, -10, 0.02],
    [38, 26, 26, 0.9], [54, 18, 30, 1.2], [65, 27, 10, 0.3], [69, 43, -10, 0.02], [73, 34, -28, -0.5], [77, 2, -43, -1.5], [83, -32, -10, -3.3], [93, -24, 10, -3.5]],
  lean: [[7, -0.1], [32, -0.14], [38, 0.2], [54, 0.16], [65, -0.03], [69, -0.14], [76, -0.2], [79, -0.16], [83, 0.34], [93, 0.2]],
  hits: [],
} };
/* one dart, overarm: the lever lies back along the dart, then whips over the top */
BACK_HEAVY.calavera = {
  name: 'Word Sent Ahead', t: 32, post: 16, total: 38, fire: 22, arrow: { kind: 'dart', dmg: 11, speed: 11, life: 52, vy: -0.3 },
  main: [[8, 34, -12, -0.5], [18, 36, -14, -0.5], [23, -8, 20, 0.6], [30, -6, 22, 0.6]],
  off: [[8, -22, -16, -3.2], [18, -26, -18, -3.25], [20, -8, -36, -2.6], [22, 14, -38, -1.4], [25, 38, -14, 0.2], [30, 32, 12, 0.7]],
  lean: [[8, -0.2], [18, -0.28], [22, 0.16], [25, 0.36], [30, 0.3]],
  hits: [],
};
/* a dart loses its way for the last DART_DROP steps: it drops into the sand and hurts nobody */
const DART_DROP = 12;
/* his darts while the ghost is out. `walk`: his feet stay free. They fly further than Word Sent Ahead, because he is backing up */
const ghostDart = (f, total, dmg, name) => ({
  name, total, walk: true, fire: f, arrow: { kind: 'dart', dmg, speed: 11, life: 66, vy: -0.3 },
  main: [[f - 12, 34, -12, -0.5], [f - 4, 36, -14, -0.5], [f + 1, -8, 20, 0.6], [f + 12, -6, 22, 0.6]],
  off: [[f - 12, -22, -16, -3.2], [f - 4, -26, -18, -3.25], [f - 2, -8, -36, -2.6], [f, 14, -38, -1.4], [f + 3, 38, -14, 0.2], [f + 12, 32, 12, 0.7]],
  lean: [[f - 12, -0.16], [f - 4, -0.24], [f, 0.14], [f + 3, 0.3], [f + 12, 0.22]],
  hits: [],
});

for (const ch of [...CHARACTERS, ...SOLDIERS]) {
  const kit = KITS[ch.id];
  /* heroes get the speed and damage written in MOVESET and FAC_MOVES; soldiers keep their own timing */
  ch.combo = COMBOS[ch.id] ? ['n', 'n2', 'n3'] : ch.elite ? ['n', 'n'] : ['n'];
  ch.punch = buildMoveKeys(ch, JSON.parse(JSON.stringify(WEAPONS[ch.weapon].grip2 !== null ? { ...PUNCH, ...PUNCH_TWO_HANDED } : { ...PUNCH })));
  ch.kick = buildMoveKeys(ch, kit ? retime(KICK, 11, 3) : { ...KICK });
  ch.sweep = buildMoveKeys(ch, kit ? retime(SWEEP, 19, 6) : { ...SWEEP });
  if (kit) {
    const F = FAC_MOVES[FACTION_OF[ch.id]], own = { n: ch.attack, n2: COMBOS[ch.id][0], n3: COMBOS[ch.id][1], s: ch.special };
    for (const code of ['n', 'n2', 'c3', 'c4', 'lp', 'j', 'n3', 'la', 's', 'fa', 'ba', 'fs', 'bh', 'rd', 'as']) {
      if (code === 'bh' && BACK_HEAVY[ch.id]) continue; /* their away + S is a projectile, built below */
      const H = MOVESET[ch.id][code] || (code === 'bh' && HERO_TOOL[ch.id]), at = kit.chain.indexOf(code);
      if (!H && !own[code]) continue;
      const M = { ...F[code], ...H };
      /* the swing of a Heavy Hitter's S or red finisher shrugs off hits for its last 10 steps */
      if ((code === 'n3' || code === 'rd') && F === FAC_MOVES.heavy) M.armor = 10;
      const adv = code === 's' || code === 'j' || code === 'as' || code === 'fs' ? null : code === 'fa' ? -8 : code === 'ba' ? -12 : code === 'bh' ? -20 : code === 'n3' ? -18 - (M.late | 0) : code === 'la' ? -26 : code === 'lp' ? -5 : at === kit.chain.length - 1 ? -14 : M.adv || F.adv;
      const mv = fitMove(M.from || own[code], M, adv), big = F === FAC_MOVES.heavy;
      if (code === 'j' || code === 'as') {
        /* an air attack cannot hit before this step of the jump, so a jump is always seen coming. Its dive waits for that too */
        mv.airMin = code === 'j' ? (big ? 20 : 18) : big ? 28 : 24;
        if (mv.dive) mv.dive[0] = firstActive(mv);
      }
      if (code === 'rd') {
        /* nothing blocks it, so a miss has to cost: open for 34 steps */
        mv.total = mv.hits[0].to + 34; mv.hits[0].ub = true;
        for (const k of MOVE_TRACKS) if (mv[k]) mv[k] = mv[k].filter(a => a[0] < mv.total - 4);
      }
      if (code === 'bh') {
        /* a block leaves them open for 20 steps, however late the blow was met */
        mv.armor = M.from.armor || null;
        for (const h of mv.hits) h.adv = -20;
      }
      if (code === 'fs') {
        /* a blocked charge keeps the turn (Grapplers only just) and hurts a little through the block */
        mv.armor = M.armor ? [M.t - M.armor, M.t] : null;
        const h = mv.hits[mv.hits.length - 1];
        h.adv = F === FAC_MOVES.grappler ? 1 : 4; h.chip = ch.id === 'lubu' ? 4 : 2;
      }
      ch[MOVE_PROP[code]] = buildMoveKeys(ch, mv);
    }
  } else {
    ch.attack = buildMoveKeys(ch, ch.attack);
    ch.special = buildMoveKeys(ch, ch.special);
    ch.airKick = buildMoveKeys(ch, { ...AIR_KICK, hits: AIR_KICK.hits.map(h => ({ ...h })) });
    ch.lowPoke = buildMoveKeys(ch, { ...LOW_POKE });
    ch.launcher = buildMoveKeys(ch, { ...LAUNCHER });
  }
  ch.fac = FACTION_OF[ch.id] || null;
  if (NATION[ch.id]) { ch.flag = NATION[ch.id][0]; ch.country = NATION[ch.id][1]; }
  if (kit) {
    ch.style = kit.style; ch.chainSeq = kit.chain; ch.sta = kit.sta || 1; ch.crush = kit.crush || 1; ch.freeDash = !!kit.freeDash;
    const bh = BACK_HEAVY[ch.id];
    if (bh) ch.backHeavy = buildMoveKeys(ch, retime(bh, bh.t - firstActive(bh), bh.post));
    if (ch.special.ghost) { ch.dartLight = buildMoveKeys(ch, ghostDart(18, 52, 4, 'Dart')); ch.dartHeavy = buildMoveKeys(ch, ghostDart(28, 64, 6, 'Heavy Dart')); }
    if (AIR_GRABS[ch.id]) ch.airGrab = buildMoveKeys(ch, AIR_GRABS[ch.id]);
    /* a heavy can be feinted (cancelled with the grab key) until just before it swings or leaps */
    for (const mv of [ch.attack3, ch.fwdHeavy, ch.backHeavy, ch.launcher]) if (mv && !mv.evade && !mv.cape) mv.feintEnd = Math.min(firstActive(mv) - 4, mv.hop ? mv.hop[0] : 999, mv.arc ? mv.arc[0] : 999, mv.drive ? mv.drive[0] + 6 : 999);
    /* what blocking cannot stop: the finisher, and the roars. The bright flash comes RED_FLASH steps before the blow, and ends the time for a feint */
    for (const mv of [ch.finisher, ch.special]) if (mv && (mv.ub || mv.roar)) { mv.red = mv.ub ? firstActive(mv) : mv.roar.f; mv.flash = Math.max(0, mv.red - RED_FLASH); }
    ch.finisher.feintEnd = ch.finisher.flash;
    /* a special out of a landed heavy starts this far in */
    ch.special.cancelAt = ch.fac === 'heavy' ? firstActive(ch.special) - 12 : { zhangfei: 10, drunkfei: 38, caocao: 36 }[ch.id] || 0;
  }
  /* hit height: h = high (ducked by crouching), m = mid, l = low (crouch-block only), o = overhead (stand-block only).
   * hv marks heavy hits: a heavy that takes the last health sets up an execution instead of a plain knockout. */
  const lvl = (mv, lv, hv) => { if (mv) for (const h of mv.hits) { if (!h.lv) h.lv = lv; if (hv) h.hv = true; } };
  lvl(ch.attack, 'h'); lvl(ch.attack2, 'm'); lvl(ch.attack3, 'o', true); lvl(ch.special, 'm', true); if (kit) lvl(ch.launcher, 'm', true);
  lvl(ch.kick, 'm'); lvl(ch.airKick, 'o'); lvl(ch.punch, 'h');
  lvl(ch.fwdLight, 'm'); lvl(ch.backLight, 'h'); lvl(ch.fwdHeavy, 'm', true); lvl(ch.backHeavy, 'm', true); lvl(ch.airHeavy, 'o', true); lvl(ch.finisher, 'm', true);
  /* only the launcher throws the opponent into the air: no other attack pops them up high */
  if (kit) for (const k of Object.values(MOVE_PROP)) if (ch[k] && k !== 'special' && k !== 'launcher') for (const h of ch[k].hits) { delete h.launch; if ((h.up ?? 3) > 8) h.up = 8; }
  if (!ch.guard.off) ch.guard.off = ch.idle.off;
  CHAR[ch.id] = ch;
}

const MOVES = MOVE_PROP;
/* sent over the network by index: only ever append */
const MOVE_CODES = ['n', 's', 'k', 'j', 'p', 'n2', 'n3', 'lp', 'sw', 'bh', 'la', 'fa', 'ba', 'fs', 'as', 'c3', 'c4', 'rd', 'ag', 'dl', 'dh'];
const COMBO_MOVES = new Set(['n', 'n2', 'n3', 'k']);

/* 루팅 무기: 비주얼만이 아니라 공격 모션·콤보도 무기 종류에 맞춤 */
const PIKE_IDLE = { main: [14, 8, -0.25], off: [0, 0, 0], lean: 0 };
const PIKE_GUARD = { main: [14, -6, -1.45], off: [0, 0, 0], lean: -0.12 };
function makeLootKit(idle, guard, atks) {
  const shell = { idle };
  const kit = { idle, guard, combo: ['n', 'n2', 'n3'], chain: 99 };
  kit.attack = buildMoveKeys(shell, atks[0]);
  kit.attack2 = buildMoveKeys(shell, atks[1]);
  kit.attack3 = buildMoveKeys(shell, atks[2]);
  kit.punch = buildMoveKeys(shell, { ...PUNCH, ...PUNCH_TWO_HANDED });
  return kit;
}
const LOOT_KITS = {
  pike: makeLootKit(PIKE_IDLE, PIKE_GUARD, [
    {
      total: 16, lunge: [4, 4],
      main: [[2, 4, 6, -0.1], [6, 40, 8, 0.02], [10, 38, 8, 0.02]],
      lean: [[2, -0.06], [6, 0.34], [10, 0.3]],
      hits: [{ from: 4, to: 9, arm: 'main', dmg: 10, kb: 6, up: 2 }],
    },
    {
      total: 20, lunge: [5, 3.5],
      main: [[3, 8, -6, -0.55], [7, 36, 6, 0.08], [12, 34, 12, 0.4]],
      lean: [[3, -0.1], [7, 0.28], [12, 0.24]],
      hits: [{ from: 5, to: 11, arm: 'main', dmg: 9, kb: 5, up: 3 }],
    },
    {
      total: 26, fin: true, lunge: [7, 5.5],
      main: [[4, -10, 2, -0.18], [9, 44, 10, 0.04], [16, 42, 10, 0.04]],
      lean: [[4, -0.14], [9, 0.4], [16, 0.36]],
      hits: [{ from: 7, to: 15, arm: 'main', dmg: 14, kb: 10, up: 4 }],
    },
  ]),
  saber: makeLootKit(SABER_IDLE, SABER_GUARD, [
    {
      total: 18, lunge: [5, 3.5],
      main: [[3, -8, -28, -2.5], [7, 34, -4, -0.15], [11, 28, 16, 1.05]],
      lean: [[3, -0.12], [7, 0.22], [11, 0.26]],
      hits: [{ from: 5, to: 11, arm: 'main', dmg: 9, kb: 6, up: 2 }],
    },
    {
      total: 20, lunge: [4, 3],
      main: [[3, 22, 18, 1.35], [7, 32, -8, -0.85], [12, 24, -28, -1.55]],
      lean: [[3, 0.18], [7, 0], [12, -0.12]],
      hits: [{ from: 4, to: 10, arm: 'main', dmg: 8, kb: 5, up: 7 }],
    },
    {
      total: 24, fin: true, lunge: [7, 4.5],
      main: [[5, -10, -28, -2.6], [9, 36, -2, -0.1], [14, 28, 18, 1.15]],
      lean: [[5, -0.14], [9, 0.28], [14, 0.28]],
      hits: [{ from: 7, to: 14, arm: 'main', dmg: 12, kb: 9, up: 4 }],
    },
  ]),
};
LOOT_KITS.spear = LOOT_KITS.pike;

const lootKit = p => (p.lootWep && LOOT_KITS[p.lootWep]) || null;
const moveOf = p => {
  const key = MOVES[p.mv] || 'attack';
  const kit = lootKit(p);
  if (kit && (p.mv === 'n' || p.mv === 'n2' || p.mv === 'n3')) return kit[key] || kit.attack;
  if (kit && p.mv === 'p' && kit.punch) return kit.punch;
  return CHAR[p.c][key] || CHAR[p.c].attack;
};

const AI_RANGE = { liubei: 62, guanyu: 90, zhangfei: 72, drunkfei: 56, caocao: 90, zhaoyun: 68, lubu: 124, huangzhong: 300, enforcer: 100, sword: 72, pike: 112, archer: 400, elite: 88 };
const AI_SP_RANGE = { liubei: 75, guanyu: 115, zhangfei: 150, drunkfei: 170, caocao: 960, zhaoyun: 160, lubu: 135, huangzhong: 380, enforcer: 190, sword: 0, pike: 0, archer: 0, elite: 0 };
const DRUNK_MAX = 100;
const isFei = id => id === 'zhangfei' || id === 'drunkfei';
const drunkLevel = p => (CHAR[p.c] && CHAR[p.c].drunk ? clamp((p.drunk || 0) / DRUNK_MAX, 0, 1) : 0);
const storyIdOf = c => (CHAR[c] && CHAR[c].storyOf) || c;

/* ----------------------------- 유틸 ----------------------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleKeys(keys, f) {
  if (f <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (f <= b[0]) {
      const a = keys[i - 1];
      let t = (f - a[0]) / (b[0] - a[0] || 1);
      t = 0.5 * t + 0.5 * t * t * (3 - 2 * t);
      const out = [];
      for (let j = 1; j < a.length; j++) out.push(a[j] + (b[j] - a[j]) * t);
      return out;
    }
  }
  return keys[keys.length - 1].slice(1);
}

/* 2관절 IK: 어깨(엉덩이) → 손(발) 목표점. bend 부호로 팔꿈치/무릎 방향 결정 */
function ik(sx, sy, tx, ty, l1, l2, bend) {
  let dx = tx - sx, dy = ty - sy;
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.01;
  if (d > maxD) { tx = sx + dx / d * maxD; ty = sy + dy / d * maxD; d = maxD; }
  d = Math.max(d, 0.001);
  const base = Math.atan2(ty - sy, tx - sx);
  const off = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const ea = base + bend * off;
  return { ex: sx + Math.cos(ea) * l1, ey: sy + Math.sin(ea) * l1, hx: tx, hy: ty };
}

/* ----------------------------- 포즈 (절차적 애니메이션) -----------------------------
 * 렌더링과 히트 판정이 같은 포즈를 공유하므로 "보이는 무기 = 판정"이 된다.
 * 좌표는 발 위치(0,0) 기준, 오른쪽을 바라보는 로컬 좌표.
 */
const weaponId = p => p.lootWep || CHAR[p.c].weapon;

/* ----------------------------- idle animations -----------------------------
 * Drawing only. The simulation asks for poses with now = 0 and then none of this applies, so hits never depend on a clock.
 *   rest   how the weapon is carried, in place of the plain ready stance, while standing and walking: main hand [x, y, angle, grip], off hand [x, y, angle]
 *   cr, lean, hx, feet   the body while standing: crouch, lean, hips forward, [front, back] foot along the ground
 *   len    one loop in ms. m, o, l, c, h, n: keys [ms, ...] for main hand, off hand, lean, crouch, hips and head tilt, all added on top of the rest
 *   sway   [times per loop, hips, lean, dip]: the quiet motion underneath;  still  how much of the normal breathing is held back
 *   free   the off hand lets go of a two-handed weapon;  plant  length of the shaft below the hand grip: its end stands on the sand
 *   out    steps to blend out into an attack (4 if not given);  snd  [ms, sound] very quiet, see idleSound
 * Keys start and end at 0, and the first half second is quiet because the loop starts over each time a fighter stops. */
const IDLES = {
  liubei: { len: 5000, rest: [[-3, 4, 0.1, 0], [-25, 3, -2.25]], cr: 9, lean: 0.14, hx: 0, feet: [5, -6], still: 0.6, sway: [2, 0.6, 0.015, 1.2],
    /* the rear blade flips once between the fingers */
    o: [[2300, 0, 0, 0], [2600, -2, 4, 0.5], [2760, -3, -2, -0.9], [3180, -3, -6, -5.9], [3400, 0, 3, -6.7], [3650, 0, 0, -TAU], [5000, 0, 0, -TAU]],
    n: [[2250, 0], [2600, -0.16], [3300, -0.16], [3700, 0]] },
  zhaoyun: { len: 4000, rest: [[-2, 2, 0.1, 0], [-9, 10, 0]], cr: 0, lean: 0, hx: 0, feet: [0, 0], still: 0.4, sway: [2, 5.5, 0.07, 1.5],
    /* the khopesh turns one slow circle at the hip */
    m: [[700, 0, 0, 0], [1200, 3, 1, 1.35], [1800, 0, 4, 3.1], [2300, -3, 0, 4.7], [2800, 0, 0, TAU], [4000, 0, 0, TAU]],
    n: [[2700, 0], [3000, -0.14], [3500, -0.14], [3800, 0]] },
  caocao: { len: 4000, rest: [[-5, 11, -0.2, 0], [-2, 1, 2.0]], cr: -3.7, lean: -0.05, hx: 0, feet: [-4, 3], still: 1, sway: [1, 0, 0.012, 0.8],
    /* three taps of the vine staff on the greave, then a look up and a nod to the stands */
    o: [[500, 0, 0, 0], [760, -5, 5, 0.4], [900, -1, 9, -0.75], [960, -1, 9, -0.75], [1120, -5, 5, 0.4], [1250, -1, 9, -0.75], [1310, -1, 9, -0.75], [1470, -5, 5, 0.4], [1600, -1, 9, -0.75], [1680, -1, 9, -0.75], [1950, 0, 0, 0]],
    l: [[2000, 0], [2300, -0.05], [2600, 0.06], [3000, 0]],
    n: [[2000, 0], [2250, -0.3], [2450, -0.3], [2650, 0.36], [2850, 0.3], [3150, 0]],
    snd: [[900, 'tap'], [1250, 'tap'], [1600, 'tap']] },
  huangzhong: { len: 5000, rest: [[-2, 8, 0, 0], [-16, 16, 0]], cr: 0, lean: -0.1, hx: -5, feet: [2, 2], still: 0.3, sway: [1, 1.5, 0.02, 1],
    /* plucks the string, licks a finger, holds it up to the wind */
    o: [[600, 0, 0, 0], [950, 23, -11, 0], [1050, 23, -11, 0], [1250, 12, -11, 0], [1300, 8, -9, 0], [1700, 8, -9, 0], [2150, 24, -36, 0], [2500, 24, -36, 0], [2900, 22, -64, 0], [3900, 23, -65, 0], [4500, 0, 0, 0]],
    n: [[1800, 0], [2150, 0.16], [2500, 0.16], [2850, -0.24], [3800, -0.24], [4300, 0]],
    h: [[2600, 0], [3000, 3], [3800, 3], [4400, 0]], snd: [[1250, 'pluck']] },
  zhangfei: { len: 4000, rest: [[-2, 5, 0.1, 0], [-2, 3, 0]], cr: 2, lean: 0.04, hx: 0, feet: [4, -5], still: 0, sway: [2, 1, 0.025, 2],
    /* rolls the shoulders, knocks the axe heads together twice, rolls the neck */
    m: [[300, 0, 0, 0], [550, -3, -8, -0.2], [850, -7, 2, 0.15], [1150, 0, 0, 0], [1450, 8, 4, -0.95], [1600, 2, 4, -1.3], [1780, 9, 3, -0.9], [1940, 2, 4, -1.3], [2060, 5, 4, -1.15], [2500, 0, 0, 0]],
    o: [[300, 0, 0, 0], [600, 4, -8, 0.2], [900, 7, 2, -0.15], [1150, 0, 0, 0], [1450, 17, 6, 0.5], [1600, 21, 5, 0.95], [1780, 16, 5, 0.5], [1940, 21, 5, 0.95], [2060, 18, 5, 0.8], [2500, 0, 0, 0]],
    l: [[300, 0], [600, -0.09], [900, 0.05], [1150, 0], [1600, 0.08], [2060, 0.08], [2500, 0]],
    n: [[2500, 0], [2750, 0.36], [3050, 0.2], [3300, -0.4], [3550, -0.2], [3800, 0]], snd: [[1600, 'clink'], [1940, 'clink']] },
  drunkfei: { len: 5000, rest: [[-5, 9, 0, 0], [-4, 8, 0]], cr: 2, lean: 0, hx: 0, feet: [2, -2], still: 0, sway: [2, 5, 0.06, 2.5],
    /* tips too far, catches himself over the front leg, hiccups */
    l: [[1900, 0], [2500, 0.34], [2650, 0.36], [2900, -0.2], [3200, -0.08], [3500, 0], [3640, -0.12], [3850, 0]],
    h: [[1900, 0], [2500, 11], [2650, 12], [2950, -5], [3400, 0]],
    c: [[2000, 0], [2600, 9], [2850, 3], [3200, 2], [3560, 4], [3640, -3], [3900, 0]],
    m: [[1900, 0, 0, 0], [2300, 10, 6, 0], [2600, 18, 14, 0], [2900, 6, 4, 0], [3400, 0, 0, 0]],
    o: [[1900, 0, 0, 0], [2300, -26, 2, 0], [2600, -42, -14, 0], [2900, -32, 4, 0], [3400, 0, 0, 0]],
    n: [[2000, 0], [2500, 0.2], [2900, -0.2], [3500, 0.1], [3640, -0.36], [3950, 0]], snd: [[3600, 'hic']] },
  guanyu: { len: 6000, rest: [[1, 4, -1.28, 0], [-13, 29, 0]], cr: 0, lean: 0.02, hx: 0, feet: [2, -3], still: 0.5, sway: [3, 6, 0.05, 2], free: true, out: 8,
    /* a shrug bumps the axe higher on the shoulder */
    m: [[4200, 0, 0, 0], [4450, 0, 5, -0.07], [4620, 0, -8, 0.16], [4800, 0, -3, 0.04], [4950, 0, 1, -0.04], [5200, 0, 0, 0]],
    c: [[4200, 0], [4450, 6], [4620, -2], [4950, 2], [5200, 0]],
    n: [[4250, 0], [4600, 0.16], [5000, 0]], snd: [[600, 'hum0'], [1600, 'hum1'], [2600, 'hum2'], [3500, 'hum0']] },
  lubu: { len: 4000, rest: [[1, 9, -0.87, 14], [-7, 41, 0]], cr: -3.8, lean: -0.04, hx: 0, feet: [-5, 4], still: 1, free: true, plant: 54, out: 8,
    /* a sentry made of clockwork: chin, halberd, shoulders, hips, one a second, each in a snap */
    n: [[800, 0], [880, -0.22], [3800, -0.22], [3880, 0]],
    m: [[1800, 0, 0, 0], [1880, 3, -5, 0.05], [3800, 3, -5, 0.05], [3880, 0, 0, 0]],
    o: [[2800, 0, 0, 0], [2880, -4, -4, 0], [3800, -4, -4, 0], [3880, 0, 0, 0]],
    l: [[2800, 0], [2880, -0.07], [3800, -0.07], [3880, 0]], beat: [880, 1880, 2880, 3880] },
  enforcer: { len: 4000, rest: [[0, 0, 0, 0], [0, 0, 0]], cr: 4, lean: 0.08, hx: 0, feet: [5, -5], still: 0.4, sway: [2, 6, 0.04, 2],
    /* dribbles a puck that is not there (tap, tap-tap), then looks up and chews */
    m: [[500, 0, 0, 0], [680, 3, -5, -0.16], [820, 9, 0, 0.1], [1200, 9, 0, 0.1], [1340, 2, -5, -0.1], [1460, -5, 0, 0.16], [1560, 1, -5, -0.14], [1680, 8, 0, 0.1], [2000, 0, 0, 0]],
    n: [[300, 0], [600, 0.2], [1750, 0.2], [2100, -0.24], [3500, -0.24], [3800, 0]], snd: [[820, 'tap'], [1460, 'tap'], [1680, 'tap']] },
  matador: { len: 5000, rest: [[-4, 14, 1.75, 0], [0, 0, 0]], cr: -3.6, lean: -0.04, hx: 0, feet: [-7, 7], still: 0.8, sway: [1, 0.8, 0.012, 0.6],
    /* lifts the folded cape in front of him, shakes the crease out of it, looks, satisfied */
    o: [[900, 0, 0, 0], [1300, 8, -14, -0.35], [1480, 10, -24, -0.5], [1640, 8, -9, -0.22], [1820, 10, -22, -0.46], [1980, 8, -9, -0.22], [2250, 8, -14, -0.35], [3500, 8, -14, -0.35], [4200, 0, 0, 0]],
    n: [[1900, 0], [2300, -0.3], [3000, -0.3], [3250, 0.16], [3500, -0.06], [3800, 0.1], [4300, 0]] },
  calavera: { len: 5000, rest: [[-6, 16, 0.9, 0], [0, -3, 0.25]], cr: 0, lean: -0.03, hx: -4, feet: [2, 0], still: 0.5, sway: [1, 1.5, 0.02, 1.2],
    /* a candle stub from his sash: shelters the flame, nods to somebody beside him who is not there, puts it away */
    m: [[700, 0, 0, 0], [1000, -10, 6, 0.4], [1500, 10, -28, 0], [3900, 10, -28, 0], [4300, -10, 6, 0.4], [4700, 0, 0, 0]],
    o: [[1300, 0, 0, 0], [1800, 48, -6, 0], [3500, 48, -6, 0], [3950, 0, 0, 0]],
    n: [[1300, 0], [1700, 0.2], [2300, 0.2], [2550, -0.22], [2750, 0.16], [2950, -0.16], [3200, 0.1], [3700, 0.14], [4200, 0]] },
};

Object.assign(AI_RANGE, { matador: 84, calavera: 74 });
Object.assign(AI_SP_RANGE, { matador: 130, calavera: 420 });

/* follows how long each drawn fighter has stood still. rw: weight of the rest stance, iw: weight of the idle motion, it: place in the loop */
function trackIdle(p, now) {
  const I = IDLES[p.c];
  if (!I || !(now > 0) || now === p.iNow) return;
  const first = p.iNow === undefined, ms = first ? 0 : clamp(now - p.iNow, 0, 100);
  p.iNow = now;
  const salute = inIntro1() && game.pt >= IN_B && game.pt <= IN_VS + 8;
  const up = p.g && p.af < 0 && !p.cr && !p.ex && !p.mount && !p.lootWep && !salute && !victoryOf(p);
  const stand = up && p.st === ST.IDLE, carry = stand || (up && p.st === ST.WALK);
  if (first) { p.iw = stand ? 1 : 0; p.rw = carry ? 1 : 0; p.it = 0; return; }
  if (p.st === ST.HIT || p.st === ST.BLOCK || p.st === ST.HELD || p.st === ST.DOWN || p.st === ST.KO) { p.iw = p.rw = 0; return; }
  const out = ms / ((p.st === ST.ATK && I.out || 4) * SIM_MS);
  if (stand) {
    if (p.iw <= 0) p.it = p.idx === 1 ? 240 : 0;
    const was = p.it;
    p.it = (p.it + ms) % I.len;
    if (I.snd) for (const [t, name] of I.snd) if (was < t && p.it >= t) idleSound(p, name);
  }
  p.iw = clamp(p.iw + (stand ? ms / 380 : -out), 0, 1);
  p.rw = clamp(p.rw + (carry ? ms / 260 : -out), 0, 1);
}

/* only in a live fight, and never when the two are close */
function idleSound(p, name) {
  const g = game;
  if (!g || g.mode === 'story' || g.trailer || g.phase !== PHASE.FIGHT || g.players[p.idx] !== p || Math.abs(g.players[0].x - g.players[1].x) < 120) return;
  if (name === 'tap') Sound.tone(420, 260, 0.05, 'triangle', 0.035);
  else if (name === 'clink') Sound.tone(2100, 1900, 0.09, 'triangle', 0.025);
  else if (name === 'pluck') Sound.tone(330, 326, 0.5, 'triangle', 0.04);
  else if (name === 'hic') Sound.tone(380, 620, 0.07, 'sine', 0.035);
  else { const f = [147, 165, 196][+name[3]]; Sound.tone(f, f, 0.7, 'sine', 0.035); }
}

/* what the idle adds to a fighter's pose right now, or null. Always null for the simulation (now = 0) */
function idleMotion(p, now) {
  const I = IDLES[p.c];
  if (!I || !(now > 0) || !(p.rw > 0 || p.iw > 0)) return null;
  const ease = w => w * w * (3 - 2 * w), iw = ease(p.iw), rw = ease(p.rw), t = p.it;
  const at = (k, n) => (k ? sampleKeys(k, t) : [0, 0, 0].slice(0, n));
  const turn = a => Math.atan2(Math.sin(a), Math.cos(a)); /* a finished full turn must not unwind while blending out */
  const m = at(I.m, 3), o = at(I.o, 3), [rm, ro] = I.rest, [n, sx, sl, sd] = I.sway || [0, 0, 0, 0], a = TAU * n * t / I.len;
  return {
    I, t, iw, rw, still: 1 - iw * I.still,
    m: [rm[0] * rw + m[0] * iw, rm[1] * rw + m[1] * iw, rm[2] * rw + turn(m[2]) * iw, rm[3] * rw],
    o: [ro[0] * rw + o[0] * iw, ro[1] * rw + o[1] * iw, ro[2] * rw + turn(o[2]) * iw],
    lean: (I.lean + at(I.l, 1)[0] + Math.sin(a) * sl) * iw, cr: (I.cr + at(I.c, 1)[0] + (1 - Math.cos(a * 2)) / 2 * sd) * iw,
    hx: (I.hx + at(I.h, 1)[0] + Math.sin(a) * sx) * iw, ht: at(I.n, 1)[0] * iw, ff: I.feet[0] * iw, fb: I.feet[1] * iw,
    skirt: Math.cos(a) * 0.035 * sx * iw,
  };
}

function computePose(p, now) {
  const ch = CHAR[p.c], wd = WEAPONS[weaponId(p)];
  const kit = lootKit(p);
  const style = kit || ch;
  const A = p.af >= 0 ? moveOf(p) : null;
  const IM = idleMotion(p, now);
  let m, o, lean, GA = null;
  const VD = victoryOf(p), VP = VD ? victoryPose(p, VD, style, now) : null;
  if (VP) {
    m = VP.m; o = VP.o; lean = VP.lean; GA = VP;
  } else if (A && A.guardArms) {
    m = style.guard.main.slice();
    o = A.offPunch ? sampleKeys(A.offK, p.af) : (style.guard.off || style.idle.off).slice();
    lean = sampleKeys(A.leanK, p.af)[0];
  } else if (A) {
    m = sampleKeys(A.mainK, p.af);
    o = A.offK ? sampleKeys(A.offK, p.af) : style.idle.off.slice();
    lean = sampleKeys(A.leanK, p.af)[0];
    if (A.alt) m[1] += (p.an % 2 ? -1 : 1) * A.alt * Math.sin(Math.PI * p.af / A.total);
  } else if (p.st === ST.GUARD || p.st === ST.BLOCK) {
    m = style.guard.main.slice(); o = (style.guard.off || style.idle.off).slice(); lean = style.guard.lean;
    if (p.st === ST.BLOCK) { lean -= 0.14; m[0] -= 4; }
  } else if (p.st === ST.GRAB) {
    GA = grabAnim(p, style);
    m = GA.m; o = GA.o; lean = GA.lean;
  } else {
    m = style.idle.main.slice(); o = style.idle.off.slice(); lean = style.idle.lean;
    const br = Math.sin(now * 0.004 + p.idx * 2) * (IM ? IM.still : 1);
    m[1] += br * 1.5; m[2] += br * 0.04; o[1] += br * 1.2;
    if (p.ex) { const pant = Math.sin(now * 0.012); lean += 0.24 + pant * 0.04; m[1] += 9 + pant * 2; o[1] += 9 + pant * 2; }
    if (inIntro1() && p.st === ST.IDLE) {
      /* intro salute: weapon raised high */
      const t = game.pt, s = clamp(Math.min((t - IN_B) / 12, (IN_VS + 8 - t) / 14), 0, 1), e = s * s * (3 - 2 * s);
      if (e > 0) {
        m[0] += (4 - m[0]) * e; m[1] += (-42 - m[1]) * e; m[2] += (nearAngle(-1.45, m[2]) - m[2]) * e;
        if (wd.dual) { o[0] += (14 - o[0]) * e; o[1] += (-36 - o[1]) * e; o[2] += (nearAngle(-1.2, o[2]) - o[2]) * e; }
        lean -= 0.1 * e;
      }
    }
    if (ch.drunk) {
      const sway = Math.sin(now * 0.007 + p.idx) * (0.05 + drunkLevel(p) * 0.12);
      lean += sway;
      m[0] += Math.sin(now * 0.009 + p.idx) * (1.5 + drunkLevel(p) * 3);
    }
  }

  let ole = null; /* the Matador who has just let this fighter run past */
  let bob = 0, crouch = 0, LP = null; /* LP: pose of the loser in an execution */
  switch (p.st) {
    case ST.WALK: bob = -Math.abs(Math.sin(p.wp)) * 3; lean += 0.07 * Math.sign(p.vx * p.f); break;
    case ST.IDLE: bob = Math.sin(now * 0.004 + p.idx * 2) * 1.2 * (IM ? IM.still : 1); crouch = 2; break;
    case ST.HIT:
      ole = caped(p);
      if (ole) {
        /* ran into the cape: still running, arms first, then bent over with nothing in front of them */
        const t = ole.af - moveOf(ole).cape.ans, k = part01(t, 9, 13);
        lean = 0.62 - 0.1 * k; m = [26 - 8 * k, -2 + 22 * k, 0.5]; o = [22 - 10 * k, 4 + 18 * k, 0.4]; crouch = 8 + 4 * k;
      } else if (p.dz > 0 && p.g) {
        /* dazed: swaying on the spot, arms hanging */
        const sw = Math.sin(now * 0.007 + p.idx * 3);
        lean = -0.12 + sw * 0.2; m = [8 + sw * 4, 30, 1.2]; o = [-8 + sw * 4, 30, 0.3]; crouch = 6 + Math.abs(sw) * 4;
      } else { lean -= 0.4; m = [6, 24, 0.6]; o = [-18, 10, 0.3]; }
      break;
    case ST.DASH: lean += 0.45; crouch = 8; break;
    case ST.KO: case ST.DOWN: lean -= 0.5; m = [10, 26, 0.9]; o = [-20, 6, 0.3]; break;
    case ST.HELD: {
      const hp = heldPath(game && game.players[1 - p.idx]);
      if (hp && hp.S) { LP = loserPose(hp.S, game.players[1 - p.idx].gt); m = [LP[0], LP[1], 1.1]; o = [LP[2], LP[3], 0.3]; lean = LP[4]; crouch = LP[5]; }
      else if (hp && hp.tag === 'kneel') { lean = 0.35 - hp.k * 0.25; crouch = 30 * hp.k; m = [6, 30, 1.3]; o = [-6, 30, 0.3]; }
      else { lean = hp && hp.tag === 'gut' ? 0.5 : -0.25; m = [10, 28, 1.1]; o = [-14, 22, 0.3]; }
      break;
    }
    case ST.AIR: lean += 0.05; break;
    case ST.GUARD: crouch = 5; if (Math.abs(p.vx) > 0.6) bob = -Math.abs(Math.sin(p.wp)) * 2; break;
    case ST.BLOCK: crouch = 7; break;
  }
  if (GA && GA.cr) crouch += GA.cr;
  if (A && A.dipK) crouch += sampleKeys(A.dipK, p.af)[0];
  const low = (p.cr && p.st !== ST.HIT && p.st !== ST.KO) || (A && A.crouch);
  if (low) { crouch += 24; lean += 0.1; }
  if (IM) {
    m = [m[0] + IM.m[0], m[1] + IM.m[1], m[2] + IM.m[2], (m[3] || 0) + IM.m[3]];
    o = [o[0] + IM.o[0], o[1] + IM.o[1], (o[2] || 0) + IM.o[2]];
    lean += IM.lean; crouch += IM.cr;
  }

  const hip = { x: IM ? IM.hx : 0, y: -SK.hip + crouch + bob - (VP ? VP.hop : 0) };
  const sh = { x: hip.x + Math.sin(lean) * SK.torso, y: hip.y - Math.cos(lean) * SK.torso };
  const tilt = IM && IM.ht ? IM.ht : LP ? LP[10] : GA && GA.ht ? GA.ht : 0, nk = lean * 1.1 + tilt * 0.6;
  const hd = { x: sh.x + Math.sin(nk) * (SK.neck + SK.headR), y: sh.y - Math.cos(nk) * (SK.neck + SK.headR) };

  const mainArm = ik(sh.x, sh.y, sh.x + m[0], sh.y + m[1], SK.upper, SK.fore, 1);
  let w = m[2];
  let grip = m[3] || 0;
  if (IM && IM.I.plant && IM.iw > 0) grip = mix(grip, -1 - mainArm.hy - IM.I.plant, IM.iw); /* the hand slides on the shaft, the shaft stays put */
  if (wd.rest && !A && (p.st === ST.IDLE || p.st === ST.WALK)) {
    const room = -3 - mainArm.hy; /* how far the hand is above the ground */
    if (Math.sin(w) * wd.rest > room) w = Math.asin(clamp(room / wd.rest, -1, 1));
  }
  let offArm, ow;
  if (wd.grip2 !== null && p.st !== ST.HIT && p.st !== ST.KO && p.st !== ST.DOWN && p.st !== ST.HELD && !(A && A.offPunch) && !((p.st === ST.GRAB || VP) && !(GA && GA.two))) {
    ow = w;
    const g2 = grip > 0 ? -14 : wd.grip2, fr = IM && IM.I.free ? IM.rw : 0;
    offArm = ik(sh.x, sh.y, mix(mainArm.hx + Math.cos(w) * g2, sh.x + o[0], fr), mix(mainArm.hy + Math.sin(w) * g2, sh.y + o[1], fr), SK.upper, SK.fore, 1);
  } else {
    ow = o[2];
    offArm = ik(sh.x, sh.y, sh.x + o[0], sh.y + o[1], SK.upper, SK.fore, 1);
  }

  let ff, fb;
  if (!p.g) {
    const tuck = clamp(-p.vy * 0.6, -6, 10);
    ff = [12, hip.y + 40 - tuck]; fb = [-10, hip.y + 48 - tuck * 0.5];
  } else if (p.st === ST.WALK || (A && A.walk && Math.abs(p.vx) > 0.6) || (p.st === ST.GUARD && Math.abs(p.vx) > 0.6)) {
    const s = Math.sin(p.wp), c = Math.cos(p.wp);
    ff = [3 + s * 15, -Math.max(0, c) * 9]; fb = [-3 - s * 15, -Math.max(0, -c) * 9];
  } else if (p.st === ST.GUARD || p.st === ST.BLOCK) {
    ff = [17, 0]; fb = [-17, 0];
  } else if (p.st === ST.DASH) {
    ff = [16, 0]; fb = [-28, -6];
  } else if (p.st === ST.ATK) {
    ff = [16 + lean * 30, 0]; fb = [-14 - lean * 12, 0];
  } else if (ole) {
    const t = ole.af - moveOf(ole).cape.ans, s = Math.sin(t * 0.9 + 1);
    ff = t < 11 ? [8 + s * 22, -Math.max(0, Math.cos(t * 0.9 + 1)) * 10] : [26, 0]; fb = t < 11 ? [2 - s * 22, -Math.max(0, -Math.cos(t * 0.9 + 1)) * 10] : [-8, 0];
  } else if (p.st === ST.HIT) {
    ff = [10, 0]; fb = [-18, 0];
  } else {
    ff = [14, 0]; fb = [-12, 0];
  }
  if (low && !(A && A.legK)) { ff = [20, 0]; fb = [-20, 0]; }
  if (A && A.legK) {
    const L = sampleKeys(A.legK, p.af); /* front foot, and the back one too if the move has keys for it */
    ff = [L[0], L[1]];
    fb = L.length > 2 ? [L[2], L[3]] : A.tuck ? A.tuck.slice() : [-16, 0];
  }
  if (GA && GA.ff && (p.g || GA.air)) { ff = GA.ff; fb = GA.fb || [-16, 0]; }
  if (VP && VP.hop) { ff = [ff[0], ff[1] - VP.hop]; fb = [fb[0], fb[1] - VP.hop]; }
  if (p.st === ST.HELD) { ff = [8, 0]; fb = [-10, 0]; const hp = heldPath(game && game.players[1 - p.idx]); if (hp && hp.tag === 'kneel') { ff = [22, 0]; fb = [-24, 0]; } if (LP) { ff = [LP[6], LP[7]]; fb = [LP[8], LP[9]]; } }
  if (IM && p.g) { ff = [ff[0] + IM.ff, ff[1]]; fb = [fb[0] + IM.fb, fb[1]]; }
  if (wd.fist) {
    /* bound fists point wherever the forearm points */
    w = Math.atan2(mainArm.hy - mainArm.ey, mainArm.hx - mainArm.ex);
    ow = Math.atan2(offArm.hy - offArm.ey, offArm.hx - offArm.ex);
  }
  const legF = ik(hip.x, hip.y, ff[0], ff[1], SK.thigh, SK.shin, -1);
  const legB = ik(hip.x, hip.y, fb[0], fb[1], SK.thigh, SK.shin, -1);

  const pose = {
    hip, sh, hd, lean, grip, ht: tilt, scn: GA && GA.scn || null,
    me: { x: mainArm.ex, y: mainArm.ey }, mh: { x: mainArm.hx, y: mainArm.hy }, w,
    oe: { x: offArm.ex, y: offArm.ey }, oh: { x: offArm.hx, y: offArm.hy }, ow,
    kf: { x: legF.ex, y: legF.ey }, ff: { x: legF.hx, y: legF.hy },
    kb: { x: legB.ex, y: legB.ey }, fb: { x: legB.hx, y: legB.hy },
  };
  if (GA && GA.drop) pose.drop = GA.drop;
  if (VP) pose.vic = VP;
  if (IM) pose.idl = IM;
  const rot = A && A.rotK ? sampleKeys(A.rotK, p.af)[0] : GA && GA.rot ? GA.rot : 0;
  if (rot) rotatePose(pose, rot);
  return pose;
}

/* 공중제비 같은 몸 전체 회전은 엉덩이를 축으로 모든 관절과 무기 각도를 돌린다. 판정도 같은 포즈를 쓰므로 함께 돈다. */
function rotatePose(pose, a) {
  const c = Math.cos(a), s = Math.sin(a), ox = pose.hip.x, oy = pose.hip.y;
  for (const k of ['sh', 'hd', 'me', 'mh', 'oe', 'oh', 'kf', 'ff', 'kb', 'fb']) {
    const q = pose[k], dx = q.x - ox, dy = q.y - oy;
    q.x = ox + dx * c - dy * s;
    q.y = oy + dx * s + dy * c;
  }
  pose.w += a; pose.ow += a; pose.rot = a;
}

/* 무기 날(blade) 구간을 월드 좌표 캡슐로 변환. 핸디캡 배율은 끝(사거리)만 늘려 근접 사각지대가 생기지 않게 한다 */
function bladeSeg(p, pose, arm, ox = p.x, oy = p.y) {
  if (arm === 'foot') {
    return { ax: ox + p.f * pose.kf.x, ay: oy + pose.kf.y, bx: ox + p.f * pose.ff.x, by: oy + pose.ff.y, r: 9 * p.ws };
  }
  if (arm === 'fist') {
    return { ax: ox + p.f * pose.oe.x, ay: oy + pose.oe.y, bx: ox + p.f * pose.oh.x, by: oy + pose.oh.y, r: 8 * p.ws };
  }
  if (arm === 'body') {
    /* a shoulder or hip leads the way */
    return { ax: ox + p.f * (pose.hip.x + 14), ay: oy + pose.hip.y, bx: ox + p.f * (pose.sh.x + 14), by: oy + pose.sh.y + 6, r: 16 * p.ws };
  }
  if (arm === 'cord') {
    /* the axe head and the cord behind it, so it also catches somebody close */
    const e = cordEnd(p, pose) || [pose.mh.x, pose.mh.y];
    return { ax: ox + p.f * pose.mh.x, ay: oy + pose.mh.y, bx: ox + p.f * (e[0] + 10), by: oy + e[1], r: 8 };
  }
  if (arm === 'staff') {
    /* the Centurion's vine staff in the off hand, or the arrow in the Deadeye's fist */
    const c = Math.cos(pose.ow), sn = Math.sin(pose.ow);
    return { ax: ox + p.f * pose.oh.x, ay: oy + pose.oh.y, bx: ox + p.f * (pose.oh.x + c * 27), by: oy + pose.oh.y + sn * 27, r: 7 * p.ws };
  }
  if (arm === 'arrow') return { ax: ox + p.f * (pose.mh.x + 10), ay: oy + pose.mh.y, bx: ox + p.f * (pose.mh.x + 230), by: oy + pose.mh.y, r: 6 };
  const wd = WEAPONS[weaponId(p)];
  const hand = arm === 'off' ? pose.oh : pose.mh;
  const w = arm === 'off' ? pose.ow : pose.w;
  const g = arm === 'off' ? 0 : pose.grip || 0;
  const s = p.ws, c = Math.cos(w), sn = Math.sin(w);
  if (arm === 'butt') {
    const a0 = wd.back * s - g, a1 = (wd.back + 26) * s - g;
    return { ax: ox + p.f * (hand.x + c * a0), ay: oy + hand.y + sn * a0, bx: ox + p.f * (hand.x + c * a1), by: oy + hand.y + sn * a1, r: 7 * s };
  }
  const px = -sn * wd.off * s, py = c * wd.off * s;
  const from = wd.from - g, to = wd.to * s - g;
  const ax = hand.x + c * from + px, ay = hand.y + sn * from + py;
  const bx = hand.x + c * to + px, by = hand.y + sn * to + py;
  return { ax: ox + p.f * ax, ay: oy + ay, bx: ox + p.f * bx, by: oy + by, r: wd.r * s };
}

function hurtbox(p, ox = p.x, oy = p.y) {
  const hh = HURT_H * (p.cr ? 0.62 : 1);
  const s = p.hs, w = HURT_W * s, h = hh * s, cy = oy - hh / 2;
  /* a launched fighter is easier to reach: the box stretches down and out a little, so juggles connect */
  const jx = p.lau && !p.g && p.st === ST.HIT ? JUGGLE_BOX_X : 0, jy = jx ? JUGGLE_BOX_Y : 0;
  return { x0: ox - w / 2 - jx, x1: ox + w / 2 + jx, y0: cy - h / 2, y1: cy + h / 2 + jy };
}

function segHitsRect(seg, rect) {
  const len = Math.hypot(seg.bx - seg.ax, seg.by - seg.ay);
  const n = Math.max(2, Math.ceil(len / Math.max(3, seg.r * 0.8)) + 1);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = seg.ax + (seg.bx - seg.ax) * t, y = seg.ay + (seg.by - seg.ay) * t;
    const cx = clamp(x, rect.x0, rect.x1), cy = clamp(y, rect.y0, rect.y1);
    if ((x - cx) ** 2 + (y - cy) ** 2 <= seg.r * seg.r) return { x: (x + cx) / 2, y: (y + cy) / 2, t };
  }
  return null;
}

/* ----------------------------- 플레이어 ----------------------------- */
function makePlayer(idx, charId) {
  const ch = CHAR[charId] || CHARACTERS[0];
  const maxHp = Math.round(BASE_HP * ch.hp);
  const p = {
    idx, c: ch.id, maxHp, hp: maxHp,
    ws: 1, hs: 1, /* weapon and hurtbox scale (kept at 1: the old handicap mode is gone) */
    x: 0, y: GROUND, z: 0, vx: 0, vy: 0, vz: 0, f: 1, g: true,
    st: ST.IDLE, af: -1, an: 0, hm: {}, df: 0, dd: 1, dcd: 0, inv: 0, fl: 0, hit: 0, kt: 0,
    mv: 'n', mp: 0, gd: GUARD_MAX, bs: 0, dz: 0, backT: 0, cs: 0, cw: 0, ak: false,
    wins: 0, ad: false, ljc: 0, lac: 0, ldc: 0, lsc: 0, luc: 0, bj: 0, ba: 0, bd: 0, bsp: 0, bu: 0, prevSeg: null,
    rx: 0, ry: GROUND, rz: 0, wp: 0, hpLag: maxHp, trails: {}, trailAf: -1, ghosts: [],
    mount: null, lootWep: null, jTap: 0, mountHit: null, mountTip: 0, drunk: 0, drunkRage: 0,
    gp: 0, gt: 0, lgc: 0, bg: 0, cr: 0, thr: 0, fin: 0, ex: 0, rg: 0, lk: 0,
    sig: 0, lau: 0, jg: 0, ch: 0, gch: 0, lcn: 0, nfT: 0,
  };
  resetPlayer(p);
  return p;
}

function resetPlayer(p) {
  p.x = p.rx = p.idx === 0 ? W * 0.3 : W * 0.7;
  p.y = p.ry = GROUND;
  p.z = p.rz = 0; /* flat 2D arena: both fighters stand on one line */
  p.f = p.idx === 0 ? 1 : -1;
  p.vx = p.vy = p.vz = 0; p.g = true; p.hp = p.maxHp; p.hpLag = p.maxHp;
  p.st = ST.IDLE; p.af = -1; p.hm = {}; p.df = 0; p.dcd = 0; p.inv = 0; p.fl = 0; p.hit = 0; p.kt = 0;
  p.mv = 'n'; p.gd = GUARD_MAX; p.bs = 0; p.dz = 0; p.backT = 0; p.cs = 0; p.cw = 0; p.ak = false;
  p.ad = false; p.bj = p.ba = p.bd = p.bsp = p.bu = 0; p.prevSeg = null; p.trails = {}; p.trailAf = -1; p.ghosts.length = 0;
  p.mount = null; p.lootWep = null; p.jTap = 0; p.mountHit = null; p.mountTip = 0;
  p.drunk = 0; p.drunkRage = 0; p.bnc = 0; p.spin = 0;
  p.gp = 0; p.gt = 0; p.bg = 0; p.cr = 0; p.thr = 0; p.fin = 0; p.rag = null; p.lau = 0; p.jg = 0; p.ch = 0; p.gch = 0; p.lcn = 0; p.ex = 0; p.rg = 0; p.lk = 0; p.ox = p.x; p.oy = p.y;
  /* bad, bud: arrow of the saved A and S press. bkH, bkT: away still held since the last block, and for how long that counts.
   * airT: steps off the ground. offT: steps since away was last held. pw: parry window of the current tap, pf: free tap after block stun.
   * tl: tail of a back dash. tc, cl, clT: this move touched, hit cleanly, and how long ago. ws1: already slammed into the wall in this combo. slm: if this push ends at a wall, the daze it gives */
  p.bad = p.bud = 'n'; p.bkH = p.bkT = p.airT = p.pw = p.pf = p.tl = p.dbk = p.dsl = p.tc = p.cl = p.clT = p.ws1 = p.slm = p.chs = 0; p.offT = 99;
  /* bgn, pl: grab presses and a low still waiting for their heavy to start. fq, fn: a feint is queued, and what follows it ('grab', 'low').
   * fw: the two doors after a feint are open. fcd, nfe: heavies that cannot be feinted. cfl: this chain began with a feinted low, ffl: this is that low.
   * stl: this grab came out of a feint. rdz: the red attack this fighter dashed away from. spc: this special came out of a heavy */
  p.bgn = p.pl = p.fq = p.fw = p.fcd = p.nfe = p.cfl = p.ffl = p.stl = p.spc = 0; p.fn = ''; p.rdz = -1;
  /* ccd: steps until the crowd answers again. ride: an air grab has caught somebody */
  p.ccd = p.ride = 0;
  /* arx, agx: where a flip began and where it lands. abs, absA: the step Stand Fast took its blow (0 = not yet) and whose it was. tow, towX: steps left of being hauled in, and to where */
  p.arx = p.agx = p.abs = p.absA = p.tow = p.towX = 0;
  /* hb: Brawlers, steps left to land the stronger hit after a block. pas: running past the Matador, through his cape */
  p.hb = p.pas = 0;
  /* gho: the Calavera's ghost. ghn: ghost and dart hits taken without a free step. gan, gbt: which hits of this swing have already struck a ghost */
  p.gho = null; p.ghn = p.gbt = 0; p.gan = -1;
}

/* ah, uh: the arrows that were down when A and S were pressed (left 1, right 2, down 4); -1 = whatever is held when the press is read */
const arrowBits = i => (i.l ? 1 : 0) | (i.r ? 2 : 0) | (i.b ? 4 : 0);
function newInput() {
  return { l: false, r: false, f: false, b: false, j: false, a: false, d: false, s: false, u: false, g: false, jc: 0, ac: 0, dc: 0, sc: 0, uc: 0, gc: 0, dx: 0, ah: -1, uh: -1 };
}

/* ----------------------------- 게임 상태 ----------------------------- */
let game = null;
let eventSeq = 0;

function createGame(opts) {
  game = {
    mode: opts.mode, me: opts.me, code: opts.code || '',
    winRounds: opts.winRounds || WIN_ROUNDS, label: opts.label || '',
    players: [makePlayer(0, opts.chars[0]), makePlayer(1, opts.chars[1])],
    phase: PHASE.INTRO, pt: 0, round: 1, frame: 0, hitstop: 0, winner: -1,
    inputs: [newInput(), newInput()], pending: [], lastF: -1, seen: new Set(),
    ai: { t: 0, mode: 'approach', lvl: opts.cpu || 'normal' }, lastRecv: performance.now(), projs: [],
  };
  setCpuDmg(game);
  setArena(arenaFor(opts));
}

/* how hard the CPU hits (the Easy one pulls its punches) */
function setCpuDmg(g) {
  const L = AI_LEVELS[g.ai.lvl];
  g.players[1].dmgMul = g.mode === 'practice' && L && L.dmg !== 1 ? L.dmg : 0;
}

function emit(ev) {
  ev.id = ++eventSeq;
  game.pending.push(ev);
  handleEvent(ev);
  if (game && game.tut) tutEvent(ev);
  if (game && game.train) trainEvent(ev);
}

/* ----------------------------- 호스트 물리 시뮬레이션 ----------------------------- */
function simStep() {
  const g = game;
  g.frame++;
  if (g.hitstop > 0) { g.hitstop--; return; }
  if (g.phase === PHASE.KO && g.pt < KO_SLOW && (g.frame & 1)) return;
  g.pt++;
  if (g.phase === PHASE.INTRO && g.pt >= introLen(g)) { g.phase = PHASE.FIGHT; g.pt = 0; }

  const P = g.players, ctrl = g.phase === PHASE.FIGHT;
  if (g.tut) tutorialStep(g);
  else if (g.trailer) trailerStep(g);
  else if (g.train) trainStep(g);
  else if (g.mode === 'practice') updateAI(g.ai, P[1], P[0], g.inputs[1]);
  updatePlayer(P[0], g.inputs[0], P[1], ctrl);
  updatePlayer(P[1], g.inputs[1], P[0], ctrl);
  if (g.train) trainHold(g);
  if (g.phase === PHASE.INTRO && g.round === 1) introWalk(g);
  for (const p of P) {
    /* safety net: nobody stays held unless the other fighter is really holding them */
    const o = P[1 - p.idx];
    if (p.st === ST.HELD && !(o.st === ST.GRAB && o.gp >= GP.HOLD)) {
      p.st = ST.IDLE; p.y = Math.min(p.y, GROUND); p.g = false;
      if (p.fin || p.hp <= 0) knockOut(o, p, -p.f * 2, -3);
    }
  }
  separate(P[0], P[1]);
  for (const p of P) if (p.gho) updateGhost(p, P[1 - p.idx]);

  if (g.phase === PHASE.FIGHT) {
    checkHits(P[0], P[1]);
    checkHits(P[1], P[0]);
    for (const p of P) if (p.gho && g.phase === PHASE.FIGHT) ghostContact(p, P[1 - p.idx]);
    /* a blow that just decided the round also stops everything still in the air */
    if (g.story) updateProjs();
    else if (g.phase === PHASE.FIGHT) { airGrabs(P[0], P[1]); updateProjs(); }
  } else g.projs.length = 0;
  for (const p of P) { storePrevSeg(p); if (p.gho) storePrevSeg(p.gho); }

  if (g.phase === PHASE.KO) {
    /* a round ends after the knockout banner; a finished match goes to the win screen sooner (a story chapter keeps its longer banner) */
    const mw = matchWinner(g), end = mw === -2 ? KO_FRAMES : g.onMatchEnd ? KO_FRAMES + MATCH_END_FRAMES : WIN_AT;
    if (g.pt >= end) { if (g.tut) g.tut.exit = 1; else if (!g.trailer && !g.train) nextRound(); }
  } else if (g.phase === PHASE.WIN && g.again) { g.again = 0; rematch(g); }
}

/* who has won the match: 0 or 1, -1 for a draw, -2 while it is still going */
function matchWinner(g) {
  if (!g || g.story || g.tut || g.train || g.players.length !== 2) return -2;
  const need = g.winRounds || WIN_ROUNDS, a = g.players[0].wins >= need, b = g.players[1].wins >= need;
  return a && b ? -1 : a ? 0 : b ? 1 : -2;
}

function nextRound() {
  const g = game, mw = matchWinner(g);
  if (mw !== -2) {
    if (g.onMatchEnd && g.onMatchEnd(mw)) return;
    startVictory(g, mw);
    return;
  }
  g.round++;
  if (easyHelp() && g.winner === 1) g.players[1].dmgMul = EASY_DMG_LOST; /* the Easy CPU goes easier on a player who lost a round */
  g.phase = PHASE.INTRO; g.pt = 0; g.winner = -1;
  for (const p of g.players) resetPlayer(p);
}

/* the match is over: the winner turns to the crowd and celebrates on the win screen until somebody asks for a rematch or leaves */
function startVictory(g, mw) {
  g.phase = PHASE.WIN; g.pt = 0; g.again = 0;
  const w = g.players[mw];
  if (w && w.st !== ST.KO) {
    w.af = -1; w.mv = 'n'; w.df = 0; w.dz = 0; w.ex = 0; w.cr = 0; w.hit = 0; w.bs = 0; w.gp = 0; w.vx = 0; w.vz = 0;
    w.st = ST.IDLE; w.f = w.x < W / 2 ? 1 : -1;
  }
  emit({ k: 'win', w: mw });
}

/* rematch: scores wiped, the fighters walk in again */
function rematch(g) {
  g.round = 1;
  setCpuDmg(g);
  for (const p of g.players) { p.wins = 0; p.mp = 0; p.sig = 0; p.drunk = 0; resetPlayer(p); }
  g.phase = PHASE.INTRO; g.pt = 0; g.winner = -1;
  emit({ k: 'again' });
}

/* first round: the fighters walk in from the sides one after the other */
function introWalk(g) {
  const t = g.pt;
  for (const p of g.players) {
    const home = p.idx === 0 ? W * 0.3 : W * 0.7, from = p.idx === 0 ? -60 : W + 60, t0 = p.idx === 0 ? 8 : IN_A + 8;
    const s = clamp((t - t0) / 56, 0, 1);
    p.x = from + (home - from) * s;
    if (s > 0 && s < 1) { p.vx = (home - from) / 56; p.st = ST.WALK; } else { p.vx = 0; if (p.st === ST.WALK) p.st = ST.IDLE; }
  }
}

function spend() { /* stamina was removed: attacks, grabs and dashes cost nothing */ }

/* signature: three of a fighter's own feats fill the special gauge at once */
function sigGain(p, what) {
  if (!game || game.story || game.tut || !p || p.idx > 1) return;
  const S = SIG[p.c];
  if (!S || S.on !== what || p.mp >= METER_MAX || game.phase !== PHASE.FIGHT || ghostOn(p)) return;
  p.sig = (p.sig || 0) + 1;
  if (p.sig >= 3) { p.sig = 0; p.mp = METER_MAX; emit({ k: 'sig', p: p.idx, x: r1(p.x), y: r1(p.y - 150), full: 1 }); }
  else emit({ k: 'sig', p: p.idx, x: r1(p.x), y: r1(p.y - 150), n: p.sig });
}
const isHeavy = p => CHAR[p.c].fac === 'heavy';
const isGrappler = p => CHAR[p.c].fac === 'grappler';
const throwDmg = (p, d) => Math.round(d * (isGrappler(p) ? 1.3 : 1));
/* help for new players: only against the Easy CPU and in the tutorial, never online */
const easyHelp = () => !!game && game.mode === 'practice' && !game.trailer && (!!game.tut || game.ai.lvl === 'easy');
/* stl 2: grabbed the Matador with his cape out. No breaking free from that, not even with the Easy help */
const techWin = p => (p.stl === 2 ? 0 : easyHelp() && p.idx === 1 ? 36 : p.stl ? (isGrappler(p) ? 14 : 18) : isGrappler(p) ? 16 : TECH_WINDOW);

/* duels: which step of the fighter's light chain comes next (pressed again inside the chain window, or cancelled from the last step) */
function duelChainIdx(p, chaining) {
  const seq = CHAR[p.c].chainSeq || ['n'];
  return (p.cw > 0 || chaining) && p.cs >= 0 && p.cs + 1 < seq.length ? p.cs + 1 : 0;
}

function startMove(p, kind) {
  if (game && !game.story && p.idx < 2) {
    if (STA[kind]) spend(p, STA[kind] * (CHAR[p.c].sta || 1));
    p.cs = -1; p.cw = 0; p.lcn = 0; /* the light chain sets its own step right after this */
  }
  const mv = CHAR[p.c][MOVES[kind]] || CHAR[p.c].attack;
  p.mv = kind; p.af = 0; p.an++; p.hm = {}; p.ba = 0; p.prevSeg = null; p.tc = p.cl = p.clT = p.chs = 0;
  p.fq = p.fw = p.nfe = p.cfl = p.ffl = p.spc = p.abs = 0; p.fn = '';
  if (mv.inv) p.inv = Math.max(p.inv, mv.inv);
}

/* 땅: 무기 → 무기 → 발차기 콤보(직전 공격이 끝난 뒤 COMBO_WINDOW 안에 이어 누르면 다음 단계). 공중: 점프 발차기(점프당 1회). */
function nextAttackKind(p) {
  if (!p.g) return p.ak ? null : 'j';
  const ch = CHAR[p.c], kit = lootKit(p);
  const seq = (kit && kit.combo) || ch.combo;
  const chain = (kit && kit.chain) || ch.chain;
  p.cs = p.cw > 0 ? p.cs + 1 : 0;
  if (p.cs >= seq.length) {
    if (chain === 99) { p.cs = 0; return seq[0]; }
    p.cs = -1;
    return 'k';
  }
  return seq[p.cs];
}

/* ----------------------------- arrows and attacks -----------------------------
 * The arrow belongs to the button press: 'd' down, 'b' back, 'f' forward or 'n' none, as seen from where the opponent stands. */
const HEAVY_MOVES = new Set(['n3', 'fs', 'bh', 'la', 'as', 'rd', 'dh']);
function readArrow(p, inp, bits) {
  if (bits < 0) bits = arrowBits(inp);
  if (bits & 4) return 'd';
  if (game.tut && game.tut.course === 'basics' && p.idx === 0) return 'n'; /* the first lessons use plain attacks only */
  const dx = (bits & 2 ? 1 : 0) - (bits & 1 ? 1 : 0);
  if (!dx) return 'n';
  const o = game.players[1 - p.idx];
  if (dx === (o.x >= p.x ? 1 : -1)) return 'f';
  return p.bkH && p.bkT > 0 ? 'n' : 'b'; /* hitting back out of a block: away was held to block, not to pick a move */
}
/* A, A, S: S turns red once chain hit 2 or later has touched them. Not after the last hit */
const redSlot = (p, link) => (link || p.cw > 0) && p.cs >= 1 && p.cs + 1 < (CHAR[p.c].chainSeq || []).length;
const redReady = (p, link) => redSlot(p, link) && !!p.tc;
/* a red attack that has flashed and is not over yet */
const redOn = p => {
  const mv = p.af >= 0 && p.st === ST.ATK ? moveOf(p) : null;
  return !!mv && !!mv.red && p.af >= mv.flash && p.af <= (mv.ub ? mv.lastHitEnd : mv.red);
};
/* a heavy that can still be called off */
const canFeint = p => p.af >= 0 && p.g && !p.nfe && !!moveOf(p).feintEnd && p.af < moveOf(p).feintEnd;
/* away counts for nothing against a dazed or beaten opponent: they get the full attack */
const atStart = (d, opp) => (d === 'b' && (opp.fin || opp.dz > 0) ? 'n' : d);
/* returns [move, chain step]. Inside a chain toward and away are ignored; toward + A is a chain's first hit */
function pickLight(p, opp, chainOK) {
  const d = atStart(p.bad, opp);
  if (!p.g) return [p.ak ? null : 'j', -1];
  if (ghostCopies(p, opp, chainOK)) { p.gho.want = GHOST_BLOWS.a[d]; return ['dl', -1]; }
  if (d === 'd') return ['lp', -1];
  const ci = duelChainIdx(p, chainOK);
  return ci > 0 || d === 'n' ? [CHAR[p.c].chainSeq[ci], ci] : d === 'f' ? ['fa', 0] : ['ba', -1];
}
/* from chain hit 2 on, toward counts as no arrow: A, A, S works while still walking in */
function pickHeavy(p, opp, chainOK) {
  const d = atStart(p.bud, opp);
  if (!p.g) return p.ak && !airLink(p) ? null : 'as';
  if (ghostCopies(p, opp, chainOK)) { p.gho.want = GHOST_BLOWS.u[d]; return 'dh'; }
  if (d === 'b' && p.ccd > 0 && CHAR[p.c].backHeavy.call) {
    /* one call at a time */
    if (!(game.frame < p.nfT)) { p.nfT = game.frame + 48; emit({ k: 'nofull', p: p.idx, x: r1(p.x), y: r1(p.y - 150), c: 1 }); }
    return null;
  }
  return d === 'd' ? 'la' : d === 'b' ? 'bh' : redReady(p, chainOK) ? 'rd' : d === 'f' && !redSlot(p, chainOK) ? 'fs' : 'n3';
}
/* an air A that hit cleanly can go straight into the air S */
const airLink = p => p.mv === 'j' && p.af >= 0 && !p.g && p.cl && p.clT <= 10;

function updatePlayer(p, inp, opp, ctrl) {
  const ch = CHAR[p.c];
  const dir = ctrl ? (inp.r ? 1 : 0) - (inp.l ? 1 : 0) : 0;
  const toward = opp.x >= p.x ? 1 : -1;
  const back = dir !== 0 && dir === -toward;
  /* One honest tap: away only parries if it was not held for the last 14 steps. Block stun allows one free tap, with half the time */
  if (back && p.backT === 0) { p.pw = p.offT >= 14 ? PARRY_WINDOW : p.pf ? 5 : 0; p.pf = 0; }
  p.backT = back ? p.backT + 1 : 0;
  p.offT = back ? 0 : p.offT + 1;
  if (!back) p.bkH = 0;
  if (p.bs <= 0 && p.bkT > 0) p.bkT--;

  if (inp.jc !== p.ljc) {
    p.ljc = inp.jc;
    if (ctrl) {
      if (p.mount && p.jTap > 0) dismountHorse(p);
      else { p.bj = 7; if (p.mount) p.jTap = 16; }
    }
  }
  let low = false; /* down + A was pressed just now */
  if (inp.ac !== p.lac) { p.lac = inp.ac; if (ctrl) { p.ba = 8; if (!game.story) { p.bad = readArrow(p, inp, inp.ah); low = p.bad === 'd'; } } }
  if (inp.dc !== p.ldc) { p.ldc = inp.dc; if (ctrl) p.bd = 6; }
  if ((inp.sc | 0) !== p.lsc) {
    p.lsc = inp.sc | 0;
    if (ctrl) p.bsp = 8;
    /* the special key always answers: without a full gauge it says so, once a second at most */
    if (ctrl && !game.story && p.mp < METER_MAX && !opp.fin && !p.fin && !(game.frame < p.nfT) && !(p.af >= 0 && p.mv === 's')) { p.nfT = game.frame + 48; emit({ k: 'nofull', p: p.idx, x: r1(p.x), y: r1(p.y - 150), g: ghostOn(p) ? 1 : 0 }); }
  }
  if ((inp.uc | 0) !== p.luc) { p.luc = inp.uc | 0; if (ctrl) { p.bu = 8; if (!game.story) p.bud = readArrow(p, inp, inp.uh); p.bg = p.bgn = p.pl = 0; } }
  /* grab presses are counted, two at most: S, D, D typed fast is a feint and then a grab, even if both arrive in one step */
  if ((inp.gc | 0) !== p.lgc) { const n = (inp.gc | 0) - p.lgc; p.lgc = inp.gc | 0; if (ctrl) { p.bgn = Math.min(2, (p.bg > 0 ? p.bgn : 0) + Math.max(1, n)); p.bg = 8; p.pl = 0; } }
  if (low && (p.fq || (p.bgn > 0 && (p.bu > 0 || canFeint(p))))) { p.pl = 1; p.ba = 0; }
  if (!ctrl) p.bj = p.ba = p.bd = p.bsp = p.bu = p.bg = p.bgn = p.pl = 0;
  if (p.dcd > 0) p.dcd--;
  if (p.inv > 0) p.inv--;
  if (p.fl > 0) p.fl--;
  if (p.dz > 0) p.dz--;
  if (p.cw > 0) p.cw--;
  if (p.mountTip > 0) p.mountTip--;
  if (p.drunkRage > 0) p.drunkRage--;
  if (p.lk > 0) p.lk--;
  if (p.ccd > 0) p.ccd--;
  if (p.hb > 0 && p.bs <= 0) p.hb--;
  if (p.pas && (p.tow <= 0 || p.hit <= 0)) p.pas = 0;
  if (!game.story) {
    /* stamina: attacks, grabs and dashes spend it; it only refills after a short rest from attacking */
    if (p.rg > 0) p.rg--;
    else if (p.gd < GUARD_MAX && p.af < 0 && p.df <= 0 && p.st !== ST.BLOCK && p.st !== ST.GRAB && p.st !== ST.HELD) p.gd = Math.min(GUARD_MAX, p.gd + (ch.drunk ? 0.4 : 0.55));
    if (p.ex && p.gd >= 35) p.ex = 0;
  } else if (p.st !== ST.BLOCK && p.gd < GUARD_MAX) {
    const regen = ch.drunk ? 0.22 : 0.45;
    p.gd = Math.min(GUARD_MAX, p.gd + regen);
  }
  if (ch.drunk && p.st !== ST.KO) {
    p.drunk = Math.min(DRUNK_MAX, (p.drunk || 0) + (game.story ? 0.035 : 0.012));
  }

  const duel = !game.story; /* duels are flat 2D: no walking into the screen, down = crouch */
  const zdir = ctrl && !duel ? (inp.b ? 1 : 0) - (inp.f ? 1 : 0) : 0;
  const down = duel && ctrl && !!inp.b;
  if (p.tl > 0) p.tl--;
  if (p.fw > 0) p.fw--;
  if (p.fcd > 0) p.fcd--;
  p.clT++;

  if (p.st === ST.HELD) {
    /* held by the opponent: their grab code moves this fighter */
    p.cr = 0; p.vx = p.vy = p.vz = 0;
    if (p.bj > 0) p.bj--; if (p.ba > 0) p.ba--; if (p.bd > 0) p.bd--; if (p.bsp > 0) p.bsp--; if (p.bu > 0) p.bu--; if (p.bg > 0) p.bg--;
    return;
  }
  if (p.st === ST.KO) {
    if (p.g) p.kt++;
  } else if (p.st === ST.DOWN) {
    /* knocked down: lies there, cannot be hit, then gets back up */
    p.inv = Math.max(p.inv, 2); p.cr = 0;
    if (p.g) { p.kt++; if (p.kt >= DOWN_FRAMES) { p.st = ST.IDLE; p.kt = 0; p.inv = 12; p.thr = 0; p.ws1 = 0; } }
  } else if (p.st === ST.GRAB) {
    p.cr = 0;
    updateGrab(p, inp, opp, dir, down);
  } else if (p.hit > 0) {
    p.hit--; p.cr = 0;
    p.st = ST.HIT;
    if (p.tow > 0) { p.x += (p.towX - p.x) / p.tow--; p.vx = 0; } /* on the hook */
    if (p.lau && !p.g && p.hit < 2) p.hit = 2; /* launched: helpless until they land */
    if (p.hit === 0) {
      p.st = p.g ? ST.IDLE : ST.AIR; p.ws1 = 0;
      if (p.fin) knockOut(opp, p, -p.f * 2.5, -4); /* nobody executed them in time: they simply collapse */
    }
  } else if (p.bs > 0) {
    p.bs--;
    p.st = p.bs > 0 ? ST.BLOCK : ST.IDLE;
    if (p.bs <= 0) p.pf = 1;
  } else {
    let mv = moveOf(p);
    /* an air attack waits in its wind-up until the jump is old enough, and a plunge hangs at the end of its dive until it lands.
     * Against a launched opponent there is no waiting */
    const hold = p.af >= 0 && mv.air && !p.g && ((mv.airMin && p.af + 1 >= firstActive(mv) && p.af < firstActive(mv) && p.airT + 1 < mv.airMin && !(opp.lau && !opp.g)) || (mv.land && p.af >= (p.ride ? mv.down : mv.land) - 1));
    if (p.af >= 0 && !hold) {
      p.af++;
      /* a launcher that landed recovers twice as fast, so the juggle can start */
      if (p.mv === 'la' && p.lcn && p.af > mv.lastHitEnd && p.af < mv.total - 1) p.af++;
      if (p.g) for (const [f, v] of mv.lunges) if (p.af === f) p.vx = p.f * v * ch.speed;
      if (mv.roar && p.af === mv.roar.f) doRoar(p, opp);
      if (fireFrames(mv).includes(p.af)) fireArrow(p, mv.arrow);
      /* the plunge comes down on whoever is close, also just behind: a jump held a moment too long still counts */
      if (mv.dive && p.af === mv.dive[0]) {
        const dx = opp.x - p.x;
        if (Math.abs(dx) < 90 && dx) p.f = Math.sign(dx);
        p.vx = p.f * Math.min(mv.dive[1], Math.max(0, Math.abs(dx) - 45) / 7); p.vy = Math.max(p.vy, mv.dive[2]);
      }
      if (mv.hop && p.af === mv.hop[0]) { p.vy = -mv.hop[1]; p.vx = p.f * mv.hop[2]; p.g = false; p.hopped = true; }
      if (mv.evade && p.af === mv.evade[0]) p.inv = Math.max(p.inv, mv.evade[1] - mv.evade[0] + 1);
      if (mv.arc && p.af === mv.arc[0]) { p.arx = p.x; p.agx = arcGoal(p, opp); p.inv = Math.max(p.inv, mv.arc[1] - mv.arc[0]); emit({ k: 'flip', x: r1(p.x) }); }
      if (mv.arc && p.af === mv.arc[2] + 1) p.f = toward;
      if (mv.call && p.af === mv.call.f) callCrowd(p, opp, mv.call);
      if (mv.toss && p.af === mv.toss.f) tossJar(p, mv.toss);
      if (mv.puck && p.af === mv.puck.f) slapPuck(p, mv.puck);
      if (mv.cape && p.af >= mv.cape.turn) capeCut(p, opp, mv.cape);
      if (mv.ghost && p.af === mv.ghost.f) callGhost(p, opp);
      if (p.af >= mv.total || (mv.snatch && p.af === mv.miss) || (mv.cape && p.af === mv.cape.miss)) {
        if (duel ? p.cs >= 0 : COMBO_MOVES.has(p.mv)) p.cw = COMBO_WINDOW;
        p.af = -1; p.mv = 'n'; mv = ch.attack;
      } else if (duel && mv.feintEnd && p.af < firstActive(mv)) {
        /* the grab key during a heavy's wind-up: the first press calls the swing off, then a second one grabs or down + A goes low.
         * Too late for a feint, and the press is lost */
        if (canFeint(p)) {
          if (p.bgn > 0 && !p.fq) { p.fq = 1; p.bgn--; }
          if (p.bgn > 0) p.fn = 'grab';
          if (p.pl) p.fn = 'low';
        }
        p.bg = p.bgn = p.pl = 0;
        if (p.fq && p.af >= Math.min(FEINT_AT, mv.feintEnd - 1)) {
          const next = p.fn;
          p.af = -1; p.mv = 'n'; p.lk = p.fw = 9; p.fcd = 24; p.fq = 0; p.vx *= 0.4; p.inv = 0; mv = ch.attack;
          p.gd = Math.min(GUARD_MAX, p.gd + 6);
          if (!opp.fin && !opp.dz && !opp.lau) opp.hit = Math.min(opp.hit, 2); /* a feint lets them go, or chain, feint, chain would never end */
          emit({ k: 'feint', p: p.idx, x: r1(p.x), y: r1(p.y - 128) });
          if (next === 'grab') { p.bg = 8; p.bgn = 1; }
          p.fn = next;
        }
      }
      if (mv.red && p.af === mv.flash + (mv.flash ? 0 : 1) && p.mv !== 'n' && !(p.spc && opp.st === ST.HIT)) emit({ k: 'flash', p: p.idx });
      /* out of a heavy the special closes the gap, and the Reveler goes straight from the last blow to the roar */
      if (p.spc && p.mv === 's') {
        const gap = Math.abs(opp.x - p.x) - 60, S1 = CHAR[p.c].special;
        if (!S1.fire && !S1.call && !(S1.roar && !S1.hits.length) && p.af <= (S1.hits.find(h => h.to >= p.af) ? S1.hits.find(h => h.to >= p.af).to : 0) && gap > 0) p.x += p.f * Math.min(7, gap);
        if (S1.roar && S1.hits.length && p.af > S1.lastHitEnd && p.af < S1.roar.f - 1) p.af = S1.roar.f - 1;
      }
    }
    /* the two doors after a feint */
    if (p.fw > 0 && duel && ctrl && p.af < 0 && p.g && p.df <= 0) {
      if (p.bg > 0) { p.bg = p.bgn = 0; p.lk = p.fw = 0; p.fn = ''; p.f = toward; startGrab(p, opp, down, 1); return; }
      if (p.fn === 'low' || (p.ba > 0 && p.bad === 'd')) {
        p.lk = 0; p.f = toward;
        startMove(p, 'lp');
        p.ffl = p.cfl = 1; mv = moveOf(p);
        emit({ k: 'sw', p: p.idx, c: p.c, kick: 0 });
      }
    }
    if (p.df > 0) {
      p.df--;
      p.vx = p.dd * DASH_SPEED * (p.mount ? 1.28 : 1) * (0.45 + 0.55 * (p.df / (DASH_FRAMES + (p.mount ? 3 : 0))));
      if (!p.g) p.vy = Math.min(p.vy, 0.5);
      if (p.df === 0) {
        p.vx *= 0.5;
        /* a back dash ends in a short skid, unless it slipped through an attack */
        if (duel && p.dbk && !p.dsl && !ch.freeDash) p.tl = 8;
      }
    }

    // 새 동작을 시작하기 전에 먼저 상대 쪽으로 돌아선다 (공격 버튼을 누르고 있어도 뒤로 돌 수 있게)
    if (p.af < 0 && p.df <= 0 && Math.abs(opp.x - p.x) > 6 && game.phase !== PHASE.WIN) p.f = toward;

    /* duels: an attack cannot be dashed out of, its recovery has to be sat through */
    const canDash = p.bd > 0 && p.dcd <= 0 && p.df <= 0 && (p.af < 0 || (!duel && p.af > mv.lastHitEnd)) && (p.g || !p.ad) && !(duel && (p.ex || p.lk > 0 || p.tl > 0));
    if (canDash) {
      p.af = -1; p.mv = 'n'; p.df = DASH_FRAMES; p.dd = dir || (duel && inp.dx) || p.f; p.dbk = p.dd === -toward ? 1 : 0; p.dsl = 0;
      p.inv = DASH_INV + (p.mount ? 5 : 0); p.dcd = ch.freeDash || (duel && ch.fac === 'skirmisher') ? 26 : DASH_CD; p.bd = 0;
      if (duel && !ch.freeDash) spend(p, STA.dash);
      if (duel && moveOf(opp).red && (redOn(opp) || opp.af === moveOf(opp).flash - 1)) { p.rdz = opp.an; p.dsl = 1; } /* a dash after the flash slips this one red attack, whichever way it goes */
      const rock = duel && game.projs.find(a => a.kind === 'stone' && a.owner === opp);
      if (rock) { p.rdz = rock.an; p.dsl = 1; }
      if (p.mount) p.df = DASH_FRAMES + 3; /* 기마 돌격 조금 더 김 */
      if (!p.g) { p.ad = true; p.vy = 0; }
      emit({ k: 'dash', p: p.idx, x: r1(p.x), y: r1(p.y) });
    }
    if (duel && ctrl && p.bj > 0 && p.g && p.af >= 0 && p.af <= 3 && !p.chs && p.mv !== 's') {
      /* Up right after the button: they meant the air attack. The jump goes first and the button is kept */
      if (HEAVY_MOVES.has(p.mv)) p.bu = 8; else p.ba = 8;
      p.af = -1; p.mv = 'n'; p.cs = -1; mv = ch.attack;
    }
    if (p.bj > 0 && p.g && p.af < 0 && p.df <= 0 && !(p.tl > 0)) {
      p.bj = 0;
      const wobble = ch.drunk ? 1 + (Math.random() - 0.5) * 0.16 * (0.35 + drunkLevel(p)) : 1;
      p.vy = -JUMP_V * ch.jump * (p.mount ? 1.2 : 1) * wobble;
      p.g = false; p.airT = 0; p.jh = 1;
    }
    /* about to land: the button waits for the ground */
    const landing = duel && !p.g && p.vy > 0 && p.y > GROUND - 26;
    const free = p.af < 0 && p.df <= 0 && !(p.lk > 0) && !(p.tl > 0) && !landing;
    /* light chains: the next attack can be started from the recovery of the last one */
    const chainOK = duel && ctrl && p.af >= 0 && p.g && p.df <= 0 && p.af > mv.lastHitEnd + 2
      && p.cs >= 0 && ch.chainSeq && p.cs < ch.chainSeq.length - 1;
    /* a clean S or toward + S runs straight into the special */
    const hs = duel && p.af >= 0 && (p.mv === 'n3' || p.mv === 'fs') && p.cl && p.clT <= 10 && opp.st === ST.HIT && !opp.fin && p.mp >= METER_MAX
      && mv.hits.every((h, i) => p.af < h.from || p.af > h.to || (p.hm[opp.idx] | 0) >> i & 1); /* twin blades: both land first */
    if ((hs || (free && p.g)) && ctrl && p.bsp > 0 && !(duel && opp.fin) && !p.gho) {
      p.bsp = 0;
      if (p.mp >= METER_MAX) {
        p.mp = 0;
        if (ch.drunk) {
          p.drunk = Math.min(DRUNK_MAX, Math.max(p.drunk || 0, 55) + 20);
          p.drunkRage = Math.max(p.drunkRage || 0, 110);
        }
        startMove(p, 's');
        if (hs) {
          const S1 = moveOf(p), at = S1.cancelAt, next = S1.hits.find(h => h.from >= at);
          p.spc = 1; p.af = at; p.f = toward; p.vx = 0;
          /* they reel on the spot until the first blow. An arrow needs a little longer to get there, and so does the stone */
          opp.vx = opp.dz = opp.slm = 0; opp.hit = Math.max(opp.hit, (next ? next.from : firstActive(S1)) - at + (S1.fire ? 18 : 6) + (S1.call ? S1.call.life : 0));
        }
        p.nfT = game.frame + 48; /* pressing again while it starts is not a mistake */
        if (duel) game.hitstop = Math.max(game.hitstop, 34); /* the fight freezes for the cut-in */
        emit({ k: 'sp', p: p.idx, c: p.c, hs: hs ? 1 : 0 });
      }
    }
    /* winded: no attacking until the stamina bar has partly refilled (finishing a helpless opponent is still allowed) */
    if (duel && p.ex) { p.bu = 0; p.ba = 0; if (!(opp.fin || opp.dz > 0)) p.bg = 0; }
    if ((free || chainOK || (duel && airLink(p))) && ctrl && p.bu > 0) {
      p.bu = 0;
      /* 근접 무기 줍기 / 제자리 체술이면 루팅 무기 버리고 고유 무기로 */
      if (p.g && tryPickupWeapon(p)) { /* picked */ }
      else if (p.g && p.lootWep && dir === 0) dropLootWeapon(p);
      else {
        const kind = duel ? pickHeavy(p, opp, chainOK) : !p.g ? (p.ak ? null : 'j') : dir === toward ? 'k' : 'p';
        if (kind) {
          if (kind === 'j' || kind === 'as') p.ak = true;
          if (kind === 'n3' && !duel) { p.cs = CHAR[p.c].combo.length - 1; p.cw = 0; }
          const chained = duel && p.g && (chainOK || p.cw > 0), nfe = p.fcd > 0 || (chained && p.cfl); /* no double bluff */
          const wait = [p.bg, p.bgn, p.pl];
          startMove(p, kind);
          [p.bg, p.bgn, p.pl] = wait;
          p.chs = chainOK ? 1 : 0; p.nfe = nfe ? 1 : 0;
          /* a heavy or launcher out of a chain is never a sure hit: they get free in time to block it */
          if (chained && kind !== 'dh' && !opp.fin && !opp.dz && !opp.lau) opp.hit = Math.min(opp.hit, firstActive(moveOf(p)) - (kind === 'rd' ? RED_FLASH : 8)); /* a red one: free when it flashes */
          if (kind === 'rd') emit({ k: 'ember', p: p.idx });
          emit({ k: 'sw', p: p.idx, c: p.c, kick: HEAVY_MOVES.has(kind) ? 0 : 1 });
        }
      }
    }
    if ((free || chainOK) && ctrl && (p.ba > 0 || (inp.a && !duel))) { /* duels: every attack needs its own press, holding the key does nothing */
      if (p.g && p.ba > 0 && tryPickupWeapon(p)) { p.ba = 0; }
      else {
        const [kind, ci] = duel ? pickLight(p, opp, chainOK) : [nextAttackKind(p), -1];
        if (kind) {
          if (kind === 'j') p.ak = true;
          const cfl = p.cfl && ci > 0 ? 1 : 0;
          startMove(p, kind);
          if (duel) { p.cs = ci; p.chs = chainOK ? 1 : 0; p.cfl = cfl; }
          emit({ k: 'sw', p: p.idx, c: p.c, kick: moveOf(p).arms[0] === 'foot' ? 1 : 0 });
        }
      }
    }
    /* D in the air: only Grapplers have a use for it, and for everybody else the press is gone. Close to the ground it waits for the landing */
    if (duel && ctrl && p.bg > 0 && !p.g && !(isGrappler(p) && (landing || p.df > 0))) {
      const go = free && isGrappler(p) && !p.ak && !(easyHelp() && p.idx === 1); /* the Easy CPU never air-grabs */
      p.bg = p.bgn = 0;
      if (go) {
        p.ak = true; p.f = toward;
        startMove(p, 'ag');
        emit({ k: 'gtell', p: p.idx, x: r1(p.x), y: r1(p.y - 150), air: 1 });
      }
    }
    const amv = p.af >= 0 ? moveOf(p) : null;
    /* a leap carries the fighter until they land; after that their feet grip the sand again */
    if (p.df <= 0 && !(amv && ((amv.air && !p.g) || (amv.hop && !(p.g && p.af > amv.hop[0]))))) {
      const mspd = MOVE_SPEED * ch.speed * (p.mount ? 1.55 : 1);
      let target = dir * mspd;
      let zTarget = zdir * mspd * 0.92;
      if (p.af >= 0) { target *= p.mv === 'bh' || amv.air ? 0 : amv.walk ? 0.55 : 0.2; zTarget *= 0.2; } /* a projectile is thrown with both feet planted */
      else if ((down && p.g) || p.tl > 0) target = 0;
      else if (back && p.g) target *= 0.6;
      const blend = p.g ? (p.af >= 0 ? 0.15 : 0.35) : 0.12;
      p.vx += (target - p.vx) * blend;
      p.vz += (zTarget - p.vz) * blend;
      if (ch.drunk && p.g && p.af < 0) {
        const sway = Math.sin((game ? game.frame : 0) * 0.13 + p.idx * 2.1) * (0.18 + drunkLevel(p) * 0.55);
        p.vx += sway;
        /* a duel is one flat line: the Reveler staggers left and right, never into the screen */
        if (!duel) p.vz += Math.cos((game ? game.frame : 0) * 0.11 + p.idx) * (0.08 + drunkLevel(p) * 0.2);
      }
    } else if (p.df > 0) {
      p.vz *= 0.85;
    }
    mv = moveOf(p);
    if (p.af >= 0 && mv.drive && p.af >= mv.drive[0] && p.af <= mv.drive[1]) p.vx = p.f * (mv.chase ? clamp(((opp.x - p.x) * p.f - 50) / (mv.drive[1] - p.af + 1), 3, mv.drive[2]) : mv.drive[2]); /* chase: the stride is as long as it has to be, so backing away behind a block is no escape */

    const near = Math.hypot(opp.x - p.x, opp.z - p.z) < GUARD_RANGE;
    p.st = p.df > 0 || (p.tl > 0 && p.g) ? ST.DASH : p.af >= 0 ? ST.ATK : !p.g ? ST.AIR
      : back && near ? ST.GUARD : (Math.abs(p.vx) > 0.6 || Math.abs(p.vz) > 0.6) ? ST.WALK : ST.IDLE;
    p.cr = p.af >= 0 ? (moveOf(p).crouch ? 1 : 0) : (down && p.g && p.df <= 0 && !(p.tl > 0) ? 1 : 0);
    if (duel && ctrl && p.bg > 0 && p.g && p.af < 0 && p.df <= 0 && !p.mount && !(p.lk > 0) && !(p.tl > 0)) { p.bg = p.bgn = 0; p.cs = -1; p.cw = 0; startGrab(p, opp, down); }
  }
  /* a button pressed while a launcher that landed is still recovering is remembered until the fighter can move again */
  const keep = p.mv === 'la' && p.lcn && p.af >= 0;
  if (p.bj > 0 && !keep) p.bj--;
  if (p.ba > 0 && !keep) p.ba--;
  if (p.bd > 0) p.bd--;
  if (p.bsp > 0) p.bsp--;
  if (p.bu > 0 && !keep) p.bu--;
  if (p.bg > 0 && --p.bg === 0) p.bgn = 0;
  if (!(p.bu > 0) && !canFeint(p)) p.pl = 0;
  if (p.jTap > 0) p.jTap--;

  if (p.st === ST.HIT || p.st === ST.KO || p.st === ST.BLOCK || p.st === ST.DOWN) { p.vx *= p.g ? 0.85 : 0.99; p.vz *= p.g ? 0.85 : 0.99; }
  if (p.lau && p.st === ST.HIT && !p.g) {
    /* launched: up fast, then a slow drift down that gets quicker with every juggle hit (a spike at the end drops them at once) */
    p.vy += GRAVITY * (p.vy < 0 ? LAUNCH_RISE : LAUNCH_FLOAT);
    if ((p.jg || 0) < JUGGLE_MAX) p.vy = Math.min(p.vy, LAUNCH_FALL + JUGGLE_SINK * Math.max(0, (p.jg || 0) - 1));
  } else if (arcing(p)) {
    /* a flip follows its own path: straight across, up and down again */
    const [a, , b, h] = moveOf(p).arc, q = clamp((p.af + 1 - a) / (b + 1 - a), 0, 1);
    p.vx = mix(p.arx, p.agx, q) - p.x; p.vy = GROUND - 4 * h * q * (1 - q) - p.y;
  } else if (!(p.df > 0 && !p.g)) {
    if (p.jh && !(duel && ctrl && inp.j && p.st === ST.AIR && p.af < 0 && p.airT < JUMP_HOLD[1] && GROUND - p.y + p.vy * p.vy / (2 * GRAVITY) < Math.min(JUMP_TOP, (JUMP_V * ch.jump) ** 2 / GRAVITY))) p.jh = p.airT < 1 ? p.jh : 0;
    p.vy += p.jh && p.airT >= JUMP_HOLD[0] ? GRAVITY - JUMP_PUSH * ch.jump : GRAVITY;
    /* a plunge hangs in the air while it winds up */
    if (p.mv === 'as' && p.af >= 0 && !p.g && p.af < firstActive(moveOf(p))) { p.vy = Math.min(p.vy, 1.2); p.vx *= 0.94; }
  }
  p.x += p.vx; p.y += p.vy; p.z += p.vz;
  if (duel) { p.z = 0; p.vz = 0; } /* duels are flat 2D: nothing may push a fighter off the fighting line */
  if (p.z < Z_MIN) { p.z = Z_MIN; if (p.vz < 0) p.vz = 0; }
  if (p.z > Z_MAX) { p.z = Z_MAX; if (p.vz > 0) p.vz = 0; }
  if (p.y >= GROUND && (p.st === ST.KO || p.st === ST.DOWN) && !p.g && !p.bnc && p.vy > 5) {
    /* a thrown or knocked-out body bounces once before it settles (in duels the knockout itself is a ragdoll on screen) */
    p.y = GROUND; p.bnc = 1; p.vy = -p.vy * 0.5; p.vx *= 0.75;
    if (p.st === ST.DOWN || game.story) emit({ k: 'thud', x: r1(p.x), y: GROUND, z: r1(p.z) });
  } else if (p.y >= GROUND) {
    p.y = GROUND;
    const fallV = p.vy;
    if (p.vy > 0) p.vy = 0;
    if (!p.g) {
      p.g = true; p.ad = false; p.ak = false;
      if (p.lau) {
        /* a launched fighter lands flat on their back, then gets up */
        p.lau = 0; p.jg = 0;
        if (p.st === ST.HIT && p.hp > 0 && !p.fin) {
          p.st = ST.DOWN; p.hit = 0; p.kt = 0; p.bnc = 1; p.thr = 0; p.ch = 0; p.vx *= 0.4;
          emit({ k: 'thud', x: r1(p.x), y: GROUND, z: 0 });
          if (game && !game.story && p.idx < 2) sigGain(game.players[1 - p.idx], 'down');
        }
      }
      if (p.mv === 'j' && p.af >= 0) {
        if (duel && !p.cl) { p.lk = 6; if (p.tc && opp.bs > 2) opp.bs = 2; }
        p.af = -1; p.mv = 'n';
      } else if (p.af >= 0 && moveOf(p).land) {
        /* a plunge always pays for its landing, hit or miss */
        p.af = Math.max(p.af, p.ride ? moveOf(p).down : moveOf(p).land); p.vx *= 0.2;
        emit({ k: 'land', x: r1(p.x), y: GROUND, z: 0, hv: (p.mv === 'ag' && !p.ride) || moveOf(p).fire ? 0 : 1, sk: moveOf(p).skates ? 1 : 0 });
      }
      if ((p.hopped || fallV > 11) && p.mv !== 'as') emit({ k: 'land', x: r1(p.x), y: GROUND, z: r1(p.z), hv: p.hopped && p.af >= 0 && moveOf(p).fin ? 1 : 0 });
      p.hopped = false;
    }
  } else {
    p.g = false;
  }
  p.airT = p.g ? 0 : p.airT + 1;
  if (p.st === ST.DOWN && p.thr && !p.ws1 && !p.g && (p.x <= 24 || p.x >= W - 24) && Math.abs(p.vx) > 5) {
    /* thrown into the edge of the arena: wall splat, left dazed and open to a punish */
    p.x = clamp(p.x, 24, W - 24);
    p.st = ST.HIT; p.hit = 56; p.dz = 56; p.thr = 0; p.ws1 = 1; /* one slam in a combo: a second is an ordinary knockdown */ p.vx = 0; p.vy = Math.min(p.vy, 0);
    emit({ k: 'wall', x: r1(p.x), y: r1(p.y - 70), t: p.idx });
  }
  if (p.slm && (p.st !== ST.HIT || p.lau)) p.slm = 0;
  if (p.slm && !p.ws1 && ((p.x <= 24 && p.vx < -2) || (p.x >= W - 24 && p.vx > 2))) {
    /* checked into the wall by the Enforcer: dazed, long enough for a grab */
    p.hit = p.dz = p.slm; p.slm = 0; p.ws1 = 1; p.vx = 0;
    emit({ k: 'wall', x: r1(clamp(p.x, 24, W - 24)), y: r1(p.y - 70), t: p.idx });
  }
  if (p.x < 24) { p.x = 24; if (p.vx < 0) p.vx = 0; }
  if (p.x > W - 24) { p.x = W - 24; if (p.vx > 0) p.vx = 0; }
  /* 말: 이동·대시 시 스태미나 소모 + 걸음 위상 */
  if (p.mount) {
    const spd = Math.hypot(p.vx, p.vz || 0) + (p.df > 0 ? 6 : 0);
    const moving = spd > 0.55;
    p.mount.moving = moving;
    if (moving) p.mount.gait = (p.mount.gait || 0) + 0.38 + spd * 0.045;
    else p.mount.gait = 0;
    if (p.idx === 0) {
      if (moving) p.mount.stam = Math.max(0, p.mount.stam - 0.03);
      if (p.df > 0) p.mount.stam = Math.max(0, p.mount.stam - 0.16);
      if (p.mount.stam <= 0) dismountHorse(p, true);
    }
  }
}

function separate(a, b) {
  if (riding(a) || riding(b) || arcing(a) || arcing(b) || a.pas || b.pas) return;
  if (a.st === ST.KO || b.st === ST.KO) return;
  if (a.st >= ST.GRAB || b.st >= ST.GRAB) return;
  if (Math.abs(a.y - b.y) >= 90) return;
  if (!game.story) {
    /* duels: bodies are solid. Nobody walks or dashes through the other fighter (jumping over still works). */
    const min = 46, dx0 = b.x - a.x, sg = dx0 > 0 ? 1 : dx0 < 0 ? -1 : (a.idx < b.idx ? 1 : -1);
    let over = min - Math.abs(dx0);
    if (over <= 0) return;
    if (!a.g || !b.g) over = Math.min(over, 7); /* landing on someone slides off instead of snapping */
    let ax = a.x - sg * over / 2, bx = b.x + sg * over / 2;
    if (ax < 24) { bx += 24 - ax; ax = 24; } else if (ax > W - 24) { bx -= ax - (W - 24); ax = W - 24; }
    if (bx < 24) { ax += 24 - bx; bx = 24; } else if (bx > W - 24) { ax -= bx - (W - 24); bx = W - 24; }
    a.x = clamp(ax, 24, W - 24); b.x = clamp(bx, 24, W - 24);
    return;
  }
  if (a.df > 0 || b.df > 0) return;
  if (Math.abs((a.z || 0) - (b.z || 0)) >= Z_HIT) return;
  const dx = b.x - a.x, dz = (b.z || 0) - (a.z || 0), min = 34;
  const dist = Math.hypot(dx, dz);
  if (dist >= min || dist < 0.001) return;
  const push = (min - dist) / 2, nx = dx / dist, nz = dz / dist;
  a.x = clamp(a.x - nx * push, 24, W - 24);
  b.x = clamp(b.x + nx * push, 24, W - 24);
  a.z = clamp((a.z || 0) - nz * push, Z_MIN, Z_MAX);
  b.z = clamp((b.z || 0) + nz * push, Z_MIN, Z_MAX);
}

function storePrevSeg(p) {
  if (p.af < 0) { p.prevSeg = null; return; }
  const pose = computePose(p, 0);
  p.prevSeg = {};
  for (const arm of moveOf(p).arms) p.prevSeg[arm] = bladeSeg(p, pose, arm);
}

function checkHits(att, def) {
  if (att.af >= 0 && att.st === ST.ATK && def.df > 0 && def.inv > 0 && def.sgD !== att.an && !game.story) {
    /* dashed through a live attack */
    if (moveOf(att).hits.some(h => att.af >= h.from && att.af <= h.to) && Math.abs(att.x - def.x) < 150) {
      def.sgD = att.an; def.dsl = 1; emit({ k: 'dodge', x: r1(def.x), y: r1(def.y - 130), t: def.idx, red: moveOf(att).ub ? 1 : 0 }); sigGain(def, 'dodge');
    }
  }
  /* a swing goes through a Mirage */
  if (att.af >= 0 && att.st === ST.ATK && def.af >= 0 && def.inv > 0 && def.sgD !== att.an && !game.story && moveOf(def).evade
    && moveOf(att).hits.some(h => att.af >= h.from && att.af <= h.to) && Math.abs(att.x - def.x) < 130) { def.sgD = att.an; emit({ k: 'dodge', x: r1(def.x), y: r1(def.y - 130), t: def.idx }); }
  if (att.af >= 0 && att.st === ST.ATK && !game.story && moveOf(att).ub && att.af === moveOf(att).lastHitEnd && !att.hm[def.idx]) slipRed(att, def);
  if (att.af < 0 || att.st !== ST.ATK || def.st === ST.KO || def.st === ST.DOWN || def.st === ST.HELD || def.inv > 0) return;
  if (Math.abs((att.z || 0) - (def.z || 0)) > Z_HIT) return;
  const hits = moveOf(att).hits;
  const wd = WEAPONS[weaponId(att)];
  let pose = null;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (att.af < h.from || att.af > h.to || ((att.hm[def.idx] || 0) & (1 << i))) continue;
    pose = pose || computePose(att, 0);
    const cur = bladeSeg(att, pose, h.arm);
    const prev = att.prevSeg ? att.prevSeg[h.arm] : null;
    const box = hurtbox(def);
    let contact = null;
    const steps = prev ? 3 : 0;
    for (let k = 0; k <= steps && !contact; k++) {
      const t = steps ? k / steps : 1;
      const seg = prev ? {
        ax: prev.ax + (cur.ax - prev.ax) * t, ay: prev.ay + (cur.ay - prev.ay) * t,
        bx: prev.bx + (cur.bx - prev.bx) * t, by: prev.by + (cur.by - prev.by) * t, r: cur.r,
      } : cur;
      contact = segHitsRect(seg, box);
    }
    if (!contact) continue;
    const along = wd.from + contact.t * (wd.to * att.ws - wd.from);
    const amv = moveOf(att);
    const weak = (h.arm === 'main' || h.arm === 'off') && !amv.noWeak && !amv.fin && wd.tip > 0 && along < wd.tip && att.mv !== 's';
    const hh = weak ? { ...h, dmg: Math.max(1, Math.round(h.dmg * 0.5)), kb: h.kb * 0.5, up: (h.up ?? 3) * 0.6, weak: true } : h;
    applyHit(att, def, hh, i, contact);
    if (def.st === ST.KO || att.af < 0) return;
  }
}

/* air grabs. Strikes were counted first, so an air A wins a tie. While the ride lasts the victim hangs below them */
function airGrabs(a, b) {
  const open = (p, o) => {
    if (p.st !== ST.ATK || p.mv !== 'ag' || p.ride || p.g || p.af < AIR_GRAB.snatch[0] || p.af > AIR_GRAB.snatch[1]) return false;
    if (o.g || o.inv > 0 || o.fin || ![ST.AIR, ST.ATK, ST.DASH, ST.HIT].includes(o.st) || (o.st === ST.HIT && !o.lau)) return false;
    const dx = (o.x - p.x) * p.f;
    return dx > -24 && dx < AIR_GRAB.half && Math.abs(o.y - p.y) < AIR_GRAB.half;
  };
  const oa = open(a, b), ob = open(b, a);
  if (oa && ob) {
    /* both reach at once: they bounce off each other */
    for (const p of [a, b]) { p.af = AIR_GRAB.snatch[1] + 1; p.vx = -p.f * 5; }
    emit({ k: 'tech', x: r1((a.x + b.x) / 2), y: r1(a.y - 70), t: a.idx });
  } else for (const [p, o, ok] of [[a, b, oa], [b, a, ob]]) {
    if (!ok) continue;
    p.ride = 1; p.af = AIR_GRAB.ride; p.vx = p.f * 2.5; p.vy = -4;
    o.af = -1; o.mv = 'n'; o.df = o.bs = o.lau = o.jg = o.dz = o.fw = o.fq = 0; o.fn = '';
    game.hitstop = 6;
    sigGain(p, 'grab');
    emit({ k: 'grab', p: p.idx, t: o.idx, x: r1((p.x + o.x) / 2), y: r1(p.y - 84), m: 3, c: p.c });
  }
  for (const [p, o] of [[a, b], [b, a]]) {
    if (p.ride && !riding(p)) { p.ride = 0; if (o.st === ST.HIT) knockDown(o, p.f * 3, -2, false); continue; }
    if (!riding(p)) continue;
    const mv = moveOf(p), gap = 56 * p.f;
    if (p.ride) {
      p.x = clamp(p.x, 24 + Math.max(0, -gap), W - 24 - Math.max(0, gap));
      p.inv = Math.max(p.inv, 2);
      Object.assign(o, { st: ST.HIT, hit: 3, inv: 2, vx: 0, vy: 0, cr: 0, f: p.f, x: p.x + gap, y: Math.min(p.y, GROUND), g: false });
      if (!p.g) continue;
      p.ride = 0; o.y = GROUND; o.g = true;
      damage(p, o, { dmg: mv.dmg, kb: mv.slide, up: 0, flat: 1 }, { x: p.x + gap * 0.4, y: GROUND - 20 });
      if (o.st === ST.KO) continue;
      knockDown(o, p.f * mv.slide, 0, false);
      o.y = GROUND; o.g = true; o.bnc = 1; o.inv = 2;
      emit({ k: 'thud', x: r1(p.x), y: GROUND, z: 0 });
    } else if (o.st === ST.DOWN && p.af < 62) { p.x = clamp(o.x - gap, 24, W - 24); p.vx = 0; p.inv = Math.max(p.inv, 2); }
  }
}

/* a red attack went by: say so if they jumped or dashed it */
function slipRed(att, def) {
  if (def.sgD === att.an || Math.abs(att.x - def.x) > 280 || def.st === ST.HIT || !(def.rdz === att.an || def.st === ST.AIR)) return;
  def.sgD = att.an;
  emit({ k: 'dodge', x: r1(def.x), y: r1(def.y - 130), t: def.idx, red: 1 });
  if (def.rdz === att.an) sigGain(def, 'dodge');
}

/* A blow meets the cape: the attack is over, armour or not, and they run on through the cloth and stop behind him. With no room behind him
 * they trip in front of it and nobody changes sides, so a cornered Matador gets no free way out. Either way his cut is coming */
function capeCatch(att, def) {
  const C = moveOf(def).cape, past = def.x - def.f * 62, room = past >= 24 && past <= W - 24, to = room ? past : def.x + def.f * 62;
  /* ch 0: the cut does its full damage, whatever combo this attacker was in before */
  Object.assign(att, { af: -1, mv: 'n', st: ST.HIT, hit: 20, f: -def.f, vx: 0, vy: 0, df: 0, dz: 0, bs: 0, cr: 0, cw: 0, cs: -1, ch: 0, lau: 0, slm: 0, tl: 0, fw: 0, fq: 0, fn: '', spc: 0, inv: 0, prevSeg: null });
  att.tow = room || Math.abs(att.x - def.x) > 62 ? 10 : 0; att.towX = clamp(to, 24, W - 24); att.pas = room ? 1 : 0;
  def.af = C.ans; def.inv = Math.max(def.inv, C.cut - C.ans + 4); def.vx = 0;
  game.hitstop = Math.max(game.hitstop, 8);
  emit({ k: 'ole', p: def.idx, x: r1(def.x), y: r1(def.y - 150), cx: r1(def.x + def.f * 60) });
}
/* he turns to wherever they ended up, and cuts. It cannot miss */
function capeCut(p, opp, C) {
  if (p.af === C.turn) p.f = opp.x >= p.x ? 1 : -1;
  if (p.af !== C.cut || opp.st !== ST.HIT) return;
  p.f = opp.x >= p.x ? 1 : -1;
  sigGain(p, 'back');
  damage(p, opp, { dmg: C.dmg, kb: 9, up: 3, hv: true, cape: 1, stun: 17 }, { x: opp.x - p.f * 10, y: opp.y - 78 });
}

function applyHit(att, def, h, i, pt) {
  /* the open cape answers every blow but a special. An axe on a cord or an arrow is only swept aside */
  if (!game.story && att.mv !== 's' && capeMeets(def, att.x)) {
    att.hm[def.idx] = (att.hm[def.idx] || 0) | (1 << i);
    if (h.arm === 'cord' || h.arm === 'arrow') emit({ k: 'sweep', x: r1(pt.x + def.f * 40), y: r1(pt.y) });
    else capeCatch(att, def);
    return;
  }
  /* red: no block and no parry stops it. Off the ground, or with a dash after the flash, it does not touch them */
  if (h.ub && !game.story) {
    if (!def.g || def.rdz === att.an) return;
    att.hm[def.idx] = (att.hm[def.idx] || 0) | (1 << i);
    damage(att, def, h, pt);
    return;
  }
  att.hm[def.idx] = (att.hm[def.idx] || 0) | (1 << i);
  const amv = att.af >= 0 ? moveOf(att) : null, dmv = def.af >= 0 ? moveOf(def) : null;
  if (amv && amv.paid && att.abs) h = { ...h, dmg: amv.paid };
  /* ran or jumped onto the point */
  if (h.anti && !def.lau && (!def.g || (dmv && (def.mv === 'fa' || def.mv === 'fs' || (def.mv === 's' && dmv.drive))))) h = { ...h, dmg: h.anti, mix: 'x' };

  const lv = h.lv || 'm';
  if (lv === 'h' && def.cr && def.g && def.hit <= 0) { emit({ k: 'duck', x: r1(def.x), y: r1(def.y - 92), t: def.idx }); return; }
  const fromFront = def.f === (att.x >= def.x ? 1 : -1);
  const guarding = !def.noGuard && def.g && def.af < 0 && def.df <= 0 && def.hit <= 0 && !(def.tl > 0) && fromFront && (def.st === ST.BLOCK || def.backT > 0);
  /* lows must be blocked crouching, overheads standing */
  const wrong = guarding && ((lv === 'l' && !def.cr) || (lv === 'o' && def.cr));
  if (guarding && !wrong && def.st !== ST.BLOCK && def.backT <= (game.story ? PARRY_WINDOW : def.pw)) { parry(att, def, pt); return; }
  if (guarding && !wrong) { block(att, def, h, pt); return; }
  damage(att, def, wrong ? { ...h, mix: lv } : h, pt);
}

/* The special gauge fills from hits taken and hits landed.
 * Taken: by the share of their own health it cost, so big and small health bars fill alike, and faster the more hurt they are (up to half again).
 * Landed: by the damage done, and more for the kind of hit their class is about (FACS `fill`: [that kind of hit, any other hit], gauge per point of damage) */
function fillTaken(p, dmg) {
  p.mp = Math.min(METER_MAX, p.mp + (game.story ? dmg * 1.4 : dmg * 0.6 * BASE_HP / p.maxHp * (1.5 - 0.5 * p.hp / p.maxHp)));
}
function ownHit(p, def, h, back) {
  switch (CHAR[p.c].fac) {
    case 'ranged': return !!h.proj;
    case 'heavy': return !!h.hv && !h.proj;
    case 'grappler': return !!h.grab || p.st === ST.GRAB;
    case 'brawler': return !!(back || h.cape);
    default: return def.ch > 1;
  }
}
function fillGiven(p, def, h, dmg, back) {
  const F = FACS[CHAR[p.c].fac];
  p.mp = Math.min(METER_MAX, p.mp + dmg * (game.story || !F ? 1.1 : F.fill[ownHit(p, def, h, back) ? 0 : 1]));
}
function damage(att, def, h, pt) {
  if (att.dmgMul) h = { ...h, dmg: Math.max(1, Math.round(h.dmg * att.dmgMul)) };
  if (att.mount) h = { ...h, dmg: Math.max(1, Math.round(h.dmg * 1.38)), kb: h.kb * 1.28 };
  if (CHAR[att.c] && CHAR[att.c].drunk) {
    const lv = drunkLevel(att), rage = att.drunkRage > 0 ? (game.story ? 1.12 : 1.05) : 1;
    h = {
      ...h,
      dmg: Math.max(1, Math.round(h.dmg * (game.story ? 1.08 + lv * 0.42 : 1 + lv * 0.12) * rage)),
      kb: h.kb * (1.12 + lv * 0.38),
      up: (h.up ?? 3) * (1.05 + lv * 0.2),
    };
  }
  const g = game, dmv = def.af >= 0 ? moveOf(def) : null;
  if (def.st === ST.GRAB) dropGrab(def);
  if (g.story && g.story.survival) {
    if (att.idx === 0) survivalComboHit();
    else if (def.idx === 0) g.story.combo = 0;
  }
  const dir = att.x <= def.x ? 1 : -1;
  let dmg = h.dmg;
  if (def.mount) {
    const soak = Math.min(def.mount.stam, Math.round(dmg * 0.7));
    def.mount.stam -= soak;
    dmg = Math.max(1, dmg - soak);
    emit({ k: 'horse', x: r1(def.x), y: r1(def.y - 90), d: soak });
    if (def.mount.stam <= 0) dismountHorse(def, true);
  }
  const duelHit = !g.story && att.idx !== def.idx && def.idx < 2 && att.idx < 2;
  let pun = 0;
  if (duelHit) {
    /* punish: caught in the recovery of their own attack, or while dazed */
    if ((dmv && def.af > dmv.lastHitEnd) || (def.dz > 0 && def.st === ST.HIT && !def.fin)) pun = 1;
    if (pun && att.sgP !== att.an) { att.sgP = att.an; sigGain(att, 'punish'); }
    /* every further attack before they recover does a little less.
     * All the hits of one swing count once (so quick multi-hit fighters are not short-changed); a special counts hit by hit. */
    if (!(def.hit > 0 && def.st === ST.HIT) || !def.ch) { def.ch = 0; def.chA = -1; }
    const an = h.an ?? att.an; /* the ghost's blow and the dart of one press count once */
    if ((att.mv === 's' && h.an == null) || def.chA !== an) { def.ch++; def.chA = an; }
    dmg = Math.max(1, Math.round(dmg * Math.max(0.5, 1 - (def.ch - 1) * 0.12) * (pun ? 1.25 : 1)));
  }
  /* Brawlers hit back: the first blow after a block does 3 more. Not a grab, a throw or the cut behind the cape */
  const hb = duelHit && att.hb > 0 && att.st === ST.ATK && !h.cape && !h.proj ? 1 : 0;
  if (hb) { dmg += 3; att.hb = 0; sigGain(att, 'back'); }
  def.hp = Math.max(0, def.hp - dmg);
  def.fl = 10;
  if (h.call ? h.call !== 'stone' : att.mv !== 's') fillGiven(att, def, h, dmg, hb);
  if (!g.story && att.idx !== def.idx && att.af >= 0) att.gd = Math.min(GUARD_MAX, att.gd + 5); /* landing a hit gives a little stamina back */
  fillTaken(def, dmg);
  if (CHAR[att.c] && CHAR[att.c].drunk) att.drunk = Math.min(DRUNK_MAX, (att.drunk || 0) + 7 + dmg * 0.25);
  if (CHAR[def.c] && CHAR[def.c].drunk && def.hp > 0) {
    def.drunk = Math.min(DRUNK_MAX, (def.drunk || 0) + 10);
    def.drunkRage = Math.max(def.drunkRage || 0, 75);
  }
  if (att.mount) att.mount.stam = Math.max(0, att.mount.stam - 1.2);
  /* Stand Fast shrugs off one attack. A special counts hit by hit */
  const armored = dmv && dmv.armor && def.af >= dmv.armor[0] && def.af <= dmv.armor[1] && def.hp > 0 && !(dmv.once && def.abs && (att.mv === 's' || def.absA !== att.an));
  if (att.af >= 0 && !h.proj) { att.tc = 1; if (!armored) { att.cl = 1; att.clT = 0; } }
  if (armored) {
    def.vx += dir * 1.2;
    const again = dmv.once && def.abs; /* the second half of the same blow */
    if (dmv.once && !def.abs) { def.abs = def.af; def.absA = att.an; emit({ k: 'stand', p: def.idx, x: r1(def.x), y: r1(def.y - 150) }); }
    if (duelHit && !again) sigGain(def, 'armor');
  } else {
    def.af = -1; def.mv = 'n'; def.df = 0; def.bs = 0; def.cr = 0; def.gp = 0; def.cw = 0; def.fw = def.fq = def.tow = 0; def.fn = '';
    def.hit = Math.round(10 + dmg * 0.5) + (pun ? 6 : 0);
    def.vx = dir * h.kb;
    def.vy = -(h.up ?? 3);
    if (duelHit) {
      def.dz = 0; def.slm = h.slam && def.hp > 0 ? h.slam : 0;
      if (att.ffl && att.mv === 'lp' && def.ch === 1 && !h.proj) att.cs = 0; /* a feinted low that lands first goes on into chain hit 2 */
      if (def.lau && !def.g) {
        /* juggle: a launched fighter who is hit again pops back up, a little lower each time */
        def.jg = (def.jg || 0) + 1;
        if (def.jg >= JUGGLE_MAX) { def.vy = 7; def.vx = dir * 6; } /* spiked down: the juggle is over */
        else { def.vy = -(JUGGLE_POP - def.jg * JUGGLE_POP_STEP); def.vx = dir * Math.min(h.kb, 1.2); }
      } else if (h.launch && def.hp > 0) {
        def.lau = 1; def.jg = 0; def.vx = dir * 0.6; def.vy = -LAUNCH_V;
        if (att.af >= 0) att.lcn = 1;
      } else if (att.af >= 0 && !h.proj) {
        /* stagger: hit by one part of a move or chain, they reel long enough for the next part to connect */
        const amv = moveOf(att), seq = CHAR[att.c].chainSeq;
        let need = 0;
        for (const x of amv.hits) if (x.from > att.af) need = Math.max(need, x.to - att.af + 3);
        if (seq && att.cs >= 0 && att.cs < seq.length - 1 && !h.keepKb) { /* the Deadeye's boot sends them away instead */
          const nx = CHAR[att.c][MOVES[seq[att.cs + 1]]];
          need = Math.max(need, amv.lastHitEnd + 3 - att.af + firstActive(nx) + 9);
        }
        if (h.adv != null) def.hit = Math.max(def.hit, amv.total - att.af + h.adv); /* a charge that lands is never worse than one that is blocked */
        def.hit = Math.max(def.hit, Math.min(need, 80));
        if (need > 0) def.vx = dir * Math.min(h.kb, 2); /* and they are not knocked out of reach */
        /* hauled in on the cord. They can move 4 steps before he can */
        if (h.pull && def.hp > 0) { def.hit = amv.total - att.af - 4; if (Math.abs(def.x - att.x) > h.pull) { def.tow = 10; def.towX = att.x + dir * h.pull; } }
      }
      if (h.stun) def.hit = Math.max(def.hit, h.stun);
    }
    def.g = def.vy >= 0 && def.g;
    def.st = ST.HIT;
    if (h.trip && def.hp > 0 && !def.lau) knockDown(def, dir * 4, -6, false);
  }
  if (def.x <= 34 || def.x >= W - 34) att.vx -= dir * h.kb * 0.7;
  const fin = att.af >= 0 && (moveOf(att).fin || att.mv === 's') ? 1 : 0;
  g.hitstop = Math.max(g.hitstop, def.grunt ? (fin ? 5 : 2) : fin ? 9 : dmg >= 18 ? 8 : 4);
  emit({ k: 'hit', x: r1(pt.x), y: r1(pt.y), d: dmg, t: def.idx, hv: dmg >= 18 ? 1 : 0, a: armored ? 1 : 0, w: h.weak ? 1 : 0, g: def.grunt ? 1 : 0, fin, c: att.c, m: armored && h.mix === 'x' ? 0 : h.mix || 0, pu: pun, hb, la: def.lau && def.jg === 0 && h.launch && !armored ? 1 : 0, sc: h.call ? (h.spc ? 1 : 0) : att.spc && att.af >= 0 ? 1 : 0 });
  if (duelHit && att.af >= 0 && att.sgA !== att.an) {
    const seqA = CHAR[att.c].chainSeq;
    const ends = seqA && att.cs === seqA.length - 1;
    if (HEAVY_MOVES.has(att.mv) && att.mv !== 'la' && h.hv && !h.proj && !(ends && SIG[att.c].on === 'chain')) { att.sgA = att.an; sigGain(att, 'heavy'); }
    else if (ends) { att.sgA = att.an; sigGain(att, 'chain'); }
  }

  if (def.hp <= 0 && g.mode === 'story') {
    def.st = ST.KO; def.af = -1; def.mv = 'n'; def.df = 0; def.hit = 0; def.kt = 0; def.dz = 0; def.bnc = 0;
    def.vx = dir * (def.grunt ? 9 : 11); def.vy = def.grunt ? -8 : -11; def.g = false;
    onStoryKO(def, att);
  } else if (def.hp <= 0) {
    if (h.hv && !def.fin && att.st !== ST.KO && att.idx !== def.idx) {
      /* a heavy blow took the last health: the loser is left reeling, open to an execution */
      def.fin = 1; def.lau = 0; def.st = ST.HIT; def.hit = def.dz = FINISH_FRAMES; def.af = -1; def.mv = 'n'; def.df = 0; def.cr = 0;
      def.vx = dir * 3; def.vy = Math.max(def.vy, -3); def.inv = 22;
      att.hm[def.idx] = 0xffff;
      g.hitstop = 16;
      for (const a of g.projs || []) a.dead = true; /* a shot still in the air must not beat the winner too */
      emit({ k: 'finish', t: def.idx, a: att.idx, x: r1(def.x), y: r1(def.y - 120) });
    } else knockOut(att, def, h.flat ? dir * 5 : dir * 11, h.flat ? -3 : -13.5); /* flat: there is somebody sitting on them */
  }
}

function knockOut(att, def, vx, vy) {
  const g = game;
  def.hp = 0; def.fin = 0; def.lau = 0; def.st = ST.KO; def.af = -1; def.mv = 'n'; def.df = 0; def.hit = 0; def.kt = 0; def.dz = 0; def.bnc = 0; def.gp = 0; def.cr = 0;
  def.vx = vx; def.vy = vy; def.g = false; def.y = Math.min(def.y, GROUND);
  att.wins++;
  g.phase = PHASE.KO; g.pt = 0; g.hitstop = 18;
  g.winner = att.st === ST.KO ? -1 : att.idx;
  emit({ k: 'ko', t: def.idx, vx: r1(vx), vy: r1(vy) });
}

function knockDown(def, vx, vy, thrown) {
  def.st = ST.DOWN; def.hit = 0; def.kt = 0; def.bnc = 0; def.g = false; def.af = -1; def.mv = 'n'; def.df = 0; def.cr = 0; def.dz = 0; def.gp = 0;
  def.vx = vx; def.vy = vy; def.thr = thrown ? 1 : 0; def.y = Math.min(def.y, GROUND - 1);
  def.lau = 0; def.jg = 0; def.ch = 0;
  if (game && !game.story && def.idx < 2) sigGain(game.players[1 - def.idx], 'down');
}

/* ----------------------------- grabs, throws, punishes and executions -----------------------------
 * A grab beats blocking. The grabbed fighter can break free by pressing grab early in the hold.
 * Forward throw sends them flying (into the arena edge = wall splat). Holding back throws them behind.
 * Grabbing a dazed fighter is a lift-and-slam punish; grabbing a beaten ("finish") fighter is an execution. */
function grabReach(p, opp) {
  if (opp.st === ST.KO || opp.st === ST.DOWN || opp.st === ST.HELD || !opp.g || opp.mount) return false;
  if (opp.inv > 0 && !opp.fin) return false;
  if (opp.st === ST.HIT && !(opp.dz > 0) && !opp.fin) return false; /* no grabbing someone who is reeling from a hit */
  const far = opp.fin || opp.dz > 0;
  const dx = (opp.x - p.x) * p.f;
  return dx > -10 && dx < GRAB_RANGE * p.ws * (far ? 1.45 : 1) * (isGrappler(p) ? 1.2 : 1) && Math.abs(opp.y - p.y) < 30;
}

function startGrab(p, opp, down, stl = 0) {
  const far = opp.fin || (opp.dz > 0 && opp.st === ST.HIT);
  p.st = ST.GRAB; p.gp = GP.REACH; p.gt = 0; p.af = -1; p.mv = 'n'; p.df = 0; p.cr = 0;
  p.f = opp.x >= p.x ? 1 : -1;
  p.vx = far ? p.f * 13 : 0; p.far = far ? 1 : 0;
  if (!far) { spend(p, STA.grab); emit({ k: 'gtell', p: p.idx, x: r1(p.x), y: r1(p.y - 150) }); }
  p.stl = stl; p.fw = 0; p.fn = '';
  p.gdn = down ? 1 : 0; p.gch = 0; /* remember crouch at the moment of the press (picks the second execution) */
  emit({ k: 'sw', p: p.idx, c: p.c, kick: 1 });
}

function endGrab(p) { p.gp = 0; p.gt = 0; p.st = p.g ? ST.IDLE : ST.AIR; }

function dropGrab(p) {
  /* the grabber got interrupted: whoever they were holding is let go */
  const o = game.players[1 - p.idx];
  if (o && o.st === ST.HELD) { o.st = ST.IDLE; o.y = Math.min(o.y, GROUND); o.g = false; }
  p.gp = 0; p.gt = 0;
}

function techBreak(p, opp, clash) {
  p.gp = 0; p.gt = 0; p.st = ST.HIT; p.hit = clash ? 14 : 20; p.vx = -p.f * 7;
  opp.gp = 0; opp.gt = 0; opp.st = ST.HIT; opp.hit = clash ? 14 : 10; opp.vx = p.f * 7; opp.y = GROUND; opp.g = true; opp.bg = 0; opp.dz = 0;
  game.hitstop = 6;
  emit({ k: 'tech', x: r1((p.x + opp.x) / 2), y: r1(p.y - 84), t: opp.idx });
}

function connectGrab(p, opp, down) {
  const dazed = opp.dz > 0 && opp.st === ST.HIT, fin = !!opp.fin;
  const C = capeOf(opp);
  if (C && opp.af < C.miss) p.stl = 2; /* hands full of cape: no breaking free */
  opp.st = ST.HELD; opp.af = -1; opp.mv = 'n'; opp.df = 0; opp.hit = 0; opp.bs = 0; opp.dz = 0; opp.gp = 0; opp.bg = 0; opp.cr = 0;
  opp.vx = opp.vy = opp.vz = 0; opp.f = -p.f; opp.ch = 0; opp.lau = 0;
  if (!fin) sigGain(p, 'grab');
  if (dazed && !fin) sigGain(p, 'punish');
  p.gp = fin ? (down ? GP.EXEC2 : GP.EXEC) : dazed ? GP.PUNISH : GP.HOLD;
  p.gt = 0; p.vx = 0;
  startScene(p);
  game.hitstop = 5;
  emit({ k: 'grab', p: p.idx, t: opp.idx, x: r1((p.x + opp.x) / 2), y: r1(p.y - 84), m: fin ? 2 : dazed ? 1 : 0, c: p.c, dn: fin && down ? 1 : 0 });
  placeHeld(p, opp);
}

const ease01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

/* ----------------------------- victory moves: what the winner of a match does on the win screen -----------------------------
 * Same keyframes as an attack: m / o = main and off hand [frame, x, y, weapon angle] from the shoulder, lean, cr (crouch),
 * hop (height off the sand), ff / fb (feet). Frame ranges: two = both hands on the weapon, hide = weapons put away,
 * aim / nock = the bow points at the sky / an arrow is on the string, cup = the wineskin is out, shake = arms trembling.
 * snd = [frame, sound]. After the last keyframe the pose is simply held. quote = the line under the winner's name. */
const VICTORY = {
  /* Shinobi: flicks both blades clean, slides them home on his back, then a hand seal and a short bow */
  liubei: { quote: 'The wind does not announce itself.',
    m: [[8, 30, 16, 0.55], [12, 34, 22, 0.75], [20, 20, 2, -0.6], [30, -2, -28, 1.95], [36, -6, -22, 2.0], [46, 12, 6, 2.0]],
    o: [[10, 26, 18, 0.4], [16, 30, 24, 0.7], [24, 16, 0, -0.5], [34, -4, -26, 2.05], [40, -8, -20, 2.1], [48, 13, 7, 2.1]],
    lean: [[8, 0.12], [16, 0.16], [30, -0.06], [46, 0], [72, 0], [84, 0.36], [106, 0.36], [120, 0]],
    hide: [38, 1e9], snd: [[10, 'swing'], [14, 'swing'], [38, 'click'], [41, 'click']] },
  /* Highlander: plants the axe, beats his chest twice, then roars at the sky with a fist in the air */
  guanyu: { quote: 'Tell the hills who won today.',
    m: [[10, 14, 36, -1.5], [14, 12, 42, -1.52]],
    o: [[10, 12, 12, 0], [18, 16, -4, 0], [22, 4, 2, 0], [27, 16, -6, 0], [31, 4, 2, 0], [37, 14, -4, 0], [46, 8, -42, 0], [104, 8, -42, 0], [120, 14, 14, 0]],
    lean: [[10, 0], [22, 0.06], [37, 0], [46, -0.22], [104, -0.22], [120, 0]],
    shake: [46, 100], snd: [[14, 'thud'], [22, 'thump'], [31, 'thump'], [46, 'roar']] },
  /* Berserker: throws both axes wide and howls at the stands, then stamps forward */
  zhangfei: { quote: 'Bring a bigger one tomorrow.',
    m: [[10, 20, -24, -1.2], [18, 25, -34, -1.0], [74, 25, -34, -1.0], [84, 32, 4, -0.7]],
    o: [[10, -12, -22, -2.2], [18, -26, -32, -2.2], [74, -26, -32, -2.2], [84, -24, 12, -2.5]],
    lean: [[10, -0.05], [18, -0.3], [74, -0.3], [84, 0.22], [120, 0.16]],
    cr: [[0, 0], [74, 0], [84, 10], [120, 7]],
    shake: [18, 74], snd: [[18, 'roar'], [84, 'thud']] },
  /* Reveler: uncorks his wineskin, drinks deep, wipes his mouth and toasts the crowd */
  drunkfei: { quote: 'To the loser! He is buying.',
    m: [[12, -8, 34, 0]],
    o: [[10, 10, 8, 0], [22, 12, -22, 0], [70, 12, -24, 0], [80, 20, -6, 0], [90, 8, -18, 0], [98, 22, -10, 0], [112, 22, -40, 0], [150, 22, -40, 0], [170, 20, -36, 0]],
    lean: [[10, 0], [22, -0.3], [70, -0.34], [80, 0.05], [98, 0.08], [112, -0.12], [170, -0.1]],
    tilt: [[14, 0], [22, -2.65], [70, -2.65], [80, -0.3], [112, 0]],
    cup: [12, 1e9], sway: 1, snd: [[26, 'gulp'], [38, 'gulp'], [50, 'gulp'], [62, 'gulp'], [112, 'cheer']] },
  /* Centurion: fist to the chest, then the gladius straight up for Rome */
  caocao: { quote: 'Discipline wins. It always has.',
    m: [[12, 16, 10, -1.0], [32, 16, 8, -1.1], [44, 8, -42, -1.57]],
    o: [[8, 14, 6, 0], [14, 5, 3, 0], [36, 5, 3, 0], [46, -8, 24, 0]],
    lean: [[12, 0.04], [32, 0.04], [44, -0.1], [120, -0.08]],
    snd: [[14, 'thump'], [44, 'ring']] },
  /* Medjay: spins the weapon overhead, snaps it behind the back and holds an open palm out */
  zhaoyun: { quote: 'Fast enough to be forgiven.',
    m: [[8, 8, -36, -1.6], [16, 6, -40, -4.7], [24, 6, -40, -7.9], [32, 6, -40, -11.0], [40, 6, -40, -14.1], [50, -14, 10, -16.2]],
    o: [[8, 10, 4, 0], [40, 6, -8, 0], [50, 32, -12, 0]],
    lean: [[8, -0.05], [40, -0.08], [50, 0.1], [120, 0.08]],
    cr: [[0, 0], [40, 0], [50, 10], [120, 9]],
    ff: [[0, 14, 0], [40, 14, 0], [50, 24, 0]], fb: [[0, -12, 0], [40, -12, 0], [50, -22, 0]],
    snd: [[10, 'whirl'], [20, 'whirl'], [30, 'whirl'], [50, 'thud']] },
  /* Halberdier: one great overhead sweep, then the halberd comes to rest across his shoulders */
  lubu: { quote: 'Next.',
    m: [[10, 12, -30, -1.3], [18, 0, -44, -1.9], [26, -10, -36, -2.7], [34, 14, -12, -3.14]],
    o: [[10, 0, 0, 0], [26, -10, -30, 0], [36, -24, -12, 0]],
    two: [0, 26],
    lean: [[10, -0.1], [26, -0.16], [36, -0.05], [120, -0.06]],
    snd: [[18, 'heavy'], [36, 'thud']] },
  /* Deadeye: looses one arrow straight up, shades his eyes to watch it, and flinches when it comes back down */
  huangzhong: { quote: 'I was aiming for the laurels.',
    m: [[10, 16, -10, -0.6], [22, 10, -36, -1.35], [60, 10, -36, -1.35], [76, 18, -2, -0.3], [150, 20, 4, -0.2]],
    o: [[10, 10, 6, 0], [22, 9, -30, 0], [34, 4, -11, 0], [44, 4, -11, 0], [46, 8, -22, 0], [60, 10, -30, 0], [70, 6, -34, 0], [122, 6, -34, 0], [136, 8, 14, 0]],
    lean: [[10, -0.05], [22, -0.2], [60, -0.24], [76, -0.12], [124, -0.14], [130, -0.32], [142, 0]],
    aim: [20, 62], nock: [24, 44], shot: 44,
    snd: [[44, 'twang'], [128, 'thud']] },
  /* Enforcer: stick over his head in both hands, three jumps, then a big pull-down fist pump */
  enforcer: { quote: 'Scoreboard.',
    m: [[10, 14, -20, -0.2], [18, 12, -42, 0], [26, 12, -36, 0], [34, 12, -43, 0], [42, 12, -36, 0], [50, 12, -43, 0], [64, 16, 24, 1.0]],
    o: [[10, 0, 0, 0], [58, 0, 0, 0], [66, 14, -38, 0], [74, 12, -2, 0], [92, 12, 0, 0], [112, 10, 12, 0]],
    two: [0, 56],
    hop: [[14, 0], [20, 13], [26, 0], [30, 0], [36, 13], [42, 0], [46, 0], [52, 11], [58, 0]],
    lean: [[10, 0], [50, -0.08], [64, 0], [66, -0.1], [74, 0.3], [92, 0.28], [112, 0.05]],
    cr: [[0, 0], [66, 0], [74, 12], [92, 12], [112, 0]],
    snd: [[20, 'cheer'], [74, 'thump']] },
  /* Matador: swirls the cape round his shoulders, goes down on one knee with his arms wide, catches a rose */
  matador: { quote: 'I only held the cloth.',
    m: [[10, 4, 24, 1.3], [34, 2, 26, 1.3], [48, -36, 6, 2.9], [84, -36, 4, 2.9], [100, -34, 6, 2.9]],
    o: [[10, 34, -16, -0.3], [18, 4, -42, -1.6], [26, -26, -22, -2.8], [34, 10, 4, 0], [48, 34, -18, 0], [80, 34, -22, 0], [86, 30, -26, 0], [100, 32, -22, 0]],
    lean: [[10, -0.06], [26, 0.08], [48, -0.1], [86, -0.14], [120, -0.12]],
    cr: [[0, 0], [34, 0], [48, 25]], ff: [[0, 8, 0], [34, 8, 0], [48, 24, 0]], fb: [[0, -6, 0], [34, -6, 0], [48, -24, -1]],
    cloak: 30, rose: 84, snd: [[14, 'whirl'], [26, 'whirl'], [48, 'thud'], [86, 'cheer']] },
  /* Calavera: lights a candle and lifts it. The ghost is at his shoulder, and they bow together */
  calavera: { quote: 'We won.',
    m: [[12, 12, 30, 0], [24, 24, 0, 0], [40, 24, 0, 0], [56, 22, -36, 0], [84, 22, -36, 0], [100, 26, -10, 0], [124, 26, -10, 0], [140, 22, -32, 0]],
    o: [[12, 16, 16, 0], [24, 30, -8, 0], [38, 30, -8, 0], [54, -8, 34, 0], [90, -8, 34, 0], [100, 8, 12, 0], [124, 8, 12, 0], [140, -8, 34, 0]],
    lean: [[24, 0.04], [56, -0.06], [84, -0.04], [100, 0.5], [124, 0.5], [140, -0.04]],
    candle: 14, ghost: 58, snd: [[28, 'click'], [58, 'ring']] },
};

/* the winner's victory move: only on the win screen */
function victoryOf(p) {
  const g = game;
  if (!g || g.phase !== PHASE.WIN || p.st === ST.KO || matchWinner(g) !== p.idx) return null;
  return VICTORY[p.c] || null;
}

function victoryPose(p, V, style, now) {
  const t = game.pt, i = style.idle.main, io = style.idle.off || [0, 0, 0];
  const m = sampleKeys([[0, i[0], i[1], nearAngle(i[2], V.m[0][3])], ...V.m], t);
  const o = sampleKeys([[0, io[0], io[1], io[2] || 0], ...V.o], t);
  const inR = r => !!r && t >= r[0] && t <= r[1];
  if (inR(V.shake)) { m[0] += Math.sin(t * 1.9) * 1.5; o[0] += Math.cos(t * 2.3) * 1.5; o[1] += Math.sin(t * 2.9) * 1.2; }
  const br = Math.sin(now * 0.004 + p.idx * 2);
  m[1] += br * 1.2; o[1] += br;
  return {
    m, o, lean: sampleKeys([[0, style.idle.lean || 0], ...V.lean], t)[0] + (V.sway ? Math.sin(now * 0.004) * 0.05 : 0),
    cr: V.cr ? sampleKeys(V.cr, t)[0] : 0, hop: V.hop ? sampleKeys(V.hop, t)[0] : 0,
    ff: V.ff ? sampleKeys(V.ff, t) : null, fb: V.fb ? sampleKeys(V.fb, t) : null,
    tilt: V.tilt ? sampleKeys(V.tilt, t)[0] : 0,
    two: inR(V.two), hide: inR(V.hide), aim: inR(V.aim), nock: inR(V.nock), cup: inR(V.cup),
  };
}

/* ----------------------------- scenes: every fighter's own grab strike / punish (p); executions are in EXEC below -----------------------------
 * Times are sim frames from the start of the scene. All positions are in the attacker's space (x forward, y up from the ground).
 *   m / o     main hand and off hand: [t, x, y, weaponAngle] relative to the shoulder
 *   two       [from, to]: frames during which the off hand grips the weapon (two-handed swings)
 *   lean, cr  body lean and crouch;  ff / fb  front and back foot;  ax / ay  the attacker's own movement (forward, height)
 *   v         the victim: [t, distance, height of body middle, rotation, pivot height];  tag  the victim's pose from a frame on
 *   hits      [t, share of the damage, effect, big?] blows before the last one;  end  [t, vx, vy, effect] the last blow and where it sends them
 *   ext / bk  how much room the scene needs in front of / behind the attacker (so it never runs into the arena edge) */
const SCN = {
  liubei: {
    p: { name: 'Cross Cut', len: 58, ext: 80,
      m: [[6, -8, -34, -2.5], [12, 36, 16, 0.9], [18, 30, 20, 1.1], [26, 2, -26, -2.4], [32, -14, -8, -3.0], [37, 38, 2, -0.15], [46, 34, 8, 0.2]],
      o: [[6, 30, -8, 0], [12, 4, -30, -2.3], [20, 36, 10, 0.6], [26, 20, 18, 0.4], [32, -12, 6, 3.0], [37, 36, 14, 0.3], [46, 30, 16, 0.5]],
      lean: [[6, -0.1], [12, 0.3], [20, 0.32], [28, -0.12], [32, -0.2], [37, 0.42], [48, 0.15]],
      v: [[0, 38, 60, 0, 60], [10, 36, 60, 0, 60], [13, 40, 60, -0.12, 60], [20, 42, 60, 0.12, 60], [36, 44, 60, 0, 60], [37, 46, 62, -0.2, 60]],
      tag: [[12, 'gut']],
      hits: [[12, 0.3, 'cut'], [20, 0.3, 'cut']], end: [37, 9, -7, 'cut'] },
  },
  guanyu: {
    p: { name: 'Knee and Cleave', len: 72, ext: 90, two: [16, 72],
      m: [[14, 14, -6, -1.4], [24, -14, -34, -2.6], [36, -18, -32, -2.95], [40, 28, -10, -0.5], [43, 34, 24, 0.95], [56, 34, 24, 0.95]],
      o: [[6, 30, 0, 0], [12, 20, 6, 0]],
      lean: [[6, 0.3], [9, 0.34], [14, 0.05], [24, -0.22], [36, -0.3], [40, 0.3], [44, 0.5], [58, 0.35]],
      ff: [[0, 14, 0], [5, 10, -18], [9, 32, -46], [13, 16, 0], [72, 14, 0]],
      v: [[0, 38, 60, 0, 60], [9, 34, 60, 0, 60], [16, 56, 60, 0, 60], [40, 58, 60, 0, 60], [43, 62, 16, 1.45, 14]],
      tag: [[9, 'gut']],
      hits: [[9, 0.25, 'bam']], end: [43, 3, -5, 'cut'] },
  },
  zhangfei: {
    /* two headbutts, then the butts of both axe handles */
    p: { name: 'Hearth Greeting', len: 62, ext: 110,
      m: [[6, 20, 8, -1.6], [28, 10, -6, -2.2], [34, -8, -6, -2.6], [38, 38, -6, -2.95], [46, 26, 10, -1.6]],
      o: [[6, 30, -8, -1.9], [26, 26, -6, -2.0], [34, -12, 0, -2.6], [38, 38, 6, -2.95], [46, 10, 16, -2.4]],
      lean: [[6, -0.35], [10, 0.7], [16, -0.3], [22, 0.72], [28, -0.1], [34, -0.4], [38, 0.5], [48, 0.1]],
      ax: [[0, 0], [30, -6], [34, -10], [38, 22], [62, 22]],
      v: [[0, 38, 60, 0, 60], [8, 26, 60, 0, 60], [10, 28, 60, -0.1, 60], [20, 26, 60, 0, 60], [22, 28, 60, -0.15, 60], [34, 34, 60, 0, 60], [38, 66, 62, -0.3, 60]],
      hits: [[10, 0.25, 'bam'], [22, 0.25, 'bam']], end: [38, 10, -7, 'bam'] },
  },
  drunkfei: {
    p: { name: 'Bar Brawl', len: 60, ext: 110,
      o: [[6, 26, -12, 0], [34, 22, -8, 0], [38, 40, -4, 0], [46, 20, 10, 0]],
      lean: [[6, -0.35], [10, 0.7], [16, -0.3], [22, 0.72], [28, -0.1], [34, -0.42], [38, 0.55], [48, 0.1]],
      ax: [[0, 0], [30, -6], [34, -10], [38, 26], [60, 26]],
      v: [[0, 38, 60, 0, 60], [8, 26, 60, 0, 60], [10, 28, 60, -0.1, 60], [20, 26, 60, 0, 60], [22, 28, 60, -0.15, 60], [34, 30, 60, 0, 60], [38, 62, 62, -0.3, 60]],
      hits: [[10, 0.25, 'bam'], [22, 0.25, 'bam']], end: [38, 12, -7, 'bam'] },
  },
  caocao: {
    p: { name: 'Sweep and Pin', len: 62, ext: 70,
      m: [[10, 14, -4, -1.35], [22, 12, -40, 1.5], [28, 12, -38, 1.55], [32, 24, 22, 1.5], [44, 24, 20, 1.5], [52, 16, -6, 0.4]],
      o: [[6, 30, -4, 0], [12, 4, 16, 0], [22, 18, -36, 0], [32, 22, 16, 0], [46, 6, 18, 0]],
      lean: [[6, 0.1], [10, -0.1], [22, -0.12], [28, -0.16], [32, 0.62], [44, 0.55], [54, 0.1]],
      cr: [[0, 0], [24, 0], [32, 24], [44, 22], [56, 0]],
      ff: [[0, 14, 0], [6, -4, -2], [11, 50, -6], [15, 22, 0], [62, 14, 0]],
      v: [[0, 38, 60, 0, 60], [9, 38, 60, 0, 60], [18, 50, 14, -1.45, 14], [62, 50, 14, -1.45, 14]],
      hits: [[10, 0.25, 'bam']], end: [32, 0, -3, 'stab'] },
  },
  zhaoyun: {
    /* twists the arm, raps them twice with the pommel, marches them two steps and shoves them away */
    p: { name: 'Under Arrest', len: 64, ext: 120,
      m: [[8, 10, -28, -1.8], [13, 8, -30, -2.2], [16, 33, -18, -2.7], [21, 8, -32, -2.2], [26, 33, -18, -2.7], [34, 2, 20, -1.0], [52, 8, 24, -0.5]],
      o: [[6, 30, 0, 0], [30, 30, 2, 0], [42, 28, 4, 0], [46, 43, -4, 0], [54, 32, 0, 0]],
      lean: [[8, 0.05], [13, -0.1], [16, 0.24], [21, 0.02], [26, 0.26], [34, 0.12], [42, 0.08], [46, 0.34], [56, 0.05]],
      ff: [[0, 14, 0], [28, 14, 0], [32, 22, -9], [36, 12, 0], [40, 24, -9], [45, 22, 0], [64, 14, 0]],
      ax: [[0, 0], [28, 0], [45, 36], [64, 36]],
      v: [[0, 38, 60, 0, 60], [8, 46, 60, 0.2, 60], [15, 46, 60, 0.16, 60], [17, 49, 60, -0.1, 60], [25, 46, 60, 0.16, 60], [27, 49, 60, -0.12, 60], [32, 46, 60, 0.2, 60], [45, 82, 60, 0.2, 60], [46, 90, 60, -0.15, 60]],
      hits: [[16, 0.3, 'bam'], [26, 0.3, 'bam']], end: [46, 8, -5, 'bam'] },
  },
  lubu: {
    p: { name: 'Throat Slam', len: 62, ext: 70,
      o: [[8, 30, 0, 0], [26, 8, -44, 0], [36, 8, -44, 0], [42, 40, 6, 0], [50, 30, 10, 0]],
      lean: [[8, 0.3], [26, -0.12], [36, -0.15], [42, 0.55], [50, 0.3]],
      ff: [[0, 14, 0], [4, 10, -18], [7, 30, -44], [11, 16, 0], [62, 14, 0]],
      v: [[0, 38, 60, 0, 60], [8, 26, 60, 0, 60], [26, 2, 140, 1.571, 60], [36, 2, 140, 1.571, 60], [42, 54, 10, 1.571, 8]],
      tag: [[7, 'gut'], [14, 'held']],
      hits: [[7, 0.25, 'bam']], end: [42, 3, -5, 'bam'] },
  },
  huangzhong: {
    p: { name: 'Point Blank', len: 58, ext: 150,
      m: [[10, 16, -4, -0.55], [18, 34, -8, 0], [32, 34, -8, 0], [38, 32, -4, 0]],
      o: [[6, 30, -4, 0], [12, 10, 6, 0], [18, 30, -6, 0], [28, 2, -10, 0], [32, 2, -10, 0], [36, 22, -4, 0]],
      lean: [[6, 0.1], [9, -0.25], [14, 0], [18, -0.08], [32, -0.12], [38, -0.04]],
      ff: [[0, 14, 0], [5, 10, -20], [9, 50, -52], [14, 16, 0], [58, 14, 0]],
      v: [[0, 38, 60, 0, 60], [8, 40, 60, 0, 60], [18, 112, 60, 0, 60], [31, 116, 60, 0, 60], [32, 120, 62, -0.2, 60]],
      tag: [[9, 'gut']],
      hits: [[9, 0.3, 'bam']], end: [32, 11, -5, 'shot'] },
  },
  enforcer: {
    /* stick and gloves hit the sand (`drop`: from which frame to which), both fists fly, then he scoops the stick back up */
    p: { name: 'Drop the Gloves', len: 64, ext: 80, drop: [3, 55],
      m: [[6, 12, -8, -1.3], [15, 10, -6, -1.3], [18, 40, -12, -1.3], [22, 10, -4, -1.3], [31, 12, -8, -1.3], [45, 12, -10, -1.0], [51, 0, 40, 0], [55, 0, 42, 0], [60, 14, 22, 0.6]],
      o: [[6, 30, -10, 0], [9, 6, -4, 0], [11, 38, -12, 0], [15, 8, -2, 0], [22, 6, -2, 0], [25, 38, -12, 0], [31, -8, 12, 0], [36, 26, -44, 0], [44, 18, -36, 0], [52, 4, 12, 0]],
      lean: [[6, 0.1], [11, 0.35], [15, 0.1], [18, 0.38], [22, 0.1], [25, 0.4], [31, -0.25], [36, 0.3], [46, 0.05], [51, 0.6], [55, 0.62], [61, 0.1]],
      cr: [[0, 0], [45, 0], [51, 38], [55, 40], [62, 0]],
      v: [[0, 38, 60, 0, 60], [8, 30, 60, 0, 60], [11, 32, 60, -0.1, 60], [17, 30, 60, 0.02, 60], [18, 32, 60, -0.12, 60], [24, 30, 60, 0, 60], [25, 33, 60, -0.14, 60], [35, 32, 60, 0, 60], [36, 36, 70, -0.5, 60]],
      hits: [[11, 0.2, 'bam'], [18, 0.2, 'bam'], [25, 0.2, 'bam']], end: [36, 4, -11, 'bam'] },
  },
  matador: {
    /* cape over their head, two turns on the spot, a polite boot */
    p: { name: 'Excuse Me', len: 64, ext: 110, veil: [9, 42],
      m: [[8, -14, 18, 2.2], [36, -16, 16, 2.3], [42, -24, 0, 2.8], [52, -14, 18, 2.2]],
      o: [[8, 38, -22, 0], [14, 34, -10, 0], [20, 36, 2, 0], [26, 34, -10, 0], [32, 36, 2, 0], [42, -10, -10, -2.6], [52, 10, 10, 0]],
      lean: [[8, 0.12], [34, 0.06], [38, -0.12], [42, -0.3], [52, 0]],
      ff: [[0, 10, 0], [34, 10, 0], [38, 12, -26], [42, 50, -50], [48, 20, 0], [64, 14, 0]],
      v: [[0, 38, 60, 0, 60], [10, 42, 60, 0, 60], [15, 44, 60, 0.16, 60], [21, 44, 60, -0.16, 60], [27, 44, 60, 0.16, 60], [33, 44, 60, -0.16, 60], [41, 44, 60, 0, 60], [42, 50, 60, 0.2, 60]],
      tag: [[42, 'gut']],
      hits: [[10, 0.2, 'tap']], end: [42, 11, -6, 'bam'] },
  },
  calavera: {
    /* an arm round the shoulder, two claps on the back, and shown the way out */
    p: { name: 'Old Friend', len: 62, ext: 120,
      m: [[8, 2, 22, 0.9], [34, 0, 24, 0.9], [42, 38, 0, -1.5], [52, 16, 14, -0.6]],
      o: [[8, 38, -10, -2.0], [14, 28, -28, -2.0], [18, 40, -4, -2.0], [24, 28, -28, -2.0], [28, 40, -4, -2.0], [36, 14, 4, -2.0], [42, 40, 8, -1.7], [52, -10, 4, -2.0]],
      lean: [[8, 0.16], [18, 0.22], [24, 0.06], [28, 0.24], [36, -0.14], [42, 0.4], [52, 0.06]],
      v: [[0, 38, 60, 0, 60], [10, 32, 60, 0, 60], [17, 32, 60, 0, 60], [19, 36, 60, 0.16, 60], [26, 33, 60, 0, 60], [29, 37, 60, 0.18, 60], [41, 36, 60, 0, 60], [42, 48, 62, -0.2, 60]],
      hits: [[18, 0.25, 'bam'], [28, 0.25, 'bam']], end: [42, 11, -6, 'bam'] },
  },
};
/* ----------------------------- executions: two for every hero (D, down + D) -----------------------------
 * Same keys as the scenes above, plus:
 *   bk        room needed behind the attacker.  If there is no room in front the attacker swings the loser round and plays it the other way
 *   turn, vf  [t, 1 or -1] which way the attacker / the loser looks (1 = at each other)
 *   walk, vw  [from, to] frames in which the attacker's / the loser's legs walk as they move
 *   under     [from, to] the attacker passes behind the loser.  hide  the attacker is out of sight
 *   away, back, staff   frames in which the weapon is put away / slung on the back / the vine staff is in the off hand
 *   bow       [from, to, angle]: the bow is aimed.  nock: an arrow is on the string.  ht: head tilt
 *   tag       [t, pose from LOSER, steps to blend].  quake, shake  frames in which the loser trembles / shakes their head
 *   laid      where the loser's weapon lies, if not at LAID
 *   lost      from this frame on the weapon is out of the hand until the next round
 *   hits, end one more value: the height of the effect.  Kinds tap, ink, soft and dust draw no blood
 *   draw      props, in scene space (x forward from where it began, y down from the sand). over = in front of the fighters
 *   cue       [t, what to play or pop up]. Both screens run draw and cue from the packed frame counter `gt` */
const LOSER = {
  /*       main hand, off hand, lean, crouch, front foot, back foot, head tilt */
  held:   [10, 28, -14, 22, -0.25, 0, 8, 0, -10, 0, 0],
  gut:    [10, 28, -14, 22, 0.5, 0, 8, 0, -10, 0, 0.2],
  stand:  [9, 38, -5, 39, 0.03, 0, 9, 0, -8, 0, 0],
  stiff:  [3, 42, -3, 42, 0, -2, 4, 0, -3, 0, 0],
  look:   [17, 20, 3, 24, -0.08, 4, 12, 0, -11, 0, 0],
  knees:  [8, 34, -6, 36, 0.12, 25, -20, -1, -25, -1, 0.3],
  sit:    [-14, 35, -19, 34, -0.2, 45, 46, -2, 40, -2, 0.15],
  bench:  [18, 30, 12, 33, 0.42, 26, 24, 0, 17, 0, 0.5],
  trudge: [5, 41, 1, 42, 0.26, 0, 8, 0, -8, 0, 0.5],
  wrap:   [8, 30, 3, 33, 0, 0, 5, 0, -4, 0, 0],
  yank:   [43, 4, -10, 26, 0.12, 2, 12, 0, -12, 0, 0],
  shrug:  [24, 10, -22, 12, -0.06, 0, 9, 0, -9, 0, -0.1],
  pat1:   [9, 10, 5, 34, 0.18, 2, 9, 0, -9, 0, 0.45],
  pat2:   [5, 32, 10, 12, 0.22, 4, 9, 0, -9, 0, 0.5],
  faint:  [10, -20, -20, 20, -0.22, 2, 8, 0, -10, 0, -0.35],
  grope:  [30, 2, 25, 12, -0.04, 3, 11, 0, -11, 0, 0],
  flat:   [-12, 36, 14, 38, 0, -1, 5, -1, -4, -1, 0],
  fling:  [24, -32, -24, -30, -0.1, 2, 17, -4, -15, -6, 0],
  pipes:  [36, 10, 31, -2, 0.05, 2, -32, -22, -20, -8, -0.25],
  pipes2: [38, 3, 26, -14, -0.12, 2, -40, -38, -31, -24, -0.55],
  limp:   [34, 14, 33, 8, 0.2, 2, 20, -10, 15, -8, 0.5],
  dine:   [35, 18, 26, 22, 0.12, 26, 24, 0, 17, 0, 0.05],
  bite:   [16, -7, 28, 22, 0.16, 26, 24, 0, 17, 0, -0.06],
};
const inSpan = (r, t) => !!r && t >= r[0] && t <= r[1];
const stepAt = (keys, t) => { let v = 1; if (keys) for (const k of keys) if (t >= k[0]) v = k[1]; return v; };
/* 0 before a, 1 after b */
const part01 = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

/* the loser's pose in an execution: each named pose blends in from the one before */
function loserPose(S, t) {
  let cur = LOSER.held;
  for (const [t0, name, n = 6] of S.tag) {
    if (t < t0) break;
    const b = LOSER[name], a = cur, k = ease01((t - t0 + 1) / n);
    cur = k >= 1 ? b : b.map((v, i) => mix(a[i], v, k));
  }
  const q = cur.slice();
  if (inSpan(S.quake, t)) { q[0] += Math.sin(t * 2.6) * 1.6; q[2] += Math.cos(t * 2.9) * 1.6; q[10] += Math.sin(t * 2.2) * 0.05; }
  if (inSpan(S.shake, t)) q[10] += Math.sin(t * 0.75) * 0.34;
  if (inSpan(S.vw, t)) { const l = sceneLegs(sampleKeys(S.v, t)[0] * -stepAt(S.vf, t)); q[6] = l[0][0]; q[7] = l[0][1]; q[8] = l[1][0]; q[9] = l[1][1]; }
  return q;
}

/* walking legs from the distance covered, so feet do not slide whatever the pace */
function sceneLegs(dist) {
  const a = dist * 0.11, s = Math.sin(a), c = Math.cos(a);
  return [[3 + s * 15, -Math.max(0, c) * 9], [-3 - s * 15, -Math.max(0, -c) * 9]];
}

/* ---- small props, all drawn around (x, y) ---- */
function puffs(c, x, y, k, size, rgb) {
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = size * (0.25 + 0.75 * k) * (0.4 + (i % 3) * 0.3);
    c.fillStyle = `rgba(${rgb},${(0.8 * (1 - k)).toFixed(3)})`;
    c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9 - k * 14, size * (0.3 + 0.28 * k), 0, TAU); c.fill();
  }
}
function sceneText(c, s, txt, x, y, size, col, a = 1) {
  c.save(); c.font = `italic 800 ${size}px ${HEAD}`; c.globalAlpha *= clamp(a, 0, 1);
  /* near the arena edge the words move inwards, so they can always be read */
  const half = c.measureText(txt).width / 2 + 12, out = 1 - 1 / (1 + fx.zoom), wx = clamp(s.wx(x), fx.zx * out + half, W - (W - fx.zx) * out - half);
  c.translate((wx - s.org) * s.dir, y); c.scale(s.dir, 1);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = 4; c.strokeStyle = PAPER_LIGHT; c.strokeText(txt, 0, 0); c.fillStyle = col; c.fillText(txt, 0, 0);
  c.restore();
}
function shape(c, pts, fill, w = 1.4) {
  c.beginPath(); pts.forEach(q => c.lineTo(q[0], q[1])); c.closePath(); c.fillStyle = fill; c.fill();
  if (w) { c.strokeStyle = INK; c.lineWidth = w; c.stroke(); }
}
function blob(c, x, y, rx, ry, fill, w = 1.4, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = fill; c.fill();
  if (w) { c.strokeStyle = INK; c.lineWidth = w; c.stroke(); }
}
function at(c, x, y, rot, fn) { c.save(); c.translate(x, y); c.rotate(rot); fn(); c.restore(); }
function flyArrow(c, x, y, ang) { at(c, x, y, ang, () => { c.scale(1.5, 1.5); strokeLine(c, -27, 0, 0, 0, INK, 3.2); drawArrow(c, { x: 0, y: 0, vx: 1, vy: 0 }); }); }
function noteMark(c, s, x, y, a) {
  c.save(); c.globalAlpha *= clamp(a, 0, 1); c.translate(x, y); c.scale(s.dir * 1.7, 1.7);
  blob(c, 0, 0, 3.4, 2.6, INK, 0, -0.4); strokeLine(c, 2.8, -0.6, 2.8, -11, INK, 1.6); strokeLine(c, 2.8, -11, 7, -7.5, INK, 2);
  c.restore();
}
/* a feather, stone, coin or scrap that falls under its own weight: [x, y] after n steps, resting on the sand */
function tossed(x, y, vx, vy, n, rest = 3) {
  const G = 0.75, yy = y + vy * n + G * n * n / 2;
  if (yy <= -rest) return [x + vx * n, yy, n];
  const stop = (-vy + Math.sqrt(vy * vy + 2 * G * (-rest - y))) / G;
  return [x + vx * stop, -rest, stop];
}
const knock = f => { Sound.tone(f, f * 0.6, 0.07, 'triangle', 0.3); Sound.noise(0.05, 2400, 900, 1.5, 0.25); };
const whoosh = () => Sound.swing(true);
const sand = (s, x, n = 8, y = 0) => {
  for (let i = 0; i < n; i++) fx.parts.push({ x: s.wx(x) + (Math.random() - 0.5) * 24, y: GROUND + y - 2, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 2.6, r: 2.5 + Math.random() * 3.5, life: 24, max: 24, col: 'rgba(170,130,84,', g: 0.02 });
};

/* the Centurion's fist with the thumb out: a = 0 sideways, a quarter turn = down. d is the side it points to */
function drawThumb(c, x, y, a, d) {
  for (const [col, w, r] of [[INK, 10, 10.4], ['#f0c79c', 6.4, 8.4]]) { blob(c, x, y, r, r * 0.9, col, 0); strokeLine(c, x, y, x + d * Math.cos(a) * 19, y + Math.sin(a) * 19, col, w); }
  for (let i = -1; i < 2; i++) strokeLine(c, x + i * 4, y - 4, x + i * 4, y + 3, INK, 1.2);
}
/* a block of stone from a catapult */
function drawStone(c, x, y, rot, k = 1) {
  at(c, x, y, rot, () => { c.scale(k, k); shape(c, [[-21, -8], [-12, -20], [6, -22], [20, -12], [23, 6], [12, 20], [-6, 22], [-20, 11]], '#a49a8c', 2); strokeLine(c, -8, -10, 2, -3, 'rgba(40,32,26,0.5)', 1.6); strokeLine(c, 4, 10, 12, 3, 'rgba(40,32,26,0.5)', 1.6); });
}
/* fast asleep */
function napMarks(c, x, y, n, f) {
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const k = (n - i * 5) / 12;
    if (k <= 0 || k >= 1) continue;
    c.save(); c.translate(x + 10 + i * 9, y - 14 - k * 26); c.scale(f, 1); c.globalAlpha *= 1 - k * k;
    c.font = `italic 900 ${16 + i * 4}px ${HEAD}`; c.lineWidth = 4; c.strokeStyle = PAPER_LIGHT; c.strokeText('Z', 0, 0); c.fillStyle = INK; c.fillText('Z', 0, 0);
    c.restore();
  }
  c.restore();
}

const STAND = [0, 38, 60, 0, 60];
const EXEC = {
  liubei: [
    /* gone in a puff of smoke; three strokes of ink; he kneels behind them and they fall on the click of the scabbard */
    { name: 'Quiet Ink', len: 124, ext: 170, hide: [9, 69], away: [90, 124],
      m: [[8, 12, -14, -1.2], [66, 38, 10, 0.25], [76, 38, 10, 0.25], [85, -2, -28, 1.95], [91, -6, -22, 2.0], [98, 12, 22, 2.0], [116, 12, 22, 2.0]],
      o: [[8, 14, -18, -1.4], [66, 30, 22, 0.5], [74, 30, 22, 0.5], [83, -4, -26, 2.05], [90, -8, -20, 2.1], [98, 14, 26, 2.1], [116, 14, 26, 2.1]],
      lean: [[8, 0.1], [66, 0.35], [76, 0.3], [90, 0.02], [100, 0.1], [116, 0.06]], ht: [[0, 0], [92, 0], [98, 0.3], [124, 0.2]],
      cr: [[0, 0], [8, 10], [66, 25], [114, 25], [124, 0]], ff: [[0, 14, 0], [64, 18, 0], [116, 18, 0], [124, 14, 0]], fb: [[0, -14, 0], [64, -24, -1], [116, -24, -1], [124, -12, 0]],
      ax: [[0, 0], [12, 0], [60, 128], [124, 128]],
      v: [STAND, [12, 46, 4, 0, 4], [92, 46, 60, 0, 60]], vf: [[20, -1], [31, 1], [42, -1], [66, 1]],
      tag: [[6, 'look'], [42, 'held', 3], [48, 'gut', 2], [54, 'held', 2], [60, 'stiff', 4]], quake: [8, 40],
      hits: [[43, 0, 'ink', 0, 80], [50, 0, 'ink', 0, 60], [57, 0, 'ink', 0, 90]], end: [92, -3, -2, 'ink', 70],
      draw(c, s, over) {
        const t = s.t;
        if (!over) return;
        puffs(c, 0, -56, part01(t, 6, 34), 46, '70,70,78'); puffs(c, 128, -44, part01(t, 62, 88), 34, '70,70,78');
        /* each stroke runs across the whole picture, thick in the middle like a brush, then dries away */
        [[43, -0.32, -66], [50, 0.24, -58], [57, -0.06, -84]].forEach(([t0, a, y], i) => {
          if (t < t0 || t > 76) return;
          const k = part01(t, t0 - 1, t0 + 4), L = 620, x1 = -L + 2 * L * k;
          c.save(); c.translate(46, y); c.rotate(i === 1 ? a + Math.PI : a); c.globalAlpha = 1 - part01(t, 62, 76);
          c.fillStyle = '#15110f'; c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(0, -9, x1, 0); c.quadraticCurveTo(0, 5, -L, 0); c.fill();
          for (let j = 0; j < 7; j++) { const q = -240 + j * 83; if (q < x1) { c.beginPath(); c.arc(q, 10 + (j * 37 % 17), 1.5 + j % 3, 0, TAU); c.fill(); } }
          c.restore();
        });
        const f = part01(t, 91, 97);
        if (f > 0 && f < 1) at(c, 120, -84, 0, () => { for (let i = 0; i < 8; i++) at(c, 0, 0, i * 0.785, () => strokeLine(c, 5 + f * 6, 0, 11 + f * 10, 0, '#fff6d0', 2)); });
      },
      cue: [[8, () => Sound.noise(0.4, 900, 200, 0.6, 0.5)], [43, whoosh], [50, whoosh], [57, whoosh], [64, () => Sound.noise(0.3, 500, 200, 0.6, 0.25)], [91, () => { Sound.tone(2300, 2100, 0.1, 'triangle', 0.3); Sound.tone(900, 700, 0.05, 'square', 0.12); }]] },
    /* ropes them with his red sash, runs rings round them, and pulls */
    { name: 'Red Thread', len: 126, ext: 160, bk: -70, away: [4, 120],
      m: [[8, 26, 6, 0], [18, 18, -6, 0], [26, 24, 4, 0], [78, 34, -2, 0], [84, -14, 10, 0], [92, -22, 0, 0], [100, -10, 26, 0], [116, 8, 24, 0]],
      o: [[8, 36, 6, 0], [18, 24, 6, 0], [26, -12, 14, 0], [78, 38, 4, 0], [84, -6, 14, 0], [92, -14, 8, 0], [100, 12, 24, 0]],
      lean: [[10, 0.1], [22, -0.05], [28, 0.42], [72, 0.42], [78, 0.3], [84, -0.4], [94, -0.34], [104, 0]],
      ax: [[0, 0], [8, 0], [24, -34], [34, 124], [44, -34], [54, 124], [64, -34], [74, -36], [84, -46], [126, -46]],
      turn: [[34, -1], [44, 1], [54, -1], [64, 1]], under: [[34, 44], [54, 64]], walk: [[8, 74]],
      v: [STAND, [12, 46, 4, 0, 4], [78, 46, 4, 0, 4], [84, 40, 4, -0.12, 4], [92, 44, 4, 0.05, 4]],
      vf: [[80, -1], [82, 1], [84, -1], [86, 1], [87, -1], [88, 1], [89, -1], [90, 1], [91, -1], [92, 1]],
      tag: [[8, 'yank'], [34, 'wrap', 10]], quake: [30, 78],
      hits: [[84, 0, 'tap', 0, 70]], end: [92, 3, -5, 'soft', 60],
      draw(c, s, over) {
        const t = s.t, hand = s.a('mh'), wr = s.v('mh'), hip = s.v('hip'), sh = s.v('sh');
        const n = t < 84 ? 6 * part01(t, 28, 66) : 6 * (1 - part01(t, 84, 92));
        const line = (x0, y0, x1, y1, sag) => { for (const [col, w] of [[INK, 5.4], ['#d0281e', 3.4]]) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag, x1, y1); c.stroke(); } };
        if (over) for (let i = 0; i < Math.ceil(n); i++) {
          /* the winding: one band for each half turn he has run */
          const k = 0.05 + i * 0.17, x = mix(hip.x, sh.x, k), y = mix(hip.y, sh.y, k), w = 13 * Math.min(1, n - i);
          line(x - w, y + 2, x + w, y - 3, 7);
        }
        const behind = t < 64 && (inSpan([34, 44], t) || inSpan([54, 64], t));
        if (over === behind || t < 6) return;
        if (t < 92) { const a = t < 30 ? wr : { x: 46, y: (hip.y + sh.y) / 2 }; line(hand.x, hand.y, mix(hand.x, a.x, part01(t, 6, 14)), mix(hand.y, a.y, part01(t, 6, 14)), t < 78 ? 12 : 0); }
        else if (t < 104) { const k = part01(t, 92, 102); line(hand.x, hand.y, hand.x + 92 * (1 - k), hand.y - 30 * Math.sin(k * 3) + 10, 24 * Math.sin(t)); }
      },
      cue: [[10, () => Sound.noise(0.16, 1500, 3200, 1, 0.25)], [28, () => Sound.dash()], [38, () => Sound.dash()], [48, () => Sound.dash()], [58, () => Sound.dash()], [84, () => { Sound.noise(0.5, 500, 3600, 1.2, 0.4); Sound.tone(300, 1300, 0.35, 'sine', 0.2); }], [93, () => Sound.noise(0.06, 5000, 2500, 1, 0.5)]] },
  ],

  zhaoyun: [
    /* their heart is weighed against a feather: it touches the sand, the blade falls once */
    { name: 'The Feather', len: 126, ext: 150,
      m: [[10, 4, 26, 0.6], [62, 4, 28, 0.6], [76, -10, -34, -2.1], [85, -13, -35, -2.4], [88, 38, 4, 0.5], [92, 24, 34, 1.3], [108, 12, 34, 1.2]],
      o: [[6, 38, 2, 0], [14, 34, 26, 0], [24, 26, 4, 0], [32, 41, -14, 0], [42, 41, -14, 0], [54, 26, 8, 0], [76, 22, 10, 0], [88, -12, 16, 0], [104, 8, 22, 0]],
      lean: [[6, 0.16], [14, 0.34], [26, 0], [62, 0.02], [84, -0.14], [88, 0.42], [94, 0.34], [110, 0]], ht: [[0, 0], [30, -0.25], [44, -0.2], [84, 0.42], [90, 0.1], [126, 0]],
      ff: [[0, 14, 0], [84, 14, 0], [88, 34, 0], [110, 30, 0], [126, 14, 0]], fb: [[0, -14, 0], [126, -14, 0]],
      v: [STAND, [8, 44, 4, 0, 4], [18, 62, 4, 0, 4], [86, 64, 4, 0, 4]], tag: [[8, 'knees', 9]], quake: [40, 86],
      hits: [[10, 0, 'tap', 0, 92]], end: [88, 3, -3, 'cut', 62],
      draw(c, s, over) {
        const t = s.t;
        if (!over || t < 22) return;
        const h = s.a('oh'), k = part01(t, 40, 84), x = mix(40, 34, k) + Math.sin(k * 15) * 15 * Math.min(1, k * 5), y = t < 40 ? h.y - 7 : mix(-116, -4, k), r = t < 40 ? -0.5 : Math.cos(k * 15) * 0.6 * (k < 1 ? 1 : 0) + 0.1;
        at(c, t < 40 ? h.x + 3 : x, y, r, () => {
          c.scale(1.5, 1.5);
          c.beginPath(); c.moveTo(-13, 1); c.quadraticCurveTo(-4, -8, 12, -2); c.quadraticCurveTo(0, 5, -13, 1); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke();
          strokeLine(c, -17, 2, 8, -2, '#9a8f80', 0.9);
        });
      },
      cue: [[40, () => Sound.tone(880, 660, 1.5, 'sine', 0.06)], [84, () => Sound.tone(98, 96, 0.7, 'sine', 0.35)]] },
    /* hooks them by the belt and swings them until the desert joins in */
    { name: 'Swallowed by the Sand', len: 126, ext: 180, bk: -70, away: [96, 120],
      m: [[8, 14, 2, 0.4], [16, 36, 30, 0.5], [24, 34, 26, 0.4], [30, 40, 4, 0], [76, 40, 0, 0], [82, 36, -18, -0.6], [92, 8, 26, 0.6], [99, 18, 16, 0], [103, 24, 8, 0], [107, 18, 16, 0], [111, 24, 8, 0], [116, 10, 22, 0]],
      o: [[8, 34, 4, 0], [24, 30, 20, 0], [30, 36, 10, 0], [76, 36, 8, 0], [82, 34, -12, 0], [92, -6, 22, 0], [99, 22, 8, 0], [103, 18, 16, 0], [107, 22, 8, 0], [111, 18, 16, 0], [116, 6, 24, 0]],
      lean: [[8, 0.1], [16, 0.3], [24, 0.1], [32, -0.28], [76, -0.3], [82, 0.35], [94, 0]],
      turn: [[35, -1], [48, 1], [61, -1], [72, 1]], under: [[24, 35], [48, 61]],
      v: [STAND, [22, 42, 60, 0, 52], [28, 62, 66, 0.5, 52], [35, 0, 74, 0, 52], [41, -62, 80, -0.9, 52], [48, 0, 84, 0, 52], [54, 62, 88, 1.0, 52], [61, 0, 92, 0, 52], [66, -62, 96, -1.1, 52], [72, 0, 98, 0, 52], [78, 62, 96, 1.1, 52], [84, 84, 96, 1.5, 52], [90, 92, 12, 1.571, 52]],
      tag: [[8, 'gut', 4], [26, 'fling', 6], [86, 'flat', 4]],
      hits: [[16, 0, 'tap', 0, 56]], end: [90, 1, -1, 'dust', 14],
      draw(c, s, over) {
        const t = s.t, up = part01(t, 26, 74), fall = part01(t, 84, 94), x0 = 92 * ease01(part01(t, 76, 84)), H = 185 * up * (1 - fall);
        /* the spinning column: bands of sand, the near half in front of the fighters, the far half behind */
        if (H > 4) for (let i = 0; i < 13; i++) {
          const k = i / 12, y = -k * H, w = (26 + 44 * k) * (0.5 + 0.5 * up) + Math.sin(t * 0.5 + i) * 4, a = t * 0.55 + i * 1.1;
          c.strokeStyle = `rgba(${i % 2 ? '226,188,126' : '176,130,76'},${over ? 0.5 : 0.75})`; c.lineWidth = over ? 5 : 9; c.lineCap = 'round';
          c.beginPath(); c.ellipse(x0 + Math.sin(i * 0.8 + t * 0.2) * 4, y, w, 8 + k * 4, 0, over ? 0.1 + (a % 1.2) : Math.PI, over ? Math.PI - 0.1 - ((a * 1.7) % 1) : TAU); c.stroke();
        }
        if (over && fall > 0) {
          /* what is left: a heap with someone in it */
          const h = 25 * ease01(part01(t, 85, 96)), mx = 92;
          c.beginPath(); c.moveTo(mx - 78, 5); c.quadraticCurveTo(mx - 44, -h * 0.5, mx - 20, -h); c.quadraticCurveTo(mx + 4, -h * 1.35, mx + 26, -h * 0.75); c.quadraticCurveTo(mx + 52, -h * 0.3, mx + 80, 5); c.closePath();
          c.fillStyle = '#d3a566'; c.fill(); c.strokeStyle = 'rgba(96,62,28,0.75)'; c.lineWidth = 1.6; c.stroke();
          c.strokeStyle = 'rgba(96,62,28,0.35)'; c.beginPath(); c.moveTo(mx - 34, -h * 0.35); c.quadraticCurveTo(mx - 8, -h * 0.75, mx + 18, -h * 0.4); c.stroke();
        }
      },
      cue: [[26, s => { Sound.noise(1.6, 300, 1500, 0.6, 0.5); sand(s, 40); }], [38, s => { whoosh(); sand(s, -50); }], [52, s => { whoosh(); sand(s, 60); }], [64, s => { whoosh(); sand(s, -50); }], [86, s => { Sound.noise(0.7, 700, 120, 0.5, 0.8); sand(s, 60, 14); sand(s, 120, 14); }], [99, () => Sound.noise(0.05, 3000, 1500, 1, 0.2)], [107, () => Sound.noise(0.05, 3000, 1500, 1, 0.2)]] },
  ],

  caocao: [
    /* turns his back, holds out a thumb and waits. He never looks round */
    { name: 'Ask the People', len: 126, ext: 110, bk: -60, turn: [[20, -1]], walk: [[20, 34]],
      m: [[8, 10, 24, 1.1], [26, -6, 34, 1.5], [116, -6, 34, 1.5]],
      o: [[6, 40, 0, 0], [14, 34, 24, 0], [22, 6, 26, 0], [34, 43, -3, 0], [100, 43, -3, 0], [112, 6, 26, 0]],
      lean: [[6, 0.14], [14, 0.34], [22, 0.05], [34, -0.04], [116, -0.04]], ht: [[0, 0], [34, -0.14], [108, -0.14], [126, 0]], cr: [[0, 0], [30, -3], [112, -3], [126, 0]],
      ax: [[0, 0], [20, 0], [34, -24], [126, -24]],
      v: [STAND, [8, 44, 4, 0, 4], [18, 58, 4, 0, 4], [88, 58, 4, 0, 4]], tag: [[8, 'knees', 9]], quake: [44, 88],
      hits: [[10, 0, 'tap', 0, 92]], end: [88, 2, -3, 'shot', 60],
      draw(c, s, over) {
        const t = s.t;
        if (over && t >= 32 && t < 108) {
          /* the thumb: sideways while the people think, then down */
          const h = s.a('oh');
          drawThumb(c, h.x - 4, h.y, mix(0, Math.PI / 2, ease01(part01(t, 73, 78))), -1);
        }
        /* the volley: seven arrows out of the stands behind the loser */
        [[8, -2, 0], [30, 6, 2], [50, -1, 3], [58, 4, 4], [70, 7, 1], [86, 0, 5], [104, 5, 3]].forEach(([x, y, d], i) => {
          const n = 81 + d - t, ang = 1.95 + i * 0.04;
          if (over !== y > 1 || n > 9) return;
          flyArrow(c, x - Math.cos(ang) * Math.max(0, n) * 52, y - Math.sin(ang) * Math.max(0, n) * 52, ang);
        });
      },
      cue: [[38, () => Sound.tone(72, 60, 0.18, 'sine', 0.5)], [50, () => Sound.tone(72, 60, 0.18, 'sine', 0.5)], [62, () => Sound.tone(72, 60, 0.18, 'sine', 0.5)], [75, () => { Sound.tone(196, 98, 0.5, 'sawtooth', 0.16); Sound.noise(0.4, 3000, 900, 0.8, 0.3); }], [82, s => { knock(300); sand(s, 20, 5); }], [85, s => { knock(260); sand(s, 80, 5); }]] },
    /* straightens them up, finds the right spot, steps well clear. Then the delivery comes, and is signed for */
    { name: 'Special Delivery', len: 130, ext: 140, bk: -100, away: [3, 122], staff: [4, 92], walk: [[56, 72]],
      m: [[8, 10, 28, 0], [38, 12, 24, 0], [44, 13, -10, 0], [56, 13, -10, 0], [62, 6, 28, 0], [96, 22, 8, 0], [101, 25, 10, 0], [104, 20, 13, 0], [108, 29, 3, 0], [114, 24, 6, 0]],
      o: [[8, 26, 8, 0.9], [13, 22, 10, 0.2], [16, 28, 12, 0.35], [21, 10, 4, -0.5], [25, 12, 2, -0.35], [30, 20, 20, 1.2], [44, 4, 24, 1.8], [47, 12, 12, 0.05], [50, 22, 12, 0.05], [56, 10, 22, 1.5], [90, 6, 24, 1.9], [96, 26, 12, 0], [118, 26, 12, 0]],
      lean: [[8, 0.1], [16, 0.12], [30, 0], [44, -0.08], [47, 0.1], [51, 0.22], [58, 0], [88, 0], [96, 0.06]], ht: [[0, 0], [36, 0], [42, 0.18], [46, -0.14], [60, 0], [92, 0], [98, 0.38], [116, 0.38], [130, 0]],
      ax: [[0, 0], [56, 0], [72, -62], [130, -62]],
      v: [STAND, [8, 54, 4, 0, 4], [15, 54, 4, -0.12, 4], [20, 54, 4, 0, 4], [47, 54, 4, 0, 4], [52, 68, 4, 0, 4], [90, 68, 60, 0, 60]], vw: [47, 52],
      tag: [[4, 'gut', 4], [15, 'stand', 4], [24, 'stiff', 4]], quake: [72, 90],
      hits: [[15, 0, 'tap', 0, 66], [24, 0, 'tap', 0, 98]], end: [90, 19, -7, 'bonk', 70],
      draw(c, s, over) {
        const t = s.t;
        if (!over) {
          const k = part01(t, 70, 90);
          if (k > 0 && k < 1) { c.fillStyle = `rgba(30,18,10,${(0.34 * k).toFixed(3)})`; c.beginPath(); c.ellipse(68, 3, 14 + 22 * k, 3 + 4 * k, 0, 0, TAU); c.fill(); }
          return;
        }
        if (t >= 72 && t < 124) {
          /* a catapult stone over his head: in on a long curve, out with the customer */
          const k = part01(t, 72, 90), n = t - 90, x = n < 0 ? mix(-400, 52, k) : 52 + n * 17, y = n < 0 ? -72 - 290 * Math.pow(1 - k, 0.7) : Math.min(-20, -72 - n * 4 + n * n * 0.36);
          for (let i = 1; i < 4; i++) strokeLine(c, x - i * 13 - 18, y - 12 + i * 5, x - i * 13 - 50, y - 20 + i * 5, 'rgba(255,253,240,0.6)', 2.4);
          drawStone(c, x, y, t * 0.3);
        }
        if (t >= 92 && t < 122) {
          /* wax tablet and stylus */
          const o = s.a('oh'), m = s.a('mh');
          at(c, o.x + 5, o.y - 7, -0.35, () => { c.fillStyle = '#8a5a2b'; c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.roundRect(-10, -14, 20, 27, 2); c.fill(); c.stroke(); c.fillStyle = '#f0dfae'; c.fillRect(-7, -11, 14, 21);
            if (t > 102) { const k = part01(t, 102, 108); strokeLine(c, -5, 0, -1, 5, '#b3261e', 2.6); if (k > 0.3) strokeLine(c, -1, 5, -1 + 6 * k, 5 - 12 * k, '#b3261e', 2.6); } });
          strokeLine(c, m.x - 3, m.y - 7, m.x + 3, m.y + 5, '#c9a227', 2.2);
        }
      },
      cue: [[50, s => sand(s, 60, 4)], [73, () => Sound.tone(1500, 320, 0.42, 'sine', 0.16)], [104, () => Sound.tone(1300, 1500, 0.05, 'triangle', 0.16)], [109, () => Sound.tone(1568, 1568, 0.3, 'sine', 0.14)]] },
  ],

  huangzhong: [
    /* one arrow in the hat, a second splits the first, a third splits the second */
    { name: 'Splitting Hairs', len: 124, ext: 240, bow: [13, 92, -0.1], nock: [[18, 26], [42, 58], [72, 86]],
      m: [[8, 14, 0, -0.5], [14, 36, -14, 0], [90, 36, -14, 0], [98, 18, 18, 0.3], [116, 18, 18, 0.3]],
      o: [[6, 30, -4, 0], [13, 6, 4, 0], [17, 30, -12, 0], [24, 3, -12, 0], [26, 3, -12, 0], [29, -6, -14, 0], [36, 11, -12, 0], [40, 11, -12, 0], [43, 30, -12, 0], [54, 2, -13, 0], [58, 2, -13, 0], [61, -8, -15, 0], [68, 6, 8, 0], [72, 30, -12, 0], [82, 0, -13, 0], [86, 0, -13, 0], [89, -10, -16, 0], [98, 8, 8, 0], [114, 8, 8, 0]],
      lean: [[6, 0.1], [9, -0.25], [14, 0], [24, -0.08], [32, 0.02], [36, 0.2], [42, 0.16], [52, -0.08], [66, 0.02], [82, -0.12], [90, -0.12], [96, 0], [102, 0.85], [112, 0.85], [122, 0]], ht: [[0, 0], [30, 0], [36, 0.2], [44, 0], [62, 0], [66, 0.2], [72, 0], [124, 0]],
      ff: [[0, 14, 0], [5, 10, -20], [9, 50, -52], [14, 18, 0], [124, 14, 0]], fb: [[0, -16, 0], [124, -14, 0]],
      v: [STAND, [8, 42, 4, 0, 4], [20, 150, 4, 0, 4], [28, 150, 4, 0, 4], [30, 152, 4, 0.12, 4], [38, 152, 4, 0, 4], [60, 152, 4, 0, 4], [62, 154, 4, 0.15, 4], [70, 154, 4, 0, 4], [88, 154, 4, 0, 4]],
      tag: [[8, 'gut', 2], [18, 'stand', 6], [28, 'look', 3]], quake: [32, 88],
      hits: [[9, 0, 'bonk', 0, 60], [28, 0, 'tap', 0, 122], [60, 0, 'tap', 0, 122]], end: [88, 5, -6, 'tap', 122],
      draw(c, s, over) {
        const t = s.t;
        if (!over) return;
        const h = s.v('hd'), va = s.va, n = t < 28 ? 0 : t < 60 ? 1 : t < 88 ? 2 : 3;
        if (n) at(c, h.x, h.y, va, () => {
          /* stuck through the top of the hat; the split halves of the older arrows curl away from the newest shaft */
          const y = -13;
          for (const [col, w] of [[INK, 4.8], ['#d9a866', 2.6]]) strokeLine(c, -26 - n * 11, y, 13, y, col, w);
          shape(c, [[21, y], [12, y - 4], [12, y + 4]], '#c3c9d0', 1);
          for (let i = 1; i < n; i++) for (const q of [-1, 1]) { for (const [col, w] of [[INK, 4.6], ['#e6bd84', 2.4]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-5 - i * 9, y); c.quadraticCurveTo(-20 - i * 9, y, -26 - i * 10, y + q * (9 + i * 5)); c.stroke(); } strokeLine(c, -26 - i * 10, y + q * (9 + i * 5), -31 - i * 10, y + q * (13 + i * 5), '#c0392b', 3.4); }
          for (const q of [-1, 1]) strokeLine(c, -26 - n * 11, y, -34 - n * 11, y + q * 6, '#c0392b', 3.4);
        });
        for (const r of [26, 58, 86]) if (t >= r && t < r + 2) { const k = (t - r + 0.5) / 2; flyArrow(c, mix(60, h.x - 14, k), mix(-104, h.y - 13, k), -0.12); strokeLine(c, mix(40, h.x - 60, k), -103, mix(60, h.x - 30, k), -106, 'rgba(255,253,240,0.8)', 2); }
        if (inSpan([30, 42], t)) sceneText(c, s, 'HM.', 4, -150, 17, INK, (42 - t) / 5);
        if (inSpan([62, 73], t)) sceneText(c, s, 'CLOSER.', 4, -150, 17, INK, (73 - t) / 5);
      },
      cue: [26, 58, 86].map(t => [t, () => { Sound.tone(520, 180, 0.12, 'triangle', 0.2); Sound.noise(0.12, 3000, 1200, 1, 0.25); }]).concat([28, 60, 88].map(t => [t, () => knock(900)])) },
    /* shoots at the sky, has a rest on their shoulder, then takes one step to the side */
    { name: 'Weather Check', len: 128, ext: 110, bk: -60, bow: [5, 22, -1.45], nock: [[6, 17]], back: [25, 120], walk: [[84, 91]],
      m: [[6, 14, -34, -1.4], [20, 14, -34, -1.4], [27, -6, -14, 0], [34, 4, 26, 0], [44, 6, 24, 0], [51, 13, -13, 0], [66, 13, -13, 0], [73, 4, 28, 0], [98, 4, 28, 0], [104, 22, 2, 0], [112, 22, 2, 0]],
      o: [[6, 14, -24, 0], [10, 8, -14, 0], [17, 4, -4, 0], [20, 8, -14, 0], [28, 16, 4, 0], [36, 37, 0, 0], [82, 37, 0, 0], [90, 6, 26, 0]],
      lean: [[8, -0.16], [20, -0.18], [30, 0], [38, 0.2], [46, 0.2], [54, 0.02], [64, 0.02], [72, 0.24], [80, 0.22], [86, -0.1], [98, 0]],
      ht: [[0, 0], [8, -0.4], [22, -0.4], [32, 0], [46, 0], [54, -0.35], [64, -0.35], [72, 0.1], [78, 0], [81, -0.6], [86, -0.6], [92, 0.1], [128, 0]],
      ff: [[0, 14, 0], [30, 14, 0], [38, -9, 0], [80, -9, 0], [86, 12, 0], [128, 12, 0]], fb: [[0, -14, 0], [30, -14, 0], [38, 3, 0], [80, 3, 0], [86, -12, 0], [128, -12, 0]],
      ax: [[0, 0], [28, 0], [36, 6], [83, 6], [91, -34], [128, -34]],
      v: [STAND, [10, 46, 4, 0, 4], [38, 46, 4, 0, 4], [44, 47, 4, 0.05, 4], [84, 47, 4, 0.04, 4], [88, 46, 4, 0, 4], [94, 46, 4, 0, 4]],
      tag: [[6, 'stand'], [40, 'shrug', 8], [54, 'stand', 8], [86, 'look', 4]],
      hits: [], end: [94, 2, -2, 'tap', 122],
      draw(c, s, over) {
        const t = s.t, n = t - 17;
        if (!over) return;
        if (n >= 0 && n < 14) flyArrow(c, 20 + n * 3.4, -150 - n * 30, -1.45);
        if (t >= 82 && t < 94) { const k = part01(t, 82, 94); c.fillStyle = `rgba(30,18,10,${(0.3 * k).toFixed(3)})`; c.beginPath(); c.ellipse(46, 4, 4 + 9 * k, 2 + 2 * k, 0, 0, TAU); c.fill(); }
        if (t >= 82 && t < 94) flyArrow(c, 46, -122 - (94 - t) * 27, 1.56);
        else if (t >= 94) { const h = s.v('hd'), m = Math.acos(clamp(h.y / 62, -1, 1)); at(c, h.x, h.y, clamp(s.va, -m, m), () => flyArrow(c, 0, -10, 1.56)); } /* in the top of the hat, and never down through the sand */
        if (inSpan([50, 68], t)) { const h = s.a('hd'), k = Math.sin(part01(t, 50, 68) * Math.PI); blob(c, h.x + 8, h.y + 5, 2.6, 1 + 4 * k, INK, 0); }
        if (inSpan([54, 82], t)) sceneText(c, s, 'YAWN', 14, -138 - (t - 54) * 0.8, 18, INK, Math.min((t - 53) / 5, (82 - t) / 8));
      },
      cue: [[17, () => { Sound.tone(520, 180, 0.12, 'triangle', 0.2); Sound.noise(0.5, 2600, 5200, 1, 0.14); }], [52, () => Sound.tone(330, 150, 0.8, 'triangle', 0.12)], [84, () => Sound.tone(2200, 700, 0.3, 'sine', 0.1)]] },
  ],

  zhangfei: [
    /* boots them flat, climbs aboard and rows. The ship sails on without him */
    { name: 'Longship', len: 128, ext: 330, air: 1,
      m: [[6, 12, 0, -1.2], [20, 18, 4, 0.6], [26, 34, 0, 1.0], [32, 26, 34, 1.35], [38, -6, 30, 1.9], [42, 0, 2, 1.4], [46, 34, 0, 1.0], [51, 26, 34, 1.35], [57, -6, 30, 1.9], [61, 0, 2, 1.4], [65, 34, 0, 1.0], [70, 26, 34, 1.35], [76, -6, 30, 1.9], [82, 10, -20, -0.8], [92, 14, 22, 0.4], [118, 14, 22, 0.4]],
      o: [[6, 24, 0, -1.2], [20, 12, 4, 0.6], [26, 36, 4, 1.1], [32, 22, 36, 1.45], [38, -12, 30, 2.0], [42, -4, 4, 1.4], [46, 36, 4, 1.1], [51, 22, 36, 1.45], [57, -12, 30, 2.0], [61, -4, 4, 1.4], [65, 36, 4, 1.1], [70, 22, 36, 1.45], [76, -12, 30, 2.0], [82, -18, -20, -2.2], [92, 8, -10, -1.4], [97, 22, -36, -0.9], [101, 8, -38, -2.0], [105, 22, -36, -0.9], [109, 8, -38, -2.0], [113, 22, -36, -0.9], [120, 12, 10, -1]],
      lean: [[6, -0.1], [9, -0.3], [16, 0.1], [26, 0.42], [38, -0.36], [46, 0.42], [57, -0.36], [65, 0.42], [76, -0.4], [84, 0], [94, -0.04]],
      ff: [[0, 14, 0], [5, 10, -20], [9, 46, -50], [14, 20, -4], [20, 16, -14], [24, 30, 0], [76, 30, 0], [82, 14, -14], [90, 14, 0], [128, 14, 0]], fb: [[0, -16, 0], [16, -16, 0], [20, -8, -18], [24, -13, 0], [76, -13, 0], [82, -8, -16], [90, -14, 0], [128, -14, 0]],
      cr: [[0, 0], [16, 8], [24, 30], [76, 30], [82, 0], [89, 10], [95, 0]],
      ax: [[0, 0], [12, 4], [24, 88], [30, 90], [38, 134], [44, 142], [49, 144], [57, 188], [63, 196], [68, 198], [76, 238], [90, 230], [128, 230]], ay: [[0, 0], [14, 0], [19, 44], [24, 16], [76, 16], [82, 46], [89, 0]],
      v: [STAND, [8, 42, 60, 0, 60], [9, 44, 6, 0.1, 6], [18, 46, 10, 1.571, 8], [24, 46, 10, 1.571, 8], [30, 48, 10, 1.571, 8], [38, 92, 10, 1.571, 8], [44, 100, 10, 1.571, 8], [49, 102, 10, 1.571, 8], [57, 146, 10, 1.571, 8], [63, 154, 10, 1.571, 8], [68, 156, 10, 1.571, 8], [76, 196, 10, 1.571, 8], [88, 236, 10, 1.571, 8]],
      tag: [[8, 'gut', 2], [14, 'flat', 5]],
      hits: [[9, 0, 'bonk', 0, 60], [24, 0, 'dust', 0, 8]], end: [88, 8, -2, 'dust', 10],
      draw(c, s, over) {
        const t = s.t;
        if (!over || t < 28 || t > 96) return;
        /* bow wave and wake, in sand */
        const x = s.v('hip').x - 52, k = [[30, 44], [49, 63], [68, 92]].reduce((m, r) => Math.max(m, t > r[0] && t < r[1] ? Math.sin(part01(t, r[0], r[1]) * Math.PI) : 0), 0), bx = x + 150;
        c.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          c.strokeStyle = i % 2 ? 'rgba(176,130,76,0.9)' : 'rgba(240,212,160,0.95)'; c.lineWidth = 5 - i;
          c.beginPath(); c.moveTo(bx - 14 - i * 8, 5); c.quadraticCurveTo(bx + 4 - i * 6, 4 - 6 * k, bx + 6 + i * 4, -(5 + i * 4) * k); c.quadraticCurveTo(bx - 2, -(11 + i * 4) * k, bx - 12 - i * 4, -(8 + i * 4) * k); c.stroke();
          c.beginPath(); c.moveTo(x - 10 - i * 26, 6); c.quadraticCurveTo(x - 20 - i * 26, 6 - 9 * k, x - 32 - i * 26, 6); c.stroke();
        }
        for (const r of [31, 50, 69]) if (t >= r && t < r + 12) sceneText(c, s, 'HEAVE!', s.a('hd').x, -176, 20, INK, (r + 12 - t) / 5);
      },
      cue: [[18, s => { Sound.hit(false); sand(s, 100, 10); }], ...[31, 50, 69].map(t => [t, () => { Sound.noise(0.5, 600, 1800, 0.6, 0.4); Sound.tone(130, 98, 0.3, 'sawtooth', 0.12); }]), [98, () => Sound.tone(392, 523, 0.2, 'triangle', 0.14)]] },
    /* a notch on one side, a notch on the other, and a warning for the stands */
    { name: 'Timber', len: 126, ext: 190, bk: -60, turn: [[24, -1], [34, 1]], walk: [[14, 24], [30, 42], [72, 79]], under: [[14, 41]],
      m: [[6, -4, -10, -2.2], [9, -10, -16, -2.6], [12, 30, 30, 0.5], [16, 20, 24, 0.2], [24, -10, -16, -2.6], [28, 30, 30, 0.5], [32, 18, 26, 0.3], [44, 10, 28, 0.6], [50, 17, -17, -2.6], [72, 17, -17, -2.6], [78, 6, 30, 0.8], [116, 6, 30, 0.8]],
      o: [[8, 10, 22, 0.8], [40, 8, 26, 0.8], [43, 34, -22, -1.5], [47, 34, -22, -1.5], [50, 20, -12, -1.9], [72, 20, -12, -1.9], [78, 24, -8, -2.8], [81, 43, -14, -3.1], [92, 40, -10, -3.1], [100, 4, 28, 1]],
      lean: [[9, -0.1], [12, 0.28], [18, 0.05], [24, -0.1], [28, 0.28], [34, 0], [44, -0.12], [50, -0.05], [54, -0.28], [70, -0.28], [78, 0.04], [81, 0.14], [94, 0.1], [104, -0.08]],
      ht: [[0, 0], [40, 0], [44, 0.3], [48, 0.3], [52, -0.2], [70, -0.2], [78, 0], [126, 0]],
      ax: [[0, 0], [14, 0], [24, 92], [30, 92], [42, -32], [72, -32], [79, 6], [126, 6]],
      v: [STAND, [8, 46, 4, 0, 4], [12, 46, 4, 0.04, 4], [15, 46, 4, 0, 4], [28, 46, 4, -0.04, 4], [31, 46, 4, 0, 4], [81, 46, 4, 0, 4], [85, 46, 5, 0.3, 5], [88, 46, 6, 0.95, 6], [90, 46, 8, 1.571, 8]],
      tag: [[4, 'stiff', 6]],
      hits: [[12, 0, 'tap', 0, 44], [28, 0, 'tap', 0, 44]], end: [90, 1, -2, 'dust', 10],
      draw(c, s, over) {
        const t = s.t;
        if (!over) return;
        for (const [t0, d] of [[12, -1], [28, 1]]) for (let i = 0; i < 5; i++) if (t >= t0) { const q = tossed(46 + d * 6, -44, d * (1.2 + i * 0.7), -5 + i * 0.9, t - t0); at(c, q[0] + (i * 7) % 4, q[1], q[2] * (0.3 + i * 0.13) + i, () => shape(c, [[-5, -2], [4, -3], [5, 2], [-4, 2]], '#e0b878', 1)); }
        if (t >= 52 && t < 80) {
          const k = part01(t, 52, 57), h = s.a('hd');
          for (let i = 0; i < 3; i++) { c.strokeStyle = `rgba(31,26,23,${(0.75 - ((t * 0.08 + i / 3) % 1) * 0.75).toFixed(3)})`; c.lineWidth = 3; c.beginPath(); c.arc(h.x + 10, h.y - 4, 18 + ((t * 0.08 + i / 3) % 1) * 46, -1.1, 0.2); c.stroke(); }
          sceneText(c, s, 'TIMBER!', 36, -178, 46 * (0.6 + 0.4 * k), '#b3261e', (80 - t) / 6);
        }
      },
      cue: [[12, () => knock(520)], [28, () => knock(440)], [53, () => { Sound.tone(196, 220, 0.3, 'sawtooth', 0.2); Sound.tone(262, 165, 0.8, 'sawtooth', 0.16); Sound.roar(); }], [82, () => Sound.tone(260, 90, 0.35, 'sawtooth', 0.12)], [90, s => { fx.shake = 26; for (let i = 0; i < 5; i++) sand(s, 50 + i * 24, 6); }]] },
  ],

  drunkfei: [
    /* an arm round the shoulders, the bill, a disagreement */
    { name: 'The Bill', len: 124, ext: 170,
      m: [[8, 14, 20, 0], [28, 6, 24, 0], [35, 13, -38, 0], [40, 12, -33, 0], [45, 13, -38, 0], [50, 12, -33, 0], [55, 13, -38, 0], [66, 13, -36, 0], [72, 4, 10, 0], [80, -18, 6, 0], [84, 43, -12, 0], [89, 41, -10, 0], [96, 14, 4, 0], [101, 18, -8, 0], [108, 14, 10, 0]],
      o: [[8, 38, -6, 0], [16, 41, -2, 0], [66, 41, -2, 0], [74, 24, -6, 0], [80, 26, -6, 0], [84, -10, 10, 0], [96, -4, 20, 0]],
      lean: [[10, 0.04], [20, 0.14], [34, 0.06], [50, 0.14], [66, 0.06], [80, -0.28], [84, 0.5], [90, 0.42], [98, -0.04], [112, 0.04]], ht: [[0, 0], [30, 0], [36, -0.1], [64, -0.1], [72, 0.2], [80, 0], [124, 0]],
      ax: [[0, 0], [74, 0], [80, -12], [84, 16], [124, 16]],
      v: [STAND, [10, 42, 4, 0, 4], [20, 42, 4, -0.04, 4], [34, 42, 4, 0.04, 4], [50, 42, 4, -0.04, 4], [68, 42, 4, 0, 4], [80, 46, 4, 0, 4], [84, 54, 60, 0.15, 60]], vf: [[10, -1], [70, 1]],
      tag: [[4, 'stand'], [56, 'shrug', 7], [76, 'look', 4]], shake: [56, 70],
      hits: [], end: [84, 10, -2, 'bonk', 98],
      draw(c, s, over) {
        const t = s.t;
        if (!over) return;
        if (t >= 32 && t < 70) {
          /* fingers, and what they stand for */
          const h = s.a('mh'), n = t < 42 ? 1 : t < 52 ? 2 : 3;
          for (let i = 0; i < n; i++) for (const [col, w] of [[PAPER_LIGHT, 5], [INK, 2.8]]) strokeLine(c, h.x + 2, h.y - 4, h.x - 5 + i * 7, h.y - 21, col, w);
          const bx = 70, by = -166, a = Math.min(1, (t - 31) / 4, (70 - t) / 4);
          c.save(); c.globalAlpha *= a; c.fillStyle = PAPER_LIGHT; c.strokeStyle = INK; c.lineWidth = 2;
          c.beginPath(); c.roundRect(bx - 45, by - 21, 90, 42, 8); c.fill(); c.stroke();
          shape(c, [[bx - 34, by + 20], [bx - 20, by + 20], [bx - 42, by + 34]], PAPER_LIGHT, 2); c.fillStyle = PAPER_LIGHT; c.fillRect(bx - 34, by + 16, 14, 5);
          for (let i = 0; i < n; i++) drawJar(c, { x: bx - 27 + i * 27, y: by + 2 }, 1.05);
          c.restore();
        }
        if (t >= 96) {
          /* his change */
          const from = s.mark('coin', () => s.a('mh')), to = s.v('hip'), k = part01(t, 98, 112), x = mix(from.x, to.x, k), y = k >= 1 ? Math.min(to.y - 6, -5) : mix(from.y - 4, to.y - 6, k) - Math.sin(k * Math.PI) * 74;
          blob(c, x, y, k >= 1 ? 7 : Math.max(1.4, 7 * Math.abs(Math.cos(t * 0.9))), k >= 1 ? 3.4 : 7, '#e8c15a', 1.6);
        }
      },
      cue: [...[33, 43, 53].map((t, i) => [t, () => Sound.tone(440 + i * 110, 440 + i * 110, 0.12, 'triangle', 0.16)]), [58, () => Sound.tone(220, 180, 0.16, 'square', 0.06)], [65, () => Sound.tone(200, 160, 0.16, 'square', 0.06)], [98, () => Sound.tone(1900, 2400, 0.35, 'sine', 0.16)], [112, () => Sound.tone(2500, 2300, 0.25, 'triangle', 0.18)]] },
    /* drinks the amphora dry, puts it on their head and knocks */
    { name: 'Anyone Home', len: 124, ext: 120, jug: [31, 87],
      m: [[6, 20, 10, 0], [10, 18, -18, 0], [20, 18, -22, 0], [26, 34, -34, 0], [31, 38, -26, 0], [36, 14, -8, 0], [40, 31, -17, 0], [43, 16, -10, 0], [47, 31, -17, 0], [52, 10, 8, 0], [60, 5, -16, 0], [70, 5, -16, 0], [78, -24, 4, 0], [84, -28, 0, 0], [88, 40, -18, 0], [92, 20, -32, 0], [102, 10, 14, 0]],
      o: [[6, 14, 6, 0], [10, 14, -12, 0], [20, 14, -16, 0], [26, 30, -28, 0], [31, 34, -20, 0], [38, 4, 22, 0], [72, -4, 24, 0], [84, 24, 0, 0], [88, -16, 14, 0], [104, 8, 16, 0]],
      lean: [[8, -0.2], [20, -0.38], [26, 0.08], [31, 0.16], [38, 0.04], [50, 0.05], [58, 0.46], [70, 0.46], [78, -0.1], [84, -0.28], [88, 0.46], [94, 0.36], [106, 0]], ht: [[0, 0], [8, -0.4], [20, -0.5], [26, 0], [54, 0], [60, 0.3], [70, 0.3], [76, 0], [124, 0]],
      ff: [[0, 14, 0], [84, 14, 0], [88, 30, 0], [108, 26, 0], [124, 14, 0]], fb: [[0, -14, 0], [124, -14, 0]],
      v: [STAND, [10, 50, 4, 0, 4], [40, 50, 4, 0, 4], [42, 50, 4, 0.06, 4], [45, 50, 4, 0, 4], [47, 50, 4, 0.06, 4], [51, 50, 4, 0, 4], [87, 50, 4, 0, 4], [88, 52, 60, 0.1, 60]],
      tag: [[4, 'stand'], [30, 'grope', 6], [50, 'stand', 8], [62, 'grope', 6]], quake: [34, 88],
      hits: [[40, 0, 'tap', 0, 112], [47, 0, 'tap', 0, 112]], end: [88, 7, -10, 'bonk', 112],
      draw(c, s, over) {
        const t = s.t;
        if (!over) return;
        const m = s.a('mh'), h = s.v('hd');
        if (t < 24 && t > 3) at(c, m.x + 3, m.y - 6, mix(0, -2.2, ease01(part01(t, 5, 12))), () => drawAmphora(c));
        else if (t >= 24 && t < 31) { const k = ease01(part01(t, 24, 31)); at(c, mix(m.x, h.x, k), mix(m.y - 10, h.y - 3, k), mix(-2.2, -Math.PI, k), () => { c.scale(1 + 0.15 * k, 1 + 0.15 * k); drawAmphora(c); }); }
        else if (t >= 31 && t < 88) at(c, h.x, h.y - 3, s.va + Math.PI, () => { c.scale(1.15, 1.15); drawAmphora(c); });
        else if (t >= 88) for (let i = 0; i < 11; i++) {
          const a = i * 0.57, q = tossed(52 + Math.cos(a) * 10, -112 + Math.sin(a) * 12, Math.cos(a) * 3.6 + 2.2, Math.sin(a) * 3 - 4, t - 88), z = 4 + i % 4 * 1.8;
          at(c, q[0], q[1], q[2] * 0.35 * (i % 2 ? 1 : -1) + i, () => shape(c, [[-z, -z * 0.6], [z * 0.8, -z], [z, z * 0.7], [-z * 0.4, z * 0.8]], i % 3 ? '#b5652f' : '#2a1c14', 1.3));
        }
        for (const [t0, dx] of [[40, 0], [47, 10]]) if (t >= t0 && t < t0 + 10) sceneText(c, s, 'KNOCK', 66 + dx, -150 - (t - t0), 20, INK, (t0 + 10 - t) / 4);
        if (inSpan([60, 74], t)) sceneText(c, s, '...', 52, -152, 26, INK);
      },
      cue: [...[10, 14, 18].map(t => [t, () => Sound.tone(320, 190, 0.14, 'sine', 0.2)]), [31, () => knock(240)], [40, () => knock(380)], [47, () => knock(380)], [88, () => Sound.noise(0.35, 4200, 900, 0.8, 0.7)]] },
  ],

  guanyu: [
    /* lifts them upright like a log, staggers three steps and heaves. The stands give marks */
    { name: 'Caber Toss', len: 130, ext: 290, back: [3, 124], walk: [[42, 70]],
      m: [[8, 24, 26, 0], [16, 27, 42, 0], [22, 27, 42, 0], [36, 25, 31, 0], [68, 25, 31, 0], [72, 26, 40, 0], [77, 34, -26, 0], [84, 26, -34, 0], [96, 8, 24, 0], [102, 10, -20, 0], [116, 10, -20, 0]],
      o: [[8, 22, 28, 0], [16, 24, 44, 0], [22, 24, 44, 0], [36, 22, 34, 0], [68, 22, 34, 0], [72, 22, 42, 0], [77, 30, -28, 0], [84, 20, -34, 0], [96, -10, 24, 0], [116, -12, 26, 0]],
      lean: [[8, 0.2], [16, 0.34], [22, 0.3], [36, -0.2], [46, -0.04], [54, -0.26], [62, 0.02], [70, -0.12], [73, 0.16], [77, -0.3], [86, -0.2], [98, 0]], ht: [[0, 0], [30, -0.3], [72, -0.3], [96, 0], [102, -0.35], [120, -0.35], [130, 0]],
      cr: [[0, 0], [8, 12], [16, 32], [22, 32], [36, 4], [68, 4], [73, 20], [77, -3], [88, 0]],
      ax: [[0, 0], [40, 0], [48, 26], [52, 24], [60, 54], [64, 50], [71, 76], [130, 76]],
      v: [STAND, [14, 30, 4, 0, 4], [22, 30, 5, 0, 4], [36, 28, 54, 0.02, 4], [46, 46, 54, -0.12, 4], [54, 54, 54, 0.14, 4], [62, 82, 54, -0.12, 4], [70, 104, 52, 0, 4], [73, 106, 36, 0, 4], [74, 106, 92, 0, 52], [77, 114, 136, 0.6, 52], [84, 152, 206, 3.6, 52], [90, 188, 124, 6.2, 52], [94, 214, 10, 7.854, 52]],
      tag: [[6, 'stiff', 8]],
      hits: [], end: [94, 2, -3, 'dust', 10],
      draw(c, s, over) {
        const t = s.t;
        if (over || t < 100) return;
        /* marks from the front row */
        [['IX', 150], ['X', 192], ['IX', 234]].forEach(([n, x], i) => {
          const k = ease01(part01(t, 100 + i * 5, 106 + i * 5));
          if (k <= 0) return;
          c.save(); c.globalAlpha *= Math.min(1, k * 2); c.translate(x, -128 + 26 * (1 - k)); strokeLine(c, 0, 14, 0, 40, '#7a5a34', 3.4);
          c.fillStyle = PAPER_LIGHT; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(-17, -16, 34, 32, 3); c.fill(); c.stroke(); c.restore();
          if (k > 0.5) sceneText(c, s, n, x, -127 + 26 * (1 - k), 22, '#b3261e');
        });
      },
      cue: [[24, () => Sound.tone(90, 150, 0.4, 'sawtooth', 0.14)], [48, s => { Sound.tone(90, 50, 0.14, 'sine', 0.4); sand(s, 30, 4); }], [58, s => { Sound.tone(90, 50, 0.14, 'sine', 0.4); sand(s, 54, 4); }], [70, s => { Sound.tone(90, 50, 0.14, 'sine', 0.4); sand(s, 76, 4); }], [75, () => { whoosh(); Sound.tone(140, 260, 0.3, 'sawtooth', 0.16); }], [94, s => { fx.shake = 22; sand(s, 190, 8); sand(s, 240, 8); }], ...[102, 107, 112].map((t, i) => [t, () => Sound.tone(523 + i * 130, 523 + i * 130, 0.14, 'triangle', 0.16)])] },
    /* tucks them under one arm and plays them */
    { name: 'Pipe Tune', len: 128, ext: 100, bk: -70, back: [3, 122],
      m: [[8, 32, 10, 0], [18, 26, 30, 0], [28, 21, 27, 0], [34, 21, 24, 0], [37, 18, 34, 0], [48, 21, 24, 0], [52, 18, 34, 0], [63, 21, 24, 0], [67, 18, 34, 0], [80, 20, 26, 0], [88, 18, 36, 0], [93, 22, 34, 0], [102, 6, 28, 0]],
      o: [[8, 28, 18, 0], [20, 30, 22, 0], [28, 36, 18, 0], [86, 36, 18, 0], [94, 10, 26, 0], [102, 8, 12, 0], [118, 8, 12, 0]],
      lean: [[8, 0.3], [18, 0.26], [28, -0.06], [37, 0.04], [46, -0.1], [52, 0.04], [61, -0.1], [67, 0.04], [78, -0.08], [90, 0.1], [98, 0], [106, 0.16], [118, 0.16]],
      ht: [[0, 0], [28, -0.05], [84, 0], [96, 0.1], [104, 0.55], [118, 0.55], [128, 0]], cr: [[0, 0], [10, 14], [18, 16], [28, 0], [37, 4], [46, 0], [52, 4], [61, 0], [67, 4], [78, 0]],
      v: [STAND, [8, 30, 60, -0.1, 52], [12, 20, 56, -0.5, 52], [26, -22, 66, -1.45, 52], [37, -22, 64, -1.42, 52], [46, -22, 67, -1.46, 52], [52, -22, 64, -1.42, 52], [61, -22, 67, -1.46, 52], [67, -22, 64, -1.42, 52], [80, -22, 66, -1.46, 52], [88, -22, 62, -1.5, 52], [94, -18, 8, -1.571, 52]], vf: [[9, -1]],
      tag: [[6, 'gut', 3], [16, 'pipes', 8], [35, 'pipes2', 3], [42, 'pipes', 8], [50, 'pipes2', 3], [57, 'pipes', 8], [65, 'pipes2', 3], [74, 'pipes', 8], [82, 'limp', 10]],
      hits: [], end: [94, 0.5, -1, 'soft', 10],
      draw(c, s, over) {
        const t = s.t;
        if (!over || t < 18) return;
        const h = s.a('hd'), sh = s.v('sh'), on = t >= 26 && t < 92;
        if (on) {
          /* the blowpipe, and cheeks full of air until a squeeze lets it out */
          const sq = [37, 52, 67].some(q => t >= q && t < q + 9) ? 0.35 : t > 80 ? 0.2 : 1, mx = h.x + 10, my = h.y + 5;
          for (const [col, w] of [[INK, 5], ['#d9c49a', 2.8]]) strokeLine(c, mx + 1, my, sh.x - 4, sh.y - 5, col, w);
          blob(c, h.x + 6.5, h.y + 4, 3 + 3.4 * sq, 2.6 + 3 * sq, '#e79a7c', 1.3);
        }
        if (t < 90) {
          /* his near arm goes over the top of them */
          const a = s.a('sh'), b = s.a('me'), d = s.a('mh');
          limb(c, a, b, d, INK, 5.2); blob(c, d.x, d.y, 3.4, 3.4, INK, 0);
        }
        [36, 41, 51, 56, 66, 71].forEach((t0, i) => { const k = part01(t, t0, t0 + 30); if (k > 0 && k < 1) noteMark(c, s, sh.x + 20 + (i % 3) * 18 + k * 26, -112 - (i % 2) * 14 - k * 62, (1 - k) * 2.5); });
        if (t >= 80 && t < 94) puffs(c, sh.x + 24, sh.y + 8, part01(t, 80, 94), 13, '255,255,255');
      },
      cue: [[28, () => { Sound.tone(117, 117, 1.45, 'sawtooth', 0.1); Sound.tone(233, 233, 1.45, 'sawtooth', 0.05); }], ...[[36, 466], [51, 587], [66, 523]].map(([t, f]) => [t, () => { Sound.tone(f, f, 0.32, 'sawtooth', 0.12); Sound.tone(f * 2, f * 2, 0.3, 'square', 0.03); }]), [80, () => { Sound.tone(520, 60, 0.75, 'sawtooth', 0.13); Sound.tone(117, 40, 0.75, 'sawtooth', 0.1); }]] },
  ],

  lubu: [
    /* tick, tock, tick, tock, cuckoo */
    { name: 'Cuckoo Clock', len: 122, ext: 130, two: [84, 116],
      m: [[8, -2, 22, -1.5], [22, 4, 12, -1.5], [26, 2, -14, -1.0], [30, 10, -20, -0.5], [32, 8, -16, -0.06], [36, 6, -26, -0.5], [40, 20, -34, -0.35], [44, 6, -22, 0.02], [48, 6, -26, -0.5], [52, 10, -22, -0.5], [56, 8, -16, -0.06], [60, 6, -26, -0.5], [64, 20, -34, -0.35], [68, 6, -22, 0.02], [73, 2, 10, -1.5], [80, 2, 26, 1.9], [83, 4, 34, 1.9], [86, 24, -6, 2.15], [94, 24, -8, 2.15], [104, 8, 8, 1.57 - TAU / 2]],
      o: [[5, 36, 0, 0], [10, 40, -4, 0], [14, 36, 2, 0], [18, 40, -4, 0], [26, -8, 26, 0], [78, -8, 26, 0]],
      lean: [[8, 0.16], [18, 0.14], [26, -0.04], [78, -0.04], [83, 0.14], [86, -0.12], [96, -0.06]], ht: [[0, 0], [72, 0], [76, -0.1], [122, 0]], cr: [[0, 0], [76, 0], [83, 18], [86, -3], [104, 0]],
      v: [STAND, [10, 54, 4, 0, 4], [32, 56, 4, 0, 4], [37, 56, 4, 0.26, 4], [43, 56, 4, 0.2, 4], [49, 56, 4, -0.22, 4], [55, 56, 4, -0.18, 4], [61, 56, 4, 0.26, 4], [67, 56, 4, 0.2, 4], [73, 56, 4, -0.2, 4], [80, 54, 4, 0, 4], [86, 50, 60, 0, 60]],
      tag: [[6, 'stiff', 6]],
      hits: [[32, 0, 'tap', 0, 108], [44, 0, 'tap', 0, 108], [56, 0, 'tap', 0, 108], [68, 0, 'tap', 0, 108]], end: [86, 4, -14, 'bonk', 100],
      draw(c, s, over) {
        const t = s.t;
        if (!over) {
          /* the case of the clock behind them: they are the pendulum */
          const a = Math.min(1, part01(t, 22, 30), 1 - part01(t, 100, 114));
          if (a <= 0) return;
          c.save(); c.globalAlpha *= a; c.translate(56, 0);
          shape(c, [[-38, 2], [-38, -138], [38, -138], [38, 2]], '#7a4a26', 2); shape(c, [[-29, -4], [-29, -130], [29, -130], [29, -4]], '#4a2c18', 1.2);
          shape(c, [[-50, -134], [0, -206], [50, -134]], '#94602f', 2);
          blob(c, 0, -152, 15, 15, PAPER_LIGHT, 1.8); for (let i = 0; i < 12; i++) at(c, 0, -152, i * Math.PI / 6, () => strokeLine(c, 0, -11, 0, -13, INK, 1.4));
          strokeLine(c, 0, -152, 0, -162, INK, 2.2); const m = t < 78 ? -0.5 + Math.floor((t - 20) / 12) * 0.1 : 0; strokeLine(c, 0, -152, Math.sin(m) * 7, -152 - Math.cos(m) * 7, INK, 2.6);
          /* the little door at the top */
          const k = ease01(part01(t, 76, 80)) * (1 - ease01(part01(t, 100, 106)));
          c.fillStyle = '#2a1810'; c.fillRect(-8, -187, 16, 15);
          if (k > 0) {
            const x = -8 - 34 * k, y = -180 + Math.sin(t * 0.9) * 2;
            c.strokeStyle = '#8a929b'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 8; i++) c.lineTo(mix(-4, x + 8, i / 8), y + (i % 2 ? 4 : -2)); c.stroke();
            blob(c, x, y, 10, 7, '#e8b04a', 1.6); blob(c, x - 8, y - 6, 5.6, 5.4, '#e8b04a', 1.6); shape(c, [[x - 13, y - 8], [x - 22, y - 8 - (t % 8 < 4 ? 4 : 1)], [x - 13, y - 4]], '#b3261e', 1.2); blob(c, x - 9, y - 7, 1.3, 1.3, INK, 0);
          } else strokeLine(c, 0, -187, 0, -172, '#94602f', 14);
          c.restore();
          return;
        }
        for (const [t0, w, x] of [[32, 'TICK', 112], [44, 'TOCK', 2], [56, 'TICK', 112], [68, 'TOCK', 2]]) if (t >= t0 && t < t0 + 11) sceneText(c, s, w, x, -158, 22, INK, (t0 + 11 - t) / 4);
        if (t >= 77 && t < 98) sceneText(c, s, 'CUCKOO!', -22, -206, 26, '#b3261e', (98 - t) / 5);
      },
      cue: [[12, () => Sound.noise(0.06, 2000, 1000, 1, 0.2)], ...[32, 44, 56, 68].map((t, i) => [t, () => knock(i % 2 ? 620 : 880)]), [77, () => Sound.tone(784, 784, 0.13, 'sine', 0.3)], [83, () => Sound.tone(622, 622, 0.26, 'sine', 0.3)]] },
    /* an apple on the head, five paces, one throw. Not a scratch on them. They faint anyway */
    { name: 'The Apple', len: 134, ext: 230, bk: -150, walk: [[18, 38]], lost: 55,
      m: [[8, 2, 18, -1.5], [38, 2, 18, -1.5], [46, -22, -20, -0.05], [52, -26, -20, -0.04], [55, 40, -16, 0], [60, 34, 2, 0], [72, 4, 28, 0], [120, 4, 28, 0]],
      o: [[5, 20, 10, 0], [10, 30, -30, 0], [14, 34, -30, 0], [18, 10, 16, 0], [40, 8, 20, 0], [46, 36, -14, 0], [52, 36, -14, 0], [56, -10, 12, 0], [70, 8, 10, 0], [78, 30, -4, 0], [84, 24, 2, 0], [103, 12, 6, 0], [108, 15, -12, 0], [112, 18, -6, 0], [116, 15, -12, 0], [120, 18, -6, 0], [124, 15, -12, 0], [130, 12, 10, 0]],
      lean: [[10, 0.12], [18, 0], [40, 0], [46, -0.2], [52, -0.28], [55, 0.4], [62, 0.25], [72, 0]], ht: [[0, 0], [38, 0], [46, 0.12], [54, 0.12], [64, 0], [104, 0], [108, 0.12], [134, 0]],
      ff: [[0, 14, 0], [52, 14, 0], [55, 30, 0], [66, 24, 0], [74, 14, 0], [134, 14, 0]], fb: [[0, -14, 0], [134, -14, 0]],
      ax: [[0, 0], [18, 0], [38, -112], [134, -112]],
      v: [STAND, [8, 50, 4, 0, 4], [92, 50, 4, 0, 4], [95, 50, 5, 0.35, 5], [98, 50, 8, 1.571, 8]],
      tag: [[6, 'stiff', 6], [66, 'pat1', 4], [72, 'pat2', 4], [78, 'shrug', 5], [88, 'faint', 4]], quake: [20, 64],
      hits: [], end: [98, 1, -1, 'soft', 10],
      draw(c, s, over) {
        const t = s.t, h = s.v('hd'), o = s.a('oh');
        /* the halberd ends up in the sand behind them */
        if (!over) { if (t >= 62) at(c, 190, -34, 0.95 + (t < 72 ? Math.sin(t * 2) * (72 - t) * 0.006 : 0), () => { c.beginPath(); drawWeapon(c, 'halberd', -54, 0, 0, 1, 0, INK); }); return; }
        if (t >= 55 && t < 62) { const k = part01(t, 54, 62), x = mix(-60, 150, k); at(c, x, -126 + 20 * k * k * k, 0.02, () => drawWeapon(c, 'halberd', 0, 0, 0, 1, 0, INK)); for (let i = 0; i < 3; i++) strokeLine(c, x - 60, -130 + i * 5, x - 100 - i * 14, -130 + i * 5, 'rgba(255,253,240,0.7)', 2); }
        const apple = half => {
          c.beginPath(); if (half) { c.arc(0, 0, 7.6, half > 0 ? -Math.PI / 2 : Math.PI / 2, half > 0 ? Math.PI / 2 : Math.PI * 1.5); c.closePath(); } else c.arc(0, 0, 7.6, 0, TAU);
          c.fillStyle = '#d0281e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
          if (half) strokeLine(c, half * 1.4, -5.4, half * 1.4, 5.4, '#fff3d0', 2.8);
          strokeLine(c, 0, -7, 1.5, -11, INK, 1.8); if (half >= 0) blob(c, 5, -10, 3.6, 1.8, '#5a8a3a', 0.8, -0.4);
        };
        if (t > 3 && t < 14) at(c, o.x + 2, o.y - 8, 0, () => apple(0));
        else if (t >= 14 && t < 57) at(c, h.x, h.y - 21, s.va, () => apple(0));
        else if (t >= 57) {
          const q = tossed(54, -130, 1.8, -3, t - 57, 6);
          at(c, q[0], q[1], q[2] * 0.2, () => apple(1));
          /* his half comes back to him */
          const k = part01(t, 57, 80);
          if (k < 1) at(c, mix(46, o.x + 4, k), mix(-130, o.y - 5, k) - Math.sin(k * Math.PI) * 60, t * 0.5, () => apple(-1));
          else if (t < 126) at(c, o.x + 4, o.y - 6, 0, () => { const z = t < 109 ? 1 : t < 117 ? 0.75 : 0.5; c.scale(z, z); apple(-1); });
        }
        if (inSpan([80, 90], t)) sceneText(c, s, 'PHEW!', 52, -156, 20, INK, (90 - t) / 3);
      },
      cue: [[14, () => Sound.tone(500, 420, 0.06, 'sine', 0.15)], ...[20, 24, 28, 32, 36].map(t => [t, () => Sound.tone(150, 90, 0.07, 'triangle', 0.2)]), [55, whoosh], [57, () => { knock(1100); Sound.noise(0.1, 4000, 2000, 1, 0.4); }], [63, s => { Sound.tone(140, 60, 0.2, 'sine', 0.4); sand(s, 190, 6); }], [92, () => Sound.tone(900, 260, 0.35, 'sine', 0.14)], [108, () => Sound.noise(0.09, 3200, 1400, 1.5, 0.4)], [116, () => Sound.noise(0.09, 3200, 1400, 1.5, 0.4)]] },
  ],

  enforcer: [
    /* sits them down, one lazy lap, and shoots. Red light, horn */
    { name: 'Empty Net', len: 124, ext: 280, bk: -60, two: [14, 92], turn: [[40, -1], [58, 1]], under: [[40, 58]],
      m: [[10, 12, -2, -1.2], [20, 18, 22, 0.7], [28, 22, 22, 0.65], [34, 14, 22, 0.75], [40, 22, 22, 0.65], [46, 14, 22, 0.75], [52, 22, 22, 0.65], [58, 18, 22, 0.7], [64, 18, 22, 0.7], [70, -18, -24, -2.6], [73, -22, -24, -2.8], [76, 22, 26, 0.8], [80, 34, 0, -0.2], [90, 20, -30, -1.0], [96, 14, -42, -0.3], [102, 14, -36, -0.3], [108, 14, -42, -0.3], [116, 14, -36, -0.3]],
      o: [[6, 40, -8, 0], [12, 34, 24, 0], [90, 10, -20, 0], [96, -10, -42, 0], [102, -10, -36, 0], [108, -10, -42, 0], [116, -10, -36, 0]],
      lean: [[6, 0.14], [12, 0.34], [24, 0.2], [40, 0.32], [60, 0.28], [70, -0.2], [73, -0.28], [76, 0.44], [82, 0.3], [94, -0.14], [114, -0.1]], ht: [[0, 0], [90, 0], [96, -0.3], [114, -0.3], [124, 0]],
      ff: [[0, 14, 0], [24, 14, 0], [30, 18, 0], [60, 18, 0], [76, 26, 0], [94, 14, 0], [124, 14, 0]], fb: [[0, -14, 0], [26, -14, 0], [32, -36, -12], [40, -20, 0], [46, -36, -12], [56, -20, 0], [62, -14, 0], [124, -14, 0]], cr: [[0, 0], [24, 6], [60, 8], [76, 12], [92, 0]],
      ax: [[0, 0], [24, 0], [40, 134], [58, -34], [66, -30], [73, -14], [76, 4], [124, 4]],
      v: [STAND, [8, 46, 4, 0, 4], [16, 62, 4, 0, 4], [76, 62, 4, 0, 4], [84, 204, 4, 0, 4]], tag: [[8, 'sit', 8]], quake: [66, 76],
      hits: [[12, 0, 'tap', 0, 88], [76, 0, 'bonk', 0, 24]], end: [84, -0.8, 0, 'tap', 40],
      draw(c, s, over) {
        const t = s.t, k = part01(t, 10, 22), y = k < 1 ? -330 * (1 - k * k) : 0, hit = t >= 84 ? Math.exp(-(t - 84) * 0.12) * Math.sin((t - 84) * 0.9) : 0, b = 9 * Math.max(0, hit) + (t >= 84 ? 5 : 0);
        if (t < 10) return;
        c.save(); c.translate(204, y);
        if (!over) {
          /* side on: the open mouth is towards him, the back of the net bulges when they hit it */
          c.strokeStyle = 'rgba(250,250,246,0.95)'; c.lineWidth = 1.5;
          for (let i = 0; i <= 7; i++) { const q = i / 7; c.beginPath(); c.moveTo(q * 34, -88); c.quadraticCurveTo(q * (52 + b), -40, q * 66, 2); c.stroke(); }
          for (let i = 1; i <= 7; i++) { const q = i / 8; c.beginPath(); c.moveTo(0, -88 * (1 - q)); c.lineTo(mix(34, 66, q) + Math.sin(q * 3.1) * b, -88 * (1 - q)); c.stroke(); }
          strokeLine(c, 0, -88, 34, -88, INK, 6.4); strokeLine(c, 0, -88, 34, -88, '#d0281e', 4); strokeLine(c, 34, -88, 66, 2, INK, 5); strokeLine(c, 34, -88, 66, 2, '#d0281e', 3); strokeLine(c, 0, 3, 66, 3, INK, 5.4); strokeLine(c, 0, 3, 66, 3, '#f4f4f0', 3);
          /* the goal lamp */
          const on = t >= 85, q = t * 0.5;
          if (on) { c.save(); c.translate(17, -106); for (const a of [q, q + Math.PI]) { c.rotate(0); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.28) * 92, Math.sin(a - 0.28) * 40); c.lineTo(Math.cos(a + 0.28) * 92, Math.sin(a + 0.28) * 40); c.closePath(); c.fillStyle = 'rgba(255,60,40,0.42)'; c.fill(); } c.restore(); }
          strokeLine(c, 17, -90, 17, -98, INK, 7); blob(c, 17, -105, 9, 9, on ? '#ff4a32' : '#8a2a22', 1.8);
        } else {
          if (t >= 84) {
            /* caught: the near side of the mesh is in front of them */
            c.strokeStyle = 'rgba(250,250,246,0.6)'; c.lineWidth = 1.2;
            for (let i = 0; i <= 7; i++) { const q = i / 7; c.beginPath(); c.moveTo(q * 34, -88); c.quadraticCurveTo(q * (52 + b), -40, q * 66, 2); c.stroke(); }
            for (let i = 1; i <= 7; i++) { const q = i / 8; c.beginPath(); c.moveTo(0, -88 * (1 - q)); c.lineTo(mix(34, 66, q) + Math.sin(q * 3.1) * b, -88 * (1 - q)); c.stroke(); }
            strokeLine(c, 34, -88, 66, 2, INK, 5); strokeLine(c, 34, -88, 66, 2, '#d0281e', 3);
          }
          strokeLine(c, 0, 5, 0, -88, INK, 7.4); strokeLine(c, 0, 5, 0, -88, '#d0281e', 4.8);
        }
        c.restore();
        if (over && t >= 76 && t < 88) for (let i = 0; i < 4; i++) strokeLine(c, s.v('hip').x - 30 - i * 14, -6 - i * 9, s.v('hip').x - 84 - i * 14, -6 - i * 9, 'rgba(255,253,240,0.75)', 2.4);
        if (over && t >= 88) sceneText(c, s, 'GOAL!', 222, -146, 34 * (0.7 + 0.3 * part01(t, 88, 93)), '#b3261e', (124 - t) / 8);
      },
      cue: [[22, s => { Sound.hit(false); sand(s, 210, 8); sand(s, 260, 8); }], ...[30, 40, 46, 52].map(t => [t, () => knock(520)]), [76, whoosh], [86, () => { for (const f of [233, 294, 349]) Sound.tone(f, f, 1.0, 'sawtooth', 0.09); }]] },
    /* two minutes for losing. They take the walk, they sit, and the gate is shut a little too hard */
    { name: 'Penalty Box', len: 126, ext: 280, walk: [[62, 80]],
      m: [[8, 4, 26, 0.9], [60, 4, 26, 0.9], [84, 4, 26, 0.9], [116, 4, 26, 0.9]],
      o: [[4, 16, -14, 0], [13, 16, -14, 0], [18, 43, -10, 0], [48, 43, -10, 0], [56, 8, 18, 0], [76, 10, 10, 0], [80, 34, 0, 0], [83, 26, 0, 0], [88, 43, 4, 0], [94, 40, 6, 0], [102, 22, 12, 0], [105, 10, 18, 0], [109, 22, 12, 0], [113, 10, 18, 0]],
      lean: [[6, 0], [14, -0.04], [18, 0.14], [34, 0.1], [44, 0], [80, 0.1], [83, -0.15], [88, 0.42], [95, 0.3], [104, 0]], ht: [[0, 0], [6, -0.1], [40, 0], [126, 0]],
      ax: [[0, 0], [62, 0], [80, 100], [126, 100]],
      v: [STAND, [10, 52, 4, 0, 4], [34, 52, 4, 0, 4], [64, 184, 4, 0, 4], [88, 186, 4, 0, 4]], vf: [[30, -1], [66, 1]], vw: [33, 64],
      tag: [[6, 'look'], [28, 'trudge', 6], [66, 'bench', 8]],
      hits: [], end: [88, 7, -6, 'bonk', 40],
      draw(c, s, over) {
        const t = s.t, k = part01(t, 18, 30), drop = -340 * (1 - k * k), r = ease01(part01(t, 88, 97)) * 1.5;
        if (over && t >= 6 && t < 18) { const m = s.a('oh'); blob(c, m.x - 1, m.y - 2, 4.4, 3.8, '#e8c15a', 1.5); sceneText(c, s, 'TWEEET!', 112, -100, 22, '#b3261e', (18 - t) / 4); }
        if (over && t >= 32 && t < 56) sceneText(c, s, 'TWO MINUTES!', 24, -156, 26, '#b3261e', Math.min((t - 31) / 4, (56 - t) / 5));
        if (t < 18) return;
        c.save(); c.translate(204, (k < 1 ? drop : 0)); c.translate(14, 3); c.rotate(r); c.translate(-14, -3);
        if (!over) {
          /* back wall of the box and the bench */
          shape(c, [[-62, 3], [-62, -62], [14, -62], [14, 3]], '#e9e5da', 2); strokeLine(c, -61, -58, 13, -58, '#b3261e', 5); strokeLine(c, -61, -2, 13, -2, '#e8c15a', 6); strokeLine(c, -24, -54, -24, -6, 'rgba(31,26,23,0.25)', 1.5);
          shape(c, [[-40, -24], [10, -24], [10, -18], [-40, -18]], '#b98a50', 1.6); strokeLine(c, -33, -18, -33, 2, '#7a5a34', 4); strokeLine(c, 3, -18, 3, 2, '#7a5a34', 4);
          strokeLine(c, 14, 3, 14, -70, INK, 5);
        } else {
          /* the gate: open towards us until he shuts it. In a side view it slides in from the left post */
          const q = t < 80 ? 0 : ease01(part01(t, 83, 88)), x1 = mix(-96, -62, q);
          strokeLine(c, -62, 4, -62, -70, INK, 6);
          shape(c, [[-62, 5], [-62, -56], [x1, -56 + 8 * (1 - q)], [x1, 12 - 8 * q]], '#f4f1e8', 2); if (q < 0.9) strokeLine(c, -62, -51, x1, -44, '#b3261e', 4);
        }
        c.restore();
      },
      cue: [[6, () => { Sound.tone(2500, 2560, 0.32, 'square', 0.07); Sound.tone(2620, 2500, 0.32, 'sine', 0.12); }], [30, s => { Sound.hit(false); sand(s, 150, 8); sand(s, 210, 8); }], [67, () => Sound.tone(170, 120, 0.1, 'triangle', 0.2)], [88, () => Sound.noise(0.25, 1200, 200, 0.8, 0.9)], [97, s => { Sound.hit(false); fx.shake = Math.max(fx.shake, 14); sand(s, 230, 10); sand(s, 280, 10); }]] },
  ],

  matador: [
    /* throws the cape over them like a dust sheet, takes his bows, whips it away: asleep on their feet */
    { name: 'Curtain Call', len: 126, ext: 120, veil: [12, 94], cape: [18, 88], away: [0, 0],
      m: [[8, -14, 18, 2.2], [32, -14, 18, 2.2], [44, 12, 6, 2.0], [52, 12, 6, 2.0], [58, -20, 10, 2.4], [80, -16, 16, 2.3], [116, -12, 18, 2.2]],
      o: [[8, -20, -14, -2.6], [16, 40, -20, 0], [24, 24, 10, 0], [34, 30, -8, 0], [44, 14, 22, 0], [56, -24, 4, 0], [68, 10, -40, 0], [80, 38, -14, 0], [86, 38, -10, 0], [92, -26, -18, -2.8], [104, 24, 8, 0.1]],
      lean: [[8, -0.16], [16, 0.22], [30, 0], [40, 0.46], [50, 0.46], [58, -0.08], [68, -0.14], [80, 0.1], [92, -0.22], [106, 0]], ht: [[0, 0], [60, 0], [68, -0.3], [76, -0.3], [84, 0], [126, 0]],
      turn: [[52, -1], [64, 1]],
      v: [STAND, [12, 50, 4, 0, 4], [18, 56, 4, 0, 4], [40, 56, 4, 0.05, 4], [60, 56, 4, -0.05, 4], [80, 56, 4, 0.05, 4], [92, 56, 4, 0, 4]],
      tag: [[6, 'look'], [26, 'stand', 10], [60, 'trudge', 16]],
      hits: [], end: [92, 2, -1, 'soft', 60],
      draw(c, s, over) { if (over && s.t > 92 && s.t < 112) napMarks(c, 60, -100, s.t - 90, s.dir); },
      cue: [[12, whoosh], [40, () => Crowd.cheer(0.3)], [56, () => Crowd.cheer(0.4)], [70, () => Crowd.cheer(0.5)], [90, whoosh]] },
    /* holds the cape like an open door: through it, back again, and the third time he leaves one foot out */
    { name: 'Right This Way', len: 128, ext: 130, bk: -90,
      m: [[10, -12, 20, 2.2], [88, -12, 20, 2.2], [100, 10, -4, 1.9], [118, -10, 20, 2.2]],
      o: [[10, 40, -8, 0.05], [86, 40, -8, 0.05], [98, 20, 12, 0.1]],
      lean: [[10, -0.1], [84, -0.12], [98, 0.34], [112, 0.3], [122, 0]], cr: [[0, 0], [10, -3], [84, -3], [96, 0]],
      ff: [[0, 8, 0], [70, 8, 0], [78, 34, -5], [94, 34, -5], [104, 8, 0]], fb: [[0, -8, 0], [104, -6, 0]],
      turn: [[40, -1], [64, 1]],
      v: [STAND, [16, 64, 4, 0, 4], [38, -66, 4, 0, 4], [44, -66, 4, 0, 4], [64, 74, 4, 0, 4], [70, 74, 4, 0, 4], [88, 30, 4, 0, 4], [92, 18, 6, 0.5, 4]], vw: [16, 88],
      vf: [[40, -1], [66, 1]], tag: [[6, 'stand'], [16, 'grope', 8], [70, 'faint', 10], [88, 'fling', 3]],
      hits: [], end: [92, -5, -3, 'dust', 14],
      cue: [[22, whoosh], [52, whoosh], [89, () => knock(240)]] },
  ],

  calavera: [
    /* a bench, a cloth, candles, and family. They eat until they nod off */
    { name: 'Stay for Supper', len: 130, ext: 190, bk: -90, away: [8, 124], laid: [196, -3],
      m: [[10, 34, 4, 0], [22, 34, 14, 0], [34, 8, 26, 0], [98, 8, 26, 0], [106, 38, 16, 0], [114, 36, 22, 0], [122, 14, 20, 0]],
      o: [[10, 38, -2, 0], [22, 36, 8, 0], [34, -6, 30, 0], [98, -6, 30, 0], [106, 36, 20, 0], [114, 34, 26, 0], [122, 8, 24, 0]],
      lean: [[10, 0.2], [22, 0.28], [36, -0.02], [98, 0], [106, 0.5], [114, 0.56], [126, 0]], ht: [[0, 0], [40, 0], [50, 0.15], [60, 0], [70, 0.15], [80, 0], [130, 0]],
      ax: [[0, 0], [62, 0], [88, -64], [130, -64]], walk: [[62, 88]],
      v: [STAND, [14, 54, 4, 0, 4], [24, 64, 4, 0, 4], [86, 64, 4, 0, 4], [94, 64, 4, 0.4, 4]], vf: [[16, -1]],
      tag: [[6, 'look'], [18, 'dine', 8], [44, 'bite', 5], [52, 'dine', 5], [58, 'bite', 5], [66, 'dine', 5], [72, 'bite', 5], [80, 'dine', 6]],
      hits: [], end: [94, -1.5, -0.5, 'soft', 30],
      draw(c, s, over) {
        const t = s.t, k = ease01(part01(t, 12, 24)) * (1 - part01(t, 120, 130));
        c.save(); c.globalAlpha *= k;
        if (k > 0 && !over) {
          shape(c, [[44, -22], [82, -22], [82, -17], [44, -17]], '#b98a50', 1.6); strokeLine(c, 49, -16, 49, 1, '#7a5a34', 4); strokeLine(c, 77, -16, 77, 1, '#7a5a34', 4);
          /* family: one brings bread, one plays */
          [[164, 0.8, 30], [202, 0.62, 40]].forEach(([x, z, t0], i) => {
            const a = part01(t, t0, t0 + 14); if (a <= 0) return;
            const g = ghostActor(i + 1); g.f = -1; c.save(); c.translate(x, 0); c.scale(z, z); drawGhost(c, g, performance.now(), 0, Math.sin(t * 0.16 + i) * 2, a, a, i ? 'guitar' : 'bread'); c.restore();
          });
        } else if (k > 0) {
          /* the table, its cloth, the candles lit one by one */
          shape(c, [[102, -36], [154, -36], [157, -12], [148, -8], [139, -12], [129, -8], [119, -12], [109, -8], [99, -12]], '#f4efe2', 1.6);
          strokeLine(c, 102, -31, 154, -31, '#c43a7a', 2.4); strokeLine(c, 101, -26, 155, -26, '#f39a1e', 1.8); strokeLine(c, 107, -9, 107, 2, '#7a5a34', 3.4); strokeLine(c, 149, -9, 149, 2, '#7a5a34', 3.4);
          [112, 148].forEach((x, i) => drawCandle(c, x, -37, t > 34 + i * 12 ? 1 : 0, t * 20));
          blob(c, 130, -41, 10, 6, '#d99a4e', 1.4); strokeLine(c, 124, -43, 136, -40, '#f6d9a0', 2); strokeLine(c, 127, -38, 133, -44, '#f6d9a0', 2);
          drawMarigold(c, 119, -39, 4); drawMarigold(c, 141, -39, 4);
          /* a piece of bread in the hand */
          if (t > 38 && t < 80) { const h = s.v('mh'); blob(c, h.x + 2, h.y - 3, 5, 3.6, '#d99a4e', 1.2); }
        }
        c.restore();
        if (over && t > 106) {
          /* he tucks them in: a striped blanket from the shoulders to the shins, lying over whatever shape they fell in */
          const u = ease01(part01(t, 106, 116)), a = s.v('sh'), b = s.v('hip'), f = s.v('ff'), g = s.v('fb'), kf = s.v('kf'), kb = s.v('kb'), knee = kf.y < kb.y ? kf : kb, foot = Math.abs(f.x - b.x) > Math.abs(g.x - b.x) ? f : g;
          const line = [a, b, knee, foot], pt = q => { const i = Math.min(2, Math.floor(q * 3)), r = q * 3 - i; return [mix(line[i].x, line[i + 1].x, r), clamp(mix(line[i].y, line[i + 1].y, r) - 8, -26, -9)]; }, top = [];
          for (let i = 0; i <= 12; i++) top.push(pt(1 - u * (1 - 0.06) * (1 - i / 12) - (1 - u) * 0.02));
          top[0][1] *= 0.6; top[12][1] *= 0.6;
          const strip = (i, j, col) => shape(c, [...top.slice(i, j + 1), [top[j][0], 4], [top[i][0], 4]], col, 0);
          ['#c43a7a', '#f39a1e', '#2a8f8a', '#f4efe2', '#c43a7a', '#f39a1e', '#2a8f8a', '#f4efe2', '#c43a7a', '#f39a1e', '#2a8f8a', '#f4efe2'].forEach((col, i) => strip(i, i + 1, col));
          c.beginPath(); top.forEach(q => c.lineTo(q[0], q[1])); c.lineTo(top[12][0], 4); c.lineTo(top[0][0], 4); c.closePath(); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke();
        }
        if (over && t > 94 && t < 130) { const h = s.v('hd'); napMarks(c, h.x, h.y - 6, (t - 94) % 24, s.dir); }
      },
      cue: [[34, () => Sound.tone(392, 392, 0.5, 'triangle', 0.14)], [46, () => Sound.tone(494, 494, 0.5, 'triangle', 0.14)], [58, () => Sound.tone(587, 587, 0.5, 'triangle', 0.14)], [72, () => Sound.tone(494, 494, 0.7, 'triangle', 0.14)], [86, () => Sound.tone(392, 392, 0.9, 'triangle', 0.14)]] },
    /* a path of petals, and the ghost waltzes them down it while he claps the time */
    { name: 'Last Dance', len: 128, ext: 215, away: [6, 120], laid: [20, -3],
      m: [[10, 34, 10, 0], [18, 40, 20, 0], [26, 18, 8, 0], ...[32, 44, 56, 68, 80].flatMap(t => [[t, 24, 2, 0], [t + 6, 18, 8, 0]]), [96, 12, 14, 0]],
      o: [[10, 10, 20, 0], [26, 28, 8, 0], ...[32, 44, 56, 68, 80].flatMap(t => [[t, 24, 3, 0], [t + 6, 30, 8, 0]]), [96, 10, 18, 0]],
      lean: [[10, 0.2], [18, 0.34], [28, 0], [88, 0], [98, 0.36], [114, 0.36], [124, 0]],
      v: [STAND, [12, 62, 4, 0, 4], [24, 70, 4, 0, 4], [38, 92, 4, 0.06, 4], [52, 108, 4, -0.06, 4], [66, 124, 4, 0.06, 4], [80, 138, 4, 0, 4], [86, 138, 4, 0.5, 4], [92, 138, 2, 1.45, 2]], vw: [24, 82],
      vf: [[34, -1], [46, 1], [58, -1], [70, 1]], tag: [[6, 'look'], [24, 'yank', 8], [82, 'flat', 5]],
      hits: [], end: [92, 1, 0, 'soft', 14],
      draw(c, s, over) {
        const t = s.t;
        if (over) return;
        for (let i = 0; i < 26; i++) { const x = 34 + i * 6.4, k = part01(t, 8 + i * 0.6, 14 + i * 0.6); if (k > 0) { c.fillStyle = i % 3 ? '#f39a1e' : '#ffc53d'; c.beginPath(); c.ellipse(x, 1 + (i * 7 % 5) - (1 - k) * 30, 3.4, 1.8, i, 0, TAU); c.fill(); } }
        const a = part01(t, 16, 26) * (1 - part01(t, 108, 122)); if (a <= 0) return;
        /* it stands on whichever side the loser is looking */
        const v = sampleKeys(s.S.v, t), side = t >= 84 ? -1 : -stepAt(s.S.vf, t), g = ghostActor(1), far = 34 + 36 * ease01(part01(t, 87, 94)); /* lays them down, steps well back, bows */
        g.f = -side; drawGhost(c, g, performance.now(), v[0] + side * far, -Math.abs(Math.sin(t * 0.26)) * 5, a, a, t < 94 ? 'dance' : 'bow');
      },
      cue: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [26 + i * 7, () => Sound.tone([262, 392, 392, 294, 392, 392, 330, 392, 523][i], [262, 392, 392, 294, 392, 392, 330, 392, 523][i], 0.32, 'triangle', i % 3 ? 0.08 : 0.16)]) },
  ],
};

function sceneOf(att) {
  if (!att || att.st !== ST.GRAB) return null;
  if (isExec(att)) return EXEC[att.c] ? EXEC[att.c][att.gp === GP.EXEC2 ? 1 : 0] : null;
  return SCN[att.c] && (att.gp === GP.PUNISH || att.gp === GP.STRIKE) ? SCN[att.c].p : null;
}

const isExec = p => p.st === ST.GRAB && (p.gp === GP.EXEC || p.gp === GP.EXEC2);
/* which way a scene runs. The attacker may look the other way in it, so this is not always p.f */
const sceneDir = (p, S) => p.f * (S ? stepAt(S.turn, p.gt) : 1);

/* a scene needs room: its origin slides away from the arena edge during the first frames if it has to */
function startScene(p) {
  const S = sceneOf(p);
  p.sx0 = p.sx = p.x; p.sd = p.f; p.swap = 0;
  if (!S) return;
  const ext = S.ext || 60, bk = S.bk || 0;
  const room = d => (d > 0 ? clamp(p.x, 24 - bk, W - 24 - ext) : clamp(p.x, 24 + ext, W - 24 + bk));
  /* an execution too close to the edge is played the other way: the attacker swings the loser round first */
  if (isExec(p) && Math.abs(room(p.f) - p.x) > 40 && Math.abs(room(-p.f) - p.x) < Math.abs(room(p.f) - p.x)) { p.f = p.sd = -p.f; p.swap = 1; }
  p.sx = room(p.f);
}

function runScene(p, opp, gp, t) {
  const S = sceneOf(p), exec = isExec(p), endT = S.end[0], dir = p.sd || p.f;
  p.f = dir * stepAt(S.turn, t);
  const org = (p.sx0 ?? p.x) + ((p.sx ?? p.x) - (p.sx0 ?? p.x)) * ease01(t / clamp(Math.abs((p.sx ?? p.x) - (p.sx0 ?? p.x)) / 7, 10, 20));
  p.x = clamp(org + dir * (S.ax ? sampleKeys(S.ax, t)[0] : 0), 24, W - 24);
  p.vx = 0;
  if (S.ay) { const h = sampleKeys(S.ay, t)[0]; p.y = GROUND - h; p.vy = 0; p.g = h < 1; }
  const hp = heldPath(p), vx0 = p.x + dir * hp.cx;
  if (t < endT) placeHeld(p, opp);
  /* a punish on a dazed opponent hurts more than a strike out of a plain grab */
  const total = exec ? 0 : gp === GP.PUNISH ? 24 : throwDmg(p, 14);
  for (const h of S.hits) {
    if (h[0] !== t) continue;
    const vy0 = GROUND - (h[4] || hp.cy);
    if (!exec && h[1] > 0) jab(p, opp, Math.max(1, Math.round(total * h[1])), vx0, vy0);
    game.hitstop = Math.max(game.hitstop, h[3] ? 9 : 4);
    emit({ k: 'xfx', x: r1(vx0), y: r1(vy0), kind: h[2], big: h[3] ? 1 : 0, c: p.c, t: opp.idx, ax: r1(p.x), f: p.f });
  }
  if (t === endT) {
    const evx = S.end[1], evy = S.end[2], vy0 = GROUND - (S.end[4] || hp.cy);
    emit({ k: 'xfx', x: r1(vx0), y: r1(vy0), kind: S.end[3] || 'bam', big: 1, c: p.c, t: opp.idx, ax: r1(p.x), f: p.f });
    if (exec) {
      p.mp = Math.min(METER_MAX, p.mp + 50);
      emit({ k: 'execd', x: r1(vx0), y: r1(vy0), c: p.c, a: p.idx, kd: S.end[3] });
      knockOut(p, opp, dir * evx, evy);
    } else {
      const used = S.hits.reduce((n, h) => n + (h[1] || 0), 0);
      opp.st = ST.HIT;
      damage(p, opp, { dmg: Math.max(1, Math.round(total * (1 - used))), kb: 3, up: 0 }, { x: vx0, y: vy0 });
      if (opp.st !== ST.KO) knockDown(opp, p.f * evx, evy, isHeavy(p) && Math.abs(evx) >= 9);
    }
  }
  if (t >= S.len) { p.y = GROUND; p.g = true; endGrab(p); }
}

function sceneAnim(p, style, S) {
  const legs = S.walk && S.walk.some(r => inSpan(r, p.gt)) ? sceneLegs(sampleKeys(S.ax, p.gt)[0] * stepAt(S.turn, p.gt)) : null;
  const t = p.gt, L = S.len, g = style.guard.main, i = style.idle.main, io = style.idle.off || [0, 0, 0];
  const m = S.m
    ? sampleKeys([[0, g[0], g[1], nearAngle(g[2], S.m[0][3])], ...S.m, [L, i[0], i[1], nearAngle(i[2], S.m[S.m.length - 1][3])]], t)
    : g.slice(0, 3);
  const o = sampleKeys([[0, 40, -6, 0], ...(S.o || [[10, io[0], io[1], io[2] || 0]]), [L, io[0], io[1], io[2] || 0]], t);
  return {
    m, o, lean: sampleKeys([[0, 0.2], ...S.lean, [L, 0]], t)[0],
    ff: legs ? legs[0] : S.ff ? sampleKeys(S.ff, t) : null, fb: legs ? legs[1] : S.fb ? sampleKeys(S.fb, t) : null,
    cr: S.cr ? sampleKeys(S.cr, t)[0] : 0, rot: S.rot ? sampleKeys(S.rot, t)[0] : 0,
    two: inSpan(S.two, t), air: S.air, ht: S.ht ? sampleKeys(S.ht, t)[0] : 0,
    scn: isExec(p) ? { away: inSpan(S.away, t), back: inSpan(S.back, t), staff: inSpan(S.staff, t), aim: inSpan(S.bow, t) ? S.bow[2] : null, nock: !!S.nock && S.nock.some(r => inSpan(r, t)) } : null,
    drop: S.drop && t >= S.drop[0] && t < S.drop[1] ? t - S.drop[0] + 1 : 0,
  };
}


/* Where the held fighter is, relative to the grabber: cx = how far in front, cy = height of the body's middle,
 * rot = body rotation, piv = height of the rotation point. Used by the simulation and by drawing, so they agree. */
function heldPath(att) {
  if (!att || att.st !== ST.GRAB) return null;
  const t = att.gt;
  const S = sceneOf(att);
  if (S) {
    const v = sampleKeys(S.v, t), ax = S.ax ? sampleKeys(S.ax, t)[0] : 0;
    if (isExec(att)) return { cx: v[0] - ax, cy: v[1], rot: v[2], piv: v[3], tag: '', S };
    let tag = 'held', t0 = 0;
    if (S.tag) for (const [tt, name] of S.tag) if (t >= tt) { tag = name; t0 = tt; }
    return { cx: v[0] - ax, cy: v[1], rot: v[2], piv: v[3], tag, k: tag === 'kneel' ? ease01((t - t0) / 14) : 0 };
  }
  switch (att.gp) {
    case GP.HOLD: return { cx: 38, cy: 60, rot: 0, piv: 60, tag: 'held' };
    case GP.FWD: { const s = ease01(t / 13); return { cx: 38 - 10 * s, cy: 60, rot: -0.12 * s, piv: 60, tag: 'held' }; }
    case GP.BACK: {
      const s = ease01((t - 4) / 26), th = s * Math.PI;
      return { cx: Math.cos(th) * 39 - 1, cy: 60 + Math.sin(th) * 92 - s * 46, rot: -s * 1.5 * Math.PI, piv: 60 - s * 50, tag: 'held' };
    }
    case GP.PUNISH: case GP.STRIKE: {
      if (t < 8) { const s = ease01(t / 8); return { cx: 38 - 12 * s, cy: 60, rot: 0, piv: 60, tag: 'gut' }; }
      if (t < 26) { const s = ease01((t - 8) / 18); return { cx: mix(26, 2, s), cy: mix(60, 140, s), rot: mix(0, 1.571, s), piv: 60, tag: 'held' }; }
      if (t < 36) return { cx: 2 + Math.sin(t * 1.7) * 1.5, cy: 140 + Math.sin(t * 2.3) * 1.5, rot: 1.571, piv: 60, tag: 'held' };
      const s = clamp((t - 36) / 6, 0, 1), q = s * s;
      return { cx: mix(2, 54, q), cy: mix(140, 10, q), rot: 1.571, piv: mix(60, 8, q), tag: 'held' };
    }
  }
  return null;
}

function placeHeld(p, opp) {
  const h = heldPath(p);
  if (!h) return;
  const S = sceneOf(p), dir = S && p.sd ? p.sd : p.f;
  let x = p.x + dir * (S && p.swap ? mix(-38, h.cx, ease01(p.gt / 12)) : h.cx);
  if (x < 24) { p.x += 24 - x; x = 24; } else if (x > W - 24) { p.x -= x - (W - 24); x = W - 24; }
  p.x = clamp(p.x, 24, W - 24);
  opp.x = x; opp.z = p.z; opp.y = GROUND - (h.cy - h.piv); opp.vx = opp.vy = opp.vz = 0; opp.g = true;
  opp.f = -dir * (S ? stepAt(S.vf, p.gt) : 1); opp.st = ST.HELD;
  p.inv = Math.max(p.inv, 2); opp.inv = Math.max(opp.inv, 2);
}

/* a scripted blow inside a punish: hurts but never finishes the round on its own */
function jab(att, def, dmg, x, y) {
  if (att.dmgMul) dmg = Math.max(1, Math.round(dmg * att.dmgMul));
  def.hp = Math.max(1, def.hp - dmg); def.fl = 10;
  fillGiven(att, def, { grab: 1 }, dmg); fillTaken(def, dmg);
  game.hitstop = Math.max(game.hitstop, 5);
  emit({ k: 'hit', x: r1(x), y: r1(y), d: dmg, t: def.idx, hv: 0, a: 0, w: 0, g: 0, fin: 0, c: att.c, m: 0 });
}

function updateGrab(p, inp, opp, dir, down) {
  const gp = p.gp;
  p.gt++;
  p.vx *= gp === GP.REACH && p.far ? 0.86 : 0.8; p.vz = 0;
  const t = p.gt;
  if (gp === GP.REACH) {
    const gq = isGrappler(p) && !p.stl ? 3 : 0, from = p.far ? 3 : GRAB_FROM - gq, to = p.far ? 16 : GRAB_TO;
    if (!p.far && t >= from && t <= to && ghostSolid(opp)) {
      /* the hand closes on the ghost: half of it is gone, and the grab goes on as a miss */
      const G = opp.gho, dx = (G.x - p.x) * p.f;
      if (p.g && dx > -10 && dx < GRAB_RANGE * p.ws * (isGrappler(p) ? 1.2 : 1) && dx < (opp.x - p.x) * p.f) { p.gt = to; hurtGhost(opp, 10, 24, { x: G.x, y: G.y - 84 }); return; }
    }
    if (t >= from && t <= to && grabReach(p, opp)) {
      if (opp.st === ST.GRAB && opp.gp === GP.REACH && opp.gt >= 3) techBreak(p, opp, true); /* both grabbed at once */
      else if (opp.st !== ST.GRAB) connectGrab(p, opp, down || p.gdn);
      return;
    }
    if (!p.far && t === 11 - gq) p.vx = p.f * 7; /* slow wind-up first, then the lunge */
    if (t >= GRAB_TOTAL) endGrab(p);
    return;
  }
  if (opp.st !== ST.HELD && opp.st !== ST.KO && opp.st !== ST.DOWN && opp.st !== ST.HIT) { endGrab(p); return; }
  const front = { x: p.x + p.f * 30, y: p.y - 70 };
  if (gp === GP.HOLD) {
    placeHeld(p, opp);
    if (t <= techWin(p) && opp.bg > 0) { techBreak(p, opp, false); return; }
    /* the grabber picks: the grab key again = their own strike, an arrow key = a throw to that side */
    if (p.bg > 0) { p.bg = 0; p.gch = 3; }
    else if (p.gch !== 3 && dir) p.gch = dir === p.f ? 1 : 2;
    if (t > Math.max(10, techWin(p)) && (p.gch || t >= HOLD_FRAMES)) {
      const c = p.gch || 1; p.gch = 0;
      p.gp = c === 3 ? GP.STRIKE : c === 2 ? GP.BACK : GP.FWD; p.gt = 0;
      if (c === 3) { startScene(p); const S = sceneOf(p); if (S) emit({ k: 'strike', x: r1(p.x + p.f * 20), y: r1(p.y - 150), c: p.c }); }
      emit({ k: 'sw', p: p.idx, c: p.c, kick: 1 });
    }
  } else if (gp === GP.FWD) {
    if (t < FWD_REL) placeHeld(p, opp);
    else if (t === FWD_REL) {
      opp.y = GROUND; opp.st = ST.HIT;
      damage(p, opp, { dmg: throwDmg(p, 10), kb: 13, up: 8 }, front);
      if (opp.st !== ST.KO) knockDown(opp, p.f * 13, -8, isHeavy(p)); /* only Heavy Hitters wall-splat */
    }
    if (t >= FWD_TOTAL) endGrab(p);
  } else if (gp === GP.BACK) {
    if (t < BACK_REL) placeHeld(p, opp);
    else if (t === BACK_REL) {
      opp.y = GROUND - 4; opp.st = ST.HIT;
      damage(p, opp, { dmg: throwDmg(p, 10), kb: 5, up: 0 }, { x: opp.x, y: GROUND - 14 });
      if (opp.st !== ST.KO) knockDown(opp, -p.f * 12, -7, isHeavy(p));
    }
    if (t >= BACK_TOTAL) endGrab(p);
  } else if (sceneOf(p)) {
    runScene(p, opp, gp, t);
  } else if (gp === GP.PUNISH || gp === GP.STRIKE) {
    if (t < 42) placeHeld(p, opp);
    if (t === 7) jab(p, opp, 5, front.x, front.y);
    if (t === 42) {
      opp.y = GROUND - 2; opp.st = ST.HIT;
      damage(p, opp, { dmg: 14, kb: 3, up: 0 }, { x: opp.x, y: GROUND - 12 });
      emit({ k: 'thud', x: r1(opp.x), y: GROUND, z: 0 });
      if (opp.st !== ST.KO) knockDown(opp, p.f * 3, -5, false);
    }
    if (t >= LIFT_TOTAL) endGrab(p);
  } else endGrab(p);
}

/* arm, lean and leg keyframes of the grabber for each grab phase */
const GRAB_ANIM = {
  /* the reach starts with a big, readable wind-up (arm pulled back, leaning away) before the hand shoots out */
  [GP.REACH]: { off: [[0, 10, 14, 0], [10, -14, 2, 0], [16, 42, -6, 0], [22, 40, -6, 0], [46, 10, 14, 0]], lean: [[0, 0], [10, -0.2], [16, 0.32], [22, 0.28], [46, 0]] },
  [GP.HOLD]: { off: [[0, 40, -6, 0], [40, 38, -8, 0]], lean: [[0, 0.22], [40, 0.18]] },
  [GP.FWD]: {
    off: [[0, 38, -8, 0], [12, 22, -2, 0], [18, 6, 16, 0], [42, 10, 14, 0]],
    lean: [[0, 0.18], [12, -0.12], [16, -0.34], [26, -0.2], [42, 0]],
    legs: [[0, 14, 0], [10, 8, -24], [16, 52, -56], [23, 48, -50], [34, 14, 0], [42, 14, 0]],
  },
  [GP.BACK]: {
    off: [[0, 38, -8, 0], [9, 30, -30, 0], [18, 0, -44, 0], [30, -34, -14, 0], [38, -20, 10, 0], [54, 10, 14, 0]],
    lean: [[0, 0.18], [9, 0.05], [18, -0.3], [30, -0.6], [40, -0.25], [54, 0]],
  },
  lift: {
    off: [[0, 38, -8, 0], [8, 30, 0, 0], [26, 8, -44, 0], [36, 8, -44, 0], [42, 40, 6, 0], [50, 30, 10, 0], [72, 10, 14, 0]],
    lean: [[0, 0.18], [8, 0.3], [26, -0.12], [36, -0.15], [42, 0.55], [50, 0.3], [72, 0]],
    legs: [[0, 14, 0], [4, 10, -18], [7, 30, -44], [11, 16, 0], [72, 14, 0]],
  },
};
GRAB_ANIM[GP.PUNISH] = GRAB_ANIM.lift; GRAB_ANIM[GP.STRIKE] = GRAB_ANIM.lift;

function grabAnim(p, style) {
  const S = sceneOf(p);
  if (S) return sceneAnim(p, style, S);
  const a = GRAB_ANIM[p.gp] || GRAB_ANIM[GP.HOLD], t = p.gt;
  const g = style.guard.main;
  return { m: g.slice(0, 3), o: sampleKeys(a.off, t), lean: sampleKeys(a.lean, t)[0], ff: a.legs ? sampleKeys(a.legs, t) : null };
}

/* ----------------------------- the Calavera's ghost -----------------------------
 * It lives in p.gho, never in game.players. It stands between the two fighters and copies his presses while he throws darts over its shoulder.
 * gs: 0 rising, 1 at its post, 2 striking, 3 staggered, 4 petals (they got past it), 5 leaving. gt: steps in that state. left: steps until it fades.
 *   post     how far from the opponent it waits. A blow steps in to `hit` away from them, `step` at most (`slide` with toward held)
 *   walk     its speed forward, back: when it gives ground. leash: never further than this from him (900: it follows them across the whole arena while he backs up)
 *   wall     how close somebody on foot can get to it. dash: from this step after F a dash goes through it
 *   near     this close to him, and it falls into petals. gone: steps before it can rise again. own: until then the first blow is its own, not a copy */
const GHOST = { hp: 20, life: 336, post: 115, walk: 4, back: 1.6, hit: 60, step: 55, slide: 85, leash: 900, wall: 40, dash: 60, near: 100, push: 230, rise: 8, gone: 24, own: 62, fade: 20 };
/* the blow for each press: move, steps after the press, damage. The heavy ones count as S */
const GHOST_BLOWS = {
  a: { n: { mv: 'n', at: 8, dmg: 3 }, f: { mv: 'fa', at: 8, dmg: 3 }, b: { mv: 'ba', at: 8, dmg: 3 }, d: { mv: 'lp', at: 8, dmg: 3 } },
  u: { n: { mv: 'n3', at: 8, dmg: 7, hv: 1 }, f: { mv: 'fs', at: 8, dmg: 7, hv: 1 }, b: { mv: 'c3', at: 14, dmg: 6, hv: 1 }, d: { mv: 'la', at: 8, dmg: 6, hv: 1 } },
};
const ghostOn = p => !!p.gho && p.gho.gs !== 5;
/* can be hit, and is in the way. Not while somebody is being held */
const ghostSolid = p => !!p.gho && p.gho.gs >= 1 && p.gho.gs <= 3 && !p.gho.wait;
/* the next press is a dart from him and a blow from the ghost. Up close he fights for himself, and a chain he is in the middle of goes on */
const ghostCopies = (p, opp, chainOK) => ghostOn(p) && !chainOK && Math.abs(opp.x - p.x) >= GHOST.near;
function makeGhost(p) {
  return Object.assign(makePlayer(p.idx, 'calavera'), { ghost: 1, hp: GHOST.hp, maxHp: GHOST.hp, left: GHOST.life, gs: 0, gt: 0, age: 16, stg: 0, want: null, blow: null, did: 0, wait: 0, y: GROUND, ry: GROUND });
}
/* where it rises, counted from him: at its post, or that far from the other ghost in a mirror match, even one that is still rising */
const ghostSpot = (opp, x, d, gap) => clamp((opp.gho && opp.gho.gs < 4 ? Math.min(gap, (opp.gho.x - x) * d) : gap) - GHOST.post, 20, GHOST.leash);
/* F: whoever is close is pushed off, without damage, and the ghost rises between the two */
function callGhost(p, opp) {
  const d = opp.x >= p.x ? 1 : -1;
  let x = p.x, y = p.y, vy = p.vy;
  for (let i = 0; i < 30 && !p.g; i++) { vy += GRAVITY; y += vy; x += p.vx; if (y >= GROUND) break; }
  x = clamp(x + (p.g ? 0 : p.vx * 4), 24, W - 24); /* where his hop will end, with the skid */
  let ox = opp.x;
  if (Math.abs(opp.x - x) < GHOST.push && ![ST.DOWN, ST.HELD, ST.KO].includes(opp.st) && !opp.fin && !(opp.st === ST.ATK && moveOf(opp).ghost)) {
    ox = clamp(x + d * GHOST.push, 24, W - 24);
    if (opp.st === ST.GRAB) dropGrab(opp);
    if (!(opp.lau && !opp.g)) Object.assign(opp, { st: ST.HIT, hit: 12, af: -1, mv: 'n', df: 0, dz: 0, bs: 0, cr: 0, cw: 0, cs: -1, vx: 0, slm: 0, tl: 0, fw: 0, fq: 0, fn: '', spc: 0, prevSeg: null });
    opp.tow = 10; opp.towX = ox;
  }
  const G = p.gho = makeGhost(p);
  G.f = d; G.x = G.rx = G.ox = x + d * ghostSpot(opp, x, d, Math.abs(ox - x)); G.call = p.an;
  emit({ k: 'ghost', p: p.idx, x: r1(G.x), c: 1 });
}
const ghostSet = (G, gs) => { G.gs = gs; G.gt = 0; if (gs !== 2) { G.af = -1; G.mv = 'n'; G.blow = null; G.prevSeg = null; } G.st = gs === 2 ? ST.ATK : ST.IDLE; };
/* why: 'beat' struck down, 'time' faded, 'end' the round is decided */
function ghostLeave(p, why) {
  const G = p.gho;
  ghostSet(G, 5); G.want = null; p.mp = 0;
  emit({ k: 'gbye', x: r1(G.x), w: why });
}
function hurtGhost(p, dmg, stagger, pt) {
  const G = p.gho;
  G.hp = Math.max(0, r1(G.hp - dmg));
  game.hitstop = Math.max(game.hitstop, 3);
  emit({ k: 'ghit', x: r1(pt.x), y: r1(pt.y), d: Math.round(dmg > 20 ? 20 : dmg) });
  if (G.hp <= 0) { ghostLeave(p, 'beat'); return; }
  ghostSet(G, 3); G.stg = stagger;
  G.x = p.x + G.f * Math.max(20, (G.x - p.x) * G.f - 12);
}
function ghostStrike(G, B, an) {
  ghostSet(G, 2);
  G.mv = B.mv; G.af = 0; G.an++; G.hm = {}; G.blow = B; G.from = an; G.room = B.mv === 'fa' || B.mv === 'fs' ? GHOST.slide : GHOST.step;
}
function updateGhost(p, opp) {
  const G = p.gho, phase = game.phase;
  if (phase === PHASE.INTRO || phase === PHASE.WIN) { p.gho = null; return; }
  G.gt++; G.vx = 0;
  if (G.gs !== 5 && (phase !== PHASE.FIGHT || p.fin || opp.fin)) ghostLeave(p, 'end');
  if (G.gs === 5) { if (G.gt >= GHOST.fade || (p.st === ST.GRAB && p.gp >= GP.EXEC && p.gp !== GP.STRIKE)) p.gho = null; return; }
  G.age++; G.left--;
  p.mp = 90 * G.left / GHOST.life; /* the gauge shows the time it has left */
  if (G.left <= 0) { ghostLeave(p, 'time'); return; }
  if (opp.st !== ST.HIT) opp.ghn = opp.tow = 0; /* a push cut short by a fall is over, or the ghost would think it still goes on */
  /* a grab: it waits. Whatever stops him stops its blow too */
  G.wait = p.st === ST.HELD || opp.st === ST.HELD ? 1 : 0;
  if ([ST.HIT, ST.HELD, ST.DOWN, ST.GRAB].includes(p.st) || G.wait) { G.want = null; if (G.gs === 2) ghostSet(G, 1); }
  if (G.wait) return;
  const d = opp.x >= p.x ? 1 : -1, gap = Math.abs(opp.x - p.x);
  if (G.gs === 4) {
    if (G.gt < GHOST.gone || gap < GHOST.near || p.st === ST.HIT || p.st === ST.DOWN) return;
    ghostSet(G, 0); G.f = d; G.x = G.rx = G.ox = p.x + d * ghostSpot(opp, p.x, d, gap); G.og = null;
    emit({ k: 'ghost', p: p.idx, x: r1(G.x) });
    return;
  }
  /* solid to somebody on foot, and to a dash while it is new. It stops them, it never pushes them */
  let off = (opp.x - G.x) * d, through = false;
  if (G.gs > 0 && d === G.f && off < GHOST.wall && opp.g && !opp.tow && !arcing(opp) && ![ST.HIT, ST.DOWN].includes(opp.st)) {
    if (opp.df > 0 && G.age >= GHOST.dash) through = true;
    else if (G.og != null && G.og > off) { off = Math.min(GHOST.wall, G.og); opp.x = G.x + d * off; }
  }
  if (!opp.tow && (through || d !== G.f || off < 12 || gap < GHOST.near)) { ghostSet(G, 4); G.want = null; emit({ k: 'gpast', x: r1(G.x) }); return; }
  /* its post, seen from him. In a mirror match the other ghost stands in the way, so that is what it fights */
  const E = ghostSolid(opp) ? opp.gho : null, far = ((E ? E.x : opp.tow ? opp.towX : opp.x) - p.x) * d, x0 = G.x;
  let at = Math.max(20, (G.x - p.x) * d);
  if (G.gs === 0) { if (G.gt >= GHOST.rise) ghostSet(G, 1); }
  else if (G.gs === 3) { if (G.gt >= G.stg) ghostSet(G, 1); }
  else if (G.gs === 2) {
    const mv = moveOf(G), first = firstActive(mv);
    G.af++;
    if (G.af > first * 0.3 && G.af <= first) { const go = clamp(far - GHOST.hit - at, 0, Math.min(G.room, G.room / (first * 0.6))); at += go; G.room -= go; }
    if (G.af >= mv.lastHitEnd + 12) ghostSet(G, 1);
  } else at += clamp(clamp(far - GHOST.post, 20, GHOST.leash) - at, -GHOST.back, GHOST.walk);
  G.x = clamp(p.x + d * Math.min(at, Math.max(GHOST.leash, (x0 - p.x) * d - GHOST.walk)), 24, W - 24);
  G.vx = G.x - x0;
  if (G.gs === 1) G.st = Math.abs(G.vx) > 0.5 ? ST.WALK : ST.IDLE;
  G.og = (opp.x - G.x) * d;
  /* a new blow: first one of its own, then whatever he presses */
  const ready = opp.st !== ST.DOWN && (G.gs === 1 || (G.gs === 2 && G.af > moveOf(G).lastHitEnd));
  if (!G.did && G.age >= 30) { G.did = 1; if (ready) ghostStrike(G, GHOST_BLOWS.a.n, G.call); }
  if (G.want && !(p.st === ST.ATK && (p.mv === 'dl' || p.mv === 'dh'))) G.want = null;
  if (G.want && p.af >= G.want.at) {
    if (ready && G.age - p.af >= GHOST.own) ghostStrike(G, G.want, p.an);
    G.want = null;
  }
}
/* where an active hit of `a` touches a box, between its last position and this one */
function sweepHits(a, pose, arm, box) {
  const cur = bladeSeg(a, pose, arm), prev = a.prevSeg && a.prevSeg[arm];
  for (let k = prev ? 0 : 3; k <= 3; k++) {
    const t = k / 3, q = n => (prev ? prev[n] + (cur[n] - prev[n]) * t : cur[n]), c = segHitsRect({ ax: q('ax'), ay: q('ay'), bx: q('bx'), by: q('by'), r: cur.r }, box);
    if (c) return c;
  }
  return null;
}
/* ghost and dart hits without a free step in between: the third one knocks them down, so it can never go on for ever */
function ghostCount(def, h, an) {
  h.an = an; def.ghn = (def.st === ST.HIT ? def.ghn : 0) + 1;
  if (def.ghn >= 3) h.trip = true;
}
function ghostContact(p, opp) {
  let G = p.gho;
  if (ghostSolid(p) && opp.af >= 0 && opp.st === ST.ATK) {
    if (opp.gan !== opp.an) { opp.gan = opp.an; opp.gbt = 0; }
    const hits = moveOf(opp).hits;
    let pose = null;
    for (let i = 0; i < hits.length && G.gs !== 5; i++) {
      const h = hits[i];
      if (opp.af < h.from || opp.af > h.to || opp.gbt >> i & 1) continue;
      const c = sweepHits(opp, pose = pose || computePose(opp, 0), h.arm, hurtbox(G));
      if (!c) continue;
      opp.gbt |= 1 << i;
      hurtGhost(p, h.dmg * (opp.dmgMul || 1), 16, c);
    }
  }
  if (G.gs !== 2) return;
  const mv = moveOf(G), h0 = mv.hits.find(h => G.af >= h.from && G.af <= h.to);
  if (!h0 || G.hm.x) return;
  const pose = computePose(G, 0), B = G.blow, E = ghostSolid(opp) ? opp.gho : null;
  if (E) {
    const c = sweepHits(G, pose, h0.arm, hurtbox(E));
    if (c) { G.hm.x = 1; hurtGhost(opp, B.dmg * (p.dmgMul || 1), 16, c); return; }
  }
  if ([ST.KO, ST.DOWN, ST.HELD].includes(opp.st) || opp.fin) return;
  if (opp.inv > 0) {
    /* dashed or leaned out of its way */
    if (opp.sgD !== -G.an - 9 && Math.abs(G.x - opp.x) < 110 && (opp.df > 0 || (opp.af >= 0 && moveOf(opp).evade))) { opp.sgD = -G.an - 9; opp.dsl = 1; emit({ k: 'dodge', x: r1(opp.x), y: r1(opp.y - 130), t: opp.idx }); if (opp.df > 0) sigGain(opp, 'dodge'); }
    return;
  }
  const pt = sweepHits(G, pose, h0.arm, hurtbox(opp));
  if (!pt) return;
  G.hm.x = 1;
  if (capeMeets(opp, G.x)) { emit({ k: 'sweep', x: r1(pt.x), y: r1(pt.y), g: 1 }); hurtGhost(p, 14, 16, { x: G.x, y: G.y - 84 }); return; }
  const lv = h0.lv || 'm', dir = G.f;
  if (lv === 'h' && opp.cr && opp.g && opp.hit <= 0) { emit({ k: 'duck', x: r1(opp.x), y: r1(opp.y - 92), t: opp.idx }); return; }
  const guarding = !opp.noGuard && opp.g && opp.af < 0 && opp.df <= 0 && opp.hit <= 0 && !(opp.tl > 0) && opp.f === -dir && (opp.st === ST.BLOCK || opp.backT > 0);
  const wrong = guarding && ((lv === 'l' && !opp.cr) || (lv === 'o' && opp.cr));
  if (guarding && !wrong && opp.st !== ST.BLOCK && opp.backT <= opp.pw) {
    /* parried: it costs the ghost half its health. He himself is not dazed */
    opp.backT = PARRY_WINDOW + 1; opp.mp = Math.min(METER_MAX, opp.mp + 18);
    hurtGhost(p, 10, 24, pt); game.hitstop = 12;
    sigGain(opp, 'parry');
    emit({ k: 'parry', x: r1(pt.x), y: r1(pt.y), t: opp.idx });
    return;
  }
  if (guarding && !wrong) {
    opp.st = ST.BLOCK; opp.bs = Math.max(opp.bs, B.hv ? 12 : 8); opp.bkH = opp.backT > 0 ? 1 : 0; opp.bkT = 24; loadHitBack(opp);
    opp.vx = dir * (B.hv ? 2 : 1.2); opp.mp = Math.min(METER_MAX, opp.mp + B.dmg * 0.6);
    game.hitstop = Math.max(game.hitstop, 3);
    emit({ k: 'block', x: r1(pt.x), y: r1(pt.y), d: 0, t: opp.idx });
    return;
  }
  const h = { dmg: B.dmg, kb: B.mv === 'c3' ? 13 : B.hv ? 6 : 3, up: 2, lv, hv: !!B.hv, proj: 1, trip: B.mv === 'la' };
  if (wrong) h.mix = lv;
  ghostCount(opp, h, G.from);
  damage(p, opp, h, pt);
}

/* a Brawler has blocked something: for 60 steps after the block stun their next blow is stronger */
const loadHitBack = p => { if (CHAR[p.c].fac === 'brawler') p.hb = 60; };
function block(att, def, h, pt) {
  const dir = att.x <= def.x ? 1 : -1;
  /* specials chip through a block; so do the hits of a guard-crushing fighter */
  const crush = !game.story && CHAR[att.c] && CHAR[att.c].crush > 1;
  const chip = att.mv === 's' && !h.call ? Math.round(h.dmg * 0.25) : h.chip ? h.chip : crush ? Math.max(1, Math.round(h.dmg * 0.22)) : 0;
  if (chip) def.hp = Math.max(1, def.hp - Math.max(1, Math.round(chip * (att.dmgMul || 1))));
  def.st = ST.BLOCK;
  def.bs = h.adv != null && att.af >= 0 ? clamp(moveOf(att).total - att.af + h.adv, 4, 40) : blockStun(h);
  if (!game.story) { def.bkH = def.backT > 0 ? 1 : 0; def.bkT = 24; loadHitBack(def); if (att.af >= 0 && !h.proj) att.tc = 1; }
  def.vx = dir * (!game.story && h.hv && !h.proj && att.mv !== 's' ? Math.min(h.kb * 0.6, 3) : h.kb * 0.6); /* a blocked heavy leaves them close enough to hit back */
  const guardMul = CHAR[def.c] && CHAR[def.c].drunk ? 1.55 : 1;
  if (game.story) def.gd -= (h.gd ?? h.dmg * 1.6) * guardMul;
  def.mp = Math.min(METER_MAX, def.mp + h.dmg * 0.6);
  if (att.mv !== 's') att.mp = Math.min(METER_MAX, att.mp + h.dmg * 0.3);
  if (def.x <= 34 || def.x >= W - 34) att.vx -= dir * h.kb * 0.6;
  game.hitstop = 3;
  if (def.gd <= 0) {
    def.gd = GUARD_MAX * 0.5; def.bs = 0; def.ex = 0;
    def.st = ST.HIT; def.hit = 46; def.dz = 46; def.vx = dir * 3;
    game.hitstop = 8;
    emit({ k: 'gbreak', x: r1(def.x), y: r1(def.y - 130), t: def.idx });
    return;
  }
  emit({ k: 'block', x: r1(pt.x), y: r1(pt.y), d: chip, t: def.idx });
}

function parry(att, def, pt) {
  const dir = att.x <= def.x ? 1 : -1;
  att.af = -1; att.mv = 'n'; att.df = 0; att.prevSeg = null;
  att.st = ST.HIT; att.hit = 46; att.dz = 46; att.vx = -dir * 4; att.fl = 6; att.lau = 0;
  def.backT = PARRY_WINDOW + 1;
  def.mp = Math.min(METER_MAX, def.mp + 18);
  game.hitstop = 12;
  sigGain(def, 'parry');
  emit({ k: 'parry', x: r1(pt.x), y: r1(pt.y), t: def.idx });
}

function doRoar(p, opp) {
  const R = CHAR[p.c].special.roar;
  emit({ k: 'roar', x: r1(p.x + p.f * 10), y: r1(p.y - 100), t: p.idx });
  const targets = game.mode === 'story' && p.idx === 0 ? storyFoes() : [opp];
  if (ghostSolid(opp) && Math.abs(opp.gho.x - p.x) <= R.range * p.ws) hurtGhost(opp, 99, 0, { x: opp.gho.x, y: opp.gho.y - 80 });
  for (const t of targets) {
    if (t.st === ST.KO || t.inv > 0) continue;
    if (!game.story && !p.spc && t.rdz === p.an) { slipRed(p, t); continue; }
    if (!game.story && !p.spc && (!t.g || t.st === ST.BLOCK)) { slipRed(p, t); continue; } /* jump over it; somebody still reeling from a blocked hit is spared */
    if (Math.hypot(t.x - p.x, (t.z || 0) - (p.z || 0)) > R.range * p.ws || Math.abs(t.y - p.y) > 160) continue;
    damage(p, t, { dmg: R.dmg, kb: 2, up: 0, hv: !game.story }, { x: t.x, y: t.y - 70 });
    if (t.st === ST.KO || t.fin) continue;
    /* after a landed heavy it staggers, it does not daze. A roar with no blows of its own (War Cry) leaves time for a chain */
    const mv = moveOf(p), stagger = mv.hits.length ? 30 : Math.max(30, mv.total - p.af + firstActive(CHAR[p.c].attack) + 4);
    t.hit = p.spc ? stagger : R.stun; t.dz = p.spc ? 0 : R.stun; t.vx *= 0.3;
  }
}

/* ----------------------------- 연습 모드 CPU ----------------------------- */
/* every CPU press goes through here: it stamps the arrow of the move that was chosen ('n' none, 'f' toward, 'b' away, 'd' down),
 * whatever the CPU is walking or blocking with. The trailer uses it too. */
function aiPress(me, opp, inp, key, slot = 'n') {
  const t = opp.x >= me.x ? 2 : 1, bits = { n: 0, f: t, b: 3 - t, d: 4 }[slot];
  if (key === 'a') { inp.ac++; inp.ah = bits; } else { inp.uc++; inp.uh = bits; }
}

/* The CPU sees like a person: what it knows about its opponent is a few steps old (L.see), so a feint or a low can fool it.
 * Where they stand is at most 8 steps old, or it would walk the wrong way. The red flash is seen after 10 steps and a grab after 6, at every level. */
const aiSnap = p => ({ c: p.c, lootWep: null, x: p.x, y: p.y, g: p.g, st: p.st, af: p.af, an: p.an, mv: p.mv, cs: p.cs, gp: p.gp, far: p.far, dz: p.dz, airT: p.airT, fw: p.fw, df: p.df, vx: p.vx, cr: p.cr, gho: ghostSolid(p) ? { x: p.gho.x, af: p.gho.af, an: p.gho.an, age: p.gho.age, lv: p.gho.af >= 0 ? moveOf(p.gho).hits[0].lv : '' } : null });
function updateAI(ai, me, opp, inp) {
  const L = AI_LEVELS[ai.lvl] || AI_LEVELS.normal;
  inp.l = inp.r = inp.f = inp.b = inp.a = false;
  if (game.phase !== PHASE.FIGHT || me.st === ST.KO) { ai.h = null; return; }
  if (!ai.h) { ai.h = []; ai.rdo = ai.fol = null; ai.fb = ai.keep = 0; ai.pun = false; }
  ai.h.unshift(aiSnap(opp));
  if (ai.h.length > 32) ai.h.length = 32;
  const past = n => ai.h[Math.min(n, ai.h.length - 1)], o = past(L.see), om = o.af >= 0 ? moveOf(o) : null;
  const dx = past(Math.min(L.see, 8)).x - me.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1, dist = adx;
  const range = AI_RANGE[me.c] * me.ws;
  const saga = game.saga ? game.saga.i : 9; /* story: no red finishers from the CPU before chapter III, no feints before chapter IV */

  /* grabbed: sometimes breaks free in time. A grab out of a feint is harder to see coming */
  if (me.st === ST.HELD) {
    if (opp.gp === GP.HOLD) {
      if (opp.stl === 2) { ai.tech = -1; if (ai.cgl && !ai.cgl[0]) ai.cgl[0] = 1; } /* caught with the cape out */
      if (ai.tech == null) ai.tech = Math.random() < (opp.stl ? L.techF : L.tech) ? 6 + ((Math.random() * (techWin(opp) - 7)) | 0) : -1;
      if (opp.gt === ai.tech) inp.gc++;
    }
    return;
  }
  ai.tech = null;
  if (me.st === ST.GRAB) {
    if (me.gp === GP.HOLD) {
      if (ai.thr == null) {
        const r = Math.random(), wallFwd = me.f > 0 ? me.x > W / 2 : me.x < W / 2;
        /* 3 = strike, 1 = throw forward, 2 = throw behind. Heavy Hitters throw towards the nearer wall. */
        ai.thr = isHeavy(me) ? (r < 0.3 ? 3 : wallFwd ? 1 : 2) : r < 0.45 ? 3 : r < 0.72 ? 2 : 1;
      }
      if (ai.thr === 3) { if (me.gt === techWin(me) + 2) inp.gc++; }
      else if (ai.thr === 2) { inp.l = me.f > 0; inp.r = me.f < 0; }
      else { inp.l = me.f < 0; inp.r = me.f > 0; }
    } else if (me.gp === GP.REACH && opp.fin) inp.b = !!ai.exv;
    if (L.rest) ai.rest = L.rest[1];
    return;
  }
  ai.thr = null;
  /* a beaten or dazed opponent: walk in and grab for the execution / punish */
  if (opp.fin || (opp.dz > 0 && past(5).dz > 0 && opp.st === ST.HIT)) { /* its own parry or wall throw did that, so it knows at once */
    inp.l = dir < 0 && dist > 50; inp.r = dir > 0 && dist > 50;
    if (opp.fin) {
      if (!ai.exw) ai.exv = Math.random() < 0.5;
      ai.exw = (ai.exw || 0) + 1;
      if (ai.exw > 35 && dist < 170 && me.af < 0 && me.g) inp.gc++;
    } else if (dist < 120 && me.af < 0 && me.g && Math.random() < L.punish) {
      /* punish a dazed opponent with a grab, or with a launcher into a juggle */
      if (ai.pl == null) ai.pl = Math.random() < 0.4;
      if (!ai.pl) inp.gc++; else if (dist < 84) { inp.l = inp.r = false; aiPress(me, opp, inp, 'u', 'd'); }
    }
    return;
  }
  ai.exw = 0; ai.pl = null;

  /* a red flash: dash or jump, or stand there and block, which does not help */
  const rs = past(10);
  if (rs.af >= 0 && redOn(rs) && ai.ran !== rs.an) { ai.ran = rs.an; ai.rdo = Math.random() < L.red[1] ? (Math.random() < 0.7 ? 'dash' : 'jump') : 'block'; }
  if (ai.rdo) {
    if (!redOn(opp) || opp.an !== ai.ran) ai.rdo = null;
    else if (dist < 280 && me.af < 0) {
      if (ai.rdo === 'block') { inp.l = dir > 0; inp.r = dir < 0; return; }
      if (me.g && me.df <= 0 && me.hit <= 0 && me.bs <= 0 && me.rdz !== opp.an) {
        if (ai.rdo === 'dash' && me.dcd <= 0) { inp.l = dir > 0; inp.r = dir < 0; inp.dc++; } else if (ai.rdo === 'jump' || me.dcd > 0) inp.jc++;
      }
      return;
    }
  }

  /* the Centurion's thumb is out: run up and grab him before it turns down. The cut-in gave that away, so this needs no eyes */
  const call = opp.af >= 5 && opp.st === ST.ATK ? moveOf(opp).call : null;
  if (call && call.kind === 'stone' && opp.af < call.f - GRAB_FROM) {
    if (ai.cal !== opp.an) { ai.cal = opp.an; ai.cgo = dist < 190 && Math.random() < L.gArm * 1.5; }
    if (ai.cgo && me.af < 0 && me.g) {
      inp.l = dir < 0 && dist > 50; inp.r = dir > 0 && dist > 50;
      if (dist < 62) inp.gc++; else if (dist > 110 && me.dcd <= 0 && me.df <= 0) inp.dc++;
      return;
    }
  }

  /* a ring on the sand: it walks, dashes or jumps out, stands there and blocks (good against arrows, useless against the stone), or has not noticed */
  const ring = game.projs.find(a => a.half && a.owner === opp);
  if (ring && ring.age >= 12) {
    if (ai.ring !== ring) { ai.ring = ring; ai.rgo = Math.random() < L.ring ? 'leave' : Math.random() < 0.5 ? 'block' : ''; }
    const off = me.x - ring.x, side = (off >= 0 ? me.x < W - 60 : me.x <= 60) ? 1 : -1;
    if (ai.rgo && me.af < 0 && Math.abs(off) < ring.half + 26) {
      if (ai.rgo === 'block') { inp.l = dir > 0; inp.r = dir < 0; return; }
      if (Math.abs(off) < ring.half + 12) {
        inp.l = side < 0; inp.r = side > 0;
        if (ring.kind === 'stone' && me.g && me.df <= 0 && me.rdz !== ring.an) { if (me.dcd <= 0) inp.dc++; else inp.jc++; }
      }
      return;
    }
  }

  /* what people do after its feints (Hard only): if they mostly do the same thing, it leans towards the answer */
  if (ai.fw > 0 && --ai.fw === 0 && L.habit) {
    ai.hab = [opp.st === ST.AIR || opp.df > 0 ? 'go' : opp.af >= 0 ? 'hit' : opp.st === ST.GUARD || opp.st === ST.BLOCK ? (opp.cr ? 'duck' : 'guard') : '-', ...(ai.hab || [])].slice(0, 6);
  }
  /* which of its last five touches were blocked */
  if (me.tc && ai.tan !== me.an) { ai.tan = me.an; ai.tch = [me.cl ? 0 : 1, ...(ai.tch || [])].slice(0, 5); }
  const turtle = (ai.tch || []).reduce((n, v) => n + v, 0) >= 3;

  /* it blocked something slow: hit back while they recover. It feels the block, so this needs no eyes */
  if (me.bs > 0 && ai.pan !== opp.an) {
    ai.pan = opp.an;
    const seqO = CHAR[opp.c].chainSeq || [];
    ai.pun = Math.random() < (opp.mv === 'la' ? L.pun[1] : opp.mv === 'n3' || opp.mv === 'bh' || opp.cs === seqO.length - 1 ? L.pun[0] : 0);
  }
  /* and a red finisher that missed */
  if (om && om.ub && o.af > om.lastHitEnd && ai.pan !== o.an && me.hit <= 0) { ai.pan = o.an; ai.pun = opp.af >= 0 && Math.random() < L.pun[1]; }
  if (ai.pun && me.bs <= 0 && me.af < 0 && me.g && me.df <= 0) {
    if (me.hit > 0 || opp.af < 0) ai.pun = false;
    else if (dist < 88) { ai.pun = false; if (dist < 80 && !me.hb) inp.gc++; else aiPress(me, opp, inp, 'a'); return; } /* a Brawler hits back instead of grabbing */
    else if (dist < 150) { inp.l = dir < 0; inp.r = dir > 0; return; }
    else ai.pun = false;
  }

  /* the Easy CPU catches its breath after every attack sequence */
  if (L.rest) {
    if (me.af >= 0) ai.rest = L.rest[0] + ((Math.random() * (L.rest[1] - L.rest[0])) | 0);
    else if (ai.rest > 0) ai.rest--;
  }
  const calm = ai.rest > 0 && me.af < 0;
  const hv = isHeavy(me) && !L.rest; /* big weapons swing less often, so a person gets a turn */

  if (ghostOn(me) && adx >= GHOST.near) { aiHaunt(ai, me, opp, o, inp, L, dir, dist); return; }
  if (ghostOn(opp) && aiGhost(ai, me, opp, o, inp, L, dir, dist, range, calm)) return;

  /* a cape held out: one roll. It waits and hits when the cape drops, grabs him, or has not noticed and may swing at it */
  if (om && om.cape && o.mv === 'bh' && ai.cpn !== o.an) { ai.cpn = o.an; const r = Math.random(); ai.cdo = r < L.cape[0] ? 'wait' : r < L.cape[0] + L.cape[1] ? 'grab' : ''; }
  const oc = ai.cdo && opp.an === ai.cpn ? capeOf(opp) : null;
  if (oc && opp.af < oc.miss) {
    const t = o.af + L.see; /* it counts the steps from when he held it out */
    if (me.af >= 0 || !me.g) return; /* mid-swing or in the air: adds nothing to it */
    if (ai.cdo === 'grab' && t + GRAB_FROM + 2 < oc.miss) {
      if (dist < 72) inp.gc++; else { inp.l = dir < 0; inp.r = dir > 0; }
      return;
    }
    const near = Math.min(range * 0.8, 70);
    if (dist > near + 6) { inp.l = dir < 0; inp.r = dir > 0; }
    if (t > oc.off + L.cape[2] && dist < range && ai.chb !== opp.an) { ai.chb = opp.an; aiPress(me, opp, inp, 'a'); }
    return;
  }

  if (--ai.t <= 0) {
    ai.t = 10 + (Math.random() * 22) | 0;
    const r = Math.random();
    ai.mode = dist > range ? (r < 0.85 ? 'approach' : 'wait') : (r < 0.22 ? 'retreat' : r < 0.42 ? 'wait' : 'approach');
    const gr = Math.random();
    ai.guard = gr < L.hold ? 'hold' : gr < L.hold + L.parry ? 'parry' : null;
    ai.low = Math.random() < 0.3;
  }
  if (o.an !== ai.oan) {
    ai.oan = o.an; ai.read = Math.random() < L.read;
    /* an opponent who keeps swinging (second hit of a chain onwards) gets blocked, and sometimes parried: mashing does not work */
    const cr = Math.random();
    ai.cg = o.cs >= 1 ? (cr < L.cgParry ? 'parry' : cr < L.cgParry + L.cgHold ? 'hold' : null) : null;
    /* a big armoured swing is slow enough to grab */
    ai.arm = !!om && !!om.armor && !om.call && Math.random() < L.gArm;
  }
  if (o.af < 0) ai.cg = null;
  /* sees a hero's own away + S coming: stops, keeps its guard up and turns with a flip. A thrown axe it ducks */
  if (o.af >= 0 && o.mv === 'bh' && HERO_TOOL[o.c] && !om.cape && ai.tan2 !== o.an) { ai.tan2 = o.an; ai.tl = Math.random() < L.tool[1]; }
  const told = ai.tl && opp.af >= 0 && opp.an === ai.tan2, wary = told && me.af < 0 && dist < 230;
  /* a guard that has just stopped something stays up until it sees them stop */
  if (me.bs > 0 && ai.kan !== opp.an) { ai.kan = opp.an; ai.keep = Math.random() < L.cgHold + L.cgParry ? L.see + 6 : 0; }
  else if (ai.keep > 0 && me.bs <= 0) ai.keep--;
  /* sees a feint: a quick hit, a jump or a dash, or it keeps its guard */
  if (o.fw > 0 && !ai.fsn) {
    const r = Math.random();
    if (me.af < 0 && me.g && dist < 130) {
      if (r < L.ans[0]) aiPress(me, opp, inp, 'a');
      else if (r < L.ans[0] + L.ans[1]) { if (me.dcd <= 0 && Math.random() < 0.5) { inp.l = dir > 0; inp.r = dir < 0; inp.dc++; } else inp.jc++; }
      else ai.keep = 16;
    }
  }
  ai.fsn = o.fw > 0;
  let mv = 0, crouch = false;
  if (ai.mode === 'approach' && dist > range * 0.7) mv = dir;
  else if (ai.mode === 'retreat') mv = -dir;
  if (ai.fb > 0) { ai.fb--; mv = -dir; } /* feinted to draw a swing: wait behind the guard */
  else if (me.af < 0 && dist < 220) {
    const olv = om ? (om.hits.length ? om.hits[0].lv : om.shotLv || null) : null;
    const stance = olv === 'l' ? ai.read : olv === 'o' ? !ai.read : ai.low; /* crouch-block lows, stand for overheads (when it reads them) */
    const gm = ai.keep > 0 ? 'hold' : ai.cg || ai.guard;
    if (gm === 'hold' && (o.af >= 0 || ai.keep > 0 || dist < AI_RANGE[opp.c] * 1.2)) { mv = -dir; crouch = stance; }
    else if (gm === 'parry' && om && o.af + L.see >= firstActive(om) - 6 && o.af + L.see < firstActive(om) + 8) { mv = -dir; crouch = stance; } /* it counts the steps from the start of the swing */
  }
  /* a flip is met where it comes down: stands still under it, then guards from that side */
  if (wary) { mv = !arcing(opp) ? (opp.x >= me.x ? -1 : 1) : opp.af < 26 ? 0 : opp.agx >= me.x ? -1 : 1; crouch = opp.c === 'zhangfei'; }
  const tired = me.ex || me.gd < 24; /* low on stamina: back off and guard instead of swinging */
  if (tired && dist < 200) { mv = -dir; crouch = false; }
  inp.l = mv < 0; inp.r = mv > 0; inp.b = crouch;
  if (ai.arm && om && me.af < 0 && me.g && !calm && dist < 84 && o.af + L.see + GRAB_FROM < om.lastHitEnd) { ai.arm = false; inp.gc++; }
  /* sees a grab winding up: sometimes jumps it */
  const og = o.st === ST.GRAB && o.gp === GP.REACH && !o.far;
  if (og && !ai.ogs && dist < 110 && me.af < 0 && me.g && !calm && Math.random() < L.swat) inp.jc++;
  ai.ogs = og;
  if (me.mp >= METER_MAX && me.af < 0 && !calm && dist < AI_SP_RANGE[me.c] * me.ws && (Math.random() < L.sp || (me.c === 'calavera' && L.habit && (me.x < 70 || me.x > W - 70)))) {
    if (me.c !== 'caocao' || (o.g && o.st !== ST.DOWN)) inp.sc++;
  }
  const level = Math.abs(o.y - me.y) < 80, guarded = turtle || o.st === ST.GUARD || o.st === ST.BLOCK;
  if (me.c === 'calavera' && me.af < 0 && !wary && ai.fb <= 0 && dist > 210 && CHAR[opp.c].fac !== 'ranged') {
    /* dart-thrower: stands off at 210 to 300 and throws. Closer than that he fights with the club, and so he does against somebody who shoots better */
    mv = adx > 300 ? dir : 0;
    inp.l = mv < 0; inp.r = mv > 0;
  }
  if (me.c === 'huangzhong') {
    /* archer: keeps mid distance, shoots from range, swings the bow up close */
    if (adx < 110) mv = ai.mode === 'retreat' ? -dir : mv === dir ? 0 : mv; /* does not back off all the time, or it would block everything */
    else if (adx > 340) mv = dir;
    else if (adx > 200 && Math.random() < 0.35) mv = 0;
    inp.l = mv < 0; inp.r = mv > 0;
    if (me.af < 0 && level && !tired && !calm && !wary) {
      if (dist < 95 && Math.random() < L.atk * (L.rest ? 1.3 : 0.5)) {
        if (Math.random() < L.arrow) aiPress(me, opp, inp, ...(L.rest || Math.random() < 0.5 ? ['a', 'f'] : o.af >= 0 ? ['a', 'b'] : ['u', 'f']));
        else aiPress(me, opp, inp, 'a', Math.random() < 0.3 ? 'd' : 'n');
      }
    }
  } else if (me.af < 0 && level && !tired && !calm && !wary) {
    if (me.g && (o.st === ST.GUARD || o.st === ST.BLOCK) && dist < 66 && Math.random() < L.grab * (turtle ? 1.5 : 1)) inp.gc++;
    else if (dist < range && Math.random() < L.atk * (hv ? 0.5 : 1)) {
      const r = Math.random();
      if (!me.g) aiPress(me, opp, inp, 'a'); /* in the air the plunge has its own roll, further down */
      else if (Math.random() < L.arrow) aiPress(me, opp, inp, ...aiArrow(ai, me, o, L, guarded, dist));
      else if (r < L.mix[0]) aiPress(me, opp, inp, 'a');
      else if (r < L.mix[1] && !redReady(me)) aiPress(me, opp, inp, 'u'); /* a red finisher is never an accident */
      else if (r < L.mix[2] || dist > 68) aiPress(me, opp, inp, 'a', 'd');
      else aiPress(me, opp, inp, 'u', 'd');
    } else if (!L.rest && me.g && ai.mode === 'approach' && dist >= range && dist < range + 60 && Math.random() < L.atk * L.arrow * 0.25) aiPress(me, opp, inp, 'a', 'f'); /* just out of reach: step in */
  }
  const myMv = me.af >= 0 ? moveOf(me) : null, seq = CHAR[me.c].chainSeq;
  if (myMv && myMv.cape && me.mv === 'bh' && ai.cmy !== me.an) { ai.cmy = me.an; ai.cgl = [0, ...(ai.cgl || [])].slice(0, 3); } /* its own last three capes: 1 = grabbed */
  /* keeps a chain going, ends it early with a heavy, or turns it red */
  if (myMv && seq && me.cs >= 0 && me.af > myMv.lastHitEnd + 2 && !tired && dist < range * 1.4) {
    if (ai.chn !== me.an) { ai.chn = me.an; ai.chv = Math.random(); ai.rdv = saga >= 2 && Math.random() < L.red[0]; }
    const cg = L.chain * (hv ? 0.7 : 1);
    if (told) { /* in the middle of a chain when it saw the trick: ends the chain, to have its guard up in time */ }
    else if (ai.rdv && redReady(me, true)) aiPress(me, opp, inp, 'u');
    else if (me.cs < seq.length - 1 && me.cs + 1 < L.hits) {
      if (ai.chv < cg) aiPress(me, opp, inp, 'a'); else if (!L.rest && me.cs === 0 && ai.chv < cg + 0.2) aiPress(me, opp, inp, 'u', ai.chv < cg + 0.08 ? 'f' : 'n');
    }
  }
  /* a launcher that landed: follow it up with a chain. A Grappler sometimes jumps after them instead */
  const up = myMv && me.mv === 'la' && me.lcn && isGrappler(me);
  if (up && ai.lan !== me.an) { ai.lan = me.an; ai.lag = Math.random() < L.airGrab; }
  if (up && ai.lag) inp.jc++;
  else if (myMv && me.mv === 'la' && me.lcn && me.af > myMv.lastHitEnd + 2 && Math.random() < 0.3 + L.chain * 0.6) aiPress(me, opp, inp, 'a');
  /* a heavy that landed: sometimes straight into the special */
  if (myMv && me.mp >= METER_MAX && (me.mv === 'n3' || me.mv === 'fs') && me.cl && me.clT === 4 && Math.random() < L.hs) inp.sc++;
  /* feints a heavy, then grabs, goes low, or waits behind its guard for the swing it has drawn */
  if (myMv && myMv.feintEnd && !me.nfe) {
    if (ai.fan !== me.an) {
      ai.fan = me.an;
      const from = Math.min(FEINT_AT, myMv.feintEnd - 1);
      ai.fat = saga >= 3 && Math.random() < (myMv.ub ? L.red[2] : L.feint) ? from + ((Math.random() * (myMv.feintEnd - from)) | 0) : -1;
    }
    if (me.af === ai.fat - 1) {
      inp.gc++; ai.fw = 14;
      const H = ai.hab || [], most = H.length > 2 && ['guard', 'duck', 'hit', 'go'].find(k => H.filter(v => v === k).length * 2 > H.length), w = [...L.fol, 1 - L.fol[0] - L.fol[1]];
      if (most) { const k = most === 'duck' ? 0 : most === 'guard' ? 1 : 2; for (let i = 0; i < 3; i++) w[i] += i === k ? 0.25 : -0.125; }
      const r = Math.random(), k = r < w[0] ? 'grab' : r < w[0] + w[1] ? 'low' : 'block';
      ai.fol = { k: dist > (k === 'grab' ? 90 : range) ? 'block' : k, t: 1 + ((Math.random() * 5) | 0) };
    }
  }
  if (ai.fol && me.af < 0) {
    if (me.hit > 0) ai.fol = null;
    else if (ai.fol.k === 'block') { ai.fb = 24; ai.fol = null; }
    else if (--ai.fol.t <= 0) { if (ai.fol.k === 'grab') inp.gc++; else aiPress(me, opp, inp, 'a', 'd'); ai.fol = null; }
  }
  /* projectile fighters throw from range (hold back + heavy) */
  if (BACK_HEAVY[me.c] && me.af < 0 && me.g && level && !tired && !calm) {
    const lob = me.c === 'drunkfei';
    if (BACK_HEAVY[me.c].call) {
      /* arrows from the crowd, and then it walks in behind them. The Easy one calls once in six seconds at most */
      if (dist > 180 && o.st !== ST.DOWN && me.ccd <= 0 && !(game.frame < ai.call) && Math.random() < L.proj) { inp.b = false; aiPress(me, opp, inp, 'u', 'b'); ai.mode = 'approach'; ai.t = 80; ai.call = game.frame + (L.rest ? 288 : 0); }
    } else if (dist > (lob ? 270 : 210) && dist < (lob || me.c === 'calavera' ? 420 : 600) && Math.random() < L.proj * (me.c === 'calavera' ? 2 : 1)) { inp.b = false; aiPress(me, opp, inp, 'u', 'b'); }
  }
  /* the other heroes' away + S, when it fits. The Easy one tries it once in six seconds at most */
  if (HERO_TOOL[me.c] && me.af < 0 && me.g && me.df <= 0 && !tired && !calm && !wary && !(game.frame < ai.call) && Math.random() < L.tool[0] && aiTool(me, o, dist, guarded, ai)) {
    inp.b = false; aiPress(me, opp, inp, 'u', 'b'); ai.call = game.frame + (L.rest ? 288 : 48);
  }
  if (o.af >= 0 && o.af < 10 && dist < 170 && me.dcd <= 0 && !wary && Math.random() < L.dodge) {
    inp.l = dir > 0; inp.r = dir < 0; inp.b = false; inp.dc++;
  }
  if (!wary && (Math.random() < 0.006 || (o.y < me.y - 60 && Math.random() < 0.03))) inp.jc++;
  /* its own jump: sometimes ends in a plunge */
  if (me.g) ai.pg = null;
  else if (me.st === ST.AIR) {
    if (ai.pg == null) ai.pg = Math.random() < L.plunge;
    if (ai.pg && me.airT > 8 && dist < 130) { ai.pg = false; aiPress(me, opp, inp, 'u'); }
  }
  /* both in the air and close: a Grappler snatches, anybody else swats the Grappler first or dashes away */
  if (ai.lag && me.st === ST.AIR) { ai.lag = false; ai.ag = true; }
  else if (opp.lau && me.st === ST.AIR) { /* on the way up to somebody it launched */ }
  else if (o.g || o.st === ST.HIT) ai.ag = null;
  else if (ai.ag == null) ai.ag = Math.random() < L.airGrab;
  if (ai.ag && dist < 120 && !wary) {
    if (isGrappler(me) && !opp.g) {
      if (me.g && me.af < 0 && !calm && me.hit <= 0 && me.bs <= 0) { inp.jc++; ai.aa = false; } /* goes up after them */
      else if (me.st === ST.AIR && dist < 90 && me.airT > 2) { ai.ag = false; ai.pg = false; inp.gc++; }
    } else if (isGrappler(opp) && me.st === ST.AIR && o.st !== ST.HIT) {
      ai.ag = false;
      if (me.airT > o.airT + 4) aiPress(me, opp, inp, 'a'); else if (me.dcd <= 0) { inp.l = dir > 0; inp.r = dir < 0; inp.dc++; }
    }
  }
  /* somebody jumps in: sometimes meets them with the launcher */
  if (o.g || o.st === ST.HIT) ai.aa = null;
  else if (ai.aa == null) ai.aa = Math.random() < L.antiAir;
  if (ai.aa && me.g && me.af < 0 && !calm && !wary && dist < 110 && !opp.g) { ai.aa = false; aiPress(me, opp, inp, 'u', 'd'); }
}

/* the Calavera with his ghost out: backs up and throws. The Hard one looks at how they block */
function aiHaunt(ai, me, opp, o, inp, L, dir, dist) {
  const wall = dir > 0 ? me.x < 40 : me.x > W - 40, mv = dist > 360 ? dir : dist < 310 && !wall ? -dir : 0;
  inp.l = mv < 0; inp.r = mv > 0;
  if (ai.gid !== me.gho.call) { ai.gid = me.gho.call; ai.gw = L.rest ? 60 : (Math.random() * 20) | 0; }
  if (--ai.gw > 0 || me.af >= 0 || !me.g || me.hit > 0 || me.bs > 0 || opp.st === ST.DOWN) return;
  ai.gw = L.ghost[0] + ((Math.random() * (L.ghost[1] - L.ghost[0])) | 0);
  const wall2 = o.st === ST.GUARD || o.st === ST.BLOCK, arrow = Math.random() < L.ghost[2];
  if (L.habit && wall2 && arrow) aiPress(me, opp, inp, ...(o.cr ? ['u', 'n'] : ['a', 'd']));
  else aiPress(me, opp, inp, Math.random() < 0.65 ? 'a' : 'u', arrow ? 'fbd'[(Math.random() * 3) | 0] : 'n');
}
/* somebody's ghost stands in front of it: hits it, gets past it, grabs it or keeps its guard up. One roll every second.
 * Once past it, it stays close to the Calavera and fights as usual (returns false) */
function aiGhost(ai, me, opp, o, inp, L, dir, dist, range, calm) {
  const G = o.gho;
  if (!G || dist < GHOST.near + 10) { ai.mode = 'approach'; ai.t = Math.max(ai.t, 8); ai.gr = 0; return false; }
  const gd = Math.abs(G.x - me.x), go = () => { inp.l = dir < 0; inp.r = dir > 0; };
  if (--ai.gr > 0 || me.af >= 0 || !me.g) { /* keeps to its plan */ } else {
    const r = Math.random(), V = L.vsGhost;
    ai.gr = 48; ai.gdo = r < V[0] ? 'hit' : r < V[0] + V[1] ? 'past' : r < V[0] + V[1] + V[2] ? 'grab' : 'guard';
    ai.gds = Math.random() < 0.5; ai.grd = Math.random() < L.read;
  }
  if (me.af >= 0) {
    const mv = moveOf(me), seq = CHAR[me.c].chainSeq;
    if (me.cs >= 0 && me.af > mv.lastHitEnd + 2 && me.cs + 1 < Math.min(seq.length, L.hits) && gd < range * 1.3 && Math.random() < L.chain * 0.5) aiPress(me, opp, inp, 'a');
    return true;
  }
  if (!me.g) { go(); return true; }
  if (calm || me.hit > 0 || me.bs > 0) return true;
  if (me.mp >= METER_MAX && dist < AI_SP_RANGE[me.c] && Math.random() < L.sp) { inp.sc++; return true; }
  if (ai.gdo === 'hit') {
    if (gd > 200 && BACK_HEAVY[me.c] && !BACK_HEAVY[me.c].call) { if (Math.random() < L.proj * 2) aiPress(me, opp, inp, 'u', 'b'); }
    if (gd > Math.min(range, 110) * 0.8) go(); else if (Math.random() < L.atk + 0.04) aiPress(me, opp, inp, 'a');
  } else if (ai.gdo === 'past') {
    go();
    if (gd < 130) { if (ai.gds && G.age + L.see >= GHOST.dash && me.dcd <= 0) inp.dc++; else inp.jc++; }
  } else if (ai.gdo === 'grab') {
    if (gd > 56) go(); else { inp.gc++; ai.gdo = 'guard'; }
  } else {
    inp.l = dir > 0; inp.r = dir < 0; inp.b = G.af >= 0 && (G.lv === 'l' ? ai.grd : G.lv === 'o' ? !ai.grd : false);
    if (me.c === 'matador' && G.af >= 0 && G.lv !== 'h' && gd < 130 && ai.gcp !== G.an) { ai.gcp = G.an; if (Math.random() < L.tool[1] * 0.5) aiPress(me, opp, inp, 'u', 'b'); }
  }
  return true;
}

/* is this the moment for the hero's own away + S? Projectiles are for long range and have their own rules */
function aiTool(me, o, dist, guarded, ai) {
  const run = o.df > 0 || (o.vx * (me.x - o.x) > 0 && Math.abs(o.vx) > 2.5);
  switch (me.c) {
    case 'liubei': return dist < 130 && o.g && (guarded || (o.x > 150 && o.x < W - 150));
    case 'zhaoyun': return dist < 130 && o.af >= 0;
    case 'guanyu': return dist < 120 && o.af >= 0;
    /* they are swinging. The Hard one stops holding it out once two of its last three capes were grabbed */
    case 'matador': return dist < 120 && o.af >= 0 && o.mv !== 's' && moveOf(o).hits.length > 0 && !(AI_LEVELS[ai.lvl].habit && (ai.cgl || []).reduce((n, v) => n + v, 0) >= 2);
    case 'lubu': return dist > 80 && dist < 260 && o.st !== ST.HIT && o.st !== ST.DOWN && (!o.g || run);
    case 'zhangfei': return dist > 110 && dist < 180 && o.g && o.st !== ST.DOWN && o.st !== ST.HIT;
  }
  return false;
}

/* which arrow move the CPU picks in range: [button, arrow] */
function aiArrow(ai, me, opp, L, guarded, dist) {
  const r = Math.random(), trick = aiTool(me, opp, dist, guarded, ai);
  if (L.rest) return ['a', 'f']; /* its away + S has a roll of its own */
  if (guarded) return r < 0.7 && !redReady(me) ? ['u', 'f'] : ['a', 'f'];
  if (opp.af >= 0) return r < 0.6 || !trick ? ['a', 'b'] : ['u', 'b'];
  return r < 0.4 || redReady(me) ? ['a', 'f'] : r < 0.65 ? ['u', 'f'] : r < 0.85 || !trick ? ['a', 'b'] : ['u', 'b'];
}

/* ----------------------------- CPU difficulty -----------------------------
 * Chances are per decision or per frame (see updateAI). dmg scales the damage the CPU deals.
 * mix: up to the first number it starts a chain, up to the second a heavy, up to the third a low, else a launcher.
 * hits: longest chain. arrow: how often an attack is one of the toward / away moves. plunge: per jump. antiAir: launcher per jump of yours. sp: special per step with a full gauge, hs: special out of a landed heavy.
 * see: how many steps late it sees. feint: per heavy, fol: after it a grab, a low (else it waits). ans: answers your feint with a light, with a jump or dash (else it keeps its guard).
 * tool: the hero's own away + S per step when it fits, and how often it waits behind its guard for yours.
 * cape: waits for the Matador's cape to drop, grabs him (else it has not noticed), and how many steps after the drop it swings.
 * ghost: the Calavera's presses while his ghost is out, steps apart from and to, and how often with an arrow. vsGhost: hits it, jumps or dashes past it, grabs it (else it guards).
 * ring: leaves a ring on the sand. airGrab: catches a jumper (Grapplers), or gets out of a Grappler's way in the air.
 * red: finisher after two lights that touched, dodges yours, feints its own. pun: hits back after blocking an S, a launcher. gArm: grabs an armoured swing. techF: breaks a grab out of a feint. swat: jumps a grab it sees. rest: steps it stands off after every attack sequence. */
const EASY_DMG_LOST = 0.6;
const AI_LEVELS = {
  easy:   { label: 'Easy',   atk: 0.02,  read: 0.15, hold: 0.15, parry: 0,    cgParry: 0,    cgHold: 0.35, tech: 0.1,  punish: 0.04, swat: 0,    grab: 0.015, feint: 0,   proj: 0.01,  dodge: 0.01,  chain: 0.5,  dmg: 0.7, sp: 0.01, mix: [0.75, 0.9, 1], hits: 2, rest: [45, 80], arrow: 0.1, plunge: 0.05, antiAir: 0,
    see: 24, fol: [0, 0], ans: [0, 0.05], red: [0, 0.25, 0], pun: [0.05, 0.1], gArm: 0, techF: 0.05, hs: 0, ring: 0.35, airGrab: 0, tool: [0.005, 0.3], cape: [0.45, 0.15, 10], ghost: [90, 140, 0], vsGhost: [0.5, 0.1, 0] },
  normal: { label: 'Normal', atk: 0.15,  read: 0.5,  hold: 0.3,  parry: 0.08, cgParry: 0.25, cgHold: 0.6,  tech: 0.3,  punish: 0.25, swat: 0.05, grab: 0.04, feint: 0.15, proj: 0.03,  dodge: 0.05,  chain: 0.78, dmg: 1, sp: 0.05, mix: [0.7, 0.82, 0.94], hits: 9, arrow: 0.35, plunge: 0.25, antiAir: 0.15,
    see: 16, fol: [0.35, 0.25], ans: [0.2, 0.2], red: [0.1, 0.6, 0], pun: [0.35, 0.5], gArm: 0.15, techF: 0.2, hs: 0.35, ring: 0.75, airGrab: 0.15, tool: [0.02, 0.6], cape: [0.45, 0.3, 5], ghost: [64, 100, 0.35], vsGhost: [0.4, 0.3, 0.05] },
  hard:   { label: 'Hard',   atk: 0.5,   read: 0.9,  hold: 0.4,  parry: 0.3,  cgParry: 0.5,  cgHold: 0.5,  tech: 0.65, punish: 0.7,  swat: 0.2,  grab: 0.1,  feint: 0.35, proj: 0.04,  dodge: 0.08,  chain: 0.9,  dmg: 1, sp: 0.05, mix: [0.84, 0.88, 0.97], hits: 9, arrow: 0.5, plunge: 0.35, antiAir: 0.35,
    see: 13, fol: [0.3, 0.3], ans: [0.3, 0.35], red: [0.2, 0.88, 0.33], pun: [0.8, 0.85], gArm: 0.4, techF: 0.4, hs: 0.75, habit: 1, ring: 0.95, airGrab: 0.4, tool: [0.03, 0.85], cape: [0.45, 0.5, 2], ghost: [54, 72, 0.6], vsGhost: [0.3, 0.45, 0.1] },
};

/* ----------------------------- tutorial -----------------------------
 * Guided practice fights against a dummy, in short courses. Each step waits until the player has done the thing n times.
 * Keep every line short enough for one row of the panel. {A} {S} {D} {F} are the light, heavy, grab and special buttons (key names on a
 * keyboard, button names on a phone), {<} {>} {^} {v} the arrow keys; anything else in braces is written on the cap as it is. */
const TUT_COURSES = {
  basics: { name: 'Basics', steps: [
    { k: 'move', t: 'Move', n: 1, d: 'Walk to the dummy with {<} {>}', dt: 'Walk to the dummy with the stick.' },
    { k: 'light', t: 'Light', n: 3, d: 'Press {A} and keep pressing to chain.' },
    { k: 'heavy', t: 'Heavy', n: 1, d: '{S} is slow, but it hits hard.' },
    { k: 'block', t: 'Block', n: 2, d: 'Hold the arrow that points away from the dummy.', dt: 'Hold the stick away from the dummy.' },
    { k: 'grab', t: 'Grab', n: 1, d: 'The dummy is blocking. Get close and press {D}' },
    { k: 'tech', t: 'Break free', n: 1, d: 'A red ! means a grab. When held, press {D}' },
    { k: 'red', t: 'Dodge', n: 2, d: 'Red cannot be blocked. At DODGE press {^} or tap {<} twice.', dt: 'Red cannot be blocked. At DODGE press {JUMP} or {DASH}' },
    { k: 'exec', t: 'Execute', n: 1, d: 'Land {S} as the last hit. Then walk up and press {D}' },
  ] },
  moves: { name: 'Moves', steps: [
    { k: 'arrow', t: 'Arrows change attacks', n: 1, d: 'Hold the arrow toward the dummy and press {A}', dt: 'Hold the stick toward the dummy and press {A}' },
    { k: 'duck', t: 'Duck', n: 1, d: 'Hold {v} and HIGH attacks miss you.', dt: 'Hold the stick down and HIGH attacks miss you.' },
    { k: 'over', t: 'Overhead', n: 1, d: 'Watch the marker. Block OVERHEAD standing up.' },
    { k: 'low', t: 'Low', n: 1, d: 'Block LOW crouching: hold {v} and away.', dt: 'Block LOW crouching: hold the stick down and away.' },
    { k: 'lows', t: 'Low poke', n: 1, d: 'Hold {v} and press {A} to hit a standing blocker.', dt: 'Stick down and {A} to hit a standing blocker.' },
    { k: 'tow', t: 'Charge', n: 1, d: 'Hold toward and press {S} to get in, even if they block.' },
    { k: 'away', t: 'Hero trick', n: 1, d: 'Hold away and press {S} for a trick only your hero has.' },
    { k: 'launch', t: 'Launcher', n: 2, d: 'Hold {v} and press {S} then keep pressing {A}', dt: 'Stick down and {S} then keep pressing {A}' },
    { k: 'air', t: 'Plunge', n: 1, d: 'Press {^} to jump, then {S} in the air.', dt: 'Press {JUMP} then {S} in the air.' },
    { k: 'airg', t: 'Air grab', n: 1, fac: 'grappler', d: 'When the dummy jumps, press {^} then {D} in the air.', dt: 'When the dummy jumps, press {JUMP} then {D}' },
  ] },
  mind: { name: 'Mind games', steps: [
    { k: 'parry', t: 'Parry', n: 1, d: 'Tap away once, just before the hit.' },
    { k: 'feint', t: 'Feint', n: 1, d: 'Press {S} then {D} to fake a heavy.' },
    { k: 'fgrab', t: 'Feint, then grab', n: 1, d: 'The dummy blocks. Press {S} {D} then {D} again.' },
    { k: 'flow', t: 'Feint, then low', n: 1, d: 'Press {S} {D} then hold {v} and press {A}', dt: 'Press {S} {D} then stick down and {A}' },
    { k: 'fin', t: 'Red finisher', n: 1, d: 'The dummy blocks. Beat it with {A} {A} then {S}' },
    { k: 'spc', t: 'Special finish', n: 1, d: 'Land {S} then press {F} at once.' },
  ] },
};
const tutSteps = () => TUT_COURSES[game.tut.course].steps.filter(S => !S.fac || S.fac === CHAR[game.players[0].c].fac);
/* the course picked on the hero screen. It moves on to the next one when a course is finished */
let tutCourse = TUT_COURSES[localStorage.getItem('sb_course')] ? localStorage.getItem('sb_course') : 'basics';
function setCourse(id) {
  tutCourse = id;
  localStorage.setItem('sb_course', id);
  for (const b of $('tutCourse').children) { b.classList.toggle('on', b.dataset.course === id); b.setAttribute('aria-pressed', b.dataset.course === id); }
}
function tutLeave() {
  const ids = Object.keys(TUT_COURSES), id = game.tut.course, next = ids[ids.indexOf(id) + 1];
  menuMode = 'tutorial';
  leaveGame('heroes');
  if (next) setCourse(next);
  menuMsg(TUT_COURSES[id].name + ' done. ' + (next ? `Next: ${TUT_COURSES[next].name}.` : 'Now fight the Easy CPU.'));
  focusStop(next ? $('tutorialBtn') : heroCard(selectedChar));
}

function startTutorial() {
  const foe = selectedChar === 'guanyu' ? 'lubu' : 'guanyu';
  createGame({ mode: 'practice', me: 0, chars: [selectedChar, foe], arena: 'dusk' });
  game.tut = { course: tutCourse, i: 0, c: 0, ok: 0, cd: 80, f: {}, exit: 0 };
  game.phase = PHASE.FIGHT; game.pt = FIGHT_BANNER + 1;
  /* no intro here, so line the press counters up by hand: an old key press must not fire at the first step */
  const p = game.players[0];
  p.ljc = localInput.jc; p.lac = localInput.ac; p.ldc = localInput.dc; p.lsc = localInput.sc | 0; p.luc = localInput.uc | 0; p.lgc = localInput.gc | 0;
  enterGame();
}

function tutCount(g) {
  const T = g.tut, S = tutSteps()[T.i];
  if (!S || T.ok > 0) return;
  T.c++;
  Sound.tone(700, 1000, 0.1, 'sine', 0.18);
  if (T.c >= S.n) { T.ok = S.k === 'exec' ? 0 : 60; if (S.k !== 'exec') Sound.tone(880, 1320, 0.25, 'sine', 0.22); }
}

function tutNext(g) {
  const T = g.tut;
  T.i++; T.c = 0; T.f = {}; T.cd = 70;
  if (T.i >= tutSteps().length) { T.i = tutSteps().length - 1; T.exit = 1; return; }
  const S = tutSteps()[T.i];
  if (S && S.k === 'exec') { const d = g.players[1]; d.hp = 14; }
}

/* called for every game event while the tutorial runs */
function tutEvent(ev) {
  const g = game, T = g.tut, S = tutSteps()[T.i];
  if (!S || T.ok > 0) return;
  const mv = g.players[0].mv, hit = ev.k === 'hit' && ev.t === 1;
  switch (S.k) {
    case 'light': if (hit && !HEAVY_MOVES.has(mv)) tutCount(g); break;
    case 'heavy': if (hit && HEAVY_MOVES.has(mv)) tutCount(g); break;
    case 'lows': if (hit && mv === 'lp') tutCount(g); break;
    case 'tow': if ((hit || ev.k === 'block' && ev.t === 1) && mv === 'fs') tutCount(g); break;
    case 'air': if ((hit || ev.k === 'block' && ev.t === 1) && mv === 'as') tutCount(g); break;
    case 'launch': if (hit && (T.c ? !ev.la && !g.players[1].g : ev.la)) tutCount(g); break; /* the launch, then one hit while they are up */
    case 'block': case 'over': case 'low': if ((ev.k === 'block' || ev.k === 'parry') && ev.t === 0) tutCount(g); break;
    case 'grab': if (ev.k === 'grab' && ev.p === 0) tutCount(g); break;
    case 'tech': if (ev.k === 'tech') tutCount(g); break;
    case 'red': if (ev.k === 'dodge' && ev.t === 0 && ev.red) tutCount(g); break;
    case 'parry': if (ev.k === 'parry' && ev.t === 0) tutCount(g); break;
    case 'feint': if (ev.k === 'feint' && ev.p === 0) tutCount(g); break;
    case 'fgrab': if (ev.k === 'grab' && ev.p === 0 && g.players[0].stl === 1) tutCount(g); break;
    case 'flow': if (hit && mv === 'lp' && g.players[0].ffl) tutCount(g); break;
    case 'fin': if (hit && mv === 'rd') tutCount(g); break;
    case 'spc': if ((hit && ev.sc) || (ev.k === 'ghost' && ev.c && ev.p === 0 && g.players[0].spc)) tutCount(g); break; /* the Calavera's special does not hit: his ghost rising counts */
    case 'airg': if (ev.k === 'grab' && ev.p === 0 && ev.m === 3) tutCount(g); break;
    case 'exec': if (ev.k === 'ko' && ev.t === 1) { T.c = 1; T.fin = 1; } break;
  }
}

/* runs the dummy and checks the steps that are about position rather than events */
function tutorialStep(g) {
  const T = g.tut, me = g.players[0], d = g.players[1], inp = g.inputs[1], S = tutSteps()[T.i];
  inp.l = inp.r = inp.b = inp.a = false;
  if (!S || g.phase !== PHASE.FIGHT) return;
  /* nobody can lose during the lessons; the dummy never tires and never uses its special */
  me.hp = me.maxHp; d.mp = 0; d.gd = GUARD_MAX; d.ex = 0;
  if (S.k !== 'exec') d.hp = d.maxHp;
  if (S.k === 'spc' && me.af < 0) me.mp = METER_MAX;
  if (T.ok > 0) { if (--T.ok === 0) tutNext(g); return; }
  if (T.cd > 0) T.cd--;
  const dist = Math.abs(me.x - d.x), dir = me.x >= d.x ? 1 : -1;
  const idle = d.af < 0 && d.hit <= 0 && d.g && d.st !== ST.GRAB && d.st !== ST.HELD && d.st !== ST.DOWN && d.df <= 0 && d.bs <= 0 && d.dz <= 0;
  const ready = me.st !== ST.HIT && me.st !== ST.DOWN && me.st !== ST.HELD;
  const close = range => { if (dist > range) { inp.l = dir < 0; inp.r = dir > 0; return false; } return true; };
  switch (S.k) {
    case 'move': if (dist < 110) tutCount(g); break;
    case 'arrow': case 'away': { /* it counts once the attack is really out */
      const want = S.k === 'arrow' ? 'fa' : 'bh';
      if (me.af >= 0 && me.mv === want && me.af >= firstActive(moveOf(me))) tutCount(g);
      break;
    }
    case 'block': case 'over': case 'low': case 'duck': case 'parry': case 'red':
      /* a high swing went over a crouching player */
      if (S.k === 'duck' && d.af >= 0 && d.mv === 'n' && d.af === moveOf(d).hits[0].to && me.cr && me.g && me.hit <= 0 && dist < 110) tutCount(g);
      if (idle && close(S.k === 'over' || S.k === 'red' ? 100 : 68) && T.cd <= 0 && ready) {
        startMove(d, { block: 'n2', parry: 'n2', over: 'n3', low: 'lp', duck: 'n', red: 'rd' }[S.k]);
        if (S.k === 'red') emit({ k: 'ember', p: 1 });
        emit({ k: 'sw', p: 1, c: d.c, kick: 0 });
        T.cd = 120;
      }
      break;
    case 'grab': /* the dummy turtles: crouch-blocking on the spot */
      if (idle) { inp.b = true; inp.l = dir > 0; inp.r = dir < 0; }
      break;
    case 'lows': case 'tow': case 'fgrab': case 'flow': case 'fin': /* it blocks standing up, but only once the player is near: it would walk away */
      if (dist < 190 && (me.af >= 0 || me.fw > 0 || d.bs > 0 || (me.st === ST.GRAB && me.gp === GP.REACH))) { inp.l = dir > 0; inp.r = dir < 0; }
      break;
    case 'airg': /* it hops on the spot */
      if (idle && T.cd <= 0) { inp.jc++; T.cd = 40; }
      break;
    case 'tech':
      if (idle && close(72) && T.cd <= 0 && ready && me.g && me.af < 0) { startGrab(d, me, false); T.cd = 160; }
      break;
  }
}

function tutSkip() {
  const g = game, T = g && g.tut;
  if (!T || T.ok > 0) return;
  if (T.i >= tutSteps().length - 1) T.exit = 1; else { T.ok = 1; }
}

/* phones: a tap on the right end of the panel skips the step */
function tutTap(x, y) {
  if (!game || !game.tut) return false;
  x = (x - view.ox) / view.scale; y = (y - view.oy) / view.scale;
  if (x < W / 2 + 170 || x > W / 2 + 310 || y < 100 || y > 204) return false;
  tutSkip();
  return true;
}

/* one row of text with key caps in it, written as {X}. Shrinks to fit maxW */
function drawKeyText(c, text, x, y, maxW) {
  const parts = text.split(/\s*(\{[^}]+\})\s*/).filter(Boolean).map(t => (t[0] === '{' ? { cap: t.slice(1, -1) } : { t }));
  const gap = 7;
  c.save();
  c.translate(x, y); c.textBaseline = 'middle';
  let w = -gap;
  for (const p of parts) {
    c.font = p.cap ? `800 18px ${HEAD}` : `600 20px ${HEAD}`;
    p.w = p.cap ? capWidth(c, p.cap) : c.measureText(p.t).width;
    w += p.w + gap;
  }
  const k = Math.min(1, maxW / w);
  c.scale(k, k);
  let at = 0;
  for (const p of parts) {
    if (p.cap) { c.font = `800 18px ${HEAD}`; drawCap(c, at, 0, p.w, p.cap); }
    else { c.font = `600 20px ${HEAD}`; c.textAlign = 'left'; c.fillStyle = '#f6ecd0'; c.fillText(p.t, at, 1); }
    at += p.w + gap;
  }
  c.restore();
  return w * k;
}

function drawTutorial(c) {
  const T = game.tut, N = tutSteps().length, S = tutSteps()[Math.min(T.i, N - 1)];
  const K = FINE_POINTER ? { A: 'A', S: 'S', D: 'D', F: 'F' } : { A: 'LIGHT', S: 'HEAVY', D: 'GRAB', F: 'SPECIAL' };
  const done = T.fin || game.phase === PHASE.KO;
  if (fx.exec > 0) T.exd = 1; /* they got the execution, so there is nothing left to say */
  if (game.phase === PHASE.KO && game.pt < 80) return; /* the K.O. banner has the screen */
  const text = done ? (T.exd ? '' : 'Finish with a heavy to set up an execution.')
    : (FINE_POINTER ? S.d : S.dt || S.d).replace(/\{([ASDF])\}/g, (m, k) => `{${K[k]}}`);
  const bw = 600, bx = (W - bw) / 2, by = 112, pad = 18, bh = text ? 82 : 52;
  c.save();
  c.fillStyle = 'rgba(23,17,14,0.9)'; c.fillRect(bx, by, bw, bh);
  c.fillStyle = '#d9ae3c'; c.fillRect(bx, by + bh - 3, bw, 3);
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.font = `italic 900 30px ${HEAD}`; c.fillStyle = '#f6ecd0';
  c.fillText((done ? TUT_COURSES[T.course].name + ' complete' : S.t).toUpperCase(), bx + pad, by + 35);
  if (!done) {
    c.textAlign = 'right'; c.font = `700 18px ${HEAD}`; c.fillStyle = '#d9ae3c';
    c.fillText(`${T.i + 1}/${N}`, bx + bw - pad, by + 31);
    /* progress on this step */
    for (let i = 0; i < S.n; i++) slantBox(c, bx + bw - pad - 64 - (S.n - 1 - i) * 22, by + 20, 18, 10, i < T.c ? '#d9ae3c' : 'rgba(246,236,208,0.2)');
  }
  const skip = !done, cap = FINE_POINTER ? 'ENTER' : 'TAP';
  if (text) drawKeyText(c, text, bx + pad, by + 59, bw - pad * 2 - (skip ? 106 : 0));
  if (skip) {
    c.textBaseline = 'middle'; c.textAlign = 'right'; c.font = `700 16px ${HEAD}`; c.fillStyle = '#d9ae3c';
    c.fillText('SKIP', bx + bw - pad, by + 60);
    const sw = c.measureText('SKIP').width;
    c.font = `800 15px ${HEAD}`;
    const cw = capWidth(c, cap);
    drawCap(c, bx + bw - pad - sw - 7 - cw, by + 59, cw, cap);
  }
  if (T.ok > 0) {
    c.globalAlpha = clamp(T.ok / 20, 0, 1);
    drawSlab(c, 'GOOD', W / 2, by + bh + 40, 56);
  }
  c.restore();
}

/* ----------------------------- 스토리 모드 -----------------------------
 * 웨이브: [[병졸종류, 수], ...]. boss.c는 영웅 id 또는 'elite'(이름 있는 적장). max는 동시에 화면에 있는 적 수.
 */
const STORIES = {
  liubei: {
    title: 'The Path of Benevolence', stages: [
      {
        name: 'Bandit Hunt', faction: 'yellow', max: 4,
        waves: [[['sword', 5]], [['sword', 3], ['pike', 3]]],
        boss: { c: 'zhangfei', hp: 1.8, with: [['sword', 2]] },
        intro: [['Twinblade', 'Bandits are ravaging the villages. Let us go protect the people!']],
        bossTalk: [['Howler', 'Hahaha! So you\'re the famous Twinblade? Taste my Serpent Pike first!'], ['Twinblade', 'Very well! I\'ll let my skill speak!']],
        outro: [['Howler', 'I lost! From today I\'ll call you elder brother!'], ['Twinblade', 'Let us save the people of the realm together, Howler!']],
      },
      {
        name: 'Battle of Iron Pass', faction: 'dong', max: 5,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 4], ['archer', 2], ['sword', 2]]],
        boss: { c: 'lubu', hp: 1.6, with: [['pike', 2], ['archer', 1]] },
        intro: [['Twinblade', 'The Black Legion is holding Iron Pass. Watch out for arrows!']],
        bossTalk: [['Juggernaut', 'No knight alive can match me, and no horse can match Shadowmane! Who dares stand before me!'], ['Twinblade', 'Unrivaled or not, I cannot back down!']],
        outro: [['Juggernaut', 'Hmph, that\'s enough for today.'], ['Twinblade', 'The pass is open! Allies, advance!']],
      },
      {
        name: 'Bloody Battle of Ashford', faction: 'wei', max: 6,
        waves: [[['sword', 4], ['pike', 3]], [['archer', 3], ['sword', 3], ['pike', 2]], [['pike', 4], ['archer', 3]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Twinblade', 'The Royal Army is marching on Ashford. We cannot retreat!']],
        bossTalk: [['Tactician', 'Twinblade, the only heroes in this realm are you and I. Come serve under me!'], ['Twinblade', 'I cannot follow a path of conquest that abandons the people!']],
        outro: [['Tactician', 'Hmph, I\'ll withdraw today. Next time will be different.'], ['Twinblade', 'With benevolence, I will set the world right!']],
      },
    ],
  },
  guanyu: {
    title: 'The Path of Loyalty', stages: [
      {
        name: 'Raven Pass', faction: 'dong', max: 4,
        waves: [[['sword', 4], ['pike', 2]], [['pike', 3], ['archer', 2], ['sword', 2]]],
        boss: { c: 'elite', name: 'Sir Garrick', hp: 1.6, with: [['sword', 2]] },
        intro: [['Reaver', 'I\'ll be back before the wine cools.']],
        bossTalk: [['Sir Garrick', 'A nameless archer dares to face me!'], ['Reaver', 'My war glaive will answer you.']],
        outro: [['Reaver', 'The wine is still warm.']],
      },
      {
        name: 'Battle of Whitehorse', faction: 'yuan', max: 5,
        waves: [[['sword', 3], ['archer', 3]], [['pike', 4], ['sword', 3]]],
        boss: { c: 'elite', name: 'Baron Voss', hp: 1.8, with: [['pike', 2], ['archer', 1]] },
        intro: [['Reaver', 'The Golden Host\'s fierce Baron Voss has besieged Whitehorse. I\'ll cut him down in one stroke.']],
        bossTalk: [['Baron Voss', 'Who dares block my way!']],
        outro: [['Reaver', 'With this, my debt to Tactician is repaid.']],
      },
      {
        name: 'Breaking the Five Passes', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 2]], [['archer', 4], ['sword', 3]], [['sword', 3], ['pike', 3], ['archer', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Reaver', 'On the road back to my brother, not even five passes will stop me.']],
        bossTalk: [['Tactician', 'Reaver, will you truly leave? Then prove it with your blade!'], ['Reaver', 'I won\'t forget your kindness, my lord. But I cannot betray my oath!']],
        outro: [['Tactician', '...Go. I cannot stop a man as righteous as you.'], ['Reaver', 'Brother, I\'m on my way!']],
      },
    ],
  },
  zhangfei: {
    title: 'The Path of the Hero', stages: [
      {
        name: 'Elmfield Meadows', faction: 'yellow', max: 4,
        waves: [[['sword', 5]], [['pike', 3], ['sword', 3]]],
        boss: { c: 'guanyu', hp: 1.7, with: [['sword', 2]] },
        intro: [['Howler', 'Bandit scum! The great Howler will take you on!']],
        bossTalk: [['Reaver', 'A man who relies on brute strength alone. Shall we test each other?'], ['Howler', 'Fine! Brace yourself, long-beard!']],
        outro: [['Reaver', 'What tremendous strength. Will you come with me to brother Twinblade?'], ['Howler', 'Haha! Fine, from today we\'re brothers!']],
      },
      {
        name: 'Defense of Ashford Castle', faction: 'yuan', max: 5,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 3], ['archer', 3], ['sword', 2]]],
        boss: { c: 'elite', name: 'Sir Aldric', hp: 1.8, with: [['sword', 2], ['archer', 1]] },
        intro: [['Howler', 'I was told to hold this castle, so not one of you gets in!']],
        bossTalk: [['Sir Aldric', 'So you\'re the one called Howler!'], ['Howler', 'That\'s right, I am Howler!']],
        outro: [['Howler', 'Hahaha! Who\'s next!']],
      },
      {
        name: 'Stonebridge', faction: 'wei', max: 6,
        waves: [[['sword', 4], ['pike', 3]], [['pike', 4], ['archer', 3]], [['sword', 4], ['archer', 3], ['pike', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['pike', 2], ['archer', 2]] },
        intro: [['Howler', 'I am Howler of the North! Who will fight me to the death!']],
        bossTalk: [['Tactician', 'That roar... it\'s Howler. I\'ll face him myself!']],
        outro: [['Tactician', 'Fall back! It may be one of Howler\'s traps!'], ['Howler', 'Hahaha! Tactician is turning tail!']],
      },
    ],
  },
  caocao: {
    title: 'The Path of the Conqueror', stages: [
      {
        name: 'Thornwood Purge', faction: 'yellow', max: 4,
        waves: [[['sword', 4], ['pike', 2]], [['sword', 3], ['pike', 2], ['archer', 2]]],
        boss: { c: 'elite', name: 'Bandit King', hp: 1.6, with: [['sword', 2]] },
        intro: [['Tactician', 'I am the one who will end this age of chaos. Sweep away the bandits first!']],
        bossTalk: [['Bandit King', 'The old kingdom is already dead!'], ['Tactician', 'I decide the will of heaven.']],
        outro: [['Tactician', 'A schemer for an age of chaos... a fine title.']],
      },
      {
        name: 'Assault on Ashford', faction: 'shu', max: 5,
        waves: [[['sword', 4], ['pike', 2]], [['archer', 3], ['pike', 3], ['sword', 2]]],
        boss: { c: 'zhangfei', hp: 1.9, with: [['sword', 2], ['archer', 1]] },
        intro: [['Tactician', 'Twinblade has taken Ashford. I won\'t give him a chance.']],
        bossTalk: [['Howler', 'Tactician, you dog! You dare set foot in my brother\'s castle!'], ['Tactician', 'How brave. Won\'t you put that bravery to use under me?']],
        outro: [['Howler', 'Ugh... next time I\'ll win for sure!'], ['Tactician', 'A general too good for Twinblade.']],
      },
      {
        name: 'Pursuit at Stonebridge', faction: 'shu', max: 6,
        waves: [[['sword', 4], ['pike', 3]], [['archer', 3], ['sword', 4]], [['pike', 4], ['archer', 3], ['sword', 2]]],
        boss: { c: 'zhaoyun', hp: 2.0, with: [['sword', 2], ['pike', 1]] },
        intro: [['Tactician', 'A lone general is riding through Twinblade\'s people, you say?']],
        bossTalk: [['Windlancer', 'I am Windlancer of Highcrest! Clear the way!'], ['Tactician', 'Such a magnificent general... I must make him mine!']],
        outro: [['Tactician', 'He got away. But having seen such a general is enough.']],
      },
    ],
  },
  zhaoyun: {
    title: 'The Path of Devotion', stages: [
      {
        name: 'Battle of Reed River', faction: 'yuan', max: 4,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 3], ['sword', 3]]],
        boss: { c: 'elite', name: 'Sir Aldric', hp: 1.6, with: [['sword', 2]] },
        intro: [['Windlancer', 'I must save Lord Edmund!']],
        bossTalk: [['Sir Aldric', 'How dare you, whelp!'], ['Windlancer', 'Windlancer of Highcrest is here!']],
        outro: [['Windlancer', 'General, are you unharmed!']],
      },
      {
        name: 'Lone Rider at Stonebridge', faction: 'wei', max: 6,
        waves: [[['sword', 5], ['pike', 2]], [['pike', 4], ['archer', 3]], [['sword', 4], ['archer', 2], ['pike', 3]]],
        boss: { c: 'elite', name: 'Sir Cedric', hp: 1.7, with: [['pike', 2], ['archer', 1]] },
        intro: [['Windlancer', 'I must find my lord\'s son. I\'ll break through an army of a million if I have to!']],
        bossTalk: [['Sir Cedric', 'Kneel before the Kingsblade!']],
        outro: [['Windlancer', 'I\'ve found the young prince! Now we head back!']],
      },
      {
        name: 'Escape from Stonebridge', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 3]], [['archer', 4], ['sword', 4]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Windlancer', 'With the young prince in my arms... I will make it back to my lord!']],
        bossTalk: [['Tactician', 'Your reputation is well earned! I\'ll test you myself!'], ['Windlancer', 'No one can block this road!']],
        outro: [['Tactician', 'Seven charges in and out... to think Twinblade has such a general.'], ['Windlancer', 'My lord! The young prince is safe!']],
      },
    ],
  },
  huangzhong: {
    title: 'The Path of the Veteran', stages: [
      {
        name: 'March on the Highlands', faction: 'wei', max: 4,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 3], ['archer', 3]]],
        boss: { c: 'elite', name: 'Captain Rolf', hp: 1.7, with: [['pike', 2], ['archer', 1]] },
        intro: [['Deadeye', 'I\'ll show you this old man can still draw a bow!']],
        bossTalk: [['Captain Rolf', 'A white-haired old general dares!'], ['Deadeye', 'I never miss. Take this!']],
        outro: [['Deadeye', 'Age is just a number. Next!']],
      },
      {
        name: 'Mount Draken', faction: 'wei', max: 5,
        waves: [[['sword', 4], ['pike', 2]], [['archer', 3], ['pike', 3], ['sword', 2]], [['pike', 4], ['archer', 2]]],
        boss: { c: 'elite', name: 'Lord Hadrian', hp: 1.85, with: [['sword', 2], ['archer', 1]] },
        intro: [['Deadeye', 'Lord Hadrian of Mount Draken... today I take your head and open the way to the Highlands!']],
        bossTalk: [['Lord Hadrian', 'An old relic stands before me!'], ['Deadeye', 'One arrow is enough!']],
        outro: [['Deadeye', 'Mount Draken is ours. My lord\'s great cause draws near!']],
      },
      {
        name: 'Showdown at the Grey River', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 3]], [['archer', 4], ['sword', 3]], [['sword', 4], ['pike', 3], ['archer', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Deadeye', 'The Royal Army blocks the Grey River. This bow will open the way!']],
        bossTalk: [['Tactician', 'Vigorous indeed for your age. I\'ll test you myself!'], ['Deadeye', 'For my lord, I will not back down!']],
        outro: [['Tactician', 'That bow... the finest archer in the realm.'], ['Deadeye', 'Let it be known the old general isn\'t finished yet!']],
      },
    ],
  },
  lubu: {
    title: 'The Path of the Unrivaled', stages: [
      {
        name: 'Three Heroes at Iron Pass', faction: 'yuan', max: 5,
        waves: [[['sword', 4], ['pike', 2]], [['pike', 3], ['archer', 2], ['sword', 3]]],
        boss: { c: 'zhangfei', hp: 1.8, with: [['sword', 2]] },
        intro: [['Juggernaut', 'A mere alliance changes nothing. Taste my halberd!']],
        bossTalk: [['Howler', 'You oath-breaking cur! Howler will take you on!'], ['Juggernaut', 'What a noisy one. Come at me!']],
        outro: [['Howler', 'Ugh... I can\'t fall before my brothers get here!'], ['Juggernaut', 'No one under heaven can match me!']],
      },
      {
        name: 'Seizing Ashford', faction: 'shu', max: 5,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 4], ['sword', 3]], [['archer', 3], ['pike', 3], ['sword', 2]]],
        boss: { c: 'liubei', hp: 1.9, with: [['sword', 2], ['archer', 1]] },
        intro: [['Juggernaut', 'Twinblade has left the castle unguarded. Ashford is mine!']],
        bossTalk: [['Twinblade', 'You repay kindness with betrayal, Juggernaut!'], ['Juggernaut', 'What use is kindness in an age of chaos!']],
        outro: [['Twinblade', '...I withdraw today, but the people will never follow you.'], ['Juggernaut', 'Ashford is mine now!']],
      },
      {
        name: 'Showdown at Blackmoor Keep', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 3]], [['archer', 4], ['sword', 3]], [['sword', 4], ['pike', 3], ['archer', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Juggernaut', 'The Royal Army has surrounded Blackmoor Keep. I fight to the end!']],
        bossTalk: [['Tactician', 'Juggernaut, your valor is a waste, but this is the end.'], ['Juggernaut', 'You think the unrivaled Juggernaut falls so easily!']],
        outro: [['Tactician', '...Such valor. Truly unrivaled under heaven.'], ['Juggernaut', 'Blackmoor Keep will not fall!']],
      },
    ],
  },
};
const STORY_KEY = 'sb_story_v1';
const STORY_HP_MUL = 2.0, STORY_BOSS_HP = 0.75, STORY_BOSS_DMG = 0.75;
const MAX_ENGAGED = 2;

function storyProgress() {
  try { return JSON.parse(localStorage.getItem(STORY_KEY)) || {}; } catch (e) { return {}; }
}

function saveStoryClear(c, idx, rec) {
  const all = storyProgress();
  const e = all[c] || { cleared: 0, best: {} };
  e.cleared = Math.max(e.cleared, idx + 1);
  const b = e.best[idx];
  if (!b || rec.time < b.time) e.best[idx] = rec;
  all[c] = e;
  try { localStorage.setItem(STORY_KEY, JSON.stringify(all)); } catch (err) { /* 저장 불가 */ }
}

const storyFoes = () => game.players.filter(p => p.idx !== 0 && p.st !== ST.KO && !p.gone);

function startStory(charId, stageIdx) {
  const sid = storyIdOf(charId);
  const st = STORIES[sid].stages[stageIdx];
  const hc = false;
  game = {
    mode: 'story', me: 0, code: '', handicap: hc,
    players: [], phase: PHASE.FIGHT, pt: 0, round: 1, frame: 0, hitstop: 0, winner: -1,
    inputs: [newInput()], pending: [], lastF: -1, seen: new Set(), ai: null, lastRecv: performance.now(),
    projs: [], items: [],
    story: {
      c: charId, sid, idx: stageIdx, st, wave: -1, queue: [], spawnT: 0, side: 1, kills: 0, time: 0, dmgTaken: 0,
      phase: 'talk', phaseT: 0, talk: null, nextIdx: 1, boss: null, bossSpawned: false, banner: null, engaged: new Set(),
    },
  };
  const me = makePlayer(0, charId, hc);
  me.maxHp = me.hp = me.hpLag = Math.round(me.maxHp * STORY_HP_MUL);
  me.x = me.rx = W * 0.35; me.z = me.rz = 0;
  game.players.push(me);
  enterGame();
  storyTalk(st.intro, () => nextWave());
}

/* ----------------------------- 서바이벌 모드 -----------------------------
 * 쓰러질 때까지 끝없는 전쟁. 구간 클리어 → 즉시 다음 테마·웨이브. 주막/중간 회복 없음.
 * 점수 = 격파 점수 × 콤보 배율(연속 타격 50회에서 최대 ×2) + 웨이브 보너스.
 */
const SURV_POINTS = { sword: 100, pike: 120, archer: 150, elite: 400 };
const SURV_BOSS_POINTS = 1500;
const SURV_FACTIONS = ['yellow', 'dong', 'yuan', 'wei', 'shu'];
const COMBO_KEEP = 150;
const SURV_HP_MUL = 2.5;
/* Every arena a match can be fought in, for menus to read: id, name, place (id) and placeName. `th` holds its colours.
 * Each place (the colosseum, the harbour ...) adds its own arenas with addPlace, further down with the background code. */
const ARENAS = [];
const PLACES = Object.create(null);
function addPlace(pl) {
  PLACES[pl.id] = pl;
  for (const th of pl.arenas) ARENAS.push({ id: th.id, name: th.title, place: pl.id, placeName: pl.name, th });
}
/* The colosseum at four times of day (the ids are the old stage ids). */
const JOURNEY_THEMES = [
  { id: 'dusk', title: 'High Noon', sky: ['#6fa9de', '#d9edf8'], sun: [0.8, 62, 26, '#fff6cf', 'rgba(255,246,207,0.4)'],
    stone: ['#f1e6cd', '#dccba8', '#b9a47f'], shade: 'rgba(92,70,44,', sand: ['#e8d3a2', '#d2b278'], haze: 'rgba(255,255,255,0.06)' },
  { id: 'gate', title: 'Golden Hour', sky: ['#e9a04a', '#fbe6b8'], sun: [0.18, 128, 38, '#fff0b8', 'rgba(255,214,120,0.45)'],
    stone: ['#f3dcae', '#deba83', '#b58d59'], shade: 'rgba(110,66,30,', sand: ['#ebc98c', '#cf9f60'], haze: 'rgba(255,190,90,0.1)' },
  { id: 'market', title: 'Blood Sunset', sky: ['#6e2b3c', '#f39a52'], sun: [0.5, 150, 50, '#ffd38a', 'rgba(255,140,70,0.5)'],
    stone: ['#ecc09a', '#cd9670', '#96604a'], shade: 'rgba(90,30,26,', sand: ['#e4b684', '#c58a5e'], haze: 'rgba(200,60,40,0.08)' },
  { id: 'night', title: 'Torchlight', sky: ['#0d1430', '#34406e'], sun: [0.74, 70, 20, '#eef2ff', 'rgba(210,220,255,0.28)'],
    stone: ['#d2cabb', '#a39da2', '#5f6078'], shade: 'rgba(20,24,50,', sand: ['#d4c9b2', '#ad9f88'], crowd: 0.85, night: true, haze: 'rgba(40,50,110,0.08)' },
];
/* which arena a match is fought in: both players of an online room get the same one from the room code */
function arenaFor(opts) {
  if (opts && opts.arena && ARENAS.some(a => a.id === opts.arena)) return opts.arena;
  const code = (opts && opts.code) || '';
  let n = (Math.random() * ARENAS.length) | 0;
  if (code) { n = 0; for (const ch of code) n = (n * 31 + ch.charCodeAt(0)) >>> 0; }
  return ARENAS[n % ARENAS.length].id;
}
function setArena(id) {
  bgThemeId = ARENAS.some(a => a.id === id) ? id : 'dusk';
  buildBackground();
}
let bgThemeId = 'dusk';
const bgThemeCanvases = Object.create(null);
let paperGrain = null;

function startSurvival(charId) {
  const hc = false;
  game = {
    mode: 'story', me: 0, code: '', handicap: hc,
    players: [], phase: PHASE.FIGHT, pt: 0, round: 1, frame: 0, hitstop: 0, winner: -1,
    inputs: [newInput()], pending: [], lastF: -1, seen: new Set(), ai: null, lastRecv: performance.now(),
    projs: [], items: [],
    story: {
      survival: true, c: charId, idx: 0, st: { name: 'Survival', faction: 'yellow', max: 4, waves: [] },
      wave: -1, queue: [], spawnT: 0, side: 1, kills: 0, time: 0, dmgTaken: 0,
      phase: 'fight', phaseT: 0, talk: null, nextIdx: 1, boss: null, bossSpawned: false, banner: null, engaged: new Set(),
      score: 0, combo: 0, comboT: 0, maxCombo: 0, hpMul: 1, dmgMul: 1, maxEngaged: MAX_ENGAGED,
      theme: 0, journey: 0, gateX: W * 0.72,
    },
  };
  const me = makePlayer(0, charId, hc);
  me.maxHp = me.hp = me.hpLag = Math.round(me.maxHp * SURV_HP_MUL);
  me.x = me.rx = W * 0.32; me.z = me.rz = 0;
  game.players.push(me);
  preloadJourneyThemes();
  setJourneyTheme(0, true);
  enterGame();
  nextSurvivalWave();
}

function setJourneyTheme(idx, rebuild) {
  const S = game && game.story;
  const t = JOURNEY_THEMES[((idx % JOURNEY_THEMES.length) + JOURNEY_THEMES.length) % JOURNEY_THEMES.length];
  if (S) S.theme = ((idx % JOURNEY_THEMES.length) + JOURNEY_THEMES.length) % JOURNEY_THEMES.length;
  bgThemeId = t.id;
  if (rebuild !== false) buildBackground();
  return t;
}

/* 구간 클리어 → 즉시 다음 전쟁 (휴식/주막 없음) */
function completeSurvivalSegment() {
  const g = game, S = g.story, me = g.players[0];
  g.hitstop = 0;
  S.journey++;
  S.phase = 'fight';
  spawnLoot(Math.random() < 0.5 ? 'carrot' : 'bun', clamp(me.x + 80, 40, W - 40), me.z || 0);
  if (Math.random() < 0.08) spawnLoot('horse', clamp(me.x + 140, 60, W - 60), (me.z || 0) + 10, { stam: 80 });
  emit({ k: 'score', x: r1(me.x), y: r1(me.y - 140), d: 50, wave: 1 });
  S.score += 50;
  const nextTheme = (S.theme + 1) % JOURNEY_THEMES.length;
  setJourneyTheme(nextTheme, true);
  nextSurvivalWave();
}

function nextSurvivalWave() {
  const g = game, S = g.story;
  S.wave++;
  const n = S.wave + 1;
  S.phase = 'fight';
  if (n > 1) {
    const bonus = (n - 1) * 100;
    S.score += bonus;
    emit({ k: 'score', x: r1(g.players[0].x), y: r1(g.players[0].y - 150), d: bonus, wave: 1 });
  }
  S.st.faction = SURV_FACTIONS[(n - 1) % SURV_FACTIONS.length];
  S.st.max = Math.min(8, 4 + Math.floor(n / 3));
  S.maxEngaged = Math.min(3, MAX_ENGAGED + Math.floor(n / 8));
  S.hpMul = 1 + 0.05 * (n - 1);
  S.dmgMul = Math.min(2, 1 + 0.035 * (n - 1));
  const total = Math.min(24, Math.round(4 + n * 1.2));
  const archers = Math.floor(total * Math.min(0.35, 0.1 + n * 0.02));
  const elites = n >= 4 ? Math.min(4, Math.floor((n - 1) / 3)) : 0;
  const pikes = Math.floor((total - archers - elites) * 0.4);
  const swords = Math.max(0, total - archers - elites - pikes);
  const queue = [];
  const push = (t, k) => { for (let i = 0; i < k; i++) queue.push(t); };
  push('sword', swords); push('pike', pikes); push('archer', archers); push('elite', elites);
  for (let i = queue.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [queue[i], queue[j]] = [queue[j], queue[i]]; }
  S.queue = queue; S.spawnT = 40;
  if (n % 5 === 0) {
    const pool = CHARACTERS.filter(h => h.id !== S.c);
    const c = pool[(Math.random() * pool.length) | 0].id;
    const e = spawnEnemy(c, { isBoss: true, dmgMul: STORY_BOSS_DMG * S.dmgMul });
    e.maxHp = e.hp = e.hpLag = Math.round(BASE_HP * CHAR[c].hp * (1.3 + 0.15 * (n / 5)) * STORY_BOSS_HP);
    e.mp = 30; e.grunt = false; e.noGuard = false;
    S.boss = e;
    S.queue = queue.slice(0, Math.ceil(queue.length / 2));
    storyBanner(`Wave ${n} · Enemy captain appears!`, CHAR[c].name, '#e0463a');
  } else {
    const th = JOURNEY_THEMES[S.theme || 0];
    storyBanner(`Stage ${n}`, S.survival ? `${th.title} · ${FACTIONS[S.st.faction].name} ×${total}` : `${FACTIONS[S.st.faction].name} ×${total}`);
  }
}

function survivalScore(def) {
  const S = game.story;
  const base = def === S.boss ? SURV_BOSS_POINTS : SURV_POINTS[def.c] || 100;
  const pts = Math.round(base * (1 + Math.min(1, S.combo / 50)));
  S.score += pts;
  emit({ k: 'score', x: r1(def.x), y: r1(def.y - 120), d: pts });
}

function survivalComboHit() {
  const S = game.story;
  S.combo++; S.comboT = COMBO_KEEP;
  S.maxCombo = Math.max(S.maxCombo, S.combo);
}

/* 랭킹: 이 기기(localStorage)는 항상 저장한다. RANK_DB_URL에 Firebase Realtime Database 주소를 넣으면 전체 랭킹도 함께 쓴다. */
const RANK_DB_URL = '';
const RANK_KEY = 'sb_rank_v1';
const RANK_SIZE = 10;

const cleanName = s => (String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10) || 'Nameless');
const validRec = r => r && typeof r.name === 'string' && Number.isFinite(r.score) && Number.isFinite(r.ts);

const Rank = {
  all() { try { return JSON.parse(localStorage.getItem(RANK_KEY)) || {}; } catch (e) { return {}; } },
  local(c) { return (this.all()[c] || []).filter(validRec); },
  addLocal(c, rec) {
    const all = this.all();
    const list = (all[c] || []).filter(validRec);
    list.push(rec);
    list.sort((a, b) => b.score - a.score || a.ts - b.ts);
    all[c] = list.slice(0, RANK_SIZE);
    try { localStorage.setItem(RANK_KEY, JSON.stringify(all)); } catch (e) { /* 저장 불가 */ }
    const pos = all[c].indexOf(rec);
    return pos >= 0 ? pos + 1 : 0;
  },
  async push(c, rec) {
    if (!RANK_DB_URL) return false;
    try {
      const res = await fetch(`${RANK_DB_URL}/survival/${c}.json`, { method: 'POST', body: JSON.stringify(rec) });
      return res.ok;
    } catch (e) { return false; }
  },
  async global(c) {
    if (!RANK_DB_URL) return null;
    try {
      const res = await fetch(`${RANK_DB_URL}/survival/${c}.json?orderBy=%22score%22&limitToLast=${RANK_SIZE}`);
      if (!res.ok) return null;
      const data = await res.json();
      return Object.values(data || {}).filter(validRec).sort((a, b) => b.score - a.score).slice(0, RANK_SIZE);
    } catch (e) { return null; }
  },
};

function storyBanner(text, sub, col = PAPER_LIGHT) {
  game.story.banner = { text, sub, col, t0: game.frame };
}

function nextWave() {
  const g = game, S = g.story;
  S.wave++;
  S.phase = 'fight';
  const queue = [];
  for (const [type, n] of S.st.waves[S.wave]) for (let i = 0; i < n; i++) queue.push(type);
  for (let i = queue.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [queue[i], queue[j]] = [queue[j], queue[i]]; }
  S.queue = queue; S.spawnT = 30;
  const me = g.players[0];
  if (S.wave > 0) storyHeal(0.2);
  storyBanner(`Wave ${S.wave + 1}`, FACTIONS[S.st.faction].name);
}

function storyHeal(frac) {
  const me = game.players[0];
  const heal = Math.min(me.maxHp - me.hp, Math.round(me.maxHp * frac));
  if (heal <= 0) return;
  me.hp += heal;
  emit({ k: 'heal', x: r1(me.x), y: r1(me.y - 130), d: heal });
}

function spawnEnemy(type, opts = {}) {
  const g = game, S = g.story, me = g.players[0];
  S.side = -S.side;
  let x = S.side > 0 ? W - 30 : 30;
  if (Math.abs(x - me.x) < 140) x = W - x;
  const e = makePlayer(S.nextIdx++, type, false);
  const ch = CHAR[type], fac = FACTIONS[S.st.faction];
  e.x = e.rx = x; e.z = e.rz = clamp((me.z || 0) + ((S.nextIdx % 5) - 2) * 16 + (Math.random() * 20 - 10), Z_MIN, Z_MAX); e.f = x > me.x ? -1 : 1;
  e.inp = newInput();
  e.ai = { t: 0, mode: 'approach', cd: 30 + Math.random() * 50 };
  e.inv = 20;
  if (ch.soldier) {
    e.body = fac.body; e.helm = fac.helm; e.band = fac.band;
    e.grunt = !ch.elite;
    e.noGuard = !ch.elite;
    if (S.survival) { e.maxHp = e.hp = e.hpLag = Math.round(e.maxHp * S.hpMul); e.dmgMul = S.dmgMul; }
  }
  Object.assign(e, opts);
  g.players.push(e);
  return e;
}

function spawnBoss() {
  const S = game.story, b = S.st.boss;
  const e = spawnEnemy(b.c, { isBoss: true, bossName: b.name, dmgMul: STORY_BOSS_DMG });
  e.maxHp = e.hp = e.hpLag = Math.round(e.maxHp * b.hp * STORY_BOSS_HP);
  storyHeal(0.3);
  e.mp = 30;
  e.grunt = false; e.noGuard = false;
  S.boss = e;
  const queue = [];
  for (const [type, n] of b.with || []) for (let i = 0; i < n; i++) queue.push(type);
  S.queue = queue; S.spawnT = 120;
  const name = fighterName(e);
  storyBanner('Enemy captain appears!', name.name, '#e0463a');
}

function fighterName(p) {
  const ch = CHAR[p.c];
  return { name: p.bossName || ch.name };
}

function storyTalk(lines, done) {
  const S = game.story;
  S.phase = 'talk';
  S.talk = { lines: lines || [], i: 0, done };
  showTalkLine();
}

function showTalkLine() {
  const S = game && game.story;
  if (!S || !S.talk) return;
  const line = S.talk.lines[S.talk.i];
  if (!line) {
    const done = S.talk.done;
    S.talk = null;
    $('talk').classList.add('hidden');
    if (done) done();
    return;
  }
  $('talkName').textContent = line[0];
  $('talkText').textContent = line[1];
  $('talk').classList.remove('hidden');
}

function advanceTalk() {
  const S = game && game.story;
  if (!S || !S.talk) return;
  S.talk.i++;
  showTalkLine();
}

function onStoryKO(def, att) {
  const g = game, S = g.story;
  if (def.idx === 0) {
    S.phase = 'fail'; S.phaseT = 0; g.hitstop = 16;
    emit({ k: 'ko', t: 0 });
    return;
  }
  S.kills++;
  emit({ k: def === S.boss ? 'ko' : 'gko', x: r1(def.x), y: r1(def.y - 60), t: def.idx });
  if (S.survival) dropSurvivalLoot(def);
  else if (def.grunt && Math.random() < 0.15) spawnLoot('bun', def.x, def.z);
  if (S.survival) {
    survivalScore(def);
    if (def === S.boss) { S.boss = null; g.hitstop = 16; }
    return;
  }
  if (def === S.boss) {
    S.phase = 'clear'; S.phaseT = 0; g.hitstop = 20;
    for (const e of storyFoes()) e.flee = true;
  }
}

function storyStep() {
  const g = game, S = g.story;
  g.frame++;
  if (S.phase === 'talk' || S.phase === 'result') return;
  if (g.hitstop > 0) { g.hitstop--; return; }
  g.pt++;
  const me = g.players[0];
  const fighting = S.phase === 'fight' && me.st !== ST.KO;
  if (fighting) S.time++;
  if (S.comboT > 0 && --S.comboT === 0) S.combo = 0;

  if (S.phase === 'fight' && S.queue.length && storyFoes().length < S.st.max && --S.spawnT <= 0) {
    spawnEnemy(S.queue.shift());
    S.spawnT = 45;
  }
  if (g.frame % 20 === 0) {
    const melee = storyFoes().filter(e => e.grunt && e.c !== 'archer' && !e.flee);
    melee.sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x));
    S.engaged = new Set(melee.slice(0, S.maxEngaged || MAX_ENGAGED).map(e => e.idx));
  }

  const enemies = g.players.filter(p => p.idx !== 0);
  for (const e of enemies) enemyAI(e, me, fighting);

  const foes = storyFoes();
  let target = null, best = Infinity;
  for (const e of foes) { const d = Math.abs(e.x - me.x) + (e.flee ? 1000 : 0); if (d < best) { best = d; target = e; } }
  const hpBefore = me.hp;
  updatePlayer(me, g.inputs[0], target || { x: me.x + me.f * 400, y: me.y, st: ST.IDLE }, fighting);
  for (const e of enemies) updatePlayer(e, e.inp, me, fighting || !!e.flee);

  for (const e of enemies) separate(me, e);
  for (let i = 0; i < enemies.length; i++) for (let j = i + 1; j < enemies.length; j++) separateSoft(enemies[i], enemies[j]);

  if (S.phase === 'fight') {
    for (const e of enemies) {
      if (e.gone) continue;
      checkHits(me, e);
      if (me.st !== ST.KO) checkHits(e, me);
    }
    checkMountCharge(me, enemies);
  }
  updateProjs();
  updateItems(me);
  if (me.hp < hpBefore) S.dmgTaken += hpBefore - me.hp;
  for (const p of g.players) storePrevSeg(p);
  g.players = g.players.filter(p => p.idx === 0 || !(p.gone || (p.st === ST.KO && p.kt > 70)));

  if (S.phase === 'fight' && !S.queue.length && storyFoes().length === 0) {
    if (S.survival) completeSurvivalSegment();
    else if (S.wave < S.st.waves.length - 1) nextWave();
    else if (!S.bossSpawned) {
      S.bossSpawned = true;
      spawnBoss();
      storyTalk(S.st.bossTalk, () => { S.phase = 'fight'; });
    }
  }
  if (S.phase === 'clear' || S.phase === 'fail') {
    S.phaseT++;
    if (S.phaseT === 130) {
      if (S.survival) showSurvivalResult();
      else if (S.phase === 'clear') storyTalk(S.st.outro, () => showStoryResult(true));
      else showStoryResult(false);
    }
  }
  g.pending.length = 0;
}

function separateSoft(a, b) {
  if (a.st === ST.KO || b.st === ST.KO || Math.abs(a.y - b.y) >= 90) return;
  if (Math.abs((a.z || 0) - (b.z || 0)) >= Z_HIT) return;
  const dx = b.x - a.x, dz = (b.z || 0) - (a.z || 0), min = 24;
  const dist = Math.hypot(dx, dz);
  if (dist >= min || dist < 0.001) return;
  const push = (min - dist) / 4, nx = dx / dist, nz = dz / dist;
  a.x = clamp(a.x - nx * push, 24, W - 24);
  b.x = clamp(b.x + nx * push, 24, W - 24);
  a.z = clamp((a.z || 0) - nz * push, Z_MIN, Z_MAX);
  b.z = clamp((b.z || 0) + nz * push, Z_MIN, Z_MAX);
}

function enemyAI(e, me, fighting) {
  const inp = e.inp;
  inp.l = inp.r = inp.f = inp.b = inp.a = false;
  if (e.st === ST.KO || !fighting && !e.flee) return;
  const dx = me.x - e.x, dz = (me.z || 0) - (e.z || 0);
  const adx = Math.abs(dx), adz = Math.abs(dz), dir = dx >= 0 ? 1 : -1;
  const dist = Math.hypot(dx, dz);
  if (e.flee) {
    const out = e.x < W / 2 ? -1 : 1;
    inp.l = out < 0; inp.r = out > 0;
    if (e.x <= 26 || e.x >= W - 26) e.gone = true;
    return;
  }
  if (e.isBoss || !e.grunt) { updateAI(e.ai, e, me, inp); return; }
  if (e.ai.cd > 0) e.ai.cd--;
  let mv = 0, mz = 0;
  if (adz > 22) mz = dz > 0 ? 1 : -1;
  if (e.c === 'archer') {
    const wallBehind = (dir > 0 && e.x < 60) || (dir < 0 && e.x > W - 60);
    if (adx < 170 && !wallBehind) mv = -dir;
    else if (adx > 470) mv = dir;
    if (e.af < 0 && e.ai.cd <= 0 && dist > 90 && dist < 560 && Math.abs(me.y - e.y) < 60) { inp.ac++; e.ai.cd = 80 + Math.random() * 70; }
  } else if (game.story.engaged.has(e.idx)) {
    const range = AI_RANGE[e.c];
    if (dist > range * 0.8) { mv = dir; if (adz > 14) mz = dz > 0 ? 1 : -1; }
    else if (e.af < 0 && e.ai.cd <= 0 && Math.abs(me.y - e.y) < 70 && adz < Z_HIT) { inp.ac++; e.ai.cd = 55 + Math.random() * 50; }
  } else {
    const want = 190 + (e.idx % 3) * 35;
    if (adx < want - 30) mv = -dir;
    else if (adx > want + 40) mv = dir;
    const lane = ((e.idx * 37) % 5 - 2) * 18;
    const wantZ = clamp((me.z || 0) + lane, Z_MIN, Z_MAX);
    if (Math.abs((e.z || 0) - wantZ) > 12) mz = (e.z || 0) < wantZ ? 1 : -1;
  }
  inp.l = mv < 0; inp.r = mv > 0;
  inp.f = mz < 0; inp.b = mz > 0;
}

function fireArrow(p, opts) {
  if (!game.projs) return;
  const o = opts || {};
  const spd = o.speed ?? 9.5, dmg = o.dmg ?? 5, life = o.life ?? 150, vy = o.vy ?? -0.5;
  if (o.down) {
    /* from the air, at whoever stands below: never flatter than 45 degrees. Block it standing, like any plunge */
    const t = game.players[1 - p.idx], y = p.y - 58;
    if (t.x !== p.x && Math.abs(t.x - p.x) < 90) p.f = t.x > p.x ? 1 : -1;
    const k = clamp(((t.x - p.x) * p.f - 20) / Math.max(20, t.y - 55 - y), 0.15, 1), n = spd / Math.hypot(k, 1);
    game.projs.push({ kind: 'arrow', x: p.x + p.f * 20, y, z: 0, vx: p.f * k * n, vy: n, owner: p, dmg, life, over: 1, stun: 0, sig: 0, sp: p.mv === 's' ? 1 : 0 });
    p.vy = -4; p.vx = -p.f * 2;
    emit({ k: 'shoot', p: p.idx });
    return;
  }
  game.projs.push({
    kind: o.kind || 'arrow', x: p.x + p.f * 34, y: p.y - 96, z: p.z || 0,
    vx: p.f * spd, vy, owner: p, dmg, life, an: p.mv === 'dl' || p.mv === 'dh' ? p.an : null,
    stun: p.af >= 0 && fireFrames(moveOf(p)).length > 1 ? 24 : 0, sig: p.mv === 'bh' ? 1 : 0, light: p.mv === 'c3' || p.mv === 'dl' ? 1 : 0, sp: p.mv === 's' ? 1 : 0, /* sp: part of a special, so a cape does not stop it */
  });
  emit({ k: 'shoot', p: p.idx });
}

function tossJar(p, o) {
  if (!game.projs) return;
  game.projs.push({ kind: 'jar', x: p.x + p.f * 20, y: p.y - 112, z: p.z || 0, vx: p.f * o.vx, vy: o.vy, owner: p, dmg: o.dmg, life: 140, lv: 'o' });
  emit({ k: 'toss', p: p.idx });
}

/* A call to the stands. The mark stays where the opponent stood; x is the mark, y where it comes from: the archers' place
 * on the wall, or for the stone the side it flies to. Both screens draw ring, arrows and stone from x, y and life */
function callCrowd(p, opp, C) {
  if (p.fin || opp.fin) return;
  const d = opp.x >= p.x ? 1 : -1, x = clamp(opp.x, 24, W - 24), gap = Math.abs(opp.x - p.x);
  /* the archers stand where neither fighter hides them */
  const back = gap > 230 ? gap / 2 : gap + 120, from = x - d * back;
  if (C.kind === 'volley') p.ccd = C.life + 60;
  game.projs.push({ kind: C.kind, x, y: C.kind === 'stone' ? d : from > 70 && from < W - 70 ? from : x + d * 170, z: 0, vx: 0, vy: 0, owner: p, dmg: C.dmg, half: C.half, life: C.life, age: 0, an: p.an, spc: p.spc });
  emit({ k: 'call', p: p.idx, v: C.kind === 'stone' ? 1 : 0 });
  if (C.kind === 'stone' && !(p.spc && opp.st === ST.HIT)) emit({ k: 'flash', p: p.idx });
}

/* arrows or the stone come down on their mark. Nobody who is held, lying down or slipping away is hit */
function landCall(a, t) {
  a.age++;
  const stone = a.kind === 'stone', inside = Math.abs(t.x - a.x) <= a.half;
  /* a swing in the ring just before they land knocks the arrows away */
  if (!stone && a.life <= 5 && inside && activeCutSegs(t)) a.cut = 1;
  if (a.life > 0) return;
  a.dead = true;
  emit({ k: stone ? 'crater' : 'arrows', x: r1(a.x) });
  if (!inside || t.st === ST.KO || t.st === ST.DOWN || t.st === ST.HELD) return;
  if (stone && (t.rdz === a.an || !t.g)) {
    if (t.st === ST.HIT) return;
    emit({ k: 'dodge', x: r1(t.x), y: r1(t.y - 130), t: t.idx, red: 1 });
    if (t.rdz === a.an) sigGain(t, 'dodge');
    return;
  }
  if (t.inv > 0) return;
  const pt = { x: t.x, y: t.y - 90 };
  if (a.cut) { emit({ k: 'deflect', x: r1(pt.x), y: r1(pt.y) }); return; }
  const h = { dmg: a.dmg, kb: stone ? 6 : 2, up: 2, proj: 1, hv: true, call: a.kind, spc: a.spc, trip: stone };
  /* arrows from above can be blocked whichever way the fighter looks, standing or crouching */
  if (!stone && !t.noGuard && t.g && t.af < 0 && t.df <= 0 && t.hit <= 0 && !(t.tl > 0) && (t.st === ST.BLOCK || t.backT > 0)) { block(a.owner, t, h, pt); return; }
  damage(a.owner, t, h, pt);
  sigGain(a.owner, 'shot');
}

/* the Enforcer's slapshot: a puck that slides along the ground. It hits LOW, and a jump clears it. */
function slapPuck(p, o) {
  if (!game.projs) return;
  game.projs.push({ kind: 'puck', x: p.x + p.f * 52, y: p.y - 5, z: p.z || 0, vx: p.f * o.speed, vy: 0, owner: p, dmg: o.dmg, life: o.life, lv: 'l' });
  emit({ k: 'puckfx', p: p.idx, x: r1(p.x + p.f * 60) });
}

const isFoe = (a, b) => (game.mode === 'story' ? (a.idx === 0) !== (b.idx === 0) : a !== b);

function activeCutSegs(t) {
  if (t.af < 0 || t.st !== ST.ATK) return null;
  const active = moveOf(t).hits.filter(h => t.af >= h.from && t.af <= h.to);
  if (!active.length) return null;
  const pose = computePose(t, 0);
  return active.map(h => bladeSeg(t, pose, h.arm));
}

/* a shot is gone after the first fighter it meets, and can be struck down with a weapon */
function updateProjs() {
  const g = game;
  if (!g.projs || !g.projs.length) return;
  const over = !g.story && g.players.some(p => p.fin); /* the round is decided: nothing in the air hurts anybody any more */
  for (const a of g.projs) {
    if (a.dead) continue;
    if (a.half) { a.life--; if (over) a.dead = true; else landCall(a, g.players[1 - a.owner.idx]); continue; }
    a.x += a.vx; a.y += a.vy; a.life--;
    if (a.kind === 'arrow' || a.kind === 'dart') a.vy += 0.03;
    if (a.kind === 'dart' && a.life <= DART_DROP) { a.vy += 1.1; if (a.y > GROUND) a.dead = true; continue; }
    if (a.kind === 'jar') a.vy += 0.36;
    const targets = over ? [] : g.players.filter(t => t !== a.owner && t.st !== ST.KO && !t.gone && isFoe(a.owner, t));
    for (const t of targets) {
      if (a.dead) break;
      if (ghostSolid(t)) {
        /* the Calavera's ghost stands in the way */
        const gb = hurtbox(t.gho);
        if (a.x > gb.x0 - 6 && a.x < gb.x1 + 6 && a.y > gb.y0 - 6 && a.y <= gb.y1) {
          a.dead = true;
          hurtGhost(t, a.dmg * (a.owner.dmgMul || 1), 16, { x: a.x, y: a.y });
          if (a.kind === 'jar') emit({ k: 'shatter', x: r1(a.x), y: r1(a.y) });
          break;
        }
      }
      const cut = activeCutSegs(t);
      if (cut && cut.some(s => distToSeg(a.x, a.y, s) < s.r + 8)) {
        a.dead = true;
        emit({ k: 'deflect', x: r1(a.x), y: r1(a.y) });
        if (a.kind === 'jar') emit({ k: 'shatter', x: r1(a.x), y: r1(a.y) });
        break;
      }
      /* the open cape sweeps a shot from the front aside. It hangs an arm's length before him, so it meets it there */
      if (!g.story && !a.sp && capeOpen(t) && t.f === (a.vx < 0 ? 1 : -1)) {
        const hb = hurtbox(t), far = (a.x - t.x) * t.f;
        if (far > -22 && far < 70 && a.y > hb.y0 - 12 && a.y <= hb.y1) {
          a.dead = true;
          emit({ k: 'sweep', x: r1(a.x), y: r1(a.y) });
          if (a.kind === 'jar') emit({ k: 'shatter', x: r1(a.x), y: r1(a.y) });
          break;
        }
      }
      if (t.inv > 0) continue;
      if (Math.abs((a.z || 0) - (t.z || 0)) > Z_HIT) continue;
      const hb = hurtbox(t), pad = a.kind === 'jar' ? 12 : a.kind === 'puck' ? 7 : 4;
      if (a.x < hb.x0 - pad || a.x > hb.x1 + pad || a.y < hb.y0 - pad || a.y > hb.y1) continue;
      const h = { dmg: a.dmg, kb: a.kind === 'jar' ? 6 : a.kind === 'puck' ? 5 : 3, up: 2, proj: 1, stun: a.stun || 0, hv: !g.story && !a.light };
      if (a.an != null && a.owner.gho) ghostCount(t, h, a.an);
      const pt = { x: a.x, y: a.y };
      const fromFront = t.f === (a.vx < 0 ? 1 : -1);
      const guarding = !t.noGuard && t.g && t.af < 0 && t.df <= 0 && t.hit <= 0 && !(t.tl > 0) && fromFront && (t.st === ST.BLOCK || t.backT > 0);
      if (guarding && a.kind === 'puck' && !t.cr) damage(a.owner, t, { ...h, mix: 'l' }, pt); /* the puck slides along the ground: block it crouching */
      else if (guarding && (a.kind === 'jar' || a.over) && t.cr) damage(a.owner, t, { ...h, mix: 'o' }, pt); /* a lobbed jar comes down from above: block it standing. So does an arrow shot from the air */
      else if (guarding) {
        if (a.kind === 'arrow' || a.kind === 'dart') { if (g.story) t.gd -= 8; else { t.bkH = t.backT > 0 ? 1 : 0; t.bkT = 24; loadHitBack(t); } emit({ k: 'block', x: r1(a.x), y: r1(a.y), d: 0, t: t.idx }); }
        else block(a.owner, t, h, pt);
      } else {
        damage(a.owner, t, h, pt);
        if (a.sig) sigGain(a.owner, 'shot');
      }
      a.dead = true;
      if (a.kind === 'jar') emit({ k: 'shatter', x: r1(a.x), y: r1(a.y) });
    }
    if (a.kind === 'jar' && !a.dead && a.y > GROUND) emit({ k: 'shatter', x: r1(a.x), y: GROUND });
    if (a.x < -40 || a.x > W + 40 || a.y > GROUND || a.life <= 0) a.dead = true;
  }
  g.projs = g.projs.filter(a => !a.dead);
}

function distToSeg(x, y, s) {
  const dx = s.bx - s.ax, dy = s.by - s.ay, l2 = dx * dx + dy * dy || 1;
  const t = clamp(((x - s.ax) * dx + (y - s.ay) * dy) / l2, 0, 1);
  return Math.hypot(x - (s.ax + dx * t), y - (s.ay + dy * t));
}

/* ----------------------------- 서바이벌 루팅: 만두/당근/무기/말 ----------------------------- */
const HORSE_STAM = 100;
const LOOT_LABEL = { saber: 'Saber', pike: 'Pike', spear: 'Spear' };

function spawnLoot(kind, x, z, extra = {}) {
  if (!game || !game.items) return;
  game.items.push({ kind, x, y: GROUND - 10, z: z || 0, life: extra.life || 720, ...extra });
}

function dropSurvivalLoot(def) {
  if (!game.story || !game.story.survival || !def.grunt) return;
  const r = Math.random();
  if (r < 0.14) spawnLoot('bun', def.x, def.z);
  else if (r < 0.26) spawnLoot('carrot', def.x + (Math.random() * 40 - 20), def.z);
  else if (r < 0.36) spawnLoot('weapon', def.x, def.z, { wep: def.c === 'pike' ? 'pike' : Math.random() < 0.45 ? 'pike' : 'saber' });
  else if (r < 0.385 && !game.players[0]?.mount) {
    /* 말은 드묾 — 이미 타고 있으면 안 나옴 */
    spawnLoot('horse', def.x + (Math.random() * 30 - 15), (def.z || 0) + (Math.random() * 20 - 10), { stam: HORSE_STAM });
  }
}

function mountHorse(p, stam) {
  if (p.mount) {
    p.mount.stam = Math.min(HORSE_STAM, p.mount.stam + (stam || 40));
    return;
  }
  p.mount = { stam: stam == null ? HORSE_STAM : stam, max: HORSE_STAM, gait: 0, moving: false };
  p.mountHit = new Set();
  p.mountTip = 180; /* HUD 하마 안내 */
  emit({ k: 'mount', x: r1(p.x), y: r1(p.y - 80) });
}

function dismountHorse(p, forced) {
  if (!p.mount) return;
  const stam = Math.max(0, p.mount.stam);
  const x = p.x - p.f * 28, z = p.z || 0;
  p.mount = null; p.mountHit = null; p.jTap = 0; p.mountTip = 0;
  if (stam > 8 && game && game.story && game.story.survival) spawnLoot('horse', x, z, { stam, life: 900 });
  emit({ k: forced ? 'dismount_force' : 'dismount', x: r1(p.x), y: r1(p.y - 70) });
}

function checkMountCharge(att, foes) {
  if (!att.mount || att.df <= 0 || att.st === ST.KO) return;
  if (!att.mountHit) att.mountHit = new Set();
  if (att.df === DASH_FRAMES + 3) att.mountHit = new Set();
  att.mount.stam = Math.max(0, att.mount.stam - 0.35);
  if (att.mount.stam <= 0) { dismountHorse(att, true); return; }
  for (const t of foes) {
    if (!t || t === att || t.st === ST.KO || t.gone || t.inv > 0) continue;
    if (att.mountHit.has(t.idx)) continue;
    if (Math.abs((att.z || 0) - (t.z || 0)) > Z_HIT) continue;
    const dx = (t.x - att.x) * att.f;
    if (dx < 10 || dx > 70 || Math.abs(t.y - att.y) > 70) continue;
    att.mountHit.add(t.idx);
    damage(att, t, { dmg: 20, kb: 14, up: 7 }, { x: t.x, y: t.y - 50 });
    att.mount.stam = Math.max(0, att.mount.stam - 4);
  }
}

const LOOT_PICK_XZ = 36;

function nearestWeaponLoot(p) {
  if (!game || !game.items || p.st === ST.KO) return null;
  let best = null, bestD = Infinity;
  for (const it of game.items) {
    if (it.dead || it.kind !== 'weapon' || it.life <= 0) continue;
    if (p.y < GROUND - 70) continue;
    const dx = Math.abs(p.x - it.x), dz = Math.abs((p.z || 0) - (it.z || 0));
    if (dx >= LOOT_PICK_XZ || dz >= Z_HIT) continue;
    const d = dx + dz * 0.5;
    if (d < bestD) { bestD = d; best = it; }
  }
  return best;
}

function dropLootWeapon(p) {
  if (!p.lootWep) return false;
  const wep = p.lootWep;
  p.lootWep = null;
  spawnLoot('weapon', clamp(p.x - p.f * 28, 40, W - 40), p.z || 0, { wep, life: 900 });
  emit({ k: 'loot_drop', x: r1(p.x), y: r1(p.y - 70), d: LOOT_LABEL[wep] || 'Weapon' });
  return true;
}

function tryPickupWeapon(p) {
  const it = nearestWeaponLoot(p);
  if (!it) return false;
  it.dead = true;
  if (p.lootWep) spawnLoot('weapon', clamp(p.x - p.f * 24, 40, W - 40), p.z || 0, { wep: p.lootWep, life: 900 });
  p.lootWep = it.wep || 'saber';
  emit({ k: 'loot', x: r1(it.x), y: r1(it.y - 40), d: LOOT_LABEL[p.lootWep] || 'Weapon' });
  return true;
}

function updateItems(me) {
  const g = game;
  if (g.story && g.story.survival && g.frame % 260 === 0 && Math.random() < 0.5) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const roll = Math.random();
    const kind = roll < 0.5 ? 'carrot' : roll < 0.88 ? 'weapon' : (me.mount ? 'bun' : 'horse');
    spawnLoot(kind,
      clamp(me.x + side * (120 + Math.random() * 200), 40, W - 40),
      clamp((me.z || 0) + (Math.random() * 50 - 25), Z_MIN, Z_MAX),
      { wep: Math.random() < 0.5 ? 'saber' : 'pike', stam: 80 + ((Math.random() * 25) | 0) });
  }
  for (const it of g.items) {
    it.life--;
    if (me.st === ST.KO || Math.abs(me.x - it.x) >= 32 || Math.abs((me.z || 0) - (it.z || 0)) >= Z_HIT || me.y < GROUND - 70) continue;
    const kind = it.kind || 'bun';
    /* 무기는 자동 줍기 없음 — 근접 후 무기/체술로 줍기 */
    if (kind === 'weapon') continue;
    if (kind === 'bun') {
      it.dead = true;
      const heal = 18;
      me.hp = Math.min(me.maxHp, me.hp + heal);
      emit({ k: 'heal', x: r1(it.x), y: r1(it.y - 40), d: heal });
    } else if (kind === 'carrot') {
      it.dead = true;
      if (me.mount) {
        me.mount.stam = Math.min(me.mount.max, me.mount.stam + 38);
        emit({ k: 'carrot', x: r1(it.x), y: r1(it.y - 40), d: 38 });
      } else {
        me.hp = Math.min(me.maxHp, me.hp + 8);
        emit({ k: 'heal', x: r1(it.x), y: r1(it.y - 40), d: 8 });
      }
    } else if (kind === 'horse') {
      if (me.mount) continue;
      it.dead = true;
      mountHorse(me, it.stam != null ? it.stam : HORSE_STAM);
    }
  }
  g.items = g.items.filter(it => !it.dead && it.life > 0);
}

function showStoryResult(win) {
  const S = game.story;
  S.phase = 'result';
  const me = game.players[0];
  const secs = Math.round(S.time / 60);
  const sid = S.sid || storyIdOf(S.c);
  const total = STORIES[sid].stages.length;
  if (win) saveStoryClear(sid, S.idx, { time: secs, kills: S.kills });
  $('resultTitle').textContent = win ? `${S.st.name}: Victory!` : 'Defeat...';
  $('resultStats').innerHTML = [
    ['Kills', `${S.kills}`],
    ['Time', `${Math.floor(secs / 60)}m ${secs % 60}s`],
    ['HP Left', win ? `${Math.ceil(me.hp)} / ${me.maxHp}` : '-'],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('resultNext').classList.toggle('hidden', !win || S.idx + 1 >= total);
  $('resultSub').textContent = win
    ? (S.idx + 1 >= total ? `"${STORIES[sid].title}" complete! Your name echoes across the realm.` : 'Onward to the next battlefield.')
    : 'Try again. Mix in blocks and kicks!';
  $('storyResult').classList.remove('hidden');
}

const fmtSecs = s => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
const fmtDate = ts => {
  const d = new Date(ts), z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${z(d.getMonth() + 1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
};
const escHtml = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function showSurvivalResult() {
  const S = game.story;
  S.phase = 'result';
  const secs = Math.round(S.time / 60);
  S.record = { name: '', score: S.score, kills: S.kills, wave: S.wave + 1, time: secs, combo: S.maxCombo, ts: Date.now(), c: S.c };
  const best = Rank.local(S.c)[0];
  const ch = CHAR[S.c];
  $('survTitle').textContent = `${ch.name} has fallen...`;
  $('survSub').textContent = !best || S.score > best.score ? 'New best on this device!' : `Best on this device: ${best.score.toLocaleString()} pts`;
  $('survStats').innerHTML = [
    ['Score', S.score.toLocaleString()],
    ['Kills', `${S.kills}`],
    ['Wave', `${S.wave + 1}`],
    ['Survived', fmtSecs(secs)],
    ['Max Combo', `${S.maxCombo}`],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('survName').value = localStorage.getItem('sb_name') || '';
  $('survName').disabled = false;
  $('survSave').disabled = S.score <= 0;
  $('survSave').textContent = 'Save Score';
  $('survMsg').textContent = S.score > 0 ? 'Enter a name to save your score to the rankings.' : '';
  $('survResult').classList.remove('hidden');
}

async function saveSurvivalRecord() {
  const S = game && game.story;
  if (!S || !S.record || S.recordSaved) return;
  const name = cleanName($('survName').value);
  localStorage.setItem('sb_name', name);
  const rec = { ...S.record, name };
  S.recordSaved = true;
  $('survSave').disabled = true; $('survName').disabled = true;
  const pos = Rank.addLocal(S.c, rec);
  let msg = pos ? `Saved at #${pos} on this device!` : 'Not in the top 10 on this device.';
  $('survMsg').textContent = msg + (RANK_DB_URL ? ' Uploading to global rankings...' : '');
  if (RANK_DB_URL) {
    const ok = await Rank.push(S.c, rec);
    $('survMsg').textContent = msg + (ok ? ' Also added to the global rankings.' : ' (global upload failed)');
  }
  $('survSave').textContent = 'Saved';
}

let rankChar = null, rankScope = 'local';

async function buildRankScreen() {
  const c = rankChar || selectedChar;
  rankChar = c;
  const tabs = $('rankTabs');
  tabs.innerHTML = '';
  for (const h of CHARACTERS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'story-tab' + (h.id === c ? ' on' : '');
    b.textContent = h.name;
    b.addEventListener('click', () => { rankChar = h.id; buildRankScreen(); });
    tabs.appendChild(b);
  }
  $('rankLocal').classList.toggle('on', rankScope === 'local');
  $('rankGlobal').classList.toggle('on', rankScope === 'global');
  const body = $('rankBody');
  const note = $('rankNote');
  let list;
  if (rankScope === 'global') {
    if (!RANK_DB_URL) {
      body.innerHTML = '';
      note.textContent = 'Global rankings are not set up in this version.';
      return;
    }
    note.textContent = 'Loading...';
    list = await Rank.global(c);
    if (rankChar !== c || rankScope !== 'global') return;
    if (!list) { body.innerHTML = ''; note.textContent = 'Could not load the global rankings.'; return; }
  } else {
    list = Rank.local(c);
  }
  note.textContent = list.length ? '' : 'No scores yet. Try Survival mode!';
  body.innerHTML = list.map((r, i) => `<tr${i < 3 ? ` class="top${i + 1}"` : ''}>
    <td>${i + 1}</td><td class="nm">${escHtml(cleanName(r.name))}</td><td class="sc">${Math.round(r.score).toLocaleString()}</td>
    <td>${r.kills | 0}</td><td>${r.wave | 0}</td><td>${fmtSecs(r.time | 0)}</td><td class="dt">${fmtDate(r.ts)}</td></tr>`).join('');
}

/* ----------------------------- 네트워크 (PeerJS) -----------------------------
 * Host-Authoritative: Host만 물리/충돌/체력을 계산하고 60Hz로 상태를 보낸다.
 * Client는 자신의 패드 입력만 보낸다. 입력의 "눌림"은 카운터로 보내므로 패킷 순서가 바뀌어도 누락되지 않는다.
 */
const net = { peer: null, conn: null, role: null, code: '', joinTimer: 0, hostTries: 0, nat: null, linkTimer: 0 };

/* PeerJS 기본 TURN(*.turn.peerjs.com)은 도메인이 사라져 DNS 오류만 내므로 STUN만 직접 지정한다. */
const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
const isBadNat = k => k === 'symmetric' || k === 'blocked';

/* 같은 로컬 포트인데 STUN 서버마다 바깥 포트가 다르게 보이면 대칭형 NAT라서 홀 펀칭이 거의 불가능하다. */
function probeNat() {
  return new Promise(resolve => {
    let pc, done = false;
    try { pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }); } catch (e) { resolve({ kind: 'unknown', v6: false }); return; }
    const maps = {};
    let v6 = false;
    const finish = () => {
      if (done) return;
      done = true;
      try { pc.close(); } catch (e) { /* ignore */ }
      const sets = Object.values(maps);
      const kind = !sets.length ? 'blocked' : sets.some(s => s.size > 1) ? 'symmetric' : 'open';
      resolve({ kind, v6 });
    };
    pc.onicecandidate = e => {
      if (!e.candidate || !e.candidate.candidate) { finish(); return; }
      const p = e.candidate.candidate.split(' ');
      if ((p[2] || '').toLowerCase() !== 'udp') return;
      const addr = (p[4] || '').toLowerCase(), type = p[7];
      if (addr.includes(':') && !addr.startsWith('fe80')) v6 = true;
      if (type === 'srflx') {
        const base = p[p.indexOf('rport') + 1];
        (maps[base] = maps[base] || new Set()).add(addr + ':' + p[5]);
      }
    };
    pc.createDataChannel('probe');
    pc.createOffer().then(o => pc.setLocalDescription(o)).catch(finish);
    setTimeout(finish, 4000);
  });
}

function natText(r) {
  return r && isBadNat(r.kind) ? 'This network may block online play.' : '';
}

function p2pFailMsg() {
  return 'Could not connect. Try the same Wi-Fi or a phone hotspot.';
}

function startNatProbe() {
  net.nat = null;
  const role = net.role, code = net.code;
  const pr = probeNat().then(r => {
    if (net.role === role && net.code === code) { net.nat = r; netInfo(natText(r)); }
    return r;
  });
  return pr;
}

async function updateLinkInfo() {
  const pc = net.conn && net.conn.peerConnection;
  if (!pc || !game) return;
  try {
    const stats = await pc.getStats();
    const byId = {};
    let pair = null;
    stats.forEach(s => { byId[s.id] = s; });
    stats.forEach(s => { if (s.type === 'transport' && s.selectedCandidatePairId) pair = byId[s.selectedCandidatePairId]; });
    if (!pair) stats.forEach(s => { if (!pair && s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) pair = s; });
    if (!pair || !game) return;
    const rtt = pair.currentRoundTripTime;
    game.link = rtt != null ? `${Math.round(rtt * 1000)} MS` : '';
  } catch (e) { /* 통계 미지원 브라우저 */ }
}

function genCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
  return s;
}

function netSend(msg) {
  const c = net.conn;
  if (!c || !c.open) return;
  try {
    const dc = c.dataChannel;
    if (dc && dc.readyState !== 'open') return; /* the link is going down: nothing more to send */
    if (msg.t === 's' && dc && dc.bufferedAmount > 65536) return;
    c.send(msg);
  } catch (e) { /* 연결 종료 중 */ }
}

function netClose() {
  clearTimeout(net.joinTimer);
  clearInterval(net.linkTimer);
  /* let go of the link first: closing it on purpose must not be reported as a lost connection */
  const c = net.conn, p = net.peer;
  net.peer = null; net.conn = null; net.role = null;
  if (c) { if (c.open) { try { c.send({ t: 'bye' }); } catch (e) { /* ignore */ } } try { c.close(); } catch (e) { /* ignore */ } }
  if (p) { try { p.destroy(); } catch (e) { /* ignore */ } }
}

function peerAvailable() {
  if (typeof Peer === 'undefined') {
    menuMsg('Online play did not load. Check your internet.');
    return false;
  }
  return true;
}

function hostRoom(retry) {
  if (!peerAvailable()) return;
  if (!retry) net.hostTries = 0;
  const code = genCode();
  net.role = 'host'; net.code = code;
  showLobby(code, 'Connecting.', false);
  startNatProbe();
  const peer = new Peer(PEER_PREFIX + code, { debug: 1, config: { iceServers: ICE_SERVERS } });
  net.peer = peer;
  const waitingMsg = 'Waiting for your friend.';
  peer.on('open', () => {
    if (net.peer !== peer) return;
    lobbyMsg(waitingMsg);
    $('copyBtn').classList.remove('hidden');
    if (navCtx() === 'lobby') focusStart();
  });
  peer.on('connection', conn => {
    if (net.peer !== peer) return;
    if (game) {
      conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); });
      return;
    }
    if (net.conn) { try { net.conn.close(); } catch (e) { /* ignore */ } }
    net.conn = conn;
    const theirs = conn.metadata && conn.metadata.nat;
    lobbyMsg('Friend found. Connecting.');
    conn.on('data', onHostData);
    const lost = (msg, lobbyText) => {
      if (net.conn !== conn) return;
      if (game) { onDisconnect(msg); return; }
      net.conn = null;
      try { conn.close(); } catch (e) { /* ignore */ }
      lobbyMsg(lobbyText);
    };
    conn.on('close', () => lost('Your friend left.', 'Your friend dropped out. The room is still open.'));
    conn.on('error', err => lost('Connection lost.',
      err && err.type === 'negotiation-failed'
        ? p2pFailMsg(net.nat && net.nat.kind, theirs)
        : 'Connection failed. The room is still open.'));
  });
  peer.on('error', err => {
    if (net.peer !== peer) return;
    if (err.type === 'unavailable-id' && net.hostTries++ < 5) {
      peer.destroy(); net.peer = null;
      hostRoom(true);
      return;
    }
    if (game) return;
    netClose();
    showScreen('heroes');
    menuMsg('Could not create the room. Try again.');
  });
}

function onHostData(d) {
  if (!d || typeof d !== 'object') return;
  if (game) game.lastRecv = performance.now();
  switch (d.t) {
    case 'hello': {
      const clientChar = CHAR[d.c] ? d.c : CHARACTERS[0].id;
      if (!game) {
        createGame({ mode: 'host', me: 0, chars: [selectedChar, clientChar], code: net.code, arena: mapPick });
        game.players[1].look = d.k === 1 ? 1 : 0;
        enterGame();
      }
      netSend({ t: 'init', chars: [game.players[0].c, game.players[1].c], arena: bgThemeId, k: game.players.map(p => p.look | 0) });
      break;
    }
    case 'i':
      if (game) {
        const inp = game.inputs[1];
        inp.l = !!d.l; inp.r = !!d.r; inp.f = !!d.f; inp.b = !!d.b; inp.j = !!d.j; inp.a = !!d.a; inp.d = !!d.d; inp.s = !!d.s; inp.u = !!d.u;
        inp.jc = d.jc | 0; inp.ac = d.ac | 0; inp.dc = d.dc | 0; inp.sc = d.sc | 0; inp.uc = d.uc | 0; inp.g = !!d.g; inp.gc = d.gc | 0; inp.dx = Math.sign(d.dx | 0);
        inp.ah = d.ah == null ? -1 : d.ah | 0; inp.uh = d.uh == null ? -1 : d.uh | 0;
      }
      break;
    case 'again':
      /* the guest pressed Rematch on the win screen */
      if (game && game.phase === PHASE.WIN) game.again = 1;
      break;
    case 'bye':
      if (game) onDisconnect('Your friend left.');
      else { net.conn = null; lobbyMsg('Your friend left. The room is still open.'); }
      break;
  }
}

function joinRoom() {
  if (!peerAvailable()) return;
  const code = $('codeInput').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) { menuMsg('Enter all 4 characters.'); return; }
  net.role = 'client'; net.code = code;
  showLobby(code, 'Connecting.', false);
  const natReady = startNatProbe();
  const peer = new Peer({ debug: 1, config: { iceServers: ICE_SERVERS } });
  net.peer = peer;
  const fail = msg => {
    if (net.peer !== peer || game) return;
    netClose();
    showScreen('heroes');
    menuMsg(msg);
  };
  peer.on('open', async () => {
    if (net.peer !== peer) return;
    lobbyMsg('Finding the room.');
    const nat = await Promise.race([natReady, new Promise(r => setTimeout(() => r(null), 2500))]);
    if (net.peer !== peer) return;
    const conn = peer.connect(PEER_PREFIX + code, {
      reliable: false, serialization: 'json',
      metadata: nat ? { nat: nat.kind, v6: nat.v6 } : {},
    });
    net.conn = conn;
    conn.on('iceStateChanged', st => {
      if (!game && net.conn === conn && st === 'checking') lobbyMsg('Friend found. Connecting.');
    });
    conn.on('open', () => {
      lobbyMsg('Connected.');
      conn.send({ t: 'hello', c: selectedChar, v: 1, k: wearing(selectedChar) }); /* k: the second colours (1) or not */
    });
    conn.on('data', onClientData);
    conn.on('close', () => { if (net.conn === conn) { if (game) onDisconnect('Connection lost.'); else fail('Connection lost. Join again.'); } });
    conn.on('error', err => fail(err && err.type === 'negotiation-failed' ? p2pFailMsg(net.nat && net.nat.kind) : 'Connection lost. Join again.'));
  });
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') fail('Room not found. Check the code.');
    else fail('Could not connect. Try again.');
  });
  net.joinTimer = setTimeout(() => fail(p2pFailMsg(net.nat && net.nat.kind)), 30000);
}

function onClientData(d) {
  if (!d || typeof d !== 'object') return;
  if (game) game.lastRecv = performance.now();
  switch (d.t) {
    case 'init':
      if (!game) {
        clearTimeout(net.joinTimer);
        createGame({ mode: 'client', me: 1, chars: d.chars, code: net.code, arena: d.arena });
        game.players[0].look = Array.isArray(d.k) && d.k[0] === 1 ? 1 : 0;
        enterGame();
      }
      break;
    case 's':
      if (game) applyState(d);
      break;
    case 'full':
      netClose(); showScreen('heroes'); menuMsg('That room is full.');
      break;
    case 'bye':
      onDisconnect('Your friend left.');
      break;
  }
}

function packPlayer(p) {
  return [r1(p.x), r1(p.y), r1(p.z || 0), r2(p.vx), r2(p.vy), r2(p.vz || 0), p.f, r1(p.hp), p.st, p.af, p.an, p.df, p.inv > 0 ? 1 : 0, p.fl, p.wins, p.g ? 1 : 0, p.kt,
    Math.max(0, MOVE_CODES.indexOf(p.mv)), Math.round(p.mp), Math.round(p.gd), p.dz,
    Math.round(p.drunk || 0), p.drunkRage > 0 ? 1 : 0, p.gp | 0, p.gt | 0, p.cr ? 1 : 0, p.fin ? 1 : 0, p.ex ? 1 : 0, p.sig | 0, p.lau ? 1 : 0, p.stl | 0, p.abs | 0, p.hb > 0 ? 1 : 0];
}

function unpackPlayer(p, a) {
  let mv, drunkOn;
  [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.f, p.hp, p.st, p.af, p.an, p.df, p.inv, p.fl, p.wins, p.g, p.kt, mv, p.mp, p.gd, p.dz, p.drunk, drunkOn, p.gp, p.gt, p.cr, p.fin, p.ex] = a;
  p.sig = a[28] | 0; p.lau = a[29] | 0; p.stl = a[30] | 0; p.abs = a[31] | 0; p.hb = a[32] | 0;
  p.ex = p.ex | 0; p.gp = p.gp | 0; p.gt = p.gt | 0; p.cr = p.cr | 0; p.fin = p.fin | 0;
  p.g = !!p.g;
  p.mv = MOVE_CODES[mv] || 'n';
  p.drunk = p.drunk || 0;
  if (drunkOn) p.drunkRage = Math.max(p.drunkRage || 0, 1);
  else p.drunkRage = 0;
}

/* sent by index: only ever append */
const PROJ_KINDS = ['arrow', 'jar', 'puck', 'volley', 'stone', 'dart'];
const packProj = a => [PROJ_KINDS.indexOf(a.kind), r1(a.x), r1(a.y), r2(a.vx), r2(a.vy), a.owner.idx, a.life, a.spc ? 1 : 0];
const packGhost = p => { const G = p.gho; return G ? [r1(G.x), G.f, r1(G.hp), G.gs, G.gt, Math.max(0, MOVE_CODES.indexOf(G.mv)), G.af, G.an, G.left] : 0; };
function unpackGhost(p, a) {
  if (!a) { p.gho = null; return; }
  const G = p.gho || (p.gho = makeGhost(p)), was = G.hp > 0 && G.seen ? G.x : null;
  let mv;
  [G.x, G.f, G.hp, G.gs, G.gt, mv, G.af, G.an, G.left] = a;
  G.mv = MOVE_CODES[mv] || 'n'; G.st = G.gs === 2 ? ST.ATK : ST.IDLE;
  if (was == null || Math.abs(G.x - G.rx) > 120) G.rx = G.x; /* risen somewhere new */
  G.vx = was == null ? 0 : G.x - was; G.seen = 1;
  if (G.gs === 1 && Math.abs(G.vx) > 0.5) G.st = ST.WALK;
}
function broadcastState() {
  const g = game;
  const pj = g.projs.map(packProj);
  const m = { t: 's', f: g.frame, ph: g.phase, pt: g.pt, rd: g.round, w: g.winner, p: g.players.map(packPlayer), e: g.pending, pj };
  if (g.players.some(p => p.gho)) m.gh = g.players.map(packGhost); /* only while a ghost is out */
  netSend(m);
  g.pending = [];
}

function applyState(d) {
  const g = game;
  if (Array.isArray(d.e)) {
    for (const ev of d.e) {
      if (g.seen.has(ev.id)) continue;
      g.seen.add(ev.id);
      handleEvent(ev);
    }
    if (g.seen.size > 2000) g.seen.clear();
  }
  if (d.f <= g.lastF) return;
  g.lastF = d.f;
  const newRound = d.rd !== g.round;
  g.phase = d.ph; g.pt = d.pt; g.round = d.rd; g.winner = d.w;
  d.p.forEach((a, i) => { unpackPlayer(g.players[i], a); unpackGhost(g.players[i], d.gh && d.gh[i]); });
  g.projs = (d.pj || []).map(([k, x, y, vx, vy, o, life, spc]) => ({ kind: PROJ_KINDS[k] || 'arrow', x, y, vx, vy, owner: g.players[o] || g.players[0], life, spc }));
  if (newRound) for (const p of g.players) { p.rx = p.x; p.ry = p.y; p.rz = p.z; p.hpLag = p.hp; p.trails = {}; p.trailAf = -1; }
}

function onDisconnect(msg) {
  if (!game && net.role === null) return;
  leaveGame();
  menuMsg(msg);
}

/* ----------------------------- 입력 (가상 패드 + 키보드) ----------------------------- */
const KEYS = ['l', 'r', 'f', 'b', 'j', 'a', 'd', 's', 'u', 'g'];
const localInput = newInput();
const noKeys = () => { const o = {}; for (const k of KEYS) o[k] = false; return o; };
const padHeld = noKeys(), keyHeld = noKeys(), mouseHeld = noKeys(); /* padHeld is the touch pad */
const gpHeld = noKeys(); /* gamepad */
let padRects = [];

function pressCounter(k) {
  if (k === 'j') localInput.jc++;
  else if (k === 'a') { localInput.ac++; localInput.ah = arrowBits(localInput); }
  else if (k === 'd') localInput.dc++;
  else if (k === 's') localInput.sc++;
  else if (k === 'u') { localInput.uc++; localInput.uh = arrowBits(localInput); }
  else if (k === 'g') localInput.gc++;
}

function refreshInput() {
  for (const k of KEYS) {
    const held = padHeld[k] || keyHeld[k] || mouseHeld[k] || gpHeld[k];
    if (held && !localInput[k]) pressCounter(k);
    localInput[k] = held;
  }
  for (const el of padButtons) el.classList.toggle('on', padHeld[el.dataset.k] || mouseHeld[el.dataset.k]);
}

let padButtons = [];
let stickEl = null, stickKnob = null, stickRect = null;
const stickAxis = { x: 0, y: 0 };
let stickTouchId = null;
const STICK_ZONE = 0.52; /* 화면 좌측 비율: 터치 시작 시 조이스틱 소환 */

function cachePadRects() {
  padRects = padButtons.map(el => {
    const r = el.getBoundingClientRect();
    return { k: el.dataset.k, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 };
  });
}

function hitButton(x, y) {
  let best = null, bestD = Infinity;
  const m = 12;
  for (const r of padRects) {
    if (x < r.x0 - m || x > r.x1 + m || y < r.y0 - m || y > r.y1 + m) continue;
    const d = (x - r.cx) ** 2 + (y - r.cy) ** 2;
    if (d < bestD) { bestD = d; best = r.k; }
  }
  return best;
}

function stickHalf() {
  return stickEl ? Math.min(stickEl.offsetWidth, stickEl.offsetHeight) * 0.5 : 48;
}

function inStickZone(x, y) {
  if (x > window.innerWidth * STICK_ZONE) return false;
  /* 우측 버튼과 겹치면 버튼 우선 */
  return !hitButton(x, y);
}

function showStickAt(x, y) {
  if (!stickEl || !stickKnob) return;
  const half = stickHalf();
  const cx = clamp(x, half + 4, window.innerWidth * STICK_ZONE);
  const cy = clamp(y, half + 4, window.innerHeight - half - 4);
  stickEl.style.left = `${(cx - half).toFixed(1)}px`;
  stickEl.style.top = `${(cy - half).toFixed(1)}px`;
  stickEl.classList.add('active');
  stickRect = { cx, cy, rad: half };
  stickAxis.x = stickAxis.y = 0;
  stickKnob.style.transform = 'translate(0px, 0px)';
}

function hideStick() {
  stickTouchId = null;
  stickRect = null;
  stickAxis.x = stickAxis.y = 0;
  if (stickKnob) stickKnob.style.transform = 'translate(0px, 0px)';
  if (stickEl) stickEl.classList.remove('active');
}

function setStick(x, y, active) {
  if (!active || !stickRect || !stickKnob) {
    if (!active) hideStick();
    return;
  }
  let dx = x - stickRect.cx, dy = y - stickRect.cy;
  const max = stickRect.rad * 0.72;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > max) { dx = dx / dist * max; dy = dy / dist * max; }
  stickAxis.x = dx / max;
  stickAxis.y = dy / max;
  stickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
}

function applyStickTo(held) {
  const dead = 0.28;
  held.l = stickAxis.x < -dead;
  held.r = stickAxis.x > dead;
  held.f = stickAxis.y < -dead;
  held.b = stickAxis.y > Math.max(dead, Math.abs(stickAxis.x) * 0.5); /* a thumb pushing sideways drifts down a little: that is not a crouch */
}

function onPadTouch(e) {
  e.preventDefault();
  if (!padRects.length || (padRects[0] && padRects[0].x1 === 0)) cachePadRects();
  const now = noKeys();

  /* 조이스틱을 잡던 손가락이 떨어지면 숨김 */
  if (stickTouchId != null) {
    let still = false;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === stickTouchId) { still = true; break; }
    }
    if (!still) hideStick();
  }

  /* 새 터치: 좌측 빈 곳을 누르면 그 자리에 조이스틱 */
  if (e.type === 'touchstart' && tutTap(e.changedTouches[0].clientX, e.changedTouches[0].clientY)) return;
  if (e.type === 'touchstart' && stickTouchId == null) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (inStickZone(t.clientX, t.clientY)) {
        stickTouchId = t.identifier;
        showStickAt(t.clientX, t.clientY);
        break;
      }
    }
  }

  let stickTouch = null;
  for (let i = 0; i < e.touches.length; i++) {
    const t = e.touches[i];
    if (stickTouchId != null && t.identifier === stickTouchId) {
      stickTouch = t;
      continue;
    }
    const k = hitButton(t.clientX, t.clientY);
    if (k) now[k] = true;
  }

  if (stickTouch) setStick(stickTouch.clientX, stickTouch.clientY, true);
  applyStickTo(now);
  for (const k of KEYS) padHeld[k] = now[k];
  refreshInput();
}

function setupPad() {
  const pad = $('pad');
  padButtons = [...pad.querySelectorAll('.btn')];
  stickEl = $('stick');
  stickKnob = $('stickKnob');
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
    pad.addEventListener(type, onPadTouch, { passive: false });
  }
  let mouseDown = false, mouseOnStick = false;
  const mouseUpdate = e => {
    for (const k of KEYS) mouseHeld[k] = false;
    if (mouseDown) {
      if (mouseOnStick) {
        setStick(e.clientX, e.clientY, true);
        applyStickTo(mouseHeld);
      } else {
        const k = hitButton(e.clientX, e.clientY);
        if (k) mouseHeld[k] = true;
      }
    } else if (mouseOnStick) {
      mouseOnStick = false;
      hideStick();
    }
    refreshInput();
  };
  pad.addEventListener('mousedown', e => {
    mouseDown = true;
    cachePadRects();
    if (inStickZone(e.clientX, e.clientY)) {
      mouseOnStick = true;
      showStickAt(e.clientX, e.clientY);
    } else {
      mouseOnStick = false;
    }
    mouseUpdate(e);
  });
  window.addEventListener('mousemove', e => { if (mouseDown) mouseUpdate(e); });
  window.addEventListener('mouseup', e => { mouseDown = false; mouseUpdate(e); });
  window.addEventListener('resize', () => { cachePadRects(); if (stickTouchId == null && !mouseOnStick) hideStick(); });
}

const KEYMAP = {
  /* movement is on the arrow keys only (right hand); flat 2D arena: up jumps, down crouches */
  ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'j', ArrowDown: 'b',
  Space: 'j',
  /* The four actions sit side by side on the left hand's resting keys: A light, S heavy, D grab / feint, F special.
   * (Z X B V, the old layout, still work.) No modifier keys: on a Mac, Cmd/Ctrl/Option trigger system shortcuts.
   * Dash has no key: double-tap left or right. */
  KeyA: 'a', KeyS: 'u', KeyD: 'g', KeyF: 's',
  KeyZ: 'a', KeyX: 'u', KeyB: 'g', KeyV: 's',
};

window.addEventListener('keydown', e => {
  if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (game && game.trailer) {
    /* intro trailer: Esc, Enter or Space skips it */
    if (['Escape', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); if (!e.repeat) endTrailer(); }
    return;
  }
  if (talkState) {
    /* story dialogue: Enter, Space or the light-attack key moves it on */
    if (['Enter', 'Space', 'KeyA', 'KeyZ'].includes(e.code)) { e.preventDefault(); if (!e.repeat) talkNext(); }
    return;
  }
  if (menuNav(e)) return;
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyH') { showHitbox = !showHitbox; $('hitboxOpt').checked = showHitbox; syncOpts(); return; }
  if (e.code === 'Enter' && !e.repeat && game && game.tut) { tutSkip(); return; }
  if (e.code === 'Enter' && game && game.train) { e.preventDefault(); if (!e.repeat) openTrain(); return; }
  const k = KEYMAP[e.code];
  if (!k || !game) return;
  e.preventDefault();
  /* dash: tap left or right twice quickly */
  let dash = false;
  if ((k === 'l' || k === 'r') && !e.repeat) {
    const t = performance.now();
    if (lastSideTap.k === k && t - lastSideTap.t < 270) { dash = true; lastSideTap.t = 0; }
    else { lastSideTap.k = k; lastSideTap.t = t; }
  }
  keyHeld[k] = true;
  refreshInput();
  if (dash) { localInput.dx = k === 'l' ? -1 : 1; pressCounter('d'); }
});
const lastSideTap = { k: '', t: 0 };
window.addEventListener('keyup', e => {
  /* a focused button would take Space as a press when the key comes up */
  if (e.code === 'Space' && navEl()) e.preventDefault();
  const k = KEYMAP[e.code];
  if (!k) return;
  keyHeld[k] = false;
  refreshInput();
});
window.addEventListener('blur', () => {
  for (const k of KEYS) { keyHeld[k] = false; padHeld[k] = false; mouseHeld[k] = false; gpHeld[k] = false; }
  gpLeave('away'); /* frames may stop now, so the next poll could come long after */
  refreshInput();
});

/* ----------------------------- gamepad -----------------------------
 * pollGamepad runs once per drawn frame. In a fight it fills gpHeld, so a pad feeds the same localInput as the keyboard.
 * Everywhere else it sends the key events the keyboard would. All connected pads play as the local player. */
const GP_BUTTONS = { ok: [0], back: [1], light: [2], heavy: [3], dash: [4, 6], sp: [5, 7], up: [12], down: [13], left: [14], right: [15], menu: [9] };
const GP_NAMES = Object.keys(GP_BUTTONS);
const GP_ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const GP_ON = 0.38, GP_OFF = 0.28; /* the stick has to pass ON to count and fall under OFF to stop counting */
const GP_QUIET = 450;              /* ms without menu presses when a match ends, so mashing cannot pick a button */
const GP_IDLE = 20000;             /* a pad left alone this long does not rumble: the player is on the keyboard */
let gpRumbleOn = true;             /* rumble switch */
const gpPads = new Map();          /* slot -> { id, stick, lock, used }. lock: 1 = held since another screen, 2 = never seen at rest */
const gpTap = { k: '', t: 0 };
let gpWas = {}, gpCtx = '', gpQuiet = 0;

function gpList() {
  try {
    const out = [], list = navigator.getGamepads ? navigator.getGamepads() : null;
    for (let i = 0; list && i < list.length; i++) if (list[i] && list[i].connected !== false) out.push([i, list[i]]);
    return out;
  } catch (e) { return []; } /* blocked by the page's permissions */
}

/* where pad presses go right now: 'fight', or the menu or overlay on top */
function gpContext() {
  if (!document.hasFocus()) return 'away'; /* like the keyboard, a pad only reaches the window in front */
  if (game && game.trailer) return 'trailer';
  if (talkState) return 'talk';
  const sheet = ['controlsGuide', 'charGuide', 'installGuide'].find(id => !$(id).classList.contains('hidden'));
  if (sheet) return sheet;
  if (curScreen !== 'game') return curScreen;
  if (trainOpen) return 'trainUi';
  if (winUiOn) return 'winUi';
  return $('storyResult').classList.contains('hidden') ? 'fight' : 'storyResult';
}

/* on a change of screen, what is already held counts for nothing until it is let go.
 * Only walking and crouching carry over into a fight, as held arrow keys do. */
function gpLeave(ctx) {
  for (const S of gpPads.values()) {
    for (const n of GP_NAMES) {
      const carry = ctx === 'fight' && (n === 'left' || n === 'right' || n === 'down');
      if (S.lock[n] !== 2) S.lock[n] = carry ? 0 : 1;
    }
  }
  if (gpCtx && ['talk', 'winUi', 'storyResult'].includes(ctx)) gpQuiet = performance.now() + GP_QUIET;
  gpCtx = ctx;
}

/* adds what one pad holds to `now`, and the directions that may move a menu to `step` */
function gpRead(slot, pad, now, step) {
  let S = gpPads.get(slot);
  if (!S || S.id !== pad.id) {
    S = { id: pad.id, stick: {}, lock: {}, used: performance.now() };
    /* odd pads can report a button or an axis as always on: trust each one only after it has been seen at rest */
    if (pad.mapping !== 'standard') for (const n of GP_NAMES) S.lock[n] = 2;
    gpPads.set(slot, S);
  }
  const axes = pad.axes || [], btns = pad.buttons || [];
  const x = +axes[0] || 0, y = +axes[1] || 0, st = S.stick;
  const before = { ...st };
  const past = (n, v) => { st[n] = v > (st[n] ? GP_OFF : GP_ON); };
  past('left', -x); past('right', x); past('up', -y); past('down', y);
  for (const n of GP_NAMES) {
    const btn = GP_BUTTONS[n].some(i => { const b = btns[i]; return !!b && (b.pressed || (typeof b === 'number' ? b : b.value) > 0.5); });
    if (!btn && !st[n]) S.lock[n] = 0;
    else if (!S.lock[n]) {
      now[n] = true; S.used = performance.now();
      /* a stick sliding into a corner is one step, not two. The D-pad may roll from one direction to the next. */
      if (btn || !Object.keys(GP_ARROWS).some(m => m !== n && st[m] && before[m])) step[n] = true;
    }
  }
}

function pollGamepad() {
  const pads = gpList();
  if (!pads.length && !gpPads.size) return;
  const ctx = gpContext();
  if (ctx !== gpCtx) gpLeave(ctx);
  for (const slot of gpPads.keys()) if (!pads.some(q => q[0] === slot)) gpPads.delete(slot);
  const now = {}, step = {}, was = gpWas;
  for (const [slot, pad] of pads) gpRead(slot, pad, now, step);
  gpWas = now;
  const hit = n => now[n] && !was[n], fight = ctx === 'fight';

  const held = !fight ? {} : { l: now.left, r: now.right, b: now.down, j: now.up || now.ok, a: now.light, u: now.heavy, g: now.back, s: now.sp, d: now.dash };
  let changed = false;
  for (const k of KEYS) if (gpHeld[k] !== !!held[k]) { gpHeld[k] = !!held[k]; changed = true; }
  if (changed) refreshInput();
  if (!pads.length) { gpCtx = ''; return; }
  if (fight) {
    if (game) gpDash(hit);
    if (hit('menu') && game && game.train) openTrain();
  } else if (ctx !== 'away' && performance.now() >= gpQuiet) {
    const dir = Object.keys(GP_ARROWS).find(n => hit(n) && step[n]);
    const code = hit('ok') ? 'Enter' : hit('back') || (hit('menu') && ctx === 'trainUi') ? 'Escape' : dir && GP_ARROWS[dir];
    if (code) gpMenuKey(ctx, code);
  }
}

/* the dash button, and a direction tapped twice (same timing as the arrow keys) */
function gpDash(hit) {
  if (hit('dash')) {
    const me = game.players[game.me], foe = game.players[1 - game.me];
    localInput.dx = (localInput.r ? 1 : 0) - (localInput.l ? 1 : 0) || (me && foe && foe.x < me.x ? -1 : 1);
  }
  for (const k of ['left', 'right']) {
    if (!hit(k)) continue;
    const t = performance.now();
    if (gpTap.k === k && t - gpTap.t < 270) { gpTap.t = 0; localInput.dx = k === 'left' ? -1 : 1; pressCounter('d'); }
    else { gpTap.k = k; gpTap.t = t; }
  }
}

/* sends one key to the focused element. If no handler takes it: the first press puts the focus on a button, Enter then clicks it. */
function gpMenuKey(ctx, code) {
  const root = ctx === 'talk' || ctx === 'trailer' ? null : $(ctx);
  const visible = el => el.getClientRects().length > 0;
  const act = document.activeElement, el = root && act && root.contains(act) && visible(act) ? act : null;
  const send = type => (el || document.body).dispatchEvent(new KeyboardEvent(type, { key: code, code, bubbles: true, cancelable: true }));
  const keyDown = keyHeld[KEYMAP[code]]; /* the same arrow is down on the keyboard: do not let go of it */
  const free = send('keydown');
  if (!keyDown) send('keyup');
  /* while a game exists the fight keys swallow the arrows, even under the result card: with nothing focused, still pick a button */
  const lost = !el && code.startsWith('Arrow') && root && !root.contains(document.activeElement);
  if ((!free && !lost) || !root || code === 'Escape' || gpContext() !== ctx) return;
  if (!el) {
    const btns = [...root.querySelectorAll('button')].filter(b => visible(b) && !b.disabled);
    const first = btns.find(b => b.classList.contains('primary')) || btns[0]; /* the main button, not Back or the corner ? */
    if (first) first.focus({ focusVisible: true });
  } else if (code === 'Enter' && el.matches('button, a, input[type="checkbox"]')) el.click();
}

function gpRumble(ms, strong, weak) {
  if (!gpRumbleOn || !gpPads.size || !game || game.trailer) return;
  for (const [slot, pad] of gpList()) {
    const S = gpPads.get(slot), v = pad.vibrationActuator;
    if (!S || performance.now() - S.used > GP_IDLE || !v || !v.playEffect) continue;
    try { Promise.resolve(v.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak })).catch(() => {}); } catch (e) { /* not supported */ }
  }
}

/* ----------------------------- 효과음 (Web Audio 합성) ----------------------------- */
const Sound = {
  ctx: null, noiseBuf: null, enabled: true,
  mix: null, at: 0, /* the buses (see makeMix), and a start delay that only offline tests use */
  init() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.mix = makeMix(this.ctx);
        this.noiseBuf = this.mix.noise;
        this.ctx.onstatechange = () => {
          const c = this.ctx;
          if (!c) return;
          /* the page was hidden or shown again while the last change was still under way */
          if (document.hidden) { if (c.state === 'running') c.suspend().catch(() => {}); } else if (c.state === 'suspended') c.resume().catch(() => {});
          Music.tick(); /* the music starts as soon as the browser lets it */
        };
        if (!Music.on) this.mix.music.gain.value = 0;
      }
      /* 'suspended' or, on iPhones after a call, 'interrupted' */
      if (this.ctx.state !== 'running') Promise.resolve(this.ctx.resume()).catch(() => {});
      Music.wake();
    } catch (e) { this.ctx = this.mix = null; }
  },
  get musicOn() { return Music.on; },
  setMusic(on) {
    try { localStorage.setItem('sb_music', on ? '1' : '0'); } catch (e) { /* private mode */ }
    Music.set(on);
  },
  ok() { return this.enabled && this.ctx && this.ctx.state === 'running'; },
  noise(dur, f0, f1, q, gain) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + this.at;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(g).connect(this.mix.fx);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },
  tone(f0, f1, dur, type, gain) {
    if (!this.ok()) return;
    if (Math.max(f0, f1) >= 1400) { f0 /= 2; f1 /= 2; } /* higher than this screeches on laptop speakers: an octave down */
    const c = this.ctx, t = c.currentTime + this.at;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.mix.fx);
    o.start(t); o.stop(t + dur + 0.02);
  },
  swing(heavy) { this.noise(heavy ? 0.2 : 0.12, heavy ? 500 : 1000, heavy ? 1400 : 2600, 0.9, heavy ? 0.24 : 0.16); },
  hit(heavy) {
    this.noise(heavy ? 0.22 : 0.12, heavy ? 900 : 1800, 300, 1.2, heavy ? 1.3 : 0.6); /* the crack is what small speakers play of a heavy hit */
    this.tone(heavy ? 120 : 190, 40, heavy ? 0.28 : 0.16, 'sine', 0.55);
  },
  dash() { this.noise(0.16, 500, 2000, 0.7, 0.18); },
  ko() { this.tone(110, 98, 1.8, 'triangle', 0.5); this.tone(166, 150, 1.4, 'sine', 0.25); this.noise(0.5, 400, 120, 0.6, 0.4); },
  block() { this.tone(1400, 900, 0.12, 'square', 0.08); this.noise(0.08, 5000, 3000, 2, 0.3); },
  parry() { this.tone(1800, 2400, 0.25, 'triangle', 0.3); this.tone(2700, 2700, 0.35, 'sine', 0.15); },
  gbreak() { this.noise(0.4, 2000, 200, 0.8, 0.6); this.tone(300, 80, 0.4, 'square', 0.15); },
  roar() { this.noise(0.8, 320, 110, 0.5, 0.8); this.tone(95, 60, 0.8, 'sawtooth', 0.22); },
  special() { this.tone(220, 440, 0.45, 'triangle', 0.3); this.tone(330, 660, 0.45, 'sine', 0.15); },
  grab() { this.noise(0.1, 400, 1200, 1, 0.35); this.tone(150, 80, 0.14, 'sine', 0.4); },
};

/* ----------------------------- music and crowd (Web Audio, all synthesized) -----------------------------
 * Signal path: music, effects and crowd each have their own gain, then one master compressor used as a limiter.
 * Nothing here touches the simulation: it only reads the game state and the events both players' browsers already get. */
const NOISE_SECS = 3, MUSIC_LEVEL = 0.27, CROWD_LEVEL = 1.6, FX_LEVEL = 1.4;
function makeNoise(c) {
  const buf = c.createBuffer(1, c.sampleRate * NOISE_SECS, c.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}
function gainNode(c, v, to) { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
function filterNode(c, type, f, q, to) { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (to) n.connect(to); return n; }

/* builds the whole chain on a context: the live one, or an offline one when a test wants to measure the sound */
function makeMix(c, noise) {
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.25;
  /* browsers add make-up gain (about 1.39 with these settings); this brings quiet sound back to where it was */
  const trim = gainNode(c, 0.72), safe = c.createWaveShaper(), curve = new Float32Array(2049);
  /* last safety: straight through up to 0.7, then rounds off and never passes 0.84, however many sounds land at once */
  for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.14 * Math.tanh((a - 0.7) / 0.14)); }
  safe.curve = curve;
  lim.connect(trim); trim.connect(safe); safe.connect(c.destination);
  const m = { c, noise: noise || makeNoise(c), fx: gainNode(c, FX_LEVEL, lim), crowd: gainNode(c, CROWD_LEVEL, lim), music: gainNode(c, MUSIC_LEVEL), busy: [], top: 0 };
  /* less of the deep lows that small speakers cannot play anyway */
  const shelf = filterNode(c, 'lowshelf', 170, 0.7, filterNode(c, 'highpass', 42, 0.7, lim));
  shelf.gain.value = -5; m.music.connect(shelf);
  m.duck = gainNode(c, 1, m.music);     /* themes go through here and dip for dialogue, knockouts and stings */
  m.sting = gainNode(c, 1.35, m.music); /* stings do not dip */
  return m;
}
/* a channel of the mix with a dry path and a short echo off the arena wall; `echo` is in seconds and fits the tempo */
function makeChannel(m, to, v, echo) {
  const c = m.c, out = gainNode(c, v, to), wet = gainNode(c, 1), dl = c.createDelay(0.5), lp = filterNode(c, 'lowpass', 1900, 0.5), fb = gainNode(c, 0.36);
  dl.delayTime.value = echo;
  wet.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(out);
  return { out, wet, cut() { for (const n of [out, wet, dl, lp, fb]) n.disconnect(); } };
}
const glide = (param, v, t, tau) => param.setTargetAtTime(v, t, tau);

/* One note: sources that start and stop together, through one envelope. Returns null when too many notes sound at once. */
const MAX_NOTES = 26;
function startNote(m, t, len, dest) {
  m.busy = m.busy.filter(b => b[1] > t - 0.5);
  let n = 1;
  for (const b of m.busy) if (b[0] <= t && b[1] > t) n++;
  if (n > MAX_NOTES) return null;
  m.busy.push([t, t + len]); m.top = Math.max(m.top, n);
  const c = m.c, env = gainNode(c, 0, dest), nodes = [env];
  let first = true;
  const run = s => {
    if (first) { first = false; s.onended = () => { for (const k of nodes) k.disconnect(); }; }
    nodes.push(s); s.stop(t + len);
  };
  const N = {
    env, keep(k) { nodes.push(k); return k; },
    /* f0 slides to f1 over `slide` seconds */
    osc(type, f0, f1, slide, vol, to) {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + slide);
      o.connect(N.keep(gainNode(c, vol, to || env)));
      o.start(t); run(o);
      return o;
    },
    /* filtered noise with its own quick fade */
    hiss(type, f, q, vol, dec) {
      const s = c.createBufferSource(); s.buffer = m.noise;
      const g = N.keep(gainNode(c, 0, env)), fl = N.keep(filterNode(c, type, f, q, g));
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
      s.connect(fl);
      s.start(t, Math.random() * (NOISE_SECS - 1)); run(s);
    },
    /* rises in `att`, holds (sinking a little), then fades to nothing by the end of the note */
    shape(v, att, hold) {
      const g = env.gain;
      g.setValueAtTime(0, t); g.linearRampToValueAtTime(v, t + att);
      if (hold > att) g.linearRampToValueAtTime(v * 0.75, t + hold);
      g.exponentialRampToValueAtTime(0.0004, t + len - 0.01);
    },
  };
  return N;
}

/* the instruments: (mix, channel, start time, volume 0..1, pitch in Hz, length in seconds) */
const VOICES = {
  /* The drums settle on D and A, the notes of the drone. Big war drum: a sine that drops fast, an upper skin tone that small speakers can play, and the click of the beater */
  big(m, ch, t, v) {
    const n = startNote(m, t, 0.6, ch.out); if (!n) return;
    n.osc('sine', 150, 73.4, 0.09, 0.8); n.osc('triangle', 330, 146.8, 0.07, 0.3);
    n.hiss('bandpass', 1700, 0.8, 1.1, 0.04); n.shape(v, 0.002, 0);
  },
  mid(m, ch, t, v) {
    const n = startNote(m, t, 0.3, ch.out); if (!n) return;
    n.osc('sine', 330, 220, 0.05, 0.5); n.osc('triangle', 520, 293.7, 0.04, 0.16);
    n.hiss('bandpass', 2100, 0.8, 1, 0.045); n.shape(v, 0.002, 0);
  },
  /* frame drum: the soft one of the menu theme */
  frame(m, ch, t, v) {
    const n = startNote(m, t, 0.5, ch.out); if (!n) return;
    n.osc('sine', 165, 110, 0.08, 0.6); n.hiss('bandpass', 620, 0.7, 0.5, 0.07); n.shape(v, 0.005, 0);
  },
  rim(m, ch, t, v) {
    const n = startNote(m, t, 0.08, ch.out); if (!n) return;
    n.hiss('bandpass', 2400, 3, 3, 0.04); n.osc('triangle', 1150, 980, 0.03, 0.16); n.shape(v, 0.001, 0);
  },
  shake(m, ch, t, v) {
    const n = startNote(m, t, 0.08, ch.out); if (!n) return;
    n.hiss('bandpass', 6200, 0.8, 2.6, 0.05); n.shape(v, 0.008, 0);
  },
  /* low brass: a saw and its octave through a low-pass that opens with the note */
  brass(m, ch, t, v, f, d) {
    const n = startNote(m, t, d + 0.16, ch.out); if (!n) return;
    const lp = n.keep(filterNode(m.c, 'lowpass', 180, 1.1, n.env)), q = lp.frequency, top = Math.min(2800, 1050 + f * 3.5) * (0.6 + 0.4 * v);
    q.setValueAtTime(180, t); q.exponentialRampToValueAtTime(top, t + 0.07); q.exponentialRampToValueAtTime(Math.max(300, top * 0.45), t + d + 0.12);
    n.osc('sawtooth', f * 0.998, f * 0.998, 0, 0.34, lp); n.osc('sawtooth', f * 2.004, f * 2.004, 0, 0.26, lp);
    n.env.connect(n.keep(gainNode(m.c, 0.22, ch.wet)));
    n.shape(v, 0.04, d);
  },
  /* held notes ring on, quick ones stay short */
  lyre(m, ch, t, v, f, d) {
    const len = (f > 400 ? 1.1 : 1.5) * (d > 0.3 ? 1.8 : 1), n = startNote(m, t, len, ch.out); if (!n) return;
    n.osc('triangle', f, f, 0, 0.5); n.osc('sine', f * 2, f * 2, 0, 0.16);
    n.hiss('bandpass', Math.min(5000, f * 5), 1.5, 0.45, 0.02);
    n.env.connect(n.keep(gainNode(m.c, 0.4, ch.wet)));
    n.shape(v, 0.004, 0);
  },
  /* breathy flute: a sine whose vibrato arrives after the note has settled. Little echo: on a long pure note it would make some pitches jump out */
  flute(m, ch, t, v, f, d) {
    const n = startNote(m, t, d + 0.22, ch.out); if (!n) return;
    const a = n.osc('sine', f, f, 0, 0.5), vib = n.keep(gainNode(m.c, 0));
    n.osc('triangle', f, f, 0, 0.12);
    vib.connect(a.frequency); n.osc('sine', 4.8, 4.8, 0, 1, vib);
    vib.gain.setValueAtTime(0, t); vib.gain.linearRampToValueAtTime(f * 0.005, t + 0.5);
    n.hiss('bandpass', f * 2, 2, 0.12, 0.12);
    n.env.connect(n.keep(gainNode(m.c, 0.2, ch.wet)));
    n.shape(v, 0.07, d);
  },
};

/* ---- the score ----
 * A pattern is one bar. Drums: X loud, x normal, o soft, . rest. Melody: a note name, - holds it, . rest.
 * A part names its instrument, volume and one pattern per bar (_ is an empty bar). Every note stays inside the theme's mode. */
const MODES = { phrygianDominant: 'D Eb F# G A Bb C', dorian: 'D E F G A B C' };
const FIGHT_BARS = {
  b1: 'X.....x.X.....x.', b2: 'X.....x.X..x..x.', b3: 'X..x..x.X.x.X.X.', b4: 'X.......x.......', bw: 'x...........o...',
  m1: '..ox..o...ox..oo', m2: '..oox.o.o.o.x.xo', m3: 'o.x.o.x.o.x.xxxx', m4: '....x.......x.o.',
  h1: 'xooxooxoxooxooxo', h2: 'xooxooxoxoxoxxxx',
  r1: '......x.......x.', r2: '...x..x....x..x.',
  s1: 'x.o.x.o.x.o.x.o.', s2: 'xoooxoooxoooxooo',
  /* low brass: groups of 3 + 3 + 2 */
  o1: 'D2 - . D2 - . Eb2 - D2 - . . . . C2 -',
  o2: 'D2 - . D2 - . F#2 - G2 - . F#2 - . Eb2 -',
  o3: 'G2 - . G2 - . A2 - Bb2 - . A2 - . G2 -',
  o4: 'G2 - . G2 - . Eb2 - C2 - . C2 - . D2 -',
  o5: 'D2 - - . . . . . D2 - . . . . C2 -',
  o6: 'A2 - . A2 - . G2 - F#2 - . G2 - . A2 -',
  /* short answers on the lyre */
  l1: '. . . . . . . . A4 . G4 . F#4 - - -',
  l2: '. . . . . . . . C5 . Bb4 . A4 - - -',
  l3: 'A4 . . G4 . . A4 . Bb4 . . A4 . . G4 .',
  l4: '. . . . F#4 . G4 . A4 . F#4 . Eb4 . D4 -',
  l5: 'D4 . A4 . D4 . G4 . D4 . F#4 . D4 . G4 .',
  /* the long line on the flute */
  f1: 'A4 - - - - - - - Bb4 - - - A4 - - -', f2: 'G4 - - - - - - - F#4 - - - - - - .',
  f3: 'G4 - - - A4 - - - C5 - - - Bb4 - - -', f4: 'A4 - - - - - - - - - - - . . . .',
  f5: 'D5 - - - - - - - C5 - - - Bb4 - - -', f6: 'A4 - - - - - G4 - F#4 - - - - - - .',
  f7: 'G4 - - - - - F#4 - G4 - - - Eb4 - - -', f8: 'D4 - - - - - - - - - - - . . . .',
  /* high brass pushes when the fight is close to its end */
  p1: 'D3 . . D3 . . Eb3 . D3 . . . . . . .',
};
const MENU_BARS = {
  d1: 'x.....o.', d2: 'x..o....', d3: 'x...o.o.',
  a1: 'D4 . A4 . F4 . . .', a2: 'G4 . E4 . D4 . . .', a3: 'C4 . G4 . E4 . . .', a4: 'A3 . D4 . E4 . . .',
  a5: 'F4 . A4 . C5 . B4 .', a6: 'A4 . . . G4 . E4 .', a7: 'F4 . E4 . C4 . . .', a8: 'D4 . . . A3 . . .',
  c1: 'D4 . F4 . A4 . . .', c2: 'C4 . E4 . G4 . . .', c3: 'D4 . G4 . B4 . . .', c4: 'D4 . A4 . . . . .',
  f1: 'A4 - - - - - - -', f2: 'G4 - - - E4 - - -', f3: 'D5 - - - B4 - - -', f4: 'A4 - - - - - . .',
  f5: 'F4 - - - G4 - A4 -', f6: 'G4 - - - - - E4 -', f7: 'D4 - - - E4 - - -', f8: 'D4 - - - - - . .',
};
const TRACKS = {
  menu: {
    bpm: 70, echo: 15 / 70, level: 1.2, steps: 8, mode: 'dorian', bars: MENU_BARS, order: ['A', 'B'],
    drone: { notes: ['D2', 'D2', 'A2'], cut: 430, vol: 0.07 },
    sections: {
      A: [['frame', 1.4, 'd1 d2 d1 d2 d1 d2 d1 d3'], ['lyre', 0.8, 'a1 a2 a3 a4 a5 a6 a7 a8']],
      B: [['frame', 1.4, 'd1 d2 d1 d3 d1 d2 d1 d3'], ['lyre', 0.62, 'c1 c2 c3 c4 c1 c2 c3 c4'], ['flute', 0.22, 'f1 f2 f3 f4 f5 f6 f7 f8']],
    },
  },
  fight: {
    bpm: 110, echo: 30 / 110, level: 1, steps: 16, mode: 'phrygianDominant', bars: FIGHT_BARS, order: ['A', 'B', 'C'],
    drone: { notes: ['D2', 'D2', 'A2'], cut: 380, vol: 0.065 },
    sections: {
      /* while the fighters walk in: drone and a slow heavy drum */
      wait: [['big', 0.95, 'bw b4'], ['rim', 0.4, '_ r1']],
      /* after a K.O.: only the drone, so nothing fights with the sting */
      still: [['big', 0.6, '_']],
      A: [['big', 0.72, 'b1 b1 b1 b2 b1 b1 b1 b3'], ['mid', 0.85, 'm1 m1 m1 m2 m1 m1 m1 m3'], ['rim', 0.9, 'r1 r1 r1 r1 r1 r1 r1 r2'], ['shake', 0.8, 's1 s1 s1 s1 s1 s1 s1 s1'],
        ['brass', 0.64, 'o1 o1 o1 o2 o1 o1 o2 o4'], ['lyre', 0.46, '_ l1 _ l2 _ l1 _ l4']],
      B: [['big', 0.75, 'b2 b1 b2 b1 b2 b1 b2 b3'], ['mid', 0.85, 'm2 m1 m2 m1 m2 m1 m2 m3'], ['rim', 0.9, 'r2 r2 r2 r2 r2 r2 r2 r2'], ['shake', 0.8, 's2 s2 s2 s2 s2 s2 s2 s2'],
        ['brass', 0.64, 'o3 o2 o3 o4 o3 o2 o6 o4'], ['lyre', 0.42, '_ l5 _ l4 l3 l5 _ l4']],
      C: [['big', 0.72, 'b4 b4 b4 b1 b1 b1 b1 b3'], ['mid', 0.8, 'm4 m4 m4 m1 m1 m1 m1 m3'], ['rim', 0.9, '_ r1 _ r1 r1 r1 r1 r2'], ['shake', 0.8, 's1 s1 s1 s1 s2 s2 s2 s2'],
        ['brass', 0.6, 'o5 o5 o5 o5 o1 o1 o4 o1'], ['flute', 0.19, 'f1 f2 f3 f4 f5 f6 f7 f8']],
    },
    /* the extra layer: somebody is under 30 percent health, or this round decides the match */
    hot: [['mid', 0.5, 'h1 h1 h1 h2 h1 h1 h1 h2'], ['brass', 0.26, 'p1 _ p1 _ p1 _ _ _']],
  },
};
/* stings are played once, over or between the themes */
const STINGS = {
  round: { bpm: 110, steps: 16, mode: 'phrygianDominant', bars: { b: 'X...............', h: 'D3 - A3 - - - - - . . . . . . . .', l: 'D2 - - - - - - - . . . . . . . .' },
    parts: [['big', 0.8, 'b'], ['brass', 0.5, 'h'], ['brass', 0.5, 'l']] },
  ko: { bpm: 96, steps: 16, mode: 'phrygianDominant', bars: { b: 'X.....x...x.....', h: 'Eb3 - D3 - - - - - - - - - . . . .', l: 'D2 - - - - - - - - - - - . . . .' },
    parts: [['big', 0.9, 'b'], ['brass', 0.5, 'h'], ['brass', 0.55, 'l']] },
  victory: { bpm: 100, steps: 16, mode: 'phrygianDominant', bars: {
    b1: 'X.....x.X.......', b2: 'X.....x.X..xxxxx', b3: 'X...............',
    t1: 'D3 - . D3 F#3 - . . A3 - - - - - G3 -', t2: 'F#3 - . G3 A3 - . . C4 - - - A3 - - -', t3: 'D4 - - - - - - - - - . . . . . .',
    u1: 'D3 - . D3 D3 - . . F#3 - - - - - D3 -', u2: 'D3 - . D3 F#3 - . . G3 - - - D3 - - -', u3: 'F#3 - - - - - - - - - . . . . . .',
    l1: 'D2 - . D2 D2 - . . D2 - - - - - - -', l2: 'D2 - . D2 D2 - . . C3 - - - A2 - - -', l3: 'D2 - - - - - - - - - . . . . . .',
    y3: 'D4 F#4 A4 D5 . . . . . . . . . . . .' },
    parts: [['big', 0.75, 'b1 b2 b3'], ['brass', 0.5, 't1 t2 t3'], ['brass', 0.36, 'u1 u2 u3'], ['brass', 0.45, 'l1 l2 l3'], ['lyre', 0.35, '_ _ y3']] },
  defeat: { bpm: 80, steps: 8, mode: 'dorian', bars: { b1: 'x...o...', b2: 'x.......', h1: 'A2 - G2 - F2 - E2 -', h2: 'D2 - - - - . . .', t1: 'D3 - - - C3 - - -', t2: 'A2 - - - - . . .' },
    parts: [['big', 0.5, 'b1 b2'], ['brass', 0.6, 'h1 h2'], ['brass', 0.38, 't1 t2']] },
};
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const noteHz = n => 440 * Math.pow(2, (SEMI[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12 * (+n.slice(-1) + 1) - 69) / 12);

/* turns parts into a list of steps, each with the notes that start there: { v: voice, vol, note, hz, d: length in steps } */
function readParts(T, parts) {
  const bars = Math.max(...parts.map(p => p[2].split(' ').length)), out = Array.from({ length: bars * T.steps }, () => []);
  for (const [v, vol, line] of parts) {
    line.split(' ').forEach((name, b) => {
      if (name === '_') return;
      const pat = T.bars[name], tune = pat.includes(' '), tok = tune ? pat.split(' ') : pat.split('');
      tok.forEach((k, i) => {
        if (k === '.' || k === '-') return;
        let d = 1;
        while (tune && tok[i + d] === '-') d++;
        out[b * T.steps + i].push({ v, vol: tune ? vol : vol * (k === 'X' ? 1 : k === 'x' ? 0.7 : 0.4), note: tune ? k : '', hz: tune ? noteHz(k) : 0, d });
      });
    });
  }
  return out;
}

const Music = {
  on: true, timer: 0, decks: [], stings: [], hold: 0, quiet: 0, ducked: 1, last: {},
  /* ---- playing: these work on any mix, live or offline ---- */
  score(id) {
    const T = TRACKS[id];
    if (!T.read) {
      T.read = {};
      for (const s of Object.keys(T.sections)) T.read[s] = readParts(T, T.sections[s]);
      if (T.hot) T.read.hot = readParts(T, T.hot);
    }
    return T.read;
  },
  stepLen: T => 240 / T.bpm / T.steps,
  /* a deck plays one theme; two decks overlap while themes cross-fade */
  newDeck(m, id, t, sec) {
    const T = TRACKS[id], c = m.c, ch = makeChannel(m, m.duck, 0, T.echo), D = { id, ch, sec, step: 0, t: t + 0.05, hot: false, end: 0, drone: [] };
    glide(ch.out.gain, T.level, t, 0.2); /* about 0.8 s to full level */
    const g = gainNode(c, T.drone.vol, ch.out), lp = filterNode(c, 'lowpass', T.drone.cut, 0.7, g);
    T.drone.notes.forEach((n, i) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = noteHz(n); o.detune.value = [-5, 5, 1][i];
      o.connect(lp); o.start(t); D.drone.push(o);
    });
    /* the drone breathes slowly */
    const l = c.createOscillator(), lg = gainNode(c, T.drone.vol * 0.25, g.gain);
    l.frequency.value = 0.11; l.connect(lg); l.start(t); D.drone.push(l);
    D.nodes = [g, lp, lg];
    return D;
  },
  dropDeck(D) {
    for (const o of D.drone) { try { o.stop(); } catch (e) { /* already stopped */ } o.disconnect(); }
    for (const n of D.nodes) n.disconnect();
    D.ch.cut();
  },
  play(m, ch, n, t, sl) { VOICES[n.v](m, ch, t, n.vol * (0.94 + Math.random() * 0.12), n.hz, n.d * sl * 0.94); },
  /* schedules every step of a deck that starts before `until` */
  fill(m, D, until) {
    const T = TRACKS[D.id], S = this.score(D.id), sl = this.stepLen(T);
    while (D.t < until) {
      /* steps missed while the page was stuck are skipped, so the beat stays where it was */
      if (D.t > m.c.currentTime) {
        for (const n of S[D.sec][D.step]) this.play(m, D.ch, n, D.t, sl);
        if (D.hot && S.hot && T.order.includes(D.sec)) for (const n of S.hot[D.step % S.hot.length]) this.play(m, D.ch, n, D.t, sl);
      }
      D.t += sl;
      if (++D.step >= S[D.sec].length) { D.step = 0; const i = T.order.indexOf(D.sec); if (i >= 0) D.sec = T.order[(i + 1) % T.order.length]; }
    }
  },
  playSting(m, id, t) {
    const T = STINGS[id], sl = this.stepLen(T), steps = T.read || (T.read = readParts(T, T.parts));
    return { id, ch: makeChannel(m, m.sting, 1, 30 / T.bpm), steps, sl, i: 0, t, end: t + steps.length * sl + 1.5 };
  },
  /* like a deck, a sting hands over its notes a little at a time */
  fillSting(m, s, until) {
    for (; s.i < s.steps.length && s.t < Math.min(until, s.end); s.i++, s.t += s.sl) if (s.t > m.c.currentTime - 0.02) for (const n of s.steps[s.i]) this.play(m, s.ch, n, Math.max(s.t, m.c.currentTime), s.sl);
  },

  /* ---- the live player ---- */
  live() { const m = Sound.mix; return m && m.c.state === 'running' && !document.hidden ? m : null; },
  /* called when the audio context exists, and again whenever the page comes back */
  wake() {
    if (!this.timer && Sound.mix && !document.hidden) this.timer = setInterval(() => this.tick(), 40);
  },
  sleep() { clearInterval(this.timer); this.timer = 0; },
  set(on) {
    this.on = !!on;
    const m = Sound.mix;
    if (!m) return;
    glide(m.music.gain, on ? MUSIC_LEVEL : 0, m.c.currentTime, 0.03);
    if (!on) { for (const D of this.decks) D.end = D.end || m.c.currentTime + 0.2; this.cutStings(0.03); this.hold = 0; this.quiet = 0; }
    this.tick();
  },
  cutStings(tau) { const m = Sound.mix; for (const s of this.stings) { glide(s.ch.out.gain, 0, m.c.currentTime, tau); s.end = Math.min(s.end, m.c.currentTime + tau * 6); } },
  /* plays a sting now; false when the music is off, so the caller can use a plain effect instead */
  sting(id, at) {
    const m = this.live();
    if (!m || !this.on) return false;
    try {
      const now = m.c.currentTime, s = this.playSting(m, id, at || now + 0.03);
      this.fillSting(m, s, now + 0.25);
      this.stings.push(s);
      if (id === 'victory' || id === 'defeat') this.quiet = s.end - 1;
    } catch (e) { return false; }
    return true;
  },
  /* looks at the game about 25 times a second and keeps the right music and crowd going */
  tick() {
    const m = this.live();
    if (!m) return;
    try {
      const now = m.c.currentTime, g = game, L = this.last;
      const over = !!g && !g.trailer && (g.phase === PHASE.WIN || !!(g.saga && g.saga.ended));
      const card = !!g && !!g.trailer && TRAILER[g.trailer.i] && TRAILER[g.trailer.i].k !== 'fight';
      const id = g && !over ? 'fight' : 'menu', talk = !!talkState;
      if (g !== L.g && !(g && g.trailer && L.g)) { this.cutStings(0.12); Crowd.stop(m, 0.2); this.hold = 0; this.quiet = 0; }
      if (id === 'fight') this.hold = 0;
      const wait = id === 'fight' && (g.phase === PHASE.INTRO || (card && g.trailer.i === 0));
      const starts = id === 'fight' && !g.trailer && g.phase === PHASE.FIGHT && g.pt <= FIGHT_BANNER && (L.g !== g || L.ph !== PHASE.FIGHT);
      if (L.ph === PHASE.WIN && g && g.phase !== PHASE.WIN) { this.cutStings(0.12); Crowd.stop(m, 0.2); this.quiet = 0; }

      if (this.on) {
        let D = this.decks.find(d => !d.end);
        if (D && D.id !== id) { glide(D.ch.out.gain, 0, now, 0.2); D.end = now + 1.1; D = null; }
        if (!D && now >= this.hold) this.decks.push(D = this.newDeck(m, id, now, id === 'fight' ? (wait ? 'wait' : 'A') : 'A'));
        if (D && id === 'fight') {
          const order = TRACKS.fight.order, need = (g.winRounds || WIN_ROUNDS) - 1, last = !g.tut && !g.trailer && g.players.every(p => p.wins >= need);
          const aside = wait ? 'wait' : !g.trailer && g.phase === PHASE.KO ? 'still' : '';
          if (aside ? D.sec !== aside : !order.includes(D.sec)) { D.step = 0; D.sec = aside || (last ? 'B' : order[g.trailer ? 0 : (g.round - 1) % 3]); } /* the deciding round opens on the busiest section */
          if (starts) this.sting('round', Math.max(D.t, now + 0.01));
          D.hot = !g.trailer && g.phase === PHASE.FIGHT && (last || g.players.some(p => p.hp < p.maxHp * 0.3));
        }
        const duck = now < this.quiet ? 0.1 : talk || (id === 'fight' && g.phase === PHASE.KO) ? 0.5 : 1;
        if (duck !== this.ducked) { glide(m.duck.gain, duck, now, duck < this.ducked ? 0.06 : 0.3); this.ducked = duck; }
      }
      for (const d of this.decks) if (d.end && now >= d.end) { this.dropDeck(d); d.gone = true; } else this.fill(m, d, Math.min(now + 0.2, d.end || Infinity));
      this.decks = this.decks.filter(d => !d.gone);
      this.stings = this.stings.filter(s => { if (now < s.end) { this.fillSting(m, s, now + 0.25); return true; } s.ch.cut(); return false; });

      Crowd.tick(m, now, over, true);
      if (starts) Crowd.cheer(0.4);
      if (g && !g.trailer && g.phase === PHASE.FIGHT) {
        /* the crowd holds its breath the first time a fighter is down to the last hit */
        const low = g.players.some(p => p.hp > 0 && p.hp <= p.maxHp * 0.12);
        if (low && !L.low) Crowd.gasp();
        L.low = low;
      } else L.low = false;
      L.g = g; L.ph = g ? g.phase : -1;
    } catch (e) { if (!this.warned) { this.warned = true; console.error('[Brawlz music]', e); } }
  },
  /* the end of a match, on the win screen or the story result */
  result(won, plain, chant) {
    if (!this.sting(won ? 'victory' : 'defeat')) { plain(); return; }
    if (won && chant && Sound.enabled) this.quiet = Sound.ctx.currentTime + Crowd.WIN_SECS; /* the theme comes back after the chant */
    this.hold = this.quiet;
  },

  /* ---- for tests ---- */
  /* every note of a track or sting: [section, step, voice, note] */
  notes(id) {
    const S = TRACKS[id] ? this.score(id) : { sting: readParts(STINGS[id], STINGS[id].parts) }, out = [];
    for (const s of Object.keys(S)) S[s].forEach((ns, i) => { for (const n of ns) out.push([s, i, n.v, n.note]); });
    return out;
  },
  /* Renders into an offline context through the same mix as the game and resolves to the AudioBuffer.
   * what: 'menu', 'fight', 'fight:hot', 'fight:B', a sting name, 'crowd', 'cheer', 'roar', 'gasp', 'win', 'hit', or a function (mix, seconds, sound). */
  renderOffline(what, secs, rate = 44100) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC) return Promise.reject(new Error('no offline audio'));
    const c = new OC(2, Math.ceil(secs * rate), rate), m = makeMix(c);
    const snd = Object.assign(Object.create(Sound), { ctx: c, mix: m, noiseBuf: m.noise, at: 0.05, ok: () => true });
    const [id, opt] = typeof what === 'string' ? what.split(':') : [];
    if (typeof what === 'function') what(m, secs, snd);
    else if (TRACKS[id]) { const D = this.newDeck(m, id, 0, TRACKS[id].sections[opt] ? opt : 'A'); D.hot = opt === 'hot'; this.fill(m, D, secs); }
    else if (STINGS[id]) this.fillSting(m, this.playSting(m, id, 0.05), secs);
    else if (id === 'crowd') { const b = Crowd.makeBed(m, 0); for (let t = 0; t < secs; t += 1.3) Crowd.swell(b, t, 1); }
    else if (id === 'gasp') Crowd.playGasp(m, 0.05);
    else if (id === 'win') Crowd.playWin(m, 0.05);
    else if (id === 'cheer' || id === 'roar') Crowd.playCheer(m, 0.05, id === 'roar' ? 1 : 0.5);
    else if (id === 'hit') snd.hit(true);
    c.mixInfo = m;
    return c.startRendering();
  },
};

/* ---- the crowd ----
 * Many voices are suggested by noise in two bands (the body of a voice and its edge) that flutters at a few beats a second.
 * Bigger reactions add a handful of rough, sliding voices under the noise. There are never words. */
const Crowd = {
  bed: null, now: null, muted: false,
  /* one reaction channel; everything in it is stopped and disconnected together */
  group(m, t, len) {
    const c = m.c, out = gainNode(c, 1, m.crowd), nodes = [out], srcs = [];
    const keep = n => (nodes.push(n), n);
    const G = {
      out, t, end: t + len, keep,
      src(s, at, off, stop) { if (off == null) s.start(at); else s.start(at, off); s.stop(stop || t + len); srcs.push(s); return keep(s); },
      noise(rate, to) {
        const s = c.createBufferSource(); s.buffer = m.noise; s.loop = true; s.playbackRate.value = rate; s.connect(to);
        return G.src(s, t, Math.random() * (NOISE_SECS - 0.5));
      },
      osc(type, f, to) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); return G.src(o, t); },
      halt(at) { for (const s of srcs) { try { s.stop(at); } catch (e) { /* already over */ } } },
      cut() { for (const n of nodes) n.disconnect(); },
    };
    return G;
  },
  /* left and right noise, each in two fluttering bands; returns the gain that shapes the whole */
  voicesOfNoise(m, G, f1, f2, deep) {
    const c = m.c, env = G.keep(gainNode(c, 0, G.out)), mg = G.keep(c.createChannelMerger(2));
    mg.connect(env);
    for (const side of [0, 1]) {
      const pre = G.keep(gainNode(c, 1));
      G.noise(0.9 + side * 0.13, pre);
      [[f1 * (1 + side * 0.12), 1.1, 1, 3.3 + side * 1.4], [f2 * (1 - side * 0.1), 1.4, 0.42, 5.7 - side * 1.6]].forEach(([f, q, v, rate]) => {
        const g = G.keep(c.createGain()); g.gain.value = v; g.connect(mg, 0, side);
        pre.connect(G.keep(filterNode(c, 'bandpass', f, q, g)));
        G.osc('sine', rate, G.keep(gainNode(c, v * deep, g.gain)));
      });
    }
    return env;
  },
  makeBed(m, t) {
    const G = this.group(m, t, 36000), env = this.voicesOfNoise(m, G, 820, 2450, 0.28);
    return { G, env, next: 0, level: 0 };
  },
  swell(b, t, level) { glide(b.env.gain, level * (0.02 + Math.random() * 0.018), t, 0.5); b.next = t + 1 + Math.random() * 1.2; b.level = level; },

  /* size 0..1: a short cheer up to a full roar */
  playCheer(m, t, size) {
    const c = m.c, len = 0.9 + size * 2.1, G = this.group(m, t, len), att = 0.15 + size * 0.3, hold = len * 0.35, v = 0.04 + size * 0.2; /* people need a moment to react */
    const shape = (g, k) => { g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(k, t + att); g.linearRampToValueAtTime(k * 0.75, t + hold); g.exponentialRampToValueAtTime(0.0004, t + len - 0.02); };
    const env = this.voicesOfNoise(m, G, 880 + size * 120, 2300 + size * 300, 0.3);
    shape(env.gain, v);
    /* an open "ah" shape shared by a few voices that each rise and fall in their own time */
    const vox = G.keep(gainNode(c, 0, G.out)), a = G.keep(filterNode(c, 'bandpass', 760, 2.5, vox)), b = G.keep(filterNode(c, 'bandpass', 1180, 3, vox));
    shape(vox.gain, v * 0.5);
    for (let i = 0, n = 3 + Math.round(size * 4); i < n; i++) {
      const g = G.keep(gainNode(c, 0.5 / Math.sqrt(n))), f = 150 + i * 34 + Math.random() * 30, up = t + 0.12 + Math.random() * 0.3;
      g.connect(a); g.connect(b);
      const o = G.osc('sawtooth', f, g);
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (1.12 + Math.random() * 0.25), up);
      o.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.15), t + len);
      G.osc('sine', 5 + Math.random() * 4, G.keep(gainNode(c, f * 0.02, o.frequency)));
    }
    if (size >= 0.6) this.claps(m, G, t + 0.4, len - 0.5, 9, 0.16 * size);
    return G;
  },
  /* many hands clapping: steady noise whose gain jumps up at random moments, so it costs a few nodes and not one per clap */
  claps(m, G, t, len, rate, v) {
    for (const f of [1150, 1600, 2200]) {
      const g = G.keep(gainNode(m.c, 0, G.out));
      G.noise(1, G.keep(filterNode(m.c, 'bandpass', f, 1.6, g)));
      for (let at = t + Math.random() / rate; at < t + len; at += 0.03 + Math.random() * 1.6 / rate) this.clap(g.gain, at, v * Math.min(1, 2.5 * (t + len - at) / len) * (0.5 + Math.random() * 0.5));
    }
  },
  clap(g, at, v) { g.setValueAtTime(Math.max(0.001, v), at); g.exponentialRampToValueAtTime(0.0004, at + 0.028); },
  /* a sharp breath in, then a low murmur */
  playGasp(m, t) {
    const c = m.c, G = this.group(m, t, 1.3), air = G.keep(gainNode(c, 0, G.out)), bp = G.keep(filterNode(c, 'bandpass', 1100, 1.2, air));
    G.noise(1.05, bp);
    bp.frequency.setValueAtTime(1000, t); bp.frequency.exponentialRampToValueAtTime(2300, t + 0.26);
    air.gain.setValueAtTime(0.0001, t); air.gain.linearRampToValueAtTime(0.17, t + 0.2); air.gain.exponentialRampToValueAtTime(0.0004, t + 0.4);
    const env = this.voicesOfNoise(m, G, 480, 950, 0.3).gain;
    env.setValueAtTime(0, t); env.setValueAtTime(0.0004, t + 0.34); env.linearRampToValueAtTime(0.08, t + 0.5); env.exponentialRampToValueAtTime(0.0004, t + 1.28);
    return G;
  },
  /* the whole stand shouts two notes: a short one, then a long one that falls away */
  playOle(m, t) {
    const c = m.c, G = this.group(m, t, 1.2), env = G.keep(gainNode(c, 0, G.out)), a = G.keep(filterNode(c, 'bandpass', 470, 2, env)), b = G.keep(filterNode(c, 'bandpass', 900, 2.4, env)), breath = G.keep(gainNode(c, 1.2));
    breath.connect(a); breath.connect(b); G.noise(0.95, breath);
    for (const f of [116, 119.5, 155, 158, 233]) {
      const g = G.keep(gainNode(c, 0.15)), o = G.osc('sawtooth', f, g), d = o.detune, r = t + Math.random() * 0.03; g.connect(a); g.connect(b);
      d.setValueAtTime(-120, r); d.linearRampToValueAtTime(0, r + 0.08); d.setValueAtTime(0, r + 0.2); d.linearRampToValueAtTime(420, r + 0.27); d.linearRampToValueAtTime(250, t + 1.05);
    }
    /* "o" is round, "e" is bright */
    a.frequency.setValueAtTime(440, t + 0.18); a.frequency.linearRampToValueAtTime(520, t + 0.27); b.frequency.setValueAtTime(800, t + 0.18); b.frequency.linearRampToValueAtTime(1900, t + 0.28);
    const e = env.gain;
    e.setValueAtTime(0.0004, t); e.linearRampToValueAtTime(0.24, t + 0.06); e.linearRampToValueAtTime(0.05, t + 0.2); e.linearRampToValueAtTime(0.28, t + 0.3); e.linearRampToValueAtTime(0.18, t + 0.6); e.exponentialRampToValueAtTime(0.0004, t + 1.12);
    return G;
  },
  /* the win screen: a roar, applause, then a wordless chant on the beat with claps on the fourth */
  /* for the player who lost: quieter, shorter and without the chant, so the low phrase can be heard */
  WIN_SECS: 12, LOST_SECS: 6,
  playWin(m, t, lost) {
    const c = m.c, secs = lost ? this.LOST_SECS : this.WIN_SECS, G = this.group(m, t, secs + 1), env = this.voicesOfNoise(m, G, 950, 2500, 0.3).gain, beat = 0.6, t0 = t + 8 * beat;
    env.setValueAtTime(0.0001, t); env.linearRampToValueAtTime(0.2, t + 0.2); env.linearRampToValueAtTime(0.13, t + 1.6); env.linearRampToValueAtTime(0.05, t + 4.2);
    env.linearRampToValueAtTime(0.035, t + secs - 1); env.linearRampToValueAtTime(0, t + secs + 0.9);
    this.claps(m, G, t + 0.3, 4.6, 26, 0.1);
    if (lost) { G.out.gain.value = 0.4; return G; }
    const ho = G.keep(gainNode(c, 0, G.out)), a = G.keep(filterNode(c, 'bandpass', 480, 2, ho)), b = G.keep(filterNode(c, 'bandpass', 880, 2.5, ho)), hand = G.keep(gainNode(c, 0, G.out));
    const breath = G.keep(gainNode(c, 1.3)); breath.connect(a); breath.connect(b); G.noise(0.95, breath);
    const men = [108, 111.5, 146, 149, 220].map(f => {
      const g = G.keep(gainNode(c, 0.13)), o = G.osc('sawtooth', f, g); g.connect(a); g.connect(b);
      G.osc('sine', 5 + Math.random() * 2, G.keep(gainNode(c, 12, o.detune)));
      return o.detune;
    });
    G.noise(1.1, G.keep(filterNode(c, 'bandpass', 1500, 1.1, hand)));
    ho.gain.setValueAtTime(0.0004, t); hand.gain.setValueAtTime(0.0004, t);
    for (let i = 0; i < 12; i++) {
      const at = t0 + i * beat, v = 0.24 * (i < 8 ? 1 : 0.65);
      if (i % 4 === 3) { this.clap(hand.gain, at, v); this.clap(hand.gain, at + beat / 2, v); continue; }
      ho.gain.setValueAtTime(0.0004, at); ho.gain.linearRampToValueAtTime(v, at + 0.08); ho.gain.linearRampToValueAtTime(v * 0.7, at + 0.18); ho.gain.exponentialRampToValueAtTime(0.0004, at + 0.42);
      /* each voice scoops up to its note a little late and falls away again */
      for (const p of men) { const r = at + Math.random() * 0.04; p.setValueAtTime(-180, r); p.linearRampToValueAtTime(40, r + 0.09); p.linearRampToValueAtTime(-250, at + 0.42); }
    }
    return G;
  },

  /* ---- live ---- */
  /* one reaction at a time: a clearly bigger moment takes over, anything else is skipped until `rest` seconds have passed. True when it starts. */
  react(size, rest, make) {
    const m = Music.live();
    if (!m || !Sound.ok()) return false;
    if (game && !game.trailer && game.phase !== PHASE.WIN) return false; /* during a fight it sounded like static: the stands wait for the end of the match */
    try {
      const t = m.c.currentTime, N = this.now;
      if (N && t < N.free && size < N.size + 0.149) return false;
      this.stop(m, 0.1);
      const G = make(m, t + 0.04);
      this.now = { G, size, free: t + rest };
      return true;
    } catch (e) { return false; /* no crowd is better than no game */ }
  },
  old: [],
  stop(m, tau) {
    const N = this.now, t = m.c.currentTime;
    this.now = null;
    if (!N || !N.G) return;
    if (t < N.G.end) { glide(N.G.out.gain, 0, t, tau); N.G.end = Math.min(N.G.end, t + tau * 6); N.G.halt(N.G.end); }
    this.old.push(N.G);
  },
  cheer(size) { this.react(size, 2.4 + size * 1.6, (m, t) => this.playCheer(m, t, size)); },
  gaspAt: -9,
  gasp() {
    const m = Music.live();
    if (!m || m.c.currentTime < this.gaspAt + 3) return;
    if (this.react(0.8, 0.9, (m, t) => this.playGasp(m, t))) this.gaspAt = m.c.currentTime;
  },
  tick(m, t, inArena, soft) {
    if (this.muted === Sound.enabled) { this.muted = !Sound.enabled; glide(m.crowd.gain, this.muted ? 0 : CROWD_LEVEL, t, 0.03); if (this.muted) this.stop(m, 0.03); }
    const want = inArena && Sound.enabled;
    if (want && !this.bed) this.bed = this.makeBed(m, t);
    const b = this.bed, level = soft ? 0.5 : 1;
    if (b && want && (t >= b.next || b.level !== level)) this.swell(b, t, level);
    if (b && !want) { glide(b.env.gain, 0, t, 0.15); b.G.end = t + 0.9; b.G.halt(b.G.end); this.old.push(b.G); this.bed = null; }
    if (this.now && this.now.G && t > this.now.G.end) { this.old.push(this.now.G); this.now.G = null; } /* over, but its rest still counts */
    this.old = this.old.filter(G => { if (t < G.end + 0.1) return true; G.cut(); return false; });
  },
  /* how much the stands care about each game event */
  event(ev) {
    switch (ev.k) {
      case 'hit': if (!ev.g && !ev.a && (ev.la || ev.hv || ev.fin)) this.cheer(ev.la ? 0.55 : ev.pu ? 0.5 : ev.hv ? 0.4 : 0.3); break;
      case 'parry': this.cheer(0.5); break;
      case 'ole': this.react(0.9, 2, (m, t) => this.playOle(m, t)); break;
      case 'call': this.cheer(0.45); break; /* he is asking them, after all */
      case 'thud': this.cheer(0.3); break; /* a throw or a knockdown lands */
      case 'wall': case 'gbreak': this.cheer(0.6); break;
      case 'finish': this.gasp(); break;
      case 'execd': case 'ko': this.cheer(1); break;
      case 'win': { const lost = ev.w != null && !!game && ev.w !== game.me; this.react(2, lost ? this.LOST_SECS : this.WIN_SECS, (m, t) => this.playWin(m, t, lost)); break; }
    }
  },
};
/* A hidden page goes silent and the audio clock stops with it, so the music picks up on the same beat. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { Music.sleep(); if (Sound.ctx && Sound.ctx.state === 'running') Sound.ctx.suspend().catch(() => {}); } else if (Sound.ctx) Sound.init();
});
window.addEventListener('pagehide', () => Music.sleep());
window.addEventListener('pageshow', () => Music.wake());
/* some phones only let the sound come back on the next touch or key */
for (const k of ['pointerup', 'touchend', 'keydown']) window.addEventListener(k, () => { if (Sound.ctx && Sound.ctx.state !== 'running' && !document.hidden) Sound.init(); }, { passive: true });

/* ----------------------------- 이펙트 ----------------------------- */
const fx = { parts: [], slashes: [], texts: [], rings: [], bursts: [], streaks: [], cutin: null, shake: 0, flash: 0, zoom: 0, zx: W / 2, zy: H / 2, stains: [], combo: null, slow: 0, koT: -1, cine: 0, bars: 0, exec: 0, marks: [] }; /* marks: craters, and arrows stuck in the sand */

function impact(x, y, col, big) {
  fx.bursts.push({ x, y, r: big ? 70 : 40, life: big ? 14 : 9, max: big ? 14 : 9, col });
  const n = big ? 10 : 6;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    fx.streaks.push({ x, y, a, len: (big ? 70 : 40) + Math.random() * 30, w: big ? 4 : 3, life: 10, max: 10, col: i % 2 ? '255,253,240' : col });
  }
  if (big) { fx.zoom = Math.max(fx.zoom, 0.09); fx.zx = x; fx.zy = y; }
}

function sparks(x, y, n, col, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * speed;
    fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, r: 1.2 + Math.random() * 2.2, life: 22, max: 22, col, g: 0.18 });
  }
}

/* Ink stains left on the ground by every clean hit; they build up over the match. */
function addStains(ev) {
  if (!game) return;
  const p = game.players.find(q => q.idx === ev.t);
  const gy = groundSy(p ? (p.rz || 0) : 0), big = ev.hv || ev.fin;
  for (let i = 0, n = big ? 4 : 2; i < n; i++) {
    const r = (big ? 10 : 5) + Math.random() * 12;
    fx.stains.push({ x: ev.x + (Math.random() - 0.5) * 90, y: gy + 2 + Math.random() * 10, rx: r, ry: r * (0.22 + Math.random() * 0.1),
      rot: (Math.random() - 0.5) * 0.5, a: 0.14 + Math.random() * 0.14, red: Math.random() < 0.35, life: 1500 });
  }
  if (fx.stains.length > 80) fx.stains.splice(0, fx.stains.length - 80);
}

function popText(x, y, txt, size, col, life = 50) {
  fx.texts.push({ x, y, txt, life, max: life, size, col });
}

/* blows in an execution that leave no stains */
const BLOODLESS = { tap: 1, ink: 1, soft: 1, dust: 1, bonk: 1 };

function handleEvent(ev) {
  if (!game || !game.menu) Crowd.event(ev);
  switch (ev.k) {
    case 'sw':
      if (ev.kick) Sound.noise(0.1, 700, 1600, 0.8, 0.2);
      else Sound.swing(ev.c === 'guanyu' || ev.c === 'lubu' || ev.c === 'enforcer');
      break;
    case 'dash': {
      Sound.dash();
      for (let i = 0; i < 8; i++) {
        fx.parts.push({ x: ev.x + (Math.random() - 0.5) * 20, y: ev.y - 2, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 1.5, r: 3 + Math.random() * 4, life: 24, max: 24, col: 'rgba(120,100,80,', g: -0.02 });
      }
      break;
    }
    case 'hit': {
      Sound.hit(ev.hv);
      if (!ev.a) addStains(ev);
      if (game && game.mode !== 'story' && !ev.g) {
        const c0 = fx.combo;
        fx.combo = { t: ev.t, n: c0 && c0.t === ev.t ? c0.n + 1 : 1, gap: 70, pop: 1 };
      }
      const n = ev.hv ? 26 : 14;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * (ev.hv ? 8 : 5);
        fx.parts.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, r: 1.5 + Math.random() * 3.5, life: 30, max: 30, col: Math.random() < 0.55 ? 'rgba(31,26,23,' : 'rgba(168,40,32,', g: 0.25 });
      }
      fx.slashes.push({ x: ev.x, y: ev.y, a: -0.6 + Math.random() * 1.2, len: ev.hv || ev.fin ? 90 : 55, life: 16, max: 16 });
      impact(ev.x, ev.y, rgbOf((CHAR[ev.c] && CHAR[ev.c].fx) || '#a8322a'), !!ev.fin);
      if (ev.w) popText(ev.x, ev.y - 20, `-${ev.d}`, 18, INK);
      else popText(ev.x, ev.y - 20, (ev.a ? '' : '-') + ev.d, ev.fin ? 38 : ev.hv ? 34 : 24, RED);
      /* one word beside the number, the most important one */
      if (ev.hb) popText(clamp(ev.x, 70, W - 70), Math.min(ev.y - 50, GROUND - 184), 'HIT BACK', 24, '#c98a12', 50); /* above SIGNATURE, which comes with it */
      else if (ev.la) popText(ev.x, ev.y - 50, 'LAUNCH!', 26, '#c98a12', 50);
      else if (ev.m) popText(ev.x, ev.y - 50, ev.m === 'l' ? 'LOW!' : ev.m === 'x' ? 'STOPPED!' : 'OVERHEAD!', 20, RED, 46);
      else if (ev.pu) popText(ev.x, ev.y - 50, 'PUNISH!', 22, '#c98a12', 46);
      fx.shake = Math.max(fx.shake, ev.fin ? 10 : ev.g ? 3 : ev.hv ? 12 : 5);
      if (ev.hv && !ev.g) fx.flash = 0.35;
      if (game && !game.menu && ev.t === game.me && navigator.vibrate) { try { navigator.vibrate(ev.hv ? 60 : 25); } catch (e) { /* ignore */ } }
      if (game && ev.t === game.me && (ev.hv || ev.fin)) gpRumble(120, 0.35, 0.3);
      break;
    }
    case 'gko':
      Sound.hit(true);
      sparks(ev.x, ev.y, 12, 'rgba(31,26,23,', 6);
      fx.shake = Math.max(fx.shake, 6);
      break;
    case 'score':
      popText(ev.x, ev.y, `+${ev.d}${ev.wave ? ' wave bonus' : ''}`, ev.wave ? 22 : 18, '#c98a12', 45);
      break;
    case 'heal':
      Sound.tone(660, 990, 0.18, 'triangle', 0.2);
      popText(ev.x, ev.y, `+${ev.d}`, 24, '#2e8b3d', 50);
      break;
    case 'carrot':
      Sound.tone(520, 780, 0.14, 'triangle', 0.18);
      popText(ev.x, ev.y, `Horse +${ev.d}`, 20, '#e07028', 40);
      break;
    case 'loot':
      Sound.tone(400, 700, 0.12, 'square', 0.12);
      popText(ev.x, ev.y, `Got ${ev.d}!`, 18, '#3d5a80', 40);
      popText(ev.x, ev.y - 22, 'Strike in place: own weapon', 12, '#6b7a90', 55);
      break;
    case 'loot_drop':
      Sound.tone(320, 220, 0.1, 'triangle', 0.12);
      popText(ev.x, ev.y, `Dropped ${ev.d} · own weapon`, 16, '#3d5a80', 42);
      break;
    case 'mount':
      Sound.tone(280, 420, 0.16, 'triangle', 0.2);
      popText(ev.x, ev.y, 'Mounted!', 22, '#6b5a45', 42);
      popText(ev.x, ev.y - 28, 'Jump ×2 to dismount', 14, '#8a7355', 70);
      break;
    case 'dismount':
    case 'dismount_force':
      popText(ev.x, ev.y, ev.k === 'dismount_force' ? 'Horse tired!' : 'Dismount', 18, '#6b5a45', 36);
      break;
    case 'horse':
      popText(ev.x, ev.y, `Horse -${ev.d}`, 16, '#8a7355', 28);
      break;
    case 'shoot':
      Sound.tone(520, 180, 0.12, 'triangle', 0.15);
      break;
    case 'land':
      if (ev.sk) sparks(ev.x + 8, ev.y - 4, 16, 'rgba(255,190,60,', 6);
      for (let i = 0; i < (ev.hv ? 18 : 8); i++) {
        const d = Math.random() < 0.5 ? -1 : 1;
        fx.parts.push({ x: ev.x + d * Math.random() * 12, y: ev.y - 2, vx: d * (1 + Math.random() * (ev.hv ? 5 : 3)), vy: -Math.random() * 2, r: 3 + Math.random() * 5, life: 26, max: 26, col: 'rgba(120,100,80,', g: -0.02 });
      }
      if (ev.hv) {
        fx.rings.push({ x: ev.x, y: ev.y - 4, r: 10, grow: 7, life: 18, max: 18, col: '120,100,80', w: 4 });
        fx.shake = Math.max(fx.shake, 9);
        Sound.noise(0.3, 300, 90, 0.7, 0.5);
      }
      break;
    case 'deflect':
      Sound.block();
      sparks(ev.x, ev.y, 8, 'rgba(232,197,71,', 4);
      popText(ev.x, ev.y - 18, 'DEFLECTED', 18, '#c98a12', 34);
      break;
    case 'block':
      Sound.block();
      sparks(ev.x, ev.y, 10, 'rgba(225,230,238,', 4);
      sparks(ev.x, ev.y, 4, 'rgba(232,197,71,', 3);
      if (ev.d) popText(ev.x, ev.y - 22, `-${ev.d}`, 18, INK, 36);
      fx.shake = Math.max(fx.shake, 2);
      break;
    case 'parry':
      Sound.parry();
      sparks(ev.x, ev.y, 18, 'rgba(240,200,60,', 6);
      fx.rings.push({ x: ev.x, y: ev.y, r: 8, grow: 4, life: 20, max: 20, col: '232,176,74', w: 4 });
      popText(ev.x, ev.y - 28, 'PARRY!', 32, '#c98a12', 70);
      fx.zoom = Math.max(fx.zoom, 0.08); fx.zx = ev.x; fx.zy = ev.y;
      fx.flash = Math.max(fx.flash, 0.25);
      fx.shake = Math.max(fx.shake, 6);
      break;
    case 'gbreak':
      Sound.gbreak();
      popText(ev.x, ev.y, 'GUARD BREAK!', 28, RED, 70);
      sparks(ev.x, ev.y + 60, 20, 'rgba(225,230,238,', 7);
      fx.shake = Math.max(fx.shake, 10);
      break;
    case 'roar':
      Sound.roar();
      for (let i = 0; i < 3; i++) fx.rings.push({ x: ev.x, y: ev.y, r: 10 + i * 30, grow: 9, life: 34, max: 34, col: '168,40,32', w: 6 - i * 1.5 });
      popText(ev.x, ev.y - 30, 'RAAAH!', 52, RED, 55);
      fx.shake = Math.max(fx.shake, 14);
      break;
    case 'call':
      if (ev.v) { Sound.tone(1300, 300, 0.5, 'sine', 0.14); Sound.noise(0.16, 300, 900, 0.8, 0.4); } /* the arm of the catapult, then the stone whistling in */
      else { Sound.tone(294, 294, 0.16, 'sawtooth', 0.12); Sound.tone(440, 440, 0.34, 'sawtooth', 0.1); Sound.noise(0.45, 1800, 4200, 0.8, 0.16); } /* a horn, and the arrows on their way */
      break;
    case 'arrows':
      knock(300); knock(240);
      for (const d of [-20, 2, 22]) for (let i = 0; i < 4; i++) fx.parts.push({ x: ev.x + d, y: GROUND - 2, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.6, r: 2 + Math.random() * 3, life: 22, max: 22, col: 'rgba(170,130,84,', g: 0.03 });
      fx.marks.push({ x: ev.x, life: 90, max: 90 });
      break;
    case 'crater':
      Sound.tone(95, 32, 0.5, 'sine', 0.7); Sound.noise(0.45, 500, 90, 0.6, 0.8);
      fx.shake = Math.max(fx.shake, 14);
      fx.marks.push({ x: ev.x, life: 180, max: 180, pit: 1 });
      fx.rings.push({ x: ev.x, y: GROUND - 4, r: 14, grow: 7, life: 16, max: 16, col: '120,100,80', w: 5 });
      for (let i = 0; i < 26; i++) {
        const rock = i % 3 === 0;
        fx.parts.push({ x: ev.x + (Math.random() - 0.5) * 50, y: GROUND - 4, vx: (Math.random() - 0.5) * 11, vy: -2 - Math.random() * 7, r: rock ? 4 + Math.random() * 4 : 3 + Math.random() * 5, life: 34, max: 34, col: rock ? 'rgba(128,118,106,' : 'rgba(170,130,84,', g: rock ? 0.4 : 0.12 });
      }
      break;
    case 'sp': {
      Sound.special();
      const sp = CHAR[ev.c].special;
      fx.cutin = { name: sp.name, idx: ev.p, c: ev.c, life: 46, max: 46 };
      const sf = game && game.players[ev.p];
      if (sf) { fx.zoom = Math.max(fx.zoom, 0.16); fx.zx = sf.rx; fx.zy = sf.ry - 80; }
      break;
    }
    case 'ko': {
      Sound.ko(); if (!game.menu) Music.sting('ko');
      fx.shake = 20; fx.flash = 0.6;
      fx.slow = Math.round((18 + KO_SLOW * 2) / GAME_SPEED); fx.koT = ev.t; fx.cine = 0;
      /* duels: the loser's body becomes a ragdoll */
      const v = game && !game.story ? game.players[ev.t] : null;
      if (game && ev.t === game.me) gpRumble(320, 0.6, 0.45);
      if (v) v.rag = makeRag(v, ev.vx ?? -v.f * 12, ev.vy ?? -12);
      break;
    }
    case 'feint':
      Sound.noise(0.09, 500, 1100, 0.7, 0.14);
      break;
    case 'ember':
      /* a red finisher starts: a low hum that rises */
      Sound.tone(62, 118, 0.6, 'sawtooth', 0.1);
      break;
    case 'flash':
      /* half a second to dodge: a horn note */
      Sound.tone(466, 466, 0.34, 'sawtooth', 0.15); Sound.tone(233, 233, 0.34, 'square', 0.1);
      break;
    case 'nofull': {
      Sound.tone(150, 110, 0.16, 'triangle', 0.22);
      popText(clamp(ev.x, 90, W - 90), ev.y, ev.c ? 'CROWD NOT READY' : ev.g ? 'GHOST IS OUT' : 'NOT FULL YET', 20, INK, 44);
      const np = !ev.c && game && game.players[ev.p];
      if (np) np.shk = 18; /* the gauge shakes */
      break;
    }
    case 'stand':
      Sound.tone(180, 90, 0.2, 'square', 0.16);
      fx.rings.push({ x: ev.x, y: ev.y + 80, r: 20, grow: 5, life: 14, max: 14, col: '232,176,74', w: 5 });
      break;
    case 'ole':
      /* a blow went into the Matador's cape */
      Sound.noise(0.26, 500, 1900, 0.7, 0.4);
      popText(clamp(ev.x, 80, W - 80), ev.y, 'OLÉ', 48, RED, 46);
      fx.rings.push({ x: ev.cx, y: ev.y + 80, r: 14, grow: 5, life: 14, max: 14, col: '200,32,42', w: 5 });
      break;
    case 'sweep':
      /* the cape brushes a shot aside */
      Sound.noise(0.14, 700, 2200, 0.8, 0.3);
      sparks(ev.x, ev.y, 7, 'rgba(200,32,42,', 4);
      if (!ev.g) popText(ev.x, ev.y - 22, 'SWEPT ASIDE', 18, '#c98a12', 36); /* the ghost: its -14 says enough */
      break;
    case 'ghost':
      /* the Calavera's ghost rises: soft strings and a burst of petals */
      for (const [f, v] of [[294, 0.1], [370, 0.08], [440, 0.08]]) Sound.tone(f, f * 1.01, ev.c ? 0.7 : 0.35, 'triangle', v);
      petalBurst(ev.x, GROUND - 60, ev.c ? 26 : 14);
      if (ev.c) fx.rings.push({ x: ev.x, y: GROUND - 60, r: 12, grow: 7, life: 18, max: 18, col: '243,154,30', w: 6 });
      break;
    case 'ghit':
      Sound.tone(620, 380, 0.12, 'triangle', 0.16); Sound.noise(0.08, 900, 2400, 0.8, 0.2);
      petalBurst(ev.x, ev.y, 9);
      popText(ev.x, ev.y - 26, `-${ev.d}`, 24, '#c8701a', 40);
      break;
    case 'gpast':
      Sound.noise(0.18, 700, 1800, 0.7, 0.14);
      petalBurst(ev.x, GROUND - 60, 16);
      break;
    case 'gbye':
      for (const [f, v] of [[440, 0.08], [330, 0.08]]) Sound.tone(f, f * 0.75, 0.5, 'triangle', v);
      petalBurst(ev.x, GROUND - 60, 24);
      if (ev.w !== 'end') popText(clamp(ev.x, 90, W - 90), GROUND - 168, 'GHOST GONE', 26, '#c8701a', 60);
      break;
    case 'flip':
      Sound.noise(0.22, 500, 1500, 0.8, 0.22);
      for (let i = 0; i < 12; i++) fx.parts.push({ x: ev.x + (Math.random() - 0.5) * 34, y: GROUND - 3, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 2, r: 4 + Math.random() * 5, life: 26, max: 26, col: 'rgba(120,100,80,', g: -0.02 });
      break;
    case 'toss':
      Sound.noise(0.16, 400, 1400, 0.8, 0.2);
      break;
    case 'puckfx':
      Sound.noise(0.09, 2600, 900, 1.6, 0.5); Sound.tone(240, 90, 0.12, 'square', 0.14);
      for (let i = 0; i < 8; i++) fx.parts.push({ x: ev.x, y: GROUND - 3, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 2.4, r: 1.5 + Math.random() * 2.5, life: 20, max: 20, col: 'rgba(235,240,245,', g: 0.1 });
      break;
    case 'shatter':
      Sound.noise(0.18, 2600, 700, 1.4, 0.4);
      sparks(ev.x, ev.y, 12, 'rgba(181,101,47,', 4);
      break;
    case 'winded':
      Sound.tone(260, 120, 0.3, 'triangle', 0.2);
      popText(ev.x, ev.y, 'WINDED!', 24, RED, 60);
      break;
    case 'gtell':
      /* warning that a grab is coming: time to hit them, jump or back off */
      Sound.tone(500, 900, 0.14, 'square', 0.1);
      if (ev.air) popText(ev.x, ev.y + 10, 'AIR GRAB', 24, RED, 30); else popText(ev.x, ev.y, '!', 44, RED, 24);
      break;
    case 'grab':
      Sound.grab();
      sparks(ev.x, ev.y, 8, 'rgba(31,26,23,', 4);
      fx.shake = Math.max(fx.shake, 5);
      if (ev.m === 2) {
        const name = EXEC[ev.c][ev.dn ? 1 : 0].name.toUpperCase(), room = 70 + name.length * 12; /* a long name near the edge stays on the screen */
        popText(clamp(ev.x, room, W - room), ev.y - 44, name, 36, RED, 50); fx.cine = 200; Sound.special();
      }
      else if (ev.m === 3) {
        fx.texts = fx.texts.filter(t => t.txt !== 'AIR GRAB'); /* the warning makes room for the name */
        popText(clamp(ev.x, 90, W - 90), ev.y - 44, CHAR[ev.c].airGrab.name.toUpperCase(), 28, RED, 50);
      }
      else if (ev.m === 1) { popText(ev.x, ev.y - 44, 'PUNISH!', 30, '#c98a12', 60); fx.cine = 70; }
      break;
    case 'tech':
      Sound.parry();
      sparks(ev.x, ev.y, 16, 'rgba(240,200,60,', 6);
      fx.rings.push({ x: ev.x, y: ev.y, r: 8, grow: 4, life: 18, max: 18, col: '232,176,74', w: 4 });
      popText(ev.x, ev.y - 30, 'BREAK!', 30, '#c98a12', 55);
      fx.shake = Math.max(fx.shake, 7);
      break;
    case 'wall':
      Sound.hit(true);
      popText(ev.x + (ev.x < W / 2 ? 60 : -60), ev.y - 20, 'WALL SLAM!', 28, RED, 70);
      sparks(ev.x, ev.y, 18, 'rgba(120,100,80,', 6);
      fx.shake = Math.max(fx.shake, 13);
      break;
    case 'finish':
      Sound.gbreak();
      fx.flash = Math.max(fx.flash, 0.5); fx.shake = Math.max(fx.shake, 14);
      popText(ev.x, ev.y - 30, 'BEATEN!', 34, RED, 90);
      break;
    case 'bam':
      Sound.hit(false);
      impact(ev.x, ev.y, '168,40,32', false);
      sparks(ev.x, ev.y, 10, 'rgba(31,26,23,', 5);
      fx.shake = Math.max(fx.shake, 8);
      break;
    case 'win':
      /* the win screen opens with a fanfare (a low phrase for the loser) and the crowd; with the music off, three plain notes */
      Music.result(!!game && ev.w === game.me, () => {
        Sound.tone(392, 392, 0.16, 'triangle', 0.24);
        setTimeout(() => Sound.tone(523, 523, 0.16, 'triangle', 0.24), 150);
        setTimeout(() => Sound.tone(784, 784, 0.5, 'triangle', 0.26), 300);
      }, true);
      fx.combo = null;
      if (!game || game.trailer) break;
      matchDone();
      if (game.mode === 'practice') cpuLosses = ev.w === 1 && game.ai.lvl !== 'easy' ? cpuLosses + 1 : 0;
      break;
    case 'again':
      fx.flash = Math.max(fx.flash, 0.55); fx.parts.length = 0;
      break;
    case 'execd':
      fx.exec = 260;
      if (BLOODLESS[ev.kd]) {
        fx.flash = 0.35;
        sparks(ev.x, ev.y, 14, ev.kd === 'ink' ? 'rgba(21,17,15,' : 'rgba(170,130,84,', 5);
        if (ev.kd === 'dust' || ev.kd === 'tap') Sound.hit(true);
        break;
      }
      Sound.hit(true);
      fx.flash = 0.8;
      impact(ev.x, ev.y, rgbOf((CHAR[ev.c] && CHAR[ev.c].fx) || '#a8322a'), true);
      fx.slashes.push({ x: ev.x, y: ev.y, a: -0.5, len: 140, life: 20, max: 20 });
      for (let i = 0; i < 3; i++) addStains({ x: ev.x + (Math.random() - 0.5) * 50, y: ev.y, d: 20, hv: 1 });
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * TAU, s = 3 + Math.random() * 9;
        fx.parts.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, r: 1.5 + Math.random() * 4, life: 40, max: 40, col: Math.random() < 0.5 ? 'rgba(31,26,23,' : 'rgba(168,40,32,', g: 0.25 });
      }
      break;
    case 'xfx': {
      /* a blow inside a punish or execution scene */
      const col = rgbOf((CHAR[ev.c] && CHAR[ev.c].fx) || '#a8322a');
      if (ev.kind === 'gulp') { Sound.tone(320, 190, 0.2, 'sine', 0.2); break; }
      if (ev.kind === 'roar') {
        Sound.roar(); fx.shake = Math.max(fx.shake, 12);
        for (let i = 0; i < 3; i++) fx.rings.push({ x: ev.ax, y: ev.y, r: 10 + i * 30, grow: 9, life: 34, max: 34, col: '168,40,32', w: 6 - i * 1.5 });
        break;
      }
      if (BLOODLESS[ev.kind]) {
        if (ev.kind === 'tap') fx.rings.push({ x: ev.x, y: ev.y, r: 5, grow: 3, life: 12, max: 12, col: '31,26,23', w: 3 });
        if (ev.kind === 'dust') for (let i = 0; i < 12; i++) fx.parts.push({ x: ev.x + (Math.random() - 0.5) * 60, y: GROUND - 2, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 3, r: 3 + Math.random() * 4, life: 28, max: 28, col: 'rgba(170,130,84,', g: 0 });
        if (ev.kind === 'bonk') { Sound.hit(true); impact(ev.x, ev.y, '31,26,23', !!ev.big); fx.rings.push({ x: ev.x, y: ev.y, r: 8, grow: 5, life: 16, max: 16, col: '31,26,23', w: 4 }); }
        fx.shake = Math.max(fx.shake, ev.kind === 'dust' || ev.kind === 'bonk' ? 12 : 3);
        break;
      }
      Sound.hit(!!ev.big);
      if (ev.kind === 'shot') Sound.tone(520, 180, 0.12, 'triangle', 0.15);
      impact(ev.x, ev.y, col, !!ev.big);
      const flat = ev.kind === 'stab' || ev.kind === 'shot';
      fx.slashes.push({ x: ev.x, y: ev.y, a: flat ? (Math.random() - 0.5) * 0.2 : -0.9 + Math.random() * 1.8, len: (flat ? 130 : 100) * (ev.big ? 1.5 : 1), life: 16, max: 16 });
      if (ev.kind === 'bam') fx.rings.push({ x: ev.x, y: ev.y, r: 8, grow: 5, life: 16, max: 16, col: '31,26,23', w: 4 });
      for (let i = 0, n = ev.big ? 26 : 12; i < n; i++) {
        const a = Math.random() * TAU, sp2 = 2 + Math.random() * (ev.big ? 9 : 5);
        fx.parts.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2 - 2, r: 1.5 + Math.random() * 3.5, life: 32, max: 32, col: Math.random() < 0.5 ? 'rgba(31,26,23,' : 'rgba(168,40,32,', g: 0.25 });
      }
      addStains({ x: ev.x, y: ev.y, t: ev.t, d: ev.big ? 20 : 8, hv: ev.big });
      fx.shake = Math.max(fx.shake, ev.big ? 14 : 7);
      if (ev.big) { fx.imp = { x: ev.x, y: ev.y, life: 4.5, seed: Math.random() * TAU }; fx.zoom = Math.max(fx.zoom, 0.12); fx.zx = ev.x; fx.zy = ev.y; }
      break;
    }
    case 'strike': {
      const S = SCN[ev.c];
      if (S) popText(ev.x, ev.y, S.p.name.toUpperCase(), 26, INK, 50);
      break;
    }
    case 'sig':
      if (ev.full) {
        Sound.special(); /* the health bar says SPECIAL READY */
        fx.rings.push({ x: ev.x, y: ev.y + 80, r: 10, grow: 6, life: 26, max: 26, col: '232,176,74', w: 5 });
      } else { Sound.tone(660, 990, 0.12, 'sine', 0.16); popText(clamp(ev.x, 90, W - 90), ev.y, `SIGNATURE ${ev.n}/3`, 18, '#c98a12', 50); }
      break;
    case 'dodge':
      popText(ev.x, ev.y, 'DODGED', 20, INK, 36);
      break;
    case 'thud':
      Sound.hit(false);
      fx.shake = Math.max(fx.shake, 7);
      for (let i = 0; i < 10; i++) {
        fx.parts.push({ x: ev.x + (Math.random() - 0.5) * 30, y: ev.y - 2, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 2.2, r: 3 + Math.random() * 4, life: 26, max: 26, col: 'rgba(120,100,80,', g: -0.02 });
      }
      break;
  }
}

function updateEffects(k) {
  for (const p of fx.parts) { p.x += p.vx * k; p.y += p.vy * k; p.vy += p.g * k; p.vx *= Math.pow(0.97, k); p.life -= k; if (p.y > GROUND + 4 && p.g > 0) { p.y = GROUND + 4; p.vy = 0; p.vx *= 0.5; } }
  fx.parts = fx.parts.filter(p => p.life > 0);
  for (const s of fx.slashes) s.life -= k;
  fx.slashes = fx.slashes.filter(s => s.life > 0);
  for (const t of fx.texts) { t.y -= 0.8 * k; t.life -= k; }
  fx.texts = fx.texts.filter(t => t.life > 0);
  for (const r of fx.rings) { r.r += r.grow * k; r.life -= k; }
  fx.rings = fx.rings.filter(r => r.life > 0);
  if (fx.cutin && (fx.cutin.life -= k) <= 0) fx.cutin = null;
  for (const b of fx.bursts) b.life -= k;
  fx.bursts = fx.bursts.filter(b => b.life > 0);
  for (const s of fx.streaks) s.life -= k;
  fx.streaks = fx.streaks.filter(s => s.life > 0);
  fx.shake = Math.max(0, fx.shake - 0.9 * k);
  fx.flash = Math.max(0, fx.flash - 0.03 * k);
  fx.zoom *= Math.pow(0.88, k);
  for (const st of fx.stains) st.life -= k;
  fx.stains = fx.stains.filter(st => st.life > 0);
  for (const m of fx.marks) m.life -= k;
  fx.marks = fx.marks.filter(m => m.life > 0);
  if (fx.combo) { fx.combo.gap -= k; fx.combo.pop = Math.max(0, fx.combo.pop - 0.12 * k); if (fx.combo.gap <= 0) fx.combo = null; }
  if (fx.slow > 0) {
    /* slow-motion finish: the camera pushes in on whoever was knocked out */
    fx.slow -= k;
    const v = game && game.players.find(q => q.idx === fx.koT);
    if (v) {
      const hip = v.rag ? v.rag.pts.hip : null;
      fx.zoom = Math.max(fx.zoom, 0.2 * Math.min(1, fx.slow / 12));
      fx.zx += ((hip ? hip.x : v.rx) - fx.zx) * 0.2; fx.zy += ((hip ? hip.y - 10 : v.ry - 60) - fx.zy) * 0.2;
    }
  }
  if (fx.exec > 0) fx.exec -= k;
  if (fx.imp && (fx.imp.life -= k) <= 0) fx.imp = null;
  if (inIntro1()) {
    /* intro camera: close on each fighter as they walk in, then pull back for the salute */
    const t = game.pt, tgt = t < IN_A ? game.players[0] : t < IN_B ? game.players[1] : null;
    if (tgt) {
      fx.zoom = Math.max(fx.zoom, 0.36 * clamp(Math.min(t / 10, (IN_B - t) / 10), 0, 1));
      fx.zx += (clamp(tgt.rx, 170, W - 170) - fx.zx) * Math.min(1, 0.1 * k); fx.zy += (GROUND - 66 - fx.zy) * Math.min(1, 0.1 * k);
    }
    if (t >= IN_B + 4 && !game.saluted) { game.saluted = 1; Sound.special(); Sound.swing(true); }
  }
  if (fx.cine > 0) {
    /* punish / execution: cinematic bars and a push-in on the two fighters */
    fx.cine -= k;
    if (game && fx.slow <= 0) {
      const a = game.players[0], b = game.players[1];
      fx.zoom = Math.max(fx.zoom, 0.16 * Math.min(1, fx.cine / 10));
      fx.zx += ((a.rx + b.rx) / 2 - fx.zx) * 0.15; fx.zy += (GROUND - 95 - fx.zy) * 0.15;
    }
  }
}

/* ----------------------------- 캔버스 / 배경 ----------------------------- */
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const bgCanvas = document.createElement('canvas');
const view = { dpr: 1, w: 0, h: 0, scale: 1, ox: 0, oy: 0 };
let showHitbox = false;

function resize() {
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth; view.h = window.innerHeight;
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  view.scale = Math.min(view.w / W, view.h / H);
  view.ox = (view.w - W * view.scale) / 2;
  view.oy = (view.h - H * view.scale) / 2;
  for (const k of Object.keys(bgThemeCanvases)) { bgThemeCanvases[k].width = 0; delete bgThemeCanvases[k]; }
  paperGrain = null;
  buildBackground();
  cachePadRects();
  sizePreviews();
  if (winUiOn) placeWinUi();
}

function currentArena() {
  return ARENAS.find(a => a.id === bgThemeId) || ARENAS[0];
}

function ensurePaperGrain() {
  const { dpr } = view;
  const key = `${canvas.width}x${canvas.height}@${dpr}`;
  if (paperGrain && paperGrain.key === key) return paperGrain.cnv;
  const cnv = document.createElement('canvas');
  cnv.width = canvas.width; cnv.height = canvas.height;
  const c = cnv.getContext('2d');
  const rnd = mulberry32(99);
  const specks = Math.min(900, (cnv.width * cnv.height) / 2800);
  for (let i = 0; i < specks; i++) {
    c.fillStyle = rnd() < 0.5 ? 'rgba(90,70,40,0.05)' : 'rgba(255,255,240,0.07)';
    c.fillRect(rnd() * cnv.width, rnd() * cnv.height, 1 + rnd() * 2 * dpr, 1 + rnd() * 2 * dpr);
  }
  const vg = c.createRadialGradient(cnv.width / 2, cnv.height / 2, Math.min(cnv.width, cnv.height) * 0.35, cnv.width / 2, cnv.height / 2, Math.max(cnv.width, cnv.height) * 0.75);
  vg.addColorStop(0, 'rgba(110,80,40,0)'); vg.addColorStop(1, 'rgba(110,80,40,0.2)');
  c.fillStyle = vg; c.fillRect(0, 0, cnv.width, cnv.height);
  paperGrain = { key, cnv };
  return cnv;
}

/* 테마 배경은 캐시만 사용. 매 전환마다 canvas 리사이즈하지 않음(멈춤 원인). */
function buildBackground() {
  const { dpr } = view;
  const key = `${bgThemeId}|${canvas.width}x${canvas.height}|${dpr}`;
  let src = bgThemeCanvases[key];
  if (src) { delete bgThemeCanvases[key]; bgThemeCanvases[key] = src; } /* used again: now the newest */
  else {
    src = document.createElement('canvas');
    src.width = canvas.width; src.height = canvas.height;
    paintThemeBackground(src);
    bgThemeCanvases[key] = src;
    const keys = Object.keys(bgThemeCanvases);
    /* full-screen pictures are heavy on a phone: keep five, and hand the memory of the oldest back at once */
    while (keys.length > 5) { const old = keys.shift(); bgThemeCanvases[old].width = 0; delete bgThemeCanvases[old]; }
  }
  if (bgCanvas.width !== canvas.width || bgCanvas.height !== canvas.height) {
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
  }
  const b = bgCanvas.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.drawImage(src, 0, 0);
  if (sceneStill) drawSceneMotion(b, 0);
}

/* The moving parts of a place (pennants, water, snow, flames), drawn over its picture on every frame.
 * Players who ask for less motion, and devices that cannot keep up, get one still frame painted into the picture instead. */
let sceneStill = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
let sceneLag = 1; /* running average of the frame time, 1 = 60 frames a second */
function drawSceneMotion(c, now) {
  const a = currentArena(), pl = PLACES[a.place];
  if (!pl.motion) return;
  const { dpr, scale, ox, oy } = view;
  c.save();
  c.transform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  /* the side walls stay in front of anything that moves */
  c.beginPath(); c.rect(SIDE_WALL, -oy / scale - 10, W - SIDE_WALL * 2, view.h / scale + 20); c.clip();
  c.lineCap = 'round'; c.lineJoin = 'round';
  pl.motion(c, a.th, now);
  c.restore();
}
function sceneMotion(now, k) {
  if (sceneStill || !PLACES[currentArena().place].motion) return;
  sceneLag += (Math.min(k, 4) - sceneLag) * 0.01;
  if (sceneLag > 1.9) { sceneStill = true; buildBackground(); return; }
  drawSceneMotion(ctx, now);
}

function preloadJourneyThemes() {
  const prev = bgThemeId;
  for (const t of JOURNEY_THEMES) {
    bgThemeId = t.id;
    buildBackground();
  }
  bgThemeId = prev || JOURNEY_THEMES[0].id;
}

/* ----- places -----
 * A place is one addPlace({ id, name, arenas, paint, motion }) block and nothing else:
 *   arenas  one entry per time of day: id, title and colours (same fields as JOURNEY_THEMES)
 *   paint   (c, th, v) paints everything below the sky, once per screen size. v = { x0, x1, y0, y1 } visible edges in
 *           game units, rnd() seeded random, sh(alpha) the shadow colour of this arena
 *   motion  (c, th, now) optional, every frame: a few dozen small shapes at most, no gradients, no shadows, no text
 * The sky, the sun or moon, the haze and the paper grain are the same for all places. */
const SIDE_WALL = 13; /* the inner edge of the walls at both ends of every place */

function paintThemeBackground(target) {
  const c = target.getContext('2d');
  const { dpr, scale, ox, oy } = view;
  const arena = currentArena(), th = arena.th;
  const rnd = mulberry32(31 + th.id.charCodeAt(0) * 7);

  c.setTransform(1, 0, 0, 1, 0, 0);
  const sky = c.createLinearGradient(0, 0, 0, dpr * (oy + 330 * scale));
  sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]);
  c.fillStyle = sky; c.fillRect(0, 0, target.width, target.height);

  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  const x0 = -ox / scale - 10, x1 = (view.w - ox) / scale + 10;
  const y0 = -oy / scale - 10, y1 = (view.h - oy) / scale + 10;
  const sh = a => th.shade + a + ')';
  c.lineCap = 'butt'; c.lineJoin = 'round';

  /* stars, then the sun or the moon */
  if (th.night) {
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(240,244,255,${(0.35 + rnd() * 0.6).toFixed(2)})`;
      c.fillRect(x0 + rnd() * (x1 - x0), y0 + rnd() * (190 - y0), 1 + rnd() * 1.4, 1 + rnd() * 1.4);
    }
  }
  const [sxf, sy, sr, scol, sglow] = th.sun, sx = W * sxf;
  const halo = c.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 4.5);
  halo.addColorStop(0, sglow); halo.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = halo; c.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);
  c.save();
  if (th.night) {
    /* a crescent: keep the dark part of the disc unpainted, so the sky behind it always matches */
    const mx = sx + sr * 0.42, my = sy - sr * 0.2, mr = sr * 0.86;
    c.beginPath(); c.rect(sx - sr * 2, sy - sr * 2, sr * 4, sr * 4); c.moveTo(mx + mr, my); c.arc(mx, my, mr, 0, TAU); c.clip('evenodd');
  }
  c.fillStyle = scol; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
  c.restore();

  c.save();
  PLACES[arena.place].paint(c, th, { x0, x1, y0, y1, rnd, sh });
  c.restore();

  if (th.haze) { c.fillStyle = th.haze; c.fillRect(x0, y0, x1 - x0, y1 - y0); }
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(ensurePaperGrain(), 0, 0);
}

/* what the crowds wear, everywhere in the Roman world */
const TOGAS = ['#f6f0e2', '#efe4cc', '#e2d3b4', '#f3ead6', '#d9c9a8', '#b4483c', '#8f3a32', '#3f5f8a', '#c79a3c', '#6d7f52', '#7a5a44', '#9a6fa8'];

/* one spectator: a blob of cloth and a dot of hair. `tone` (0 to 1) picks the hair colour */
function paintFolk(c, x, y, r, cloth, tone) {
  c.fillStyle = cloth;
  c.beginPath(); c.ellipse(x, y, r * 1.25, r * 1.5, 0, 0, TAU); c.fill();
  c.fillStyle = tone < 0.5 ? '#4a3626' : tone < 0.8 ? '#2e2620' : '#8a6a48';
  c.beginPath(); c.arc(x, y - r * 1.7, r * 0.82, 0, TAU); c.fill();
}

/* a loose row of spectators from xa to xb; `gone` is the share of empty spots */
function paintCrowd(c, th, rnd, xa, xb, y, r, gap, cloths = TOGAS, gone = 0.13) {
  for (let x = xa + rnd() * gap; x < xb; x += gap * (0.8 + rnd() * 0.5)) {
    const pick = rnd(), tone = rnd(), wob = rnd(), cl = rnd();
    if (pick < gone) continue;
    c.globalAlpha = (th.crowd || 1) * (0.78 + tone * 0.22);
    paintFolk(c, x, y + (wob - 0.5) * 2, r, cloths[(cl * cloths.length) | 0], tone);
  }
  c.globalAlpha = 1;
}

/* the walls that close a place at both ends: this is what a thrown fighter hits.
 * far / near: colours away from and next to the fight; floor: where the ground starts; course: height of one layer of stone */
function paintSideWalls(c, v, far, near, floor, course = 38) {
  const { x0, x1, y0, y1, sh } = v;
  for (const sgn of [-1, 1]) {
    const inner = sgn < 0 ? SIDE_WALL : W - SIDE_WALL, outer = sgn < 0 ? x0 : x1;
    const pg = c.createLinearGradient(inner + sgn * 60, 0, inner, 0);
    pg.addColorStop(0, far); pg.addColorStop(1, near);
    c.fillStyle = pg; c.fillRect(Math.min(inner, outer), y0, Math.abs(outer - inner), y1 - y0);
    c.strokeStyle = sh(0.22); c.lineWidth = 1;
    for (let py = Math.ceil(y0 / course) * course; py < y1; py += course) { c.beginPath(); c.moveTo(inner, py); c.lineTo(outer, py); c.stroke(); }
    c.strokeStyle = sh(0.45); c.lineWidth = 2; c.beginPath(); c.moveTo(inner, y0); c.lineTo(inner, y1); c.stroke();
    const cast = c.createLinearGradient(inner, 0, inner - sgn * 46, 0);
    cast.addColorStop(0, sh(0.26)); cast.addColorStop(1, sh(0));
    c.fillStyle = cast; c.fillRect(Math.min(inner, inner - sgn * 46), floor - 6, 46, y1 - floor + 6);
  }
}

/* the strip where the fight happens is a little brighter and smoother */
function paintLane(c, v) {
  const lane = c.createLinearGradient(0, GROUND - 40, 0, GROUND + 46);
  lane.addColorStop(0, 'rgba(255,248,225,0)'); lane.addColorStop(0.5, 'rgba(255,248,225,0.16)'); lane.addColorStop(1, 'rgba(255,248,225,0)');
  c.fillStyle = lane; c.fillRect(v.x0, GROUND - 40, v.x1 - v.x0, 86);
}

/* PLACE: the colosseum */
function paintColosseum(c, th, v) {
  const { x0, x1, y1, rnd, sh } = v, [S0, S1, S2] = th.stone;

  /* the far side of the colosseum, seen from the sand: every row is a curve that rises towards the sides */
  const CX = W / 2, RIM = 142, SEAT0 = 192, WALL0 = 362, WALL1 = 406;
  const bend = y => 88 - (y - RIM) / (WALL1 - RIM) * 82;
  const rowY = (y, x) => { const t = (x - CX) / 480; return y - bend(y) * t * t; };
  const band = (ya, yb) => {
    c.beginPath(); c.moveTo(x0, rowY(ya, x0));
    for (let x = x0; x < x1; x += 14) c.lineTo(x, rowY(ya, x));
    c.lineTo(x1, rowY(ya, x1)); c.lineTo(x1, rowY(yb, x1));
    for (let x = x1; x > x0; x -= 14) c.lineTo(x, rowY(yb, x));
    c.lineTo(x0, rowY(yb, x0)); c.closePath();
  };
  const curve = (y, col, w) => {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, rowY(y, x0));
    for (let x = x0; x < x1; x += 14) c.lineTo(x, rowY(y, x));
    c.lineTo(x1, rowY(y, x1)); c.stroke();
  };

  /* top gallery: a wall of arches against the sky, with masts and pennants */
  for (let x = Math.ceil(x0 / 136) * 136 + 20; x < x1; x += 136) {
    const ty = rowY(RIM, x);
    c.strokeStyle = sh(0.55); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, ty); c.lineTo(x, ty - 30); c.stroke();
    c.fillStyle = '#a8322a'; c.beginPath(); c.moveTo(x, ty - 30); c.lineTo(x + 20, ty - 25); c.lineTo(x, ty - 19); c.closePath(); c.fill();
  }
  band(RIM, SEAT0); c.fillStyle = S1; c.fill();
  for (let x = Math.ceil(x0 / 34) * 34; x < x1; x += 34) {
    const by = rowY(SEAT0 - 5, x), w = 9, h = 30;
    c.fillStyle = sh(th.night ? 0.62 : 0.4);
    c.beginPath(); c.moveTo(x - w, by); c.lineTo(x - w, by - h + w); c.arc(x, by - h + w, w, Math.PI, 0); c.lineTo(x + w, by); c.closePath(); c.fill();
    c.fillStyle = S0; c.fillRect(x + 15, rowY(SEAT0 - 5, x + 17) - h - 2, 4, h + 2);
  }
  curve(RIM + 2, S0, 5); curve(RIM + 6, sh(0.25), 1.5); curve(SEAT0 - 2, S0, 4);

  /* the stands */
  band(SEAT0, WALL0);
  const sg = c.createLinearGradient(0, SEAT0 - 80, 0, WALL0);
  sg.addColorStop(0, S2); sg.addColorStop(0.55, S1); sg.addColorStop(1, S0);
  c.fillStyle = sg; c.fill();
  const ROWS = 9, step = (WALL0 - SEAT0) / ROWS;
  for (let i = 0; i < ROWS; i++) {
    const yy = SEAT0 + i * step;
    curve(yy, sh(0.3), 1.4); curve(yy + 2.4, 'rgba(255,255,255,0.2)', 1.2);
    /* the crowd: one blob of cloth and a dot of hair per spectator */
    const gap = 8.5 + i * 1.5, r = 1.7 + i * 0.3;
    for (let x = x0 + rnd() * gap; x < x1; x += gap * (0.8 + rnd() * 0.5)) {
      const pick = rnd(), tone = rnd(), wob = rnd();
      if (pick < 0.13) continue;
      const cy = rowY(yy + step * 0.62, x) + (wob - 0.5) * 2;
      c.globalAlpha = (th.crowd || 1) * (0.78 + tone * 0.22);
      paintFolk(c, x, cy, r, TOGAS[(pick * 97 | 0) % TOGAS.length], tone);
    }
    c.globalAlpha = 1;
  }
  /* stairways between the blocks of seats */
  for (let k = -6; k <= 6; k++) {
    if (k === 0) continue;
    const xb = CX + k * 148 - Math.sign(k) * 74, xt = CX + (xb - CX) * 0.84;
    if (xb < x0 - 40 || xb > x1 + 40) continue;
    c.strokeStyle = S0; c.lineWidth = 7; c.beginPath(); c.moveTo(xt, rowY(SEAT0, xt)); c.lineTo(xb, rowY(WALL0, xb)); c.stroke();
    c.strokeStyle = sh(0.22); c.lineWidth = 1;
    for (let i = 1; i < 18; i++) {
      const t = i / 18, px = xt + (xb - xt) * t, py = rowY(SEAT0 + (WALL0 - SEAT0) * t, px);
      c.beginPath(); c.moveTo(px - 3.5, py); c.lineTo(px + 3.5, py); c.stroke();
    }
  }

  /* the editor's box in the middle of the stands */
  {
    const by = WALL0 + 1, bw = 96, bh = 46;
    c.fillStyle = '#7d1f1c'; c.fillRect(CX - bw / 2 + 5, by - bh, bw - 10, bh);
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(CX - bw / 2 + 5, by - bh, bw - 10, 12);
    c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(CX - bw / 2 + 6, by - bh + 13); c.lineTo(CX + bw / 2 - 6, by - bh + 13); c.stroke();
    for (const dx of [-22, 0, 22]) {
      /* three seated figures: the one in the middle wears purple and a wreath */
      const mid = dx === 0;
      c.fillStyle = mid ? '#6a2c8f' : '#f3ead6'; c.beginPath(); c.ellipse(CX + dx, by - 9, 6.5, 9, 0, 0, TAU); c.fill();
      c.fillStyle = '#3a2a20'; c.beginPath(); c.arc(CX + dx, by - 21, 4, 0, TAU); c.fill();
      if (mid) { c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.5; c.beginPath(); c.arc(CX, by - 22, 4.6, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); }
    }
    for (const sgn of [-1, 1]) {
      const px = CX + sgn * (bw / 2 - 2);
      c.fillStyle = S0; c.fillRect(px - 4, by - bh - 2, 8, bh + 2);
      c.fillStyle = sh(0.18); c.fillRect(px + (sgn > 0 ? 1 : -4), by - bh - 2, 3, bh + 2);
      c.fillStyle = S0; c.fillRect(px - 6.5, by - bh - 6, 13, 5);
    }
    c.fillStyle = S0; c.strokeStyle = sh(0.4); c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(CX - bw / 2 - 8, by - bh - 6); c.lineTo(CX, by - bh - 28); c.lineTo(CX + bw / 2 + 8, by - bh - 6); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#d9ae3c'; c.lineWidth = 2; c.beginPath(); c.arc(CX, by - bh - 13, 4.4, 0, TAU); c.stroke();
  }

  /* the arena wall: marble blocks, gates, banners and torches */
  band(WALL0, WALL1);
  const wg = c.createLinearGradient(0, WALL0, 0, WALL1);
  wg.addColorStop(0, S0); wg.addColorStop(1, S1);
  c.fillStyle = wg; c.fill();
  c.strokeStyle = sh(0.14); c.lineWidth = 1;
  for (let r = 0; r < 3; r++) {
    const ya = WALL0 + 8 + r * 12;
    if (r) curve(ya, sh(0.14), 1);
    for (let x = Math.ceil(x0 / 46) * 46 + (r % 2 ? 23 : 0); x < x1; x += 46) {
      c.beginPath(); c.moveTo(x, rowY(ya, x)); c.lineTo(x, rowY(Math.min(WALL1, ya + 12), x)); c.stroke();
    }
  }
  curve(WALL0 + 2, S0, 6); curve(WALL0 + 6.5, sh(0.3), 1.6); curve(WALL0 - 1.5, 'rgba(255,255,255,0.35)', 1.2);
  for (const dx of [-300, 300]) {
    /* gates with an iron grille */
    const gx = CX + dx, gy = rowY(WALL1, gx) + 1, gw = 25, gh = 34;
    c.fillStyle = S2; c.beginPath(); c.moveTo(gx - gw - 5, gy); c.lineTo(gx - gw - 5, gy - gh + 14); c.arc(gx, gy - gh + 14, gw + 5, Math.PI, 0); c.lineTo(gx + gw + 5, gy); c.closePath(); c.fill();
    c.fillStyle = 'rgba(26,20,18,0.92)'; c.beginPath(); c.moveTo(gx - gw, gy); c.lineTo(gx - gw, gy - gh + 16); c.arc(gx, gy - gh + 16, gw, Math.PI, 0); c.lineTo(gx + gw, gy); c.closePath(); c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(150,140,128,0.5)'; c.lineWidth = 1.6;
    for (let bx = gx - gw + 6; bx < gx + gw; bx += 8) { c.beginPath(); c.moveTo(bx, gy); c.lineTo(bx, gy - gh - 8); c.stroke(); }
    for (let by2 = gy - 9; by2 > gy - gh - 6; by2 -= 10) { c.beginPath(); c.moveTo(gx - gw, by2); c.lineTo(gx + gw, by2); c.stroke(); }
    c.restore();
  }
  for (const dx of [-212, -118, 118, 212]) {
    /* crimson banners with a gold wreath */
    const bx = CX + dx, by = rowY(WALL0 + 4, bx), bw = 12, bl = 33;
    c.fillStyle = '#9c2420'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(bx - bw, by); c.lineTo(bx + bw, by); c.lineTo(bx + bw, by + bl); c.lineTo(bx, by + bl - 8); c.lineTo(bx - bw, by + bl); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = 1.8; c.beginPath(); c.arc(bx, by + 12, 5, 0.25 * Math.PI, 2.75 * Math.PI); c.stroke();
  }
  const torches = [-420, -256, -165, 165, 256, 420];
  for (const dx of torches) {
    const tx = CX + dx, ty = rowY(WALL0 + 15, tx);
    c.strokeStyle = '#4a3a2c'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(tx, ty + 14); c.lineTo(tx, ty + 2); c.stroke();
    c.fillStyle = '#5a4630'; c.beginPath(); c.moveTo(tx - 5, ty - 1); c.lineTo(tx + 5, ty - 1); c.lineTo(tx + 2.5, ty + 4); c.lineTo(tx - 2.5, ty + 4); c.closePath(); c.fill();
    if (th.night) {
      const gl = c.createRadialGradient(tx, ty - 6, 2, tx, ty - 6, 62);
      gl.addColorStop(0, 'rgba(255,196,96,0.55)'); gl.addColorStop(1, 'rgba(255,170,60,0)');
      c.fillStyle = gl; c.fillRect(tx - 64, ty - 70, 128, 128);
    }
    c.fillStyle = '#e8792a'; c.beginPath(); c.moveTo(tx - 4.5, ty - 1); c.quadraticCurveTo(tx - 6, ty - 9, tx, ty - 16); c.quadraticCurveTo(tx + 6, ty - 9, tx + 4.5, ty - 1); c.closePath(); c.fill();
    c.fillStyle = '#ffd76a'; c.beginPath(); c.moveTo(tx - 2.2, ty - 1); c.quadraticCurveTo(tx - 3, ty - 6, tx, ty - 10); c.quadraticCurveTo(tx + 3, ty - 6, tx + 2.2, ty - 1); c.closePath(); c.fill();
  }

  /* the sand */
  c.beginPath(); c.moveTo(x0, rowY(WALL1, x0));
  for (let x = x0; x < x1; x += 14) c.lineTo(x, rowY(WALL1, x));
  c.lineTo(x1, rowY(WALL1, x1)); c.lineTo(x1, y1); c.lineTo(x0, y1); c.closePath();
  const gg = c.createLinearGradient(0, WALL1 - 10, 0, H);
  gg.addColorStop(0, th.sand[0]); gg.addColorStop(1, th.sand[1]);
  c.fillStyle = gg; c.fill();
  c.save(); c.clip();
  const ws = c.createLinearGradient(0, WALL1 - 8, 0, WALL1 + 30);
  ws.addColorStop(0, sh(0.34)); ws.addColorStop(1, sh(0));
  c.fillStyle = ws; c.fillRect(x0, WALL1 - 12, x1 - x0, 44);
  for (let i = 0; i < 520; i++) {
    /* grains, pebbles and scuffs: bigger towards the front */
    const py = WALL1 + 4 + rnd() * (y1 - WALL1), k = (py - WALL1) / (H - WALL1), px = x0 + rnd() * (x1 - x0), dark = rnd() < 0.6;
    c.fillStyle = dark ? sh((0.05 + rnd() * 0.09).toFixed(3)) : `rgba(255,250,235,${(0.08 + rnd() * 0.12).toFixed(3)})`;
    c.beginPath(); c.ellipse(px, py, (1 + rnd() * 5) * (0.5 + k), (0.6 + rnd() * 1.2) * (0.5 + k), 0, 0, TAU); c.fill();
  }
  c.strokeStyle = sh(0.07); c.lineWidth = 2; c.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const px = x0 + rnd() * (x1 - x0), py = GROUND - 30 + rnd() * 90, len = 30 + rnd() * 90;
    c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + len / 2, py - 3 + rnd() * 6, px + len, py + rnd() * 4 - 2); c.stroke();
  }
  paintLane(c, v);
  c.restore();
  paintSideWalls(c, v, S2, S0, WALL1);
}
addPlace({ id: 'colosseum', name: 'The Colosseum', arenas: JOURNEY_THEMES, paint: paintColosseum });

/* PLACE: the docks of Ostia. The fight is on the lower quay; the crowd leans over the wall of the upper one, with the ships behind */
addPlace({
  id: 'harbour', name: 'Ostia Harbour',
  arenas: [
    { id: 'ostia', title: 'Ostia Docks', sky: ['#5f9fd6', '#e3f1f4'], sun: [0.5, 142, 22, '#fff8d8', 'rgba(255,248,215,0.45)'],
      stone: ['#efe5d0', '#d8c8ab', '#ab987a'], shade: 'rgba(80,66,50,', sand: ['#ead9b4', '#d3bb8c'], haze: 'rgba(255,255,255,0.05)',
      sea: ['#a9d3da', '#4f97ab'], glint: '#f2fbf8', coast: '#a9c3bf', wood: ['#b98a58', '#8a6039'], brick: ['#b98262', '#d3a180'] },
    { id: 'tide', title: 'Evening Tide', sky: ['#5a4a86', '#f8bd8e'], sun: [0.5, 206, 32, '#fff0c0', 'rgba(255,196,130,0.55)'],
      stone: ['#ecd0b8', '#cda58f', '#916d6c'], shade: 'rgba(72,38,60,', sand: ['#e6c4a0', '#c79a7c'], haze: 'rgba(170,80,120,0.07)',
      sea: ['#eeb08e', '#75648f'], glint: '#ffe6b8', coast: '#a0789a', wood: ['#a8745a', '#77493f'], brick: ['#96605a', '#bd8571'], lamp: true },
  ],
  paint(c, th, v) {
    const { x0, x1, y1, rnd, sh } = v, [S0, S1, S2] = th.stone, [WD0, WD1] = th.wood;
    const SEA = 238, QUAY = 329, WALL0 = 345, WALL1 = 406;
    const poly = pts => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

    /* clouds, then the far coast */
    c.fillStyle = 'rgba(255,255,255,0.3)';
    for (const [x, y, w] of [[96, 152, 74], [404, 128, 60], [596, 168, 84], [886, 140, 66]]) {
      c.beginPath(); c.ellipse(x, y, w, 5, 0, 0, TAU); c.ellipse(x + w * 0.3, y - 5, w * 0.5, 6, 0, 0, TAU); c.fill();
    }
    c.fillStyle = th.coast; c.globalAlpha = 0.7;
    c.beginPath(); c.moveTo(0, SEA); c.quadraticCurveTo(50, 206, 130, 214); c.quadraticCurveTo(220, 196, 300, 222); c.quadraticCurveTo(350, 228, 408, SEA); c.closePath(); c.fill();
    c.globalAlpha = 1;

    /* the sea */
    const sg = c.createLinearGradient(0, SEA, 0, QUAY);
    sg.addColorStop(0, th.sea[0]); sg.addColorStop(1, th.sea[1]);
    c.fillStyle = sg; c.fillRect(x0, SEA, x1 - x0, QUAY - SEA);
    c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      /* short waves, longer towards the quay, and the light of the sun down the middle */
      const k = rnd(), y = SEA + 4 + k * 92, len = 6 + k * 22, mid = i % 3 === 0;
      const x = mid ? W / 2 + (rnd() - 0.5) * (40 + k * 50) : rnd() * W;
      c.globalAlpha = mid ? 0.6 : 0.28;
      strokeLine(c, x - len / 2, y, x + len / 2, y, mid ? th.glint : i % 2 ? th.sea[0] : th.sea[1], 1 + k);
    }
    c.globalAlpha = 1;

    /* the lighthouse: four storeys, each narrower than the one below, at the end of a mole */
    c.fillStyle = S2; poly([[640, 246], [652, 236], [960, 232], [960, 250], [640, 250]]); c.fill();
    c.fillStyle = S1; poly([[652, 236], [960, 232], [960, 238], [648, 241]]); c.fill();
    for (const [y, w, h] of [[236, 27, 44], [192, 20, 34], [158, 13.5, 24], [134, 8, 13]]) {
      c.fillStyle = S0; c.fillRect(770 - w, y - h, w * 2, h);
      c.fillStyle = sh(0.16); c.fillRect(770 + w * 0.3, y - h, w * 0.7, h);
      c.fillStyle = S0; c.fillRect(770 - w - 3, y - h - 2, w * 2 + 6, 4);
      c.fillStyle = sh(0.25); c.fillRect(770 - w - 3, y - h + 2, w * 2 + 6, 1.4);
      c.fillStyle = sh(0.42);
      for (let x = -w + 9; w > 10 && x < w - 4; x += 11) { c.beginPath(); c.moveTo(767 + x, y - 4); c.lineTo(767 + x, y - h * 0.5); c.arc(770 + x, y - h * 0.5, 3, Math.PI, 0); c.lineTo(773 + x, y - 4); c.closePath(); c.fill(); }
    }
    if (th.lamp) {
      const gl = c.createRadialGradient(770, 114, 2, 770, 114, 54);
      gl.addColorStop(0, 'rgba(255,214,130,0.7)'); gl.addColorStop(1, 'rgba(255,190,90,0)');
      c.fillStyle = gl; c.fillRect(716, 60, 108, 108);
    }

    /* a galley side on: x, waterline, size, d = which way the ram points */
    const galley = (x, y, s, d, stripe) => {
      c.save(); c.translate(x, y); c.scale(s * d, s); c.lineCap = 'round';
      const ink = sh(0.5);
      strokeLine(c, 4, -38, 4, -196, WD1, 4.5);
      c.strokeStyle = sh(0.3); c.lineWidth = 1;
      c.beginPath(); c.moveTo(4, -192); c.lineTo(-92, -42); c.moveTo(4, -192); c.lineTo(98, -38); c.stroke();
      /* the sail: bellied cloth with broad stripes, hung from the yard */
      const sail = new Path2D('M-58 -178 Q4 -172 66 -178 Q78 -126 62 -88 Q4 -70 -54 -88 Q-44 -130 -58 -178 Z');
      c.fillStyle = '#f3e7cb'; c.fill(sail);
      c.save(); c.clip(sail); c.fillStyle = stripe;
      for (let i = 0; i < 4; i++) { const a = -44 + i * 34; c.beginPath(); c.moveTo(a, -182); c.lineTo(a + 16, -182); c.quadraticCurveTo(a + 28, -130, a + 16, -68); c.lineTo(a, -68); c.quadraticCurveTo(a + 12, -130, a, -182); c.fill(); }
      c.fillStyle = sh(0.12); c.beginPath(); c.moveTo(-70, -106); c.quadraticCurveTo(4, -84, 80, -106); c.lineTo(80, -60); c.lineTo(-70, -60); c.fill();
      c.restore();
      c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke(sail);
      strokeLine(c, -66, -179, 74, -179, WD1, 4);
      /* sailors at the rail */
      for (let i = 0; i < 7; i++) { const sx = -74 + i * 25 + rnd() * 8; paintFolk(c, sx, -42, 4.4, TOGAS[(rnd() * TOGAS.length) | 0], rnd()); }
      /* hull, ram, eye, painted band and the curled stern */
      c.strokeStyle = WD1; c.lineWidth = 6; c.beginPath(); c.moveTo(-112, -32); c.quadraticCurveTo(-142, -56, -126, -80); c.quadraticCurveTo(-116, -88, -110, -76); c.stroke();
      c.beginPath(); c.moveTo(-120, -42); c.quadraticCurveTo(-60, -32, 20, -34); c.quadraticCurveTo(90, -36, 116, -56); c.quadraticCurveTo(120, -28, 114, -12); c.lineTo(142, -6); c.lineTo(108, 4); c.lineTo(-92, 4); c.quadraticCurveTo(-114, -14, -120, -42); c.closePath();
      c.fillStyle = WD0; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke();
      c.strokeStyle = stripe; c.lineWidth = 4; c.beginPath(); c.moveTo(-113, -32); c.quadraticCurveTo(-60, -23, 20, -25); c.quadraticCurveTo(80, -26, 112, -40); c.stroke();
      c.strokeStyle = sh(0.2); c.lineWidth = 1; c.beginPath(); c.moveTo(-106, -12); c.quadraticCurveTo(0, -4, 110, -14); c.stroke();
      c.fillStyle = '#f6f0e2'; c.beginPath(); c.ellipse(98, -22, 6, 4, -0.2, 0, TAU); c.fill(); c.fillStyle = INK; c.beginPath(); c.arc(99, -22, 2, 0, TAU); c.fill();
      for (let i = 0; i < 9; i++) strokeLine(c, -78 + i * 18, -15, -90 + i * 18, 8, WD1, 2);
      c.restore();
    };
    galley(566, 268, 0.42, -1, '#4f6f96');
    galley(212, 322, 1, 1, '#b4483c');

    /* the upper quay: paving, people, cargo */
    c.lineCap = 'butt';
    c.fillStyle = S1; c.fillRect(x0, QUAY - 8, x1 - x0, WALL0 - QUAY + 10);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x0, QUAY - 8, x1 - x0, 1.6);
    paintCrowd(c, th, rnd, 20, 940, QUAY - 6, 3.6, 17, TOGAS, 0.4);
    /* a treadwheel crane with a bale on the hook */
    c.lineCap = 'round';
    strokeLine(c, 892, 340, 872, 232, WD1, 6); strokeLine(c, 912, 340, 872, 232, WD1, 5); strokeLine(c, 898, 300, 834, 222, WD0, 5);
    strokeLine(c, 834, 222, 834, 284, sh(0.6), 1.4);
    c.strokeStyle = WD0; c.lineWidth = 4; c.beginPath(); c.arc(900, 316, 19, 0, TAU); c.stroke();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; strokeLine(c, 900 - Math.cos(a) * 19, 316 - Math.sin(a) * 19, 900 + Math.cos(a) * 19, 316 + Math.sin(a) * 19, WD1, 1.6); }
    c.fillStyle = '#d8c090'; c.strokeStyle = sh(0.5); c.lineWidth = 1.2; c.beginPath(); c.roundRect(821, 284, 26, 18, 4); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(834, 284); c.lineTo(834, 302); c.stroke();
    paintCrowd(c, th, rnd, 16, 944, WALL0 - 7, 4.4, 20, TOGAS, 0.26);

    /* the quay wall: calm pale stone behind the fighters */
    const wg = c.createLinearGradient(0, WALL0, 0, WALL1);
    wg.addColorStop(0, S0); wg.addColorStop(1, S1);
    c.lineCap = 'butt'; c.fillStyle = wg; c.fillRect(x0, WALL0, x1 - x0, WALL1 - WALL0);
    for (let r = 0; r < 4; r++) {
      const ya = WALL0 + 8 + r * 14;
      if (r) strokeLine(c, x0, ya, x1, ya, sh(0.14), 1);
      for (let x = Math.ceil(x0 / 58) * 58 + (r % 2 ? 29 : 0); x < x1; x += 58) strokeLine(c, x, ya, x, Math.min(WALL1, ya + 14), sh(0.14), 1);
    }
    strokeLine(c, x0, WALL0 + 2, x1, WALL0 + 2, S0, 6); strokeLine(c, x0, WALL0 + 6.5, x1, WALL0 + 6.5, sh(0.3), 1.6); strokeLine(c, x0, WALL0 - 1.5, x1, WALL0 - 1.5, 'rgba(255,255,255,0.35)', 1.2);
    for (const x of [172, 788]) {
      /* store rooms with plank doors */
      c.fillStyle = S2; c.beginPath(); c.moveTo(x - 29, WALL1); c.lineTo(x - 29, WALL1 - 18); c.arc(x, WALL1 - 18, 29, Math.PI, 0); c.lineTo(x + 29, WALL1); c.closePath(); c.fill();
      c.fillStyle = WD1; c.beginPath(); c.moveTo(x - 24, WALL1); c.lineTo(x - 24, WALL1 - 17); c.arc(x, WALL1 - 17, 24, Math.PI, 0); c.lineTo(x + 24, WALL1); c.closePath(); c.fill();
      c.strokeStyle = sh(0.45); c.lineWidth = 1.2; c.beginPath();
      for (const dx of [-16, -8, 0, 8, 16]) { c.moveTo(x + dx, WALL1); c.lineTo(x + dx, WALL1 - 17 - Math.sqrt(576 - dx * dx)); }
      c.stroke();
    }
    for (const x of [268, 692]) {
      /* sea-blue banners with a gold anchor */
      const y = WALL0 + 5;
      c.fillStyle = '#2f5573'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
      poly([[x - 12, y], [x + 12, y], [x + 12, y + 36], [x, y + 28], [x - 12, y + 36]]); c.fill(); c.stroke();
      c.lineWidth = 1.8; c.beginPath(); c.moveTo(x, y + 7); c.lineTo(x, y + 22); c.moveTo(x - 4, y + 10); c.lineTo(x + 4, y + 10); c.moveTo(x - 6, y + 16); c.quadraticCurveTo(x, y + 27, x + 6, y + 16); c.stroke();
    }
    for (const x of [360, 480, 600]) {
      c.strokeStyle = sh(0.5); c.lineWidth = 2; c.beginPath(); c.arc(x, WALL1 - 21, 5.5, 0, TAU); c.stroke();
      c.fillStyle = sh(0.55); c.beginPath(); c.arc(x, WALL1 - 27, 2.2, 0, TAU); c.fill();
    }

    /* the lower quay: flagstones strewn with sand for the fight */
    const gg = c.createLinearGradient(0, WALL1 - 10, 0, H);
    gg.addColorStop(0, th.sand[0]); gg.addColorStop(1, th.sand[1]);
    c.fillStyle = gg; c.fillRect(x0, WALL1, x1 - x0, y1 - WALL1);
    c.strokeStyle = sh(0.13); c.lineWidth = 1.2;
    for (let y = WALL1 + 9, h = 13, r = 0; y < y1; y += h, h *= 1.32, r++) {
      strokeLine(c, x0, y, x1, y, sh(0.11), 1.2);
      /* joints fan out from a point far behind the wall */
      const fan = yy => (yy - 150) / (WALL1 - 150);
      for (let i = -14; i <= 14; i++) { const bx = (i + (r % 2) / 2) * 74; strokeLine(c, W / 2 + bx * fan(y), y, W / 2 + bx * fan(y + h), y + h, sh(0.09), 1.2); }
    }
    const ws = c.createLinearGradient(0, WALL1, 0, WALL1 + 30);
    ws.addColorStop(0, sh(0.34)); ws.addColorStop(1, sh(0));
    c.fillStyle = ws; c.fillRect(x0, WALL1, x1 - x0, 32);
    for (let i = 0; i < 300; i++) {
      const py = WALL1 + 4 + rnd() * (y1 - WALL1), k = (py - WALL1) / (H - WALL1), px = x0 + rnd() * (x1 - x0);
      c.fillStyle = rnd() < 0.5 ? sh((0.04 + rnd() * 0.07).toFixed(3)) : `rgba(255,250,235,${(0.1 + rnd() * 0.14).toFixed(3)})`;
      c.beginPath(); c.ellipse(px, py, (1 + rnd() * 6) * (0.5 + k), (0.6 + rnd() * 1.2) * (0.5 + k), 0, 0, TAU); c.fill();
    }
    paintLane(c, v);

    /* wine jars and a crate against the wall, out of the way at both ends */
    const jar = (x, y) => {
      c.fillStyle = '#b8683e'; c.strokeStyle = sh(0.55); c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x - 3, y - 32); c.lineTo(x + 3, y - 32); c.lineTo(x + 3, y - 26); c.quadraticCurveTo(x + 11, y - 20, x + 7, y - 8); c.lineTo(x, y); c.lineTo(x - 7, y - 8); c.quadraticCurveTo(x - 11, y - 20, x - 3, y - 26); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(x - 3, y - 30); c.quadraticCurveTo(x - 10, y - 29, x - 8, y - 21); c.moveTo(x + 3, y - 30); c.quadraticCurveTo(x + 10, y - 29, x + 8, y - 21); c.stroke();
    };
    for (const x of [52, 70, 88, 884]) jar(x, WALL1 + 4);
    for (const x of [61, 79]) jar(x, WALL1 + 9);
    c.fillStyle = WD0; c.strokeStyle = sh(0.5); c.lineWidth = 1.3; c.fillRect(898, WALL1 - 22, 34, 29); c.strokeRect(898, WALL1 - 22, 34, 29);
    c.beginPath(); c.moveTo(898, WALL1 - 12); c.lineTo(932, WALL1 - 12); c.moveTo(898, WALL1 - 2); c.lineTo(932, WALL1 - 2); c.stroke();

    paintSideWalls(c, v, th.brick[0], th.brick[1], WALL1, 19);
  },
  motion(c, th, now) {
    const t = now / 1000;
    /* pennants on the two masts */
    for (const [x, y, s, d, col] of [[216, 126, 1, 1, '#a8322a'], [564.3, 185.7, 0.5, 1, '#3f5f8a']]) {
      const a = Math.sin(t * 3.1 + x) * 3 * s, b = Math.sin(t * 3.1 + x - 1.3) * 5 * s;
      c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + d * 15 * s, y + a, x + d * 32 * s, y + 6 * s + b); c.quadraticCurveTo(x + d * 15 * s, y + 11 * s + a, x, y + 12 * s); c.closePath(); c.fill();
    }
    /* the fire on the lighthouse */
    const f = Math.sin(t * 9) * 1.5 + Math.sin(t * 14.3);
    c.fillStyle = '#e8792a'; c.beginPath(); c.moveTo(765, 119); c.quadraticCurveTo(763, 111, 770 + f * 0.4, 102 + f); c.quadraticCurveTo(777, 111, 775, 119); c.closePath(); c.fill();
    c.fillStyle = '#ffd76a'; c.beginPath(); c.moveTo(767.5, 119); c.quadraticCurveTo(767, 114, 770, 109 + f); c.quadraticCurveTo(773, 114, 772.5, 119); c.closePath(); c.fill();
    /* light on the water, in the open stretch between the ships */
    c.strokeStyle = th.glint; c.lineWidth = 1.6;
    for (let i = 0; i < 12; i++) {
      const a = Math.sin(t * 1.3 + i * 2.4);
      if (a <= 0) continue;
      const x = 372 + (i * 83) % 118, y = 248 + (i * 37) % 70, w = 4 + a * 7;
      c.globalAlpha = a * 0.7; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.stroke();
    }
    c.globalAlpha = 0.75; c.strokeStyle = '#fbfaf4'; c.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      /* gulls */
      const x = (t * (13 + i * 4) + i * 370) % 1060 - 50, y = 112 + i * 24 + Math.sin(t * 0.7 + i) * 7, w = Math.sin(t * 5 + i * 2) * 3;
      c.beginPath(); c.moveTo(x - 8, y - 2 - w); c.quadraticCurveTo(x - 3, y - 4, x, y); c.quadraticCurveTo(x + 3, y - 4, x + 8, y - 2 - w); c.stroke();
    }
    c.globalAlpha = 1;
  },
});

/* PLACE forum: begin */
/* PLACE: the Forum in Rome. The fight is in the square below the speakers' wall; the crowd sits on the steps of a temple behind it */
addPlace({
  id: 'forum', name: 'The Forum',
  arenas: [
    { id: 'temple', title: 'Temple Steps', sky: ['#5c9cdc', '#e0eff5'], sun: [0.275, 150, 21, '#fff8d8', 'rgba(255,248,215,0.45)'],
      stone: ['#f4ecda', '#ded1b8', '#b3a284'], shade: 'rgba(88,68,56,', sand: ['#ecddba', '#d5be92'], haze: 'rgba(255,255,255,0.05)',
      hill: ['#b4cbc0', '#9dbba6'], tree: '#7f9a68', roof: '#c98563', plaster: ['#d9a878', '#ecc99c'], dado: '#b4644c', bronze: ['#b98f45', '#e3bf6c'], inside: ['#8d6a58', '#b08a70'] },
    { id: 'festival', title: 'Festival Night', sky: ['#0f1534', '#3d4577'], sun: [0.5, 220, 1, '#eef2ff', 'rgba(210,220,255,0)'], moon: [264, 150, 17],
      stone: ['#d6ccbd', '#a8a0a5', '#62617a'], shade: 'rgba(24,24,52,', sand: ['#d8cbb2', '#b0a18a'], crowd: 0.85, night: true, haze: 'rgba(50,50,110,0.07)',
      hill: ['#1d2549', '#161c3b'], tree: '#33465a', roof: '#7d5358', plaster: ['#7d6670', '#b59a90'], dado: '#7c4448', bronze: ['#8f6f48', '#d0a25a'], inside: ['#8a4a35', '#e2a052'] },
  ],
  paint(c, th, v) {
    const { x0, x1, y1, rnd, sh } = v, [S0, S1, S2] = th.stone, [B0, B1] = th.bronze;
    const CX = W / 2, TOP = 268, PLAZA = 322, WALL0 = 345, WALL1 = 406, dark = sh(th.night ? 0.62 : 0.4);
    const poly = pts => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
    const box = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const arch = (x, y, w, h) => { c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w, y - h + w); c.arc(x, y - h + w, w, Math.PI, 0); c.lineTo(x + w, y); c.closePath(); };
    const ledge = (xa, xb, y, h) => { box(xa, y, xb - xa, h, S0); box(xa, y + h, xb - xa, 1.4, sh(0.27)); };
    const glow = (x, y, r, a) => {
      const gl = c.createRadialGradient(x, y, 2, x, y, r);
      gl.addColorStop(0, `rgba(255,196,96,${a})`); gl.addColorStop(1, 'rgba(255,170,60,0)');
      c.fillStyle = gl; c.fillRect(x - r, y - r, r * 2, r * 2);
    };

    if (th.moon) {
      /* a full moon for the festival, painted here because the shared one is a crescent (that one is hidden by the temple) */
      const [mx, my, mr] = th.moon, mg = c.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 4.5);
      mg.addColorStop(0, 'rgba(210,220,255,0.3)'); mg.addColorStop(1, 'rgba(210,220,255,0)');
      c.fillStyle = mg; c.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);
      c.fillStyle = '#eef0f6'; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
      c.fillStyle = 'rgba(150,160,200,0.3)'; for (const [dx, dy, q] of [[-5, -4, 4], [5, 3, 3], [-3, 7, 2.4]]) { c.beginPath(); c.arc(mx + dx, my + dy, q, 0, TAU); c.fill(); }
    }
    /* thin clouds, then the hills of the city with houses, cypresses and a small far temple */
    c.fillStyle = th.night ? 'rgba(150,160,210,0.1)' : 'rgba(255,255,255,0.32)';
    for (const [x, y, w] of [[110, 136, 70], [380, 132, 46], [676, 140, 66], [850, 164, 60]]) {
      c.beginPath(); c.ellipse(x, y, w, 5, 0, 0, TAU); c.ellipse(x + w * 0.3, y - 5, w * 0.5, 6, 0, 0, TAU); c.fill();
    }
    c.fillStyle = th.hill[0]; c.beginPath(); c.moveTo(0, 330); c.lineTo(0, 190); c.quadraticCurveTo(60, 170, 130, 172); c.quadraticCurveTo(220, 180, 320, 238); c.lineTo(620, 244); c.quadraticCurveTo(700, 196, 800, 204); c.quadraticCurveTo(900, 196, 960, 178); c.lineTo(960, 330); c.closePath(); c.fill();
    c.globalAlpha = 0.55;
    box(88, 167, 56, 6, S1); for (let i = 0; i < 6; i++) box(91 + i * 9.4, 149, 4, 18, S1);
    box(86, 145, 60, 4, S1); c.fillStyle = S1; poly([[84, 145], [116, 132], [148, 145]]); c.fill();
    for (const [x, y, w, h] of [[700, 208, 24, 18], [840, 196, 26, 22], [918, 182, 24, 20], [206, 186, 22, 18], [236, 198, 20, 16]]) {
      box(x, y, w, h, S1); c.fillStyle = th.roof; poly([[x - 3, y], [x + 4, y - 6], [x + w - 4, y - 6], [x + w + 3, y]]); c.fill();
      box(x + 5, y + 6, 3, 5, th.night ? '#ffcf7a' : sh(0.4)); box(x + w - 9, y + 6, 3, 5, th.night ? '#ffcf7a' : sh(0.4));
    }
    c.globalAlpha = 1;
    c.fillStyle = th.hill[1];
    for (const [x, y, h] of [[66, 182, 30], [76, 180, 24], [162, 182, 26], [736, 216, 34], [866, 208, 28], [874, 206, 20]]) { c.beginPath(); c.ellipse(x, y - h / 2, 4, h / 2, 0, 0, TAU); c.fill(); }

    /* umbrella pines on both sides of the temple */
    c.lineCap = 'round';
    for (const [x, y, s] of [[262, 216, 1], [700, 220, 0.94]]) {
      strokeLine(c, x, PLAZA, x + 3, y + 8, th.night ? '#3a3448' : '#8d6c50', 4);
      c.fillStyle = th.tree; c.beginPath(); c.ellipse(x, y, 34 * s, 12 * s, 0, 0, TAU); c.ellipse(x - 12 * s, y - 7 * s, 18 * s, 10 * s, 0, 0, TAU); c.ellipse(x + 11 * s, y - 9 * s, 19 * s, 10 * s, 0, 0, TAU); c.fill();
      c.fillStyle = sh(0.15); c.beginPath(); c.ellipse(x, y + 6 * s, 30 * s, 5 * s, 0, 0, TAU); c.fill();
    }
    c.lineCap = 'butt';

    /* the basilica on the left: two storeys of arches under a tiled roof */
    c.fillStyle = th.roof; poly([[0, 212], [0, 194], [212, 194], [228, 212]]); c.fill();
    for (let x = 8; x < 214; x += 10) strokeLine(c, x, 195, x + (x > 200 ? 8 : 0), 212, sh(0.14), 1);
    box(0, 212, 222, PLAZA - 212, S1);
    for (let i = 0; i < 6; i++) {
      const x = 22 + i * 37;
      c.fillStyle = dark; arch(x, 258, 10, 32); c.fill(); arch(x, PLAZA, 12, 48); c.fill();
      if (th.night && i % 2) { c.fillStyle = 'rgba(255,190,100,0.5)'; arch(x, 258, 10, 32); c.fill(); }
      if (i === 5) continue;
      box(x + 16, 218, 5, 40, S0); box(x + 16, 268, 5, 56, S0);
      box(x + 19.4, 218, 1.6, 40, sh(0.16)); box(x + 19.4, 268, 1.6, 56, sh(0.16));
    }
    ledge(0, 228, 211, 5); ledge(0, 225, 260, 5);

    /* on the right a victory arch with gilded figures, and a tall column wound with carvings */
    box(738, 236, 104, PLAZA - 236, S1); box(818, 236, 24, PLAZA - 236, sh(0.1));
    c.fillStyle = dark; arch(790, PLAZA, 17, 58); c.fill(); arch(755, PLAZA, 7, 34); c.fill(); arch(825, PLAZA, 7, 34); c.fill();
    c.strokeStyle = S0; c.lineWidth = 3; c.beginPath(); c.arc(790, PLAZA - 41, 18.5, Math.PI, 0); c.stroke();
    for (const x of [741, 766, 809, 834]) { box(x, 260, 5, PLAZA - 260, S0); box(x + 3.4, 260, 1.6, PLAZA - 260, sh(0.18)); }
    box(764, 241, 52, 10, sh(0.12));
    ledge(733, 847, 254, 5); ledge(734, 846, 232, 5);
    for (const [x, s] of [[766, 0.8], [790, 1.1], [814, 0.8]]) {
      c.fillStyle = B1; c.beginPath(); c.moveTo(x - 5 * s, 232); c.lineTo(x - 3.4 * s, 218 - 4 * s); c.lineTo(x + 3.4 * s, 218 - 4 * s); c.lineTo(x + 5 * s, 232); c.closePath(); c.fill();
      c.beginPath(); c.arc(x, 211 - 4 * s, 2.8 * s, 0, TAU); c.fill();
      c.lineCap = 'round'; strokeLine(c, x + 3 * s, 218 - 2 * s, x + 8 * s, 208 - 6 * s, B1, 2); c.lineCap = 'butt';
    }
    box(880, 300, 40, PLAZA - 300, S1); ledge(877, 923, 296, 4);
    box(890, 152, 20, 144, S0);
    c.save(); c.beginPath(); c.rect(890, 152, 20, 144); c.clip();
    for (let y = 146; y < 300; y += 13) {
      strokeLine(c, 888, y + 8, 912, y, sh(0.26), 1.2);
      for (let i = 0; i < 4; i++) box(892 + i * 5, y + 9 - i * 1.7, 2, 5, sh(0.16));
    }
    c.fillStyle = sh(0.16); c.fillRect(903, 152, 7, 144); c.restore();
    ledge(885, 915, 147, 5); box(894, 141, 12, 6, S1);
    c.fillStyle = B1; poly([[895, 141], [897, 127], [903, 127], [905, 141]]); c.fill(); c.beginPath(); c.arc(900, 123.6, 3, 0, TAU); c.fill();
    c.lineCap = 'round'; strokeLine(c, 907, 141, 907, 119, B0, 1.4); strokeLine(c, 902, 129, 907, 128, B1, 2); c.lineCap = 'butt';

    /* the temple: the hall behind the columns, with a gilded Jupiter on his throne in the doorway */
    const ig = c.createLinearGradient(0, 170, 0, TOP);
    ig.addColorStop(0, th.inside[0]); ig.addColorStop(1, th.inside[1]);
    c.fillStyle = ig; c.fillRect(CX - 168, 170, 336, TOP - 170);
    box(CX - 25, 186, 50, TOP - 186, sh(th.night ? 0.3 : 0.34)); c.strokeStyle = B0; c.lineWidth = 2; c.strokeRect(CX - 25, 186, 50, TOP - 186);
    if (th.night) glow(CX, 236, 64, 0.75);
    box(CX - 14, 254, 28, 14, S1); box(CX - 12, 212, 24, 42, B0);
    c.fillStyle = B1;
    c.beginPath(); c.moveTo(CX - 7, 222); c.lineTo(CX + 7, 222); c.lineTo(CX + 8, 238); c.lineTo(CX + 9, 254); c.lineTo(CX - 9, 254); c.lineTo(CX - 8, 238); c.closePath(); c.fill();
    c.beginPath(); c.arc(CX, 215, 5, 0, TAU); c.fill();
    c.lineCap = 'round'; strokeLine(c, CX + 7, 225, CX + 15, 219, B1, 3); strokeLine(c, CX + 16, 254, CX + 16, 206, B1, 1.6); strokeLine(c, CX - 7, 225, CX - 12, 238, B1, 3); strokeLine(c, CX - 7, 240, CX + 7, 240, sh(0.25), 1.2); c.lineCap = 'butt';
    /* six fluted columns */
    for (let i = 0; i < 6; i++) {
      const x = CX - 160 + i * 64;
      if (i < 5) box(x + 9, 178, 8, TOP - 178, sh(0.2));
      c.fillStyle = S0; poly([[x - 8, 180], [x + 8, 180], [x + 9.5, TOP - 5], [x - 9.5, TOP - 5]]); c.fill();
      c.fillStyle = sh(0.17); poly([[x + 2.5, 180], [x + 8, 180], [x + 9.5, TOP - 5], [x + 3, TOP - 5]]); c.fill();
      for (const d of [-4.5, -1]) strokeLine(c, x + d, 184, x + d * 1.15, TOP - 7, sh(0.13), 1);
      box(x - 12, TOP - 5, 24, 5, S0); box(x - 12, TOP - 5.6, 24, 1.2, sh(0.22));
      c.fillStyle = S0; poly([[x - 8, 182], [x - 12.5, 172], [x + 12.5, 172], [x + 8, 182]]); c.fill();
      strokeLine(c, x - 8, 182, x + 8, 182, sh(0.28), 1.2);
      c.strokeStyle = sh(0.25); c.lineWidth = 1.1; c.beginPath(); c.arc(x - 7.5, 175.5, 2, 0, TAU); c.moveTo(x + 9.5, 175.5); c.arc(x + 7.5, 175.5, 2, 0, TAU); c.stroke();
    }
    /* the beam with its letters, and the pediment: an eagle in a wreath between two reclining figures */
    box(CX - 178, 154, 356, 18, S1); ledge(CX - 182, CX + 182, 150, 5); box(CX - 178, 170.6, 356, 1.4, sh(0.27));
    c.strokeStyle = B0; c.lineWidth = 1.7; c.lineCap = 'round';
    for (const [i, d] of ['M6 1Q0 -1 1 2.6Q6 4 5.6 7Q4 9 0 7.4', 'M1 8.4V.6Q7 0 6 3Q5 5 1 4.6', 'M3.4 .4A3.4 4 0 1 0 3.5 .4M4 6.4L7.4 9.6', 'M1 8.4V.6Q7 0 6 3Q5 5 1 4.6L6.4 8.4'].entries()) {
      c.save(); c.translate(CX - 54 + i * 34, 158.4); c.stroke(new Path2D(d)); c.restore();
    }
    c.lineCap = 'butt';
    c.fillStyle = S1; poly([[CX - 186, 150], [CX, 101], [CX + 186, 150]]); c.fill();
    c.fillStyle = sh(0.14); poly([[CX - 152, 147], [CX, 107], [CX + 152, 147]]); c.fill();
    c.strokeStyle = S0; c.lineWidth = 6; c.beginPath(); c.moveTo(CX - 186, 149); c.lineTo(CX, 100); c.lineTo(CX + 186, 149); c.stroke();
    c.strokeStyle = sh(0.27); c.lineWidth = 1.4; c.beginPath(); c.moveTo(CX - 170, 148.4); c.lineTo(CX, 103.6); c.lineTo(CX + 170, 148.4); c.stroke();
    c.strokeStyle = B1; c.lineWidth = 2.2; c.beginPath(); c.arc(CX, 130, 12, 0, TAU);
    if (!th.night) { c.fillStyle = '#9e2a24'; c.fill(); } /* gold on pale stone is lost by day */
    c.stroke();
    c.fillStyle = B1; c.beginPath(); c.moveTo(CX, 137); c.lineTo(CX - 3, 131); c.quadraticCurveTo(CX - 9, 130, CX - 8, 123); c.quadraticCurveTo(CX - 4, 127, CX - 1.6, 126); c.lineTo(CX, 122); c.lineTo(CX + 1.6, 126); c.quadraticCurveTo(CX + 4, 127, CX + 8, 123); c.quadraticCurveTo(CX + 9, 130, CX + 3, 131); c.closePath(); c.fill();
    c.fillStyle = S0;
    for (const d of [-1, 1]) {
      c.beginPath(); c.moveTo(CX + d * 22, 147); c.quadraticCurveTo(CX + d * 24, 132, CX + d * 33, 133); c.quadraticCurveTo(CX + d * 44, 140, CX + d * 60, 139); c.quadraticCurveTo(CX + d * 72, 143, CX + d * 90, 147); c.closePath(); c.fill();
      c.beginPath(); c.arc(CX + d * 31, 128.6, 3.8, 0, TAU); c.fill();
      c.beginPath(); c.arc(CX + d * 106, 143.4, 3, 0, TAU); c.fill();
      /* gilded palm leaves on the corners of the roof */
      c.fillStyle = B1; c.beginPath(); c.moveTo(CX + d * 178, 146); c.quadraticCurveTo(CX + d * 172, 134, CX + d * 184, 130); c.quadraticCurveTo(CX + d * 194, 136, CX + d * 188, 147); c.closePath(); c.fill(); c.fillStyle = S0;
    }

    /* the steps, with a red runner up the middle; senators above, townsfolk below */
    const ROWS = 8, STEP = (WALL0 - TOP) / ROWS;
    box(x0, PLAZA, x1 - x0, WALL0 - PLAZA + 4, S1); box(x0, PLAZA, x1 - x0, 1.6, 'rgba(255,255,255,0.25)');
    for (let i = 0; i < ROWS; i++) {
      const y = TOP + i * STEP;
      box(CX - 178, y, 356, STEP + 0.5, S0); box(CX - 178, y, 356, STEP + 0.5, sh(0.07));
      box(CX - 178, y, 356, 1.6, 'rgba(255,255,255,0.4)'); box(CX - 178, y + STEP - 1.4, 356, 1.4, sh(0.2));
    }
    c.globalAlpha = 0.8; box(CX - 17, TOP, 34, WALL0 - TOP, '#a34a3e'); c.globalAlpha = 1;
    for (const d of [-15, 14]) box(CX + d, TOP, 1.4, WALL0 - TOP, '#d9ae3c');
    for (let i = 1; i < ROWS; i++) box(CX - 17, TOP + i * STEP - 1.4, 34, 1.4, sh(0.22));
    for (const [k, xa, xb] of [[1, 306, 456], [1, 504, 654], [3, 306, 456], [3, 504, 654], [5, 306, 456], [5, 504, 654]]) {
      const y = TOP + (k + 0.5) * STEP, r = 2.9 + k * 0.17;
      if (k > 1) { paintCrowd(c, th, rnd, xa, xb, y, r, 11 + k, TOGAS, 0.14); continue; }
      for (let x = xa + rnd() * 10; x < xb; x += 13 + rnd() * 9) {
        /* senators: white togas with a purple stripe */
        c.globalAlpha = th.crowd || 1; paintFolk(c, x, y, r, '#f6f0e2', 0.3 + rnd() * 0.7);
        strokeLine(c, x - 2.2, y - 3.4, x + 1.8, y + 3.4, '#7a3a78', 1.3);
      }
      c.globalAlpha = 1;
    }
    /* blocks at both ends of the steps, each with a bronze fire bowl */
    for (const x of [CX - 198, CX + 178]) {
      box(x, TOP, 20, WALL0 - TOP, S1); box(x + 13, TOP, 7, WALL0 - TOP, sh(0.13)); ledge(x - 3, x + 23, TOP - 3, 5);
      c.lineCap = 'round'; for (const d of [-6, 0, 6]) strokeLine(c, x + 10 + d, TOP - 4, x + 10 + d * 0.5, TOP - 18, B0, 1.8); c.lineCap = 'butt';
      c.fillStyle = B0; c.strokeStyle = sh(0.45); c.lineWidth = 1.1; c.beginPath(); c.moveTo(x, TOP - 24); c.lineTo(x + 20, TOP - 24); c.quadraticCurveTo(x + 17, TOP - 15, x + 10, TOP - 15); c.quadraticCurveTo(x + 3, TOP - 15, x, TOP - 24); c.closePath(); c.fill(); c.stroke();
      if (th.night) glow(x + 10, TOP - 32, 74, 0.6);
    }

    /* a market stall with a striped awning */
    c.lineCap = 'round'; strokeLine(c, 40, 342, 40, 292, '#8a6039', 3); strokeLine(c, 112, 342, 112, 292, '#8a6039', 3); c.lineCap = 'butt';
    if (th.night) glow(76, 312, 46, 0.6);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#f3e7cb' : '#b4483c';
      c.beginPath(); c.moveTo(42 + i * 8.5, 282); c.lineTo(50.5 + i * 8.5, 282); c.lineTo(44 + i * 10.5, 300); c.arc(38.7 + i * 10.5, 300, 5.25, 0, Math.PI); c.closePath(); c.fill();
    }
    c.strokeStyle = sh(0.4); c.lineWidth = 1.2; poly([[42, 282], [110, 282], [117.5, 300], [33.5, 300]]); c.stroke();
    paintCrowd(c, th, rnd, 20, 270, PLAZA + 1, 3.7, 17, TOGAS, 0.4);
    paintCrowd(c, th, rnd, 692, 940, PLAZA + 1, 3.7, 17, TOGAS, 0.4);

    /* two statues on tall plinths: a general on horseback and a speaker with his arm raised */
    const plinth = (x, w, y) => { box(x - w, y, w * 2, WALL0 - y, S0); box(x + w * 0.35, y, w * 0.65, WALL0 - y, sh(0.15)); ledge(x - w - 3, x + w + 3, y - 3, 4); box(x - w * 0.65, y + 9, w * 1.3, 9, sh(0.12)); };
    plinth(196, 21, 306);
    c.lineCap = 'round';
    c.save(); c.translate(196, 303);
    for (const [pts, w] of [[[-13, -17, -16, -9, -13, 0], 3.2], [[-9, -16, -8, -8, -9, 0], 3], [[10, -17, 11, -9, 9, 0], 3], [[13, -19, 21, -17, 19, -9], 2.8]]) { c.strokeStyle = B0; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0], pts[1]); c.lineTo(pts[2], pts[3]); c.lineTo(pts[4], pts[5]); c.stroke(); }
    c.strokeStyle = B0; c.lineWidth = 3; c.beginPath(); c.moveTo(-15, -22); c.quadraticCurveTo(-24, -20, -21, -8); c.stroke();
    const horse = new Path2D('M-16 -22Q-14 -28 -4 -26Q6 -26 10 -30Q13 -42 19 -44L20 -47L22 -43Q28 -38 29 -34Q27 -31 24 -33L20 -35Q19 -24 14 -17Q4 -13 -8 -15Q-17 -15 -16 -22Z');
    c.fillStyle = B1; c.fill(horse); c.strokeStyle = sh(0.4); c.lineWidth = 1.1; c.stroke(horse);
    const rider = new Path2D('M-6 -27Q-18 -32 -12 -38L-4 -47L4 -47L5 -30L7 -17L3 -16L-1 -27Z');
    c.fill(rider); c.stroke(rider);
    c.beginPath(); c.arc(0, -52, 4.2, 0, TAU); c.fill(); c.stroke();
    strokeLine(c, 3, -44, 14, -50, B1, 3); c.restore();
    plinth(716, 14, 302);
    c.save(); c.translate(716, 299);
    strokeLine(c, -5, -32, -15, -43, S0, 3.6);
    const toga = new Path2D('M-7 0L-6 -22Q-8 -34 -3 -36L4 -36Q10 -32 8 -20L9 0Z');
    c.fillStyle = S0; c.fill(toga); c.strokeStyle = sh(0.4); c.lineWidth = 1.1; c.stroke(toga);
    c.beginPath(); c.moveTo(-3, -34); c.quadraticCurveTo(2, -22, 8, -20); c.moveTo(-5, -20); c.quadraticCurveTo(0, -12, 7, -10); c.moveTo(0, -12); c.lineTo(-1, 0); c.stroke();
    c.beginPath(); c.arc(0, -41, 4.4, 0, TAU); c.fill(); c.stroke(); c.restore();
    c.lineCap = 'butt';

    /* with a gap for the cat */
    paintCrowd(c, th, rnd, 16, 700, WALL0 - 7, 4.4, 20, TOGAS, 0.26);
    paintCrowd(c, th, rnd, 742, 944, WALL0 - 7, 4.4, 20, TOGAS, 0.26);

    /* the speakers' wall: calm pale marble behind the fighters */
    const wg = c.createLinearGradient(0, WALL0, 0, WALL1);
    wg.addColorStop(0, S0); wg.addColorStop(1, S1);
    c.fillStyle = wg; c.fillRect(x0, WALL0, x1 - x0, WALL1 - WALL0);
    for (let x = CX - 8 * 60; x <= W; x += 60) { strokeLine(c, x, WALL0 + 8, x, WALL1 - 8, sh(0.13), 1); strokeLine(c, x + 1.2, WALL0 + 8, x + 1.2, WALL1 - 8, 'rgba(255,255,255,0.25)', 1); }
    strokeLine(c, x0, WALL0 + 2, x1, WALL0 + 2, S0, 6); strokeLine(c, x0, WALL0 + 6.5, x1, WALL0 + 6.5, sh(0.3), 1.6); strokeLine(c, x0, WALL0 - 1.5, x1, WALL0 - 1.5, 'rgba(255,255,255,0.35)', 1.2);
    box(x0, WALL1 - 8, x1 - x0, 8, S1); box(x0, WALL1 - 8.6, x1 - x0, 1.3, sh(0.2));
    for (const x of [150, 210, 750, 810]) {
      /* shields won in old wars, hung up as trophies */
      const y = WALL0 + 30;
      c.fillStyle = sh(0.16); c.beginPath(); c.arc(x + 3, y + 3, 15, 0, TAU); c.fill();
      c.fillStyle = B1; c.strokeStyle = sh(0.45); c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = x === 150 || x === 810 ? '#9c2420' : '#2f5573'; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill();
      c.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a = i * TAU / 8; strokeLine(c, x + Math.cos(a) * 5, y + Math.sin(a) * 5, x + Math.cos(a) * 8.4, y + Math.sin(a) * 8.4, B1, 1.6); } c.lineCap = 'butt';
      c.fillStyle = B1; c.beginPath(); c.arc(x, y, 3.6, 0, TAU); c.fill();
      c.fillStyle = sh(0.13); c.beginPath(); c.arc(x, y, 15, -0.7, Math.PI - 0.7); c.fill();
    }
    for (const x of [270, 690]) {
      /* crimson banners with a gold wreath */
      const y = WALL0 + 5;
      c.fillStyle = '#9c2420'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
      poly([[x - 12, y], [x + 12, y], [x + 12, y + 36], [x, y + 28], [x - 12, y + 36]]); c.fill(); c.stroke();
      c.lineWidth = 1.8; c.beginPath(); c.arc(x, y + 13, 5, 0.25 * Math.PI, 2.75 * Math.PI); c.stroke();
    }
    for (const x of [330, 390, 450, 510, 570, 630]) {
      /* garlands carved in low relief, one to a panel */
      c.strokeStyle = sh(0.13); c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 20, WALL0 + 17); c.quadraticCurveTo(x, WALL0 + 37, x + 20, WALL0 + 17); c.stroke();
      c.fillStyle = sh(0.13); for (const d of [-20, 20]) { c.beginPath(); c.arc(x + d, WALL0 + 16, 3.4, 0, TAU); c.fill(); }
    }
    c.lineCap = 'butt';
    for (const x of [100, 860]) {
      const y = WALL0 + 23;
      strokeLine(c, x, y + 14, x, y + 2, '#4a3a2c', 2.4);
      c.fillStyle = '#5a4630'; poly([[x - 5, y - 1], [x + 5, y - 1], [x + 2.5, y + 4], [x - 2.5, y + 4]]); c.fill();
      if (th.night) glow(x, y - 6, 62, 0.55);
    }
    /* a cat asleep on the wall, tail hanging down */
    c.fillStyle = th.night ? '#4a3f48' : '#7a5a44'; c.beginPath(); c.ellipse(722, WALL0 - 1, 9, 6, 0, Math.PI, 0); c.fill();
    c.beginPath(); c.arc(712.5, WALL0 - 4, 3.8, 0, TAU); c.moveTo(709, WALL0 - 5); c.lineTo(709.4, WALL0 - 10.4); c.lineTo(712.4, WALL0 - 7.4); c.lineTo(715.4, WALL0 - 10.4); c.lineTo(716, WALL0 - 5); c.fill();
    c.strokeStyle = c.fillStyle; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(729, WALL0 - 2); c.quadraticCurveTo(733, WALL0 + 6, 730, WALL0 + 14); c.stroke(); c.lineCap = 'butt';

    /* the square: wide slabs of two pale stones, strewn with sand for the fight */
    const gg = c.createLinearGradient(0, WALL1 - 10, 0, H);
    gg.addColorStop(0, th.sand[0]); gg.addColorStop(1, th.sand[1]);
    c.fillStyle = gg; c.fillRect(x0, WALL1, x1 - x0, y1 - WALL1);
    const fan = yy => (yy - 150) / (WALL1 - 150);
    for (let y = WALL1 + 6, h = 15, r = 0; y < y1; y += h, h *= 1.42, r++) {
      strokeLine(c, x0, y, x1, y, sh(0.1), 1.2);
      for (let i = -10; i <= 10; i++) {
        const a = i * 96 - 48, b = a + 96, xa = CX + a * fan(y), xb = CX + a * fan(y + h);
        if ((i + r) & 1) { c.fillStyle = 'rgba(255,252,240,0.13)'; poly([[xa, y], [CX + b * fan(y), y], [CX + b * fan(y + h), y + h], [xb, y + h]]); c.fill(); }
        strokeLine(c, xa, y, xb, y + h, sh(0.08), 1.2);
      }
    }
    const ws = c.createLinearGradient(0, WALL1, 0, WALL1 + 30);
    ws.addColorStop(0, sh(0.34)); ws.addColorStop(1, sh(0));
    c.fillStyle = ws; c.fillRect(x0, WALL1, x1 - x0, 32);
    for (let i = 0; i < 300; i++) {
      const py = WALL1 + 4 + rnd() * (y1 - WALL1), k = (py - WALL1) / (H - WALL1), px = x0 + rnd() * (x1 - x0);
      c.fillStyle = rnd() < 0.5 ? sh((0.04 + rnd() * 0.07).toFixed(3)) : `rgba(255,250,235,${(0.1 + rnd() * 0.14).toFixed(3)})`;
      c.beginPath(); c.ellipse(px, py, (1 + rnd() * 6) * (0.5 + k), (0.6 + rnd() * 1.2) * (0.5 + k), 0, 0, TAU); c.fill();
    }
    paintLane(c, v);

    /* clipped laurels in clay pots at both ends */
    for (const x of [44, 74, 890, 920]) {
      const y = WALL1 + 6;
      strokeLine(c, x, y - 14, x, y - 26, '#6b5038', 2.6);
      c.fillStyle = th.night ? '#4f6250' : '#7c9660'; c.strokeStyle = sh(0.45); c.lineWidth = 1.2; c.beginPath(); c.arc(x, y - 34, 11, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = sh(0.16); c.beginPath(); c.arc(x, y - 34, 10.4, -0.6, Math.PI - 0.6); c.fill();
      c.fillStyle = '#b8683e'; poly([[x - 9, y - 16], [x + 9, y - 16], [x + 6, y], [x - 6, y]]); c.fill(); c.stroke();
    }

    /* ochre plaster at both ends */
    paintSideWalls(c, v, th.plaster[0], th.plaster[1], WALL1, 1e5);
    for (const [xa, xb] of [[x0, SIDE_WALL - 1], [W - SIDE_WALL + 1, x1]]) {
      /* a red painted band along the foot of the wall */
      c.globalAlpha = 0.42; box(xa, WALL0, xb - xa, y1 - WALL0, th.dado); c.globalAlpha = 1;
      box(xa, WALL0 - 5, xb - xa, 5, S0); box(xa, WALL0, xb - xa, 1.4, sh(0.3)); box(xa, WALL0 - 14, xb - xa, 2, th.dado);
    }
  },
  motion(c, th, now) {
    const t = now / 1000;
    /* long banners between the outer columns of the temple */
    for (let i = 0; i < 4; i++) {
      const x = [352, 416, 544, 608][i], a = Math.sin(t * 1.5 + i * 1.7) * 2, b = Math.sin(t * 1.5 + i * 1.7 - 0.9) * 3;
      c.fillStyle = i % 3 ? '#b4483c' : '#9c2420'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(x - 10, 174); c.lineTo(x + 10, 174); c.quadraticCurveTo(x + 10 + a, 204, x + 10 + b, 236); c.lineTo(x + b, 229); c.lineTo(x - 10 + b, 236); c.quadraticCurveTo(x - 10 + a, 204, x - 10, 174); c.closePath(); c.fill(); c.stroke();
      c.lineWidth = 1.8; c.beginPath(); c.arc(x + a * 0.6, 196, 4.6, 0.25 * Math.PI, 2.75 * Math.PI); c.stroke();
    }
    /* the two fire bowls on the steps, and the torches on the wall */
    for (let i = 0; i < 4; i++) {
      const x = [292, 668, 100, 860][i], y = i < 2 ? 244 : 367, s = i < 2 ? 1.5 : 1, f = Math.sin(t * 9 + i * 2) * 1.2 + Math.sin(t * 14.3 + i) * 0.8;
      c.fillStyle = '#e8792a'; c.beginPath(); c.moveTo(x - 4.5 * s, y); c.quadraticCurveTo(x - 6 * s, y - 8 * s, x + f * 0.4, y - 15 * s + f); c.quadraticCurveTo(x + 6 * s, y - 8 * s, x + 4.5 * s, y); c.closePath(); c.fill();
      c.fillStyle = '#ffd76a'; c.beginPath(); c.moveTo(x - 2.2 * s, y); c.quadraticCurveTo(x - 3 * s, y - 5 * s, x, y - 9 * s + f); c.quadraticCurveTo(x + 3 * s, y - 5 * s, x + 2.2 * s, y); c.closePath(); c.fill();
    }
    if (th.night) return;
    /* doves over the roofs by day */
    c.globalAlpha = 0.8; c.strokeStyle = '#fbfaf4'; c.lineWidth = 1.7;
    for (let i = 0; i < 4; i++) {
      const x = (t * 21 + 790 + i * 19 + (i & 1) * 9) % 1060 - 50, y = 128 + (i * 13) % 24 + Math.sin(t * 0.8 + i) * 4, w = Math.sin(t * 8 + i * 2) * 3;
      c.beginPath(); c.moveTo(x - 6, y - 2 - w); c.quadraticCurveTo(x - 2, y - 3, x, y); c.quadraticCurveTo(x + 2, y - 3, x + 6, y - 2 - w); c.stroke();
    }
    c.globalAlpha = 1;
  },
});
/* PLACE forum: end */

/* PLACE desert: begin */
/* PLACE: a Roman outpost in Egypt. The fight is in the sunken court of an old temple; soldiers and traders watch from the terrace, in the shade */
addPlace({
  id: 'desert', name: 'Egyptian Outpost',
  arenas: [
    { id: 'sands', title: 'Desert Noon', sky: ['#4f9fd4', '#e2efec'], sun: [0.5, 140, 23, '#fffdf0', 'rgba(255,250,215,0.6)'],
      stone: ['#f4e3bb', '#e2c791', '#b8925c'], shade: 'rgba(112,72,36,', sand: ['#f0daa6', '#dcb97c'], haze: 'rgba(255,246,214,0.06)',
      dune: ['#efdcae', '#e9cd95', '#deb97a'], far: ['#ead9b4', '#d3b98f'], river: '#6fb3bd', reeds: '#8fa060',
      palm: ['#7f9a4a', '#5f7c3c'], trunk: '#9a7148', linen: '#f8efd8', dye: ['#b4483c', '#2f7f86'] },
    { id: 'ember', title: 'Red Dunes', sky: ['#7c2f45', '#f6a05c'], sun: [0.5, 222, 47, '#ffdc94', 'rgba(255,150,84,0.5)'],
      stone: ['#eebf92', '#d3946c', '#96584a'], shade: 'rgba(86,28,34,', sand: ['#eaba86', '#cc9062'], haze: 'rgba(210,70,40,0.07)',
      dune: ['#dc8358', '#c96c4c', '#b45a46'], far: ['#b9624e', '#944a48'], river: '#f0a878', reeds: '#8a5a44',
      palm: ['#7d6a45', '#5c4a3c'], trunk: '#7c4a3a', linen: '#f2d3ac', dye: ['#a23a34', '#3f6670'], fire: true },
  ],
  paint(c, th, v) {
    const { x0, x1, y1, rnd, sh } = v, [S0, S1, S2] = th.stone;
    const LAND = 286, TERR = 321, WALL0 = 345, WALL1 = 406;
    const poly = pts => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

    /* long thin clouds */
    c.fillStyle = 'rgba(255,250,235,0.26)';
    for (const [x, y, w] of [[386, 122, 48], [596, 176, 70], [872, 118, 64]]) {
      c.beginPath(); c.ellipse(x, y, w, 3.4, 0, 0, TAU); c.ellipse(x + w * 0.35, y - 4, w * 0.5, 3.6, 0, 0, TAU); c.fill();
    }

    /* FAR: dunes, two pyramids and the sphinx across the river */
    c.fillStyle = th.dune[0];
    c.beginPath(); c.moveTo(0, LAND); c.lineTo(0, 250); c.quadraticCurveTo(160, 226, 330, 262); c.quadraticCurveTo(470, 280, 600, 258); c.quadraticCurveTo(770, 226, 960, 254); c.lineTo(960, LAND); c.closePath(); c.fill();
    for (const [x, w, h] of [[590, 46, 46], [528, 70, 72]]) {
      const y = 280;
      c.fillStyle = th.far[0]; poly([[x - w, y], [x, y - h], [x + w, y]]); c.fill();
      c.fillStyle = th.far[1]; poly([[x + w * 0.22, y], [x, y - h], [x + w, y]]); c.fill();
    }
    c.fillStyle = th.dune[1];
    c.beginPath(); c.moveTo(0, LAND + 6); c.lineTo(0, 272); c.quadraticCurveTo(240, 262, 400, 278); c.quadraticCurveTo(560, 286, 680, 268); c.quadraticCurveTo(800, 250, 960, 276); c.lineTo(960, LAND + 6); c.closePath(); c.fill();
    c.fillStyle = sh(0.1); c.beginPath(); c.moveTo(706, 264); c.quadraticCurveTo(800, 252, 960, 276); c.lineTo(960, LAND); c.quadraticCurveTo(800, 282, 706, 264); c.closePath(); c.fill();
    {
      /* the sphinx, side on, looking at the fight */
      c.save(); c.translate(404, 284);
      const body = new Path2D('M-50 0 L-50 -12 Q-48 -24 -34 -25 Q-12 -27 2 -27 L3 -42 Q5 -56 17 -56 Q27 -56 28 -48 L28 -43 L31 -39 L28 -37 L27 -32 L21 -31 L24 -10 L52 -9 Q56 -8 56 0 Z');
      c.fillStyle = th.far[0]; c.fill(body);
      c.save(); c.clip(body);
      c.fillStyle = th.far[1]; c.beginPath(); c.moveTo(13, -60); c.lineTo(0, -60); c.lineTo(-4, -18); c.lineTo(15, -22); c.quadraticCurveTo(20, -40, 13, -60); c.fill();
      c.fillRect(-52, -8, 60, 10); c.fillRect(24, -4, 34, 5);
      c.restore();
      c.strokeStyle = sh(0.3); c.lineWidth = 1; c.stroke(body);
      c.beginPath(); c.moveTo(22, -46); c.lineTo(25.5, -46); c.moveTo(-28, 0); c.quadraticCurveTo(-32, -18, -20, -17); c.quadraticCurveTo(-12, -14, -14, 0); c.stroke();
      c.restore();
    }
    /* a camel train on the far dune */
    c.fillStyle = sh(0.62); c.strokeStyle = sh(0.62); c.lineCap = 'round'; c.lineWidth = 1.1;
    for (let i = 0; i < 4; i++) {
      const x = 764 + i * 23, y = 254 + i * 1.2;
      c.beginPath(); c.ellipse(x, y, 5.4, 2.6, 0, 0, TAU); c.ellipse(x, y - 2.6, 2.4, 2.4, 0, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x - 4.6, y + 8); c.moveTo(x - 2, y); c.lineTo(x - 1.6, y + 8); c.moveTo(x + 3, y); c.lineTo(x + 2.4, y + 8); c.moveTo(x + 4.6, y); c.lineTo(x + 5.4, y + 8);
      c.moveTo(x - 5, y); c.quadraticCurveTo(x - 9, y + 1, x - 9, y - 5); c.lineTo(x - 11.4, y - 4.6); c.stroke();
    }
    /* the river with its green bank */
    c.fillStyle = th.reeds; c.beginPath(); c.moveTo(0, 294); c.lineTo(0, 286);
    for (let x = 0; x < 960; x += 12) c.quadraticCurveTo(x + 6, 281 + rnd() * 5, x + 12, 286);
    c.lineTo(960, 294); c.closePath(); c.fill();
    c.fillStyle = th.river; c.fillRect(0, 290, 960, 14);
    for (let i = 0; i < 26; i++) { const x = rnd() * W, y = 293 + rnd() * 9; strokeLine(c, x, y, x + 8 + rnd() * 16, y, 'rgba(255,250,232,0.45)', 1.1); }
    c.fillStyle = th.dune[2]; c.beginPath(); c.moveTo(0, 340); c.lineTo(0, 304); c.quadraticCurveTo(300, 296, 480, 303); c.quadraticCurveTo(700, 310, 960, 300); c.lineTo(960, 340); c.closePath(); c.fill();

    /* MIDDLE: the temple gate, two leaning towers with a door between them */
    const tower = (xa, xb) => {
      const ty = 142, by = 340, l = y => xa + (by - y) * 0.06, r = y => xb - (by - y) * 0.06;
      c.fillStyle = S1; poly([[xa, by], [l(ty), ty], [r(ty), ty], [xb, by]]); c.fill();
      c.fillStyle = sh(0.16); poly([[xb - 24, by], [r(ty) - 18, ty], [r(ty), ty], [xb, by]]); c.fill();
      /* flared cornice */
      c.fillStyle = S0; c.beginPath(); c.moveTo(l(ty), ty); c.quadraticCurveTo(l(ty), ty - 10, l(ty) - 8, ty - 13); c.lineTo(r(ty) + 8, ty - 13); c.quadraticCurveTo(r(ty), ty - 10, r(ty), ty); c.closePath(); c.fill();
      c.fillRect(l(ty) - 9, ty - 17, r(ty) - l(ty) + 18, 4.5);
      c.strokeStyle = sh(0.2); c.lineWidth = 1; c.beginPath();
      for (let x = l(ty) + 5; x < r(ty) - 2; x += 8) { c.moveTo(x, ty - 1); c.lineTo(x, ty - 12); }
      c.stroke();
      strokeLine(c, l(ty), ty + 0.8, r(ty), ty + 0.8, sh(0.3), 1.6);
      for (const y of [184, 246, 254]) strokeLine(c, l(y), y, r(y), y, sh(0.16), 1.1);
      /* carvings: a row of signs, a king and a god face to face */
      const m = (xa + xb) / 2;
      c.fillStyle = sh(0.2); c.strokeStyle = sh(0.2); c.lineWidth = 1.8;
      for (let i = 0; i < 5; i++) {
        const x = m - 28 + i * 14, y = 165, k = (i + (xa > 150 ? 2 : 0)) % 4;
        c.beginPath();
        if (k === 0) { c.arc(x, y, 4.4, 0, TAU); c.fill(); }
        else if (k === 1) { c.moveTo(x - 5, y); c.lineTo(x - 2.5, y - 3); c.lineTo(x, y); c.lineTo(x + 2.5, y - 3); c.lineTo(x + 5, y); c.moveTo(x - 5, y + 5); c.lineTo(x + 5, y + 5); c.stroke(); }
        else if (k === 2) { c.ellipse(x, y - 4, 2.4, 3.2, 0, 0, TAU); c.moveTo(x, y - 1); c.lineTo(x, y + 7); c.moveTo(x - 4, y + 1.5); c.lineTo(x + 4, y + 1.5); c.stroke(); }
        else { c.ellipse(x, y, 5, 2.8, 0, 0, TAU); c.moveTo(x, y + 3); c.lineTo(x - 1, y + 7); c.stroke(); }
      }
      for (const d of [-1, 1]) {
        c.save(); c.translate(m + d * 20, 244); c.scale(-d, 1);
        c.beginPath(); c.arc(1, -44, 4.2, 0, TAU); c.fill();
        if (d < 0) { poly([[-4, -46], [-3, -57], [2, -59], [5, -47]]); c.fill(); } else { c.beginPath(); c.arc(0, -53, 4.4, 0, TAU); c.fill(); }
        poly([[-8, -38], [8, -38], [4, -24], [8, -14], [-6, -14], [-4, -24]]); c.fill();
        c.lineWidth = 3; c.beginPath(); c.moveTo(-3, -14); c.lineTo(-6, -1); c.lineTo(-2, -1); c.moveTo(4, -14); c.lineTo(7, -1); c.lineTo(11, -1); c.stroke();
        c.lineWidth = 2.2; c.beginPath(); c.moveTo(7, -36); c.lineTo(15, -30); c.stroke();
        c.restore();
      }
    };
    for (const x of [58, 142, 220, 304]) strokeLine(c, x, 330, x, 94, th.trunk, 3);
    tower(34, 166); tower(196, 328);
    for (const x of [58, 142, 220, 304]) { strokeLine(c, x, 340, x, 126, th.trunk, 3); strokeLine(c, x - 3.5, 178, x + 3.5, 178, sh(0.5), 2.4); }
    c.fillStyle = S1; c.fillRect(155, 208, 52, 130);
    c.fillStyle = S0; c.beginPath(); c.moveTo(155, 208); c.quadraticCurveTo(155, 200, 149, 197); c.lineTo(213, 197); c.quadraticCurveTo(207, 200, 207, 208); c.closePath(); c.fill(); c.fillRect(148, 193, 66, 4.5);
    strokeLine(c, 155, 208.8, 207, 208.8, sh(0.3), 1.4);
    c.fillStyle = sh(0.5); c.fillRect(165, 232, 32, 106);
    /* the winged sun over the door */
    c.fillStyle = '#3f7f8c'; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(181 + d * 4, 217); c.quadraticCurveTo(181 + d * 14, 213, 181 + d * 23, 216); c.quadraticCurveTo(181 + d * 16, 224, 181 + d * 4, 223); c.closePath(); c.fill(); }
    c.fillStyle = '#d9ae3c'; c.beginPath(); c.arc(181, 220, 5, 0, TAU); c.fill(); c.strokeStyle = sh(0.45); c.lineWidth = 1; c.stroke();

    /* the obelisk, with a gilded tip */
    c.fillStyle = S1; poly([[641, 330], [649, 138], [667, 138], [675, 330]]); c.fill();
    c.fillStyle = sh(0.2); poly([[662, 330], [660, 138], [667, 138], [675, 330]]); c.fill();
    c.fillStyle = '#e6bf52'; poly([[649, 138], [658, 116], [667, 138]]); c.fill();
    c.fillStyle = sh(0.25); poly([[660, 138], [658, 116], [667, 138]]); c.fill();
    c.strokeStyle = sh(0.3); c.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const x = 654.5 - i * 0.2, y = 152 + i * 16;
      c.beginPath();
      if (i % 3 === 0) c.arc(x, y, 2.8, 0, TAU); else if (i % 3 === 1) { c.moveTo(x - 3.5, y); c.lineTo(x - 1, y - 3); c.lineTo(x + 1, y); c.lineTo(x + 3.5, y - 3); } else { c.ellipse(x, y - 1, 3.6, 2.1, 0, 0, TAU); c.moveTo(x, y + 1); c.lineTo(x - 1, y + 4); }
      c.stroke();
    }
    c.fillStyle = S0; c.fillRect(632, 306, 52, 26); c.fillStyle = sh(0.18); c.fillRect(664, 306, 20, 26); strokeLine(c, 632, 308, 684, 308, sh(0.25), 1.2);
    /* a temple cat sits at its foot */
    c.fillStyle = '#4a3a30'; c.beginPath(); c.moveTo(633, 306); c.quadraticCurveTo(632, 296, 638, 290); c.lineTo(644, 291); c.quadraticCurveTo(645, 299, 644.6, 306); c.closePath(); c.fill();
    c.beginPath(); c.arc(641.6, 287.4, 4, 0, TAU); c.fill(); poly([[638, 287], [638, 280], [641.4, 284]]); c.fill(); poly([[641.8, 284], [645.2, 280], [645.4, 287]]); c.fill();
    c.lineCap = 'round'; c.strokeStyle = '#4a3a30'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(634.4, 305); c.quadraticCurveTo(627, 306, 629, 314); c.stroke();
    strokeLine(c, 639.4, 291.6, 643.8, 291.6, '#d9ae3c', 1.5);

    /* palms: two leaves of each crown sway, and those are drawn in motion() */
    const leaf = new Path2D('M0 0 Q22 -16 48 12 L40 9 L41 18 L32 6 L32 17 L24 3 L22 14 L15 1 L12 9 L7 2 Z');
    for (const [xb, xt, yt, s] of [[744, 730, 177, 1], [858, 872, 159, 1.1], [900, 908, 209, 0.78]]) {
      c.lineCap = 'butt'; c.strokeStyle = th.trunk; c.lineWidth = 7.5; c.beginPath(); c.moveTo(xb, 336); c.quadraticCurveTo(xb, (336 + yt) / 2, xt, yt); c.stroke();
      c.strokeStyle = sh(0.3); c.lineWidth = 1.3; c.beginPath();
      for (let t = 0.06; t < 0.97; t += 0.07) { const x = xb + (xt - xb) * t * t, y = 336 + (yt - 336) * t; c.moveTo(x - 3.7, y - 1.5); c.lineTo(x, y + 1); c.lineTo(x + 3.7, y - 1.5); }
      c.stroke();
      for (let i = 0; i < 8; i++) {
        if (i >> 1 === 1) continue;
        c.save(); c.translate(xt, yt); c.scale(i % 2 ? s : -s, s); c.rotate(-1.15 + (i >> 1) * 0.6); c.fillStyle = th.palm[(i >> 1) % 2]; c.fill(leaf); c.restore();
      }
      c.fillStyle = '#a8582e'; c.beginPath(); c.arc(xt - 4, yt + 5, 3 * s, 0, TAU); c.arc(xt + 4, yt + 6, 3 * s, 0, TAU); c.arc(xt, yt + 8, 3 * s, 0, TAU); c.fill();
    }

    /* NEAR: the terrace with its audience */
    c.lineCap = 'butt'; c.fillStyle = S1; c.fillRect(x0, TERR, x1 - x0, WALL0 - TERR + 2);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x0, TERR, x1 - x0, 1.6);
    const TRADE = ['#f8f0dc', '#f3ead6', '#e8d9b6', '#2f7f86', '#3f5f8a', '#c79a3c', '#b4483c', '#7a5a44'];
    /* awnings on poles */
    const awn = [[700, 812, th.dye[0]], [820, 936, th.dye[1]]];
    c.fillStyle = sh(0.3); c.fillRect(706, 300, 226, 46);
    paintCrowd(c, th, rnd, 342, 936, TERR + 2, 3.6, 16, TRADE, 0.3);
    /* the garrison: helmets, red tunics and spears, in the shadow of the gate */
    c.fillStyle = sh(0.22); c.fillRect(34, TERR, 296, 26);
    for (let i = 0; i < 13; i++) {
      const x = 44 + i * 22.6 + rnd() * 5, y = TERR + 3 + (i % 2) * 2;
      strokeLine(c, x + 7, y + 14, x + 7, y - 27, th.trunk, 1.5);
      c.fillStyle = '#c9c6bd'; poly([[x + 5.2, y - 26], [x + 7, y - 33], [x + 8.8, y - 26]]); c.fill();
      paintFolk(c, x, y, 4.2, i % 3 ? '#a8322a' : '#8f3a32', 0.6);
      c.fillStyle = '#b9b4a8'; c.beginPath(); c.arc(x, y - 7.6, 4, Math.PI * 0.95, Math.PI * 2.05); c.closePath(); c.fill();
      if (i % 4 === 1) { c.strokeStyle = '#a8322a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y - 8, 5.2, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
    }
    paintCrowd(c, th, rnd, 16, 944, WALL0 - 7, 4.4, 21, TRADE, 0.28);
    for (const [xa, xb, dye] of awn) {
      for (const x of [xa + 4, xb - 4]) strokeLine(c, x, WALL0, x, 284, th.trunk, 3);
      const n = 8, w = (xb - xa) / n;
      for (let i = 0; i < n; i++) {
        c.fillStyle = i % 2 ? th.linen : dye;
        const a = xa + i * w, ta = xa + 10 + i * (xb - xa - 20) / n, tw = (xb - xa - 20) / n;
        c.beginPath(); c.moveTo(ta, 276); c.lineTo(ta + tw, 276); c.lineTo(a + w, 296); c.arc(a + w / 2, 296, w / 2, 0, Math.PI); c.closePath(); c.fill();
      }
      c.strokeStyle = sh(0.4); c.lineWidth = 1.2; c.beginPath(); c.moveTo(xa + 10, 276); c.lineTo(xb - 10, 276); c.lineTo(xb, 296);
      for (let i = n - 1; i >= 0; i--) c.arc(xa + (i + 0.5) * w, 296, w / 2, 0, Math.PI);
      c.closePath(); c.stroke();
      c.fillStyle = sh(0.14); c.fillRect(xa + 1, 291, xb - xa - 2, 5);
    }

    /* the court wall: calm pale sandstone behind the fighters */
    const wg = c.createLinearGradient(0, WALL0, 0, WALL1);
    wg.addColorStop(0, S0); wg.addColorStop(1, S1);
    c.lineCap = 'butt'; c.fillStyle = wg; c.fillRect(x0, WALL0, x1 - x0, WALL1 - WALL0);
    for (let r = 0; r < 3; r++) {
      const ya = WALL0 + 8 + r * 18;
      if (r) strokeLine(c, x0, ya, x1, ya, sh(0.13), 1);
      for (let x = Math.ceil(x0 / 72) * 72 + (r % 2 ? 36 : 0); x < x1; x += 72) strokeLine(c, x, ya, x, Math.min(WALL1, ya + 18), sh(0.13), 1);
    }
    strokeLine(c, x0, WALL0 + 2, x1, WALL0 + 2, S0, 6); strokeLine(c, x0, WALL0 + 6.5, x1, WALL0 + 6.5, sh(0.3), 1.6); strokeLine(c, x0, WALL0 - 1.5, x1, WALL0 - 1.5, 'rgba(255,255,255,0.35)', 1.2);
    for (const x of [172, 788]) {
      /* doorways that lean inwards, with a painted lintel */
      c.fillStyle = S2; poly([[x - 31, WALL1], [x - 26, WALL0 + 14], [x + 26, WALL0 + 14], [x + 31, WALL1]]); c.fill();
      c.fillStyle = S0; c.fillRect(x - 31, WALL0 + 11, 62, 5);
      for (let i = 0; i < 9; i++) { c.fillStyle = ['#b4483c', '#d9ae3c', '#3f7f8c'][i % 3]; c.fillRect(x - 22.5 + i * 5, WALL0 + 18, 4, 4); }
      c.fillStyle = 'rgba(52,32,26,0.88)'; poly([[x - 22, WALL1], [x - 19, WALL0 + 25], [x + 19, WALL0 + 25], [x + 22, WALL1]]); c.fill();
    }
    for (const x of [268, 692]) {
      /* legion red with a gold ankh */
      const y = WALL0 + 5;
      c.fillStyle = '#9c2420'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
      poly([[x - 12, y], [x + 12, y], [x + 12, y + 36], [x, y + 28], [x - 12, y + 36]]); c.fill(); c.stroke();
      c.lineWidth = 1.8; c.beginPath(); c.ellipse(x, y + 9, 2.8, 3.8, 0, 0, TAU); c.moveTo(x, y + 13); c.lineTo(x, y + 23); c.moveTo(x - 5, y + 15.5); c.lineTo(x + 5, y + 15.5); c.stroke();
    }
    c.strokeStyle = sh(0.2); c.lineWidth = 1.6;
    for (const x of [360, 480, 600]) {
      /* lotus flowers, worn almost smooth */
      c.beginPath(); c.moveTo(x, 396); c.lineTo(x, 384); c.quadraticCurveTo(x - 9, 382, x - 10, 371); c.quadraticCurveTo(x - 4, 374, x, 384); c.quadraticCurveTo(x - 5, 374, x, 367); c.quadraticCurveTo(x + 5, 374, x, 384); c.quadraticCurveTo(x + 4, 374, x + 10, 371); c.quadraticCurveTo(x + 9, 382, x, 384); c.stroke();
    }
    if (th.fire) for (const x of [108, 852]) {
      /* torches for the evening */
      const gl = c.createRadialGradient(x, 366, 2, x, 366, 52);
      gl.addColorStop(0, 'rgba(255,204,110,0.5)'); gl.addColorStop(1, 'rgba(255,170,70,0)');
      c.fillStyle = gl; c.fillRect(x - 54, 312, 108, 108);
      strokeLine(c, x, 388, x, 376, '#4a3a2c', 2.4);
      c.fillStyle = '#5a4630'; poly([[x - 5, 372], [x + 5, 372], [x + 2.5, 377], [x - 2.5, 377]]); c.fill();
    }

    /* the court: deep sand, combed by the wind */
    const gg = c.createLinearGradient(0, WALL1 - 10, 0, H);
    gg.addColorStop(0, th.sand[0]); gg.addColorStop(1, th.sand[1]);
    c.fillStyle = gg; c.fillRect(x0, WALL1, x1 - x0, y1 - WALL1);
    const ws = c.createLinearGradient(0, WALL1, 0, WALL1 + 30);
    ws.addColorStop(0, sh(0.32)); ws.addColorStop(1, sh(0));
    c.fillStyle = ws; c.fillRect(x0, WALL1, x1 - x0, 32);
    for (let i = 0; i < 46; i++) {
      /* ripples: a soft dark line with a light one under it, longer towards the front */
      const py = WALL1 + 14 + rnd() * (y1 - WALL1), k = (py - WALL1) / (H - WALL1), px = x0 + rnd() * (x1 - x0), len = (40 + rnd() * 70) * (0.5 + k), b = 2 + k * 3;
      for (const [dy, col] of [[0, sh(0.08)], [2, 'rgba(255,250,235,0.16)']]) {
        c.strokeStyle = col; c.lineWidth = 1.2 + k * 0.8; c.beginPath(); c.moveTo(px, py + dy); c.quadraticCurveTo(px + len * 0.25, py - b + dy, px + len * 0.5, py + dy); c.quadraticCurveTo(px + len * 0.75, py + b + dy, px + len, py + dy); c.stroke();
      }
    }
    for (let i = 0; i < 260; i++) {
      const py = WALL1 + 4 + rnd() * (y1 - WALL1), k = (py - WALL1) / (H - WALL1), px = x0 + rnd() * (x1 - x0);
      c.fillStyle = rnd() < 0.55 ? sh((0.04 + rnd() * 0.08).toFixed(3)) : `rgba(255,250,235,${(0.1 + rnd() * 0.13).toFixed(3)})`;
      c.beginPath(); c.ellipse(px, py, (1 + rnd() * 4) * (0.5 + k), (0.6 + rnd() * 1.1) * (0.5 + k), 0, 0, TAU); c.fill();
    }
    paintLane(c, v);

    /* sand blown up against the wall at both ends, with a half-buried jar and a basket of dates */
    c.fillStyle = '#b8683e'; c.strokeStyle = sh(0.5); c.lineWidth = 1.2;
    c.save(); c.translate(66, 404); c.rotate(-0.42); c.beginPath(); c.moveTo(-4, -32); c.lineTo(4, -32); c.lineTo(3.4, -26); c.quadraticCurveTo(14, -20, 11, -4); c.lineTo(-11, -4); c.quadraticCurveTo(-14, -20, -3.4, -26); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#f0d9a8'; c.lineWidth = 2; c.beginPath(); c.moveTo(-11, -14); c.lineTo(11, -14); c.stroke(); c.restore();
    for (const d of [1, -1]) {
      const x = d > 0 ? 13 : 947, dg = c.createLinearGradient(x + d * 50, 0, x + d * 150, 0);
      dg.addColorStop(0, th.sand[0]); dg.addColorStop(1, th.sand[0] + '00');
      c.fillStyle = dg; c.beginPath(); c.moveTo(x, 384); c.quadraticCurveTo(x + d * 22, 388, x + d * 44, 397); c.quadraticCurveTo(x + d * 80, 404, x + d * 150, 406); c.quadraticCurveTo(x + d * 70, 418, x, 420); c.closePath(); c.fill();
    }
    c.fillStyle = '#6e3a26'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(885 + (i % 5) * 5 + (i > 4 ? 2.5 : 0), 393 - (i > 4 ? 4 : 0), 3.4, 2.6, 0.4, 0, TAU); c.fill(); }
    c.fillStyle = '#c99a58'; c.strokeStyle = sh(0.5); c.lineWidth = 1.2; poly([[879, 394], [911, 394], [907, 412], [883, 412]]); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(880, 400); c.lineTo(910, 400); c.moveTo(882, 406); c.lineTo(908, 406); c.stroke();

    paintSideWalls(c, v, S2, S1, WALL1, 46);
    /* columns of carved signs on the end walls: only wide phones see them */
    c.strokeStyle = sh(0.16); c.lineWidth = 2.6; c.lineCap = 'round';
    for (const d of [-1, 1]) for (let k = 0; k < 4; k++) {
      const x = (d < 0 ? 13 : 947) + d * (44 + k * 62);
      for (let i = 0; i < 8; i++) {
        const y = 115 + i * 46, s = (i * 3 + k * 2) % 5;
        c.beginPath();
        if (s === 0) c.arc(x, y, 10, 0, TAU);
        else if (s === 1) { c.moveTo(x - 15, y + 4); for (let j = 1; j < 7; j++) c.lineTo(x - 15 + j * 5, y + (j % 2 ? -4 : 4)); }
        else if (s === 2) { c.ellipse(x, y - 8, 5, 6, 0, 0, TAU); c.moveTo(x, y - 2); c.lineTo(x, y + 14); c.moveTo(x - 8, y + 2); c.lineTo(x + 8, y + 2); }
        else if (s === 3) { c.ellipse(x, y - 2, 13, 7, 0, 0, TAU); c.moveTo(x + 3, y - 2); c.arc(x, y - 2, 3, 0, TAU); c.moveTo(x - 2, y + 5); c.lineTo(x - 4, y + 14); }
        else { c.moveTo(x - 10, y + 12); c.lineTo(x - 10, y - 10); c.lineTo(x + 10, y - 10); c.lineTo(x + 10, y + 12); }
        c.stroke();
      }
    }
  },
  motion(c, th, now) {
    const t = now / 1000;
    /* streamers on the gate */
    for (let i = 0; i < 4; i++) {
      const x = [58, 142, 220, 304][i], a = Math.sin(t * 2.6 + i * 1.7) * 2.5, b = Math.sin(t * 2.6 + i * 1.7 - 1.2) * 4.5;
      c.fillStyle = th.dye[i % 2]; c.beginPath(); c.moveTo(x, 95); c.quadraticCurveTo(x + 13, 96 + a, x + 27, 102 + b); c.lineTo(x + 24, 109 + b); c.quadraticCurveTo(x + 12, 105 + a, x, 106); c.closePath(); c.fill();
    }
    /* the two loose leaves of each palm */
    const leaf = new Path2D('M0 0 Q22 -16 48 12 L40 9 L41 18 L32 6 L32 17 L24 3 L22 14 L15 1 L12 9 L7 2 Z');
    c.fillStyle = th.palm[1];
    for (let i = 0; i < 6; i++) {
      const p = i >> 1, s = [1, 1.1, 0.78][p];
      c.save(); c.translate([730, 872, 908][p], [177, 159, 209][p]); c.scale(i % 2 ? s : -s, s); c.rotate(-0.55 + Math.sin(t * 1.2 + p * 2 + i * 0.6) * 0.06); c.fill(leaf); c.restore();
    }
    if (th.fire) for (const x of [108, 852]) {
      const f = Math.sin(t * 9 + x) * 1.2 + Math.sin(t * 14.3 + x) * 0.8;
      c.fillStyle = '#e8792a'; c.beginPath(); c.moveTo(x - 4.5, 372); c.quadraticCurveTo(x - 6, 364, x + f * 0.4, 357 + f); c.quadraticCurveTo(x + 6, 364, x + 4.5, 372); c.closePath(); c.fill();
      c.fillStyle = '#ffd76a'; c.beginPath(); c.moveTo(x - 2.2, 372); c.quadraticCurveTo(x - 3, 367, x, 363 + f); c.quadraticCurveTo(x + 3, 367, x + 2.2, 372); c.closePath(); c.fill();
    }
    /* a hawk circling between the gate and the obelisk */
    const hx = 470 + Math.cos(t * 0.32 + 2.4) * 110, hy = 150 + Math.sin(t * 0.32 + 2.4) * 22, w = Math.sin(t * 1.9) * 1.5;
    c.strokeStyle = '#6b4a36'; c.globalAlpha = 0.75; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(hx - 11, hy - 3 - w); c.quadraticCurveTo(hx - 5, hy - 4, hx, hy); c.quadraticCurveTo(hx + 5, hy - 4, hx + 11, hy - 3 - w); c.moveTo(hx, hy - 1); c.lineTo(hx, hy + 4); c.stroke();
    c.globalAlpha = 1;
  },
});
/* PLACE desert: end */

/* PLACE north: begin */
/* PLACE: a frontier fort in the snow. The fight is in the yard; the garrison leans over a log wall, with the palisade and the wild country behind */
addPlace({
  id: 'north', name: 'Northern Fort',
  arenas: [
    { id: 'frost', title: 'Frozen Fort', sky: ['#8198ad', '#e2e9ec'], sun: [0.62, 138, 19, '#f3f3ea', 'rgba(250,248,236,0.42)'],
      stone: ['#e8d8bf', '#d2bd9d', '#94836f'], shade: 'rgba(54,58,76,', sand: ['#e3e5e3', '#c6cfd6'], haze: 'rgba(225,235,245,0.06)',
      snow: ['#f3f6f6', '#cdd8e0'], wood: ['#b3967a', '#8d7159'], roof: '#7c6a5c', peak: ['#b6c5d1', '#9db0bf'], pine: ['#a3b7bd', '#7f999b', '#5d7a78'], dirt: 'rgba(196,168,124,' },
    { id: 'watch', title: 'Night Watch', sky: ['#111a3a', '#46557f'], sun: [0.625, 124, 17, '#eef2ff', 'rgba(210,220,255,0.28)'],
      stone: ['#d6c4ae', '#b5a08f', '#5f5a6c'], shade: 'rgba(20,24,50,', sand: ['#d3cdc4', '#a9a9b2'], haze: 'rgba(40,50,110,0.07)', crowd: 0.9, night: true,
      snow: ['#ccd3e2', '#98a3bf'], wood: ['#93796c', '#6c5859'], roof: '#51485a', peak: ['#57688f', '#43527a'], pine: ['#465a7c', '#384b69', '#2d3e58'], dirt: 'rgba(206,166,112,' },
  ],
  paint(c, th, v) {
    const { x0, x1, y1, rnd, sh } = v, [S0, S1, S2] = th.stone, [WD0, WD1] = th.wood, [SN0, SN1] = th.snow;
    const YARD = 326, WALL0 = 345, WALL1 = 406;
    const poly = (pts, col) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); if (col) { c.fillStyle = col; c.fill(); } };
    const glow = (x, y, r, a) => {
      if (!th.night) return;
      const gl = c.createRadialGradient(x, y, 2, x, y, r);
      gl.addColorStop(0, `rgba(255,196,96,${a})`); gl.addColorStop(1, 'rgba(255,170,60,0)');
      c.fillStyle = gl; c.fillRect(x - r, y - r, r * 2, r * 2);
    };

    if (th.night) {
      /* northern lights: flat ribbons laid over each other, so they thin out upwards */
      c.fillStyle = 'rgba(112,224,186,0.075)';
      for (const [x, y, w, h] of [[306, 190, 150, 84], [452, 150, 92, 52], [752, 178, 140, 72]]) {
        for (let l = 1; l <= 5; l++) {
          const hem = k => y + Math.sin(k * 5.5 + x) * 11 - k * 10;
          c.beginPath(); c.moveTo(x - w, hem(-1));
          for (let k = -1; k <= 1.001; k += 0.05) c.lineTo(x + k * w, hem(k));
          for (let k = 1; k >= -1.001; k -= 0.05) c.lineTo(x + k * w, hem(k) - h * l / 5 * (1 - k * k) * (0.86 + 0.14 * Math.sin(k * 17 + l)));
          c.closePath(); c.fill();
        }
      }
    } else {
      c.fillStyle = 'rgba(255,255,255,0.26)';
      for (const [x, y, w] of [[80, 128, 92], [352, 116, 84], [700, 112, 96], [900, 146, 80]]) {
        c.beginPath(); c.ellipse(x, y, w, 6, 0, 0, TAU); c.ellipse(x + w * 0.25, y - 6, w * 0.55, 7, 0, 0, TAU); c.fill();
      }
    }

    /* mountains: a lit side, a shaded side and a ragged cap of snow */
    for (const [x, y, w] of [[60, 168, 150], [330, 152, 170], [890, 160, 170], [690, 172, 130], [520, 190, 110]]) {
      poly([[x - w, 270], [x - w * 0.42, y + 50], [x, y], [x + w * 0.36, y + 42], [x + w, 270]], th.peak[0]);
      poly([[x, y], [x + w * 0.36, y + 42], [x + w, 270], [x + w * 0.2, 270], [x + w * 0.1, y + 46]], th.peak[1]);
      c.globalAlpha = th.night ? 0.5 : 0.85;
      poly([[x, y], [x - w * 0.25, y + 30], [x - w * 0.15, y + 27], [x - w * 0.1, y + 38], [x - w * 0.02, y + 28], [x + w * 0.05, y + 36], [x + w * 0.12, y + 24], [x + w * 0.24, y + 28]], SN0);
      c.globalAlpha = 1;
    }

    /* the forest: three ranks of pines, darker as they come closer */
    const pine = (x, y, h, col, snowy) => {
      const w = h * 0.27;
      for (let i = 0; i < 3; i++) {
        const b = y - h * (0.06 + i * 0.25), ww = w * (1 - i * 0.24), t = b - h * 0.42;
        poly([[x, t], [x + ww, b], [x, b - 2], [x - ww, b]], col);
        if (snowy) poly([[x, t], [x - ww * 0.82, b - h * 0.07], [x - ww * 0.4, b - h * 0.1], [x - ww * 0.18, b - h * 0.06], [x, b - h * 0.22]], SN1);
      }
    };
    for (let x = -6; x < 970; x += 9 + rnd() * 7) pine(x, 262, 26 + rnd() * 16, th.pine[0]);
    c.fillStyle = th.pine[0]; c.fillRect(0, 256, W, 30); c.fillRect(440, 236, 80, 50);
    for (const [x, h] of [[452, 40], [464, 30], [497, 28], [508, 38], [519, 46]]) pine(x, 287, h, th.pine[1]);
    for (let x = 0; x < 970; x += 17 + rnd() * 14) if (Math.abs(x - 480) > 34) pine(x, 282, 44 + rnd() * 24, th.pine[1]);
    for (const [x, h] of [[26, 118], [58, 92], [98, 104], [292, 86], [322, 70], [628, 74], [664, 92], [876, 108], [912, 88], [944, 120]]) pine(x, 290, h, th.pine[2], true);

    /* snow outside, and the road that runs off to the north through the open gate */
    c.fillStyle = SN1; c.fillRect(0, 280, W, 50);
    c.fillStyle = SN0; c.beginPath(); c.moveTo(440, 284); c.quadraticCurveTo(480, 276, 520, 284); c.lineTo(520, 330); c.lineTo(440, 330); c.closePath(); c.fill();
    poly([[458, 330], [474, 300], [484, 286], [480, 279], [487, 279], [494, 287], [490, 302], [504, 330]], sh(0.16));

    /* the palisade: sharpened logs, higher towards the sides where the fort comes nearer */
    const top = x => 251 - 25 * ((x - 480) / 480) ** 2;
    for (let x = 2; x < W; x += 11) {
      if (x > 436 && x < 516) continue;
      const t = top(x) + (rnd() - 0.5) * 4, tone = rnd();
      poly([[x, YARD], [x, t + 9], [x + 5.5, t], [x + 11, t + 9], [x + 11, YARD]], WD0);
      if (tone < 0.35) { c.fillStyle = sh(0.07); c.fill(); }
      c.fillStyle = sh(0.17); c.fillRect(x + 7.2, t + 7, 3.8, YARD - t - 7);
      poly([[x + 0.6, t + 8.4], [x + 5.5, t - 1.4], [x + 10.4, t + 8.4], [x + 7.4, t + 6.6], [x + 5, t + 9], [x + 3, t + 7]], SN0);
      strokeLine(c, x, t + 10, x, YARD, sh(0.26), 1);
    }
    /* the wall walk, its shadow, and sentries with spear and shield */
    for (const [xa, xb] of [[0, 438], [522, W]]) {
      for (let x = xa; x < xb; x += 10) {
        const e = Math.min(xb, x + 10.5), a = top(x) + 37, b = top(e) + 37;
        poly([[x, a + 5], [e, b + 5], [e, b + 15], [x, a + 15]], sh(0.2));
        poly([[x, a], [e, b], [e, b + 5], [x, a + 5]], WD1);
        poly([[x, a - 2], [e, b - 2], [e, b + 1.4], [x, a + 1.4]], SN0);
      }
      for (let x = xa + 24; x < xb; x += 62) strokeLine(c, x, top(x) + 42, x, YARD, WD1, 5);
    }
    const soldier = (x, y, r, cloth, helm) => {
      /* a cloak that widens to the hem, then a helmet with a crest, a hood, or a bare head */
      const tone = rnd();
      paintFolk(c, x, y, r, cloth, tone);
      poly([[x - r * 0.7, y - r * 1.1], [x + r * 0.7, y - r * 1.1], [x + r * 1.45, y + r * 1.6], [x - r * 1.45, y + r * 1.6]], cloth);
      if (helm === 1) {
        c.fillStyle = th.night ? '#a3a6b4' : '#aeb4ba'; c.beginPath(); c.arc(x, y - r * 1.8, r * 0.95, Math.PI, 0); c.closePath(); c.fill();
        c.strokeStyle = RED; c.lineWidth = r * 0.5; c.beginPath(); c.arc(x, y - r * 1.9, r * 1.1, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      } else if (helm === 2) {
        c.fillStyle = cloth; c.beginPath(); c.arc(x, y - r * 1.7, r * 0.98, 0, TAU); c.fill();
        c.fillStyle = sh(0.4); c.beginPath(); c.ellipse(x, y - r * 1.5, r * 0.5, r * 0.6, 0, 0, TAU); c.fill();
      }
    };
    const CLOAKS = ['#a5413a', '#8f3a32', '#b4483c', '#7a5a44', '#8d7157', '#c9b794', '#e2d3b4', '#5b6f86', '#66745a', '#f0e8d8'];
    for (const x of [106, 272, 376, 586, 724, 884]) {
      const y = top(x) + 29;
      strokeLine(c, x + 7, y + 7, x + 7, y - 22, '#4a3a2c', 1.5); poly([[x + 7, y - 28], [x + 8.6, y - 22], [x + 5.4, y - 22]], '#c8ced2');
      soldier(x, y, 4, CLOAKS[(rnd() * 5) | 0], 1);
      c.fillStyle = '#a8322a'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1; c.beginPath(); c.ellipse(x - 5, y + 1, 3, 5, 0, 0, TAU); c.fill(); c.stroke();
    }

    /* the gate: two heavy posts, a snowy beam and a gilded eagle */
    for (const x of [436, 516]) {
      c.fillStyle = WD0; c.fillRect(x - 1, 214, 10, YARD - 214); c.fillStyle = sh(0.2); c.fillRect(x + 5, 214, 4, YARD - 214);
      c.strokeStyle = sh(0.42); c.lineWidth = 1.2; c.strokeRect(x - 1, 214, 10, YARD - 214);
      poly([[x - 2, 215], [x + 4, 209], [x + 10, 215]], SN0);
    }
    c.fillStyle = WD1; c.fillRect(428, 226, 105, 10); c.strokeStyle = sh(0.42); c.strokeRect(428, 226, 105, 10);
    c.fillStyle = SN0; c.beginPath(); c.roundRect(427, 222.5, 107, 5, 2.5); c.fill();
    for (const [x, s] of [[445, 1], [515, -1]]) {
      /* the open leaves of the gate, seen almost edge on */
      poly([[x, 246], [x + s * 11, 253], [x + s * 11, YARD + 2], [x, YARD]], WD1); c.strokeStyle = sh(0.42); c.lineWidth = 1.2; c.stroke();
      strokeLine(c, x, 264, x + s * 11, 270, sh(0.4), 2); strokeLine(c, x, 304, x + s * 11, 307, sh(0.4), 2);
    }
    const eagle = (x, y, s) => {
      c.fillStyle = '#d9ae3c'; c.strokeStyle = sh(0.5); c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3 * s, y - 4 * s);
      c.quadraticCurveTo(x - 11 * s, y - 6 * s, x - 14 * s, y - 17 * s); c.quadraticCurveTo(x - 6 * s, y - 15 * s, x - 2 * s, y - 10 * s);
      c.lineTo(x - 1.6 * s, y - 16 * s); c.quadraticCurveTo(x, y - 20 * s, x + 2 * s, y - 17.5 * s); c.lineTo(x + 5 * s, y - 15.5 * s); c.lineTo(x + 1.8 * s, y - 15 * s); c.lineTo(x + 2 * s, y - 10 * s);
      c.quadraticCurveTo(x + 6 * s, y - 15 * s, x + 14 * s, y - 17 * s); c.quadraticCurveTo(x + 11 * s, y - 6 * s, x + 3 * s, y - 4 * s); c.closePath(); c.fill(); c.stroke();
    };
    eagle(480.5, 223, 1.15);

    /* a watchtower on four legs, with a snowy roof and a man on lookout */
    const tower = (x, y, s) => {
      c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'butt';
      const ink = sh(0.45);
      strokeLine(c, -27, 0, -23, -118, WD1, 6); strokeLine(c, 27, 0, 23, -118, WD1, 6);
      strokeLine(c, -27, -8, 25, -58, WD1, 4); strokeLine(c, 27, -8, -25, -58, WD1, 4);
      strokeLine(c, -25, -62, 23, -112, WD1, 4); strokeLine(c, 25, -62, -23, -112, WD1, 4);
      strokeLine(c, -29, -60, 29, -60, WD0, 6); strokeLine(c, -27, -64, 27, -64, SN0, 2.6);
      strokeLine(c, -41, 0, -37, -118, WD0, 8); strokeLine(c, 41, 0, 37, -118, WD0, 8);
      strokeLine(c, -38.5, 0, -34.5, -118, sh(0.2), 3); strokeLine(c, 43.5, 0, 39.5, -118, sh(0.2), 3);
      /* the cabin: dark inside, or lit by a lamp at night */
      c.fillStyle = th.night ? '#c98a4a' : sh(0.42); c.fillRect(-36, -170, 72, 34);
      soldier(-9, -140, 6.4, '#a5413a', 1);
      strokeLine(c, 10, -128, 10, -172, sh(0.6), 1.8);
      for (const px of [-36, 32]) { c.fillStyle = WD0; c.fillRect(px, -172, 6, 40); c.strokeStyle = ink; c.lineWidth = 1; c.strokeRect(px, -172, 6, 40); }
      c.fillStyle = WD0; c.fillRect(-44, -140, 88, 24); c.fillStyle = sh(0.16); c.fillRect(14, -140, 30, 24);
      c.strokeStyle = sh(0.26); c.lineWidth = 1.1; c.beginPath(); for (let i = -33; i < 44; i += 11) { c.moveTo(i, -140); c.lineTo(i, -116); } c.stroke();
      c.strokeStyle = ink; c.lineWidth = 1.3; c.strokeRect(-44, -140, 88, 24);
      c.fillStyle = WD1; c.fillRect(-48, -118, 96, 6); c.strokeRect(-48, -118, 96, 6);
      c.fillStyle = SN0; c.beginPath(); c.roundRect(-46, -143.5, 92, 5, 2.5); c.fill();
      /* two shields hung on the rail */
      for (const px of [-24, 24]) { c.fillStyle = '#a8322a'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4; c.beginPath(); c.roundRect(px - 7, -137, 14, 18, 3); c.fill(); c.stroke(); c.fillStyle = '#d9ae3c'; c.beginPath(); c.arc(px, -128, 2.4, 0, TAU); c.fill(); }
      poly([[-52, -168], [-14, -198], [14, -198], [52, -168]], th.roof); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke();
      c.fillStyle = SN0; c.beginPath(); c.moveTo(-50, -171); c.lineTo(-14, -201); c.quadraticCurveTo(0, -205, 14, -201); c.lineTo(50, -171);
      c.quadraticCurveTo(42, -169, 36, -176); c.quadraticCurveTo(28, -170, 20, -178); c.quadraticCurveTo(8, -171, -4, -178); c.quadraticCurveTo(-16, -169, -26, -176); c.quadraticCurveTo(-36, -168, -50, -171); c.closePath(); c.fill();
      c.fillStyle = sh(0.12); c.beginPath(); c.moveTo(14, -201); c.lineTo(50, -171); c.quadraticCurveTo(42, -169, 36, -176); c.quadraticCurveTo(28, -170, 20, -178); c.closePath(); c.fill();
      strokeLine(c, 0, -202, 0, -226, WD1, 2.4);
      c.restore();
    };
    tower(188, YARD + 4, 1);
    tower(792, YARD, 0.8);
    glow(188, 176, 70, 0.4); glow(792, 204, 56, 0.4);

    /* log barracks on the right, hide tents on the left */
    poly([[590, 332], [590, 300], [704, 300], [704, 332]], WD0);
    for (let y = 306; y < 332; y += 7) strokeLine(c, 590, y, 704, y, sh(0.22), 1);
    c.fillStyle = th.night ? '#e0a050' : sh(0.45); c.fillRect(610, 308, 12, 11); c.fillRect(672, 308, 12, 11);
    c.fillStyle = S1; c.fillRect(664, 262, 11, 18); c.strokeStyle = sh(0.4); c.lineWidth = 1.2; c.strokeRect(664, 262, 11, 18);
    c.fillStyle = SN0; c.beginPath(); c.roundRect(662, 259, 15, 4.5, 2); c.fill();
    c.fillStyle = SN0; c.beginPath(); c.moveTo(582, 303); c.lineTo(600, 275); c.quadraticCurveTo(647, 270, 694, 275); c.lineTo(712, 303);
    for (let x = 712; x > 582; x -= 13) c.quadraticCurveTo(x - 6.5, 308, x - 13, 303);
    c.closePath(); c.fill(); c.strokeStyle = sh(0.3); c.lineWidth = 1.2; c.stroke();
    poly([[582, 303], [594, 285], [700, 285], [712, 303]], sh(0.07));
    for (const x of [286, 330, 374]) {
      poly([[x - 23, 334], [x, 290], [x + 2, 290], [x + 25, 334]], S1); c.strokeStyle = sh(0.4); c.lineWidth = 1.2; c.stroke();
      poly([[x + 2, 290], [x + 25, 334], [x + 8, 334]], sh(0.16));
      poly([[x - 7, 334], [x + 1, 306], [x + 8, 334]], sh(th.night ? 0.62 : 0.45));
      poly([[x - 13, 317], [x - 1, 288], [x + 3, 288], [x + 12, 309], [x + 5, 304], [x, 308], [x - 6, 306]], SN0);
    }

    /* the terrace: snow, then the garrison in two loose rows */
    c.fillStyle = SN1; c.fillRect(x0, YARD, x1 - x0, WALL0 - YARD + 4);
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x0, YARD, x1 - x0, 1.6);
    const row = (y, r, gap, gone) => {
      for (let x = 20 + rnd() * gap; x < 942; x += gap * (0.8 + rnd() * 0.5)) {
        const pick = rnd(), cl = rnd(), hat = rnd(), wob = rnd();
        if (pick < gone) continue;
        c.globalAlpha = th.crowd || 1;
        soldier(x, y + (wob - 0.5) * 2, r, CLOAKS[(cl * CLOAKS.length) | 0], hat < 0.42 ? 1 : hat < 0.72 ? 2 : 0);
      }
      c.globalAlpha = 1;
    };
    row(YARD - 1, 3.5, 18, 0.45);
    /* the standards of the legion: an eagle, and a pole of gilded discs (the red cloth between them moves) */
    c.lineCap = 'round';
    for (const x of [404, 432, 556]) strokeLine(c, x, WALL0, x, x === 432 ? 262 : 270, '#5a4630', 2.8);
    eagle(404, 271, 0.95);
    strokeLine(c, 418, 270, 446, 270, '#5a4630', 2.4); poly([[432, 253], [435, 262], [429, 262]], '#d9ae3c');
    c.strokeStyle = sh(0.45); c.lineWidth = 1;
    for (const y of [282, 293, 304, 315]) { c.fillStyle = '#d9ae3c'; c.beginPath(); c.arc(556, y, 4.6, 0, TAU); c.fill(); c.stroke(); c.fillStyle = sh(0.3); c.beginPath(); c.arc(556, y, 1.6, 0, TAU); c.fill(); }
    c.strokeStyle = '#6d7f52'; c.lineWidth = 2.6; c.beginPath(); c.arc(556, 270, 5.5, 0, TAU); c.stroke();
    row(WALL0 - 8, 4.4, 21, 0.28);

    /* the yard wall: squared logs, calm and pale behind the fighters, under a rounded cap of snow */
    const wg = c.createLinearGradient(0, WALL0, 0, WALL1);
    wg.addColorStop(0, S0); wg.addColorStop(1, S1);
    c.lineCap = 'butt'; c.fillStyle = wg; c.fillRect(x0, WALL0, x1 - x0, WALL1 - WALL0);
    for (let r = 1; r < 5; r++) {
      const ya = WALL0 + 2 + r * 12;
      strokeLine(c, x0, ya, x1, ya, sh(0.15), 1.1); strokeLine(c, x0, ya + 1.3, x1, ya + 1.3, 'rgba(255,255,255,0.14)', 1.1);
      for (let x = 70 + (r * 137) % 190; x < W; x += 190) strokeLine(c, x, ya, x, Math.min(WALL1, ya + 12), sh(0.14), 1);
    }
    c.strokeStyle = sh(0.12); c.lineWidth = 1;
    for (let i = 0; i < 46; i++) {
      /* grain and a few knots, so it reads as timber */
      const x = 20 + rnd() * 920, y = WALL0 + 20 + ((rnd() * 4) | 0) * 12, len = 10 + rnd() * 26;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y - 1.6, x + len, y + 0.6); c.stroke();
      if (i % 4 === 0) { c.beginPath(); c.ellipse(x - 6, y, 3, 1.9, 0, 0, TAU); c.stroke(); }
    }
    for (const x of [120, 224, 360, 600, 736, 840]) {
      /* upright posts */
      c.fillStyle = S1; c.fillRect(x - 5, WALL0, 10, WALL1 - WALL0); c.fillStyle = sh(0.1); c.fillRect(x + 1, WALL0, 4, WALL1 - WALL0);
      strokeLine(c, x - 5, WALL0, x - 5, WALL1, sh(0.12), 1); strokeLine(c, x + 5, WALL0, x + 5, WALL1, sh(0.16), 1);
    }
    c.fillStyle = sh(0.16); c.fillRect(x0, WALL0 + 4, x1 - x0, 5);
    c.fillStyle = SN0; c.beginPath(); c.moveTo(0, WALL0 - 2);
    for (let x = 0; x < W; x += 48) c.quadraticCurveTo(x + 24, WALL0 - 5.5, x + 48, WALL0 - 2);
    for (let x = W; x > 0; x -= 24) c.quadraticCurveTo(x - 12, WALL0 + 7 + rnd() * 6, x - 24, WALL0 + 5);
    c.closePath(); c.fill();
    c.fillStyle = th.night ? 'rgba(214,226,246,0.6)' : 'rgba(236,246,250,0.85)';
    for (let x = 22; x < 940; x += 9 + rnd() * 34) { const l = 4 + rnd() * 7; c.beginPath(); c.moveTo(x - 1.6, WALL0 + 6); c.lineTo(x + 1.6, WALL0 + 6); c.lineTo(x, WALL0 + 7 + l); c.fill(); }
    for (const x of [172, 788]) {
      /* shields hung in a row */
      c.globalAlpha = 0.74;
      for (const dx of [-25, 0, 25]) {
        c.fillStyle = dx ? '#9c2420' : '#b4483c'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
        c.beginPath(); c.roundRect(x + dx - 9.5, WALL0 + 17, 19, 30, 4); c.fill(); c.stroke();
        c.fillStyle = sh(0.18); c.fillRect(x + dx + 3, WALL0 + 18, 5.5, 28);
        c.beginPath(); c.moveTo(x + dx, WALL0 + 21); c.lineTo(x + dx, WALL0 + 43); c.stroke();
        c.fillStyle = '#d9ae3c'; c.beginPath(); c.arc(x + dx, WALL0 + 32, 3.6, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    }
    for (const [x, d] of [[292, 1], [668, -1]]) {
      /* banners with the boar of the legion */
      const y = WALL0 + 6;
      poly([[x - 14, y], [x + 14, y], [x + 14, y + 38], [x, y + 30], [x - 14, y + 38]], '#9c2420'); c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4; c.stroke();
      c.save(); c.translate(x, y + 15); c.scale(d, 1);
      c.fillStyle = '#d9ae3c'; c.beginPath(); c.moveTo(-9, 0); c.quadraticCurveTo(-8, -6, 0, -6.5); c.quadraticCurveTo(5, -6, 6, -3); c.lineTo(10.5, 1); c.lineTo(9, 2.6); c.lineTo(5, 3); c.lineTo(4, 7.5); c.lineTo(2, 7.5); c.lineTo(1.6, 3.6); c.lineTo(-4, 3.4); c.lineTo(-5, 7.5); c.lineTo(-7, 7.5); c.lineTo(-7.4, 3); c.closePath(); c.fill();
      c.restore();
    }

    /* the yard: trodden snow, with sand strewn where the fight is */
    const gg = c.createLinearGradient(0, WALL1 - 10, 0, H);
    gg.addColorStop(0, th.sand[0]); gg.addColorStop(1, th.sand[1]);
    c.fillStyle = gg; c.fillRect(x0, WALL1, x1 - x0, y1 - WALL1);
    const dg = c.createLinearGradient(0, WALL1 + 12, 0, 528);
    dg.addColorStop(0, th.dirt + '0)'); dg.addColorStop(0.45, th.dirt + '0.42)'); dg.addColorStop(0.65, th.dirt + '0.36)'); dg.addColorStop(1, th.dirt + '0)');
    c.fillStyle = dg; c.fillRect(x0, WALL1 + 12, x1 - x0, 528 - WALL1 - 12);
    const ws = c.createLinearGradient(0, WALL1, 0, WALL1 + 30);
    ws.addColorStop(0, sh(0.3)); ws.addColorStop(1, sh(0));
    c.fillStyle = ws; c.fillRect(x0, WALL1, x1 - x0, 32);
    for (let i = 0; i < 420; i++) {
      /* scuffs, lumps of snow and grains of sand: bigger towards the front */
      const py = WALL1 + 6 + rnd() * (y1 - WALL1), k = (py - WALL1) / (H - WALL1), px = x0 + rnd() * (x1 - x0), kind = rnd();
      c.fillStyle = kind < 0.4 ? sh((0.04 + rnd() * 0.07).toFixed(3)) : kind < 0.6 ? th.dirt + '0.3)' : `rgba(250,252,255,${(0.16 + rnd() * 0.2).toFixed(3)})`;
      c.beginPath(); c.ellipse(px, py, (1.4 + rnd() * 6) * (0.5 + k), (0.7 + rnd() * 1.3) * (0.5 + k), 0, 0, TAU); c.fill();
    }
    c.fillStyle = sh(0.1);
    for (const [xa, ya, dx, dy] of [[150, 426, 25, 1.2], [560, 500, 33, -1.6], [60, 520, 36, 0.6]]) {
      /* trails of footprints */
      for (let i = 0; i < 10; i++) { c.beginPath(); c.ellipse(xa + i * dx, ya + i * dy + (i % 2) * (ya - 396) * 0.07, 5 * (ya - 340) / 120, 1.7 * (ya - 340) / 120, 0, 0, TAU); c.fill(); }
    }
    paintLane(c, v);

    /* drifts against the wall, deeper in the corners */
    c.fillStyle = SN0; c.beginPath(); c.moveTo(0, WALL1 + 8); c.lineTo(0, WALL1 - 16); c.quadraticCurveTo(50, WALL1 - 12, 118, WALL1 - 1);
    for (let x = 118; x < 842; x += 60.333) c.quadraticCurveTo(x + 30, WALL1 - 3 - rnd() * 3, x + 60.333, WALL1 - 1);
    c.quadraticCurveTo(910, WALL1 - 12, W, WALL1 - 16); c.lineTo(W, WALL1 + 8); c.quadraticCurveTo(880, WALL1 + 6, 820, WALL1 + 3); c.lineTo(140, WALL1 + 3); c.quadraticCurveTo(80, WALL1 + 6, 0, WALL1 + 8); c.closePath(); c.fill();

    /* a snowman in a centurion's helmet, with a javelin */
    {
      const x = 66, y = WALL1 + 7;
      c.fillStyle = sh(0.14); c.beginPath(); c.ellipse(x + 3, y, 20, 3.4, 0, 0, TAU); c.fill();
      strokeLine(c, x + 19, y, x + 17, y - 62, '#5a4630', 2); poly([[x + 17, y - 72], [x + 19, y - 61], [x + 15, y - 61]], '#aeb4ba');
      for (const [dy, r] of [[-12, 13.5], [-31, 9.5], [-45, 7]]) {
        c.fillStyle = SN0; c.strokeStyle = sh(0.36); c.lineWidth = 1.2; c.beginPath(); c.arc(x, y + dy, r, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = sh(0.1); c.beginPath(); c.arc(x, y + dy, r - 0.6, -0.9, 1.9); c.fill();
      }
      strokeLine(c, x + 8, y - 33, x + 19, y - 38, '#5a4630', 1.8);
      strokeLine(c, x - 8, y - 38, x + 7, y - 37, '#9c2420', 4); strokeLine(c, x - 5, y - 37, x - 8, y - 26, '#9c2420', 3.6);
      c.fillStyle = INK; c.beginPath(); c.arc(x + 0.5, y - 46, 1, 0, TAU); c.arc(x + 4.5, y - 46, 1, 0, TAU); c.fill();
      poly([[x + 3, y - 44.6], [x + 11, y - 42.6], [x + 3, y - 42.4]], '#d9803c');
      c.strokeStyle = RED; c.lineWidth = 4; c.beginPath(); c.arc(x, y - 49, 10, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      c.fillStyle = '#aeb4ba'; c.strokeStyle = sh(0.5); c.lineWidth = 1.1; c.beginPath(); c.arc(x, y - 48, 7.8, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    }
    /* split firewood with snow on top, and an axe left in the block */
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) {
      const x = 884 + i * 10 + r * 5, y = WALL1 + 3 - r * 8.6;
      c.fillStyle = WD1; c.strokeStyle = sh(0.45); c.lineWidth = 1.1; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = S1; c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fill();
    }
    c.fillStyle = SN0; c.beginPath(); c.moveTo(892, WALL1 - 24); c.quadraticCurveTo(909, WALL1 - 36, 926, WALL1 - 24); c.quadraticCurveTo(918, WALL1 - 22, 914, WALL1 - 26); c.quadraticCurveTo(906, WALL1 - 21, 892, WALL1 - 24); c.fill();
    c.fillStyle = WD0; c.strokeStyle = sh(0.45); c.lineWidth = 1.2; c.fillRect(854, WALL1 - 6, 18, 14); c.strokeRect(854, WALL1 - 6, 18, 14);
    strokeLine(c, 862, WALL1 - 8, 874, WALL1 - 28, '#5a4630', 2.6); poly([[857, WALL1 - 6], [859, WALL1 - 13], [868, WALL1 - 11], [866, WALL1 - 4]], '#aeb4ba'); c.strokeStyle = sh(0.5); c.stroke();

    /* iron braziers on the wall: the flames move */
    for (const x of [120, 224, 736, 840]) {
      const y = WALL0 - 15;
      strokeLine(c, x - 5, y + 2, x - 7, y + 14, '#4a3a2c', 2); strokeLine(c, x + 5, y + 2, x + 7, y + 14, '#4a3a2c', 2);
      poly([[x - 10, y - 5], [x + 10, y - 5], [x + 6, y + 4], [x - 6, y + 4]], '#4a3a2c');
      strokeLine(c, x - 11, y - 5, x + 11, y - 5, '#6a5440', 2);
      glow(x, y - 8, 84, 0.62);
      if (th.night) { c.save(); c.translate(x, 428); c.scale(1, 0.2); glow(0, 0, 120, 0.4); c.restore(); }
    }

    paintSideWalls(c, v, WD1, WD0, WALL1, 19);
  },
  motion(c, th, now) {
    const t = now / 1000;
    /* smoke from the barracks */
    c.fillStyle = th.night ? '#8d97b4' : '#f4f6f6';
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.07 + i / 6) % 1;
      c.globalAlpha = 0.5 * (1 - k) * Math.min(1, k * 8);
      c.beginPath(); c.arc(669.5 + k * 34 + Math.sin(k * 7 + i) * 3, 257 - k * 78, 3.5 + k * 11, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    /* pennants on the towers */
    c.fillStyle = '#a8322a';
    for (const [x, y, s] of [[189, 105, 1], [793, 146, 0.8]]) {
      const a = Math.sin(t * 3.3 + x) * 3 * s, b = Math.sin(t * 3.3 + x - 1.3) * 5 * s;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 13 * s, y + a, x + 28 * s, y + 6 * s + b); c.quadraticCurveTo(x + 13 * s, y + 11 * s + a, x, y + 12 * s); c.closePath(); c.fill();
    }
    /* the red cloth of the standard */
    const s = Math.sin(t * 1.7) * 2.2;
    c.fillStyle = '#9c2420'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(420, 271); c.lineTo(444, 271); c.quadraticCurveTo(445, 284, 444 + s, 297); c.quadraticCurveTo(432 + s, 300, 420 + s, 297); c.quadraticCurveTo(419, 284, 420, 271); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.arc(432 + s * 0.4, 283, 5, 0, TAU); c.stroke();
    /* fires in the braziers */
    for (const x of [120, 224, 736, 840]) {
      const f = Math.sin(t * 8 + x) * 1.6 + Math.sin(t * 13.1 + x * 2), y = 325;
      c.fillStyle = '#e8792a'; c.beginPath(); c.moveTo(x - 8, y); c.quadraticCurveTo(x - 9, y - 9, x - 4, y - 14 - f * 0.6); c.quadraticCurveTo(x - 3, y - 11, x - 1, y - 12); c.quadraticCurveTo(x - 1, y - 18, x + 2 + f * 0.5, y - 23 - f); c.quadraticCurveTo(x + 10, y - 10, x + 8, y); c.closePath(); c.fill();
      c.fillStyle = '#ffd76a'; c.beginPath(); c.moveTo(x - 4, y); c.quadraticCurveTo(x - 4, y - 7, x + 1, y - 13 - f); c.quadraticCurveTo(x + 6, y - 6, x + 4.5, y); c.closePath(); c.fill();
    }
    /* light snow: far flakes small and slow, near flakes larger; each lands at its own depth in the yard */
    const top = Math.min(0, -view.oy / view.scale) - 6;
    c.fillStyle = th.night ? '#dfe7f8' : '#ffffff';
    for (let n = 0; n < 2; n++) {
      c.globalAlpha = n ? 0.8 : 0.55; c.beginPath();
      for (let i = 0; i < 20; i++) {
        const r = n ? 1.6 : 1.05, floor = n ? 440 + (i * 47) % 96 : 330 + (i * 29) % 80;
        const y = top + (i * 97.3 + n * 41 + t * (n ? 34 : 21) * (1 + (i % 5) * 0.07)) % (floor - top);
        const x = (i * 149.7 + n * 63 + t * (n ? 11 : 7) + Math.sin(t * 0.8 + i * 1.9) * 9 + 20) % W;
        c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU);
      }
      c.fill();
    }
    c.globalAlpha = 1;
  },
});
/* PLACE north: end */

/* PLACES: add new places above this line */

/* ----------------------------- 무기 드로잉 (무기 로컬 좌표: +x가 날 방향) ----------------------------- */
function strokeLine(c, x0, y0, x1, y1, col, w) {
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
}

function tassel(c, x, now, col, len = 12) {
  c.strokeStyle = col; c.lineWidth = 1.6;
  for (let i = -1; i <= 1; i++) {
    const sw = Math.sin(now * 0.012 + i) * 3;
    c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x - 4, 6 + i * 2, x - 6 + sw, len + i * 2); c.stroke();
  }
}

function drawWeapon(c, type, hx, hy, ang, s, now, ink, grip = 0) {
  c.save();
  c.translate(hx, hy); c.rotate(ang); c.scale(s, s);
  if (grip) c.translate(-grip / s, 0);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const silver = c.createLinearGradient(0, -6, 0, 6);
  silver.addColorStop(0, '#f6f8fa'); silver.addColorStop(0.5, '#c3c9d0'); silver.addColorStop(1, '#8a929b');
  const bronze = c.createLinearGradient(0, -6, 0, 6);
  bronze.addColorStop(0, '#f0cf8a'); bronze.addColorStop(0.5, '#cf9a48'); bronze.addColorStop(1, '#9a6a2a');

  switch (type) {
    case 'khopesh': {
      /* Egyptian sickle sword: a straight stem that swells into a deep hook */
      strokeLine(c, -8, 0, 1, 0, '#1f6fb5', 4);
      c.fillStyle = '#c9a227'; c.fillRect(-10.5, -2.8, 3.4, 5.6); c.fillRect(0, -3, 2.6, 6);
      c.beginPath();
      c.moveTo(2, -2.6); c.lineTo(16, -2.6); c.bezierCurveTo(18, -15, 35, -14, 38, 4);
      c.lineTo(33, 6.5); c.bezierCurveTo(30, -5.5, 23, -5, 21.5, 2.6); c.lineTo(2, 2.6); c.closePath();
      c.fillStyle = bronze; c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.stroke();
      c.strokeStyle = 'rgba(255,248,220,0.8)'; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(19, -5); c.bezierCurveTo(21, -12.5, 33, -11.5, 36, 2); c.stroke();
      break;
    }
    case 'haxe': {
      /* ship's carpenter's axe: short ash handle, bearded blade on the cutting side */
      strokeLine(c, -11, 0, 29, 0, '#8a6238', 3.8);
      strokeLine(c, -11, 0, -8, 0, '#2a221c', 4.8);
      c.beginPath();
      c.moveTo(20, -3.6); c.lineTo(29, -3.6); c.quadraticCurveTo(32, 5, 34, 14);
      c.quadraticCurveTo(23, 18.5, 14, 13); c.quadraticCurveTo(20, 9, 20, 2); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(16.5, 13); c.quadraticCurveTo(24, 16.4, 32, 13); c.stroke();
      break;
    }
    case 'cestus': {
      /* leather straps wound round the forearm and fist, bronze studs over the knuckles */
      strokeLine(c, -15, 0, -2, 0, ink, 8.4);
      strokeLine(c, -15, 0, -2, 0, '#c08a58', 6);
      c.strokeStyle = '#6b3d1e'; c.lineWidth = 1.3;
      for (const x of [-14, -10, -6]) { c.beginPath(); c.moveTo(x, -3); c.lineTo(x + 2.6, 3); c.stroke(); }
      c.fillStyle = '#c08a58'; c.strokeStyle = ink; c.lineWidth = 1.3;
      c.beginPath(); c.roundRect(-4, -6.4, 12.4, 12.8, 5); c.fill(); c.stroke();
      c.fillStyle = '#e8c15a';
      for (const y of [-3.6, 0, 3.6]) { c.beginPath(); c.arc(7.4, y, 1.7, 0, TAU); c.fill(); c.lineWidth = 0.7; c.stroke(); }
      break;
    }
    case 'twin': {
      /* ninjato: wrapped grip, square guard, straight blade with a slanted tip */
      strokeLine(c, -8, 0, 0, 0, '#1c1c1c', 3.6);
      c.strokeStyle = '#c9a227'; c.lineWidth = 0.9;
      for (let i = -6.5; i < -1; i += 2.2) { c.beginPath(); c.moveTo(i, -1.6); c.lineTo(i + 1.4, 1.6); c.stroke(); }
      c.fillStyle = '#3a3a3a'; c.fillRect(-0.5, -4, 2.6, 8);
      c.beginPath(); c.moveTo(2, -2.2); c.lineTo(31, -2.2); c.lineTo(37, 1.6); c.lineTo(2, 2); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1; c.stroke();
      break;
    }
    case 'glaive': {
      /* Lochaber axe: a long curved axe blade with a hook behind it */
      strokeLine(c, -46, 0, 70, 0, '#5a3a22', 3.6);
      c.fillStyle = '#8a929b';
      c.beginPath(); c.moveTo(-46, -2); c.lineTo(-53, 0); c.lineTo(-46, 2); c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(60, -2.5);
      c.lineTo(100, -3.5);
      c.quadraticCurveTo(107, -2, 105, 4);
      c.quadraticCurveTo(96, 18, 70, 15);
      c.quadraticCurveTo(64, 10, 62, 3);
      c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke();
      c.beginPath(); c.moveTo(74, -3); c.quadraticCurveTo(78, -14, 89, -11); c.quadraticCurveTo(82, -9, 82, -3); c.closePath();
      c.fillStyle = '#c3c9d0'; c.fill(); c.stroke();
      c.fillStyle = '#3a2a1c'; c.fillRect(56, -3.2, 4, 6.4);
      break;
    }
    case 'serpent': {
      /* bearded spear: a broad leaf head with wings below it */
      strokeLine(c, -52, 0, 80, 0, '#4a3524', 3.6);
      c.strokeStyle = '#9a7a4a'; c.lineWidth = 1.2;
      for (const x of [-30, -26, -22, 30, 34, 38]) { c.beginPath(); c.moveTo(x, -2); c.lineTo(x + 1.5, 2); c.stroke(); }
      c.beginPath(); c.moveTo(78, -2); c.quadraticCurveTo(90, -8.5, 111, 0); c.quadraticCurveTo(90, 8.5, 78, 2); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      strokeLine(c, 82, 0, 106, 0, 'rgba(60,66,74,0.55)', 0.9);
      c.fillStyle = '#c3c9d0'; c.strokeStyle = ink; c.lineWidth = 1;
      c.beginPath(); c.moveTo(74, -2); c.lineTo(71, -8.5); c.lineTo(79, -2.5); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(74, 2); c.lineTo(71, 8.5); c.lineTo(79, 2.5); c.closePath(); c.fill(); c.stroke();
      break;
    }
    case 'dory': {
      /* hoplite spear: leaf head, bronze butt spike */
      strokeLine(c, -50, 0, 80, 0, '#a8875a', 3.2);
      c.beginPath(); c.moveTo(78, -2); c.quadraticCurveTo(92, -6.5, 110, 0); c.quadraticCurveTo(92, 6.5, 78, 2); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      c.fillStyle = bronze; c.fillRect(74, -3, 5, 6);
      c.beginPath(); c.moveTo(-50, -2.4); c.lineTo(-62, 0); c.lineTo(-50, 2.4); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#2a5db0'; c.fillRect(-6, -2.2, 14, 4.4);
      break;
    }
    case 'sevenstar': {
      /* gladius: short broad blade with a waist and a long point */
      strokeLine(c, -8, 0, -1, 0, '#6b4a2a', 4.4);
      c.fillStyle = '#c9a227';
      c.beginPath(); c.arc(-10.5, 0, 3.2, 0, TAU); c.fill();
      c.beginPath(); c.roundRect(-1.5, -6, 3.6, 12, 1.6); c.fill();
      c.beginPath();
      c.moveTo(2, -5); c.quadraticCurveTo(14, -3.4, 24, -5.2);
      c.lineTo(37, -5); c.lineTo(50, 0); c.lineTo(37, 5);
      c.lineTo(24, 5.2); c.quadraticCurveTo(14, 3.4, 2, 5); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
      strokeLine(c, 5, 0, 43, 0, 'rgba(60,66,74,0.5)', 0.9);
      break;
    }
    case 'spear': {
      /* bronze spear with lapis and gold bands */
      strokeLine(c, -44, 0, 72, 0, '#7a5a34', 3.2);
      c.fillStyle = '#1f6fb5'; c.fillRect(58, -2.4, 5, 4.8);
      c.fillStyle = '#c9a227'; c.fillRect(63, -2.6, 4, 5.2); c.fillRect(54, -2.6, 4, 5.2);
      c.beginPath(); c.moveTo(68, -1.6); c.quadraticCurveTo(78, -7, 98, 0); c.quadraticCurveTo(78, 7, 68, 1.6); c.closePath();
      c.fillStyle = bronze; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      strokeLine(c, 71, 0, 94, 0, 'rgba(90,60,20,0.5)', 0.9);
      c.fillStyle = '#c9a227';
      c.beginPath(); c.moveTo(-44, -2); c.lineTo(-50, 0); c.lineTo(-44, 2); c.closePath(); c.fill();
      break;
    }
    case 'pike': {
      strokeLine(c, -40, 0, 66, 0, '#7a5a34', 3);
      c.beginPath(); c.moveTo(64, -2.6); c.quadraticCurveTo(76, -4, 86, 0); c.quadraticCurveTo(76, 4, 64, 2.6); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1; c.stroke();
      c.fillStyle = '#a8322a'; c.fillRect(60, -2.5, 4, 5);
      break;
    }
    case 'halberd': {
      /* Swiss halberd: top spike, axe blade on one side, beak on the other */
      strokeLine(c, -48, 0, 78, 0, '#5a3a22', 3.6);
      c.fillStyle = '#8a929b';
      c.beginPath(); c.moveTo(-48, -2); c.lineTo(-55, 0); c.lineTo(-48, 2); c.closePath(); c.fill();
      c.fillStyle = silver; c.strokeStyle = ink; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(78, -2.6); c.lineTo(106, 0); c.lineTo(78, 2.6); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(70, 2.5); c.lineTo(73, 15); c.quadraticCurveTo(84, 21, 95, 13); c.quadraticCurveTo(86, 10, 84, 2.5); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(72, -2.5); c.lineTo(70, -9); c.quadraticCurveTo(78, -15, 90, -12); c.quadraticCurveTo(82, -8, 82, -2.5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#3a2a1c'; c.fillRect(65, -3.4, 4, 6.8);
      break;
    }
    case 'stick': {
      /* hockey stick: taped knob, long shaft, taped blade */
      strokeLine(c, -40, 0, 72, 0, ink, 5.2); /* the outline keeps the pale shaft visible on the sand */
      strokeLine(c, -40, 0, 72, 0, '#e8c88c', 3.2);
      strokeLine(c, -40, 0, -33, 0, '#f4f4f0', 4.2);
      strokeLine(c, 8, 0, 20, 0, '#1c1c1c', 3.8);
      c.beginPath(); c.moveTo(70, 1.9); c.lineTo(74.5, -1.6); c.lineTo(84.5, -19.5); c.lineTo(79.5, -21.5); c.lineTo(69.5, -2.2); c.closePath();
      c.fillStyle = '#1c1c1c'; c.fill(); c.strokeStyle = ink; c.lineWidth = 1; c.stroke();
      strokeLine(c, 75, -6.5, 80.5, -17, '#f4f4f0', 1.4);
      break;
    }
    case 'longbow': {
      /* only when it is not in a hand: slung on the back or lying on the sand. Its string runs along the x axis */
      strokeLine(c, -36, 2, 36, 2, 'rgba(60,50,40,0.8)', 1);
      c.strokeStyle = '#8a6230'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(-36, 2); c.quadraticCurveTo(0, -20, 36, 2); c.stroke();
      break;
    }
    case 'estoque': {
      /* a slim straight sword: red wrapped grip, gold knuckle bow, the point a little bent */
      strokeLine(c, -9, 0, 0, 0, ink, 5); strokeLine(c, -9, 0, 0, 0, '#b3261e', 3.2);
      c.strokeStyle = '#d9ae3c'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 4.5); c.quadraticCurveTo(-8, 8, -10, 1); c.stroke();
      strokeLine(c, 0.5, -5, 0.5, 5, ink, 4); strokeLine(c, 0.5, -5, 0.5, 5, '#d9ae3c', 2.4);
      c.beginPath(); c.moveTo(2, -2.3); c.lineTo(42, -1.5); c.lineTo(51, 1.6); c.lineTo(42, 1.6); c.lineTo(2, 2.3); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
      break;
    }
    case 'macana': {
      /* a flat wooden club with blades of black volcanic glass set in both edges */
      strokeLine(c, -9, 0, 5, 0, ink, 5.4); strokeLine(c, -9, 0, 5, 0, '#8a5a30', 3.4);
      strokeLine(c, -6, 0, -1, 0, '#c43a7a', 3.8);
      for (const q of [-1, 1]) for (let x = 9.5; x < 32; x += 6.3) {
        /* flat blades side by side: one black, notched edge */
        shape(c, [[x - 0.2, q * 4], [x + 0.4, q * 8.6], [x + 5.7, q * 8.6], [x + 6.3, q * 4]], '#1b1d26', 0); strokeLine(c, x + 1.8, q * 5.6, x + 3.6, q * 7.6, '#7f8ca6', 0.8);
      }
      shape(c, [[4, -2.4], [8, -4.4], [36, -4.4], [36, 4.4], [8, 4.4], [4, 2.4]], '#b57a40');
      c.strokeStyle = '#6b3d1e'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(11, 1.4); c.lineTo(15, -1.6); c.lineTo(19, 1.4); c.lineTo(23, -1.6); c.lineTo(27, 1.4); c.lineTo(31, -1.6); c.stroke();
      break;
    }
    case 'saber': {
      strokeLine(c, -8, 0, 0, 0, '#4a3524', 3.6);
      strokeLine(c, 0, -5, 0, 5, '#6b6b6b', 3);
      c.beginPath();
      c.moveTo(2, -3); c.lineTo(42, -3); c.quadraticCurveTo(50, -2, 51, 1); c.quadraticCurveTo(46, 5.5, 38, 5); c.lineTo(2, 3.6); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      break;
    }
  }
  c.restore();
}

/* 활은 손 위치 기준으로 그린다. 당기는 동안은 세워 시위·화살을 보이고, 활타 때는 손 각도(pose.w)로 휘두른다. */
function drawBow(c, p, pose, ink) {
  const { mh, oh } = pose;
  const mv = p.af >= 0 ? moveOf(p) : null;
  const frames = mv ? (mv.shoots ? [mv.hits[0].from] : fireFrames(mv)) : [];
  const nextFire = frames.find(f => p.af <= f);
  const drawing = nextFire != null && p.af < nextFire && p.af >= ((mv && mv.nock) || 0);
  const long = weaponId(p) === 'longbow';
  const span = long ? 36 : 30, belly = long ? 18 : 14;
  const shot = mv && mv.aim && p.af > 5 && p.af < frames[0] + 8; /* down from the air */
  const scn = pose.scn && pose.scn.aim !== null ? pose.scn : shot ? { aim: mv.aim, nock: p.af < frames[0] } : null, nock = scn ? scn.nock : pose.vic && pose.vic.nock;
  if (scn || (pose.vic && pose.vic.aim)) {
    /* victory shot (at the sky) or an execution: the string hand holds the arrow until it is let go */
    const ang = scn ? scn.aim : SKY_SHOT, ca = Math.cos(ang), sa = Math.sin(ang);
    c.save(); c.translate(mh.x, mh.y); c.rotate(ang);
    c.strokeStyle = '#8a6230'; c.lineWidth = 3.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-4, -span); c.quadraticCurveTo(belly, 0, -4, span); c.stroke();
    c.restore();
    const tip = s => [mh.x - 4 * ca - s * span * sa, mh.y - 4 * sa + s * span * ca];
    const [ax, ay] = tip(-1), [bx, by] = tip(1);
    c.strokeStyle = 'rgba(60,50,40,0.8)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(ax, ay); if (nock) c.lineTo(oh.x, oh.y); c.lineTo(bx, by); c.stroke();
    if (nock) drawArrow(c, { x: oh.x + ca * 26, y: oh.y + sa * 26, vx: ca, vy: sa });
    return;
  }
  const swinging = !drawing && p.af >= 0 && mv && mv.hits && mv.hits.length;
  c.save();
  c.translate(mh.x, mh.y);
  if (swinging) c.rotate(mv.limb ? (pose.w + Math.PI / 2) * clamp(Math.min(p.af / 5, (mv.total - p.af) / 6), 0, 1) : pose.w);
  c.strokeStyle = long ? '#8a6230' : '#6b4a2a'; c.lineWidth = long ? 3.6 : 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-4, -span); c.quadraticCurveTo(belly, 0, -4, span); c.stroke();
  if (long) {
    c.strokeStyle = ink; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-2, -span + 4); c.lineTo(2, -span + 2); c.moveTo(-2, span - 4); c.lineTo(2, span - 2); c.stroke();
  }
  if (!drawing) {
    c.strokeStyle = 'rgba(60,50,40,0.75)'; c.lineWidth = 1;
    /* idle: plucked once, then it hums */
    const il = pose.idl, pt = il && il.iw > 0.9 ? il.t : 0;
    const sx = pt > 1050 && pt < 1250 ? oh.x - mh.x : pt >= 1250 && pt < 1900 ? -4 + Math.sin(pt * 0.09) * 5 * (1 - (pt - 1250) / 650) : -4;
    c.beginPath(); c.moveTo(-4, -span); if (sx !== -4) c.lineTo(Math.min(sx, 4), pt < 1250 ? oh.y - mh.y : 0); c.lineTo(-4, span); c.stroke();
    c.restore();
    return;
  }
  c.restore();
  const sx = oh.x, sy = oh.y;
  c.strokeStyle = 'rgba(60,50,40,0.8)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(mh.x - 4, mh.y - span); c.lineTo(sx, sy); c.lineTo(mh.x - 4, mh.y + span); c.stroke();
  strokeLine(c, sx, sy, mh.x + 18, mh.y, '#5a4630', 1.8);
  c.fillStyle = '#c3c9d0';
  c.beginPath(); c.moveTo(mh.x + 18, mh.y - 2.5); c.lineTo(mh.x + 26, mh.y); c.lineTo(mh.x + 18, mh.y + 2.5); c.closePath(); c.fill();
}

function drawSoldierHead(c, ch, p, hd, ink, now) {
  const R = SK.headR;
  if (p.band) {
    strokeLine(c, hd.x - 10.5, hd.y - 4, hd.x + 10.5, hd.y - 5, p.band, 4);
    const fl = Math.sin(now * 0.012 + p.idx) * 2;
    c.strokeStyle = p.band; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(hd.x - 10, hd.y - 4); c.quadraticCurveTo(hd.x - 17, hd.y - 2 + fl, hd.x - 22, hd.y + 4 + fl); c.stroke();
  } else {
    /* kettle helm: steel dome with a wide brim */
    c.fillStyle = p.helm || '#3a3a3a';
    c.beginPath(); c.arc(hd.x, hd.y - 3, R + 1, Math.PI, 0); c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
    strokeLine(c, hd.x - R - 5, hd.y - 3, hd.x + R + 5, hd.y - 3, ink, 2.6);
  }
  if (ch.elite) {
    const sway = Math.sin(now * 0.01 + p.idx) * 3 - clamp(p.vx * p.f, -5, 8);
    c.strokeStyle = '#c0392b'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(hd.x - 1, hd.y - R - 4); c.quadraticCurveTo(hd.x - 10 + sway, hd.y - R - 26, hd.x - 22 + sway, hd.y - R - 18); c.stroke();
    strokeLine(c, hd.x + 1, hd.y - 5.5, hd.x + 8.5, hd.y - 3, ink, 1.8);
  }
}

/* ----------------------------- 스틱맨 드로잉 ----------------------------- */
function limb(c, a, b, e, col, w) {
  c.strokeStyle = col; c.lineWidth = w;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(e.x, e.y); c.stroke();
}

function drawCape(c, p, pose, now) {
  const { sh } = pose;
  const drag = clamp(p.vx * p.f, -6, 10);
  const lift = p.g ? 0 : clamp(p.vy, -12, 12);
  const back = 8 + Math.max(0, drag) * 3 + (p.st === ST.DASH ? 20 : 0) + (p.g ? 0 : 6);
  const t = now * 0.008 + p.idx;
  const len = 62;
  /* it stops at the sand, and the rest lies along the ground towards the hips */
  const rag = p.st === ST.KO && p.rag, side = pose.hip.x < sh.x ? -1 : 1;
  const floor = rag ? GROUND + 3 : Math.abs(p.spin || 0) < 0.3 && p.ry != null ? GROUND - p.ry + 3 : 1e9;
  const front = [], rear = [];
  for (let i = 0; i <= 5; i++) {
    const k = i / 5;
    const wave = Math.sin(t + i * 1.1) * 3 * k;
    let x = sh.x - 2 - back * k * k + wave;
    let y = sh.y + 2 + len * k - (back * 0.35 + lift * 0.8) * k * k;
    const over = Math.max(0, y - floor);
    y -= over; x += side * over * 0.9;
    front.push([x + 3, y]);
    rear.push([x - 6 - 8 * k + Math.sin(t * 1.3 + i) * 2 * k, y - (over ? 7 : 2) * k]);
  }
  c.beginPath();
  c.moveTo(front[0][0], front[0][1]);
  for (const [x, y] of front) c.lineTo(x, y);
  for (let i = 5; i >= 0; i--) c.lineTo(rear[i][0], rear[i][1]);
  c.closePath();
  const { wear } = dressed(p);
  c.fillStyle = wear.cape; c.fill();
  c.strokeStyle = wear.capeEdge; c.lineWidth = 1.6; c.stroke();
}

function drawHead(c, ch, p, pose, now, ink) {
  const { hd } = pose, R = SK.headR, id = ch.id, wear = ch.wear;
  const drag = clamp(p.vx * p.f, -5, 8);
  const flutter = Math.sin(now * 0.012 + p.idx * 3) * 3;
  const ko = p.st === ST.KO;
  const steel = '#aab1ba', gold = '#d9ae3c';
  const outline = w => { c.strokeStyle = ink; c.lineWidth = w; c.stroke(); };

  c.save();
  c.translate(hd.x, hd.y); /* everything below is drawn around the middle of the head, facing right */
  const idl = pose.idl;
  if (pose.ht) c.rotate(pose.ht);

  /* under the Matador's cape: no hat, hair or beard sticks out */
  if (veiled(p)) { c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fillStyle = PAPER_LIGHT; c.fill(); c.strokeStyle = ink; c.lineWidth = 3; c.stroke(); c.restore(); return; }
  /* holding out the cape he looks the other way, as if he had not noticed anybody */
  if (id === 'matador' && p.st === ST.ATK && p.af > 5 && moveOf(p).cape && p.af <= moveOf(p).cape.off) c.scale(-1, 1);

  /* behind the head: headband tails, wild hair */
  if (id === 'liubei' && !(fx.xs && fx.xs.q === p && fx.xs.S.jug && inSpan(fx.xs.S.jug, fx.xs.t))) {
    c.strokeStyle = ch.accent; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-10, -6);
    c.quadraticCurveTo(-18 - drag, -9 + flutter, -32 - drag * 1.6, -3 + flutter * 1.5);
    c.moveTo(-10, -5);
    c.quadraticCurveTo(-17 - drag, -2 + flutter * 0.5, -28 - drag * 1.3, 4 + flutter);
    c.stroke();
  }
  if (id === 'zhangfei') {
    for (const [col, w] of [[ink, 4.8], ['#e0bf62', 2.6]]) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 1.42 + i * (Math.PI * 0.52 / 8); /* behind the neck: the cap holds the rest down */
        const jit = Math.sin(i * 12.9898) * 3 + Math.sin(now * 0.03 + i) * 1.2;
        const len = R + 7 + jit;
        c.moveTo(Math.cos(a) * (R - 2), Math.sin(a) * (R - 2));
        c.lineTo(Math.cos(a - 0.12) * len, Math.sin(a - 0.12) * len);
      }
      c.stroke();
    }
  }

  c.beginPath(); c.arc(0, 0, R, 0, TAU);
  c.fillStyle = PAPER_LIGHT; c.fill();
  c.strokeStyle = ink; c.lineWidth = 3; c.stroke();
  if (fx.xs && fx.xs.q === p && fx.xs.S.jug && inSpan(fx.xs.S.jug, fx.xs.t)) { c.restore(); return; } /* head in an amphora: no hat sticks out */
  if (ch.soldier) { c.restore(); drawSoldierHead(c, ch, p, hd, ink, now); c.save(); c.translate(hd.x, hd.y); }

  switch (id) {
    case 'liubei': {
      /* hood and mask: only the eyes show; red headband */
      c.save(); c.beginPath(); c.arc(0, 0, R - 1.3, 0, TAU); c.clip();
      c.fillStyle = wear.hood; c.fillRect(-R, -R, R * 2, R * 2);
      c.fillStyle = PAPER_LIGHT; c.beginPath(); c.roundRect(-2.5, -4.6, R + 6, 7, 3.2); c.fill();
      if (wear.slit) outline(1.4); /* a pale hood needs an edge round the eyes */
      c.restore();
      strokeLine(c, -10.3, -6.2, 10.3, -7.4, ch.accent, 3);
      break;
    }
    case 'guanyu': {
      /* blue bonnet with a checked band and a red toorie */
      c.fillStyle = wear.bonnet;
      c.beginPath(); c.ellipse(-1.5, -R + 0.5, R + 4.5, 6, -0.14, 0, TAU); c.fill(); outline(1.3);
      strokeLine(c, -R + 0.5, -R + 5.2, R + 0.5, -R + 3, wear.check, 2.4);
      c.strokeStyle = '#f4f4f0'; c.lineWidth = 2.4; c.setLineDash([2.2, 2.2]);
      c.beginPath(); c.moveTo(-R + 0.5, -R + 5.2); c.lineTo(R + 0.5, -R + 3); c.stroke(); c.setLineDash([]);
      c.fillStyle = wear.toorie; c.beginPath(); c.arc(-3, -R - 5.4, 2.8, 0, TAU); c.fill(); outline(1);
      break;
    }
    case 'zhangfei':
      /* knitted sea cap with a rolled brim, pulled down over the wild hair */
      c.fillStyle = wear.cap;
      c.beginPath(); c.moveTo(-R - 0.5, -4.5); c.quadraticCurveTo(-R - 1, -R - 8, -1, -R - 8.5); c.quadraticCurveTo(R, -R - 6, R + 0.5, -6); c.closePath(); c.fill(); outline(1.3);
      c.strokeStyle = 'rgba(246,236,208,0.35)'; c.lineWidth = 1;
      for (const x of [-6, -2, 2, 6]) { c.beginPath(); c.moveTo(x * 1.3, -7); c.lineTo(x * 0.9, -R - 5.5); c.stroke(); }
      strokeLine(c, -R - 0.5, -5, R + 0.5, -6.6, ink, 5.6); strokeLine(c, -R - 0.5, -5, R + 0.5, -6.6, wear.brim, 3.4);
      break;
    case 'drunkfei': {
      /* dark curls, an ivy wreath and a few grapes */
      c.fillStyle = '#3a2a20';
      for (let i = 0; i < 7; i++) { const a = -Math.PI * 1.02 + i * 0.36; c.beginPath(); c.arc(Math.cos(a) * (R - 0.5), Math.sin(a) * (R - 0.5), 3.1, 0, TAU); c.fill(); }
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI * 1.06 + i * 0.34, lx = Math.cos(a) * (R + 1.6), ly = Math.sin(a) * (R + 1.6);
        c.fillStyle = i % 2 ? '#4f9a3f' : '#2f7a34';
        c.beginPath(); c.ellipse(lx, ly, 4, 2.1, a + (i % 2 ? 1.1 : -1.1), 0, TAU); c.fill(); outline(0.8);
      }
      c.fillStyle = '#7a3fa0';
      for (const [gx, gy] of [[-9.4, -6.4], [-11.4, -3.6], [-8.6, -3.2]]) { c.beginPath(); c.arc(gx, gy, 1.7, 0, TAU); c.fill(); }
      break;
    }
    case 'caocao': {
      /* legionary helmet: red crest, brow band, cheek and neck guards */
      const sway = Math.sin(now * 0.01 + p.idx) * 1.5 - drag * 0.5;
      c.fillStyle = wear.crest;
      c.beginPath(); c.moveTo(9, -R + 0.5); c.quadraticCurveTo(3 + sway * 0.4, -R - 17, -13 + sway, -R - 9);
      c.lineTo(-16 + sway, -R + 4); c.quadraticCurveTo(-6, -R - 3, 6, -R + 1.5); c.closePath(); c.fill(); outline(1.2);
      c.strokeStyle = wear.crestLine; c.lineWidth = 0.9;
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        c.beginPath(); c.moveTo(6 - t * 15, -R + 1 - Math.sin(t * 2.6) * 2.5); c.lineTo(4 - t * 17 + sway * t, -R - 10 - Math.sin(t * 2.2) * 4.5); c.stroke();
      }
      c.fillStyle = steel;
      c.beginPath(); c.moveTo(-R - 1.6, -2.2); c.quadraticCurveTo(-R - 0.6, -R - 3.4, 0, -R - 2.2); c.quadraticCurveTo(R + 1, -R - 1.6, R + 2.4, -3.6); c.closePath(); c.fill(); outline(1.4);
      c.beginPath(); c.moveTo(-R - 1.6, -2.2); c.lineTo(-R - 5.5, 4.5); c.lineTo(-R + 2, 3.4); c.closePath(); c.fill(); outline(1.2);
      c.beginPath(); c.moveTo(-5.5, -2.6); c.lineTo(1.2, -2.8); c.lineTo(0.4, 6.6); c.quadraticCurveTo(-3.2, 9.6, -6.4, 5.6); c.closePath(); c.fill(); outline(1.2);
      strokeLine(c, -R - 1.6, -2.6, R + 3.2, -3.9, gold, 2.4);
      break;
    }
    case 'zhaoyun': {
      /* striped headcloth with a gold band */
      c.beginPath();
      c.moveTo(R - 0.5, -4);
      c.quadraticCurveTo(R - 2, -R - 4, -1, -R - 2.6);
      c.quadraticCurveTo(-R - 5, -R - 1, -R - 6, 4);
      c.lineTo(-R - 7.5 - drag * 0.35, R + 7);
      c.lineTo(-4.5, R + 6);
      c.quadraticCurveTo(-7.5, 2, -5, -4);
      c.closePath();
      c.fillStyle = wear.cloth; c.fill(); outline(1.3);
      c.save(); c.clip();
      c.strokeStyle = ch.accent; c.lineWidth = 2;
      for (let i = -2; i <= 6; i++) { c.beginPath(); c.moveTo(-R - 12, -R + i * 5.4 + 3); c.lineTo(R + 2, -R + i * 5.4 - 3.5); c.stroke(); }
      c.restore();
      strokeLine(c, -5, -4.4, R - 0.3, -4.6, gold, 2.6);
      c.fillStyle = gold; c.beginPath(); c.arc(R + 0.2, -6.6, 2, 0, TAU); c.fill(); outline(0.9);
      strokeLine(c, 6.6, -0.4, 10.6, 0.6, ink, 1.2);
      break;
    }
    case 'lubu': {
      /* morion: tall comb, boat-shaped brim, red plume */
      let sway = Math.sin(now * 0.01 + p.idx) * 3 * (idl ? idl.still : 1) - drag;
      if (idl && idl.I.beat) for (const b of idl.I.beat) { const d = (idl.t - b + idl.I.len) % idl.I.len; if (d < 900) sway += Math.sin(d * 0.022) * 8 * (1 - d / 900) * idl.iw; } /* the plume wobbles after every adjustment */
      c.strokeStyle = wear.plume; c.lineWidth = 4.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-4, -R - 6); c.quadraticCurveTo(-12 + sway, -R - 25, -25 + sway, -R - 12); c.stroke();
      c.fillStyle = steel;
      c.beginPath(); c.moveTo(-R + 0.6, -4.5); c.quadraticCurveTo(-R + 1, -R - 9, 0, -R - 11.5); c.quadraticCurveTo(R - 1, -R - 9, R - 0.6, -4.5); c.closePath(); c.fill(); outline(1.4);
      c.beginPath(); c.moveTo(-R + 2.5, -R - 3.5); c.quadraticCurveTo(0, -R - 15, R - 2.5, -R - 3.5); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      c.beginPath(); c.moveTo(-R - 8.5, -9.5); c.quadraticCurveTo(0, 1.6, R + 8.5, -9.5); c.quadraticCurveTo(0, -4.8, -R - 8.5, -9.5); c.closePath(); c.fill(); outline(1.3);
      break;
    }
    case 'huangzhong': {
      /* forester's hood with a feather */
      if (wear.edge) strokeLine(c, -5, -R + 1, -14, -R - 10, ink, 4.6); /* a white feather is lost against a pale wall */
      strokeLine(c, -5, -R + 1, -14, -R - 10, wear.feather, 2.4);
      c.fillStyle = wear.hood;
      c.beginPath();
      c.moveTo(9, -6); c.quadraticCurveTo(2, -R - 10, -R - 3, -4);
      c.lineTo(-R - 6, 9); c.quadraticCurveTo(-R + 3, 2, -5, -5);
      c.closePath(); c.fill(); outline(1.3);
      break;
    }
    case 'enforcer': {
      /* hockey helmet: white shell, red stripe, clear visor, chin strap */
      c.fillStyle = wear.shell;
      c.beginPath();
      c.moveTo(R + 1, -4);
      c.quadraticCurveTo(R, -R - 3.6, 0, -R - 2.6);
      c.quadraticCurveTo(-R - 3.2, -R - 2, -R - 2.2, 2);
      c.lineTo(-R + 2, 6.6); c.lineTo(-3, 4.6); c.lineTo(-2, -3.6);
      c.closePath(); c.fill(); outline(1.4);
      c.strokeStyle = wear.shellLine; c.lineWidth = 2.8;
      c.beginPath(); c.moveTo(-R - 1.4, -4.6); c.quadraticCurveTo(-2, -R - 6.6, R - 0.6, -6.6); c.stroke();
      c.fillStyle = ink; c.beginPath(); c.arc(-6.4, 0.4, 1.5, 0, TAU); c.fill();
      c.fillStyle = 'rgba(165,215,240,0.5)';
      c.beginPath(); c.moveTo(-1.6, -4); c.lineTo(R + 2.6, -4.6); c.lineTo(R + 3.6, 2.6); c.lineTo(-0.6, 2.8); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(31,26,23,0.65)'; c.lineWidth = 1; c.stroke();
      strokeLine(c, -3, 4.6, 5.2, 9.2, ink, 1.2);
      break;
    }
    case 'matador': {
      /* black two-cornered hat, sideburn, the little knot of hair at the back */
      c.fillStyle = '#1b171c';
      c.beginPath(); c.ellipse(-R - 1.6, 1.4, 3.1, 3.8, 0.3, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(-R + 0.6, -5); c.lineTo(-3.4, -5); c.lineTo(-3.6, 4.4); c.lineTo(-6, 2); c.quadraticCurveTo(-9, 3, -R + 0.8, 1); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-R - 0.5, -4); c.quadraticCurveTo(-R - 9, -7, -R - 4.4, -12.4); c.quadraticCurveTo(-R, -15.5, -5, -R - 3.4); c.quadraticCurveTo(0, -R - 6, 5, -R - 3.4);
      c.quadraticCurveTo(R, -16.5, R + 4.6, -13); c.quadraticCurveTo(R + 8.4, -8, R + 0.4, -5); c.quadraticCurveTo(0, -7.6, -R - 0.5, -4); c.closePath(); c.fill(); outline(1.2);
      c.strokeStyle = 'rgba(246,236,208,0.4)'; c.lineWidth = 1; c.beginPath(); c.arc(R + 2.2, -10.4, 2.6, Math.PI, Math.PI * 1.9); c.moveTo(-R - 4.6, -9); c.arc(-R - 2, -9.6, 2.6, Math.PI, Math.PI * 1.9); c.stroke();
      c.strokeStyle = wear.trim; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-R + 0.4, -5.2); c.quadraticCurveTo(0, -8.6, R - 0.6, -6.2); c.stroke();
      strokeLine(c, 2, -3.9, 8.4, -4.7, ink, 1.5);
      break;
    }
    case 'calavera':
      paintSkull(c, ink, wear.crown, ko);
      flowerCrown(c, wear.crown, ink, '#1b171c');
      break;
  }

  /* eye */
  if (ko && id !== 'calavera') {
    c.strokeStyle = ink; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(3, -3); c.lineTo(7, 1); c.moveTo(7, -3); c.lineTo(3, 1); c.stroke();
  } else if (id !== 'calavera') {
    c.fillStyle = ink; c.beginPath(); c.arc(5, -0.5, 1.7, 0, TAU); c.fill();
    if (id === 'zhangfei' || id === 'guanyu' || id === 'huangzhong' || id === 'enforcer' || id === 'lubu') strokeLine(c, 1.5, -5.5, 8.5, -3, ink, 1.8);
  }

  if (ch.drunk) {
    const lv = drunkLevel(p);
    const blush = 0.28 + lv * 0.45 + (p.drunkRage > 0 ? 0.12 : 0);
    c.fillStyle = `rgba(196, 60, 48, ${blush.toFixed(2)})`;
    c.beginPath(); c.ellipse(6.5, 3.5, 3.2 + lv, 2.2 + lv * 0.6, 0, 0, TAU); c.fill();
    if (lv > 0.35 || p.drunkRage > 0) {
      c.strokeStyle = `rgba(142, 68, 173, ${(0.25 + lv * 0.4).toFixed(2)})`;
      c.lineWidth = 1.4;
      c.beginPath(); c.arc(1, 1, R + 6 + Math.sin(now * 0.02) * 1.5, 0.2, Math.PI * 1.1); c.stroke();
    }
  }

  /* beards */
  const bs = Math.sin(now * 0.006 + p.idx) * 1.6 - drag * 0.6 + (p.g ? 0 : clamp(p.vy, -8, 8) * 0.4);
  if (id === 'guanyu') {
    c.beginPath(); c.moveTo(4, 6.5);
    c.bezierCurveTo(11, 12, 7 + bs * 0.5, 20, 6 + bs, 27);
    c.bezierCurveTo(bs * 0.6, 21, -4, 15, -7, 6.5);
    c.quadraticCurveTo(-2, 10, 4, 6.5); c.closePath();
    c.fillStyle = '#c96a1e'; c.fill(); outline(1.2);
  } else if (id === 'zhangfei') {
    c.beginPath(); c.moveTo(4.5, 7); c.quadraticCurveTo(9.5, 13, 5 + bs, 21); c.quadraticCurveTo(0, 14, -5, 8);
    c.quadraticCurveTo(0, 10.5, 4.5, 7); c.closePath();
    c.fillStyle = '#e0bf62'; c.fill(); outline(1.1);
  } else if (id === 'drunkfei') {
    c.fillStyle = '#3a2a20';
    for (let i = 0; i < 5; i++) { const a = 0.4 + i * 0.3; c.beginPath(); c.arc(Math.cos(a) * (R - 0.4), Math.sin(a) * (R - 0.4), 2.7, 0, TAU); c.fill(); }
  } else if (id === 'huangzhong') {
    c.fillStyle = '#d8d0c0';
    c.beginPath();
    c.moveTo(-6, 6); c.quadraticCurveTo(-2, 14, 2, 8);
    c.quadraticCurveTo(6, 16, 8, 7);
    c.quadraticCurveTo(2, 11, -6, 6);
    c.fill(); outline(0.9);
  }
  c.restore();
}

/* 달리며 뛰면 체공 시간에 맞춰 한 바퀴 돈다(앞으로 달리면 앞구르기, 뒤로 뛰면 뒤구르기). 표시만 바뀌고 판정에는 영향 없음. */
/* ----------------------------- knockout ragdoll -----------------------------
 * Purely visual: every screen simulates the loser's body itself from the pose it had when the final blow landed.
 * Joints are points held together by fixed-length bones; they fall, hit the floor and the arena edges. */
const RAG_KEYS = ['hd', 'sh', 'hip', 'me', 'mh', 'oe', 'oh', 'kf', 'ff', 'kb', 'fb'];
const RAG_BONES = [['hd', 'sh', SK.neck + SK.headR], ['sh', 'hip', SK.torso], ['sh', 'me', SK.upper], ['me', 'mh', SK.fore], ['sh', 'oe', SK.upper], ['oe', 'oh', SK.fore],
  ['hip', 'kf', SK.thigh], ['kf', 'ff', SK.shin], ['hip', 'kb', SK.thigh], ['kb', 'fb', SK.shin]];
/* keep-apart rules so the body does not fold through itself */
const RAG_MIN = [['hd', 'hip', 46], ['hip', 'ff', 22], ['hip', 'fb', 22], ['sh', 'mh', 12], ['sh', 'oh', 12], ['hd', 'kf', 30], ['hd', 'kb', 30], ['kf', 'kb', 8]];

function ragLink(a, b, len, minOnly) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
  if (minOnly && d >= len) return;
  const k = (d - len) / d * 0.5;
  a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k;
}

function ragSolve(rag, all) {
  for (const [a, b, len] of RAG_BONES) ragLink(rag.pts[a], rag.pts[b], len, false);
  for (const [a, b, len] of RAG_MIN) ragLink(rag.pts[a], rag.pts[b], len, true);
  if (rag.wep) ragLink(rag.wep.a, rag.wep.b, rag.wep.len, false);
  for (const q of all) {
    const fl = GROUND - q.r;
    if (q.y > fl) { q.y = fl; q.hg = 1; }
    if (q.x < 10) q.x = 10; else if (q.x > W - 10) q.x = W - 10;
  }
}

function makeRag(p, vx, vy) {
  const pose = p.lp && p.lp.hip ? p.lp : computePose(p, performance.now());
  const spin = p.lps || 0, piv = p.lpv || 0, c = Math.cos(-spin), s = Math.sin(-spin);
  const pts = {};
  for (const k of RAG_KEYS) {
    const lx = pose[k].x, ly = pose[k].y + piv;
    pts[k] = { x: p.rx + p.f * (lx * c - ly * s), y: p.ry + lx * s + ly * c - piv, r: k === 'hd' ? SK.headR : 2.5 };
  }
  let wep = null;
  const wid = weaponId(p), xs = fx.xs && fx.xs.q === p ? fx.xs : null;
  if (xs) {
    /* executed: their weapon has been lying on the sand since the scene began */
    if (!WEAPONS[wid].nodrop) { const [x, y] = xs.S.laid || LAID, a = { x: xs.wx(x), y: GROUND + y, r: 3, vx: 0, vy: 0 }; wep = { a, b: { ...a, x: a.x + xs.dir * 44 }, len: 44, id: wid }; }
  } else if (wid !== 'bow' && wid !== 'longbow' && !WEAPONS[wid].nodrop) {
    /* the weapon leaves the hand and spins away on its own */
    const wa = (pose.w || 0) - spin, ux = p.f * Math.cos(wa), uy = Math.sin(wa);
    const a = { x: pts.mh.x, y: pts.mh.y, r: 3 }, b = { x: a.x + ux * 44, y: a.y + uy * 44, r: 3 };
    const wv = (0.16 + Math.random() * 0.14) * (Math.random() < 0.5 ? -1 : 1) * 22;
    a.vx = vx * 0.55 + uy * wv; a.vy = vy * 0.6 - 5 - ux * wv;
    b.vx = vx * 0.55 - uy * wv; b.vy = vy * 0.6 - 5 + ux * wv;
    wep = { a, b, len: 44, id: wid };
  }
  const rag = { pts, wep, thud: 0, bare: !!xs };
  const all = RAG_KEYS.map(k => pts[k]);
  if (wep) all.push(wep.a, wep.b);
  for (let i = 0; i < 8; i++) ragSolve(rag, all);
  const hip = pts.hip, w = 0.085 * (Math.sign(vx) || -p.f) * (0.7 + Math.random() * 0.6) * (xs ? Math.min(1, Math.hypot(vx, vy) / 10) : 1);
  const jit = xs ? Math.min(3, Math.hypot(vx, vy) * 0.3) : 3; /* someone laid gently on the sand does not jump */
  for (const k of RAG_KEYS) {
    const q = pts[k], dx = q.x - hip.x, dy = q.y - hip.y;
    q.vx = vx - w * dy + (Math.random() - 0.5) * jit; q.vy = vy + w * dx + (Math.random() - 0.5) * jit;
  }
  return rag;
}

function stepRag(rag, dt) {
  if (dt <= 0.2) return; /* impact freeze */
  const all = RAG_KEYS.map(k => rag.pts[k]);
  if (rag.wep) all.push(rag.wep.a, rag.wep.b);
  const n = Math.max(1, Math.ceil(dt)), h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const q of all) {
      q.vy += GRAVITY * h; q.vx *= Math.pow(0.996, h);
      q.vx = clamp(q.vx, -32, 32); q.vy = clamp(q.vy, -32, 32);
      q.ox = q.x; q.oy = q.y; q.pvy = q.vy; q.hg = 0;
      q.x += q.vx * h; q.y += q.vy * h;
    }
    for (let it = 0; it < 6; it++) ragSolve(rag, all);
    for (const q of all) {
      q.vx = (q.x - q.ox) / h; q.vy = (q.y - q.oy) / h;
      if (q.hg) { q.vx *= Math.pow(0.8, h); if (q.pvy > 3.5) q.vy = -q.pvy * 0.3; }
    }
    const hip = rag.pts.hip;
    if (rag.thud > 0) rag.thud -= h;
    else if (hip.hg && hip.pvy > 6) {
      rag.thud = 16;
      Sound.hit(false);
      fx.shake = Math.max(fx.shake, 8);
      for (let i = 0; i < 10; i++) {
        fx.parts.push({ x: hip.x + (Math.random() - 0.5) * 34, y: GROUND - 2, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 2.2, r: 3 + Math.random() * 4, life: 26, max: 26, col: 'rgba(120,100,80,', g: -0.02 });
      }
    }
  }
}

/* the ragdoll's joints in the shape drawFighter expects (it mirrors x by the facing direction) */
function ragPose(p) {
  const P = p.rag.pts, o = {};
  for (const k of RAG_KEYS) o[k] = { x: P[k].x * p.f, y: P[k].y };
  o.lean = Math.atan2((P.hd.x - P.sh.x) * p.f, -(P.hd.y - P.sh.y));
  o.w = Math.atan2(P.mh.y - P.me.y, (P.mh.x - P.me.x) * p.f);
  o.ow = Math.atan2(P.oh.y - P.oe.y, (P.oh.x - P.oe.x) * p.f);
  o.grip = 0;
  return o;
}

const FINE_POINTER = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
/* a small slanted block: round markers, tutorial progress */
function slantBox(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.beginPath(); c.moveTo(x + h * 0.35, y); c.lineTo(x + w, y); c.lineTo(x + w - h * 0.35, y + h); c.lineTo(x, y + h); c.closePath(); c.fill();
}

/* a key cap, 22 units high, centred on y. The arrow keys are '<' '>' '^' 'v'. The font has to be set already */
const CAP_DIR = { '>': 0, v: 1, '<': 2, '^': 3 };
function capWidth(c, key) { return key in CAP_DIR ? 22 : Math.max(22, c.measureText(key).width + 12); }
function drawCap(c, x, y, w, key) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#f6ecd0'; c.fillRect(0, -11, w, 22);
  c.fillStyle = '#4f3a10'; c.fillRect(0, 8, w, 3);
  c.fillStyle = INK; c.textAlign = 'center';
  if (key in CAP_DIR) {
    c.translate(w / 2, -1.5); c.rotate(CAP_DIR[key] * Math.PI / 2);
    c.beginPath(); c.moveTo(5, 0); c.lineTo(-4, -5.5); c.lineTo(-4, 5.5); c.closePath(); c.fill();
  } else c.fillText(key, w / 2, -0.5);
  c.restore();
}

/* stands where BREAK FREE would be */
function drawNoEscape(c, x, y) {
  c.save(); c.translate(clamp(x, 90, W - 90), y);
  c.font = `italic 900 30px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = 7; c.strokeStyle = INK; c.strokeText('NO ESCAPE', 0, 0); c.fillStyle = AMBER_WORD; c.fillText('NO ESCAPE', 0, 0);
  c.restore();
}
/* a key to press and what it does. `key` is the legend on the cap; 'arrows' draws a left and a right arrow cap */
function drawPrompt(c, x, y, key, text, col, now, timer) {
  c.save();
  const pulse = 1 + Math.sin(now * 0.014) * 0.06, caps = key === 'arrows' ? ['<', '>'] : [key];
  c.translate(clamp(x, 90, W - 90), Math.max(60, y)); c.scale(pulse, pulse);
  c.font = `800 18px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const kw = caps.reduce((n, k) => n + capWidth(c, k) + 3, -3), tw = c.measureText(text).width, w = kw + tw + 30, x0 = -w / 2;
  c.fillStyle = 'rgba(23,17,14,0.9)';
  c.beginPath(); c.moveTo(x0, -15); c.lineTo(x0 + w, -15); c.lineTo(x0 + w - 8, 15); c.lineTo(x0, 15); c.closePath(); c.fill();
  let cx = x0 + 5;
  for (const k of caps) { const cw = capWidth(c, k); drawCap(c, cx, 0, cw, k); cx += cw + 3; }
  c.fillStyle = '#f6ecd0'; c.fillText(text, x0 + 5 + kw + 8 + tw / 2, 0);
  if (timer != null) { c.fillStyle = col; c.fillRect(x0, 15, (w - 8) * clamp(timer, 0, 1), 3); }
  c.restore();
}

function airFlip(p) {
  if (p.st !== ST.AIR || p.g || Math.abs(p.vx) < 2.5 || CHAR[p.c].soldier) return 0;
  const v0 = JUMP_V * CHAR[p.c].jump;
  const t = clamp((p.vy + v0) / (2 * v0), 0, 1);
  return Math.sign(p.vx * p.f) * TAU * t * t * (3 - 2 * t);
}

/* ----------------------------- flags, clothes and armour ----------------------------- */
/* What each hero wears: their own colours first, then the second set that finishing their story unlocks. Only cloth
 * changes: weapons, steel, hair and leather stay. `sw` is the pair shown on the hero screen. */
const WEAR = {
  liubei: [{ sw: ['#27324a', '#c0392b'], hood: '#27324a' }, { sw: ['#dde3ea', '#c0392b'], body: '#dde3ea', hood: '#dde3ea', slit: true }],
  guanyu: [
    { sw: ['#1f5e33', '#b3261e'], kilt: '#1f5e33', band: '#16305e', line: '#b3261e', sash: '#b3261e', sashLine: '#16305e', bonnet: '#1f3f7a', check: '#b3261e', toorie: '#c0392b' },
    { sw: ['#3a86d8', '#f4f4f0'], body: '#3a86d8', accent: '#3a86d8', kilt: '#3a86d8', band: '#1d4588', line: '#f4f4f0', sash: '#f4f4f0', sashLine: '#3a86d8', bonnet: '#3a86d8', check: '#1d4588', toorie: '#f4f4f0' },
  ],
  zhangfei: [
    { sw: ['#b9ab8e', '#2f5d7c'], strap: '#5a3a22', cap: '#2f5d7c', brim: '#8fb8d8' },
    { sw: ['#243c78', '#c0283a'], body: '#243c78', accent: '#f4f4f0', strap: '#b98a56', cap: '#c0283a', brim: '#3a5cae' },
  ],
  drunkfei: [{ sw: ['#f2ede0', '#2a5db0'], chiton: '#f2ede0', hem: '#2a5db0' }, { sw: ['#2f6cc4', '#f2ede0'], body: '#2f6cc4', accent: '#f2ede0', chiton: '#2f6cc4', hem: '#f2ede0' }],
  caocao: [
    { sw: ['#b22222', '#c9a227'], tunic: '#8a2a22', cape: '#b22222', capeEdge: '#6e1212', crest: '#c0392b', crestLine: 'rgba(110,18,18,0.7)' },
    { sw: ['#1f8a4c', '#f4f4f0'], body: '#1f8a4c', tunic: '#8a2a22', cape: '#1f8a4c', capeEdge: '#0e4a28', crest: '#f4f4f0', crestLine: 'rgba(90,84,74,0.7)' },
  ],
  zhaoyun: [
    { sw: ['#fbf8f0', '#1f8fb5'], kilt: '#fbf8f0', cloth: '#f6eed8', bracer: '#1f6fb5' },
    { sw: ['#2450a8', '#e8bd48'], body: '#2450a8', accent: '#2450a8', kilt: '#2450a8', cloth: '#e8bd48', bracer: '#d9ae3c' },
  ],
  lubu: [
    { sw: ['#b3261e', '#f7f5ef'], plume: '#c0392b', belt: '#d9ae3c' },
    { sw: ['#ecbb3a', '#2d55a5'], body: '#ecbb3a', patch: '#c8201e', stripe: '#2d55a5', plume: '#2d55a5', belt: '#2d55a5' },
  ],
  huangzhong: [{ sw: ['#3f6b3a', '#c0392b'], hood: '#3f6b3a', feather: '#c0392b' }, { sw: ['#f2ede0', '#b8242c'], body: '#f2ede0', hood: '#b8242c', feather: '#f4f4f0', edge: true }],
  enforcer: [
    { sw: ['#c8102e', '#f4f4f0'], trim: '#f4f4f0', shell: '#f4f4f0', shellLine: '#c8102e', glove: '#c8102e' },
    { sw: ['#f4f4f0', '#c8102e'], body: '#f4f4f0', accent: '#f4f4f0', trim: '#c8102e', shell: '#c8102e', shellLine: '#f4f4f0', glove: '#c8102e' },
  ],
  matador: [
    { sw: ['#5b2a6e', '#c8202a'], suit: '#5b2a6e', trim: '#e0b43c', sash: '#c8202a', cape: '#c8202a', fold: '#8e1219', lining: '#e8b93a' },
    { sw: ['#23202a', '#d0307e'], body: '#23202a', accent: '#cfd6dd', suit: '#23202a', trim: '#cfd6dd', sash: '#d0307e', cape: '#d0307e', fold: '#8f1a52', lining: '#f0c030' },
  ],
  calavera: [
    { sw: ['#1d4a52', '#f39a1e'], coat: '#1d4a52', trim: '#f39a1e', sash: '#c43a7a', crown: '#f39a1e' },
    { sw: ['#f1e6cf', '#7a4fb0'], body: '#f1e6cf', accent: '#7a4fb0', coat: '#f1e6cf', trim: '#7a4fb0', sash: '#2a8f8a', crown: '#8f62c8' },
  ],
};
const SECOND = {}; /* the same heroes in their second colours */
for (const id in WEAR) {
  const [own, two] = WEAR[id], ch = CHAR[id];
  ch.wear = own;
  SECOND[id] = Object.assign(Object.create(ch), { body: two.body, accent: two.accent || ch.accent, wear: two });
}
/* the hero as this fighter is dressed: p.look 1 is the second set */
const dressed = p => (p.look && SECOND[p.c]) || CHAR[p.c];

const MAPLE = [[0, -1], [0.2, -0.6], [0.42, -0.72], [0.34, -0.18], [0.62, -0.42], [0.7, -0.22], [0.98, -0.26], [0.82, 0.06], [0.92, 0.2], [0.4, 0.52], [0.46, 0.74], [0.07, 0.68], [0.07, 1]];
function drawFlag(c, code, x, y, w, h) {
  if (!code) return;
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  const R = (col, rx, ry, rw, rh) => { c.fillStyle = col; c.fillRect(x + rx * w, y + ry * h, rw * w, rh * h); };
  switch (code) {
    case 'jp':
      R('#fff', 0, 0, 1, 1);
      c.fillStyle = '#bc002d'; c.beginPath(); c.arc(x + w / 2, y + h / 2, h * 0.3, 0, TAU); c.fill();
      break;
    case 'sct':
      R('#005eb8', 0, 0, 1, 1);
      c.strokeStyle = '#fff'; c.lineWidth = h * 0.2; c.lineCap = 'butt';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.moveTo(x + w, y); c.lineTo(x, y + h); c.stroke();
      break;
    case 'no':
      R('#ba0c2f', 0, 0, 1, 1); R('#fff', 0.273, 0, 0.182, 1); R('#fff', 0, 0.375, 1, 0.25);
      R('#00205b', 0.318, 0, 0.091, 1); R('#00205b', 0, 0.4375, 1, 0.125);
      break;
    case 'gr':
      for (let i = 0; i < 9; i++) R(i % 2 ? '#fff' : '#0d5eaf', 0, i / 9, 1, 1 / 9 + 0.01);
      R('#0d5eaf', 0, 0, 0.37, 5 / 9); R('#fff', 0.148, 0, 0.074, 5 / 9); R('#fff', 0, 2 / 9, 0.37, 1 / 9);
      break;
    case 'it':
      R('#009246', 0, 0, 0.34, 1); R('#fff', 0.333, 0, 0.34, 1); R('#ce2b37', 0.666, 0, 0.34, 1);
      break;
    case 'eg':
      R('#ce1126', 0, 0, 1, 0.34); R('#fff', 0, 0.333, 1, 0.34); R('#111', 0, 0.666, 1, 0.34);
      c.fillStyle = '#c09300'; c.fillRect(x + w * 0.45, y + h * 0.4, w * 0.1, h * 0.2);
      break;
    case 'ch':
      R('#da291c', 0, 0, 1, 1);
      c.fillStyle = '#fff'; c.fillRect(x + w / 2 - h * 0.1, y + h * 0.2, h * 0.2, h * 0.6); c.fillRect(x + w / 2 - h * 0.3, y + h * 0.4, h * 0.6, h * 0.2);
      break;
    case 'en':
      R('#fff', 0, 0, 1, 1); R('#ce1124', 0.42, 0, 0.16, 1); R('#ce1124', 0, 0.38, 1, 0.24);
      break;
    case 'ca': {
      R('#fff', 0, 0, 1, 1); R('#d80621', 0, 0, 0.25, 1); R('#d80621', 0.75, 0, 0.25, 1);
      const s = h * 0.36, cx = x + w / 2, cy = y + h / 2;
      c.fillStyle = '#d80621'; c.beginPath();
      MAPLE.forEach(([px, py], i) => (i ? c.lineTo(cx + px * s, cy + py * s) : c.moveTo(cx + px * s, cy + py * s)));
      for (let i = MAPLE.length - 1; i >= 0; i--) c.lineTo(cx - MAPLE[i][0] * s, cy + MAPLE[i][1] * s);
      c.closePath(); c.fill();
      break;
    }
    case 'es':
      /* the arms, kept simple: a crown over a quartered shield between two pillars */
      R('#aa151b', 0, 0, 1, 1); R('#f1bf00', 0, 0.25, 1, 0.5);
      R('#aa151b', 0.28, 0.42, 0.13, 0.2); R('#f4f1e8', 0.345, 0.42, 0.065, 0.1); R('#d9a400', 0.28, 0.52, 0.065, 0.1); R('#c98a12', 0.29, 0.34, 0.11, 0.06);
      R('#c9c4b8', 0.235, 0.4, 0.022, 0.24); R('#c9c4b8', 0.433, 0.4, 0.022, 0.24);
      break;
    case 'mx': {
      /* the eagle on its cactus, over half a wreath */
      R('#006847', 0, 0, 0.34, 1); R('#fff', 0.333, 0, 0.34, 1); R('#ce1126', 0.666, 0, 0.34, 1);
      const u = h * 0.2, cx = x + w / 2, cy = y + h / 2, poly = (col, pts) => { c.fillStyle = col; c.beginPath(); for (const [px, py] of pts) c.lineTo(cx + px * u, cy + py * u); c.closePath(); c.fill(); };
      c.strokeStyle = '#2f7a3a'; c.lineWidth = u * 0.26; c.lineCap = 'butt'; c.beginPath(); c.arc(cx, cy + u * 0.1, u * 1.1, 0.35, Math.PI - 0.35); c.stroke();
      poly('#3d8f4a', [[-0.3, 0.45], [0.3, 0.45], [0.2, 0.95], [-0.2, 0.95]]);
      /* facing the pole: raised wing with three feathers, hooked beak, tail, and the snake it holds */
      poly('#5e3616', [[0.0, -0.45], [0.35, -1.35], [0.62, -0.95], [0.98, -1.05], [0.92, -0.62], [1.2, -0.45], [0.75, 0.0], [0.25, 0.15]]);
      poly('#8a5a2c', [[-0.5, -0.95], [-0.2, -1.12], [0.06, -0.92], [0.1, -0.55], [0.42, -0.1], [0.4, 0.2], [0.95, 0.55], [0.3, 0.45], [-0.1, 0.5], [-0.35, 0.1], [-0.28, -0.4], [-0.2, -0.66]]);
      poly('#e0a52a', [[-0.5, -0.98], [-0.22, -0.98], [-0.24, -0.72], [-0.62, -0.62]]);
      c.strokeStyle = '#4f9a3c'; c.lineWidth = u * 0.14; c.beginPath(); c.moveTo(cx - u * 0.5, cy - u * 0.7); c.bezierCurveTo(cx - u * 1.2, cy - u * 0.5, cx - u * 0.5, cy - u * 0.1, cx - u * 0.95, cy + u * 0.2); c.stroke();
      break;
    }
  }
  c.restore();
  c.strokeStyle = 'rgba(31,26,23,0.85)'; c.lineWidth = Math.max(1, h * 0.07); c.strokeRect(x, y, w, h);
}

/* ice skate on the end of a leg: the boot points "toes forward" from the shin, the blade sits under it */
function drawSkate(c, knee, foot, col) {
  let dx = foot.x - knee.x, dy = foot.y - knee.y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  const fx = dy, fy = -dx;
  strokeLine(c, foot.x - fx * 1.5, foot.y - fy * 1.5, foot.x + fx * 7, foot.y + fy * 7, col, 5.4);
  const bx = foot.x + dx * 3.4, by = foot.y + dy * 3.4;
  strokeLine(c, bx - fx * 4.5, by - fy * 4.5, bx + fx * 10, by + fy * 10, '#dfe5ea', 2);
}

/* ----------------------------- the Matador and the Calavera: what they carry and wear ----------------------------- */
const OFF_GEAR = { matador: 'cape', calavera: 'thrower' };
const MARIGOLD = '#f39a1e';
/* a marigold seen from the front: two rings of petals */
function drawMarigold(c, x, y, r, col = MARIGOLD, ink = INK) {
  for (const [k, n, f, w] of [[1, 8, col, 1.6], [0.62, 6, col === MARIGOLD ? '#ffc53d' : '#e2cdf6', 0]]) {
    c.beginPath();
    for (let i = 0; i < n; i++) { const a = i * TAU / n + k, q = r * k * 0.62; c.moveTo(x + Math.cos(a) * q + r * k * 0.42, y + Math.sin(a) * q); c.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, r * k * 0.42, 0, TAU); }
    if (w) { c.strokeStyle = ink; c.lineWidth = Math.min(w, r * 0.4); c.stroke(); }
    c.fillStyle = f; c.fill();
  }
  c.fillStyle = col === MARIGOLD ? '#c8601a' : '#4e2a80'; c.beginPath(); c.arc(x, y, r * 0.2, 0, TAU); c.fill();
}
/* a band of separate flowers from temple to temple. `top` is what rises above it: his dark hair, or the ghost's bare skull */
function flowerCrown(c, col, ink, top, bare) {
  const R = SK.headR, F = [[-11.6, -4.6, 3.1], [-6.8, -9.2, 3.5], [-0.2, -11, 4], [6.4, -9.4, 3.5], [11.4, -5, 3.1]];
  if (!bare) { strokeLine(c, -R + 1, 3, -R - 4, 10, ink, 6.4); strokeLine(c, -R + 1, 3, -R - 4, 10, top, 4.4); }
  c.beginPath(); c.moveTo(-R - (bare ? 0 : 1), bare ? -3 : 4); c.bezierCurveTo(-R - 4, -22, R + 3, -23, R + 0.4, -4.6); c.quadraticCurveTo(4, -9, -4, -7.4);
  if (bare) c.quadraticCurveTo(-8, -6, -R, -3); else { c.quadraticCurveTo(-6.6, -4, -6.4, 3.4); c.lineTo(-R - 1, 4); }
  c.closePath(); c.fillStyle = top; c.fill(); c.strokeStyle = ink; c.lineWidth = bare ? 2 : 1.2; c.stroke();
  c.fillStyle = '#4c9a48';
  for (let i = 0; i < 4; i++) { const [x1, y1] = F[i], [x2, y2] = F[i + 1], a = Math.atan2(y2 - y1, x2 - x1); for (const q of [-1, 1]) { c.beginPath(); c.ellipse((x1 + x2) / 2 + Math.sin(a) * q * 3, (y1 + y2) / 2 - Math.cos(a) * q * 3, 3, 1.5, a + Math.PI / 2, 0, TAU); c.fill(); } }
  F.forEach(([x, y, r], i) => drawMarigold(c, x, y, r, i === 3 ? '#d83a86' : col, ink));
}
/* a face painted as a skull, kind rather than grim: ringed eyes, a small nose, a stitched smile */
function paintSkull(c, ink, ring, shut) {
  c.beginPath(); c.arc(0, 0, SK.headR - 1.4, 0, TAU); c.fillStyle = '#fffdf6'; c.fill();
  for (const [x, r] of [[0.4, 3.5], [7.5, 2.7]]) {
    c.fillStyle = ring; for (let i = 0; i < 8; i++) { const a = i * TAU / 8; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.86, -0.8 + Math.sin(a) * r, 1.25, 0, TAU); c.fill(); }
    c.fillStyle = '#17131a'; c.beginPath(); c.ellipse(x, -0.8, r * 0.8, r * 0.95, 0, 0, TAU); c.fill();
    if (shut) strokeLine(c, x - 1.6, -0.6, x + 1.6, -0.6, '#fffdf6', 1.2);
    else { c.fillStyle = '#fffdf6'; c.beginPath(); c.arc(x + 0.7, -1.1, 0.95, 0, TAU); c.fill(); }
  }
  c.fillStyle = '#17131a'; c.beginPath(); c.moveTo(4.7, 2.1); c.lineTo(6, 4.3); c.lineTo(3.5, 4.3); c.closePath(); c.fill();
  c.strokeStyle = '#17131a'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-3.4, 4.6); c.quadraticCurveTo(3, 8.6, 8.3, 4.8); c.stroke();
  for (const [x, y] of [[-1, 5.8], [1.6, 6.6], [4.2, 6.6], [6.5, 5.8]]) strokeLine(c, x, y - 1.3, x, y + 1.3, '#17131a', 0.9);
}
function drawCandle(c, x, y, lit, now) {
  strokeLine(c, x, y, x, y - 10, INK, 6); strokeLine(c, x, y, x, y - 10, '#fbf1d8', 3.8);
  if (!lit) return;
  const f = Math.sin(now * 0.02 + x) * 0.8;
  c.fillStyle = `rgba(255,190,70,${0.24 * lit})`; c.beginPath(); c.arc(x, y - 17, 13 + f, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(x - 3, y - 14.5); c.quadraticCurveTo(x - 2.6, y - 19, x + f, y - 24); c.quadraticCurveTo(x + 3.4, y - 18, x + 3, y - 14.5); c.quadraticCurveTo(x, y - 11, x - 3, y - 14.5); c.closePath();
  c.fillStyle = '#ffb01f'; c.fill(); c.strokeStyle = '#b8560f'; c.lineWidth = 1; c.stroke();
  c.fillStyle = '#fff3b8'; c.beginPath(); c.arc(x, y - 15, 1.6, 0, TAU); c.fill();
}
/* his hands are busy with a candle (idle, win screen): the club hangs from the sash, the thrower from his back */
function candleOut(p, pose) {
  if (p.c !== 'calavera' || p.rag) return false;
  if (pose.vic) return game.pt >= VICTORY.calavera.candle;
  return !!pose.idl && pose.idl.iw > 0.5 && pose.idl.t > 1000 && pose.idl.t < 4300;
}
/* a long dart: twice an arrow, bright feathers, a point of black glass. (x, y) is the point */
function drawDart(c, a) {
  at(c, a.x, a.y, Math.atan2(a.vy, a.vx), () => {
    c.lineCap = 'round'; c.lineJoin = 'round';
    strokeLine(c, -54, 0, -8, 0, INK, 4.4); strokeLine(c, -54, 0, -8, 0, '#d8ac6a', 2.4);
    shape(c, [[-55, 0], [-50, -5.4], [-38, -5.4], [-42, 0], [-38, 5.4], [-50, 5.4]], MARIGOLD, 1.2); strokeLine(c, -48, -3, -42, -3, '#c43a7a', 1.8); strokeLine(c, -48, 3, -42, 3, '#c43a7a', 1.8);
    strokeLine(c, -13, 0, -9, 0, '#c43a7a', 4);
    shape(c, [[6, 0], [-3, -4.6], [-9, -2.6], [-9, 2.6], [-3, 4.6]], '#1b1d26', 1); strokeLine(c, -5, -1.4, 2, -0.4, '#aebdd4', 1.1);
  });
}
/* the dart-thrower: a wooden lever with a hook at its far end and a loop for the fingers */
function drawThrower(c, x, y, ang, ink, dart) {
  const hx = x + Math.cos(ang) * 29, hy = y + Math.sin(ang) * 29;
  if (dart) {
    /* the butt of the dart sits on the hook and the fingers steady the shaft */
    const d = Math.cos(ang) < -0.6 ? Math.atan2(y - 4 - hy, x - hx) : -0.1, cd = Math.cos(d), sd = Math.sin(d);
    drawDart(c, { x: hx + cd * 56, y: hy + sd * 56 - 2, vx: cd, vy: sd });
  }
  at(c, x, y, ang, () => {
    strokeLine(c, -5, 0, 29, 0, ink, 5.6); strokeLine(c, -5, 0, 29, 0, '#9c6432', 3.4);
    strokeLine(c, 8, 0, 12, 0, MARIGOLD, 3.6); strokeLine(c, 15, 0, 17, 0, '#2a8f8a', 3.6);
    strokeLine(c, 28, 0, 30, 5, ink, 3.6); strokeLine(c, 28, 0, 29.6, 4.4, '#f1e6cf', 1.8);
    c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.arc(2, 3.4, 2.8, 0, TAU); c.stroke();
  });
}
/* 0 = folded over the stick, 1 = held open. Wide open on the ground in front of him always means the bait, so otherwise it hangs half folded */
const capeSpread = (p, pose) => Math.max(0.28, capeFlare(p, pose));
function capeFlare(p, pose) {
  if (pose.vic || (p.st === ST.GRAB && sceneOf(p))) return 1;
  if (pose.idl && p.st !== ST.ATK) return 0.45 * pose.idl.iw * part01(pose.idl.t, 1200, 1500) * (1 - part01(pose.idl.t, 3500, 4100));
  if (p.st !== ST.ATK || p.af < 0) return 0;
  const mv = moveOf(p), C = mv.cape;
  if (C) return p.af >= C.ans ? 1 - part01(p.af, C.turn, C.cut + 3) : ease01(part01(p.af, 1, C.on - 1)) * (1 - part01(p.af, C.off, C.off + 5));
  return p.mv === 's' ? ease01(part01(p.af, 0, 6)) * (1 - part01(p.af, mv.total - 8, mv.total)) : mv.sail ? ease01(part01(p.af, 4, 12)) * (1 - part01(p.af, mv.land, mv.land + 6)) : 0;
}
/* his cape is over this fighter's head */
function veiled(p) {
  const q = game && game.players.length === 2 && game.players[p.idx] === p && p.st === ST.HELD ? game.players[1 - p.idx] : null, S = q && q.c === 'matador' && q.st === ST.GRAB ? sceneOf(q) : null;
  return !!S && !!S.veil && q.gt >= S.veil[0] + 4 && q.gt <= S.veil[1];
}
/* the red cape on its stick. It hangs from the stick, trails behind the hand and never goes through the sand */
function drawMuleta(c, p, x, y, ang, wear, now, ink, floor, open = 1) {
  /* the cloth follows a little later than the hand */
  const L = p.cloth && now - p.cloth.now < 250 && now >= p.cloth.now ? p.cloth : { x, y, now }, k = 1 - Math.pow(0.82, (now - L.now) / 16);
  L.x += (x - L.x) * k; L.y += (y - L.y) * k; L.now = now; p.cloth = L;
  const soft = mix(0.4, 1, open), lx = (clamp((L.x - x) * 1.1, -34, 34) - clamp(p.vx * p.f, -6, 8) * 1.6) * soft, ly = clamp((L.y - y) * 0.6, -26, 10) * soft - Math.abs(lx) * 0.28, off = mix(12, 3, open), wide = mix(17, 43, open), long = mix(28, 70, open), ca = Math.cos(ang), sa = Math.sin(ang), n = 6, dir = ca < 0 ? -1 : 1;
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const q = i / n, d = off + q * wide, tx = x + ca * d, ty = y + sa * d;
    let bx = tx + lx + (q - 0.4) * 36 * open * dir + Math.sin(now * 0.004 + i * 0.9) * 1.6 * open, by = ty + long + ly + (i % 2 ? 2.4 * open : 0) - q * 4;
    const over = Math.max(0, by - floor); by -= over; bx += over * (q - 0.3) * 0.5 * dir;
    top.push([tx, ty]); bot.push([bx, by]);
  }
  /* the yellow lining shows along the far edge */
  const [ex, ey] = top[n], [fx1, fy1] = bot[n];
  c.beginPath(); c.moveTo(ex, ey); c.quadraticCurveTo(ex + lx * 0.3 + 8 * dir, (ey + fy1) / 2, fx1 + 6 * dir, fy1 - 4); c.lineTo(fx1 - 4 * dir, fy1); c.closePath(); c.fillStyle = wear.lining; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke();
  c.beginPath(); c.moveTo(top[0][0], top[0][1]); c.lineTo(ex, ey);
  c.quadraticCurveTo(ex + lx * 0.2 + 3 * dir, (ey + fy1) / 2, fx1, fy1);
  for (let i = n - 1; i >= 0; i--) c.quadraticCurveTo((bot[i][0] + bot[i + 1][0]) / 2, Math.min(floor, (bot[i][1] + bot[i + 1][1]) / 2 + 2.4), bot[i][0], bot[i][1]);
  c.quadraticCurveTo(top[0][0] + lx * 0.2 - 3 * dir, (top[0][1] + bot[0][1]) / 2, top[0][0], top[0][1]); c.closePath();
  c.fillStyle = wear.cape; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.6; c.stroke();
  c.strokeStyle = wear.fold; c.lineWidth = 2;
  for (const i of open > 0.5 ? [1, 3, 5] : [2, 4]) { const [ax, ay] = top[i], [bx, by] = bot[i]; c.beginPath(); c.moveTo(mix(ax, bx, 0.14), mix(ay, by, 0.14)); c.quadraticCurveTo(ax + lx * 0.25, (ay + by) / 2, mix(ax, bx, 0.9), mix(ay, by, 0.9)); c.stroke(); }
  strokeLine(c, x - ca * 6, y - sa * 6, x + ca * 47, y + sa * 47, ink, 4.4); strokeLine(c, x - ca * 6, y - sa * 6, x + ca * 47, y + sa * 47, '#c8985a', 2.4);
}
/* the cape thrown over somebody's head, seen from the Matador's side */
function drawVeil(c, p, q, now) {
  const S = sceneOf(p), t = p.gt;
  if (!S || !inSpan(S.veil, t) || q.st !== ST.HELD) return;
  const k = ease01(part01(t, S.veil[0], S.veil[0] + 7)), sw = Math.sin(t * 0.3) * 3, { x, y } = bodyPoint(q, computePose(q, now), 'hd'), wear = dressed(p).wear, ink = INK;
  c.lineCap = 'round'; c.lineJoin = 'round';
  const h = 74 * k, w = 24 + 6 * k;
  c.beginPath(); c.moveTo(x - 19, y - 4); c.quadraticCurveTo(x, y - 34, x + 19, y - 4); c.quadraticCurveTo(x + w - 2, y + h * 0.4, x + w + sw, y + h);
  for (let i = 1; i <= 4; i++) c.quadraticCurveTo(x + w + sw - (i - 0.5) * w / 2, y + h + 5, x + w + sw - i * w / 2, y + h - (i % 2) * 2);
  c.quadraticCurveTo(x - w + 2, y + h * 0.4, x - 19, y - 4); c.closePath();
  c.fillStyle = wear.cape; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.8; c.stroke();
  c.strokeStyle = wear.fold; c.lineWidth = 2; c.beginPath();
  for (const q of [-0.5, 0.1, 0.6]) { c.moveTo(x + q * 12, y - 4); c.quadraticCurveTo(x + q * 18, y + h * 0.5, x + q * w * 1.3 + sw, y + h - 5); } c.stroke();
}
/* what the off hand carries. Drawn before the arm */
function drawOffGear(c, ch, p, pose, now, ink, amv, gone) {
  const { oh } = pose, vic = pose.vic, V = VICTORY[ch.id], S = p.st === ST.GRAB ? sceneOf(p) : null, t = p.gt;
  if (gone) return;
  if (ch.id === 'matador') {
    const rag = p.st === ST.KO && p.rag, floor = rag ? GROUND + 2 : p.ry != null && p.ry > 200 ? GROUND - p.ry + 1 : p.ry != null ? 1 - p.ry : 1;
    if (S && S.veil && inSpan(S.veil, t)) return;
    if (!vic || game.pt < V.cloak) { drawMuleta(c, p, oh.x, oh.y, pose.ow, ch.wear, now, ink, floor, rag ? 0 : capeSpread(p, pose)); return; }
    /* a rose comes down from the stands into his hand */
    const k = part01(game.pt, V.rose - 34, V.rose);
    if (k > 0) at(c, oh.x + (1 - k) * 130, oh.y - 3 - Math.sin((1 - k) * 1.9) * 120, k < 1 ? k * 9 : -0.5, () => {
      c.scale(1.25, 1.25);
      strokeLine(c, 0, 8, 0, -8, INK, 3.2); strokeLine(c, 0, 8, 0, -8, '#3d8f4a', 1.8); blob(c, 3.6, 1, 3.4, 1.7, '#3d8f4a', 0.9, -0.5);
      blob(c, 0, -11, 4.8, 4.6, '#d0202c', 1.2); c.strokeStyle = '#8e1219'; c.lineWidth = 1.1; c.beginPath(); c.arc(0, -11, 2.2, 0.4, 4.6); c.stroke();
    });
    return;
  }
  if (vic || candleOut(p, pose) || (pose.scn && pose.scn.away)) return; /* on his back */
  drawThrower(c, oh.x, oh.y, pose.ow, ink, !!amv && amv.fire != null && p.af > 4 && p.af < fireFrames(amv)[0]);
}
/* sleeves: the near arm has the gold shoulder on top */
function drawSleeve(c, ch, a, b, e, ink, near) {
  const w = ch.wear, end = { x: mix(b.x, e.x, 0.62), y: mix(b.y, e.y, 0.62) }, col = ch.id === 'matador' ? w.suit : w.coat;
  limb(c, a, b, end, ink, near ? 7.4 : 6.6); limb(c, a, b, end, col, near ? 4.8 : 4.2);
  strokeLine(c, mix(b.x, e.x, 0.56), mix(b.y, e.y, 0.56), end.x, end.y, w.trim, near ? 5 : 4.4);
  if (ch.id !== 'matador' || !near) return;
  /* a little down the arm and never above the shoulder, so it stays off his face */
  const turn = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
  at(c, mix(a.x, b.x, 0.2), a.y + Math.max(3.4, (b.y - a.y) * 0.32), clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.6, 0.6), () => {
    c.beginPath(); c.ellipse(0, 0, 5.6, 3.8, 0, 0, TAU); c.fillStyle = w.trim; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
    for (const x of [-3.4, 0, 3.4]) { strokeLine(c, x, 3, x, 6, ink, 2.8); strokeLine(c, x, 3, x, 5.7, w.trim, 1.6); }
  });
}
/* the Matador's breeches, pink stockings and slippers; the Calavera's wide trousers and sandals */
function drawTrouser(c, ch, hip, knee, foot, ink, far) {
  const w = ch.wear, n = far ? 0.9 : 1, toe = () => { let dx = foot.x - knee.x, dy = foot.y - knee.y; const d = Math.hypot(dx, dy) || 1; return [dy / d, -dx / d]; }, [tx, ty] = toe();
  if (ch.id === 'matador') {
    const k = { x: mix(knee.x, foot.x, 0.12), y: mix(knee.y, foot.y, 0.12) };
    strokeLine(c, knee.x, knee.y, foot.x, foot.y, ink, 6.4 * n); strokeLine(c, knee.x, knee.y, foot.x, foot.y, far ? '#d984a4' : '#f2a3bf', 3.9 * n);
    limb(c, hip, knee, k, ink, 8.4 * n); limb(c, hip, knee, k, w.suit, 5.8 * n); limb(c, hip, knee, k, w.trim, 1.5);
    strokeLine(c, foot.x - tx, foot.y - ty, foot.x + tx * 6, foot.y + ty * 6, ink, 4.6);
    return;
  }
  const k = { x: mix(knee.x, foot.x, 0.66), y: mix(knee.y, foot.y, 0.66) }, q = { x: mix(knee.x, foot.x, 0.58), y: mix(knee.y, foot.y, 0.58) };
  limb(c, hip, knee, k, ink, 8.4 * n); limb(c, hip, knee, k, far ? '#ddd2bb' : '#f7f0df', 5.8 * n);
  strokeLine(c, q.x, q.y, k.x, k.y, w.trim, 5.8 * n);
  strokeLine(c, foot.x - tx, foot.y - ty, foot.x + tx * 6, foot.y + ty * 6, '#7a4a26', 3.6);
}
/* behind the body: the cape worn as a cloak on the win screen; the spare darts, and the ghost when it stands with him */
function drawNewBack(c, ch, p, pose, now, ink) {
  const { hip, sh } = pose, w = ch.wear, vic = pose.vic;
  if (ch.id === 'matador') {
    if (!vic || game.pt < VICTORY.matador.cloak) return;
    const y1 = Math.min(0, hip.y + 24), s = Math.sin(now * 0.003) * 2;
    c.beginPath(); c.moveTo(sh.x + 7, sh.y - 3); c.quadraticCurveTo(sh.x - 12, sh.y - 6, sh.x - 15, sh.y + 14); c.quadraticCurveTo(hip.x - 22, hip.y, hip.x - 32 + s, y1); c.quadraticCurveTo(hip.x - 14, y1 + 3, hip.x + 2, y1 - 2); c.lineTo(sh.x + 5, sh.y + 8); c.closePath();
    c.fillStyle = w.cape; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.6; c.stroke();
    c.strokeStyle = w.fold; c.lineWidth = 2; c.beginPath(); c.moveTo(sh.x - 8, sh.y + 8); c.quadraticCurveTo(hip.x - 14, hip.y - 4, hip.x - 20 + s, y1 - 3); c.moveTo(sh.x - 3, sh.y + 10); c.quadraticCurveTo(hip.x - 7, hip.y, hip.x - 9, y1 - 3); c.stroke();
    strokeLine(c, hip.x - 30 + s, y1 - 1, hip.x - 2, y1 - 1, w.lining, 2.2);
    return;
  }
  if (vic && game.pt > VICTORY.calavera.ghost) {
    const g = ghostActor(0), a = ease01(part01(game.pt, VICTORY.calavera.ghost, VICTORY.calavera.ghost + 20));
    g.f = 1; g.idx = p.idx; drawGhost(c, g, now, -48, 0, a, a, 'bow2');
  }
  const G = p.st === ST.ATK && p.af >= 0 && !(game && game.players[p.idx] === p) ? moveOf(p).ghost : null;
  if (G && p.af >= G.f) {
    /* on a hero plate in the menu: it rises beside him and falls into petals again */
    const g = ghostActor(0), t = p.af - G.f, up = Math.min(part01(t, 0, 10), 1 - part01(t, 52, 64)), H = CHAR.calavera.special.hop, q = p.af - H[0];
    g.f = 1; g.idx = p.idx; drawGhost(c, g, now, 46, Math.max(0, H[1] * q - 0.4 * q * q), up, up); /* its feet stay on the sand while he hops */
  }
  const A = p.st === ST.ATK && p.af >= 0 ? moveOf(p) : null, petal = (i, x, y, a) => { c.save(); c.globalAlpha *= a; c.translate(x, y); c.rotate(i * 1.7); c.beginPath(); c.ellipse(0, 0, 3.4, 1.9, 0, 0, TAU); c.fillStyle = i % 3 ? MARIGOLD : '#ffd24a'; c.fill(); c.strokeStyle = 'rgba(150,70,10,0.6)'; c.lineWidth = 0.8; c.stroke(); c.restore(); };
  if (A && A.shed && p.af >= A.shed) { const k = part01(p.af, A.shed, A.total); for (let i = 0; i < 9; i++) petal(i + k * 2, 18 + 34 * Math.min(1, k * 3) + (i * 13 % 34) - 17, Math.min(0, -70 + i * 7 + k * 90), 1 - k * k); }
  /* he walks down the road himself, so it slips back under him as he goes */
  if (A && A.road && p.af >= A.road) { const a = 1 - part01(p.af, A.red + 10, A.red + 24); for (let i = 0; i < 22; i++) { const k = part01(p.af, A.road + i * 0.4, A.road + 5 + i * 0.4); if (k > 0) petal(i, 30 + i * 6 - 70 * part01(p.af, A.drive[0], A.red), 2 + (i * 7 % 5) - (1 - k) * 26, a * k); } }
  if (p.st === ST.KO && p.rag && p.rag.bare) return;
  c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y) - 0.3);
  for (let i = 0; i < 3; i++) { strokeLine(c, -9 + i * 2, 12, -10.5 + i * 3.4, -4 - (i % 2) * 4, '#8a6230', 1.6); strokeLine(c, -10 + i * 3, 1, -10.5 + i * 3.4, -5 - (i % 2) * 4, i === 1 ? '#c43a7a' : MARIGOLD, 3.2); }
  c.fillStyle = '#b98a50'; c.beginPath(); c.roundRect(-11, 10, 8, 24, 2.4); c.fill(); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke(); strokeLine(c, -11, 16, -3, 16, '#2a8f8a', 2); strokeLine(c, -11, 28, -3, 28, w.sash, 2);
  c.restore();
  if (!pose.drop && (vic || candleOut(p, pose) || (pose.scn && pose.scn.away))) drawThrower(c, sh.x - 4, sh.y + 22, -1.95 + pose.lean, ink);
}

/* ----------------------------- the ghost -----------------------------
 * His own outline as a glowing marigold skeleton, smiling, with the same crown and club.
 *   drawGhost(c, p, now, x, y, alpha, rise, act)
 * p is any fighter whose c is 'calavera' (its pose, f, af and mv are used, nothing else). x, y: where its feet are.
 * rise 0 to 1: how far it has come out of the petals; run it back down to 0 to let it fall apart.
 * act: a pose for the scenes ('dance', 'bow', 'bow2', 'bread', 'guitar'). Without one it stands or strikes like a fighter. */
const ghosts = [];
const ghostActor = i => ghosts[i] || (ghosts[i] = makePlayer(0, 'calavera'));
const GHOST_ACT = {
  /* main hand, off hand, lean */
  dance: [34, -2, 30, 12, 0.02], bow: [10, 12, -14, 26, 0.6], bread: [28, 8, 26, 12, 0.04], guitar: [16, 18, 26, -2, -0.06],
};
function petalBurst(x, y, n) {
  for (let i = 0; i < n; i++) fx.parts.push({ x: x + (Math.random() - 0.5) * 34, y: y + (Math.random() - 0.5) * 80, vx: (Math.random() - 0.5) * 6, vy: -1 - Math.random() * 3.5, r: 2.4 + Math.random() * 2.4, life: 34, max: 34, col: i % 3 ? 'rgba(243,154,30,' : 'rgba(255,210,74,', g: 0.12 });
}
function drawGhost(c, p, now, x, y, alpha = 1, rise = 1, act) {
  if (alpha <= 0) return;
  const pose = computePose(p, act === 'bow2' ? 0 : now), A = GHOST_ACT[act], t = now * 0.004;
  if (A) {
    const { hip } = pose, sh = { x: hip.x + Math.sin(A[4]) * SK.torso, y: hip.y - Math.cos(A[4]) * SK.torso }, m = ik(sh.x, sh.y, sh.x + A[0], sh.y + A[1], SK.upper, SK.fore, 1), o = ik(sh.x, sh.y, sh.x + A[2], sh.y + A[3], SK.upper, SK.fore, 1);
    Object.assign(pose, { sh, hd: { x: sh.x + Math.sin(A[4] * 1.1) * 16, y: sh.y - Math.cos(A[4] * 1.1) * 16 }, me: { x: m.ex, y: m.ey }, mh: { x: m.hx, y: m.hy }, oe: { x: o.ex, y: o.ey }, oh: { x: o.hx, y: o.hy } });
  }
  else {
    /* it has no dart-thrower: the free hand hangs loose, unless the blow takes both. In the win scene both hands do */
    const low = (e, h, x) => { const r = ik(pose.sh.x, pose.sh.y, pose.sh.x + x, pose.sh.y + 28, SK.upper, SK.fore, 1); pose[e] = { x: r.ex, y: r.ey }; pose[h] = { x: r.hx, y: r.hy }; };
    if (act === 'bow2' || !(p.af >= 0 && (p.mv === 'c3' || p.mv === 'n3'))) low('oe', 'oh', -14);
    if (act === 'bow2') low('me', 'mh', 12);
  }
  const { hip, sh, hd } = pose, BONE = '#fff0b8', EDGE = '#b8560f', limbs = [[sh, pose.oe, pose.oh], [hip, pose.kb, pose.fb], [hip, pose.kf, pose.ff], [sh, pose.me, pose.mh]];
  c.save(); c.translate(x, y); c.scale(p.f, 1); c.globalAlpha *= alpha; c.lineCap = 'round'; c.lineJoin = 'round';
  c.save();
  if (rise < 1) { c.beginPath(); c.rect(-200, -220, 400, 224); c.clip(); c.translate(0, (1 - rise) * 60); }
  /* the glow: the whole outline, wide and soft, in two layers. It breathes like a candle */
  for (const [w, a] of [[26, 0.16], [15, 0.3]]) {
    c.strokeStyle = `rgba(255,158,32,${a})`; c.lineWidth = w + Math.sin(t) * 2; c.beginPath();
    for (const [a1, b1, e1] of limbs) { c.moveTo(a1.x, a1.y); c.lineTo(b1.x, b1.y); c.lineTo(e1.x, e1.y); }
    c.moveTo(hip.x, hip.y); c.lineTo(sh.x, sh.y); c.lineTo(hd.x, hd.y); c.stroke();
  }
  const bone = (a, b, w = 3) => { for (const [col, q] of [[EDGE, 2.4], [BONE, 0]]) { strokeLine(c, a.x, a.y, b.x, b.y, col, w + q); c.fillStyle = col; for (const e of [a, b]) { c.beginPath(); c.arc(e.x, e.y, (w + q) * 0.78, 0, TAU); c.fill(); } } };
  for (const [a, b, e] of limbs.slice(0, 3)) { bone(a, b); bone(b, e); }
  /* spine, ribs, the open bow of the hips */
  at(c, sh.x, sh.y, Math.atan2(sh.x - hip.x, hip.y - sh.y), () => {
    strokeLine(c, 0, 0, 0, 38, EDGE, 5); strokeLine(c, 0, 0, 0, 38, BONE, 2.6);
    for (const [col, w] of [[EDGE, 4], [BONE, 2]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const [ry, rw] of [[5, 8], [11, 8.6], [17, 7.6], [23, 5.6]]) { c.moveTo(-rw, ry + 2.6); c.quadraticCurveTo(0, ry - 4, rw, ry + 2.6); } c.stroke(); }
    for (const [col, w] of [[EDGE, 4], [BONE, 2.2]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-8.4, 31.5); c.quadraticCurveTo(-10, 39, -4.6, 40.6); c.quadraticCurveTo(0, 37, 4.6, 40.6); c.quadraticCurveTo(10, 39, 8.4, 31.5); c.stroke(); }
  });
  if (!A && act !== 'bow2') drawWeapon(c, 'macana', pose.mh.x, pose.mh.y, pose.w, 1, now, EDGE, 0);
  if (act === 'bread') { blob(c, pose.mh.x + 4, pose.mh.y - 5, 9, 5.4, '#d99a4e', 1.4); strokeLine(c, pose.mh.x - 1, pose.mh.y - 7, pose.mh.x + 9, pose.mh.y - 4, '#f6d9a0', 2); }
  if (act === 'guitar') at(c, sh.x + 8, sh.y + 22, -0.5, () => { strokeLine(c, 8, 0, 34, 0, INK, 5); strokeLine(c, 8, 0, 34, 0, '#7a4a26', 3); blob(c, -3, 0, 10, 8.4, '#d08a3c', 1.5); blob(c, 8, 0, 7, 6, '#d08a3c', 1.5); blob(c, 4, 0, 5, 5.4, '#d08a3c', 0); blob(c, 4, 0, 2.6, 2.6, INK, 0); strokeLine(c, -8, 0, 32, 0, '#fff0b8', 0.8); });
  bone(sh, pose.me); bone(pose.me, pose.mh);
  bone(sh, { x: mix(sh.x, hd.x, 0.5), y: mix(sh.y, hd.y, 0.5) }, 2.4);
  c.save(); c.translate(hd.x, hd.y); c.rotate(pose.lean * 0.4);
  c.beginPath(); c.arc(0, 0, SK.headR, 0, TAU); c.fillStyle = BONE; c.fill(); c.strokeStyle = EDGE; c.lineWidth = 2.4; c.stroke();
  paintSkull(c, EDGE, MARIGOLD); flowerCrown(c, MARIGOLD, EDGE, BONE, true);
  c.restore(); c.restore();
  /* petals drift up round it; while it forms or falls apart they are nearly all there is */
  const n = rise < 1 ? 22 : 7;
  for (let i = 0; i < n; i++) {
    const q = (t * 0.1 + i * 0.381) % 1, px = Math.sin(i * 2.4 + q * 4) * (16 + (i % 4) * 8), py = -q * (rise < 1 ? 130 : 110);
    c.save(); c.translate(px, py); c.rotate(i + q * 6); c.globalAlpha *= Math.min(1, q * 8, (1 - q) * 3); c.beginPath(); c.ellipse(0, 0, 4, 2.2, 0, 0, TAU); c.fillStyle = i % 3 ? MARIGOLD : '#ffd24a'; c.fill(); c.strokeStyle = 'rgba(150,70,10,0.6)'; c.lineWidth = 0.8; c.stroke(); c.restore();
  }
  c.restore();
}

/* the ghost in a fight: out of the petals, at work, and back into them */
function drawLiveGhost(c, G, now) {
  if (G.gs === 4 && G.gt > 10) return;
  const up = G.gs === 0 ? part01(G.gt, 0, GHOST.rise) : G.gs === 4 ? 1 - part01(G.gt, 0, 10) : G.gs === 5 ? 1 - part01(G.gt, G.hp > 0 ? 8 : 0, GHOST.fade) : 1;
  c.fillStyle = `rgba(243,154,30,${0.26 * up})`; c.beginPath(); c.ellipse(G.rx, GROUND + 3, 36, 8, 0, 0, TAU); c.fill();
  /* struck: it shakes. Done: it bows */
  drawGhost(c, G, now, G.rx + (G.gs === 3 ? Math.sin(G.gt * 2.2) * 4 * Math.max(0, 1 - G.gt / 14) : 0), GROUND, G.gs === 3 && G.gt < 4 ? 0.6 : up, up, G.gs === 5 && G.hp > 0 ? 'bow' : undefined);
}
/* its health, over its head and a little behind, clear of the marker of its blow: 20 and counting down */
function drawGhostBar(c, p) {
  const G = p.gho;
  if (G.gs > 3) return;
  const w = 64, x = clamp(G.rx - G.f * 18, 44, W - 44) - w / 2, y = GROUND - 166, f = clamp(G.hp / GHOST.hp, 0, 1);
  c.save();
  c.fillStyle = INK; c.fillRect(x - 3, y - 3, w + 6, 14); c.fillStyle = '#5a4630'; c.fillRect(x, y, w, 8); c.fillStyle = MARIGOLD; c.fillRect(x, y, w * f, 8);
  c.font = `800 17px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = INK;
  const n = String(Math.ceil(G.hp)); c.strokeText(n, x + w / 2, y - 12); c.fillStyle = '#ffd98a'; c.fillText(n, x + w / 2, y - 12);
  /* the first matches against him, and the Easy CPU: what to do about it */
  if (p.idx !== game.me && !game.trailer && game.players[1 - p.idx].g && G.left > GHOST.life - 120 && ((easyHelp() && p.idx === 1) || ghostNew())) { c.lineWidth = 6; c.strokeText('JUMP OVER IT', x + w / 2, y - 58); c.fillStyle = AMBER_WORD; c.fillText('JUMP OVER IT', x + w / 2, y - 58); }
  c.restore();
}

/* things worn on the back, drawn before the body: cape, quiver */
function drawBackGear(c, ch, p, pose, now, ink) {
  if (pose.scn && pose.scn.back) {
    /* long weapons and the bow are slung across the back when an execution needs both hands */
    const wid = weaponId(p), mx = (pose.sh.x + pose.hip.x) / 2 - 5, my = (pose.sh.y + pose.hip.y) / 2;
    drawWeapon(c, wid, mx, my, (wid === 'longbow' ? -1.2 : -2.15) + pose.lean, p.ws, now, ink, wid === 'longbow' ? 0 : 16);
  }
  if (((pose.vic && pose.vic.hide) || (pose.scn && pose.scn.away)) && weaponId(p) === 'twin') {
    /* blades put away: two lacquered scabbards cross his back, the hilts stand up behind the shoulders */
    for (const [dx, dy, ang] of [[-5, 2, 2.05], [-1, 3, 2.4]]) {
      drawWeapon(c, 'twin', pose.sh.x + dx, pose.sh.y + dy, ang, p.ws, now, ink);
      c.save(); c.translate(pose.sh.x + dx, pose.sh.y + dy); c.rotate(ang); c.scale(p.ws, p.ws);
      c.fillStyle = '#23262c'; c.strokeStyle = ink; c.lineWidth = 1;
      c.beginPath(); c.roundRect(2.2, -3, 37, 6, 2.4); c.fill(); c.stroke();
      c.fillStyle = '#b3261e'; c.fillRect(8, -3, 3, 6);
      c.restore();
    }
  }
  if (ch.id === 'caocao') drawCape(c, p, pose, now);
  if (ch.id === 'matador' || ch.id === 'calavera') drawNewBack(c, ch, p, pose, now, ink);
  if (ch.id === 'huangzhong') {
    const { hip, sh } = pose;
    c.save(); c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y) + 0.38);
    for (let i = 0; i < 3; i++) {
      strokeLine(c, -8.6 + i * 1.6, -3, -9.4 + i * 2.4, -12, '#5a4630', 1.3);
      strokeLine(c, -9.4 + i * 2.4, -12, -9.8 + i * 2.6, -15.5, i === 1 ? '#f4f4f0' : '#b3261e', 2.6);
    }
    c.fillStyle = '#6b4a2a'; c.beginPath(); c.roundRect(-10.5, -4, 6, 27, 2); c.fill();
    c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
    strokeLine(c, -10.5, 2, -4.5, 2, '#c9a227', 1.4);
    c.restore();
  }
}

/* clothes and armour over the torso line. The torso frame follows the body: (0,0) is the shoulder,
 * +y runs down the spine to the hip (40 away), +x points forward. Skirts hang from the hip along the thighs. */
function drawOutfit(c, ch, p, pose, now, ink) {
  const { hip, sh } = pose, id = ch.id, wear = ch.wear;
  if (ch.soldier || !CHAR[id] || !NATION[id]) return;
  const steel = '#aab1ba', gold = '#d9ae3c';
  const drag = clamp(p.vx * p.f, -4, 8), fl = Math.sin(now * 0.012 + p.idx) * 2;
  const outline = w => { c.strokeStyle = ink; c.lineWidth = w; c.stroke(); };
  const skirt = (len, w0, w1, fill, deco) => {
    let dx = (pose.kf.x + pose.kb.x) / 2 - hip.x, dy = (pose.kf.y + pose.kb.y) / 2 - hip.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) { dx = 0; dy = 1; } else { dx /= d; dy /= d; }
    c.save(); c.translate(hip.x, hip.y); c.rotate(Math.atan2(dy, dx) - Math.PI / 2 + (pose.idl ? pose.idl.skirt : 0));
    c.beginPath(); c.moveTo(-w0, -3); c.lineTo(w0, -3); c.lineTo(w1, len); c.lineTo(-w1, len); c.closePath();
    c.fillStyle = fill; c.fill(); outline(1.4);
    if (deco) { c.save(); c.clip(); deco(len, w1); c.restore(); }
    c.restore();
  };
  const lines = (col, w, pts) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const [a, b, d, e] of pts) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke(); };

  switch (id) {
    case 'guanyu':
      skirt(23, 6.5, 11.5, wear.kilt, (len, w) => {
        lines(wear.band, 2.2, [[-w, 6, w, 6], [-w, 14, w, 14], [-w, 22, w, 22]]);
        lines(wear.line, 1.1, [[-7, -3, -9, len], [-2.2, -3, -3, len], [2.4, -3, 3.2, len], [7, -3, 9, len], [-w, 10, w, 10], [-w, 18, w, 18]]);
      });
      break;
    case 'drunkfei':
      skirt(19, 6.5, 10.5, wear.chiton, (len, w) => { lines(wear.hem, 2, [[-w, len - 3.4, w, len - 3.4]]); lines('rgba(31,26,23,0.25)', 1, [[-3, 0, -4.5, len], [2, 0, 3, len]]); });
      break;
    case 'caocao':
      skirt(15, 6.5, 9.5, wear.tunic, (len, w) => {
        lines('rgba(31,26,23,0.55)', 1, [[-6, -3, -7, len], [-3, -3, -3.5, len], [0, -3, 0, len], [3, -3, 3.5, len], [6, -3, 7, len]]);
        lines(gold, 2, [[-w, len - 2, w, len - 2]]);
      });
      break;
    case 'zhaoyun':
      skirt(18, 6.5, 10.5, wear.kilt, (len, w) => {
        c.fillStyle = gold; c.beginPath(); c.moveTo(0.5, -3); c.lineTo(5.5, -3); c.lineTo(8, len); c.lineTo(1.5, len); c.closePath(); c.fill();
        lines(ch.accent, 1.6, [[2.6, -3, 4.6, len], [-w, len - 2.6, w, len - 2.6]]);
      });
      break;
  }

  c.save();
  c.translate(sh.x, sh.y); c.rotate(Math.atan2(sh.x - hip.x, hip.y - sh.y));
  switch (id) {
    case 'liubei':
      /* chest strap, red sash with a loose end */
      lines('rgba(10,12,20,0.55)', 1.8, [[-3, 4, 3.2, 28]]);
      lines(ch.accent, 3.6, [[-5, 34.5, 5, 33.5]]);
      c.strokeStyle = ch.accent; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(-4, 34); c.quadraticCurveTo(-11, 39 + fl, -14 - drag, 47 + fl); c.stroke();
      break;
    case 'guanyu':
      /* tartan sash from the shoulder, belt with a round buckle */
      lines(wear.sash, 3.4, [[-3, 3, 3.6, 33]]); lines(wear.sashLine, 1, [[-3, 3, 3.6, 33]]);
      lines('#3a2a1c', 3.2, [[-5, 35, 5, 34.4]]);
      c.fillStyle = gold; c.beginPath(); c.arc(1.5, 34.8, 2.2, 0, TAU); c.fill();
      break;
    case 'zhangfei':
      /* rowing harness over a plain shirt, leather belt */
      lines(wear.strap, 2.6, [[-3.6, 3, 3.4, 31], [3.4, 3, -3.4, 31]]);
      lines(wear.strap, 2.8, [[-5, 15.5, 5, 15]]);
      c.fillStyle = '#c9a227'; c.beginPath(); c.arc(0, 16, 2.1, 0, TAU); c.fill(); outline(0.8);
      lines('#3a2a1c', 3.6, [[-5, 34.5, 5, 33.8]]);
      c.fillStyle = gold; c.beginPath(); c.arc(1.2, 34.2, 2.3, 0, TAU); c.fill();
      break;
    case 'drunkfei': {
      /* blue sash, rope belt, an amphora swinging at the hip */
      lines(ch.accent, 2.8, [[-3, 2.5, 3.4, 24]]);
      lines('#8a6a3c', 2.6, [[-5, 33.5, 5, 32.8]]);
      const jm = p.af >= 0 && p.st === ST.ATK ? moveOf(p) : null;
      if ((jm && (jm.jar || jm.toss)) || (fx.xs && fx.xs.p === p && fx.xs.S.jug)) break; /* the jar is in his hands, or broken */
      const sw = Math.sin(now * 0.015 + p.idx) * 2;
      c.fillStyle = '#b5643a';
      c.beginPath(); c.ellipse(-13, 45 + sw, 5.6, 7.4, 0.2, 0, TAU); c.fill(); outline(1.3);
      c.beginPath(); c.rect(-15.2, 35.6 + sw, 4.6, 4.2); c.fill(); outline(1.1);
      lines('#2a1a14', 1.6, [[-17.6, 44 + sw, -8.4, 46 + sw]]);
      lines('#8a6a3c', 1.2, [[-5, 33.4, -13, 36 + sw]]);
      break;
    }
    case 'caocao':
      /* banded armour, shoulder plates, gold belt */
      c.fillStyle = steel;
      for (let y = 7; y <= 31; y += 6) { c.beginPath(); c.rect(-4.3, y - 2.5, 8.6, 5); c.fill(); outline(0.9); }
      c.beginPath(); c.ellipse(0, 2.5, 9, 5, 0, Math.PI, 0); c.closePath(); c.fill(); outline(1.2);
      lines(gold, 3, [[-5, 35.6, 5, 35]]);
      break;
    case 'zhaoyun':
      /* broad gold collar, turquoise belt */
      c.fillStyle = gold; c.beginPath(); c.ellipse(0, 1.5, 8.2, 7, 0, 0, Math.PI); c.closePath(); c.fill(); outline(1.1);
      c.strokeStyle = ch.accent; c.lineWidth = 1.7; c.beginPath(); c.ellipse(0, 1.5, 5.2, 4.2, 0, 0.15, Math.PI - 0.15); c.stroke();
      lines(ch.accent, 3, [[-5, 34.6, 5, 34]]);
      break;
    case 'lubu':
      /* steel gorget, white cross on the chest, yellow belt */
      lines(steel, 4.6, [[-5, 2, 5, 1.2]]);
      if (wear.patch) {
        /* guard stripes below a red breast, so the cross stays white on red */
        lines(wear.stripe, 1.8, [[-2.4, 28, 2.4, 30], [-2.2, 38.5, 2.2, 40.5]]);
        lines(wear.patch, 6, [[0, 6, 0, 22]]);
      }
      c.fillStyle = '#f7f5ef'; c.fillRect(-1.4, 8, 2.8, 15); c.fillRect(-4.4, 13.2, 8.8, 3);
      lines(wear.belt, 3.4, [[-5, 34.6, 5, 34]]);
      break;
    case 'huangzhong':
      /* quiver strap and belt */
      lines('#5a3a22', 1.8, [[3.2, 3, -3, 30]]);
      lines('#5a3a22', 3.4, [[-5, 33.6, 5, 33]]);
      c.fillStyle = gold; c.fillRect(-0.5, 32, 3, 3);
      break;
    case 'enforcer':
      /* shoulder pads, white chest stripe and hem */
      c.fillStyle = wear.trim; c.fillRect(-3.6, 12, 7.2, 5.4); c.fillRect(-3.6, 30.5, 7.2, 3);
      c.fillStyle = ch.body; c.fillRect(-1.2, 13.4, 2.4, 2.6);
      c.beginPath(); c.roundRect(-10, -4, 19.5, 9, 4); c.fillStyle = ch.body; c.fill(); outline(1.3);
      lines(wear.trim, 1.6, [[-8, 2.4, 7.6, 2.4]]);
      break;
    case 'matador':
      /* short jacket open on a white shirt and thin tie, gold braid, broad sash */
      c.beginPath(); c.moveTo(-5.4, -1); c.lineTo(5.2, -1); c.lineTo(6.2, 20); c.lineTo(2.4, 26); c.lineTo(-6.4, 25); c.closePath(); c.fillStyle = wear.suit; c.fill(); outline(1.3);
      c.beginPath(); c.moveTo(2, -0.4); c.lineTo(5, -0.4); c.lineTo(5.6, 25); c.lineTo(3.2, 25); c.closePath(); c.fillStyle = '#f7f3e8'; c.fill();
      lines(ink, 1.1, [[4.2, 1, 4.6, 22]]);
      lines(wear.trim, 1.5, [[1.8, 0, 2.8, 25], [-6, 23.8, 2.2, 24.6]]);
      c.fillStyle = wear.trim; for (const [x, y] of [[-2.2, 9], [-2, 14], [-1.8, 19]]) { c.beginPath(); c.arc(x, y, 1.3, 0, TAU); c.fill(); }
      lines(ink, 6.6, [[-4.6, 31, 4.6, 30.6]]); lines(wear.sash, 4.8, [[-4.6, 31, 4.6, 30.6]]);
      break;
    case 'calavera':
      /* embroidered jacket with a bright hem, and a sash with a loose end */
      c.beginPath(); c.moveTo(-5.2, -1); c.lineTo(5, -1); c.lineTo(6, 27); c.lineTo(-6.2, 28); c.closePath(); c.fillStyle = wear.coat; c.fill(); outline(1.3);
      lines(wear.trim, 1.6, [[3, 0, 3.6, 27], [-6, 26, 5.8, 25.2]]);
      c.strokeStyle = wear.sash; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-2, 22); c.bezierCurveTo(-6, 17, 2.4, 14, -2, 9); c.stroke();
      for (const [x, y, col] of [[-2.4, 8, wear.trim], [0.2, 14.6, '#e8556a'], [-3.4, 19, '#ffd24a']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, 1.7, 0, TAU); c.fill(); }
      lines(ink, 6.4, [[-5, 33, 5, 32.4]]); lines(wear.sash, 4.6, [[-5, 33, 5, 32.4]]);
      c.strokeStyle = ink; c.lineWidth = 5; c.beginPath(); c.moveTo(-4.6, 34); c.quadraticCurveTo(-9, 41 + fl * 0.5, -10 - drag, 52 + fl); c.stroke();
      c.strokeStyle = wear.sash; c.lineWidth = 3.2; c.stroke();
      break;
  }
  c.restore();
}

function drawFighter(c, p, now, ox, oy, alpha) {
  const ch = dressed(p);
  const rag = p.st === ST.KO && p.rag ? p.rag : null;
  trackIdle(p, now);
  const pose = rag ? ragPose(p) : computePose(p, now);
  const flash = p.fl > 0 && p.fl % 4 < 2;
  const ink = flash ? '#c0392b' : INK;
  const softInk = flash ? '#d0574b' : '#4a423b';

  c.save();
  c.translate(rag ? 0 : ox, rag ? 0 : oy);
  c.scale(p.f, 1);
  if (!rag) {
    let sp = 0, pv = 0;
    if (p.st === ST.KO || p.st === ST.DOWN || p.st === ST.HELD || (p.st === ST.HIT && (p.lau || p.rid))) {
      pv = p.piv || 0; sp = p.st === ST.KO ? (p.spin || Math.min(1, p.kt / 22) * 1.42) : (p.spin || 0);
      c.translate(0, -pv); c.rotate(-sp); c.translate(0, pv);
    }
    p.lp = pose; p.lps = sp; p.lpv = pv;
  }
  const amv = !rag && p.af >= 0 && p.st === ST.ATK ? moveOf(p) : null;
  if (amv && amv.turn) { const q = Math.cos(TAU * ease01(part01(p.af, amv.turn[0], amv.turn[1]))); c.scale(Math.abs(q) < 0.14 ? (q < 0 ? -0.14 : 0.14) : q, 1); } /* a full turn on the spot */
  const flip = airFlip(p);
  if (flip) { c.translate(0, -SK.hip); c.rotate(flip); c.translate(0, SK.hip); }
  c.globalAlpha = alpha * (p.inv && p.st === ST.DASH ? 0.7 : 1);
  c.lineCap = 'round'; c.lineJoin = 'round';

  if (p.mount) {
    const bob = drawHorseBody(c, now, ink, softInk, p.mount);
    const seat = drawSeatedRider(c, p, pose, now, ink, softInk, bob);
    c.restore();
    return seat;
  }

  drawBackGear(c, ch, p, pose, now, ink);

  /* things about to be thrown or shot: the jar in the throwing hand, the puck waiting on the sand */
  if (amv && amv.toss && p.af < amv.toss.f) drawJar(c, { x: pose.oh.x, y: pose.oh.y - 8 });
  if (amv && amv.stab && (amv.stab === true ? p.af > 3 && p.af < amv.total - 4 : p.af > amv.stab[0] && p.af < amv.stab[1])) at(c, pose.oh.x, pose.oh.y, pose.ow, () => drawArrow(c, { x: 22, y: 0, vx: 1, vy: 0 }));
  if (amv && amv.shoots && p.af >= amv.red && p.af <= amv.red + 3) drawArrow(c, { x: pose.mh.x + 60 + (p.af - amv.red) * 56, y: pose.mh.y, vx: 1, vy: 0 });
  if (amv && amv.puck && p.af < amv.puck.f) { c.fillStyle = '#17171a'; c.beginPath(); c.ellipse(52, -5, 8, 3.6, 0, 0, TAU); c.fill(); }

  /* back arm (and the second sword of a twin-blade fighter) */
  /* weapons put away during a victory move or an execution; the loser of an execution has dropped theirs */
  const scn = pose.scn, xs = fx.xs, gone = !!xs && ((xs.q === p && (p.st === ST.HELD || !!rag)) || (xs.p === p && !!xs.S.lost && xs.t >= xs.S.lost));
  const away = gone || !!(pose.vic && pose.vic.hide) || !!(scn && (scn.away || scn.back));
  const wid = weaponId(p), wd = WEAPONS[wid], held = (!away || !!wd.nodrop) && (!rag || wd.nodrop);
  if (wd.dual && held && !wd.fist) drawWeapon(c, wid, pose.oh.x, pose.oh.y, pose.ow, p.ws, now, ink);
  if (ch.id === 'caocao') drawVineStaff(c, pose, ink, amv && amv.thumb ? -1 : amv && amv.staff ? clamp(Math.min(p.af / 4, (amv.total - p.af) / 5), 0, 1) : 0);
  if (OFF_GEAR[ch.id]) drawOffGear(c, ch, p, pose, now, ink, amv, gone);
  limb(c, pose.sh, pose.oe, pose.oh, softInk, 4.2);
  if (OFF_GEAR[ch.id]) drawSleeve(c, ch, pose.sh, pose.oe, pose.oh, ink);
  if (wd.fist && held) drawWeapon(c, wid, pose.oh.x, pose.oh.y, pose.ow, p.ws, now, ink);
  const line = amv && amv.cord && cordEnd(p, pose); /* the Berserker's thrown axe */
  if (wid === 'haxe' && held) {
    /* a tarred ship's cord joins the two axe handles */
    const in1 = line ? 0 : 10, ax = pose.mh.x - Math.cos(pose.w) * in1, ay = pose.mh.y - Math.sin(pose.w) * in1, bx = pose.oh.x - Math.cos(pose.ow) * 10, by = pose.oh.y - Math.sin(pose.ow) * 10;
    c.strokeStyle = '#2a221c'; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo((ax + bx) / 2, Math.min(-4, Math.max(ay, by) + 24), ax, ay); c.stroke();
  }

  limb(c, pose.hip, pose.kb, pose.fb, softInk, 4.6);
  limb(c, pose.hip, pose.kf, pose.ff, ink, 4.6);
  if (ch.id === 'enforcer') { drawSkate(c, pose.kb, pose.fb, softInk); drawSkate(c, pose.kf, pose.ff, ink); }
  if (OFF_GEAR[ch.id]) { drawTrouser(c, ch, pose.hip, pose.kb, pose.fb, ink, true); drawTrouser(c, ch, pose.hip, pose.kf, pose.ff, ink); }

  /* torso: ink outline, then the fighter's colour, then clothes and armour */
  strokeLine(c, pose.hip.x, pose.hip.y, pose.sh.x, pose.sh.y, ink, 9.5);
  strokeLine(c, pose.hip.x, pose.hip.y, pose.sh.x, pose.sh.y, p.body || ch.body, 6);
  drawOutfit(c, ch, p, pose, now, ink);

  /* neck and head */
  strokeLine(c, pose.sh.x, pose.sh.y, pose.hd.x, pose.hd.y, ink, 4);
  drawHead(c, ch, p, pose, now, ink);

  /* main weapon and front arm */
  if (wid === 'bow' || wid === 'longbow') { if (!away && !(rag && rag.bare)) drawBow(c, p, pose, ink); }
  else if (!rag && pose.drop) drawDropped(c, ch, wid, pose, p, now, ink);
  else if (line && held) {
    /* once it has caught somebody the axe comes back with them */
    const o = game && game.players[p.idx] === p ? game.players[1 - p.idx] : null, got = o && o.st === ST.HIT && p.af >= amv.hits[0].from && (o.rx - p.rx) * p.f > 40;
    const [x, y, a] = got ? [(o.rx - p.rx) * p.f - 8, o.ry - p.ry - 84, 0.3] : line, sag = p.af > amv.cord.out[1] && !got ? 16 : 0;
    for (const [col, w] of [[ink, 3.4], ['#8a6a44', 1.6]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pose.mh.x, pose.mh.y); c.quadraticCurveTo((pose.mh.x + x) / 2, (pose.mh.y + y) / 2 + sag, x, y); c.stroke(); }
    drawWeapon(c, wid, x - Math.cos(a) * 12, y - Math.sin(a) * 12, a, p.ws, now, ink);
  } else if (held && candleOut(p, pose)) drawWeapon(c, wid, pose.hip.x + 1, pose.hip.y - 3, 2.0, p.ws, now, ink);
  else if (held && !wd.fist) drawWeapon(c, wid, pose.mh.x, pose.mh.y, pose.w, p.ws, now, ink, pose.grip);
  if (p.hb > 0 && held && !rag && ![ST.HELD, ST.DOWN].includes(p.st)) {
    /* a Brawler who has just blocked: the next hit is stronger */
    const r = 17 + Math.sin(now * 0.02) * 2.5, gl = c.createRadialGradient(pose.mh.x, pose.mh.y, 1, pose.mh.x, pose.mh.y, r);
    gl.addColorStop(0, 'rgba(255,240,170,0.95)'); gl.addColorStop(0.45, 'rgba(255,197,61,0.8)'); gl.addColorStop(1, 'rgba(255,170,30,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(pose.mh.x, pose.mh.y, r, 0, TAU); c.fill();
  }
  /* the Reveler's amphora leaves his hip when he swings or throws it */
  if (amv && amv.jar) {
    /* held by the neck, so the belly of the jar leads the swing */
    const hx = (pose.mh.x + pose.oh.x) / 2, hy = (pose.mh.y + pose.oh.y) / 2, a = Math.atan2(hy - pose.sh.y, hx - pose.sh.x);
    drawJar(c, { x: hx + Math.cos(a) * 13, y: hy + Math.sin(a) * 13, a: a - Math.PI / 2 }, 1.4);
  }
  limb(c, pose.sh, pose.me, pose.mh, ink, 4.6);
  if (OFF_GEAR[ch.id]) drawSleeve(c, ch, pose.sh, pose.me, pose.mh, ink, true);
  if (candleOut(p, pose)) drawCandle(c, pose.mh.x, pose.mh.y - 1, pose.vic ? part01(game.pt, 28, 32) : 1, now);
  if (wd.fist && held) drawWeapon(c, wid, pose.mh.x, pose.mh.y, pose.w, p.ws, now, ink);

  const glove = ch.id === 'enforcer' && !pose.drop;
  c.fillStyle = glove ? ch.wear.glove : ink;
  if (!wd.fist) { c.beginPath(); c.arc(pose.mh.x, pose.mh.y, glove ? 4.6 : 3.2, 0, TAU); c.fill(); }
  if (glove) { c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke(); }
  if (!wd.fist) { c.beginPath(); c.arc(pose.oh.x, pose.oh.y, glove ? 4.2 : 2.8, 0, TAU); c.fill(); }
  if (ch.id === 'zhaoyun') strokeLine(c, mix(pose.oe.x, pose.oh.x, 0.45), mix(pose.oe.y, pose.oh.y, 0.45), mix(pose.oe.x, pose.oh.x, 0.8), mix(pose.oe.y, pose.oh.y, 0.8), ch.wear.bracer, 6.4);
  if (glove) c.stroke();
  if (amv && amv.thumb && p.af > 8 && p.af < amv.total - 5) drawThumb(c, pose.oh.x + 4, pose.oh.y, ease01(part01(p.af, amv.thumb - 4, amv.thumb)) * Math.PI / 2, 1);
  if (amv && amv.glint) { const q = part01(p.af, amv.hits[0].from - 16, amv.hits[0].from - 4); if (q > 0 && q < 1) drawGlint(c, pose.mh.x + Math.cos(pose.w) * 26, pose.mh.y + Math.sin(pose.w) * 26, 17 * Math.sin(Math.PI * q)); }
  if (amv && amv.sand) {
    /* a wave of sand climbs after the Medjay's blade and falls apart */
    const t = p.af - amv.hits[0].from + 2, q = Math.min(1, t / 7), fall = Math.max(0, t - 7);
    if (t > 0 && t < 18) {
      c.fillStyle = '#dcb76c'; c.globalAlpha = alpha * 0.75 * Math.min(1, (14 - Math.min(14, t)) / 6);
      c.beginPath(); c.moveTo(16, 0); c.quadraticCurveTo(58, -18 * q, 46, -104 * q); c.quadraticCurveTo(84, -26 * q, 72, 0); c.closePath(); c.fill();
      c.globalAlpha = alpha * Math.min(1, (18 - t) / 8);
      for (let i = 0; i < 26; i++) {
        const u = i / 25, y = -2 - u * 108 * q + fall * fall * 0.45 * (0.4 + u);
        if (y < 0) { c.fillStyle = i % 3 ? '#b98a3e' : '#f3dda4'; c.beginPath(); c.arc(48 + Math.sin(i * 2.4) * (22 - u * 12) + Math.sin(i * 5.1) * fall, y, 3.6 - u * 1.8, 0, TAU); c.fill(); }
      }
    }
    c.globalAlpha = alpha;
  }
  if (amv && amv.click) { const q = part01(p.af, amv.click - 1, amv.click + 7); if (q > 0 && q < 1) drawGlint(c, pose.mh.x + 3, pose.mh.y, 15 * Math.sin(Math.PI * q)); }
  if (amv && amv.horns && p.af > amv.horns[0] && p.af < amv.horns[1]) {
    /* one finger up on each fist */
    for (const h of [pose.oh, pose.mh]) { const a = pose.lean * 1.1 - 1.1; strokeLine(c, h.x, h.y, h.x + Math.cos(a) * 20, h.y + Math.sin(a) * 20, ink, 6); strokeLine(c, h.x, h.y, h.x + Math.cos(a) * 19, h.y + Math.sin(a) * 19, '#f3ead2', 2.6); }
  }
  if (amv && amv.howl && p.af > amv.howl[0] && p.af < amv.howl[1]) {
    /* a howl leaves his mouth in rings */
    c.strokeStyle = ink; c.lineWidth = 2.4;
    for (const d of [0, 5]) { const q = ((p.af + d) % 10) / 10; c.globalAlpha = alpha * (1 - q); c.beginPath(); c.arc(pose.hd.x + 4, pose.hd.y - 6, 14 + q * 20, -1.75, -0.45); c.stroke(); }
    c.globalAlpha = alpha;
  }
  if (amv && amv.frost && p.af > amv.frost[0] && p.af < amv.frost[1]) {
    /* a long breath of frost */
    const t = p.af - amv.frost[0];
    for (let i = 0; i < 9; i++) { const q = (t - i * 1.4) / 12; if (q <= 0 || q >= 1) continue; c.globalAlpha = alpha * 0.8 * (1 - q); c.fillStyle = i % 2 ? '#ffffff' : '#d8ecf8'; c.strokeStyle = '#8fb4cc'; c.lineWidth = 1; c.beginPath(); c.arc(pose.hd.x + 14 + q * 46, pose.hd.y + 5 + Math.sin(i * 2.1) * 9 * q - q * 4, 3 + q * 8, 0, TAU); c.fill(); c.stroke(); }
    c.globalAlpha = alpha;
  }
  if (amv && amv.kiss && p.af > amv.kiss[0] && p.af < amv.kiss[1]) {
    /* a kiss for the arrow */
    const q = part01(p.af, amv.kiss[0], amv.kiss[1]), x = pose.hd.x + 22 + q * 8, y = pose.hd.y - 6 - q * 24;
    c.globalAlpha = alpha * Math.min(1, (1 - q) * 3); c.fillStyle = RED; c.strokeStyle = INK; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, y + 8); c.bezierCurveTo(x - 12, y, x - 6, y - 8, x, y - 2); c.bezierCurveTo(x + 6, y - 8, x + 12, y, x, y + 8); c.fill(); c.stroke();
    c.globalAlpha = alpha;
  }
  if (amv && amv.nap && p.af > amv.nap[0] && p.af < amv.nap[1]) napMarks(c, pose.hd.x, pose.hd.y, p.af - amv.nap[0], p.f);
  if (pose.vic && pose.vic.cup) drawWineskin(c, pose.oh.x, pose.oh.y, pose.vic.tilt, ink);
  if (pose.idl && pose.idl.iw > 0.5) drawIdleBits(c, p, pose, ink);

  c.restore();
  return pose;
}

/* the Centurion's vine staff, his badge of rank: in the off hand while he stands, walks or calls the archers, tucked in the belt for everything else */
function drawVineStaff(c, pose, ink, up = 0) {
  const k = pose.scn && pose.scn.staff ? 1 : Math.max(up, pose.idl && up >= 0 ? pose.idl.rw : 0), a = mix(2.5, pose.ow, k), x = mix(pose.hip.x + 4, pose.oh.x, k), y = mix(pose.hip.y - 6, pose.oh.y, k);
  const ca = Math.cos(a), sa = Math.sin(a);
  for (const [col, w] of [[ink, 4.6], ['#a9743c', 2.6]]) strokeLine(c, x - ca * 8, y - sa * 8, x + ca * 32, y + sa * 32, col, w);
  for (const d of [9, 20]) strokeLine(c, x + ca * d - sa * 2, y + sa * d + ca * 2, x + ca * d + sa * 2, y + sa * d - ca * 2, ink, 1.2);
}

/* a star of sunlight on a blade */
function drawGlint(c, x, y, r) {
  c.fillStyle = '#fffbe0'; c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.28 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath(); c.fill(); c.strokeStyle = 'rgba(160,100,20,0.7)'; c.lineWidth = 0.8; c.stroke();
}

/* small things that belong to an idle: breath, a glint, a hummed note, a hiccup, gum */
function drawIdleBits(c, p, pose, ink) {
  const { I, t, iw } = pose.idl, { hd, mh, oh } = pose;
  const part = (a, b) => (t > a && t < b ? (t - a) / (b - a) : -1);
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * iw;
  if (p.c === 'zhangfei') {
    for (const s of [700, 2700]) {
      /* two puffs of breath */
      const k = part(s, s + 1000);
      if (k < 0) continue;
      c.fillStyle = `rgba(255,255,255,${(0.75 * (1 - k)).toFixed(3)})`;
      for (const [dx, dy, r] of [[0, 0, 4], [7, -3, 5], [13, 1, 3.4]]) { c.beginPath(); c.arc(hd.x + 15 + dx * (0.5 + k) + k * 12, hd.y + 5 + dy - k * 9, r * (0.6 + k * 0.9), 0, TAU); c.fill(); c.strokeStyle = `rgba(90,110,130,${(0.45 * (1 - k)).toFixed(3)})`; c.lineWidth = 1; c.stroke(); }
    }
    for (const s of [1600, 1940]) {
      const k = part(s, s + 140);
      if (k < 0) continue;
      const x = (mh.x + Math.cos(pose.w) * 25 + oh.x + Math.cos(pose.ow) * 25) / 2, y = (mh.y + Math.sin(pose.w) * 25 + oh.y + Math.sin(pose.ow) * 25) / 2;
      for (let i = 0; i < 5; i++) { const a = -2.9 + i * 0.66, r = 6 + k * 9; strokeLine(c, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5), '#fff3b8', 1.8); }
    }
  } else if (p.c === 'zhaoyun') {
    /* sunlight runs along the curve of the blade */
    const k = part(2750, 3450);
    if (k >= 0) {
      const bx = 12 + k * 22, by = -11 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.1)), ca = Math.cos(pose.w), sa = Math.sin(pose.w);
      const x = mh.x + ca * bx - sa * by, y = mh.y + sa * bx + ca * by, r = 10 * Math.sin(Math.PI * k);
      drawGlint(c, x, y, r);
    }
  } else if (p.c === 'huangzhong') {
    /* one finger up in the wind */
    if (t > 2150 && t < 4100) strokeLine(c, oh.x, oh.y, oh.x + (t < 2550 ? -3 : 0.5), oh.y - 8, ink, 2.4);
  } else if (p.c === 'guanyu') {
    for (const s of [600, 1600, 2600, 3500]) {
      /* a hummed note drifts up */
      const k = part(s, s + 1300);
      if (k < 0) continue;
      const x = hd.x + 20 + k * 10, y = hd.y - 2 - k * 26;
      c.globalAlpha = alpha * iw * Math.min(1, k * 6, (1 - k) * 2.5);
      c.save(); c.translate(x, y); c.scale(p.f, 1); /* a note is never mirrored */
      c.fillStyle = ink; c.beginPath(); c.ellipse(0, 0, 3.4, 2.6, -0.4, 0, TAU); c.fill();
      strokeLine(c, 2.8, -0.6, 2.8, -11, ink, 1.6); strokeLine(c, 2.8, -11, 7, -7.5, ink, 2);
      c.restore();
    }
  } else if (p.c === 'drunkfei') {
    const k = part(3600, 4500);
    if (k >= 0) {
      /* hiccup bubbles */
      c.strokeStyle = '#8e44ad'; c.fillStyle = 'rgba(230,205,245,0.8)'; c.lineWidth = 1.4;
      c.globalAlpha = alpha * iw * Math.min(1, (1 - k) * 2.5);
      for (const [dx, dy, r] of [[14, 0, 3.2], [20, -9, 4.4], [13, -17, 2.4]]) { c.beginPath(); c.arc(hd.x + dx + k * 5, hd.y + dy - k * 16, r * Math.min(1, k * 8), 0, TAU); c.fill(); c.stroke(); }
    }
  } else if (p.c === 'enforcer' && t > 2000) {
    /* chews, then blows a small gum bubble that pops */
    const ht = pose.idl.ht, x = hd.x + Math.cos(ht) * 10.5 - Math.sin(ht) * 5, y = hd.y + Math.sin(ht) * 10.5 + Math.cos(ht) * 5, k = part(2900, 3500), pop = part(3500, 3640);
    if (t < 2900) { c.fillStyle = ink; c.beginPath(); c.ellipse(x - 2.5, y, 2.6, 0.8 + Math.abs(Math.sin(t * 0.012)) * 1.6, 0, 0, TAU); c.fill(); }
    if (k >= 0) { const r = 1.5 + k * 5; c.fillStyle = '#f49ac1'; c.strokeStyle = ink; c.lineWidth = 1.1; c.beginPath(); c.arc(x + r, y, r, 0, TAU); c.fill(); c.stroke(); }
    if (pop >= 0) for (let i = 0; i < 6; i++) { const a = i * TAU / 6, r = 6 + pop * 4; strokeLine(c, x + 6 + Math.cos(a) * r, y + Math.sin(a) * r, x + 6 + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3), '#f49ac1', 2); }
  }
  c.globalAlpha = alpha;
}

/* A weapon thrown down for a fist fight: it falls out of the hand and lies flat on the sand until the fighter
 * picks it up again. `pose.drop` counts the frames since it was let go. The Enforcer's gloves land next to it. */
const DROP_AT = [23, -2.6];
function drawDropped(c, ch, wid, pose, p, now, ink) {
  const k = clamp(pose.drop / 7, 0, 1), e = k * k, wd = WEAPONS[wid];
  /* its shadow on the sand, so a pale shaft does not vanish against the ground */
  c.fillStyle = `rgba(30,18,10,${0.28 * e})`;
  c.beginPath(); c.ellipse(DROP_AT[0] + (wd.to + (wd.back || wd.from)) / 2, 1.5, (wd.to - (wd.back || wd.from)) / 2 + 6, 3.4, 0, 0, TAU); c.fill();
  c.save();
  c.translate(mix(pose.mh.x, DROP_AT[0], k), mix(pose.mh.y, DROP_AT[1], e));
  c.scale(1, mix(1, 0.8, e));
  drawWeapon(c, wid, 0, 0, pose.w * (1 - k), p.ws, now, ink);
  c.restore();
  if (ch.id !== 'enforcer') return;
  for (const [gx, sx, sy, r] of [[-20, pose.oh.x, pose.oh.y, 0.5], [-7, pose.mh.x, pose.mh.y, -0.4]]) {
    c.save();
    c.translate(mix(sx, gx, k), mix(sy, -3.4, e)); c.rotate(r * k);
    c.fillStyle = ch.wear.glove; c.strokeStyle = ink; c.lineWidth = 1.2;
    c.beginPath(); c.roundRect(-5.2, -3.4, 10.4, 6.8, 3); c.fill(); c.stroke();
    c.fillStyle = ch.accent; c.fillRect(-5.2, -1.2, 3.2, 2.4);
    c.restore();
  }
}

/* ----------------------------- 렌더링 ----------------------------- */
let renderFrame = 0;
let spReady = false;
let padScene = false; /* touch buttons are hidden while a story scene plays */

/* Roman plaque: a flat crimson band with a gold edge, near-black for a knockout. Long text shrinks to fit the screen. */
function drawBanner(c, text, sub, size, col, popT) {
  const s = popT < 1 ? 1 + (1 - Math.max(0, popT)) * 0.6 : 1;
  c.save();
  c.translate(W / 2, H * 0.4);
  c.scale(s, s);
  c.globalAlpha = clamp(popT * 2, 0, 1);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  text = String(text).toUpperCase(); size = Math.round(size * 1.16);
  c.font = `italic 900 ${size}px ${HEAD}`;
  let tw = c.measureText(text).width;
  if (tw > W - 170) { size = Math.max(22, Math.floor(size * (W - 170) / tw)); c.font = `italic 900 ${size}px ${HEAD}`; tw = c.measureText(text).width; }
  const bw = Math.max(420, tw + 110), bh = size * 1.32, dark = col === '#e0463a';
  c.fillStyle = dark ? 'rgba(23,17,14,0.95)' : 'rgba(124,22,20,0.95)';
  c.beginPath();
  c.moveTo(-bw / 2 - 20, 0); c.lineTo(-bw / 2, -bh / 2); c.lineTo(bw / 2, -bh / 2); c.lineTo(bw / 2 + 20, 0); c.lineTo(bw / 2, bh / 2); c.lineTo(-bw / 2, bh / 2);
  c.closePath(); c.fill();
  c.strokeStyle = '#d9ae3c'; c.lineWidth = 2.5; c.lineJoin = 'miter'; c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillText(text, 2, 6);
  c.fillStyle = col === PAPER_LIGHT ? '#f8efd6' : col;
  c.fillText(text, 0, 3);
  if (sub) {
    sub = String(sub).toUpperCase();
    const fs = Math.round(Math.max(15, size * 0.48));
    c.font = `700 ${fs}px ${HEAD}`;
    const sw = c.measureText(sub).width + 40, sy = bh / 2 + fs * 1.05;
    c.fillStyle = 'rgba(23,17,14,0.9)'; c.fillRect(-sw / 2, sy - fs * 0.85, sw, fs * 1.7);
    c.fillStyle = '#f0dfae'; c.fillText(sub, 0, sy + 1);
  }
  c.restore();
}

/* HUD text with an outline, so it reads on every arena: ink on pale, or cream on ink when `light` is set */
function hudText(c, txt, x, y, font, col, light) {
  c.font = font; c.lineJoin = 'round';
  c.lineWidth = light ? 5 : 4; c.strokeStyle = light ? INK : 'rgba(243,234,210,0.92)'; c.strokeText(txt, x, y);
  c.fillStyle = col || (light ? '#f6ecd0' : INK); c.fillText(txt, x, y);
}

function drawHUD(c) {
  const g = game, P = g.players;
  if (g.mode === 'story') { drawStoryHUD(c); return; }
  for (let i = 0; i < 2; i++) {
    /* a high jump goes up behind the bars: they turn see-through on that side */
    const up = Math.min(...P.map(p => (i ? p.rx > W * 0.5 : p.rx < W * 0.5) ? p.ry : GROUND));
    c.globalAlpha = mix(0.35, 1, part01(up, 190, 230));
    drawPlayerBar(c, P[i], i === 0, i === g.me);
  }
  c.globalAlpha = 1;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  hudText(c, g.tut ? 'TUTORIAL' : g.train ? 'TRAINING' : `ROUND ${g.round}`, W / 2, 88, `italic 800 28px ${HEAD}`, null, true);
  if (g.label) hudText(c, g.label.toUpperCase(), W / 2, 108, `700 16px ${HEAD}`, null, true);
  if (fx.combo && fx.combo.n >= 2) {
    const cb = fx.combo, left = cb.t === 1; /* shown on the attacker's side */
    c.save();
    c.translate(left ? 64 : W - 64, 196); c.rotate(left ? -0.08 : 0.08);
    const sc = 1 + cb.pop * 0.5; c.scale(sc, sc);
    c.textAlign = 'center'; c.globalAlpha = clamp(cb.gap / 15, 0, 1);
    hudText(c, String(cb.n), 0, 0, `italic 900 56px ${HEAD}`, RED);
    hudText(c, 'HITS', 0, 20, `italic 800 20px ${HEAD}`, INK);
    c.restore();
  }
  if (g.link) hudText(c, g.link, W / 2, 105, `700 13px ${HEAD}`, null, true);
}

function drawStoryHUD(c) {
  const g = game, S = g.story, me = g.players[0];
  drawPlayerBar(c, me, true, true);
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = `800 20px ${HEAD}`; c.fillStyle = RED;
  c.fillText(`Kills ${S.kills}`, 26, 104);
  if (S.boss) {
    drawPlayerBar(c, S.boss, false, false);
  } else {
    const left = S.queue.length + storyFoes().length;
    c.textAlign = 'right'; c.font = `800 22px ${HEAD}`; c.fillStyle = INK;
    c.fillText(FACTIONS[S.st.faction].name, W - 26, 30);
    c.font = `700 13px ${SANS}`; c.fillStyle = 'rgba(31,26,23,0.7)';
    c.fillText(`Enemies left ${left}`, W - 26, 50);
  }
  c.textAlign = 'center'; c.fillStyle = INK;
  if (S.survival) {
    c.font = `800 32px ${HEAD}`; c.fillStyle = RED;
    c.fillText(`${S.score.toLocaleString()} pts`, W / 2, 82);
    c.font = `700 12px ${SANS}`; c.fillStyle = 'rgba(31,26,23,0.65)';
    const th = JOURNEY_THEMES[S.theme || 0];
    c.fillText(`Survival · ${th.title} · Stage ${Math.max(1, S.wave + 1)}`, W / 2, 100);
    if (me.mount) {
      c.font = `700 12px ${SANS}`; c.fillStyle = 'rgba(107,90,69,0.9)';
      c.fillText('Mounted · Dash to charge · Jump ×2 to dismount', W / 2, 134);
    }
    if (S.combo >= 3) {
      const mult = 1 + Math.min(1, S.combo / 50);
      const pop = 1 + Math.max(0, S.comboT - COMBO_KEEP + 8) * 0.04;
      c.save();
      c.translate(W - 120, 150); c.scale(pop, pop);
      c.font = `italic 900 40px ${HEAD}`; c.textAlign = 'center';
      c.lineWidth = 5; c.strokeStyle = PAPER_LIGHT;
      c.strokeText(`${S.combo} HITS`, 0, 0);
      c.fillStyle = S.combo >= 50 ? '#c98a12' : RED; c.fillText(`${S.combo} HITS`, 0, 0);
      c.font = `900 14px ${SANS}`; c.fillStyle = INK;
      c.fillText(`Score ×${mult.toFixed(1)}`, 0, 20);
      const bar = S.comboT / COMBO_KEEP;
      c.fillStyle = 'rgba(31,26,23,0.15)'; c.fillRect(-50, 28, 100, 4);
      c.fillStyle = RED; c.fillRect(-50, 28, 100 * bar, 4);
      c.restore();
    }
    return;
  }
  c.font = `800 26px ${HEAD}`;
  c.fillText(S.st.name, W / 2, 80);
  c.font = `700 12px ${SANS}`; c.fillStyle = 'rgba(31,26,23,0.6)';
  const wave = S.bossSpawned ? 'Boss Fight' : `Wave ${Math.max(1, S.wave + 1)} / ${S.st.waves.length}`;
  c.fillText(`${S.st.name} · ${wave}`, W / 2, 98);
}

function drawPlayerBar(c, p, left, isMe) {
  const bw = 340, bh = 20, by = 36;
  const bx = left ? 26 : W - 26 - bw, ax = left ? bx : bx + bw, dir = left ? 1 : -1;
  const ch = CHAR[p.c] || {}, revel = !!ch.drunk, duel = !!game && game.mode !== 'story';
  const edge = (x, w) => (left ? x : x - w); /* left edge of something w wide that starts at x and runs towards the middle */

  /* night plate behind the bars, from the screen edge to a slanted inner end */
  const top = 1, ph = 83 + (revel ? 22 : 0) + (p.mount ? 18 : p.lootWep ? 16 : 0), in0 = ax + dir * (bw + 14), out0 = left ? -600 : W + 600;
  c.fillStyle = 'rgba(23,17,14,0.86)';
  c.beginPath(); c.moveTo(out0, top); c.lineTo(in0, top); c.lineTo(in0 - dir * 16, top + ph); c.lineTo(out0, top + ph); c.closePath(); c.fill();
  c.fillStyle = '#d9ae3c'; c.fillRect(Math.min(out0, in0 - dir * 16), top + ph - 2, Math.abs(in0 - dir * 16 - out0), 2);
  /* traces a bar that starts at the outer end and has a slanted inner one; f is how much of it is filled */
  const strip = (y, h, f, sl) => {
    const w = bw * f;
    c.beginPath(); c.moveTo(ax, y); c.lineTo(ax + dir * w, y); c.lineTo(ax + dir * Math.max(0, w - sl), y + h); c.lineTo(ax, y + h); c.closePath();
  };
  const empty = 'rgba(246,236,208,0.14)';

  c.textBaseline = 'alphabetic';
  let tx = ax;
  if (ch.flag) { drawFlag(c, ch.flag, edge(tx, 23), 13, 23, 15); tx += dir * 29; }
  c.textAlign = left ? 'left' : 'right';
  c.font = `italic 800 24px ${HEAD}`; c.fillStyle = isMe ? '#f6d568' : '#f6ecd0';
  const name = fighterName(p).name.toUpperCase();
  c.fillText(name, tx, by - 8);
  tx += dir * (c.measureText(name).width + 8);
  const tag = (label, col) => {
    c.font = `700 11px ${SANS}`;
    const tw = c.measureText(label).width + 10, x = edge(tx, tw);
    c.fillStyle = col; c.fillRect(x, by - 22, tw, 16);
    c.fillStyle = PAPER_LIGHT; c.textAlign = 'center'; c.fillText(label, x + tw / 2, by - 10);
    c.textAlign = left ? 'left' : 'right';
    tx += dir * (tw + 4);
  };
  if (p.isBoss) tag('BOSS', '#6a2c8f');

  if (duel && !game.tut && !game.train) {
    /* round markers, on the inner end of the name row (the tutorial has no rounds) */
    const need = game.winRounds || WIN_ROUNDS;
    for (let wv = 0; wv < need; wv++) {
      slantBox(c, left ? bx + bw - 26 - wv * 30 : bx + wv * 30, by - 21, 26, 12, wv < p.wins ? '#d9ae3c' : 'rgba(246,236,208,0.2)');
    }
  }

  const frac = clamp(p.hp / p.maxHp, 0, 1), lag = clamp(p.hpLag / p.maxHp, 0, 1);
  for (const [f, col] of [[1, empty], [lag, '#f0d98a'], [frac, frac > 0.3 ? '#bd2b23' : '#d3541c']]) { strip(by, bh, f, 8); c.fillStyle = col; c.fill(); }
  strip(by, bh, 1, 8); c.strokeStyle = '#f6ecd0'; c.lineWidth = 2; c.lineJoin = 'miter'; c.stroke();

  /* special gauge */
  const my = by + bh + 3, mh = 7;
  if (p.shk > 0) p.shk--;
  c.save();
  if (p.shk > 0) c.translate(Math.sin(p.shk * 1.9) * 4 * p.shk / 18, 0);
  const mfrac = clamp(p.mp / METER_MAX, 0, 1), full = mfrac >= 1;
  strip(my, mh, 1, 3); c.fillStyle = empty; c.fill();
  strip(my, mh, mfrac, 3); c.fillStyle = full ? `rgba(246,213,104,${0.75 + Math.sin(renderFrame * 0.25) * 0.25})` : ghostOn(p) ? MARIGOLD : '#d9ae3c'; c.fill();
  if (p.shk > 0) { strip(my, mh, 1, 3); c.strokeStyle = '#f6ecd0'; c.lineWidth = 1.5; c.stroke(); }
  c.restore();
  const haunt = ghostOn(p); /* the gauge shows how long the ghost stays */
  if (full || haunt) {
    c.font = `italic 800 15px ${HEAD}`; c.fillStyle = haunt ? '#ffb545' : '#f6d568'; c.textAlign = left ? 'right' : 'left';
    c.fillText(haunt ? 'GHOST' : 'SPECIAL READY', left ? bx + bw - 4 : bx + 4, my + mh + 14);
  }
  if (duel && SIG[p.c]) {
    /* signature pips: three of these fill the special gauge at once */
    const sy0 = my + mh + 3;
    for (let i = 0; i < 3; i++) {
      const px = left ? bx + 7 + i * 14 : bx + bw - 7 - i * 14;
      c.beginPath(); c.moveTo(px, sy0); c.lineTo(px + 5, sy0 + 5); c.lineTo(px, sy0 + 10); c.lineTo(px - 5, sy0 + 5); c.closePath();
      if (i < (p.sig | 0)) { c.fillStyle = '#d9ae3c'; c.fill(); } else { c.strokeStyle = 'rgba(246,236,208,0.7)'; c.lineWidth = 1.2; c.stroke(); }
    }
  }
  let extraY = my + mh + 17;
  if (revel) {
    /* the Reveler's own meter: the fuller it is, the harder the hits */
    const df = clamp((p.drunk || 0) / DRUNK_MAX, 0, 1), dy = extraY;
    strip(dy, 5, 1, 2); c.fillStyle = empty; c.fill();
    strip(dy, 5, df, 2); c.fillStyle = p.drunkRage > 0 || df > 0.7 ? '#b3261e' : '#ecdcae'; c.fill();
    c.font = `700 13px ${HEAD}`; c.fillStyle = '#f6ecd0';
    c.textAlign = left ? 'left' : 'right';
    c.fillText(df >= 1 ? 'FRENZY' : 'REVELRY', left ? bx : bx + bw, dy + 16);
    extraY += 18;
  }
  if (p.mount) {
    const hf = clamp(p.mount.stam / p.mount.max, 0, 1), hy = extraY;
    c.fillStyle = 'rgba(31,26,23,0.12)'; c.fillRect(bx, hy, bw, 5);
    c.fillStyle = hf < 0.25 ? '#d3541c' : '#8a7355';
    c.fillRect(left ? bx : bx + bw * (1 - hf), hy, bw * hf, 5);
    c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(bx, hy, bw, 5);
    c.font = `700 10px ${SANS}`; c.fillStyle = INK; c.textAlign = left ? 'left' : 'right';
    c.fillText(p.lootWep ? `Mounted · ${LOOT_LABEL[p.lootWep] || p.lootWep}` : 'Mounted', left ? bx : bx + bw, hy + 14);
  } else if (p.lootWep) {
    c.font = `700 11px ${SANS}`; c.fillStyle = '#3d5a80'; c.textAlign = left ? 'left' : 'right';
    c.fillText(`Loot: ${LOOT_LABEL[p.lootWep] || p.lootWep}`, left ? bx : bx + bw, extraY + 10);
  }
}

function drawPhaseBanner(c) {
  const g = game, P = g.players;
  if (g.mode === 'story') {
    const S = g.story;
    if (S.phase === 'clear') drawBanner(c, 'Victory!', `${S.st.name} pacified`, 76, '#e8b04a', S.phaseT / 10);
    else if (S.phase === 'fail') drawBanner(c, S.survival ? 'Fallen...' : 'Defeat...', S.survival ? `${S.score.toLocaleString()} pts · ${S.kills} kills` : 'Rise again', 70, '#e0463a', S.phaseT / 10);
    else if (S.banner && g.frame - S.banner.t0 < 90) {
      const t = g.frame - S.banner.t0;
      drawBanner(c, S.banner.text, S.banner.sub, 60, S.banner.col, t / 10);
    }
    return;
  }
  if (g.phase === PHASE.INTRO) {
    if (g.round === 1 && g.pt < IN_B) {
      /* walk-ins: a name card for whoever is entering */
      const first = g.pt < IN_A, t = first ? g.pt : g.pt - IN_A;
      drawIntroCard(c, P[first ? 0 : 1], first, t, IN_A);
    } else if (g.round === 1 && g.pt < IN_VS) {
      const a = CHAR[P[0].c], b = CHAR[P[1].c];
      drawBanner(c, `${a.name}  VS  ${b.name}`, null, 44, PAPER_LIGHT, (g.pt - IN_B) / 12);
    } else {
      const t = g.round === 1 ? g.pt - IN_VS : g.pt;
      drawBanner(c, `Round ${g.round}`, null, 64, PAPER_LIGHT, t / 12);
    }
  } else if (g.phase === PHASE.FIGHT && g.pt < FIGHT_BANNER) {
    drawBanner(c, 'Fight!', null, 70, '#e8b04a', g.pt / 8);
  } else if (g.phase === PHASE.KO) {
    const mw = matchWinner(g);
    if (g.pt < 80) drawBanner(c, fx.exec > 0 ? 'EXECUTED' : 'K.O.', null, fx.exec > 0 ? 66 : 86, '#e0463a', g.pt / 10);
    else if (g.train) { /* no rounds: they are about to get up again */ }
    else if (g.tut) { /* the tutorial's own panel has the last word */ }
    else if (mw !== -2 && !g.onMatchEnd) { /* the match is over: the win screen is about to say so */ }
    else if (mw !== -2 && g.pt >= 150) {
      const txt = mw < 0 ? 'Draw' : `${CHAR[P[mw].c].name} wins`, sub = `${P[0].wins} – ${P[1].wins}`;
      drawBanner(c, txt, sub, 50, '#e8b04a', (g.pt - 150) / 10);
    } else {
      const txt = g.winner < 0 ? 'Draw' : `${CHAR[P[g.winner].c].name} takes the round`;
      const sub = `${P[0].wins} – ${P[1].wins}`;
      drawBanner(c, txt, sub, 50, '#e8b04a', (g.pt - 80) / 10);
    }
  }
}

function drawIntroCard(c, p, left, t, dur) {
  const ch = CHAR[p.c];
  const a = clamp(Math.min((t - 10) / 12, (dur - 4 - t) / 10), 0, 1), e = a * a * (3 - 2 * a);
  if (e <= 0) return;
  const x = left ? W * 0.45 + (1 - e) * 160 : W * 0.55 - (1 - e) * 160, y = 140, dir = left ? 1 : -1; /* above both fighters' heads, never on top of them */
  const name = ch.name.toUpperCase(), far = left ? W + 800 : -800, edge = x - dir * 24, lean = left ? -24 : 24;
  c.save();
  c.globalAlpha = e;
  /* a night plate from the name to the screen edge; its inner end leans like the lettering */
  c.fillStyle = 'rgba(23,17,14,0.88)';
  c.beginPath(); c.moveTo(edge + (left ? 0 : 24), y); c.lineTo(far, y); c.lineTo(far, y + 92); c.lineTo(edge + (left ? lean : 0), y + 92); c.closePath(); c.fill();
  c.fillStyle = '#d9ae3c'; c.fillRect(Math.min(edge + (left ? 0 : 24), far), y, Math.abs(far - edge - (left ? 0 : 24)), 3);
  if (ch.flag) drawFlag(c, ch.flag, left ? x : x - 48, y + 22, 48, 32);
  const size = fitFont(c, name, 'italic 900', 64, 400), nx = x + dir * 66;
  drawSlab(c, name, nx + dir * c.measureText(name).width / 2, y + 38, size);
  c.textAlign = left ? 'left' : 'right'; c.textBaseline = 'alphabetic';
  c.font = `700 24px ${HEAD}`; c.fillStyle = '#d9ae3c';
  c.fillText((ch.country || '').toUpperCase(), nx, y + 82);
  c.restore();
}

function drawControlsHint(c) {
  const lines = [
    '← → move · ↑ jump · ↓ crouch · hold away from your opponent to block',
    'Z Light combo · X Heavy (overhead) · ↓+Z low poke · ↓+X sweep · C Dash · V Special',
    'B Grab (beats blocking) · stand to block overheads, crouch to block lows',
  ];
  c.save();
  c.font = `700 14px ${SANS}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = Math.max(...lines.map(l => c.measureText(l).width)) + 30;
  const bh = lines.length * 22 + 6;
  c.fillStyle = 'rgba(243,234,210,0.88)';
  c.fillRect(W / 2 - w / 2, H * 0.6 - 4, w, bh);
  c.strokeStyle = 'rgba(31,26,23,0.5)'; c.lineWidth = 1.5;
  c.strokeRect(W / 2 - w / 2, H * 0.6 - 4, w, bh);
  c.fillStyle = INK;
  lines.forEach((l, i) => c.fillText(l, W / 2, H * 0.6 + 9 + i * 22));
  c.restore();
}

function drawCutin(c) {
  /* special move cut-in: the screen dims, a slanted band in the fighter's colour sweeps in with the fighter drawn large */
  const ci = fx.cutin;
  if (!ci) return;
  const t = 1 - ci.life / ci.max, P = game && game.players[ci.idx];
  const inn = clamp(t / 0.16, 0, 1), out = clamp((1 - t) / 0.16, 0, 1), a = Math.min(inn, out);
  const left = ci.idx === 0, ch = CHAR[ci.c] || {}, col = ch.fx || '#a8322a';
  c.save();
  c.fillStyle = `rgba(20,16,14,${0.62 * a})`; c.fillRect(-20, -20, W + 40, H + 40);
  const e = inn * inn * (3 - 2 * inn);
  c.translate((1 - e) * W * (left ? -1 : 1) + (1 - out) * (1 - out) * W * (left ? 1 : -1), 0);
  const y0 = 150, hgt = 190, sk = 46;
  const band = () => { c.beginPath(); c.moveTo(-80, y0 + sk); c.lineTo(W + 80, y0); c.lineTo(W + 80, y0 + hgt); c.lineTo(-80, y0 + hgt + sk); c.closePath(); };
  band(); c.fillStyle = col; c.fill();
  c.save(); band(); c.clip();
  c.fillStyle = 'rgba(20,16,14,0.22)'; c.fillRect(-80, y0 + hgt * 0.62, W + 160, hgt);
  c.strokeStyle = 'rgba(255,248,230,0.4)'; c.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const ly = y0 + 10 + ((i * 37) % (hgt + sk - 20));
    const lx = (((i * 211 + renderFrame * (left ? 46 : -46)) % (W + 300)) + W + 300) % (W + 300) - 150;
    c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + 170, ly - 8); c.stroke();
  }
  c.restore();
  c.strokeStyle = PAPER_LIGHT; c.lineWidth = 5;
  c.beginPath(); c.moveTo(-80, y0 + sk); c.lineTo(W + 80, y0); c.moveTo(-80, y0 + hgt + sk); c.lineTo(W + 80, y0 + hgt); c.stroke();
  if (P && P.st !== ST.KO) {
    /* the whole fighter, feet just inside the band's slanted lower edge; head and weapon may stand out over the top */
    const px = left ? W * 0.22 : W * 0.78;
    c.save();
    c.translate(px, y0 + hgt + sk * (1 - (px + 80) / (W + 160)) - 14); c.scale(1.85, 1.85);
    drawFighter(c, P, performance.now(), 0, 0, 1);
    c.restore();
  }
  c.textAlign = left ? 'right' : 'left'; c.textBaseline = 'middle';
  const tx = left ? W - 60 : 60, ty = y0 + hgt / 2 + (left ? 8 : 42); /* the middle of the slanted band on that side */
  let size = 74;
  const nm = String(ci.name).toUpperCase();
  c.font = `italic 900 ${size}px ${HEAD}`;
  const tw = c.measureText(nm).width;
  if (tw > W * 0.56) { size = Math.floor(size * W * 0.56 / tw); c.font = `italic 900 ${size}px ${HEAD}`; }
  c.lineWidth = 8; c.strokeStyle = INK; c.lineJoin = 'round'; c.strokeText(nm, tx, ty);
  c.fillStyle = PAPER_LIGHT; c.fillText(nm, tx, ty);
  c.restore();
}

/* impact frame: for a blink the picture goes dark with a white burst at the point of the blow */
function drawImpactFrame(c) {
  const im = fx.imp;
  if (!im || im.life <= 0) return;
  const a = Math.min(1, im.life / 2.5);
  c.save();
  c.fillStyle = `rgba(22,17,15,${0.74 * a})`; c.fillRect(-500, -500, W + 1000, H + 1000);
  c.strokeStyle = `rgba(255,248,230,${a})`; c.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const ang = im.seed + i * (TAU / 20) + Math.sin(i * 7.3) * 0.12, r0 = 22 + (i % 3) * 14, r1 = 140 + ((i * 53) % 200);
    c.lineWidth = 2 + (i % 4) * 1.3;
    c.beginPath(); c.moveTo(im.x + Math.cos(ang) * r0, im.y + Math.sin(ang) * r0); c.lineTo(im.x + Math.cos(ang) * r1, im.y + Math.sin(ang) * r1); c.stroke();
  }
  c.fillStyle = `rgba(255,248,230,${a})`; c.beginPath(); c.arc(im.x, im.y, 16, 0, TAU); c.fill();
  c.restore();
}

function drawWarn(c, p, pose, now) {
  const x = p.rx + p.f * pose.hd.x, y = p.ry + pose.hd.y - 30 + Math.sin(now * 0.03) * 2;
  c.save();
  c.font = `800 28px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 4; c.strokeStyle = PAPER_LIGHT; c.strokeText('!', x, y);
  c.fillStyle = '#d3241c'; c.fillText('!', x, y);
  c.restore();
}

function drawArrow(c, a) {
  const ang = Math.atan2(a.vy, a.vx), cs = Math.cos(ang), sn = Math.sin(ang);
  const tx = a.x - cs * 26, ty = a.y - sn * 26;
  strokeLine(c, tx, ty, a.x, a.y, '#5a4630', 2);
  c.fillStyle = '#9aa3ad';
  c.beginPath();
  c.moveTo(a.x + cs * 6, a.y + sn * 6);
  c.lineTo(a.x - sn * 3, a.y + cs * 3);
  c.lineTo(a.x + sn * 3, a.y - cs * 3);
  c.closePath(); c.fill();
  c.strokeStyle = '#c0392b'; c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(tx, ty); c.lineTo(tx - cs * 5 - sn * 4, ty - sn * 5 + cs * 4);
  c.moveTo(tx, ty); c.lineTo(tx - cs * 5 + sn * 4, ty - sn * 5 - cs * 4);
  c.stroke();
}

/* 스틱 말. mount.moving / mount.gait 로 질주·정지. 반환=안장 bob */
function drawHorseBody(c, now, ink, soft, mount) {
  const moving = !!(mount && mount.moving);
  const gait = (mount && mount.gait) || 0;
  const breath = Math.sin(now * 0.008) * 0.7;
  const bob = moving ? Math.sin(gait * 2) * 2.8 : breath;
  const lean = moving ? 4 : 0;
  const y = bob;
  const hip = { x: -26 - lean * 0.3, y: -44 + y };
  const withers = { x: 30 + lean * 0.2, y: -48 + y - (moving ? 1 : 0) };
  const neck = { x: 52 + lean, y: -70 + y - (moving ? 4 : 0) };
  const head = { x: 70 + lean * 1.2, y: -78 + y - (moving ? 5 : 0) };
  const nose = { x: 88 + lean * 1.3, y: -70 + y - (moving ? 3 : 0) };

  c.lineCap = 'round'; c.lineJoin = 'round';
  strokeLine(c, hip.x, hip.y, withers.x, withers.y, ink, 12);
  strokeLine(c, hip.x, hip.y, withers.x, withers.y, soft, 8);
  strokeLine(c, withers.x, withers.y, neck.x, neck.y, ink, 8);
  strokeLine(c, withers.x, withers.y, neck.x, neck.y, soft, 5);

  c.fillStyle = soft;
  c.beginPath(); c.arc(head.x, head.y, 10, 0, TAU); c.fill();
  c.strokeStyle = ink; c.lineWidth = 2.3;
  c.beginPath(); c.arc(head.x, head.y, 10, 0, TAU); c.stroke();
  strokeLine(c, head.x + 5, head.y + 2, nose.x, nose.y, ink, 4.2);
  c.fillStyle = ink;
  c.beginPath(); c.arc(head.x + 3, head.y - 2, 1.6, 0, TAU); c.fill();
  strokeLine(c, head.x - 2, head.y - 9, head.x - 3, head.y - 20, ink, 2.2);
  strokeLine(c, head.x + 3, head.y - 9, head.x + 5, head.y - 18, ink, 2.2);

  c.strokeStyle = ink; c.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const t = i / 2;
    const mx = withers.x + (neck.x - withers.x) * t;
    const my = withers.y + (neck.y - withers.y) * t;
    const flap = moving ? Math.sin(gait * 3 + i) * 2 : 0;
    c.beginPath(); c.moveTo(mx, my - 1); c.lineTo(mx - 7 - flap, my - 12); c.stroke();
  }

  strokeLine(c, -4, -50 + y, 16, -50 + y, ink, 4);
  strokeLine(c, -2, -46 + y, 14, -46 + y, soft, 3);

  /* 질주: 대각 페어 갤럽. 정지: 다리 곧게 */
  const legPose = (phase, side) => {
    if (!moving) {
      return {
        midX: side * 2, midY: -16,
        footX: side * 3, footY: 0,
      };
    }
    const a = gait + phase;
    const swing = Math.sin(a);
    const lift = Math.max(0, -Math.cos(a)) * 10;
    return {
      midX: swing * 11, midY: -16 - lift * 0.35,
      footX: swing * 16, footY: -lift,
    };
  };
  const legs = [
    { top: { x: -20, y: -42 + y }, ...legPose(0, -1), col: soft },
    { top: { x: -8, y: -42 + y }, ...legPose(Math.PI, 1), col: ink },
    { top: { x: 18, y: -44 + y }, ...legPose(Math.PI * 0.5, -1), col: soft },
    { top: { x: 32, y: -44 + y }, ...legPose(Math.PI * 1.5, 1), col: ink },
  ];
  for (const L of legs) {
    const mx = L.top.x + L.midX, my = L.midY + y * 0.15;
    const fx = L.top.x + L.footX, fy = L.footY;
    strokeLine(c, L.top.x, L.top.y, mx, my, L.col, 5);
    strokeLine(c, mx, my, fx, fy, ink, 4.4);
    strokeLine(c, fx - 1, fy, fx + 7, fy, ink, 3);
  }

  const tailSwing = moving ? Math.sin(gait * 1.5) * 10 : Math.sin(now * 0.01) * 3;
  c.strokeStyle = ink; c.lineWidth = 3;
  c.beginPath();
  c.moveTo(hip.x - 3, hip.y - 1);
  c.quadraticCurveTo(hip.x - 26, hip.y + 6 + tailSwing * 0.2, hip.x - 18 + tailSwing * 0.15, hip.y + 26);
  c.stroke();
  return bob;
}

/* 안장에 앉은 기수 — 말 등과 한 덩어리로 보이게 */
function drawSeatedRider(c, p, basePose, now, ink, soft, bob) {
  const ch = dressed(p);
  const lean = clamp(p.vx * p.f * 0.35, -4, 6);
  const hip = { x: 4 + lean * 0.2, y: -52 + bob };
  const sh = { x: 8 + lean, y: -78 + bob };
  const hd = { x: 10 + lean * 1.1, y: -96 + bob };
  const me = { x: sh.x + 14, y: sh.y + 8 };
  const mh = { x: sh.x + 28 + lean * 0.3, y: sh.y + 4 + Math.sin(now * 0.02) * 2 };
  const oe = { x: sh.x - 10, y: sh.y + 10 };
  const oh = { x: sh.x - 4, y: hip.y - 2 }; /* 고삐 손 */
  const seat = {
    ...basePose, hip, sh, hd, me, mh, oe, oh,
    w: basePose.w, ow: basePose.ow, grip: basePose.grip,
    kb: { x: hip.x - 8, y: hip.y + 10 }, fb: { x: hip.x - 14, y: hip.y + 18 },
    kf: { x: hip.x + 10, y: hip.y + 10 }, ff: { x: hip.x + 16, y: hip.y + 18 },
  };

  if (ch.id === 'caocao') drawCape(c, p, seat, now);

  /* 고삐 팔 */
  limb(c, sh, oe, oh, soft, 3.6);
  strokeLine(c, oh.x, oh.y, 40, -54 + bob, soft, 1.6);

  /* 다리: 말 옆구리로 감아 안장에 앉은 형태 */
  strokeLine(c, hip.x - 2, hip.y, hip.x - 12, hip.y + 12, soft, 4.2);
  strokeLine(c, hip.x - 12, hip.y + 12, hip.x - 8, hip.y + 22, soft, 3.6);
  strokeLine(c, hip.x + 2, hip.y, hip.x + 14, hip.y + 12, ink, 4.2);
  strokeLine(c, hip.x + 14, hip.y + 12, hip.x + 10, hip.y + 22, ink, 3.6);

  strokeLine(c, hip.x, hip.y, sh.x, sh.y, ink, 8.5);
  strokeLine(c, hip.x, hip.y, sh.x, sh.y, p.body || ch.body, 5.2);
  if (ch.id === 'guanyu') strokeLine(c, sh.x - 1, sh.y + 2, hip.x + 1, hip.y - 4, '#2f8a4d', 2);
  else if (isFei(ch.id) || ch.id === 'lubu' || ch.id === 'liubei') {
    const bx = hip.x + (sh.x - hip.x) * 0.2, by = hip.y + (sh.y - hip.y) * 0.2;
    strokeLine(c, bx - 5, by, bx + 5, by - 1, ch.accent, 3.2);
  }

  strokeLine(c, sh.x, sh.y, hd.x, hd.y, ink, 3.6);
  drawHead(c, ch, p, seat, now, ink);

  const wid = weaponId(p);
  if (wid === 'bow' || wid === 'longbow') drawBow(c, p, seat, ink);
  else drawWeapon(c, wid, mh.x, mh.y, seat.w, p.ws, now, ink, seat.grip);
  limb(c, sh, me, mh, ink, 4.2);
  if (WEAPONS[wid].dual) drawWeapon(c, wid, oh.x, oh.y - 8, seat.ow, p.ws, now, ink);

  c.fillStyle = ink;
  c.beginPath(); c.arc(mh.x, mh.y, 2.8, 0, TAU); c.fill();
  c.beginPath(); c.arc(oh.x, oh.y, 2.4, 0, TAU); c.fill();
  return seat;
}

function drawItem(c, it, now) {
  const bob = Math.sin(now * 0.006 + it.x) * 2;
  const scr = toScreen(it.x, it.y + bob, it.z || 0);
  const x = scr.sx, y = scr.sy, gz = groundSy(it.z || 0);
  const kind = it.kind || 'bun';
  c.save();
  c.globalAlpha = it.life < 90 ? (Math.floor(it.life / 6) % 2 ? 0.4 : 1) : 1;
  c.fillStyle = 'rgba(31,26,23,0.15)';
  c.beginPath(); c.ellipse(x, gz + 2, 12, 3, 0, 0, Math.PI * 2); c.fill();
  if (kind === 'carrot') {
    c.fillStyle = '#e07028'; c.strokeStyle = INK; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 7, y + 6); c.lineTo(x - 7, y + 6); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#2f8a4d'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x - 3, y - 12); c.lineTo(x - 6, y - 20); c.moveTo(x + 2, y - 13); c.lineTo(x + 5, y - 19); c.stroke();
  } else if (kind === 'weapon') {
    c.strokeStyle = INK; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 16, y + 4); c.lineTo(x + 16, y - 8); c.stroke();
    c.fillStyle = it.wep === 'pike' ? '#6b5a45' : '#a8322a';
    c.beginPath(); c.moveTo(x + 16, y - 8); c.lineTo(x + 22, y - 14); c.lineTo(x + 10, y - 10); c.closePath(); c.fill();
    const me = game && game.players[game.me];
    if (me && Math.abs(me.x - it.x) < LOOT_PICK_XZ && Math.abs((me.z || 0) - (it.z || 0)) < Z_HIT) {
      c.font = `700 12px ${SANS}`; c.fillStyle = RED; c.textAlign = 'center';
      c.fillText('Weapon/Strike · pick up', x, y - 28);
    }
  } else if (kind === 'horse') {
    c.save();
    c.translate(x, gz);
    c.scale(0.48, 0.48);
    drawHorseBody(c, now, INK, '#4a423b', { moving: false, gait: 0 });
    c.restore();
  } else {
    c.fillStyle = '#fbf6ea'; c.strokeStyle = INK; c.lineWidth = 1.8;
    c.beginPath(); c.ellipse(x, y, 13, 9, 0, Math.PI, 0); c.lineTo(x + 13, y + 3); c.lineTo(x - 13, y + 3); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = 1.2;
    c.beginPath();
    for (let i = -2; i <= 2; i++) { c.moveTo(x + i * 3, y - 8 + Math.abs(i)); c.quadraticCurveTo(x + i * 1.5, y - 4, x, y - 9); }
    c.stroke();
  }
  c.restore();
}

function drawDizzy(c, p, pose, now) {
  const hx = p.rx + p.f * pose.hd.x, hy = p.ry + pose.hd.y - 20;
  for (let i = 0; i < 3; i++) {
    const a = now * 0.008 + i * (Math.PI * 2 / 3);
    const x = hx + Math.cos(a) * 16, y = hy + Math.sin(a) * 5;
    c.fillStyle = '#e8b04a'; c.strokeStyle = INK; c.lineWidth = 1;
    c.beginPath();
    for (let j = 0; j < 10; j++) {
      const r = j % 2 ? 2.2 : 5, b = j * Math.PI / 5 - Math.PI / 2;
      c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r);
    }
    c.closePath(); c.fill(); c.stroke();
  }
}

const rgbOf = hex => { const n = parseInt(hex.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };

/* 궤적은 지난 그리기 이후의 공격 프레임 사이를 소수 프레임으로 나눠 샘플링한다. 한 프레임에 40°씩 도는 회전도 매끄러운 호가 된다. */
function updateTrails(p, now) {
  trackIdle(p, now);
  const mv = p.af >= 0 && p.st === ST.ATK ? moveOf(p) : null;
  const arms = mv && mv.cape ? (p.af > mv.cape.turn && p.af < mv.cape.cut + 4 ? ['main'] : []) : mv && !arcing(p) ? mv.arms.filter(a => a !== 'fist' && a !== 'body' && a !== 'arrow' && a !== 'cord') : [];
  for (const arm of Object.keys(p.trails)) {
    if (arms.includes(arm)) continue;
    p.trails[arm].splice(0, 3);
    if (!p.trails[arm].length) delete p.trails[arm];
  }
  if (!arms.length) { p.trailAf = -1; p.trI = [p.iw, p.rw]; return; }
  if (p.af === p.trailAf) return;
  const from = p.trailAf >= 0 && p.trailAf < p.af ? p.trailAf : p.af - 0.34;
  const steps = Math.max(1, Math.min(6, Math.ceil((p.af - from) * 3)));
  const q = Object.assign({}, p), [iw, rw] = p.trI || [p.iw, p.rw];
  p.trI = [p.iw, p.rw];
  for (let s = 1; s <= steps; s++) {
    q.af = from + (p.af - from) * s / steps;
    q.iw = mix(iw, p.iw, s / steps); q.rw = mix(rw, p.rw, s / steps); /* the idle fades out evenly along the trail */
    const pose = computePose(q, now);
    for (const arm of arms) {
      const sg = bladeSeg(q, pose, arm, p.rx, p.ry);
      const t = p.trails[arm] || (p.trails[arm] = []);
      t.push([sg.ax + (sg.bx - sg.ax) * 0.3, sg.ay + (sg.by - sg.ay) * 0.3, sg.bx, sg.by]);
      if (t.length > 16) t.shift();
    }
  }
  p.trailAf = p.af;
}

function drawTrail(c, p) {
  const col = rgbOf(CHAR[p.c].fx || '#4a423b');
  const big = p.mv === 's' || (p.af >= 0 && moveOf(p).fin);
  for (const t of Object.values(p.trails)) {
    const n = t.length;
    if (n < 2) continue;
    for (let i = 1; i < n; i++) {
      const a = t[i - 1], b = t[i], k = i / n;
      c.fillStyle = `rgba(${col},${(k * k * (big ? 0.6 : 0.42)).toFixed(3)})`;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a[2], a[3]); c.lineTo(b[2], b[3]); c.lineTo(b[0], b[1]); c.closePath(); c.fill();
    }
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(t[0][2], t[0][3]);
    for (let i = 1; i < n; i++) c.lineTo(t[i][2], t[i][3]);
    c.strokeStyle = `rgba(${col},0.7)`; c.lineWidth = big ? 5 : 3.5; c.stroke();
    c.strokeStyle = 'rgba(255,253,240,0.85)'; c.lineWidth = big ? 2 : 1.3; c.stroke();
  }
}

/* the Reveler's wine amphora, mouth up, painted band. There is only one kind, at every size */
function drawAmphora(c, lw = 1.8) {
  c.fillStyle = '#b5652f'; c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-7, -20); c.lineTo(7, -20); c.lineTo(6, -13); c.bezierCurveTo(21, -8, 20, 14, 7, 21); c.lineTo(-7, 21); c.bezierCurveTo(-20, 14, -21, -8, -6, -13); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#2a1c14'; c.fillRect(-15.6, -3, 31.2, 5); c.fillRect(-14, 6, 28, 2);
  for (const q of [-1, 1]) { c.lineWidth = 3; c.beginPath(); c.moveTo(q * 6, -18); c.quadraticCurveTo(q * 20, -20, q * 15, -6); c.stroke(); }
}

function drawJar(c, a, s = 1) {
  c.save();
  c.translate(a.x, a.y); c.scale(s * 0.6, s * 0.6); c.rotate(a.a ?? (a.life || 0) * -0.3 * Math.sign(a.vx || 1));
  drawAmphora(c, 2.8);
  c.restore();
}

/* Attack marker shown in front of a fighter while an attack winds up: where the blow will land.
 * Above the head = overhead (block standing), feet = low (block crouching), chest/head = mid/high.
 * Ink, one arrow = light. Amber, two arrows = heavy (it may be a feint). Red is kept for what blocking cannot stop. */
const TELL = { o: ['OVERHEAD', -160], h: ['HIGH', -108], m: ['MID', -74], l: ['LOW', -20] };
const AMBER = '#c98a12', AMBER_WORD = '#ffc53d', RED_HOT = '#e0201a';
/* red is only a warning while they can still do something about it: a special out of a landed heavy is already a hit */
const redSeen = p => redOn(p) && !(p.mv === 's' && game.players[1 - p.idx].st === ST.HIT);
function drawShimmer(c, x, y, t) {
  c.save(); c.lineCap = 'round'; c.lineWidth = 2.2;
  for (let i = -3; i < 4; i += 2) {
    c.strokeStyle = Math.abs(i) > 1 ? 'rgba(31,143,181,0.8)' : 'rgba(255,253,240,0.8)'; c.beginPath();
    for (let k = 0; k <= 12; k++) c.lineTo(x + i * 15 + Math.sin(k * 0.95 + t * 0.8 + i) * 4.5, y - 4 - k * 10);
    c.stroke();
  }
  c.restore();
}
/* what to write over a hero's own away + S: [word, what to do about it (Easy CPU and tutorial), shape] */
function toolTell(p, mv) {
  const o = game.players[1 - p.idx];
  if (mv.cape) return p.af <= mv.cape.off ? ['CAPE', 'GRAB OR WAIT', 'cape'] : ['OPEN', 'HIT HIM', 'open'];
  if (mv.arc) return ['FLIP', (p.af < mv.arc[0] ? (arcGoal(p, o) - o.x) * (p.x - o.x) < 0 : (p.x - o.x) * p.f > 0 || p.af < mv.arc[1] && Math.abs(p.vx) > 2) ? 'BLOCK THE OTHER WAY' : 'BLOCK', 'flip'];
  if (mv.evade) return p.af <= mv.evade[1] ? ['MIRAGE', 'WAIT, THEN BLOCK'] : ['MID', 'BLOCK'];
  if (mv.once) return p.af <= mv.armor[1] && !p.abs ? ['ARMOUR', 'GRAB OR BLOCK', 'shield'] : ['MID', 'BLOCK'];
  return mv.cord ? ['HIGH', 'DUCK OR BLOCK'] : ['MID', 'STAY BACK OR BLOCK'];
}
/* the first three matches in which this player meets a cape or a ghost, it also says what to do about it */
function newTo(what) {
  const N = game.newTo || (game.newTo = {});
  if (N[what] == null) {
    N[what] = 9;
    try { N[what] = localStorage.getItem('sb_' + what) | 0; localStorage.setItem('sb_' + what, N[what] + 1); } catch (e) { /* private mode */ }
  }
  return N[what] < 3;
}
const capeNew = () => newTo('cape'), ghostNew = () => newTo('ghost');
function drawTell(c, p) {
  const mv = moveOf(p), first = firstActive(mv);
  if (redSeen(p)) { drawDodge(c, p, mv); return; }
  if (p.mv === 's' || p.mv === 'j' || p.mv === 'as' || p.mv === 'ag' || first > 900 || p.af >= (mv.cape ? 61 : mv.hits[0] && mv.hits[0].anti ? mv.lastHitEnd : first)) return;
  if (mv.ub) { /* a red finisher on its way: the word stands where DODGE will be */
    c.save(); c.translate(clamp(p.rx, 70, W - 70), Math.max(92, p.ry - 176));
    c.font = `italic 900 24px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 7; c.strokeStyle = INK; c.strokeText('RED', 0, 0); c.fillStyle = '#ff7a63'; c.fillText('RED', 0, 0);
    c.restore();
    return;
  }
  const hit = mv.hits[0], lv = hit ? hit.lv || 'm' : 'm', heavy = p.ghost ? HEAVY_MOVES.has(p.mv) || p.mv === 'c3' : hit ? !!hit.hv : p.mv !== 'c3' && p.mv !== 'dl';
  const tool = p.mv === 'bh' && HERO_TOOL[p.c] ? toolTell(p, mv) : null, icon = tool && tool[2];
  const label = tool ? tool[0] : hit ? TELL[lv][0] : mv.puck ? 'LOW' : mv.call ? 'ARROWS' : p.c === 'huangzhong' || p.c === 'calavera' ? 'HIGH' : 'RANGED', dy = tool ? (p.c === 'zhangfei' ? -186 : p.c === 'guanyu' || p.c === 'lubu' ? -214 : mv.cape ? -172 : -160) : hit ? TELL[lv][1] : mv.puck ? -20 : -100;
  const k = clamp(p.af / first, 0, 1), s = (heavy ? 12 : 9) * (0.75 + 0.45 * k);
  const open = icon === 'open', col = open ? '#4f9e45' : heavy ? AMBER : INK, word = open ? '#b5ee9a' : heavy ? AMBER_WORD : INK, edge = heavy ? INK : PAPER_LIGHT;
  const lean = p.mv === 'fs' && p.c !== 'enforcer'; /* head down and forward: keep the marker off the face */
  c.save();
  if (tool) c.translate(clamp(p.rx, 100, W - 100), Math.max(118, p.ry + dy)); /* over the head, clear of both fighters */
  else c.translate(p.rx + p.f * (lv === 'o' && hit ? (p.ghost ? 48 : 30) : lean ? clamp(Math.abs(game.players[1 - p.idx].rx - p.rx) - 22, 52, 78) : 52), p.ry + dy);
  c.globalAlpha = heavy ? 0.8 + 0.2 * k : 0.5 + 0.5 * k;
  c.save();
  if (lv === 'o' && hit) c.rotate(Math.PI / 2); else if (p.f < 0) c.scale(-1, 1);
  if (icon === 'cape') {
    /* a cloth on a stick */
    shape(c, [[-13, -9], [14, -9], [17, 12], [9, 9], [2, 14], [-6, 9], [-15, 13]], col, 2.4);
    strokeLine(c, -5, -5, -6, 5, INK, 1.8); strokeLine(c, 5, -5, 6, 5, INK, 1.8); strokeLine(c, -19, -10, 19, -10, INK, 5); strokeLine(c, -18, -10, 18, -10, '#f3dda4', 2);
  } else if (open) {
    /* straight down at him */
    shape(c, [[-5, -11], [5, -11], [5, 1], [13, 1], [0, 15], [-13, 1], [-5, 1]], col, 2.4);
  } else if (icon) {
    /* over and down again, or a shield */
    const path = icon === 'flip' ? () => { c.beginPath(); c.arc(0, 6, 15, Math.PI, -0.2); } : () => { c.beginPath(); c.moveTo(-12, -13); c.lineTo(12, -13); c.lineTo(12, 1); c.quadraticCurveTo(10, 11, 0, 17); c.quadraticCurveTo(-10, 11, -12, 1); c.closePath(); };
    path(); c.strokeStyle = INK; c.lineWidth = icon === 'flip' ? 9 : 5; c.stroke();
    if (icon === 'flip') { c.strokeStyle = col; c.lineWidth = 5; c.stroke(); shape(c, [[7, 3], [24, 3], [15.5, 15]], col, 2); } else { c.fillStyle = col; c.fill(); strokeLine(c, 0, -9, 0, 11, INK, 2.4); strokeLine(c, -8, -2, 8, -2, INK, 2.4); }
  } else for (const x of heavy ? [-s * 0.95, s * 0.15] : [0]) {
    c.beginPath(); c.moveTo(x + s, 0); c.lineTo(x - s * 0.7, -s * 0.9); c.lineTo(x - s * 0.2, 0); c.lineTo(x - s * 0.7, s * 0.9); c.closePath();
    c.lineWidth = 2; c.strokeStyle = heavy ? INK : PAPER_LIGHT; c.fillStyle = col; c.fill(); c.stroke();
  }
  c.restore();
  const ty = -s - 9 - (lv === 'o' && hit ? s * 0.8 : 0);
  c.font = `800 14px ${HEAD}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = heavy ? 4 : 3; c.strokeStyle = edge; c.strokeText(label, 0, ty);
  c.fillStyle = word; c.fillText(label, 0, ty);
  /* against the Easy CPU and in the tutorial: what to do about it */
  const coach = (easyHelp() && p.idx === 1 || (mv.cape && p.idx !== game.me && !game.trailer && capeNew())) && !mv.walk && (tool ? tool[1] : !hit && label === 'HIGH' ? 'DUCK OR BLOCK' : { OVERHEAD: 'BLOCK STANDING', LOW: 'CROUCH AND BLOCK' }[mv.toss ? 'OVERHEAD' : label]); /* the lobbed jar comes down from above */
  if (coach) { c.globalAlpha = 1; c.lineWidth = 4; c.strokeText(coach, 0, s + 12); c.fillText(coach, 0, s + 12); }
  c.restore();
}

/* the last half second before a red blow: a ring that closes on the attacker and the word DODGE, so it does not hang on the colour */
function drawDodge(c, p, mv) {
  const k = clamp((p.af - mv.flash) / Math.max(1, mv.red - mv.flash), 0, 1), rad = 104 - 74 * k;
  c.save();
  if (k < 1) {
    c.lineWidth = 9; c.strokeStyle = 'rgba(31,26,23,0.75)'; c.beginPath(); c.arc(p.rx, p.ry - 66, rad, 0, TAU); c.stroke();
    c.lineWidth = 5; c.strokeStyle = RED_HOT; c.stroke();
  }
  c.restore();
  dodgeWord(c, p.rx, p.ry - 196, k, easyHelp() && p.idx === 1);
}
function dodgeWord(c, x, y, k, hint) {
  const s = 1 + 0.25 * (1 - Math.min(1, k * 4));
  c.save();
  c.translate(clamp(x, 70, W - 70), Math.max(92, y)); c.scale(s, s);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.font = `italic 900 42px ${HEAD}`; c.lineWidth = 9; c.strokeStyle = INK; c.strokeText('DODGE', 0, 0);
  c.lineWidth = 4; c.strokeStyle = RED_HOT; c.strokeText('DODGE', 0, 0); c.fillStyle = '#fff6e0'; c.fillText('DODGE', 0, 0);
  if (hint) { c.font = `800 16px ${HEAD}`; c.lineWidth = 5; c.strokeStyle = INK; c.strokeText('JUMP OR DASH', 0, 29); c.fillStyle = '#fff6e0'; c.fillText('JUMP OR DASH', 0, 29); }
  c.restore();
}

/* the red glow: the fighter's own outline, weapon included, painted red. Dull and growing while a finisher winds up, bright once it flashes */
let redCv = null;
function redShape(p, now) {
  if (!redCv) { redCv = document.createElement('canvas'); redCv.width = 780; redCv.height = 480; }
  const c = redCv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, 780, 480);
  c.setTransform(1.5, 0, 0, 1.5, 390, 450);
  drawFighter(c, p, now, 0, 0, 1);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in';
  c.fillStyle = redSeen(p) ? RED_HOT : '#9c2018'; c.fillRect(0, 0, 780, 480);
}
function drawGlow(c, x, y, a, rad) {
  c.globalAlpha = a;
  for (let i = 0; i < (rad ? 10 : 1); i++) c.drawImage(redCv, x - 260 + Math.cos(i * TAU / 10) * rad, y - 300 + Math.sin(i * TAU / 10) * rad, 520, 320);
  c.globalAlpha = 1;
}

/* ----------------------------- calls to the crowd -----------------------------
 * A ring on the sand shows where it lands: amber arrows can be blocked, the red one is a stone from a catapult. An inner ring
 * grows until it fills the outer one, and then it is there. Everything is drawn from the mark and the steps left. */
const CALL = { volley: CHAR.caocao.backHeavy.call, stone: CHAR.caocao.special.call };
/* the height of the wall the front row stands behind, at x */
const wallTop = x => (currentArena().place === 'colosseum' ? 361 - 19.7 * ((x - W / 2) / 480) ** 2 : 344);
function drawMark(c, x, half, k, col, word, hint) {
  const y = GROUND + 5, q = 0.26, oval = r => { c.beginPath(); c.ellipse(x, y, r, r * q, 0, 0, TAU); };
  c.save(); c.lineJoin = 'round';
  oval(half); c.globalAlpha = 0.28; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
  if (k > 0) { oval(half * k); c.globalAlpha = 0.5; c.fill(); c.globalAlpha = 1; }
  oval(half); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4.5; c.strokeStyle = col; c.stroke();
  /* a pointer on each side */
  for (const d of [-1, 1]) shape(c, [[x + d * (half + 5), y], [x + d * (half + 19), y - 8], [x + d * (half + 19), y + 8]], col, 2.4);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = INK;
  const tx = clamp(x, 76, W - 76);
  c.font = `italic 900 22px ${HEAD}`; c.lineWidth = 6; c.strokeText(word, tx, y + 27); c.fillStyle = col === AMBER ? AMBER_WORD : '#fff6e0'; c.fillText(word, tx, y + 27);
  if (hint) { c.font = `800 16px ${HEAD}`; c.lineWidth = 5; c.strokeText(hint, tx, y + 47); c.fillText(hint, tx, y + 47); }
  c.restore();
}
/* an archer in the front row: up from behind the wall, shoots, down again */
function drawArcher(c, x, up, d, loose) {
  const y = wallTop(x);
  c.save(); c.beginPath(); c.rect(x - 40, y - 90, 80, 90); c.clip();
  c.translate(x, y + 40 - 40 * up); c.scale(d, 1); c.lineCap = 'round'; c.lineJoin = 'round';
  shape(c, [[-9, 6], [-7, -16], [0, -20], [7, -16], [9, 6]], '#b4483c', 1.8);
  blob(c, 0, -26, 6.4, 6.8, '#e8bd92', 1.8); c.fillStyle = '#5a3a22'; c.beginPath(); c.arc(0, -28, 6.6, Math.PI, 0); c.fill();
  /* the bow points up over the arena */
  c.translate(4, -16); c.rotate(-0.95);
  strokeLine(c, 0, 0, 17, 0, INK, 3.4);
  c.strokeStyle = INK; c.lineWidth = 4.4; c.beginPath(); c.arc(4, 0, 17, -1.15, 1.15); c.stroke(); c.strokeStyle = '#a9743c'; c.lineWidth = 2; c.stroke();
  const s = loose ? 11 : 1;
  c.strokeStyle = PAPER_LIGHT; c.lineWidth = 1.1; c.beginPath(); c.moveTo(11, -15.5); c.lineTo(s, 0); c.lineTo(11, 15.5); c.stroke();
  if (!loose) strokeLine(c, s, 0, 25, 0, '#5a4630', 2);
  c.restore();
}
/* under the fighters: craters, rings and archers */
function drawCallsBelow(c, g) {
  for (const m of fx.marks) {
    const a = clamp(m.life / (m.max * 0.5), 0, 1), y = GROUND + 5;
    c.save(); c.globalAlpha = a;
    if (m.pit) {
      blob(c, m.x, y, 42, 10, 'rgba(60,40,24,0.35)', 0); blob(c, m.x, y + 1, 30, 6.4, 'rgba(40,26,18,0.6)', 0);
      for (const [dx, dy, r] of [[-36, 3, 6], [-20, 8, 4], [14, 9, 5], [35, 2, 7], [24, -5, 4]]) blob(c, m.x + dx, y + dy, r, r * 0.7, '#a49a8c', 1.4);
    } else for (const [dx, ang] of [[-22, 1.15], [3, 1.3], [23, 1.45]]) drawArrow(c, { x: m.x + dx, y: y + 2, vx: Math.cos(ang), vy: Math.sin(ang) });
    c.restore();
  }
  for (const a of g.projs || []) {
    const C = CALL[a.kind];
    if (!C) continue;
    const k = 1 - a.life / C.life, easy = easyHelp() && a.owner.idx === 1;
    if (a.kind === 'stone') drawMark(c, a.x, C.half, k, RED_HOT, 'CATAPULT', '');
    else {
      const d = a.x >= a.y ? 1 : -1, up = ease01(Math.min((C.life - a.life + 1) / 5, a.life / 7));
      for (let i = -1; i < 2; i++) drawArcher(c, a.y + i * 30, up, d, a.life < C.life - 6);
      drawMark(c, a.x, C.half, k, AMBER, 'ARROWS', easy ? 'STEP OUT OR BLOCK' : '');
    }
  }
  /* the thumb is out: the ring still follows them */
  for (const p of g.players) {
    const mv = p.af >= 10 && p.st === ST.ATK ? moveOf(p) : null, o = g.players[1 - p.idx];
    if (mv && mv.call && mv.call.kind === 'stone' && p.af < mv.call.f && o && !o.fin) drawMark(c, o.rx, mv.call.half, 0, '#9c2018', 'CATAPULT', easyHelp() && p.idx === 1 ? 'WAIT FOR DODGE' : '');
  }
}
/* over the fighters: arrows, the stone, and DODGE over the red ring */
function drawCallsAbove(c, g) {
  for (const a of g.projs || []) {
    const C = CALL[a.kind];
    if (!C) continue;
    if (a.kind === 'volley') {
      const N = C.life - 6, k = 1 - a.life / N, q = clamp(k, 0, 1);
      if (k >= 0) for (let i = -1; i < 2; i++) {
        const x0 = a.y + i * 30, y0 = wallTop(x0) - 40, x1 = a.x + i * 22, y1 = GROUND + 4;
        const x = mix(x0, x1, q), y = mix(y0, y1, q) - 4 * 235 * q * (1 - q);
        const s = 0.5 + 0.5 * Math.min(1, q * 2); /* small at the far wall, full size over the sand */
        at(c, x, y, Math.atan2(y1 - y0 - 4 * 235 * (1 - 2 * q), x1 - x0), () => { c.scale(s, s); flyArrow(c, 0, 0, 0); });
      }
      continue;
    }
    const k = 1 - a.life / C.life, d = a.y < 0 ? -1 : 1, x = a.x - d * 240 * (1 - k), y = mix(-80, GROUND - 26, Math.pow(k, 1.35));
    for (let i = -1; i < 2; i++) strokeLine(c, x - d * 34 + i * 12, y - 40 - i * d * 10, x - d * 70 + i * 12, y - 84 - i * d * 10, 'rgba(255,253,240,0.6)', 3);
    drawStone(c, x, y, k * 5 * d, 1.5);
    const v = g.players[1 - a.owner.idx];
    if (a.spc && v.st === ST.HIT) continue; /* out of a landed heavy it is already a hit */
    dodgeWord(c, a.x, GROUND - 196, k, easyHelp() && a.owner.idx === 1);
  }
}

function drawPuck(c, a) {
  const d = a.vx >= 0 ? 1 : -1;
  c.save(); c.translate(a.x, a.y);
  /* speed lines on the sand behind it */
  c.strokeStyle = 'rgba(31,26,23,0.3)'; c.lineWidth = 2; c.lineCap = 'round';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-d * (12 + i * 9), -2 + i * 2.5); c.lineTo(-d * (30 + i * 12), -2 + i * 2.5); c.stroke(); }
  c.fillStyle = '#17171a'; c.strokeStyle = '#f3ead2'; c.lineWidth = 1.2;
  c.beginPath(); c.ellipse(0, 0, 8, 3.6, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(-1, -1.2, 5, 1.2, 0, 0, TAU); c.fill();
  c.restore();
}

/* ----------------------------- drawing an execution -----------------------------
 * fx.xs is the scene being shown. It is worked out from the attacker's packed state (place, side, frame), so host and guest
 * see the same thing, and it stays up until the next round so nothing vanishes next to the body. */
const LAID = [72, -3]; /* where the loser's weapon lies */

function bodyPoint(p, pose, k) {
  if (p.rag) return p.rag.pts[k];
  const turned = p.st === ST.HELD, a = turned ? -(p.spin || 0) : 0, piv = turned ? p.piv || 0 : 0, x = pose[k].x, y = pose[k].y + piv;
  return { x: p.rx + p.f * (x * Math.cos(a) - y * Math.sin(a)), y: p.ry + x * Math.sin(a) + y * Math.cos(a) - piv };
}

function trackScene(g, now) {
  let s = fx.xs;
  const p = g.players.length === 2 ? g.players.find(isExec) : null;
  if (p) {
    const S = sceneOf(p);
    if (!s || s.p !== p || s.S !== S || p.gt < s.t) s = fx.xs = { p, q: g.players[1 - p.idx], S, t: 0, marks: {} };
    const was = s.t;
    s.t = p.gt; s.dir = sceneDir(p, S); s.org = p.x - s.dir * (S.ax ? sampleKeys(S.ax, p.gt)[0] : 0);
    s.wx = x => s.org + s.dir * x;
    for (const [t, fn] of S.cue) if (was < t && s.t >= t) fn(s);
  } else if (s) {
    if (g.phase !== PHASE.KO || g.players[s.p.idx] !== s.p) { fx.xs = null; return null; }
    s.t = s.S.len;
  }
  if (!s) return null;
  const pose = {}, pt = (w, k) => { const b = bodyPoint(w, w.rag ? null : pose[w.idx] || (pose[w.idx] = computePose(w, now)), k); return { x: (b.x - s.org) * s.dir, y: b.y - GROUND }; };
  s.a = k => pt(s.p, k); s.v = k => pt(s.q, k);
  s.mark = (name, fn) => s.marks[name] || (s.marks[name] = fn()); /* a place remembered from the first time it is asked for */
  const hd = s.v('hd'), sh = s.v('sh');
  s.va = Math.atan2(hd.x - sh.x, sh.y - hd.y); /* which way the loser's neck points: 0 = upright */
  return s;
}

function drawScene(c, s, over, now) {
  c.save(); c.translate(s.org, GROUND); c.scale(s.dir, 1); c.lineCap = 'round'; c.lineJoin = 'round';
  const wid = weaponId(s.q);
  if (!over && s.q.st === ST.HELD && !WEAPONS[wid].nodrop) {
    const k = part01(s.t, 0, 8), L = s.S.laid || LAID;
    drawWeapon(c, wid, mix(50, L[0], k), mix(-64, L[1], k * k), 1.1 * (1 - k), 1, now, INK);
  }
  if (s.S.draw) s.S.draw(c, s, over);
  c.restore();
}

function render(now, k) {
  const { dpr, scale, ox, oy } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cam = !game ? null : game.trailer ? trailerCam(k) : game.phase === PHASE.WIN ? winCam(k) : null;
  if (cam) {
    /* the arena is one painted picture: enlarge it about the same point as the fighters */
    const px = dpr * (ox + cam[0] * scale), py = dpr * (oy + cam[1] * scale);
    ctx.translate(px, py); ctx.scale(cam[2], cam[2]); ctx.translate(-px, -py);
    ctx.drawImage(bgCanvas, 0, 0);
    sceneMotion(now, k);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else { ctx.drawImage(bgCanvas, 0, 0); sceneMotion(now, k); }
  if (!game) { drawMenuScene(now, k); return; }
  const g = game;
  renderFrame++;
  if (g.phase === PHASE.WIN) winFx(g, k); else g.wcam = null;

  for (const p of g.players) {
    if (g.mode === 'client') {
      const d = Math.hypot(p.x - p.rx, p.y - p.ry, (p.z || 0) - (p.rz || 0));
      if (d > 120) { p.rx = p.x; p.ry = p.y; p.rz = p.z; }
      else { const a = 1 - Math.pow(0.45, k); p.rx += (p.x - p.rx) * a; p.ry += (p.y - p.ry) * a; p.rz += ((p.z || 0) - (p.rz || 0)) * a; }
    } else {
      /* the fight steps slower than the screen redraws: draw each fighter between its last two positions */
      const al = clamp(acc / SIM_MS, 0, 1), jx = p.ox == null ? 0 : p.x - p.ox, jy = p.oy == null ? 0 : p.y - p.oy;
      const smooth = Math.abs(jx) < 40 && Math.abs(jy) < 40;
      p.rx = smooth ? p.x - jx * (1 - al) : p.x; p.ry = smooth ? p.y - jy * (1 - al) : p.y; p.rz = p.z;
    }
    if (p.st === ST.WALK || p.st === ST.GUARD || (p.af >= 0 && moveOf(p).walk)) p.wp += Math.hypot(p.vx, p.vz || 0) * 0.09 * k;
    if (p.gho) {
      const G = p.gho, al = g.mode === 'client' ? 1 - Math.pow(0.45, k) : 0, j = G.x - (G.ox ?? G.x);
      if (g.mode === 'client') G.rx += (G.x - G.rx) * al; else G.rx = Math.abs(j) < 40 ? G.x - j * (1 - clamp(acc / SIM_MS, 0, 1)) : G.x;
      G.wp += Math.abs(G.vx) * 0.09 * k;
    }
    p.hpLag += (p.hp - p.hpLag) * Math.min(1, 0.06 * k);
    if (p.hpLag < p.hp) p.hpLag = p.hp;
    const fast = p.st === ST.DASH || (p.st === ST.ATK && Math.abs(p.vx) > 6.5);
    if (fast && renderFrame % 2 === 0) { p.ghosts.push([p.rx, p.ry, p.rz]); if (p.ghosts.length > 5) p.ghosts.shift(); }
    else if (!fast && p.ghosts.length && renderFrame % 2 === 0) p.ghosts.shift();
    updateTrails(p, now);
    /* knockout tumble: the body spins with the distance it travels, then settles flat on the ground */
    const held = p.st === ST.HELD && g.players.length === 2 ? heldPath(g.players[1 - p.idx]) : null;
    p.rid = p.st === ST.HIT && g.players.length === 2 && riding(g.players[1 - p.idx]); /* caught by an air grab: on their back, somebody on top */
    if (held) { p.spin = held.rot; p.piv = held.piv; }
    else if (p.rid) { p.spin = 1.42; p.piv = 14; }
    else if (p.st === ST.KO || p.st === ST.DOWN || (p.st === ST.HIT && p.lau)) {
      const s0 = p.spin || 0, pv = p.piv || 0;
      if (!p.g) { p.spin = s0 + 0.016 * Math.hypot(p.rx - (p.lrx ?? p.rx), p.ry - (p.lry ?? p.ry)); p.piv = p.st === ST.KO ? SK.hip : pv + (SK.hip - pv) * Math.min(1, 0.25 * k); }
      else if (p.st === ST.DOWN && p.kt > DOWN_FRAMES - 12) { p.spin = s0 + (nearAngle(0, s0) - s0) * Math.min(1, 0.3 * k); p.piv = pv * Math.pow(0.7, k); } /* getting back up */
      else { p.spin = s0 + (nearAngle(1.42, s0) - s0) * Math.min(1, 0.3 * k); p.piv = pv * Math.pow(0.7, k); }
    } else { p.spin = 0; p.piv = 0; }
    p.lrx = p.rx; p.lry = p.ry;
  }
  {
    /* ragdolls: frozen for the impact, then half speed during the slow-motion finish */
    const ragK = (fx.slow > KO_SLOW * 2 / GAME_SPEED ? 0 : fx.slow > 0 ? k * 0.5 : k) * GAME_SPEED;
    for (const p of g.players) { if (p.st !== ST.KO) p.rag = null; else if (p.rag) stepRag(p.rag, Math.min(ragK, 3)); }
  }

  const shx = (Math.random() - 0.5) * fx.shake, shy = (Math.random() - 0.5) * fx.shake;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (ox + shx * scale), dpr * (oy + shy * scale));
  if (cam) { ctx.translate(cam[0], cam[1]); ctx.scale(cam[2], cam[2]); ctx.translate(-cam[0], -cam[1]); }
  if (fx.zoom > 0.001) {
    const z = 1 + fx.zoom;
    ctx.translate(fx.zx, fx.zy); ctx.scale(z, z); ctx.translate(-fx.zx, -fx.zy);
  }

  for (const st of fx.stains) {
    ctx.fillStyle = `rgba(${st.red ? '140,34,28' : '31,26,23'},${st.a * Math.min(1, st.life / 180)})`;
    ctx.beginPath(); ctx.ellipse(st.x, st.y, st.rx, st.ry, st.rot, 0, TAU); ctx.fill();
  }

  if (g.mode !== 'story') drawCallsBelow(ctx, g);

  const xs = trackScene(g, now), unseen = p => !!xs && xs.p === p && p.st === ST.GRAB && inSpan(xs.S.hide, xs.t);
  if (xs) drawScene(ctx, xs, false, now);

  // 그림자 (발 밑: 점프 높이와 z 깊이 반영)
  for (const p of g.players) {
    if (unseen(p)) continue;
    const gz = groundSy(p.rz || 0);
    const rg = p.st === ST.KO && p.rag ? p.rag.pts.hip : null;
    const hgt = rg ? Math.max(0, gz - rg.y - 30) : Math.max(0, gz - toScreen(p.rx, p.ry, p.rz || 0).sy), sc = clamp(1 - hgt / 320, 0.3, 1);
    const scx = rg ? rg.x : toScreen(p.rx, GROUND, p.rz || 0).sx;
    const mounted = !!p.mount;
    ctx.fillStyle = `rgba(31,26,23,${(mounted ? 0.28 : 0.22) * sc})`;
    ctx.beginPath(); ctx.ellipse(scx, gz + 3, (mounted ? 72 : 30) * sc, (mounted ? 14 : 7) * sc, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 대시 잔상
  for (const p of g.players) p.ghosts.forEach((gh, i) => {
    const scr = toScreen(gh[0], gh[1], gh[2] || 0);
    drawFighter(ctx, p, now, scr.sx, scr.sy, 0.1 + i * 0.05);
  });

  if (g.items) for (const it of g.items) drawItem(ctx, it, now);
  if (!xs) for (const p of g.players) if (p.gho) drawLiveGhost(ctx, p.gho, now);

  // 무기 궤적 + 캐릭터: z가 클수록(앞쪽) 나중에 그려 가림
  const order = g.players.slice().sort((a, b) => (a.rz || 0) - (b.rz || 0));
  /* an execution looks the same whoever plays it: the attacker in front, unless the scene takes them behind */
  if (xs) { order[0] = xs.q; order[1] = xs.p; if (xs.S.under && xs.S.under.some(r => inSpan(r, xs.t))) order.reverse(); }
  if (order.length === 2 && (riding(order[0]) || (capeOf(order[0]) && !capeOf(order[1])))) order.reverse(); /* the cape is always drawn in front: it has to be seen, and whoever runs into it goes behind the cloth */
  const meP = g.players[g.me];
  for (const p of order) {
    if (unseen(p)) continue;
    const scr = toScreen(p.rx, p.ry, p.rz || 0);
    drawTrail(ctx, p);
    const fade = g.mode === 'story' && p !== meP && p.st === ST.KO ? clamp(1 - (p.kt - 40) / 30, 0, 1) : 1;
    const rmv = g.mode !== 'story' && p.af >= 0 && p.st === ST.ATK ? moveOf(p) : null, hot = !!rmv && redSeen(p), glow = hot || (!!rmv && !!rmv.ub && p.af < rmv.red);
    if (glow) {
      redShape(p, now);
      if (hot) drawGlow(ctx, scr.sx, scr.sy, 0.16, 11);
      drawGlow(ctx, scr.sx, scr.sy, hot ? 1 : 0.35 + 0.45 * p.af / rmv.flash, hot ? 5 : 1.5 + 2.5 * p.af / rmv.flash);
    }
    const shim = rmv && rmv.evade && p.af >= 4 && p.af <= rmv.evade[1] + 2; /* Mirage: the air ripples and nobody is quite there */
    if (shim) for (const d of [-1, 1, -2, 2]) drawFighter(ctx, p, now, scr.sx + d * (9 + 5 * Math.sin(p.af * 0.9 + d)), scr.sy, Math.abs(d) > 1 ? 0.12 : 0.26);
    const pose = drawFighter(ctx, p, now, scr.sx, scr.sy, shim ? 0.7 : fade);
    if (shim) drawShimmer(ctx, scr.sx - p.f * 12, scr.sy, p.af);
    if (hot) drawGlow(ctx, scr.sx, scr.sy, 0.62, 0);
    if (p !== meP && g.mode === 'story' && p.af >= 0 && p.st === ST.ATK) {
      const mv = moveOf(p);
      const ff = fireFrames(mv);
      const first = mv.hits.length ? mv.hits[0].from : (ff.length ? Math.min(...ff) : 0);
      if (p.af < first) drawWarn(ctx, p, pose, now);
    }
    if (p.dz > 0 && p.st !== ST.KO) drawDizzy(ctx, p, pose, now);
    if (p.st === ST.BLOCK) {
      ctx.strokeStyle = 'rgba(120,160,220,0.55)'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(scr.sx + p.f * 6, scr.sy - 62, 52, p.f > 0 ? -0.9 : Math.PI - 0.9, p.f > 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }

    if (showHitbox) {
      const hb = hurtbox(p, scr.sx, scr.sy);
      ctx.strokeStyle = 'rgba(30,110,220,0.8)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(hb.x0, hb.y0, hb.x1 - hb.x0, hb.y1 - hb.y0);
      const hits = moveOf(p).hits;
      const arms = p.af >= 0 && moveOf(p).arms.length ? moveOf(p).arms : WEAPONS[weaponId(p)].dual ? ['main', 'off'] : ['main'];
      for (const arm of arms) {
        const active = p.af >= 0 && hits.some(h => h.arm === arm && p.af >= h.from && p.af <= h.to);
        const sgm = bladeSeg(p, pose, arm, scr.sx, scr.sy);
        ctx.strokeStyle = active ? 'rgba(230,30,30,0.9)' : 'rgba(230,120,30,0.45)';
        ctx.lineWidth = sgm.r * 2; ctx.lineCap = 'round';
        ctx.globalAlpha = 0.45;
        ctx.beginPath(); ctx.moveTo(sgm.ax, sgm.ay); ctx.lineTo(sgm.bx, sgm.by); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  for (const p of g.players) {
    /* weapon knocked out of a ragdoll's hand */
    if (p.st !== ST.KO || !p.rag || !p.rag.wep) continue;
    const wp = p.rag.wep;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    drawWeapon(ctx, wp.id, wp.a.x, wp.a.y, Math.atan2(wp.b.y - wp.a.y, wp.b.x - wp.a.x), p.ws, now, INK, 0);
    ctx.restore();
  }

  if (xs) drawScene(ctx, xs, true, now);
  if (g.players.length === 2) for (const p of g.players) if (p.c === 'matador' && p.st === ST.GRAB) drawVeil(ctx, p, g.players[1 - p.idx], now);
  if (g.projs) for (const a of g.projs) { if (CALL[a.kind]) continue; if (a.kind === 'jar') drawJar(ctx, a); else if (a.kind === 'puck') drawPuck(ctx, a); else if (a.owner.c === 'calavera') drawDart(ctx, a); else drawArrow(ctx, a); }
  if (g.phase === PHASE.WIN) drawVictoryProps(ctx, g);

  if (g.mode !== 'story' && g.players.length === 2 && g.players[g.me] && !g.trailer && !g.menu) {
    /* duel prompts: break a grab, punish a dazed opponent, execute a beaten one */
    const mine = g.players[g.me], foe = g.players[1 - g.me], key = FINE_POINTER ? 'D' : 'GRAB';
    for (const q of [mine, foe]) if (q.st === ST.GRAB && q.stl === 2 && q.gp >= GP.HOLD && game.players[1 - q.idx].st === ST.HELD) drawNoEscape(ctx, q === mine ? mine.rx : (mine.rx + foe.rx) / 2, GROUND - (q === mine ? 242 : 190)); /* caught with the cape out */
    if (mine.st === ST.HELD && foe.gp === GP.HOLD && foe.gt <= techWin(foe)) drawPrompt(ctx, mine.rx, GROUND - 178, key, 'BREAK FREE', '#d9ae3c', now, 1 - foe.gt / techWin(foe));
    else if (foe.fin && foe.st === ST.HIT) drawPrompt(ctx, foe.rx, foe.ry - 160, key, 'EXECUTE', '#b3261e', now, foe.dz / FINISH_FRAMES);
    else if (foe.dz > 0 && foe.st === ST.HIT && foe.g && g.phase === PHASE.FIGHT) drawPrompt(ctx, foe.rx, foe.ry - 160, key, 'PUNISH', '#d9ae3c', now);
    if (mine.st === ST.GRAB && mine.gp === GP.HOLD) {
      /* holding them: choose a strike or a throw */
      drawPrompt(ctx, mine.rx, GROUND - 204, key, 'STRIKE', '#b3261e', now, 1 - mine.gt / HOLD_FRAMES);
      drawPrompt(ctx, mine.rx, GROUND - 168, FINE_POINTER ? 'arrows' : 'STICK', 'THROW', '#d9ae3c', now);
    }
  }

  // 내 캐릭터 표시
  const me = g.players[g.me];
  if (me && me.st !== ST.KO && !xs && !g.trailer && !g.menu && !(g.saga && g.saga.hold) && g.phase !== PHASE.WIN) {
    const mscr = toScreen(me.rx, me.ry, me.rz || 0);
    const yy = mscr.sy - 150 + Math.sin(now * 0.006) * 3;
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.moveTo(mscr.sx - 7, yy); ctx.lineTo(mscr.sx + 7, yy); ctx.lineTo(mscr.sx, yy + 9); ctx.closePath(); ctx.fill();
  }

  // 타격 이펙트
  for (const s of fx.slashes) {
    const t = s.life / s.max, L = s.len * (1.2 - t * 0.4);
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
    ctx.fillStyle = `rgba(168,40,32,${t * 0.85})`;
    ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.quadraticCurveTo(0, -6 * t - 1, L / 2, 0); ctx.quadraticCurveTo(0, 3 * t, -L / 2, 0); ctx.fill();
    ctx.restore();
  }
  for (const b of fx.bursts) {
    const t = b.life / b.max, r = b.r * (1.3 - t * 0.5);
    const gr = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
    gr.addColorStop(0, `rgba(255,253,240,${(0.95 * t).toFixed(3)})`);
    gr.addColorStop(0.35, `rgba(${b.col},${(0.6 * t).toFixed(3)})`);
    gr.addColorStop(1, `rgba(${b.col},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
  }
  for (const s of fx.streaks) {
    const t = s.life / s.max, d0 = s.len * (1 - t) * 0.6, d1 = d0 + s.len * t;
    const c = Math.cos(s.a), sn = Math.sin(s.a);
    ctx.strokeStyle = `rgba(${s.col},${(0.9 * t).toFixed(3)})`; ctx.lineWidth = s.w * t + 0.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s.x + c * d0, s.y + sn * d0); ctx.lineTo(s.x + c * d1, s.y + sn * d1); ctx.stroke();
  }
  for (const p of fx.parts) {
    ctx.fillStyle = p.col + (p.life / p.max).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const r of fx.rings) {
    ctx.strokeStyle = `rgba(${r.col},${(r.life / r.max * 0.8).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.5, r.w);
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of fx.texts) {
    ctx.globalAlpha = Math.min(1, t.life / 15);
    ctx.font = `italic 800 ${Math.round(t.size * 1.2)}px ${HEAD}`;
    ctx.lineWidth = 4; ctx.strokeStyle = PAPER_LIGHT; ctx.strokeText(t.txt, t.x, t.y);
    ctx.fillStyle = t.col || RED; ctx.fillText(t.txt, t.x, t.y);
    ctx.globalAlpha = 1;
  }
  /* the markers go over both fighters and the damage numbers, or the one drawn last would hide them */
  if (g.menu) return; /* behind the main menu: the fight only, no markers, banners or bars */
  if (g.mode !== 'story') for (const p of order) if (p.af >= 0 && p.st === ST.ATK && !unseen(p)) drawTell(ctx, p);
  if (!xs) for (const p of g.players) if (p.gho) { drawGhostBar(ctx, p); if (p.gho.gs === 2) drawTell(ctx, p.gho); }
  if (g.mode !== 'story') drawCallsAbove(ctx, g);

  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  /* a scene: the intro trailer, or a story dialogue before or after the fight (wide black bars, no HUD) */
  const scene = !!game.trailer || !!(game.saga && game.saga.hold) || game.phase === PHASE.WIN;
  /* no touch buttons and no EXIT over a story scene or the win screen */
  if (scene !== padScene) { padScene = scene; $('pad').classList.toggle('off', scene); $('exitBtn').classList.toggle('off', scene); }
  fx.bars += ((scene ? 42 : fx.slow > 8 || fx.cine > 8 || (inIntro1() && game.pt < IN_B) ? 30 : 0) - fx.bars) * Math.min(1, 0.22 * k);
  if (fx.bars > 0.5) {
    /* the trailer's fight shots keep a taller lower bar: the caption is written on it */
    const bh = fx.bars, bb = bh + (cam && game.trailer ? 34 : 0);
    ctx.fillStyle = 'rgba(20,16,14,0.92)';
    ctx.fillRect(-500, -500, W + 1000, 500 + bh); ctx.fillRect(-500, H - bb, W + 1000, 500 + bb);
  }
  drawImpactFrame(ctx);
  drawCutin(ctx);
  if (!(inIntro1() && game.pt < IN_B) && !scene) drawHUD(ctx);
  if (game.tut) drawTutorial(ctx);
  if (game.trailer ? game.phase === PHASE.KO && game.pt < 80 && !xs : /* the trailer films an execution too close for a banner */ !(game.saga && game.saga.ended)) drawPhaseBanner(ctx);
  if (game.trailer) drawTrailer(ctx, now);
  if (game.phase === PHASE.WIN) drawWinScreen(ctx, game);
  if (g.saga && g.saga.champ) drawChampion(g, now);
  if (me) {
    const ready = me.mp >= METER_MAX;
    if (ready !== spReady) { spReady = ready; $('spBtn').classList.toggle('ready', ready); }
  }

  if (g.mode === 'client' && performance.now() - g.lastRecv > 1500) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 18px ${HEAD}`;
    const ww = ctx.measureText('WEAK CONNECTION').width + 28;
    ctx.fillStyle = '#8e1b1b'; ctx.fillRect(W / 2 - ww / 2, 114, ww, 28);
    ctx.fillStyle = '#f6ecd0'; ctx.fillText('WEAK CONNECTION', W / 2, 129);
  }

  if (fx.flash > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(255,250,235,${fx.flash})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

/* ----------------------------- win screen -----------------------------
 * When a match ends the camera pushes in on the winner, who does their own victory move, their name comes up on the
 * open side of the screen, and three buttons let the player go again, pick another hero or leave. Nothing restarts by itself. */
const SKY_SHOT = -1.35; /* the angle of the Deadeye's victory shot */
const WIN_ZOOM = 1.8;   /* how far the camera pushes in on the winner */

/* which side the winner stands on: -1 = left (the words go on the right), 1 = right, 0 = nobody won */
function winSide(g) {
  const mw = matchWinner(g);
  if (mw < 0) return 0;
  return g.wcam ? g.wcam.s : g.players[mw].x < W / 2 ? -1 : 1;
}

function winCam(k) {
  const g = game, mw = matchWinner(g);
  if (mw < 0) return null;
  const w = g.players[mw];
  if (!g.wcam) g.wcam = { x: w.rx, s: w.rx < W / 2 ? -1 : 1, z: 0 };
  const C = g.wcam;
  C.z += (clamp(g.pt / 30, 0, 1) - C.z) * Math.min(1, 0.14 * k);
  const z = 1 + (WIN_ZOOM - 1) * ease01(C.z);
  if (z < 1.002) return null;
  /* zoom about a point that carries the winner to a quarter of the screen, feet a little above the lower bar */
  const tx = C.s < 0 ? W * 0.25 : W * 0.75, ty = H - 60, d = WIN_ZOOM - 1;
  return [clamp(C.x - (tx - C.x) / d, 0, W), clamp(GROUND - (ty - GROUND) / d, 0, H), z];
}

/* sounds of the victory move, petals thrown from the stands, the dust where the Deadeye's arrow lands */
const VSND = {
  swing: () => Sound.swing(false), heavy: () => Sound.swing(true), whirl: () => Sound.noise(0.14, 900, 2600, 0.9, 0.16),
  thud: () => { Sound.noise(0.16, 300, 90, 0.8, 0.5); Sound.tone(90, 50, 0.16, 'sine', 0.4); },
  thump: () => Sound.tone(130, 60, 0.12, 'sine', 0.5), roar: () => Sound.roar(),
  gulp: () => Sound.tone(260, 170, 0.1, 'sine', 0.22), cheer: () => Crowd.cheer(0.5),
  ring: () => { Sound.tone(1500, 1900, 0.3, 'triangle', 0.16); Sound.tone(2250, 2250, 0.4, 'sine', 0.07); },
  twang: () => Sound.tone(520, 170, 0.22, 'triangle', 0.3), click: () => Sound.tone(900, 700, 0.05, 'square', 0.08),
};
const PETALS = ['rgba(179,38,30,', 'rgba(246,236,208,', 'rgba(233,192,76,'];
function winFx(g, k) {
  const w = g.players[matchWinner(g)];
  if (g.vT == null || g.vT > g.pt) g.vT = -1;
  if (w && w.st !== ST.KO) {
    const V = VICTORY[w.c];
    for (let t = g.vT + 1; t <= g.pt; t++) {
      if (V && V.snd) for (const [f, kind] of V.snd) if (f === t && VSND[kind]) VSND[kind]();
      if (V && V.shot && t === V.shot + 84) for (let i = 0; i < 8; i++) fx.parts.push({ x: w.x + w.f * 64, y: GROUND - 2, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 2.2, r: 2 + Math.random() * 3, life: 22, max: 22, col: 'rgba(120,100,80,', g: 0.08 });
    }
    if (g.pt > 10 && g.pt < 280 && Math.random() < 0.55 * k) {
      fx.parts.push({ x: w.rx + (Math.random() - 0.5) * 560, y: GROUND - 330 - Math.random() * 40, vx: (Math.random() - 0.5) * 1.2, vy: 1 + Math.random() * 1.4, r: 1.6 + Math.random() * 2, life: 170, max: 170, col: PETALS[(Math.random() * 3) | 0], g: 0.004 });
    }
  }
  g.vT = g.pt;
}

/* props of a victory move that live in the arena, not in a hand: the Deadeye's arrow going up and coming back down */
function drawVictoryProps(c, g) {
  const w = g.players[matchWinner(g)], V = w && VICTORY[w.c];
  if (!V || !V.shot || w.st === ST.KO) return;
  const t = g.pt + clamp(acc / SIM_MS, 0, 1) - V.shot, f = w.f, ca = Math.cos(SKY_SHOT), sa = Math.sin(SKY_SHOT);
  if (t >= 0 && t < 30) drawArrow(c, { x: w.rx + f * (6 + ca * 20 * t), y: w.ry - 147 + sa * 20 * t, vx: f * ca, vy: sa });
  const lx = w.rx + f * 64, t2 = t - 74; /* it lands a second and a half later, a step in front of him */
  if (t2 >= 0 && t2 < 10) drawArrow(c, { x: lx - f * 1.6 * (10 - t2), y: GROUND + 4 - (10 - t2) * 46, vx: f * 0.04, vy: 1 });
  else if (t2 >= 10) drawArrow(c, { x: lx, y: GROUND + 4, vx: f * 0.04, vy: 1 });
}

/* the Reveler's wineskin, in his off hand on the win screen (tipped up while he drinks) */
function drawWineskin(c, x, y, tilt, ink) {
  c.save(); c.translate(x, y); c.rotate(tilt || 0);
  c.fillStyle = '#7a4a26'; c.strokeStyle = ink; c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(-2.4, -9); c.lineTo(2.4, -9); c.lineTo(3, -4); c.bezierCurveTo(10, 0, 9, 12, 0, 12); c.bezierCurveTo(-9, 12, -10, 0, -3, -4); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#d9ae3c'; c.fillRect(-3, -10.6, 6, 2.4);
  c.restore();
}

/* where the win screen's words and buttons start: one left line for all of them */
const winLeft = side => (side < 0 ? W * 0.68 - 205 : side > 0 ? W * 0.32 - 205 : W * 0.2);
const DRAW_BAND = [96, 296]; /* a draw is told on a band across the screen, above both fighters' heads */

/* the words of the win screen: victory or defeat, the winner's name, the score and the winner's line */
function drawWinScreen(c, g) {
  const mw = matchWinner(g), t = g.pt + clamp(acc / SIM_MS, 0, 1), a = clamp((t - 16) / 14, 0, 1);
  if (a <= 0 || mw === -2) return;
  const side = winSide(g), P = g.players, px = -(1 - ease01(a)) * 46 * side, x = winLeft(side) + px;
  const slab = (txt, y, size) => { c.font = `italic 900 ${size}px ${HEAD}`; drawSlab(c, txt, x + c.measureText(txt).width / 2, y, size); };
  c.save();
  c.globalAlpha = a; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillStyle = '#17110e'; c.strokeStyle = '#d9ae3c'; c.lineWidth = 3;
  if (mw < 0) {
    const [y0, y1] = DRAW_BAND;
    c.fillRect(-900, y0, W + 1800, y1 - y0);
    c.beginPath(); for (const y of [y0, y1]) { c.moveTo(-900, y); c.lineTo(W + 900, y); } c.stroke();
    slab('DRAW', 176, 112);
    c.font = `800 40px ${HEAD}`; c.fillStyle = '#f6ecd0';
    c.fillText(`${P[0].wins} – ${P[1].wins}`, x, 254);
  } else {
    /* a solid night panel slides in with the words: slanted towards the winner, open to the screen edge.
     * Its inner edge is 45 units from the words at the top and 85 at the bottom, and runs on past the picture */
    const mid = W * (side < 0 ? 0.68 : 0.32) + px, ex = y => mid + side * (250 + 40 * y / H), far = side < 0 ? W + 900 : -900;
    c.beginPath(); c.moveTo(ex(-600), -600); c.lineTo(far, -600); c.lineTo(far, H + 600); c.lineTo(ex(H + 600), H + 600); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(ex(-600), -600); c.lineTo(ex(H + 600), H + 600); c.stroke();
    const ch = CHAR[P[mw].c], mine = mw === g.me, V = VICTORY[ch.id];
    c.font = `800 22px ${HEAD}`; c.fillStyle = mine ? '#e9c04c' : '#e0463a';
    spacedText(c, mine ? 'VICTORY' : 'DEFEAT', x - 4, 92, 8); /* it adds half the spacing, which suits centred text */
    const name = ch.name.toUpperCase();
    slab(name, 150, fitFont(c, name, 'italic 900', 100, 400));
    c.font = `800 40px ${HEAD}`; c.fillStyle = '#f6ecd0';
    c.fillText(`${P[mw].wins} – ${P[1 - mw].wins}`, x, 214);
    if (V && V.quote) { fitFont(c, `“${V.quote}”`, 'italic 700', 22, 430); c.fillText(`“${V.quote}”`, x, 254); }
  }
  c.restore();
}

/* the win screen's buttons are page buttons laid over the canvas: under the winner's name, or at the right of the draw band */
let winUiOn = false;
function placeWinUi() {
  const g = game, el = $('winUi');
  if (!g) return;
  const side = winSide(g), x = side ? winLeft(side) : W * 0.54, y = side ? 284 : (DRAW_BAND[0] + DRAW_BAND[1]) / 2;
  el.style.left = (view.ox + x * view.scale).toFixed(1) + 'px';
  el.style.top = (view.oy + y * view.scale).toFixed(1) + 'px';
  el.style.transform = side ? 'none' : 'translateY(-50%)';
  el.style.width = (350 * view.scale).toFixed(1) + 'px';
  el.style.setProperty('--row', Math.max(40, 46 * view.scale).toFixed(1) + 'px');
  el.style.fontSize = Math.max(18, 30 * view.scale).toFixed(1) + 'px';
}
function syncWinUi() {
  const g = game;
  const on = !!g && g.phase === PHASE.WIN && g.pt >= WIN_UI_AT && !g.trailer && !g.saga && !g.tut && g.mode !== 'story';
  if (on === winUiOn) return;
  winUiOn = on;
  const el = $('winUi');
  el.classList.toggle('hidden', !on);
  if (!on) { if (el.contains(document.activeElement)) document.activeElement.blur(); return; }
  const online = g.mode === 'host' || g.mode === 'client';
  $('winHero').classList.toggle('hidden', online);
  $('winEasy').classList.toggle('hidden', online || !g.ai || g.ai.lvl === 'easy' || cpuLosses < 2);
  $('winMenu').textContent = online ? 'Leave match' : 'Main menu';
  placeWinUi();
  focusStart();
}

/* ----------------------------- 메인 루프 ----------------------------- */
let lastTs = 0, acc = 0;

function gameTick() {
  const g = game;
  if (!g) return;
  try {
    if (g.trailer) { trailerTick(g); return; }
    if (trainOpen) { for (const p of g.players) { p.ox = p.x; p.oy = p.y; if (p.gho) p.gho.ox = p.gho.x; } return; } /* the training settings are open */
    if (g.saga && g.saga.hold) return; /* a story scene is playing: the fight waits */
    if (g.mode === 'story') {
      for (const p of g.players) { p.ox = p.x; p.oy = p.y; if (p.gho) p.gho.ox = p.gho.x; }
      Object.assign(g.inputs[0], localInput);
      storyStep();
    } else if (g.mode === 'host' || g.mode === 'practice') {
      for (const p of g.players) { p.ox = p.x; p.oy = p.y; if (p.gho) p.gho.ox = p.gho.x; }
      Object.assign(g.inputs[0], localInput);
      simStep();
      if (g.tut && g.tut.exit) { tutLeave(); return; }
      if (g.mode === 'host') broadcastState();
      else g.pending.length = 0;
      if (g.mode === 'host' && performance.now() - g.lastRecv > NET_TIMEOUT) onDisconnect('Connection lost.');
    } else {
      netSend({ t: 'i', ...localInput });
      if (performance.now() - g.lastRecv > NET_TIMEOUT) onDisconnect('Connection lost.');
    }
  } catch (err) {
    console.error('[Brawlz]', err);
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, ts - (lastTs || ts));
  lastTs = ts;
  const k = dt / TICK_MS;
  pollGamepad();
  if (game) {
    acc += dt;
    let steps = 0;
    while (acc >= SIM_MS && steps < 5 && game) { gameTick(); acc -= SIM_MS; steps++; }
    if (steps >= 5) acc = 0;
  }
  const behind = !game && menuBoutOn();
  if (behind) menuBout(dt);
  else if (bout) { bout = null; clearFx(); fx.stains.length = 0; fx.slow = 0; }
  if (behind && bout) game = bout; /* lent to the drawing code for this frame only */
  try { updateEffects(k); render(ts, k); } finally { if (behind) game = null; }
  if (!game) menuFrame(ts, k);
  syncWinUi();
}

/* ----------------------------- screens and menus ----------------------------- */
/* a first visit starts on the Centurion, marked START HERE until the first finished match */
const FIRST_HERO = 'caocao';
if (!localStorage.getItem('sb_char')) localStorage.setItem('sb_new', '1');
let selectedChar = localStorage.getItem('sb_char') || FIRST_HERO;
if (!CHAR[selectedChar]) selectedChar = FIRST_HERO;
/* sb_level is only written when a player picks a level. The older sb_cpu was also written by itself as 'normal', so that value is no choice */
const oldLevel = localStorage.getItem('sb_cpu');
let cpuLevel = localStorage.getItem('sb_level') || (oldLevel === 'hard' ? 'hard' : 'easy');
let cpuLosses = 0; /* matches lost in a row to the Normal or Hard CPU */
/* a match was finished: the START HERE mark goes */
function matchDone() { try { localStorage.removeItem('sb_new'); } catch (e) { /* private mode */ } }
const previews = [];
const SCREENS = ['loading', 'home', 'heroes', 'saga', 'lobby'];
const MODE_NAME = { friend: 'Play a Friend', cpu: 'Versus CPU', story: 'Story', tutorial: 'Tutorial', training: 'Training', browse: 'Heroes' };
const FAC_ORDER = ['heavy', 'grappler', 'ranged', 'skirmisher', 'brawler'];
const MENU_ARENA = 'gate'; /* the arena shown behind the menus */
let curScreen = 'loading';
let menuMode = 'browse'; /* what the hero screen is for right now: friend, cpu, story, tutorial, training or browse */

function showScreen(name) {
  curScreen = name;
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  $('intro').classList.toggle('hidden', name !== 'intro');
  if (name === 'home') setOptions(false);
  if (name !== 'game') { talkState = null; $('talk').classList.add('hidden'); $('storyResult').classList.add('hidden'); $('winUi').classList.add('hidden'); winUiOn = false; }
  const inGame = name === 'game';
  $('pad').classList.toggle('hidden', !inGame);
  $('exitBtn').classList.toggle('hidden', !inGame);
  trainOpen = false; $('trainUi').classList.add('hidden');
  $('trainBtn').classList.toggle('hidden', !inGame || !game || !game.train);
  resetExit();
  if (inGame) requestAnimationFrame(cachePadRects);
  if (name === 'heroes') refreshHeroScreen();
  if (name === 'saga') buildSaga();
  if (name === 'heroes' || name === 'saga') requestAnimationFrame(sizePreviews);
  /* a fight or the intro needs the keyboard to itself; every menu starts with its cursor in place */
  if (inGame || name === 'intro') { if (document.activeElement) document.activeElement.blur(); } else focusStart();
}

/* ----------------------------- menu cursor: keyboard and mouse -----------------------------
 * The focused [data-nav] element is the cursor. It also carries the class `cur`, which is only drawn while
 * body has the class `nav` (computers, or a tablet once an arrow key is pressed).
 * navCtx says which menu is on top, navStops lists what the arrows visit there, navStart is where it begins. */
const SHEETS = { installGuide: 'guideClose', charGuide: 'charGuideClose', controlsGuide: 'controlsClose' }; /* full-screen pages and their BACK buttons, lowest first */
let homeLast = 'mFriend';  /* the mode picked last: the home cursor returns to it */
let sheetFrom = null;      /* what had the cursor before a sheet opened */
let resultKeys = false;    /* the story result takes keys only after a short wait, so mashing through dialogue cannot press a button */

const shown = el => !!el && el.getClientRects().length > 0;
const navEl = () => document.activeElement && document.activeElement.closest('[data-nav]');
const topSheet = () => Object.keys(SHEETS).reverse().find(id => !$(id).classList.contains('hidden'));

function navCtx() {
  if (curScreen === 'loading') return 'loading';
  if (curScreen === 'intro') return '';
  if (topSheet()) return 'sheet';
  if (trainOpen) return 'train';
  if (curScreen === 'game') return winUiOn ? 'win' : $('storyResult').classList.contains('hidden') ? 'game' : 'result';
  if (curScreen === 'home' && $('home').dataset.sub === 'options') return 'options';
  return curScreen;
}

const heroCard = id => previews.find(pv => pv.p.c === id).card;
const mainAction = () => [...$('heroAction').querySelectorAll('.primary')].find(shown);

function navStops(ctx) {
  const all = sel => [...document.querySelectorAll(sel)];
  const list = ctx === 'loading' ? [$('enterBtn')]
    : ctx === 'home' ? all('#homeMenu button')
    : ctx === 'options' ? all('#options button')
    : ctx === 'heroes' ? [heroCard(selectedChar), $('colourBtn'), $('movesBtn'), ...all('#heroAction [data-nav]')]
    : ctx === 'saga' ? [...all('#sagaLadder li[data-nav]'), $('sagaFight'), $('sagaReset')]
    : ctx === 'lobby' ? [$('copyBtn'), $('cancelBtn')]
    : ctx === 'sheet' ? [$(SHEETS[topSheet()])]
    : ctx === 'train' ? all('#trainUi button')
    : ctx === 'win' ? all('#winUi button')
    : ctx === 'result' ? all('#storyResult button') : [];
  return list.filter(el => shown(el) && !el.disabled);
}

function navStart(ctx) {
  const stops = navStops(ctx);
  if (ctx === 'home') return stops.find(el => el.id === homeLast) || stops[0];
  if (ctx === 'saga') return stops.filter(el => el.tagName === 'LI').pop() || stops[0];
  return stops[0];
}

function setCur(el) {
  for (const old of document.querySelectorAll('.cur')) if (old !== el) old.classList.remove('cur');
  if (el) el.classList.add('cur');
}
function focusStop(el) {
  if (!el) return;
  el.focus({ preventScroll: true });
  setCur(el);
}
function focusStart() { focusStop(navStart(navCtx())); }

function openSheet(id, first = false) {
  $(id).classList.toggle('first', first); /* the short version of the controls */
  if (!topSheet()) sheetFrom = navEl();
  $(id).classList.remove('hidden');
  document.body.classList.add('paged'); /* the menu underneath steps aside, only the arena shows through */
  $(id).querySelector('.sheet-body').scrollTop = 0;
  if (navCtx() === 'sheet') focusStart();
}
function closeSheet(id) {
  $(id).classList.add('hidden');
  document.body.classList.toggle('paged', !!topSheet());
  if (!topSheet() && shown(sheetFrom)) focusStop(sheetFrom); else focusStart();
}

function setOptions(open) {
  $('home').dataset.sub = open ? 'options' : '';
  $('homeSub').textContent = open ? 'Options' : 'Arena of Nations';
}
/* writes On or Off on the switch rows */
function syncOpts() {
  for (const b of $('options').querySelectorAll('[data-opt]')) {
    const on = $(b.dataset.opt).checked;
    b.setAttribute('aria-checked', on);
    b.lastElementChild.textContent = on ? 'On' : 'Off';
  }
}

function stepLevel(d) {
  const list = [...$('cpuLevel').children], b = list[list.findIndex(x => x.dataset.lv === cpuLevel) + d];
  if (b) b.click();
}
function stepFoe(d) {
  const sel = $('cpuFoe'), n = sel.options.length;
  sel.selectedIndex = (sel.selectedIndex + d + n) % n;
  $('foeName').textContent = sel.options[sel.selectedIndex].textContent;
}
/* the map for CPU and friend matches ('' = random). Both bars show the same choice; online, the host's choice counts. */
let mapPick = '';
function stepMap(d) {
  const ids = ['', ...ARENAS.map(a => a.id)], n = ids.length;
  mapPick = ids[(Math.max(0, ids.indexOf(mapPick)) + d + n) % n];
  const A = ARENAS.find(a => a.id === mapPick);
  for (const b of document.querySelectorAll('.map-step .val')) b.textContent = A ? A.name : 'Random';
  if (d) setArena(mapPick || MENU_ARENA); /* the chosen place shows behind the menu */
}
/* with a full room code typed in, JOIN becomes the main action */
function syncCode() {
  const full = $('codeInput').value.length === 4;
  $('joinBtn').classList.toggle('primary', full);
  $('hostBtn').classList.toggle('primary', !full);
}

/* leaving a fight takes two presses of EXIT (or Esc), so one slip does not end it */
let exitTimer = 0;
function resetExit() {
  clearTimeout(exitTimer);
  $('exitBtn').classList.remove('sure');
  $('exitBtn').textContent = 'Exit';
}
function pressExit() {
  const b = $('exitBtn');
  b.blur(); /* the fight needs the keyboard back */
  if (b.classList.contains('sure')) { leaveGame(); return; }
  b.classList.add('sure');
  b.textContent = 'Leave';
  exitTimer = setTimeout(resetExit, 3000);
}

/* every menu key goes through here; returns true when the key has been dealt with */
function menuNav(e) {
  const ctx = navCtx(), code = e.code;
  if (ctx === 'game' && code === 'Escape' && !$('exitBtn').classList.contains('off')) {
    e.preventDefault();
    if (!e.repeat) pressExit();
    return true;
  }
  if (!ctx || ctx === 'game') return false;
  const enter = e.key === 'Enter', space = code === 'Space', esc = code === 'Escape';
  const dx = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0, dy = code === 'ArrowDown' ? 1 : code === 'ArrowUp' ? -1 : 0;
  if (e.target === $('codeInput') && !dy && !esc) return false; /* typing a room code */
  if (!(enter || space || esc || dx || dy)) {
    if (code === 'Tab' && (ctx === 'sheet' || ctx === 'loading' || ctx === 'train')) e.preventDefault(); /* nothing behind these may take the cursor */
    return ctx === 'loading' || ctx === 'train' || ((ctx === 'win' || ctx === 'result') && code !== 'KeyH');
  }
  e.preventDefault();
  const ending = ctx === 'win' || ctx === 'result';
  if (e.repeat && (ending || !(dx || dy))) return true;
  if (ctx === 'result' && !resultKeys) return true;
  if (space) { if (ctx === 'loading') enterArena(); return true; }

  if (esc) {
    if (ctx === 'sheet') closeSheet(topSheet());
    else if (ctx === 'options') $('optBack').click();
    else if (ctx === 'heroes') $('heroesBack').click();
    else if (ctx === 'saga') $('sagaBack').click();
    else if (ctx === 'lobby') $('cancelBtn').click();
    else if (ctx === 'train') closeTrain();
    else if (ctx === 'win') focusStop($('winMenu'));
    else if (ctx === 'result') $('resultMenu').click();
    return true;
  }

  /* a click on empty space drops the focus, but the cursor is still drawn where it was */
  let el = navEl() || document.querySelector('.cur');
  if (!shown(el)) el = null;
  if (dx || dy) document.body.classList.add('nav');
  if (!el) { focusStart(); return true; }
  const card = el.classList.contains('card'), map = el.classList.contains('map-step'), setting = map || el.id === 'cpuLevel' || el.id === 'tutCourse' || el.id === 'foeStep';

  if (enter) {
    if (card) selectChar(el.dataset.id);
    if (card || setting || el.id === 'dumStep') focusStop(mainAction()); else el.click();
    return true;
  }
  if (ctx === 'sheet') { $(topSheet()).querySelector('.sheet-body').scrollTop += 60 * dy; return true; }
  if (dx && card) {
    const n = previews.length, i = previews.findIndex(pv => pv.card === el);
    selectChar(previews[(i + dx + n) % n].p.c);
    focusStop(heroCard(selectedChar));
  } else if (dx && el.id === 'cpuLevel') stepLevel(dx);
  else if (dx && el.id === 'tutCourse') { const b = $('tutCourse').children[Object.keys(TUT_COURSES).indexOf(tutCourse) + dx]; if (b) b.click(); }
  else if (dx && el.id === 'foeStep') stepFoe(dx);
  else if (dx && el.id === 'dumStep') stepDummy(dx);
  else if (dx && el.dataset.tr) stepTrain(el.dataset.tr, dx);
  else if (dx && map) stepMap(dx);
  else if (dx && (el.dataset.opt || el.id === 'colourBtn')) { if (!e.repeat) el.click(); }
  else {
    const stops = navStops(ctx), n = stops.length, i = card ? 0 : stops.indexOf(el);
    if (i < 0) { focusStart(); return true; } /* on BACK, reached with Tab */
    const to = i + (dx || dy);
    focusStop(stops[ctx === 'home' || ctx === 'options' || ctx === 'win' || ctx === 'train' ? (to + n) % n : clamp(to, 0, n - 1)]);
  }
  return true;
}

function setupNav() {
  document.body.classList.add(FINE_POINTER ? 'keys' : 'touch');
  if (FINE_POINTER) document.body.classList.add('nav');
  document.addEventListener('focusin', e => setCur(e.target.closest('[data-nav]')));
  document.addEventListener('touchstart', () => {}, { passive: true }); /* lets iOS show the pressed state of a button */
  if (!FINE_POINTER) return;
  /* the mouse moves the same cursor. A room code being typed keeps it, until something else is pressed */
  let mx = null, my = null;
  const take = e => { const el = e.target.closest && e.target.closest('[data-nav]'); if (el && el !== navEl() && el.id !== 'codeInput') focusStop(el); };
  document.addEventListener('pointermove', e => {
    if (e.screenX === mx && e.screenY === my) return;
    mx = e.screenX; my = e.screenY;
    if (document.activeElement !== $('codeInput')) take(e);
  });
  document.addEventListener('pointerdown', take);
}

/* ----------------------------- training room -----------------------------
 * A duel without rounds against a dummy, offline only. Everything hangs on game.train, so no other mode ever sees these
 * settings. trainStep plays the dummy through the same inputs a player has. */
const TRAIN = {
  dummy: [['stand', 'Stand'], ['crouch', 'Crouch'], ['jump', 'Jump'], ['block', 'Block'], ['attack', 'Attack'], ['fight', 'Fight']],
  attack: [['light', 'Light'], ['heavy', 'Heavy'], ['low', 'Low'], ['cape', 'Cape'], ['ghost', 'Ghost']], /* cape and ghost: only when the dummy is a Matador or a Calavera */
  level: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']],
  exec: [['off', 'Off'], ['on', 'On']], /* on: the next heavy beats the dummy */
  gauge: [['full', 'Full'], ['normal', 'Normal']],
};
const trainSet = { dummy: 'stand', attack: 'light', level: 'easy', exec: 'off', gauge: 'full' };
const TRAIN_REFILL = 48; /* steps after the last hit before health comes back */
const TRAIN_UP = 100;    /* steps a beaten fighter stays down */
const TRAIN_LOW = 24;    /* the dummy's health while executions are practised: light hits never beat the dummy, any heavy does (see trainStep) */
let trainOpen = false;
let dummyHero = 'guanyu';
const ONLY_HERO = { cape: 'matador', ghost: 'calavera' }, dummyCan = a => !ONLY_HERO[a] || ONLY_HERO[a] === dummyHero;

function startTraining() {
  if (!dummyCan(trainSet.attack)) trainSet.attack = 'light';
  createGame({ mode: 'practice', me: 0, chars: [selectedChar, dummyHero], arena: 'dusk' });
  game.train = { cd: 48, calm: [0, 0], hit: 0, sum: 0, over: true };
  game.phase = PHASE.FIGHT; game.pt = FIGHT_BANNER + 1;
  /* no intro: an old key press must not fire at the first step */
  const p = game.players[0];
  p.ljc = localInput.jc; p.lac = localInput.ac; p.ldc = localInput.dc; p.lsc = localInput.sc | 0; p.luc = localInput.uc | 0; p.lgc = localInput.gc | 0;
  applyTrain();
  enterGame();
}

/* a setting changed: the dummy starts its new job fresh */
function applyTrain() {
  const g = game, fight = trainSet.dummy === 'fight';
  g.ai = { t: 0, mode: 'approach', lvl: fight ? trainSet.level : 'easy' };
  setCpuDmg(g);
  if (!fight) { g.players[1].dmgMul = 0; g.players[1].mp = 0; }
  g.train.cd = 48;
}

function trainReset(g) {
  for (const p of g.players) { p.wins = 0; resetPlayer(p); }
  g.phase = PHASE.FIGHT; g.pt = FIGHT_BANNER + 1; g.winner = -1; g.hitstop = 0; g.projs.length = 0;
  Object.assign(g.train, { cd: 48, calm: [0, 0], hit: 0, sum: 0, over: true });
  g.label = '';
  fx.combo = null; fx.exec = 0; fx.slow = 0; fx.cine = 0; fx.stains.length = 0;
  clearFx();
}

/* after a knockout the loser gets up where they fell */
function trainUp(g) {
  for (const p of g.players) {
    p.wins = 0;
    if (p.st !== ST.KO) continue;
    const x = clamp(p.rag ? p.rag.pts.hip.x : p.x, 24, W - 24), f = p.f;
    resetPlayer(p);
    p.x = p.rx = p.ox = x; p.f = f; p.st = ST.DOWN; p.kt = 8; p.bnc = 1;
  }
  g.phase = PHASE.FIGHT; g.pt = FIGHT_BANNER + 1; g.winner = -1; g.train.cd = 48;
  fx.exec = 0;
}

/* last hit on the dummy, and the damage of everything since it was last free to act */
function trainEvent(ev) {
  const T = game.train;
  if (ev.k !== 'hit') return;
  T.calm[ev.t] = 0;
  if (ev.t !== 1) return;
  T.sum = T.over ? ev.d : T.sum + ev.d;
  T.hit = ev.d; T.over = false;
  game.label = T.sum > T.hit ? `Damage ${T.hit} · Total ${T.sum}` : `Damage ${T.hit}`;
}

/* free to act: not hit, held, down or beaten */
const trainFree = p => ![ST.HIT, ST.HELD, ST.DOWN, ST.KO].includes(p.st) && !p.fin && !p.lau;

/* the hit the dummy has to block next: a shot in the air first, then the swing */
function trainThreat(g, me) {
  const G = me.gho;
  if (G && G.gs === 2 && G.af <= moveOf(G).lastHitEnd) return moveOf(G).hits[0].lv; /* the darts are high: whatever stops the ghost's blow stops them too */
  const shot = g.projs.find(a => a.owner === me);
  if (shot) return shot.lv || 'm';
  if (me.af < 0) return 'm';
  const mv = moveOf(me), h = mv.hits.find(q => q.to >= me.af);
  return h ? h.lv || 'm' : 'm';
}

function trainStep(g) {
  const T = g.train, me = g.players[0], d = g.players[1], inp = g.inputs[1], job = trainSet.dummy;
  inp.l = inp.r = inp.f = inp.b = inp.a = false;
  if (g.phase === PHASE.KO) {
    /* an execution plays to its end first */
    if (g.pt >= TRAIN_UP && me.st !== ST.GRAB && d.st !== ST.GRAB) trainUp(g);
    return;
  }
  if (trainFree(d)) T.over = true;
  const low = trainSet.exec === 'on';
  for (const p of g.players) {
    if (!trainFree(p)) { T.calm[p.idx] = 0; continue; }
    if (++T.calm[p.idx] > TRAIN_REFILL && !(low && p === d)) p.hp = Math.min(p.maxHp, p.hp + p.maxHp / 16);
  }
  if (low && d.hp > 0 && !d.fin) {
    /* shots, calls and roars hit without an entry in hits. A light thrown while one is still in the air is only a light */
    const heavy = me.af >= 0 ? HEAVY_MOVES.has(me.mv) || me.mv === 's' || moveOf(me).hits.some(h => h.hv) : g.projs.some(a => a.owner === me && !a.light);
    d.hp = heavy ? 1 : TRAIN_LOW;
  }
  if (trainSet.gauge === 'full' && !me.gho) me.mp = METER_MAX;
  if (job === 'fight') { updateAI(g.ai, d, me, inp); return; }
  d.mp = 0;

  const dist = Math.abs(me.x - d.x), dir = me.x >= d.x ? 1 : -1;
  const idle = trainFree(d) && d.g && d.af < 0 && d.df <= 0 && d.bs <= 0;
  if (T.cd > 0 && idle) T.cd--;
  if (job === 'crouch') inp.b = true;
  else if (job === 'jump') { if (idle && T.cd <= 0) { inp.jc++; T.cd = 24; } }
  else if (job === 'block') {
    inp.l = dir > 0; inp.r = dir < 0; inp.b = trainThreat(g, me) === 'l';
    d.backT = PARRY_WINDOW + 1; /* a plain block, never a parry */
    T.x = d.x;
  } else if (job === 'attack' && trainSet.attack === 'ghost') {
    /* calls its ghost, backs up and throws */
    if (!d.gho && T.cd <= 0) d.mp = METER_MAX;
    if (d.gho && dist < 300) { inp.l = dir > 0; inp.r = dir < 0; }
    if (!idle || T.cd > 0 || !trainFree(me)) return;
    if (!d.gho) { if (dist < 300) { inp.sc++; T.cd = 40; } else { inp.l = dir < 0; inp.r = dir > 0; } } else { aiPress(d, me, inp, T.n = T.n === 'a' ? 'u' : 'a'); T.cd = 30; }
  } else if (job === 'attack' && idle && T.cd <= 0 && trainFree(me)) {
    const near = ghostSolid(me) ? Math.min(dist, Math.abs(me.gho.x - d.x)) : dist; /* the ghost, if that is closer */
    if (near > (trainSet.attack === 'low' ? 58 : clamp(AI_RANGE[d.c] * 0.8, 52, 78))) { inp.l = dir < 0; inp.r = dir > 0; return; }
    if (trainSet.attack === 'cape') aiPress(d, me, inp, 'u', 'b');
    else if (trainSet.attack === 'heavy') { inp.uh = -1; inp.uc++; }
    else { inp.b = trainSet.attack === 'low'; inp.ac++; }
    T.cd = 60;
  }
}

/* the blocking dummy stands its ground, and changes stance even between two hits of one attack */
function trainHold(g) {
  const d = g.players[1];
  if (trainSet.dummy !== 'block' || g.phase !== PHASE.FIGHT || !d.g || !trainFree(d)) return;
  d.cr = g.inputs[1].b ? 1 : 0;
  if (d.bs <= 0 && d.af < 0) { d.x = g.train.x ?? d.x; d.vx = 0; }
}

function stepDummy(n) {
  const i = CHARACTERS.findIndex(c => c.id === dummyHero), N = CHARACTERS.length, ch = CHARACTERS[(i + n + N) % N];
  dummyHero = ch.id;
  $('dumStep').querySelector('.val').textContent = ch.name;
}

function stepTrain(k, n) {
  const list = TRAIN[k].filter(o => dummyCan(o[0])), i = list.findIndex(o => o[0] === trainSet[k]);
  trainSet[k] = list[(i + n + list.length) % list.length][0];
  syncTrain();
  if (game && game.train) applyTrain();
}
/* writes the values on the rows; ATTACK and LEVEL only show when the dummy uses them */
function syncTrain() {
  for (const b of $('trainUi').querySelectorAll('[data-tr]')) {
    const k = b.dataset.tr;
    b.querySelector('b').textContent = TRAIN[k].find(o => o[0] === trainSet[k])[1];
    b.classList.toggle('hidden', (k === 'attack' && trainSet.dummy !== 'attack') || (k === 'level' && trainSet.dummy !== 'fight'));
  }
}

function openTrain() {
  if (trainOpen || !game || !game.train) return;
  trainOpen = true;
  resetExit();
  syncTrain();
  $('trainUi').classList.remove('hidden');
  focusStart();
}
function closeTrain() {
  trainOpen = false;
  if (document.activeElement) document.activeElement.blur(); /* the fight needs the keyboard back */
  $('trainUi').classList.add('hidden');
}

function setupTraining(go) {
  const s = $('dumStep');
  s.querySelector('.l').addEventListener('click', () => stepDummy(-1));
  for (const q of ['.val', '.r']) s.querySelector(q).addEventListener('click', () => stepDummy(1));
  stepDummy(0);
  go('trainGo', () => { goFullscreen(); menuMsg(''); startTraining(); });
  $('trainBtn').addEventListener('click', e => { e.currentTarget.blur(); openTrain(); });
  for (const b of $('trainUi').querySelectorAll('[data-tr]')) b.addEventListener('click', e => stepTrain(b.dataset.tr, e.target.closest('.l') ? -1 : 1));
  $('trainReset').addEventListener('click', () => { trainReset(game); closeTrain(); });
  $('trainHero').addEventListener('click', () => leaveGame('heroes'));
  $('trainBack').addEventListener('click', closeTrain);
}

function menuMsg(t) { $('menuMsg').textContent = t || ''; $('heroMsg').textContent = t || ''; }
function lobbyMsg(t) { $('lobbyMsg').textContent = t; }
function netInfo(t) { $('netInfo').textContent = t || ''; }

function showLobby(code, msg, copy) {
  $('roomCode').textContent = code;
  lobbyMsg(msg);
  netInfo('');
  $('copyBtn').classList.toggle('hidden', !copy);
  showScreen('lobby');
}

function clearFx() {
  fx.parts.length = fx.slashes.length = fx.texts.length = fx.bursts.length = fx.streaks.length = fx.rings.length = fx.marks.length = 0;
  fx.zoom = 0; fx.shake = 0; fx.flash = 0; fx.imp = null; fx.cutin = null;
}

let wakeLock = null;
async function enterGame() {
  const own = game && game.players[game.me];
  if (own) own.look = wearing(own.c);
  clearFx();
  acc = 0;
  showScreen('game');
  clearInterval(net.linkTimer);
  if (game && (game.mode === 'host' || game.mode === 'client')) {
    net.linkTimer = setInterval(updateLinkInfo, 2000);
    setTimeout(updateLinkInfo, 300);
  }
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ }
}

/* leaves the current match (or lobby). With no screen named, it goes back to where that match was started from. */
function leaveGame(to) {
  const g = game;
  if (!to) to = g ? (g.saga ? 'saga' : g.trailer || g.tut ? 'home' : 'heroes') : (curScreen === 'lobby' ? 'heroes' : 'home');
  netClose();
  game = null;
  spReady = false;
  fx.stains.length = 0; fx.combo = null; fx.slow = 0; fx.cine = 0; fx.bars = 0; fx.exec = 0;
  clearFx();
  bgThemeId = MENU_ARENA;
  buildBackground();
  $('spBtn').classList.remove('ready');
  for (const k of KEYS) { padHeld[k] = keyHeld[k] = mouseHeld[k] = gpHeld[k] = false; }
  gpLeave('away'); /* what the pad still holds is not a new press in the next game */
  refreshInput();
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  showScreen(to);
}

function goFullscreen() {
  const isTouch = matchMedia('(pointer: coarse)').matches;
  if (!isTouch) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req && !document.fullscreenElement) {
    Promise.resolve(req.call(el)).then(() => {
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    }).catch(() => {});
  }
}

/* small flag pictures for the menus, drawn once and reused */
const flagCache = {};
function flagURL(code) {
  if (!code) return '';
  if (!flagCache[code]) {
    const cv = document.createElement('canvas');
    cv.width = 96; cv.height = 64;
    drawFlag(cv.getContext('2d'), code, 0, 0, 96, 64);
    flagCache[code] = cv.toDataURL('image/png');
  }
  return flagCache[code];
}

/* a hero drawn on a menu canvas: { cv, p, t, step } */
function resetPv(pv, id) {
  pv.p = makePlayer(0, id);
  pv.p.f = 1;
  pv.p.look = pv === homeB ? 0 : wearing(id);
  if (CHAR[id].drunk) pv.p.drunk = 60;
  pv.t = 0; pv.step = 0;
  pv.rest = pv === guidePv ? 0 : IDLES[id].len; /* heroes show their idle first; the move sheet starts with the moves */
}
const stagePv = { cv: $('heroStage') }, sagaPv = { cv: $('sagaCanvas') }, guidePv = { cv: $('guideCanvas') }, champPv = { cv: $('champCanvas') }, homeA = {}, homeB = {};

/* ----------------------------- second colours -----------------------------
 * One number per hero, kept on this device: 1 unlocked + 2 worn + 4 the unlock has been shown.
 * A story finished before this existed counts too, and starting a story over takes nothing away. */
let colours = {};
try {
  const v = JSON.parse(localStorage.getItem('bz_colour_v1'));
  if (v && typeof v === 'object' && !Array.isArray(v)) colours = v;
} catch (e) { /* private mode */ }
const colourWon = id => !!(colours[id] & 1) || (sagaProgress()[id] | 0) >= SAGA_LEN;
const wearing = id => (colours[id] & 2 && colourWon(id) ? 1 : 0);
function setColour(id, bits) {
  colours[id] = bits;
  try { localStorage.setItem('bz_colour_v1', JSON.stringify(colours)); } catch (e) { /* private mode */ }
}
function swapColour() {
  const id = selectedChar;
  if (!colourWon(id)) return;
  setColour(id, (colours[id] ^ 2) | 5);
  for (const pv of [...previews, stagePv, sagaPv, guidePv, homeA]) if (pv.p && pv.p.c === id) pv.p.look = wearing(id);
  syncColour();
}
function syncColour() {
  const b = $('colourBtn'), open = colourWon(selectedChar), on = wearing(selectedChar);
  b.disabled = !open;
  b.setAttribute('aria-label', open ? `Colour ${on + 1} of 2` : 'Second colour: win the story to unlock');
  b.querySelectorAll('.sw').forEach((s, i) => {
    const [x, y] = WEAR[selectedChar][i].sw;
    s.style.background = `linear-gradient(90deg, ${x} 62%, ${y} 62%)`;
    s.classList.toggle('on', i === on);
  });
}

/* the roster: one card per hero, grouped by faction */
function buildRoster() {
  const list = $('roster');
  for (const fac of FAC_ORDER) {
    const heroes = CHARACTERS.filter(c => c.fac === fac);
    const grp = document.createElement('div');
    grp.className = 'fac-group n' + heroes.length;
    const head = document.createElement('div');
    head.className = 'fac-name'; head.textContent = FACS[fac].name;
    const row = document.createElement('div');
    row.className = 'fac-cards';
    for (const ch of heroes) {
      const card = document.createElement('div');
      card.className = 'card'; card.dataset.id = ch.id; card.dataset.nav = ''; card.tabIndex = -1;
      card.setAttribute('role', 'button'); card.setAttribute('aria-label', `${ch.name} of ${ch.country}`);
      const cv = document.createElement('canvas');
      const flag = document.createElement('img');
      flag.className = 'flag'; flag.alt = ''; flag.src = flagURL(ch.flag);
      const badge = document.createElement('div');
      badge.className = 'badge hidden'; badge.setAttribute('role', 'img');
      badge.innerHTML = '<i></i>'.repeat(SAGA_LEN);
      const label = document.createElement('div');
      label.className = 'label'; label.textContent = ch.name;
      card.append(cv, flag, badge, label);
      if (ch.id === FIRST_HERO) { const st = document.createElement('div'); st.className = 'start-here hidden'; st.textContent = 'Start here'; card.append(st); }
      card.addEventListener('click', () => selectChar(ch.id));
      row.appendChild(card);
      const pv = { card, cv, badge };
      resetPv(pv, ch.id);
      previews.push(pv);
    }
    grp.append(head, row);
    list.appendChild(grp);
  }
  resetPv(stagePv, selectedChar);
  resetPv(sagaPv, selectedChar);
}

function openHeroes(mode) {
  menuMode = mode;
  menuMsg('');
  showScreen('heroes');
}

function refreshHeroScreen() {
  $('heroes').dataset.mode = menuMode;
  $('heroesTitle').textContent = MODE_NAME[menuMode];
  const prog = sagaProgress();
  for (const pv of previews) {
    const n = prog[pv.p.c] | 0;
    /* story mode: one tick per chapter, gold once won */
    [...pv.badge.children].forEach((t, i) => t.classList.toggle('on', i < n));
    pv.badge.setAttribute('aria-label', `${Math.min(n, SAGA_LEN)} of ${SAGA_LEN} chapters won`);
    pv.badge.classList.toggle('none', !n);
    pv.badge.classList.toggle('hidden', menuMode !== 'story');
  }
  $('roster').querySelector('.start-here').classList.toggle('hidden', !localStorage.getItem('sb_new'));
  selectChar(selectedChar);
}

function startCpuMatch() {
  menuMsg('');
  const pick = $('cpuFoe').value;
  const others = CHARACTERS.filter(c => c.id !== selectedChar);
  const foe = CHAR[pick] ? pick : others[(Math.random() * others.length) | 0].id;
  createGame({ mode: 'practice', me: 0, chars: [selectedChar, foe], cpu: cpuLevel, arena: mapPick });
  enterGame();
}

function inviteCode() {
  const room = new URLSearchParams(location.search).get('room');
  return room ? room.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) : '';
}

function buildMenu() {
  buildRoster();
  const go = (id, fn) => $(id).addEventListener('click', () => { Sound.init(); fn(); });

  /* main menu */
  for (const id of ['mFriend', 'mCpu', 'mStory', 'mTutorial', 'mTraining', 'mHeroes']) $(id).addEventListener('click', () => { homeLast = id; });
  go('mFriend', () => { openHeroes('friend'); firstGameCard(); });
  go('mCpu', () => { openHeroes('cpu'); firstGameCard(); });
  go('mStory', () => { openHeroes('story'); firstGameCard(); });
  go('mTutorial', () => openHeroes('tutorial'));
  go('mTraining', () => { openHeroes('training'); firstGameCard(); });
  go('mHeroes', () => openHeroes('browse'));
  go('mHow', () => openSheet('controlsGuide'));
  go('mOptions', () => { menuMsg(''); setOptions(true); focusStart(); });
  go('optControls', () => openSheet('controlsGuide'));
  go('optBack', () => { setOptions(false); focusStop($('mOptions')); });
  for (const b of $('options').querySelectorAll('[data-opt]')) b.addEventListener('click', () => { Sound.init(); $(b.dataset.opt).click(); syncOpts(); });
  go('introBtn', () => startTrailer());
  go('heroesBack', () => { menuMsg(''); showScreen('home'); });

  /* play a friend */
  go('hostBtn', () => { goFullscreen(); menuMsg(''); hostRoom(false); });
  go('joinBtn', () => { goFullscreen(); menuMsg(''); joinRoom(); });
  /* preventDefault: the lobby takes the cursor at once, and the same Enter must not press its Cancel button */
  $('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!e.repeat) $('joinBtn').click(); } });
  $('codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); syncCode(); });
  $('cancelBtn').addEventListener('click', () => { netClose(); showScreen('heroes'); });
  let copied = 0;
  $('copyBtn').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?room=${net.code}`;
    try {
      await navigator.clipboard.writeText(url);
      $('copyBtn').textContent = 'Link copied';
      clearTimeout(copied);
      copied = setTimeout(() => { $('copyBtn').textContent = 'Copy link'; }, 1600);
    } catch (e) { lobbyMsg('Send your friend the code.'); }
  });

  /* versus CPU */
  for (const ch of CHARACTERS) {
    const o = document.createElement('option');
    o.value = ch.id; o.textContent = ch.name;
    $('cpuFoe').appendChild(o);
  }
  stepFoe(0);
  for (const s of document.querySelectorAll('.map-step')) {
    s.querySelector('.l').addEventListener('click', () => stepMap(-1));
    for (const q of ['.val', '.r']) s.querySelector(q).addEventListener('click', () => stepMap(1));
  }
  $('foePrev').addEventListener('click', () => stepFoe(-1));
  for (const id of ['foeName', 'foeNext']) $(id).addEventListener('click', () => stepFoe(1));
  go('practiceBtn', () => { goFullscreen(); startCpuMatch(); });
  const setCpu = lv => {
    cpuLevel = AI_LEVELS[lv] ? lv : 'easy';
    for (const b of $('cpuLevel').querySelectorAll('button')) { b.classList.toggle('on', b.dataset.lv === cpuLevel); b.setAttribute('aria-pressed', b.dataset.lv === cpuLevel); }
  };
  for (const b of $('cpuLevel').querySelectorAll('button')) b.addEventListener('click', () => { setCpu(b.dataset.lv); localStorage.setItem('sb_level', cpuLevel); });
  setCpu(cpuLevel);

  /* story */
  go('storyGo', () => showScreen('saga'));
  go('sagaBack', () => { menuMode = 'story'; showScreen('heroes'); });
  go('sagaFight', () => { goFullscreen(); startSaga(selectedChar, sagaNext(selectedChar)); });
  $('sagaReset').addEventListener('click', e => {
    const b = e.currentTarget;
    if (b.classList.contains('sure')) { sagaSave(selectedChar, 0, true); buildSaga(); focusStart(); return; }
    b.classList.add('sure'); b.textContent = 'Press again to erase';
    sagaSure = setTimeout(resetSure, 3500);
  });
  $('talk').addEventListener('click', () => talkNext());
  $('resultNext').addEventListener('click', () => { const S = game.saga; leaveGame('saga'); startSaga(S.hero, S.i + 1); });
  $('resultRetry').addEventListener('click', () => { const S = game.saga, lv = game.ai.lvl; leaveGame('saga'); startSaga(S.hero, S.i, lv); });
  $('resultEasy').addEventListener('click', () => { const S = game.saga; leaveGame('saga'); startSaga(S.hero, S.i, 'easy'); });
  $('resultMenu').addEventListener('click', () => leaveGame('saga'));
  /* win screen: a rematch is asked of whoever runs the fight (the host, when playing a friend) */
  $('winAgain').addEventListener('click', () => {
    const g = game;
    if (!g || g.phase !== PHASE.WIN) return;
    if (g.mode === 'client') netSend({ t: 'again' }); else g.again = 1;
  });
  /* two matches lost in a row: a rematch against the Easy CPU */
  $('winEasy').addEventListener('click', () => {
    const g = game;
    if (!g || g.phase !== PHASE.WIN || g.mode !== 'practice') return;
    setCpu('easy'); localStorage.setItem('sb_level', 'easy');
    g.ai.lvl = 'easy'; g.again = 1;
  });
  $('winHero').addEventListener('click', () => leaveGame('heroes'));
  $('winMenu').addEventListener('click', () => leaveGame('home'));

  /* tutorial */
  for (const b of $('tutCourse').children) b.addEventListener('click', () => setCourse(b.dataset.course));
  setCourse(tutCourse);
  go('tutorialBtn', () => { goFullscreen(); menuMsg(''); startTutorial(); });

  setupTraining(go);

  /* heroes list */
  go('colourBtn', swapColour);
  for (const id of ['movesBtn', 'browseMoves']) go(id, () => showCharGuide(selectedChar));
  go('browseStory', () => { menuMode = 'story'; showScreen('saga'); });
  go('browseCpu', () => { menuMode = 'cpu'; showScreen('heroes'); });

  /* full-screen pages, exit, options */
  for (const id in SHEETS) $(SHEETS[id]).addEventListener('click', () => closeSheet(id));
  $('exitBtn').addEventListener('click', pressExit);
  $('soundOpt').addEventListener('change', e => { Sound.enabled = e.target.checked; localStorage.setItem('sb_sound', e.target.checked ? '1' : '0'); });
  $('hitboxOpt').addEventListener('change', e => { showHitbox = e.target.checked; });
  Sound.enabled = localStorage.getItem('sb_sound') !== '0';
  $('soundOpt').checked = Sound.enabled;
  /* music has its own switch. Until it is used: on, unless this player has turned the sound off */
  let mus = Sound.enabled ? '1' : '0';
  try { mus = localStorage.getItem('sb_music') || mus; } catch (e) { /* private mode */ }
  Music.on = mus !== '0';
  $('musicOpt').checked = Sound.musicOn;
  $('musicOpt').addEventListener('change', e => Sound.setMusic(e.target.checked));
  syncOpts();

  /* loading screen and trailer */
  $('enterLabel').textContent = FINE_POINTER ? 'Press Enter' : 'Tap to start';
  $('enterBtn').addEventListener('click', enterArena);
  $('introSkip').addEventListener('click', () => endTrailer());

  setupInstallGuide();
}

/* iOS browsers have no fullscreen API, so the address bar covers part of the screen: adding the game to the Home Screen fixes that. */
function setupInstallGuide() {
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (!isIOS || standalone) return;
  $('installBtn').classList.remove('hidden');
  $('installBtn').addEventListener('click', () => openSheet('installGuide'));
  if (!localStorage.getItem('sb_install_seen')) {
    localStorage.setItem('sb_install_seen', '1');
    openSheet('installGuide');
  }
}

/* Menu text for each hero: the one plan (play), what the special does (sp), what fills its gauge (sig), two tips. */
const GUIDE = {
  liubei: {
    play: 'Get close and keep pressing {A}.',
    sp: 'Five fast cuts, moving forward',
    sig: 'Land the last chain hit 3 times',
    tips: ['The third hit is LOW.', 'AWAY and {S} flips over them and cuts from behind.'],
  },
  guanyu: {
    play: 'Take a hit. Give a bigger one.',
    sp: 'Armoured spin, then a chop',
    sig: 'Take 3 hits during armoured swings',
    tips: ['A hit will not stop the end of your swing.', 'AWAY and {S} takes one hit, then hits back harder.'],
  },
  zhangfei: {
    play: 'Hook them in, then grab.',
    sp: 'Red. Dazes anyone near who does not jump or dash',
    sig: 'Land 3 grabs',
    tips: ['AWAY and {S} hooks them in. Then press {D}.', '{D} in the air catches a jumper.'],
  },
  drunkfei: {
    play: 'Stumble in, punch, throw.',
    sp: 'Whirling fists, then a red roar that dazes',
    sig: 'Knock them down 3 times',
    tips: ['You hit harder as the Revelry meter fills.', '{D} in the air catches a jumper.'],
  },
  caocao: {
    play: 'Call the crowd, then walk in.',
    sp: 'Red. A catapult stone lands where they stand',
    sig: 'Hit them with the crowd 3 times',
    tips: ['AWAY and {S} drops arrows where they stand.', 'Your chain goes high, mid, low by itself.'],
  },
  zhaoyun: {
    play: 'Run in, cut, run out.',
    sp: 'Rushes through attacks, then three cuts',
    sig: 'Dash through 3 attacks',
    tips: ['TOWARD and {S} drags a blocker in close.', 'AWAY and {S} lets a swing miss, then cuts back.'],
  },
  lubu: {
    play: 'Keep them at the tip.',
    sp: 'Armoured spinning charge',
    sig: 'Land 3 heavies',
    tips: ['Blocked hits still hurt them.', 'AWAY and {S} stops jumps and charges.'],
  },
  huangzhong: {
    play: 'Kick them away, then shoot.',
    sp: 'Three arrows in a row',
    sig: 'Land 3 aimed shots',
    tips: ['{A} {A} {A} kicks them away and shoots after them.', 'AWAY and {S} only from far away.'],
  },
  enforcer: {
    play: 'Shove them to the wall, then throw.',
    sp: 'Armoured charge, one big hit',
    sig: 'Hit them 3 times while they recover or are dazed',
    tips: ['A standing block does not stop the puck.', 'TOWARD and {S} into a wall dazes them.'],
  },
};
const LV_NAME = { g: 'Air grab', h: 'High', l: 'Low', o: 'Overhead', r: 'Unblockable', u: 'Launcher' };                /* mid is the normal case and is left blank */
const SHOT_LV = { huangzhong: 'h', drunkfei: 'o', enforcer: 'l' };           /* how each projectile has to be blocked */

/* the Matador and the Calavera */
Object.assign(GUIDE, {
  matador: {
    play: 'Hold out the cape. Hit back.',
    sp: 'Three spinning cuts, moving forward',
    sig: 'Hit back after a block, or cut them with the cape, 3 times',
    tips: ['AWAY and {S} holds out the cape. If they hit it, you cut them. A grab beats it.', 'After a block, your next hit does 3 more damage.'],
  },
  calavera: {
    play: 'Call your ghost, back up, shoot.',
    sp: 'A ghost fights for you for 7 seconds. It has 20 health',
    sig: 'Land 3 darts',
    tips: ['With the ghost out, every {A} or {S} is a dart from you and a blow from the ghost.', 'Hold AWAY and keep pressing {A}. Do not let them get close.'],
  },
});
LV_NAME.b = 'Bait';
Object.assign(SHOT_LV, { calavera: 'h', matador: 'b' });

/* {A} {S} {D} {F} in menu text: the key on a computer, the button's name on a phone */
const keyWords = t => t.replace(/\{(\w)\}/g, (m, k) => (FINE_POINTER ? k : { A: 'Light', S: 'Heavy', D: 'Grab', F: 'Special' }[k]));

/* the hero's attacks, one row for every arrow with light and with heavy. Grabs, feints and defence are on the controls sheet */
function showCharGuide(id) {
  const ch = CHAR[id], G = GUIDE[id];
  const K = FINE_POINTER ? { a: 'A', s: 'S', d: 'D', f: 'F' } : { a: 'Light', s: 'Heavy', d: 'Grab', f: 'Special' };
  const kbd = t => `<kbd>${t}</kbd>`;
  const lvOf = mv => (mv.hits.length ? mv.hits[0].lv : mv.shotLv || '');
  const row = (keys, name, lv, note) => `<li><span class="keys">${keys}</span><b>${name}${note ? `<small>${note}</small>` : ''}</b><span class="lv ${lv || ''}">${LV_NAME[lv] || ''}</span></li>`;
  const nameOf = code => ch[MOVES[code]].name;
  let rows = '';
  /* the chain is one row that says how each hit lands */
  rows += `<li><span class="keys">${kbd(K.a)}<i>×${ch.chainSeq.length}</i></span><b>Chain</b><span class="lv">${ch.chainSeq.map(code => LV_NAME[lvOf(ch[MOVES[code]])] || 'Mid').join(', ')}</span></li>`;
  const add = (key, code, lv) => { rows += row(key, nameOf(code), lv || lvOf(ch[MOVES[code]])); };
  const arrows = (key, f, b, d, j) => {
    add(kbd('Toward') + '+' + key, f);
    add(kbd('Away') + '+' + key, b, b === 'bh' && SHOT_LV[id]);
    add(kbd('Down') + '+' + key, d, d === 'la' && 'u');
    add(kbd('Jump') + '+' + key, j);
  };
  arrows(kbd(K.a), 'fa', 'ba', 'lp', 'j');
  add(kbd(K.s), 'n3');
  arrows(kbd(K.s), 'fs', 'bh', 'la', 'as');
  add(kbd(K.a) + kbd(K.a) + kbd(K.s), 'rd', 'r');
  if (ch.airGrab) rows += row(kbd('Jump') + '+' + kbd(K.d), ch.airGrab.name, 'g');
  rows += row(kbd(K.f), ch.special.name, '', G.sp);
  $('charGuideTitle').textContent = ch.name;
  $('charGuideFlag').src = flagURL(ch.flag);
  $('charGuideLand').textContent = ch.country;
  $('charGuideText').innerHTML = `<p class="mv-play">${keyWords(G.play)}</p>` + G.tips.map(t => `<p>${keyWords(t)}</p>`).join('')
    + (G.sig ? `<p><b>Signature</b>${G.sig} to fill the special gauge.</p>` : '')
    + `<p class="mv-key">${FINE_POINTER ? 'TOWARD is the arrow that points at your opponent. AWAY is the other one.' : 'TOWARD: stick at your opponent. AWAY: the other way.'}</p>`;
  $('charGuideMoves').innerHTML = rows;
  resetPv(guidePv, id);
  openSheet('charGuide');
  sizeCanvas(guidePv.cv);
}

const STAT_NAME = { HP: 'Health', 'Atk Spd': 'Attack speed' };

function selectChar(id) {
  selectedChar = id;
  localStorage.setItem('sb_char', id);
  const ch = CHAR[id];
  for (const pv of previews) {
    const on = pv.p.c === id;
    pv.card.classList.toggle('selected', on);
    pv.card.setAttribute('aria-pressed', on);
    pv.card.tabIndex = on ? 0 : -1;
  }
  if (!stagePv.p || stagePv.p.c !== id) resetPv(stagePv, id);
  $('infoFlag').src = flagURL(ch.flag);
  $('infoName').textContent = ch.name;
  $('infoCountry').textContent = ch.country;
  $('infoDesc').textContent = keyWords(GUIDE[id].play);
  const stats = $('infoStats');
  stats.innerHTML = '';
  for (const [label, v] of Object.entries(ch.stats)) {
    const l = document.createElement('span'); l.textContent = STAT_NAME[label] || label;
    const pips = document.createElement('span'); pips.className = 'pips';
    for (let i = 0; i < 5; i++) { const d = document.createElement('i'); d.className = 'pip' + (i < v ? ' on' : ''); pips.appendChild(d); }
    stats.append(l, pips);
  }
  syncColour();
  const n = sagaProgress()[id] | 0, S = SAGA[id];
  $('storyGo').textContent = n >= SAGA_LEN ? 'Chapters' : n ? 'Continue' : 'Begin';
  $('storyProg').textContent = S.title;
}

function sizeCanvas(cv) {
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const w = Math.round(r.width * view.dpr), h = Math.round(r.height * view.dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}

function sizePreviews() {
  for (const pv of previews) sizeCanvas(pv.cv);
  sizeCanvas(stagePv.cv);
  sizeCanvas(sagaPv.cv);
  sizeCanvas(guidePv.cv);
}

/* walks a menu hero through their idle and then their moves: light chain, toward and away + A, heavy, toward and away + S, launcher, red finisher, special. Returns how high they are off the ground. */
function stepPreview(pv, k) {
  const p = pv.p, pc = CHAR[p.c], pch = pc.chainSeq || pc.combo;
  const seq = [...pch, 'fa', 'ba', 'n3', 'fs', 'bh', 'la', 'rd', 's'];
  if (pv.rest > 0) {
    /* one loop of the idle before every run through the moves */
    pv.rest -= k * TICK_MS;
    p.af = -1; p.st = ST.IDLE; p.g = true; p.vy = 0;
    return 0;
  }
  pv.t += k * GAME_SPEED;
  let A = moveOf(p);
  /* the cape: straight from the bait to the cut */
  const lenOf = mv => (mv.cape ? mv.total - mv.cape.ans + mv.cape.off : mv.ghost ? 80 : mv.total); /* the ghost needs time to be seen */
  if (pv.t >= lenOf(A) + (p.mv === 's' ? 40 : 14)) {
    pv.t = 0;
    pv.step = (pv.step + 1) % seq.length;
    if (!pv.step) pv.rest = IDLES[p.c].len;
    p.mv = seq[pv.step];
    p.an++;
    A = moveOf(p);
  }
  p.af = pv.t >= lenOf(A) ? -1 : A.cape && pv.t > A.cape.off ? pv.t - A.cape.off + A.cape.ans : pv.t;
  p.st = p.af >= 0 ? ST.ATK : ST.IDLE;
  p.g = true; p.vy = 0;
  if (A.arc && p.af > A.arc[0] && p.af < A.arc[2]) { const q = (p.af - A.arc[0]) / (A.arc[2] - A.arc[0]); p.g = false; return -120 * q * (1 - q); } /* on the plate the flip stays low and on the spot */
  if (A.hop && p.af >= A.hop[0]) {
    const t = p.af - A.hop[0], h = A.hop[1] * t - 0.4 * t * t;
    if (h > 0) { p.g = false; p.vy = -A.hop[1] + 0.8 * t; return -h; }
  }
  return 0;
}

/* how far each hero's moves reach behind and in front of them on the hero plate. A long weapon may swing out at the back */
const STAGE_ROOM = { liubei: [70, 98], guanyu: [60, 158], zhangfei: [72, 98], drunkfei: [60, 80], caocao: [78, 112], zhaoyun: [64, 96], lubu: [60, 158], huangzhong: [52, 100], enforcer: [70, 150], matador: [66, 112], calavera: [80, 112] };

/* the same for the small cards: heroes whose weapon would be cut off by the frame */
const CARD_ROOM = { enforcer: [28, 100], guanyu: [72, 50], zhangfei: [46, 60], liubei: [54, 54], lubu: [44, 48], matador: [30, 92], calavera: [50, 46] };

/* draws one menu hero on its own canvas: `stage` is the big animated one, cards just stand ready */
function drawHeroPreview(pv, now, k, stage) {
  const cv = pv.cv, p = pv.p;
  const cw = cv.width, chh = cv.height;
  if (!cw || !chh || !p) return;
  const c = cv.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cw, chh);
  let oy = 0;
  if (stage) oy = stepPreview(pv, k);
  else { p.af = -1; p.mv = 'n'; p.st = ST.IDLE; p.g = true; }
  const tall = pv === sagaPv;
  let s = Math.min(chh / 150, cw / 96), x = cw * 0.42;
  const cr = !stage && CARD_ROOM[p.c];
  if (cr) { s = Math.min(chh / 178, cw / (cr[0] + cr[1])); x = cr[0] * s + (cw - (cr[0] + cr[1]) * s) / 2; }
  /* the START HERE strip takes the top of the first card; on phones it sits at the bottom */
  if (!stage && pv.card && innerHeight > 470 && pv.card.querySelector('.start-here:not(.hidden)')) s *= 1 - 30 * cw / (cv.clientWidth || cw) / chh;
  if (tall) {
    drawStandard(c, CHAR[p.c].flag, cw, chh);
    s = Math.min(chh * 0.7 / 182, cw / 132); x = cw * 0.3;
  } else if (stage) {
    /* as large as this hero's longest thrust allows, because the plate's right edge must not cut a weapon */
    const [back, front] = STAGE_ROOM[p.c] || [60, 166], room = cw * 0.94;
    drawStandard(c, CHAR[p.c].flag, cw, chh, 0.7, 0.32);
    s = Math.min(chh / 165, room / (back + front)); x = back * s + (room - (back + front) * s) * 0.4;
  }
  c.setTransform(s, 0, 0, s, x, chh - (stage ? 14 : 8) * s);
  c.fillStyle = 'rgba(31,26,23,0.16)';
  c.beginPath(); c.ellipse(0, 2, 28, 4.5, 0, 0, TAU); c.fill();
  p.rx = 0; p.ry = oy;
  if (stage) { updateTrails(p, now); drawTrail(c, p); }
  drawFighter(c, p, now, 0, oy, 1);
}

/* a cloth standard with the hero's flag, hung from a crossbar at the top of a hero plate. `at` and `size` are parts of the plate's width */
function drawStandard(c, code, cw, chh, at = 0.5, size = 0.54) {
  const w = cw * size, u = w / 103, h = w * 2 / 3, mid = cw * at, x = mid - w / 2, y = Math.max(16 * u, chh * 0.06);
  c.save();
  c.fillStyle = '#7c1614';
  c.beginPath();
  c.moveTo(x - 7 * u, y - 3 * u); c.lineTo(x + w + 7 * u, y - 3 * u); c.lineTo(x + w + 7 * u, y + h + 32 * u);
  c.lineTo(mid, y + h + 17 * u); c.lineTo(x - 7 * u, y + h + 32 * u);
  c.closePath(); c.fill();
  c.strokeStyle = '#d9ae3c'; c.lineWidth = 2 * u; c.lineJoin = 'round'; c.stroke();
  drawFlag(c, code, x, y + 6 * u, w, h);
  c.strokeStyle = '#d9ae3c'; c.lineWidth = 1.5 * u; c.strokeRect(x, y + 6 * u, w, h);
  c.strokeStyle = '#6b4a12'; c.lineWidth = 5 * u; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 17 * u, y - 4 * u); c.lineTo(x + w + 17 * u, y - 4 * u); c.stroke();
  c.fillStyle = '#d9ae3c';
  for (const bx of [x - 17 * u, x + w + 17 * u]) { c.beginPath(); c.arc(bx, y - 4 * u, 4.5 * u, 0, TAU); c.fill(); }
  c.restore();
}

/* the story's last result: the hero on a plate in the band, doing their victory move under their flag.
 * That move belongs to the win screen, so the game is told it is there while the hero is drawn */
function drawChampion(g, now) {
  const pv = champPv, cv = pv.cv;
  sizeCanvas(cv);
  if (!pv.p || pv.p.c !== g.saga.hero) resetPv(pv, g.saga.hero);
  pv.p.look = g.saga.look;
  const c = cv.getContext('2d'), cw = cv.width, chh = cv.height, s = chh / 190, was = [g.phase, g.pt];
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cw, chh);
  drawStandard(c, CHAR[pv.p.c].flag, cw, chh, 0.68, 0.38);
  c.setTransform(s, 0, 0, s, cw * 0.32, chh - 14 * s);
  c.fillStyle = 'rgba(31,26,23,0.16)';
  c.beginPath(); c.ellipse(0, 2, 28, 4.5, 0, 0, TAU); c.fill();
  g.phase = PHASE.WIN; g.pt = Math.max(0, performance.now() - g.saga.champ) / SIM_MS;
  try { drawFighter(c, pv.p, now, 0, 0, 1); } finally { [g.phase, g.pt] = was; }
}

/* called every frame while no match is running */
function menuFrame(now, k) {
  if (topSheet() === 'charGuide') drawHeroPreview(guidePv, now, k, true);
  else if (curScreen === 'heroes') {
    for (const pv of previews) drawHeroPreview(pv, now, k, false);
    drawHeroPreview(stagePv, now, k, true);
  } else if (curScreen === 'saga') drawHeroPreview(sagaPv, now, k, true);
}

/* main menu: two random heroes fight a real round, CPU against CPU, on the side the menu leaves free. New heroes every round.
 * It is a game of its own that is only lent to `game` while it steps or is drawn, so nothing else believes a match is running */
let bout = null, boutLast = [];
const BOUT_X = [W * 0.47, W * 0.95];
const menuBoutOn = () => curScreen === 'home' && !topSheet() && !sceneStill;
function newBout() {
  const ids = CHARACTERS.map(c => c.id).filter(id => !boutLast.includes(id)), pick = () => ids.splice(Math.random() * ids.length | 0, 1)[0];
  const chars = boutLast = [pick(), pick()];
  const g = {
    mode: 'practice', menu: 1, me: 0, code: '', winRounds: 99, label: '', players: chars.map((id, n) => makePlayer(n, id)),
    phase: PHASE.FIGHT, pt: FIGHT_BANNER + 1, round: 2, frame: 0, hitstop: 0, winner: -1, inputs: [newInput(), newInput()], pending: [], lastF: -1, seen: new Set(),
    ai: { t: 0, mode: 'approach', lvl: 'hard' }, ai0: { t: 0, mode: 'approach', lvl: 'hard' }, lastRecv: 0, projs: [],
  };
  g.players.forEach((p, n) => { p.x = p.rx = p.ox = W * (n ? 0.88 : 0.56); p.f = n ? -1 : 1; p.mp = METER_MAX * 0.6; });
  return g;
}
function menuBout(dt) {
  const snd = Sound.enabled;
  if (!bout) { clearFx(); fx.stains.length = 0; bout = newBout(); acc = 0; }
  acc += dt;
  Sound.enabled = false; /* the menu keeps its music, the fight is silent */
  try {
    for (let n = 0; acc >= SIM_MS; n++) {
      if (n >= 5) { acc = 0; break; }
      acc -= SIM_MS;
      if (!bout) { clearFx(); fx.stains.length = 0; bout = newBout(); }
      const g = game = bout, P = g.players;
      for (const p of P) { p.ox = p.x; p.oy = p.y; if (p.gho) p.gho.ox = p.gho.x; }
      if (g.hitstop <= 0) updateAI(g.ai0, P[0], P[1], g.inputs[0]);
      simStep();
      g.pending.length = 0;
      for (const p of P) if (p.st !== ST.GRAB && p.st !== ST.HELD) p.x = clamp(p.x, BOUT_X[0], BOUT_X[1]);
      fx.cutin = fx.imp = fx.combo = null; fx.flash = fx.zoom = fx.cine = 0; fx.slow = 0; fx.shake = Math.min(fx.shake, 3); fx.texts.length = 0;
      if (g.phase === PHASE.KO && g.pt >= KO_FRAMES - 2 || g.phase === PHASE.FIGHT && g.frame > 48 * 90) bout = null;
    }
  } catch (err) { console.error('[Brawlz]', err); bout = null; } finally { game = null; Sound.enabled = snd; }
}

/* with Reduce Motion on: your hero in the arena while their rival looks on */
function drawMenuScene(now, k) {
  if (curScreen !== 'home' || topSheet()) return;
  if (!homeA.p || homeA.p.c !== selectedChar) {
    resetPv(homeA, selectedChar);
    resetPv(homeB, SAGA[selectedChar].fights[SAGA_LEN - 2].foe);
    homeB.p.f = -1;
  }
  const { dpr, scale, ox, oy } = view;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  const hop = stepPreview(homeA, k);
  for (const [pv, x, y] of [[homeB, W * 0.88, 0], [homeA, W * 0.62, hop]]) {
    const p = pv.p;
    ctx.fillStyle = 'rgba(31,26,23,0.22)';
    ctx.beginPath(); ctx.ellipse(x, GROUND + 3, 30, 7, 0, 0, TAU); ctx.fill();
    p.rx = x; p.ry = GROUND + y;
    if (pv === homeA) { updateTrails(p, now); drawTrail(ctx, p); }
    drawFighter(ctx, p, now, x, GROUND + y, 1);
  }
}

/* ----------------------------- loading screen ----------------------------- */
function runLoading() {
  const fill = n => { $('loadFill').style.width = Math.round(n * 100) + '%'; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const faces = ['italic 900', 'italic 800', 'italic 700', '800', '700', '600'].map(f => `${f} 20px "Barlow Condensed"`);
  const fonts = document.fonts && document.fonts.load
    ? Promise.race([Promise.all(faces.map(f => document.fonts.load(f))), wait(2500)]).catch(() => {})
    : Promise.resolve();
  (async () => {
    fill(0.08);
    await fonts;
    fill(0.3);
    for (let i = 0; i < JOURNEY_THEMES.length; i++) {
      await wait(40);
      bgThemeId = JOURNEY_THEMES[i].id;
      buildBackground();
      fill(0.3 + 0.6 * (i + 1) / JOURNEY_THEMES.length);
    }
    bgThemeId = MENU_ARENA;
    buildBackground();
    try { makeAppleIcon(); } catch (e) { /* ignore */ }
    fill(1);
    /* loaded: the bar goes, the arena shows behind the logo, and the whole screen is the start button */
    $('loading').classList.add('ready');
    $('loadBar').classList.add('hidden');
    $('enterBtn').classList.remove('hidden');
    if (curScreen === 'loading') focusStart();
  })();
}

/* The controls open by themselves once, only the basic ones, when a player on a computer heads into their first game.
 * After that they are a row on the main menu, with every move. */
function firstGameCard() {
  let seen = true;
  try { seen = !!localStorage.getItem('sb_controls_v5'); if (!seen) localStorage.setItem('sb_controls_v5', '1'); } catch (e) { /* private mode */ }
  if (FINE_POINTER && !seen) openSheet('controlsGuide', true);
}

/* the button on the loading screen: this click also lets the browser play sound */
function enterArena() {
  Sound.init();
  const room = inviteCode();
  if (room) {
    /* opened from a friend's invite link: straight to hero select with the code filled in */
    menuMode = 'friend';
    showScreen('heroes');
    $('codeInput').value = room;
    syncCode();
    menuMsg('Pick a hero and join.');
    firstGameCard();
  } else if (!localStorage.getItem('bz_intro_seen')) startTrailer();
  else showScreen('home');
}

/* ----------------------------- story mode -----------------------------
 * Every hero has a six-chapter story in the Arena of Nations: four bouts, their rival, then the final.
 * A chapter is an ordinary duel against the CPU with a scene before it and a line after it.
 * Lines are [speaker, text]: a hero id speaks as that hero, '' is the narrator. */
const SAGA_LEN = 6;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
/* A chapter is fought near the opponent's home. The final, and opponents with no place of their own, use the colosseum,
 * in the light SAGA_ARENAS gives that chapter. A fight can name its own `arena` when its lines speak of one place or hour. */
const SAGA_HOME = { liubei: 'harbour', huangzhong: 'harbour', enforcer: 'harbour', drunkfei: 'forum', zhaoyun: 'desert', guanyu: 'north', zhangfei: 'north' };
function sagaArena(f, i) {
  const near = i === SAGA_LEN - 1 ? [] : ARENAS.filter(a => a.place === SAGA_HOME[f.foe]);
  return f.arena || (near.length ? near[i % near.length].id : SAGA_ARENAS[i]);
}
const SAGA_ARENAS = ['dusk', 'gate', 'dusk', 'gate', 'market', 'night'];
const SAGA_LEVELS = ['easy', 'easy', 'normal', 'normal', 'normal', 'hard'];
const SAGA = {
  liubei: {
    title: 'The Silent Oath',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. Every land sends one champion, and the last one standing carries home the Golden Laurel.',
      'From the mountains of Japan comes the Shinobi, bound by an oath sworn at a master\'s grave: to win in the open, under the sun, where every eye can see.',
    ],
    fights: [
      { foe: 'drunkfei', name: 'Wine and Shadows',
        pre: [['', 'The first draw of the games. The crowd is still finding its seats, and the Reveler of Greece is already on a second amphora.'],
          ['drunkfei', 'A masked guest! Sit, drink! No? Then dance with me, little shadow.'],
          ['liubei', 'I did not cross the sea to dance.']],
        post: [['liubei', 'Sleep it off, Greek. You fight better than you walk.']] },
      { foe: 'huangzhong', name: 'Arrows at Noon', arena: 'ostia',
        pre: [['', 'High noon. The Deadeye of England plants a row of arrows in the sand, one for every step the Shinobi will have to take.'],
          ['huangzhong', 'Nothing personal. I just never miss.'],
          ['liubei', 'You cannot hit what is already behind you.']],
        post: [['liubei', 'An arrow flies straight. A shadow does not.']] },
      { foe: 'enforcer', name: 'Cold Steel, Colder Ice', arena: 'tide',
        pre: [['', 'The third gate opens on a stranger in red, carrying a crooked stick and wearing knives on both feet.'],
          ['enforcer', 'Whoa. Didn\'t even see you come in. You\'re gonna want to keep your head up, bud.'],
          ['liubei', '…What land sends a warrior like this?']],
        post: [['enforcer', 'Okay. Okay! Good game. You\'d make a heck of a winger.']] },
      { foe: 'guanyu', name: 'The Mountain That Walks',
        pre: [['', 'The Highlander\'s axe has ended three bouts in three swings. The crowd wants a fourth.'],
          ['guanyu', 'Ye\'re quick, wee ghost. But ye only have to be slow once.'],
          ['liubei', 'Then I will not be slow.']],
        post: [['liubei', 'Strength with no patience is only a falling tree.']] },
      { foe: 'zhaoyun', name: 'The Other Blade in the Dark', arena: 'market',
        pre: [['', 'The semi-final. Across the sand waits the Medjay of Egypt, the one fighter here as fast as the Shinobi. Ten years ago, the Medjay\'s teacher broke the Shinobi\'s master on this very ground.'],
          ['zhaoyun', 'Your master fought with honor. I was there, a child carrying the water. I have waited to see what was passed down.'],
          ['liubei', 'Everything was passed down. Come and count it.']],
        post: [['zhaoyun', 'The debt is paid, shadow. Go and finish what the old one started.']] },
      { foe: 'caocao', name: 'Under Every Eye',
        pre: [['', 'Torchlight. Fifty thousand voices. The Centurion of Rome has held the Laurel for three games running, and has never once been made to step back.'],
          ['caocao', 'They tell me you fight from hiding. There is nowhere to hide here.'],
          ['liubei', 'I did not come to hide. I came to be seen.']],
        post: [['caocao', '…Well fought. Rome salutes you.']] },
    ],
    end: [
      'The Shinobi lifts the Golden Laurel in the open air, in front of every eye in the world.',
      'At a mountain grave in Japan, a single leaf of gold is left on the stone. The oath is kept.',
    ],
  },
  guanyu: {
    title: 'For the Glen',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates, and the champion who wins it may ask one boon that no king can refuse.',
      'The Highlander has walked all the way from Scotland with a single wish: that the glen where the clan has lived for a thousand years stays free, forever.',
    ],
    fights: [
      { foe: 'drunkfei', name: 'A Loud Welcome',
        pre: [['', 'The first bout. The Reveler of Greece arrives late, singing, wearing vine leaves for a crown.'],
          ['drunkfei', 'Ha! A giant in a skirt! Friend, you and I are going to get along.'],
          ['guanyu', 'It\'s a kilt. And no, we\'re not.']],
        post: [['guanyu', 'Not bad, for somebody who cannae stand up straight.']] },
      { foe: 'liubei', name: 'Catching Smoke',
        pre: [['', 'The Shinobi of Japan has not been touched once in these games. The Highlander only needs to touch the Shinobi once.'],
          ['liubei', 'You are strong. Strength is loud. I will hear every swing before it starts.'],
          ['guanyu', 'Aye? Then hear this one.']],
        post: [['guanyu', 'Fast as smoke. But even smoke clears.']] },
      { foe: 'zhangfei', name: 'Two Storms',
        pre: [['', 'North meets north. The Berserker of Norway has been grinning at the Highlander since the opening march.'],
          ['zhangfei', 'My grandfathers raided your grandfathers! Let us see whose blood remembers it better!'],
          ['guanyu', 'Mine remembers sending yours home.']],
        post: [['zhangfei', 'HA! A good fight! When this is over, you drink at my fire.']] },
      { foe: 'lubu', name: 'The Hired Pike',
        pre: [['', 'The Halberdier of Switzerland fights for whoever pays. Today, someone has paid well to see the Highlander fall.'],
          ['lubu', 'Nothing personal. The contract says you lose before sunset.'],
          ['guanyu', 'Then ye should have asked for more coin.']],
        post: [['guanyu', 'Fight for something ye love next time. It hits harder.']] },
      { foe: 'huangzhong', name: 'The Old Border', arena: 'market',
        pre: [['', 'The semi-final. The Deadeye of England strings the longbow slowly. On the border between their two lands, their families have been burning each other\'s barns for three hundred years.'],
          ['huangzhong', 'My father used to say the only good thing to come over that border was the weather.'],
          ['guanyu', 'Mine said the same about the arrows. Let\'s end it here, where nobody\'s barn gets burned.']],
        post: [['huangzhong', '…Three hundred years, and it took a patch of sand in Rome. Go on. Win it for the both of us.']] },
      { foe: 'caocao', name: 'Rome Does Not Kneel',
        pre: [['', 'The final. The Centurion\'s legions have marched across the whole world and stopped at only one place: the Highlands. Tonight the Centurion means to finish the job in person.'],
          ['caocao', 'We built a wall to keep your people out. I will not need one.'],
          ['guanyu', 'Ye built a wall because ye couldnae beat us. Nothing\'s changed.']],
        post: [['caocao', '…So that is why the legions turned back.']] },
    ],
    end: [
      'The Highlander names the boon, and the keepers of the Arena cut it into stone: the glen is free, now and always.',
      'The walk home is long. The Golden Laurel hangs from the axe the whole way, and every village on the road comes out to see it.',
    ],
  },
  zhangfei: {
    title: 'The Long Winter',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. The champion carries home the Golden Laurel, and enough gold to fill a longship.',
      'In a fjord in Norway, the harvest has failed and the ice is coming early. The Berserker has sailed south to win bread for a whole village.',
    ],
    fights: [
      { foe: 'huangzhong', name: 'Feathers',
        pre: [['', 'The first bout. The Deadeye of England would like the Berserker to stay very far away.'],
          ['huangzhong', 'Two axes and no bow. Shame about your reach.'],
          ['zhangfei', 'HA! Shoot, little bird! I have walked through hail bigger than your arrows!']],
        post: [['zhangfei', 'You shoot well. Come north some day. We have bears that need shooting.']] },
      { foe: 'zhaoyun', name: 'Sun and Snow', arena: 'sands',
        pre: [['', 'The Medjay of Egypt has never seen snow. The Berserker has never seen a fighter this fast.'],
          ['zhaoyun', 'You are far from your ice, northerner. Here the sun is on my side.'],
          ['zhangfei', 'Good! I was getting cold!']],
        post: [['zhaoyun', 'The sand will remember you. Fight well, snow-walker.']] },
      { foe: 'enforcer', name: 'Children of Winter',
        pre: [['', 'A stranger in red steps out, sees the Berserker\'s knitted cap, and breaks into a wide grin.'],
          ['enforcer', 'Finally, somebody who looks like they\'ve shovelled a driveway. No hard feelings, eh?'],
          ['zhangfei', 'I understand none of your words. But I like you. Now FIGHT!']],
        post: [['enforcer', 'Beauty. Absolute beauty. Buy you a coffee after.']] },
      { foe: 'guanyu', name: 'Two Storms',
        pre: [['', 'The crowd has waited all day for this one: the two loudest fighters in the Arena, face to face.'],
          ['guanyu', 'Yer grandfathers stole my grandfathers\' cattle.'],
          ['zhangfei', 'And they were DELICIOUS! Come, take your revenge!']],
        post: [['guanyu', 'Ach. Go on then, ye great bear. Feed yer village.']] },
      { foe: 'lubu', name: 'What Weighs More',
        pre: [['', 'The semi-final. The Halberdier of Switzerland looks at the Berserker the way a butcher looks at a scale.'],
          ['lubu', 'You fight for bread. I fight for gold. Gold is heavier. That is why I win.'],
          ['zhangfei', 'You fight for a purse. I fight for forty hungry children. Ask me again which is heavier.']],
        post: [['lubu', '…Take the win. And take this purse north with you. Tell no one.']] },
      { foe: 'caocao', name: 'The Eagle and the Bear',
        pre: [['', 'The final. The Centurion of Rome has never lost on this sand. The Berserker has never cared about odds.'],
          ['caocao', 'A barbarian in the final. The Senate will laugh for a year.'],
          ['zhangfei', 'Let them laugh with full bellies! Mine will be full too. COME!']],
        post: [['caocao', '…Bring this one bread. And wine. All of it.']] },
    ],
    end: [
      'The longship rides low in the water all the way home, heavy with grain and gold.',
      'That winter, nobody in the fjord goes hungry. The Golden Laurel hangs over the door of the hall, and the children are told to touch it for luck.',
    ],
  },
  drunkfei: {
    title: 'The Last Amphora',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. Most champions train for years. One of them signed up by accident.',
      'The Reveler of Greece lost a bet in a tavern in Athens. The loser had to enter the games. The winner, it turns out, was the lucky one.',
    ],
    fights: [
      { foe: 'enforcer', name: 'Strange Customs',
        pre: [['', 'The first bout. The Reveler blinks at an opponent dressed in red, holding a bent stick and standing on knives.'],
          ['drunkfei', 'I have had a great deal of wine, friend. Are you real?'],
          ['enforcer', 'Real as it gets, bud. Sorry in advance.']],
        post: [['drunkfei', 'An apology! Two apologies! What a wonderful country that must be.']] },
      { foe: 'zhangfei', name: 'A Louder Drunk',
        pre: [['', 'The Berserker of Norway has heard that somebody here drinks more than a Viking. This cannot stand.'],
          ['zhangfei', 'They say you empty an amphora before every fight! I empty a BARREL!'],
          ['drunkfei', 'Then we have so much to talk about. Afterwards.']],
        post: [['zhangfei', 'HA! You fight like you are falling down the stairs! I love it!']] },
      { foe: 'liubei', name: 'Hide and Seek',
        pre: [['', 'The Shinobi of Japan has studied every fighter in the games. On the Reveler there are no notes at all. Nobody could take any.'],
          ['liubei', 'Your feet make no sense. I cannot read you.'],
          ['drunkfei', 'Neither can I, my friend. Neither can I.']],
        post: [['liubei', '…There was no technique. And yet.']] },
      { foe: 'huangzhong', name: 'Moving Target',
        pre: [['', 'The Deadeye of England has never missed a standing target. The Reveler has not stood still since breakfast.'],
          ['huangzhong', 'Hold still, would you?'],
          ['drunkfei', 'I am trying! The ground keeps moving!']],
        post: [['huangzhong', 'Thirty arrows. Thirty! Not one. I need a drink.']] },
      { foe: 'lubu', name: 'Paid to Frown',
        pre: [['', 'The semi-final. The Halberdier of Switzerland has been hired to remove the Reveler by someone who is very tired of the singing.'],
          ['lubu', 'I have been paid double to stop the noise.'],
          ['drunkfei', 'Double! Then you can afford to buy the first round.']],
        post: [['lubu', '…One drink. Then I go home.']] },
      { foe: 'caocao', name: 'Whose Gods Are These',
        pre: [['', 'The final. Rome took the gods of Greece, the theatre of Greece and the columns of Greece, and put its own name on all of them. The Reveler has come, at last, to collect.'],
          ['caocao', 'This is the champion of Greece? Philosophy has made your people soft.'],
          ['drunkfei', 'And borrowing has made yours forgetful. That is my great-grandfather\'s temple you are standing in front of.']],
        post: [['caocao', '…Beaten by a drunk, in front of everyone. Jupiter help me.'], ['drunkfei', 'Zeus, actually. He was ours first.']] },
    ],
    end: [
      'The Reveler wears the Golden Laurel at a tilt for exactly one night, then trades it to a tavern keeper in Athens for a lifetime of free wine.',
      'It is, everyone agrees, the best deal ever made in Greece.',
    ],
  },
  caocao: {
    title: 'Glory of the Legion',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. For three games in a row, the Golden Laurel has not left Rome.',
      'The Centurion has held it every time. This year the whole world has come to take it away, and the Centurion intends to send the whole world home.',
    ],
    fights: [
      { foe: 'huangzhong', name: 'The First Challenger',
        pre: [['', 'By ancient custom, the champion fights first. The Deadeye of England bows, a little too cheerfully.'],
          ['huangzhong', 'They say you\'ve never taken a step back. I\'ve a quiver here that says otherwise.'],
          ['caocao', 'Then empty it. I will still be standing here.']],
        post: [['caocao', 'Good aim. Poor judgment.']] },
      { foe: 'zhangfei', name: 'Barbarian at the Gate',
        pre: [['', 'The Berserker of Norway does not bow. The Berserker roars, and half the front row spills its wine.'],
          ['zhangfei', 'Rome! Big walls! Small swords! COME!'],
          ['caocao', 'The sword is short so that you must come close. That is the lesson. Begin.']],
        post: [['caocao', 'Courage, I grant you. Discipline, none.']] },
      { foe: 'zhaoyun', name: 'The Oldest Kingdom', arena: 'dusk',
        pre: [['', 'The Medjay of Egypt guards tombs that were ancient before Rome had a name.'],
          ['zhaoyun', 'My kings were building in stone when yours lived in huts, Roman.'],
          ['caocao', 'And yet here we stand, in my arena. Show me what all those years taught you.']],
        post: [['zhaoyun', 'The young empire has teeth. I will remember it.']] },
      { foe: 'enforcer', name: 'The Unlisted Champion', arena: 'gate',
        pre: [['', 'No scribe can find this fighter\'s country on any map. The stranger in red only shrugs, and taps a crooked stick on the sand.'],
          ['enforcer', 'Big fan of the building. Great barn. No hard feelings about this next part.'],
          ['caocao', '…I understood perhaps half of that. Defend yourself.']],
        post: [['caocao', 'Whatever land made you, it makes them hard. Find a map and show me.']] },
      { foe: 'drunkfei', name: 'The Thorn',
        pre: [['', 'The semi-final. Every games, the Reveler of Greece turns up uninvited, insults Rome\'s poetry, and somehow reaches the late rounds.'],
          ['drunkfei', 'Centurion! Still copying our statues? I brought you a real one. It is me.'],
          ['caocao', 'Three games I have endured you. There will not be a fourth.']],
        post: [['drunkfei', 'Same time next generation? …No? I will come anyway.']] },
      { foe: 'lubu', name: 'The One That Would Not Break',
        pre: [['', 'The final. Once, in a mountain pass, a single company of Swiss pikes stopped the Centurion\'s whole legion for a day and a night. Their captain stands across the sand.'],
          ['lubu', 'You remember the pass. I can see it in your eyes.'],
          ['caocao', 'I remember. I have spent ten years learning how I should have fought it.']],
        post: [['lubu', '…You learned. The pass is yours. So is the Laurel.']] },
    ],
    end: [
      'For the fourth time, the Golden Laurel stays in Rome. The crowd chants one name until the torches burn out.',
      'The Centurion hangs the Laurel in the barracks, not the palace. It belongs, the Centurion says, to the legion.',
    ],
  },
  zhaoyun: {
    title: 'Guardian of the Sands',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. Its trophy vault holds treasures from every land the Empire ever marched through.',
      'One of them is the Eye of the Sun, taken from a tomb the Medjay is sworn to guard. The champion may claim one prize from the vault. The Medjay has come for that, and nothing else.',
    ],
    fights: [
      { foe: 'guanyu', name: 'The Giant from the Cold',
        pre: [['', 'The first bout. The Highlander of Scotland is the largest person the Medjay has ever seen, holding the largest axe.'],
          ['guanyu', 'Ye\'re a long way from yer sand, wee guardian.'],
          ['zhaoyun', 'The desert taught me one thing about large beasts. They tire.']],
        post: [['guanyu', 'Like fightin\' the wind. Away ye go, then. Get yer treasure back.']] },
      { foe: 'drunkfei', name: 'The Uninvited God',
        pre: [['', 'The Reveler of Greece claims to be descended from a god of wine. The Medjay has guarded real gods, and is not impressed.'],
          ['drunkfei', 'A temple guard! Tell me, do your gods throw good parties?'],
          ['zhaoyun', 'They weigh hearts against a feather. Yours would break the scale.']],
        post: [['drunkfei', 'Heavy heart, light feet! Write that on my tomb. Then guard it for me!']] },
      { foe: 'huangzhong', name: 'Line of Sight',
        pre: [['', 'The Deadeye of England can put an arrow through a ring at two hundred paces. The Medjay intends to be somewhere else.'],
          ['huangzhong', 'Stand still and this won\'t take a moment.'],
          ['zhaoyun', 'The sandstorm does not stand still.']],
        post: [['huangzhong', 'Couldn\'t draw a bead. Whatever you\'re after, I hope you get it.']] },
      { foe: 'lubu', name: 'A Price on the Eye',
        pre: [['', 'A collector in the stands has paid the Halberdier of Switzerland to make sure the Eye of the Sun never leaves the vault.'],
          ['lubu', 'Someone rich wants your relic to stay where it is. I am what that costs.'],
          ['zhaoyun', 'It was stolen once. It will not be bought.']],
        post: [['lubu', '…I will return the fee. Some things are not for sale. I had forgotten.']] },
      { foe: 'liubei', name: 'Two Winds', arena: 'market',
        pre: [['', 'The semi-final. Ten years ago, the Medjay\'s teacher beat the Shinobi\'s master on this sand. The Shinobi has carried that loss across the world.'],
          ['liubei', 'My master lost here to yours. I am not here for the Laurel. I am here for you.'],
          ['zhaoyun', 'Then we both guard something for the dead. Let them watch.']],
        post: [['liubei', '…My master lost to a worthy school. That, I can carry home.']] },
      { foe: 'caocao', name: 'The Hand of the Empire',
        pre: [['', 'The final. It was the Centurion\'s own legion that carried the Eye of the Sun out of Egypt.'],
          ['caocao', 'I remember that tomb. A fine campaign. You were not there to stop us.'],
          ['zhaoyun', 'I was a child. I am not a child now.']],
        post: [['caocao', '…Open the vault. Give the guardian what was taken.']] },
    ],
    end: [
      'The Medjay asks for no gold, no crown and no laurel. Only one small amulet, wrapped in linen.',
      'In a tomb beneath the western cliffs, the Eye of the Sun is set back in its place and the door is sealed again. The watch goes on.',
    ],
  },
  lubu: {
    title: 'The Price of a Pike',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. The Halberdier of Switzerland is not here for glory. Glory does not pay.',
      'A banker in Zürich has bet a fortune on a Swiss victory, and hired the best pike in the Alps to deliver it. A job is a job.',
    ],
    fights: [
      { foe: 'drunkfei', name: 'Unprofessional',
        pre: [['', 'The first bout. The Halberdier arrives early and checks the footing. The Reveler of Greece arrives late and checks the wine.'],
          ['drunkfei', 'So serious! Who pays you to frown like that?'],
          ['lubu', 'A banker. By the hour. Let us be quick.']],
        post: [['lubu', 'Sloppy. But harder to hit than expected. Noted.']] },
      { foe: 'huangzhong', name: 'Range and Reach',
        pre: [['', 'The Deadeye of England fights from far away. The Halberdier owns eight feet of ash and steel for exactly this reason.'],
          ['huangzhong', 'A mercenary, eh? What\'s the going rate for getting shot?'],
          ['lubu', 'More than you can afford.']],
        post: [['huangzhong', 'Fair enough. Should\'ve asked for a discount.']] },
      { foe: 'zhaoyun', name: 'The Guardian',
        pre: [['', 'The Medjay of Egypt fights for a stolen relic. The Halberdier has been offered a bonus to see that fight end here.'],
          ['zhaoyun', 'You guard nothing. You love nothing. How do you stand so firmly?'],
          ['lubu', 'Practice.']],
        post: [['zhaoyun', 'One day something will matter to you, mercenary. I hope you are ready for it.']] },
      { foe: 'enforcer', name: 'A Fellow Professional',
        pre: [['', 'The stranger in red, the Halberdier learns, is also paid to hit people. They shake hands before the bout.'],
          ['enforcer', 'So you get paid to rough guys up too? Small world. Let\'s give \'em a show.'],
          ['lubu', 'Agreed. A clean fight. The loser buys.']],
        post: [['enforcer', 'Good tilt, big guy. First round\'s on me.']] },
      { foe: 'zhangfei', name: 'What Weighs More',
        pre: [['', 'The semi-final. The Berserker of Norway fights for a starving village, and thinks very little of anyone who fights for a banker.'],
          ['zhangfei', 'A pike for hire! You would fight for the other side tomorrow if the purse were fatter!'],
          ['lubu', '…Yes. I would have. Before today, I would have.']],
        post: [['zhangfei', 'You hit like someone who finally means it! What changed, mountain?']] },
      { foe: 'caocao', name: 'Not for Sale',
        pre: [['', 'The final. Before the gates open, a Roman senator offers the Halberdier three times the banker\'s fee to lose.'],
          ['caocao', 'I hear my Senate tried to buy you. I told them it was an insult to us both.'],
          ['lubu', 'I told them the same. That surprised me more than it surprised them.']],
        post: [['caocao', 'No coin in the world could have bought that fight. Well won.']] },
    ],
    end: [
      'The Halberdier collects the fee, down to the last coin, and sends every bit of it north to a fjord full of hungry children.',
      'The Golden Laurel goes home to the canton, carried on a pike. For the first time, the Halberdier fought for free. It will not be the last.',
    ],
  },
  huangzhong: {
    title: 'The Outlaw\'s Pardon',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates, and the champion who wins it may ask one boon that no king can refuse.',
      'In the greenwood of England, a band of outlaws is one bad winter away from the gallows. Their best archer has come to Rome to win a pardon for every one of them.',
    ],
    fights: [
      { foe: 'enforcer', name: 'Friendly Fire',
        pre: [['', 'The first bout. The Deadeye\'s opponent wears red, carries a bent stick, and says sorry before anything has happened.'],
          ['enforcer', 'Sorry, bud. Gotta take the body here. Nothing personal.'],
          ['huangzhong', 'Politest threat I\'ve ever had. Right then. Mind the arrows.']],
        post: [['enforcer', 'Good hands. Seriously. You ever try shooting a puck?']] },
      { foe: 'liubei', name: 'A Shadow in the Sights',
        pre: [['', 'The Shinobi of Japan is hard to see and harder to hit. The Deadeye has shot sparrows in fog.'],
          ['liubei', 'Your arrows are fast. I am already where they are not.'],
          ['huangzhong', 'Everybody says that. Once.']],
        post: [['liubei', '…You did not aim at me. You aimed at where I was going.']] },
      { foe: 'zhaoyun', name: 'Desert Wind',
        pre: [['', 'The Medjay of Egypt moves like a sandstorm. The Deadeye licks a finger and checks the wind.'],
          ['zhaoyun', 'You are a thief, I am told. I guard the dead from thieves. We will not be friends.'],
          ['huangzhong', 'I only rob the living. And only the ones who can spare it.']],
        post: [['zhaoyun', 'A thief with a code. There are stranger things in my tombs. Go well.']] },
      { foe: 'zhangfei', name: 'Big Game',
        pre: [['', 'The Berserker of Norway charges like a bull. The Deadeye has hunted boar, and knows better than to stand in front of one.'],
          ['zhangfei', 'Stop running, little bird! Fight me nose to nose!'],
          ['huangzhong', 'With that nose? Not a chance.']],
        post: [['zhangfei', 'HA! Stuck me like a hedgehog! Come north, bird. We will hunt together!']] },
      { foe: 'guanyu', name: 'The Old Border', arena: 'market',
        pre: [['', 'The semi-final. The Highlander\'s family and the Deadeye\'s have raided each other across the border for three hundred years.'],
          ['guanyu', 'An English archer. My granny warned me about ye.'],
          ['huangzhong', 'Mine warned me about yours. Shall we give the old girls something new to argue about?']],
        post: [['guanyu', 'Three hundred years, and it took a wee patch o\' sand in Rome. Go on. Win yer pardon.']] },
      { foe: 'caocao', name: 'The Law Itself',
        pre: [['', 'The final. The Centurion of Rome has spent a lifetime upholding the law. Across the sand stands someone who has spent a lifetime breaking it.'],
          ['caocao', 'An outlaw, in the final of the games. You know I cannot let you win.'],
          ['huangzhong', 'Never asked anyone to let me do anything.']],
        post: [['caocao', '…The law says the champion names a boon. I uphold the law. Name it.']] },
    ],
    end: [
      'The Deadeye asks for no gold. Only a single sheet of parchment, with a king\'s seal at the bottom and forty names at the top.',
      'The greenwood throws a feast that lasts a week. The Golden Laurel is hung in the tallest oak, well out of the sheriff\'s reach.',
    ],
  },
  enforcer: {
    title: 'Third Period',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. This year, one champion arrives through no gate at all.',
      'One moment the Enforcer was chasing a puck across a frozen lake in Canada. The ice cracked. The next moment: sand, sun, and fifty thousand people cheering in Latin.',
      'The keepers of the Arena make an offer. Win the Golden Laurel, and they will send the Enforcer home in time for the third period.',
    ],
    fights: [
      { foe: 'drunkfei', name: 'Rookie Night', arena: 'festival',
        pre: [['', 'The first bout. Nobody has explained the rules. The Enforcer decides they are probably about the same as back home.'],
          ['drunkfei', 'A red stranger with knives for shoes! Have a drink and tell me everything!'],
          ['enforcer', 'After the game, bud. Coach says no.']],
        post: [['enforcer', 'Sorry about that. You okay? Okay. Good game.']] },
      { foe: 'liubei', name: 'Fast Hands',
        pre: [['', 'The Shinobi of Japan is the quickest fighter in the games. The Enforcer has spent a whole career catching quick players along the boards.'],
          ['liubei', 'You carry a farmer\'s tool. You stand on blades. I do not understand you.'],
          ['enforcer', 'Don\'t have to understand it, bud. Just gotta keep your head up.']],
        post: [['liubei', '…I looked down. Once.']] },
      { foe: 'guanyu', name: 'Big Fella',
        pre: [['', 'The Highlander of Scotland is built like a barn door. The Enforcer has dropped the gloves with bigger. Slightly bigger.'],
          ['guanyu', 'What\'s that wee stick for? Herdin\' sheep?'],
          ['enforcer', 'Mostly for this.']],
        post: [['guanyu', 'Ach! Ye hit like a caber! Where\'s this Canada? I\'m movin\'.']] },
      { foe: 'lubu', name: 'Contract Year',
        pre: [['', 'The Halberdier of Switzerland is paid to fight. So, the Enforcer explains, is the Enforcer. They take a moment to compare contracts.'],
          ['lubu', 'You are paid to hit anyone who touches your smaller friends? This is an honest trade.'],
          ['enforcer', 'Right? Nobody back home gets it. Okay. Let\'s go.']],
        post: [['lubu', 'A good, clean hit. I respect your profession.']] },
      { foe: 'zhangfei', name: 'Battle of the North', arena: 'market',
        pre: [['', 'The semi-final. The Berserker of Norway has finally found somebody else who thinks this weather is far too warm.'],
          ['zhangfei', 'You fight on frozen water! With knives on your feet! You are the best thing I have ever seen! Now I must crush you!'],
          ['enforcer', 'Love the energy. Sorry about your ribs.']],
        post: [['zhangfei', 'HA HA! When you get home, tell your village a Viking called you FAMILY!']] },
      { foe: 'caocao', name: 'Sudden Death',
        pre: [['', 'The final. One fight stands between the Enforcer and the way home. The Centurion of Rome has never lost in this building.'],
          ['caocao', 'I do not know your country, your weapon or your gods. I know only that you are in my arena.'],
          ['enforcer', 'Nice barn. Shame about the home record.']],
        post: [['caocao', '…What is the name of your land? I wish never to invade it.']] },
    ],
    end: [
      'The keepers keep their word. The sand turns white, the roar of the crowd turns into the scrape of skates, and the puck is right where the Enforcer left it.',
      'Nobody on the bench believes the story. But there is a golden laurel hanging in the locker room now, and nobody can explain that either.',
    ],
  },
  matador: {
    title: 'A Suit of Lights',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates. The champion carries home the Golden Laurel, and a purse of gold with it.',
      'In a white town in the south of Spain, eleven seamstresses spent a year on one suit. Then the landlord locked their workshop. The Matador has come to Rome, wearing their last piece of work, to buy back the key.',
    ],
    fights: [
      { foe: 'enforcer', name: 'After You',
        pre: [['', 'The first bout. The Enforcer of Canada holds the gate open. So does the Matador. Neither will go through first, and the crowd has been waiting for some time.'],
          ['enforcer', 'No, no. You go ahead, bud.'],
          ['matador', 'I could not possibly. After you.']],
        post: [['enforcer', 'Skated right into the curtain. Sorry about the curtain.']] },
      { foe: 'zhangfei', name: 'A Moving Target',
        pre: [['', 'The Berserker of Norway has one plan, and it is to run at things.'],
          ['zhangfei', 'Why do you wave your laundry at me, shiny man?'],
          ['matador', 'To see if you would ask, or just run at it.']],
        post: [['zhangfei', 'HA! I ran at it! Three times! Do it again!']] },
      { foe: 'drunkfei', name: 'The Stain',
        pre: [['', 'The Reveler of Greece arrives with a full cup and open arms. The Matador looks at the cup, and then at a year of silk and gold thread.'],
          ['drunkfei', 'What a coat! Come here, let me hug that coat!'],
          ['matador', 'Sir. Put down the wine, and nobody needs to fall over.']],
        post: [['matador', 'Not one drop. My compliments to your balance. It failed at the right moment.']] },
      { foe: 'huangzhong', name: 'Thread and Needle',
        pre: [['', 'The Deadeye of England can put an arrow through a wedding ring. There are four hundred gold buttons on the suit of lights.'],
          ['huangzhong', 'Stand still and I\'ll only take the top one.'],
          ['matador', 'Each has a name sewn under it. You would have to apologise to all of them.']],
        post: [['huangzhong', 'Not a button. Tell your tailors they\'ve got a customer in the greenwood.']] },
      { foe: 'calavera', name: 'The Empty Chair', arena: 'market',
        pre: [['', 'The semi-final. The Calavera of Mexico looks at the suit for a long time, and then at one crooked stitch on the left cuff.'],
          ['calavera', 'Somebody old sewed that one. Somebody who could not see the needle any more.'],
          ['matador', 'Doña Pilar. It was her last. She would not let anyone redo it.'],
          ['calavera', 'Good. Then she came to watch. Let us give her something to see.']],
        post: [['calavera', 'She is laughing, you know. Go and get her key.']] },
      { foe: 'caocao', name: 'A Step Back',
        pre: [['', 'The final. The Centurion of Rome has never taken a step back. The Matador has made a living out of people who only go forward.'],
          ['caocao', 'You hide behind a cloth.'],
          ['matador', 'Beside it, Centurion. I stand beside it. That is the whole art.']],
        post: [['caocao', '…I knew it was a cloth. I knew, and I went anyway.']] },
    ],
    end: [
      'The Matador counts out the purse on the landlord\'s table, says good evening, and leaves with a key.',
      'The workshop lights are on again by dark. The Golden Laurel hangs over the door, a little crooked, because Doña Pilar\'s chair is right below it and that is how it looks straight from there.',
    ],
  },
  calavera: {
    title: 'The Long Table',
    intro: [
      'Once in a generation, the Arena of Nations opens its gates, and the champion who wins it may ask one boon that no king can refuse.',
      'In a village in Mexico, one night a year, the families set a place for everyone they have lost. There are candles, bread and marigolds, so that nobody misses the way home.',
      'The Calavera\'s grandmother used to set the longest table of all. This year the Calavera has carried it to Rome, where a great many people have been forgotten.',
    ],
    fights: [
      { foe: 'drunkfei', name: 'First Guest',
        pre: [['', 'The first bout. The Reveler of Greece has followed the smell of fresh bread all the way across the sand.'],
          ['drunkfei', 'A party for the dead? Do they drink?'],
          ['calavera', 'Only what they liked. My uncle will want to meet you.']],
        post: [['drunkfei', 'Your uncle hits hard for a man who is not here!']] },
      { foe: 'guanyu', name: 'An Old Tune',
        pre: [['', 'The Highlander of Scotland stops humming when the candles are lit.'],
          ['guanyu', 'That\'s a bonny light. Who\'s it for?'],
          ['calavera', 'Whoever taught you that tune.'],
          ['guanyu', '…My da. Right. Let\'s no\' keep him waitin\'.']],
        post: [['guanyu', 'He\'d have liked ye. He\'d have told ye yer club\'s too short.']] },
      { foe: 'lubu', name: 'Names on a List',
        pre: [['', 'The Halberdier of Switzerland keeps a small book. It has the name of every comrade who did not come home from a contract.'],
          ['lubu', 'I read it once a year. Alone. It is efficient.'],
          ['calavera', 'Read it at my table. There is room, and they will be hungry.']],
        post: [['lubu', 'Forty-one names. You set forty-one places. I counted.']] },
      { foe: 'zhaoyun', name: 'Keepers',
        pre: [['', 'The Medjay of Egypt guards the dead behind stone doors. The Calavera leaves the door open and puts the soup on.'],
          ['zhaoyun', 'We keep them safe. You call them out into the noise.'],
          ['calavera', 'Mine like the noise. Ask yours some time.']],
        post: [['zhaoyun', 'I asked. In three thousand years, nobody had. They would like some music.']] },
      { foe: 'matador', name: 'The Crooked Stitch', arena: 'market',
        pre: [['', 'The semi-final. The Matador of Spain bows to the Calavera, and then to the empty air at the Calavera\'s shoulder, just in case.'],
          ['matador', 'Forgive me. I did not catch the lady\'s name.'],
          ['calavera', 'My grandmother. She says you have lovely manners, and that I should hit you anyway.']],
        post: [['matador', 'Beaten by a family. I have no complaints. Please thank her for the dance.']] },
      { foe: 'caocao', name: 'Who Stood Here',
        pre: [['', 'The final. The wall of the Arena holds the names of its champions. It has never had room for anybody else who fought here.'],
          ['caocao', 'Rome remembers those who win.'],
          ['calavera', 'Then who remembers the rest?']],
        post: [['caocao', '…There was a boy in my first cohort. Lucius. I have not said his name in twenty years.']] },
    ],
    end: [
      'The Calavera asks for one night. The keepers open the old records, and until morning every name in them is read out loud.',
      'The table runs from one gate to the other. There is a candle for each name, and a Centurion sits by one of them, telling a story about a boy who could not march in step.',
      'The Golden Laurel goes home to Mexico and lies on the table once a year, between the bread and the marigolds. Grandmother\'s place is at the top.',
    ],
  },
};

/* what to try after losing to each hero */
const LOSS_TIPS = {
  liubei: 'When the Shinobi flips over you, block the other way.',
  guanyu: 'Grab the Highlander in mid swing. Armour does not stop a grab.',
  zhangfei: 'Duck the thrown axe. When grabbed, press {D} at once.',
  drunkfei: 'Keep your distance. Block the amphora standing up.',
  caocao: 'Step out of the ring. Grab the Centurion when the thumb is out.',
  zhaoyun: 'Block the chain, crouch for the third hit, then hit back.',
  lubu: 'Get inside. Up close the first two chain hits are weak.',
  huangzhong: 'Duck the arrows and get close. Jump the red one.',
  enforcer: 'Stay off the walls. Jump the puck.',
  matador: 'Never hit the cape. Grab him, or wait for it to drop.',
  calavera: 'Jump over the ghost and stay close to him. It only fights when he has room.',
};

function sagaProgress() {
  try { return JSON.parse(localStorage.getItem('bz_saga_v1')) || {}; } catch (e) { return {}; }
}
function sagaSave(id, n, force) {
  const P = sagaProgress(), done = Math.max(P[id] | 0, n) >= SAGA_LEN;
  P[id] = force ? n : Math.max(P[id] | 0, n);
  try { localStorage.setItem('bz_saga_v1', JSON.stringify(P)); } catch (e) { /* private mode */ }
  if (done) setColour(id, colours[id] | 1);
}
const sagaNext = id => Math.min(SAGA_LEN - 1, sagaProgress()[id] | 0);

/* START OVER asks for a second press */
let sagaSure = 0;
function resetSure() {
  clearTimeout(sagaSure);
  $('sagaReset').classList.remove('sure');
  $('sagaReset').textContent = 'Start over';
}

/* the story screen for the selected hero */
function buildSaga() {
  const id = selectedChar, S = SAGA[id], n = Math.min(SAGA_LEN, sagaProgress()[id] | 0);
  if (!sagaPv.p || sagaPv.p.c !== id) resetPv(sagaPv, id);
  $('sagaTitle').textContent = S.title;
  const list = $('sagaLadder');
  list.innerHTML = '';
  S.fights.forEach((f, i) => {
    const foe = CHAR[f.foe], li = document.createElement('li');
    li.className = i < n ? 'done' : i === n ? 'next' : 'locked';
    const state = i < n ? 'Won' : i === n ? AI_LEVELS[SAGA_LEVELS[i]].label : i === SAGA_LEN - 2 ? 'Rival' : i === SAGA_LEN - 1 ? 'Final' : '';
    li.innerHTML = `<span class="no">${ROMAN[i]}</span><img class="flag" alt="" src="${flagURL(foe.flag)}"><span class="nm">${foe.name}</span>`
      + `<span class="ti">${f.name}</span><span class="state">${state}</span>`;
    if (i <= n) {
      li.tabIndex = 0; li.dataset.nav = '';
      li.addEventListener('click', () => { Sound.init(); goFullscreen(); startSaga(id, i); });
    }
    list.appendChild(li);
  });
  $('sagaFight').textContent = n >= SAGA_LEN ? 'Replay final' : 'Fight';
  resetSure();
  $('sagaReset').classList.toggle('hidden', !n);
}

/* dialogue box: story scenes before and after a fight */
let talkState = null;
function showTalk(lines, done) {
  talkState = { lines, i: 0, done };
  talkLine();
}
function talkLine() {
  const T = talkState;
  if (!T) return;
  const line = T.lines[T.i];
  if (!line) {
    talkState = null;
    $('talk').classList.add('hidden');
    if (T.done) T.done();
    return;
  }
  const ch = CHAR[line[0]], box = $('talkBox');
  box.classList.toggle('narr', !ch);
  /* the name tag hangs on the side the speaker stands on; the narrator has none */
  box.classList.toggle('right', !!ch && !!game && game.players[0].c !== ch.id);
  $('talkName').textContent = ch ? ch.name : '';
  const fl = $('talkFlag');
  if (ch) fl.src = flagURL(ch.flag); else fl.removeAttribute('src');
  $('talkText').textContent = line[1];
  $('talk').classList.remove('hidden');
}
function talkNext() {
  if (!talkState) return;
  talkState.i++;
  Sound.tone(660, 520, 0.05, 'sine', 0.06);
  talkLine();
}

function startSaga(hero, i, lvl) {
  const S = SAGA[hero], f = S.fights[i], last = i === SAGA_LEN - 1;
  if (game) leaveGame('saga');
  createGame({
    mode: 'practice', me: 0, chars: [hero, f.foe], cpu: lvl || SAGA_LEVELS[i], winRounds: last ? 3 : 2, arena: sagaArena(f, i),
    label: `Chapter ${ROMAN[i]}`,
  });
  const g = game;
  g.saga = { hero, i, hold: true, ended: false };
  g.pt = IN_B; /* both fighters are already in place: the scene takes the place of the walk-in */
  g.onMatchEnd = mw => { sagaMatchEnd(g, mw); return true; };
  enterGame();
  const lines = (i === 0 ? S.intro.map(t => ['', t]) : []).concat(f.pre);
  showTalk(lines, () => { if (game === g) g.saga.hold = false; });
}

function sagaMatchEnd(g, mw) {
  const S = g.saga;
  if (S.ended) return;
  S.ended = true; S.hold = true;
  matchDone();
  const D = SAGA[S.hero], f = D.fights[S.i], last = S.i === SAGA_LEN - 1;
  if (mw !== 0) { showSagaResult(g, false, mw); return; }
  sagaSave(S.hero, S.i + 1);
  const lines = f.post.slice();
  if (last) for (const t of D.end) lines.push(['', t]);
  showTalk(lines, () => showSagaResult(g, true, mw));
}

function showSagaResult(g, won, mw) {
  if (game !== g) return;
  const S = g.saga, D = SAGA[S.hero], f = D.fights[S.i], last = S.i === SAGA_LEN - 1;
  const hero = CHAR[S.hero], me = g.players[0], cpu = g.players[1];
  let title, sub;
  if (won && last) {
    title = 'Champion of the Arena';
    sub = `${hero.name} of ${hero.country}`;
    Music.result(true, () => {
      Sound.tone(392, 392, 0.18, 'triangle', 0.25);
      setTimeout(() => Sound.tone(523, 523, 0.18, 'triangle', 0.25), 180);
      setTimeout(() => Sound.tone(784, 784, 0.6, 'triangle', 0.28), 360);
    }, true);
    Crowd.event({ k: 'win' });
  } else if (won) {
    title = `Chapter ${ROMAN[S.i]} won`;
    sub = `${me.wins} – ${cpu.wins}   Next: ${CHAR[D.fights[S.i + 1].foe].name}`;
    Music.result(true, () => {
      Sound.tone(523, 523, 0.14, 'triangle', 0.22);
      setTimeout(() => Sound.tone(784, 784, 0.4, 'triangle', 0.24), 150);
    });
    Crowd.cheer(0.9);
  } else {
    title = mw < 0 ? 'Draw' : 'Defeated';
    sub = keyWords(LOSS_TIPS[f.foe] || '');
    Music.result(false, () => {});
  }
  $('resultTitle').textContent = title;
  $('resultSub').textContent = sub;
  $('resultStats').innerHTML = '';
  /* the first time: the hero on the plate tries the second colours on */
  const fresh = won && last && !(colours[S.hero] & 4);
  if (fresh) setColour(S.hero, colours[S.hero] | 5);
  S.look = fresh ? 1 : wearing(S.hero);
  $('resultColour').classList.toggle('hidden', !fresh);
  $('resultNext').classList.toggle('hidden', !won || last);
  $('resultRetry').classList.toggle('hidden', won);
  $('resultEasy').classList.toggle('hidden', won || g.ai.lvl === 'easy');
  $('storyResult').classList.toggle('champion', won && last);
  S.champ = won && last ? performance.now() : 0;
  $('storyResult').classList.remove('hidden');
  resultKeys = false;
  setTimeout(() => { if (game === g) { resultKeys = true; focusStart(); } }, 450);
}

/* ----------------------------- intro trailer -----------------------------
 * A short, skippable trailer. The fight shots run on the real engine with scripted fighters and no HUD;
 * the title cards are drawn over it. Scene lengths are in sim ticks (48 a second).
 * It ends on the cover: every hero in two groups that face each other across the sand, with the logo above them. */
const COVER_HIT = 92;
const TRAILER = [
  { k: 'title', len: 112 },
  { k: 'fight', len: 150, cap: 'PARRY', a: 'caocao', b: 'guanyu', arena: 'gate', x: [400, 560], run: shotParry },
  { k: 'fight', len: 126, cap: 'LAUNCH', a: 'zhaoyun', b: 'zhangfei', arena: 'dusk', x: [430, 512], run: shotLaunch },
  { k: 'fight', len: 138, cap: 'SPECIAL', a: 'lubu', b: 'huangzhong', arena: 'market', x: [372, 548], run: shotSpecial },
  { k: 'fight', len: 206, cap: 'EXECUTION', a: 'enforcer', b: 'liubei', arena: 'night', x: [450, 506], run: shotExec },
  { k: 'cover', len: 270 },
];

/* Where everyone stands on the cover. Heroes alternate between the left group and the right group; each group
 * is two staggered rows (the front row is drawn larger and lower), and the middle of the sand stays open.
 * t0 is the tick a hero runs in: back rows first, the outermost fighters leading. */
function coverSlots(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0, k = (i / 2) | 0, front = k % 2 === 1;
    const gap = n > 9 ? 138 : 172, dx = (front ? (n > 9 ? 124 : 150) : (n > 9 ? 56 : 66)) + (k >> 1) * gap; /* distance from that group's edge of the screen */
    out.push({ i, left, front, x: left ? dx : W - dx, y: front ? GROUND + 26 : GROUND - 6, sc: front ? 1.4 : 1.12, t0: 6 + (front ? 30 : 0) + (k >> 1) * 8 + (left ? 0 : 4) });
  }
  return out.sort((a, b) => a.front - b.front || a.t0 - b.t0);
}

function startTrailer() {
  Sound.init();
  if (game) return;
  const cast = CHARACTERS.map(ch => {
    const p = makePlayer(0, ch.id);
    if (ch.drunk) p.drunk = 60;
    return p;
  });
  createGame({ mode: 'practice', me: 0, chars: ['caocao', 'guanyu'], cpu: 'normal', arena: 'gate' });
  const T = game.trailer = { i: -1, t: 0, s: {}, cast, slots: coverSlots(cast.length) };
  acc = 0;
  showScreen('intro');
  trailerNext(T);
}

function endTrailer() {
  if (!game || !game.trailer) return;
  try { localStorage.setItem('bz_intro_seen', '1'); } catch (e) { /* private mode */ }
  leaveGame('home');
}

/* sets up the next scene */
function trailerNext(T) {
  T.i++; T.t = 0; T.s = { f: 0 }; T.cam = null;
  const sc = TRAILER[T.i];
  if (!sc) { endTrailer(); return; }
  fx.stains.length = 0; fx.combo = null; fx.slow = 0; fx.cine = 0; fx.exec = 0;
  clearFx();
  if (sc.k === 'fight') {
    createGame({ mode: 'practice', me: 0, chars: [sc.a, sc.b], cpu: 'normal', arena: sc.arena });
    game.trailer = T;
    game.players.forEach((p, n) => { p.x = p.rx = p.ox = sc.x[n]; });
  } else {
    /* title cards: nobody on the sand */
    game.projs.length = 0;
    for (const p of game.players) { resetPlayer(p); p.x = p.rx = p.ox = -600; }
    setArena('gate');
    if (sc.k === 'title') { Sound.tone(98, 98, 2.4, 'triangle', 0.2); Sound.tone(147, 146, 2.4, 'sine', 0.1); }
  }
  game.phase = PHASE.FIGHT; game.pt = FIGHT_BANNER + 1;
}

/* one tick of the trailer (in place of a normal game tick) */
function trailerTick(g) {
  const T = g.trailer, sc = TRAILER[T.i];
  if (!sc || ++T.t >= sc.len) { trailerNext(T); return; }
  if (sc.k === 'fight') {
    for (const p of g.players) { p.ox = p.x; p.oy = p.y; if (p.gho) p.gho.ox = p.gho.x; }
    simStep();
    g.pending.length = 0;
  } else if (sc.k === 'cover') {
    /* a thud as each hero runs in, then the logo lands */
    if (T.slots.some(sl => sl.t0 + 12 === T.t)) { Sound.tone(140, 56, 0.2, 'sine', 0.34); Sound.noise(0.07, 1400, 500, 1.2, 0.16); }
    if (T.t === COVER_HIT) {
      fx.shake = 24; fx.flash = 0.8;
      Sound.tone(110, 34, 1.2, 'sine', 0.6); Sound.noise(0.7, 520, 90, 0.7, 0.5);
      Sound.tone(220, 220, 1.3, 'triangle', 0.12); Sound.tone(294, 294, 1.3, 'triangle', 0.09); /* A and D, in tune with the music */
    }
  }
}

/* fight shots are filmed closer than a normal match: the view follows the middle of the two fighters.
 * Returns [x, y, zoom] (the picture grows about the point x, y), or null for an ordinary view. */
function trailerCam(k) {
  const T = game.trailer, sc = T && TRAILER[T.i];
  if (!sc || sc.k !== 'fight') return null;
  const P = game.players, mx = clamp((P[0].x + P[1].x) / 2, 250, W - 250);
  if (T.cam == null) T.cam = mx;
  T.cam += (mx - T.cam) * Math.min(1, 0.07 * k);
  return [T.cam, GROUND + 80, sc.z || 1.4];
}

/* scripted inputs for the fight shots (runs where the CPU would think) */
function trailerStep(g) {
  const T = g.trailer, sc = TRAILER[T.i];
  if (!sc || sc.k !== 'fight') return;
  const A = g.players[0], B = g.players[1], ia = g.inputs[0], ib = g.inputs[1];
  ia.l = ia.r = ia.b = ib.l = ib.r = ib.b = false;
  sc.run(T.s, A, B, ia, ib);
  T.s.f++;
}

/* the Highlander swings a heavy; the Centurion blocks it at the last moment, steps in and punishes */
function shotParry(s, A, B, ia, ib) {
  if (s.f === 10) aiPress(B, A, ib, 'u');
  const mv = B.af >= 0 ? moveOf(B) : null;
  if (!s.pa && mv && mv.hits.length && B.af >= mv.hits[0].from - 5) { ia.l = true; A.backT = 0; A.offT = 99; }
  if (!s.pa && B.dz > 0) s.pa = 1;
  if (s.pa && !s.gr && A.af < 0 && A.st !== ST.BLOCK) {
    if (Math.abs(B.x - A.x) > 52) ia.r = true;
    else { ia.gc++; s.gr = 1; }
  }
}

/* the Medjay launches the Berserker and juggles */
function shotLaunch(s, A, B, ia) {
  if (s.f === 9) aiPress(A, B, ia, 'u', 'd');
  if (A.lcn || s.go) { s.go = 1; if (s.f % 4 === 0) aiPress(A, B, ia, 'a'); }
}

/* the Halberdier spends a full gauge while the Deadeye is still drawing the bow */
function shotSpecial(s, A, B, ia, ib) {
  if (s.f === 0) A.mp = METER_MAX;
  if (s.f === 3) aiPress(B, A, ib, 'u', 'b');
  if (s.f === 9) ia.sc++;
}

/* the Enforcer finishes a beaten Shinobi */
function shotExec(s, A, B) {
  if (s.f === 0) { B.fin = 1; B.hp = 0; B.st = ST.HIT; B.hit = B.dz = 200; }
  if (s.f === 14) { startGrab(A, B, false); connectGrab(A, B, false); }
}

function fitFont(c, text, weight, size, maxW, family) {
  c.font = `${weight} ${size}px ${family || HEAD}`;
  const w = c.measureText(text).width;
  if (w > maxW) { size = Math.floor(size * maxW / w); c.font = `${weight} ${size}px ${family || HEAD}`; }
  return size;
}

/* the logo as it is on the menu: heavy slanted capitals, cream, with a hard red and black shadow */
function drawLogo(c, x, y, size) { drawSlab(c, 'BRAWLZ', x, y, size); }
function drawSlab(c, txt, x, y, size) {
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.font = `italic 900 ${size}px ${HEAD}`;
  c.fillStyle = '#120c0a'; c.fillText(txt, x + size * 0.07, y + size * 0.08);
  c.fillStyle = '#b3261e'; c.fillText(txt, x + size * 0.035, y + size * 0.04);
  c.fillStyle = '#f6ecd0'; c.fillText(txt, x, y);
  c.restore();
}

/* text with wide letter-spacing where the browser supports it on a canvas */
function spacedText(c, txt, x, y, px) {
  if ('letterSpacing' in c) { c.letterSpacing = px + 'px'; c.fillText(txt, x + px / 2, y); c.letterSpacing = '0px'; } else c.fillText(txt, x, y);
}

/* everything the trailer draws on top of the arena */
function drawTrailer(c, now) {
  const T = game.trailer, sc = TRAILER[T.i];
  if (!sc) return;
  const t = T.t + clamp(acc / SIM_MS, 0, 1), len = sc.len;
  const cover = (col, a) => { c.globalAlpha = clamp(a, 0, 1); c.fillStyle = col; c.fillRect(-3000, -3000, W + 6000, H + 6000); c.globalAlpha = 1; };
  const outlined = (txt, x, y, fill) => { c.lineWidth = 8; c.strokeStyle = 'rgba(18,12,10,0.92)'; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y); };
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  if (sc.k === 'title') {
    cover('#0c0806', 1 - 0.45 * clamp(t / 34, 0, 1));
    const out = clamp((len - 10 - t) / 12, 0, 1);
    c.globalAlpha = clamp((t - 12) / 16, 0, 1) * out;
    const size = fitFont(c, 'THE ARENA OF NATIONS', 'italic 900', 96, W - 150);
    c.fillStyle = '#120c0a'; c.fillText('THE ARENA OF NATIONS', W / 2 + size * 0.06, H * 0.44 + size * 0.07);
    c.fillStyle = '#b3261e'; c.fillText('THE ARENA OF NATIONS', W / 2 + size * 0.03, H * 0.44 + size * 0.035);
    c.fillStyle = '#f6ecd0'; c.fillText('THE ARENA OF NATIONS', W / 2, H * 0.44);
    c.globalAlpha = clamp((t - 44) / 16, 0, 1) * out;
    c.font = `italic 700 32px ${HEAD}`; c.fillStyle = '#e9c04c';
    spacedText(c, 'EVERY LAND SENDS ONE CHAMPION', W / 2, H * 0.6, 3);
    c.globalAlpha = 1;
    cover('#0c0806', 1 - (len - t) / 8);
  } else if (sc.k === 'fight') {
    const a = Math.min(clamp((t - 8) / 10, 0, 1), clamp((len - t - 5) / 9, 0, 1));
    if (a > 0) {
      c.globalAlpha = a;
      const y = H - 39 + (1 - a) * 6;
      fitFont(c, sc.cap, 'italic 900', 40, W - 160);
      outlined(sc.cap, W / 2, y, '#f6ecd0');
      c.globalAlpha = 1;
    }
    cover('#0c0806', Math.max(1 - t / 6, 1 - (len - t) / 5));
  } else if (sc.k === 'cover') {
    /* the arena behind them is dimmed a little so the fighters and the logo stand out */
    cover('#0c0806', 0.22);
    const top = c.createLinearGradient(0, 0, 0, 300);
    top.addColorStop(0, 'rgba(12,8,6,0.72)'); top.addColorStop(1, 'rgba(12,8,6,0)');
    c.fillStyle = top; c.fillRect(-3000, -3000, W + 6000, 3300);
    const sx = (Math.random() - 0.5) * fx.shake, sy = (Math.random() - 0.5) * fx.shake;
    for (const sl of T.slots) {
      const p = T.cast[sl.i], ch = CHAR[p.c], lt = t - sl.t0;
      if (lt < 0) continue;
      /* runs in from that side of the screen, stops, then readies the weapon as the logo lands */
      const e = 1 - (1 - clamp(lt / 14, 0, 1)) ** 3, from = sl.left ? -150 : W + 150;
      const x = from + (sl.x - from) * e;
      p.f = sl.left ? 1 : -1; p.g = true; p.vy = 0; p.vx = 0; p.cr = 0;
      if (lt < 14) { p.st = ST.DASH; p.af = -1; p.mv = 'n'; }
      else if (t < COVER_HIT - 12) { p.st = ST.IDLE; p.af = -1; p.mv = 'n'; }
      else if (sl.front) {
        const mv = ch.attack3;
        p.st = ST.ATK; p.mv = 'n3'; p.af = clamp((t - (COVER_HIT - 12)) * 1.3, 0, Math.max(1, Math.min(firstActive(mv) - 5, mv.hop ? mv.hop[0] - 1 : 999)));
      } else { p.st = ST.GUARD; p.af = -1; p.mv = 'n'; }
      c.save();
      c.translate(x + sx, sl.y + sy);
      c.fillStyle = 'rgba(20,16,14,0.26)';
      c.beginPath(); c.ellipse(0, 3, 30 * sl.sc, 7 * sl.sc, 0, 0, TAU); c.fill();
      c.scale(sl.sc, sl.sc);
      drawFighter(c, p, now, 0, 0, 1);
      c.restore();
    }
    /* the logo slams down between the two groups */
    const k = clamp((t - (COVER_HIT - 9)) / 9, 0, 1);
    if (k > 0) {
      const size = fitFont(c, 'BRAWLZ', 'italic 900', 164, 500), z = 1 + (1 - k) * (1 - k) * 2.4;
      c.save();
      c.translate(W / 2 + sx, 132 + sy); c.scale(z, z); c.globalAlpha = k;
      drawLogo(c, 0, 0, size);
      c.restore();
      c.globalAlpha = clamp((t - COVER_HIT - 8) / 14, 0, 1);
      c.font = `italic 700 28px ${HEAD}`; c.fillStyle = '#e9c04c';
      spacedText(c, 'ARENA OF NATIONS', W / 2, 132 + size * 0.57, 5);
      c.globalAlpha = 1;
    }
    cover('#0c0806', Math.max(1 - t / 8, 1 - (len - t) / 14));
  }
  c.restore();
}

/* ----------------------------- app icon (drawn in code) ----------------------------- */
function makeAppleIcon() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 180;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 180);
  g.addColorStop(0, '#9a1f1c'); g.addColorStop(1, '#5e1010');
  c.fillStyle = g; c.fillRect(0, 0, 180, 180);
  c.strokeStyle = '#d9ae3c'; c.lineWidth = 6; c.beginPath(); c.arc(90, 90, 76, 0, TAU); c.stroke();
  c.fillStyle = 'rgba(243,234,210,0.92)'; c.beginPath(); c.arc(90, 90, 70, 0, TAU); c.fill();
  const p = makePlayer(0, 'caocao');
  p.mv = 'n3'; p.af = 22; p.st = ST.ATK;
  c.setTransform(1.02, 0, 0, 1.02, 70, 158);
  drawFighter(c, p, 0, 0, 0, 1);
  $('appleIcon').href = cv.toDataURL('image/png');
}

/* ----------------------------- start ----------------------------- */
function boot() {
  setupPad();
  setupNav();
  buildMenu();
  bgThemeId = MENU_ARENA;
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
  showScreen('loading');
  requestAnimationFrame(frame);
  runLoading();
}

boot();
