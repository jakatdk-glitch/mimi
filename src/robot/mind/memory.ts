// Память дня: что сегодня случилось с Mimi. Хранится только сырой журнал событий —
// текст дневника пишется при чтении, поэтому он всегда на текущем языке.
// Ничего о содержимом ваших окон и клавиш здесь нет: только события самого Mimi.

import type { MoonName, SeasonDay } from './sky';

export type MemoryKind =
  | 'petted'
  | 'clicked'
  | 'shaken'
  | 'angry'
  | 'find'
  | 'tinkerOk'
  | 'tinkerOops'
  | 'fall'
  | 'climb'
  | 'dance'
  | 'focus'
  | 'popcorn'
  | 'ballKick'
  | 'welcome'
  /** вы вернули его на окно вскоре после падения */
  | 'rescued'
  /** вы бросили мячик, когда он выдохся */
  | 'ballHelp'
  /** его подняли мышью */
  | 'pickedUp'
  | 'projectWork'
  /** подошёл к краю экрана и испугался */
  | 'edge'
  /** пошалил: отскочил, сделал вид, что не видит, притворился спящим */
  | 'prank'
  /** потрогал курсор, пока думал, что это зверёк */
  | 'pokeCursor'
  /** погладил курсор, когда понял, что это ты */
  | 'patCursor'
  /** приходил двойник-голограмма (twinMet — в первый раз) */
  | 'twin'
  | 'twinMet'
  /** сидел тихо, пока шёл созвон */
  | 'call'
  /** сигналы снаружи: подключили диск, появился экран, пропал интернет, сфотографировали экран, очистили корзину */
  | 'usb'
  | 'monitor'
  | 'offline'
  | 'photo'
  | 'bin'
  /** зима: слепил часть снеговика, снеговик растаял, встретили Новый год */
  | 'snowman'
  | 'melt'
  | 'newYear'
  /** вспомнил хороший случай из прошлых дней */
  | 'recall'
  /** нарисовал тебя */
  | 'drawing'
  /** поздоровались секретным рукопожатием */
  | 'handshake'
  /** жесты курсором: закружили, убаюкали */
  | 'spun'
  | 'lulled'
  /** покормили файлом; среди еды было любимое */
  | 'fed'
  | 'fedFavorite'
  /** приходил гость — другой Mimi по открытке */
  | 'guest';

export interface FindNote {
  id: string;
  first: boolean;
  legendary: boolean;
}

export interface GameNote {
  game: 'hand' | 'chase' | 'ball';
  /** кто выиграл: ты, Mimi или без победителя */
  winner: 'you' | 'mimi' | 'none';
  score?: number;
}

export interface DayLog {
  /** «ГГГГ-ММ-ДД» */
  date: string;
  counts: Partial<Record<MemoryKind, number>>;
  finds: FindNote[];
  games: GameNote[];
  /** минут вместе (вы за компьютером, Mimi на экране) */
  together: number;
  /** были за компьютером глубокой ночью */
  lateNight: boolean;
  /** среднее настроение за день */
  moodSum: number;
  moodN: number;
  /** самое долгое отсутствие днём, минут */
  longestAway: number;
  /** когда вы впервые появились за день, минут от полуночи */
  firstSeen?: number;
  /** над каким проектом работал и что достроил */
  workedOn?: string;
  built?: string[];
  /** что понял о мире в этот день */
  discoveries?: string[];
  /** небо: какую луну видел, какой был звездопад, особый ли день */
  sky?: { moon?: MoonName; shower?: string; stray?: boolean; season?: SeasonDay };
  /** что снилось (сны из прожитого дня) */
  dreams?: string[];
  /** кто приходил в гости: подписи с открыток (пустая — без подписи) */
  guests?: string[];
}

const DAY_KEY = 'mimi.day';
const DIARY_KEY = 'mimi.diary';
const MAX_DAYS = 120;

export const todayStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const emptyDay = (date = todayStr()): DayLog => ({
  date,
  counts: {},
  finds: [],
  games: [],
  together: 0,
  lateNight: false,
  moodSum: 0,
  moodN: 0,
  longestAway: 0,
});

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // повреждённые данные
  }
  return fallback;
}

