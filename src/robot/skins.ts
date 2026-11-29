// Внешний вид: цвет корпуса и аксессуары на голове. Форма тела не меняется.

import { TAU, star } from './sceneKit';

export type ShellName = 'white' | 'mint' | 'pink' | 'lavender' | 'sky' | 'sun' | 'graphite';

export interface Shell {
  /** градиент корпуса сверху вниз */
  top: string;
  mid: string;
  bottom: string;
  /** «ушки» */
  ear: string;
  /** сила блика на макушке (у тёмного корпуса слабее) */
  shine: number;
}

export const SHELLS: Record<ShellName, Shell> = {
  white: { top: '#ffffff', mid: '#eef1f5', bottom: '#cfd6de', ear: '#c9d0d8', shine: 0.9 },
  mint: { top: '#f4fffa', mid: '#cdf3e3', bottom: '#93d4ba', ear: '#88c9af', shine: 0.85 },
  pink: { top: '#fff6fa', mid: '#ffd6e8', bottom: '#efa6c5', ear: '#e49bbb', shine: 0.85 },
  lavender: { top: '#fbf7ff', mid: '#e0d4fb', bottom: '#b6a3e6', ear: '#ab98dc', shine: 0.85 },
  sky: { top: '#f6fbff', mid: '#d2e8fb', bottom: '#96c1e6', ear: '#8cb7dc', shine: 0.85 },
  sun: { top: '#fffdf3', mid: '#fbebb8', bottom: '#e5c472', ear: '#dab967', shine: 0.85 },
  graphite: { top: '#727b88', mid: '#4d5560', bottom: '#2e333b', ear: '#3b424c', shine: 0.35 },
};

export const SHELL_NAMES = Object.keys(SHELLS) as ShellName[];

export type Accessory = 'none' | 'santa' | 'pumpkin' | 'bow' | 'party' | 'flower';
/** в настройках: конкретный аксессуар или «по сезону» */
export type AccessoryChoice = Accessory | 'auto';

export const ACCESSORIES: Accessory[] = ['none', 'santa', 'pumpkin', 'bow', 'party', 'flower'];

/**
 * Что надеть «по сезону»: колпак в ваш день рождения, шапка Деда Мороза зимой,
 * тыква на Хэллоуин, бантик на День святого Валентина, цветочек в начале весны.
 * birthday — «ММ-ДД» или пусто.
 */
