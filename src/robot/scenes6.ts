// Шестая волна сценок: настоящее небо.
// moon — ночью смотрит на луну в её сегодняшней фазе; meteors — звездопад и желание.
// Зима: sculpt — лепит снеговика сбоку от себя; countdown — отсчёт 10…1 перед Новым годом.

import { backOut, clamp01, hold, ramp, smooth } from './anim';
import type { SceneName } from './emotions';
import { CX, CY, TAU, drawMoon, popText, star } from './sceneKit';
import type { Scene } from './scenes';
import { moonLight, moonPhase } from './mind/sky';

/** где висит луна: слева над головой, в координатах окна */
const MOON = { x: 38, y: 27, r: 20 };

/** у новолуния луны не видно — тогда он ищет её глазами */
const isNew = (phase: number) => moonLight(phase) < 0.03;

/** падающие звёзды: когда стартуют, откуда и куда летят */
// летят над головой или сбоку от неё, чтобы голова их не закрывала
const METEORS = [
  { t: 0.5, x0: 300, y0: 2, x1: 170, y1: 34 },
  { t: 2.0, x0: 200, y0: -6, x1: 50, y1: 30 },
  { t: 3.1, x0: 300, y0: 44, x1: 256, y1: 118 },
];
const METEOR_FLIGHT = 0.75;

/** линия пола, как FLOOR_Y у рендерера (импорт отсюда был бы кольцевым) */
const FLOOR_Y = 284;
/** когда хлопает ручками по снегу */
const PATS = [0.45, 1.15, 1.85, 2.55];

