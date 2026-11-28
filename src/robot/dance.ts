// Танец: «часы бита» и набор движений, которые считаются от фазы бита.
// Отдельные удары музыки только подстраивают темп и фазу часов, поэтому
// движения остаются ровными, даже если детектор бита ошибается.

const TAU = Math.PI * 2;
const MIN_PERIOD = 60_000 / 180; // 180 BPM
const MAX_PERIOD = 60_000 / 80; // 80 BPM
const DEFAULT_BPM = 112;
/** сколько последних ударов участвует в оценке темпа */
const HISTORY_MS = 6000;
const MAX_ONSETS = 32;
/** допуск попадания интервала в кратное периоду, в долях периода */
const FIT_SIGMA = 0.06;
/** после такой паузы следующий удар считается началом новой музыки */
const RESYNC_AFTER_MS = 2500;

export class BeatClock {
  private period = 60_000 / DEFAULT_BPM;
  private anchorTime = performance.now();
  private anchorBeat = 0;
  /** коррекция фазы применяется плавно, чтобы не было рывков */
  private corr = 0;
  private corrTarget = 0;
  private onsets: number[] = [];
  /** экспоненциально взвешенная сумма векторов фазовой ошибки */
  private phaseX = 0;
  private phaseY = 0;

  get bpm() {
    return 60_000 / this.period;
  }

  private raw(now: number) {
    return this.anchorBeat + (now - this.anchorTime) / this.period;
  }

  /** непрерывная позиция в битах: целые числа = доли такта */
  pos(now: number) {
    return this.raw(now) + this.corr;
  }

  update(dt: number) {
    this.corr += (this.corrTarget - this.corr) * (1 - Math.exp(-6 * dt));
  }

  /** смена темпа без скачка фазы */
  private setPeriod(now: number, period: number) {
    this.anchorBeat = this.raw(now);
    this.anchorTime = now;
    this.period = Math.max(MIN_PERIOD, Math.min(MAX_PERIOD, period));
  }

