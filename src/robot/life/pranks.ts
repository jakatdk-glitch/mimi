// Проказы. Озорной Mimi иногда шутит: отскакивает от руки-курсора, делает вид, что тебя
// не замечает, притворяется спящим. А если курсор просто лежит рядом — трогает его ручкой:
// пока не понял, что курсор это ты, — тыкает с любопытством, а потом гладит.
// Всё редко, только когда ты рядом и он в духе. Понравилось ли — Mimi узнаёт по твоей
// реакции (привычка «проказы»); выключается в настройках.

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { WalkControl } from '../input/walk';
import { loadDiscoveries } from '../mind/discoveries';
import type { RobotContext } from '../types';

const MIN = 60_000;
/** центр головы и плечи в базовых координатах окна */
const HEAD = { x: 150, y: 125 };
const SHOULDER = { left: { x: 110, y: 219 }, right: { x: 190, y: 219 } };
/** в каком состоянии он может пошутить */
const MOODS = ['idle', 'curious', 'happy'];
/** больше стольких шалостей за день — уже не смешно */
const PER_DAY = 4;

export type Prank = 'dodge' | 'whistle' | 'fakeSleep' | 'touch';

interface Sample {
  x: number;
  y: number;
  t: number;
}

const dist = (p: { x: number; y: number }) => Math.hypot(p.x - HEAD.x, p.y - HEAD.y);

