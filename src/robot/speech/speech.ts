import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import type { BubbleSay } from '../../bubble/types';
import { BASE } from '../renderer';
import type { RobotContext } from '../types';
import { sleepTalk } from './markov';
import { phrase, type PhraseData, type Topic } from './phrases';

/** как часто Mimi говорит в облачке */
export type Chatter = 'often' | 'sometimes' | 'never';

/**
 * major — ответ на то, что произошло (вернулись, игра, находка): говорит почти всегда;
 * minor — мелочи (клик, край экрана): иногда; ambient — сам по себе: редко;
 * script — реплики сценки (двойник): звучат по сценарию, без пауз между ними.
 */
type Kind = 'major' | 'minor' | 'ambient' | 'script';

const KIND: Record<Topic, Kind> = {
  welcome: 'major',
  welcomeLong: 'major',
  morning: 'major',
  find: 'minor',
  findNew: 'major',
  findLegendary: 'major',
  tinkerOk: 'minor',
  tinkerOops: 'minor',
  bedtime: 'major',
  focus: 'major',
  break: 'major',
  breakAgain: 'major',
  gameStart: 'minor',
  handRight: 'minor',
  handWrong: 'minor',
  youWon: 'major',
  mimiWon: 'major',
  chaseEnd: 'major',
  ballTired: 'minor',
  purr: 'minor',
  dizzy: 'minor',
  edge: 'minor',
  click: 'minor',
  angry: 'minor',
  idle: 'ambient',
  mimiBirthday: 'major',
  diary: 'minor',
  forgive: 'major',
  thanks: 'major',
  thanksBall: 'minor',
  wary: 'minor',
  showFind: 'major',
  early: 'major',
  late: 'major',
  expected: 'major',
  restHint: 'major',
  invitePlay: 'major',
  projectStart: 'major',
  projectNeeds: 'minor',
  projectWork: 'minor',
  projectAlmost: 'major',
  projectDone: 'major',
  missedJump: 'minor',
  retryJump: 'minor',
  discovery: 'major',
  dodge: 'major',
  caught: 'major',
  whistle: 'major',
  fakeSleep: 'major',
  pokeCursor: 'major',
  patCursor: 'major',
  twinFirst: 'script',
  twinAgain: 'script',
  twinMirror: 'script',
  twinCatch: 'script',
  twinGone: 'script',
  callOver: 'minor',
  moonFull: 'major',
  moonNew: 'minor',
  moonWax: 'minor',
  moonWane: 'minor',
  meteor: 'major',
  wish: 'major',
  seasonWinter: 'major',
  seasonSummer: 'major',
  seasonSpring: 'major',
  seasonAutumn: 'major',
  parcel: 'major',
  newLand: 'major',
  landGone: 'minor',
  offline: 'major',
  online: 'minor',
  photo: 'major',
  binEmpty: 'minor',
  snowmanStart: 'major',
  snowman: 'minor',
  snowmanDone: 'major',
  snowmanMelt: 'major',
  newYear: 'script',
  dreamTell: 'minor',
  recall: 'major',
  drawCreature: 'major',
  drawHand: 'major',
  drawPerson: 'major',
  drawFriends: 'major',
  handshakeInvent: 'script',
  handshakeRemind: 'script',
  handshakeYourTurn: 'script',
  handshakeAgain: 'script',
  handshakeLater: 'script',
  handshakeMiss: 'script',
  handshakeLearned: 'script',
  handshakeDone: 'major',
  handshakeOffer: 'major',
  spin: 'major',
  tickle: 'minor',
  lullaby: 'major',
  tasteImage: 'major',
  tasteMusic: 'major',
  tasteVideo: 'major',
  tasteText: 'major',
  tasteCode: 'major',
  tasteTable: 'major',
  tasteArchive: 'major',
  tasteSpicy: 'major',
  tasteFolder: 'major',
  tasteMystery: 'major',
  tasteFavorite: 'major',
  tasteFeast: 'major',
  tasteHeavy: 'major',
  tasteTiny: 'major',
  guestFirst: 'script',
  guestHello: 'script',
  guestHelloFrom: 'script',
  guestDance: 'script',
  guestSneeze: 'script',
  guestGift: 'script',
  guestBye: 'script',
  guestLater: 'major',
  // ответы на просьбу из меню — сразу, без пауз между репликами
  feedHint: 'script',
  goodnight: 'script',
  letsDance: 'script',
};

