import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import type { RobotContext } from '../types';

export type FocusPhase = 'off' | 'focus' | 'break';

/** состояние помидорки для окна настроек (событие `focus-state`) */
export interface FocusState {
  phase: FocusPhase;
  /** когда закончится текущая часть, мс от эпохи */
  endsAt: number;
}

export interface FocusControl {
  set(on: boolean): void;
  /** идёт ли помидорка (фокус или перерыв) */
  running(): boolean;
  dispose(): void;
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Помидорка: фокус (по умолчанию 25 минут) — робот тихо сторожит: молчит, не гуляет,
 * не танцует и не показывает своих сценок; клик по нему показывает, сколько осталось.
 * Потом потягивается и зовёт отдохнуть, перерыв (5 минут) — и снова фокус, пока не выключите.
 */
export function setupFocus(ctx: RobotContext): FocusControl {
  const { brain, renderer, sound } = ctx;
  let phase: FocusPhase = 'off';
  let endsAt = 0;
  let calls = 0;
  let nextCall = 0;
  const later: number[] = [];

  const publish = () => {
    const state: FocusState = { phase, endsAt };
    void emit('focus-state', state);
    void invoke('sync_tray', { focus: phase !== 'off' }).catch(() => {});
  };

  const startFocus = () => {
    phase = 'focus';
    endsAt = Date.now() + ctx.settings().focusMin * 60_000;
    ctx.setQuiet('focus', true);
    brain.activity();
    brain.react('attention');
    // кивнул и показал, сколько времени впереди
    brain.scene('score', { text: mmss(endsAt - Date.now()) });
    ctx.say('focus');
    publish();
  };

  const startBreak = () => {
    phase = 'break';
    ctx.memory.note('focus');
    endsAt = Date.now() + ctx.settings().breakMin * 60_000;
    ctx.setQuiet('focus', false);
    calls = 0;
    sound.playScene('chime');
    // потягивается и зовёт отдохнуть
    brain.activity();
    brain.scene('yawn');
    later.push(window.setTimeout(callToRest, 2800));
    publish();
  };

  const callToRest = () => {
    if (phase !== 'break') return;
    calls++;
    nextCall = Date.now() + 60_000;
    brain.react('greeting');
    brain.trigger('happy', 2000, { intensity: 1.2 });
    renderer.emitParticle('exclaim');
    ctx.say(calls === 1 ? 'break' : 'breakAgain');
  };

  const stop = () => {
    if (phase === 'off') return;
    phase = 'off';
    ctx.setQuiet('focus', false);
    later.forEach(clearTimeout);
    later.length = 0;
    brain.trigger('happy', 1000);
    publish();
  };

  const set = (on: boolean) => {
    if (on && phase === 'off') startFocus();
    else if (!on) stop();
  };

  // клик во время фокуса — сколько осталось (без обычных реакций)
  ctx.clickHook = () => {
    if (phase !== 'focus') return false;
    brain.scene('score', { text: mmss(endsAt - Date.now()) });
    return true;
  };

  let idle = 0;
  const offStats = listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle));

  const tick = window.setInterval(() => {
    if (phase === 'off') return;
    const now = Date.now();
    if (now >= endsAt) {
      if (phase === 'focus') startBreak();
      else {
        sound.playScene('chime');
        startFocus();
      }
      return;
    }
    // перерыв, а человек всё работает — позовёт ещё пару раз
    if (phase === 'break' && calls > 0 && calls < 3 && now >= nextCall && idle < 15) callToRest();
  }, 1000);

  const offs = [
    listen<boolean>('focus', ({ payload }) => set(payload)),
    // окно настроек открылось и спрашивает, что сейчас
    listen('focus-query', () => publish()),
  ];

  return {
    set,
    running: () => phase !== 'off',
    dispose() {
      clearInterval(tick);
      later.forEach(clearTimeout);
      ctx.clickHook = null;
      ctx.setQuiet('focus', false);
      void offStats.then((un) => un());
      for (const o of offs) void o.then((un) => un());
    },
  };
}
