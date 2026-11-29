import { BASE, FEET, FLOOR_Y } from '../renderer';
import { GameClock, Stopped, clamp, type GameEnv, type GameHandle } from './kit';

const DURATION = 30;
/** скорость бега, базовых единиц в секунду */
const SPEED = 260;
const JUMP_V = 950;
const GRAVITY = 2600;
const MARGIN = 30;

/**
 * «Поймай курсор»: 30 секунд робот бегает за курсором вдоль своей опоры и подпрыгивает,
 * когда курсор над головой. Коснулся курсора головой — поймал. В конце — счёт.
 */
export function playChase({ ctx, edge, done }: GameEnv): GameHandle {
  const { renderer, brain, sound, tracker } = ctx;
  const clock = new GameClock();
  if (!tracker) {
    queueMicrotask(done);
    return { stop() {} };
  }

  let caught = 0;
  let x = tracker.x;
  let lift = 0;
  let vy = 0;
  let cooldown = 0;

  const play = async () => {
    brain.activity();
    brain.trigger('surprised', 600);
    renderer.emitParticle('exclaim');
    await clock.wait(700);
    brain.setCondition('game', 'happy', 0.7);
    x = tracker.x;

    await clock.frames((dt, t) => {
      const k = tracker.k;
      const sf = edge.surface();
      const c = ctx.cursor;
      // схватили и несут — ждём, пока поставят, и бежим оттуда
      if (!edge.settled || !sf || !c) {
        renderer.setWalk(0);
        x = tracker.x;
        lift = 0;
        vy = 0;
        return t > DURATION;
      }

      const half = (BASE / 2) * k;
      const top = sf.y - FLOOR_Y * k - lift;
      const dx = c.x - (x + half);
      const min = sf.left + MARGIN * k - FEET.left * k;
      const max = sf.right - MARGIN * k - FEET.right * k;

      // бежит к курсору
      const dir = Math.abs(dx) > 14 * k ? Math.sign(dx) : 0;
      // с опытом бегает быстрее
      const speed = SPEED * (1 + 0.6 * ctx.skills.level('agility'));
      x = clamp(x + dir * speed * k * dt, min, Math.max(min, max));
      renderer.setWalk(dir, 2.2);

      // курсор над головой и рядом — прыжок
      const above = c.y < top + 60 * k && c.y > top - 320 * k && Math.abs(dx) < 110 * k;
      if (lift === 0 && vy === 0 && above && t > cooldown) {
        vy = JUMP_V * k;
        sound.playScene('pip');
      }
      if (lift > 0 || vy > 0) {
        lift += vy * dt;
        vy -= GRAVITY * k * dt;
        if (lift <= 0) {
          lift = 0;
          vy = 0;
        }
      }
      edge.place(x, lift);

      // смотрит на курсор, даже если слежение за курсором выключено
      const bx = (c.x - x) / k;
      const by = (c.y - (sf.y - FLOOR_Y * k - lift)) / k;
      renderer.setLookAt({ x: bx, y: by });

      // коснулся курсора головой — поймал!
      if (t > cooldown && renderer.hitTest(bx, by) === 'head') {
        caught++;
        cooldown = t + 1;
        sound.playScene('pop');
        sound.say('yay', 0.8);
        brain.react('giggle');
        brain.trigger('happy', 900, { intensity: 1.2 });
      }
      return t > DURATION;
    });

    renderer.setWalk(0);
    renderer.setLookAt(null);
    brain.setCondition('game', null);
    lift = 0;
    edge.land(edge.surface()?.perch ?? null, x);
    brain.scene('score', { text: String(caught) });
    ctx.say('chaseEnd', { count: caught });
    ctx.memory.game({ game: 'chase', winner: 'none', score: caught });
    ctx.skills.practice('agility');
    await clock.wait(2500);
    if (caught >= 3) {
      brain.trigger('proud', 2500);
      brain.adjustMood(0.08);
    } else if (caught > 0) {
      brain.trigger('happy', 2000);
    } else {
      brain.trigger('sad', 2500);
    }
  };

  const cleanup = () => {
    renderer.setWalk(0);
    renderer.setLookAt(null);
    brain.setCondition('game', null);
    // остановили посреди прыжка — пусть падает как обычно
    if (lift > 0 && edge.settled) edge.fall();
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
