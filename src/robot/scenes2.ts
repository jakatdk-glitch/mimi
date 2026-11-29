// Вторая волна сценок «экрана-театра»: сон, праздники, связь с компьютером и прочие мелочи.

import { backOut, blinkAt, clamp01, hold, noise, pulse, ramp, smooth } from './anim';
import type { SceneName } from './emotions';
import { tr } from '../i18n';
import { CX, CY, FACE, TAU, popText, tri } from './sceneKit';
import type { Scene } from './scenes';

function heart(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c.beginPath();
  c.moveTo(cx, cy + s * 0.42);
  c.bezierCurveTo(cx - s * 0.1, cy + s * 0.34, cx - s * 0.55, cy + s * 0.08, cx - s * 0.55, cy - s * 0.17);
  c.bezierCurveTo(cx - s * 0.55, cy - s * 0.47, cx - s * 0.15, cy - s * 0.55, cx, cy - s * 0.27);
  c.bezierCurveTo(cx + s * 0.15, cy - s * 0.55, cx + s * 0.55, cy - s * 0.47, cx + s * 0.55, cy - s * 0.17);
  c.bezierCurveTo(cx + s * 0.55, cy + s * 0.08, cx + s * 0.1, cy + s * 0.34, cx, cy + s * 0.42);
  c.closePath();
}

function puff(c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
  c.fillStyle = `rgba(235,240,246,${alpha})`;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.arc(x + r * 0.7, y + r * 0.2, r * 0.7, 0, TAU);
  c.arc(x - r * 0.7, y + r * 0.25, r * 0.6, 0, TAU);
  c.fill();
}

function gear(c: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number) {
  const teeth = 8;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i * Math.PI) / teeth;
    const rr = i % 2 ? r * 0.78 : r;
    c.lineTo(Math.cos(a0 - 0.12) * rr, Math.sin(a0 - 0.12) * rr);
    c.lineTo(Math.cos(a0 + 0.12) * rr, Math.sin(a0 + 0.12) * rr);
  }
  c.closePath();
  c.moveTo(r * 0.32, 0);
  c.arc(0, 0, r * 0.32, 0, TAU, true);
  c.fill('evenodd');
  c.restore();
}

// ---------- змейка ----------
const SNAKE = { cell: 9, x: 66, y: 58, cols: 19, rows: 14, speed: 14, start: 0.4 };
const SNAKE_PATH: { x: number; y: number }[] = (() => {
  const moves = 'R'.repeat(8) + 'D'.repeat(4) + 'R'.repeat(6) + 'U'.repeat(7) + 'L'.repeat(12) + 'D'.repeat(8) + 'R'.repeat(16);
  const out = [{ x: 2, y: 6 }];
  for (const m of moves) {
    const p = out[out.length - 1];
    out.push({ x: p.x + (m === 'R' ? 1 : m === 'L' ? -1 : 0), y: p.y + (m === 'D' ? 1 : m === 'U' ? -1 : 0) });
  }
  return out;
})();
const SNAKE_FOOD = [10, 31];
const SNAKE_CRASH = SNAKE_PATH.findIndex((p) => p.x >= SNAKE.cols);
const snakeTime = (i: number) => SNAKE.start + i / SNAKE.speed;

// ---------- плач: две струйки слёз ----------
const tearStream = (c: CanvasRenderingContext2D, t: number, side: -1 | 1, alpha: number) => {
  for (let i = 0; i < 9; i++) {
    const ph = (t * 1.8 + i / 9) % 1;
    const x = CX + side * (40 + 70 * ph);
    const y = 140 - 30 * Math.sin(Math.PI * ph * 0.9) + 60 * ph * ph;
    c.fillStyle = `rgba(120,190,255,${Math.min(1, alpha * 1.2) * (1 - ph * 0.5)})`;
    c.beginPath();
    c.arc(x, y, 4.5 - ph * 1.5, 0, TAU);
    c.fill();
  }
};

