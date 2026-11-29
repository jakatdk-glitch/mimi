import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import type { BallKick, BallState } from '../../ball/types';
import { BASE, FEET, FLOOR_Y } from '../renderer';
import { GameClock, Stopped, clamp, rand, type GameEnv, type GameHandle } from './kit';

/** скорость бега за мячиком, базовых единиц в секунду */
const SPEED = 200;
const MARGIN = 30;
/** после стольких пинков без вас робот устаёт и ждёт, пока вы сами бросите мячик */
const KICKS_BEFORE_REST = 6;
/** мячик никто не трогает столько — робот убирает его */
const BORED_MS = 3 * 60_000;

/**
 * Мячик из меню трея: появляется над роботом, падает и катится. Робот бегает за ним
 * и пинает; мячик можно схватить мышью и бросить. Правый клик по мячику или пункт
 * в трее ещё раз — убрать.
 */
export function playBall({ ctx, edge, walk, done }: GameEnv): GameHandle {
  const { renderer, brain, sound, tracker } = ctx;
  const clock = new GameClock();
  if (!tracker) {
    queueMicrotask(done);
    return { stop() {} };
  }

  let ball: BallState | null = null;
  let wasHeld = false;
  let kicks = 0;
  let lastTouch = performance.now();
  let closed = false;
  let totalKicks = 0;

  const unlisten = [
    listen<BallState>('ball-pos', ({ payload }) => {
      ball = payload;
      // вы взяли мячик — робот снова полон сил
      if (payload.held) {
        if (kicks >= KICKS_BEFORE_REST) {
          brain.setCondition('game', 'happy', 0.6);
          ctx.memory.note('ballHelp');
        }
        kicks = 0;
        lastTouch = performance.now();
        if (!wasHeld) {
          brain.activity();
          brain.trigger('surprised', 500, { then: { emotion: 'happy', ms: 1200 } });
        }
      }
      wasHeld = payload.held;
    }),
    listen('ball-closed', () => {
      closed = true;
    }),
  ];

  const play = async () => {
    brain.activity();
    const k = tracker.k;
    // центр мячика — справа над головой
    await invoke('open_ball', {
      x: Math.round(tracker.x + (BASE / 2 + 90) * k),
      y: Math.round(tracker.y),
    });
    brain.trigger('happy', 1500, { intensity: 1.1 });
    renderer.emitParticle('exclaim');
    // пока играет — весёлый и не отвлекается на свои мысли
    brain.setCondition('game', 'happy', 0.6);

    let x = tracker.x;
    let cooldown = 0;
    let hopping = false;

    await clock.frames((dt, t) => {
      if (closed) return true;
      const k = tracker.k;
      const sf = edge.surface();
      if (!ball || !sf || !edge.settled || hopping) {
        renderer.setWalk(0);
        if (!hopping) x = tracker.x;
        return false;
      }
      const half = (BASE / 2) * k;
      const center = x + half;
      const top = sf.y - FLOOR_Y * k;
      renderer.setLookAt({ x: (ball.x - x) / k, y: (ball.y - top) / k });

      // мячик никто не трогает — надоело, убираем
      if (performance.now() - lastTouch > BORED_MS) {
        brain.trigger('sleepy', 2000);
        void invoke('close_ball');
        return true;
      }

      // сидим на окне, а мячик внизу — спрыгиваем к нему
      if (sf.perch && ball.y - ball.r > sf.y + 20 * k && !ball.held) {
        hopping = true;
        renderer.setLookAt(null);
        void walk.run('hop').finally(() => {
          hopping = false;
          x = tracker.x;
        });
        return false;
      }

      const dx = ball.x - center;
      const bodyHalf = ((FEET.right - FEET.left) / 2) * k;
      const reach = bodyHalf + ball.r + 6 * k;
      const low = ball.y + ball.r > sf.y - 80 * k;
      const tired = kicks >= KICKS_BEFORE_REST;

      // пинок, когда мячик рядом и низко
      if (!ball.held && !tired && low && Math.abs(dx) < reach && t > cooldown) {
        const away = Math.sign(dx) || (Math.random() < 0.5 ? -1 : 1);
        const kick: BallKick = { vx: away * rand(650, 1150) * k, vy: -rand(700, 1150) * k };
        void emitTo('ball', 'ball-kick', kick);
        kicks++;
        totalKicks++;
        cooldown = t + 0.7;
        sound.playScene('pop');
        brain.trigger('happy', 1200, { intensity: 0.9 });
        if (Math.random() < 0.3) brain.react('giggle');
        if (kicks === KICKS_BEFORE_REST) {
          // набегался — теперь ваша очередь бросать
          brain.setCondition('game', null);
          brain.trigger('sleepy', 1500);
          ctx.say('ballTired');
          renderer.emitParticle('dots');
        }
      }

      // бежит к мячику, пока тот не в руках и не высоко в воздухе
      const chase = !ball.held && !tired && ball.y + ball.r > sf.y - 420 * k && Math.abs(dx) > reach * 0.7;
      const dir = chase ? Math.sign(dx) : 0;
      const min = sf.left + MARGIN * k - FEET.left * k;
      const max = sf.right - MARGIN * k - FEET.right * k;
      x = clamp(x + dir * SPEED * k * dt, min, Math.max(min, max));
      renderer.setWalk(dir, 1.8);
      edge.place(x);
      return false;
    });

    renderer.setWalk(0);
    renderer.setLookAt(null);
    if (edge.settled) edge.land(edge.surface()?.perch ?? null, x);
  };

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    renderer.setWalk(0);
    renderer.setLookAt(null);
    brain.setCondition('game', null);
    for (const u of unlisten) void u.then((f) => f());
    if (!closed) void invoke('close_ball').catch(() => {});
    if (totalKicks > 0) ctx.memory.game({ game: 'ball', winner: 'none', score: totalKicks });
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
