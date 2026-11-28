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

