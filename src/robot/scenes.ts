// «Экран-театр»: короткие мультики прямо на экране лица (как у настоящего Eilik)
// и эффекты вокруг головы. Каждая сценка — функции времени t (секунды от начала).
//
// Системы координат рисования:
// - screen: координаты головы, всё обрезано по чёрному экрану лица, свечение в цвет глаз;
// - head:   координаты головы, без обрезки (дым над головой, лампочка, звёзды);
// - world:  координаты окна (с масштабом робота), не привязаны к голове (конфетти).

import { backOut, blinkAt, clamp01, hold, hop, noise, pulse, ramp, smooth } from './anim';
import { CX, CY, FACE, TAU, popText, star, tri } from './sceneKit';
import { WAVE2 } from './scenes2';
import { WAVE3 } from './scenes3';
import { WAVE4 } from './scenes4';
import { WAVE5 } from './scenes5';
import { WAVE6 } from './scenes6';
import { WAVE7 } from './scenes7';
import type { EmotionName, SceneName } from './emotions';
import { tr } from '../i18n';
import type { Overlay } from './expressions';
import type { Drawing } from './mind/drawing';

export type SceneSound =
  | 'bang'
  | 'boot'
  | 'glitch'
  | 'twinkle'
  | 'buzz'
  | 'swat'
  | 'pip'
  | 'sneezeIn'
  | 'sneezeOut'
  | 'ding'
  | 'rainbow'
  | 'pop'
  | 'chomp'
  | 'gulp'
  | 'hic'
  | 'steam'
  | 'blow'
  | 'crash'
  | 'yawn'
  | 'tick'
  | 'heartbeat'
  | 'sob'
  | 'cool'
  | 'drip'
  | 'scan'
  | 'fan'
  | 'lowbat'
  | 'chime'
  | 'firework';

export interface SceneData {
  /** сколько файлов «съели» */
  files?: number;
  /** для часиков */
  hour?: number;
  minute?: number;
  /** уровни полос для эквалайзера, 0..1; объект обновляется снаружи на лету */
  levels?: { bass: number; mid: number; treble: number };
  /** надпись (год на Новый год); значок вкуса на «печеньке» (eat) */
  text?: string;
  /** что нашёл (сценка find); что снится (dreamDay) */
  item?: string;
  /** вариант исхода: у tinker 0 — получилось, 1 — сломал; у telescope 1 — ночь звездопада */
  variant?: number;
  /** фаза луны 0..1 (0 — новолуние, 0.5 — полнолуние); нет — сегодняшняя */
  phase?: number;
  /** рисунок, который Mimi показывает (сценка drawing) */
  drawing?: Drawing;
}

export interface SceneCtx {
  t: number;
  seed: number;
  /** цвет глаз с прозрачностью */
  rgb: (alpha?: number) => string;
  data: SceneData;
  /** режим «без вспышек»: никаких резких вспышек и мигания */
  calm: boolean;
}

export interface Scene {
  duration: number;
  /** длится, пока её не остановят (например, ожидание еды) */
  loop?: boolean;
  /** 0..1: насколько спрятаны глаза */
  hideEyes?(t: number): number;
  /** 0..1: сила цифровых помех на глазах */
  glitch?(t: number, seed: number): number;
  overlay?(t: number, seed: number, data: SceneData): Overlay;
  screen?(c: CanvasRenderingContext2D, s: SceneCtx): void;
  head?(c: CanvasRenderingContext2D, s: SceneCtx): void;
  world?(c: CanvasRenderingContext2D, s: SceneCtx): void;
  cues?: { t: number; sound: SceneSound }[];
  /** следующая сценка цепочки */
  next?: SceneName;
  /** эмоция после окончания (последней сценки цепочки) */
  then?: { emotion: EmotionName; ms: number; intensity?: number };
}

// ---------- муха ----------
const flyPath = (t: number, seed: number) => ({
  x: CX + 68 * Math.sin(t * 1.7 + noise(seed, 1) * 6) * Math.cos(t * 0.55),
  y: 112 + 36 * Math.sin(t * 2.3 + noise(seed, 2) * 6),
});
const FLY_SWAT = 3.3;
const flyAt = (t: number, seed: number) => {
  if (t < FLY_SWAT) return flyPath(t, seed);
  const p = flyPath(FLY_SWAT, seed);
  const u = t - FLY_SWAT;
  return { x: p.x + 420 * u, y: p.y - 220 * u };
};

