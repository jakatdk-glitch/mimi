// «Рисует тебя»: Mimi не видит того, кто за экраном, и рисует, каким его представляет.
// Рисунок взрослеет вместе с открытиями: сначала живая стрелочка с ножками, потом рука,
// потом человек за стеклом экрана, а когда вы лучшие друзья — вы вдвоём, за руку.
// Детали — из того, что он о тебе думает: сова — луна, жаворонок — солнце, любишь играть —
// мячик, много работаешь — ноутбук, часто гладишь — сердечки.
// Хранятся не картинки, а параметры (зерно, стадия, детали): рисунок каждый раз
// перерисовывается одинаково — и в сценке, и в галерее, и в PNG любого размера.

import { computeBeliefs } from './beliefs';
import { loadDiscoveries } from './discoveries';
import { loadDiary, loadToday, todayStr } from './memory';

export type DrawStage = 'creature' | 'hand' | 'person' | 'friends';
export type Detail = 'moon' | 'sun' | 'ball' | 'laptop' | 'hearts';

export interface Drawing {
  id: string;
  /** «ГГГГ-ММ-ДД» */
  date: string;
  seed: number;
  stage: DrawStage;
  details: Detail[];
  /** цвет глаз Mimi в тот день — им он рисует себя */
  eye: string;
}

const KEY = 'mimi.drawings';
const MAX = 40;

export function loadDrawings(): Drawing[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Drawing[];
  } catch {
    return [];
  }
}

export function addDrawing(d: Drawing) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...loadDrawings(), d].slice(-MAX)));
  } catch {
    // без хранилища рисунок останется только в сценке
  }
}

/** какой ты сейчас в его представлении — по открытиям */
export function stageNow(): DrawStage {
  const done = loadDiscoveries();
  if (done.bestFriend) return 'friends';
  if (done.beyondScreen || done.otherLands) return 'person';
  if (done.cursorIsYou) return 'hand';
  return 'creature';
}

export function detailsNow(): Detail[] {
  const b = computeBeliefs([...loadDiary(), loadToday()]);
  const out: Detail[] = [b.nightOwl ? 'moon' : 'sun'];
  if (b.player) out.push('ball');
  if (b.hardWorker) out.push('laptop');
  if (b.affectionate) out.push('hearts');
  return out;
}

export function newDrawing(eye: string): Drawing {
  const seed = Math.floor(Math.random() * 2 ** 31);
  return { id: `${Date.now().toString(36)}-${seed.toString(36)}`, date: todayStr(), seed, stage: stageNow(), details: detailsNow(), eye };
}

export const STAGE_TITLES: Record<DrawStage, [string, string]> = {
  creature: ['Живая стрелочка', 'The living arrow'],
  hand: ['Твоя рука', 'Your hand'],
  person: ['Ты за экраном', 'You behind the screen'],
  friends: ['Мы с тобой', 'You and me'],
};

// ---------- рисование ----------

/** детерминированный генератор: одно зерно — один и тот же рисунок */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CRAYONS = ['#3b6fd8', '#e0483c', '#3ea85a', '#f08a2c', '#8c5bd6', '#d94f9b', '#2f9fb3'];
const INK = '#3a3a44';

interface Pen {
  c: CanvasRenderingContext2D;
  r: () => number;
  /** единица рисунка: лист 100 × 75 единиц */
  u: number;
}

/** дрожащая линия, как цветным карандашом: дважды, с небольшим сдвигом */
function line(p: Pen, pts: [number, number][], color: string, width = 1.2, close = false) {
  const { c, r, u } = p;
  c.strokeStyle = color;
  c.lineWidth = width * u;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    c.globalAlpha = pass ? 0.55 : 0.9;
    c.beginPath();
    pts.forEach(([x, y], i) => {
      const jx = (r() - 0.5) * 0.9;
      const jy = (r() - 0.5) * 0.9;
      if (i) c.lineTo((x + jx) * u, (y + jy) * u);
      else c.moveTo((x + jx) * u, (y + jy) * u);
    });
    if (close) c.closePath();
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** круг из ломаной — чуть кривой, как от руки */
function circle(p: Pen, x: number, y: number, rad: number, color: string, width = 1.2, fill?: string) {
  const n = 18;
  const wob = 0.06 * rad;
  const pts: [number, number][] = [];
  const start = p.r() * Math.PI * 2;
  for (let i = 0; i <= n; i++) {
    const a = start + (i / n) * Math.PI * 2 * 1.04;
    const rr = rad + (p.r() - 0.5) * 2 * wob;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  if (fill) scribble(p, pts, fill);
  line(p, pts, color, width);
}

/** заштриховать фигуру косыми штрихами */
function scribble(p: Pen, pts: [number, number][], color: string) {
  const { c, u } = p;
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  c.save();
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x * u, y * u) : c.moveTo(x * u, y * u)));
  c.closePath();
  c.clip();
  c.strokeStyle = color;
  c.globalAlpha = 0.45;
  c.lineWidth = 1.1 * u;
  c.beginPath();
  for (let x = x0 - (y1 - y0); x < x1; x += 2.2) {
    c.moveTo(x * u, y1 * u);
    c.lineTo((x + (y1 - y0)) * u, y0 * u);
  }
  c.stroke();
  c.restore();
}

