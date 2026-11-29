import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { WinRect } from '../input/edge';
import type { RobotContext } from '../types';

/**
 * Вы быстро печатаете — робот смотрит туда же, в активное окно, и не засыпает.
 * Сам факт печати приходит из Rust (без чтения клавиш).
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

  // пока печатаете долго, робот не засыпает
  const keepAwake = window.setInterval(() => {
    if (watching && !brain.asleep) brain.activity();
  }, 20_000);

  return () => {
    clearTimeout(stopTimer);
    clearInterval(keepAwake);
    void off.then((un) => un());
  };
}