function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // без хранилища память живёт до перезапуска
  }
}

/** прошлые дни, новые в конце */
export const loadDiary = (): DayLog[] => read<DayLog[]>(DIARY_KEY, []);
/** текущий день (ещё пишется) */
export const loadToday = (): DayLog => read<DayLog>(DAY_KEY, emptyDay());

/** было ли в «содержательных» днях хоть что-то, о чём стоит написать */
const eventful = (d: DayLog) => d.together > 0 || Object.keys(d.counts).length > 0 || d.finds.length > 0 || d.games.length > 0;

export class DayMemory {
  private day: DayLog = loadToday();
  private dirty = false;
  private listeners = new Set<(kind: MemoryKind, data?: unknown) => void>();
  /** вчерашний день только что ушёл в дневник — можно похвастаться */
  private newPage = false;
  private timer = window.setInterval(() => this.flush(), 15_000);

  constructor() {
    this.rollover();
  }

  /** наступил новый день — вчерашний уходит в дневник */
  rollover(): boolean {
    const t = todayStr();
    if (this.day.date === t) return false;
    if (eventful(this.day)) {
      const diary = loadDiary().filter((d) => d.date !== this.day.date);
      diary.push(this.day);
      write(DIARY_KEY, diary.slice(-MAX_DAYS));
      this.newPage = true;
    }
    this.day = emptyDay(t);
    this.dirty = true;
    this.flush();
    return true;
  }

  /** появилась новая страница дневника (один раз) */
  takeNewPage(): boolean {
    const v = this.newPage;
    this.newPage = false;
    return v;
  }

  get today(): DayLog {
    return this.day;
  }

  /** подписка на события (для «разума»: эмоции с причинами, благодарность) */
  onEvent(fn: (kind: MemoryKind, data?: unknown) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private emit(kind: MemoryKind, data?: unknown) {
    for (const fn of this.listeners) fn(kind, data);
  }

  note(kind: MemoryKind, n = 1, data?: unknown) {
    this.rollover();
    this.day.counts[kind] = (this.day.counts[kind] ?? 0) + n;
    this.dirty = true;
    this.emit(kind, data);
  }

  find(f: FindNote) {
    this.rollover();
    this.day.finds.push(f);
    this.note('find', 1, f);
  }

  workedOn(project: string) {
    this.rollover();
    this.day.workedOn = project;
    this.note('projectWork');
  }

  discovered(id: string) {
    this.rollover();
    this.day.discoveries = [...(this.day.discoveries ?? []), id];
    this.dirty = true;
  }

  guest(from: string) {
    this.rollover();
    this.day.guests = [...(this.day.guests ?? []), from].slice(-10);
    this.dirty = true;
  }

  dreamt(kind: string) {
    this.rollover();
    if (this.day.dreams?.includes(kind)) return;
    this.day.dreams = [...(this.day.dreams ?? []), kind];
    this.dirty = true;
  }

  sky(patch: NonNullable<DayLog['sky']>) {
    this.rollover();
    this.day.sky = { ...this.day.sky, ...patch };
    this.dirty = true;
  }

  built(project: string) {
    this.rollover();
    this.day.built = [...(this.day.built ?? []), project];
    this.dirty = true;
  }

  game(g: GameNote) {
    this.rollover();
    this.day.games.push(g);
    this.dirty = true;
  }

  /** раз в полминуты: вместе ли мы, какое настроение, ночь ли */
  tick(active: boolean, mood: number, awayMin: number) {
    this.rollover();
    if (active) this.day.together += 0.5;
    if (active && this.day.firstSeen === undefined) {
      const d = new Date();
      this.day.firstSeen = d.getHours() * 60 + d.getMinutes();
    }
    const h = new Date().getHours();
    if (active && (h >= 23 || h < 4)) this.day.lateNight = true;
    this.day.moodSum += mood;
    this.day.moodN++;
    this.day.longestAway = Math.max(this.day.longestAway, awayMin);
    this.dirty = true;
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    write(DAY_KEY, this.day);
  }

  dispose() {
    clearInterval(this.timer);
    this.flush();
  }
}
