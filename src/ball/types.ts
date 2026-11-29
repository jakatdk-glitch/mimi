/** Где мячик и что с ним (событие `ball-pos` для робота). */
export interface BallState {
  /** центр, физические пиксели */
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  /** держат мышью */
  held: boolean;
  /** лежит неподвижно */
  resting: boolean;
}

/** Пинок от робота (событие `ball-kick`): новая скорость, физические пиксели в секунду. */
export interface BallKick {
  vx: number;
  vy: number;
}
