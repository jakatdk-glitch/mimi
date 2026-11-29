// Навыки растут с практикой: мастерство (реже «ой»), прыжки (реже не допрыгивает до окна),
// ловкость (быстрее бегает за курсором). Уровень 0..1 растёт быстро вначале и медленно потом.

export type Skill = 'craft' | 'jump' | 'agility';

const KEY = 'mimi.skills';
/** сколько практики нужно, чтобы дойти примерно до 63% */
const SCALE: Record<Skill, number> = { craft: 25, jump: 15, agility: 8 };

type Practice = Partial<Record<Skill, number>>;

function load(): Practice {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Practice;
  } catch {
    // повреждённые данные — учится заново
  }
  return {};
}

/** уровень навыка 0..1 (для окна настроек тоже) */
export function skillLevel(skill: Skill, p: Practice = load()): number {
  return 1 - Math.exp(-(p[skill] ?? 0) / SCALE[skill]);
}

export class Skills {
  private p = load();

  level(skill: Skill) {
    return skillLevel(skill, this.p);
  }

  practice(skill: Skill, amount = 1) {
    this.p[skill] = (this.p[skill] ?? 0) + amount;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.p));
    } catch {
      // без хранилища навык растёт до перезапуска
    }
  }
}
