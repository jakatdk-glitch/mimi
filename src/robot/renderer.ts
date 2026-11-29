import {
  EMOTIONS,
  bodyTarget,
  eyeTarget,
  type BodyMotion,
  type EmotionDef,
  type EmotionName,
  type EyeShape,
  AMBIENT_SCENES,
  type ParticleKind,
  type ReactionName,
  type SceneName,
} from './emotions';
import { noise } from './anim';
import { SCENES, type Scene, type SceneCtx, type SceneData, type SceneSound } from './scenes';
import { BeatClock, Choreographer, NEUTRAL_POSE, type DancePose } from './dance';
import { star } from './sceneKit';
import { drawFind } from './scenes4';
import { SHELLS, drawAccessory, type Accessory, type Shell, type ShellName } from './skins';
import {
  BEHAVIORS,
  ENTRIES,
  IDLE_MICRO,
  REACTION_CLIPS,
  type BodyOverlay,
  type Expression,
  type MouthKind,
  type Overlay,
} from './expressions';

// Всё рисуется в базовой системе координат 300x300 и масштабируется под окно.
export const BASE = 300;
const TAU = Math.PI * 2;

const HEAD = { x: 40, y: 26, w: 220, h: 182, r: 74 };
const FACE = { x: 58, y: 50, w: 184, h: 136, r: 54 };
const BODY = { x: 106, y: 196, w: 88, h: 84, r: 30 };
const NECK = { x: 150, y: 204 };
const EYE_POS = { left: { x: 113, y: 120 }, right: { x: 187, y: 120 } };
const FACE_CENTER = { x: 150, y: 118 };
/** линия «пола» в базовых координатах: на ней стоят ноги */
export const FLOOR_Y = 284;
/** масштаб робота внутри окна (запас сверху для прыжков) */
const ROBOT_SCALE = 0.9;
/** горизонтальные границы ступни (для проверки края экрана) */
export const FEET = { left: 150 + (BODY.x - 150) * ROBOT_SCALE, right: 150 + (BODY.x + BODY.w - 150) * ROBOT_SCALE };

type Side = 'left' | 'right';
export type HitZone = 'head' | 'body' | null;

/** поза ручек в мини-игре «угадай руку» (left/right — как видит пользователь) */
export interface HandsPose {
  /** подъём ручек, рад (добавляется к обычной позе) */
  armL: number;
  armR: number;
  /** ручки сжаты в кулачки */
  fists: boolean;
  /** в какой ручке видна звёздочка (0..1 — насколько она проявилась); find — показать находку вместо звёздочки */
  item: { side: Side; amount: number; find?: string } | null;
}

class Spring {
  v = 0;
  constructor(
    public x: number,
    private k = 220,
    private d = 22,
  ) {}
  step(target: number, dt: number): number {
    const a = this.k * (target - this.x) - this.d * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

type AnimEye = { [K in keyof EyeShape]: Spring };

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

const GLYPHS: Partial<Record<ParticleKind, string>> = { z: 'z', note: '♪', question: '?', exclaim: '!', dots: '…' };

interface ActiveExpr {
  expr: Expression;
  start: number;
  intensity: number;
  seed: number;
  kind: 'entry' | 'reaction' | 'micro';
  name?: string;
}

/** итог всех накладок за кадр: то, что применяется без пружин */
interface Effects {
  open: [number, number];
  glow: number;
  body: Required<BodyOverlay>;
  mouth: { kind: MouthKind; amount: number };
  blush: number;
  tears: number;
  still: number;
  jitter: number;
  settle: number;
  spin: number;
  follow: number;
  gaze: { x: number; y: number; w: number } | null;
  gazeAdd: { x: number; y: number };
}

const ZERO_BODY: Required<BodyOverlay> = {
  x: 0,
  y: 0,
  squash: 0,
  lean: 0,
  headTilt: 0,
  headY: 0,
  turn: 0,
  armL: 0,
  armR: 0,
  tremble: 0,
};

function freshEffects(follow: number): Effects {
  return {
    open: [1, 1],
    glow: 1,
    body: { ...ZERO_BODY },
    mouth: { kind: 'smile', amount: 0 },
    blush: 0,
    tears: 0,
    still: 0,
    jitter: 1,
    settle: 0,
    spin: 1,
    follow,
    gaze: null,
    gazeAdd: { x: 0, y: 0 },
  };
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const approach = (x: number, target: number, rate: number, dt: number) =>
  lerp(x, target, 1 - Math.exp(-rate * dt));

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim());
  if (!m) return [62, 240, 255];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function heartPath(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c.beginPath();
  c.moveTo(cx, cy + s * 0.42);
  c.bezierCurveTo(cx - s * 0.1, cy + s * 0.34, cx - s * 0.55, cy + s * 0.08, cx - s * 0.55, cy - s * 0.17);
  c.bezierCurveTo(cx - s * 0.55, cy - s * 0.47, cx - s * 0.15, cy - s * 0.55, cx, cy - s * 0.27);
  c.bezierCurveTo(cx + s * 0.15, cy - s * 0.55, cx + s * 0.55, cy - s * 0.47, cx + s * 0.55, cy - s * 0.17);
  c.bezierCurveTo(cx + s * 0.55, cy + s * 0.08, cx + s * 0.1, cy + s * 0.34, cx, cy + s * 0.42);
  c.closePath();
}

function inRoundRect(px: number, py: number, r: { x: number; y: number; w: number; h: number; r: number }) {
  if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) return false;
  const cx = Math.max(r.x + r.r, Math.min(px, r.x + r.w - r.r));
  const cy = Math.max(r.y + r.r, Math.min(py, r.y + r.h - r.r));
  return (px - cx) ** 2 + (py - cy) ** 2 <= r.r * r.r;
}

/** экран лица при повороте головы turn -1..1: смещается к стороне поворота и сужается */
function faceRect(turn: number): typeof FACE {
  const w = FACE.w * (1 - 0.07 * Math.abs(turn));
  return { ...FACE, x: 150 - w / 2 + turn * 12, w };
}

/** центр и ширина глаза с учётом поворота головы: дальний глаз уже, оба ближе друг к другу */
function turnedEye(side: Side, turn: number) {
  const base = EYE_POS[side].x;
  const sign = side === 'right' ? 1 : -1;
  const far = Math.max(0, turn * sign);
  return {
    x: 150 + (base - 150) * (1 - 0.14 * Math.abs(turn)) + turn * 15,
    wScale: 1 - 0.3 * far + 0.05 * Math.max(0, -turn * sign),
  };
}

function makeEye(e: EyeShape): AnimEye {
  return {
    w: new Spring(e.w),
    h: new Spring(e.h),
    r: new Spring(e.r, 160, 24),
    x: new Spring(e.x),
    y: new Spring(e.y),
    tilt: new Spring(e.tilt, 120, 20),
    lid: new Spring(e.lid, 140, 22),
    smile: new Spring(e.smile, 160, 22),
  };
}

export class RobotRenderer {
  private ctx: CanvasRenderingContext2D;
  private layers: Record<Side, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }>;
  private emotion: EmotionName = 'idle';
  private def: EmotionDef = EMOTIONS.idle;
  private eyes: Record<Side, AnimEye>;

  private gazeX = new Spring(0, 320, 30);
  private gazeY = new Spring(0, 320, 30);
  private saccade = { x: 0, y: 0, next: 0 };
  private cursor: { x: number; y: number } | null = null;
  private gazeBias = { x: 0, y: 0 };
  private followEnabled = true;

  private glow = 1;
  private heart = 0;
  private spiral = 0;
  private baseColor: [number, number, number] = [62, 240, 255];
  private color: [number, number, number] = [62, 240, 255];

