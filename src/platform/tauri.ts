import { isTauri } from '@tauri-apps/api/core';
import { PhysicalPosition, getCurrentWindow, type Window } from '@tauri-apps/api/window';
import { BASE } from '../robot/renderer';

/** false, когда фронтенд открыт в обычном браузере (npm run dev) */
export const IS_TAURI = isTauri();

type MoveListener = (x: number, y: number, byUser: boolean) => void;

/**
 * Кэширует позицию/размер окна (в физических пикселях), чтобы не дёргать IPC
 * на каждый кадр, и отличает перетаскивание пользователем от наших setPosition.
 */
export class WindowTracker {
  x = 0;
  y = 0;
  width = BASE;
  height = BASE;
  scale = 1;
  readonly win: Window = getCurrentWindow();

  private lastSet = { x: NaN, y: NaN };
  private programmaticUntil = 0;
  private moveListeners = new Set<MoveListener>();
  private resizeListeners = new Set<() => void>();
  private unlisten: (() => void)[] = [];

  static async create() {
    const t = new WindowTracker();
    await t.init();
    return t;
  }

  private async init() {
    const [pos, size, scale] = await Promise.all([
      this.win.outerPosition(),
      this.win.outerSize(),
      this.win.scaleFactor(),
    ]);
    this.x = pos.x;
    this.y = pos.y;
    this.width = size.width;
    this.height = size.height;
    this.scale = scale;

    this.unlisten.push(
      await this.win.onMoved(({ payload }) => {
        this.x = payload.x;
        this.y = payload.y;
        const ours =
          performance.now() < this.programmaticUntil ||
          (Math.abs(payload.x - this.lastSet.x) <= 1 && Math.abs(payload.y - this.lastSet.y) <= 1);
        for (const fn of this.moveListeners) fn(payload.x, payload.y, !ours);
      }),
      await this.win.onResized(({ payload }) => {
        this.width = payload.width;
        this.height = payload.height;
        for (const fn of this.resizeListeners) fn();
      }),
      await this.win.onScaleChanged(({ payload }) => {
        this.scale = payload.scaleFactor;
      }),
    );
  }

  dispose() {
    for (const un of this.unlisten) un();
    this.moveListeners.clear();
    this.resizeListeners.clear();
  }

  /** физических пикселей на единицу базовой системы координат */
  get k() {
    return this.width / BASE;
  }

  toBase(px: number, py: number) {
    return { x: (px - this.x) / this.k, y: (py - this.y) / this.k };
  }

  onMove(fn: MoveListener) {
    this.moveListeners.add(fn);
    return () => void this.moveListeners.delete(fn);
  }

  onResize(fn: () => void) {
    this.resizeListeners.add(fn);
    return () => void this.resizeListeners.delete(fn);
  }

  async moveTo(x: number, y: number) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.programmaticUntil = performance.now() + 150;
    this.lastSet = { x: rx, y: ry };
    this.x = rx;
    this.y = ry;
    await this.win.setPosition(new PhysicalPosition(rx, ry));
  }
}
