// Находки: робот иногда что-то находит на рабочем столе и складывает в коллекцию.
// Никаких заданий: просто редкие маленькие открытия.

export type FindId =
  | 'pebble'
  | 'leaf'
  | 'button'
  | 'bolt'
  | 'shell'
  | 'feather'
  | 'gear'
  | 'star'
  | 'crystal'
  | 'planet'
  | 'goldgear';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface FindDef {
  ru: string;
  /** винительный падеж: «нашёл шестерёнку» */
  ruAcc: string;
  en: string;
  emoji: string;
  rarity: Rarity;
  /** насколько часто попадается */
  weight: number;
}

export const FINDS: Record<FindId, FindDef> = {
  pebble: { ru: 'Камешек', ruAcc: 'камешек', en: 'Pebble', emoji: '🪨', rarity: 'common', weight: 20 },
  leaf: { ru: 'Листик', ruAcc: 'листик', en: 'Leaf', emoji: '🍃', rarity: 'common', weight: 16 },
  button: { ru: 'Пуговица', ruAcc: 'пуговицу', en: 'Button', emoji: '🔘', rarity: 'common', weight: 14 },
  bolt: { ru: 'Болтик', ruAcc: 'болтик', en: 'Bolt', emoji: '🔩', rarity: 'uncommon', weight: 10 },
  shell: { ru: 'Ракушка', ruAcc: 'ракушку', en: 'Shell', emoji: '🐚', rarity: 'uncommon', weight: 8 },
  feather: { ru: 'Пёрышко', ruAcc: 'пёрышко', en: 'Feather', emoji: '🪶', rarity: 'uncommon', weight: 8 },
  gear: { ru: 'Шестерёнка', ruAcc: 'шестерёнку', en: 'Gear', emoji: '⚙️', rarity: 'rare', weight: 5 },
  star: { ru: 'Звёздочка', ruAcc: 'звёздочку', en: 'Star', emoji: '⭐', rarity: 'rare', weight: 3 },
  crystal: { ru: 'Кристалл', ruAcc: 'кристалл', en: 'Crystal', emoji: '💎', rarity: 'rare', weight: 2.5 },
  planet: { ru: 'Крошечная планета', ruAcc: 'крошечную планету', en: 'Tiny planet', emoji: '🪐', rarity: 'legendary', weight: 1 },
  goldgear: { ru: 'Золотая шестерёнка', ruAcc: 'золотую шестерёнку', en: 'Golden gear', emoji: '🏅', rarity: 'legendary', weight: 0.5 },
};

export const FIND_IDS = Object.keys(FINDS) as FindId[];

const KEY = 'mimi.finds';

export interface Collection {
  /** сколько раз находил каждую вещь */
  counts: Partial<Record<FindId, number>>;
}

export function loadCollection(): Collection {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { counts: {}, ...JSON.parse(raw) };
  } catch {
    // повреждённые данные — коллекция начинается заново
  }
  return { counts: {} };
}

/** случайная находка с учётом редкости */
/** случайная находка с учётом редкости; wanted — то, что сейчас ищет специально (попадается чаще) */
export function rollFind(wanted: FindId[] = []): FindId {
  const w = (id: FindId) => FINDS[id].weight * (wanted.includes(id) ? 4 : 1);
  const total = FIND_IDS.reduce((s, id) => s + w(id), 0);
  let r = Math.random() * total;
  for (const id of FIND_IDS) {
    r -= w(id);
    if (r <= 0) return id;
  }
  return 'pebble';
}

/** положить находку в коллекцию; true — такой ещё не было */
export function addFind(id: FindId): boolean {
  const c = loadCollection();
  const first = !c.counts[id];
  c.counts[id] = (c.counts[id] ?? 0) + 1;
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // без хранилища коллекция не сохранится — не страшно
  }
  return first;
}