/** голос под текст: характер писков по теме */
const VOICE: Partial<Record<Topic, string>> = {
  tinkerOops: 'confused',
  bedtime: 'sleepy',
  breakAgain: 'curious',
  handWrong: 'tease',
  mimiWon: 'proud',
  youWon: 'yay',
  chaseEnd: 'yay',
  findNew: 'yay',
  findLegendary: 'yay',
  ballTired: 'sleepy',
  purr: 'love',
  dizzy: 'dizzy',
  edge: 'scared',
  angry: 'angry',
  idle: 'thinking',
  welcomeLong: 'greeting',
  welcome: 'greeting',
  mimiBirthday: 'yay',
  forgive: 'relaxed',
  thanks: 'love',
  thanksBall: 'yay',
  wary: 'scared',
  showFind: 'yay',
  early: 'surprised',
  late: 'greeting',
  expected: 'greeting',
  restHint: 'curious',
  invitePlay: 'curious',
  projectStart: 'curious',
  projectNeeds: 'thinking',
  projectDone: 'yay',
  missedJump: 'confused',
  retryJump: 'proud',
  discovery: 'curious',
  dodge: 'tease',
  caught: 'yay',
  whistle: 'surprised',
  fakeSleep: 'tease',
  pokeCursor: 'curious',
  patCursor: 'love',
  twinFirst: 'scared',
  twinAgain: 'surprised',
  twinMirror: 'annoyed',
  twinCatch: 'proud',
  twinGone: 'confused',
  callOver: 'relaxed',
  moonFull: 'yay',
  moonNew: 'confused',
  moonWax: 'curious',
  moonWane: 'curious',
  meteor: 'surprised',
  wish: 'love',
  seasonWinter: 'curious',
  seasonSummer: 'yay',
  seasonSpring: 'yay',
  seasonAutumn: 'curious',
  parcel: 'surprised',
  newLand: 'yay',
  landGone: 'confused',
  offline: 'confused',
  online: 'yay',
  photo: 'surprised',
  binEmpty: 'scared',
  snowmanStart: 'yay',
  snowman: 'happy',
  snowmanDone: 'proud',
  snowmanMelt: 'sad',
  newYear: 'yay',
  dreamTell: 'sleepy',
  recall: 'love',
  drawCreature: 'proud',
  drawHand: 'proud',
  drawPerson: 'curious',
  drawFriends: 'love',
  handshakeInvent: 'yay',
  handshakeRemind: 'curious',
  handshakeYourTurn: 'curious',
  handshakeAgain: 'tease',
  handshakeLater: 'relaxed',
  handshakeMiss: 'tease',
  handshakeLearned: 'yay',
  handshakeDone: 'love',
  handshakeOffer: 'curious',
  spin: 'dizzy',
  tickle: 'tease',
  lullaby: 'sleepy',
  tasteImage: 'yay',
  tasteMusic: 'yay',
  tasteVideo: 'happy',
  tasteText: 'thinking',
  tasteCode: 'proud',
  tasteTable: 'happy',
  tasteArchive: 'confused',
  tasteSpicy: 'surprised',
  tasteFolder: 'surprised',
  tasteMystery: 'curious',
  tasteFavorite: 'love',
  tasteFeast: 'yay',
  tasteHeavy: 'sleepy',
  tasteTiny: 'curious',
  guestFirst: 'surprised',
  guestHello: 'greeting',
  guestHelloFrom: 'greeting',
  guestDance: 'yay',
  guestSneeze: 'tease',
  guestGift: 'love',
  guestBye: 'goodbye',
  guestLater: 'confused',
  feedHint: 'curious',
  goodnight: 'sleepy',
  letsDance: 'yay',
};

/** что можно сказать в тихом режиме (фокус, кино) */
const QUIET_OK: Topic[] = ['focus', 'break', 'breakAgain'];

/** паузы между репликами, мс, и шанс сказать мелочь */
const PACE: Record<Exclude<Chatter, 'never'>, { major: number; minor: number; ambient: number; minorChance: number }> = {
  often: { major: 5000, minor: 12_000, ambient: 90_000, minorChance: 0.8 },
  sometimes: { major: 10_000, minor: 40_000, ambient: 5 * 60_000, minorChance: 0.4 },
};

const CPS = 26;

export interface Speech {
  say(topic: Topic, data?: PhraseData): void;
  /** замолчать сейчас же: отменить готовую реплику и спрятать облачко */
  hush(): void;
  dispose(): void;
}

/**
 * Реплики в облачке над головой: короткие фразы без ИИ (шаблоны), во сне — бормотание
 * (цепь Маркова). Под текст пищит живой голос. Не болтлив: паузы и шансы зависят
 * от настройки «Реплики», в «не беспокоить» молчит.
 */
