import type { RobotContext } from '../types';
import { cursorTap } from './pointer';

/** центр, вокруг которого обводят: середина робота (базовые координаты) */
const CENTER = { x: 150, y: 165 };
/** обвести: радиус круга, сколько оборотов и за какое время */
const CIRCLE_R = [50, 280] as const;
const CIRCLE_WINDOW_MS = 4000;
/** колыбельная: медленно влево-вправо, столько разворотов — дремлет, столько — уснул */
const LULL_DROWSY = 3;
const LULL_SLEEP = 8;
const LULL_SPEED = [30, 520] as const;
const LULL_GAP_MS = 2600;
/** уснул от колыбельной — спит столько, если не разбудить кликом */
const LULL_SLEEP_MS = 15 * 60_000;
/** щекотка: быстрые зигзаги над головой */
const TICKLE_SPEED = 650;
const TICKLE_TURNS = 4;
const TICKLE_WINDOW_MS = 1300;

/**
 * Жесты курсором — Mimi понимает, что с ним делают, без кликов:
 * обвести кругом — закружится («Ух, голова кружится!»);
 * медленно покачать курсором влево-вправо рядом — задремлет, а потом уснёт (убаюканного
 * будит только клик, курсор и печать — нет);
 * быстро поводить туда-сюда над головой — щекотно, хихикает.
 */
export function setupGestures(ctx: RobotContext): () => void {
  const { brain } = ctx;
  let prev: { x: number; y: number; t: number } | null = null;

  // круг: накопленный угол вокруг центра
  let angle: { a: number; t: number }[] = [];
  let lastSpin = -Infinity;

  // колыбельная: развороты по горизонтали
  let lullTurns: number[] = [];
  let lullDir = 0;
  let lullFrom = 0;
  let drowsy = false;

  // щекотка: развороты над головой
  let tickleTurns: number[] = [];
  let tickleDir = 0;
  let lastTickle = -Infinity;

  const busy = () => ctx.game.active !== null || ctx.settings().dnd || brain.quiet;

  const stopLull = () => {
    if (!drowsy) return;
    drowsy = false;
    cursorTap.calm = false;
    brain.setCondition('lullabyDrowsy', null);
  };

  const sample = (x: number, y: number, t: number) => {
    const p = prev;
    prev = { x, y, t };
    if (!p || busy()) return;
    const dt = Math.max(1, t - p.t) / 1000;
    const dx = x - p.x;
    const dy = y - p.y;
    const speed = Math.hypot(dx, dy) / dt;

    // ----- круг -----
    const r = Math.hypot(x - CENTER.x, y - CENTER.y);
    if (r > CIRCLE_R[0] && r < CIRCLE_R[1] && speed > 60 && !brain.asleep) {
      const a0 = Math.atan2(p.y - CENTER.y, p.x - CENTER.x);
      const a1 = Math.atan2(y - CENTER.y, x - CENTER.x);
      let da = a1 - a0;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      angle = angle.filter((s) => t - s.t < CIRCLE_WINDOW_MS);
      // повернул в другую сторону — круг начинается заново
      if (angle.length && Math.sign(angle[angle.length - 1].a) !== Math.sign(da) && Math.abs(da) > 0.05) angle = [];
      angle.push({ a: da, t });
      const total = Math.abs(angle.reduce((s, v) => s + v.a, 0));
      if (total >= 2 * Math.PI && t - lastSpin > 8000) {
        lastSpin = t;
        angle = [];
        brain.activity();
        brain.trigger('dizzy', 2600, { intensity: 1.2, then: { emotion: 'happy', ms: 1500 } });
        ctx.memory.note('spun');
        window.setTimeout(() => ctx.say('spin'), 600);
      }
    } else if (r >= CIRCLE_R[1]) {
      angle = [];
    }

    // ----- колыбельная -----
    const near = Math.abs(x - CENTER.x) < 200 && y > -20 && y < 320;
    const slow = speed > LULL_SPEED[0] && speed < LULL_SPEED[1];
    if (near && slow && Math.abs(dx) > Math.abs(dy) * 1.5 && Math.abs(dx) > 1) {
      const dir = Math.sign(dx);
      // разворот считается, если качнул хотя бы на 30 единиц, а не дрогнула рука
      if (dir !== lullDir) {
        if (lullDir && Math.abs(x - lullFrom) > 30) lullTurns.push(t);
        lullDir = dir;
        lullFrom = x;
      }
    }
    lullTurns = lullTurns.filter((s) => t - s < 9000);
    const swinging = lullTurns.length > 0 && t - lullTurns[lullTurns.length - 1] < LULL_GAP_MS;
    if (!swinging || !near || speed > LULL_SPEED[1] * 1.6) {
      if (drowsy && !brain.lulled) stopLull();
      if (!swinging) lullTurns = [];
    } else if (!brain.lulled) {
      if (lullTurns.length >= LULL_DROWSY && !drowsy) {
        drowsy = true;
        cursorTap.calm = true;
        brain.setCondition('lullabyDrowsy', 'sleepy');
        ctx.say('lullaby');
      }
      if (lullTurns.length >= LULL_SLEEP) {
        stopLull();
        lullTurns = [];
        brain.lull(LULL_SLEEP_MS);
        ctx.memory.note('lulled');
      }
    }

    // ----- щекотка -----
    if (ctx.renderer.hitTest(x, y) === 'head' && speed > TICKLE_SPEED && !brain.asleep) {
      const dir = Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy);
      if (tickleDir && dir && dir !== tickleDir) tickleTurns.push(t);
      if (dir) tickleDir = dir;
      tickleTurns = tickleTurns.filter((s) => t - s < TICKLE_WINDOW_MS);
      if (tickleTurns.length >= TICKLE_TURNS && t - lastTickle > 6000) {
        lastTickle = t;
        tickleTurns = [];
        brain.activity();
        brain.react('giggle', 1.4);
        brain.trigger('happy', 2200, { intensity: 1.4 });
        ctx.nudge('petted');
        window.setTimeout(() => ctx.say('tickle'), 300);
      }
    }
  };

  cursorTap.listeners.add(sample);
  if (import.meta.env.DEV) Object.assign(window, { mimiGesture: sample });
  return () => {
    cursorTap.listeners.delete(sample);
    stopLull();
  };
}
