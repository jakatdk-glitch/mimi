import type { EmotionName, ReactionName, SceneName } from './emotions';
import type { SceneData } from './scenes';

// Чем выше число, тем важнее эмоция. Короткие реакции (trigger) и длительные
// состояния (condition) соревнуются по приоритету; при равенстве побеждает
// более свежая реакция.
export const PRIORITY: Record<EmotionName, number> = {
  idle: 0,
  sleep: 1,
  sleepy: 1,
  thinking: 2,
  curious: 2,
  dance: 3,
  happy: 4,
  love: 4,
  sad: 4,
  proud: 4,
  shy: 4,
  confused: 4,
  surprised: 5,
  annoyed: 5,
  angry: 6,
  scared: 6,
  dizzy: 7,
};

const FORCE_PRIORITY = 100;
const DEEP_SLEEP_AFTER_MS = 45_000;

interface FollowUp {
  emotion: EmotionName;
  ms: number;
  intensity?: number;
}

interface Transient {
  emotion: EmotionName;
  until: number;
  prio: number;
  seq: number;
  intensity: number;
  then?: FollowUp;
}

export interface TriggerOptions {
  force?: boolean;
  /** ~0.5 слабо, 1 обычно, 1.5+ сильно */
  intensity?: number;
  /** что показать, когда эта эмоция естественно закончится */
  then?: FollowUp;
}

type Listener = (next: EmotionName, prev: EmotionName, intensity: number) => void;
type ReactListener = (r: ReactionName, intensity: number) => void;
type SceneListener = (s: SceneName, data: SceneData) => void;

