import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { availableMonitors } from '@tauri-apps/api/window';
import { loadWinter, saveWinter, SNOWMAN_PARTS, winterSeason, type WinterState } from '../../decor/state';
import type { DecorCmd } from '../../decor/types';
import type { EdgeControl } from '../input/edge';
import type { WalkControl } from '../input/walk';
import { todayStr } from '../mind/memory';
import { BASE, FLOOR_Y } from '../renderer';
import type { RobotContext } from '../types';

const MIN = 60_000;
/** снегопад делает сугроб глубже не чаще, чем раз в столько */
const SNOWFALL_GAP = 30 * MIN;
/** снеговик стоит так далеко от середины робота, в базовых единицах */
const SNOWMAN_OFFSET = 125;
/** сколько ждать от начала сценки до появления новой части (снег «прилипает» к последнему хлопку) */
const PART_AT = 2900;
const NEWYEAR_KEY = 'mimi.newyear';

/**
 * Зима и Новый год. В декабре–феврале Mimi каждый день, когда ты рядом, лепит по одной части
 * снеговика: нижний ком, средний, голову, лицо, а потом шляпу-ведро, шарф и руки. Снеговик
 * стоит в «уголке» — своём окне на панели задач — и никуда не уходит, пока Mimi гуляет.
 * Под ним растёт сугроб: с каждым зимним днём и от снегопадов. Весной снеговик тает.
 * 31 декабря в 23:59:50 на экране лица идёт отсчёт 10…1, а в полночь — салют.
 */
