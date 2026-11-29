import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { EmotionName } from '../emotions';
import { BASE, FEET, FLOOR_Y } from '../renderer';
import type { RobotContext } from '../types';
import type { EdgeControl, Surface, WinRect } from './edge';

/** скорость ходьбы, базовых единиц в секунду */
const SPEED = 80;
/** сколько оставлять от ног до края опоры, чтобы не пугаться высоты */
const MARGIN = 40;
/** в каком настроении робот идёт гулять; испуг — это боязнь края: от края хочется отойти */
const START: EmotionName[] = ['idle', 'happy', 'proud', 'scared'];
/** что не прерывает уже начатую прогулку (огляделся по дороге) */
const KEEP: EmotionName[] = [...START, 'curious'];

export type WalkAction = 'stroll' | 'climb' | 'hop' | 'peek';

export interface WalkControl {
  /** выполнить действие сейчас; true — получилось */
  run(action: WalkAction): Promise<boolean>;
  /** подойти по своей опоре к точке экрана x (физ. пиксели), остановившись в gap от неё */
  approach(x: number, gap: number): Promise<boolean>;
  /** проказа: отскочить вбок от точки экрана x (физ. пиксели) коротким прыжком */
  dodge(fromX: number): Promise<boolean>;
  /** сейчас идёт или прыгает */
  readonly busy: boolean;
  dispose(): void;
}

type Step = 'go' | 'done' | 'abort';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Прогулки: робот сам ходит вдоль панели задач, запрыгивает на заголовок активного окна,
 * гуляет по нему и спрыгивает обратно. Только когда он спокоен и его никто не трогает.
 */