const AMBIENT: SceneName[] = ['fly', 'pingpong', 'sneeze'];
/** что можно показать в тихом режиме */
const QUIET_SCENES: SceneName[] = ['score', 'popcorn'];

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Brain {
  /** настроение 0..1: растёт от ласки, падает от тряски и скуки */
  mood = 0.6;
  sleepAfterMs = 3 * 60_000;
  /** можно ли злиться (как переключатель злости у настоящего Eilik) */
  allowAnger = true;
  /** к какому настроению оно само возвращается (растёт с привязанностью) */
  moodBase = 0.5;
  /** множитель времени до сна: вечером и ночью засыпает быстрее, утром — позже */
  sleepFactor = 1;
  /** тихий режим (фокус, кино): никаких своих мыслей и сценок, кроме разрешённых */
  quiet = false;
  /** характер выбирает своё занятие вместо обычных мыслей; true — выбрал */
  idleChooser: (() => boolean) | null = null;

  private transients: Transient[] = [];
  private conditions = new Map<string, { emotion: EmotionName; intensity: number }>();
  private current: EmotionName = 'idle';
  private lulledUntil = 0;
  /** «примерка» из меню: лицо показывает отношение к пункту под курсором */
  private preview: EmotionName | null = null;
  /** текущая смена эмоции вызвана примеркой: без звуков и сценок */
  previewChange = false;
  private currentIntensity = 1;
  private listeners = new Set<Listener>();
  private reactListeners = new Set<ReactListener>();
  private sceneListeners = new Set<SceneListener>();
  private lastActivity = performance.now();
  private nextIdleThought = performance.now() + rand(8000, 16000);
  private seq = 0;
  private dnd = false;
  private timer: number;

  constructor() {
    this.timer = window.setInterval(() => this.tick(), 100);
  }

  dispose() {
    clearInterval(this.timer);
    this.listeners.clear();
    this.reactListeners.clear();
    this.sceneListeners.clear();
  }

  get emotion() {
    return this.current;
  }

  get intensity() {
    return this.currentIntensity;
  }

  onChange(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onReact(fn: ReactListener) {
    this.reactListeners.add(fn);
    return () => this.reactListeners.delete(fn);
  }

  onScene(fn: SceneListener) {
    this.sceneListeners.add(fn);
    return () => this.sceneListeners.delete(fn);
  }

  /** сценка «экрана-театра» (взрыв, муха, конфетти…) */
  scene(name: SceneName, data: SceneData = {}) {
    if (this.dnd) return;
    if (this.quiet && !QUIET_SCENES.includes(name)) return;
    for (const fn of this.sceneListeners) fn(name, data);
  }

  /** короткая эмоция на событие; по таймауту возврат к базовому состоянию */
  trigger(emotion: EmotionName, ms: number, opts: TriggerOptions = {}) {
    if (this.dnd && !opts.force) return;
    if (emotion === 'angry' && !this.allowAnger && !opts.force) emotion = 'annoyed';
    const now = performance.now();
    const prio = opts.force ? FORCE_PRIORITY : PRIORITY[emotion];
    const intensity = opts.intensity ?? 1;
    const same = this.transients.find((t) => t.emotion === emotion && t.prio === prio);
    if (same) {
      same.until = Math.max(same.until, now + ms);
      same.intensity = Math.max(same.intensity, intensity);
      if (opts.then) same.then = opts.then;
    } else {
      this.transients.push({ emotion, until: now + ms, prio, seq: ++this.seq, intensity, then: opts.then });
    }
    this.evaluate();
  }

  /** короткая реакция-сценка поверх текущей эмоции (не меняет состояние) */
  react(r: ReactionName, intensity = 1) {
    if (this.dnd) return;
    for (const fn of this.reactListeners) fn(r, intensity);
  }

  /** длительное состояние (музыка играет, курсор рядом, висим над краем…) */
  setCondition(key: string, emotion: EmotionName | null, intensity = 1) {
    const cur = this.conditions.get(key);
    if (emotion) {
      if (cur && cur.emotion === emotion && cur.intensity === intensity) return;
      this.conditions.set(key, { emotion, intensity });
    } else {
      if (!cur) return;
      this.conditions.delete(key);
    }
    this.evaluate();
  }

  /**
   * пользователь что-то делает рядом с роботом: сбрасывает таймер сна.
   * Убаюканного (lull) будит только wake = true — клик по нему; курсор и печать — нет.
   */
  activity(wake = false) {
    if (this.dnd) return;
    if (this.conditions.has('lullaby')) {
      if (!wake) return;
      this.conditions.delete('lullaby');
      this.react('startled');
    }
    this.lastActivity = performance.now();
    const tired = this.conditions.get('tired');
    if (tired) {
      this.conditions.delete('tired');
      // разбудили из глубокого сна — вздрагивает
      if (tired.emotion === 'sleep') this.react('startled');
      this.evaluate();
    }
  }

  /** есть ли такое длительное состояние (например, притворяется спящим) */
  hasCondition(key: string) {
    return this.conditions.has(key);
  }

  get asleep() {
    return this.conditions.get('tired')?.emotion === 'sleep' || this.conditions.has('lullaby');
  }

  /** убаюкали жестом: спит ms, и разбудить его может только клик */
  lull(ms: number) {
    this.conditions.set('lullaby', { emotion: 'sleep', intensity: 1 });
    this.lulledUntil = performance.now() + ms;
    this.evaluate();
  }

  get lulled() {
    return this.conditions.has('lullaby');
  }

  adjustMood(delta: number) {
    this.mood = Math.max(0, Math.min(1, this.mood + delta));
  }

  /** меню: навели на пункт — примерить эмоцию; null — вернуться к своей */
  setPreview(emotion: EmotionName | null) {
    if (this.preview === emotion) return;
    this.preview = emotion;
    this.previewChange = true;
    this.evaluate();
    this.previewChange = false;
  }

  setDnd(on: boolean) {
    if (this.dnd === on) return;
    this.dnd = on;
    if (on) this.transients = this.transients.filter((t) => t.prio === FORCE_PRIORITY);
    else this.lastActivity = performance.now();
    this.evaluate();
  }

  private tick() {
    const now = performance.now();
    const expired = this.transients.filter((t) => t.until <= now);
    let dirty = expired.length > 0;
    this.transients = this.transients.filter((t) => t.until > now);
    // цепочки: например, после головокружения — немного замешательства
    for (const t of expired) {
      if (t.then && !this.dnd) {
        this.transients.push({
          emotion: t.then.emotion,
          until: now + t.then.ms,
          prio: PRIORITY[t.then.emotion],
          seq: ++this.seq,
          intensity: t.then.intensity ?? 1,
        });
      }
    }

    // скука медленно тянет настроение к обычному (с привязанностью оно выше)
    this.mood += (this.moodBase - this.mood) * 0.0004;

    // убаюканный сам просыпается через заданное время — дальше как обычно
    if (this.conditions.has('lullaby') && now > this.lulledUntil) {
      this.conditions.delete('lullaby');
      this.lastActivity = now;
      dirty = true;
    }

    // засыпание при долгом отсутствии активности
    const idleFor = now - this.lastActivity;
    const sleepAfter = this.sleepAfterMs * this.sleepFactor;
    const tired: EmotionName | null =
      idleFor > sleepAfter + DEEP_SLEEP_AFTER_MS ? 'sleep' : idleFor > sleepAfter ? 'sleepy' : null;
    if ((this.conditions.get('tired')?.emotion ?? null) !== tired) {
      if (tired) this.conditions.set('tired', { emotion: tired, intensity: 1 });
      else this.conditions.delete('tired');
      dirty = true;
    }

    // настроение влияет на то, чем робот занят, пока ничего не происходит
    if (this.current === 'idle' && !this.quiet && now >= this.nextIdleThought) {
      this.nextIdleThought = now + rand(10_000, 24_000);
      if (this.idleChooser?.()) return;
      const r = Math.random();
      // робот развлекает себя сам: муха, пинг-понг, чих
      const amuse = () => this.scene(AMBIENT[Math.floor(Math.random() * AMBIENT.length)]);
      if (this.mood > 0.75) {
        if (r < 0.35) this.trigger('happy', 1600, { intensity: 0.6 });
        else if (r < 0.5) this.trigger('proud', 2200);
        else if (r < 0.85) amuse();
      } else if (this.mood < 0.3) {
        if (r < 0.7) {
          this.trigger('sad', 5000);
          this.scene('raincloud');
        }
      } else if (r < 0.25) {
        this.trigger('thinking', 3500);
      } else if (r < 0.37) {
        this.trigger('curious', 1500);
      } else if (r < 0.45) {
        this.trigger('confused', 1800);
      } else if (r < 0.8) {
        amuse();
      }
    }

    if (dirty) this.evaluate();
  }

  private evaluate() {
    let best: EmotionName = 'idle';
    let bestIntensity = 1;
    let bestPrio = -1;
    let bestSeq = -1;
    for (const [, c] of this.conditions) {
      const p = PRIORITY[c.emotion];
      if (p > bestPrio) {
        best = c.emotion;
        bestIntensity = c.intensity;
        bestPrio = p;
        bestSeq = 0;
      }
    }
    for (const t of this.transients) {
      if (t.prio > bestPrio || (t.prio === bestPrio && t.seq > bestSeq)) {
        best = t.emotion;
        bestIntensity = t.intensity;
        bestPrio = t.prio;
        bestSeq = t.seq;
      }
    }
    if (this.dnd && bestPrio < FORCE_PRIORITY) {
      best = 'sleep';
      bestIntensity = 1;
    } else if (this.preview) {
      best = this.preview;
      bestIntensity = 0.9;
    }

    if (best !== this.current || Math.abs(bestIntensity - this.currentIntensity) >= 0.3) {
      const prev = this.current;
      this.current = best;
      this.currentIntensity = bestIntensity;
      for (const fn of this.listeners) fn(best, prev, bestIntensity);
    }
  }
}
