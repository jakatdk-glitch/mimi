import type { WindowTracker } from '../platform/tauri';
import type { Settings } from '../settings/settings';
import type { Brain } from './brain';
import type { Bond } from './life/bond';
import type { Feedback, Habits } from './life/habits';
import type { PhraseData, Topic } from './speech/phrases';
import type { DayMemory } from './mind/memory';
import type { Temperament, Trait } from './mind/temperament';
import type { Skills } from './mind/skills';
import type { RobotRenderer } from './renderer';
import type { SoundFx } from './sound';

export type GameName = 'hand' | 'chase' | 'ball';

/** Идущая мини-игра: пока она есть, робот сам не гуляет, а клики может забрать игра. */
export interface GameState {
  /** twin — встреча с двойником-голограммой, handshake — урок рукопожатия, guest — в гостях другой Mimi,
   * menu — открыто меню по правому клику: тоже занят, сам не гуляет */
  active: GameName | 'twin' | 'handshake' | 'guest' | 'menu' | null;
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
  /** привязанность к человеку */
  bond: Bond;
  /** тихий режим по причине (фокус, кино): робот молчит, не гуляет и не танцует */
  setQuiet(reason: string, on: boolean): void;
  /** включена ли тишина по этой причине (call — созвон: строже всего) */
  quietFor(reason: string): boolean;
  /** привычки: чему Mimi научился по вашим реакциям */
  habits: Habits;
  /** врождённый темперамент (свой у каждого Mimi) */
  temperament: Temperament;
  /** черта темперамента 0..1 */
  trait(t: Trait): number;
  /** память дня — из неё пишется дневник */
  memory: DayMemory;
  /** навыки, которые растут с практикой */
  skills: Skills;
  /** что вы сделали: для характера и для обучения привычкам */
  nudge(kind: Feedback | 'played'): void;
  /** сказать реплику в облачке (если позволяют настройки и пауза) */
  say(topic: Topic, data?: PhraseData): void;
  /** клик по роботу вне игры (например, показать, сколько осталось фокуса); true — обработан */
  clickHook: ((x: number, y: number) => boolean) | null;
}