export function setupSpeech(ctx: RobotContext): Speech {
  const { tracker, brain, sound } = ctx;
  if (!tracker) return { say() {}, hush() {}, dispose() {} };

  let lastAt = -Infinity;
  let lastAmbient = performance.now();
  let speaking = false;
  let ready: Promise<void> | null = null;
  let visible = true;
  /** реплика, которая вот-вот прозвучит */
  let pending: { timer: number; kind: Kind } | null = null;
  const unlisten: Promise<() => void>[] = [];

  /** точка чуть выше макушки робота */
  const anchor = () => {
    const k = tracker.k;
    return { x: Math.round(tracker.x + (BASE / 2) * k), y: Math.round(tracker.y + 44 * k) };
  };

  const ensureBubble = () => {
    if (!ready) {
      ready = new Promise<void>((resolve) => {
        const off = listen('bubble-ready', () => {
          void off.then((f) => f());
          resolve();
        });
        void invoke('open_bubble').catch(() => resolve());
        // не дождались — всё равно попробуем
        window.setTimeout(resolve, 3000);
      });
    }
    return ready;
  };

  const speak = async (text: string, voice: string) => {
    speaking = true;
    lastAt = performance.now();
    await ensureBubble();
    const s = ctx.settings();
    const msg: BubbleSay = { text, anchor: anchor(), accent: s.eyeColor, cps: CPS };
    void emitTo('bubble', 'bubble-say', msg);
    sound.speakText([...text].length / CPS, voice);
  };

  const allowed = (topic: Topic | 'sleep') => {
    const s = ctx.settings();
    if (s.chatter === 'never' || s.dnd || !visible) return false;
    // на созвоне — ни слова, даже про перерыв
    if (ctx.quietFor('call')) return false;
    if (ctx.game.active && topic === 'idle') return false;
    if (brain.quiet && !QUIET_OK.includes(topic as Topic)) return false;
    return true;
  };

  const say = (topic: Topic, data: PhraseData = {}) => {
    if (!allowed(topic)) return;
    const pace = PACE[ctx.settings().chatter as Exclude<Chatter, 'never'>];
    const kind = KIND[topic];
    const now = performance.now();
    // уже собрался что-то сказать: важное заменяет мелочь, остальное ждёт своей очереди
    if (pending) {
      const wins = kind === 'script' || (kind === 'major' && pending.kind !== 'major' && pending.kind !== 'script');
      if (!wins) return;
      clearTimeout(pending.timer);
      pending = null;
    }
    if (kind !== 'script' && now - lastAt < pace[kind === 'ambient' ? 'minor' : kind]) return;
    // болтливый говорит охотнее, молчаливый — реже
    if (kind === 'minor' && Math.random() > pace.minorChance * (0.5 + ctx.trait('chattiness'))) return;
    // чуть позже реакции: сначала эмоция на лице, потом слова
    const timer = window.setTimeout(() => {
      pending = null;
      void speak(phrase(topic, data), VOICE[topic] ?? 'happy');
    }, 350);
    pending = { timer, kind };
  };

  // сам по себе: изредка мысль вслух, во сне — бормотание
  const ambient = window.setInterval(() => {
    const s = ctx.settings();
    if (s.chatter === 'never' || speaking) return;
    const now = performance.now();
    if (now - lastAmbient < PACE[s.chatter].ambient / (0.5 + ctx.trait('chattiness'))) return;
    if (brain.asleep && allowed('sleep') && Math.random() < 0.5) {
      lastAmbient = now;
      void speak(sleepTalk(), 'sleepy');
    } else if (brain.emotion === 'idle' && allowed('idle') && Math.random() < 0.3) {
      lastAmbient = now;
      say('idle');
    }
  }, 20_000);

  // облачко едет за роботом
  const offMove = tracker.onMove(() => {
    if (speaking) void emitTo('bubble', 'bubble-anchor', anchor());
  });
  unlisten.push(
    listen('bubble-done', () => (speaking = false)),
    // робот спрятался — облачко тоже
    listen('farewell', () => {
      visible = false;
      if (speaking) void emitTo('bubble', 'bubble-hide');
    }),
    listen<boolean>('main-visible', ({ payload }) => (visible = payload)),
    listen<{ full: boolean }>('fullscreen', ({ payload }) => {
      if (payload.full && speaking) void emitTo('bubble', 'bubble-hide');
    }),
  );

  if (import.meta.env.DEV) Object.assign(window, { mimiSay: say, mimiSleepTalk: () => void speak(sleepTalk(), 'sleepy') });

  return {
    say,
    hush() {
      if (pending) clearTimeout(pending.timer);
      pending = null;
      if (speaking) void emitTo('bubble', 'bubble-hide');
    },
    dispose() {
      clearInterval(ambient);
      if (pending) clearTimeout(pending.timer);
      offMove();
      for (const u of unlisten) void u.then((f) => f());
    },
  };
}
