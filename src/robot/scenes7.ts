// Седьмая волна сценок: сны из прожитого дня. Над спящим Mimi то же облачко, что у сна
// про овечек, но внутри — то, что было днём: ракета, падение с окна, двойник, снеговик,
// луна, звездопад, мячик, музыка, находка, ласка, посылка, мастерская.
// Что снится, решает mind/dreams.ts и передаёт в data.item.

import { backOut, clamp01, hold, smooth } from './anim';
import type { SceneName } from './emotions';
import { FINDS, type FindId } from './life/finds';
import { DREAM_CLOUD as D, TAU, drawMoon, popText, star, thoughtCloud } from './sceneKit';
import type { Scene, SceneCtx } from './scenes';
import { moonPhase } from './mind/sky';
import { renderDrawing, type Drawing } from './mind/drawing';

export type DreamKind =
  | 'rocket'
  | 'fall'
  | 'twin'
  | 'snowman'
  | 'moon'
  | 'meteor'
  | 'ball'
  | 'music'
  | 'find'
  | 'petted'
  | 'parcel'
  | 'tinker';

const WHITE = (a: number) => `rgba(250,252,255,${a})`;

/** крошечный Mimi: белая голова с чёрным экраном и двумя глазками */
function tinyMimi(c: CanvasRenderingContext2D, s: SceneCtx, x: number, y: number, a: number) {
  c.fillStyle = WHITE(a);
  c.beginPath();
  c.roundRect(x - 7, y - 6, 14, 12, 4);
  c.fill();
  c.fillStyle = `rgba(13,17,24,${a})`;
  c.beginPath();
  c.roundRect(x - 5, y - 4, 10, 7, 2.5);
  c.fill();
  c.fillStyle = s.rgb(a);
  c.fillRect(x - 3.2, y - 2, 2, 2.6);
  c.fillRect(x + 1.2, y - 2, 2, 2.6);
}

function tinyGear(c: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const rr = i % 2 ? r * 0.75 : r;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.moveTo(r * 0.3, 0);
  c.arc(0, 0, r * 0.3, 0, TAU, true);
  c.fill('evenodd');
  c.restore();
}

