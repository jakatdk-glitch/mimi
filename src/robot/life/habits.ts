// Привычки: Mimi учится, что вам нравится. После своего занятия он 20 секунд смотрит,
// как вы отреагировали: погладили, кликнули, начали игру — плюс; потрясли, затыкали до злости,
// спрятали — минус. Учится отдельно для утра, дня, вечера и ночи, медленно и без крайностей.
// Всё хранится только локально.

import { dayPart, type DayPart } from './routine';

export type HabitAction = 'tinker' | 'mug' | 'yoyo' | 'find' | 'stroll' | 'climb' | 'peek' | 'prank';
export type Feedback = 'petted' | 'clicked' | 'gameStarted' | 'shaken' | 'annoyed' | 'hidden';

export const HABIT_ACTIONS: HabitAction[] = ['tinker', 'mug', 'yoyo', 'find', 'stroll', 'climb', 'peek', 'prank'];
const PARTS: DayPart[] = ['morning', 'day', 'evening', 'night'];

const KEY = 'mimi.habits';
/** сколько секунд после занятия реакция считается ответом на него */
const WINDOW_MS = 20_000;
/** скорость обучения: привычки меняются за недели, а не за минуты */
const RATE = 0.12;

const REWARD: Record<Feedback, number> = {
  petted: 1,
  gameStarted: 1,
  clicked: 0.4,
  shaken: -1,
  annoyed: -1,
  hidden: -1,
};

type Scores = Record<DayPart, Partial<Record<HabitAction, number>>>;

export function loadHabits(): Scores {
  const empty: Scores = { morning: {}, day: {}, evening: {}, night: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty, ...JSON.parse(raw) };
  } catch {
    // повреждённые данные — учимся заново
  }
  return empty;
}

export function forgetHabits() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // нечего стирать
  }
}

/** что больше всего нравится в каждое время суток (для окна настроек); только заметные привычки */
export function favorites(s: Scores = loadHabits()): Partial<Record<DayPart, HabitAction>> {
  const out: Partial<Record<DayPart, HabitAction>> = {};
  for (const p of PARTS) {
    let best: HabitAction | null = null;
    let bestScore = 0.15;
    for (const a of HABIT_ACTIONS) {
      const v = s[p][a] ?? 0;
      if (v > bestScore) {
        bestScore = v;
        best = a;
      }
    }
    if (best) out[p] = best;
  }
  return out;
}

export class Habits {
  private scores = loadHabits();
  private last: { action: HabitAction; part: DayPart; at: number; rewarded: number } | null = null;

  /** множитель веса занятия сейчас: от ~0.5 (не нравится) до ~2 (очень нравится) */
  factor(a: HabitAction): number {
    const v = this.scores[dayPart()][a] ?? 0;
    return Math.exp(0.7 * v);
  }

  /** Mimi занялся своим делом — ждём реакции */
  note(action: HabitAction) {
    this.last = { action, part: dayPart(), at: performance.now(), rewarded: 0 };
  }

  feedback(f: Feedback) {
    const l = this.last;
    if (!l || performance.now() - l.at > WINDOW_MS) return;
    // за одно занятие учимся не больше двух раз: десять кликов подряд — не десять похвал
    if (l.rewarded >= 2) return;
    l.rewarded++;
    const part = this.scores[l.part];
    const v = part[l.action] ?? 0;
    // плавно к награде; оценка остаётся в пределах -1..1
    part[l.action] = Math.max(-1, Math.min(1, v + RATE * (REWARD[f] - v)));
    this.save();
  }

  reload() {
    this.scores = loadHabits();
    this.last = null;
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.scores));
    } catch {
      // без хранилища привычки живут до перезапуска
    }
  }
}
