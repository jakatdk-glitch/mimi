import { listen } from '@tauri-apps/api/event';
import { getLang } from '../../i18n';
import { fullMoonNight, moonLight, moonName, moonPhase, nightKey, seasonDay, showerTonight } from '../mind/sky';
import type { Topic } from '../speech/phrases';
import type { RobotContext } from '../types';

const MIN = 60_000;
/** звездопад: не больше стольких раз за ночь и не чаще, чем раз в столько */
const METEORS_PER_NIGHT = 3;
const METEOR_GAP = 20 * MIN;
/** в обычную ночь одинокая падающая звезда — редкость (шанс на каждой минутной проверке) */
const STRAY_METEOR_CHANCE = 1 / 1200;
const SEASON_KEY = 'mimi.sky.season';

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Настоящее небо: ночью Mimi иногда смотрит на луну — в её сегодняшней фазе; в ночи
 * звездопадов ловит падающие звёзды и загадывает желание; в полнолуние засиживается
 * допоздна (это учитывает распорядок дня); в дни солнцестояний и равноденствий замечает это.
 * Всё считается по часам компьютера, без интернета и без местоположения.
 */
export function setupSky(ctx: RobotContext): () => void {
  const { brain, renderer } = ctx;
  let idle = 0;
  let presentFor = 0;
  let night = nightKey();
  let nextMoon = performance.now() + rand(5, 15) * MIN;
  let meteorsTonight = 0;
  let lastMeteor = -Infinity;
  let saidFull = false;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const free = () =>
    brain.emotion === 'idle' && !brain.quiet && !brain.asleep && !ctx.game.active && !ctx.settings().dnd && !renderer.sceneName;

  const lookAtMoon = () => {
    const phase = moonPhase();
    const name = moonName(phase);
    brain.scene('moon', { phase });
    ctx.memory.sky({ moon: name });
    later(4200, () => {
      if (name === 'new') return ctx.say('moonNew');
      if (name === 'full') {
        brain.trigger('happy', 1600, { intensity: 0.8 });
        if (!saidFull) {
          saidFull = true;
          return ctx.say('moonFull');
        }
        return;
      }
      // растёт или убывает — говорит не каждый раз
      if (Math.random() < 0.35) ctx.say(phase < 0.5 ? 'moonWax' : 'moonWane');
    });
  };

  const meteorShower = (shower: string | null) => {
    meteorsTonight++;
    lastMeteor = performance.now();
    brain.scene('meteors');
    if (shower) ctx.memory.sky({ shower });
    else ctx.memory.sky({ stray: true });
    const first = meteorsTonight === 1;
    const s = showerTonight();
    // первая за ночь — «звездопад!», потом — «загадал желание»
    later(1200, () => {
      if (first && s) ctx.say('meteor', { item: getLang() === 'ru' ? s.ru : s.en });
    });
    later(5200, () => {
      brain.trigger('happy', 1500, { intensity: 0.7 });
      if (!first || !s) ctx.say('wish');
    });
  };

  const SEASON_TOPIC: Record<string, Topic> = {
    winter: 'seasonWinter',
    summer: 'seasonSummer',
    spring: 'seasonSpring',
    autumn: 'seasonAutumn',
  };

  const tick = () => {
    const now = performance.now();
    const d = new Date();
    const h = d.getHours();
    const key = nightKey(d);
    if (key !== night) {
      night = key;
      meteorsTonight = 0;
      saidFull = false;
    }
    presentFor = idle < 120 ? presentFor + 1 : 0;
    if (presentFor < 2 || !free()) return;

    // день солнцестояния или равноденствия — один раз за день, днём или вечером
    const season = seasonDay(d);
    if (season && h >= 9 && h < 22) {
      const today = d.toDateString();
      let seen = '';
      try {
        seen = localStorage.getItem(SEASON_KEY) ?? '';
      } catch {
        // без хранилища скажет ещё раз после перезапуска — не страшно
      }
      if (seen !== today) {
        try {
          localStorage.setItem(SEASON_KEY, today);
        } catch {
          // см. выше
        }
        brain.trigger('curious', 1800);
        ctx.memory.sky({ season });
        later(600, () => ctx.say(SEASON_TOPIC[season]));
        return;
      }
    }

    const dark = h >= 19 || h < 5;
    if (!dark) return;

    // звездопад: в ночи пиков — до трёх раз, в обычную ночь — редкая одинокая звезда
    const shower = showerTonight(d);
    const late = h >= 21 || h < 4;
    if (late && meteorsTonight < METEORS_PER_NIGHT && now - lastMeteor > METEOR_GAP) {
      if (shower ? presentFor >= 3 && Math.random() < 0.15 : Math.random() < STRAY_METEOR_CHANCE) {
        meteorShower(shower?.id ?? null);
        return;
      }
    }

    // луна: раз в 35–70 минут, пока ты рядом
    if (now >= nextMoon) {
      nextMoon = now + rand(35, 70) * MIN;
      lookAtMoon();
    }
  };

  const interval = window.setInterval(tick, MIN);
  const off = listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle));

  if (import.meta.env.DEV) {
    Object.assign(window, {
      mimiSky: {
        moon: lookAtMoon,
        meteors: () => meteorShower(showerTonight()?.id ?? null),
        state: () => ({ phase: moonPhase(), light: moonLight(moonPhase()), fullNight: fullMoonNight(), shower: showerTonight(), season: seasonDay() }),
      },
    });
  }

  return () => {
    clearInterval(interval);
    timers.forEach(clearTimeout);
    void off.then((un) => un());
  };
}