/** что рисуется внутри облачка; u — 0..1 по кругу петли, a — прозрачность */
const DRAW: Record<DreamKind, (c: CanvasRenderingContext2D, s: SceneCtx, a: number) => void> = {
  rocket(c, s, a) {
    const u = (s.t / 2.4) % 1;
    const x = D.x - 26 + 52 * u;
    const y = D.y + 12 - 26 * u;
    c.save();
    c.translate(x, y);
    c.rotate(-0.75);
    c.fillStyle = WHITE(a);
    c.beginPath();
    c.roundRect(-3.5, -9, 7, 16, 3.5);
    c.fill();
    c.fillStyle = s.rgb(a);
    c.beginPath();
    c.arc(0, -3, 1.8, 0, TAU);
    c.fill();
    // пламя
    const f = s.calm ? 1 : 0.8 + 0.4 * Math.sin(s.t * 30);
    c.fillStyle = `rgba(255,170,70,${a})`;
    c.beginPath();
    c.moveTo(-3, 7);
    c.lineTo(0, 7 + 7 * f);
    c.lineTo(3, 7);
    c.fill();
    c.restore();
  },
  fall(c, s, a) {
    // край окна наверху, Mimi падает вниз
    c.strokeStyle = WHITE(0.7 * a);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(D.x - 30, D.y - 10);
    c.lineTo(D.x - 4, D.y - 10);
    c.stroke();
    const u = (s.t / 1.8) % 1;
    const y = D.y - 14 + 34 * u * u;
    tinyMimi(c, s, D.x - 8 + 10 * u, y, a * (1 - Math.max(0, u - 0.8) / 0.2));
  },
  twin(c, s, a) {
    const bob = Math.sin(s.t * 3);
    tinyMimi(c, s, D.x - 12, D.y + 2 * bob, a);
    // второй — прозрачный и мерцает
    const flicker = s.calm ? 0.45 : 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(s.t * 13));
    tinyMimi(c, s, D.x + 12, D.y - 2 * bob, a * flicker);
  },
  snowman(c, s, a) {
    c.fillStyle = WHITE(a);
    for (const [dy, r] of [
      [10, 8],
      [-2, 6],
      [-11, 4.5],
    ]) {
      c.beginPath();
      c.arc(D.x, D.y + dy, r, 0, TAU);
      c.fill();
    }
    c.fillStyle = `rgba(255,138,61,${a})`;
    c.fillRect(D.x, D.y - 11.5, 4, 1.5);
    c.fillStyle = WHITE(0.8 * a);
    for (let i = 0; i < 6; i++) {
      const y = D.y - 16 + ((s.t * 10 + i * 9) % 32);
      c.beginPath();
      c.arc(D.x - 28 + i * 11, y, 1.2, 0, TAU);
      c.fill();
    }
  },
  moon(c, s, a) {
    c.globalAlpha = a;
    drawMoon(c, D.x - 10, D.y, 10, Math.max(0.1, Math.min(0.9, moonPhase())), '#fff4d6', null);
    c.fillStyle = s.rgb(1);
    for (let i = 0; i < 3; i++) {
      const tw = s.calm ? 0.7 : 0.5 + 0.5 * Math.sin(s.t * 3 + i * 2);
      c.globalAlpha = a * (0.4 + 0.6 * tw);
      star(c, D.x + 8 + i * 9, D.y - 8 + (i % 2) * 12, 2.5);
      c.fill();
    }
    c.globalAlpha = 1;
  },
  meteor(c, s, a) {
    for (let i = 0; i < 2; i++) {
      const u = ((s.t + i * 0.9) / 1.8) % 1;
      const x = D.x + 26 - 52 * u;
      const y = D.y - 12 + 18 * u + i * 6;
      c.strokeStyle = s.rgb(a * (1 - u));
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 12, y - 4);
      c.stroke();
      c.fillStyle = WHITE(a * (1 - u));
      star(c, x, y, 2.4);
      c.fill();
    }
  },
  ball(c, s, a) {
    const u = (s.t / 1.2) % 1;
    const x = D.x - 26 + 52 * ((s.t / 3.6) % 1);
    const y = D.y + 12 - 26 * 4 * u * (1 - u);
    c.fillStyle = s.rgb(a);
    c.beginPath();
    c.arc(x, y, 4.5, 0, TAU);
    c.fill();
  },
  music(c, s, a) {
    c.font = '700 13px "Segoe UI Symbol", "Segoe UI", sans-serif';
    c.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const u = (s.t * 0.45 + i / 3) % 1;
      c.fillStyle = s.rgb(a * Math.min(1, u * 4) * (1 - u));
      c.fillText(i % 2 ? '♪' : '♫', D.x - 20 + i * 20 + Math.sin((u + i) * 6) * 4, D.y + 14 - 26 * u);
    }
    c.textAlign = 'start';
  },
  find(c, s, a) {
    const id = (s.data.text ?? 'star') as FindId;
    const emoji = FINDS[id]?.emoji ?? '⭐';
    c.globalAlpha = a;
    c.font = '18px "Segoe UI Emoji", "Segoe UI Symbol", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(emoji, D.x, D.y + 2 + 2 * Math.sin(s.t * 2.5));
    c.textAlign = 'start';
    c.textBaseline = 'alphabetic';
    // блёстка
    const tw = s.calm ? 0.8 : 0.5 + 0.5 * Math.sin(s.t * 5);
    c.globalAlpha = a * tw;
    c.fillStyle = s.rgb(1);
    star(c, D.x + 14, D.y - 9, 3);
    c.fill();
    c.globalAlpha = 1;
  },
  petted(c, s, a) {
    // сердечко, а над ним гладит рука-стрелочка
    const beat = 1 + 0.12 * Math.max(0, Math.sin(s.t * 6));
    c.fillStyle = `rgba(255,105,150,${a})`;
    c.save();
    c.translate(D.x - 4, D.y + 6);
    c.scale(beat, beat);
    c.beginPath();
    c.moveTo(0, 6);
    c.bezierCurveTo(-11, -2, -6, -11, 0, -5);
    c.bezierCurveTo(6, -11, 11, -2, 0, 6);
    c.fill();
    c.restore();
    const hx = D.x - 6 + 10 * Math.sin(s.t * 3);
    const hy = D.y - 12;
    c.fillStyle = WHITE(a);
    c.strokeStyle = `rgba(30,40,55,${0.6 * a})`;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(hx, hy);
    c.lineTo(hx, hy + 11);
    c.lineTo(hx + 3, hy + 8);
    c.lineTo(hx + 6, hy + 12);
    c.lineTo(hx + 7.5, hy + 11);
    c.lineTo(hx + 5, hy + 7.5);
    c.lineTo(hx + 8.5, hy + 7.5);
    c.closePath();
    c.fill();
    c.stroke();
  },
  parcel(c, s, a) {
    const hop = Math.abs(Math.sin(s.t * 3)) * 4;
    const y = D.y + 4 - hop;
    c.fillStyle = `rgba(201,138,90,${a})`;
    c.fillRect(D.x - 10, y - 6, 20, 14);
    c.fillStyle = s.rgb(a);
    c.fillRect(D.x - 1.5, y - 6, 3, 14);
    c.fillRect(D.x - 10, y - 0.5, 20, 3);
    // крышка подпрыгивает
    c.fillStyle = `rgba(222,160,110,${a})`;
    c.fillRect(D.x - 11.5, y - 9 - hop * 0.6, 23, 4);
  },
  tinker(c, s, a) {
    c.fillStyle = s.rgb(a);
    tinyGear(c, D.x - 8, D.y + 2, 9, s.t * 2);
    tinyGear(c, D.x + 9, D.y - 6, 6, -s.t * 3 + 0.3);
  },
};

