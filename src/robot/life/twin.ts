// Двойник-голограмма — редкое событие, которого можно ждать. Раз в несколько дней, когда ты
// рядом, у Mimi по лицу пробегают помехи и рядом появляется его прозрачная мерцающая копия.
// Она повторяет за ним с задержкой, дразнится, они спорят глазами, а когда Mimi пытается её
// поймать — исчезает. Курсор проходит сквозь неё с помехами. Потом это попадёт в дневник.

import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import type { TwinCmd } from '../../twin/types';
import type { EmotionName, ReactionName } from '../emotions';
import type { EdgeControl } from '../input/edge';
import type { WalkControl } from '../input/walk';
import { todayStr } from '../mind/memory';
import { ageDays } from '../mind/temperament';
import { BASE, FEET } from '../renderer';
import type { RobotContext } from '../types';

const KEY = 'mimi.twin';
const MIN = 60_000;

interface TwinState {
  /** встречались ли уже */
  met: boolean;
  /** раньше этой даты не приходит («ГГГГ-ММ-ДД») */
  next: string;
}

function load(): TwinState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as TwinState;
  } catch {
    // повреждённые данные — как будто не встречались
  }
  return { met: false, next: '' };
}

function save(s: TwinState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // без хранилища двойник может прийти снова раньше срока
  }
}

const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return todayStr(d);
};

class Gone extends Error {}

