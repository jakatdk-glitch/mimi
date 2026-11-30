import { listen } from '@tauri-apps/api/event';
import type { RobotContext } from '../types';
import { addDrawing, loadDrawings, newDrawing, type DrawStage } from './drawing';
import { todayStr } from './memory';
import { ageDays } from './temperament';
import type { Topic } from '../speech/phrases';

const MIN = 60_000;
const DAY = 86_400_000;
/** рисует не чаще, чем раз в столько дней (точный промежуток — случайный, 3–5) */
const GAP_DAYS = 3;

const SAY: Record<DrawStage, Topic> = {
  creature: 'drawCreature',
  hand: 'drawHand',
  person: 'drawPerson',
  friends: 'drawFriends',
};

/**
 * Иногда — раз в несколько дней, днём, когда ты рядом и он ничем не занят — Mimi садится
 * рисовать тебя, а потом показывает рисунок. Все рисунки — в настройках («Рисунки»),
 * оттуда их можно сохранить в PNG. Первый — не раньше второго дня знакомства.
 */
export interface Artist {
  /** нарисовать сейчас (просьба из меню); false — не получилось начать */
  draw(): boolean;
  /** сегодня уже рисовал */
  drewToday(): boolean;
  dispose(): void;
}

export function setupArtist(ctx: RobotContext): Artist {
  const { brain, renderer } = ctx;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let idle = 0;
  let typing = false;
  let presentFor = 0;

  const free = () =>
    brain.emotion === 'idle' && !brain.quiet && !brain.asleep && !ctx.game.active && !ctx.settings().dnd && !renderer.sceneName && !typing;

  const draw = () => {
    const d = newDrawing(ctx.settings().eyeColor);
    brain.activity();
    brain.scene('drawing', { drawing: d });
    if (renderer.sceneName !== 'drawing') return false;
    addDrawing(d);
    ctx.memory.note('drawing');
    later(4300, () => ctx.say(SAY[d.stage]));
    later(7700, () => brain.trigger('proud', 1800));
    return true;
  };

  const due = () => {
    const last = loadDrawings().at(-1);
    if (!last) return ageDays(ctx.temperament) >= 1;
    const days = (new Date(`${todayStr()}T12:00:00`).getTime() - new Date(`${last.date}T12:00:00`).getTime()) / DAY;
    // у каждого рисунка свой срок: 3, 4 или 5 дней
    return days >= GAP_DAYS + (last.seed % 3);
  };

  const tick = () => {
    presentFor = idle < 60 ? presentFor + 1 : 0;
    const h = new Date().getHours();
    if (presentFor >= 3 && h >= 10 && h < 21 && free() && due() && Math.random() < 0.25) draw();
  };
  const interval = window.setInterval(tick, 5 * MIN);
  const offStats = listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle));
  const offTyping = listen<boolean>('typing', ({ payload }) => (typing = payload));
  const offDebug = listen('debug-draw', () => draw());

  if (import.meta.env.DEV) Object.assign(window, { mimiDraw: draw });

  return {
    draw,
    drewToday: () => loadDrawings().at(-1)?.date === todayStr(),
    dispose() {
      clearInterval(interval);
      timers.forEach(clearTimeout);
      void offStats.then((un) => un());
      void offTyping.then((un) => un());
      void offDebug.then((un) => un());
    },
  };
}