// ---------- пинг-понг ----------
const PONG_MISS = 4.0;
const pongBall = (t: number) => ({
  x: t <= PONG_MISS ? 98 + 104 * tri(t, 1.0) : 98 + 208 * (t - PONG_MISS),
  y: 80 + 76 * tri(t + 0.3, 1.43),
});

const WAVE1: Partial<Record<SceneName, Scene>> = {
  // ---------------- взрыв → перезагрузка ----------------
  explosion: {
    duration: 2.2,
    next: 'reboot',
    cues: [{ t: 0.33, sound: 'bang' }],
    hideEyes: (t) => ramp(t, 0.33, 0.38),
    overlay: (t) => {
      const swell = ramp(t, 0, 0.33);
      return {
        w: 1 - ramp(t, 0.33, 0.36),
        scaleL: [1 + 0.45 * swell, 1 + 0.35 * swell],
        scaleR: [1 + 0.45 * swell, 1 + 0.35 * swell],
        glow: 1 + 0.8 * swell * (1 - ramp(t, 0.33, 0.4)),
        body: {
          tremble: 1.6 * hold(t, 0, 0.25, 0.33, 0.36),
          y: hop(t, 0.33, 0.42, 10),
          squash: -0.8 * pulse(t, 0.37, 0.05) + 0.9 * pulse(t, 0.76, 0.05),
          armL: 1.6 * hold(t, 0.33, 0.38, 0.9, 1.3),
          armR: 1.6 * hold(t, 0.33, 0.38, 0.9, 1.3),
          headY: -3 * hold(t, 0.33, 0.4, 0.8, 1.2),
        },
      };
    },
    screen(c, s) {
      const t = s.t;
      const flash = s.calm ? 0 : hold(t, 0.33, 0.35, 0.4, 0.65);
      if (flash > 0) {
        c.fillStyle = `rgba(255,255,255,${0.85 * flash})`;
        c.fillRect(FACE.x, FACE.y, FACE.w, FACE.h);
      }
      // ударная волна
      const u = (t - 0.35) / 0.6;
      if (u > 0 && u < 1) {
        c.strokeStyle = s.rgb(1 - u);
        c.lineWidth = 6 * (1 - u) + 1;
        c.beginPath();
        c.arc(CX, CY, 10 + 110 * (1 - (1 - u) ** 2), 0, TAU);
        c.stroke();
      }
      // разлетающиеся пиксели
      if (t > 0.35) {
        const tt = t - 0.35;
        for (let i = 0; i < 28; i++) {
          const a = noise(s.seed, i) * TAU;
          const sp = 60 + 120 * noise(s.seed, i + 40);
          const al = clamp01(1 - tt / 1.5);
          if (al <= 0) break;
          const sz = 3 + 4 * noise(s.seed, i + 80);
          c.fillStyle = s.rgb(al);
          c.fillRect(CX + Math.cos(a) * sp * tt - sz / 2, CY + Math.sin(a) * sp * tt + 60 * tt * tt - sz / 2, sz, sz);
        }
      }
      if (t > 0.38) popText(c, tr('БУМ!', 'BOOM!'), CX, CY, backOut(clamp01((t - 0.38) / 0.25)) * (1 - ramp(t, 1.1, 1.5)), '#ffd65a', 40, -0.12);
    },
    head(c, s) {
      // клубы дыма над головой
      for (let i = 0; i < 6; i++) {
        const tt = s.t - 0.4 - i * 0.16;
        if (tt < 0 || tt > 1.6) continue;
        const x = CX + (noise(s.seed, i + 100) - 0.5) * 100 + 10 * Math.sin(tt * 3 + i);
        c.fillStyle = `rgba(125,132,145,${0.5 * (1 - tt / 1.6)})`;
        c.beginPath();
        c.arc(x, 40 - 34 * tt, 10 + 14 * tt, 0, TAU);
        c.fill();
      }
    },
  },

  reboot: {
    duration: 2.1,
    cues: [{ t: 0.95, sound: 'boot' }],
    hideEyes: (t) => 1 - ramp(t, 1.35, 1.5),
    overlay: (t) => {
      const o = Math.max(0.05, ramp(t, 1.35, 1.75)) * blinkAt(t, 1.95, 0.18);
      return { open: [o, o], glow: 0.6 + 0.4 * ramp(t, 1.3, 1.8) };
    },
    screen(c, s) {
      const t = s.t;
      // три точки по очереди
      if (t > 0.15 && t < 0.95) {
        const n = Math.floor((t - 0.15) / 0.13) % 4;
        for (let i = 0; i < 3; i++) {
          c.fillStyle = s.rgb(i < n ? 1 : 0.2);
          c.fillRect(CX - 21 + i * 15, CY - 3, 7, 7);
        }
      }
      // полоска загрузки
      if (t > 0.9 && t < 1.45) {
        const a = hold(t, 0.9, 0.95, 1.35, 1.45);
        c.strokeStyle = s.rgb(a);
        c.lineWidth = 2;
        c.strokeRect(CX - 40, CY - 6, 80, 12);
        c.fillStyle = s.rgb(a);
        c.fillRect(CX - 37, CY - 3, 74 * ramp(t, 0.95, 1.3), 6);
      }
    },
    then: { emotion: 'dizzy', ms: 1500 },
  },

  // ---------------- глитч ----------------
  glitch: {
    duration: 1.6,
    cues: [
      { t: 0, sound: 'glitch' },
      { t: 0.45, sound: 'glitch' },
    ],
    glitch: (t) => hold(t, 0, 0.05, 0.9, 1.3) * (Math.sin(t * 23) > -0.3 ? 1 : 0.35),
    overlay: (t) => {
      const k = hold(t, 0, 0.05, 0.9, 1.3);
      const f = Math.floor(t * 12);
      const b = blinkAt(t, 1.42, 0.16);
      return {
        body: { headTilt: k * (noise(1, f) - 0.5) * 0.2, x: k * (noise(2, f) - 0.5) * 6, tremble: 0.5 * k },
        open: [b, (1 - 0.7 * k * (f % 3 === 0 ? 1 : 0)) * b],
        glow: 1 + 0.4 * k * Math.sin(t * 40),
      };
    },
    screen(c, s) {
      const k = hold(s.t, 0, 0.05, 0.9, 1.3);
      if (k <= 0) return;
      if (s.calm) return;
      // полосы развёртки
      c.fillStyle = `rgba(255,255,255,${0.06 * k})`;
      for (let y = FACE.y + 2; y < FACE.y + FACE.h; y += 4) c.fillRect(FACE.x, y, FACE.w, 1);
      // случайные цветные блоки
      const f = Math.floor(s.t * 15);
      for (let i = 0; i < 7; i++) {
        if (noise(s.seed, f * 7 + i) < 0.55) continue;
        c.fillStyle = i % 3 === 0 ? `rgba(255,80,120,${0.5 * k})` : s.rgb(0.55 * k);
        c.fillRect(
          FACE.x + noise(s.seed, f * 11 + i) * (FACE.w - 30),
          FACE.y + noise(s.seed, f * 13 + i) * (FACE.h - 8),
          8 + 30 * noise(s.seed, f * 17 + i),
          2 + 6 * noise(s.seed, f * 19 + i),
        );
      }
    },
    then: { emotion: 'confused', ms: 1400 },
  },

  // ---------------- звёздочки вокруг головы ----------------
  stars: {
    duration: 2.6,
    cues: [
      { t: 0.1, sound: 'twinkle' },
      { t: 1.1, sound: 'twinkle' },
    ],
    head(c, s) {
      const a = hold(s.t, 0, 0.2, 2.1, 2.6);
      for (let i = 0; i < 4; i++) {
        const ang = s.t * 4 + (i * TAU) / 4;
        const front = Math.sin(ang);
        c.fillStyle = `rgba(255,216,74,${a * (0.65 + 0.35 * front)})`;
        c.shadowColor = 'rgba(255,216,74,0.8)';
        c.shadowBlur = 8;
        star(c, CX + Math.cos(ang) * 84, 34 + front * 10, 10 * (0.8 + 0.25 * front));
        c.fill();
      }
    },
  },

  // ---------------- муха ----------------
  fly: {
    duration: 4.6,
    cues: [
      { t: 0.2, sound: 'buzz' },
      { t: 1.8, sound: 'buzz' },
      { t: FLY_SWAT, sound: 'swat' },
    ],
    overlay: (t, seed) => {
      const p = flyAt(Math.min(t, FLY_SWAT), seed);
      const w = hold(t, 0.1, 0.4, 3.9, 4.4);
      const squeeze = 1 - 0.8 * hold(t, FLY_SWAT - 0.05, FLY_SWAT, 3.45, 3.6);
      const b = squeeze * blinkAt(t, 4.0, 0.16) * blinkAt(t, 4.2, 0.16);
      return {
        w,
        gaze: { x: (p.x - CX) * 0.32, y: (p.y - CY) * 0.3 },
        follow: 0,
        open: [b, b],
        body: {
          armR: 1.6 * hold(t, 3.05, 3.25, 3.45, 3.8),
          squash: 0.6 * pulse(t, FLY_SWAT + 0.02, 0.06),
          headTilt: 0.05 * Math.sin(t * 3) * w,
        },
      };
    },
    screen(c, s) {
      if (s.t > 4) return;
      const p = flyAt(s.t, s.seed);
      const a = ramp(s.t, 0, 0.3);
      const flap = Math.sin(s.t * 90) > 0 ? 1 : 0.35;
      c.fillStyle = s.rgb(0.45 * a);
      c.beginPath();
      c.ellipse(p.x - 3, p.y - 4, 3.5, 2.2 * flap + 0.6, -0.5, 0, TAU);
      c.ellipse(p.x + 3, p.y - 4, 3.5, 2.2 * flap + 0.6, 0.5, 0, TAU);
      c.fill();
      c.fillStyle = s.rgb(a);
      c.beginPath();
      c.arc(p.x, p.y, 3, 0, TAU);
      c.fill();
    },
  },

  // ---------------- пинг-понг: глаза — ракетки ----------------
  pingpong: {
    duration: 5.0,
    cues: [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((t) => ({ t, sound: 'pip' as const })),
    overlay: (t) => {
      const w = hold(t, 0, 0.3, 4.5, 4.9);
      const b = pongBall(Math.min(t, PONG_MISS));
      const paddle = (y: number) => Math.max(-40, Math.min(40, (y - CY) * 0.9));
      const o = blinkAt(t, 4.7, 0.16) * blinkAt(t, 4.88, 0.16);
      return {
        w,
        eyes: { w: 12, h: 44, r: 5, lid: 0, smile: 0, tilt: 0 },
        left: { x: -28, y: paddle(b.y) },
        // правая ракетка в конце не успевает — мяч улетает
        right: { x: 28, y: paddle(t < PONG_MISS - 0.3 ? b.y : pongBall(PONG_MISS - 0.3).y) },
        gaze: { x: 0, y: 0 },
        follow: 0,
        open: [o, o],
        body: { headTilt: 0.04 * Math.sin(t * 6) * w },
      };
    },
    screen(c, s) {
      const a = hold(s.t, 0.1, 0.4, 4.5, 4.9);
      c.fillStyle = s.rgb(0.25 * a);
      for (let y = FACE.y + 6; y < FACE.y + FACE.h - 6; y += 11) c.fillRect(CX - 1, y, 2, 5);
      if (s.t < 4.95) {
        const b = pongBall(s.t);
        c.fillStyle = s.rgb(a);
        c.fillRect(b.x - 3.5, b.y - 3.5, 7, 7);
      }
    },
  },

  // ---------------- чих ----------------
  sneeze: {
    duration: 2.2,
    cues: [
      { t: 0.1, sound: 'sneezeIn' },
      { t: 0.88, sound: 'sneezeOut' },
    ],
    overlay: (t) => {
      const pre = ramp(t, 0.05, 0.85) * (1 - ramp(t, 0.88, 1.0));
      const choo = pulse(t, 0.92, 0.06);
      const squeeze = hold(t, 0.85, 0.88, 1.05, 1.3);
      const o = (1 - 0.45 * pre) * (1 - 0.92 * squeeze) * blinkAt(t, 1.6, 0.16) * blinkAt(t, 1.8, 0.16);
      return {
        w: hold(t, 0.05, 0.2, 1.3, 1.6),
        eyes: { lid: 0.2 * pre, tilt: -0.2 * pre },
        open: [o, o],
        gaze: { x: 0, y: -8 * pre },
        body: {
          headY: -4 * pre + 7 * choo,
          headTilt: -0.06 * pre,
          lean: 0.09 * choo - 0.03 * pre,
          squash: 0.9 * choo,
          armL: 0.5 * choo,
          armR: 0.5 * choo,
        },
        mouth: { kind: 'o', amount: 0.7 * pre },
      };
    },
    head(c, s) {
      const tt = s.t - 0.9;
      if (tt < 0) return;
      if (tt < 0.7) {
        for (let i = 0; i < 12; i++) {
          c.fillStyle = `rgba(200,230,255,${0.8 * (1 - tt / 0.7)})`;
          c.beginPath();
          c.arc(CX + (noise(s.seed, i) - 0.5) * 180 * tt, 168 + 50 * tt + 120 * tt * tt, 1.6, 0, TAU);
          c.fill();
        }
      }
      popText(c, tr('апчхи!', 'achoo!'), 214, 46, backOut(clamp01(tt / 0.2)) * (1 - ramp(tt, 0.5, 0.8)), s.rgb(1), 24, 0.15);
    },
  },

  // ---------------- лампочка-идея ----------------
  idea: {
    duration: 1.9,
    cues: [{ t: 0.12, sound: 'ding' }],
    overlay: (t) => {
      const k = hold(t, 0.05, 0.15, 1.4, 1.85);
      return {
        w: k,
        scaleL: [1.12, 1.15],
        scaleR: [1.12, 1.15],
        eyes: { smile: 0.25 },
        gaze: { x: 4, y: -9 * hold(t, 0.05, 0.15, 0.6, 0.9) },
        body: { y: hop(t, 0.05, 0.25, 5), armR: 1.4 * k },
        mouth: { kind: t < 0.6 ? 'o' : 'smile', amount: k },
      };
    },
    head(c, s) {
      const t = s.t;
      const sc = backOut(clamp01((t - 0.05) / 0.25)) * (1 - ramp(t, 1.5, 1.85));
      if (sc <= 0.01) return;
      c.translate(CX, 8);
      c.scale(sc * 1.35, sc * 1.35);
      const ray = 0.6 + 0.4 * Math.sin(t * 14);
      c.strokeStyle = `rgba(255,224,102,${0.85 * ray})`;
      c.lineWidth = 2.5;
      c.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i * Math.PI) / 6;
        c.beginPath();
        c.moveTo(Math.cos(a) * 16, -2 + Math.sin(a) * 16);
        c.lineTo(Math.cos(a) * 23, -2 + Math.sin(a) * 23);
        c.stroke();
      }
      c.shadowColor = 'rgba(255,224,102,0.9)';
      c.shadowBlur = 14;
      c.fillStyle = '#ffe066';
      c.beginPath();
      c.arc(0, -2, 10, 0, TAU);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#c9d0d8';
      c.fillRect(-5, 7, 10, 7);
      c.fillStyle = '#9aa4b1';
      c.fillRect(-5, 9, 10, 1.5);
      c.fillRect(-5, 12, 10, 1.5);
    },
  },

  // ---------------- тучка → радуга ----------------
  raincloud: {
    duration: 5.0,
    next: 'rainbow',
    overlay: (t) => {
      const k = hold(t, 0.1, 0.6, 4.4, 5);
      return {
        w: k,
        eyes: { tilt: -0.5, lid: 0.25 },
        scaleL: [0.92, 0.9],
        scaleR: [0.92, 0.9],
        gaze: { x: 0, y: 6 },
        follow: 0,
        glow: 1 - 0.25 * k,
        body: { headY: 2 * k },
      };
    },
    screen(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.5, 4.3, 4.9);
      const dx = Math.sin(t * 0.8) * 8;
      c.shadowBlur = 0;
      // дождик
      c.lineWidth = 2;
      c.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const x = CX + dx - 28 + (i % 7) * 9.5 + (i >= 7 ? 4 : 0);
        const ph = (t * 1.6 + noise(s.seed, i)) % 1;
        const y = 78 + ph * 84;
        c.strokeStyle = `rgba(120,180,255,${a * (1 - ph)})`;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - 1.5, y + 7);
        c.stroke();
      }
      // тучка
      c.fillStyle = `rgba(175,192,215,${0.95 * a})`;
      c.beginPath();
      c.arc(CX + dx - 18, 70, 13, 0, TAU);
      c.arc(CX + dx, 64, 17, 0, TAU);
      c.arc(CX + dx + 18, 70, 13, 0, TAU);
      c.rect(CX + dx - 18, 70, 36, 13);
      c.fill();
    },
  },

  rainbow: {
    duration: 2.8,
    cues: [{ t: 0.1, sound: 'rainbow' }],
    overlay: (t) => {
      const k = hold(t, 0, 0.3, 2.3, 2.8);
      return { w: k, eyes: { smile: 0.6 }, glow: 1.15, body: { y: hop(t, 0.1, 0.3, 4) } };
    },
    screen(c, s) {
      const t = s.t;
      const a = hold(t, 0, 0.2, 2.2, 2.8);
      const sweep = smooth(ramp(t, 0.05, 0.8));
      const colors = ['255,90,90', '255,169,77', '255,224,102', '105,219,124', '77,171,247', '151,117,250'];
      c.shadowBlur = 0;
      c.lineWidth = 5;
      colors.forEach((col, i) => {
        c.strokeStyle = `rgba(${col},${0.7 * a})`;
        c.beginPath();
        c.arc(CX, 178, 90 - i * 5.5, Math.PI, Math.PI + Math.PI * sweep);
        c.stroke();
      });
      // выглядывает солнышко
      const sa = a * ramp(t, 0.3, 0.7);
      c.fillStyle = `rgba(255,224,102,${sa})`;
      c.beginPath();
      c.arc(214, 72, 9, 0, TAU);
      c.fill();
      c.strokeStyle = `rgba(255,224,102,${sa})`;
      c.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const ang = t * 1.5 + (i * TAU) / 8;
        c.beginPath();
        c.moveTo(214 + Math.cos(ang) * 12, 72 + Math.sin(ang) * 12);
        c.lineTo(214 + Math.cos(ang) * 16, 72 + Math.sin(ang) * 16);
        c.stroke();
      }
    },
  },

  // ---------------- конфетти ----------------
  confetti: {
    duration: 2.8,
    cues: [{ t: 0, sound: 'pop' }],
    overlay: (t) => {
      const k = hold(t, 0, 0.1, 2.3, 2.8);
      return {
        w: k,
        eyes: { smile: 0.82, h: 44 },
        body: {
          y: hop(t, 0.02, 0.3, 8) + hop(t, 0.4, 0.28, 5),
          armL: 1.5 * hold(t, 0, 0.08, 1.2, 1.6),
          armR: 1.5 * hold(t, 0, 0.08, 1.2, 1.6),
        },
        mouth: { kind: 'smile', amount: k },
        glow: 1.2,
      };
    },
    world(c, s) {
      const t = s.t;
      const palette = ['255,92,138', '255,214,90', '62,240,255', '105,219,124', '180,140,255', '255,160,80'];
      const al = 1 - ramp(t, 2.0, 2.8);
      for (let i = 0; i < 46; i++) {
        const a0 = -Math.PI / 2 + (noise(s.seed, i) - 0.5) * 2.4;
        const v = 150 + 170 * noise(s.seed, i + 50);
        const x = CX + Math.cos(a0) * v * t + Math.sin(t * 6 + i) * 6;
        const y = 40 + Math.sin(a0) * v * t + 170 * t * t;
        if (y > 300) continue;
        c.save();
        c.translate(x, y);
        c.rotate(t * 10 * (noise(s.seed, i + 90) - 0.5) + i);
        c.fillStyle = `rgba(${palette[i % palette.length]},${al})`;
        c.fillRect(-3.5, -1.6, 7, 3.2);
        c.restore();
      }
    },
  },

  // ---------------- кормление ----------------
  feedReady: {
    duration: 1,
    loop: true,
    overlay: (t) => ({
      scaleL: [1.1, 1.15],
      scaleR: [1.1, 1.15],
      eyes: { smile: 0 },
      follow: 1,
      mouth: { kind: 'o', amount: 1 },
      body: { headY: -2, y: -2 * Math.abs(Math.sin(t * 6)), armL: 0.6, armR: 0.6 },
    }),
  },

  eat: {
    duration: 3.3,
    cues: [
      { t: 0.32, sound: 'chomp' },
      { t: 0.62, sound: 'chomp' },
      { t: 0.92, sound: 'chomp' },
      { t: 1.22, sound: 'chomp' },
      { t: 1.55, sound: 'gulp' },
      { t: 2.15, sound: 'hic' },
    ],
    overlay: (t) => {
      const chew = t > 0.3 && t < 1.45 ? Math.floor((t - 0.3) / 0.15) % 2 : 0;
      const b = blinkAt(t, 2.18, 0.14);
      return {
        w: hold(t, 0, 0.08, 2.8, 3.3),
        eyes: { smile: 0.75, h: 44 },
        mouth: { kind: t < 0.3 ? 'o' : t < 1.45 ? (chew ? 'flat' : 'o') : 'smile', amount: 1 },
        open: [b, b],
        body: { squash: 0.35 * chew, headY: 1.5 * chew, y: hop(t, 2.1, 0.25, 6), headTilt: 0.06 * Math.sin(t * 3) },
        blush: 0.7 * ramp(t, 1.6, 2.0),
      };
    },
    head(c, s) {
      const t = s.t;
      // файл-«печенька» влетает в рот (сам файл никак не трогаем — это только картинка)
      if (t < 0.32) {
        const u = smooth(t / 0.32);
        const x = 250 + (CX - 250) * u;
        const y = 10 + (160 - 10) * u - 40 * Math.sin(Math.PI * u);
        const sc = 1 - 0.6 * u;
        c.save();
        c.translate(x, y);
        c.scale(sc, sc);
        c.rotate(0.3 * (1 - u));
        c.fillStyle = '#f4f6f8';
        c.strokeStyle = '#8a96a8';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(-9, -12);
        c.lineTo(4, -12);
        c.lineTo(9, -7);
        c.lineTo(9, 12);
        c.lineTo(-9, 12);
        c.closePath();
        c.fill();
        c.stroke();
        if (s.data.text) {
          // значок вкуса: картинка, музыка, «острое»…
          c.font = '14px "Segoe UI Emoji", "Segoe UI Symbol", sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(s.data.text, 0, 1);
        } else {
          c.fillStyle = '#8a96a8';
          for (let i = 0; i < 3; i++) c.fillRect(-5, -3 + i * 4, 10, 1.5);
        }
        c.restore();
      }
      // крошки
      if (t > 0.3 && t < 1.7) {
        for (let i = 0; i < 8; i++) {
          const tt = (t - 0.3 - i * 0.12) % 0.6;
          if (tt < 0) continue;
          c.fillStyle = `rgba(230,236,242,${1 - tt / 0.6})`;
          c.fillRect(CX - 12 + noise(s.seed, i) * 24, 168 + 70 * tt * tt * 4, 2.5, 2.5);
        }
      }
      popText(c, tr('ик!', 'hic!'), 218, 52, backOut(clamp01((t - 2.15) / 0.2)) * (1 - ramp(t, 2.6, 2.9)), s.rgb(1), 26, 0.2);
    },
  },
};

export const SCENES = { ...WAVE1, ...WAVE2, ...WAVE3, ...WAVE4, ...WAVE5, ...WAVE6, ...WAVE7 } as Record<SceneName, Scene>;
