import { listen } from '@tauri-apps/api/event';
import { fullMoonNight } from '../mind/sky';
import { isMimiBirthday } from '../mind/temperament';
import type { RobotContext } from '../types';

/** столько секунд без ввода — человек «ушёл» */
const AWAY_S = 10 * 60;
/** ночью «пора спать» не чаще раза в столько */
const BEDTIME_EVERY_MS = 20 * 60_000;
/** за каждые столько минут рядом — немного привязанности */
const TOGETHER_MS = 10 * 60_000;
const LAST_SEEN_KEY = 'mimi.lastSeen';

export type DayPart = 'morning' | 'day' | 'evening' | 'night';

export function dayPart(h = new Date().getHours()): DayPart {
  if (h >= 6 && h < 11) return 'morning';
  if (h >= 11 && h < 18) return 'day';
  if (h >= 18 && h < 23) return 'evening';
  return 'night';
}

/** утром бодрый и засыпает нескоро, вечером и ночью — быстрее */
const SLEEP_FACTOR: Record<DayPart, number> = { morning: 1.4, day: 1, evening: 0.75, night: 0.5 };

const H = 60 * 60_000;

/**
 * Распорядок дня: бодрость по времени суток, ночью намекает, что пора спать,
 * радуется, когда вы вернулись после долгого отсутствия (тем сильнее, чем дольше вас не было
 * и чем крепче дружба). Отсутствие — это время без ввода; что именно вы делали, не важно.
 */
export function setupRoutine(ctx: RobotContext): () => void {
  const { brain, renderer } = ctx;
  let idle = 0;
  let awaySince = 0;
  let lastBedtime = 0;
  let together = 0;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const welcomeBack = (awayMs: number) => {
    brain.activity();
    const firstToday = ctx.bond.touchDay();
    const love = ctx.bond.level;
    const greet = () => {
      brain.react('greeting');
      ctx.say(isMimiBirthday(ctx.temperament) && firstToday ? 'mimiBirthday' : awayMs > H ? 'welcomeLong' : 'welcome');
      // новый день — новая страничка дневника
      if (ctx.memory.takeNewPage()) later(7000, () => ctx.say('diary'));
      if (awayMs > 4 * H) {
        brain.trigger('happy', 3000, { intensity: 1.5, then: love > 0.3 ? { emotion: 'love', ms: 1800 } : undefined });
        if (love > 0.3) brain.scene('confetti');
      } else if (awayMs > H) {
        brain.trigger('happy', 2500, { intensity: 1.3, then: love > 0.5 ? { emotion: 'love', ms: 1500 } : undefined });
      } else {
        brain.trigger('happy', 1800, { intensity: 0.9 + 0.4 * love });
      }
    };
    // первая встреча за утро — сначала потягивается
    if (firstToday && dayPart() === 'morning') {
      brain.scene('yawn');
      later(2800, () => {
        greet();
        ctx.say('morning');
      });
    } else {
      greet();
    }
  };

  const tick = () => {
    const now = Date.now();
    const part = dayPart();
    // в полнолуние вечером и ночью засиживается допоздна
    brain.sleepFactor = SLEEP_FACTOR[part] * ((part === 'evening' || part === 'night') && fullMoonNight() ? 1.6 : 1);
    try {
      localStorage.setItem(LAST_SEEN_KEY, String(now));
    } catch {
      // без хранилища просто не узнаем, сколько нас не было между запусками
    }

    const active = idle < 60;
    ctx.memory.tick(active && !document.hidden, brain.mood, awaySince ? (now - awaySince) / 60_000 : 0);
    if (brain.emotion === 'dance') ctx.memory.note('dance', 0.5);
    // время вместе: человек за компьютером, робот на экране
    if (active && !document.hidden) {
      together += 30_000;
      if (together >= TOGETHER_MS) {
        together = 0;
        ctx.bond.add(1);
      }
    }

    // глубокая ночь, а человек всё сидит — зевает и показывает луну
    const h = new Date().getHours();
    if (h >= 1 && h < 5 && active && !brain.asleep && !brain.quiet && !ctx.game.active && now - lastBedtime > BEDTIME_EVERY_MS) {
      lastBedtime = now;
      brain.scene('bedtime');
      later(3600, () => ctx.say('bedtime'));
    }

    // с крепкой дружбой иногда просто радостно на вас поглядывает
    if (brain.emotion === 'idle' && !brain.quiet && Math.random() < 0.04 * ctx.bond.level) {
      brain.trigger('happy', 1400, { intensity: 0.5 });
      renderer.emitParticle('heart');
    }
  };

  // запуск после долгого перерыва — тоже «вернулись»
  let lastSeen = 0;
  try {
    lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY)) || 0;
  } catch {
    lastSeen = 0;
  }
  if (lastSeen && Date.now() - lastSeen > H) later(2600, () => welcomeBack(Date.now() - lastSeen));
  else
    later(2600, () => {
      const first = ctx.bond.touchDay();
      ctx.say(isMimiBirthday(ctx.temperament) && first ? 'mimiBirthday' : 'welcome');
      if (ctx.memory.takeNewPage()) later(7000, () => ctx.say('diary'));
    });

  tick();
  const interval = window.setInterval(tick, 30_000);

  const off = listen<{ idle: number }>('system-stats', ({ payload }) => {
    idle = payload.idle;
    const now = Date.now();
    if (idle >= AWAY_S) {
      if (!awaySince) awaySince = now - idle * 1000;
    } else if (awaySince && idle < 10) {
      const away = now - awaySince;
      awaySince = 0;
      ctx.memory.note('welcome');
      ctx.memory.tick(true, brain.mood, away / 60_000);
      welcomeBack(away);
    }
  });

  return () => {
    clearInterval(interval);
    timers.forEach(clearTimeout);
    void off.then((un) => un());
  };
}
