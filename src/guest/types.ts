import type { EmotionName, ReactionName, SceneName } from '../robot/emotions';
import type { MimiCard } from './card';

/** Команда окну гостя (событие `guest-cmd` от робота). */
export type GuestCmd =
  /** появиться в своём облике */
  | { kind: 'show'; card: MimiCard }
  | { kind: 'emotion'; emotion: EmotionName; intensity?: number }
  | { kind: 'react'; reaction: ReactionName }
  | { kind: 'scene'; scene: SceneName }
  /** куда смотреть: базовые координаты окна гостя; null — вперёд */
  | { kind: 'look'; at: { x: number; y: number } | null }
  /** танцевать под общий счёт; bpm = null — перестать */
  | { kind: 'dance'; bpm: number | null }
  /** уйти (потом окно скажет `guest-gone`) */
  | { kind: 'leave' };
