import { GameClock, Stopped, type GameEnv, type GameHandle } from './kit';

const ROUNDS = 3;
/** сколько ждать выбора, прежде чем обидеться */
const CHOICE_MS = 15_000;
/** где кулачки, когда ручки подняты (базовые координаты) — туда смотрит робот */
const FIST = { left: { x: 62, y: 196 }, right: { x: 238, y: 196 } };

type Side = 'left' | 'right';
const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');

/**
 * «Угадай руку», как у Eilik: робот показывает звёздочку, прячет её в одну из ручек,
 * перемешивает и ждёт, какую ручку вы выберете (клик по левой или правой половине робота).
 * Три раунда, потом счёт на экране.
 */
export function playHand({ ctx, done }: GameEnv): GameHandle {
  const { renderer, brain, sound } = ctx;
  const clock = new GameClock();
  let you = 0;
  let me = 0;

  const pose = (armL: number, armR: number, item: { side: Side; amount: number } | null = null) =>
    renderer.setHands({ armL, armR, fists: true, item });

  const round = async () => {
    const side: Side = Math.random() < 0.5 ? 'left' : 'right';

    // показал, в какой ручке звёздочка
    pose(side === 'left' ? 1.5 : 0.5, side === 'right' ? 1.5 : 0.5, { side, amount: 1 });
    renderer.setLookAt(FIST[side]);
    sound.playScene('twinkle');
    await clock.wait(1000);

    // спрятал и перемешивает: ручки по очереди вверх-вниз, глаза бегают за ними
    pose(0.8, 0.8);
    await clock.wait(250);
    let flip = 0;
    await clock.frames((_dt, t) => {
      const n = Math.floor(t / 0.16);
      if (n !== flip) {
        flip = n;
        const up: Side = n % 2 ? 'left' : 'right';
        pose(up === 'left' ? 1.2 : 0.6, up === 'right' ? 1.2 : 0.6);
        renderer.setLookAt(FIST[up]);
        if (n % 2) sound.playScene('tick');
      }
      return t > 1.6;
    });

    // ждёт выбора
    pose(0.9, 0.9);
    renderer.setLookAt(null);
    renderer.emitParticle('question');
    brain.setCondition('game', 'curious');
    const choice = await clock.race<Side>(CHOICE_MS, (resolve) => {
      ctx.game.onClick = (x) => {
        resolve(x < 150 ? 'left' : 'right');
        return true;
      };
      return () => (ctx.game.onClick = null);
    });
    brain.setCondition('game', 'happy', 0.5);
    if (!choice) return false;
    brain.activity();

    // открыл выбранную ручку
    const lucky = choice === side;
    pose(choice === 'left' ? 1.7 : 0.6, choice === 'right' ? 1.7 : 0.6, lucky ? { side, amount: 1 } : null);
    renderer.setLookAt(FIST[choice]);
    if (lucky) {
      you++;
      sound.playScene('ding');
      sound.say('yay');
      ctx.say('handRight');
      brain.trigger('surprised', 600, { then: { emotion: 'happy', ms: 1400 } });
    } else {
      me++;
      await clock.wait(600);
      // а звёздочка была в другой — хихикает
      pose(side === 'left' ? 1.7 : 0.6, side === 'right' ? 1.7 : 0.6, { side, amount: 1 });
      renderer.setLookAt(FIST[other(choice)]);
      sound.playScene('twinkle');
      sound.say('tease');
      ctx.say('handWrong');
      brain.react('giggle');
      brain.trigger('happy', 1400);
    }
    await clock.wait(1700);
    renderer.setLookAt(null);
    return true;
  };

  const play = async () => {
    brain.activity();
    // пока играет — весёлый и не отвлекается на свои мысли
    brain.setCondition('game', 'happy', 0.5);
    brain.trigger('happy', 1000, { intensity: 0.8 });
    renderer.emitParticle('exclaim');
    await clock.wait(700);
    for (let i = 0; i < ROUNDS; i++) {
      if (!(await round())) {
        // так и не выбрали — обиделся и закончил игру
        renderer.setHands(null);
        brain.setCondition('game', null);
        brain.trigger('sad', 2500);
        return;
      }
    }
    renderer.setHands(null);
    brain.setCondition('game', null);
    brain.scene('score', { text: `${you} : ${me}` });
    ctx.memory.game({ game: 'hand', winner: you > me ? 'you' : me > you ? 'mimi' : 'none', score: you });
    await clock.wait(2500);
    ctx.say(you > me ? 'youWon' : 'mimiWon');
    if (you > me) {
      // вы выиграли — радуется за вас
      brain.trigger('happy', 2500, { intensity: 1.4 });
      brain.scene('confetti');
      brain.adjustMood(0.1);
    } else {
      brain.trigger('proud', 2500);
      if (Math.random() < 0.5) brain.scene('sunglasses');
      brain.adjustMood(0.05);
    }
  };

  const cleanup = () => {
    ctx.game.onClick = null;
    brain.setCondition('game', null);
    renderer.setHands(null);
    renderer.setLookAt(null);
  };

  void play()
    .catch((e) => {
      if (!(e instanceof Stopped)) throw e;
    })
    .finally(() => {
      cleanup();
      if (!clock.stopped) done();
    });

  return {
    stop() {
      clock.stop();
      cleanup();
    },
  };
}