  /** offsetR: правый глаз моргает чуть позже левого — моргание не механическое */
  private blink = { start: -1, next: 0, close: 70, hold: 35, open: 110, double: false, offsetR: 0 };

  // выразительность: сила эмоции, её «возраст», активные сценки
  private intensity = 1;
  private emotionStart = performance.now();
  private behaviorSeed = Math.random() * 1000;
  private active: ActiveExpr[] = [];
  private nextMicro = performance.now() + 3000;
  private recentMicro: number[] = [];
  private fx: Effects = freshEffects(EMOTIONS.idle.follow);
  private spinAngle = 0;
  private nextTear = 0;
  /** режим раскадровки: без случайной дрожи */
  private snapshot = false;
  /** «без вспышек»: свечение в узком диапазоне, без глитч-разрывов и мигания */
  private calm = false;

  // «экран-театр»
  private scene: { name: SceneName; def: Scene; start: number; seed: number; cue: number; data: SceneData } | null = null;
  private sceneT = 0;
  /** конец сценки (для цепочек «после этого — эмоция») */
  onSceneEnd?: (name: SceneName) => void;
  /** звук по таймингу сценки */
  onSceneCue?: (sound: SceneSound) => void;

  private body: BodyMotion = bodyTarget(EMOTIONS.idle);
  private motion = {
    breath: 1,
    x: 0,
    y: 0,
    lean: 0,
    sx: 1,
    sy: 1,
    tx: 0,
    ty: 0,
    headTilt: 0,
    headX: 0,
    headY: 0,
    turn: 0,
    armL: 0,
    armR: 0,
    eyeH: 1,
  };

  // танец
  private clock = new BeatClock();
  private choreo = new Choreographer();
  /** 0..1: насколько сейчас «включён» танец (плавный вход и выход) */
  private danceAmt = 0;
  private pose: DancePose = NEUTRAL_POSE;
  private beatIndex = 0;

  // прогулки: походка вперевалку и прыжки на окна
  private walkDir = 0;
  private walkSpeed = 1;
  private walkFacing = 1;
  private walkAmt = 0;
  private walkPhase = 0;
  private jumpTarget = 0;
  private jumpPose = 0;

  // мини-игры: ручки с кулачками и звёздочкой, взгляд на мячик
  private hands: HandsPose | null = null;
  private handArm = { left: 0, right: 0, fist: 0, item: 0, itemSide: 'left' as Side };
  private lookAt: { x: number; y: number } | null = null;
  /** ночник, который Mimi построил: горит рядом, пока он спит ночью */
  private lamp = 0;
  private lampOn = false;

  /** равновесие на движущемся окне: -1..1, знак — куда тащат окно */
  private balance = 0;
  private balanceTarget = 0;

  // внешний вид
  private shell: Shell = SHELLS.white;
  private accessory: Accessory = 'none';
  /** двойник-голограмма: окрашен в цвет глаз, по нему бегут строки развёртки, без тени */
  private hologram = false;
  private holoLayer: CanvasRenderingContext2D | null = null;
  /** где рисовать звёздочку: запоминаем при рисовании ручек, рисуем поверх головы */
  private starAt: DOMMatrix | null = null;

  private particles: Particle[] = [];
  private nextParticle = 0;

  private t = 0;
  private last = 0;
  private raf = 0;
  private running = false;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    this.ctx = ctx;
    const mk = () => {
      const c = document.createElement('canvas');
      return { canvas: c, ctx: c.getContext('2d')! };
    };
    this.layers = { left: mk(), right: mk() };
    this.eyes = { left: makeEye(eyeTarget(this.def, 'left')), right: makeEye(eyeTarget(this.def, 'right')) };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  get currentEmotion() {
    return this.emotion;
  }

  /** intensity: ~0.5 слабо, 1 обычно, 1.5+ сильно */
  setEmotion(e: EmotionName, intensity = 1) {
    const now = performance.now();
    if (e === this.emotion) {
      // та же эмоция заметно сильнее (повторная ласка, новый испуг) — сыграть вход заново
      if (intensity - this.intensity >= 0.5) {
        this.intensity = intensity;
        this.emotionStart = now;
        this.startExpr(ENTRIES[e], 'entry', intensity);
      } else {
        this.intensity = intensity;
      }
      return;
    }
    const prev = this.emotion;
    this.emotion = e;
    this.def = EMOTIONS[e];
    this.intensity = intensity;
    this.emotionStart = now;
    this.behaviorSeed = Math.random() * 1000;
    this.saccade.next = 0;
    this.active = this.active.filter((a) => a.kind === 'reaction');
    const entry = ENTRIES[e];
    if (entry) this.startExpr(entry, 'entry', intensity);
    // смена эмоции через моргание выглядит естественнее (кроме засыпания)
    else if (e !== 'sleep' && prev !== 'sleep') this.startBlink(now, false);
  }

  /** короткая реакция поверх текущей эмоции */
  play(reaction: ReactionName, intensity = 1) {
    this.active = this.active.filter((a) => a.name !== reaction && a.kind !== 'micro');
    this.startExpr(REACTION_CLIPS[reaction], 'reaction', intensity, reaction);
  }

  /** сценка «экрана-театра»; фоновые (муха, пинг-понг, чих) не перебивают другие */
  playScene(name: SceneName, data: SceneData = {}) {
    const ambient = AMBIENT_SCENES.includes(name);
    if (ambient && this.scene && !AMBIENT_SCENES.includes(this.scene.name)) return false;
    this.scene = { name, def: SCENES[name], start: performance.now(), seed: Math.random() * 1000, cue: 0, data };
    this.sceneT = 0;
    return true;
  }

  stopScene(name?: SceneName) {
    if (!name || this.scene?.name === name) this.scene = null;
  }

  get sceneName(): SceneName | null {
    return this.scene?.name ?? null;
  }

  private updateScene(now: number) {
    const sc = this.scene;
    if (!sc) return;
    this.sceneT = (now - sc.start) / 1000;
    if (this.snapshot) return;
    const cues = sc.def.cues ?? [];
    while (sc.cue < cues.length && cues[sc.cue].t <= this.sceneT) this.onSceneCue?.(cues[sc.cue++].sound);
    if (!sc.def.loop && this.sceneT >= sc.def.duration) {
      this.scene = null;
      if (sc.def.next) this.playScene(sc.def.next, sc.data);
      else this.onSceneEnd?.(sc.name);
    }
  }

  private sceneCtx(): SceneCtx {
    const [r, g, b] = this.color.map((v) => v | 0);
    return {
      t: this.sceneT,
      seed: this.scene?.seed ?? 0,
      rgb: (a = 1) => `rgba(${r},${g},${b},${a})`,
      data: this.scene?.data ?? {},
      calm: this.calm,
    };
  }

  private startExpr(expr: Expression | undefined, kind: ActiveExpr['kind'], intensity = 1, name?: string) {
    if (!expr) return;
    this.active.push({ expr, start: performance.now(), intensity, seed: Math.random() * 1000, kind, name });
    if (expr.emit && !this.snapshot) this.spawnParticle(expr.emit);
  }

  setEyeColor(hex: string) {
    this.baseColor = hexToRgb(hex);
  }

  setCalm(on: boolean) {
    this.calm = on;
  }

  setFollowEnabled(on: boolean) {
    this.followEnabled = on;
  }

  /** позиция курсора в базовых координатах окна (может быть далеко за пределами 0..300) */
  setCursor(p: { x: number; y: number } | null) {
    this.cursor = p;
  }

  setGazeBias(x: number, y: number) {
    this.gazeBias = { x, y };
  }

