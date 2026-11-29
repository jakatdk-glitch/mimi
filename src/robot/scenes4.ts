// Четвёртая волна сценок: собственные занятия робота («своя жизнь»).
// mug — пьёт из кружки, tinker — мастерит, find — что-то нашёл, yoyo — играет с йо-йо.
// Предметы рисуются в координатах окна (world) у ручек, находка — ещё и на экране лица.

import { backOut, clamp01, hold, ramp, smooth } from './anim';
import type { SceneName } from './emotions';
import { CX, CY, TAU, star } from './sceneKit';
import type { Scene } from './scenes';

/** где кисть правой и левой ручки в обычной позе (координаты окна) */
const HAND_R = { x: 206, y: 246 };
const HAND_L = { x: 94, y: 246 };
const MOUTH = { x: 150, y: 176 };
const FLOOR = 284;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** нарисовать находку одним цветом (для свечения экрана и в мире) */
export function drawFind(c: CanvasRenderingContext2D, id: string, x: number, y: number, r: number, color: string) {
  c.save();
  c.translate(x, y);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, r * 0.12);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  switch (id) {
    case 'pebble':
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.72, -0.2, 0, TAU);
      c.fill();
      break;
    case 'leaf':
      c.rotate(-0.6);
      c.beginPath();
      c.moveTo(0, -r);
      c.quadraticCurveTo(r * 0.9, 0, 0, r);
      c.quadraticCurveTo(-r * 0.9, 0, 0, -r);
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.moveTo(0, -r * 0.8);
      c.lineTo(0, r * 0.8);
      c.stroke();
      break;
    case 'button':
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        c.beginPath();
        c.arc(dx * r * 0.3, dy * r * 0.3, r * 0.14, 0, TAU);
        c.fill();
      }
      break;
    case 'bolt':
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        c.lineTo(Math.cos(a) * r * 0.6, -r * 0.4 + Math.sin(a) * r * 0.6 * 0.5);
      }
      c.closePath();
      c.fill();
      c.fillRect(-r * 0.22, -r * 0.35, r * 0.44, r * 1.3);
      break;
    case 'shell':
      c.beginPath();
      c.moveTo(-r, r * 0.5);
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i * Math.PI) / 8;
        c.lineTo(Math.cos(a) * r, r * 0.5 + Math.sin(a) * r * 1.1);
      }
      c.closePath();
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      for (let i = 1; i < 6; i++) {
        const a = Math.PI + (i * Math.PI) / 6;
        c.beginPath();
        c.moveTo(0, r * 0.5);
        c.lineTo(Math.cos(a) * r * 0.9, r * 0.5 + Math.sin(a) * r);
        c.stroke();
      }
      break;
    case 'feather':
      c.rotate(0.6);
      c.beginPath();
      c.moveTo(0, -r);
      c.quadraticCurveTo(r * 0.55, -r * 0.2, 0, r * 0.7);
      c.quadraticCurveTo(-r * 0.55, -r * 0.2, 0, -r);
      c.fill();
      c.beginPath();
      c.moveTo(0, -r * 0.6);
      c.lineTo(0, r * 1.05);
      c.stroke();
      break;
    case 'gear':
    case 'goldgear':
      c.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * TAU) / 16;
        const rr = i % 2 ? r * 0.75 : r;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.arc(0, 0, r * 0.3, 0, TAU);
      c.fill();
      break;
    case 'star':
      star(c, 0, 0, r);
      c.fill();
      break;
    case 'crystal':
      c.beginPath();
      c.moveTo(0, -r);
      c.lineTo(r * 0.7, -r * 0.3);
      c.lineTo(0, r);
      c.lineTo(-r * 0.7, -r * 0.3);
      c.closePath();
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.moveTo(-r * 0.7, -r * 0.3);
      c.lineTo(r * 0.7, -r * 0.3);
      c.stroke();
      break;
    case 'planet':
      c.beginPath();
      c.arc(0, 0, r * 0.6, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(0, 0, r * 1.05, r * 0.32, -0.35, 0, TAU);
      c.stroke();
      break;
  }
  c.restore();
}

