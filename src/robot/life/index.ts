import type { RobotContext } from '../types';
import { setupActivity } from './activity';
import { setupFocus, type FocusControl } from './focus';
import { setupRoutine } from './routine';

export interface LifeControl {
  focus: FocusControl;
  dispose(): void;
}

/** Характер: распорядок дня, помидорка, реакции на то, чем вы заняты. */
export function setupLife(ctx: RobotContext): LifeControl {
  const focus = setupFocus(ctx);
  const cleanups = [setupRoutine(ctx), setupActivity(ctx), () => focus.dispose()];
  return {
    focus,
    dispose() {
      cleanups.forEach((fn) => fn());
    },
  };
}
