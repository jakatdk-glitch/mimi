/** Что сказать (событие `bubble-say` от робота окну облачка). */
export interface BubbleSay {
  text: string;
  /** точка над головой робота, физические пиксели */
  anchor: { x: number; y: number };
  /** цвет глаз — рамка облачка */
  accent: string;
  /** букв в секунду */
  cps: number;
}