  setLamp(on: boolean) {
    this.lampOn = on;
  }

  /** окно под ногами тащат: v -1..1 (знак — направление); сам затухает */
  setBalance(v: number) {
    this.balanceTarget = Math.max(-1, Math.min(1, v));
  }

  setShell(name: ShellName) {
    this.shell = SHELLS[name] ?? SHELLS.white;
  }

  setAccessory(a: Accessory) {
    this.accessory = a;
  }

  setHologram(on: boolean) {
    this.hologram = on;
  }

  /** идёт влево (-1), вправо (1) или стоит (0); speed > 1 — бежит */
  setWalk(dir: number, speed = 1) {
    this.walkDir = Math.sign(dir);
    this.walkSpeed = speed;
    if (dir) this.walkFacing = Math.sign(dir);
  }

  /** поза ручек для «угадай руку»; null — обычные ручки */
  setHands(p: HandsPose | null) {
    this.hands = p;
  }

  /** смотреть на точку (базовые координаты окна) вместо курсора; null — снова на курсор */
  setLookAt(p: { x: number; y: number } | null) {
    this.lookAt = p;
  }

  /** значок над головой: «?», «!» и т.п. */
  emitParticle(kind: ParticleKind) {
    this.spawnParticle(kind);
  }

  /** прыжок: >0 присел перед толчком, <0 вытянулся в полёте, 0 — обычная поза */
  setJump(v: number) {
    this.jumpTarget = v;
  }

  /** удар в музыке (или щелчок метронома): подстраивает темп и фазу танца */
  onset() {
    this.clock.onset(performance.now());
  }

  /** раскадровка: нарисовать один неподвижный кадр танца в заданной фазе */
  renderStill(pose: DancePose) {
    this.renderSnapshot({ emotion: 'dance', t: 0, pose });
  }

  /**
   * Раскадровка: неподвижный кадр эмоции через t секунд после её начала
   * (вместе со сценкой входа) или кадр реакции поверх спокойствия.
   */
  renderSnapshot(o: { emotion: EmotionName; t: number; intensity?: number; reaction?: ReactionName; scene?: SceneName; data?: SceneData; pose?: DancePose }) {
    this.stop();
    this.snapshot = true;
    const now = performance.now();
    this.emotion = o.emotion;
    this.def = EMOTIONS[o.emotion];
    this.body = bodyTarget(this.def);
    this.intensity = o.intensity ?? 1;
    this.emotionStart = now - o.t * 1000;
    this.behaviorSeed = 7;
    this.blink.start = -1;
    this.active = [];
    const entry = ENTRIES[o.emotion];
    if (o.reaction) {
      this.active.push({ expr: REACTION_CLIPS[o.reaction], start: now - o.t * 1000, intensity: 1, seed: 7, kind: 'reaction' });
      this.emotionStart = now - 10_000;
    } else if (entry && o.t < entry.duration) {
      this.active.push({ expr: entry, start: now - o.t * 1000, intensity: this.intensity, seed: 7, kind: 'entry' });
    }
    this.scene = o.scene ? { name: o.scene, def: SCENES[o.scene], start: now - o.t * 1000, seed: 7, cue: 0, data: o.data ?? { files: 1 } } : null;
    if (o.scene) this.emotionStart = now - 10_000;
    this.danceAmt = o.pose ? 1 : 0;
    if (o.pose) this.pose = o.pose;
    this.t = o.t;
    this.spinAngle = o.t * 7;
    this.resize();
    this.update(now, 0, true);
    if (o.pose) this.gazeX.x = o.pose.gazeX;
    this.motion.tx = this.motion.ty = 0;
    this.draw();
  }

  /** для отладки: оценённый темп и текущее движение */
  danceInfo() {
    return { bpm: Math.round(this.clock.bpm), move: this.choreo.moveLabel };
  }

  hitTest(px: number, py: number): HitZone {
    const x = 150 + (px - 150) / ROBOT_SCALE;
    const y = FLOOR_Y + (py - FLOOR_Y) / ROBOT_SCALE;
    if (inRoundRect(x, y, HEAD)) return 'head';
    if (inRoundRect(x, y, BODY)) return 'body';
    // ручки
    if (y > BODY.y + 10 && y < BODY.y + 60 && x > BODY.x - 18 && x < BODY.x + BODY.w + 18) return 'body';
    // поднятые кулачки в мини-игре
    if (this.handArm.fist > 0.5) {
      for (const side of [-1, 1]) {
        const a = -side * (0.42 + (side < 0 ? this.handArm.left : this.handArm.right));
        const sx = side < 0 ? BODY.x + 2 : BODY.x + BODY.w - 2;
        const fx = sx - 40 * Math.sin(a);
        const fy = BODY.y + 20 + 40 * Math.cos(a);
        if (Math.hypot(x - fx, y - fy) < 26) return 'body';
      }
    }
    return null;
  }

  /** сколько кадров в секунду нужно сейчас: в покое и во сне меньше, чтобы беречь процессор */
  private targetFps() {
    const busy = this.scene || this.danceAmt > 0 || this.walkAmt > 0 || this.jumpPose !== 0 || this.balance !== 0 || (this.lamp > 0 && this.lamp < 1) || this.hands || this.handArm.fist > 0.01 || this.active.some((a) => a.kind !== 'micro') || this.particles.length > 0;
    if (busy || this.blink.start >= 0) return 60;
    if (this.emotion === 'sleep') return 15;
    if (this.emotion === 'idle' || this.emotion === 'sleepy') return 30;
    return 60;
  }

