import type { WindowTracker } from '../platform/tauri';
import type { Settings } from '../settings/settings';
import type { Brain } from './brain';
import type { RobotRenderer } from './renderer';
import type { SoundFx } from './sound';

export type GameName = 'hand' | 'chase' | 'ball';

/** Идущая мини-игра: пока она есть, робот сам не гуляет, а клики может забрать игра. */
export interface GameState {
  active: GameName | null;
  /** клик по роботу (базовые координаты); true — игра его обработала */
  onClick: ((x: number, y: number) => boolean) | null;
}

/** Всё, что нужно модулям входов. tracker = null в браузерном режиме. */
export interface RobotContext {
  renderer: RobotRenderer;
  brain: Brain;
  sound: SoundFx;
  canvas: HTMLCanvasElement;
  tracker: WindowTracker | null;
  settings: () => Settings;
  game: GameState;
  /** где курсор на экране (физические пиксели); null, пока неизвестно */
  cursor: { x: number; y: number } | null;
}