export const WAVE2: Partial<Record<SceneName, Scene>> = {
  // ---------------- пар из ушей ----------------
  steam: {
    duration: 2.6,
    cues: [{ t: 0.05, sound: 'steam' }],
    overlay: (t) => ({ body: { tremble: 0.5 * hold(t, 0, 0.1, 2.0, 2.5), headY: 1.5 } }),
    head(c, s) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const tt = s.t - i * 0.35;
          if (tt < 0 || tt > 1.3) continue;
          const x = CX + side * (112 + 26 * tt) + Math.sin(tt * 8 + i) * 3;
          puff(c, x, 112 - 46 * tt, 5 + 9 * tt, 0.75 * (1 - tt / 1.3));
        }
      }
    },
  },

  // ---------------- мыльный пузырь ----------------
  bubbles: {
    duration: 4.2,
    cues: [
      { t: 0.3, sound: 'blow' },
      { t: 2.6, sound: 'pop' },
    ],
    overlay: (t) => {
      const grow = hold(t, 0.25, 0.4, 2.55, 2.6);
      const b = blinkAt(t, 2.7, 0.14);
      return {
        w: hold(t, 0.1, 0.3, 3.6, 4.1),
        // глаза сводятся к пузырю
        left: { x: 5 * grow },
        right: { x: -5 * grow },
        gaze: { x: 0, y: 9 * grow },
        follow: 0,
        open: [b, b],
        scaleL: [1 + 0.12 * hold(t, 2.6, 2.65, 3.0, 3.4), 1 + 0.15 * hold(t, 2.6, 2.65, 3.0, 3.4)],
        scaleR: [1 + 0.12 * hold(t, 2.6, 2.65, 3.0, 3.4), 1 + 0.15 * hold(t, 2.6, 2.65, 3.0, 3.4)],
        mouth: { kind: 'o', amount: 0.5 * grow },
      };
    },
    screen(c, s) {
      const t = s.t;
      if (t > 0.3 && t < 2.6) {
        const r = 3 + 30 * smooth((t - 0.3) / 2.1);
        const y = 162 - r - 6 * ramp(t, 1.8, 2.6);
        const wob = 1 + 0.06 * Math.sin(t * 9);
        c.strokeStyle = s.rgb(0.9);
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(CX, y, r * wob, r / wob, 0, 0, TAU);
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.7)';
        c.beginPath();
        c.arc(CX - r * 0.4, y - r * 0.4, Math.max(1, r * 0.15), 0, TAU);
        c.fill();
      }
      // хлоп — капельки по кругу
      const u = (t - 2.6) / 0.35;
      if (u > 0 && u < 1) {
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10;
          c.fillStyle = s.rgb(1 - u);
          c.fillRect(CX + Math.cos(a) * (20 + 18 * u) - 1.5, 128 + Math.sin(a) * (20 + 18 * u) - 1.5, 3, 3);
        }
      }
    },
  },

  // ---------------- змейка ----------------
  snake: {
    duration: snakeTime(SNAKE_CRASH) + 0.9,
    cues: [
      ...SNAKE_FOOD.map((i) => ({ t: snakeTime(i), sound: 'pip' as const })),
      { t: snakeTime(SNAKE_CRASH), sound: 'crash' },
    ],
    hideEyes: (t) => ramp(t, 0.1, 0.35) * (1 - ramp(t, snakeTime(SNAKE_CRASH) + 0.3, snakeTime(SNAKE_CRASH) + 0.6)),
    overlay: (t) => {
      const end = snakeTime(SNAKE_CRASH);
      const b = blinkAt(t, end + 0.7, 0.14);
      return { open: [b, b], body: { headTilt: 0.04 * Math.sin(t * 2) }, scaleL: [1, 1], scaleR: [1, 1] };
    },
    screen(c, s) {
      const t = s.t;
      const end = snakeTime(SNAKE_CRASH);
      const a = ramp(t, 0.1, 0.35) * (1 - ramp(t, end + 0.3, end + 0.6));
      if (a <= 0) return;
      const head = Math.min(SNAKE_CRASH - 1, Math.max(0, Math.floor((t - SNAKE.start) * SNAKE.speed)));
      const eaten = SNAKE_FOOD.filter((i) => head >= i).length;
      const len = 3 + eaten * 2;
      const cell = (p: { x: number; y: number }) => ({ x: SNAKE.x + p.x * SNAKE.cell, y: SNAKE.y + p.y * SNAKE.cell });
      // рамка поля
      c.strokeStyle = s.rgb(0.25 * a);
      c.lineWidth = 1;
      c.strokeRect(SNAKE.x - 1, SNAKE.y - 1, SNAKE.cols * SNAKE.cell + 2, SNAKE.rows * SNAKE.cell + 2);
      // еда
      for (const i of SNAKE_FOOD) {
        if (head >= i) continue;
        const p = cell(SNAKE_PATH[i]);
        c.fillStyle = `rgba(255,120,150,${a * (0.6 + 0.4 * Math.sin(t * 12))})`;
        c.fillRect(p.x + 2, p.y + 2, SNAKE.cell - 4, SNAKE.cell - 4);
      }
      // змейка (при столкновении мигает)
      const crashed = t > end;
      if (crashed && !s.calm && Math.floor(t * 10) % 2) return;
      for (let k = 0; k < len; k++) {
        const idx = head - k;
        if (idx < 0) break;
        const p = cell(SNAKE_PATH[idx]);
        c.fillStyle = s.rgb(a * (k === 0 ? 1 : 0.75));
        c.fillRect(p.x + 1, p.y + 1, SNAKE.cell - 2, SNAKE.cell - 2);
      }
    },
    then: { emotion: 'confused', ms: 1200 },
  },

  // ---------------- зевок с потягиванием ----------------
  yawn: {
    duration: 2.7,
    cues: [{ t: 0.2, sound: 'yawn' }],
    overlay: (t) => {
      const k = hold(t, 0.1, 0.7, 1.7, 2.3);
      const o = 1 - 0.85 * k;
      return {
        w: k,
        eyes: { lid: 0.3, smile: 0.4 },
        open: [o, o],
        gaze: { x: 0, y: -4 },
        body: { headY: -3 * k, headTilt: -0.05 * k, armL: 1.8 * k, armR: 1.8 * k, squash: -0.6 * k },
        mouth: { kind: 'yawn', amount: k },
      };
    },
  },

  // ---------------- сон про овечек ----------------
  dream: {
    duration: 8,
    head(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.8, 7.2, 8);
      // облачко мысли над головой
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
      c.ellipse(212, 18, 40, 22, 0, 0, TAU);
      c.fill();
      c.stroke();
      // заборчик
      c.strokeStyle = `rgba(235,240,246,${0.7 * a})`;
      c.beginPath();
      c.moveTo(208, 31);
      c.lineTo(208, 20);
      c.moveTo(216, 31);
      c.lineTo(216, 20);
      c.moveTo(204, 24);
      c.lineTo(220, 24);
      c.stroke();
      // овечка прыгает через забор
      const n = Math.floor(t / 1.7);
      const ph = (t % 1.7) / 1.7;
      const x = 182 + 60 * ph;
      const y = 28 - 16 * Math.sin(Math.PI * clamp01((ph - 0.3) / 0.4));
      const sa = a * (ph < 0.1 ? ph / 0.1 : ph > 0.9 ? (1 - ph) / 0.1 : 1);
      c.fillStyle = `rgba(250,252,255,${sa})`;
      c.beginPath();
      c.arc(x, y - 3, 4.5, 0, TAU);
      c.arc(x + 3.5, y - 4, 3.5, 0, TAU);
      c.arc(x - 3.5, y - 2, 3.5, 0, TAU);
      c.fill();
      c.fillStyle = `rgba(60,66,78,${sa})`;
      c.fillRect(x + 4.5, y - 6, 3, 3);
      c.fillRect(x - 3, y, 1.5, 3);
      c.fillRect(x + 2, y, 1.5, 3);
      c.font = '700 9px "Segoe UI", sans-serif';
      c.fillStyle = `rgba(235,240,246,${0.8 * a})`;
      c.fillText(String(n + 1), 238, 8);
    },
  },

  // ---------------- шестерёнки вместо глаз ----------------
  gears: {
    duration: 4,
    cues: [
      { t: 0.3, sound: 'tick' },
      { t: 1.3, sound: 'tick' },
      { t: 2.3, sound: 'tick' },
    ],
    hideEyes: (t) => hold(t, 0.1, 0.4, 3.3, 3.7),
    overlay: (t) => ({ body: { headTilt: -0.06 * hold(t, 0.1, 0.4, 3.3, 3.7), armR: 0.9 * hold(t, 0.1, 0.4, 3.3, 3.7) } }),
    screen(c, s) {
      const a = hold(s.t, 0.1, 0.4, 3.3, 3.7);
      if (a <= 0) return;
      c.fillStyle = s.rgb(a);
      // шестерёнки цепляются друг за друга: вращаются в разные стороны
      gear(c, 113, 118, 24, s.t * 2.2);
      gear(c, 187, 118, 24, -s.t * 2.2 + 0.2);
      gear(c, CX, 92, 12, s.t * 4.4 + 0.1);
    },
  },

  // ---------------- большое сердце ----------------
  bigheart: {
    duration: 3.2,
    cues: [0.25, 0.45, 1.35, 1.55, 2.45, 2.65].map((t) => ({ t, sound: 'heartbeat' as const })),
    hideEyes: (t) => hold(t, 0.05, 0.25, 2.8, 3.1),
    overlay: (t) => ({ blush: hold(t, 0.1, 0.4, 2.8, 3.1), body: { headTilt: 0.06 }, glow: 1.2 }),
    screen(c, s) {
      const t = s.t;
      const a = hold(t, 0.05, 0.25, 2.8, 3.1);
      if (a <= 0) return;
      const ph = t % 1.1;
      const beat = 1 + 0.12 * pulse(ph, 0.25, 0.06) + 0.08 * pulse(ph, 0.45, 0.06);
      c.fillStyle = `rgba(255,95,140,${a})`;
      c.shadowColor = 'rgba(255,95,140,0.9)';
      heart(c, CX, CY + 6, 96 * beat * backOut(clamp01((t - 0.05) / 0.3)));
      c.fill();
    },
  },

  // ---------------- ручьи слёз ----------------
  crying: {
    duration: 6,
    cues: [
      { t: 0.1, sound: 'sob' },
      { t: 2.2, sound: 'sob' },
      { t: 4.2, sound: 'sob' },
    ],
    overlay: (t) => {
      const k = hold(t, 0, 0.3, 5.4, 6);
      return {
        w: k,
        eyes: { h: 30, lid: 0.15, tilt: -0.7, smile: 0.5 },
        mouth: { kind: 'wobble', amount: 1 },
        body: { tremble: 0.5 * k, headY: 2 * k },
      };
    },
    head(c, s) {
      const a = hold(s.t, 0, 0.4, 5.4, 6);
      tearStream(c, s.t, -1, a);
      tearStream(c, s.t + 0.27, 1, a);
    },
  },

  // ---------------- тёмные очки ----------------
  sunglasses: {
    duration: 3.6,
    cues: [{ t: 0.05, sound: 'cool' }],
    overlay: (t) => {
      const k = hold(t, 0, 0.2, 3.0, 3.5);
      return { w: k, eyes: { lid: 0.25, smile: 0.2 }, body: { headTilt: 0.07 * k, lean: -0.03 * k }, mouth: { kind: 'smile', amount: k } };
    },
    head(c, s) {
      const t = s.t;
      const down = backOut(clamp01(t / 0.45));
      const up = smooth(ramp(t, 3.0, 3.5));
      const y = 40 + 74 * down - 120 * up;
      c.save();
      c.translate(0, y - 114);
      c.fillStyle = '#0b0d12';
      c.strokeStyle = '#3a4252';
      c.lineWidth = 2;
      for (const x of [113, 187]) {
        c.beginPath();
        c.moveTo(x - 32, 104);
        c.lineTo(x + 32, 104);
        c.quadraticCurveTo(x + 30, 136, x, 136);
        c.quadraticCurveTo(x - 30, 136, x - 32, 104);
        c.fill();
        c.stroke();
      }
      c.fillRect(140, 104, 20, 5);
      // блик пробегает по стёклам
      const g = ramp(t, 0.6, 1.2);
      if (g > 0 && g < 1) {
        c.strokeStyle = 'rgba(255,255,255,0.5)';
        c.lineWidth = 4;
        c.beginPath();
        const gx = 80 + 140 * g;
        c.moveTo(gx, 106);
        c.lineTo(gx - 12, 132);
        c.stroke();
      }
      c.restore();
    },
  },

  // ---------------- капля пота ----------------
  sweat: {
    duration: 2.2,
    cues: [{ t: 0.2, sound: 'drip' }],
    overlay: (t) => {
      const k = hold(t, 0, 0.2, 1.8, 2.2);
      return { w: k, scaleL: [0.92, 0.92], scaleR: [0.92, 0.92], mouth: { kind: 'flat', amount: 0.5 * k } };
    },
    head(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.25, 1.7, 2.1);
      if (a <= 0) return;
      const u = smooth(ramp(t, 0.3, 1.8));
      const x = 236 + 16 * u;
      const y = 56 + 54 * u;
      c.fillStyle = `rgba(150,210,255,${0.95 * a})`;
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI);
      c.lineTo(x, y - 13);
      c.closePath();
      c.fill();
      c.fillStyle = `rgba(255,255,255,${0.8 * a})`;
      c.beginPath();
      c.arc(x - 2, y + 1, 1.6, 0, TAU);
      c.fill();
    },
  },

  // ---------------- сканер ----------------
  scan: {
    duration: 2.2,
    cues: [
      { t: 0.1, sound: 'scan' },
      { t: 1.65, sound: 'ding' },
    ],
    overlay: (t) => ({ follow: 1, scaleL: [1.05, 1.05], scaleR: [1.05, 1.05], open: [blinkAt(t, 1.6, 0.14), blinkAt(t, 1.6, 0.14)] }),
    screen(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.1, 1.5, 1.8);
      // сетка
      c.strokeStyle = s.rgb(0.12 * a);
      c.lineWidth = 1;
      for (let x = FACE.x; x < FACE.x + FACE.w; x += 12) {
        c.beginPath();
        c.moveTo(x, FACE.y);
        c.lineTo(x, FACE.y + FACE.h);
        c.stroke();
      }
      // линия сканирования: вниз и обратно
      const y = FACE.y + FACE.h * tri(clamp01(t / 1.5) * 1.0, 1);
      if (a > 0) {
        const g = c.createLinearGradient(0, y - 14, 0, y + 2);
        g.addColorStop(0, s.rgb(0));
        g.addColorStop(1, s.rgb(0.35 * a));
        c.fillStyle = g;
        c.fillRect(FACE.x, y - 14, FACE.w, 16);
        c.fillStyle = s.rgb(a);
        c.fillRect(FACE.x, y, FACE.w, 2);
      }
      popText(c, '✓', 222, 70, backOut(clamp01((t - 1.6) / 0.2)) * (1 - ramp(t, 1.95, 2.2)), s.rgb(1), 22);
    },
  },

  // ---------------- перегрев ----------------
  overheat: {
    duration: 4,
    cues: [{ t: 0.05, sound: 'fan' }],
    overlay: (t) => {
      const k = hold(t, 0, 0.4, 3.4, 4);
      return {
        w: k,
        eyes: { lid: 0.35, smile: 0 },
        mouth: { kind: 'wobble', amount: 0.8 * k },
        blush: k,
        glow: 1 + 0.2 * Math.sin(t * 6),
        body: { headY: 2 * k },
      };
    },
    screen(c, s) {
      const k = hold(s.t, 0, 0.4, 3.4, 4);
      c.fillStyle = `rgba(255,70,30,${(0.12 + (s.calm ? 0 : 0.08 * Math.sin(s.t * 6))) * k})`;
      c.fillRect(FACE.x, FACE.y, FACE.w, FACE.h);
    },
    head(c, s) {
      const k = hold(s.t, 0, 0.4, 3.4, 4);
      // волны жара над головой
      c.strokeStyle = `rgba(255,150,90,${0.7 * k})`;
      c.lineWidth = 2.5;
      c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const x0 = 118 + i * 32;
        const ph = (s.t * 1.2 + i * 0.3) % 1;
        c.globalAlpha = 1 - ph;
        c.beginPath();
        for (let j = 0; j <= 10; j++) {
          const y = 20 - ph * 20 - j * 2.4;
          const x = x0 + Math.sin(j * 0.9 + s.t * 8) * 4;
          if (j === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- батарейка садится ----------------
  lowbattery: {
    duration: 3.4,
    cues: [
      { t: 0.4, sound: 'lowbat' },
      { t: 1.4, sound: 'lowbat' },
    ],
    hideEyes: (t) => hold(t, 0.1, 0.3, 2.7, 3.0),
    screen(c, s) {
      const a = hold(s.t, 0.1, 0.3, 2.7, 3.0);
      if (a <= 0) return;
      c.strokeStyle = s.rgb(a);
      c.lineWidth = 3;
      c.strokeRect(CX - 34, CY - 16, 64, 32);
      c.fillStyle = s.rgb(a);
      c.fillRect(CX + 32, CY - 7, 6, 14);
      // мигающий красный остаток
      if (s.calm || Math.floor(s.t * 3) % 2 === 0) {
        c.fillStyle = `rgba(255,70,60,${a})`;
        c.shadowColor = 'rgba(255,70,60,0.9)';
        c.fillRect(CX - 29, CY - 11, 12, 22);
      }
    },
    then: { emotion: 'sleepy', ms: 4000 },
  },

  // ---------------- часики (каждый час) ----------------
  clock: {
    duration: 2.8,
    cues: [
      { t: 0.65, sound: 'chime' },
      { t: 1.15, sound: 'chime' },
    ],
    hideEyes: (t) => hold(t, 0.05, 0.25, 2.3, 2.6),
    screen(c, s) {
      const a = hold(s.t, 0.05, 0.25, 2.3, 2.6);
      if (a <= 0) return;
      const hour = s.data.hour ?? new Date().getHours();
      const minute = s.data.minute ?? new Date().getMinutes();
      c.strokeStyle = s.rgb(a);
      c.fillStyle = s.rgb(a);
      c.lineWidth = 3;
      c.beginPath();
      c.arc(CX, CY, 46, 0, TAU);
      c.stroke();
      for (let i = 0; i < 12; i++) {
        const ang = (i * TAU) / 12;
        const r0 = i % 3 === 0 ? 36 : 40;
        c.lineWidth = i % 3 === 0 ? 3 : 1.5;
        c.beginPath();
        c.moveTo(CX + Math.sin(ang) * r0, CY - Math.cos(ang) * r0);
        c.lineTo(CX + Math.sin(ang) * 44, CY - Math.cos(ang) * 44);
        c.stroke();
      }
      // стрелки быстро «докручиваются» до текущего времени
      const spin = backOut(clamp01((s.t - 0.15) / 0.5));
      const hAng = (((hour % 12) + minute / 60) / 12) * TAU * spin;
      const mAng = (minute / 60) * TAU * spin + (1 - spin) * TAU * 2;
      c.lineCap = 'round';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(CX, CY);
      c.lineTo(CX + Math.sin(hAng) * 22, CY - Math.cos(hAng) * 22);
      c.stroke();
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(CX, CY);
      c.lineTo(CX + Math.sin(mAng) * 34, CY - Math.cos(mAng) * 34);
      c.stroke();
      c.beginPath();
      c.arc(CX, CY, 3.5, 0, TAU);
      c.fill();
    },
  },

  // ---------------- счёт мини-игры ----------------
  score: {
    duration: 2.4,
    cues: [{ t: 0.15, sound: 'ding' }],
    hideEyes: (t) => hold(t, 0.05, 0.2, 2.05, 2.35),
    screen(c, s) {
      const a = hold(s.t, 0.05, 0.2, 2.05, 2.35);
      if (a <= 0) return;
      // без данных (раскадровка, отладка) — пример счёта
      const text = s.data.text ?? '2 : 1';
      popText(c, text, CX, CY, backOut(clamp01((s.t - 0.08) / 0.35)) * a, s.rgb(1), text.length > 4 ? 30 : 44);
    },
  },

  // ---------------- эквалайзер (тихая музыка) ----------------
  equalizer: {
    duration: 1,
    loop: true,
    overlay: (t, _seed, data) => {
      const lv = data.levels ?? { bass: 0, mid: 0, treble: 0 };
      return { eyes: { smile: 0.3, y: -6 }, body: { headY: 2.5 * lv.bass, headTilt: 0.04 * Math.sin(t * 2) } };
    },
    screen(c, s) {
      const lv = s.data.levels ?? { bass: 0, mid: 0, treble: 0 };
      const a = ramp(s.t, 0, 0.4);
      const bars = 9;
      for (let i = 0; i < bars; i++) {
        const u = i / (bars - 1);
        const base = u < 0.33 ? lv.bass : u < 0.66 ? lv.mid : lv.treble;
        const h = 4 + 30 * clamp01(base * (0.6 + 0.4 * Math.sin(s.t * (7 + i) + i * 1.7) ** 2));
        c.fillStyle = s.rgb(a * 0.85);
        c.fillRect(CX - 58 + i * 13, 180 - h, 9, h);
      }
    },
  },

  // ---------------- снег (зимой) ----------------
  snow: {
    duration: 9,
    cues: [{ t: 0.3, sound: 'twinkle' }],
    overlay: (t) => {
      const shake = hold(t, 7.4, 7.5, 8.0, 8.2);
      return {
        w: hold(t, 0, 0.5, 2.0, 2.6),
        gaze: { x: 0, y: -12 },
        eyes: { smile: 0.4 },
        body: { headTilt: 0.12 * shake * Math.sin(t * 40), x: 2 * shake * Math.sin(t * 40) },
      };
    },
    world(c, s) {
      const t = s.t;
      const a = hold(t, 0, 1, 7.6, 9);
      for (let i = 0; i < 34; i++) {
        const speed = 18 + 22 * noise(s.seed, i);
        const y = (((noise(s.seed, i + 40) * 300 + t * speed) % 320) + 320) % 320 - 10;
        const x = noise(s.seed, i + 80) * 300 + Math.sin(t * 1.5 + i) * 8;
        c.fillStyle = `rgba(255,255,255,${0.85 * a})`;
        c.beginPath();
        c.arc(x, y, 1.2 + 1.8 * noise(s.seed, i + 120), 0, TAU);
        c.fill();
      }
    },
    head(c, s) {
      // на макушке копится снежная шапка, в конце робот её стряхивает
      const t = s.t;
      const pile = ramp(t, 1, 7.4);
      const fall = ramp(t, 8.0, 8.8);
      if (pile <= 0 || fall >= 1) return;
      // голова белая, поэтому снег чуть голубоватый и с контуром, иначе его не видно
      const y = 30 + 40 * fall * fall;
      c.fillStyle = `rgba(232,244,255,${1 - fall})`;
      c.strokeStyle = `rgba(140,170,210,${0.8 * (1 - fall)})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(CX - 64 * pile, y);
      for (let i = 0; i <= 8; i++) {
        const x = CX - 64 * pile + (i * 128 * pile) / 8;
        c.lineTo(x, y - 12 * pile * Math.sin((Math.PI * i) / 8) - (i % 2 ? 3 * pile : 0));
      }
      c.closePath();
      c.fill();
      c.stroke();
    },
  },

  // ---------------- Новый год ----------------
  newyear: {
    duration: 4.2,
    next: 'confetti',
    cues: [
      { t: 0.3, sound: 'firework' },
      { t: 1.0, sound: 'firework' },
      { t: 1.7, sound: 'firework' },
    ],
    hideEyes: (t) => hold(t, 0.1, 0.3, 3.6, 4.0),
    screen(c, s) {
      const a = hold(s.t, 0.1, 0.3, 3.6, 4.0);
      popText(c, s.data.text ?? String(new Date().getFullYear()), CX, CY, backOut(clamp01((s.t - 0.2) / 0.3)) * a, s.rgb(1), 40);
    },
    world(c, s) {
      const colors = ['255,92,138', '255,214,90', '62,240,255', '105,219,124', '180,140,255'];
      const shots = [
        { at: 0.3, x: 60, y: 60 },
        { at: 1.0, x: 240, y: 50 },
        { at: 1.7, x: 150, y: 20 },
      ];
      // variant 1 — та самая полночь после отсчёта: салют пышнее
      if (s.data.variant === 1) shots.push({ at: 0.65, x: 200, y: 26 }, { at: 1.35, x: 96, y: 30 }, { at: 2.1, x: 40, y: 24 }, { at: 2.5, x: 262, y: 70 });
      shots.forEach((sh, k) => {
        const tt = s.t - sh.at;
        if (tt < 0 || tt > 1.4) return;
        for (let i = 0; i < 18; i++) {
          const ang = (i * TAU) / 18;
          const r = 50 * (1 - (1 - Math.min(1, tt / 0.8)) ** 2);
          c.fillStyle = `rgba(${colors[(i + k) % colors.length]},${1 - tt / 1.4})`;
          c.beginPath();
          c.arc(sh.x + Math.cos(ang) * r, sh.y + Math.sin(ang) * r + 20 * tt * tt, 2, 0, TAU);
          c.fill();
        }
      });
    },
  },

  // ---------------- день рождения ----------------
  birthday: {
    duration: 4.6,
    next: 'confetti',
    cues: [
      { t: 0.2, sound: 'rainbow' },
      { t: 3.0, sound: 'blow' },
    ],
    hideEyes: (t) => hold(t, 0.1, 0.3, 4.1, 4.5),
    overlay: (t) => ({ mouth: { kind: 'o', amount: hold(t, 2.8, 2.9, 3.3, 3.5) }, body: { lean: 0.05 * hold(t, 2.8, 2.9, 3.3, 3.5) } }),
    screen(c, s) {
      const t = s.t;
      const a = hold(t, 0.1, 0.3, 4.1, 4.5);
      if (a <= 0) return;
      c.shadowBlur = 0;
      // торт
      c.fillStyle = `rgba(255,170,200,${a})`;
      c.fillRect(CX - 40, CY + 10, 80, 26);
      c.fillStyle = `rgba(255,245,250,${a})`;
      c.fillRect(CX - 32, CY - 8, 64, 20);
      c.fillStyle = `rgba(255,120,160,${a})`;
      for (let i = 0; i < 8; i++) c.beginPath(), c.arc(CX - 35 + i * 10, CY + 10, 4, 0, Math.PI), c.fill();
      // свечки, после задувания — дымок
      const out = t > 3.05;
      for (let i = 0; i < 3; i++) {
        const x = CX - 18 + i * 18;
        c.fillStyle = `rgba(180,220,255,${a})`;
        c.fillRect(x - 2, CY - 22, 4, 14);
        if (!out) {
          const fl = 1 + 0.2 * Math.sin(t * 20 + i);
          c.fillStyle = `rgba(255,200,80,${a})`;
          c.beginPath();
          c.ellipse(x, CY - 28, 3 * fl, 5 * fl, 0, 0, TAU);
          c.fill();
        } else {
          const u = t - 3.05;
          c.fillStyle = `rgba(200,205,215,${a * Math.max(0, 0.6 - u * 0.5)})`;
          c.beginPath();
          c.arc(x + Math.sin(u * 5 + i) * 3, CY - 30 - u * 18, 3 + u * 4, 0, TAU);
          c.fill();
        }
      }
      popText(c, tr('С ДР!', 'HBD!'), CX, FACE.y + 18, backOut(clamp01((t - 0.3) / 0.3)) * a, s.rgb(1), 22);
    },
  },
};
