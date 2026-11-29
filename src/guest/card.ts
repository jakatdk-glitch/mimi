// Открытка Mimi — маленький файл .mimi: как выглядит этот Mimi, какой у него характер
// и что он принесёт в подарок. Друг перетаскивает открытку на своего Mimi (или выбирает её
// в настройках) — и этот Mimi приходит к нему в гости. Без сети и без чужих данных:
// в открытке только то, что видно на экране, и необязательная подпись.

import { FINDS, loadCollection, type FindId } from '../robot/life/finds';
import { readTemperament, TRAITS, type Trait } from '../robot/mind/temperament';
import { loadProjects, PROJECT_ORDER, type ProjectId } from '../robot/mind/projects';
import { todayStr } from '../robot/mind/memory';
import { ACCESSORIES, SHELL_NAMES, type Accessory, type ShellName } from '../robot/skins';
import type { Settings } from '../settings/settings';

export interface MimiCard {
  kind: 'mimi-card';
  v: 1;
  /** у каждой открытки свой номер: так гость узнаётся в книге гостей */
  id: string;
  /** подпись отправителя, необязательная */
  from: string;
  shell: ShellName;
  eye: string;
  accessory: Accessory;
  /** день рождения этого Mimi */
  born: string;
  traits: Record<Trait, number>;
  /** что гость принесёт в подарок — одна из его находок */
  gift: FindId | null;
  /** что он уже построил */
  built: ProjectId[];
  /** когда открытку сделали */
  made: string;
}

const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 } as const;

/** открытка своего Mimi: внешность из настроек, характер, лучшая находка в подарок */
export function makeCard(s: Settings, from: string): MimiCard {
  const t = readTemperament();
  const counts = loadCollection().counts;
  const owned = (Object.keys(counts) as FindId[]).filter((id) => (counts[id] ?? 0) > 0 && FINDS[id]);
  // дарит самое ценное, но не единственную легендарную вещь — поделиться можно и редким
  owned.sort((a, b) => RARITY_RANK[FINDS[b].rarity] - RARITY_RANK[FINDS[a].rarity]);
  const gift = owned.find((id) => FINDS[id].rarity !== 'legendary' || (counts[id] ?? 0) > 1) ?? owned[0] ?? null;
  const built = (loadProjects().built ?? []).map((b) => b.id);
  return {
    kind: 'mimi-card',
    v: 1,
    id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    from: from.trim().slice(0, 24),
    shell: s.shell,
    eye: s.eyeColor,
    accessory: s.accessory === 'auto' ? 'none' : s.accessory,
    born: t?.born ?? todayStr(),
    traits: t?.traits ?? (Object.fromEntries(TRAITS.map((k) => [k, 0.5])) as Record<Trait, number>),
    gift,
    built,
    made: todayStr(),
  };
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** прочитать открытку; всё, что не похоже на открытку Mimi, отбрасывается */
export function parseCard(text: string): MimiCard | null {
  if (text.length > 64 * 1024) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || raw.kind !== 'mimi-card' || raw.v !== 1) return null;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const shell = SHELL_NAMES.includes(raw.shell as ShellName) ? (raw.shell as ShellName) : 'white';
  const eye = typeof raw.eye === 'string' && HEX.test(raw.eye) ? raw.eye : '#3ef0ff';
  const accessory = ACCESSORIES.includes(raw.accessory as Accessory) ? (raw.accessory as Accessory) : 'none';
  const traitsIn = (raw.traits ?? {}) as Record<string, unknown>;
  const traits = Object.fromEntries(
    TRAITS.map((k) => [k, typeof traitsIn[k] === 'number' ? Math.max(0, Math.min(1, traitsIn[k] as number)) : 0.5]),
  ) as Record<Trait, number>;
  const gift = typeof raw.gift === 'string' && raw.gift in FINDS ? (raw.gift as FindId) : null;
  const built = Array.isArray(raw.built) ? (raw.built.filter((b) => PROJECT_ORDER.includes(b as ProjectId)) as ProjectId[]) : [];
  const id = str(raw.id, 40).replace(/[^a-z0-9]/gi, '');
  if (!id) return null;
  return {
    kind: 'mimi-card',
    v: 1,
    id,
    // подпись показывается в облачке и в книге гостей — только видимые символы
    from: str(raw.from, 24).replace(/[\u0000-\u001f<>]/g, '').trim(),
    shell,
    eye,
    accessory,
    born: typeof raw.born === 'string' && DATE.test(raw.born) ? raw.born : todayStr(),
    traits,
    gift,
    built,
    made: typeof raw.made === 'string' && DATE.test(raw.made) ? raw.made : todayStr(),
  };
}

// ---------- книга гостей ----------

export interface GuestVisit {
  id: string;
  from: string;
  shell: ShellName;
  eye: string;
  date: string;
  gift: FindId | null;
}

const BOOK_KEY = 'mimi.guests';

export function loadGuestBook(): GuestVisit[] {
  try {
    return JSON.parse(localStorage.getItem(BOOK_KEY) ?? '[]') as GuestVisit[];
  } catch {
    return [];
  }
}

export function addGuestVisit(c: MimiCard) {
  const v: GuestVisit = { id: c.id, from: c.from, shell: c.shell, eye: c.eye, date: todayStr(), gift: c.gift };
  try {
    localStorage.setItem(BOOK_KEY, JSON.stringify([...loadGuestBook(), v].slice(-60)));
  } catch {
    // не страшно
  }
}

/** этот гость уже был сегодня — подарок второй раз не дарит */
export const visitedToday = (id: string) => loadGuestBook().some((v) => v.id === id && v.date === todayStr());
