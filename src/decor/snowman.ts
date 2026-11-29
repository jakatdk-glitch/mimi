// Рисование уголка: сугроб и снеговик по частям. Координаты базовые (окно 300×300),
// земля — та же линия, на которой стоит робот.

import { FLOOR_Y } from '../robot/renderer';

const TAU = Math.PI * 2;
const G = FLOOR_Y;
const CX = 150;
const COAL = '#2a2f3a';
/** снеговик чуть ниже робота, но не крошка */
const SCALE = 1.2;

export interface SnowmanPose {
  parts: number;
  /** 0..1 — глубина сугроба */
  snow: number;
  /** какая часть сейчас «вырастает» и насколько (0..1) */
  grow?: { part: number; k: number };
  /** 0..1 — насколько растаял */
  melt?: number;
  /** время, с — для лёгкого покачивания шарфа */
  t: number;
}

const ballFill = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.7, '#eef3fb');
  g.addColorStop(1, '#c9d5e6');
  return g;
};

function ball(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  // в начале «вырастания» радиус почти ноль (а у backOut(0) — даже чуть меньше нуля),
  // а градиент с отрицательным радиусом бросает исключение
  if (r < 0.5) return;
  c.fillStyle = ballFill(c, x, y, r);
  c.strokeStyle = 'rgba(110,130,160,0.35)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.stroke();
}

function drift(c: CanvasRenderingContext2D, snow: number) {
  const h = 4 + 16 * snow;
  const g = c.createLinearGradient(0, G - h - 6, 0, G + 6);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#d6e1ef');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, G + 8);
  for (let x = 0; x <= 300; x += 10) {
    // мягкие волны, у краёв сугроб сходит на нет
    const edge = Math.min(1, x / 60, (300 - x) / 60);
    const y = G - h * edge * (0.75 + 0.25 * Math.sin(x / 23) * Math.cos(x / 41));
    c.lineTo(x, y);
  }
  c.lineTo(300, G + 8);
  c.closePath();
  c.fill();
}

/** снеговик с тем, что уже готово; масштаб частей — для «вырастания» */
export function drawSnowman(c: CanvasRenderingContext2D, p: SnowmanPose) {
  drift(c, p.snow);
  if (p.parts <= 0) return;
  const melt = p.melt ?? 0;
  const k = (n: number) => (p.grow && p.grow.part === n ? p.grow.k : 1);
  c.save();
  // тает: оседает, расплывается и бледнеет
  c.translate(CX, G);
  c.scale(SCALE * (1 + 0.35 * melt), SCALE * Math.max(0.08, 1 - 0.9 * melt));
  c.translate(-CX, -G);
  c.globalAlpha = 1 - Math.max(0, melt - 0.75) / 0.25;

  const base = { x: CX, y: G - 32, r: 36 };
  const mid = { x: CX, y: base.y - base.r - 26 + 10, r: 26 };
  const head = { x: CX, y: mid.y - mid.r - 19 + 6, r: 19 };

  // руки-веточки за средним комом
  if (p.parts >= 5) {
    c.strokeStyle = '#7a5235';
    c.lineWidth = 2.4;
    c.lineCap = 'round';
    for (const side of [-1, 1]) {
      const sx = mid.x + side * (mid.r - 4);
      const sy = mid.y - 4;
      const ex = sx + side * 30 * k(5);
      const ey = sy - 18 * k(5);
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(ex, ey);
      c.moveTo(sx + side * 20 * k(5), sy - 12 * k(5));
      c.lineTo(sx + side * 26 * k(5), sy - 24 * k(5));
      c.stroke();
    }
  }
  if (p.parts >= 1) ball(c, base.x, base.y, base.r * k(1));
  if (p.parts >= 2) {
    ball(c, mid.x, mid.y, mid.r * k(2));
    // пуговицы-угольки
    if (p.parts >= 4) {
      c.fillStyle = COAL;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(mid.x, mid.y - 10 + i * 9, 2.6 * k(4), 0, TAU);
        c.fill();
      }
    }
  }
  if (p.parts >= 3) ball(c, head.x, head.y, head.r * k(3));
  if (p.parts >= 4) {
    const f = k(4);
    c.fillStyle = COAL;
    for (const dx of [-7, 7]) {
      c.beginPath();
      c.arc(head.x + dx, head.y - 4, 2.6 * f, 0, TAU);
      c.fill();
    }
    // улыбка из угольков
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.25 + 0.125 * i);
      c.beginPath();
      c.arc(head.x + Math.cos(a) * 9, head.y + 2 + Math.sin(a) * 6, 1.4 * f, 0, TAU);
      c.fill();
    }
    // нос-морковка
    c.fillStyle = '#ff8a3d';
    c.beginPath();
    c.moveTo(head.x, head.y - 1.5);
    c.lineTo(head.x + 17 * f, head.y + 1.5);
    c.lineTo(head.x, head.y + 3);
    c.closePath();
    c.fill();
  }
  if (p.parts >= 5) {
    const f = k(5);
    // шарф: полоса на шее и свисающий конец
    c.fillStyle = '#e8485d';
    c.beginPath();
    c.ellipse(head.x, head.y + head.r - 2, 20 * f, 5 * f, 0, 0, TAU);
    c.fill();
    const sway = Math.sin(p.t * 1.6) * 2;
    c.beginPath();
    c.moveTo(head.x + 8, head.y + head.r);
    c.lineTo(head.x + 15 + sway, head.y + head.r + 20 * f);
    c.lineTo(head.x + 6 + sway, head.y + head.r + 21 * f);
    c.lineTo(head.x + 2, head.y + head.r + 2);
    c.closePath();
    c.fill();
    // шляпа-ведро; когда снеговик тает — съезжает и падает
    const fall = Math.max(0, melt - 0.2) / 0.8;
    c.save();
    c.translate(head.x + 30 * fall, head.y - head.r + 2 + 60 * fall * fall);
    c.rotate(0.12 + 1.2 * fall);
    c.scale(f, f);
    c.fillStyle = '#8b96a5';
    c.strokeStyle = 'rgba(40,50,65,0.5)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-12, 0);
    c.lineTo(-9, -16);
    c.lineTo(9, -16);
    c.lineTo(12, 0);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#a9b3c0';
    c.fillRect(-14, -2, 28, 4);
    c.restore();
  }
  c.restore();

  // лужица под тающим снеговиком
  if (melt > 0) {
    c.fillStyle = `rgba(140,190,235,${0.45 * Math.min(1, melt * 1.5)})`;
    c.beginPath();
    c.ellipse(CX, G - 2, 20 + 40 * melt, 3 + 4 * melt, 0, 0, TAU);
    c.fill();
  }
}

/** снежинки вокруг: t — секунды от начала снегопада */
export function drawSnowfall(c: CanvasRenderingContext2D, t: number, duration: number) {
  const fade = Math.min(1, t / 0.8, (duration - t) / 0.8);
  if (fade <= 0) return;
  c.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) {
    const speed = 22 + (i % 5) * 7;
    const y = ((t * speed + i * 37) % 300) - 10;
    const x = (i * 53 + Math.sin(t * 1.3 + i) * 12 + 300) % 300;
    c.globalAlpha = fade * (0.5 + 0.5 * ((i * 7) % 3) / 2);
    c.beginPath();
    c.arc(x, y, 1.4 + (i % 3) * 0.7, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
}