export function setupPranks(ctx: RobotContext, walk: WalkControl): () => void {
  const { brain, renderer, tracker } = ctx;
  if (!tracker) return () => {};

  let idle = 0;
  let typing = false;
  let busy = false;
  // первая шалость — не сразу после запуска
  let lastPrank = performance.now() - 5 * MIN;
  const last: Record<Prank, number> = { dodge: -Infinity, whistle: -Infinity, fakeSleep: -Infinity, touch: -Infinity };
  const hist: Sample[] = [];
  let farSince = performance.now();
  let restArmed = true;
  let caughtUntil = 0;
  let faking: { until: number; revealing: boolean } | null = null;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const free = () => {
    const s = ctx.settings();
    return s.pranks && !s.dnd && !ctx.game.active && !brain.quiet && !brain.asleep && !typing && !busy && !faking;
  };
  const inMood = () => brain.mood > 0.5 && MOODS.includes(brain.emotion);
  /** насколько он сегодня склонен шалить: озорство × что тебе нравится */
  const mischief = () => ctx.trait('mischief') * ctx.habits.factor('prank');
  const doneToday = () => ctx.memory.today.counts.prank ?? 0;
  const knowsYou = () => !!loadDiscoveries().cursorIsYou;

  const noted = (p: Prank) => {
    const now = performance.now();
    last[p] = now;
    lastPrank = now;
    ctx.memory.note('prank');
    ctx.habits.note('prank');
  };

  // ----- отскочил от руки -----
  const dodge = async (fromX: number) => {
    busy = true;
    try {
      if (!(await walk.dodge(fromX))) return false;
      noted('dodge');
      caughtUntil = performance.now() + 20_000;
      brain.react('giggle');
      later(250, () => ctx.say('dodge'));
      later(1500, () => brain.react('wink'));
      return true;
    } finally {
      busy = false;
    }
  };

  // ----- «я тебя не вижу» -----
  const whistle = () => {
    busy = true;
    noted('whistle');
    brain.react('whistle');
    later(900, () => renderer.emitParticle('note'));
    later(1800, () => renderer.emitParticle('note'));
    later(2900, () => {
      brain.react('attention');
      brain.trigger('surprised', 700, { then: { emotion: 'happy', ms: 1600 } });
      ctx.say('whistle');
    });
    later(4300, () => {
      brain.react('wink');
      busy = false;
    });
    return true;
  };

  // ----- притворился спящим -----
  const fakeSleep = () => {
    faking = { until: performance.now() + 45_000, revealing: false };
    noted('fakeSleep');
    brain.setCondition('prank', 'sleep');
    return true;
  };

  /** ты подошёл проверить — а он не спал! (caught: ты его разбудил кликом) */
  const reveal = (caught: boolean) => {
    if (!faking || faking.revealing) return;
    faking.revealing = true;
    if (!caught) brain.react('sly');
    later(caught ? 0 : 1000, () => {
      brain.setCondition('prank', null);
      renderer.stopScene('dream');
      brain.react('giggle');
      brain.trigger('happy', 2000);
      ctx.say('fakeSleep');
      faking = null;
    });
    later(caught ? 1400 : 2400, () => brain.react('wink'));
  };

  /** так никто и не подошёл — тихо «просыпается» */
  const endFake = () => {
    if (!faking || faking.revealing) return;
    faking = null;
    brain.setCondition('prank', null);
    renderer.stopScene('dream');
    if (Math.random() < 0.5) later(600, () => brain.react('giggle'));
  };

  // ----- потрогать курсор ручкой -----
  const touch = (c: Sample) => {
    const side = c.x < HEAD.x ? 'left' : 'right';
    const sh = SHOULDER[side];
    // угол от опущенной ручки к курсору
    const aim = Math.max(0.6, Math.min(2.5, Math.atan2(Math.abs(c.x - sh.x), c.y - sh.y)));
    const pat = knowsYou();
    busy = true;
    last.touch = performance.now();
    ctx.memory.note(pat ? 'patCursor' : 'pokeCursor');
    if (pat) {
      brain.trigger('love', 2400, { intensity: 0.7 });
      renderer.emitParticle('heart');
    } else {
      brain.trigger('curious', 2400);
      renderer.emitParticle('question');
    }
    const start = performance.now();
    const anim = window.setInterval(() => {
      const t = (performance.now() - start) / 1000;
      // гладит — мягко покачивает ладошкой; тыкает — вытягивает ручку рывками
      const lift = pat ? aim - 0.15 + 0.16 * Math.sin(t * 12) : aim - 0.55 * Math.max(0, Math.sin(t * 7));
      renderer.setHands({ armL: side === 'left' ? lift : 0, armR: side === 'right' ? lift : 0, fists: false, item: null });
    }, 40);
    later(500, () => ctx.say(pat ? 'patCursor' : 'pokeCursor'));
    later(1900, () => {
      clearInterval(anim);
      renderer.setHands(null);
      busy = false;
    });
    timers.push(anim);
    return true;
  };

  const run = (p: Prank, c?: Sample): boolean | Promise<boolean> => {
    if (p === 'dodge') return dodge(ctx.cursor?.x ?? tracker.x);
    if (p === 'whistle') return whistle();
    if (p === 'fakeSleep') return fakeSleep();
    return touch(c ?? { x: HEAD.x - 160, y: 200, t: performance.now() });
  };

  // ----- курсор: подходит ли рука, лежит ли рядом -----
  const watch = window.setInterval(() => {
    const now = performance.now();
    const sc = ctx.cursor;
    if (!sc) return;
    const c = { ...tracker.toBase(sc.x, sc.y), t: now };
    hist.push(c);
    while (hist.length && now - hist[0].t > 1200) hist.shift();
    const d = dist(c);
    if (d < 350) farSince = now;

    if (faking) {
      if (now > faking.until) endFake();
      // подошёл посмотреть, что с ним
      else if (d < 190) reveal(false);
      return;
    }
    if (!free()) return;

    // рука тянется к нему: только что была далеко, теперь почти у головы и ещё не на нём
    const before = hist.find((s) => now - s.t < 450);
    const over = renderer.hitTest(c.x, c.y) !== null;
    if (before && dist(before) > 230 && d < 165 && !over && inMood()) {
      if (now - lastPrank < 15 * MIN || doneToday() >= PER_DAY) return;
      hist.length = 0;
      if (Math.random() >= 0.45 * mischief()) return;
      // курсор тащит файл или окно — это не к нему
      void invoke<boolean>('mouse_down')
        .catch(() => true)
        .then(async (pressed) => {
          if (pressed || !free()) return;
          const nearDodge = now - last.dodge < 60 * MIN;
          if (!nearDodge && Math.random() < 0.6 && (await dodge(sc.x))) return;
          if (now - last.whistle > 30 * MIN) whistle();
        });
      return;
    }

    // курсор лежит рядом сбоку — потрогать его
    const span = hist.length > 8 ? Math.hypot(c.x - hist[0].x, c.y - hist[0].y) : Infinity;
    const resting = span < 6 && now - hist[0].t > 1000;
    if (!resting) restArmed = true;
    const beside = Math.abs(c.x - HEAD.x) > 105 && Math.abs(c.x - HEAD.x) < 210 && c.y > 110 && c.y < 265;
    if (resting && restArmed && beside && !over && inMood() && now - last.touch > 20 * MIN) {
      restArmed = false;
      const want = knowsYou() ? ctx.trait('warmth') : ctx.trait('curiosity');
      if (Math.random() < 0.3 + 0.5 * want) touch(c);
    }
  }, 100);

  // ----- притвориться спящим: ты за компьютером, но давно не подходил к нему -----
  const sleepCheck = window.setInterval(() => {
    const now = performance.now();
    if (!free() || brain.emotion !== 'idle' || brain.mood < 0.5) return;
    if (idle > 15 || now - farSince < 90_000) return;
    if (now - lastPrank < 15 * MIN || now - last.fakeSleep < 60 * MIN || doneToday() >= PER_DAY) return;
    if (Math.random() < 0.04 * mischief()) fakeSleep();
  }, 10_000);

  // клик или ласка: разбудили притворщика или поймали после отскока
  const offMemory = ctx.memory.onEvent((kind) => {
    if (kind !== 'clicked' && kind !== 'petted') return;
    if (faking) return reveal(true);
    if (performance.now() < caughtUntil) {
      caughtUntil = 0;
      later(300, () => ctx.say('caught'));
    }
  });

  const unlisten = [
    listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle)),
    listen<boolean>('typing', ({ payload }) => (typing = payload)),
  ];

  if (import.meta.env.DEV) {
    // ready() — снять паузу между шалостями, чтобы проверить их вживую
    const ready = () => ((lastPrank = -Infinity), (last.dodge = last.whistle = last.touch = -Infinity), 'ok');
    Object.assign(window, { mimiPranks: { run, reveal, ready } });
  }

  return () => {
    clearInterval(watch);
    clearInterval(sleepCheck);
    offMemory();
    timers.forEach((t) => (clearTimeout(t), clearInterval(t)));
    if (faking) brain.setCondition('prank', null);
    for (const u of unlisten) void u.then((f) => f());
  };
}
