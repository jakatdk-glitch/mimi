import { listen } from '@tauri-apps/api/event';
import { handshakeDuration, type TouchZone } from '../scenes7';
import { todayStr } from '../mind/memory';
import { ageDays } from '../mind/temperament';
import { BASE } from '../renderer';
import type { RobotContext } from '../types';

const KEY = 'mimi.handshake';
const MIN = 60_000;
/** сколько ждать, пока повторишь, мс */
const WAIT_MS = 12_000;
/** узнать рукопожатие, сделанное без спроса: все касания — за столько мс */
const SPONTANEOUS_MS = 5_000;

export interface HandshakeState {
  /** последовательность касаний — своя у каждого Mimi */
  seq: TouchZone[];
  learned: boolean;
  /** когда в последний раз учил (чтобы не приставать каждый день) */
  lastLesson?: string;
  /** когда в последний раз здоровались так */
  lastGreet?: string;
  /** сколько раз пожали руки */
  count: number;
}

export function loadHandshake(): HandshakeState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as HandshakeState) : null;
  } catch {
    return null;
  }
}

function save(s: HandshakeState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // без хранилища придумает заново
  }
}

/** придумать: 4 касания, без трёх одинаковых подряд, голова хотя бы раз и хотя бы одна ручка */
function invent(): TouchZone[] {
  const zones: TouchZone[] = ['head', 'left', 'right'];
  for (;;) {
    const seq = Array.from({ length: 4 }, () => zones[Math.floor(Math.random() * 3)]);
    const triple = seq.some((z, i) => i >= 2 && z === seq[i - 1] && z === seq[i - 2]);
    if (!triple && seq.includes('head') && seq.some((z) => z !== 'head')) return seq;
  }
}

/** куда пришёлся клик: голова или ручка слева/справа (как видишь ты) */
export function zoneAt(ctx: RobotContext, x: number, y: number): TouchZone | null {
  const hit = ctx.renderer.hitTest(x, y);
  if (hit === 'head') return 'head';
  if (hit === 'body') return x < BASE / 2 ? 'left' : 'right';
  return null;
}

/**
 * Секретное рукопожатие. Через пару дней знакомства Mimi придумывает свою
 * последовательность касаний (голова, ручка слева, ручка справа…) и учит ей: показывает
 * по шагам, ждёт, пока повторишь, поправляет. Потом иногда предлагает поздороваться так,
 * когда ты возвращаешься, — а если сделать рукопожатие самому, он узнает его в любой момент.
 */
export interface HandshakeControl {
  /** просьба из меню: выучено — поздороваться, нет — урок (при необходимости придумает рукопожатие) */
  ask(): void;
  learned(): boolean;
  dispose(): void;
}