export function setupTwin(ctx: RobotContext, walk: WalkControl, edge: EdgeControl): () => void {
  const { brain, renderer, tracker } = ctx;
  if (!tracker) return () => {};

  let idle = 0;
  let typing = false;
  let running = false;
  let gone = false;
  let vanishSent = false;
  let rect: { x: number; y: number; size: number } | null = null;
  const unlisten = [
    listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle)),
    listen<boolean>('typing', ({ payload }) => (typing = payload)),
    listen('twin-gone', () => (gone = true)),
  ];

  const send = (c: TwinCmd) => void emitTo('twin', 'twin-cmd', c);
  /** что-то помешало: схватили, «не беспокоить», полноэкранное окно */
  const interrupted = () => !edge.settled || ctx.settings().dnd || brain.quiet;
  const wait = (ms: number) =>
    new Promise<void>((resolve, reject) =>
      window.setTimeout(() => {
        // двойник пропал сам (окно закрылось) или встречу прервали
        if (interrupted() || (gone && !vanishSent)) return reject(new Gone());
        // такое событие не проспишь
        brain.activity();
        resolve();
      }, ms),
    );
  const vanish = () => {
    if (vanishSent) return;
    vanishSent = true;
    send({ kind: 'vanish' });
  };
  const twinEmotion = (emotion: EmotionName, ms: number, intensity = 1) => {
    send({ kind: 'emotion', emotion, intensity });
    window.setTimeout(() => running && send({ kind: 'emotion', emotion: 'idle' }), ms);
  };
  /** Mimi что-то делает, двойник повторяет с задержкой */
  const echo = async (emotion: EmotionName, reaction: ReactionName | null, ms = 1400) => {
    brain.trigger(emotion, ms);
    if (reaction) brain.react(reaction);
    await wait(550);
    twinEmotion(emotion, ms);
    if (reaction) send({ kind: 'react', reaction });
    await wait(ms - 300);
  };

  /** где поставить двойника: рядом на той же опоре, лицом к Mimi */
  const place = () => {
    const sf = edge.surface();
    if (!sf) return null;
    const k = tracker.k;
    const size = Math.round(BASE * k);
    const min = Math.max(sf.left, sf.area.x) + 20 * k - FEET.left * k;
    const max = Math.min(sf.right, sf.area.x + sf.area.w) - 20 * k - FEET.right * k;
    const gap = size * 0.8;
    let side = Math.random() < 0.5 ? -1 : 1;
    const fits = (s: number) => tracker.x + s * gap >= min && tracker.x + s * gap <= max;
    if (!fits(side)) side = -side;
    if (!fits(side)) return null;
    return { side, x: Math.round(tracker.x + side * gap), y: Math.round(tracker.y), size };
  };

  const meet = async () => {
    if (running || interrupted() || ctx.game.active || walk.busy) return false;
    const spot = place();
    if (!spot) return false;
    const state = load();
    const first = !state.met;
    const { side } = spot;
    running = true;
    gone = false;
    vanishSent = false;
    ctx.game.active = 'twin';
    brain.activity();
    // смотрят друг на друга: Mimi — в сторону двойника, двойник — в сторону Mimi
    const atTwin = { x: 150 + side * 260, y: 150 };
    const atMimi = { x: 150 - side * 260, y: 150 };
    try {
      brain.scene('glitch');
      await wait(900);
      const ready = new Promise<void>((resolve) => {
        const off = listen('twin-ready', () => {
          void off.then((f) => f());
          resolve();
        });
        window.setTimeout(resolve, 2500);
      });
      await invoke('open_twin', { x: spot.x, y: spot.y, size: spot.size });
      rect = spot;
      await ready;
      send({ kind: 'show', mirrored: side > 0 });
      send({ kind: 'look', at: atMimi });
      await wait(600);

      // заметил: в первый раз пугается, потом узнаёт
      renderer.setLookAt(atTwin);
      brain.trigger(first ? 'scared' : 'surprised', 1300, { then: { emotion: 'curious', ms: 2600 } });
      await wait(450);
      twinEmotion(first ? 'scared' : 'surprised', 1300);
      await wait(700);
      ctx.say(first ? 'twinFirst' : 'twinAgain');
      await wait(2600);

      // повторяет за ним
      await echo('curious', null);
      await echo('happy', 'giggle');
      await echo('surprised', 'startled', 1100);
      ctx.say('twinMirror');
      await wait(1800);

      // дразнится, спорят глазами
      send({ kind: 'react', reaction: 'wink' });
      await wait(700);
      send({ kind: 'react', reaction: 'giggle' });
      send({ kind: 'glitch' });
      await wait(900);
      brain.trigger('annoyed', 1500);
      await wait(800);
      twinEmotion('proud', 1400);
      await wait(1000);
      brain.trigger('annoyed', 1400, { intensity: 1.4 });
      await wait(600);
      twinEmotion('annoyed', 1200, 1.4);
      await wait(1300);

      // ловит — а тот исчезает
      ctx.say('twinCatch');
      brain.trigger('proud', 2500);
      await wait(900);
      renderer.setLookAt(null);
      const twinCenter = spot.x + spot.size / 2;
      const far = () => Math.abs(tracker.x + spot.size / 2 - twinCenter);
      const start = far();
      const chase = walk.approach(twinCenter, spot.size * 0.35);
      // исчезает, едва Mimi сделает пару шагов к нему
      const close = window.setInterval(() => {
        if (far() < start - 40 * tracker.k) vanish();
      }, 50);
      await chase;
      clearInterval(close);
      vanish();
      for (let i = 0; i < 30 && !gone; i++) await new Promise((r) => window.setTimeout(r, 50));
      await wait(400);
      brain.trigger('confused', 2600);
      brain.react('confused_blink');
      await wait(500);
      ctx.say('twinGone');
    } catch (e) {
      if (!(e instanceof Gone)) console.warn('двойник:', e);
      vanish();
      await new Promise((r) => window.setTimeout(r, 800));
    } finally {
      // встреча засчитана, даже если её прервали
      ctx.memory.note('twin');
      if (first) ctx.memory.note('twinMet');
      save({ met: true, next: addDays(3 + Math.floor(Math.random() * 4)) });
      renderer.setLookAt(null);
      rect = null;
      void invoke('close_twin').catch(() => {});
      if (ctx.game.active === 'twin') ctx.game.active = null;
      running = false;
    }
    return true;
  };

  // курсор проходит сквозь двойника — помехи, а он хихикает
  let lastPoke = 0;
  const poke = window.setInterval(() => {
    const c = ctx.cursor;
    const r = rect;
    if (!c || !r || !running) return;
    const u = (c.x - r.x) / r.size;
    const v = (c.y - r.y) / r.size;
    const now = performance.now();
    if (u > 0.2 && u < 0.8 && v > 0.1 && v < 0.95 && now - lastPoke > 1500) {
      lastPoke = now;
      send({ kind: 'glitch' });
      send({ kind: 'react', reaction: 'giggle' });
    }
  }, 80);

  // редко: не раньше третьего дня жизни, потом раз в несколько дней, и только при тебе
  const check = window.setInterval(() => {
    const s = load();
    if (ageDays(ctx.temperament) < 2 || (s.next && todayStr() < s.next)) return;
    if (idle > 60 || typing || brain.asleep || brain.emotion !== 'idle' || brain.mood < 0.4) return;
    if (Math.random() < 0.08) void meet();
  }, 5 * MIN);

  const offDebug = listen('debug-twin', () => void meet());
  if (import.meta.env.DEV) Object.assign(window, { mimiTwin: { meet } });

  return () => {
    clearInterval(poke);
    clearInterval(check);
    void offDebug.then((f) => f());
    for (const u of unlisten) void u.then((f) => f());
    if (running) void invoke('close_twin').catch(() => {});
  };
}