export function setupWalk(ctx: RobotContext, edge: EdgeControl): WalkControl {
  const { tracker, brain, renderer } = ctx;
  if (!tracker) return { run: async () => false, approach: async () => false, dodge: async () => false, busy: false, dispose() {} };

  let timer = 0;
  let raf = 0;
  let busy = false;
  let disposed = false;

  const k = () => tracker.k;
  const calm = () => KEEP.includes(brain.emotion);
  const allowed = () => {
    const s = ctx.settings();
    return s.walkAround && s.gravity && !s.dnd;
  };

  /** покадровая анимация; прерывается, если робота схватили или он упал */
  const frames = (fn: (dt: number, t: number) => Step) =>
    new Promise<boolean>((resolve) => {
      const start = performance.now();
      let last = start;
      const step = (now: number) => {
        raf = 0;
        if (disposed || !edge.settled) return resolve(false);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const r = fn(dt, (now - start) / 1000);
        if (r !== 'go') return resolve(r === 'done');
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });

  const pause = (s: number) => frames((_dt, t) => (t >= s ? 'done' : 'go'));

  /** где может стоять левый край окна робота, чтобы ноги не были у края опоры */
  const range = (left: number, right: number) => ({
    min: left + MARGIN * k() - FEET.left * k(),
    max: right - MARGIN * k() - FEET.right * k(),
  });

  const walkTo = async (tx: number) => {
    const dir = Math.sign(tx - tracker.x);
    if (!dir) return true;
    renderer.setWalk(dir);
    // своя координата относительно опоры: tracker.x откатывают запоздавшие события
    // о перемещении окна, а окно под ногами могут тащить прямо во время прогулки
    const start = edge.surface();
    if (!start) return false;
    let rel = tracker.x - start.left;
    const target = tx - start.left;
    let left = start.left;
    const ok = await frames((dt) => {
      const sf = edge.surface();
      if (!sf || !calm() || !allowed()) return 'abort';
      left = sf.left;
      rel += dir * SPEED * k() * dt;
      if ((target - rel) * dir <= 0) rel = target;
      edge.place(left + rel);
      return rel === target ? 'done' : 'go';
    });
    renderer.setWalk(0);
    // новая точка под ногами для слежения за окном, сохранить позицию, проверить край
    if (edge.settled) edge.land(edge.surface()?.perch ?? null, left + rel);
    return ok;
  };

  /** прыжок по дуге в точку (x1, y1) — левый верхний угол окна робота */
  const jumpTo = async (x1: number, y1: number) => {
    try {
      renderer.setJump(1); // присел перед толчком
      if (!(await pause(0.28))) return false;
      renderer.setJump(-1);
      const x0 = tracker.x;
      const y0 = tracker.y;
      const peak = Math.min(y0, y1) - 90 * k();
      const T = 0.4 + Math.sqrt(Math.abs(y1 - y0) / k()) / 45;
      const ok = await frames((_dt, t) => {
        const u = Math.min(1, t / T);
        const y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * peak + u * u * y1;
        // на спуске подбирается, готовясь к приземлению
        if (u > 0.6) renderer.setJump(-0.3);
        void tracker.moveTo(x0 + (x1 - x0) * u, y);
        return u >= 1 ? 'done' : 'go';
      });
      if (!ok) return false;
      renderer.setJump(0.8);
      await pause(0.12);
      return true;
    } finally {
      renderer.setJump(0);
    }
  };

  const stroll = async (sf: Surface) => {
    const { min, max } = range(sf.left, sf.right);
    if (max <= min) return false;
    const dist = rand(60, 260) * k();
    let dir = Math.random() < 0.5 ? -1 : 1;
    // не хватает места в эту сторону — идём в другую
    if ((dir < 0 ? tracker.x - min : max - tracker.x) < dist / 2) dir = -dir;
    const ok = await walkTo(clamp(tracker.x + dir * dist, min, max));
    // огляделся на новом месте
    if (ok && Math.random() < 0.5) brain.trigger('curious', 1200, { intensity: 0.6 });
    return ok;
  };

  /** забраться на заголовок активного окна */
  const climb = async (sf: Surface) => {
    let r: WinRect | null = null;
    try {
      r = await invoke<WinRect | null>('foreground_window');
    } catch {
      r = null;
    }
    if (!r || r.hwnd === sf.perch?.hwnd) return false;
    const top = r.y - FLOOR_Y * k();
    // голова должна помещаться на экране, а окно — быть выше того, на чём стоим
    if (top < sf.area.y || r.y > sf.y - 80 * k()) return false;
    if (r.x + r.w < sf.area.x || r.x > sf.area.x + sf.area.w) return false;
    const land = range(r.x, r.x + r.w);
    if (land.max <= land.min) return false;
    const lx = clamp(tracker.x, land.min, land.max);

    // заголовок в месте приземления не загорожен другим окном
    try {
      const seen = await invoke<WinRect | null>('surface_below', {
        x: Math.round(lx + (BASE / 2) * k()),
        y: Math.round(r.y - 1),
      });
      if (seen?.hwnd !== r.hwnd) return false;
    } catch {
      return false;
    }

    // подойти под место прыжка
    const here = range(sf.left, sf.right);
    const takeoff = clamp(lx, here.min, here.max);
    if (Math.abs(takeoff - tracker.x) > 4 && !(await walkTo(takeoff))) return false;
    if (!calm() || !allowed()) return false;

    // посмотрел вверх, прикинул — и прыгнул
    brain.trigger('curious', 700);
    renderer.setGazeBias(0, -16);
    const looked = await pause(0.7);
    renderer.setGazeBias(0, 0);
    if (!looked) return false;
    // со старого окна уходим: пока летим, оно может оказаться загорожено новым
    if (sf.perch) edge.land(null);
    // поначалу иногда не допрыгивает; с опытом — всё реже
    const skill = ctx.skills.level('jump');
    const miss = Math.random() < 0.4 * (1 - skill);
    ctx.skills.practice('jump', miss ? 0.5 : 1);
    if (miss) {
      const short = top + Math.max(60, (sf.y - FLOOR_Y * k() - top) * 0.35) * k();
      await jumpTo(lx, short);
      edge.fall();
      brain.trigger('sad', 1400, { intensity: 0.7 });
      ctx.say('missedJump');
      return false;
    }
    if (!(await jumpTo(lx, top))) {
      if (sf.perch) edge.fall();
      return false;
    }
    edge.land(r, lx);
    brain.trigger('proud', 1600);
    return true;
  };

  /** спрыгнуть с окна: дойти до ближнего края, глянуть вниз и прыгнуть */
  const hopDown = async (sf: Surface) => {
    if (!sf.perch) return false;
    const { min, max } = range(sf.left, sf.right);
    if (max <= min) return false;
    const half = (BASE / 2) * k();
    const center = tracker.x + half;
    let side = center - sf.left < sf.right - center ? -1 : 1;
    // за краем окна должно быть место на экране
    const outside = (s: number) => (s < 0 ? sf.left - 70 * k() - half : sf.right + 70 * k() - half);
    const fits = (s: number) => outside(s) + half > sf.area.x && outside(s) + half < sf.area.x + sf.area.w;
    if (!fits(side)) side = -side;
    if (!fits(side)) return false;

    if (!(await walkTo(side < 0 ? min : max))) return false;
    renderer.setGazeBias(side * 12, 14);
    const looked = await pause(0.8);
    renderer.setGazeBias(0, 0);
    if (!looked || !calm()) return false;
    // больше не держимся за окно, иначе слежение вернёт нас на заголовок
    edge.land(null);
    if (!(await jumpTo(outside(side), tracker.y - 30 * k()))) return false;
    edge.fall();
    return true;
  };

  /** заглянуть: с заголовка — внутрь окна, с пола — подойти под активное окно и посмотреть на него */
  const peek = async (sf: Surface) => {
    const { min, max } = range(sf.left, sf.right);
    if (max <= min) return false;
    let tx = clamp(tracker.x + rand(-160, 160) * k(), min, max);
    let look = { x: 150, y: 520 };
    if (!sf.perch) {
      let r: WinRect | null = null;
      try {
        r = await invoke<WinRect | null>('foreground_window');
      } catch {
        r = null;
      }
      if (!r) return false;
      tx = clamp(r.x + r.w / 2 - (BASE / 2) * k(), min, max);
      look = { x: (r.x + r.w / 2 - tx) / k(), y: (r.y + r.h / 2 - (sf.y - FLOOR_Y * k())) / k() };
    }
    if (!(await walkTo(tx))) return false;
    // наклонился и рассматривает
    renderer.setLookAt(look);
    brain.trigger('curious', 2200);
    const ok = await pause(2.2);
    renderer.setLookAt(null);
    return ok;
  };

  const run = async (action: WalkAction) => {
    const sf = edge.surface();
    if (busy || !sf || !edge.settled) return false;
    busy = true;
    try {
      if (action === 'stroll') return await stroll(sf);
      if (action === 'climb') return await climb(sf);
      if (action === 'peek') return await peek(sf);
      return await hopDown(sf);
    } finally {
      busy = false;
      renderer.setWalk(0);
      renderer.setJump(0);
    }
  };

  const decide = async () => {
    const sf = edge.surface();
    if (!busy && !ctx.game.active && !brain.quiet && sf && edge.settled && START.includes(brain.emotion) && allowed() && !brain.asleep) {
      // базовые шансы, поправленные привычками (что вам нравится в это время суток)
      const h = (a: 'stroll' | 'climb' | 'peek') => ctx.habits.factor(a);
      const options: [WalkAction | null, number][] = sf.perch
        ? [
            ['stroll', 0.4 * h('stroll')],
            ['hop', 0.25],
            ['peek', 0.15 * h('peek')],
            [null, 0.2],
          ]
        : [
            ['peek', 0.15 * h('peek') * (0.5 + ctx.trait('curiosity'))],
            // смелый лезет на окна охотнее
            ['climb', 0.3 * h('climb') * (0.5 + ctx.trait('courage'))],
            ['stroll', 0.4 * h('stroll')],
            [null, 0.15],
          ];
      const total = options.reduce((s, [, w]) => s + w, 0);
      let r = Math.random() * total;
      const pick = options.find(([, w]) => (r -= w) <= 0)?.[0] ?? null;
      if (pick) {
        const ok = await run(pick);
        if (ok && pick !== 'hop') ctx.habits.note(pick);
        if (ok && pick === 'climb') ctx.memory.note('climb');
        // не допрыгнул — смелый пробует ещё раз, осторожный идёт гулять
        if (pick === 'climb' && !ok) {
          const missed = edge.settled && !edge.surface()?.perch;
          if (missed && Math.random() < 0.3 + 0.5 * ctx.trait('courage')) {
            await new Promise((r) => window.setTimeout(r, 2500));
            ctx.say('retryJump');
            if (await run('climb')) ctx.habits.note('climb');
          } else if (await run('stroll')) ctx.habits.note('stroll');
        }
      }
    }
    if (!disposed) timer = window.setTimeout(decide, rand(35_000, 90_000));
  };
  timer = window.setTimeout(decide, rand(15_000, 30_000));

  // кнопки отладки в окне настроек
  // «на окно» — через 3 с, чтобы успеть переключиться на нужное окно
  const offDebug = listen<WalkAction>('debug-walk', ({ payload }) => {
    if (payload === 'climb') window.setTimeout(() => void run(payload), 3000);
    else void run(payload);
  });

  if (import.meta.env.DEV) Object.assign(window, { mimiWalk: run });

  const approach = async (x: number, gap: number) => {
    const sf = edge.surface();
    if (busy || !sf || !edge.settled) return false;
    busy = true;
    try {
      const { min, max } = range(sf.left, sf.right);
      if (max <= min) return false;
      const half = (BASE / 2) * k();
      const center = tracker.x + half;
      const side = Math.sign(x - center) || 1;
      const target = clamp(x - side * gap - half, min, max);
      if (Math.abs(target - tracker.x) < 6) return true;
      return await walkTo(target);
    } finally {
      busy = false;
      renderer.setWalk(0);
    }
  };

  const dodge = async (fromX: number) => {
    const sf = edge.surface();
    if (busy || !sf || !edge.settled) return false;
    const { min, max } = range(sf.left, sf.right);
    if (max <= min) return false;
    const dist = 95 * k();
    const room = (d: number) => (d < 0 ? tracker.x - min : max - tracker.x);
    // прочь от руки; не хватает места — в другую сторону
    let dir = tracker.x + (BASE / 2) * k() < fromX ? -1 : 1;
    if (room(dir) < dist * 0.6) dir = -dir;
    if (room(dir) < dist * 0.6) return false;
    const x0 = tracker.x;
    const x1 = clamp(x0 + dir * dist, min, max);
    busy = true;
    try {
      // короткий присед — и боком в сторону
      renderer.setJump(0.6);
      if (!(await pause(0.07))) return false;
      renderer.setJump(-0.6);
      const T = 0.32;
      const ok = await frames((_dt, t) => {
        const u = Math.min(1, t / T);
        edge.place(x0 + (x1 - x0) * u * (2 - u), Math.sin(Math.PI * u) * 34 * k());
        return u >= 1 ? 'done' : 'go';
      });
      renderer.setJump(0.5);
      await pause(0.1);
      if (edge.settled) edge.land(edge.surface()?.perch ?? null, x1);
      return ok;
    } finally {
      busy = false;
      renderer.setJump(0);
    }
  };

  return {
    run,
    approach,
    dodge,
    get busy() {
      return busy;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      void offDebug.then((un) => un());
    },
  };
}