/** сердечко; s = 1 — около 14 единиц в ширину */
function heart(p: Pen, x: number, y: number, s: number, color: string) {
  const k = 0.45 * s;
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    pts.push([x + k * 16 * Math.sin(t) ** 3, y - k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
  }
  scribble(p, pts, color);
  line(p, pts, color, 1);
}

/** маленький Mimi: белая голова, чёрный экран, глаза цветом его глаз */
function mimi(p: Pen, x: number, y: number, s: number, eye: string) {
  const head: [number, number][] = [
    [x - 7 * s, y - 12 * s],
    [x + 7 * s, y - 12 * s],
    [x + 8 * s, y - 3 * s],
    [x - 8 * s, y - 3 * s],
  ];
  line(p, head, INK, 1.1, true);
  // экран-визор закрашен плотно — чёрный, как у настоящего
  const { c, u } = p;
  c.fillStyle = '#1d2230';
  c.beginPath();
  c.roundRect((x - 5.5 * s) * u, (y - 10 * s) * u, 11 * s * u, 5.5 * s * u, 1.5 * s * u);
  c.fill();
  circle(p, x - 2.5 * s, y - 7.5 * s, 0.9 * s, eye, 1, eye);
  circle(p, x + 2.5 * s, y - 7.5 * s, 0.9 * s, eye, 1, eye);
  line(p, [[x - 4 * s, y - 3 * s], [x - 4 * s, y + 4 * s], [x + 4 * s, y + 4 * s], [x + 4 * s, y - 3 * s]], INK, 1.1);
}

function sky(p: Pen, d: Drawing) {
  if (d.details.includes('moon')) {
    // месяц: две дуги
    const pts: [number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI;
      pts.push([12 + Math.cos(a) * 7, 12 + Math.sin(a) * 7]);
    }
    for (let i = 12; i >= 0; i--) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI;
      pts.push([12 + Math.cos(a) * 3.5, 12 + Math.sin(a) * 6.5]);
    }
    scribble(p, pts, '#f2c230');
    line(p, pts, '#d9a514', 1);
    for (const [x, y] of [
      [26, 8],
      [34, 15],
      [22, 20],
    ])
      line(p, [[x - 1.5, y], [x + 1.5, y], [x, y], [x, y - 1.5], [x, y + 1.5]], '#d9a514', 0.8);
  } else {
    circle(p, 12, 12, 5.5, '#f2a516', 1.2, '#f2c230');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + p.r() * 0.3;
      line(p, [[12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8], [12 + Math.cos(a) * 11.5, 12 + Math.sin(a) * 11.5]], '#f2a516', 1);
    }
  }
}

function ground(p: Pen) {
  const pts: [number, number][] = [];
  for (let x = 4; x <= 96; x += 6) pts.push([x, 66 + (p.r() - 0.5) * 1.5]);
  line(p, pts, '#3ea85a', 1.6);
}

/** человечек: голова, волосы, улыбка, тело-трапеция, руки; wave — машет правой */
function person(p: Pen, x: number, y: number, s: number, color: string, wave: boolean) {
  circle(p, x, y - 30 * s, 7 * s, INK, 1.2, '#f6d3b3');
  // волосы — завитки
  const hair = CRAYONS[Math.floor(p.r() * CRAYONS.length)];
  line(p, [[x - 7 * s, y - 32 * s], [x - 4 * s, y - 38 * s], [x, y - 36 * s], [x + 4 * s, y - 38.5 * s], [x + 7 * s, y - 32 * s]], hair, 1.6);
  circle(p, x - 2.5 * s, y - 31 * s, 0.7 * s, INK, 1, INK);
  circle(p, x + 2.5 * s, y - 31 * s, 0.7 * s, INK, 1, INK);
  line(p, [[x - 3 * s, y - 27.5 * s], [x, y - 25.5 * s], [x + 3 * s, y - 27.5 * s]], '#e0483c', 1);
  const body: [number, number][] = [
    [x - 4 * s, y - 22 * s],
    [x + 4 * s, y - 22 * s],
    [x + 8 * s, y - 6 * s],
    [x - 8 * s, y - 6 * s],
  ];
  scribble(p, body, color);
  line(p, body, color, 1.2, true);
  line(p, [[x - 3 * s, y - 6 * s], [x - 4 * s, y]], INK, 1.2);
  line(p, [[x + 3 * s, y - 6 * s], [x + 4 * s, y]], INK, 1.2);
  line(p, [[x - 4.5 * s, y - 19 * s], [x - 11 * s, y - 12 * s]], INK, 1.2);
  if (wave) line(p, [[x + 4.5 * s, y - 19 * s], [x + 11 * s, y - 27 * s]], INK, 1.2);
  else line(p, [[x + 4.5 * s, y - 19 * s], [x + 11 * s, y - 12 * s]], INK, 1.2);
}

