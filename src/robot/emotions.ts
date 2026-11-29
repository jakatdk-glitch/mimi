// Эмоции = наборы целевых параметров глаз и тела. Рендерер плавно тянется к ним.

export type EmotionName =
  | 'idle'
  | 'happy'
  | 'love'
  | 'scared'
  | 'dizzy'
  | 'sleepy'
  | 'sleep'
  | 'curious'
  | 'dance'
  | 'sad'
  | 'annoyed'
  | 'angry'
  | 'surprised'
  | 'confused'
  | 'thinking'
  | 'proud'
  | 'shy';

/** Короткие реакции: не состояния, а сценки поверх текущей эмоции. */
export type ReactionName =
  | 'greeting'
  | 'goodbye'
  | 'confused_blink'
  | 'giggle'
  | 'startled'
  | 'relaxed'
  | 'attention'
  | 'wink'
  | 'whistle'
  | 'sly';

export const REACTIONS: Record<ReactionName, string> = {
  greeting: 'Приветствие',
  goodbye: 'Прощание',
  confused_blink: 'Непонимание',
  giggle: 'Хихиканье',
  startled: 'Внезапный испуг',
  relaxed: 'Расслабление',
  attention: 'Заметил',
  wink: 'Подмигивает',
  whistle: 'Насвистывает',
  sly: 'Подсматривает',
};

export const REACTION_NAMES = Object.keys(REACTIONS) as ReactionName[];

/** Сценки «экрана-театра»: маленькие мультики на экране лица и вокруг головы. */
export type SceneName =
  | 'explosion'
  | 'reboot'
  | 'glitch'
  | 'stars'
  | 'fly'
  | 'pingpong'
  | 'sneeze'
  | 'idea'
  | 'raincloud'
  | 'rainbow'
  | 'confetti'
  | 'feedReady'
  | 'eat'
  | 'steam'
  | 'bubbles'
  | 'snake'
  | 'yawn'
  | 'dream'
  | 'gears'
  | 'bigheart'
  | 'crying'
  | 'sunglasses'
  | 'sweat'
  | 'scan'
  | 'overheat'
  | 'lowbattery'
  | 'clock'
  | 'equalizer'
  | 'snow'
  | 'newyear'
  | 'birthday'
  | 'score'
  | 'bedtime'
  | 'popcorn'
  | 'mug'
  | 'tinker'
  | 'find'
  | 'yoyo'
  | 'radio'
  | 'telescope'
  | 'rocket'
  | 'moon'
  | 'meteors'
  | 'sculpt'
  | 'countdown'
  | 'dreamDay'
  | 'drawing'
  | 'handshake';

export const SCENES_LABELS: Record<SceneName, string> = {
  explosion: 'Взрыв',
  reboot: 'Перезагрузка',
  glitch: 'Глитч',
  stars: 'Звёздочки',
  fly: 'Муха',
  pingpong: 'Пинг-понг',
  sneeze: 'Чих',
  idea: 'Идея',
  raincloud: 'Тучка',
  rainbow: 'Радуга',
  confetti: 'Конфетти',
  feedReady: 'Жду еду',
  eat: 'Ест',
  steam: 'Пар из ушей',
  bubbles: 'Пузырь',
  snake: 'Змейка',
  yawn: 'Зевок',
  dream: 'Сон про овечек',
  gears: 'Шестерёнки',
  bigheart: 'Большое сердце',
  crying: 'Ручьи слёз',
  sunglasses: 'Тёмные очки',
  sweat: 'Капля пота',
  scan: 'Сканер',
  overheat: 'Перегрев',
  lowbattery: 'Батарейка',
  clock: 'Часики',
  equalizer: 'Эквалайзер',
  snow: 'Снег',
  newyear: 'Новый год',
  birthday: 'День рождения',
  score: 'Счёт игры',
  bedtime: 'Пора спать',
  popcorn: 'Попкорн',
  mug: 'Кружка',
  tinker: 'Мастерит',
  find: 'Находка',
  yoyo: 'Йо-йо',
  radio: 'Радио',
  telescope: 'Телескоп',
  rocket: 'Запуск ракеты',
  moon: 'Луна',
  meteors: 'Звездопад',
  sculpt: 'Лепит снеговика',
  countdown: 'Отсчёт до Нового года',
  dreamDay: 'Сон про прожитый день',
  drawing: 'Рисует тебя',
  handshake: 'Секретное рукопожатие',
};

export const SCENE_NAMES = Object.keys(SCENES_LABELS) as SceneName[];

/** «фоновые» сценки: робот развлекает себя сам и уступает любым другим */
export const AMBIENT_SCENES: SceneName[] = ['fly', 'pingpong', 'sneeze', 'bubbles', 'snake', 'snow', 'equalizer'];

/** из чего выбирается «сюрприз» (двойной клик по животику) */
export const SURPRISE_SCENES: SceneName[] = [
  'fly',
  'pingpong',
  'sneeze',
  'bubbles',
  'snake',
  'idea',
  'confetti',
  'stars',
  'sunglasses',
  'bigheart',
  'rainbow',
  'gears',
  'scan',
  'yawn',
];

