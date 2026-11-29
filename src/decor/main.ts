// Уголок Mimi: своё прозрачное окно на панели задач, сквозь которое проходят клики.
// Зимой здесь стоит снеговик, которого Mimi лепит по одной части в день, и растёт сугроб.
// Что и когда — решает окно робота (robot/life/winter.ts) и присылает командами `decor-cmd`.

import { emitTo, listen } from '@tauri-apps/api/event';
import { BASE } from '../robot/renderer';
import { backOut, clamp01 } from '../robot/anim';
import { drawSnowfall, drawSnowman } from './snowman';
import { loadWinter } from './state';
import type { DecorCmd } from './types';

const canvas = document.getElementById('decor') as HTMLCanvasElement;
const c = canvas.getContext('2d')!;

const GROW_S = 0.7;
const SNOWFALL_S = 8;
const MELT_S = 8;

let state = loadWinter();
let grow: { part: number; start: number } | null = null;
let snowfall = 0;
let melt = 0;
let raf = 0;

const resize = () => {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
};

const draw = (now: number) => {
  raf = 0;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  const k = canvas.width / BASE;
  c.setTransform(k, 0, 0, k, 0, 0);
  const t = now / 1000;
  let busy = false;
  let meltK = 0;
  if (melt) {
    meltK = clamp01((now - melt) / (MELT_S * 1000));
    busy = true;
    if (meltK >= 1) {
      melt = 0;
      void emitTo('main', 'decor-melted');
    }
  }
  const g = grow ? clamp01((now - grow.start) / (GROW_S * 1000)) : 1;
  if (grow && g >= 1) grow = null;
  if (grow) busy = true;
  if (state) {
    drawSnowman(c, {
      parts: state.parts,
      snow: state.snow,
      grow: grow ? { part: grow.part, k: Math.max(0, backOut(g)) } : undefined,
      melt: meltK,
      t,
    });
  }
  if (snowfall) {
    const s = (now - snowfall) / 1000;
    if (s < SNOWFALL_S) {
      drawSnowfall(c, s, SNOWFALL_S);
      busy = true;
    } else snowfall = 0;
  }
  // у готового снеговика шарф чуть колышется — рисуем дальше, но редко
  if (busy) raf = requestAnimationFrame(draw);
  else if (state && state.parts >= 5) window.setTimeout(() => (raf ||= requestAnimationFrame(draw)), 120);
};

const redraw = () => {
  raf ||= requestAnimationFrame(draw);
};

window.addEventListener('resize', () => {
  resize();
  redraw();
});
resize();
redraw();

void listen<DecorCmd>('decor-cmd', ({ payload: cmd }) => {
  state = loadWinter();
  const now = performance.now();
  if (cmd.kind === 'refresh' && cmd.part) grow = { part: cmd.part, start: now };
  if (cmd.kind === 'snowfall') snowfall = now;
  if (cmd.kind === 'melt') melt = now;
  redraw();
});