export function setupWinter(ctx: RobotContext, walk: WalkControl, edge: EdgeControl): () => void {
  const { brain, renderer, tracker } = ctx;
  if (!tracker) return () => {};
  let state = loadWinter();
  let presentFor = 0;
  let idle = 0;
  let building = false;
  let melting = false;
  let lastSnowfall = -Infinity;
  let countdownTimer = 0;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const decor = (cmd: DecorCmd) => void emitTo('decor', 'decor-cmd', cmd).catch(() => {});
  const save = (s: WinterState | null) => {
    state = s;
    saveWinter(s);
  };

  /** уголок стоит там, где его поставили; если панель задач сдвинулась — встаёт на неё снова */
  const openDecor = async (s: WinterState) => {
    let y = s.y;
    try {
      const mons = await availableMonitors();
      const cx = s.x + s.size / 2;
      const m = mons.find((m) => cx >= m.workArea.position.x && cx < m.workArea.position.x + m.workArea.size.width);
      if (m) y = Math.round(m.workArea.position.y + m.workArea.size.height - (FLOOR_Y / BASE) * s.size);
    } catch {
      // мониторы не узнали — стоим, где стояли
    }
    if (y !== s.y) save({ ...s, y });
    await invoke('open_decor', { x: Math.round(s.x), y: Math.round(y), size: Math.round(s.size) }).catch(() => {});
  };

  const free = () =>
    brain.emotion === 'idle' &&
    !brain.quiet &&
    !brain.asleep &&
    !ctx.game.active &&
    !ctx.settings().dnd &&
    !renderer.sceneName &&
    edge.settled &&
    !walk.busy &&
    ctx.settings().gravity;

  // ----- лепка -----
  const build = async () => {
    const sf = edge.surface();
    if (!sf || sf.perch || building) return;
    const season = winterSeason();
    if (season === null) return;
    building = true;
    try {
      const k = tracker.k;
      const size = BASE * k;
      let s = state;
      if (!s || s.parts === 0) {
        // первый ком — рядом, с той стороны, где больше места
        const center = tracker.x + size / 2;
        const side = sf.right - center >= center - sf.left ? 1 : -1;
        const half = 70 * k;
        const x = Math.max(sf.left + half, Math.min(sf.right - half, center + side * SNOWMAN_OFFSET * k));
        s = {
          season,
          parts: 0,
          lastBuilt: '',
          x: x - size / 2,
          y: sf.y - FLOOR_Y * k,
          size,
          snow: Math.max(state?.snow ?? 0, 0.25),
          lastSnowDay: todayStr(),
        };
        save(s);
        await openDecor(s);
      } else {
        // подходит к своему снеговику
        const ok = await walk.approach(s.x + s.size / 2, (SNOWMAN_OFFSET - 10) * k);
        if (!ok || !free()) return;
      }
      const center = tracker.x + size / 2;
      const side = s.x + s.size / 2 < center ? -1 : 1;
      brain.activity();
      brain.scene('sculpt', { variant: side });
      const part = s.parts + 1;
      later(PART_AT, () => {
        save({ ...s!, parts: part, lastBuilt: todayStr() });
        decor({ kind: 'refresh', part });
        ctx.memory.note('snowman');
      });
      later(3700, () => {
        if (part >= SNOWMAN_PARTS) {
          brain.trigger('proud', 2600, { intensity: 1.3 });
          brain.scene('confetti');
          ctx.say('snowmanDone');
        } else {
          brain.trigger('happy', 1800);
          ctx.say(part === 1 ? 'snowmanStart' : 'snowman', { count: part });
        }
      });
    } finally {
      later(3800, () => (building = false));
    }
  };

  // ----- таяние весной -----
  const melt = async () => {
    if (!state || melting) return;
    melting = true;
    await openDecor(state);
    decor({ kind: 'melt' });
    brain.trigger('sad', 4000, { intensity: 0.7 });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      void invoke('close_decor').catch(() => {});
      save(null);
      ctx.memory.note('melt');
      ctx.say('snowmanMelt');
      brain.trigger('happy', 1600, { intensity: 0.7 });
      melting = false;
    };
    const off = listen('decor-melted', () => {
      void off.then((un) => un());
      finish();
    });
    later(9000, finish);
  };

  // ----- снег -----
  const deeper = (by: number) => {
    if (!state) return;
    save({ ...state, snow: Math.min(1, state.snow + by) });
    decor({ kind: 'refresh' });
  };
  const offScene = brain.onScene((name) => {
    if (name !== 'snow' || winterSeason() === null) return;
    decor({ kind: 'snowfall' });
    const now = performance.now();
    if (now - lastSnowfall > SNOWFALL_GAP) {
      lastSnowfall = now;
      deeper(0.12);
    }
  });

  // ----- Новый год: отсчёт 10…1 в 23:59:50 и салют ровно в полночь -----
  const scheduleCountdown = () => {
    const d = new Date();
    if (countdownTimer || d.getMonth() !== 11 || d.getDate() !== 31) return;
    const at = new Date(d.getFullYear(), 11, 31, 23, 59, 50).getTime();
    const wait = at - d.getTime();
    if (wait <= 0 || wait > 70_000) return;
    countdownTimer = window.setTimeout(() => {
      const year = String(d.getFullYear() + 1);
      try {
        // чтобы в 00:00 не было второго поздравления
        localStorage.setItem(NEWYEAR_KEY, year);
      } catch {
        // не страшно
      }
      if (ctx.settings().dnd || ctx.quietFor('call')) return;
      brain.activity();
      // праздник важнее тишины фокуса: сценку запускаем напрямую
      renderer.playScene('countdown', { text: year, variant: 1 });
      later(10_200, () => {
        ctx.memory.note('newYear');
        brain.trigger('happy', 4000, { intensity: 1.5 });
        ctx.say('newYear', { item: year });
      });
    }, wait);
  };

  // ----- раз в минуту -----
  const tick = () => {
    presentFor = idle < 60 ? presentFor + 1 : 0;
    scheduleCountdown();
    const season = winterSeason();
    const today = todayStr();
    // прошлогодний снеговик, который так и не растаял при тебе, — забываем
    if (state && season !== null && state.season !== season) save(null);
    if (state && season !== null && state.lastSnowDay !== today) {
      save({ ...state, lastSnowDay: today });
      deeper(0.08);
    }
    if (presentFor < 2 || !free()) return;
    if (state && state.parts > 0 && season === null) {
      void melt();
      return;
    }
    const h = new Date().getHours();
    if (season !== null && h >= 8 && h < 22 && (state?.parts ?? 0) < SNOWMAN_PARTS && state?.lastBuilt !== today) void build();
  };

  const interval = window.setInterval(tick, MIN);
  const offStats = listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle));
  // робот спрятался от игры или видео — уголок тоже; вернулся — и уголок с ним
  const offFull = listen('fullscreen', () => {
    later(400, async () => {
      if (state && state.parts > 0) await invoke('show_decor', { visible: await tracker.win.isVisible() }).catch(() => {});
    });
  });

  // уголок с прошлого запуска
  if (state && state.parts > 0 && winterSeason() === state.season) void openDecor(state);
  later(5000, tick);

  if (import.meta.env.DEV) {
    Object.assign(window, {
      mimiWinter: {
        build,
        melt,
        state: () => state,
        reset: () => {
          save(null);
          void invoke('close_decor').catch(() => {});
        },
        countdown: () => renderer.playScene('countdown', { text: String(new Date().getFullYear() + 1), variant: 1 }),
      },
    });
  }

  return () => {
    clearInterval(interval);
    clearTimeout(countdownTimer);
    timers.forEach(clearTimeout);
    offScene();
    void offStats.then((un) => un());
    void offFull.then((un) => un());
  };
}
