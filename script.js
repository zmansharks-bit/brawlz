'use strict';

/* =========================================================================
 * Stick Brawl (스틱 브롤) — 삼국지 실시간 P2P 스틱맨 격투
 * Modified fork of github.com/meetrick/stick_brawl (Apache-2.0): user-facing text translated
 * to English, separate room prefix, global ranking upload disabled.
 * 모든 그래픽은 Canvas API로, 모든 효과음은 Web Audio로 코드에서 생성한다.
 * ========================================================================= */

/* ----------------------------- 상수 ----------------------------- */
const W = 960, H = 540, GROUND = 462;
const TICK_MS = 1000 / 60;
/* the fight runs a little slower than the screen refresh so moves are easier to read and react to */
const GAME_SPEED = 0.8, SIM_MS = TICK_MS / GAME_SPEED;
const PEER_PREFIX = 'sb-duel-k7q2-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BASE_HP = 110;
const GRAVITY = 0.8, MOVE_SPEED = 4.6, JUMP_V = 15.5;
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
const PHASE = { INTRO: 0, FIGHT: 1, KO: 2 };
const ST = { IDLE: 0, WALK: 1, AIR: 2, ATK: 3, HIT: 4, DASH: 5, KO: 6, GUARD: 7, BLOCK: 8, GRAB: 9, HELD: 10, DOWN: 11 };
/* Duel moves: grab phases. REACH = trying to grab, HOLD = got them (can be broken), FWD/BACK = throws,
 * PUNISH = lift-and-slam on a dazed opponent, EXEC/EXEC2 = executions on a beaten opponent. */
const GP = { REACH: 1, HOLD: 2, FWD: 3, BACK: 4, PUNISH: 5, EXEC: 6, EXEC2: 7 };
const GRAB_FROM = 16, GRAB_TO = 21, GRAB_TOTAL = 46, GRAB_RANGE = 62, HOLD_FRAMES = 40, TECH_WINDOW = 30;
const FWD_REL = 15, FWD_TOTAL = 42, BACK_REL = 30, BACK_TOTAL = 54, LIFT_TOTAL = 62, EXEC_TOTAL = 84, DOWN_FRAMES = 36, FINISH_FRAMES = 200;
const METER_MAX = 100, GUARD_MAX = 100, PARRY_WINDOW = 10, GUARD_RANGE = 280;
const SK = { hip: 52, torso: 40, neck: 5, headR: 11, upper: 22, fore: 22, thigh: 28, shin: 27 };
const INK = '#1f1a17', PAPER = '#e6ddc5', PAPER_LIGHT = '#f3ead2', RED = '#a8322a';
const SERIF = '"Luminari","Palatino Linotype","Palatino","Book Antiqua",Georgia,serif';
const TAU = Math.PI * 2;
const HAN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

/* ----------------------------- 무기 / 캐릭터 정의 -----------------------------
 * 무기 판정은 손 위치에서 무기 각도 방향으로 [from, to] 구간의 캡슐(반지름 r)로 계산.
 * off는 날 중심선이 자루에서 수직으로 벗어난 정도(언월도처럼 한쪽으로 넓은 날).
 * grip2가 있으면 양손 무기: 뒷손은 자루 위 grip2 지점을 잡는다(IK).
 * tip보다 손에 가까운 자루 부분에 맞으면 약한 타격(데미지·넉백 절반)이 된다. 긴 무기는 품 안으로 파고들면 약하다.
 */
const WEAPONS = {
  twin:      { from: 4,  to: 36,  r: 7,  off: 0, grip2: null, tip: 0 },
  /* 장무기는 가운데를 쥐어 from이 음수: 품 안(자루)과 끝(날)을 모두 때릴 수 있다. tip 미만은 약한 자루 타격. */
  /* 관우: 중간 그립 · 사거리↓ 기동↑. tip 미만은 자루 약타. */
  glaive:    { from: -30, to: 68,  r: 14, off: 4, grip2: -16, tip: 28, back: -38 },
  serpent:   { from: -22, to: 86,  r: 8,  off: 0, grip2: -24, tip: 46, back: -42 },
  sevenstar: { from: 4,  to: 56,  r: 10, off: 1, grip2: null, tip: 0 },
  spear:     { from: -18, to: 80,  r: 9,  off: 0, grip2: -20, tip: 40, back: -36 },
  pike:      { from: -16, to: 74,  r: 7,  off: 0, grip2: -20, tip: 38, back: -34 },
  halberd:   { from: -20, to: 84, r: 11, off: 0, grip2: -20, tip: 42, back: -40 },
  saber:     { from: 4,  to: 48,  r: 9,  off: 1, grip2: null, tip: 0 },
  bow:       { from: 0,  to: 0,   r: 0,  off: 0, grip2: null, tip: 0 },
  /* 황충 장궁: 시위 사격 + 활대로 내려치는 근접 판정 */
  longbow:   { from: -10, to: 42, r: 11, off: 0, grip2: null, tip: 0 },
};

/* 키프레임: [frame, handX, handY, weaponAngle] (어깨 기준, 오른쪽을 바라볼 때 좌표) */
const CHARACTERS = [
  {
    id: 'liubei', name: 'Twinblade', hanja: '劉備', weapon: 'twin', weaponName: 'Twin Shortswords',
    desc: 'Fast four-hit chain that ends in a lunge · attacks cost less stamina · short reach',
    hp: 1.12, speed: 1.18, jump: 1.06, body: '#e0b422', accent: '#2e8b3d', fx: '#3aa655',
    stats: { HP: 3, Speed: 4, Power: 2, 'Atk Spd': 5, Reach: 2 },
    idle: { main: [18, 14, -0.9], off: [10, 18, -0.4], lean: 0 },
    guard: { main: [16, -4, -1.2], off: [12, 2, -1.9], lean: -0.12 },
    attack: {
      total: 20, lunge: [4, 5],
      main: [[2, -6, -30, -2.4], [5, 34, 16, 0.9], [9, 28, 20, 1.1]],
      off: [[4, 10, 18, -0.4], [6, -10, -26, -2.3], [10, 36, 6, 0.5], [13, 30, 12, 0.7]],
      lean: [[5, 0.25], [10, 0.3], [13, 0.2]],
      hits: [
        { from: 3, to: 6, arm: 'main', dmg: 8, kb: 4, up: 2 },
        { from: 7, to: 10, arm: 'off', dmg: 9, kb: 6.5, up: 3 },
      ],
    },
    special: {
      name: 'Blade Flurry', hanja: '雙龍亂舞', desc: 'Drives forward and slashes five times with both swords',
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
    id: 'guanyu', name: 'Reaver', hanja: '關羽', weapon: 'glaive', weaponName: 'War Glaive',
    desc: 'Slow, heavy swings that can\'t be stopped once they start · big damage',
    hp: 1.12, speed: 1.02, jump: 1.0, body: '#1f5e33', accent: '#2f8a4d', fx: '#1f9e7a',
    stats: { HP: 4, Speed: 3, Power: 5, 'Atk Spd': 3, Reach: 3 },
    idle: { main: [14, 8, -1.15], off: [0, 0, 0], lean: 0 },
    guard: { main: [12, -6, -1.4], lean: -0.12 },
    attack: {
      total: 34, lunge: [12, 4.5], armor: [8, 18],
      main: [[8, -12, -26, -2.5], [12, 8, -32, -1.4], [16, 32, -2, 0.1], [20, 30, 10, 0.85], [26, 28, 10, 0.85]],
      lean: [[8, -0.18], [16, 0.22], [20, 0.28], [26, 0.25]],
      hits: [{ from: 11, to: 19, arm: 'main', dmg: 16, kb: 10, up: 5 }],
    },
    special: {
      name: 'Reaping Circle', hanja: '靑龍昇天', desc: 'Swings the blade in a full circle to cut front and back, then chops down (can\'t be staggered)',
      total: 48, lunge: [[14, 4], [32, 5.5]], armor: [4, 40],
      main: [[8, -12, -26, -2.5], [14, 32, -2, 0.1], [18, 26, 16, 1.1], [22, -4, 22, 2.3], [26, -28, 0, 3.14], [30, -12, -28, 4.0], [34, 12, -32, 4.7], [38, 30, 10, 7.0], [44, 30, 10, 7.0]],
      lean: [[8, -0.18], [14, 0.2], [22, 0], [30, -0.12], [38, 0.28], [44, 0.28]],
      hits: [
        { from: 12, to: 26, arm: 'main', dmg: 12, kb: 2.5, up: 8 },
        { from: 30, to: 40, arm: 'main', dmg: 16, kb: 12, up: 6 },
      ],
    },
  },
  {
    id: 'zhangfei', name: 'Howler', hanja: '張飛', weapon: 'serpent', weaponName: 'Serpent Pike',
    desc: 'Longest reach · pokes from far away · weak once you get inside the pike',
    hp: 0.92, speed: 1.12, jump: 1.05, body: '#151515', accent: '#c0392b', fx: '#d0392b',
    stats: { HP: 2, Speed: 4, Power: 4, 'Atk Spd': 3, Reach: 5 },
    idle: { main: [14, 8, -0.25], off: [0, 0, 0], lean: 0 },
    guard: { main: [14, -6, -1.45], lean: -0.12 },
    attack: {
      total: 32, lunge: [10, 6],
      main: [[8, -12, 6, -0.08], [12, 40, 10, 0.05], [18, 38, 10, 0.05]],
      lean: [[8, -0.15], [12, 0.35], [18, 0.32]],
      hits: [{ from: 10, to: 15, arm: 'main', dmg: 14, kb: 9, up: 4 }],
    },
    special: {
      name: 'War Cry', hanja: '長坂橋', desc: 'An earth-shaking roar that stuns nearby enemies (unblockable)',
      total: 46, armor: [4, 14], roar: { f: 14, range: 240, stun: 58, dmg: 4 },
      main: [[8, -4, -20, -1.9], [14, 20, -24, -1.2], [30, 20, -24, -1.2]],
      lean: [[8, -0.25], [14, 0.15], [30, 0.15]],
      hits: [],
    },
  },
  {
    id: 'drunkfei', name: 'Drunkard', hanja: '醉張飛', weapon: 'serpent', weaponName: 'Serpent Pike · Drunk',
    desc: 'Hits harder with every hit taken · chain ends in a trip · lobs a jar from far away',
    drunk: true, storyOf: 'zhangfei',
    hp: 1.06, speed: 0.86, jump: 0.92, body: '#151515', accent: '#c0392b', fx: '#e07028',
    stats: { HP: 4, Speed: 2, Power: 5, 'Atk Spd': 2, Reach: 4 },
    idle: { main: [16, 10, -0.55], off: [0, 0, 0], lean: 0.06 },
    guard: { main: [12, -2, -1.2], lean: -0.08 },
    attack: {
      total: 40, lunge: [12, 4],
      main: [[10, -10, -22, -1.9], [16, 26, 6, 0.35], [22, 36, 16, 1.05], [30, 32, 12, 0.85]],
      lean: [[10, -0.22], [16, 0.22], [22, 0.38], [30, 0.28]],
      hits: [{ from: 14, to: 26, arm: 'main', dmg: 12, kb: 12, up: 5 }],
    },
    special: {
      name: 'Drunken Rampage', hanja: '醉中狂舞', desc: 'Unleashes his drunkenness to sweep all around, then stuns nearby enemies with a roar',
      total: 58, armor: [4, 44], noWeak: true, drive: [8, 38, 3.4],
      roar: { f: 44, range: 220, stun: 40, dmg: 4 },
      main: [
        [6, 18, 0, -1.57, 28], [12, 22, 4, 1.57, 28], [18, 22, 4, 4.71, 28],
        [24, 22, 4, 7.85, 28], [30, 22, 4, 11.0, 28], [36, 34, 10, 14.2, 0], [44, 20, -20, -1.1],
      ],
      lean: [[6, 0.1], [24, 0.2], [36, 0.4], [44, 0.15]],
      hits: [
        { from: 8, to: 12, arm: 'main', dmg: 5, kb: 4, up: 2 },
        { from: 12, to: 16, arm: 'butt', dmg: 5, kb: 4, up: 2 },
        { from: 18, to: 22, arm: 'main', dmg: 5, kb: 4, up: 2 },
        { from: 24, to: 30, arm: 'butt', dmg: 6, kb: 6, up: 3 },
        { from: 34, to: 42, arm: 'main', dmg: 12, kb: 13, up: 6 },
      ],
    },
  },
  {
    id: 'caocao', name: 'Tactician', hanja: '曹操', weapon: 'sevenstar', weaponName: 'Arming Sword',
    desc: 'Tricky chain that ends low · throws a sword wave · special counters an attack',
    hp: 1.0, speed: 1.06, jump: 1.0, body: '#6a2c8f', accent: '#b22222', fx: '#8a44c8',
    stats: { HP: 3, Speed: 3, Power: 3, 'Atk Spd': 4, Reach: 4 },
    idle: { main: [18, 12, -1.0], off: [-10, 26, 0], lean: 0 },
    guard: { main: [14, -4, -1.35], off: [-6, 10, 0], lean: -0.12 },
    attack: {
      total: 20, lunge: [6, 3],
      main: [[4, -8, -30, -2.6], [8, 36, -4, -0.2], [11, 30, 20, 1.2]],
      lean: [[4, -0.1], [8, 0.2], [11, 0.25]],
      hits: [{ from: 5, to: 11, arm: 'main', dmg: 10, kb: 5.5, up: 3 }],
    },
    special: {
      name: 'Riposte', hanja: '奸雄反擊', desc: 'Counter stance. If attacked during it, deflects the blow and strikes back hard',
      total: 40, counter: [3, 30], counterHit: { dmg: 22, kb: 12, up: 6 },
      main: [[4, 4, 2, -0.2], [30, 4, 2, -0.2]],
      lean: [[4, -0.15], [30, -0.15]],
      hits: [],
    },
  },
  {
    id: 'zhaoyun', name: 'Windlancer', hanja: '趙子龍', weapon: 'spear', weaponName: 'Lance',
    desc: 'Fastest on foot · dashes cost no stamina · quick thrusts, low health',
    hp: 0.9, speed: 1.28, jump: 1.2, body: '#f7f5ef', accent: '#2f6fd6', fx: '#3d7fe0',
    stats: { HP: 1, Speed: 5, Power: 2, 'Atk Spd': 5, Reach: 4 },
    idle: { main: [14, 6, -0.2], off: [0, 0, 0], lean: 0 },
    guard: { main: [14, -6, -1.45], lean: -0.12 },
    attack: {
      total: 14, lunge: [4, 2.5], alt: 9,
      main: [[3, 2, 8, -0.08], [6, 38, 6, 0.02], [9, 36, 6, 0.02]],
      lean: [[3, -0.05], [6, 0.3], [9, 0.3]],
      hits: [{ from: 4, to: 8, arm: 'main', dmg: 8, kb: 4, up: 2 }],
    },
    special: {
      name: 'Lance Rush', hanja: '七進七出', desc: 'Dashes forward while invincible and pierces three times in a row',
      total: 34, drive: [3, 20, 7.5], inv: 12,
      main: [[3, 2, 8, -0.08], [6, 40, -2, -0.05], [9, 4, 8, -0.05], [12, 40, 8, 0.05], [15, 4, 6, 0], [19, 42, 2, 0], [26, 40, 4, 0]],
      lean: [[3, 0.1], [6, 0.35], [12, 0.35], [19, 0.4], [26, 0.3]],
      hits: [
        { from: 4, to: 7, arm: 'main', dmg: 7, kb: 2, up: 1 },
        { from: 10, to: 13, arm: 'main', dmg: 7, kb: 2, up: 1 },
        { from: 16, to: 20, arm: 'main', dmg: 10, kb: 10, up: 6 },
      ],
    },
  },
  {
    id: 'lubu', name: 'Juggernaut', hanja: '呂布', weapon: 'halberd', weaponName: 'Halberd',
    desc: 'Blocking these hits drains stamina fast · chain ends in a guard-crushing kick',
    hp: 1.02, speed: 1.08, jump: 1.04, body: '#8b1a1a', accent: '#c9a227', fx: '#d4892a',
    stats: { HP: 4, Speed: 3, Power: 4, 'Atk Spd': 3, Reach: 4 },
    idle: { main: [16, 8, -0.7], off: [0, 0, 0], lean: 0 },
    guard: { main: [14, -6, -1.45], lean: -0.12 },
    attack: {
      total: 28, lunge: [9, 5.5],
      main: [[6, -10, -4, -0.45], [10, 38, 2, 0.05], [14, 34, 12, 0.55], [20, 32, 12, 0.55]],
      lean: [[6, -0.15], [10, 0.35], [14, 0.28]],
      hits: [{ from: 9, to: 15, arm: 'main', dmg: 11, kb: 8, up: 3 }],
    },
    special: {
      name: 'Whirlwind Charge', hanja: '天下無雙', desc: 'Charges while spinning the halberd nonstop, sweeping enemies front and back (can\'t be staggered)',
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
    id: 'huangzhong', name: 'Deadeye', hanja: '黃忠', weapon: 'longbow', weaponName: 'Longbow',
    desc: 'Shoots arrows from range (duck or block them) · kicks you away up close',
    hp: 0.95, speed: 0.98, jump: 0.94, body: '#5a4630', accent: '#c9a227', fx: '#d4a017',
    stats: { HP: 3, Speed: 3, Power: 4, 'Atk Spd': 3, Reach: 5 },
    idle: { main: [22, 4, -0.2], off: [8, 14, 0], lean: 0 },
    guard: { main: [16, -4, -0.55], off: [6, 8, 0], lean: -0.1 },
    attack: {
      total: 24, lunge: [6, 3.5],
      main: [[4, 18, -8, -0.4], [8, 36, 4, 0.35], [12, 34, 14, 0.9], [18, 28, 10, 0.55]],
      lean: [[4, -0.1], [8, 0.28], [12, 0.32], [18, 0.2]],
      hits: [{ from: 7, to: 14, arm: 'main', dmg: 11, kb: 4.5, up: 3 }],
    },
    special: {
      name: 'Triple Shot', hanja: '百發百中', desc: 'Fires three arrows in a row that pierce enemies ahead',
      total: 52, armor: [4, 40],
      fire: [14, 26, 38], arrow: { dmg: 8, speed: 13, life: 170, vy: -0.2 },
      main: [[6, 36, -8, 0], [14, 36, -8, 0], [18, 34, -4, 0], [26, 36, -8, 0], [30, 34, -4, 0], [38, 36, -8, 0], [44, 32, -2, 0]],
      off: [[6, 32, -6, 0], [12, 2, -10, 0], [14, 2, -10, 0], [18, 28, -4, 0], [24, 2, -10, 0], [26, 2, -10, 0], [30, 28, -4, 0], [36, 2, -10, 0], [38, 2, -10, 0], [44, 22, -2, 0]],
      lean: [[6, -0.08], [14, -0.12], [26, -0.12], [38, -0.12], [44, -0.05]],
      hits: [],
    },
  },
];

/* 스토리 모드 병졸. 메뉴에는 나오지 않고 CHAR에만 등록된다. 공격 직전 예고 동작(긴 선딜)이 있어 피하기 쉽다. */
const SABER_IDLE = { main: [18, 12, -1.0], off: [-10, 26, 0], lean: 0 };
const SABER_GUARD = { main: [14, -4, -1.35], off: [-6, 10, 0], lean: -0.12 };
const SOLDIERS = [
  {
    id: 'sword', name: 'Swordsman', hanja: '刀兵', weapon: 'saber', hp: 0.28, speed: 0.78, jump: 0.8, chain: 99,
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
    id: 'pike', name: 'Pikeman', hanja: '槍兵', weapon: 'pike', hp: 0.32, speed: 0.72, jump: 0.8, chain: 99,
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
    id: 'archer', name: 'Archer', hanja: '弓兵', weapon: 'bow', hp: 0.2, speed: 0.8, jump: 0.8, chain: 99,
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
    id: 'elite', name: 'Enemy Captain', hanja: '敵將', weapon: 'saber', hp: 1.0, speed: 0.95, jump: 0.95, chain: 2,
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
for (const s of SOLDIERS) s.special = { ...s.attack, name: s.name, hanja: s.hanja, desc: '' };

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
      name: 'Twin Sword Spin Slash', total: 28, lunge: [[4, 3], [12, 3]],
      main: [[3, -30, -7, -2.8], [7, -1, -28, -1.6], [11, 31, -2, -0.2], [15, 12, 34, 1.2], [19, -27, 21, 2.6]],
      off: [[3, 30, 15, 0.34], [7, 1, 36, 1.54], [11, -31, 10, 2.94], [15, -12, -26, 4.34], [19, 27, -12, 5.74]],
      lean: [[3, -0.1], [11, 0.15], [19, 0.05]],
      hits: [
        { from: 5, to: 12, arm: 'main', dmg: 5, kb: 2.5, up: 2 },
        { from: 9, to: 17, arm: 'off', dmg: 5, kb: 3, up: 2 },
        { from: 13, to: 20, arm: 'main', dmg: 5, kb: 6, up: 3 },
      ],
    },
    {
      name: 'Twin Fang Charge', total: 32, fin: true, lunge: [[10, 10]],
      main: [[6, -8, 12, 0.35], [11, 42, -6, -0.06], [17, 40, -6, -0.06]],
      off: [[6, -12, 16, 0.45], [11, 40, 4, 0.08], [17, 38, 4, 0.08]],
      lean: [[6, -0.2], [11, 0.45], [17, 0.4]],
      hits: [
        { from: 10, to: 15, arm: 'main', dmg: 9, kb: 9, up: 4 },
        { from: 10, to: 15, arm: 'off', dmg: 9, kb: 11, up: 6 },
      ],
    },
  ],
  guanyu: [
    {
      name: 'Army Sweeper', total: 30, armor: [6, 16], lunge: [[10, 4.5]],
      main: [[6, -22, 2, 3.0], [10, 4, 28, 1.55], [14, 34, 8, 0.2], [20, 24, 0, -0.55], [24, 22, 2, -0.65]],
      lean: [[6, -0.18], [14, 0.24], [20, 0.12]],
      hits: [{ from: 9, to: 16, arm: 'main', dmg: 13, kb: 9, up: 4 }],
    },
    {
      name: 'Leaping Cleave', total: 42, fin: true, hop: [6, 9, 4], armor: [4, 24],
      main: [[6, -6, -28, -2.0], [12, -14, -24, -2.8], [16, 8, -32, -1.4], [20, 32, -2, 0.15], [24, 30, 10, 0.9], [34, 30, 10, 0.9]],
      lean: [[6, -0.18], [12, -0.3], [18, 0.2], [24, 0.35], [34, 0.3]],
      hits: [{ from: 16, to: 26, arm: 'main', dmg: 15, kb: 11, up: 6 }],
    },
  ],
  zhangfei: [
    {
      name: 'Spear Spin', total: 34, noWeak: true, lunge: [[6, 3]],
      main: [[4, 18, 0, -1.57, 30], [9, 20, 2, 1.57, 30], [14, 20, 2, 4.71, 30], [19, 20, 2, 7.85, 30], [24, 18, 0, 11.0, 30]],
      lean: [[4, 0], [14, 0.1], [24, 0]],
      hits: [
        { from: 6, to: 10, arm: 'main', dmg: 3, kb: 3, up: 1 },
        { from: 9, to: 13, arm: 'butt', dmg: 3, kb: 3, up: 1 },
        { from: 13, to: 17, arm: 'main', dmg: 3, kb: 3, up: 1 },
        { from: 17, to: 22, arm: 'butt', dmg: 4, kb: 8, up: 4 },
      ],
    },
    {
      name: 'Tiger Leaping Thrust', total: 42, fin: true, hop: [5, 8, 8],
      main: [[5, -10, 4, -0.3], [11, 40, 14, 0.45], [24, 40, 14, 0.45]],
      lean: [[5, -0.2], [11, 0.35], [24, 0.3]],
      hits: [{ from: 10, to: 24, arm: 'main', dmg: 14, kb: 11, up: 6 }],
    },
  ],
  drunkfei: [
    {
      name: 'Drunken Sweep', total: 36, noWeak: true, lunge: [[8, 3]],
      main: [[5, -8, -24, -2.1], [12, 30, 4, 0.2], [18, 34, 18, 1.15], [26, 28, 10, 0.7]],
      lean: [[5, -0.2], [12, 0.25], [18, 0.4], [26, 0.25]],
      hits: [
        { from: 8, to: 14, arm: 'main', dmg: 6, kb: 7, up: 3 },
        { from: 14, to: 22, arm: 'main', dmg: 7, kb: 8, up: 4 },
      ],
    },
    {
      name: 'Wine Jar Smash', total: 46, fin: true, hop: [6, 7, 5], armor: [6, 28],
      main: [[6, -12, -18, -2.0], [14, -18, -10, -2.6], [20, 10, -28, -1.2], [26, 40, 8, 0.5], [34, 36, 12, 0.8]],
      lean: [[6, -0.2], [14, -0.35], [26, 0.4], [34, 0.3]],
      hits: [{ from: 18, to: 32, arm: 'main', dmg: 16, kb: 14, up: 8 }],
    },
  ],
  caocao: [
    {
      name: 'Reverse Slash', total: 22, lunge: [[3, 3]],
      main: [[3, 22, 22, 1.5], [7, 34, -10, -0.9], [10, 24, -30, -1.6], [14, 22, -28, -1.5]],
      lean: [[3, 0.2], [7, 0], [10, -0.15]],
      hits: [{ from: 4, to: 10, arm: 'main', dmg: 9, kb: 4, up: 9 }],
    },
    {
      name: 'Great Slash', total: 32, fin: true, lunge: [[9, 5]],
      main: [[8, -10, -28, -2.7], [12, 38, -2, -0.1], [15, 30, 20, 1.2], [22, 28, 20, 1.2]],
      lean: [[8, -0.15], [12, 0.3], [15, 0.3]],
      hits: [{ from: 9, to: 15, arm: 'main', dmg: 15, kb: 9, up: 4 }],
    },
  ],
  zhaoyun: [
    {
      name: 'Spear Twirl', total: 28, noWeak: true, lunge: [[5, 4]],
      main: [[3, 18, 0, -1.57, 26], [7, 20, 2, 1.57, 26], [11, 20, 2, 4.71, 26], [15, 20, 2, 7.85, 26], [19, 18, 0, 10.2, 26]],
      lean: [[3, 0], [11, 0.1], [19, 0]],
      hits: [
        { from: 6, to: 9, arm: 'main', dmg: 3, kb: 3, up: 1 },
        { from: 8, to: 11, arm: 'butt', dmg: 3, kb: 3, up: 1 },
        { from: 11, to: 14, arm: 'main', dmg: 3, kb: 3, up: 1 },
        { from: 14, to: 18, arm: 'butt', dmg: 4, kb: 7, up: 3 },
      ],
    },
    {
      name: 'Rising Lance', total: 36, fin: true, hop: [5, 12, 3], rot: [[5, 0], [20, -TAU]],
      main: [[5, 20, 18, 1.2], [10, 38, -6, -0.4], [16, 30, -26, -1.3], [26, 30, -20, -1.0]],
      lean: [[5, 0.1], [10, 0.2]],
      hits: [{ from: 7, to: 16, arm: 'main', dmg: 8, kb: 3, up: 13 }],
    },
  ],
  lubu: [
    {
      name: 'Halberd Spin', total: 32, noWeak: true, lunge: [[6, 3]],
      main: [[4, 18, 0, -1.57, 30], [9, 20, 2, 1.57, 30], [14, 20, 2, 4.71, 30], [19, 18, 0, 7.6, 30]],
      lean: [[4, 0], [14, 0.1], [19, 0.05]],
      hits: [
        { from: 6, to: 10, arm: 'main', dmg: 4, kb: 3, up: 1 },
        { from: 10, to: 14, arm: 'butt', dmg: 4, kb: 3, up: 1 },
        { from: 14, to: 19, arm: 'main', dmg: 6, kb: 8, up: 3 },
      ],
    },
    {
      name: 'Skybreaker', total: 48, fin: true, hop: [7, 9, 6], armor: [6, 26],
      main: [[7, -8, -28, -2.2], [14, -14, -26, -2.9], [19, 12, -32, -1.4], [24, 36, 0, 0.3], [28, 32, 14, 1.0], [38, 32, 14, 1.0]],
      lean: [[7, -0.15], [14, -0.3], [22, 0.2], [28, 0.4], [38, 0.35]],
      hits: [{ from: 19, to: 30, arm: 'main', dmg: 16, kb: 12, up: 7 }],
    },
  ],
  huangzhong: [
    {
      name: 'Drawn Bow', total: 34, fire: 22, arrow: { dmg: 9, speed: 11.5, life: 155, vy: -0.35 },
      main: [[4, 34, -8, 0], [22, 34, -8, 0], [26, 32, -4, 0]],
      off: [[4, 30, -6, 0], [18, 2, -10, 0], [22, 2, -10, 0], [26, 22, -4, 0]],
      lean: [[4, -0.08], [22, -0.12], [26, -0.04]],
      hits: [],
    },
    {
      name: 'Heavy Bow Smash', total: 40, fin: true, hop: [5, 8, 5], armor: [6, 24],
      main: [[5, 8, -22, -1.8], [12, -6, -18, -2.4], [18, 28, 8, 0.5], [24, 38, 16, 1.0], [32, 34, 12, 0.7]],
      lean: [[5, -0.2], [12, -0.28], [18, 0.3], [24, 0.38], [32, 0.25]],
      hits: [{ from: 16, to: 28, arm: 'main', dmg: 16, kb: 11, up: 6 }],
    },
  ],
};

const CHAR = {};
const MOVE_PROP = { n: 'attack', n2: 'attack2', n3: 'attack3', s: 'special', k: 'kick', j: 'airKick', p: 'punch', lp: 'lowPoke', sw: 'sweep', bh: 'backHeavy' };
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
    : mv.roar ? mv.roar.f : mv.counter ? mv.counter[1] : mv.wave ? mv.wave.f : mv.toss ? mv.toss.f : 0;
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
const COMBO_WINDOW = 18;

/* first frame on which a move can hurt (first hit, arrow, wave, roar, counter stance or thrown jar) */
const firstActive = mv => Math.min(999, ...mv.hits.map(h => h.from), ...fireFrames(mv),
  mv.wave ? mv.wave.f : 999, mv.roar ? mv.roar.f : 999, mv.counter ? mv.counter[0] : 999, mv.toss ? mv.toss.f : 999);

/* Slow, readable wind-ups. `pre` extra frames go in before the swing: the fighter reaches the cocked pose early,
 * holds it, then swings at the old speed. `post` adds recovery at the end. Every frame number in the move shifts with it. */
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
  for (const k of ['main', 'off', 'legs', 'lean', 'rot']) if (mv[k] && mv[k].length) mv[k] = keys(mv[k]);
  for (const h of mv.hits) { h.from += pre; h.to += pre; }
  if (mv.lunge) mv.lunge = (Array.isArray(mv.lunge[0]) ? mv.lunge : [mv.lunge]).map(([f, v]) => [ev(f), v]);
  if (mv.hop) mv.hop[0] = ev(mv.hop[0]);
  if (mv.dive) mv.dive[0] = ev(mv.dive[0]);
  if (mv.wave) mv.wave.f += pre;
  if (mv.toss) mv.toss.f += pre;
  if (mv.roar) mv.roar.f += pre;
  if (mv.fire != null) {
    const sh = f => (typeof f === 'object' ? { ...f, f: f.f + pre } : f + pre);
    mv.fire = Array.isArray(mv.fire) ? mv.fire.map(sh) : sh(mv.fire);
  }
  if (mv.counter) mv.counter = [ev(mv.counter[0]), mv.counter[1] + pre];
  if (mv.drive) mv.drive = [ev(mv.drive[0]), mv.drive[1] + pre, mv.drive[2]];
  if (mv.inv) mv.inv += pre;
  mv.total += pre + post;
  /* armour only covers the swing itself, not the whole wind-up */
  if (mv.armor) mv.armor = [Math.max(ev(mv.armor[0]), firstActive(mv) - 10), mv.armor[1] + pre];
  return mv;
}

