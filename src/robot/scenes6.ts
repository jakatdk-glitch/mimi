// Шестая волна сценок: настоящее небо.
// moon — ночью смотрит на луну в её сегодняшней фазе; meteors — звездопад и желание.

import { clamp01, hold, ramp, smooth } from './anim';
import type { SceneName } from './emotions';
import { TAU, drawMoon, popText, star } from './sceneKit';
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

export const WAVE6: Partial<Record<SceneName, Scene>> = {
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