/** лист для раскадровки, если рисунок не передан */
const DEMO: Drawing = { id: 'demo', date: '', seed: 7, stage: 'creature', details: ['sun'], eye: '#3ef0ff' };
/** лежит на полу справа, потом поднят перед корпусом (координаты окна) */
const PAPER_FLOOR = { x: 206, y: 270, w: 56, h: 14 };
const PAPER_SHOW = { x: 150 - 60, y: 186, w: 120, h: 90 };
const DRAW_END = 3.4;
const LIFT_END = 4.0;

/** части тела для рукопожатия: куда кликнуть (слева и справа — как видишь ты) */
export type TouchZone = 'head' | 'left' | 'right';
/** где загорается подсказка, в координатах окна */
const ZONE_AT: Record<TouchZone, { x: number; y: number }> = {
  head: { x: 150, y: 34 },
  left: { x: 86, y: 228 },
  right: { x: 214, y: 228 },
};
const STEP = 0.85;
const STEP_START = 0.4;

const zonesOf = (text: string | undefined): TouchZone[] =>
  (text ?? 'head,left,right').split(',').filter((z): z is TouchZone => z === 'head' || z === 'left' || z === 'right');

/** сколько длится показ последовательности из n касаний */
export const handshakeDuration = (n: number) => STEP_START + n * STEP + 0.3;

