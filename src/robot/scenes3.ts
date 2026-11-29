// Третья волна сценок: распорядок дня и занятия человека.
// bedtime — ночью луна на экране лица: «пора спать»; popcorn — смотрит видео вместе с вами.

import { backOut, clamp01, hold, ramp, smooth } from './anim';
import type { SceneName } from './emotions';
import { CX, CY, TAU, drawMoon, popText, star } from './sceneKit';
import { moonPhase } from './mind/sky';
import type { Scene } from './scenes';

/** период «закинул попкорн — прожевал» */
const POPCORN_CYCLE = 3.4;

export const WAVE3: Partial<Record<SceneName, Scene>> = {
  // ---------------- пора спать (ночью) ----------------
  bedtime: {
    duration: 4.2,
    cues: [
      { t: 0.3, sound: 'twinkle' },
      { t: 3.3, sound: 'yawn' },
    ],
    hideEyes: (t) => hold(t, 0.05, 0.3, 3.0, 3.3),
    overlay: (t) => {
      // в конце сценки — зевок
      const k = hold(t, 3.25, 3.6, 3.9, 4.2);
      return { w: k, eyes: { lid: 0.4 }, open: [1 - 0.8 * k, 1 - 0.8 * k], mouth: { kind: 'yawn', amount: k } };
    },
    screen(c, s) {
      const a = hold(s.t, 0.05, 0.4, 2.9, 3.3);
      if (a <= 0) return;
      // луна в сегодняшней фазе; в новолуние — хотя бы тонкий серп, иначе не видно ночи
      const rise = backOut(clamp01(s.t / 0.6));
      const mx = CX - 18;
      const my = CY + 30 - 26 * rise;
      let phase = s.data.phase ?? moonPhase();
      if (phase < 0.08) phase = 0.08;
      else if (phase > 0.92) phase = 0.92;
      c.globalAlpha = a;
      drawMoon(c, mx, my, 30, phase, s.rgb(1), s.rgb(0.12));
      c.shadowBlur = 0;
      // звёздочки мерцают по очереди
      c.fillStyle = s.rgb(1);
      for (const [x, y, r, ph] of [
        [CX + 34, CY - 28, 6, 0],
        [CX + 58, CY + 4, 4, 0.7],
        [CX + 22, CY + 30, 3.5, 1.4],
      ]) {
        const tw = 0.5 + 0.5 * Math.sin(s.t * 4 + ph * 3);
        c.globalAlpha = a * (0.35 + 0.65 * tw);
        star(c, x, y, r * (0.8 + 0.3 * tw));
        c.fill();
      }
      c.globalAlpha = 1;
    },
    head(c, s) {
      // «Zz» уплывают из-за головы
      for (let i = 0; i < 2; i++) {
        const t = s.t - 0.8 - i * 0.7;
        if (t < 0 || t > 2.2) continue;
        const u = t / 2.2;
        popText(c, i ? 'z' : 'Z', 236 + 12 * u + i * 8, 40 - 30 * u, (1 - ramp(u, 0.7, 1)) * smooth(clamp01(t / 0.3)), s.rgb(0.9), i ? 16 : 22);
      }
    },
    then: { emotion: 'sleepy', ms: 3000 },
  },

  // ---------------- попкорн (видео на весь экран) ----------------
  popcorn: {
    duration: POPCORN_CYCLE,
    loop: true,
    overlay: (t) => {
      const u = t % POPCORN_CYCLE;
      // поднёс ко рту (0.4..0.75), жуёт (0.75..1.5)
      const lift = hold(u, 0.25, 0.45, 0.65, 0.85);
      const chew = u > 0.75 && u < 1.5 ? Math.floor((u - 0.75) / 0.13) % 2 : 0;
      return {
        w: ramp(t, 0, 0.4),
        eyes: { smile: 0.25 },
        // смотрит на экран — чуть вверх, без саккад
        gaze: { x: 0, y: -9 },
        still: 0.7,
        follow: 0,
        mouth: { kind: u > 0.45 && u < 0.75 ? 'o' : chew ? 'flat' : 'smile', amount: u > 0.45 && u < 1.5 ? 1 : 0.3 },
        body: { armR: 0.5 + 1.1 * lift, armL: 0.5, squash: 0.25 * chew, headY: 1.2 * chew },
      };
    },
    world(c, s) {
      const a = ramp(s.t, 0, 0.4);
      const x = 150;
      const y = 252;
      c.globalAlpha = a;
      // попкорн шапкой над ведёрком
      const puffs = [
        [-20, -4, 8],
        [-8, -10, 9],
        [6, -9, 8.5],
        [19, -4, 7.5],
        [-14, -14, 6],
        [12, -16, 6.5],
        [0, -19, 7],
      ];
      for (const [px, py, r] of puffs) {
        c.fillStyle = '#fff4d6';
        c.beginPath();
        c.arc(x + px, y + py, r, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(240,200,110,0.55)';
        c.beginPath();
        c.arc(x + px + r * 0.25, y + py + r * 0.3, r * 0.45, 0, TAU);
        c.fill();
      }
      // ведёрко в красно-белую полоску
      c.save();
      c.beginPath();
      c.moveTo(x - 26, y - 4);
      c.lineTo(x + 26, y - 4);
      c.lineTo(x + 19, y + 30);
      c.lineTo(x - 19, y + 30);
      c.closePath();
      c.clip();
      c.fillStyle = '#f6f7f9';
      c.fillRect(x - 30, y - 6, 60, 40);
      c.fillStyle = '#e8434f';
      for (let i = -3; i <= 3; i += 2) {
        c.beginPath();
        c.moveTo(x + i * 7.5 - 3.5, y - 6);
        c.lineTo(x + i * 7.5 + 3.5, y - 6);
        c.lineTo(x + i * 5.5 + 2.5, y + 34);
        c.lineTo(x + i * 5.5 - 2.5, y + 34);
        c.closePath();
        c.fill();
      }
      c.restore();
      c.strokeStyle = 'rgba(30,40,55,0.35)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(x - 26, y - 4);
      c.lineTo(x + 26, y - 4);
      c.lineTo(x + 19, y + 30);
      c.lineTo(x - 19, y + 30);
      c.closePath();
      c.stroke();

      // зёрнышко летит из ведёрка в рот
      const u = s.t % POPCORN_CYCLE;
      if (u > 0.3 && u < 0.62) {
        const k = smooth((u - 0.3) / 0.32);
        const fx = x + 14 - 14 * k;
        const fy = y - 14 + (172 - (y - 14)) * k - 26 * Math.sin(Math.PI * k);
        c.fillStyle = '#fff4d6';
        c.beginPath();
        c.arc(fx, fy, 5 * (1 - 0.4 * k), 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    },
  },
};