export const WAVE4: Partial<Record<SceneName, Scene>> = {
  // ---------------- кружка (уютно попить) ----------------
  mug: {
    duration: 5,
    cues: [
      { t: 1.5, sound: 'gulp' },
      { t: 3.4, sound: 'gulp' },
    ],
    overlay: (t) => {
      const sip = hold(t, 0.9, 1.3, 1.7, 2.1) + hold(t, 2.9, 3.2, 3.5, 3.9);
      const w = hold(t, 0, 0.4, 4.5, 5);
      return {
        w,
        eyes: { smile: 0.55, lid: 0.25 + 0.35 * sip },
        mouth: { kind: sip > 0.4 ? 'o' : 'smile', amount: sip > 0.4 ? 0.8 : 0.5 },
        body: { armR: (0.45 + 1.0 * sip) * w, headY: 1.5 * sip },
        blush: 0.35 * ramp(t, 2.2, 2.8) * (1 - ramp(t, 4.4, 5)),
        still: 0.5,
      };
    },
    world(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.4, 4.5, 5);
      if (a <= 0) return;
      const sip = smooth(clamp01(hold(t, 0.9, 1.3, 1.7, 2.1) + hold(t, 2.9, 3.2, 3.5, 3.9)));
      const x = lerp(HAND_R.x - 10, MOUTH.x + 20, sip);
      const y = lerp(HAND_R.y - 6, MOUTH.y + 6, sip);
      c.globalAlpha = a;
      // кружка
      c.save();
      c.translate(x, y);
      c.rotate(-0.5 * sip);
      c.scale(1.4, 1.4);
      c.fillStyle = '#f2f4f7';
      c.strokeStyle = 'rgba(30,40,55,0.4)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(-11, -14, 22, 26, 4);
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(12, -1, 6, -Math.PI / 2, Math.PI / 2);
      c.stroke();
      c.fillStyle = s.rgb(0.9);
      c.fillRect(-11, -4, 22, 5);
      c.restore();
      // пар
      if (sip < 0.3) {
        c.strokeStyle = 'rgba(235,240,246,0.55)';
        c.lineWidth = 2;
        for (let i = 0; i < 2; i++) {
          const ph = t * 1.6 + i * 1.7;
          const u = ph % 1;
          c.globalAlpha = a * (1 - u) * 0.8;
          c.beginPath();
          c.moveTo(x - 4 + i * 8, y - 16 - u * 6);
          c.quadraticCurveTo(x + 4 + i * 8 + Math.sin(ph * 3) * 3, y - 24 - u * 10, x - 2 + i * 8, y - 32 - u * 12);
          c.stroke();
        }
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- мастерит (data.variant: 0 — получилось, 1 — ой, сломал) ----------------
  tinker: {
    duration: 6.6,
    cues: [
      { t: 1.0, sound: 'tick' },
      { t: 1.5, sound: 'tick' },
      { t: 2.0, sound: 'tick' },
      { t: 2.6, sound: 'tick' },
      { t: 3.1, sound: 'tick' },
      { t: 3.6, sound: 'tick' },
      { t: 4.2, sound: 'pop' },
    ],
    overlay: (t, _seed, data) => {
      const w = hold(t, 0, 0.5, 6.0, 6.6);
      const work = t > 0.8 && t < 4.1;
      const tap = work ? Math.abs(Math.sin((t - 0.8) * Math.PI * 2)) : 0;
      const oops = data.variant === 1 && t > 4.2;
      return {
        w,
        gaze: oops ? { x: -10, y: -14 } : { x: -20, y: 12 },
        still: 0.6,
        follow: 0,
        eyes: { smile: oops ? 0 : 0.35, lid: work ? 0.3 : 0 },
        body: { lean: -0.08 * w, headTilt: -0.06 * w, armL: (0.35 + 0.5 * tap) * w, headY: 2 * tap },
        mouth: { kind: oops ? 'o' : 'flat', amount: oops ? 1 : 0.4 },
      };
    },
    world(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.5, 6.0, 6.6);
      if (a <= 0) return;
      const oops = s.data.variant === 1;
      c.globalAlpha = a;
      // механизм на полу слева: коробочка с шестерёнкой и лампочкой (крупнее, чтобы читался)
      const mx = 50;
      const my = FLOOR - 26;
      c.save();
      c.translate(mx, FLOOR);
      c.scale(1.35, 1.35);
      c.translate(-mx, -FLOOR);
      c.fillStyle = '#c9d0d8';
      c.strokeStyle = 'rgba(30,40,55,0.45)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(mx - 22, my, 44, 26, 5);
      c.fill();
      c.stroke();
      const done = t > 4.2 && !oops;
      const spin = done ? (t - 4.2) * 6 : 0;
      c.save();
      c.translate(mx - 6, my + 12);
      c.rotate(spin);
      drawFind(c, 'gear', 0, 0, 8, '#8a96a8');
      c.restore();
      // лампочка: зелёная — работает, красная — сломалось
      c.fillStyle = t > 4.2 ? (oops ? '#ff5a5a' : '#5cff8a') : '#596270';
      c.beginPath();
      c.arc(mx + 12, my + 8, 3.5, 0, TAU);
      c.fill();
      if (done) {
        c.globalAlpha = a * (0.5 + 0.5 * Math.sin(t * 10));
        c.fillStyle = 'rgba(92,255,138,0.5)';
        c.beginPath();
        c.arc(mx + 12, my + 8, 8, 0, TAU);
        c.fill();
        c.globalAlpha = a;
      }
      c.restore();
      // гаечный ключ в левой ручке постукивает по механизму
      const work = t > 0.8 && t < 4.1;
      const tap = work ? Math.abs(Math.sin((t - 0.8) * Math.PI * 2)) : 0;
      c.save();
      c.translate(HAND_L.x - 6, HAND_L.y - 4 - 10 * tap);
      c.rotate(-0.9 - 0.5 * tap);
      c.scale(1.4, 1.4);
      c.fillStyle = '#9aa4b2';
      c.strokeStyle = 'rgba(30,40,55,0.5)';
      c.beginPath();
      c.roundRect(-3, 0, 6, 26, 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(0, 30, 7, 0.9, TAU - 0.9 + Math.PI);
      c.fill();
      c.stroke();
      c.restore();
      // искры при ударе
      if (work && tap < 0.25) {
        for (let i = 0; i < 4; i++) {
          const ang = -Math.PI / 2 + (i - 1.5) * 0.5 + Math.sin(t * 20 + i) * 0.2;
          const d = 6 + 10 * (1 - tap * 4);
          c.strokeStyle = s.rgb(0.9);
          c.beginPath();
          c.moveTo(mx + 14, my - 11);
          c.lineTo(mx + 14 + Math.cos(ang) * d, my - 11 + Math.sin(ang) * d);
          c.stroke();
        }
      }
      // ой: пружинка выскакивает и улетает
      if (oops && t > 4.2) {
        const u = t - 4.2;
        const sx = mx + 4 + 40 * u;
        const sy = my - 120 * u + 160 * u * u;
        c.strokeStyle = '#d8dde4';
        c.lineWidth = 2;
        c.beginPath();
        for (let i = 0; i <= 12; i++) c.lineTo(sx + Math.sin(i * 1.6) * 4, sy + i * 1.6);
        c.stroke();
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- нашёл что-то (data.item — что именно) ----------------
  find: {
    duration: 4.6,
    cues: [
      { t: 0.9, sound: 'pip' },
      { t: 2.3, sound: 'twinkle' },
    ],
    hideEyes: (t) => hold(t, 2.2, 2.45, 3.8, 4.05),
    overlay: (t) => {
      const look = hold(t, 0, 0.4, 1.6, 2.0);
      const bend = hold(t, 1.1, 1.35, 1.5, 1.8);
      return {
        w: Math.max(look, hold(t, 2.0, 2.2, 4.1, 4.6)),
        gaze: { x: 16, y: 20 },
        still: 0.6,
        follow: 0,
        eyes: { smile: t > 2.0 ? 0.7 : 0.2 },
        body: { lean: 0.07 * look, headY: 4 * look, squash: 0.9 * bend, armR: 0.9 * bend + 1.2 * hold(t, 1.8, 2.1, 3.9, 4.3) },
        mouth: { kind: t > 2.0 ? 'smile' : 'o', amount: t > 0.9 ? 0.8 : 0.3 },
      };
    },
    world(c, s) {
      const t = s.t;
      const id = s.data.item ?? 'pebble';
      // лежит на полу, потом взлетает в ручку
      if (t < 1.4) {
        const a = ramp(t, 0.2, 0.5);
        c.globalAlpha = a;
        drawFind(c, id, 186, FLOOR - 6, 7, s.rgb(0.95));
        // мерцание — «что это там?»
        c.globalAlpha = a * (0.5 + 0.5 * Math.sin(t * 12));
        c.fillStyle = s.rgb(1);
        star(c, 196, FLOOR - 18, 4);
        c.fill();
      } else if (t < 2.2) {
        const u = smooth(clamp01((t - 1.4) / 0.6));
        c.globalAlpha = 1 - ramp(t, 2.0, 2.2);
        drawFind(c, id, lerp(186, HAND_R.x + 4, u), lerp(FLOOR - 6, HAND_R.y - 30, u) - 30 * Math.sin(Math.PI * u), 7 + 3 * u, s.rgb(0.95));
      }
      c.globalAlpha = 1;
    },
    screen(c, s) {
      // показывает находку на весь экран
      const a = hold(s.t, 2.2, 2.45, 3.8, 4.05);
      if (a <= 0) return;
      const id = s.data.item ?? 'pebble';
      const rare = ['gear', 'star', 'crystal', 'planet', 'goldgear'].includes(id);
      const pop = backOut(clamp01((s.t - 2.2) / 0.35));
      c.globalAlpha = a;
      if (rare) {
        // лучики вокруг редкой находки
        c.strokeStyle = s.rgb(0.5);
        c.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          const ang = (i * TAU) / 12 + s.t * 0.8;
          c.beginPath();
          c.moveTo(CX + Math.cos(ang) * 34, CY + Math.sin(ang) * 34);
          c.lineTo(CX + Math.cos(ang) * 50, CY + Math.sin(ang) * 50);
          c.stroke();
        }
      }
      drawFind(c, id, CX, CY, 26 * pop, s.rgb(1));
      c.globalAlpha = 1;
    },
  },

  // ---------------- йо-йо ----------------
  yoyo: {
    duration: 4.4,
    cues: [
      { t: 0.5, sound: 'pip' },
      { t: 1.4, sound: 'pip' },
      { t: 2.3, sound: 'pip' },
      { t: 3.2, sound: 'pip' },
    ],
    overlay: (t) => {
      const w = hold(t, 0, 0.3, 4.0, 4.4);
      const u = yoyoPhase(t);
      return {
        w,
        eyes: { smile: 0.6 },
        gaze: { x: 22, y: -6 + 26 * u },
        still: 0.7,
        follow: 0,
        body: { armR: (0.7 + 0.25 * (1 - u)) * w, headY: 2 * u },
        mouth: { kind: 'smile', amount: 0.7 },
      };
    },
    world(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.3, 4.0, 4.4);
      if (a <= 0) return;
      const u = yoyoPhase(t);
      const hx = HAND_R.x + 14;
      const hy = HAND_R.y - 16;
      const y = lerp(hy + 6, FLOOR - 12, u);
      c.globalAlpha = a;
      c.strokeStyle = 'rgba(235,240,246,0.8)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(hx, hy);
      c.lineTo(hx, y);
      c.stroke();
      c.save();
      c.translate(hx, y);
      c.rotate(t * 14);
      c.fillStyle = s.rgb(1);
      c.beginPath();
      c.arc(0, 0, 11, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(15,20,28,0.6)';
      c.fillRect(-11, -2, 22, 4);
      c.restore();
      c.globalAlpha = 1;
    },
  },
};

/** 0 — у ручки, 1 — внизу; четыре броска за сценку */
function yoyoPhase(t: number) {
  if (t < 0.5 || t > 4.0) return 0;
  const p = ((t - 0.5) / 0.9) % 1;
  return Math.sin(Math.PI * p);
}
