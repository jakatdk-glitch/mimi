// Пятая волна сценок: то, что Mimi построил сам (проекты изобретателя).
// radio — слушает своё радио, telescope — смотрит в телескоп вверх, rocket — запуск ракеты.

import { backOut, clamp01, hold, ramp } from './anim';
import type { SceneName } from './emotions';
import { CX, CY, TAU, drawMoon, popText, star } from './sceneKit';
import { moonPhase } from './mind/sky';
import type { Scene } from './scenes';

const FLOOR = 284;

export const WAVE5: Partial<Record<SceneName, Scene>> = {
  // ---------------- радио (variant 1 — нет связи: одно шипение) ----------------
  radio: {
    duration: 5.5,
    cues: [{ t: 0.4, sound: 'twinkle' }],
    overlay: (t, _seed, data) => {
      const w = hold(t, 0, 0.4, 5.0, 5.5);
      if (data.variant === 1)
        return {
          w,
          gaze: { x: 18, y: 8 },
          still: 0.6,
          follow: 0,
          body: { headTilt: 0.12 * w * Math.sin(t * 1.3) },
          mouth: { kind: 'flat', amount: 0.6 },
        };
      return {
        w,
        eyes: { smile: 0.7, lid: 0.3 },
        gaze: { x: 18, y: 8 },
        still: 0.6,
        follow: 0,
        body: { headTilt: 0.09 * Math.sin(t * 4.2) * w, lean: 0.03 * Math.sin(t * 4.2) * w, y: -2 * Math.abs(Math.sin(t * 4.2)) * w },
        mouth: { kind: 'smile', amount: 0.7 },
      };
    },
    world(c, s) {
      const a = hold(s.t, 0, 0.4, 5.0, 5.5);
      if (a <= 0) return;
      const x = 246;
      const y = FLOOR - 30;
      c.globalAlpha = a;
      // антенна
      c.strokeStyle = '#9aa4b2';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x + 12, y);
      c.lineTo(x + 22, y - 26);
      c.stroke();
      c.fillStyle = s.rgb(1);
      c.beginPath();
      c.arc(x + 22, y - 26, 2.5, 0, TAU);
      c.fill();
      // корпус
      c.fillStyle = '#c98a5a';
      c.strokeStyle = 'rgba(30,40,55,0.45)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(x - 22, y, 44, 30, 6);
      c.fill();
      c.stroke();
      // динамик и ручка настройки
      c.fillStyle = 'rgba(30,20,15,0.55)';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.arc(x - 12 + i * 6, y + 9 + j * 6, 1.6, 0, TAU);
        c.fill();
      }
      c.fillStyle = s.rgb(0.9);
      c.beginPath();
      c.arc(x + 11, y + 15, 5, 0, TAU);
      c.fill();
      // нет связи: над антенной — зубцы помех
      if (s.data.variant === 1) {
        c.strokeStyle = s.rgb(0.8);
        c.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          const u = (s.t * 0.7 + i / 3) % 1;
          c.globalAlpha = a * (1 - u) * 0.9;
          c.beginPath();
          for (let k = 0; k <= 6; k++) {
            const px = x + 8 + k * 5;
            const py = y - 34 - u * 40 + (k % 2 ? -4 : 4) * (s.calm ? 0.6 : 1);
            if (k) c.lineTo(px, py);
            else c.moveTo(px, py);
          }
          c.stroke();
        }
        c.globalAlpha = 1;
        return;
      }
      // ноты улетают вверх
      for (let i = 0; i < 4; i++) {
        const u = (s.t * 0.55 + i * 0.25) % 1;
        if (s.t < 0.4) continue;
        c.globalAlpha = a * (1 - u) * Math.min(1, u * 4);
        c.fillStyle = s.rgb(1);
        c.font = '700 16px "Segoe UI Symbol", "Segoe UI", sans-serif';
        c.fillText(i % 2 ? '♪' : '♫', x - 10 + Math.sin((u + i) * 6) * 10, y - 8 - u * 70);
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- телескоп ----------------
  telescope: {
    duration: 6,
    cues: [
      { t: 2.0, sound: 'twinkle' },
      { t: 3.6, sound: 'twinkle' },
    ],
    overlay: (t) => {
      const w = hold(t, 0, 0.6, 5.4, 6);
      const look = hold(t, 0.8, 1.3, 5.0, 5.4);
      return {
        w,
        gaze: { x: -26, y: -18 },
        still: 0.9,
        follow: 0,
        // один глаз прищурен — смотрит в окуляр
        scaleL: [1, 1 - 0.1 * look],
        scaleR: [1, 1 - 0.75 * look],
        body: { lean: -0.12 * w, headTilt: -0.12 * w, armL: 1.1 * w },
        mouth: { kind: t > 2.2 ? 'o' : 'flat', amount: 0.7 },
      };
    },
    world(c, s) {
      const a = hold(s.t, 0, 0.6, 5.4, 6);
      if (a <= 0) return;
      c.globalAlpha = a;
      // труба сбоку от головы (голова большая — иначе закрыла бы лицо), уходит вверх-влево
      const ex = 30;
      const ey = 145;
      const ang = -2.25;
      const len = 62;
      const px = ex + Math.cos(ang) * len * 0.45;
      const py = ey + Math.sin(ang) * len * 0.45;
      // тренога под серединой трубы
      c.strokeStyle = '#8a96a8';
      c.lineWidth = 3;
      for (const dx of [-18, 0, 18]) {
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + dx, FLOOR);
        c.stroke();
      }
      c.save();
      c.translate(ex, ey);
      c.rotate(ang);
      c.fillStyle = '#d9dee5';
      c.strokeStyle = 'rgba(30,40,55,0.45)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(0, -6, 22, 12, 3);
      c.fill();
      c.stroke();
      c.beginPath();
      c.roundRect(18, -10, len - 18, 20, 5);
      c.fill();
      c.stroke();
      c.fillStyle = '#b8c0ca';
      c.fillRect(len * 0.45 - 4, -12, 8, 24);
      // объектив блестит цветом глаз
      c.fillStyle = s.rgb(0.9);
      c.beginPath();
      c.ellipse(len, 0, 3, 10, 0, 0, TAU);
      c.fill();
      c.restore();
      // ночью наверху, куда он смотрит, — сегодняшняя луна
      const h = new Date().getHours();
      const night = h >= 18 || h < 6;
      if (night) {
        c.globalAlpha = a * ramp(s.t, 1.2, 1.8);
        drawMoon(c, 34, 30, 13, s.data.phase ?? moonPhase(), '#fff4d6', 'rgba(120,130,150,0.28)');
      }
      // в ночь звездопада через небо пролетает звезда
      if (s.data.variant === 1) {
        const u = clamp01((s.t - 2.6) / 0.7);
        if (u > 0 && u < 1) {
          c.globalAlpha = a * (1 - u);
          c.strokeStyle = s.rgb(0.9);
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(140 - 90 * u + 30, 6 + 30 * u - 10);
          c.lineTo(140 - 90 * u, 6 + 30 * u);
          c.stroke();
        }
      }
      // звёзды наверху, куда он смотрит
      for (let i = night ? 2 : 0; i < 5; i++) {
        const tw = 0.5 + 0.5 * Math.sin(s.t * 5 + i * 1.7);
        const appear = ramp(s.t, 1.6 + i * 0.3, 2.0 + i * 0.3);
        c.globalAlpha = a * appear * (0.4 + 0.6 * tw);
        c.fillStyle = s.rgb(1);
        star(c, 18 + i * 22, 14 + (i % 2) * 16, 3 + 2 * tw);
        c.fill();
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- запуск ракеты ----------------
  rocket: {
    duration: 7,
    cues: [
      { t: 0.6, sound: 'tick' },
      { t: 1.3, sound: 'tick' },
      { t: 2.0, sound: 'tick' },
      { t: 2.7, sound: 'firework' },
      { t: 4.2, sound: 'twinkle' },
    ],
    hideEyes: (t) => hold(t, 0.4, 0.55, 2.4, 2.6),
    overlay: (t) => {
      const w = hold(t, 0, 0.3, 6.4, 7);
      const up = clamp01((t - 2.7) / 1.0);
      return {
        w,
        gaze: { x: 20, y: -4 - 18 * up },
        still: 0.8,
        follow: 0,
        eyes: { smile: t > 3.8 ? 0.8 : 0.2 },
        scaleL: t > 2.7 && t < 3.8 ? [1.15, 1.15] : [1, 1],
        scaleR: t > 2.7 && t < 3.8 ? [1.15, 1.15] : [1, 1],
        mouth: { kind: t > 2.7 && t < 3.8 ? 'o' : 'smile', amount: 0.8 },
        body: { armR: t > 3.6 ? 1.6 * w : 0, armL: t > 3.6 ? 1.6 * w : 0, y: t > 3.8 ? -6 * Math.abs(Math.sin(t * 8)) : 0 },
      };
    },
    screen(c, s) {
      // отсчёт на экране лица
      if (s.t < 0.4 || s.t > 2.6) return;
      const n = 3 - Math.floor((s.t - 0.5) / 0.7);
      if (n < 1) return;
      const local = (s.t - 0.5) % 0.7;
      popText(c, String(n), CX, CY, backOut(clamp01(local / 0.25)), s.rgb(1), 56);
    },
    world(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.3, 6.4, 7);
      if (a <= 0) return;
      const shake = t > 2.2 && t < 2.8 ? Math.sin(t * 90) * 1.5 : 0;
      const lift = t > 2.7 ? 260 * (t - 2.7) * (t - 2.7) + 30 * (t - 2.7) : 0;
      const x = 248 + shake;
      const y = FLOOR - 4 - lift;
      c.globalAlpha = a;
      // дым на полу
      if (t > 2.5 && t < 5) {
        for (let i = 0; i < 5; i++) {
          const u = clamp01((t - 2.5 - i * 0.08) / 1.6);
          c.globalAlpha = a * (1 - u) * 0.6;
          c.fillStyle = '#d9dee5';
          c.beginPath();
          c.arc(248 + (i - 2) * 12 * (1 + u * 2), FLOOR - 4 - u * 8, 6 + u * 10, 0, TAU);
          c.fill();
        }
        c.globalAlpha = a;
      }
      if (y < -80) {
        c.globalAlpha = 1;
        return;
      }
      // ракета крупнее, чтобы читалась на маленьком роботе
      c.save();
      c.translate(x, y);
      c.scale(1.4, 1.4);
      c.translate(-x, -y);
      // пламя
      if (t > 2.4) {
        const f = 10 + 6 * Math.sin(t * 50);
        c.fillStyle = '#ffb02e';
        c.beginPath();
        c.moveTo(x - 6, y);
        c.lineTo(x, y + f + 8);
        c.lineTo(x + 6, y);
        c.fill();
        c.fillStyle = '#fff1a8';
        c.beginPath();
        c.moveTo(x - 3, y);
        c.lineTo(x, y + f);
        c.lineTo(x + 3, y);
        c.fill();
      }
      // корпус, нос, крылья, иллюминатор
      c.fillStyle = '#e8434f';
      c.beginPath();
      c.moveTo(x - 9, y - 6);
      c.lineTo(x - 17, y + 2);
      c.lineTo(x - 9, y - 16);
      c.fill();
      c.beginPath();
      c.moveTo(x + 9, y - 6);
      c.lineTo(x + 17, y + 2);
      c.lineTo(x + 9, y - 16);
      c.fill();
      c.fillStyle = '#f4f6f8';
      c.strokeStyle = 'rgba(30,40,55,0.45)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(x - 9, y - 44, 18, 44, 6);
      c.fill();
      c.stroke();
      c.fillStyle = '#e8434f';
      c.beginPath();
      c.moveTo(x - 9, y - 40);
      c.quadraticCurveTo(x, y - 62, x + 9, y - 40);
      c.closePath();
      c.fill();
      c.fillStyle = s.rgb(1);
      c.beginPath();
      c.arc(x, y - 26, 4.5, 0, TAU);
      c.fill();
      c.restore();
      c.globalAlpha = 1;
    },
  },
};
