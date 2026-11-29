// Зима в уголке Mimi: снеговик, которого он лепит по одной части в день, и сугроб.
// Общее для окна робота (решает, когда лепить) и окна уголка (рисует).

export interface WinterState {
  /** зима, к которой относится снеговик: год её декабря */
  season: number;
  /** сколько частей готово: 1 — нижний ком, 2 — средний, 3 — голова, 4 — лицо, 5 — шляпа, шарф, руки */
  parts: number;
  /** когда лепил последний раз, «ГГГГ-ММ-ДД» */
  lastBuilt: string;
  /** где стоит уголок: левый верхний угол окна и его сторона, физические пиксели */
  x: number;
  y: number;
  size: number;
  /** глубина сугроба 0..1: растёт от снегопадов и с каждым зимним днём */
  snow: number;
  /** последний зимний день, когда сугроб подрос сам */
  lastSnowDay: string;
}

export const SNOWMAN_PARTS = 5;
const KEY = 'mimi.winter';

export function loadWinter(): WinterState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as WinterState;
  } catch {
    // повреждённые данные — снеговик слепится заново
  }
  return null;
}

export function saveWinter(s: WinterState | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // без хранилища снеговик проживёт до перезапуска
  }
}

/** зима в северном полушарии: декабрь, январь, февраль; сезон — год декабря */
export function winterSeason(d = new Date()): number | null {
  const m = d.getMonth() + 1;
  if (m === 12) return d.getFullYear();
  if (m === 1 || m === 2) return d.getFullYear() - 1;
  return null;
}