  /**
   * Темп по гистограмме всех попарных интервалов: у настоящего периода больше всего
   * интервалов, кратных ему. Это устойчиво к пропущенным и лишним (на восьмых) ударам,
   * которые сбивают оценку по соседним интервалам.
   */
  private estimatePeriod(): number | null {
    const o = this.onsets;
    if (o.length < 4) return null;
    let best: number | null = null;
    let bestScore = 0;
    for (let p = MIN_PERIOD; p <= MAX_PERIOD; p += 3) {
      let score = 0;
      for (let i = 0; i < o.length; i++) {
        for (let j = i + 1; j < o.length; j++) {
          const r = (o[j] - o[i]) / p;
          if (r < 0.75) continue;
          if (r > 8.5) break;
          const k = Math.round(r);
          const f = (r - k) / FIT_SIGMA;
          score += Math.exp(-0.5 * f * f) / Math.sqrt(k);
        }
      }
      // лёгкое предпочтение текущему темпу против дрожания оценки
      const near = (p - this.period) / (0.04 * this.period);
      score *= 1 + 0.1 * Math.exp(-near * near);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  /** обнаружен удар (бас, щелчок метронома) */
  onset(now: number) {
    const last = this.onsets[this.onsets.length - 1] ?? -Infinity;
    const resync = now - last > RESYNC_AFTER_MS;
    if (resync) {
      this.onsets = [];
      this.phaseX = this.phaseY = 0;
    }
    this.onsets.push(now);
    while (this.onsets.length > MAX_ONSETS || now - this.onsets[0] > HISTORY_MS) this.onsets.shift();

    const target = this.estimatePeriod();
    if (target) {
      const diff = Math.abs(target - this.period) / this.period;
      // сильно другой темп: переключаемся сразу, иначе мягко подтягиваемся
      if (diff > 0.08) {
        this.setPeriod(now, target);
        this.phaseX = this.phaseY = 0;
      } else {
        this.setPeriod(now, this.period + (target - this.period) * 0.3);
      }
    }

    // Фазовая автоподстройка по круговому среднему ошибок: удары должны приходиться
    // на целые доли. Если большинство ударов попадает между долями (противофаза),
    // среднее уходит к ±0.5 и фаза переворачивается; редкие лишние удары лишь
    // ослабляют вектор. Ошибка считается от целевой фазы, а не от сглаженной.
    const b = this.raw(now) + this.corrTarget;
    const a = TAU * (b - Math.round(b));
    this.phaseX = this.phaseX * 0.8 + Math.cos(a);
    this.phaseY = this.phaseY * 0.8 + Math.sin(a);
    const mean = Math.atan2(this.phaseY, this.phaseX) / TAU;
    const confidence = Math.min(1, Math.hypot(this.phaseX, this.phaseY) / 2.5);
    const shift = mean * (resync ? 1 : 0.15 + 0.35 * confidence);
    this.corrTarget -= shift;
    // накопленные ошибки измерены до сдвига: поворачиваем их вместе с фазой
    const r = -TAU * shift;
    [this.phaseX, this.phaseY] = [
      this.phaseX * Math.cos(r) - this.phaseY * Math.sin(r),
      this.phaseX * Math.sin(r) + this.phaseY * Math.cos(r),
    ];
  }
}


// ---------- хореография ----------

export interface DancePose {
  /** вертикальное смещение всего робота (минус = вверх) */
  y: number;
  /** боковой шаг */
  x: number;
  /** наклон корпуса, рад */
  lean: number;
  /** >0 сплющивание, <0 вытягивание */
  squash: number;
  headTilt: number;
  /** кивок головой (плюс = вниз) */
  headY: number;
  /** поворот головы -1..1 (псевдо-3D) */
  turn: number;
  /** подъём ручек, рад от опущенного положения */
  armL: number;
  armR: number;
  smileL: number;
  smileR: number;
  /** множитель высоты глаз (прищур на долю) */
  eyeH: number;
  gazeX: number;
}

export const NEUTRAL_POSE: DancePose = {
  y: 0,
  x: 0,
  lean: 0,
  squash: 0,
  headTilt: 0,
  headY: 0,
  turn: 0,
  armL: 0,
  armR: 0,
  smileL: 0.55,
  smileR: 0.55,
  eyeH: 1,
  gazeX: 0,
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
/** импульс в момент доли (p = 0 или 1), ширина в долях бита */
const bump = (p: number, w: number) => {
  const d = Math.min(p, 1 - p);
  return Math.exp(-((d / w) ** 2));
};
/** высота прыжка: 0 на долях, 1 посередине; короткий контакт с полом */
const air = (p: number) => Math.sin(Math.PI * p) ** 0.8;
/** вытягивание на взлёте */
const takeoff = (p: number) => (p < 0.35 ? Math.sin((p / 0.35) * Math.PI) : 0);
/** держится у крайних значений дольше, чем синус: «кукольный» шаг */
const dwell = (s: number) => Math.sign(s) * Math.abs(s) ** 0.6;

interface Move {
  name: string;
  label: string;
  pose(b: number): DancePose;
}

const MOVES: Move[] = [
  {
    name: 'hop',
    label: 'Прыжки',
    pose(b) {
      const p = b - Math.floor(b);
      const a = air(p);
      return {
        ...NEUTRAL_POSE,
        y: -8 * a,
        squash: bump(p, 0.07) - 0.55 * takeoff(p),
        headY: 2.5 * bump(p, 0.1),
        headTilt: 0.07 * Math.sin((Math.PI * b) / 2),
        armL: 0.35 + 0.8 * a,
        armR: 0.35 + 0.8 * a,
        smileL: 0.72,
        smileR: 0.72,
        eyeH: 1 - 0.18 * bump(p, 0.08),
      };
    },
  },
  {
    name: 'sway',
    label: 'Покачивания',
    pose(b) {
      const p = b - Math.floor(b);
      const s = dwell(Math.cos(Math.PI * b));
      const r = Math.max(0, s);
      const l = Math.max(0, -s);
      return {
        ...NEUTRAL_POSE,
        x: 8 * s,
        lean: 0.07 * s,
        y: -5 * Math.abs(Math.sin(Math.PI * b)) ** 0.8,
        squash: 0.7 * bump(p, 0.08),
        headTilt: -0.06 * s,
        armL: 0.3 + 1.0 * l,
        armR: 0.3 + 1.0 * r,
        smileL: 0.35 + 0.45 * l,
        smileR: 0.35 + 0.45 * r,
        gazeX: 7 * s,
      };
    },
  },
  {
    name: 'nod',
    label: 'Кивки',
    pose(b) {
      const i = Math.floor(b);
      const p = b - i;
      const dir = i % 2 ? 1 : -1;
      const tilt = -dir + 2 * dir * smooth(p / 0.3);
      // ручка вскидывается на долю и плавно опускается
      const flick = Math.min(1, p * 14) * Math.exp(-p * 3);
      return {
        ...NEUTRAL_POSE,
        y: -3 * air(p),
        squash: 0.4 * bump(p, 0.08),
        headY: 6 * bump(p, 0.12),
        headTilt: 0.1 * tilt,
        armL: 0.3 + (dir < 0 ? 1.2 * flick : 0),
        armR: 0.3 + (dir > 0 ? 1.2 * flick : 0),
        smileL: 0.5,
        smileR: 0.5,
        eyeH: 1 - 0.3 * bump(p, 0.1),
      };
    },
  },
  {
    name: 'turn',
    label: 'Повороты',
    pose(b) {
      const p = b - Math.floor(b);
      const dir = Math.floor(b / 2) % 2 ? 1 : -1;
      const turn = 0.85 * (-dir + 2 * dir * smooth((b % 2) / 0.55));
      return {
        ...NEUTRAL_POSE,
        y: -6 * air(p),
        squash: 0.7 * bump(p, 0.07) - 0.3 * takeoff(p),
        turn,
        lean: 0.035 * turn,
        armL: 0.3 + 1.1 * Math.max(0, -turn),
        armR: 0.3 + 1.1 * Math.max(0, turn),
        smileL: 0.5,
        smileR: 0.5,
        gazeX: 10 * turn,
      };
    },
  },
  {
    // ручки короткие и сидят под широкой головой, поэтому «вверх» их не видно;
    // зато хорошо читаются взмахи в стороны, как крылышками
    name: 'wings',
    label: 'Крылышки',
    pose(b) {
      const p = b - Math.floor(b);
      const w = Math.sin(TAU * b);
      // два взмаха за долю, верхняя точка — на доле и на восьмой
      const flap = Math.abs(Math.cos(TAU * b)) ** 1.5;
      return {
        ...NEUTRAL_POSE,
        x: 2.5 * w,
        lean: 0.035 * w,
        y: -6 * air(p),
        squash: 0.6 * bump(p, 0.08) - 0.3 * takeoff(p),
        headTilt: -0.05 * w,
        armL: 0.35 + 1.3 * flap,
        armR: 0.35 + 1.3 * flap,
        smileL: 0.82,
        smileR: 0.82,
        eyeH: 1 - 0.12 * bump(p, 0.08),
      };
    },
  },
];

/** список движений для раскадровки: имя, подпись, длина цикла в долях */
export const MOVE_LIST = MOVES.map((m) => ({ name: m.name, label: m.label, cycle: m.name === 'turn' ? 4 : 2 }));

export function movePose(name: string, b: number): DancePose {
  return (MOVES.find((m) => m.name === name) ?? MOVES[0]).pose(b);
}

const BLOCK_BEATS = 8;

function mix(a: DancePose, b: DancePose, t: number): DancePose {
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof DancePose)[]) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** Выбирает движение на каждые 8 долей и плавно переходит между ними за одну долю. */
export class Choreographer {
  private block = -1;
  private current = 0;
  private previous = 0;

  /** начать заново с прыжков (при входе в танец) */
  reset() {
    this.block = -1;
  }

  get moveLabel() {
    return MOVES[this.current].label;
  }

  pose(b: number): DancePose {
    // подстройка фазы может слегка откатить позицию назад: блок меняем только вперёд
    const block = Math.max(this.block, Math.floor(b / BLOCK_BEATS));
    if (block !== this.block) {
      if (this.block === -1) {
        this.current = 0;
        this.previous = 0;
      } else {
        this.previous = this.current;
        let next = this.current;
        while (next === this.current) next = Math.floor(Math.random() * MOVES.length);
        this.current = next;
      }
      this.block = block;
    }
    const into = b - block * BLOCK_BEATS;
    const now = MOVES[this.current].pose(b);
    if (this.previous === this.current || into >= 1) return now;
    return mix(MOVES[this.previous].pose(b), now, smooth(into));
  }
}