/* Duel kits. Every fighter has their own light chain (the same key pressed again and again walks through `chain`),
 * their own heavy (n3), and a trait; some also have a back+heavy projectile.
 * t = the frame each move's first hit comes out (the wind-up before it is what the opponent reacts to).
 * lv = hit heights that differ from the defaults (h high, m mid, l low, o overhead). */
const KITS = {
  liubei:     { style: 'Rushdown', chain: ['n', 'n2', 'lp', 'n3'], t: { n: 15, n2: 15, n3: 28, lp: 15 }, lv: { n3: 'm' }, sta: 0.75 },
  guanyu:     { style: 'Bruiser', chain: ['n', 'n2', 'n3'], t: { n: 21, n2: 20, n3: 34 }, lv: {} },
  zhangfei:   { style: 'Long-range poker', chain: ['n', 'lp', 'n2'], t: { n: 19, n2: 18, n3: 30 }, lv: { n: 'm', n3: 'm' } },
  drunkfei:   { style: 'Wildcard', chain: ['n', 'n2', 'sw'], t: { n: 22, n2: 20, n3: 34 }, lv: { n: 'm' } },
  caocao:     { style: 'Trickster', chain: ['n', 'n2', 'lp'], t: { n: 16, n2: 16, n3: 28 }, lv: {} },
  zhaoyun:    { style: 'Hit and run', chain: ['n', 'n', 'n2'], t: { n: 14, n2: 15, n3: 26 }, lv: { n: 'm', n3: 'm' }, freeDash: true },
  lubu:       { style: 'Guard breaker', chain: ['n', 'n2', 'k'], t: { n: 18, n2: 17, n3: 32 }, lv: {}, crush: 1.3 },
  huangzhong: { style: 'Zoner', chain: ['n', 'k'], t: { n: 17, n2: 30, n3: 30 }, lv: {} },
};
/* back + heavy: a projectile with a long wind-up and a long recovery (the thrower is open if it misses or is jumped) */
const BACK_HEAVY = {
  caocao: {
    name: 'Sword Wave', t: 28, post: 14, total: 32, wave: { f: 12, speed: 8.5, dmg: 10, life: 64 },
    main: [[8, -10, -28, -2.7], [12, 38, -2, -0.1], [15, 30, 20, 1.2], [22, 28, 20, 1.2]],
    lean: [[8, -0.15], [12, 0.3], [15, 0.3]],
    hits: [],
  },
  huangzhong: {
    name: 'Aimed Shot', t: 30, post: 18, total: 34, fire: 22, arrow: { dmg: 10, speed: 12, life: 150, vy: -0.3 },
    main: [[4, 34, -8, 0], [22, 34, -8, 0], [26, 32, -4, 0]],
    off: [[4, 30, -6, 0], [18, 2, -10, 0], [22, 2, -10, 0], [26, 22, -4, 0]],
    lean: [[4, -0.08], [22, -0.12], [26, -0.04]],
    hits: [],
  },
  drunkfei: {
    name: 'Jar Toss', t: 30, post: 16, total: 34, toss: { f: 15, vx: 8.5, vy: -6, dmg: 11 }, guardArms: true, offPunch: true,
    main: [], offBase: [6, 14, 0],
    off: [[8, -20, -8, 0], [15, 26, -30, 0], [20, 34, -6, 0]],
    lean: [[8, -0.3], [15, 0.2], [20, 0.3]],
    hits: [],
  },
};

for (const ch of [...CHARACTERS, ...SOLDIERS]) {
  const kit = KITS[ch.id];
  /* heroes get slow wind-ups (tm: first hit lands on frame `target`); soldiers keep their own timing */
  const tm = (mv, target, post) => (kit ? retime(mv, target - firstActive(mv), post) : mv);
  ch.attack = buildMoveKeys(ch, tm(ch.attack, kit && kit.t.n, 2));
  ch.special = buildMoveKeys(ch, kit ? retime(ch.special, 8, 0) : ch.special);
  if (COMBOS[ch.id]) {
    ch.attack2 = buildMoveKeys(ch, tm(COMBOS[ch.id][0], kit && kit.t.n2, 2));
    ch.attack3 = buildMoveKeys(ch, tm(COMBOS[ch.id][1], kit && kit.t.n3, 6));
    ch.combo = ['n', 'n2', 'n3'];
  } else {
    ch.combo = ch.elite ? ['n', 'n'] : ['n'];
  }
  ch.kick = buildMoveKeys(ch, tm({ ...KICK }, 17, 3));
  ch.airKick = buildMoveKeys(ch, { ...AIR_KICK, hits: AIR_KICK.hits.map(h => ({ ...h })) });
  ch.punch = buildMoveKeys(ch, JSON.parse(JSON.stringify(WEAPONS[ch.weapon].grip2 !== null ? { ...PUNCH, ...PUNCH_TWO_HANDED } : { ...PUNCH })));
  ch.lowPoke = buildMoveKeys(ch, tm({ ...LOW_POKE }, (kit && kit.t.lp) || 16, 2));
  ch.sweep = buildMoveKeys(ch, tm({ ...SWEEP }, 26, 6));
  if (kit) {
    ch.style = kit.style; ch.chainSeq = kit.chain; ch.sta = kit.sta || 1; ch.crush = kit.crush || 1; ch.freeDash = !!kit.freeDash;
    const bh = BACK_HEAVY[ch.id];
    if (bh) ch.backHeavy = buildMoveKeys(ch, retime(bh, bh.t - firstActive(bh), bh.post));
    /* a heavy can be feinted (cancelled with the grab key) until just before it swings or leaps */
    for (const mv of [ch.attack3, ch.backHeavy]) if (mv) mv.feintEnd = Math.min(firstActive(mv) - 4, mv.hop ? mv.hop[0] : 999);
    for (const [code, lv] of Object.entries(kit.lv)) for (const h of ch[MOVE_PROP[code]].hits) h.lv = lv;
  }
  /* hit height: h = high (ducked by crouching), m = mid, l = low (crouch-block only), o = overhead (stand-block only).
   * hv marks heavy hits: a heavy that takes the last health sets up an execution instead of a plain knockout. */
  const lvl = (mv, lv, hv) => { if (mv) for (const h of mv.hits) { if (!h.lv) h.lv = lv; if (hv) h.hv = true; } };
  lvl(ch.attack, 'h'); lvl(ch.attack2, 'm'); lvl(ch.attack3, 'o', true); lvl(ch.special, 'm', true);
  lvl(ch.kick, 'm'); lvl(ch.airKick, 'o'); lvl(ch.punch, 'h');
  if (!ch.guard.off) ch.guard.off = ch.idle.off;
  CHAR[ch.id] = ch;
}

const MOVES = MOVE_PROP;
const MOVE_CODES = ['n', 's', 'k', 'j', 'p', 'n2', 'n3', 'lp', 'sw', 'bh'];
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

const AI_RANGE = { liubei: 62, guanyu: 98, zhangfei: 140, drunkfei: 120, caocao: 86, zhaoyun: 118, lubu: 124, huangzhong: 300, sword: 72, pike: 112, archer: 400, elite: 88 };
const AI_SP_RANGE = { liubei: 75, guanyu: 115, zhangfei: 210, drunkfei: 260, caocao: 155, zhaoyun: 160, lubu: 135, huangzhong: 380, sword: 0, pike: 0, archer: 0, elite: 0 };
const DRUNK_MAX = 100;
const isFei = id => id === 'zhangfei' || id === 'drunkfei';
const drunkLevel = p => (CHAR[p.c] && CHAR[p.c].drunk ? clamp((p.drunk || 0) / DRUNK_MAX, 0, 1) : 0);
const storyIdOf = c => (CHAR[c] && CHAR[c].storyOf) || c;

