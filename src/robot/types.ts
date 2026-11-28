import type { WindowTracker } from '../platform/tauri';
import type { Settings } from '../settings/settings';
import type { Brain } from './brain';
import type { RobotRenderer } from './renderer';
import type { SoundFx } from './sound';

/** Всё, что нужно модулям входов. tracker = null в браузерном режиме. */
export interface RobotContext {
  renderer: RobotRenderer;
  brain: Brain;
  sound: SoundFx;
  canvas: HTMLCanvasElement;
  tracker: WindowTracker | null;
  settings: () => Settings;
}
