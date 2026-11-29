// Врождённый темперамент: при первом запуске Mimi «рождается» со своим набором черт.
// Общий характер у всех один (см. docs/CHARACTER.md), а черты — свои; одна-две выражены ярко.

import { tr } from '../../i18n';

export type Trait = 'courage' | 'chattiness' | 'tidiness' | 'mischief' | 'curiosity' | 'warmth';

export const TRAITS: Trait[] = ['courage', 'chattiness', 'tidiness', 'mischief', 'curiosity', 'warmth'];

export interface Temperament {
  /** 0..1 по каждой черте; 0.5 — обычно */
  traits: Record<Trait, number>;
  /** день рождения Mimi — день первого запуска, «ГГГГ-ММ-ДД» */
  born: string;
}

const KEY = 'mimi.temperament';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** нормальное распределение (Бокс — Мюллер) */
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

function generate(): Temperament {
  const traits = {} as Record<Trait, number>;
  for (const t of TRAITS) traits[t] = clamp(0.5 + gauss() * 0.13, 0.25, 0.75);
  // одна-две черты — ярко: это и делает каждого Mimi узнаваемым
  const shuffled = [...TRAITS].sort(() => Math.random() - 0.5);
  traits[shuffled[0]] = Math.random() < 0.5 ? 0.8 + Math.random() * 0.15 : 0.05 + Math.random() * 0.15;
  if (Math.random() < 0.7) traits[shuffled[1]] = Math.random() < 0.6 ? 0.75 + Math.random() * 0.15 : 0.1 + Math.random() * 0.15;
  return { traits, born: today() };
}

/** только прочитать (для окна настроек: рождается Mimi только в окне робота) */
export function readTemperament(): Temperament | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Temperament) : null;
  } catch {
    return null;
  }
}

export function loadTemperament(): Temperament {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Temperament;
  } catch {
    // повреждённые данные — родится заново
  }
  const t = generate();
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    // без хранилища темперамент будет новым при каждом запуске — не страшно
  }
  return t;
}

const WORDS: Record<Trait, { high: [string, string]; low: [string, string] }> = {
  courage: { high: ['смелый', 'brave'], low: ['осторожный', 'cautious'] },
  chattiness: { high: ['болтливый', 'chatty'], low: ['молчаливый', 'quiet'] },
  tidiness: { high: ['аккуратный', 'neat'], low: ['немного растяпа', 'a bit clumsy'] },
  mischief: { high: ['озорной', 'mischievous'], low: ['серьёзный', 'serious'] },
  curiosity: { high: ['любознательный', 'curious'], low: ['домосед', 'a homebody'] },
  warmth: { high: ['ласковый', 'affectionate'], low: ['независимый', 'independent'] },
};

/** заметные черты словами, самые яркие первыми: «смелый, немного растяпа» */
export function describe(t: Temperament): string[] {
  return TRAITS.map((k) => ({ k, v: t.traits[k] }))
    .filter(({ v }) => Math.abs(v - 0.5) > 0.18)
    .sort((a, b) => Math.abs(b.v - 0.5) - Math.abs(a.v - 0.5))
    .map(({ k, v }) => tr(...(v > 0.5 ? WORDS[k].high : WORDS[k].low)));
}

/** сегодня день рождения Mimi (годовщина первого запуска, не в сам день появления) */
export function isMimiBirthday(t: Temperament, d = new Date()): boolean {
  const md = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return t.born.slice(5) === md && t.born !== today();
}

/** сколько дней Mimi живёт (0 — родился сегодня) */
export function ageDays(t: Temperament, d = new Date()): number {
  const born = new Date(`${t.born}T00:00:00`);
  const now = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((now.getTime() - born.getTime()) / 86_400_000));
}
