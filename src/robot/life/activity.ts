import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { WinRect } from '../input/edge';
import type { RobotContext } from '../types';

/** не чаще раза в столько оглядывается на новое активное окно */
const GLANCE_GAP_MS = 8000;

/**
 * Вы быстро печатаете — робот смотрит туда же, в активное окно, и не засыпает.
 * Переключились на другое окно — оглядывается на него. Сам факт печати и смена окна
 * приходят из Rust (без чтения клавиш и содержимого окон).
 */
export function setupActivity(ctx: RobotContext): () => void {
  const { brain, renderer, tracker } = ctx;
  if (!tracker) return () => {};
  let watching = false;
  let stopTimer = 0;

  const watch = async () => {
    let r: WinRect | null = null;
    try {
      r = await invoke<WinRect | null>('foreground_window');
    } catch {
      r = null;
    }
    if (!r || ctx.game.active) return;
    const k = tracker.k;
    // центр окна в координатах робота; лицо далеко за пределами 0..300 — глаза упрутся в край
    renderer.setLookAt({ x: (r.x + r.w / 2 - tracker.x) / k, y: (r.y + r.h / 2 - tracker.y) / k });
    watching = true;
  };

  const off = listen<boolean>('typing', ({ payload: typing }) => {
    clearTimeout(stopTimer);
    if (typing) {
      // спящего не будим, игре не мешаем
      if (brain.asleep || ctx.game.active || ctx.settings().dnd) return;
      brain.activity();
      void watch();
    } else if (watching) {
      stopTimer = window.setTimeout(() => {
        if (!ctx.game.active) renderer.setLookAt(null);
        watching = false;
      }, 1500);
    }
  });

  // переключились на другое окно — любопытно, что там
  let lastGlance = 0;
  let glanceTimer = 0;
  const offForeground = listen<{ rect: WinRect | null }>('foreground', ({ payload }) => {
    const r = payload.rect;
    const now = performance.now();
    if (!r || watching || brain.asleep || brain.quiet || ctx.game.active || ctx.settings().dnd) return;
    if (brain.emotion !== 'idle' || now - lastGlance < GLANCE_GAP_MS) return;
    lastGlance = now;
    const k = tracker.k;
    renderer.setLookAt({ x: (r.x + r.w / 2 - tracker.x) / k, y: (r.y + r.h / 2 - tracker.y) / k });
    if (Math.random() < 0.4) brain.trigger('curious', 1000, { intensity: 0.6 });
    clearTimeout(glanceTimer);
    glanceTimer = window.setTimeout(() => {
      if (!watching && !ctx.game.active) renderer.setLookAt(null);
    }, 1600);
  });

  // пока печатаете долго, робот не засыпает
  const keepAwake = window.setInterval(() => {
    if (watching && !brain.asleep) brain.activity();
  }, 20_000);

  return () => {
    clearTimeout(stopTimer);
    clearTimeout(glanceTimer);
    clearInterval(keepAwake);
    void off.then((un) => un());
    void offForeground.then((un) => un());
  };
}