export function setupHandshake(ctx: RobotContext): HandshakeControl {
  const { brain, renderer } = ctx;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let state = loadHandshake();
  let idle = 0;
  let typing = false;
  let presentFor = 0;
  let waiting: { kind: 'lesson' | 'greet'; got: TouchZone[]; tries: number; timer: number } | null = null;
  /** касания вне урока: вдруг это рукопожатие */
  let recent: { z: TouchZone; t: number }[] = [];
  let lastCelebrate = -Infinity;

  const free = () =>
    brain.emotion === 'idle' && !brain.quiet && !brain.asleep && !ctx.game.active && !ctx.settings().dnd && !renderer.sceneName && !typing;

  const show = (seq: TouchZone[]) => {
    renderer.playScene('handshake', { text: seq.join(',') });
    later(handshakeDuration(seq.length) * 1000, () => renderer.stopScene('handshake'));
  };

  const finish = () => {
    if (waiting) clearTimeout(waiting.timer);
    waiting = null;
    if (ctx.game.active === 'handshake') {
      ctx.game.active = null;
      ctx.game.onClick = null;
    }
  };

  const celebrate = (first: boolean) => {
    const s = state!;
    s.count++;
    s.lastGreet = todayStr();
    if (first) s.learned = true;
    save(s);
    lastCelebrate = performance.now();
    ctx.memory.note('handshake');
    ctx.bond.add(1);
    brain.activity();
    brain.trigger('love', 2600, { intensity: 1.3 });
    for (let i = 0; i < 3; i++) later(i * 250, () => renderer.emitParticle('heart'));
    if (first) brain.scene('confetti');
    ctx.say(first ? 'handshakeLearned' : 'handshakeDone');
  };

  /** клики во время урока или приветствия */
  const onClick = (x: number, y: number) => {
    if (!waiting || !state) return false;
    const z = zoneAt(ctx, x, y);
    if (!z) return false;
    brain.activity();
    const i = waiting.got.length;
    if (z === state.seq[i]) {
      waiting.got.push(z);
      brain.react('attention');
      if (waiting.got.length === state.seq.length) {
        const first = waiting.kind === 'lesson' && !state.learned;
        finish();
        celebrate(first);
      }
      return true;
    }
    // ошибся — на уроке покажет ещё раз, при встрече просто посмеётся
    waiting.tries++;
    waiting.got = [];
    const kind = waiting.kind;
    if (kind === 'greet' || waiting.tries >= 3) {
      finish();
      brain.react('giggle');
      ctx.say(kind === 'lesson' ? 'handshakeLater' : 'handshakeMiss');
      return true;
    }
    brain.trigger('confused', 1200);
    ctx.say('handshakeAgain');
    later(1300, () => show(state!.seq));
    clearTimeout(waiting.timer);
    waiting.timer = window.setTimeout(timeout, WAIT_MS + handshakeDuration(state.seq.length) * 1000);
    return true;
  };

  const timeout = () => {
    if (!waiting) return;
    const lesson = waiting.kind === 'lesson';
    finish();
    // не ответили — не обижается
    if (lesson) ctx.say('handshakeLater');
  };

  const wait = (kind: 'lesson' | 'greet') => {
    finish();
    ctx.game.active = 'handshake';
    ctx.game.onClick = onClick;
    waiting = { kind, got: [], tries: 0, timer: window.setTimeout(timeout, WAIT_MS + (kind === 'lesson' ? handshakeDuration(4) * 1000 : 0)) };
  };

  const lesson = () => {
    if (!state) {
      state = { seq: invent(), learned: false, count: 0 };
      save(state);
    }
    state.lastLesson = todayStr();
    save(state);
    brain.activity();
    ctx.say(state.learned ? 'handshakeRemind' : 'handshakeInvent');
    later(1800, () => {
      show(state!.seq);
      wait('lesson');
      later(handshakeDuration(state!.seq.length) * 1000 + 200, () => ctx.say('handshakeYourTurn'));
    });
  };

  const greet = () => {
    if (!state?.learned) return;
    state.lastGreet = todayStr();
    save(state);
    brain.activity();
    brain.trigger('happy', 1500);
    ctx.say('handshakeOffer');
    wait('greet');
  };

  // касания вне урока: узнать рукопожатие, сделанное без спроса
  const onTouch = (e: Event) => {
    if (!state?.learned || waiting || ctx.game.active) return;
    const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
    const z = zoneAt(ctx, x, y);
    if (!z) return;
    const now = performance.now();
    recent = [...recent.filter((r) => now - r.t < SPONTANEOUS_MS), { z, t: now }].slice(-state.seq.length);
    if (recent.length === state.seq.length && recent.every((r, i) => r.z === state!.seq[i]) && now - lastCelebrate > 30_000) {
      recent = [];
      later(300, () => celebrate(false));
    }
  };
  window.addEventListener('mimi-touch', onTouch);

  // раз в 5 минут: пора ли учить (раз в день, пока не выучим) или здороваться
  const tick = () => {
    presentFor = idle < 60 ? presentFor + 1 : 0;
    if (presentFor < 2 || !free() || waiting) return;
    const today = todayStr();
    const h = new Date().getHours();
    if (h < 9 || h >= 22) return;
    if (!state?.learned && ageDays(ctx.temperament) >= 2 && state?.lastLesson !== today && ctx.bond.level >= 0.1 && Math.random() < 0.3) lesson();
  };
  const interval = window.setInterval(tick, 5 * MIN);

  // вернулся после перерыва — иногда предлагает поздороваться по-нашему (не чаще раза в день)
  const offEvent = ctx.memory.onEvent((kind) => {
    if (kind !== 'welcome' || !state?.learned || state.lastGreet === todayStr()) return;
    if (Math.random() < 0.5) later(5500, () => free() && greet());
  });

  const offStats = listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle));
  const offTyping = listen<boolean>('typing', ({ payload }) => (typing = payload));
  const offDebug = listen('debug-handshake', () => (state?.learned ? greet() : lesson()));
  if (import.meta.env.DEV) Object.assign(window, { mimiHandshake: { lesson, greet, state: () => state } });

  return {
    ask: () => (state?.learned ? greet() : lesson()),
    learned: () => !!state?.learned,
    dispose,
  };

  function dispose() {
    finish();
    clearInterval(interval);
    timers.forEach(clearTimeout);
    window.removeEventListener('mimi-touch', onTouch);
    offEvent();
    void offStats.then((un) => un());
    void offTyping.then((un) => un());
    void offDebug.then((un) => un());
  }
}
