import type { EdgeControl } from '../input/edge';
import type { WalkControl } from '../input/walk';
import type { RobotContext } from '../types';

/** Всё, что нужно мини-игре. */
export interface GameEnv {
  ctx: RobotContext;
  edge: EdgeControl;
  walk: WalkControl;
  /** игра закончилась сама */
  done(): void;
}

/** Идущая игра: stop() прерывает её (выбрали другую игру, выход). */
export interface GameHandle {
  stop(): void;
}

export class Stopped extends Error {}

/**
 * Таймеры и покадровые циклы игры, которые разом отменяются при остановке.
 * После stop() любые ожидания бросают Stopped — игра просто выходит из async-функции.
 */
export class GameClock {
  stopped = false;
  private timers = new Set<number>();
  private rafs = new Set<number>();
  private cancels = new Set<() => void>();

  stop() {
    this.stopped = true;
    for (const t of this.timers) clearTimeout(t);
    for (const r of this.rafs) cancelAnimationFrame(r);
    for (const c of this.cancels) c();
    this.timers.clear();
    this.rafs.clear();
    this.cancels.clear();
  }

  wait(ms: number) {
    return new Promise<void>((resolve, reject) => {
      if (this.stopped) return reject(new Stopped());
      const cancel = () => reject(new Stopped());
      this.cancels.add(cancel);
      const t = window.setTimeout(() => {
        this.timers.delete(t);
        this.cancels.delete(cancel);
        resolve();
      }, ms);
      this.timers.add(t);
    });
  }

  /** fn вызывается каждый кадр с dt и временем от начала; вернуло true — цикл окончен */
  frames(fn: (dt: number, t: number) => boolean) {
    return new Promise<void>((resolve, reject) => {
      if (this.stopped) return reject(new Stopped());
      const cancel = () => reject(new Stopped());
      this.cancels.add(cancel);
      const start = performance.now();
      let last = start;
      const step = (now: number) => {
        this.rafs.delete(raf);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (fn(dt, (now - start) / 1000)) {
          this.cancels.delete(cancel);
          return resolve();
        }
        raf = requestAnimationFrame(step);
        this.rafs.add(raf);
      };
      let raf = requestAnimationFrame(step);
      this.rafs.add(raf);
    });
  }

  /** ждать, пока что-то случится (resolve), не дольше ms; по таймауту — null */
  race<T>(ms: number, setup: (resolve: (v: T) => void) => () => void) {
    return new Promise<T | null>((resolve, reject) => {
      if (this.stopped) return reject(new Stopped());
      let cleanup = () => {};
      const finish = (v: T | null) => {
        clearTimeout(t);
        this.timers.delete(t);
        this.cancels.delete(cancel);
        cleanup();
        resolve(v);
      };
      const cancel = () => {
        clearTimeout(t);
        cleanup();
        reject(new Stopped());
      };
      this.cancels.add(cancel);
      const t = window.setTimeout(() => finish(null), ms);
      this.timers.add(t);
      cleanup = setup((v) => finish(v));
    });
  }
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