export const WAVE6: Partial<Record<SceneName, Scene>> = {
  // ---------------- лепит снеговика (variant: -1 — снеговик слева, 1 — справа) ----------------
  sculpt: {
    duration: 3.6,
    cues: [...PATS.map((t) => ({ t, sound: 'pip' as const })), { t: 3.1, sound: 'pop' as const }],
    overlay: (t, _seed, data) => {
      const side = data.variant === -1 ? -1 : 1;
      const w = hold(t, 0, 0.3, 3.2, 3.6);
      const pat = Math.max(0, Math.sin(t * 9));
      return {
        w,
        gaze: { x: 28 * side, y: 14 },
        still: 0.7,
        follow: 0,
        eyes: { smile: 0.55 },
        mouth: { kind: t > 3 ? 'w' : 'smile', amount: 0.7 },
        body: {
          lean: 0.08 * side * w,
          headTilt: 0.06 * side * w,
          y: -2 * pat * w,
          armL: (side < 0 ? 0.9 * pat : 0.3) * w,
          armR: (side > 0 ? 0.9 * pat : 0.3) * w,
        },
      };
    },
    world(c, s) {
      const side = s.data.variant === -1 ? -1 : 1;
      const x0 = 150 + side * 84;
      c.fillStyle = '#ffffff';
      // после каждого хлопка разлетаются снежинки
      for (const p of PATS) {
        const u = (s.t - p) / 0.6;
        if (u < 0 || u > 1) continue;
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI / 2 + (i - 4) * 0.36;
          const r = 8 + 36 * u;
          c.globalAlpha = 1 - u;
          c.beginPath();
          c.arc(x0 + Math.cos(a) * r, FLOOR_Y - 46 + Math.sin(a) * r + 22 * u * u, 2.8 + 1.4 * (i % 2), 0, TAU);
          c.fill();
        }
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- отсчёт 10…1 перед Новым годом ----------------
  countdown: {
    duration: 10,
    next: 'newyear',
    cues: Array.from({ length: 10 }, (_, i) => ({ t: i, sound: 'tick' as const })),
    hideEyes: (t) => hold(t, 0, 0.2, 9.85, 10),
    overlay: () => ({ still: 1, follow: 0 }),
    screen(c, s) {
      const n = 10 - Math.floor(s.t);
      if (n < 1) return;
      const u = s.t % 1;
      // каждая цифра выпрыгивает и чуть гаснет к концу секунды
      const pop = backOut(clamp01(u / 0.25)) * (1 - 0.35 * ramp(u, 0.6, 1));
      popText(c, String(n), CX, CY, pop, s.rgb(1), n === 10 ? 48 : 56);
    },
  },

  // ---------------- луна ----------------
  moon: {
    duration: 6,
    cues: [{ t: 0.7, sound: 'twinkle' }],
    overlay: (t, _seed, data) => {
      const phase = data.phase ?? moonPhase();
      const w = hold(t, 0, 0.6, 5.3, 6);
      if (isNew(phase)) {
        // ищет луну то тут, то там — и не находит
        const look = Math.sin(t * 1.6);
        return {
          w,
          gaze: { x: -10 + 24 * look, y: -20 },
          still: 0.7,
          follow: 0,
          body: { headTilt: (0.05 + 0.05 * look) * w },
          mouth: { kind: 'flat', amount: 0.5 },
        };
      }
      const full = moonLight(phase) > 0.97;
      return {
        w,
        gaze: { x: -24, y: -22 },
        still: 0.9,
        follow: 0,
        eyes: { smile: (full ? 0.75 : 0.45) * ramp(t, 1.2, 1.8) },
        scaleL: full ? [1.08, 1.08] : [1, 1],
        scaleR: full ? [1.08, 1.08] : [1, 1],
        body: { headTilt: -0.08 * w, lean: -0.04 * w },
        mouth: { kind: t < 1.4 ? 'o' : 'smile', amount: 0.6 },
      };
    },
    world(c, s) {
      const a = hold(s.t, 0, 0.8, 5.2, 6);
      if (a <= 0) return;
      const phase = s.data.phase ?? moonPhase();
      const rise = smooth(clamp01(s.t / 1.2));
      const x = MOON.x;
      const y = MOON.y + 14 * (1 - rise);
      c.globalAlpha = a;
      if (!isNew(phase)) {
        // мягкое свечение вокруг — сильнее в полнолуние
        const g = c.createRadialGradient(x, y, MOON.r * 0.6, x, y, MOON.r * 2.4);
        g.addColorStop(0, `rgba(255,244,214,${0.3 * moonLight(phase)})`);
        g.addColorStop(1, 'rgba(255,244,214,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, MOON.r * 2.4, 0, TAU);
        c.fill();
      }
      drawMoon(c, x, y, MOON.r, phase, '#fff4d6', 'rgba(120,130,150,0.28)');
      // звёздочки рядом: в новолуние их больше и они ярче
      const stars = isNew(phase) ? 6 : 3;
      c.fillStyle = s.rgb(1);
      for (let i = 0; i < stars; i++) {
        const tw = s.calm ? 0.6 : 0.5 + 0.5 * Math.sin(s.t * 3.4 + i * 1.9);
        c.globalAlpha = a * ramp(s.t, 0.6 + i * 0.25, 1.0 + i * 0.25) * (0.35 + 0.55 * tw);
        star(c, 84 + ((i * 41) % 170), 8 + ((i * 17) % 30), 2.4 + 1.6 * tw);
        c.fill();
      }
      c.globalAlpha = 1;
    },
  },

  // ---------------- звездопад ----------------
  meteors: {
    duration: 6.2,
    cues: [
      { t: 0.5, sound: 'twinkle' },
      { t: 2.0, sound: 'twinkle' },
      { t: 3.1, sound: 'twinkle' },
      { t: 4.3, sound: 'chime' },
    ],
    overlay: (t) => {
      const w = hold(t, 0, 0.4, 5.6, 6.2);
      // следит глазами за каждой звездой, потом закрывает глаза — загадывает желание
      const m = [...METEORS].reverse().find((s) => t >= s.t) ?? METEORS[0];
      const u = clamp01((t - m.t) / METEOR_FLIGHT);
      const wish = hold(t, 4.0, 4.3, 5.3, 5.6);
      return {
        w,
        gaze: { x: ((m.x0 + (m.x1 - m.x0) * u - 150) / 150) * 30, y: -22 + 8 * u },
        still: 0.9,
        follow: 0,
        open: [1 - 0.92 * wish, 1 - 0.92 * wish],
        eyes: { smile: 0.5 * wish },
        mouth: { kind: t < 4 ? 'o' : 'smile', amount: 0.6 },
        body: { y: -3 * wish, armL: 0.5 * wish, armR: 0.5 * wish },
      };
    },
    world(c, s) {
      for (const m of METEORS) {
        const u = (s.t - m.t) / METEOR_FLIGHT;
        if (u < 0 || u > 1.4) continue;
        const head = clamp01(u);
        const hx = m.x0 + (m.x1 - m.x0) * head;
        const hy = m.y0 + (m.y1 - m.y0) * head;
        // хвост тянется за головой и гаснет после конца полёта
        const tail = 0.45;
        const tx = m.x0 + (m.x1 - m.x0) * Math.max(0, head - tail);
        const ty = m.y0 + (m.y1 - m.y0) * Math.max(0, head - tail);
        const fade = 1 - ramp(u, 0.9, 1.4);
        const g = c.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, s.rgb(0));
        g.addColorStop(1, s.rgb(0.95 * fade));
        c.strokeStyle = g;
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(tx, ty);
        c.lineTo(hx, hy);
        c.stroke();
        c.globalAlpha = fade;
        c.fillStyle = '#ffffff';
        star(c, hx, hy, 3.2);
        c.fill();
        c.globalAlpha = 1;
      }
    },
    head(c, s) {
      // загадал: над головой загорается звёздочка
      const a = hold(s.t, 4.3, 4.6, 5.6, 6.1);
      if (a <= 0) return;
      const pop = smooth(clamp01((s.t - 4.3) / 0.35));
      c.globalAlpha = a;
      c.fillStyle = s.rgb(1);
      star(c, 150, 26 - 8 * pop, 7 * pop);
      c.fill();
      c.globalAlpha = 1;
      popText(c, '✦', 176, 18 - 6 * pop, 0.7 * pop * a, s.rgb(0.8), 14);
    },
  },
};