/* ----------------------------- 유틸 ----------------------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const hanNum = n => (n <= 10 ? HAN_NUM[n] : String(n));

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

function computePose(p, now) {
  const ch = CHAR[p.c], wd = WEAPONS[weaponId(p)];
  const kit = lootKit(p);
  const style = kit || ch;
  const A = p.af >= 0 ? moveOf(p) : null;
  let m, o, lean;
  if (A && A.guardArms) {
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
    const ga = grabAnim(p, style);
    m = ga.m; o = ga.o; lean = ga.lean;
  } else {
    m = style.idle.main.slice(); o = style.idle.off.slice(); lean = style.idle.lean;
    const br = Math.sin(now * 0.004 + p.idx * 2);
    m[1] += br * 1.5; m[2] += br * 0.04; o[1] += br * 1.2;
    if (p.ex) { const pant = Math.sin(now * 0.012); lean += 0.24 + pant * 0.04; m[1] += 9 + pant * 2; o[1] += 9 + pant * 2; }
    if (inIntro1() && p.st === ST.IDLE) {
      /* intro salute: weapon raised high */
      const t = game.pt, s = clamp(Math.min((t - IN_B) / 12, (IN_VS + 8 - t) / 14), 0, 1), e = s * s * (3 - 2 * s);
      if (e > 0) {
        m[0] += (4 - m[0]) * e; m[1] += (-42 - m[1]) * e; m[2] += (nearAngle(-1.45, m[2]) - m[2]) * e;
        if (weaponId(p) === 'twin') { o[0] += (14 - o[0]) * e; o[1] += (-36 - o[1]) * e; o[2] += (nearAngle(-1.2, o[2]) - o[2]) * e; }
        lean -= 0.1 * e;
      }
    }
    if (ch.drunk) {
      const sway = Math.sin(now * 0.007 + p.idx) * (0.05 + drunkLevel(p) * 0.12);
      lean += sway;
      m[0] += Math.sin(now * 0.009 + p.idx) * (1.5 + drunkLevel(p) * 3);
    }
  }

  let bob = 0, crouch = 0;
  switch (p.st) {
    case ST.WALK: bob = -Math.abs(Math.sin(p.wp)) * 3; lean += 0.07 * Math.sign(p.vx * p.f); break;
    case ST.IDLE: bob = Math.sin(now * 0.004 + p.idx * 2) * 1.2; crouch = 2; break;
    case ST.HIT:
      if (p.dz > 0 && p.g) {
        /* dazed: swaying on the spot, arms hanging */
        const sw = Math.sin(now * 0.007 + p.idx * 3);
        lean = -0.12 + sw * 0.2; m = [8 + sw * 4, 30, 1.2]; o = [-8 + sw * 4, 30, 0.3]; crouch = 6 + Math.abs(sw) * 4;
      } else { lean -= 0.4; m = [6, 24, 0.6]; o = [-18, 10, 0.3]; }
      break;
    case ST.DASH: lean += 0.45; crouch = 8; break;
    case ST.KO: case ST.DOWN: lean -= 0.5; m = [10, 26, 0.9]; o = [-20, 6, 0.3]; break;
    case ST.HELD: {
      const hp = heldPath(game && game.players[1 - p.idx]);
      if (hp && hp.tag === 'kneel') { lean = 0.35 - hp.k * 0.25; crouch = 30 * hp.k; m = [6, 30, 1.3]; o = [-6, 30, 0.3]; }
      else { lean = hp && hp.tag === 'gut' ? 0.5 : -0.25; m = [10, 28, 1.1]; o = [-14, 22, 0.3]; }
      break;
    }
    case ST.AIR: lean += 0.05; break;
    case ST.GUARD: crouch = 5; if (Math.abs(p.vx) > 0.6) bob = -Math.abs(Math.sin(p.wp)) * 2; break;
    case ST.BLOCK: crouch = 7; break;
  }
  const low = (p.cr && p.st !== ST.HIT && p.st !== ST.KO) || (A && A.crouch);
  if (low) { crouch += 24; lean += 0.1; }

  const hip = { x: 0, y: -SK.hip + crouch + bob };
  const sh = { x: hip.x + Math.sin(lean) * SK.torso, y: hip.y - Math.cos(lean) * SK.torso };
  const hd = { x: sh.x + Math.sin(lean * 1.1) * (SK.neck + SK.headR), y: sh.y - Math.cos(lean * 1.1) * (SK.neck + SK.headR) };

  const mainArm = ik(sh.x, sh.y, sh.x + m[0], sh.y + m[1], SK.upper, SK.fore, 1);
  const w = m[2], grip = m[3] || 0;
  let offArm, ow;
  if (wd.grip2 !== null && p.st !== ST.HIT && p.st !== ST.KO && p.st !== ST.DOWN && p.st !== ST.HELD && !(A && A.offPunch) && !(p.st === ST.GRAB && !(p.gp === GP.EXEC && p.gt >= 16))) {
    ow = w;
    const g2 = grip > 0 ? -14 : wd.grip2;
    offArm = ik(sh.x, sh.y, mainArm.hx + Math.cos(w) * g2, mainArm.hy + Math.sin(w) * g2, SK.upper, SK.fore, 1);
  } else {
    ow = o[2];
    offArm = ik(sh.x, sh.y, sh.x + o[0], sh.y + o[1], SK.upper, SK.fore, 1);
  }

  let ff, fb;
  if (!p.g) {
    const tuck = clamp(-p.vy * 0.6, -6, 10);
    ff = [12, hip.y + 40 - tuck]; fb = [-10, hip.y + 48 - tuck * 0.5];
  } else if (p.st === ST.WALK || (p.st === ST.GUARD && Math.abs(p.vx) > 0.6)) {
    const s = Math.sin(p.wp), c = Math.cos(p.wp);
    ff = [3 + s * 15, -Math.max(0, c) * 9]; fb = [-3 - s * 15, -Math.max(0, -c) * 9];
  } else if (p.st === ST.GUARD || p.st === ST.BLOCK) {
    ff = [17, 0]; fb = [-17, 0];
  } else if (p.st === ST.DASH) {
    ff = [16, 0]; fb = [-28, -6];
  } else if (p.st === ST.ATK) {
    ff = [16 + lean * 30, 0]; fb = [-14 - lean * 12, 0];
  } else if (p.st === ST.HIT) {
    ff = [10, 0]; fb = [-18, 0];
  } else {
    ff = [14, 0]; fb = [-12, 0];
  }
  if (low && !(A && A.legK)) { ff = [20, 0]; fb = [-20, 0]; }
  if (A && A.legK) {
    ff = sampleKeys(A.legK, p.af);
    fb = A.tuck ? A.tuck.slice() : [-16, 0];
  }
  if (p.st === ST.GRAB) { const ga = grabAnim(p, style); if (ga.ff) { ff = ga.ff; fb = [-16, 0]; } }
  if (p.st === ST.HELD) { ff = [8, 0]; fb = [-10, 0]; const hp = heldPath(game && game.players[1 - p.idx]); if (hp && hp.tag === 'kneel') { ff = [22, 0]; fb = [-24, 0]; } }
  const legF = ik(hip.x, hip.y, ff[0], ff[1], SK.thigh, SK.shin, -1);
  const legB = ik(hip.x, hip.y, fb[0], fb[1], SK.thigh, SK.shin, -1);

  const pose = {
    hip, sh, hd, lean, grip,
    me: { x: mainArm.ex, y: mainArm.ey }, mh: { x: mainArm.hx, y: mainArm.hy }, w,
    oe: { x: offArm.ex, y: offArm.ey }, oh: { x: offArm.hx, y: offArm.hy }, ow,
    kf: { x: legF.ex, y: legF.ey }, ff: { x: legF.hx, y: legF.hy },
    kb: { x: legB.ex, y: legB.ey }, fb: { x: legB.hx, y: legB.hy },
  };
  const rot = A && A.rotK ? sampleKeys(A.rotK, p.af)[0] : 0;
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
  return { x0: ox - w / 2, x1: ox + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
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
function makePlayer(idx, charId, handicapped) {
  const ch = CHAR[charId] || CHARACTERS[0];
  const maxHp = Math.round(BASE_HP * ch.hp * (handicapped ? 1.5 : 1));
  const p = {
    idx, c: ch.id, maxHp, hp: maxHp, hc: !!handicapped,
    ws: handicapped ? 1.3 : 1, hs: handicapped ? 0.8 : 1,
    x: 0, y: GROUND, z: 0, vx: 0, vy: 0, vz: 0, f: 1, g: true,
    st: ST.IDLE, af: -1, an: 0, hm: {}, df: 0, dd: 1, dcd: 0, inv: 0, fl: 0, hit: 0, kt: 0,
    mv: 'n', mp: 0, gd: GUARD_MAX, bs: 0, dz: 0, backT: 0, cs: 0, cw: 0, ak: false,
    wins: 0, ad: false, ljc: 0, lac: 0, ldc: 0, lsc: 0, luc: 0, bj: 0, ba: 0, bd: 0, bsp: 0, bu: 0, prevSeg: null,
    rx: 0, ry: GROUND, rz: 0, wp: 0, hpLag: maxHp, trails: {}, trailAf: -1, ghosts: [],
    mount: null, lootWep: null, jTap: 0, mountHit: null, mountTip: 0, drunk: 0, drunkRage: 0,
    gp: 0, gt: 0, lgc: 0, bg: 0, cr: 0, thr: 0, fin: 0, ex: 0, rg: 0, lk: 0,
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
  p.gp = 0; p.gt = 0; p.bg = 0; p.cr = 0; p.thr = 0; p.fin = 0; p.rag = null; p.ex = 0; p.rg = 0; p.lk = 0; p.ox = p.x; p.oy = p.y;
}

function newInput() {
  return { l: false, r: false, f: false, b: false, j: false, a: false, d: false, s: false, u: false, g: false, jc: 0, ac: 0, dc: 0, sc: 0, uc: 0, gc: 0, dx: 0 };
}

/* ----------------------------- 게임 상태 ----------------------------- */
let game = null;
let eventSeq = 0;

function createGame(opts) {
  const handicapIdx = opts.handicap ? (opts.mode === 'practice' ? 0 : 1) : -1;
  game = {
    mode: opts.mode, me: opts.me, code: opts.code || '', handicap: !!opts.handicap,
    players: [makePlayer(0, opts.chars[0], handicapIdx === 0), makePlayer(1, opts.chars[1], handicapIdx === 1)],
    phase: PHASE.INTRO, pt: 0, round: 1, frame: 0, hitstop: 0, winner: -1,
    inputs: [newInput(), newInput()], pending: [], lastF: -1, seen: new Set(),
    ai: { t: 0, mode: 'approach' }, lastRecv: performance.now(), projs: [],
  };
}

function emit(ev) {
  ev.id = ++eventSeq;
  game.pending.push(ev);
  handleEvent(ev);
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
  if (g.mode === 'practice') updateAI(g.ai, P[1], P[0], g.inputs[1]);
  updatePlayer(P[0], g.inputs[0], P[1], ctrl);
  updatePlayer(P[1], g.inputs[1], P[0], ctrl);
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

  if (g.phase === PHASE.FIGHT) {
    checkHits(P[0], P[1]);
    checkHits(P[1], P[0]);
    updateProjs();
  } else g.projs.length = 0;
  for (const p of P) storePrevSeg(p);

  if (g.phase === PHASE.KO && g.pt >= KO_FRAMES) nextRound();
}

function nextRound() {
  game.round++;
  game.phase = PHASE.INTRO; game.pt = 0; game.winner = -1;
  for (const p of game.players) resetPlayer(p);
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

function spend(p, amt) {
  p.gd -= amt; p.rg = 36;
  if (p.gd <= 0) {
    p.gd = 0;
    if (!p.ex) { p.ex = 1; emit({ k: 'winded', t: p.idx, x: r1(p.x), y: r1(p.y - 132) }); }
  }
}

/* duels: which step of the fighter's light chain comes next (pressed again inside the chain window, or cancelled from the last step) */
function duelChainIdx(p, chaining) {
  const seq = CHAR[p.c].chainSeq || ['n'];
  return (p.cw > 0 || chaining) && p.cs >= 0 && p.cs + 1 < seq.length ? p.cs + 1 : 0;
}

function startMove(p, kind) {
  if (game && !game.story && p.idx < 2) {
    if (STA[kind]) spend(p, STA[kind] * (CHAR[p.c].sta || 1));
    p.cs = -1; p.cw = 0; /* the light chain sets its own step right after this */
  }
  const mv = CHAR[p.c][MOVES[kind]] || CHAR[p.c].attack;
  p.mv = kind; p.af = 0; p.an++; p.hm = {}; p.ba = 0; p.prevSeg = null;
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

function updatePlayer(p, inp, opp, ctrl) {
  const ch = CHAR[p.c];

  if (inp.jc !== p.ljc) {
    p.ljc = inp.jc;
    if (ctrl) {
      if (p.mount && p.jTap > 0) dismountHorse(p);
      else { p.bj = 7; if (p.mount) p.jTap = 16; }
    }
  }
  if (inp.ac !== p.lac) { p.lac = inp.ac; if (ctrl) p.ba = 8; }
  if (inp.dc !== p.ldc) { p.ldc = inp.dc; if (ctrl) p.bd = 6; }
  if ((inp.sc | 0) !== p.lsc) { p.lsc = inp.sc | 0; if (ctrl) p.bsp = 8; }
  if ((inp.uc | 0) !== p.luc) { p.luc = inp.uc | 0; if (ctrl) p.bu = 8; }
  if ((inp.gc | 0) !== p.lgc) { p.lgc = inp.gc | 0; if (ctrl) p.bg = 8; }
  if (!ctrl) p.bj = p.ba = p.bd = p.bsp = p.bu = p.bg = 0;
  if (p.dcd > 0) p.dcd--;
  if (p.inv > 0) p.inv--;
  if (p.fl > 0) p.fl--;
  if (p.dz > 0) p.dz--;
  if (p.cw > 0) p.cw--;
  if (p.mountTip > 0) p.mountTip--;
  if (p.drunkRage > 0) p.drunkRage--;
  if (p.lk > 0) p.lk--;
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

  const dir = ctrl ? (inp.r ? 1 : 0) - (inp.l ? 1 : 0) : 0;
  const duel = !game.story; /* duels are flat 2D: no walking into the screen, down = crouch */
  const zdir = ctrl && !duel ? (inp.b ? 1 : 0) - (inp.f ? 1 : 0) : 0;
  const down = duel && ctrl && !!inp.b;
  const toward = opp.x >= p.x ? 1 : -1;
  const back = dir !== 0 && dir === -toward;
  p.backT = back ? p.backT + 1 : 0;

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
    if (p.g) { p.kt++; if (p.kt >= DOWN_FRAMES) { p.st = ST.IDLE; p.kt = 0; p.inv = 12; p.thr = 0; } }
  } else if (p.st === ST.GRAB) {
    p.cr = 0;
    updateGrab(p, inp, opp, dir, down);
  } else if (p.hit > 0) {
    p.hit--; p.cr = 0;
    p.st = ST.HIT;
    if (p.hit === 0) {
      p.st = p.g ? ST.IDLE : ST.AIR;
      if (p.fin) knockOut(opp, p, -p.f * 2.5, -4); /* nobody executed them in time: they simply collapse */
    }
  } else if (p.bs > 0) {
    p.bs--;
    p.st = p.bs > 0 ? ST.BLOCK : ST.IDLE;
  } else {
    let mv = moveOf(p);
    if (p.af >= 0) {
      p.af++;
      if (p.g) for (const [f, v] of mv.lunges) if (p.af === f) p.vx = p.f * v * ch.speed;
      if (mv.roar && p.af === mv.roar.f) doRoar(p, opp);
      if (fireFrames(mv).includes(p.af)) fireArrow(p, mv.arrow);
      if (mv.dive && p.af === mv.dive[0]) { p.vx = p.f * mv.dive[1]; p.vy = Math.max(p.vy, mv.dive[2]); }
      if (mv.hop && p.af === mv.hop[0]) { p.vy = -mv.hop[1]; p.vx = p.f * mv.hop[2]; p.g = false; p.hopped = true; }
      if (mv.wave && p.af === mv.wave.f) spawnWave(p, mv.wave);
      if (mv.toss && p.af === mv.toss.f) tossJar(p, mv.toss);
      if (p.af >= mv.total) {
        if (duel ? p.cs >= 0 : COMBO_MOVES.has(p.mv)) p.cw = COMBO_WINDOW;
        p.af = -1; p.mv = 'n'; mv = ch.attack;
      } else if (duel && ctrl && mv.feintEnd && p.af < mv.feintEnd && p.bg > 0 && p.g) {
        /* feint: the grab key cancels a heavy during its wind-up */
        p.bg = 0; p.af = -1; p.mv = 'n'; p.lk = 9; p.vx *= 0.4; mv = ch.attack;
        p.gd = Math.min(GUARD_MAX, p.gd + 6);
        emit({ k: 'feint', p: p.idx, x: r1(p.x), y: r1(p.y - 128) });
      }
    }
    if (p.df > 0) {
      p.df--;
      p.vx = p.dd * DASH_SPEED * (p.mount ? 1.28 : 1) * (0.45 + 0.55 * (p.df / (DASH_FRAMES + (p.mount ? 3 : 0))));
      if (!p.g) p.vy = Math.min(p.vy, 0.5);
      if (p.df === 0) p.vx *= 0.5;
    }

    // 새 동작을 시작하기 전에 먼저 상대 쪽으로 돌아선다 (공격 버튼을 누르고 있어도 뒤로 돌 수 있게)
    if (p.af < 0 && p.df <= 0 && Math.abs(opp.x - p.x) > 6) p.f = toward;

    /* duels: an attack cannot be dashed out of, its recovery has to be sat through */
    const canDash = p.bd > 0 && p.dcd <= 0 && p.df <= 0 && (p.af < 0 || (!duel && p.af > mv.lastHitEnd)) && (p.g || !p.ad) && !(duel && (p.ex || p.lk > 0));
    if (canDash) {
      p.af = -1; p.mv = 'n'; p.df = DASH_FRAMES; p.dd = dir || (duel && inp.dx) || p.f;
      p.inv = DASH_INV + (p.mount ? 5 : 0); p.dcd = ch.freeDash ? 26 : DASH_CD; p.bd = 0;
      if (duel && !ch.freeDash) spend(p, STA.dash);
      if (p.mount) p.df = DASH_FRAMES + 3; /* 기마 돌격 조금 더 김 */
      if (!p.g) { p.ad = true; p.vy = 0; }
      emit({ k: 'dash', p: p.idx, x: r1(p.x), y: r1(p.y) });
    }
    const free = p.af < 0 && p.df <= 0 && !(p.lk > 0);
    /* light chains: the next attack can be started from the recovery of the last one */
    const chainOK = duel && ctrl && p.af >= 0 && p.g && p.df <= 0 && p.cs >= 0 && ch.chainSeq && p.cs < ch.chainSeq.length - 1 && p.af > mv.lastHitEnd + 2;
    if (free && ctrl && p.bsp > 0 && p.g) {
      p.bsp = 0;
      if (p.mp >= METER_MAX) {
        p.mp = 0;
        if (ch.drunk) {
          p.drunk = Math.min(DRUNK_MAX, Math.max(p.drunk || 0, 55) + 20);
          p.drunkRage = Math.max(p.drunkRage || 0, 110);
        }
        startMove(p, 's');
        emit({ k: 'sp', p: p.idx, c: p.c });
      }
    }
    /* winded: no attacking until the stamina bar has partly refilled (finishing a helpless opponent is still allowed) */
    if (duel && p.ex) { p.bu = 0; p.ba = 0; if (!(opp.fin || opp.dz > 0)) p.bg = 0; }
    if ((free || chainOK) && ctrl && p.bu > 0) {
      p.bu = 0;
      /* 근접 무기 줍기 / 제자리 체술이면 루팅 무기 버리고 고유 무기로 */
      if (p.g && tryPickupWeapon(p)) { /* picked */ }
      else if (p.g && p.lootWep && dir === 0) dropLootWeapon(p);
      else {
        /* duel: K is the heavy attack (overhead), or a leg sweep (low) while crouching */
        /* duel: heavy (each fighter's own), a leg sweep (low) while crouching, or the projectile while holding back */
        const kind = !p.g ? (p.ak ? null : 'j') : duel ? (down ? 'sw' : back && ch.backHeavy ? 'bh' : 'n3') : dir === toward ? 'k' : 'p';
        if (kind) {
          if (kind === 'j') p.ak = true;
          if (kind === 'n3' && !duel) { p.cs = CHAR[p.c].combo.length - 1; p.cw = 0; }
          startMove(p, kind);
          emit({ k: 'sw', p: p.idx, c: p.c, kick: kind === 'n3' || kind === 'bh' ? 0 : 1 });
        }
      }
    }
    if ((free || chainOK) && ctrl && (p.ba > 0 || (inp.a && !duel))) { /* duels: every attack needs its own press, holding the key does nothing */
      if (p.g && p.ba > 0 && tryPickupWeapon(p)) { p.ba = 0; }
      else {
        let ci = -1;
        const kind = down && p.g ? 'lp' : duel && p.g ? ch.chainSeq[(ci = duelChainIdx(p, chainOK))] : nextAttackKind(p);
        if (kind) {
          if (kind === 'j') p.ak = true;
          startMove(p, kind);
          if (duel) p.cs = ci;
          emit({ k: 'sw', p: p.idx, c: p.c, kick: kind === 'k' || kind === 'j' ? 1 : 0 });
        }
      }
    }
    if (p.bj > 0 && p.g && p.af < 0 && p.df <= 0) {
      p.bj = 0;
      const wobble = ch.drunk ? 1 + (Math.random() - 0.5) * 0.16 * (0.35 + drunkLevel(p)) : 1;
      p.vy = -JUMP_V * ch.jump * (p.mount ? 1.2 : 1) * wobble;
      p.g = false;
    }
    if (p.df <= 0 && !(p.af >= 0 && (moveOf(p).air || moveOf(p).hop))) {
      const mspd = MOVE_SPEED * ch.speed * (p.mount ? 1.55 : 1);
      let target = dir * mspd;
      let zTarget = zdir * mspd * 0.92;
      if (p.af >= 0) { target *= p.mv === 'bh' ? 0 : 0.2; zTarget *= 0.2; } /* a projectile is thrown with both feet planted */
      else if (down && p.g) target = 0;
      else if (back && p.g) target *= 0.6;
      const blend = p.g ? (p.af >= 0 ? 0.15 : 0.35) : 0.12;
      p.vx += (target - p.vx) * blend;
      p.vz += (zTarget - p.vz) * blend;
      if (ch.drunk && p.g && p.af < 0) {
        const sway = Math.sin((game ? game.frame : 0) * 0.13 + p.idx * 2.1) * (0.18 + drunkLevel(p) * 0.55);
        p.vx += sway;
        p.vz += Math.cos((game ? game.frame : 0) * 0.11 + p.idx) * (0.08 + drunkLevel(p) * 0.2);
      }
    } else if (p.df > 0) {
      p.vz *= 0.85;
    }
    mv = moveOf(p);
    if (p.af >= 0 && mv.drive && p.af >= mv.drive[0] && p.af <= mv.drive[1]) p.vx = p.f * mv.drive[2];

    const near = Math.hypot(opp.x - p.x, opp.z - p.z) < GUARD_RANGE;
    p.st = p.df > 0 ? ST.DASH : p.af >= 0 ? ST.ATK : !p.g ? ST.AIR
      : back && near ? ST.GUARD : (Math.abs(p.vx) > 0.6 || Math.abs(p.vz) > 0.6) ? ST.WALK : ST.IDLE;
    p.cr = p.af >= 0 ? (moveOf(p).crouch ? 1 : 0) : (down && p.g && p.df <= 0 ? 1 : 0);
    if (duel && ctrl && p.bg > 0 && p.g && p.af < 0 && p.df <= 0 && !p.mount && !(p.lk > 0)) { p.bg = 0; p.cs = -1; p.cw = 0; startGrab(p, opp, down); }
  }
  if (p.bj > 0) p.bj--;
  if (p.ba > 0) p.ba--;
  if (p.bd > 0) p.bd--;
  if (p.bsp > 0) p.bsp--;
  if (p.bu > 0) p.bu--;
  if (p.bg > 0) p.bg--;
  if (p.jTap > 0) p.jTap--;

  if (p.st === ST.HIT || p.st === ST.KO || p.st === ST.BLOCK || p.st === ST.DOWN) { p.vx *= p.g ? 0.85 : 0.99; p.vz *= p.g ? 0.85 : 0.99; }
  if (!(p.df > 0 && !p.g)) p.vy += GRAVITY;
  p.x += p.vx; p.y += p.vy; p.z += p.vz;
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
      if (p.mv === 'j' && p.af >= 0) { p.af = -1; p.mv = 'n'; }
      if (p.hopped || fallV > 11) emit({ k: 'land', x: r1(p.x), y: GROUND, z: r1(p.z), hv: p.hopped && p.af >= 0 && moveOf(p).fin ? 1 : 0 });
      p.hopped = false;
    }
  } else {
    p.g = false;
  }
  if (p.st === ST.DOWN && p.thr && !p.g && (p.x <= 24 || p.x >= W - 24) && Math.abs(p.vx) > 5) {
    /* thrown into the edge of the arena: wall splat, left dazed and open to a punish */
    p.x = clamp(p.x, 24, W - 24);
    p.st = ST.HIT; p.hit = 56; p.dz = 56; p.thr = 0; p.vx = 0; p.vy = Math.min(p.vy, 0);
    emit({ k: 'wall', x: r1(p.x), y: r1(p.y - 70), t: p.idx });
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
  if (a.st === ST.KO || b.st === ST.KO || a.df > 0 || b.df > 0) return;
  if (a.st >= ST.GRAB || b.st >= ST.GRAB) return;
  if (Math.abs(a.y - b.y) >= 90) return;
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

function applyHit(att, def, h, i, pt) {
  att.hm[def.idx] = (att.hm[def.idx] || 0) | (1 << i);
  const dmv = def.af >= 0 ? moveOf(def) : null;
  if (dmv && dmv.counter && def.af >= dmv.counter[0] && def.af <= dmv.counter[1]) { triggerCounter(def, att); return; }

  const lv = h.lv || 'm';
  if (lv === 'h' && def.cr && def.g && def.hit <= 0) { emit({ k: 'duck', x: r1(def.x), y: r1(def.y - 92), t: def.idx }); return; }
  const fromFront = def.f === (att.x >= def.x ? 1 : -1);
  const guarding = !def.noGuard && def.g && def.af < 0 && def.df <= 0 && def.hit <= 0 && fromFront && (def.st === ST.BLOCK || def.backT > 0);
  /* lows must be blocked crouching, overheads standing */
  const wrong = guarding && ((lv === 'l' && !def.cr) || (lv === 'o' && def.cr));
  if (guarding && !wrong && def.st !== ST.BLOCK && def.backT <= PARRY_WINDOW) { parry(att, def, pt); return; }
  if (guarding && !wrong) { block(att, def, h, pt); return; }
  damage(att, def, wrong ? { ...h, mix: lv } : h, pt);
}

function damage(att, def, h, pt) {
  if (att.dmgMul) h = { ...h, dmg: Math.max(1, Math.round(h.dmg * att.dmgMul)) };
  if (att.mount) h = { ...h, dmg: Math.max(1, Math.round(h.dmg * 1.38)), kb: h.kb * 1.28 };
  if (CHAR[att.c] && CHAR[att.c].drunk) {
    const lv = drunkLevel(att), rage = att.drunkRage > 0 ? (game.story ? 1.12 : 1.05) : 1;
    h = {
      ...h,
      dmg: Math.max(1, Math.round(h.dmg * (game.story ? 1.08 + lv * 0.42 : 1 + lv * 0.18) * rage)),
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
  def.hp = Math.max(0, def.hp - dmg);
  def.fl = 10;
  if (att.mv !== 's') att.mp = Math.min(METER_MAX, att.mp + dmg * (g.story ? 1.1 : 0.7));
  if (!g.story && att.idx !== def.idx && att.af >= 0) att.gd = Math.min(GUARD_MAX, att.gd + 5); /* landing a hit gives a little stamina back */
  def.mp = Math.min(METER_MAX, def.mp + dmg * (g.story ? 1.4 : 0.8));
  if (CHAR[att.c] && CHAR[att.c].drunk) att.drunk = Math.min(DRUNK_MAX, (att.drunk || 0) + 7 + dmg * 0.25);
  if (CHAR[def.c] && CHAR[def.c].drunk && def.hp > 0) {
    def.drunk = Math.min(DRUNK_MAX, (def.drunk || 0) + 10);
    def.drunkRage = Math.max(def.drunkRage || 0, 75);
  }
  if (att.mount) att.mount.stam = Math.max(0, att.mount.stam - 1.2);
  const armored = dmv && dmv.armor && def.af >= dmv.armor[0] && def.af <= dmv.armor[1] && def.hp > 0;
  if (armored) {
    def.vx += dir * 1.2;
  } else {
    def.af = -1; def.mv = 'n'; def.df = 0; def.bs = 0; def.cr = 0; def.gp = 0;
    def.hit = Math.round(10 + dmg * 0.5);
    def.vx = dir * h.kb;
    def.vy = -(h.up ?? 3);
    def.g = def.vy >= 0 && def.g;
    def.st = ST.HIT;
    if (h.trip && def.hp > 0) knockDown(def, dir * 4, -6, false);
  }
  if (def.x <= 34 || def.x >= W - 34) att.vx -= dir * h.kb * 0.7;
  const fin = att.af >= 0 && (moveOf(att).fin || att.mv === 's') ? 1 : 0;
  g.hitstop = Math.max(g.hitstop, def.grunt ? (fin ? 5 : 2) : fin ? 9 : dmg >= 18 ? 8 : 4);
  emit({ k: 'hit', x: r1(pt.x), y: r1(pt.y), d: dmg, t: def.idx, hv: dmg >= 18 ? 1 : 0, a: armored ? 1 : 0, w: h.weak ? 1 : 0, g: def.grunt ? 1 : 0, fin, c: att.c, m: h.mix || 0 });

  if (def.hp <= 0 && g.mode === 'story') {
    def.st = ST.KO; def.af = -1; def.mv = 'n'; def.df = 0; def.hit = 0; def.kt = 0; def.dz = 0; def.bnc = 0;
    def.vx = dir * (def.grunt ? 9 : 11); def.vy = def.grunt ? -8 : -11; def.g = false;
    onStoryKO(def, att);
  } else if (def.hp <= 0) {
    if (h.hv && !def.fin && att.st !== ST.KO && att.idx !== def.idx) {
      /* a heavy blow took the last health: the loser is left reeling, open to an execution */
      def.fin = 1; def.st = ST.HIT; def.hit = def.dz = FINISH_FRAMES; def.af = -1; def.mv = 'n'; def.df = 0; def.cr = 0;
      def.vx = dir * 3; def.vy = Math.max(def.vy, -3); def.inv = 22;
      att.hm[def.idx] = 0xffff;
      g.hitstop = 16;
      emit({ k: 'finish', t: def.idx, a: att.idx, x: r1(def.x), y: r1(def.y - 120) });
    } else knockOut(att, def, dir * 11, -13.5);
  }
}

function knockOut(att, def, vx, vy) {
  const g = game;
  def.hp = 0; def.fin = 0; def.st = ST.KO; def.af = -1; def.mv = 'n'; def.df = 0; def.hit = 0; def.kt = 0; def.dz = 0; def.bnc = 0; def.gp = 0; def.cr = 0;
  def.vx = vx; def.vy = vy; def.g = false; def.y = Math.min(def.y, GROUND);
  att.wins++;
  g.phase = PHASE.KO; g.pt = 0; g.hitstop = 18;
  g.winner = att.st === ST.KO ? -1 : att.idx;
  emit({ k: 'ko', t: def.idx, vx: r1(vx), vy: r1(vy) });
}

function knockDown(def, vx, vy, thrown) {
  def.st = ST.DOWN; def.hit = 0; def.kt = 0; def.bnc = 0; def.g = false; def.af = -1; def.mv = 'n'; def.df = 0; def.cr = 0; def.dz = 0; def.gp = 0;
  def.vx = vx; def.vy = vy; def.thr = thrown ? 1 : 0; def.y = Math.min(def.y, GROUND - 1);
}

/* ----------------------------- grabs, throws, punishes and executions -----------------------------
 * A grab beats blocking. The grabbed fighter can break free by pressing grab early in the hold.
 * Forward throw sends them flying (into the arena edge = wall splat). Holding back throws them behind.
 * Grabbing a dazed fighter is a lift-and-slam punish; grabbing a beaten ("finish") fighter is an execution. */
function grabReach(p, opp) {
  if (opp.st === ST.KO || opp.st === ST.DOWN || opp.st === ST.HELD || !opp.g || opp.mount) return false;
  if (opp.inv > 0 && !opp.fin) return false;
  const far = opp.fin || opp.dz > 0;
  const dx = (opp.x - p.x) * p.f;
  return dx > -10 && dx < GRAB_RANGE * p.ws * (far ? 1.45 : 1) && Math.abs(opp.y - p.y) < 30;
}

function startGrab(p, opp, down) {
  const far = opp.fin || (opp.dz > 0 && opp.st === ST.HIT);
  p.st = ST.GRAB; p.gp = GP.REACH; p.gt = 0; p.af = -1; p.mv = 'n'; p.df = 0; p.cr = 0;
  p.f = opp.x >= p.x ? 1 : -1;
  p.vx = far ? p.f * 13 : 0; p.far = far ? 1 : 0;
  if (!far) { spend(p, STA.grab); emit({ k: 'gtell', p: p.idx, x: r1(p.x), y: r1(p.y - 150) }); }
  p.gdn = down ? 1 : 0; /* remember crouch at the moment of the press (picks the second execution) */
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
  opp.st = ST.HELD; opp.af = -1; opp.mv = 'n'; opp.df = 0; opp.hit = 0; opp.bs = 0; opp.dz = 0; opp.gp = 0; opp.bg = 0; opp.cr = 0;
  opp.vx = opp.vy = opp.vz = 0; opp.f = -p.f;
  p.gp = fin ? (down ? GP.EXEC2 : GP.EXEC) : dazed ? GP.PUNISH : GP.HOLD;
  p.gt = 0; p.vx = 0;
  game.hitstop = 5;
  emit({ k: 'grab', p: p.idx, t: opp.idx, x: r1((p.x + opp.x) / 2), y: r1(p.y - 84), m: fin ? 2 : dazed ? 1 : 0 });
  placeHeld(p, opp);
}

const ease01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

/* Where the held fighter is, relative to the grabber: cx = how far in front, cy = height of the body's middle,
 * rot = body rotation, piv = height of the rotation point. Used by the simulation and by drawing, so they agree. */
function heldPath(att) {
  if (!att || att.st !== ST.GRAB) return null;
  const t = att.gt;
  switch (att.gp) {
    case GP.HOLD: return { cx: 38, cy: 60, rot: 0, piv: 60, tag: 'held' };
    case GP.FWD: { const s = ease01(t / 13); return { cx: 38 - 10 * s, cy: 60, rot: -0.12 * s, piv: 60, tag: 'held' }; }
    case GP.BACK: {
      const s = ease01((t - 4) / 26), th = s * Math.PI;
      return { cx: Math.cos(th) * 39 - 1, cy: 60 + Math.sin(th) * 92 - s * 46, rot: -s * 1.5 * Math.PI, piv: 60 - s * 50, tag: 'held' };
    }
    case GP.PUNISH: case GP.EXEC2: {
      if (t < 8) { const s = ease01(t / 8); return { cx: 38 - 12 * s, cy: 60, rot: 0, piv: 60, tag: 'gut' }; }
      if (t < 26) { const s = ease01((t - 8) / 18); return { cx: mix(26, 2, s), cy: mix(60, 140, s), rot: mix(0, 1.571, s), piv: 60, tag: 'held' }; }
      if (t < 36) return { cx: 2 + Math.sin(t * 1.7) * 1.5, cy: 140 + Math.sin(t * 2.3) * 1.5, rot: 1.571, piv: 60, tag: 'held' };
      const s = clamp((t - 36) / 6, 0, 1), q = s * s;
      return { cx: mix(2, 54, q), cy: mix(140, 10, q), rot: 1.571, piv: mix(60, 8, q), tag: 'held' };
    }
    case GP.EXEC: {
      if (t < 8) { const s = ease01(t / 8); return { cx: 38 - 10 * s, cy: 60, rot: 0, piv: 60, tag: 'gut' }; }
      const k = ease01((t - 8) / 14);
      return { cx: mix(28, 40, k), cy: 60, rot: 0, piv: 60, tag: 'kneel', k };
    }
  }
  return null;
}

function placeHeld(p, opp) {
  const h = heldPath(p);
  if (!h) return;
  let x = p.x + p.f * h.cx;
  if (x < 24) { p.x += 24 - x; x = 24; } else if (x > W - 24) { p.x -= x - (W - 24); x = W - 24; }
  p.x = clamp(p.x, 24, W - 24);
  opp.x = x; opp.z = p.z; opp.y = GROUND - (h.cy - h.piv); opp.vx = opp.vy = opp.vz = 0; opp.g = true;
  opp.f = -p.f; opp.st = ST.HELD;
  p.inv = Math.max(p.inv, 2); opp.inv = Math.max(opp.inv, 2);
}

/* a scripted blow inside a punish: hurts but never finishes the round on its own */
function jab(att, def, dmg, x, y) {
  def.hp = Math.max(1, def.hp - dmg); def.fl = 10;
  att.mp = Math.min(METER_MAX, att.mp + dmg);
  game.hitstop = Math.max(game.hitstop, 5);
  emit({ k: 'hit', x: r1(x), y: r1(y), d: dmg, t: def.idx, hv: 0, a: 0, w: 0, g: 0, fin: 0, c: att.c, m: 0 });
}

function updateGrab(p, inp, opp, dir, down) {
  const gp = p.gp;
  p.gt++;
  p.vx *= gp === GP.REACH && p.far ? 0.86 : 0.8; p.vz = 0;
  const t = p.gt;
  if (gp === GP.REACH) {
    const from = p.far ? 3 : GRAB_FROM, to = p.far ? 16 : GRAB_TO;
    if (t >= from && t <= to && grabReach(p, opp)) {
      if (opp.st === ST.GRAB && opp.gp === GP.REACH && opp.gt >= 3) techBreak(p, opp, true); /* both grabbed at once */
      else if (opp.st !== ST.GRAB) connectGrab(p, opp, down || p.gdn);
      return;
    }
    if (!p.far && t === 11) p.vx = p.f * 7; /* slow wind-up first, then the lunge */
    if (t >= GRAB_TOTAL) endGrab(p);
    return;
  }
  if (opp.st !== ST.HELD && opp.st !== ST.KO && opp.st !== ST.DOWN && opp.st !== ST.HIT) { endGrab(p); return; }
  const front = { x: p.x + p.f * 30, y: p.y - 70 };
  if (gp === GP.HOLD) {
    placeHeld(p, opp);
    if (t <= TECH_WINDOW && opp.bg > 0) { techBreak(p, opp, false); return; }
    if (t >= HOLD_FRAMES) { p.gp = dir === -p.f ? GP.BACK : GP.FWD; p.gt = 0; emit({ k: 'sw', p: p.idx, c: p.c, kick: 1 }); }
  } else if (gp === GP.FWD) {
    if (t < FWD_REL) placeHeld(p, opp);
    else if (t === FWD_REL) {
      opp.y = GROUND; opp.st = ST.HIT;
      damage(p, opp, { dmg: 9, kb: 13, up: 8 }, front);
      if (opp.st !== ST.KO) knockDown(opp, p.f * 13, -8, true);
    }
    if (t >= FWD_TOTAL) endGrab(p);
  } else if (gp === GP.BACK) {
    if (t < BACK_REL) placeHeld(p, opp);
    else if (t === BACK_REL) {
      opp.y = GROUND - 4; opp.st = ST.HIT;
      damage(p, opp, { dmg: 12, kb: 5, up: 0 }, { x: opp.x, y: GROUND - 14 });
      if (opp.st !== ST.KO) knockDown(opp, -p.f * 5, 7, false);
    }
    if (t >= BACK_TOTAL) endGrab(p);
  } else if (gp === GP.PUNISH) {
    if (t < 42) placeHeld(p, opp);
    if (t === 7) jab(p, opp, 5, front.x, front.y);
    if (t === 42) {
      opp.y = GROUND - 2; opp.st = ST.HIT;
      damage(p, opp, { dmg: 14, kb: 3, up: 0 }, { x: opp.x, y: GROUND - 12 });
      emit({ k: 'thud', x: r1(opp.x), y: GROUND, z: 0 });
      if (opp.st !== ST.KO) knockDown(opp, p.f * 3, -5, false);
    }
    if (t >= LIFT_TOTAL) endGrab(p);
  } else if (gp === GP.EXEC2) {
    if (t < 42) placeHeld(p, opp);
    if (t === 7) emit({ k: 'bam', x: r1(front.x), y: r1(front.y) });
    if (t === 42) {
      p.mp = Math.min(METER_MAX, p.mp + 50);
      emit({ k: 'execd', x: r1(opp.x), y: GROUND - 10, c: p.c, a: p.idx });
      knockOut(p, opp, p.f * 5, 10);
    }
    if (t >= LIFT_TOTAL + 10) endGrab(p);
  } else if (gp === GP.EXEC) {
    if (t < 38) placeHeld(p, opp);
    if (t === 7) emit({ k: 'bam', x: r1(front.x), y: r1(front.y) });
    if (t === 38) {
      p.mp = Math.min(METER_MAX, p.mp + 50);
      emit({ k: 'execd', x: r1(opp.x), y: r1(opp.y - 60), c: p.c, a: p.idx });
      knockOut(p, opp, p.f * 10.5, -16);
    }
    if (t >= EXEC_TOTAL) endGrab(p);
  }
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
  [GP.EXEC]: {
    off: [[0, 38, -8, 0], [8, 30, 0, 0], [14, 14, 10, 0], [84, 10, 14, 0]],
    lean: [[0, 0.18], [8, 0.3], [14, 0], [24, -0.22], [34, -0.28], [38, 0.35], [42, 0.45], [60, 0.35], [84, 0]],
    legs: [[0, 14, 0], [4, 10, -18], [7, 30, -44], [11, 16, 0], [84, 14, 0]],
    swing: [[24, -14, -34, -2.6], [34, -18, -32, -2.9], [38, 30, -8, -0.5], [42, 30, 22, 0.9], [62, 30, 22, 0.9]],
  },
};
GRAB_ANIM[GP.PUNISH] = GRAB_ANIM.lift; GRAB_ANIM[GP.EXEC2] = GRAB_ANIM.lift;

function grabAnim(p, style) {
  const a = GRAB_ANIM[p.gp] || GRAB_ANIM[GP.HOLD], t = p.gt;
  const g = style.guard.main, i = style.idle.main;
  let m = g.slice(0, 3);
  if (a.swing) m = sampleKeys([[0, g[0], g[1], g[2]], [14, g[0], g[1], g[2]], ...a.swing, [EXEC_TOTAL, i[0], i[1], nearAngle(i[2], 0.9)]], t);
  return { m, o: sampleKeys(a.off, t), lean: sampleKeys(a.lean, t)[0], ff: a.legs ? sampleKeys(a.legs, t) : null };
}

function block(att, def, h, pt) {
  const dir = att.x <= def.x ? 1 : -1;
  const chip = att.mv === 's' ? Math.round(h.dmg * 0.25) : 0;
  if (chip) def.hp = Math.max(1, def.hp - chip);
  def.st = ST.BLOCK;
  def.bs = Math.round(8 + h.dmg * 0.45);
  def.vx = dir * h.kb * 0.6;
  const guardMul = CHAR[def.c] && CHAR[def.c].drunk ? 1.55 : 1;
  def.gd -= (h.gd ?? h.dmg * (game.story ? 1.6 : 1.1)) * guardMul * ((CHAR[att.c] && CHAR[att.c].crush) || 1);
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
  att.st = ST.HIT; att.hit = 30; att.dz = 30; att.vx = -dir * 4; att.fl = 6;
  def.backT = PARRY_WINDOW + 1;
  def.mp = Math.min(METER_MAX, def.mp + 18);
  game.hitstop = 10;
  emit({ k: 'parry', x: r1(pt.x), y: r1(pt.y), t: def.idx });
}

function triggerCounter(cao, att) {
  const ch = CHAR[cao.c];
  cao.f = att.x >= cao.x ? 1 : -1;
  startMove(cao, 'n');
  cao.af = ch.attack.hits[0].from;
  cao.hm = { [att.idx]: (1 << ch.attack.hits.length) - 1 };
  cao.inv = 16;
  cao.vx = cao.f * 6;
  att.af = -1; att.mv = 'n';
  emit({ k: 'counter', x: r1(cao.x), y: r1(cao.y - 130), t: cao.idx });
  damage(cao, att, ch.special.counterHit, { x: att.x, y: att.y - 62 });
}

function doRoar(p, opp) {
  const R = CHAR[p.c].special.roar;
  emit({ k: 'roar', x: r1(p.x + p.f * 10), y: r1(p.y - 100), t: p.idx });
  const targets = game.mode === 'story' && p.idx === 0 ? storyFoes() : [opp];
  for (const t of targets) {
    if (t.st === ST.KO || t.inv > 0) continue;
    if (Math.hypot(t.x - p.x, (t.z || 0) - (p.z || 0)) > R.range * p.ws || Math.abs(t.y - p.y) > 160) continue;
    damage(p, t, { dmg: R.dmg, kb: 2, up: 0 }, { x: t.x, y: t.y - 70 });
    if (t.st !== ST.KO) { t.hit = R.stun; t.dz = R.stun; t.vx *= 0.3; }
  }
}

/* ----------------------------- 연습 모드 CPU ----------------------------- */
function updateAI(ai, me, opp, inp) {
  inp.l = inp.r = inp.f = inp.b = inp.a = false;
  if (game.phase !== PHASE.FIGHT || me.st === ST.KO) return;
  const dx = opp.x - me.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1, dist = adx;
  const range = AI_RANGE[me.c] * me.ws;

  /* grabbed: sometimes breaks free in time */
  if (me.st === ST.HELD) {
    if (opp.gp === GP.HOLD) {
      if (ai.tech == null) ai.tech = Math.random() < 0.3 ? 8 + ((Math.random() * 18) | 0) : -1;
      if (opp.gt === ai.tech) inp.gc++;
    }
    return;
  }
  ai.tech = null;
  if (me.st === ST.GRAB) {
    if (me.gp === GP.HOLD) {
      if (ai.thr == null) ai.thr = Math.random() < 0.35;
      if (ai.thr) { inp.l = me.f > 0; inp.r = me.f < 0; }
    } else if (me.gp === GP.REACH && opp.fin) inp.b = !!ai.exv;
    return;
  }
  ai.thr = null;
  /* a beaten or dazed opponent: walk in and grab for the execution / punish */
  if (opp.fin || (opp.dz > 0 && opp.st === ST.HIT)) {
    inp.l = dir < 0 && dist > 50; inp.r = dir > 0 && dist > 50;
    if (opp.fin) {
      if (!ai.exw) ai.exv = Math.random() < 0.5;
      ai.exw = (ai.exw || 0) + 1;
      if (ai.exw > 35 && dist < 170 && me.af < 0) inp.gc++;
    } else if (dist < 120 && me.af < 0 && Math.random() < 0.1) inp.gc++;
    return;
  }
  ai.exw = 0;

  if (--ai.t <= 0) {
    ai.t = 10 + (Math.random() * 22) | 0;
    const r = Math.random();
    ai.mode = dist > range ? (r < 0.85 ? 'approach' : 'wait') : (r < 0.22 ? 'retreat' : r < 0.42 ? 'wait' : 'approach');
    const gr = Math.random();
    ai.guard = gr < 0.3 ? 'hold' : gr < 0.38 ? 'parry' : null;
    ai.low = Math.random() < 0.3;
  }
  if (opp.an !== ai.oan) {
    ai.oan = opp.an; ai.read = Math.random() < 0.5;
    /* an opponent who keeps swinging (second hit of a chain onwards) gets blocked, and sometimes parried: mashing does not work */
    const cr = Math.random();
    ai.cg = opp.cs >= 1 ? (cr < 0.25 ? 'parry' : cr < 0.85 ? 'hold' : null) : null;
  }
  if (opp.af < 0) ai.cg = null;
  let mv = 0, crouch = false;
  if (ai.mode === 'approach' && dist > range * 0.7) mv = dir;
  else if (ai.mode === 'retreat') mv = -dir;
  if (me.af < 0 && dist < 220) {
    const om = opp.af >= 0 ? moveOf(opp) : null, olv = om && om.hits.length ? om.hits[0].lv : null;
    const stance = olv === 'l' ? ai.read : olv === 'o' ? !ai.read : ai.low; /* crouch-block lows, stand for overheads (when it reads them) */
    const gm = ai.cg || ai.guard;
    if (gm === 'hold' && (opp.af >= 0 || dist < AI_RANGE[opp.c] * 1.2)) { mv = -dir; crouch = stance; }
    else if (gm === 'parry' && om && opp.af >= firstActive(om) - 6) { mv = -dir; crouch = stance; }
  }
  const tired = me.ex || me.gd < 24; /* low on stamina: back off and guard instead of swinging */
  if (tired && dist < 200) { mv = -dir; crouch = false; }
  inp.l = mv < 0; inp.r = mv > 0; inp.b = crouch;
  /* sees a grab winding up: sometimes swats it away with a quick attack */
  if (opp.st === ST.GRAB && opp.gp === GP.REACH && !opp.far && dist < 110 && me.af < 0 && !tired && Math.random() < 0.05) inp.ac++;
  if (me.mp >= METER_MAX && me.af < 0 && dist < AI_SP_RANGE[me.c] * me.ws && Math.random() < 0.05) {
    if (me.c !== 'caocao' || (opp.af >= 0 && opp.af < 8)) inp.sc++;
  }
  const level = Math.abs(opp.y - me.y) < 80;
  if (me.c === 'huangzhong') {
    /* archer: keeps mid distance, shoots from range, swings the bow up close */
    if (adx < 110) mv = -dir;
    else if (adx > 340) mv = dir;
    else if (adx > 200 && Math.random() < 0.35) mv = 0;
    inp.l = mv < 0; inp.r = mv > 0;
    if (me.af < 0 && level && !tired) {
      if (dist < 95 && Math.random() < 0.1) { if (Math.random() < 0.3) { inp.b = true; inp.l = inp.r = false; } inp.ac++; }
    }
  } else if (me.af < 0 && level && !tired) {
    if ((opp.st === ST.GUARD || opp.st === ST.BLOCK) && dist < 66 && Math.random() < 0.06) inp.gc++;
    else if (dist < range && Math.random() < 0.075) {
      const r = Math.random();
      if (r < 0.58) inp.ac++;
      else if (r < 0.74) inp.uc++;
      else if (r < 0.9 || dist > 68) { inp.b = true; inp.l = inp.r = false; inp.ac++; }
      else { inp.b = true; inp.l = inp.r = false; inp.uc++; }
    }
  }
  const myMv = me.af >= 0 ? moveOf(me) : null, seq = CHAR[me.c].chainSeq;
  /* keeps a chain going, or ends it early with a heavy */
  if (myMv && seq && me.cs >= 0 && me.cs < seq.length - 1 && me.af > myMv.lastHitEnd + 2 && !tired && dist < range * 1.4) {
    if (ai.chn !== me.an) { ai.chn = me.an; ai.chv = Math.random(); }
    if (ai.chv < 0.55) inp.ac++; else if (ai.chv < 0.68) inp.uc++;
  }
  /* sometimes feints a heavy, then goes for a grab or a quick hit */
  if (myMv && myMv.feintEnd) {
    if (ai.fan !== me.an) { ai.fan = me.an; ai.fat = Math.random() < 0.22 ? 5 + ((Math.random() * Math.max(1, myMv.feintEnd - 6)) | 0) : -1; }
    if (me.af === ai.fat) { inp.gc++; ai.ff = 13; ai.fgrab = Math.random() < 0.5; }
  }
  if (ai.ff > 0 && me.af < 0) { if (--ai.ff === 1) { if (ai.fgrab && dist < 80) inp.gc++; else if (dist < range) inp.ac++; } }
  /* projectile fighters throw from range (hold back + heavy) */
  if (CHAR[me.c].backHeavy && me.af < 0 && level && !tired) {
    const lob = me.c === 'drunkfei';
    if (dist > (lob ? 270 : 210) && dist < (lob ? 420 : 600) && Math.random() < 0.03) { inp.l = dir > 0; inp.r = dir < 0; inp.b = false; inp.uc++; }
  }
  if (opp.af >= 0 && opp.af < 10 && dist < 170 && me.dcd <= 0 && Math.random() < 0.05) {
    inp.l = dir > 0; inp.r = dir < 0; inp.b = false; inp.dc++;
  }
  if (Math.random() < 0.006 || (opp.y < me.y - 60 && Math.random() < 0.03)) inp.jc++;
}

/* ----------------------------- 스토리 모드 -----------------------------
 * 웨이브: [[병졸종류, 수], ...]. boss.c는 영웅 id 또는 'elite'(이름 있는 적장). max는 동시에 화면에 있는 적 수.
 */
const STORIES = {
  liubei: {
    title: 'The Path of Benevolence', hanja: '仁義之道', stages: [
      {
        name: 'Bandit Hunt', hanja: '黃巾討伐', faction: 'yellow', max: 4,
        waves: [[['sword', 5]], [['sword', 3], ['pike', 3]]],
        boss: { c: 'zhangfei', hp: 1.8, with: [['sword', 2]] },
        intro: [['Twinblade', 'Bandits are ravaging the villages. Let us go protect the people!']],
        bossTalk: [['Howler', 'Hahaha! So you\'re the famous Twinblade? Taste my Serpent Pike first!'], ['Twinblade', 'Very well! I\'ll let my skill speak!']],
        outro: [['Howler', 'I lost! From today I\'ll call you elder brother!'], ['Twinblade', 'Let us save the people of the realm together, Howler!']],
      },
      {
        name: 'Battle of Iron Pass', hanja: '虎牢關', faction: 'dong', max: 5,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 4], ['archer', 2], ['sword', 2]]],
        boss: { c: 'lubu', hp: 1.6, with: [['pike', 2], ['archer', 1]] },
        intro: [['Twinblade', 'The Black Legion is holding Iron Pass. Watch out for arrows!']],
        bossTalk: [['Juggernaut', 'No knight alive can match me, and no horse can match Shadowmane! Who dares stand before me!'], ['Twinblade', 'Unrivaled or not, I cannot back down!']],
        outro: [['Juggernaut', 'Hmph, that\'s enough for today.'], ['Twinblade', 'The pass is open! Allies, advance!']],
      },
      {
        name: 'Bloody Battle of Ashford', hanja: '徐州血戰', faction: 'wei', max: 6,
        waves: [[['sword', 4], ['pike', 3]], [['archer', 3], ['sword', 3], ['pike', 2]], [['pike', 4], ['archer', 3]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Twinblade', 'The Royal Army is marching on Ashford. We cannot retreat!']],
        bossTalk: [['Tactician', 'Twinblade, the only heroes in this realm are you and I. Come serve under me!'], ['Twinblade', 'I cannot follow a path of conquest that abandons the people!']],
        outro: [['Tactician', 'Hmph, I\'ll withdraw today. Next time will be different.'], ['Twinblade', 'With benevolence, I will set the world right!']],
      },
    ],
  },
  guanyu: {
    title: 'The Path of Loyalty', hanja: '忠義之道', stages: [
      {
        name: 'Raven Pass', hanja: '汜水關', faction: 'dong', max: 4,
        waves: [[['sword', 4], ['pike', 2]], [['pike', 3], ['archer', 2], ['sword', 2]]],
        boss: { c: 'elite', name: 'Sir Garrick', hanja: '華雄', hp: 1.6, with: [['sword', 2]] },
        intro: [['Reaver', 'I\'ll be back before the wine cools.']],
        bossTalk: [['Sir Garrick', 'A nameless archer dares to face me!'], ['Reaver', 'My war glaive will answer you.']],
        outro: [['Reaver', 'The wine is still warm.']],
      },
      {
        name: 'Battle of Whitehorse', hanja: '白馬', faction: 'yuan', max: 5,
        waves: [[['sword', 3], ['archer', 3]], [['pike', 4], ['sword', 3]]],
        boss: { c: 'elite', name: 'Baron Voss', hanja: '顔良', hp: 1.8, with: [['pike', 2], ['archer', 1]] },
        intro: [['Reaver', 'The Golden Host\'s fierce Baron Voss has besieged Whitehorse. I\'ll cut him down in one stroke.']],
        bossTalk: [['Baron Voss', 'Who dares block my way!']],
        outro: [['Reaver', 'With this, my debt to Tactician is repaid.']],
      },
      {
        name: 'Breaking the Five Passes', hanja: '五關斬將', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 2]], [['archer', 4], ['sword', 3]], [['sword', 3], ['pike', 3], ['archer', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Reaver', 'On the road back to my brother, not even five passes will stop me.']],
        bossTalk: [['Tactician', 'Reaver, will you truly leave? Then prove it with your blade!'], ['Reaver', 'I won\'t forget your kindness, my lord. But I cannot betray my oath!']],
        outro: [['Tactician', '...Go. I cannot stop a man as righteous as you.'], ['Reaver', 'Brother, I\'m on my way!']],
      },
    ],
  },
  zhangfei: {
    title: 'The Path of the Hero', hanja: '豪傑之道', stages: [
      {
        name: 'Elmfield Meadows', hanja: '涿縣', faction: 'yellow', max: 4,
        waves: [[['sword', 5]], [['pike', 3], ['sword', 3]]],
        boss: { c: 'guanyu', hp: 1.7, with: [['sword', 2]] },
        intro: [['Howler', 'Bandit scum! The great Howler will take you on!']],
        bossTalk: [['Reaver', 'A man who relies on brute strength alone. Shall we test each other?'], ['Howler', 'Fine! Brace yourself, long-beard!']],
        outro: [['Reaver', 'What tremendous strength. Will you come with me to brother Twinblade?'], ['Howler', 'Haha! Fine, from today we\'re brothers!']],
      },
      {
        name: 'Defense of Ashford Castle', hanja: '徐州城', faction: 'yuan', max: 5,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 3], ['archer', 3], ['sword', 2]]],
        boss: { c: 'elite', name: 'Sir Aldric', hanja: '文醜', hp: 1.8, with: [['sword', 2], ['archer', 1]] },
        intro: [['Howler', 'I was told to hold this castle, so not one of you gets in!']],
        bossTalk: [['Sir Aldric', 'So you\'re the one called Howler!'], ['Howler', 'That\'s right, I am Howler!']],
        outro: [['Howler', 'Hahaha! Who\'s next!']],
      },
      {
        name: 'Stonebridge', hanja: '長坂橋', faction: 'wei', max: 6,
        waves: [[['sword', 4], ['pike', 3]], [['pike', 4], ['archer', 3]], [['sword', 4], ['archer', 3], ['pike', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['pike', 2], ['archer', 2]] },
        intro: [['Howler', 'I am Howler of the North! Who will fight me to the death!']],
        bossTalk: [['Tactician', 'That roar... it\'s Howler. I\'ll face him myself!']],
        outro: [['Tactician', 'Fall back! It may be one of Howler\'s traps!'], ['Howler', 'Hahaha! Tactician is turning tail!']],
      },
    ],
  },
  caocao: {
    title: 'The Path of the Conqueror', hanja: '霸王之道', stages: [
      {
        name: 'Thornwood Purge', hanja: '潁川', faction: 'yellow', max: 4,
        waves: [[['sword', 4], ['pike', 2]], [['sword', 3], ['pike', 2], ['archer', 2]]],
        boss: { c: 'elite', name: 'Bandit King', hanja: '張角', hp: 1.6, with: [['sword', 2]] },
        intro: [['Tactician', 'I am the one who will end this age of chaos. Sweep away the bandits first!']],
        bossTalk: [['Bandit King', 'The old kingdom is already dead!'], ['Tactician', 'I decide the will of heaven.']],
        outro: [['Tactician', 'A schemer for an age of chaos... a fine title.']],
      },
      {
        name: 'Assault on Ashford', hanja: '徐州攻略', faction: 'shu', max: 5,
        waves: [[['sword', 4], ['pike', 2]], [['archer', 3], ['pike', 3], ['sword', 2]]],
        boss: { c: 'zhangfei', hp: 1.9, with: [['sword', 2], ['archer', 1]] },
        intro: [['Tactician', 'Twinblade has taken Ashford. I won\'t give him a chance.']],
        bossTalk: [['Howler', 'Tactician, you dog! You dare set foot in my brother\'s castle!'], ['Tactician', 'How brave. Won\'t you put that bravery to use under me?']],
        outro: [['Howler', 'Ugh... next time I\'ll win for sure!'], ['Tactician', 'A general too good for Twinblade.']],
      },
      {
        name: 'Pursuit at Stonebridge', hanja: '長坂追擊', faction: 'shu', max: 6,
        waves: [[['sword', 4], ['pike', 3]], [['archer', 3], ['sword', 4]], [['pike', 4], ['archer', 3], ['sword', 2]]],
        boss: { c: 'zhaoyun', hp: 2.0, with: [['sword', 2], ['pike', 1]] },
        intro: [['Tactician', 'A lone general is riding through Twinblade\'s people, you say?']],
        bossTalk: [['Windlancer', 'I am Windlancer of Highcrest! Clear the way!'], ['Tactician', 'Such a magnificent general... I must make him mine!']],
        outro: [['Tactician', 'He got away. But having seen such a general is enough.']],
      },
    ],
  },
  zhaoyun: {
    title: 'The Path of Devotion', hanja: '忠勇之道', stages: [
      {
        name: 'Battle of Reed River', hanja: '磐河', faction: 'yuan', max: 4,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 3], ['sword', 3]]],
        boss: { c: 'elite', name: 'Sir Aldric', hanja: '文醜', hp: 1.6, with: [['sword', 2]] },
        intro: [['Windlancer', 'I must save Lord Edmund!']],
        bossTalk: [['Sir Aldric', 'How dare you, whelp!'], ['Windlancer', 'Windlancer of Highcrest is here!']],
        outro: [['Windlancer', 'General, are you unharmed!']],
      },
      {
        name: 'Lone Rider at Stonebridge', hanja: '長坂坡', faction: 'wei', max: 6,
        waves: [[['sword', 5], ['pike', 2]], [['pike', 4], ['archer', 3]], [['sword', 4], ['archer', 2], ['pike', 3]]],
        boss: { c: 'elite', name: 'Sir Cedric', hanja: '夏侯恩', hp: 1.7, with: [['pike', 2], ['archer', 1]] },
        intro: [['Windlancer', 'I must find my lord\'s son. I\'ll break through an army of a million if I have to!']],
        bossTalk: [['Sir Cedric', 'Kneel before the Kingsblade!']],
        outro: [['Windlancer', 'I\'ve found the young prince! Now we head back!']],
      },
      {
        name: 'Escape from Stonebridge', hanja: '七進七出', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 3]], [['archer', 4], ['sword', 4]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Windlancer', 'With the young prince in my arms... I will make it back to my lord!']],
        bossTalk: [['Tactician', 'Your reputation is well earned! I\'ll test you myself!'], ['Windlancer', 'No one can block this road!']],
        outro: [['Tactician', 'Seven charges in and out... to think Twinblade has such a general.'], ['Windlancer', 'My lord! The young prince is safe!']],
      },
    ],
  },
  huangzhong: {
    title: 'The Path of the Veteran', hanja: '老將之道', stages: [
      {
        name: 'March on the Highlands', hanja: '漢中', faction: 'wei', max: 4,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 3], ['archer', 3]]],
        boss: { c: 'elite', name: 'Captain Rolf', hanja: '張郃', hp: 1.7, with: [['pike', 2], ['archer', 1]] },
        intro: [['Deadeye', 'I\'ll show you this old man can still draw a bow!']],
        bossTalk: [['Captain Rolf', 'A white-haired old general dares!'], ['Deadeye', 'I never miss. Take this!']],
        outro: [['Deadeye', 'Age is just a number. Next!']],
      },
      {
        name: 'Mount Draken', hanja: '定軍山', faction: 'wei', max: 5,
        waves: [[['sword', 4], ['pike', 2]], [['archer', 3], ['pike', 3], ['sword', 2]], [['pike', 4], ['archer', 2]]],
        boss: { c: 'elite', name: 'Lord Hadrian', hanja: '夏侯淵', hp: 1.85, with: [['sword', 2], ['archer', 1]] },
        intro: [['Deadeye', 'Lord Hadrian of Mount Draken... today I take your head and open the way to the Highlands!']],
        bossTalk: [['Lord Hadrian', 'An old relic stands before me!'], ['Deadeye', 'One arrow is enough!']],
        outro: [['Deadeye', 'Mount Draken is ours. My lord\'s great cause draws near!']],
      },
      {
        name: 'Showdown at the Grey River', hanja: '漢水', faction: 'wei', max: 6,
        waves: [[['pike', 4], ['sword', 3]], [['archer', 4], ['sword', 3]], [['sword', 4], ['pike', 3], ['archer', 2]]],
        boss: { c: 'caocao', hp: 2.2, with: [['sword', 2], ['archer', 2]] },
        intro: [['Deadeye', 'The Royal Army blocks the Grey River. This bow will open the way!']],
        bossTalk: [['Tactician', 'Vigorous indeed for your age. I\'ll test you myself!'], ['Deadeye', 'For my lord, I will not back down!']],
        outro: [['Tactician', 'That bow... the finest archer in the realm.'], ['Deadeye', 'Let it be known the old general isn\'t finished yet!']],
      },
    ],
  },
  lubu: {
    title: 'The Path of the Unrivaled', hanja: '無雙之道', stages: [
      {
        name: 'Three Heroes at Iron Pass', hanja: '虎牢關', faction: 'yuan', max: 5,
        waves: [[['sword', 4], ['pike', 2]], [['pike', 3], ['archer', 2], ['sword', 3]]],
        boss: { c: 'zhangfei', hp: 1.8, with: [['sword', 2]] },
        intro: [['Juggernaut', 'A mere alliance changes nothing. Taste my halberd!']],
        bossTalk: [['Howler', 'You oath-breaking cur! Howler will take you on!'], ['Juggernaut', 'What a noisy one. Come at me!']],
        outro: [['Howler', 'Ugh... I can\'t fall before my brothers get here!'], ['Juggernaut', 'No one under heaven can match me!']],
      },
      {
        name: 'Seizing Ashford', hanja: '徐州', faction: 'shu', max: 5,
        waves: [[['sword', 4], ['archer', 2]], [['pike', 4], ['sword', 3]], [['archer', 3], ['pike', 3], ['sword', 2]]],
        boss: { c: 'liubei', hp: 1.9, with: [['sword', 2], ['archer', 1]] },
        intro: [['Juggernaut', 'Twinblade has left the castle unguarded. Ashford is mine!']],
        bossTalk: [['Twinblade', 'You repay kindness with betrayal, Juggernaut!'], ['Juggernaut', 'What use is kindness in an age of chaos!']],
        outro: [['Twinblade', '...I withdraw today, but the people will never follow you.'], ['Juggernaut', 'Ashford is mine now!']],
      },
      {
        name: 'Showdown at Blackmoor Keep', hanja: '下邳', faction: 'wei', max: 6,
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
  const hc = $('handicap').checked;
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
const JOURNEY_THEMES = [
  { id: 'dusk', title: 'Dusk Fields', hanja: '黃昏', sky: ['#efe7d0', '#e0c9a0'], sun: [0.78, 130, 50, 'rgba(214,150,52,0.5)'], ground: ['#cfc3a0', '#d6c9a6', '#bca97c'], mark: ['天', '下', '路', '上'] },
  { id: 'gate', title: 'Castle Gate', hanja: '城門', sky: ['#e8e0cc', '#c8bda0'], sun: [0.22, 105, 38, 'rgba(120,90,60,0.4)'], ground: ['#c4b896', '#bbae88', '#a89870'], mark: ['城', '門', '前', '夜'] },
  { id: 'market', title: 'Marketplace', hanja: '市井', sky: ['#f0e6d0', '#e2d2b0'], sun: [0.86, 95, 42, 'rgba(200,120,40,0.42)'], ground: ['#d2c4a0', '#c8b890', '#b5a478'], mark: ['市', '井', '喧', '囂'] },
  { id: 'night', title: 'Night Battle', hanja: '夜戰', sky: ['#d8d0c0', '#b0a898'], sun: [0.55, 78, 30, 'rgba(70,55,90,0.4)'], ground: ['#b8ac90', '#a89c80', '#968870'], mark: ['夜', '戰', '不', '休'] },
];
let bgThemeId = 'dusk';
const bgThemeCanvases = Object.create(null);
let paperGrain = null;

function startSurvival(charId) {
  const hc = $('handicap').checked;
  game = {
    mode: 'story', me: 0, code: '', handicap: hc,
    players: [], phase: PHASE.FIGHT, pt: 0, round: 1, frame: 0, hitstop: 0, winner: -1,
    inputs: [newInput()], pending: [], lastF: -1, seen: new Set(), ai: null, lastRecv: performance.now(),
    projs: [], items: [],
    story: {
      survival: true, c: charId, idx: 0, st: { name: 'Survival', hanja: '無雙', faction: 'yellow', max: 4, waves: [] },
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
  const e = spawnEnemy(b.c, { isBoss: true, bossName: b.name, bossHanja: b.hanja, dmgMul: STORY_BOSS_DMG });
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
  return { name: p.bossName || ch.name, hanja: p.bossHanja || ch.hanja };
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
  game.projs.push({
    kind: 'arrow', x: p.x + p.f * 34, y: p.y - 96, z: p.z || 0,
    vx: p.f * spd, vy, owner: p, dmg, life,
  });
  emit({ k: 'shoot', p: p.idx });
}

function tossJar(p, o) {
  if (!game.projs) return;
  game.projs.push({ kind: 'jar', x: p.x + p.f * 20, y: p.y - 112, z: p.z || 0, vx: p.f * o.vx, vy: o.vy, owner: p, dmg: o.dmg, life: 140, lv: 'o' });
  emit({ k: 'toss', p: p.idx });
}

function spawnWave(p, W2) {
  if (!game.projs) return;
  game.projs.push({ kind: 'wave', x: p.x + p.f * 46, y: p.y - 64, z: p.z || 0, vx: p.f * W2.speed, vy: 0, owner: p, dmg: W2.dmg, life: W2.life, hit: new Set(), lv: p.mv === 'n' ? 'h' : 'm' });
  emit({ k: 'wavefx', p: p.idx });
}

const isFoe = (a, b) => (game.mode === 'story' ? (a.idx === 0) !== (b.idx === 0) : a !== b);

function activeCutSegs(t) {
  if (t.af < 0 || t.st !== ST.ATK) return null;
  const active = moveOf(t).hits.filter(h => t.af >= h.from && t.af <= h.to);
  if (!active.length) return null;
  const pose = computePose(t, 0);
  return active.map(h => bladeSeg(t, pose, h.arm));
}

/* 화살은 첫 대상에 맞으면 사라지고 무기로 쳐낼 수 있다. 검기는 관통하며 대상마다 한 번씩 맞힌다. */
function updateProjs() {
  const g = game;
  if (!g.projs || !g.projs.length) return;
  for (const a of g.projs) {
    a.x += a.vx; a.y += a.vy; a.life--;
    if (a.kind === 'arrow') a.vy += 0.03;
    if (a.kind === 'jar') a.vy += 0.36;
    const targets = g.players.filter(t => t !== a.owner && t.st !== ST.KO && !t.gone && isFoe(a.owner, t));
    for (const t of targets) {
      if (a.dead) break;
      if (a.kind !== 'wave') {
        const cut = activeCutSegs(t);
        if (cut && cut.some(s => distToSeg(a.x, a.y, s) < s.r + 8)) {
          a.dead = true;
          emit({ k: 'deflect', x: r1(a.x), y: r1(a.y) });
          if (a.kind === 'jar') emit({ k: 'shatter', x: r1(a.x), y: r1(a.y) });
          break;
        }
      }
      if (t.inv > 0 || (a.hit && a.hit.has(t.idx))) continue;
      if (a.lv === 'h' && t.cr && t.g) continue; /* a high sword wave passes over a crouching fighter */
      if (Math.abs((a.z || 0) - (t.z || 0)) > Z_HIT) continue;
      const hb = hurtbox(t), pad = a.kind === 'wave' ? 16 : a.kind === 'jar' ? 12 : 4;
      if (a.x < hb.x0 - pad || a.x > hb.x1 + pad || a.y < hb.y0 - pad || a.y > hb.y1) continue;
      const h = { dmg: a.dmg, kb: a.kind === 'wave' ? 7 : a.kind === 'jar' ? 6 : 3, up: 2 };
      const pt = { x: a.x, y: a.y };
      const fromFront = t.f === (a.vx < 0 ? 1 : -1);
      const guarding = !t.noGuard && t.g && t.af < 0 && t.df <= 0 && t.hit <= 0 && fromFront && (t.st === ST.BLOCK || t.backT > 0);
      if (guarding && a.kind === 'jar' && t.cr) damage(a.owner, t, { ...h, mix: 'o' }, pt); /* a lobbed jar comes down from above: block it standing */
      else if (guarding) {
        if (a.kind === 'arrow') { t.gd -= 8; emit({ k: 'block', x: r1(a.x), y: r1(a.y), d: 0, t: t.idx }); }
        else block(a.owner, t, h, pt);
      } else {
        damage(a.owner, t, h, pt);
      }
      if (a.kind === 'wave') a.hit.add(t.idx);
      else { a.dead = true; if (a.kind === 'jar') emit({ k: 'shatter', x: r1(a.x), y: r1(a.y) }); }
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

function natText(r, who = 'Your') {
  if (!r || r.kind === 'unknown') return '';
  const v6 = r.v6 ? ' · IPv6 supported' : '';
  if (r.kind === 'open') return `${who} network: direct connection likely${v6}`;
  if (r.kind === 'symmetric') return `${who} network: direct connection unlikely (outside port keeps changing)${v6}`;
  return `${who} network: direct connection unlikely (UDP is blocked)${v6}`;
}

function p2pFailMsg(mine, theirs) {
  if (isBadNat(mine) && isBadNat(theirs)) return 'Both devices are on networks that make a direct connection difficult. Connect one device to the other\'s hotspot, or try the same Wi-Fi.';
  if (isBadNat(mine)) return 'This device\'s network is blocking direct connections. Switch to Wi-Fi or connect to the other device\'s hotspot.';
  if (isBadNat(theirs)) return 'The other device\'s network is blocking direct connections. Ask them to switch to Wi-Fi or connect to this device\'s hotspot.';
  return 'The devices could not connect directly. Have one side switch to Wi-Fi, or connect one device to the other\'s hotspot.';
}

function startNatProbe() {
  net.nat = null;
  netInfo('Checking your network...');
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
    const l = byId[pair.localCandidateId] || {}, r = byId[pair.remoteCandidateId] || {};
    const types = [l.candidateType, r.candidateType];
    const v6 = String(l.address || l.ip || '').includes(':');
    let path;
    if (types.includes('relay')) path = 'relay server';
    else if (types.every(t => t === 'host')) path = v6 ? 'IPv6 direct' : 'same-network direct';
    else path = 'hole-punched direct' + (v6 ? ' · IPv6' : '');
    const rtt = pair.currentRoundTripTime;
    game.link = `Link: ${path}${rtt != null ? ` · ${Math.round(rtt * 1000)}ms` : ''}`;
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
    if (msg.t === 's' && dc && dc.bufferedAmount > 65536) return;
    c.send(msg);
  } catch (e) { /* 연결 종료 중 */ }
}

function netClose() {
  clearTimeout(net.joinTimer);
  clearInterval(net.linkTimer);
  if (net.conn) { try { net.conn.send({ t: 'bye' }); } catch (e) { /* ignore */ } try { net.conn.close(); } catch (e) { /* ignore */ } }
  if (net.peer) { try { net.peer.destroy(); } catch (e) { /* ignore */ } }
  net.peer = null; net.conn = null; net.role = null;
}

function peerAvailable() {
  if (typeof Peer === 'undefined') {
    menuMsg('Could not load PeerJS. Check your internet connection. (Practice mode still works)');
    return false;
  }
  return true;
}

function hostRoom(retry) {
  if (!peerAvailable()) return;
  if (!retry) net.hostTries = 0;
  const code = genCode();
  net.role = 'host'; net.code = code;
  showLobby('Create Room', code, 'Connecting to server...', false);
  startNatProbe();
  const peer = new Peer(PEER_PREFIX + code, { debug: 1, config: { iceServers: ICE_SERVERS } });
  net.peer = peer;
  const waitingMsg = 'Share the room code with your friend. Waiting for opponent...';
  peer.on('open', () => {
    if (net.peer !== peer) return;
    lobbyMsg(waitingMsg);
    $('copyBtn').classList.remove('hidden');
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
    lobbyMsg('Opponent is joining... connecting the devices directly.');
    if (theirs) netInfo([natText(net.nat), natText({ kind: theirs, v6: !!conn.metadata.v6 }, 'Opponent')].filter(Boolean).join('\n'));
    conn.on('data', onHostData);
    const lost = (msg, lobbyText) => {
      if (net.conn !== conn) return;
      if (game) { onDisconnect(msg); return; }
      net.conn = null;
      try { conn.close(); } catch (e) { /* ignore */ }
      lobbyMsg(lobbyText);
    };
    conn.on('close', () => lost('Opponent left.', 'Opponent disconnected. The room is still open, so they can rejoin.'));
    conn.on('error', err => lost('A connection error occurred.',
      err && err.type === 'negotiation-failed'
        ? p2pFailMsg(net.nat && net.nat.kind, theirs) + ' The room is still open.'
        : 'A connection error occurred. The room is still open, so they can rejoin.'));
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
    showScreen('menu');
    menuMsg('Could not create the room: ' + (err.type || err.message));
  });
}

function onHostData(d) {
  if (!d || typeof d !== 'object') return;
  if (game) game.lastRecv = performance.now();
  switch (d.t) {
    case 'hello': {
      const clientChar = CHAR[d.c] ? d.c : CHARACTERS[0].id;
      const handicap = $('handicap').checked;
      if (!game) {
        createGame({ mode: 'host', me: 0, chars: [selectedChar, clientChar], handicap, code: net.code });
        enterGame();
      }
      netSend({ t: 'init', chars: [game.players[0].c, game.players[1].c], handicap: game.handicap });
      break;
    }
    case 'i':
      if (game) {
        const inp = game.inputs[1];
        inp.l = !!d.l; inp.r = !!d.r; inp.f = !!d.f; inp.b = !!d.b; inp.j = !!d.j; inp.a = !!d.a; inp.d = !!d.d; inp.s = !!d.s; inp.u = !!d.u;
        inp.jc = d.jc | 0; inp.ac = d.ac | 0; inp.dc = d.dc | 0; inp.sc = d.sc | 0; inp.uc = d.uc | 0; inp.g = !!d.g; inp.gc = d.gc | 0; inp.dx = Math.sign(d.dx | 0);
      }
      break;
    case 'bye':
      if (game) onDisconnect('Opponent left.');
      else { net.conn = null; lobbyMsg('Opponent cancelled. Still waiting...'); }
      break;
  }
}

function joinRoom() {
  if (!peerAvailable()) return;
  const code = $('codeInput').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) { menuMsg('Enter the 4-character room code.'); return; }
  net.role = 'client'; net.code = code;
  showLobby('Join Room', code, 'Connecting to server...', false);
  const natReady = startNatProbe();
  const peer = new Peer({ debug: 1, config: { iceServers: ICE_SERVERS } });
  net.peer = peer;
  const fail = msg => {
    if (net.peer !== peer || game) return;
    netClose();
    showScreen('menu');
    menuMsg(msg);
  };
  peer.on('open', async () => {
    if (net.peer !== peer) return;
    lobbyMsg('Looking for the room...');
    const nat = await Promise.race([natReady, new Promise(r => setTimeout(() => r(null), 2500))]);
    if (net.peer !== peer) return;
    const conn = peer.connect(PEER_PREFIX + code, {
      reliable: false, serialization: 'json',
      metadata: nat ? { nat: nat.kind, v6: nat.v6 } : {},
    });
    net.conn = conn;
    conn.on('iceStateChanged', st => {
      if (!game && net.conn === conn && st === 'checking') lobbyMsg('Room found! Connecting the devices directly...');
    });
    conn.on('open', () => {
      lobbyMsg('Connected! Exchanging character info...');
      conn.send({ t: 'hello', c: selectedChar, v: 1 });
    });
    conn.on('data', onClientData);
    conn.on('close', () => { if (net.conn === conn) { if (game) onDisconnect('Lost connection to the host.'); else fail('Connection lost. Press [Join] again.'); } });
    conn.on('error', err => fail(err && err.type === 'negotiation-failed' ? p2pFailMsg(net.nat && net.nat.kind) : 'A connection error occurred. Press [Join] again.'));
  });
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') fail('Room not found. Check the code.');
    else fail('Connection error: ' + (err.type || err.message));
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
        createGame({ mode: 'client', me: 1, chars: d.chars, handicap: d.handicap, code: net.code });
        enterGame();
      }
      break;
    case 's':
      if (game) applyState(d);
      break;
    case 'full':
      netClose(); showScreen('menu'); menuMsg('That room is already in a match.');
      break;
    case 'bye':
      onDisconnect('The host left.');
      break;
  }
}

function packPlayer(p) {
  return [r1(p.x), r1(p.y), r1(p.z || 0), r2(p.vx), r2(p.vy), r2(p.vz || 0), p.f, r1(p.hp), p.st, p.af, p.an, p.df, p.inv > 0 ? 1 : 0, p.fl, p.wins, p.g ? 1 : 0, p.kt,
    Math.max(0, MOVE_CODES.indexOf(p.mv)), Math.round(p.mp), Math.round(p.gd), p.dz,
    Math.round(p.drunk || 0), p.drunkRage > 0 ? 1 : 0, p.gp | 0, p.gt | 0, p.cr ? 1 : 0, p.fin ? 1 : 0, p.ex ? 1 : 0];
}

function unpackPlayer(p, a) {
  let mv, drunkOn;
  [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.f, p.hp, p.st, p.af, p.an, p.df, p.inv, p.fl, p.wins, p.g, p.kt, mv, p.mp, p.gd, p.dz, p.drunk, drunkOn, p.gp, p.gt, p.cr, p.fin, p.ex] = a;
  p.ex = p.ex | 0; p.gp = p.gp | 0; p.gt = p.gt | 0; p.cr = p.cr | 0; p.fin = p.fin | 0;
  p.g = !!p.g;
  p.mv = MOVE_CODES[mv] || 'n';
  p.drunk = p.drunk || 0;
  if (drunkOn) p.drunkRage = Math.max(p.drunkRage || 0, 1);
  else p.drunkRage = 0;
}

function broadcastState() {
  const g = game;
  const pj = g.projs.map(a => [a.kind === 'wave' ? 1 : a.kind === 'jar' ? 2 : 0, r1(a.x), r1(a.y), r2(a.vx), r2(a.vy), a.owner.idx, a.life]);
  netSend({ t: 's', f: g.frame, ph: g.phase, pt: g.pt, rd: g.round, w: g.winner, p: g.players.map(packPlayer), e: g.pending, pj });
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
  d.p.forEach((a, i) => unpackPlayer(g.players[i], a));
  g.projs = (d.pj || []).map(([k, x, y, vx, vy, o, life]) => ({ kind: k === 2 ? 'jar' : k ? 'wave' : 'arrow', x, y, vx, vy, owner: g.players[o] || g.players[0], life }));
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
const padHeld = noKeys(), keyHeld = noKeys(), mouseHeld = noKeys();
let padRects = [];

function pressCounter(k) {
  if (k === 'j') localInput.jc++;
  else if (k === 'a') localInput.ac++;
  else if (k === 'd') localInput.dc++;
  else if (k === 's') localInput.sc++;
  else if (k === 'u') localInput.uc++;
  else if (k === 'g') localInput.gc++;
}

function refreshInput() {
  for (const k of KEYS) {
    const held = padHeld[k] || keyHeld[k] || mouseHeld[k];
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
  held.b = stickAxis.y > dead;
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
  /* Laptop-friendly layout: the four actions sit in one order (Weapon, Strike, Dash, Special) on J K L I for WASD players
   * and Z X C V for arrow-key players. No modifier keys: on a Mac, Cmd/Ctrl/Option trigger system shortcuts. */
  KeyJ: 'a', KeyZ: 'a', KeyK: 'u', KeyX: 'u',
  KeyI: 's', KeyV: 's', /* dash has no key: double-tap left or right */
  KeyU: 'g', KeyB: 'g',
};

window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyH') { showHitbox = !showHitbox; $('hitboxOpt').checked = showHitbox; return; }
  if (game && game.story && game.story.talk && !e.repeat && ['Enter', 'Space', 'KeyJ', 'KeyZ'].includes(e.code)) {
    e.preventDefault(); advanceTalk(); return;
  }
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
  const k = KEYMAP[e.code];
  if (!k) return;
  keyHeld[k] = false;
  refreshInput();
});
window.addEventListener('blur', () => {
  for (const k of KEYS) { keyHeld[k] = false; padHeld[k] = false; mouseHeld[k] = false; }
  refreshInput();
});

/* ----------------------------- 효과음 (Web Audio 합성) ----------------------------- */
const Sound = {
  ctx: null, noiseBuf: null, enabled: true,
  init() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { this.ctx = null; }
  },
  ok() { return this.enabled && this.ctx && this.ctx.state === 'running'; },
  noise(dur, f0, f1, q, gain) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },
  tone(f0, f1, dur, type, gain) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  swing(heavy) { this.noise(heavy ? 0.28 : 0.13, heavy ? 600 : 1200, heavy ? 2400 : 4200, 0.9, heavy ? 0.35 : 0.22); },
  hit(heavy) {
    this.noise(heavy ? 0.22 : 0.12, heavy ? 900 : 1800, 300, 1.2, 0.6);
    this.tone(heavy ? 120 : 190, 40, heavy ? 0.28 : 0.16, 'sine', 0.55);
  },
  dash() { this.noise(0.16, 500, 2000, 0.7, 0.18); },
  ko() { this.tone(110, 98, 1.8, 'triangle', 0.5); this.tone(166, 150, 1.4, 'sine', 0.25); this.noise(0.5, 400, 120, 0.6, 0.4); },
  block() { this.tone(1400, 900, 0.12, 'square', 0.08); this.noise(0.08, 5000, 3000, 2, 0.3); },
  parry() { this.tone(1800, 2400, 0.25, 'triangle', 0.3); this.tone(2700, 2700, 0.35, 'sine', 0.15); },
  gbreak() { this.noise(0.4, 2000, 200, 0.8, 0.6); this.tone(300, 80, 0.4, 'square', 0.15); },
  roar() { this.noise(0.8, 320, 110, 0.5, 0.8); this.tone(95, 60, 0.8, 'sawtooth', 0.22); },
  special() { this.tone(220, 440, 0.45, 'triangle', 0.3); this.tone(330, 660, 0.45, 'sine', 0.15); },
  counter() { this.tone(600, 1300, 0.15, 'square', 0.12); },
  grab() { this.noise(0.1, 400, 1200, 1, 0.35); this.tone(150, 80, 0.14, 'sine', 0.4); },
};

/* ----------------------------- 이펙트 ----------------------------- */
const fx = { parts: [], slashes: [], texts: [], rings: [], bursts: [], streaks: [], cutin: null, shake: 0, flash: 0, zoom: 0, zx: W / 2, zy: H / 2, stains: [], combo: null, slow: 0, koT: -1, cine: 0, bars: 0, exec: 0 };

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

function handleEvent(ev) {
  switch (ev.k) {
    case 'sw':
      if (ev.kick) Sound.noise(0.1, 700, 1600, 0.8, 0.2);
      else Sound.swing(ev.c === 'guanyu' || isFei(ev.c));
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
      if (ev.w) popText(ev.x, ev.y - 20, `-${ev.d} shaft`, 18, '#6b625a');
      else popText(ev.x, ev.y - 20, (ev.a ? '' : '-') + ev.d, ev.fin ? 38 : ev.hv ? 34 : 24, RED);
      if (ev.m) popText(ev.x, ev.y - 50, ev.m === 'l' ? 'Low!' : 'Overhead!', 20, '#6a2c8f', 46);
      fx.shake = Math.max(fx.shake, ev.fin ? 10 : ev.g ? 3 : ev.hv ? 12 : 5);
      if (ev.hv && !ev.g) fx.flash = 0.35;
      if (game && ev.t === game.me && navigator.vibrate) { try { navigator.vibrate(ev.hv ? 60 : 25); } catch (e) { /* ignore */ } }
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
    case 'wavefx':
      Sound.swing(true);
      Sound.tone(900, 300, 0.25, 'sine', 0.12);
      break;
    case 'land':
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
      popText(ev.x, ev.y - 18, 'Deflected!', 18, '#3d5a80', 34);
      break;
    case 'block':
      Sound.block();
      sparks(ev.x, ev.y, 10, 'rgba(225,230,238,', 4);
      sparks(ev.x, ev.y, 4, 'rgba(232,197,71,', 3);
      popText(ev.x, ev.y - 22, ev.d ? `Block -${ev.d}` : 'Block', 18, '#3d5a80', 36);
      fx.shake = Math.max(fx.shake, 2);
      break;
    case 'parry':
      Sound.parry();
      sparks(ev.x, ev.y, 18, 'rgba(240,200,60,', 6);
      fx.rings.push({ x: ev.x, y: ev.y, r: 8, grow: 4, life: 20, max: 20, col: '232,176,74', w: 4 });
      popText(ev.x, ev.y - 28, 'Parry!', 30, '#c98a12', 60);
      fx.flash = Math.max(fx.flash, 0.25);
      fx.shake = Math.max(fx.shake, 6);
      break;
    case 'gbreak':
      Sound.gbreak();
      popText(ev.x, ev.y, 'Guard Break!', 28, RED, 70);
      sparks(ev.x, ev.y + 60, 20, 'rgba(225,230,238,', 7);
      fx.shake = Math.max(fx.shake, 10);
      break;
    case 'roar':
      Sound.roar();
      for (let i = 0; i < 3; i++) fx.rings.push({ x: ev.x, y: ev.y, r: 10 + i * 30, grow: 9, life: 34, max: 34, col: '168,40,32', w: 6 - i * 1.5 });
      popText(ev.x, ev.y - 30, '喝!', 64, RED, 55);
      fx.shake = Math.max(fx.shake, 14);
      break;
    case 'counter':
      Sound.counter();
      popText(ev.x, ev.y, 'Counter!', 34, '#6a2c8f', 55);
      fx.flash = Math.max(fx.flash, 0.4);
      break;
    case 'sp': {
      Sound.special();
      const sp = CHAR[ev.c].special;
      fx.cutin = { name: sp.name, hanja: sp.hanja, idx: ev.p, life: 55, max: 55 };
      break;
    }
    case 'ko': {
      Sound.ko();
      fx.shake = 20; fx.flash = 0.6;
      fx.slow = Math.round((18 + KO_SLOW * 2) / GAME_SPEED); fx.koT = ev.t; fx.cine = 0;
      /* duels: the loser's body becomes a ragdoll */
      const v = game && !game.story ? game.players[ev.t] : null;
      if (v) v.rag = makeRag(v, ev.vx ?? -v.f * 12, ev.vy ?? -12);
      break;
    }
    case 'duck':
      popText(ev.x, ev.y, 'Ducked', 18, '#3d5a80', 34);
      break;
    case 'feint':
      Sound.noise(0.09, 500, 1100, 0.7, 0.14);
      popText(ev.x, ev.y, 'Feint', 20, INK, 30);
      break;
    case 'toss':
      Sound.noise(0.16, 400, 1400, 0.8, 0.2);
      break;
    case 'shatter':
      Sound.noise(0.18, 2600, 700, 1.4, 0.4);
      sparks(ev.x, ev.y, 12, 'rgba(138,90,43,', 4);
      break;
    case 'winded':
      Sound.tone(260, 120, 0.3, 'triangle', 0.2);
      popText(ev.x, ev.y, 'Winded!', 24, '#d3541c', 60);
      break;
    case 'gtell':
      /* warning that a grab is coming: time to hit them, jump or back off */
      Sound.tone(500, 900, 0.14, 'square', 0.1);
      popText(ev.x, ev.y, '!', 44, RED, 24);
      break;
    case 'grab':
      Sound.grab();
      sparks(ev.x, ev.y, 8, 'rgba(31,26,23,', 4);
      fx.shake = Math.max(fx.shake, 5);
      if (ev.m === 2) { popText(ev.x, ev.y - 44, 'Execution', 36, RED, 40); fx.cine = 130; Sound.special(); }
      else if (ev.m === 1) { popText(ev.x, ev.y - 44, 'Punish!', 30, '#c98a12', 60); fx.cine = 70; }
      else popText(ev.x, ev.y - 34, 'Grab!', 24, INK, 40);
      break;
    case 'tech':
      Sound.parry();
      sparks(ev.x, ev.y, 16, 'rgba(240,200,60,', 6);
      fx.rings.push({ x: ev.x, y: ev.y, r: 8, grow: 4, life: 18, max: 18, col: '61,90,128', w: 4 });
      popText(ev.x, ev.y - 30, 'Break!', 30, '#3d5a80', 55);
      fx.shake = Math.max(fx.shake, 7);
      break;
    case 'wall':
      Sound.hit(true);
      popText(ev.x + (ev.x < W / 2 ? 60 : -60), ev.y - 20, 'Wall Splat!', 28, RED, 70);
      sparks(ev.x, ev.y, 18, 'rgba(120,100,80,', 6);
      fx.shake = Math.max(fx.shake, 13);
      break;
    case 'finish':
      Sound.gbreak();
      fx.flash = Math.max(fx.flash, 0.5); fx.shake = Math.max(fx.shake, 14);
      popText(ev.x, ev.y - 30, 'Beaten!', 34, RED, 90);
      break;
    case 'bam':
      Sound.hit(false);
      impact(ev.x, ev.y, '168,40,32', false);
      sparks(ev.x, ev.y, 10, 'rgba(31,26,23,', 5);
      fx.shake = Math.max(fx.shake, 8);
      break;
    case 'execd':
      Sound.hit(true);
      fx.flash = 0.8;
      impact(ev.x, ev.y, rgbOf((CHAR[ev.c] && CHAR[ev.c].fx) || '#a8322a'), true);
      fx.slashes.push({ x: ev.x, y: ev.y, a: -0.5, len: 140, life: 20, max: 20 });
      for (let i = 0; i < 3; i++) addStains({ x: ev.x + (Math.random() - 0.5) * 50, y: ev.y, d: 20, hv: 1 });
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * TAU, s = 3 + Math.random() * 9;
        fx.parts.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, r: 1.5 + Math.random() * 4, life: 40, max: 40, col: Math.random() < 0.5 ? 'rgba(31,26,23,' : 'rgba(168,40,32,', g: 0.25 });
      }
      fx.exec = 260;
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
  for (const k of Object.keys(bgThemeCanvases)) delete bgThemeCanvases[k];
  paperGrain = null;
  buildBackground();
  cachePadRects();
  sizePreviews();
  if (!$('storyScreen').classList.contains('hidden')) drawStageBosses();
}

