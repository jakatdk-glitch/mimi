import type { EmotionName, ReactionName } from '../robot/emotions';

/** Команда окну двойника (событие `twin-cmd` от робота). */
export type TwinCmd =
  /** появиться; mirrored — стоит справа от Mimi и смотрит на него, как отражение */
  | { kind: 'show'; mirrored: boolean }
  | { kind: 'emotion'; emotion: EmotionName; intensity?: number }
  | { kind: 'react'; reaction: ReactionName }
  /** куда смотреть: базовые координаты окна двойника, как их видит человек; null — вперёд */
  | { kind: 'look'; at: { x: number; y: number } | null }
  /** помехи: курсор прошёл сквозь или двойник дразнится */
  | { kind: 'glitch' }
  /** исчезнуть (потом окно скажет `twin-gone`) */
  | { kind: 'vanish' };
