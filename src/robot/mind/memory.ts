// Память дня: что сегодня случилось с Mimi. Хранится только сырой журнал событий —
// текст дневника пишется при чтении, поэтому он всегда на текущем языке.
// Ничего о содержимом ваших окон и клавиш здесь нет: только события самого Mimi.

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
  | 'welcome';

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

  note(kind: MemoryKind, n = 1) {
    this.rollover();
    this.day.counts[kind] = (this.day.counts[kind] ?? 0) + n;
    this.dirty = true;
  }

  find(f: FindNote) {
    this.rollover();
    this.day.finds.push(f);
    this.note('find');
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
