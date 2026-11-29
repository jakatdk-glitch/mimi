import { emit, listen } from '@tauri-apps/api/event';
import { getLang } from '../../i18n';
import type { WalkControl } from '../input/walk';
import { FINDS, type FindId } from '../life/finds';
import type { RobotContext } from '../types';
import { computeBeliefs, type Beliefs } from './beliefs';
import { loadDiary, type FindNote, type MemoryKind } from './memory';
import { isBuilt, loadProjects } from './projects';
import { DISCOVERIES, factsFrom, nextDiscovery, saveDiscovery, type DiscoveryId } from './discoveries';
import { ageDays } from './temperament';

/** след события в настроении: вес и срок */
interface Moodlet {
  id: string;
  value: number;
  until: number;
}

const MIN = 60_000;

/** какое событие сколько добавляет к настроению и на сколько минут; max — сколько раз складывается */
const MOODLETS: Partial<Record<MemoryKind, { value: number; minutes: number; max?: number }>> = {
  petted: { value: 0.07, minutes: 30, max: 3 },
  clicked: { value: 0.02, minutes: 10, max: 3 },
  shaken: { value: -0.12, minutes: 20, max: 2 },
  angry: { value: -0.1, minutes: 15 },
  fall: { value: -0.06, minutes: 15 },
  tinkerOk: { value: 0.04, minutes: 30 },
  tinkerOops: { value: -0.03, minutes: 10 },
  welcome: { value: 0.08, minutes: 60 },
  rescued: { value: 0.12, minutes: 60 },
  ballHelp: { value: 0.06, minutes: 30 },
  popcorn: { value: 0.04, minutes: 60 },
  focus: { value: 0.03, minutes: 30 },
};

export interface Mind {
  beliefs(): Beliefs;
  /** недавно трясли — насторожен */
  wary(): boolean;
  dispose(): void;
}

/**
 * «Разум» поверх тела: настроение из следов событий (мудлеты), эмоции с причинами
 * (благодарность, прощение, настороженность), убеждения о тебе (когда приходишь,
 * сова ли ты) и вежливая инициатива — показать находку, позвать поиграть.
 * Не навязчиво: всё редкое, уважает фокус и «не беспокоить».
 */
