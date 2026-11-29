// Общие помощники рисования для сценок «экрана-театра».

export const TAU = Math.PI * 2;
export const FACE = { x: 58, y: 50, w: 184, h: 136 };
export const CX = 150;
export const CY = 118;

/** треугольная волна 0..1..0 с периодом period */
export const tri = (t: number, period: number) => {
  const u = (((t / period) % 1) + 1) % 1;
  return u < 0.5 ? u * 2 : 2 - u * 2;
};

export function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
}

export function popText(c: CanvasRenderingContext2D, text: string, x: number, y: number, scale: number, fill: string, size = 18, rot = 0) {
  if (scale <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(scale, scale);
  c.font = `900 ${size}px "Segoe UI Black", "Segoe UI", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 4;
  c.strokeStyle = 'rgba(15,20,28,0.8)';
  c.strokeText(text, 0, 0);
  c.fillStyle = fill;
  c.fillText(text, 0, 0);
  c.restore();
}


/**
 * Луна в нужной фазе (0 — новолуние, 0.5 — полнолуние). Освещённая часть ограничена краем
 * диска и терминатором — полуэллипсом; растущая светится справа, убывающая — слева.
 * dim — заливка неосвещённой части («пепельный свет»), null — не рисовать.
 */
export function drawMoon(c: CanvasRenderingContext2D, x: number, y: number, r: number, phase: number, lit: string, dim: string | null) {
  const p = ((phase % 1) + 1) % 1;
  if (dim) {
    c.fillStyle = dim;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  const k = Math.cos(TAU * p);
  c.save();
  c.translate(x, y);
  // убывающая — зеркально
  if (p > 0.5) c.scale(-1, 1);
  c.fillStyle = lit;
  c.beginPath();
  // правый край диска сверху вниз, потом терминатор снизу вверх
  c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  c.ellipse(0, 0, Math.max(0.01, r * Math.abs(k)), r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
  c.closePath();
  c.fill();
  c.restore();
}

/** облачко мысли (сна) над головой справа: центр (212, 18), полуоси 40×22; a — прозрачность */
export const DREAM_CLOUD = { x: 212, y: 18, rx: 40, ry: 22 };

export function thoughtCloud(c: CanvasRenderingContext2D, a: number) {
  c.fillStyle = `rgba(235,240,246,${0.16 * a})`;
  c.strokeStyle = `rgba(235,240,246,${0.6 * a})`;
  c.lineWidth = 1.5;
  for (const [x, y, r] of [
    [232, 60, 3],
    [240, 46, 5],
  ]) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.stroke();
  }
  c.beginPath();
  c.ellipse(DREAM_CLOUD.x, DREAM_CLOUD.y, DREAM_CLOUD.rx, DREAM_CLOUD.ry, 0, 0, TAU);
  c.fill();
  c.stroke();
}