  private frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    // пропускаем кадры, если сейчас достаточно меньшей частоты (с запасом на дрожание таймера)
    if (now - this.last < 1000 / this.targetFps() - 4) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;
    this.resize();
    this.update(now, dt);
    this.draw();
  };

  private resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (w > 0 && h > 0 && (this.canvas.width !== w || this.canvas.height !== h)) {
      this.canvas.width = w;
      this.canvas.height = h;
      for (const l of Object.values(this.layers)) {
        l.canvas.width = w;
        l.canvas.height = h;
      }
    }
  }

  // ---------- логика ----------

  /** snap: сразу выставить пружины в цель (для раскадровки) */
  private update(now: number, dt: number, snap = false) {
    const def = this.def;
    if (!this.snapshot) {
      this.updateDance(now, dt);
      this.updateWalk(dt);
    }
    const d = this.danceAmt;
    const overlays = this.composeOverlays(now);
    const step = (s: Spring, target: number) => {
      if (snap) {
        s.x = target;
        s.v = 0;
      } else s.step(target, dt);
    };

    for (const side of ['left', 'right'] as const) {
      const target = eyeTarget(def, side);
      if (d > 0) {
        const smile = side === 'left' ? this.pose.smileL : this.pose.smileR;
        target.smile += (smile - target.smile) * d;
      }
      // накладки сценок: абсолютные значения смешиваются с весом, масштаб умножается
      for (const { ov, fade } of overlays) {
        const w = fade * (ov.w ?? 1);
        const abs = { ...ov.eyes, ...ov[side] };
        for (const key of Object.keys(abs) as (keyof EyeShape)[]) target[key] = lerp(target[key], abs[key]!, w);
        const sc = side === 'left' ? ov.scaleL : ov.scaleR;
        if (sc) {
          target.w *= lerp(1, sc[0], w);
          target.h *= lerp(1, sc[1], w);
        }
      }
      const eye = this.eyes[side];
      for (const key of Object.keys(eye) as (keyof EyeShape)[]) step(eye[key], target[key]);
    }

    let heart = def.heart;
    let spiral = def.spiral;
    for (const { ov, fade } of overlays) {
      const w = fade * (ov.w ?? 1);
      if (ov.heart !== undefined) heart = lerp(heart, ov.heart, w);
      if (ov.spiral !== undefined) spiral = lerp(spiral, ov.spiral, w);
    }
    const tc = def.color ? hexToRgb(def.color) : this.baseColor;
    if (snap) {
      this.glow = def.glow;
      this.heart = heart;
      this.spiral = spiral;
      this.color = [...tc];
    } else {
      this.glow = approach(this.glow, def.glow, 6, dt);
      this.heart = approach(this.heart, heart, 9, dt);
      this.spiral = approach(this.spiral, spiral, 9, dt);
      this.color = this.color.map((c, i) => approach(c, tc[i], 5, dt)) as [number, number, number];
    }
    this.spinAngle += dt * 7 * this.fx.spin;

    this.updateGaze(now, dt, snap);
    if (!snap) {
      this.updateBlinkSchedule(now);
      this.updateParticles(now, dt);
    }
    this.updateBody(dt);
  }

  /** собирает накладки: поведение эмоции, сценки входа, реакции, микроанимации спокойствия */
  private composeOverlays(now: number) {
    const cursorX = this.cursor ? Math.tanh((this.cursor.x - FACE_CENTER.x) / 150) : 0;
    const out: { ov: Overlay; fade: number }[] = [];

    const behavior = BEHAVIORS[this.emotion];
    if (behavior) {
      const t = (now - this.emotionStart) / 1000;
      const ov = behavior.frame({ t, intensity: this.intensity, seed: this.behaviorSeed, cursorX });
      out.push({ ov, fade: Math.min(1, t / 0.25) });
    }

    // спокойствие живёт своей жизнью: случайные микроанимации без повторов подряд
    if (this.emotion === 'idle' && !this.snapshot && !this.scene && now >= this.nextMicro && !this.active.some((a) => a.kind !== 'entry')) {
      let i = Math.floor(Math.random() * IDLE_MICRO.length);
      while (this.recentMicro.includes(i)) i = (i + 1) % IDLE_MICRO.length;
      this.recentMicro = [i, ...this.recentMicro].slice(0, 2);
      this.startExpr(IDLE_MICRO[i], 'micro');
      this.nextMicro = now + IDLE_MICRO[i].duration * 1000 + rand(2500, 7000);
    }

    this.updateScene(now);
    if (this.scene?.def.overlay) {
      const t = this.sceneT;
      const d = this.scene.def;
      const fade = d.loop ? Math.min(1, t / 0.15) : Math.max(0, Math.min(1, t / 0.12, (d.duration - t) / 0.15));
      out.push({ ov: d.overlay!(t, this.scene.seed, this.scene.data), fade });
    }

    this.active = this.active.filter((a) => (now - a.start) / 1000 < a.expr.duration);
    for (const a of this.active) {
      const t = (now - a.start) / 1000;
      const fi = a.expr.fadeIn ?? 0.08;
      const fo = a.expr.fadeOut ?? 0.12;
      const fade = Math.max(0, Math.min(1, fi > 0 ? t / fi : 1, fo > 0 ? (a.expr.duration - t) / fo : 1));
      out.push({ ov: a.expr.frame({ t, intensity: a.intensity, seed: a.seed, cursorX }), fade });
    }

    // то, что применяется напрямую, без пружин
    const fx = freshEffects(this.def.follow);
    for (const { ov, fade } of out) {
      const w = fade * (ov.w ?? 1);
      if (ov.open) {
        fx.open[0] *= lerp(1, ov.open[0], fade);
        fx.open[1] *= lerp(1, ov.open[1], fade);
      }
      if (ov.glow !== undefined) fx.glow *= lerp(1, ov.glow, fade);
      if (ov.body) {
        for (const k of Object.keys(ov.body) as (keyof BodyOverlay)[]) fx.body[k] += (ov.body[k] ?? 0) * fade;
      }
      if (ov.mouth && ov.mouth.amount * fade > fx.mouth.amount) fx.mouth = { kind: ov.mouth.kind, amount: ov.mouth.amount * fade };
      if (ov.blush !== undefined) fx.blush = Math.max(fx.blush, ov.blush * fade);
      if (ov.tears !== undefined) fx.tears = Math.max(fx.tears, ov.tears * fade);
      if (ov.still !== undefined) fx.still = Math.max(fx.still, ov.still * fade);
      if (ov.jitter !== undefined) fx.jitter *= lerp(1, ov.jitter, fade);
      if (ov.settle !== undefined) fx.settle = Math.max(fx.settle, ov.settle * fade);
      if (ov.spin !== undefined) fx.spin *= lerp(1, ov.spin, fade);
      if (ov.follow !== undefined) fx.follow = lerp(fx.follow, ov.follow, fade);
      if (ov.gaze) {
        const g = fx.gaze;
        fx.gaze = g
          ? { x: lerp(g.x, ov.gaze.x, w), y: lerp(g.y, ov.gaze.y, w), w: Math.max(g.w, w) }
          : { x: ov.gaze.x, y: ov.gaze.y, w };
      }
      if (ov.gazeAdd) {
        fx.gazeAdd.x += ov.gazeAdd.x * fade;
        fx.gazeAdd.y += ov.gazeAdd.y * fade;
      }
    }
    // без вспышек: свечение меняется только в узких пределах
    if (this.calm) fx.glow = Math.max(0.85, Math.min(1.15, fx.glow));
    this.fx = fx;
    return out;
  }

  private updateGaze(now: number, dt: number, snap = false) {
    const def = this.def;
    const fx = this.fx;
    if (now >= this.saccade.next) {
      const r = def.saccade.range;
      this.saccade.x = rand(-r, r);
      this.saccade.y = rand(-r, r) * 0.6;
      this.saccade.next = now + rand(def.saccade.every[0], def.saccade.every[1]);
    }
    const sac = this.snapshot ? 0 : 1 - fx.still;
    let tx =
      this.saccade.x * sac + (def.gaze?.x ?? 0) + this.gazeBias.x + this.pose.gazeX * this.danceAmt + this.walkFacing * 16 * this.walkAmt;
    let ty = this.saccade.y * sac + (def.gaze?.y ?? 0) + this.gazeBias.y;
    const target = this.lookAt ?? (this.followEnabled ? this.cursor : null);
    const follow = this.lookAt ? Math.max(fx.follow, 0.9) : fx.follow;
    if (target && follow > 0) {
      const dx = target.x - FACE_CENTER.x;
      const dy = target.y - FACE_CENTER.y;
      tx += 24 * Math.tanh(dx / 220) * follow;
      ty += 16 * Math.tanh(dy / 180) * follow;
    }
    if (fx.gaze) {
      tx = lerp(tx, fx.gaze.x, fx.gaze.w);
      ty = lerp(ty, fx.gaze.y, fx.gaze.w);
    }
    tx = Math.max(-30, Math.min(30, tx + fx.gazeAdd.x));
    ty = Math.max(-20, Math.min(20, ty + fx.gazeAdd.y));
    if (snap) {
      this.gazeX.x = tx;
      this.gazeY.x = ty;
    } else {
      this.gazeX.step(tx, dt);
      this.gazeY.step(ty, dt);
    }
  }

  private startBlink(now: number, allowDouble = true) {
    const slow = this.def.blinkSlow;
    this.blink.start = now;
    this.blink.close = 70 * slow;
    this.blink.hold = 35 * slow;
    this.blink.open = 110 * slow;
    this.blink.double = allowDouble && Math.random() < 0.18;
    this.blink.offsetR = rand(0, 30);
  }

  private updateBlinkSchedule(now: number) {
    const b = this.blink;
    if (b.start >= 0) {
      if (now - b.start > b.close + b.hold + b.open + b.offsetR) {
        b.start = -1;
        if (b.double) {
          b.double = false;
          b.next = now + 80;
        } else if (this.def.blink) {
          b.next = now + rand(this.def.blink[0], this.def.blink[1]);
        }
      }
      return;
    }
    if (!this.def.blink) return;
    if (b.next === 0) b.next = now + rand(this.def.blink[0], this.def.blink[1]);
    if (now >= b.next) this.startBlink(now, b.next !== 0);
  }

  private openness(now: number, side: Side) {
    const b = this.blink;
    if (b.start < 0) return 1;
    const e = now - b.start - (side === 'right' ? b.offsetR : 0);
    if (e < 0) return 1;
    const ease = (x: number) => x * x * (3 - 2 * x);
    if (e < b.close) return 1 - ease(e / b.close);
    if (e < b.close + b.hold) return 0;
    const o = (e - b.close - b.hold) / b.open;
    return o >= 1 ? 1 : ease(o);
  }

  private updateBody(dt: number) {
    const target = bodyTarget(this.def);
    for (const k of Object.keys(target) as (keyof BodyMotion)[]) {
      this.body[k] = approach(this.body[k], target[k], 4, dt);
    }
    const b = this.body;
    const t = this.t;
    const m = this.motion;
    const fx = this.fx;
    const ob = fx.body;
    const sleepy = this.emotion === 'sleep' || this.emotion === 'sleepy';
    const period = sleepy ? 5 : 3.6;
    const swing = b.arms * Math.sin(t * 9) * 0.45;
    // settle успокаивает базовое покачивание и дрожь (например, при выходе из головокружения)
    const wobble = b.wobble * (1 - fx.settle);
    const tremble = this.snapshot ? 0 : b.tremble * (1 - fx.settle) + ob.tremble;

    m.breath = 1 + 0.01 * b.breathe * (1 + Math.sin((t * TAU) / period));
    m.x = ob.x;
    m.y = -Math.abs(Math.sin(t * 7)) * 5 * b.bounce + ob.y;
    m.lean = ob.lean;
    m.tx = (Math.random() - 0.5) * 2.4 * tremble;
    m.ty = (Math.random() - 0.5) * 1.6 * tremble;
    m.headTilt = b.headTilt + Math.sin(t * 5) * 0.1 * wobble + (this.gazeX.x / 30) * 0.04 * (1 - wobble) + ob.headTilt;
    m.headX = Math.cos(t * 5) * 3 * wobble;
    m.headY = ob.headY;
    m.turn = ob.turn;
    m.armL = Math.max(0, swing) + ob.armL;
    m.armR = Math.max(0, -swing) + ob.armR;
    m.eyeH = 1;
    let squash = ob.squash;

    // танец накладывается поверх, с весом danceAmt
    const d = this.danceAmt;
    if (d > 0) {
      const p = this.pose;
      m.x += p.x * d;
      m.y += p.y * d;
      m.lean += p.lean * d;
      squash += p.squash * d;
      m.headTilt += p.headTilt * d;
      m.headY += p.headY * d;
      m.turn += p.turn * d;
      m.armL += p.armL * d;
      m.armR += p.armR * d;
      m.eyeH = 1 + (p.eyeH - 1) * d;
    }
    // походка вперевалку: подскок на каждом шаге, покачивание, взгляд и голова туда, куда идёт
    const w = this.walkAmt;
    if (w > 0) {
      const step = Math.sin(this.walkPhase);
      const f = this.walkFacing;
      m.y -= Math.abs(step) * 6 * w;
      squash += (1 - Math.abs(step)) * 0.5 * w;
      m.lean += (step * 0.06 + f * 0.05) * w;
      m.headTilt -= step * 0.04 * w;
      m.turn += f * 0.5 * w;
      m.armL += (0.25 + Math.max(0, step) * 0.45) * w;
      m.armR += (0.25 + Math.max(0, -step) * 0.45) * w;
    }
    m.armL += this.handArm.left;
    m.armR += this.handArm.right;
    // балансирует: отклоняется против движения окна и машет ручками
    const bal = this.balance;
    if (bal !== 0) {
      const a = Math.abs(bal);
      m.lean -= bal * 0.22;
      m.armL += a * (1.1 + 0.5 * Math.sin(t * 22));
      m.armR += a * (1.1 + 0.5 * Math.sin(t * 22 + Math.PI));
    }
    const j = this.jumpPose;
    if (j !== 0) {
      squash += j * 1.6;
      m.armL += Math.max(0, -j) * 1.4;
      m.armR += Math.max(0, -j) * 1.4;
    }
    // сплющивание заметнее вытягивания: при вытягивании голова упирается в верх окна
    const sq = squash > 0 ? squash * 0.09 : squash * 0.035;
    m.sy = 1 - sq;
    m.sx = 1 + sq * 0.8;
    m.turn = Math.max(-1, Math.min(1, m.turn));
  }

  private updateWalk(dt: number) {
    this.walkAmt = approach(this.walkAmt, this.walkDir ? 1 : 0, 8, dt);
    if (this.walkAmt < 0.01) this.walkAmt = 0;
    // два шага в секунду; останавливаемся на полушаге, чтобы не замирать в подскоке
    if (this.walkDir || Math.abs(Math.sin(this.walkPhase)) > 0.05) this.walkPhase += dt * Math.PI * 4 * this.walkSpeed;
    const h = this.hands;
    this.handArm.left = approach(this.handArm.left, h?.armL ?? 0, 14, dt);
    this.handArm.right = approach(this.handArm.right, h?.armR ?? 0, 14, dt);
    this.handArm.fist = approach(this.handArm.fist, h?.fists ? 1 : 0, 12, dt);
    // звёздочка проявляется и гаснет плавно; сторона меняется, только когда она погасла
    if (h?.item && (h.item.side === this.handArm.itemSide || this.handArm.item < 0.05)) this.handArm.itemSide = h.item.side;
    const itemTarget = h?.item && h.item.side === this.handArm.itemSide ? h.item.amount : 0;
    this.handArm.item = approach(this.handArm.item, itemTarget, 10, dt);
    this.jumpPose = approach(this.jumpPose, this.jumpTarget, 18, dt);
    this.balance = approach(this.balance, this.balanceTarget, 12, dt);
    this.lamp = approach(this.lamp, this.lampOn ? 1 : 0, 2, dt);
    if (!this.lampOn && this.lamp < 0.01) this.lamp = 0;
    this.balanceTarget = approach(this.balanceTarget, 0, 4, dt);
    if (Math.abs(this.balance) < 0.005 && Math.abs(this.balanceTarget) < 0.005) this.balance = this.balanceTarget = 0;
    if (this.jumpTarget === 0 && Math.abs(this.jumpPose) < 0.005) this.jumpPose = 0;
  }

  private updateDance(now: number, dt: number) {
    const dancing = this.emotion === 'dance';
    if (dancing && this.danceAmt === 0) this.choreo.reset();
    this.danceAmt = dancing ? Math.min(1, this.danceAmt + dt * 3) : Math.max(0, this.danceAmt - dt * 2.5);
    this.clock.update(dt);
    if (this.danceAmt === 0) return;

    const pos = this.clock.pos(now);
    this.pose = this.choreo.pose(pos);
    // нотка на каждую вторую долю
    const beat = Math.floor(pos);
    if (beat !== this.beatIndex) {
      this.beatIndex = beat;
      if (dancing && beat % 2 === 0) this.spawnParticle('note');
    }
  }

  private updateParticles(now: number, dt: number) {
    const p = this.def.particle;
    if (p && now >= this.nextParticle) {
      this.nextParticle = now + p.every * rand(0.7, 1.3);
      this.spawnParticle(p.kind);
    }
    // слёзы капают из-под глаз
    if (this.fx.tears > 0.3 && now >= this.nextTear) {
      this.nextTear = now + rand(260, 420) / this.fx.tears;
      const side: Side = Math.random() < 0.5 ? 'left' : 'right';
      const m = this.motion;
      const x = turnedEye(side, m.turn).x + this.gazeX.x + (side === 'left' ? -10 : 10) + m.x;
      this.particles.push({ kind: 'tear', x, y: 146 + this.gazeY.x * 0.5 + m.y + m.headY, vx: (side === 'left' ? -1 : 1) * rand(4, 10), vy: rand(8, 20), age: 0, life: 0.9, size: rand(4, 5.5) });
    }
    for (const q of this.particles) {
      q.age += dt;
      if (q.kind === 'tear') q.vy += 260 * dt;
      q.x += q.vx * dt + (q.kind === 'z' ? Math.sin(q.age * 3) * 0.3 : 0);
      q.y += q.vy * dt;
    }
    this.particles = this.particles.filter((q) => q.age < q.life);
  }

  private spawnParticle(kind: ParticleKind) {
    // знаки над головой (?, !, …) появляются справа и почти не улетают
    const sign = kind === 'question' || kind === 'exclaim' || kind === 'dots';
    const fromRight = sign || Math.random() < 0.7;
    this.particles.push({
      kind,
      x: sign ? rand(222, 236) : fromRight ? rand(205, 245) : rand(55, 95),
      y: sign ? rand(40, 46) : rand(34, 48),
      vx: sign ? rand(1, 4) : (fromRight ? 1 : -1) * rand(4, 12),
      vy: sign ? -rand(6, 10) : -rand(14, 22),
      age: 0,
      life: kind === 'z' ? 2.4 : sign ? 1.3 : 1.6,
      size: kind === 'z' ? rand(13, 18) : sign ? 22 : rand(11, 16),
    });
  }

  // ---------- отрисовка ----------

  private draw() {
    const c = this.ctx;
    const k = this.canvas.width / BASE;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    // робот чуть меньше окна, чтобы при прыжках и наклонах голова не упиралась в край
    c.translate(150, FLOOR_Y);
    c.scale(ROBOT_SCALE, ROBOT_SCALE);
    c.translate(-150, -FLOOR_Y);

    const m = this.motion;
    if (!this.hologram) this.drawShadow(c, m.x, m.y);
    if (this.lamp > 0) this.drawLamp(c, this.lamp);

    c.save();
    // сплющивание/вытягивание и наклон — относительно точки опоры на полу
    c.translate(150 + m.tx + m.x, FLOOR_Y + m.ty);
    c.rotate(m.lean);
    c.scale(m.breath * m.sx, m.breath * m.sy);
    c.translate(-150, -FLOOR_Y + m.y);

    this.drawArms(c, m.armL, m.armR);
    this.drawBody(c);

    c.translate(NECK.x + m.headX, NECK.y + m.headY);
    c.rotate(m.headTilt);
    c.translate(-NECK.x, -NECK.y);
    const face = faceRect(m.turn);
    this.drawHead(c, face, m.turn);
    this.drawEyes(c.getTransform(), k);
    if (this.fx.blush > 0.02) this.drawBlush(c, this.fx.blush);
    const scene = this.scene?.def;
    const sctx = scene ? this.sceneCtx() : null;
    if (scene?.screen && sctx) {
      // мультик на экране лица: обрезан по экрану, светится цветом глаз
      c.save();
      roundRect(c, face.x, face.y, face.w, face.h, face.r);
      c.clip();
      c.shadowColor = sctx.rgb(0.8);
      c.shadowBlur = 10 * k;
      scene.screen(c, sctx);
      c.restore();
    }
    this.drawGloss(c, face);
    if (this.accessory !== 'none') {
      const [r, g, b] = this.color.map((v) => v | 0);
      drawAccessory(c, this.accessory, m.turn, `rgb(${r},${g},${b})`);
    }
    if (scene?.head && sctx) {
      c.save();
      scene.head(c, sctx);
      c.restore();
    }
    c.restore();
    this.drawHandStar(c);

    if (scene?.world && sctx) {
      c.save();
      scene.world(c, sctx);
      c.restore();
    }
    this.drawParticles(c);
    if (this.hologram) this.drawHologram(c);
  }

  /**
   * Всё нарисованное перекрашивается в цвет глаз с сохранением яркости (глаза светятся,
   * экран лица тёмный, корпус светлый), сверху вниз бегут строки развёртки.
   */
  private drawHologram(c: CanvasRenderingContext2D) {
    const { width: w, height: h } = this.canvas;
    const [r, g, b] = this.baseColor;
    const tint = `rgb(${r},${g},${b})`;
    let layer = this.holoLayer;
    if (!layer || layer.canvas.width !== w || layer.canvas.height !== h) {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      layer = this.holoLayer = cv.getContext('2d')!;
    }
    layer.globalCompositeOperation = 'copy';
    layer.drawImage(this.canvas, 0, 0);
    layer.globalCompositeOperation = 'color';
    layer.fillStyle = tint;
    layer.fillRect(0, 0, w, h);
    // смешивание закрасило и прозрачный фон — оставляем только силуэт робота
    layer.globalCompositeOperation = 'destination-in';
    layer.drawImage(this.canvas, 0, 0);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'copy';
    c.drawImage(layer.canvas, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgba(${r},${g},${b},0.22)`;
    c.fillRect(0, 0, w, h);
    const step = Math.max(3, Math.round(w / 90));
    const shift = (this.t * step * 4) % step;
    c.fillStyle = 'rgba(0,12,24,0.4)';
    for (let y = shift - step; y < h; y += step) c.fillRect(0, y, w, step * 0.45);
    c.restore();
  }

  private drawLamp(c: CanvasRenderingContext2D, a: number) {
    const x = 44;
    const y = FLOOR_Y;
    const flick = 0.92 + 0.08 * Math.sin(this.t * 3.1) * Math.sin(this.t * 1.7);
    c.save();
    // тёплый свет вокруг
    const g = c.createRadialGradient(x, y - 26, 2, x, y - 26, 70);
    g.addColorStop(0, `rgba(255,200,110,${0.45 * a * flick})`);
    g.addColorStop(1, 'rgba(255,200,110,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y - 26, 70, 0, TAU);
    c.fill();
    // подставка и кристалл-лампочка
    c.globalAlpha = a;
    c.fillStyle = '#8a96a8';
    c.beginPath();
    c.roundRect(x - 10, y - 8, 20, 8, 3);
    c.fill();
    c.fillRect(x - 2, y - 20, 4, 12);
    c.fillStyle = `rgba(255,214,140,${flick})`;
    c.beginPath();
    c.moveTo(x, y - 40);
    c.lineTo(x + 8, y - 28);
    c.lineTo(x, y - 18);
    c.lineTo(x - 8, y - 28);
    c.closePath();
    c.fill();
    c.restore();
  }

  private drawShadow(c: CanvasRenderingContext2D, x: number, lift: number) {
    const s = Math.max(0.5, 1 + lift / 40);
    const cx = 150 + x;
    const g = c.createRadialGradient(cx, FLOOR_Y + 2, 2, cx, FLOOR_Y + 2, 56 * s);
    g.addColorStop(0, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, FLOOR_Y + 2, 56 * s, 8 * s, 0, 0, TAU);
    c.fill();
  }

  private shellGradient(c: CanvasRenderingContext2D, y0: number, y1: number) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, this.shell.top);
    g.addColorStop(0.6, this.shell.mid);
    g.addColorStop(1, this.shell.bottom);
    return g;
  }

  /** кулачок на конце ручки и звёздочка в нём (мини-игра «угадай руку») */
  private drawHandExtras(c: CanvasRenderingContext2D, side: Side, angle: number) {
    const f = this.handArm.fist;
    const shown = this.handArm.itemSide === side ? this.handArm.item : 0;
    if (f < 0.02 && shown < 0.02) return;
    c.save();
    c.translate(0, 40);
    if (f > 0.02) {
      c.beginPath();
      c.arc(0, 0, 13 * f, 0, TAU);
      c.fillStyle = this.shellGradient(c, -10, 10);
      c.fill();
      c.strokeStyle = 'rgba(30,40,55,0.22)';
      c.lineWidth = 1.5;
      c.stroke();
    }
    if (shown > 0.02) {
      // звёздочка над кулачком всегда «вверх», как бы ни была повёрнута ручка
      c.rotate(-angle);
      c.translate(0, -30 * shown);
      this.starAt = c.getTransform();
    }
    c.restore();
  }

  private drawHandStar(c: CanvasRenderingContext2D) {
    const m = this.starAt;
    this.starAt = null;
    const shown = this.handArm.item;
    if (!m || shown < 0.02) return;
    const [r, g, b] = this.color.map((v) => v | 0);
    c.save();
    c.setTransform(m);
    c.shadowColor = `rgba(${r},${g},${b},0.9)`;
    c.shadowBlur = 14;
    c.fillStyle = `rgba(${r},${g},${b},${shown})`;
    const find = this.hands?.item?.find;
    if (find) drawFind(c, find, 0, 0, 22 * shown, `rgba(${r},${g},${b},${shown})`);
    else {
      star(c, 0, 0, 20 * shown);
      c.fill();
    }
    c.restore();
  }

  /** raise: подъём ручки наружу от опущенного положения, рад */
  private drawArms(c: CanvasRenderingContext2D, raiseL: number, raiseR: number) {
    for (const side of [-1, 1]) {
      c.save();
      const sx = side < 0 ? BODY.x + 2 : BODY.x + BODY.w - 2;
      c.translate(sx, BODY.y + 20);
      // выше ~1.9 рад ручка прячется за голову
      const raise = Math.max(-0.3, Math.min(1.9, side < 0 ? raiseL : raiseR));
      // положительный поворот уводит низ ручки влево, поэтому знак стороны инвертирован
      c.rotate(-side * (0.42 + raise));
      roundRect(c, -9, -4, 18, 42, 9);
      c.fillStyle = this.shellGradient(c, -4, 38);
      c.fill();
      c.strokeStyle = 'rgba(30,40,55,0.18)';
      c.lineWidth = 1.5;
      c.stroke();
      this.drawHandExtras(c, side < 0 ? 'left' : 'right', -side * (0.42 + raise));
      c.restore();
    }
  }

  private drawBody(c: CanvasRenderingContext2D) {
    roundRect(c, BODY.x, BODY.y, BODY.w, BODY.h, BODY.r);
    c.fillStyle = this.shellGradient(c, BODY.y, BODY.y + BODY.h);
    c.fill();
    c.strokeStyle = 'rgba(30,40,55,0.18)';
    c.lineWidth = 1.5;
    c.stroke();
    // «пупок»-индикатор
    const [r, g, b] = this.color;
    c.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${0.35 + 0.25 * this.glow})`;
    c.beginPath();
    c.arc(150, BODY.y + 48, 4, 0, TAU);
    c.fill();
  }

  private drawHead(c: CanvasRenderingContext2D, face: typeof FACE, turn: number) {
    // «ушки»: при повороте дальнее уходит за голову, ближнее выглядывает сильнее
    for (const side of [-1, 1]) {
      const x = side < 0 ? HEAD.x + 2 : HEAD.x + HEAD.w - 2;
      const away = Math.max(0, turn * side);
      c.beginPath();
      c.ellipse(x - turn * 7 + side * 2 * Math.max(0, -turn * side), 118, 9 * (1 - 0.6 * away), 22, 0, 0, TAU);
      c.fillStyle = this.shell.ear;
      c.fill();
    }
    roundRect(c, HEAD.x, HEAD.y, HEAD.w, HEAD.h, HEAD.r);
    c.fillStyle = this.shellGradient(c, HEAD.y, HEAD.y + HEAD.h);
    c.fill();
    c.strokeStyle = 'rgba(30,40,55,0.2)';
    c.lineWidth = 1.5;
    c.stroke();

    // блик на макушке
    const hx = 110 - turn * 10;
    const hl = c.createRadialGradient(hx, 46, 2, hx, 46, 70);
    hl.addColorStop(0, `rgba(255,255,255,${this.shell.shine})`);
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hl;
    c.beginPath();
    c.ellipse(hx + 5, 48, 70, 22, -0.15, 0, TAU);
    c.fill();

    // экран лица
    roundRect(c, face.x, face.y, face.w, face.h, face.r);
    const fg = c.createLinearGradient(0, face.y, 0, face.y + face.h);
    fg.addColorStop(0, '#141922');
    fg.addColorStop(1, '#05070a');
    c.fillStyle = fg;
    c.fill();
    c.strokeStyle = '#2a313b';
    c.lineWidth = 3;
    c.stroke();
  }

  private drawGloss(c: CanvasRenderingContext2D, face: typeof FACE) {
    c.save();
    roundRect(c, face.x, face.y, face.w, face.h, face.r);
    c.clip();
    const g = c.createLinearGradient(face.x, face.y, face.x + face.w * 0.6, face.y + face.h * 0.7);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.03)');
    g.addColorStop(0.46, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(face.x, face.y, face.w, face.h);
    c.restore();
  }

  private drawEyes(tf: DOMMatrix, k: number) {
    const now = performance.now();
    const fx = this.fx;
    const [r, g, b] = this.color.map((v) => v | 0);
    const jitter = this.snapshot ? 0 : this.def.jitter * fx.jitter * (1 - fx.still);

    for (const side of ['left', 'right'] as const) {
      const layer = this.layers[side];
      const lc = layer.ctx;
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      lc.setTransform(tf);
      const e = this.eyes[side];
      const te = turnedEye(side, this.motion.turn);
      const cx = te.x + e.x.x + this.gazeX.x + (Math.random() - 0.5) * 2 * jitter;
      const cy = EYE_POS[side].y + e.y.x + this.gazeY.x + (Math.random() - 0.5) * 2 * jitter;
      const open = this.openness(now, side) * fx.open[side === 'left' ? 0 : 1] * this.motion.eyeH;
      this.drawEye(lc, side, cx, cy, open, te.wScale, [r, g, b]);
    }
    if (fx.mouth.amount > 0.02) this.drawMouth(this.layers.left.ctx, fx.mouth.kind, Math.min(1, fx.mouth.amount));

    const c = this.ctx;
    const sc = this.scene;
    const hide = sc?.def.hideEyes?.(this.sceneT) ?? 0;
    const glitch = this.calm ? 0 : (sc?.def.glitch?.(this.sceneT, sc.seed) ?? 0);
    if (hide >= 0.99) return;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1 - hide;
    c.shadowColor = `rgba(${r},${g},${b},0.85)`;
    c.shadowBlur = 16 * this.glow * fx.glow * k * (glitch > 0.01 ? 0.5 : 1);
    for (const side of ['left', 'right'] as const) {
      const layer = this.layers[side].canvas;
      if (glitch > 0.01 && sc) {
        // цифровые помехи: горизонтальные полосы сдвигаются, плюс «двоение»
        const W = layer.width;
        const H = layer.height;
        const sh = Math.max(2, Math.round(6 * k));
        const f = Math.floor(this.sceneT * 15);
        for (let y = 0; y < H; y += sh) {
          const n = noise(sc.seed, f * 97 + y);
          const dx = n > 1 - 0.35 * glitch ? (noise(sc.seed, f * 13 + y * 3) - 0.5) * 40 * glitch * k : 0;
          c.drawImage(layer, 0, y, W, sh, dx, y, W, sh);
        }
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.35 * glitch * (1 - hide);
        c.drawImage(layer, 4 * glitch * k, 0);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1 - hide;
      } else {
        c.drawImage(layer, 0, 0);
      }
    }
    c.restore();
  }

  private drawEye(
    c: CanvasRenderingContext2D,
    side: Side,
    cx: number,
    cy: number,
    open: number,
    wScale: number,
    [r, g, b]: number[],
  ) {
    const e = this.eyes[side];
    const w = Math.max(4, e.w.x * wScale);
    const h = Math.max(3.5, e.h.x * open);
    const grad = c.createRadialGradient(cx, cy - h * 0.1, 1, cx, cy, Math.max(w, h) * 0.7);
    grad.addColorStop(0, `rgb(${Math.min(255, r + 80)},${Math.min(255, g + 80)},${Math.min(255, b + 80)})`);
    grad.addColorStop(0.4, `rgb(${r},${g},${b})`);
    grad.addColorStop(1, `rgb(${(r * 0.8) | 0},${(g * 0.8) | 0},${(b * 0.8) | 0})`);
    c.fillStyle = grad;
    c.strokeStyle = grad;

    const normal = 1 - Math.max(this.heart, this.spiral);
    if (normal > 0.01) {
      c.globalAlpha = normal;
      roundRect(c, cx - w / 2, cy - h / 2, w, h, e.r.x);
      c.fill();
      c.globalAlpha = 1;

      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      const lid = Math.max(0, e.lid.x);
      const tilt = e.tilt.x;
      if (lid > 0.005 || Math.abs(tilt) > 0.005) {
        const inner = side === 'left' ? 1 : -1;
        const top = cy - h / 2;
        const baseY = top + h * lid;
        const slope = (tilt * h * 0.9) / w;
        const x0 = cx - w / 2 - 4;
        const x1 = cx + w / 2 + 4;
        const yAt = (x: number) => baseY + slope * (x - cx) * inner;
        c.beginPath();
        c.moveTo(x0, yAt(x0));
        c.lineTo(x1, yAt(x1));
        c.lineTo(x1, top - h - 10);
        c.lineTo(x0, top - h - 10);
        c.closePath();
        c.fill();
      }
      const smile = e.smile.x;
      if (smile > 0.01) {
        const bottom = cy + h / 2;
        const ry = h * 0.78;
        const cutTop = bottom - smile * h * 0.95;
        c.beginPath();
        c.ellipse(cx, cutTop + ry, w * 0.72, ry, 0, 0, TAU);
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = grad;
    }

    if (this.heart > 0.01) {
      c.globalAlpha = this.heart;
      const pulse = 1 + 0.07 * Math.sin(this.t * 9);
      heartPath(c, cx, cy + 2, Math.max(w, 40) * 1.15 * pulse * Math.min(1, 0.3 + open));
      c.fill();
      c.globalAlpha = 1;
    }

    if (this.spiral > 0.01) {
      c.globalAlpha = this.spiral;
      c.save();
      c.translate(cx, cy);
      c.rotate(this.spinAngle * (side === 'left' ? 1 : -1));
      c.lineWidth = 4.5;
      c.lineCap = 'round';
      c.beginPath();
      const turns = TAU * 2.6;
      const R = 22;
      for (let a = 0; a <= turns; a += 0.15) {
        const rr = (R * a) / turns;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (a === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.restore();
      c.globalAlpha = 1;
    }
  }

  /** маленький светящийся рот под глазами (в некоторых сценках, как у Eilik) */
  private drawMouth(c: CanvasRenderingContext2D, kind: MouthKind, a: number) {
    const [r, g, b] = this.color.map((v) => v | 0);
    const x = 150 + this.motion.turn * 15 + this.gazeX.x * 0.35;
    const y = 160 + this.gazeY.x * 0.3;
    c.save();
    c.globalAlpha = Math.min(1, a * 1.5);
    c.strokeStyle = `rgb(${r},${g},${b})`;
    c.fillStyle = `rgb(${r},${g},${b})`;
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    const s = 0.6 + 0.4 * a;
    switch (kind) {
      case 'smile':
        c.arc(x, y - 7 * s, 10 * s, 0.2 * Math.PI, 0.8 * Math.PI);
        break;
      case 'w':
        c.moveTo(x - 11 * s, y - 2);
        c.quadraticCurveTo(x - 5.5 * s, y + 7 * s, x, y);
        c.quadraticCurveTo(x + 5.5 * s, y + 7 * s, x + 11 * s, y - 2);
        break;
      case 'o':
        c.ellipse(x, y + 1, 5 * s, 6.5 * s, 0, 0, TAU);
        break;
      case 'yawn':
        c.ellipse(x, y + 4, 8 * s, 14 * s, 0, 0, TAU);
        break;
      case 'flat':
        c.moveTo(x - 7 * s, y + 1);
        c.lineTo(x + 7 * s, y + 1);
        break;
      case 'wobble':
        c.moveTo(x - 12 * s, y + 1);
        for (let i = 1; i <= 6; i++) c.lineTo(x - 12 * s + i * 4 * s, y + 1 + (i % 2 ? -3 : 3) * s);
        break;
    }
    c.stroke();
    c.restore();
  }

  private drawBlush(c: CanvasRenderingContext2D, amount: number) {
    const turn = this.motion.turn;
    c.save();
    for (const side of ['left', 'right'] as const) {
      const x = turnedEye(side, turn).x + (side === 'left' ? -6 : 6) + this.gazeX.x * 0.3;
      const y = 154 + this.gazeY.x * 0.3;
      const gr = c.createRadialGradient(x, y, 1, x, y, 16);
      gr.addColorStop(0, `rgba(255,110,160,${0.55 * amount})`);
      gr.addColorStop(1, 'rgba(255,110,160,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.ellipse(x, y, 16, 8, 0, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  private drawParticles(c: CanvasRenderingContext2D) {
    const [r, g, b] = this.color.map((v) => v | 0);
    for (const p of this.particles) {
      const a = Math.min(1, p.age * 4) * (1 - p.age / p.life);
      c.globalAlpha = a;
      if (p.kind === 'heart') {
        c.fillStyle = '#ff5c8a';
        heartPath(c, p.x, p.y, p.size);
        c.fill();
      } else if (p.kind === 'tear') {
        // капля: круглая снизу, острая сверху
        c.fillStyle = 'rgba(140,200,255,0.9)';
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI);
        c.lineTo(p.x, p.y - p.size * 2.2);
        c.closePath();
        c.fill();
      } else {
        c.fillStyle = p.kind === 'z' ? '#e8eef5' : `rgb(${r},${g},${b})`;
        c.strokeStyle = 'rgba(20,25,35,0.55)';
        c.lineWidth = 2.5;
        c.font = `700 ${p.size}px "Segoe UI Symbol", "Segoe UI", sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const glyph = GLYPHS[p.kind] ?? '♪';
        c.strokeText(glyph, p.x, p.y);
        c.fillText(glyph, p.x, p.y);
      }
    }
    c.globalAlpha = 1;
  }
}