export function seasonalAccessory(d: Date, birthday: string, mimiBirthday = false): Accessory {
  if (mimiBirthday) return 'party';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const md = `${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (birthday && birthday === md) return 'party';
  if ((m === 12 && day >= 15) || (m === 1 && day <= 10)) return 'santa';
  if ((m === 10 && day >= 25) || (m === 11 && day === 1)) return 'pumpkin';
  if (m === 2 && day >= 12 && day <= 14) return 'bow';
  if (m === 3 && day <= 8) return 'flower';
  return 'none';
}

/**
 * Нарисовать аксессуар в координатах головы (макушка около y = 26, центр x = 150).
 * turn — поворот головы -1..1: вещь на голове чуть съезжает вместе с ней.
 * accent — цвет глаз, для праздничного колпака.
 */
export function drawAccessory(c: CanvasRenderingContext2D, a: Accessory, turn: number, accent: string) {
  if (a === 'none') return;
  const dx = turn * 12;
  c.save();
  c.translate(dx, 0);
  c.lineJoin = 'round';
  const outline = 'rgba(30,40,55,0.28)';
  c.strokeStyle = outline;
  c.lineWidth = 1.5;
  // мелкие вещи крупнее, чтобы читались на маленьком роботе; масштаб — от точки крепления
  const grow = (x: number, y: number, k = 1.4) => {
    c.translate(x, y);
    c.scale(k, k);
    c.translate(-x, -y);
  };

  if (a === 'santa') {
    // красный колпак, кончик свисает вправо, белый помпон и меховой отворот
    c.beginPath();
    c.moveTo(92, 34);
    c.quadraticCurveTo(118, -8, 170, -14);
    c.quadraticCurveTo(206, -16, 226, 10);
    c.quadraticCurveTo(212, 4, 200, 10);
    c.quadraticCurveTo(212, 22, 208, 34);
    c.closePath();
    c.fillStyle = '#e23b45';
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.beginPath();
    c.ellipse(140, 10, 26, 8, -0.35, 0, TAU);
    c.fill();
    roundRectPath(c, 84, 26, 132, 18, 9);
    c.fillStyle = '#f7f8fa';
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(228, 14, 10, 0, TAU);
    c.fillStyle = '#f7f8fa';
    c.fill();
    c.stroke();
  } else if (a === 'pumpkin') {
    // маленькая тыква на макушке, чуть слева
    const x = 128;
    const y = 16;
    grow(x, 30);
    c.fillStyle = '#4f8a3a';
    roundRectPath(c, x - 3, y - 26, 7, 12, 3);
    c.fill();
    for (const [ox, w] of [
      [-16, 15],
      [16, 15],
      [-7, 15],
      [7, 15],
      [0, 14],
    ]) {
      c.beginPath();
      c.ellipse(x + ox, y, w, 17, 0, 0, TAU);
      c.fillStyle = ox === 0 ? '#ff9a2e' : '#f2852a';
      c.fill();
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath();
    c.ellipse(x - 8, y - 7, 5, 3, -0.5, 0, TAU);
    c.fill();
    // завиток
    c.strokeStyle = '#4f8a3a';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x + 2, y - 22);
    c.quadraticCurveTo(x + 16, y - 30, x + 14, y - 18);
    c.stroke();
  } else if (a === 'bow') {
    // бантик сбоку на макушке
    const x = 204;
    const y = 30;
    grow(x, y);
    c.fillStyle = '#ff5c9a';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + s * 24, y - 22, x + s * 26, y - 2);
      c.quadraticCurveTo(x + s * 24, y + 16, x, y);
      c.fill();
      c.stroke();
    }
    c.beginPath();
    c.ellipse(x, y, 6, 7, 0, 0, TAU);
    c.fillStyle = '#e8467f';
    c.fill();
    c.stroke();
  } else if (a === 'party') {
    // праздничный колпак в полоску цвета глаз
    grow(156, 34, 1.15);
    c.save();
    c.beginPath();
    c.moveTo(126, 34);
    c.lineTo(156, -18);
    c.lineTo(186, 34);
    c.closePath();
    c.fillStyle = '#ffffff';
    c.fill();
    c.clip();
    c.fillStyle = accent;
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(156, 8 + i * 14);
      c.rotate(-0.5);
      c.fillRect(-40, -3, 80, 6);
      c.restore();
    }
    c.restore();
    c.beginPath();
    c.moveTo(126, 34);
    c.lineTo(156, -18);
    c.lineTo(186, 34);
    c.closePath();
    c.stroke();
    c.fillStyle = '#ffd23e';
    star(c, 156, -16, 9);
    c.fill();
    c.stroke();
  } else if (a === 'flower') {
    // ромашка сбоку и листик
    const x = 200;
    const y = 30;
    grow(x, y);
    c.fillStyle = '#5fb553';
    c.beginPath();
    c.ellipse(x - 16, y + 6, 10, 4.5, 0.6, 0, TAU);
    c.fill();
    for (let i = 0; i < 7; i++) {
      const ang = (i * TAU) / 7;
      c.beginPath();
      c.ellipse(x + Math.cos(ang) * 10, y + Math.sin(ang) * 10, 8, 5, ang, 0, TAU);
      c.fillStyle = i % 2 ? '#ffffff' : '#ffe1ee';
      c.fill();
      c.stroke();
    }
    c.beginPath();
    c.arc(x, y, 6.5, 0, TAU);
    c.fillStyle = '#ffc93e';
    c.fill();
    c.stroke();
  }
  c.restore();
}

function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