/** Форма одного глаза в базовых координатах (окно 300x300). */
export interface EyeShape {
  w: number;
  h: number;
  /** скругление углов */
  r: number;
  /** смещение относительно базовой позиции глаза */
  x: number;
  y: number;
  /** наклон верхнего века: >0 внутренний угол ниже (злость), <0 внешний ниже (грусть) */
  tilt: number;
  /** прикрытие верхним веком 0..1 */
  lid: number;
  /** вырез снизу 0..1: глаза-дуги ^ ^ */
  smile: number;
}

export interface BodyMotion {
  /** амплитуда «дыхания» (1 = масштаб 1.00..1.02) */
  breathe: number;
  /** подпрыгивания */
  bounce: number;
  /** дрожь */
  tremble: number;
  /** круговое покачивание головы (головокружение) */
  wobble: number;
  /** взмахи ручками */
  arms: number;
  /** постоянный наклон головы, рад */
  headTilt: number;
}

export type ParticleKind = 'heart' | 'z' | 'note' | 'tear' | 'question' | 'exclaim' | 'dots';

export interface EmotionDef {
  label: string;
  eyes: Partial<EyeShape>;
  left?: Partial<EyeShape>;
  right?: Partial<EyeShape>;
  glow: number;
  /** цвет глаз; null = цвет из настроек */
  color: string | null;
  /** 0..1, глаза-сердечки */
  heart: number;
  /** 0..1, глаза-спирали */
  spiral: number;
  /** интервал автоморгания, мс; null = не моргать */
  blink: [number, number] | null;
  /** множитель длительности моргания (>1 = медленнее) */
  blinkSlow: number;
  saccade: { range: number; every: [number, number] };
  /** насколько глаза следят за курсором, 0..1 */
  follow: number;
  /** покадровая дрожь глаз, px */
  jitter: number;
  /** постоянное смещение взгляда */
  gaze?: { x: number; y: number };
  body: Partial<BodyMotion>;
  /** частицы над головой */
  particle?: { kind: ParticleKind; every: number };
}

export const DEFAULT_EYE: EyeShape = { w: 46, h: 58, r: 19, x: 0, y: 0, tilt: 0, lid: 0, smile: 0 };

export const DEFAULT_BODY: BodyMotion = {
  breathe: 1,
  bounce: 0,
  tremble: 0,
  wobble: 0,
  arms: 0,
  headTilt: 0,
};

const base: Omit<EmotionDef, 'label' | 'eyes'> = {
  glow: 1,
  color: null,
  heart: 0,
  spiral: 0,
  blink: [2000, 6000],
  blinkSlow: 1,
  saccade: { range: 6, every: [700, 2600] },
  follow: 0.6,
  jitter: 0,
  body: {},
};