function currentTheme() {
  const id = bgThemeId || 'dusk';
  return JOURNEY_THEMES.find(t => t.id === id) || JOURNEY_THEMES[0];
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
  if (!src) {
    src = document.createElement('canvas');
    src.width = canvas.width; src.height = canvas.height;
    paintThemeBackground(src);
    bgThemeCanvases[key] = src;
    const keys = Object.keys(bgThemeCanvases);
    while (keys.length > 8) delete bgThemeCanvases[keys.shift()];
  }
  if (bgCanvas.width !== canvas.width || bgCanvas.height !== canvas.height) {
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
  }
  bgCanvas.getContext('2d').drawImage(src, 0, 0);
}

function preloadJourneyThemes() {
  const prev = bgThemeId;
  for (const t of JOURNEY_THEMES) {
    bgThemeId = t.id;
    buildBackground();
  }
  bgThemeId = prev || JOURNEY_THEMES[0].id;
}

function paintThemeBackground(target) {
  const c = target.getContext('2d');
  const { dpr, scale, ox, oy } = view;
  const th = currentTheme();

  c.setTransform(1, 0, 0, 1, 0, 0);
  const grad = c.createLinearGradient(0, 0, 0, target.height);
  grad.addColorStop(0, th.sky[0]); grad.addColorStop(1, th.sky[1]);
  c.fillStyle = grad; c.fillRect(0, 0, target.width, target.height);

  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  const x0 = -ox / scale - 10, x1 = (view.w - ox) / scale + 10;
  const y1 = (view.h - oy) / scale + 10;

  // 해 / 달 (고정)
  const [sx, sy, sr, scol] = th.sun;
  c.fillStyle = scol;
  c.beginPath(); c.arc(W * sx, sy, sr, 0, Math.PI * 2); c.fill();

  // 고정 산 실루엣 (한 번만 캐시)
  const hills = [
    { base: 305, amp: 95, alpha: 0.11, f: [0.0042, 0.011, 0.027], seed: 1.3 },
    { base: 350, amp: 68, alpha: 0.17, f: [0.0055, 0.014, 0.031], seed: 4.1 },
    { base: 395, amp: 44, alpha: 0.23, f: [0.007, 0.019, 0.043], seed: 7.7 },
  ];
  for (const L of hills) {
    c.fillStyle = `rgba(40,36,32,${L.alpha})`;
    c.beginPath(); c.moveTo(x0, GROUND);
    for (let x = x0; x <= x1; x += 14) {
      const n = Math.sin(x * L.f[0] + L.seed) * 0.55 + Math.sin(x * L.f[1] + L.seed * 2) * 0.3 + Math.sin(x * L.f[2] + L.seed * 3) * 0.15;
      c.lineTo(x, L.base - Math.max(0, n + 0.35) * L.amp);
    }
    c.lineTo(x1, GROUND); c.closePath(); c.fill();
  }

  drawCastle(c, th.sun[0] > 0.5 ? W * 0.2 : W * 0.8, 338, 0.2);

  // 안개
  const mist = c.createLinearGradient(0, 360, 0, GROUND);
  mist.addColorStop(0, 'rgba(239,231,208,0)'); mist.addColorStop(1, 'rgba(239,231,208,0.7)');
  c.fillStyle = mist; c.fillRect(x0, 360, x1 - x0, GROUND - 360);

  // 2.5D 바닥
  const backY = groundSy(Z_MIN) - 8, frontY = groundSy(Z_MAX) + 36;
  const gg = c.createLinearGradient(0, backY, 0, frontY);
  gg.addColorStop(0, th.ground[0]); gg.addColorStop(0.55, th.ground[1]); gg.addColorStop(1, th.ground[2]);
  c.fillStyle = gg;
  c.beginPath();
  c.moveTo(x0, backY); c.lineTo(x1, backY); c.lineTo(x1, Math.max(frontY, y1)); c.lineTo(x0, Math.max(frontY, y1));
  c.closePath(); c.fill();

  c.strokeStyle = 'rgba(31,26,23,0.12)'; c.lineWidth = 1.5;
  for (let z = Z_MIN; z <= Z_MAX; z += 28) {
    const gy = groundSy(z);
    c.beginPath(); c.moveTo(x0, gy); c.lineTo(x1, gy); c.stroke();
  }

  c.fillStyle = INK;
  c.beginPath();
  c.moveTo(x0, GROUND - 2);
  for (let x = x0; x <= x1; x += 5) c.lineTo(x, GROUND - 1.5 - Math.abs(Math.sin(x * 0.031) * Math.sin(x * 0.007)) * 2.5);
  for (let x = x1; x >= x0; x -= 5) c.lineTo(x, GROUND + 2 + Math.abs(Math.sin(x * 0.023 + 1)) * 3);
  c.closePath(); c.fill();

  c.save();
  c.fillStyle = 'rgba(31,26,23,0.13)';
  c.font = `900 44px ${SERIF}`; c.textAlign = 'center';
  c.restore();

  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(ensurePaperGrain(), 0, 0);
}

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

  switch (type) {
    case 'twin': {
      strokeLine(c, -7, 0, 0, 0, '#5a3a22', 3.4);
      strokeLine(c, 0, -4.5, 0, 4.5, '#c9a227', 3);
      c.beginPath(); c.moveTo(1.5, -2.4); c.lineTo(30, -2); c.lineTo(36.5, 0); c.lineTo(30, 2); c.lineTo(1.5, 2.4); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1; c.stroke();
      break;
    }
    case 'glaive': {
      strokeLine(c, -46, 0, 64, 0, '#5a2b1a', 3.6);
      c.fillStyle = '#c9a227';
      c.beginPath(); c.moveTo(-46, -2); c.lineTo(-54, 0); c.lineTo(-46, 2); c.closePath(); c.fill();
      tassel(c, 60, now, '#b22222', 14);
      c.beginPath();
      c.moveTo(62, -3);
      c.quadraticCurveTo(84, -9, 105, -6);
      c.lineTo(99, -1);
      c.quadraticCurveTo(98, 16, 68, 15);
      c.lineTo(62, 4);
      c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke();
      c.beginPath(); c.moveTo(80, -7); c.lineTo(84, -13); c.lineTo(88, -7.5); c.fillStyle = '#c3c9d0'; c.fill(); c.stroke();
      c.strokeStyle = '#2f8a4d'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(66, 4); c.bezierCurveTo(72, -2, 78, 10, 84, 4); c.bezierCurveTo(88, 0, 90, 6, 92, 3); c.stroke();
      c.fillStyle = '#2f8a4d';
      c.beginPath(); c.ellipse(62, 0, 4, 5.5, 0, 0, Math.PI * 2); c.fill();
      break;
    }
    case 'serpent': {
      strokeLine(c, -52, 0, 78, 0, '#1c1c1c', 3.6);
      tassel(c, 74, now, '#c0392b', 13);
      c.fillStyle = '#c9a227'; c.fillRect(74, -3, 4.5, 6);
      const top = [], bot = [];
      const L = 32, x0 = 78;
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, x = x0 + t * L;
        const cy = Math.sin(t * Math.PI * 3) * 3.6 * (1 - t * 0.4);
        const hw = 3.6 * (1 - t) + 0.3;
        top.push([x, cy - hw]); bot.push([x, cy + hw]);
      }
      c.beginPath(); c.moveTo(top[0][0], top[0][1]);
      for (const [x, y] of top) c.lineTo(x, y);
      c.lineTo(x0 + L + 2, 0);
      for (let i = bot.length - 1; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]);
      c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      break;
    }
    case 'sevenstar': {
      strokeLine(c, -9, 0, 0, 0, '#3a1f4a', 4);
      c.strokeStyle = '#c9a227'; c.lineWidth = 1.8;
      c.beginPath(); c.arc(-11.5, 0, 2.6, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#c9a227';
      c.beginPath(); c.ellipse(0.5, 0, 2.8, 7.5, 0, 0, Math.PI * 2); c.fill();
      c.beginPath();
      c.moveTo(2, -3.8); c.lineTo(50, -3.8);
      c.quadraticCurveTo(57, -3.4, 60, -1);
      c.quadraticCurveTo(57, 6.5, 46, 6.5);
      c.lineTo(2, 4.8); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
      strokeLine(c, 4, -1.5, 48, -1.5, 'rgba(255,255,255,0.8)', 0.9);
      c.fillStyle = '#e8c547';
      for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(8 + i * 6, 1.4, 1.25, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case 'spear': {
      strokeLine(c, -44, 0, 70, 0, '#6b5636', 3.2);
      tassel(c, 66, now, '#d33b2f', 12);
      c.beginPath(); c.moveTo(68, 0); c.lineTo(75, -3.8); c.lineTo(98, 0); c.lineTo(75, 3.8); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      c.beginPath(); c.moveTo(72, -2); c.quadraticCurveTo(70, -8, 66, -12); c.lineTo(78, -3); c.closePath();
      c.moveTo(72, 2); c.quadraticCurveTo(70, 8, 66, 12); c.lineTo(78, 3); c.closePath();
      c.fill(); c.stroke();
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
      strokeLine(c, -48, 0, 76, 0, '#4a1c14', 3.6);
      c.fillStyle = '#c9a227';
      c.beginPath(); c.moveTo(-48, -2); c.lineTo(-56, 0); c.lineTo(-48, 2); c.closePath(); c.fill();
      tassel(c, 70, now, '#c0392b', 13);
      c.beginPath(); c.moveTo(76, -3); c.lineTo(104, 0); c.lineTo(76, 3); c.closePath();
      c.fillStyle = silver; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
      for (const sd of [-1, 1]) {
        c.beginPath();
        c.moveTo(77, sd * 2.5);
        c.quadraticCurveTo(80, sd * 17, 95, sd * 16);
        c.quadraticCurveTo(86, sd * 11, 89, sd * 3.5);
        c.closePath();
        c.fill(); c.stroke();
      }
      c.fillStyle = '#c9a227'; c.fillRect(72, -3.5, 5, 7);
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
  const frames = mv ? fireFrames(mv) : [];
  const nextFire = frames.find(f => p.af <= f);
  const drawing = nextFire != null && p.af < nextFire;
  const long = weaponId(p) === 'longbow';
  const span = long ? 36 : 30, belly = long ? 18 : 14;
  const swinging = !drawing && p.af >= 0 && mv && mv.hits && mv.hits.length;
  c.save();
  c.translate(mh.x, mh.y);
  if (swinging) c.rotate(pose.w);
  c.strokeStyle = long ? '#8a6230' : '#6b4a2a'; c.lineWidth = long ? 3.6 : 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-4, -span); c.quadraticCurveTo(belly, 0, -4, span); c.stroke();
  if (long) {
    c.strokeStyle = ink; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-2, -span + 4); c.lineTo(2, -span + 2); c.moveTo(-2, span - 4); c.lineTo(2, span - 2); c.stroke();
  }
  if (!drawing) {
    c.strokeStyle = 'rgba(60,50,40,0.75)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(-4, -span); c.lineTo(-4, span); c.stroke();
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

/* Castle silhouette on the far ridge: one path, one fill, so overlapping walls and towers stay a flat ink wash. */
function drawCastle(c, cx, by, alpha) {
  c.save(); c.translate(cx, by);
  c.fillStyle = `rgba(40,36,32,${alpha})`;
  c.beginPath();
  const tower = (x, w, h, roof) => {
    c.rect(x - w / 2, -h, w, h);
    for (let i = -1; i <= 1; i++) c.rect(x + i * (w / 3) - w / 8, -h - 6, w / 4, 6);
    if (roof) { c.moveTo(x - w / 2 - 3, -h - 6); c.lineTo(x, -h - 6 - roof); c.lineTo(x + w / 2 + 3, -h - 6); c.closePath(); }
  };
  c.rect(-74, -44, 148, 44);
  for (let x = -70; x <= 62; x += 16) c.rect(x, -51, 9, 7);
  tower(-80, 26, 76, 22); tower(80, 26, 68, 20); tower(4, 40, 102, 0); tower(-34, 18, 60, 16);
  c.fill();
  c.strokeStyle = `rgba(40,36,32,${alpha * 1.6})`; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(4, -108); c.lineTo(4, -132); c.stroke();
  c.fillStyle = `rgba(168,50,42,${Math.min(1, alpha * 2.4)})`;
  c.beginPath(); c.moveTo(4, -132); c.lineTo(26, -126); c.lineTo(4, -120); c.closePath(); c.fill();
  c.restore();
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
  const front = [], rear = [];
  for (let i = 0; i <= 5; i++) {
    const k = i / 5;
    const wave = Math.sin(t + i * 1.1) * 3 * k;
    const x = sh.x - 2 - back * k * k + wave;
    const y = sh.y + 2 + len * k - (back * 0.35 + lift * 0.8) * k * k;
    front.push([x + 3, y]);
    rear.push([x - 6 - 8 * k + Math.sin(t * 1.3 + i) * 2 * k, y - 2 * k]);
  }
  c.beginPath();
  c.moveTo(front[0][0], front[0][1]);
  for (const [x, y] of front) c.lineTo(x, y);
  for (let i = 5; i >= 0; i--) c.lineTo(rear[i][0], rear[i][1]);
  c.closePath();
  c.fillStyle = '#b22222'; c.fill();
  c.strokeStyle = '#6e1212'; c.lineWidth = 1.6; c.stroke();
}

function drawHead(c, ch, p, pose, now, ink) {
  const { hd } = pose, R = SK.headR;
  const drag = clamp(p.vx * p.f, -5, 8);
  const flutter = Math.sin(now * 0.012 + p.idx * 3) * 3;
  const ko = p.st === ST.KO;

  const bandTails = (col, long) => {
    c.strokeStyle = col; c.lineWidth = 3;
    c.beginPath(); c.moveTo(hd.x - 10, hd.y - 4);
    c.quadraticCurveTo(hd.x - 18 - drag, hd.y - 7 + flutter, hd.x - (long ? 32 : 26) - drag * 1.6, hd.y - 1 + flutter * 1.5);
    c.moveTo(hd.x - 10, hd.y - 3);
    c.quadraticCurveTo(hd.x - 17 - drag, hd.y + flutter * 0.5, hd.x - (long ? 28 : 22) - drag * 1.3, hd.y + 6 + flutter);
    c.stroke();
  };

  if (ch.id === 'liubei') bandTails(ch.accent, false);
  if (ch.id === 'zhaoyun') bandTails(ch.accent, true);

  if (isFei(ch.id)) {
    c.strokeStyle = ink; c.lineWidth = 2.6;
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 1.05 + i * (Math.PI * 0.8 / 8);
      const jit = Math.sin(i * 12.9898) * 3 + Math.sin(now * 0.03 + i) * 1.2;
      const len = R + 7 + jit;
      c.moveTo(hd.x + Math.cos(a) * (R - 2), hd.y + Math.sin(a) * (R - 2));
      c.lineTo(hd.x + Math.cos(a - 0.12) * len, hd.y + Math.sin(a - 0.12) * len);
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.15 + i * (Math.PI * 0.6 / 5);
      c.moveTo(hd.x + Math.cos(a) * (R - 1), hd.y + Math.sin(a) * (R - 1));
      c.lineTo(hd.x + Math.cos(a) * (R + 5), hd.y + Math.sin(a) * (R + 5));
    }
    c.stroke();
  }

  c.beginPath(); c.arc(hd.x, hd.y, R, 0, Math.PI * 2);
  c.fillStyle = PAPER_LIGHT;
  c.fill();
  c.strokeStyle = ink; c.lineWidth = 3; c.stroke();
  if (ch.soldier) drawSoldierHead(c, ch, p, hd, ink, now);

  const steel = '#9aa1a9';
  if (ch.id === 'liubei') {
    strokeLine(c, hd.x - 10.5, hd.y - 4, hd.x + 10.5, hd.y - 5, ch.accent, 3.6);
  } else if (ch.id === 'zhaoyun') {
    strokeLine(c, hd.x - 10.5, hd.y - 4, hd.x + 10.5, hd.y - 5, ch.accent, 3.8);
    c.fillStyle = '#c9a227'; c.beginPath(); c.arc(hd.x + 6, hd.y - 5, 1.8, 0, Math.PI * 2); c.fill();
  } else if (ch.id === 'guanyu') {
    /* open-faced nasal helm */
    c.fillStyle = steel;
    c.beginPath(); c.moveTo(hd.x - R - 1.5, hd.y - 3); c.quadraticCurveTo(hd.x, hd.y - R - 14, hd.x + R + 1.5, hd.y - 3); c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
    strokeLine(c, hd.x + R - 4, hd.y - 3, hd.x + R - 3, hd.y + 5, ink, 2.8);
  } else if (ch.id === 'caocao') {
    /* gold crown */
    c.fillStyle = '#c9a227';
    c.beginPath();
    c.moveTo(hd.x - 10, hd.y - 5); c.lineTo(hd.x - 8, hd.y - 15); c.lineTo(hd.x - 3, hd.y - 11);
    c.lineTo(hd.x + 1, hd.y - 18); c.lineTo(hd.x + 5, hd.y - 11); c.lineTo(hd.x + 10, hd.y - 15); c.lineTo(hd.x + 10, hd.y - 5);
    c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#b22222'; c.beginPath(); c.arc(hd.x + 1, hd.y - 9, 2.2, 0, TAU); c.fill();
  } else if (ch.id === 'lubu') {
    /* great helm with a red plume */
    const sway = Math.sin(now * 0.01 + p.idx) * 3 - drag;
    c.strokeStyle = '#b22222'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(hd.x, hd.y - R - 2); c.quadraticCurveTo(hd.x - 8 + sway, hd.y - R - 22, hd.x - 24 + sway, hd.y - R - 10); c.stroke();
    c.fillStyle = steel;
    c.beginPath(); c.moveTo(hd.x - R - 1.5, hd.y + R - 1); c.lineTo(hd.x - R - 1.5, hd.y - R - 2); c.lineTo(hd.x + R + 1.5, hd.y - R - 2); c.lineTo(hd.x + R + 2.5, hd.y + R - 1); c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 2; c.stroke();
    strokeLine(c, hd.x - 1, hd.y - 1, hd.x + R + 2, hd.y - 1, ink, 2.6);
    strokeLine(c, hd.x + 5, hd.y - R - 2, hd.x + 5, hd.y + R - 1, ink, 1.2);
  } else if (ch.id === 'huangzhong') {
    /* ranger's hood and a grey beard */
    c.fillStyle = '#4a6140';
    c.beginPath();
    c.moveTo(hd.x + 9, hd.y - 6); c.quadraticCurveTo(hd.x + 2, hd.y - R - 10, hd.x - R - 3, hd.y - 4);
    c.lineTo(hd.x - R - 6, hd.y + 9); c.quadraticCurveTo(hd.x - R + 3, hd.y + 2, hd.x - 5, hd.y - 5);
    c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke();
    c.fillStyle = '#d8d0c0';
    c.beginPath();
    c.moveTo(hd.x - 6, hd.y + 6); c.quadraticCurveTo(hd.x - 2, hd.y + 14, hd.x + 2, hd.y + 8);
    c.quadraticCurveTo(hd.x + 6, hd.y + 16, hd.x + 8, hd.y + 7);
    c.quadraticCurveTo(hd.x + 2, hd.y + 11, hd.x - 6, hd.y + 6);
    c.fill();
  }

  // 눈
  if (ko) {
    c.strokeStyle = ink; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(hd.x + 3, hd.y - 3); c.lineTo(hd.x + 7, hd.y + 1); c.moveTo(hd.x + 7, hd.y - 3); c.lineTo(hd.x + 3, hd.y + 1); c.stroke();
  } else {
    c.fillStyle = ink; c.beginPath(); c.arc(hd.x + 5, hd.y - 0.5, 1.7, 0, Math.PI * 2); c.fill();
    if (isFei(ch.id) || ch.id === 'guanyu' || ch.id === 'huangzhong') strokeLine(c, hd.x + 1.5, hd.y - 5.5, hd.x + 8.5, hd.y - 3, ink, 1.8);
  }

  if (ch.drunk) {
    const lv = drunkLevel(p);
    const blush = 0.28 + lv * 0.45 + (p.drunkRage > 0 ? 0.12 : 0);
    c.fillStyle = `rgba(196, 60, 48, ${blush.toFixed(2)})`;
    c.beginPath(); c.ellipse(hd.x + 6.5, hd.y + 3.5, 3.2 + lv, 2.2 + lv * 0.6, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(hd.x - 2.5, hd.y + 4, 2.6 + lv * 0.7, 1.8 + lv * 0.4, 0, 0, TAU); c.fill();
    if (lv > 0.35 || p.drunkRage > 0) {
      c.strokeStyle = `rgba(224, 112, 40, ${(0.25 + lv * 0.4).toFixed(2)})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(hd.x + 1, hd.y + 1, R + 3 + Math.sin(now * 0.02) * 1.5, 0.2, Math.PI * 1.1);
      c.stroke();
    }
  }

  // 관우의 긴 수염 (bezierCurveTo)
  if (ch.id === 'guanyu') {
    const sway = Math.sin(now * 0.006 + p.idx) * 2 - drag * 0.8 + (p.g ? 0 : clamp(p.vy, -8, 8) * 0.6);
    c.beginPath();
    c.moveTo(hd.x + 2, hd.y + 8);
    c.bezierCurveTo(hd.x + 11, hd.y + 16, hd.x + 5 + sway * 0.5, hd.y + 30, hd.x + 7 + sway, hd.y + 44);
    c.bezierCurveTo(hd.x - 1 + sway * 0.7, hd.y + 32, hd.x - 4, hd.y + 20, hd.x - 6, hd.y + 8);
    c.quadraticCurveTo(hd.x - 2, hd.y + 11, hd.x + 2, hd.y + 8);
    c.closePath();
    c.fillStyle = ink; c.fill();
  }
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
  const wid = weaponId(p);
  if (wid !== 'bow' && wid !== 'longbow') {
    /* the weapon leaves the hand and spins away on its own */
    const wa = (pose.w || 0) - spin, ux = p.f * Math.cos(wa), uy = Math.sin(wa);
    const a = { x: pts.mh.x, y: pts.mh.y, r: 3 }, b = { x: a.x + ux * 44, y: a.y + uy * 44, r: 3 };
    const wv = (0.16 + Math.random() * 0.14) * (Math.random() < 0.5 ? -1 : 1) * 22;
    a.vx = vx * 0.55 + uy * wv; a.vy = vy * 0.6 - 5 - ux * wv;
    b.vx = vx * 0.55 - uy * wv; b.vy = vy * 0.6 - 5 + ux * wv;
    wep = { a, b, len: 44, id: wid };
  }
  const rag = { pts, wep, thud: 0 };
  const all = RAG_KEYS.map(k => pts[k]);
  if (wep) all.push(wep.a, wep.b);
  for (let i = 0; i < 8; i++) ragSolve(rag, all);
  const hip = pts.hip, w = 0.085 * (Math.sign(vx) || -p.f) * (0.7 + Math.random() * 0.6);
  for (const k of RAG_KEYS) {
    const q = pts[k], dx = q.x - hip.x, dy = q.y - hip.y;
    q.vx = vx - w * dy + (Math.random() - 0.5) * 3; q.vy = vy + w * dx + (Math.random() - 0.5) * 3;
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
function drawPrompt(c, x, y, key, text, col, now, timer) {
  c.save();
  const pulse = 1 + Math.sin(now * 0.014) * 0.06;
  c.translate(clamp(x, 90, W - 90), Math.max(60, y)); c.scale(pulse, pulse);
  c.font = '900 15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const kw = c.measureText(key).width + 14, tw = c.measureText(text).width, w = kw + tw + 22;
  c.fillStyle = 'rgba(243,234,210,0.94)'; c.strokeStyle = col; c.lineWidth = 2.5;
  c.beginPath(); c.roundRect(-w / 2, -14, w, 28, 8); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.roundRect(-w / 2 + 5, -10, kw, 20, 5); c.fill();
  c.fillStyle = PAPER_LIGHT; c.fillText(key, -w / 2 + 5 + kw / 2, 1);
  c.fillStyle = INK; c.fillText(text, -w / 2 + kw + 12 + tw / 2, 1);
  if (timer != null) { c.fillStyle = col; c.fillRect(-w / 2 + 4, 17, (w - 8) * clamp(timer, 0, 1), 3); }
  c.restore();
}

function airFlip(p) {
  if (p.st !== ST.AIR || p.g || Math.abs(p.vx) < 2.5 || CHAR[p.c].soldier) return 0;
  const v0 = JUMP_V * CHAR[p.c].jump;
  const t = clamp((p.vy + v0) / (2 * v0), 0, 1);
  return Math.sign(p.vx * p.f) * TAU * t * t * (3 - 2 * t);
}

function drawFighter(c, p, now, ox, oy, alpha) {
  const ch = CHAR[p.c];
  const rag = p.st === ST.KO && p.rag ? p.rag : null;
  const pose = rag ? ragPose(p) : computePose(p, now);
  const flash = p.fl > 0 && p.fl % 4 < 2;
  const ink = flash ? '#c0392b' : INK;
  const softInk = flash ? '#d0574b' : '#4a423b';

  c.save();
  c.translate(rag ? 0 : ox, rag ? 0 : oy);
  c.scale(p.f, 1);
  if (!rag) {
    let sp = 0, pv = 0;
    if (p.st === ST.KO || p.st === ST.DOWN || p.st === ST.HELD) {
      pv = p.piv || 0; sp = p.st === ST.KO ? (p.spin || Math.min(1, p.kt / 22) * 1.42) : (p.spin || 0);
      c.translate(0, -pv); c.rotate(-sp); c.translate(0, pv);
    }
    p.lp = pose; p.lps = sp; p.lpv = pv;
  }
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

  if (ch.id === 'caocao') drawCape(c, p, pose, now);

  // 뒷팔 (+ 유비의 두 번째 검)
  if (weaponId(p) === 'twin' && !rag) drawWeapon(c, 'twin', pose.oh.x, pose.oh.y, pose.ow, p.ws, now, ink);
  limb(c, pose.sh, pose.oe, pose.oh, softInk, 4.2);

  limb(c, pose.hip, pose.kb, pose.fb, softInk, 4.6);
  limb(c, pose.hip, pose.kf, pose.ff, ink, 4.6);

  // 몸통 (먹선 테두리 + 캐릭터 색)
  strokeLine(c, pose.hip.x, pose.hip.y, pose.sh.x, pose.sh.y, ink, 9.5);
  strokeLine(c, pose.hip.x, pose.hip.y, pose.sh.x, pose.sh.y, p.body || ch.body, 6);
  if (isFei(ch.id)) {
    const bx = pose.hip.x + (pose.sh.x - pose.hip.x) * 0.15, by = pose.hip.y + (pose.sh.y - pose.hip.y) * 0.15;
    strokeLine(c, bx - 6, by + 1, bx + 6, by - 1, ch.accent, 4.5);
    const fl = Math.sin(now * 0.012 + p.idx) * 2;
    c.strokeStyle = ch.accent; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(bx - 5, by); c.quadraticCurveTo(bx - 12, by + 5 + fl, bx - 15 - clamp(p.vx * p.f, -4, 8), by + 13 + fl); c.stroke();
    if (ch.drunk) {
      const jar = Math.sin(now * 0.015 + p.idx) * 2;
      c.fillStyle = '#6a3a1a'; c.strokeStyle = ink; c.lineWidth = 1.4;
      c.beginPath(); c.ellipse(bx - 14, by + 10 + jar, 5.5, 7, 0.2, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = 'rgba(224,112,40,0.55)';
      c.beginPath(); c.ellipse(bx - 14, by + 6 + jar, 3.2, 2.2, 0.2, 0, TAU); c.fill();
    }
  } else if (ch.id === 'lubu') {
    const bx = pose.hip.x + (pose.sh.x - pose.hip.x) * 0.15, by = pose.hip.y + (pose.sh.y - pose.hip.y) * 0.15;
    strokeLine(c, bx - 6, by + 1, bx + 6, by - 1, ch.accent, 4);
    strokeLine(c, pose.sh.x - 5, pose.sh.y + 2, pose.sh.x + 5, pose.sh.y + 1, ch.accent, 4.5);
  } else if (ch.id === 'liubei') {
    const bx = pose.hip.x + (pose.sh.x - pose.hip.x) * 0.15, by = pose.hip.y + (pose.sh.y - pose.hip.y) * 0.15;
    strokeLine(c, bx - 5, by + 1, bx + 5, by - 1, ch.accent, 3.5);
  } else if (ch.id === 'guanyu') {
    strokeLine(c, pose.sh.x - 1, pose.sh.y + 3, pose.hip.x + 2, pose.hip.y - 6, '#2f8a4d', 2);
  } else if (ch.id === 'huangzhong') {
    const bx = pose.hip.x + (pose.sh.x - pose.hip.x) * 0.18, by = pose.hip.y + (pose.sh.y - pose.hip.y) * 0.18;
    strokeLine(c, bx - 5, by + 1, bx + 5, by - 1, ch.accent, 3.4);
  }

  // 목, 머리
  strokeLine(c, pose.sh.x, pose.sh.y, pose.hd.x, pose.hd.y, ink, 4);
  drawHead(c, ch, p, pose, now, ink);

  // 주무기 + 앞팔
  const wid = weaponId(p);
  if (wid === 'bow' || wid === 'longbow') drawBow(c, p, pose, ink);
  else if (!rag) drawWeapon(c, wid, pose.mh.x, pose.mh.y, pose.w, p.ws, now, ink, pose.grip);
  limb(c, pose.sh, pose.me, pose.mh, ink, 4.6);

  c.fillStyle = isFei(ch.id) ? ch.accent : ink;
  c.beginPath(); c.arc(pose.mh.x, pose.mh.y, 3.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = ink;
  c.beginPath(); c.arc(pose.oh.x, pose.oh.y, 2.8, 0, Math.PI * 2); c.fill();

  c.restore();
  return pose;
}

/* ----------------------------- 렌더링 ----------------------------- */
let renderFrame = 0;
let spReady = false;

function drawBanner(c, text, sub, size, col, popT) {
  const s = popT < 1 ? 1 + (1 - popT) * 0.6 : 1;
  c.save();
  c.translate(W / 2, H * 0.4);
  c.scale(s, s);
  c.globalAlpha = Math.min(1, popT * 2);
  c.font = `900 ${size}px ${SERIF}`;
  const bw = Math.max(420, c.measureText(text).width + 90), bh = size * 1.15;
  c.fillStyle = 'rgba(31,26,23,0.82)';
  c.beginPath();
  c.moveTo(-bw / 2, -bh / 2);
  for (let x = -bw / 2; x <= bw / 2; x += 20) c.lineTo(x, -bh / 2 + Math.sin(x * 0.09) * 4);
  for (let x = bw / 2; x >= -bw / 2; x -= 20) c.lineTo(x, bh / 2 + Math.sin(x * 0.07 + 2) * 5);
  c.closePath(); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 ${size}px ${SERIF}`;
  c.fillStyle = col;
  c.fillText(text, 0, 2);
  if (sub) {
    c.font = `700 ${Math.round(size * 0.34)}px ${SERIF}`;
    c.fillStyle = INK;
    c.fillText(sub, 0, bh / 2 + size * 0.3);
  }
  c.restore();
}

function drawHUD(c) {
  const g = game, P = g.players;
  if (g.mode === 'story') { drawStoryHUD(c); return; }
  for (let i = 0; i < 2; i++) drawPlayerBar(c, P[i], i === 0, i === g.me);
  c.textAlign = 'center'; c.fillStyle = INK;
  c.font = `900 22px ${SERIF}`;
  c.fillText(`Round ${g.round}`, W / 2, 80);
  c.font = '700 12px sans-serif'; c.fillStyle = 'rgba(31,26,23,0.55)';
  if (g.code) c.fillText(`Room ${g.code}`, W / 2, 98);
  if (g.mode === 'practice') c.fillText('Practice · vs CPU', W / 2, 98);
  if (fx.combo && fx.combo.n >= 2) {
    const cb = fx.combo, left = cb.t === 1; /* shown on the attacker's side */
    c.save();
    c.translate(left ? 64 : W - 64, 190); c.rotate(left ? -0.08 : 0.08);
    const sc = 1 + cb.pop * 0.5; c.scale(sc, sc);
    c.textAlign = 'center'; c.globalAlpha = clamp(cb.gap / 15, 0, 1);
    c.font = `900 46px ${SERIF}`; c.fillStyle = RED; c.fillText(String(cb.n), 0, 0);
    c.font = '900 14px sans-serif'; c.fillStyle = INK; c.fillText('HITS', 0, 18);
    c.restore();
  }
  if (g.link) { c.font = '700 11px sans-serif'; c.fillText(g.link, W / 2, 114); }
}

function drawStoryHUD(c) {
  const g = game, S = g.story, me = g.players[0];
  drawPlayerBar(c, me, true, true);
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = `900 16px ${SERIF}`; c.fillStyle = RED;
  c.fillText(`Kills ${S.kills}`, 26, 104);
  if (S.boss) {
    drawPlayerBar(c, S.boss, false, false);
  } else {
    const left = S.queue.length + storyFoes().length;
    c.textAlign = 'right'; c.font = `900 18px ${SERIF}`; c.fillStyle = INK;
    c.fillText(FACTIONS[S.st.faction].name, W - 26, 30);
    c.font = '700 13px sans-serif'; c.fillStyle = 'rgba(31,26,23,0.7)';
    c.fillText(`Enemies left ${left}`, W - 26, 50);
  }
  c.textAlign = 'center'; c.fillStyle = INK;
  if (S.survival) {
    c.font = `900 26px ${SERIF}`; c.fillStyle = RED;
    c.fillText(`${S.score.toLocaleString()} pts`, W / 2, 82);
    c.font = '700 12px sans-serif'; c.fillStyle = 'rgba(31,26,23,0.65)';
    const th = JOURNEY_THEMES[S.theme || 0];
    c.fillText(`Survival · ${th.title} · Stage ${Math.max(1, S.wave + 1)}`, W / 2, 100);
    if (me.mount) {
      c.font = '700 12px sans-serif'; c.fillStyle = 'rgba(107,90,69,0.9)';
      c.fillText('Mounted · Dash to charge · Jump ×2 to dismount', W / 2, 134);
    }
    if (S.combo >= 3) {
      const mult = 1 + Math.min(1, S.combo / 50);
      const pop = 1 + Math.max(0, S.comboT - COMBO_KEEP + 8) * 0.04;
      c.save();
      c.translate(W - 120, 150); c.scale(pop, pop);
      c.font = `900 34px ${SERIF}`; c.textAlign = 'center';
      c.lineWidth = 5; c.strokeStyle = PAPER_LIGHT;
      c.strokeText(`${S.combo} HITS`, 0, 0);
      c.fillStyle = S.combo >= 50 ? '#c98a12' : RED; c.fillText(`${S.combo} HITS`, 0, 0);
      c.font = '900 14px sans-serif'; c.fillStyle = INK;
      c.fillText(`Score ×${mult.toFixed(1)}`, 0, 20);
      const bar = S.comboT / COMBO_KEEP;
      c.fillStyle = 'rgba(31,26,23,0.15)'; c.fillRect(-50, 28, 100, 4);
      c.fillStyle = RED; c.fillRect(-50, 28, 100 * bar, 4);
      c.restore();
    }
    return;
  }
  c.font = `900 22px ${SERIF}`;
  c.fillText(S.st.name, W / 2, 80);
  c.font = '700 12px sans-serif'; c.fillStyle = 'rgba(31,26,23,0.6)';
  const wave = S.bossSpawned ? 'Boss Fight' : `Wave ${Math.max(1, S.wave + 1)} / ${S.st.waves.length}`;
  c.fillText(`${S.st.name} · ${wave}`, W / 2, 98);
}

function drawPlayerBar(c, p, left, isMe) {
  {
    const bw = 340, bh = 16, by = 36;
    const bx = left ? 26 : W - 26 - bw;
    const ax = left ? bx : bx + bw;
    c.textAlign = left ? 'left' : 'right'; c.textBaseline = 'alphabetic';
    c.font = `900 19px ${SERIF}`; c.fillStyle = INK;
    const fn = fighterName(p);
    const name = fn.name;
    c.fillText(name, ax, by - 8);
    let tx = ax + (left ? 1 : -1) * (c.measureText(name).width + 8);
    const tag = (label, col) => {
      c.font = '700 11px sans-serif';
      const tw = c.measureText(label).width + 10;
      const x = left ? tx : tx - tw;
      c.fillStyle = col; c.fillRect(x, by - 22, tw, 16);
      c.fillStyle = PAPER_LIGHT; c.textAlign = 'center'; c.fillText(label, x + tw / 2, by - 10);
      c.textAlign = left ? 'left' : 'right';
      tx += (left ? 1 : -1) * (tw + 4);
    };
    if (isMe) tag('YOU', RED);
    if (p.hc) tag('HANDICAP', '#2f6fd6');
    if (p.isBoss) tag('BOSS', '#6a2c8f');
    if (CHAR[p.c] && CHAR[p.c].drunk) tag('DRUNK', '#e07028');

    const frac = clamp(p.hp / p.maxHp, 0, 1), lag = clamp(p.hpLag / p.maxHp, 0, 1);
    c.fillStyle = 'rgba(31,26,23,0.15)'; c.fillRect(bx, by, bw, bh);
    const bar = (f, col) => { c.fillStyle = col; c.fillRect(left ? bx : bx + bw * (1 - f), by, bw * f, bh); };
    bar(lag, '#f0d98a');
    bar(frac, frac > 0.3 ? RED : '#d3541c');
    c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(bx, by, bw, bh);
    c.font = '700 11px sans-serif'; c.fillStyle = PAPER_LIGHT; c.textAlign = left ? 'left' : 'right';
    c.fillText(`${Math.ceil(p.hp)} / ${p.maxHp}`, left ? bx + 6 : bx + bw - 6, by + 12);

    // 필살 게이지 + 가드 게이지
    const my = by + bh + 3, mh = 7;
    const mfrac = clamp(p.mp / METER_MAX, 0, 1), full = mfrac >= 1;
    c.fillStyle = 'rgba(31,26,23,0.12)'; c.fillRect(bx, my, bw, mh);
    c.fillStyle = full ? `rgba(232,176,74,${0.75 + Math.sin(renderFrame * 0.25) * 0.25})` : '#c9a227';
    c.fillRect(left ? bx : bx + bw * (1 - mfrac), my, bw * mfrac, mh);
    c.strokeStyle = INK; c.lineWidth = 1.2; c.strokeRect(bx, my, bw, mh);
    if (full) {
      c.font = `900 13px ${SERIF}`; c.fillStyle = '#b07a0c'; c.textAlign = left ? 'right' : 'left';
      c.fillText('Special ready!', left ? bx + bw : bx, my + mh + 14);
    }
    {
      /* stamina bar */
      const gf = clamp(p.gd / GUARD_MAX, 0, 1), sy0 = my + mh + 2;
      c.fillStyle = 'rgba(31,26,23,0.12)'; c.fillRect(bx, sy0, bw, 5);
      c.fillStyle = p.ex ? (renderFrame % 20 < 10 ? '#d3541c' : '#9a8f84') : gf < 0.3 ? '#d3541c' : '#3d6fb0';
      c.fillRect(left ? bx : bx + bw * (1 - gf), sy0, bw * gf, 5);
      c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(bx, sy0, bw, 5);
      if (p.ex) { c.font = '900 12px sans-serif'; c.fillStyle = '#d3541c'; c.textAlign = 'center'; c.fillText('Winded — rest to recover', bx + bw / 2, sy0 + 18); }
    }
    let extraY = my + mh + 10;
    if (CHAR[p.c] && CHAR[p.c].drunk) {
      const df = clamp((p.drunk || 0) / DRUNK_MAX, 0, 1);
      const dy = extraY;
      c.fillStyle = 'rgba(31,26,23,0.12)'; c.fillRect(bx, dy, bw, 5);
      const hot = p.drunkRage > 0 || df > 0.7;
      c.fillStyle = hot
        ? `rgba(224,112,40,${0.7 + Math.sin(renderFrame * 0.22) * 0.25})`
        : '#c0392b';
      c.fillRect(left ? bx : bx + bw * (1 - df), dy, bw * df, 5);
      c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(bx, dy, bw, 5);
      c.font = '700 10px sans-serif'; c.fillStyle = hot ? '#b05a10' : '#8a2a22';
      c.textAlign = left ? 'left' : 'right';
      c.fillText(df >= 1 ? 'Wasted!' : 'Drunk', left ? bx : bx + bw, dy + 14);
      extraY += 18;
    }
    if (p.mount) {
      const hf = clamp(p.mount.stam / p.mount.max, 0, 1);
      const hy = extraY;
      c.fillStyle = 'rgba(31,26,23,0.12)'; c.fillRect(bx, hy, bw, 5);
      c.fillStyle = hf < 0.25 ? '#d3541c' : '#8a7355';
      c.fillRect(left ? bx : bx + bw * (1 - hf), hy, bw * hf, 5);
      c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(bx, hy, bw, 5);
      c.font = '700 10px sans-serif'; c.fillStyle = INK; c.textAlign = left ? 'left' : 'right';
      c.fillText(p.lootWep ? `Mounted · ${LOOT_LABEL[p.lootWep] || p.lootWep}` : 'Mounted', left ? bx : bx + bw, hy + 14);
      if (isMe && (p.mountTip > 0 || p.jTap > 0)) {
        c.font = '700 12px sans-serif'; c.fillStyle = RED; c.textAlign = 'center';
        c.fillText(p.jTap > 0 ? 'Jump once more → dismount' : 'Double jump = dismount · Dash = charge', W / 2, H - 56);
      }
      extraY += 18;
    } else if (p.lootWep) {
      c.font = '700 11px sans-serif'; c.fillStyle = '#3d5a80'; c.textAlign = left ? 'left' : 'right';
      c.fillText(`Loot: ${LOOT_LABEL[p.lootWep] || p.lootWep}`, left ? bx : bx + bw, extraY + 10);
      if (isMe) {
        c.font = '700 11px sans-serif'; c.fillStyle = 'rgba(61,90,128,0.9)'; c.textAlign = 'center';
        c.fillText('Strike in place: back to own weapon (drops loot)', W / 2, H - 56);
      }
      extraY += 16;
    }

    const sy = Math.max(my + mh + 11, extraY);
    for (let wv = 0; wv < Math.min(p.wins, 5); wv++) {
      const sx = left ? bx + wv * 22 : bx + bw - 18 - wv * 22;
      c.fillStyle = RED; c.fillRect(sx, sy, 18, 18);
      c.fillStyle = PAPER_LIGHT; c.font = `900 13px ${SERIF}`; c.textAlign = 'center';
      c.fillText('W', sx + 9, sy + 14);
    }
    if (p.wins > 5) {
      c.fillStyle = RED; c.font = '900 14px sans-serif'; c.textAlign = left ? 'left' : 'right';
      c.fillText(`×${p.wins}`, left ? bx + 5 * 22 + 2 : bx + bw - 5 * 22 - 2, sy + 14);
    }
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
      drawBanner(c, `Round ${g.round}`, 'Ready', 64, PAPER_LIGHT, t / 12);
    }
  } else if (g.phase === PHASE.FIGHT && g.pt < FIGHT_BANNER) {
    drawBanner(c, 'Fight!', null, 70, '#e8b04a', g.pt / 8);
  } else if (g.phase === PHASE.KO) {
    if (g.pt < 80) drawBanner(c, fx.exec > 0 ? 'EXECUTED' : 'K.O.', null, fx.exec > 0 ? 66 : 86, '#e0463a', g.pt / 10);
    else {
      const txt = g.winner < 0 ? 'Draw' : `${CHAR[P[g.winner].c].name} wins!`;
      const sub = g.winner < 0 ? '' : g.winner === g.me ? 'Unrivaled! You win!' : 'Get them next round...';
      drawBanner(c, txt, sub, 56, '#e8b04a', (g.pt - 80) / 10);
    }
  }
}

function drawIntroCard(c, p, left, t, dur) {
  const ch = CHAR[p.c];
  const a = clamp(Math.min((t - 10) / 12, (dur - 4 - t) / 10), 0, 1), e = a * a * (3 - 2 * a);
  if (e <= 0) return;
  const x = left ? W * 0.45 + (1 - e) * 160 : W * 0.55 - (1 - e) * 160, y = H - 110; /* beside the fighter, never on top of them */
  const who = p.idx === game.me ? 'YOU' : game.mode === 'practice' ? 'CPU' : 'OPPONENT';
  c.save();
  c.globalAlpha = e; c.textAlign = left ? 'left' : 'right'; c.textBaseline = 'alphabetic';
  c.fillStyle = ch.fx || RED; c.fillRect(left ? x - 16 : x + 10, y - 44, 6, 70);
  c.font = `900 54px ${SERIF}`; c.lineWidth = 7; c.strokeStyle = PAPER_LIGHT; c.strokeText(ch.name, x, y);
  c.fillStyle = INK; c.fillText(ch.name, x, y);
  c.font = '800 15px sans-serif'; c.lineWidth = 4; c.strokeText(`${ch.weaponName}  ·  ${who}`, x, y + 22);
  c.fillStyle = RED; c.fillText(`${ch.weaponName}  ·  ${who}`, x, y + 22);
  c.restore();
}

function drawControlsHint(c) {
  const lines = [
    '← → move · ↑ jump · ↓ crouch · hold away from your opponent to block',
    'Z Light combo · X Heavy (overhead) · ↓+Z low poke · ↓+X sweep · C Dash · V Special',
    'B Grab (beats blocking) · stand to block overheads, crouch to block lows',
  ];
  c.save();
  c.font = '700 14px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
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
  const ci = fx.cutin;
  if (!ci) return;
  const t = 1 - ci.life / ci.max;
  const slide = t < 0.15 ? 1 - t / 0.15 : 0;
  const fromLeft = ci.idx === 0;
  const alpha = t > 0.8 ? (1 - t) / 0.2 : 1;
  c.save();
  c.globalAlpha = alpha;
  c.translate((fromLeft ? -1 : 1) * slide * W, 0);
  c.fillStyle = 'rgba(31,26,23,0.85)';
  c.beginPath();
  c.moveTo(0, 170); c.lineTo(W, 155); c.lineTo(W, 235); c.lineTo(0, 250); c.closePath(); c.fill();
  c.fillStyle = '#e8b04a'; c.fillRect(0, 168, W, 3); c.fillRect(0, 247, W, 3);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 46px ${SERIF}`; c.fillStyle = PAPER_LIGHT;
  c.fillText(`${ci.name}!`, W / 2, 203);
  c.restore();
}

function drawWarn(c, p, pose, now) {
  const x = p.rx + p.f * pose.hd.x, y = p.ry + pose.hd.y - 30 + Math.sin(now * 0.03) * 2;
  c.save();
  c.font = `900 22px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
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
  const ch = CHAR[p.c];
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
  if (wid === 'twin') drawWeapon(c, 'twin', oh.x, oh.y - 8, seat.ow, p.ws, now, ink);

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
      c.font = '700 12px sans-serif'; c.fillStyle = RED; c.textAlign = 'center';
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
  const mv = p.af >= 0 && p.st === ST.ATK ? moveOf(p) : null;
  const arms = mv ? mv.arms.filter(a => a !== 'fist') : [];
  for (const arm of Object.keys(p.trails)) {
    if (arms.includes(arm)) continue;
    p.trails[arm].splice(0, 3);
    if (!p.trails[arm].length) delete p.trails[arm];
  }
  if (!arms.length) { p.trailAf = -1; return; }
  if (p.af === p.trailAf) return;
  const from = p.trailAf >= 0 && p.trailAf < p.af ? p.trailAf : p.af - 0.34;
  const steps = Math.max(1, Math.min(6, Math.ceil((p.af - from) * 3)));
  const q = Object.assign({}, p);
  for (let s = 1; s <= steps; s++) {
    q.af = from + (p.af - from) * s / steps;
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

function drawJar(c, a) {
  c.save();
  c.translate(a.x, a.y); c.rotate((a.life || 0) * -0.3 * Math.sign(a.vx || 1));
  c.fillStyle = '#8a5a2b'; c.strokeStyle = INK; c.lineWidth = 2;
  c.beginPath(); c.ellipse(0, 3, 8, 10, 0, 0, TAU); c.fill(); c.stroke();
  c.fillRect(-4, -13, 8, 7); c.strokeRect(-4, -13, 8, 7);
  c.restore();
}

/* Attack marker shown in front of a fighter while an attack winds up: where the blow will land.
 * Above the head = overhead (block standing), feet = low (block crouching), chest/head = mid/high. Red = heavy (it may be a feint). */
const TELL = { o: ['OVERHEAD', -160], h: ['HIGH', -108], m: ['MID', -74], l: ['LOW', -20] };
function drawTell(c, p) {
  const mv = moveOf(p), first = firstActive(mv);
  if (p.mv === 's' || p.mv === 'j' || first > 900 || p.af >= first) return;
  const hit = mv.hits[0], lv = hit ? hit.lv || 'm' : 'm', heavy = hit ? !!hit.hv : true;
  const label = hit ? TELL[lv][0] : 'RANGED', dy = hit ? TELL[lv][1] : -100;
  const k = clamp(p.af / first, 0, 1), s = (heavy ? 12 : 9) * (0.75 + 0.45 * k);
  const col = heavy ? '#c8281e' : '#3d5a80';
  c.save();
  c.translate(p.rx + p.f * (lv === 'o' && hit ? 30 : 52), p.ry + dy);
  c.globalAlpha = 0.5 + 0.5 * k;
  c.save();
  if (lv === 'o' && hit) c.rotate(Math.PI / 2); else if (p.f < 0) c.scale(-1, 1);
  c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * 0.7, -s * 0.9); c.lineTo(-s * 0.2, 0); c.lineTo(-s * 0.7, s * 0.9); c.closePath();
  c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = PAPER_LIGHT; c.stroke();
  c.restore();
  c.font = '900 11px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 3; c.strokeStyle = PAPER_LIGHT; c.strokeText(label, 0, -s - 9);
  c.fillStyle = col; c.fillText(label, 0, -s - 9);
  c.restore();
}

function drawWave(c, a) {
  const col = rgbOf(CHAR[a.owner.c].fx || '#8a44c8');
  const d = a.vx >= 0 ? 1 : -1, al = clamp(a.life / 12, 0, 1);
  c.save();
  c.translate(a.x, a.y); c.scale(d, 1);
  c.beginPath();
  c.arc(-14, 0, 46, -1.05, 1.05);
  c.arc(-26, 0, 40, 1.0, -1.0, true);
  c.closePath();
  c.fillStyle = `rgba(${col},${(0.55 * al).toFixed(3)})`; c.fill();
  c.strokeStyle = `rgba(255,253,240,${(0.9 * al).toFixed(3)})`; c.lineWidth = 2;
  c.beginPath(); c.arc(-14, 0, 44, -0.95, 0.95); c.stroke();
  c.restore();
}

function render(now, k) {
  const { dpr, scale, ox, oy } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bgCanvas, 0, 0);
  if (!game) return;
  const g = game;
  renderFrame++;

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
    if (p.st === ST.WALK || p.st === ST.GUARD) p.wp += Math.hypot(p.vx, p.vz || 0) * 0.09 * k;
    p.hpLag += (p.hp - p.hpLag) * Math.min(1, 0.06 * k);
    if (p.hpLag < p.hp) p.hpLag = p.hp;
    const fast = p.st === ST.DASH || (p.st === ST.ATK && Math.abs(p.vx) > 6.5);
    if (fast && renderFrame % 2 === 0) { p.ghosts.push([p.rx, p.ry, p.rz]); if (p.ghosts.length > 5) p.ghosts.shift(); }
    else if (!fast && p.ghosts.length && renderFrame % 2 === 0) p.ghosts.shift();
    updateTrails(p, now);
    /* knockout tumble: the body spins with the distance it travels, then settles flat on the ground */
    const held = p.st === ST.HELD && g.players.length === 2 ? heldPath(g.players[1 - p.idx]) : null;
    if (held) { p.spin = held.rot; p.piv = held.piv; }
    else if (p.st === ST.KO || p.st === ST.DOWN) {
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
  if (fx.zoom > 0.001) {
    const z = 1 + fx.zoom;
    ctx.translate(fx.zx, fx.zy); ctx.scale(z, z); ctx.translate(-fx.zx, -fx.zy);
  }

  for (const st of fx.stains) {
    ctx.fillStyle = `rgba(${st.red ? '140,34,28' : '31,26,23'},${st.a * Math.min(1, st.life / 180)})`;
    ctx.beginPath(); ctx.ellipse(st.x, st.y, st.rx, st.ry, st.rot, 0, TAU); ctx.fill();
  }

  // 그림자 (발 밑: 점프 높이와 z 깊이 반영)
  for (const p of g.players) {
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

  // 무기 궤적 + 캐릭터: z가 클수록(앞쪽) 나중에 그려 가림
  const order = g.players.slice().sort((a, b) => (a.rz || 0) - (b.rz || 0));
  const meP = g.players[g.me];
  for (const p of order) {
    const scr = toScreen(p.rx, p.ry, p.rz || 0);
    drawTrail(ctx, p);
    const fade = g.mode === 'story' && p !== meP && p.st === ST.KO ? clamp(1 - (p.kt - 40) / 30, 0, 1) : 1;
    const pose = drawFighter(ctx, p, now, scr.sx, scr.sy, fade);
    if (g.mode !== 'story' && p.af >= 0 && p.st === ST.ATK) drawTell(ctx, p);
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
      const arms = p.af >= 0 && moveOf(p).arms.length ? moveOf(p).arms : weaponId(p) === 'twin' ? ['main', 'off'] : ['main'];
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

  if (g.projs) for (const a of g.projs) { if (a.kind === 'wave') drawWave(ctx, a); else if (a.kind === 'jar') drawJar(ctx, a); else drawArrow(ctx, a); }

  if (g.mode !== 'story' && g.players.length === 2 && g.players[g.me]) {
    /* duel prompts: break a grab, punish a dazed opponent, execute a beaten one */
    const mine = g.players[g.me], foe = g.players[1 - g.me], key = FINE_POINTER ? 'B' : 'GRAB';
    if (mine.st === ST.HELD && foe.gp === GP.HOLD && foe.gt <= TECH_WINDOW) drawPrompt(ctx, mine.rx, GROUND - 178, key, 'Break free!', '#3d5a80', now, 1 - foe.gt / TECH_WINDOW);
    else if (foe.fin && foe.st === ST.HIT) drawPrompt(ctx, foe.rx, foe.ry - 160, key, 'EXECUTE', RED, now, foe.dz / FINISH_FRAMES);
    else if (foe.dz > 0 && foe.st === ST.HIT && foe.g && g.phase === PHASE.FIGHT) drawPrompt(ctx, foe.rx, foe.ry - 160, key, 'Punish', '#c98a12', now);
  }

  // 내 캐릭터 표시
  const me = g.players[g.me];
  if (me && me.st !== ST.KO) {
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
    ctx.font = `900 ${t.size}px ${SERIF}`;
    ctx.lineWidth = 4; ctx.strokeStyle = PAPER_LIGHT; ctx.strokeText(t.txt, t.x, t.y);
    ctx.fillStyle = t.col || RED; ctx.fillText(t.txt, t.x, t.y);
    ctx.globalAlpha = 1;
  }

  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  fx.bars += ((fx.slow > 8 || fx.cine > 8 || (inIntro1() && game.pt < IN_B) ? 30 : 0) - fx.bars) * Math.min(1, 0.22 * k);
  if (fx.bars > 0.5) {
    const bh = fx.bars;
    ctx.fillStyle = 'rgba(20,16,14,0.92)';
    ctx.fillRect(-500, -500, W + 1000, 500 + bh); ctx.fillRect(-500, H - bh, W + 1000, 500 + bh);
  }
  drawCutin(ctx);
  if (!(inIntro1() && game.pt < IN_B)) drawHUD(ctx);
  drawPhaseBanner(ctx);
  if (me) {
    const ready = me.mp >= METER_MAX;
    if (ready !== spReady) { spReady = ready; $('spBtn').classList.toggle('ready', ready); }
  }

  if (g.mode === 'client' && performance.now() - g.lastRecv > 1500) {
    ctx.textAlign = 'center'; ctx.font = '700 16px sans-serif'; ctx.fillStyle = RED;
    ctx.fillText('Connection unstable...', W / 2, 120);
  }

  if (fx.flash > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(255,250,235,${fx.flash})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

/* ----------------------------- 메인 루프 ----------------------------- */
let lastTs = 0, acc = 0;

function gameTick() {
  const g = game;
  if (!g) return;
  try {
    if (g.mode === 'story') {
      for (const p of g.players) { p.ox = p.x; p.oy = p.y; }
      Object.assign(g.inputs[0], localInput);
      storyStep();
    } else if (g.mode === 'host' || g.mode === 'practice') {
      for (const p of g.players) { p.ox = p.x; p.oy = p.y; }
      Object.assign(g.inputs[0], localInput);
      simStep();
      if (g.mode === 'host') broadcastState();
      else g.pending.length = 0;
      if (g.mode === 'host' && performance.now() - g.lastRecv > NET_TIMEOUT) onDisconnect('No response from opponent. Connection closed.');
    } else {
      netSend({ t: 'i', ...localInput });
      if (performance.now() - g.lastRecv > NET_TIMEOUT) onDisconnect('No response from host. Connection closed.');
    }
  } catch (err) {
    console.error('[StickBrawl]', err);
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, ts - (lastTs || ts));
  lastTs = ts;
  const k = dt / TICK_MS;
  if (game) {
    acc += dt;
    let steps = 0;
    while (acc >= SIM_MS && steps < 5 && game) { gameTick(); acc -= SIM_MS; steps++; }
    if (steps >= 5) acc = 0;
  }
  updateEffects(k);
  render(ts, k);
  if (!game && !$('menu').classList.contains('hidden')) renderPreviews(ts, k);
}

/* ----------------------------- 화면 전환 / 메뉴 ----------------------------- */
let selectedChar = localStorage.getItem('sb_char') || 'liubei';
if (!CHAR[selectedChar]) selectedChar = 'liubei';
const previews = [];

function showScreen(name) {
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('lobby').classList.toggle('hidden', name !== 'lobby');
  $('storyScreen').classList.toggle('hidden', name !== 'story');
  $('rankScreen').classList.toggle('hidden', name !== 'rank');
  if (name !== 'game') { $('talk').classList.add('hidden'); $('storyResult').classList.add('hidden'); $('survResult').classList.add('hidden'); }
  if (name === 'story') buildStoryScreen();
  if (name === 'rank') buildRankScreen();
  const inGame = name === 'game';
  $('pad').classList.toggle('hidden', !inGame);
  $('exitBtn').classList.toggle('hidden', !inGame);
  if (inGame) requestAnimationFrame(cachePadRects);
  if (name === 'menu') requestAnimationFrame(sizePreviews);
}

function menuMsg(t) { $('menuMsg').textContent = t || ''; }
function lobbyMsg(t) { $('lobbyMsg').textContent = t; }
function netInfo(t) { $('netInfo').textContent = t || ''; }

function showLobby(title, code, msg, copy) {
  $('lobbyTitle').textContent = title;
  $('roomCode').textContent = code;
  lobbyMsg(msg);
  netInfo('');
  $('copyBtn').classList.toggle('hidden', !copy);
  showScreen('lobby');
}

let wakeLock = null;
async function enterGame() {
  fx.parts.length = fx.slashes.length = fx.texts.length = fx.bursts.length = fx.streaks.length = fx.rings.length = 0;
  fx.zoom = 0;
  acc = 0;
  showScreen('game');
  clearInterval(net.linkTimer);
  if (game && (game.mode === 'host' || game.mode === 'client')) {
    net.linkTimer = setInterval(updateLinkInfo, 2000);
    setTimeout(updateLinkInfo, 300);
  }
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
}

function leaveGame(to = 'menu') {
  netClose();
  game = null;
  spReady = false;
  fx.stains.length = 0; fx.combo = null; fx.slow = 0; fx.cine = 0; fx.bars = 0; fx.exec = 0;
  bgThemeId = 'dusk';
  buildBackground();
  $('spBtn').classList.remove('ready');
  fx.cutin = null;
  for (const k of KEYS) { padHeld[k] = keyHeld[k] = mouseHeld[k] = false; }
  refreshInput();
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  showScreen(to);
}

let storyChar = null;

function buildStoryScreen() {
  let c = storyChar || selectedChar;
  if (!STORIES[storyIdOf(c)]) c = selectedChar;
  if (!STORIES[storyIdOf(c)]) c = CHARACTERS.find(h => STORIES[h.id]).id;
  storyChar = c;
  const sid = storyIdOf(c);
  const story = STORIES[sid], ch = CHAR[c];
  const prog = storyProgress()[sid] || { cleared: 0, best: {} };
  const tabs = $('storyTabs');
  tabs.innerHTML = '';
  for (const h of CHARACTERS) {
    if (!STORIES[storyIdOf(h.id)]) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'story-tab' + (h.id === c ? ' on' : '');
    const hid = storyIdOf(h.id);
    const done = (storyProgress()[hid] || {}).cleared || 0;
    b.innerHTML = `${h.name}<small>${done}/${STORIES[hid].stages.length}</small>`;
    b.addEventListener('click', () => { storyChar = h.id; buildStoryScreen(); });
    tabs.appendChild(b);
  }
  const storyNote = ch.storyOf ? ` · ${CHAR[sid].name}'s story` : '';
  $('storyTitle').textContent = `${ch.name}${storyNote} · ${story.title}`;
  const list = $('stageList');
  list.innerHTML = '';
  story.stages.forEach((st, i) => {
    const locked = i > prog.cleared;
    const cleared = i < prog.cleared;
    const boss = st.boss.name || CHAR[st.boss.c].name;
    const best = prog.best[i];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'stage-card' + (locked ? ' locked' : '') + (cleared ? ' cleared' : '');
    card.disabled = locked;
    card.innerHTML = `
      <div class="stage-no">Chapter ${i + 1}</div>
      <div class="stage-name">${st.name}</div>
      <div class="stage-meta">${FACTIONS[st.faction].name} · Boss: ${boss}</div>
      <div class="stage-state">${locked ? 'Locked' : cleared ? `Cleared${best ? ` · ${best.time}s` : ''}` : 'Play!'}</div>
      <canvas class="stage-boss"></canvas>`;
    card.addEventListener('click', () => { Sound.init(); goFullscreen(); startStory(c, i); });
    list.appendChild(card);
  });
  requestAnimationFrame(drawStageBosses);
}

function drawStageBosses() {
  const story = STORIES[storyIdOf(storyChar)];
  if (!story) return;
  [...document.querySelectorAll('.stage-boss')].forEach((cv, i) => {
    const st = story.stages[i], b = st.boss, fac = FACTIONS[st.faction];
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    cv.width = Math.round(r.width * view.dpr); cv.height = Math.round(r.height * view.dpr);
    const c = cv.getContext('2d');
    const p = makePlayer(9, b.c, false);
    p.f = -1;
    if (CHAR[b.c].soldier) { p.body = fac.body; p.helm = fac.helm; p.band = fac.band; }
    const s = Math.min(cv.height / 165, cv.width / 140);
    c.setTransform(s, 0, 0, s, cv.width * 0.62, cv.height - 6 * s);
    c.fillStyle = 'rgba(31,26,23,0.15)';
    c.beginPath(); c.ellipse(0, 2, 26, 4, 0, 0, Math.PI * 2); c.fill();
    drawFighter(c, p, 0, 0, 0, 1);
  });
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

function buildMenu() {
  const list = $('charList');
  CHARACTERS.forEach((ch, i) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.id = ch.id;
    const cv = document.createElement('canvas');
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = ch.name;
    card.append(cv, label);
    card.addEventListener('click', () => selectChar(ch.id));
    list.appendChild(card);
    const p = makePlayer(i, ch.id, false);
    p.f = 1;
    if (ch.drunk) p.drunk = 60;
    previews.push({ card, cv, p, t: 0 });
  });
  selectChar(selectedChar);

  $('hostBtn').addEventListener('click', () => { Sound.init(); goFullscreen(); menuMsg(''); hostRoom(false); });
  $('joinBtn').addEventListener('click', () => { Sound.init(); goFullscreen(); menuMsg(''); joinRoom(); });
  $('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
  $('codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
  $('practiceBtn').addEventListener('click', () => {
    Sound.init(); goFullscreen(); menuMsg('');
    const others = CHARACTERS.filter(c => c.id !== selectedChar);
    const cpu = others[(Math.random() * others.length) | 0].id;
    createGame({ mode: 'practice', me: 0, chars: [selectedChar, cpu], handicap: $('handicap').checked });
    enterGame();
  });
  $('cancelBtn').addEventListener('click', () => { netClose(); showScreen('menu'); });
  $('storyBtn').addEventListener('click', () => { Sound.init(); menuMsg(''); storyChar = selectedChar; showScreen('story'); });
  $('survivalBtn').addEventListener('click', () => { Sound.init(); goFullscreen(); menuMsg(''); startSurvival(selectedChar); });
  $('rankBtn').addEventListener('click', () => { rankChar = selectedChar; showScreen('rank'); });
  $('rankBack').addEventListener('click', () => showScreen('menu'));
  $('rankLocal').addEventListener('click', () => { rankScope = 'local'; buildRankScreen(); });
  $('rankGlobal').addEventListener('click', () => { rankScope = 'global'; buildRankScreen(); });
  $('survSave').addEventListener('click', saveSurvivalRecord);
  $('survName').addEventListener('keydown', e => { if (e.key === 'Enter') saveSurvivalRecord(); });
  $('survRetry').addEventListener('click', () => { const c = game.story.c; leaveGame('menu'); startSurvival(c); });
  $('survRanking').addEventListener('click', () => { rankChar = game.story.c; leaveGame('rank'); });
  $('survMenu').addEventListener('click', () => leaveGame('menu'));
  $('storyBack').addEventListener('click', () => showScreen('menu'));
  $('talk').addEventListener('click', () => advanceTalk());
  $('resultNext').addEventListener('click', () => { const S = game.story; leaveGame('story'); startStory(S.c, S.idx + 1); });
  $('resultRetry').addEventListener('click', () => { const S = game.story; leaveGame('story'); startStory(S.c, S.idx); });
  $('resultMenu').addEventListener('click', () => { storyChar = game.story.c; leaveGame('story'); });
  $('copyBtn').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?room=${net.code}`;
    try { await navigator.clipboard.writeText(url); lobbyMsg('Invite link copied! Waiting for opponent...'); }
    catch (e) { lobbyMsg(url); }
  });
  $('exitBtn').addEventListener('click', () => {
    if (game && game.mode === 'story' && game.story.survival) leaveGame('menu');
    else if (game && game.mode === 'story') { storyChar = game.story.c; leaveGame('story'); } else leaveGame();
  });
  $('soundOpt').addEventListener('change', e => { Sound.enabled = e.target.checked; localStorage.setItem('sb_sound', e.target.checked ? '1' : '0'); });
  $('hitboxOpt').addEventListener('change', e => { showHitbox = e.target.checked; });
  $('handicap').addEventListener('change', e => localStorage.setItem('sb_handicap', e.target.checked ? '1' : '0'));

  $('handicap').checked = localStorage.getItem('sb_handicap') === '1';
  Sound.enabled = localStorage.getItem('sb_sound') !== '0';
  $('soundOpt').checked = Sound.enabled;

  const room = new URLSearchParams(location.search).get('room');
  if (room) { $('codeInput').value = room.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); menuMsg('Invite code filled in. Pick a character and press [Join].'); }

  setupInstallGuide();
}

/* iOS 브라우저는 전체화면 API가 없어 주소창·탭이 화면을 가린다. 홈 화면에 추가(standalone)해야 꽉 찬 화면이 된다. */
function setupInstallGuide() {
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (!isIOS || standalone) return;
  const guide = $('installGuide');
  $('installBtn').classList.remove('hidden');
  $('installBtn').addEventListener('click', () => guide.classList.remove('hidden'));
  $('guideClose').addEventListener('click', () => guide.classList.add('hidden'));
  if (!localStorage.getItem('sb_install_seen')) {
    localStorage.setItem('sb_install_seen', '1');
    guide.classList.remove('hidden');
  }
}

/* one-line summary of a fighter's moves for the menu: the heights of the light chain, the heavy and the projectile */
const LV_NAME = { h: 'high', m: 'mid', l: 'low', o: 'overhead' };
function kitLine(ch) {
  const lvOf = code => { const mv = ch[MOVES[code]]; return mv && mv.hits.length ? LV_NAME[mv.hits[0].lv] || 'mid' : 'mid'; };
  return `Z chain: ${(ch.chainSeq || ch.combo).map(lvOf).join(' → ')} · X heavy: ${lvOf('n3')}` + (ch.backHeavy ? ` · back+X: ${ch.backHeavy.name}` : '');
}

function selectChar(id) {
  selectedChar = id;
  localStorage.setItem('sb_char', id);
  const ch = CHAR[id];
  for (const pv of previews) {
    pv.card.classList.toggle('selected', pv.p.c === id);
    pv.t = 0; pv.step = 0; pv.p.af = -1; pv.p.mv = 'n'; pv.p.trails = {}; pv.p.trailAf = -1;
  }
  $('infoName').textContent = ch.name;
  $('infoWeapon').textContent = `${ch.style ? ch.style + ' · ' : ''}${ch.weaponName}`;
  $('infoDesc').textContent = ch.desc;
  $('infoSpecial').textContent = `${kitLine(ch)} · Special: ${ch.special.name}`;
  const stats = $('infoStats');
  stats.innerHTML = '';
  for (const [label, v] of Object.entries(ch.stats)) {
    const l = document.createElement('span'); l.textContent = label;
    const pips = document.createElement('span'); pips.className = 'pips';
    for (let i = 0; i < 5; i++) { const d = document.createElement('i'); d.className = 'pip' + (i < v ? ' on' : ''); pips.appendChild(d); }
    stats.append(l, pips);
  }
  fitInfoText();
}

/* 설명 글은 칸 높이가 고정이므로, 무기 설명은 한 줄·필살기는 두 줄에 들어갈 때까지 글자를 줄인다. */
function fitText(el, maxLines, maxPx, minPx) {
  let size = maxPx;
  el.style.fontSize = size + 'px';
  el.classList.add('fitting');
  const fits = () => (maxLines === 1 ? el.scrollWidth <= el.clientWidth + 1 : el.scrollHeight <= size * 1.35 * maxLines + 2);
  while (!fits() && size > minPx) {
    size -= 0.5;
    el.style.fontSize = size + 'px';
  }
  el.classList.remove('fitting');
}

function fitInfoText() {
  if ($('menu').classList.contains('hidden')) return;
  const base = clamp(window.innerHeight * 0.03, 11, 14);
  fitText($('infoDesc'), 1, base, 9);
  fitText($('infoSpecial'), 2, base, 9);
}

function sizePreviews() {
  for (const pv of previews) {
    const r = pv.cv.getBoundingClientRect();
    if (!r.width) continue;
    pv.cv.width = Math.round(r.width * view.dpr);
    pv.cv.height = Math.round(r.height * view.dpr);
  }
  fitInfoText();
}

function renderPreviews(now, k) {
  for (const pv of previews) {
    const c = pv.cv.getContext('2d'), p = pv.p;
    const cw = pv.cv.width, chh = pv.cv.height;
    if (!cw || !chh) continue;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cw, chh);
    const selected = p.c === selectedChar;
    let oy = 0;
    if (selected) {
      pv.t += k;
      const pc = CHAR[p.c], pch = pc.chainSeq || pc.combo;
      const seq = [...pch, ...(pch.includes('n3') ? [] : ['n3']), ...(pc.backHeavy ? ['bh'] : []), 's'];
      pv.step = pv.step || 0;
      let A = moveOf(p);
      const gap = p.mv === 's' ? 40 : 10;
      if (pv.t >= A.total + gap) {
        pv.t = 0;
        pv.step = (pv.step + 1) % seq.length;
        p.mv = seq[pv.step];
        p.an++;
        A = moveOf(p);
      }
      const f = pv.t;
      p.af = f < A.total ? f : -1;
      p.st = p.af >= 0 ? ST.ATK : ST.IDLE;
      p.g = true; p.vy = 0;
      if (A.hop && p.af >= A.hop[0]) {
        const t = p.af - A.hop[0], h = A.hop[1] * t - 0.4 * t * t;
        if (h > 0) { oy = -h; p.g = false; p.vy = -A.hop[1] + 0.8 * t; }
      }
    } else { p.af = -1; p.mv = 'n'; p.st = ST.IDLE; pv.step = 0; p.g = true; }
    const s = Math.min(chh / 160, cw / 150);
    c.setTransform(s, 0, 0, s, cw * 0.3, chh - 10 * s);
    c.fillStyle = 'rgba(31,26,23,0.15)';
    c.beginPath(); c.ellipse(0, 2, 26, 4, 0, 0, Math.PI * 2); c.fill();
    p.rx = 0; p.ry = oy;
    updateTrails(p, now);
    drawTrail(c, p);
    drawFighter(c, p, now, 0, oy, 1);
  }
}

/* ----------------------------- 아이콘 (코드 생성) ----------------------------- */
function makeAppleIcon() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 180;
  const c = cv.getContext('2d');
  c.fillStyle = PAPER; c.fillRect(0, 0, 180, 180);
  c.fillStyle = 'rgba(178,48,38,0.85)'; c.beginPath(); c.arc(132, 46, 22, 0, Math.PI * 2); c.fill();
  const p = makePlayer(0, 'guanyu', false);
  p.af = 25; p.st = ST.ATK;
  c.setTransform(1.15, 0, 0, 1.15, 52, 168);
  drawFighter(c, p, 0, 0, 0, 1);
  $('appleIcon').href = cv.toDataURL('image/png');
}

/* ----------------------------- 시작 ----------------------------- */
function boot() {
  setupPad();
  buildMenu();
  const cg = $('controlsGuide');
  $('controlsBtn').addEventListener('click', () => cg.classList.remove('hidden'));
  $('controlsClose').addEventListener('click', () => cg.classList.add('hidden'));
  window.addEventListener('keydown', e => { if (e.code === 'Escape') cg.classList.add('hidden'); });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !localStorage.getItem('sb_controls_v4')) {
    localStorage.setItem('sb_controls_v4', '1');
    cg.classList.remove('hidden');
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
  try { makeAppleIcon(); } catch (e) { /* ignore */ }
  requestAnimationFrame(frame);
}

boot();
