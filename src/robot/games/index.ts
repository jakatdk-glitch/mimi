import { listen } from '@tauri-apps/api/event';
import type { EdgeControl } from '../input/edge';
import type { WalkControl } from '../input/walk';
import type { GameName, RobotContext } from '../types';
import { playBall } from './ball';
import { playChase } from './chase';
import { playHand } from './hand';
import type { GameEnv, GameHandle } from './kit';

const GAMES: Record<GameName, (env: GameEnv) => GameHandle> = {
  hand: playHand,
  chase: playChase,
  ball: playBall,
};

export const GAME_LABELS: Record<GameName, string> = {
  hand: 'Угадай руку',
  chase: 'Поймай курсор',
  ball: 'Мячик',
};

/**
 * Мини-игры запускаются из меню робота, из трея («Игры») или из окна настроек событием `game`.
 * Одновременно идёт одна игра; повторный выбор мячика убирает его.
 */
export interface GamesControl {
  start(name: GameName): void;
  dispose(): void;
}

export function setupGames(ctx: RobotContext, edge: EdgeControl, walk: WalkControl): GamesControl {
  let current: GameHandle | null = null;

  const stop = () => {
    const h = current;
    current = null;
    ctx.game.active = null;
    h?.stop();
  };

  const start = (name: GameName) => {
    if (!(name in GAMES)) return;
    const toggleOff = name === 'ball' && ctx.game.active === 'ball';
    stop();
    // в «не беспокоить» робот спит и не играет
    if (toggleOff || ctx.settings().dnd) return;
    ctx.game.active = name;
    ctx.nudge('gameStarted');
    ctx.say('gameStart');
    const handle: GameHandle = GAMES[name]({
      ctx,
      edge,
      walk,
      done: () => {
        // доиграли до конца — дружба крепнет
        ctx.bond.add(2);
        ctx.nudge('played');
        if (current !== handle) return;
        current = null;
        ctx.game.active = null;
      },
    });
    current = handle;
  };

  const off = listen<GameName>('game', ({ payload }) => start(payload));

  if (import.meta.env.DEV) Object.assign(window, { mimiGame: start });

  return {
    start,
    dispose() {
      stop();
      void off.then((un) => un());
    },
  };
}
