// Настоящее небо без интернета: фаза луны, звездопады и дни солнцестояний считаются
// формулами по часам компьютера. Местоположение не нужно; считаем, что ты в северном
// полушарии (растущая луна светится справа, в декабре — самый короткий день).

const DAY = 86_400_000;
/** средний лунный месяц, сутки */
export const SYNODIC = 29.530588853;
/** известное новолуние: 6 января 2000, 18:14 UTC. Погрешность средней фазы — до полусуток */
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** фаза 0..1: 0 — новолуние, 0.25 — первая четверть, 0.5 — полнолуние, 0.75 — последняя четверть */
export function moonPhase(d = new Date()): number {
  const cycles = (d.getTime() - KNOWN_NEW_MOON) / DAY / SYNODIC;
  return ((cycles % 1) + 1) % 1;
}

/** какая часть диска освещена, 0..1 */
export const moonLight = (phase: number) => (1 - Math.cos(2 * Math.PI * phase)) / 2;

export type MoonName = 'new' | 'waxingCrescent' | 'firstQuarter' | 'waxingGibbous' | 'full' | 'waningGibbous' | 'lastQuarter' | 'waningCrescent';

/** новолуние, полнолуние и четверти длятся около двух суток */
const EDGE = 1 / SYNODIC;

export function moonName(phase: number): MoonName {
  if (phase < EDGE || phase > 1 - EDGE) return 'new';
  if (phase < 0.25 - EDGE) return 'waxingCrescent';
  if (phase < 0.25 + EDGE) return 'firstQuarter';
  if (phase < 0.5 - EDGE) return 'waxingGibbous';
  if (phase < 0.5 + EDGE) return 'full';
  if (phase < 0.75 - EDGE) return 'waningGibbous';
  if (phase < 0.75 + EDGE) return 'lastQuarter';
  return 'waningCrescent';
}

export const MOON_NAMES: Record<MoonName, [string, string]> = {
  new: ['новолуние', 'new moon'],
  waxingCrescent: ['растущий месяц', 'waxing crescent'],
  firstQuarter: ['первая четверть', 'first quarter'],
  waxingGibbous: ['растущая луна', 'waxing gibbous'],
  full: ['полнолуние', 'full moon'],
  waningGibbous: ['убывающая луна', 'waning gibbous'],
  lastQuarter: ['последняя четверть', 'last quarter'],
  waningCrescent: ['убывающий месяц', 'waning crescent'],
};

/** сколько суток до ближайшего полнолуния (0 — сейчас) */
export const daysToFull = (d = new Date()) => (((0.5 - moonPhase(d)) % 1) + 1) % 1 * SYNODIC;

/** ночь считается по вечеру: в 3 часа ночи 14-го это ещё «ночь на 13-е» */
export function nightOf(d = new Date()): Date {
  const n = new Date(d);
  if (n.getHours() < 12) n.setDate(n.getDate() - 1);
  n.setHours(12, 0, 0, 0);
  return n;
}

export const nightKey = (d = new Date()) => {
  const n = nightOf(d);
  return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`;
};

/** полнолуние этой ночью: в полночь луна почти целая */
export function fullMoonNight(d = new Date()): boolean {
  const midnight = nightOf(d);
  midnight.setHours(24, 0, 0, 0);
  return moonName(moonPhase(midnight)) === 'full';
}

export interface Shower {
  id: string;
  ru: string;
  en: string;
  /** вечер пиковой ночи: месяц 1..12 и число */
  month: number;
  day: number;
}

/** главные звездопады северного неба; даты пиков почти не меняются год от года */
export const SHOWERS: Shower[] = [
  { id: 'quadrantids', ru: 'Квадрантиды', en: 'Quadrantids', month: 1, day: 3 },
  { id: 'lyrids', ru: 'Лириды', en: 'Lyrids', month: 4, day: 22 },
  { id: 'etaAquariids', ru: 'Эта-Аквариды', en: 'Eta Aquariids', month: 5, day: 5 },
  { id: 'perseids', ru: 'Персеиды', en: 'Perseids', month: 8, day: 12 },
  { id: 'orionids', ru: 'Ориониды', en: 'Orionids', month: 10, day: 21 },
  { id: 'leonids', ru: 'Леониды', en: 'Leonids', month: 11, day: 17 },
  { id: 'geminids', ru: 'Геминиды', en: 'Geminids', month: 12, day: 13 },
  { id: 'ursids', ru: 'Урсиды', en: 'Ursids', month: 12, day: 22 },
];

const peakOf = (s: Shower, year: number) => new Date(year, s.month - 1, s.day, 12);

/** звездопад этой ночью: пиковая ночь и по одной ночи до и после */
export function showerTonight(d = new Date()): Shower | null {
  const n = nightOf(d).getTime();
  const y = nightOf(d).getFullYear();
  for (const s of SHOWERS) {
    for (const year of [y - 1, y, y + 1]) {
      if (Math.abs(peakOf(s, year).getTime() - n) <= 1.5 * DAY) return s;
    }
  }
  return null;
}

/** ближайший звездопад (сегодня или позже) и дата его пиковой ночи */
export function nextShower(d = new Date()): { shower: Shower; date: Date } {
  const n = nightOf(d).getTime() - 1.5 * DAY;
  let best: { shower: Shower; date: Date } | null = null;
  for (const s of SHOWERS) {
    for (const year of [nightOf(d).getFullYear(), nightOf(d).getFullYear() + 1]) {
      const p = peakOf(s, year);
      if (p.getTime() >= n && (!best || p < best.date)) best = { shower: s, date: p };
    }
  }
  return best!;
}

export type SeasonDay = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * Равноденствия и солнцестояния по формулам Миуса (точность — минуты, для 2000–3000 гг.).
 * spring — день равен ночи, весна; summer — самый длинный день; autumn — снова равны;
 * winter — самый короткий день.
 */
function seasonMoment(year: number, k: 0 | 1 | 2 | 3): Date {
  const Y = (year - 2000) / 1000;
  const jde = [
    2451623.80984 + 365242.37404 * Y + 0.05169 * Y ** 2 - 0.00411 * Y ** 3 - 0.00057 * Y ** 4,
    2451716.56767 + 365241.62603 * Y + 0.00325 * Y ** 2 + 0.00888 * Y ** 3 - 0.0003 * Y ** 4,
    2451810.21715 + 365242.01767 * Y - 0.11575 * Y ** 2 + 0.00337 * Y ** 3 + 0.00078 * Y ** 4,
    2451900.05952 + 365242.74049 * Y - 0.06223 * Y ** 2 - 0.00823 * Y ** 3 + 0.00032 * Y ** 4,
  ][k];
  return new Date((jde - 2440587.5) * DAY);
}

const SEASONS: SeasonDay[] = ['spring', 'summer', 'autumn', 'winter'];

/** сегодня равноденствие или солнцестояние (по местному календарю) */
export function seasonDay(d = new Date()): SeasonDay | null {
  for (let k = 0; k < 4; k++) {
    const m = seasonMoment(d.getFullYear(), k as 0 | 1 | 2 | 3);
    if (m.getFullYear() === d.getFullYear() && m.getMonth() === d.getMonth() && m.getDate() === d.getDate()) return SEASONS[k];
  }
  return null;
}
