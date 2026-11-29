import { listen } from '@tauri-apps/api/event';
import type { RobotContext } from '../types';
import { getLang } from '../../i18n';
import { FINDS, addFind, rollFind } from './finds';
import { Workshop } from '../mind/workshop';
import { dayPart, type DayPart } from './routine';
import { moonPhase, showerTonight } from '../mind/sky';

/** своё занятие не чаще, чем раз в столько */
const ACTIVITY_GAP_MS = 70_000;

/** бодрость, к которой тянет время суток */
const ENERGY_BY_PART: Record<DayPart, number> = { morning: 0.6, day: 0.85, evening: 0.5, night: 0.25 };

type Activity = 'tinker' | 'mug' | 'find' | 'yoyo' | 'radio' | 'telescope' | 'rocket';

const DURATION: Record<Activity, number> = { tinker: 6600, mug: 5000, find: 4600, yoyo: 4400, radio: 5500, telescope: 6000, rocket: 7000 };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export interface Personality {
  /** снаружи: что-то случилось (поиграли, погладили, потрясли) */
  nudge(kind: 'played' | 'petted' | 'shaken'): void;
  dispose(): void;
}

/**
 * Характер изнутри: бодрость, любопытство и игривость (их не видно в настройках).
 * Они меняются от времени суток, игр, ласки и тряски и решают, чем робот займётся сам,
 * когда ему нечего делать: мастерит, пьёт из кружки, что-то находит, играет с йо-йо —
 * или просто думает, как раньше. Ничего не требует и не обижается.
 */