export function setupMind(ctx: RobotContext, walk: WalkControl): Mind {
  const { brain, renderer, tracker } = ctx;
  const moodlets: Moodlet[] = [];
  let beliefs = computeBeliefs([...loadDiary(), ctx.memory.today]);
  let idle = 0;
  let typing = false;
  let lastShakenAt = -Infinity;
  let streak = 0;
  let lastRestHint = 0;
  let lastInvite = performance.now();
  let inviteUntil = 0;
  let commentedArrival = '';
  let waiting = false;
  let lastWaitAt = -Infinity;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const addMoodlet = (id: string, value: number, minutes: number, max = 1) => {
    const now = performance.now();
    const same = moodlets.filter((m) => m.id === id && m.until > now);
    if (same.length >= max) same[0].until = now + minutes * MIN;
    else moodlets.push({ id, value, until: now + minutes * MIN });
  };

  const moodSum = () => {
    const now = performance.now();
    for (let i = moodlets.length - 1; i >= 0; i--) if (moodlets[i].until <= now) moodlets.splice(i, 1);
    return moodlets.reduce((s, m) => s + m.value, 0);
  };

  const free = () => !ctx.game.active && !brain.quiet && !ctx.settings().dnd && !brain.asleep && !typing;

  // ----- эмоции с причинами -----
  const offMemory = ctx.memory.onEvent((kind, data) => {
    const now = performance.now();
    const m = MOODLETS[kind];
    if (m) addMoodlet(kind, m.value, m.minutes, m.max);

    if (kind === 'shaken') lastShakenAt = now;

    // погладили вскоре после тряски — прощает
    if (kind === 'petted' && now - lastShakenAt < 2 * MIN) {
      lastShakenAt = -Infinity;
      moodlets.splice(0, moodlets.length, ...moodlets.filter((x) => x.id !== 'shaken'));
      later(400, () => {
        brain.react('relaxed');
        ctx.say('forgive');
      });
    }
    // вернули на окно после падения — благодарен
    if (kind === 'rescued') {
      brain.trigger('love', 1800, { intensity: 0.8 });
      ctx.say('thanks');
    }
    if (kind === 'ballHelp') ctx.say('thanksBall');
    // подняли, а недавно трясли — насторожен
    if (kind === 'pickedUp' && now - lastShakenAt < 20 * MIN) {
      brain.trigger('scared', 1500, { intensity: 1.2 });
      ctx.say('wary');
    }
    // новую или редкую находку несёт показать
    if (kind === 'find') {
      const f = data as FindNote;
      if ((f.first || f.legendary) && free()) later(4800, () => void showFind(f.id));
    }
    // позвал поиграть, а ты кликнул — играем
    if (kind === 'clicked' && now < inviteUntil) {
      inviteUntil = 0;
      void emit('game', 'hand');
    }
  });

  /** подойти к курсору и показать находку в ручке */
  const showFind = async (id: string) => {
    const c = ctx.cursor;
    if (!c || !tracker || !free() || idle > 60) return;
    await walk.approach(c.x, 130 * tracker.k);
    if (!free()) return;
    const side = c.x < tracker.x + 150 * tracker.k ? 'left' : 'right';
    renderer.setHands({ armL: side === 'left' ? 1.5 : 0.3, armR: side === 'right' ? 1.5 : 0.3, fists: true, item: { side, amount: 1, find: id } });
    renderer.setLookAt(null);
    const name = FINDS[id as FindId]?.[getLang()] ?? '';
    ctx.say('showFind', { item: name });
    later(3200, () => renderer.setHands(null));
  };

  /** догадка: лампочка над головой, удивление, слова в облачке, запись в дневник */
  const realize = (id: DiscoveryId) => {
    saveDiscovery(id, ctx.memory.today.date);
    ctx.memory.discovered(id);
    ctx.bond.add(1);
    brain.scene('idea');
    brain.trigger('surprised', 900, { then: { emotion: 'happy', ms: 2200 } });
    const text = DISCOVERIES[id].say[getLang() === 'ru' ? 0 : 1];
    later(900, () => ctx.say('discovery', { text }));
  };

  /** готов ли он сейчас к открытию: ты рядом, он свободен и спокоен — чтобы ты это увидел */
  const tryDiscover = () => {
    if (!free() || idle > 60 || brain.emotion !== 'idle' || ctx.settings().chatter === 'never') return;
    const projects = loadProjects();
    const facts = factsFrom([...loadDiary(), ctx.memory.today], ageDays(ctx.temperament), ctx.bond.level, (id) => isBuilt(projects, id as never));
    const id = nextDiscovery(facts, ctx.memory.today.date);
    // не каждый раз сразу: догадка приходит не по таймеру
    if (id && Math.random() < 0.25) realize(id);
  };

  // ----- каждые полминуты: настроение, убеждения, ожидание, перерыв, приглашение -----
  const tick = () => {
    const now = performance.now();
    brain.moodBase = Math.max(0.15, Math.min(0.9, 0.5 + 0.2 * ctx.bond.level + moodSum()));
    const d = new Date();
    const nowMin = d.getHours() * 60 + d.getMinutes();
    // ночник, который он построил, горит, пока он спит ночью
    const night = d.getHours() >= 21 || d.getHours() < 7;
    renderer.setLamp(night && (brain.emotion === 'sleep' || brain.emotion === 'sleepy') && isBuilt(loadProjects(), 'lamp'));
    const today = ctx.memory.today;

    // пришёл раньше или позже обычного — замечает (раз в день)
    if (beliefs.arrival !== null && today.firstSeen !== undefined && commentedArrival !== today.date) {
      commentedArrival = today.date;
      const diff = today.firstSeen - beliefs.arrival;
      if (diff < -90) later(6000, () => ctx.say('early'));
      else if (diff > 120) later(6000, () => ctx.say('late'));
      else if (now - lastWaitAt < 3 * MIN) later(6000, () => ctx.say('expected'));
    }

    // ждёт к обычному времени: незадолго до него просыпается и смотрит прямо «наружу», на тебя
    const wasWaiting = waiting;
    waiting = false;
    if (beliefs.arrival !== null && idle > 10 * 60 && today.firstSeen === undefined) {
      const until = beliefs.arrival - nowMin;
      if (until >= -30 && until <= 10) {
        waiting = true;
        lastWaitAt = now;
        if (brain.asleep) brain.activity();
        renderer.setLookAt({ x: 150, y: 118 });
      }
    }
    if (wasWaiting && !waiting && !ctx.game.active) renderer.setLookAt(null);

    // долго без перерыва — мягко предложит потянуться (редко, не в фокусе)
    if (idle < 60) streak += 0.5;
    else if (idle > 5 * 60) streak = 0;
    const longWork = streak >= (beliefs.hardWorker ? 150 : 180);
    if (longWork && free() && now - lastRestHint > 120 * MIN) {
      lastRestHint = now;
      ctx.say('restHint', { count: Math.round(streak / 60) });
    }

    tryDiscover();

    // позвать поиграть: ты здесь, не печатаешь, Mimi в духе; не чаще раза в полчаса
    const mood = brain.mood;
    if (free() && idle < 30 && brain.emotion === 'idle' && mood > 0.55 && now - lastInvite > 30 * MIN) {
      const chance = 0.12 * (0.5 + ctx.trait('mischief')) * (beliefs.player ? 2 : 1);
      if (Math.random() < chance) {
        lastInvite = now;
        inviteUntil = now + 15_000;
        renderer.emitParticle('question');
        ctx.say('invitePlay');
      }
    }
  };
  tick();
  const interval = window.setInterval(tick, 30_000);
  // убеждения пересчитываются раз в час (дневник меняется медленно)
  const beliefTimer = window.setInterval(() => (beliefs = computeBeliefs([...loadDiary(), ctx.memory.today])), 60 * MIN);

  const unlisten = [
    listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle)),
    listen<boolean>('typing', ({ payload }) => (typing = payload)),
  ];

  if (import.meta.env.DEV) Object.assign(window, { mimiMind: { beliefs: () => beliefs, moodlets: () => moodlets, showFind, realize } });

  return {
    beliefs: () => beliefs,
    wary: () => performance.now() - lastShakenAt < 20 * MIN,
    dispose() {
      offMemory();
      clearInterval(interval);
      clearInterval(beliefTimer);
      timers.forEach(clearTimeout);
      for (const u of unlisten) void u.then((f) => f());
    },
  };
}
