import type { RobotContext } from '../types';

const WINDOW_MS = 650;
const COOLDOWN_MS = 1000;

interface Axis {
  dir: number;
  ext: number;
}

/**
 * Тряска: считаем смены направления движения окна с заметной амплитудой.
 * Много разворотов за короткое время -> головокружение.
 */
export function setupShake(ctx: RobotContext): () => void {
  const { tracker, brain } = ctx;
  if (!tracker) return () => {};

  const axes: Record<'x' | 'y', Axis> = { x: { dir: 0, ext: NaN }, y: { dir: 0, ext: NaN } };
  let reversals: number[] = [];
  let cooldownUntil = 0;

  const params = () => {
    const s = ctx.settings().shakeSensitivity;
    return {
      amp: (80 - 55 * s) * tracker.scale,
      needed: Math.round(5 - 2 * s),
    };
  };

  const feed = (axis: Axis, v: number, amp: number, now: number) => {
    if (Number.isNaN(axis.ext)) {
      axis.ext = v;
      return;
    }
    if (axis.dir === 0) {
      if (Math.abs(v - axis.ext) > amp) {
        axis.dir = Math.sign(v - axis.ext);
        axis.ext = v;
      }
      return;
    }
    const moved = (v - axis.ext) * axis.dir;
    if (moved > 0) {
      axis.ext = v;
    } else if (-moved > amp) {
      reversals.push(now);
      axis.dir = -axis.dir;
      axis.ext = v;
    }
  };

  const off = tracker.onMove((x, y, byUser) => {
    if (!byUser) return;
    const now = performance.now();
    const { amp, needed } = params();
    feed(axes.x, x, amp, now);
    feed(axes.y, y, amp, now);
    reversals = reversals.filter((t) => now - t < WINDOW_MS);
    if (reversals.length >= needed && now > cooldownUntil) {
      // чем дольше трясут подряд, тем сильнее кружится голова, а потом — взрыв
      const strong = brain.emotion === 'dizzy';
      if (strong && brain.intensity >= 1.5) brain.scene('explosion');
      reversals = [];
      cooldownUntil = now + COOLDOWN_MS;
      brain.trigger('dizzy', strong ? 3800 : 2800, {
        intensity: strong ? 1.5 : 1,
        then: { emotion: 'confused', ms: 1500 },
      });
      brain.adjustMood(-0.15);
      ctx.nudge('shaken');
      ctx.memory.note('shaken');
      ctx.say('dizzy');
    }
  });

  // после паузы начинаем отсчёт заново
  const reset = window.setInterval(() => {
    const now = performance.now();
    if (reversals.length && now - reversals[reversals.length - 1] > WINDOW_MS) {
      axes.x = { dir: 0, ext: NaN };
      axes.y = { dir: 0, ext: NaN };
      reversals = [];
    }
  }, 300);

  return () => {
    off();
    clearInterval(reset);
  };
}