export function setupPersonality(ctx: RobotContext): Personality {
  const { brain } = ctx;
  let energy = ENERGY_BY_PART[dayPart()];
  let curiosity = 0.5;
  let playfulness = 0.4 + 0.3 * ctx.bond.level;
  let lastActivity = performance.now() - ACTIVITY_GAP_MS / 2;
  let app: string = 'other';
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const workshop = new Workshop(ctx);

  const start = (a: Activity) => {
    lastActivity = performance.now();
    if (a !== 'radio' && a !== 'telescope' && a !== 'rocket') ctx.habits.note(a);
    if (a === 'radio' || a === 'telescope' || a === 'rocket') {
      // своё изобретение: послушать радио, посмотреть в телескоп (ночью там настоящая луна),
      // снова запустить ракету
      brain.scene(a, a === 'telescope' ? { phase: moonPhase(), variant: showerTonight() ? 1 : 0 } : {});
      later(DURATION[a], () => brain.trigger('happy', 1500, { intensity: 0.8 }));
      if (a === 'telescope') curiosity -= 0.3;
      else playfulness -= 0.2;
    } else if (a === 'tinker') {
      // растяпа роняет пружинки чаще, аккуратный — реже; с опытом всё реже
      const craft = ctx.skills.level('craft');
      const oops = Math.random() < (0.12 + 0.4 * (1 - ctx.trait('tidiness'))) * (1 - 0.6 * craft);
      ctx.skills.practice('craft');
      brain.scene('tinker', { variant: oops ? 1 : 0 });
      later(4300, () => {
        if (oops) brain.trigger('surprised', 700, { then: { emotion: 'confused', ms: 1600 } });
        else brain.trigger('proud', 2000);
        ctx.memory.note(oops ? 'tinkerOops' : 'tinkerOk');
        // работа над проектом важнее обычной реплики «работает!»
        if (workshop.current) workshop.work(!oops);
        else ctx.say(oops ? 'tinkerOops' : 'tinkerOk');
      });
      curiosity -= 0.3;
      energy -= 0.05;
    } else if (a === 'mug') {
      brain.scene('mug');
      later(DURATION.mug, () => brain.trigger('happy', 1200, { intensity: 0.5 }));
      energy += 0.15;
    } else if (a === 'find') {
      // если для проекта не хватает деталей — ищет именно их
      const item = rollFind(workshop.wanted());
      brain.scene('find', { item });
      later(2300, () => {
        const first = addFind(item);
        const rarity = FINDS[item].rarity;
        ctx.memory.find({ id: item, first, legendary: rarity === 'legendary' });
        // новая вещь в коллекции — радуется сильнее, легендарная — конфетти
        brain.trigger('happy', 1800, { intensity: first ? 1.3 : 0.8 });
        if (first && rarity === 'legendary') later(1900, () => brain.scene('confetti'));
        const name = FINDS[item][getLang()];
        later(1600, () => ctx.say(rarity === 'legendary' ? 'findLegendary' : first ? 'findNew' : 'find', { item: name }));
      });
      curiosity -= 0.25;
    } else {
      brain.scene('yoyo');
      later(DURATION.yoyo, () => brain.trigger('happy', 1000, { intensity: 0.6 }));
      playfulness -= 0.25;
      energy -= 0.05;
    }
    energy = clamp01(energy);
    curiosity = clamp01(curiosity);
    playfulness = clamp01(playfulness);
  };

  // выбор, чем заняться: вес каждого занятия зависит от характера
  brain.idleChooser = () => {
    if (ctx.game.active || brain.quiet || brain.mood < 0.3) return false;
    if (performance.now() - lastActivity < ACTIVITY_GAP_MS) return false;
    const code = app === 'code' ? 2 : 1;
    // характер задаёт желание, привычки — то, что вам нравится в это время суток
    const h = (a: 'tinker' | 'mug' | 'find' | 'yoyo') => ctx.habits.factor(a);
    // проект ждёт работы — в мастерскую тянет сильнее; не хватает деталей — тянет искать
    const project = workshop.ready() ? 1.6 : 1;
    const seek = workshop.wanted().length ? 1.5 : 1;
    const gadget = (id: 'radio' | 'telescope' | 'rocket', w: number) => (workshop.built(id) ? w : 0);
    const options: [Activity | null, number][] = [
      ['tinker', curiosity * energy * code * h('tinker') * project],
      ['radio', gadget('radio', playfulness * 0.5)],
      ['telescope', gadget('telescope', curiosity * 0.5)],
      ['rocket', gadget('rocket', 0.08)],
      ['find', curiosity * 0.7 * h('find') * (0.5 + ctx.trait('curiosity')) * seek],
      ['yoyo', playfulness * energy * h('yoyo') * (0.5 + ctx.trait('mischief'))],
      ['mug', (1 - energy) * 0.7 * h('mug')],
      // как раньше: мысли, муха, пинг-понг
      [null, 0.9],
    ];
    const total = options.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    for (const [a, w] of options) {
      r -= w;
      if (r <= 0) {
        if (!a) return false;
        start(a);
        return true;
      }
    }
    return false;
  };

  // медленный дрейф: бодрость — к времени суток, любопытство растёт от скуки,
  // игривость — к своему обычному уровню (выше с дружбой и хорошим настроением)
  const drift = window.setInterval(() => {
    energy += (ENERGY_BY_PART[dayPart()] - energy) * 0.08;
    // любознательный скучает быстрее; озорной от природы игривее
    curiosity = clamp01(curiosity + 0.03 * (0.5 + ctx.trait('curiosity')));
    const base = 0.3 + 0.4 * ctx.bond.level + 0.2 * (brain.mood - 0.5) + 0.3 * (ctx.trait('mischief') - 0.5);
    playfulness += (base - playfulness) * 0.05;
  }, 30_000);

  const offForeground = listen<{ app: string }>('foreground', ({ payload }) => (app = payload.app));

  if (import.meta.env.DEV) {
    Object.assign(window, {
      mimiLife: {
        start,
        traits: () => ({ energy, curiosity, playfulness, app }),
      },
    });
  }

  return {
    nudge(kind) {
      if (kind === 'played') {
        playfulness -= 0.2;
        energy -= 0.1;
      } else if (kind === 'petted') {
        playfulness += 0.05;
      } else {
        // трясли — осторожнее и меньше хочется играть
        curiosity -= 0.2;
        playfulness -= 0.2;
      }
      energy = clamp01(energy);
      curiosity = clamp01(curiosity);
      playfulness = clamp01(playfulness);
    },
    dispose() {
      brain.idleChooser = null;
      clearInterval(drift);
      timers.forEach(clearTimeout);
      void offForeground.then((un) => un());
    },
  };
}
