import type { RobotContext } from '../types';
import { setupActivity } from './activity';
import { setupFocus, type FocusControl } from './focus';
import { setupPersonality } from './personality';
import { setupRoutine } from './routine';
import { setupSky } from './sky';
import { setupOutside } from './outside';

export interface LifeControl {
  focus: FocusControl;
  dispose(): void;
}

/** Характер: распорядок дня, помидорка, реакции на то, чем вы заняты. */
export function setupLife(ctx: RobotContext): LifeControl {
  const focus = setupFocus(ctx);
  const personality = setupPersonality(ctx);
  ctx.nudge = (kind) => {
    if (kind !== 'played') ctx.habits.feedback(kind);
    if (kind === 'played' || kind === 'petted' || kind === 'shaken') personality.nudge(kind);
  };
  const cleanups = [setupRoutine(ctx), setupActivity(ctx), setupSky(ctx), setupOutside(ctx), () => focus.dispose(), () => personality.dispose()];
  return {
    focus,
    dispose() {
      cleanups.forEach((fn) => fn());
    },
  };
}