export const WAVE7: Partial<Record<SceneName, Scene>> = {
  // ---------------- секретное рукопожатие: показывает, куда и в каком порядке нажимать ----------------
  handshake: {
    duration: STEP_START + 4 * STEP + 0.3,
    cues: [0, 1, 2, 3].map((i) => ({ t: STEP_START + i * STEP, sound: 'pip' as const })),
    overlay: (t, _seed, data) => {
      const zones = zonesOf(data.text);
      const i = Math.floor((t - STEP_START) / STEP);
      const z = zones[i];
      const k = z ? hold(t - STEP_START - i * STEP, 0, 0.12, 0.55, 0.75) : 0;
      return {
        w: hold(t, 0, 0.2, handshakeDuration(zones.length) - 0.3, handshakeDuration(zones.length)),
        gaze: z === 'left' ? { x: -22, y: 18 } : z === 'right' ? { x: 22, y: 18 } : { x: 0, y: -24 },
        follow: 0,
        eyes: { smile: 0.4 },
        mouth: { kind: 'smile', amount: 0.6 },
        body: {
          y: z === 'head' ? -4 * k : 0,
          armL: z === 'left' ? 0.8 * k : 0,
          armR: z === 'right' ? 0.8 * k : 0,
        },
      };
    },
    world(c, s) {
      const zones = zonesOf(s.data.text);
      zones.forEach((z, i) => {
        const u = s.t - STEP_START - i * STEP;
        if (u < 0 || u > 0.8) return;
        const k = hold(u, 0, 0.12, 0.55, 0.8);
        const at = ZONE_AT[z];
        // кольцо-подсказка расходится, в середине — звёздочка и номер шага
        c.globalAlpha = k * (1 - u / 0.8);
        c.strokeStyle = s.rgb(1);
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(at.x, at.y, 10 + 22 * u, 0, TAU);
        c.stroke();
        c.globalAlpha = k;
        c.fillStyle = s.rgb(1);
        star(c, at.x, at.y, 7);
        c.fill();
        c.globalAlpha = 1;
        popText(c, String(i + 1), at.x + 16, at.y - 14, k, s.rgb(1), 16);
      });
    },
  },

  // ---------------- рисует тебя: чиркает карандашом на листке, потом показывает ----------------
  drawing: {
    duration: 7.6,
    cues: [
      { t: 0.5, sound: 'tick' },
      { t: 1.4, sound: 'tick' },
      { t: 2.3, sound: 'tick' },
      { t: 3.9, sound: 'twinkle' },
    ],
    overlay: (t) => {
      const w = hold(t, 0, 0.3, 7.1, 7.6);
      if (t < DRAW_END) {
        // смотрит на листок, ручка ходит туда-сюда
        return {
          w,
          gaze: { x: 30, y: 26 },
          still: 0.8,
          follow: 0,
          eyes: { lid: 0.25 },
          mouth: { kind: 'flat', amount: 0.5 },
          body: { lean: 0.06 * w, headTilt: 0.08 * w, armR: (0.4 + 0.3 * Math.sin(t * 14)) * w },
        };
      }
      // поднял и показывает: гордый, смотрит на тебя
      const up = smooth(clamp01((t - DRAW_END) / (LIFT_END - DRAW_END)));
      return {
        w,
        gaze: { x: 0, y: 4 },
        follow: 0,
        eyes: { smile: 0.7 * up },
        mouth: { kind: 'smile', amount: 0.8 },
        body: { armL: 0.7 * up * w, armR: 0.7 * up * w, y: -2 * Math.abs(Math.sin(t * 3)) * up },
      };
    },
    world(c, s) {
      const d = s.data.drawing ?? DEMO;
      const a = hold(s.t, 0, 0.3, 7.1, 7.6);
      if (a <= 0) return;
      c.globalAlpha = a;
      if (s.t < DRAW_END) {
        const f = PAPER_FLOOR;
        // листок на полу (в перспективе — плоский) и растущие каракули
        c.fillStyle = '#fbf7ec';
        c.strokeStyle = 'rgba(120,100,70,0.4)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(f.x + 6, f.y);
        c.lineTo(f.x + f.w + 6, f.y);
        c.lineTo(f.x + f.w, f.y + f.h);
        c.lineTo(f.x, f.y + f.h);
        c.closePath();
        c.fill();
        c.stroke();
        const n = Math.floor((s.t / DRAW_END) * 14);
        const colors = ['#3b6fd8', '#e0483c', '#3ea85a', '#f08a2c', '#8c5bd6'];
        for (let i = 0; i < n; i++) {
          const x = f.x + 8 + ((i * 37) % (f.w - 14));
          const y = f.y + 3 + ((i * 13) % (f.h - 6));
          c.strokeStyle = colors[i % colors.length];
          c.lineWidth = 1.4;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + 5 + (i % 3) * 2, y + ((i % 2) * 2 - 1) * 2);
          c.stroke();
        }
        // карандаш
        const px = f.x + 10 + ((Math.sin(s.t * 7) + 1) / 2) * (f.w - 20);
        const py = f.y + 4 + ((Math.sin(s.t * 11) + 1) / 2) * (f.h - 8);
        c.strokeStyle = '#f2c230';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px - 9, py - 14);
        c.stroke();
        c.globalAlpha = 1;
        return;
      }
      // листок поднимается с пола и встаёт перед корпусом
      const u = backOut(clamp01((s.t - DRAW_END) / (LIFT_END - DRAW_END)));
      const f = PAPER_FLOOR;
      const g = PAPER_SHOW;
      const x = f.x + (g.x - f.x) * u;
      const y = f.y + (g.y - f.y) * u;
      const w = f.w + (g.w - f.w) * u;
      const h = Math.max(4, f.h + (g.h - f.h) * u);
      c.save();
      c.translate(x, y);
      c.rotate(-0.04 * Math.sin(s.t * 2));
      c.shadowColor = 'rgba(0,0,0,0.25)';
      c.shadowBlur = 6;
      c.fillStyle = '#fbf7ec';
      c.fillRect(0, 0, w, h);
      c.shadowBlur = 0;
      c.scale(w / g.w, h / g.h);
      renderDrawing(c, d, g.w, g.h);
      c.restore();
      c.globalAlpha = 1;
    },
  },

  // ---------------- сон про прожитый день (data.item — что снится, data.text — находка) ----------------
  dreamDay: {
    duration: 8,
    head(c, s) {
      const a = hold(s.t, 0, 0.8, 7.2, 8);
      if (a <= 0) return;
      thoughtCloud(c, a);
      const kind = (s.data.item ?? 'moon') as DreamKind;
      // картинка сна проявляется чуть позже облачка
      DRAW[kind]?.(c, s, a * clamp01((s.t - 0.5) / 0.6));
    },
  },
};