// Здесь только «позы покоя» эмоций. Как эмоция появляется, живёт и меняется со временем,
// описано в expressions.ts (сценки входа и поведение).
export const EMOTIONS: Record<EmotionName, EmotionDef> = {
  idle: { ...base, label: 'Спокойствие', eyes: {} },
  happy: {
    ...base,
    label: 'Радость',
    eyes: { w: 50, h: 44, r: 20, y: -4, smile: 0.78 },
    left: { smile: 0.82 },
    right: { smile: 0.72, h: 42 },
    glow: 1.25,
    blink: null,
    follow: 0.3,
    body: { arms: 0.5 },
  },
  love: {
    ...base,
    label: 'Любовь',
    // сердечки — короткая реакция на входе, потом мягкие закрытые дуги
    eyes: { w: 48, h: 34, r: 17, y: -2, smile: 0.88 },
    left: { x: 4 },
    right: { x: -4 },
    color: '#ff6f9a',
    glow: 1.3,
    blink: null,
    follow: 0.1,
    saccade: { range: 1, every: [1500, 3000] },
    body: { breathe: 1.6, arms: 0.25, headTilt: 0.06 },
    particle: { kind: 'heart', every: 900 },
  },
  scared: {
    ...base,
    label: 'Страх',
    eyes: { w: 32, h: 38, r: 16 },
    left: { x: 5 },
    right: { x: -5 },
    glow: 0.9,
    blink: [4000, 8000],
    saccade: { range: 14, every: [110, 320] },
    follow: 0,
    jitter: 1.4,
    body: { tremble: 0.8, breathe: 0.3 },
  },
  dizzy: {
    ...base,
    label: 'Головокружение',
    eyes: { w: 46, h: 46 },
    spiral: 1,
    blink: null,
    follow: 0,
    saccade: { range: 0, every: [1000, 2000] },
    body: { wobble: 1 },
  },
  sleepy: {
    ...base,
    label: 'Сонный',
    eyes: { h: 52, y: 4 },
    glow: 0.75,
    blink: null,
    follow: 0.1,
    saccade: { range: 2, every: [2500, 5000] },
    body: { breathe: 1.5 },
  },
  sleep: {
    ...base,
    label: 'Сон',
    eyes: { w: 42, h: 5, r: 2.5, y: 10 },
    glow: 0.5,
    blink: null,
    saccade: { range: 0, every: [3000, 5000] },
    follow: 0,
    body: { breathe: 2.2, headTilt: 0.05 },
    particle: { kind: 'z', every: 1400 },
  },
  curious: {
    ...base,
    label: 'Любопытство',
    eyes: {},
    left: { w: 51, h: 65, r: 22 },
    right: { w: 42, h: 50, lid: 0.14 },
    follow: 1,
    saccade: { range: 2, every: [800, 1800] },
    body: { headTilt: 0.07 },
  },
  dance: {
    ...base,
    label: 'Танец',
    // движения танца задаёт хореография (dance.ts), здесь только базовые глаза
    eyes: { h: 52, smile: 0.55 },
    glow: 1.2,
    blink: null,
    follow: 0.15,
    saccade: { range: 0, every: [1000, 2000] },
    body: { breathe: 0.3 },
  },
  sad: {
    ...base,
    label: 'Грусть',
    // форма: внешние уголки опущены (не путать с сонливостью: там веки ровные)
    eyes: { w: 44, h: 50, tilt: -0.6, lid: 0.16, y: 6 },
    color: '#6aa8ff',
    glow: 0.7,
    blink: [5000, 9000],
    blinkSlow: 2,
    follow: 0.05,
    saccade: { range: 1.5, every: [2000, 4000] },
    body: { breathe: 0.6, headTilt: -0.04 },
  },
  annoyed: {
    ...base,
    label: 'Раздражение',
    // один глаз прищурен, взгляд демонстративно отведён (см. expressions.ts)
    eyes: { w: 48, h: 46 },
    left: { lid: 0.46, tilt: 0.25 },
    right: { lid: 0.14, tilt: 0.1 },
    color: '#ffb347',
    glow: 1.05,
    blink: [3000, 6000],
    follow: 0,
    saccade: { range: 1, every: [1500, 3000] },
    body: {},
  },
  angry: {
    ...base,
    label: 'Злость',
    eyes: { w: 50, h: 42, r: 16, tilt: 0.8, lid: 0.28 },
    color: '#ff5a3c',
    glow: 1.35,
    blink: [4000, 7000],
    follow: 1,
    saccade: { range: 0.5, every: [1500, 3000] },
    body: { tremble: 0.3 },
  },
  surprised: {
    ...base,
    label: 'Удивление',
    eyes: { w: 52, h: 68, r: 26 },
    glow: 1.3,
    blink: null,
    follow: 0.5,
    saccade: { range: 2, every: [600, 1200] },
    body: { headTilt: -0.03 },
  },
  confused: {
    ...base,
    label: 'Замешательство',
    eyes: {},
    left: { w: 50, h: 64, r: 22 },
    right: { w: 40, h: 44, lid: 0.22, tilt: -0.2 },
    follow: 0,
    saccade: { range: 0, every: [1000, 2000] },
    body: { headTilt: 0.1 },
    particle: { kind: 'question', every: 1800 },
  },
  thinking: {
    ...base,
    label: 'Размышление',
    eyes: { w: 44, h: 52, lid: 0.12 },
    left: { lid: 0.2 },
    blink: null,
    follow: 0,
    saccade: { range: 0, every: [1000, 2000] },
    body: { headTilt: -0.06, breathe: 0.7 },
    particle: { kind: 'dots', every: 2200 },
  },
  proud: {
    ...base,
    label: 'Гордость',
    eyes: { w: 50, h: 44, r: 18, lid: 0.26, smile: 0.25, y: -3 },
    glow: 1.2,
    blink: [3500, 6000],
    blinkSlow: 1.6,
    follow: 0.2,
    gaze: { x: 0, y: -5 },
    saccade: { range: 1, every: [1500, 3000] },
    body: { headTilt: 0.04, arms: 0 },
  },
  shy: {
    ...base,
    label: 'Смущение',
    eyes: { w: 42, h: 46, r: 18, smile: 0.35 },
    glow: 0.95,
    blink: [2500, 4500],
    follow: 0,
    saccade: { range: 1, every: [1500, 3000] },
    body: { headTilt: -0.08 },
  },
};

export const EMOTION_NAMES = Object.keys(EMOTIONS) as EmotionName[];

/** клавиши отладки в окне робота, по порядку EMOTION_NAMES */
export const EMOTION_KEYS = '1234567890-=qwert';

export function eyeTarget(def: EmotionDef, side: 'left' | 'right'): EyeShape {
  return { ...DEFAULT_EYE, ...def.eyes, ...def[side] };
}

export function bodyTarget(def: EmotionDef): BodyMotion {
  return { ...DEFAULT_BODY, ...def.body };
}
