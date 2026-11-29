// Привязанность: растёт, когда вы рядом, гладите и играете, и никогда не падает.
// Никаких «потребностей»: робот не голодает и не обижается, если его не замечать.

const KEY = 'mimi.bond';

interface BondData {
  points: number;
  /** сколько разных дней были вместе */
  days: number;
  /** последний такой день, «ГГГГ-ММ-ДД» */
  lastDay: string;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function load(): BondData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { points: 0, days: 1, lastDay: today(), ...JSON.parse(raw) };
  } catch {
    // повреждённые данные — начинаем знакомство заново
  }
  return { points: 0, days: 1, lastDay: today() };
}

/** 0..1: за пару недель обычного использования — около половины */
export const bondLevel = (points: number) => 1 - Math.exp(-points / 150);

/** для окна настроек: сердечки 0..5 и сколько дней вместе */
export function readBond() {
  const d = load();
  return { hearts: Math.round(bondLevel(d.points) * 5), days: d.days };
}

export class Bond {
  private d = load();

  get level() {
    return bondLevel(this.d.points);
  }

  add(points: number) {
    this.d.points += points;
    this.save();
  }

  /** отметить, что сегодня виделись; true — впервые за день */
  touchDay() {
    const t = today();
    if (this.d.lastDay === t) return false;
    this.d.lastDay = t;
    this.d.days++;
    this.d.points += 2;
    this.save();
    return true;
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.d));
    } catch {
      // без хранилища привязанность живёт до перезапуска
    }
  }
}