/** нарисовать рисунок в прямоугольнике w × h (лист 4:3) */
export function renderDrawing(c: CanvasRenderingContext2D, d: Drawing, w: number, h: number) {
  const u = Math.min(w / 100, h / 75);
  const p: Pen = { c, r: rng(d.seed), u };
  c.save();
  // лист бумаги
  c.fillStyle = '#fbf7ec';
  c.fillRect(0, 0, 100 * u, 75 * u);
  c.strokeStyle = 'rgba(120,100,70,0.25)';
  c.lineWidth = Math.max(1, 0.5 * u);
  c.strokeRect(0.5, 0.5, 100 * u - 1, 75 * u - 1);
  const coat = CRAYONS[Math.floor(p.r() * CRAYONS.length)];
  sky(p, d);
  ground(p);

  if (d.stage === 'creature') {
    // стрелочка-зверёк с глазками и ножками
    const arrow: [number, number][] = [
      [40, 14],
      [40, 52],
      [49, 44],
      [55, 58],
      [61, 55],
      [55, 42],
      [67, 42],
    ];
    scribble(p, arrow, '#ffffff');
    line(p, arrow, INK, 1.4, true);
    circle(p, 45, 30, 2.6, INK, 1, '#ffffff');
    circle(p, 51, 33, 2.6, INK, 1, '#ffffff');
    circle(p, 45.6, 30.4, 0.9, INK, 1, INK);
    circle(p, 51.6, 33.4, 0.9, INK, 1, INK);
    line(p, [[44, 38], [47, 40], [50, 39]], '#e0483c', 1);
    line(p, [[44, 53], [42, 64]], INK, 1.2);
    line(p, [[52, 56], [53, 64]], INK, 1.2);
    mimi(p, 80, 62, 0.9, d.eye);
  } else if (d.stage === 'hand') {
    // большая рука сверху держит стрелочку
    const palm: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      palm.push([58 + Math.cos(a) * 12, 26 + Math.sin(a) * 10]);
    }
    scribble(p, palm, '#f6d3b3');
    line(p, palm, INK, 1.2);
    for (const [fx, fy, a] of [
      [46, 20, -2.6],
      [51, 14, -2.0],
      [58, 12, -1.6],
      [65, 14, -1.2],
      [70, 22, -0.4],
    ]) {
      line(p, [[fx, fy], [fx + Math.cos(a) * 7, fy + Math.sin(a) * 7]], INK, 2.6);
      line(p, [[fx, fy], [fx + Math.cos(a) * 7, fy + Math.sin(a) * 7]], '#f6d3b3', 1.6);
    }
    line(p, [[48, 34], [48, 46], [52, 42], [55, 48], [57, 47], [54, 41], [59, 41]], INK, 1.1, true);
    heart(p, 30, 30, 0.6, '#e0483c');
    mimi(p, 55, 64, 1.1, d.eye);
  } else if (d.stage === 'person') {
    // экран — рамка, в нём маленький Mimi; снаружи ты машешь ему
    line(p, [[52, 18], [90, 18], [90, 50], [52, 50]], '#7b8794', 1.6, true);
    line(p, [[66, 50], [66, 56], [76, 56], [76, 50]], '#7b8794', 1.2);
    mimi(p, 71, 44, 1, d.eye);
    person(p, 30, 64, 1, coat, true);
  } else {
    // мы вдвоём: держимся за руки
    person(p, 36, 64, 1, coat, false);
    mimi(p, 58, 62, 1.3, d.eye);
    line(p, [[47, 52], [50, 54], [52, 55]], INK, 1.2);
    heart(p, 47, 22, 0.55, '#e0483c');
    heart(p, 58, 16, 0.4, '#d94f9b');
  }

  // детали из того, что он о тебе думает
  if (d.details.includes('ball')) circle(p, 20, 61, 3.5, '#e0483c', 1.2, '#f08a2c');
  if (d.details.includes('laptop')) {
    line(p, [[84, 60], [94, 60], [96, 65], [82, 65]], INK, 1.1, true);
    scribble(p, [[85, 57], [93, 57], [93, 60], [85, 60]], '#2f9fb3');
  }
  if (d.details.includes('hearts') && d.stage !== 'friends') {
    heart(p, 88, 12, 0.5, '#d94f9b');
    heart(p, 78, 8, 0.38, '#e0483c');
  }
  // подпись
  c.fillStyle = 'rgba(58,58,68,0.85)';
  c.font = `${Math.round(4.2 * u)}px "Segoe Print", "Comic Sans MS", cursive`;
  c.textAlign = 'right';
  c.fillText('Mimi', 96 * u, 73 * u);
  c.restore();
}
