// Выразительность: как эмоции появляются (вход), живут во времени (поведение) и какие
// бывают короткие реакции. Всё — функции времени, которые возвращают «накладку» (Overlay)
// поверх базовой позы эмоции из emotions.ts. Принципы из анимации Disney: подготовка
// (anticipation), перелёт и дотягивание (overshoot, их дают пружины рендерера),
// плавные разгон и торможение, вторичные движения (ручки, голова), тайминг с паузами.

import { blinkAt, hold, hop, noise, pulse, ramp, slowBlink } from './anim';
import type { EmotionName, EyeShape, ParticleKind, ReactionName } from './emotions';

export interface BodyOverlay {
  x?: number;
  y?: number;
  /** >0 сплющивание, <0 вытягивание */
  squash?: number;
  lean?: number;
  headTilt?: number;
  headY?: number;
  turn?: number;
  armL?: number;
  armR?: number;
  /** дополнительная дрожь */
  tremble?: number;
}

export type MouthKind = 'smile' | 'w' | 'o' | 'flat' | 'wobble' | 'yawn';

export interface Overlay {
  /** вес «абсолютных» полей (eyes, left, right, gaze, heart, spiral, scale) внутри сценки, 0..1 */
  w?: number;
  eyes?: Partial<EyeShape>;
  left?: Partial<EyeShape>;
  right?: Partial<EyeShape>;
  /** множители ширины и высоты глаза */
  scaleL?: [number, number];
  scaleR?: [number, number];
  /** множители открытости [левый, правый] — для морганий и прищуров без пружин */
  open?: [number, number];
  /** абсолютная цель взгляда (вместо курсора и саккад) */
  gaze?: { x: number; y: number };
  gazeAdd?: { x: number; y: number };
  /** переопределить, насколько глаза следят за курсором */
  follow?: number;
  /** 0..1: глушит саккады и дрожь глаз (замирание) */
  still?: number;
  /** множитель дрожи глаз */
  jitter?: number;
  /** 0..1: успокаивает покачивание и дрожь тела из базовой позы */
  settle?: number;
  body?: BodyOverlay;
  /** множитель свечения */
  glow?: number;
  heart?: number;
  spiral?: number;
  /** множитель скорости вращения спиралей */
  spin?: number;
  mouth?: { kind: MouthKind; amount: number };
  blush?: number;
  /** 0..1: слёзы */
  tears?: number;
}

export interface ExprCtx {
  /** секунды от начала */
  t: number;
  /** сила: ~0.5 слабо, 1 обычно, 1.5+ сильно */
  intensity: number;
  /** зерно случайности: каждая сценка чуть-чуть своя */
  seed: number;
  /** где курсор по горизонтали относительно робота, -1..1 (0 — нет курсора) */
  cursorX: number;
}

export interface Expression {
  /** длительность, с; Infinity — пока длится эмоция */
  duration: number;
  fadeIn?: number;
  fadeOut?: number;
  /** частица в момент старта */
  emit?: ParticleKind;
  frame(c: ExprCtx): Overlay;
}

const side = (x: number) => (x >= 0 ? 1 : -1);

// ---------- поведение эмоций (пока эмоция активна) ----------

export const BEHAVIORS: Partial<Record<EmotionName, Expression>> = {
  happy: {
    duration: Infinity,
    frame({ t, intensity }) {
      const light = intensity < 0.8;
      const strong = intensity >= 1.3;
      return {
        eyes: light ? { smile: 0.55, h: 48 } : undefined,
        // короткое счастливое моргание-прищур
        open: [blinkAt(t, 0.95, 0.26), blinkAt(t, 0.98, 0.26)],
        glow: 1 + (strong ? 0.3 : 0.12) * pulse(t, 0.35, 0.3),
        body: {
          headTilt: 0.05 * Math.sin(t * 2.2),
          armL: strong ? 0.7 * Math.abs(Math.sin(t * 7)) : 0,
          armR: strong ? 0.7 * Math.abs(Math.sin(t * 7 + 1.2)) : 0,
        },
        mouth: strong ? { kind: 'smile', amount: hold(t, 0.05, 0.2, 1.8, 2.3) } : undefined,
      };
    },
  },

  love: {
    duration: Infinity,
    frame({ t, intensity }) {
      // сердечки — короткая реакция, при повторной ласке дольше
      const hearts = hold(t, 0, 0.2, 1.2 + 0.5 * Math.max(0, intensity - 1), 1.7 + 0.5 * Math.max(0, intensity - 1));
      // сердцебиение: два удара за цикл
      const ph = t % 1.1;
      const beat = pulse(ph, 0.05, 0.05) + 0.7 * pulse(ph, 0.27, 0.05);
      // долгое довольное закрывание глаз
      const content = t > 2.2 ? slowBlink(t % 4.6, 2.6, 0.45, 0.9, 0.55) : 1;
      return {
        w: hearts,
        heart: 1,
        open: [content, content],
        glow: 1 + 0.35 * beat,
        blush: 0.55 * ramp(t, 0.8, 1.8),
        mouth: { kind: 'smile', amount: 0.5 * ramp(t, 1.4, 2) },
      };
    },
  },

  scared: {
    duration: Infinity,
    frame({ t, intensity }) {
      const strong = intensity >= 1.3;
      // со временем немного успокаивается: дрожь стихает, глаза чуть уменьшаются
      const calm = 0.55 * ramp(t, 1.5, 6);
      const s = (strong ? 0.86 : 1.05) * (1 - 0.08 * calm);
      return {
        scaleL: [s, s],
        scaleR: [s, s],
        jitter: (strong ? 1.7 : 0.8) * (1 - calm),
        body: { lean: -0.03 * intensity, headY: -1.5, tremble: strong ? 0.7 * (1 - calm) : 0 },
        tears: strong ? ramp(t, 1.2, 2) : 0,
        mouth: strong ? { kind: 'wobble', amount: 0.8 } : { kind: 'flat', amount: 0.35 },
      };
    },
  },

  dizzy: {
    duration: Infinity,
    frame({ t, intensity }) {
      const k = Math.max(0.8, intensity);
      // постепенно восстанавливается, а не крутится бесконечно
      const rec = ramp(t, 1.0 * k, 2.6 * k);
      const wob = 1 - rec * 0.8;
      // один глаз периодически закрывается
      const closeR = 1 - 0.85 * hold(t % 1.5, 0.9, 1.0, 1.15, 1.35) * (1 - rec);
      return {
        w: 1,
        spiral: 1 - rec,
        spin: 1.5 - 1.2 * ramp(t, 0, 2.2 * k),
        left: { x: -4 * (1 - rec) + 3 * Math.sin(t * 4.3) * wob, y: 3 * Math.sin(t * 5) * wob },
        right: { x: 4 * (1 - rec) + 3 * Math.sin(t * 3.7 + 1) * wob, y: 3 * Math.sin(t * 5.6 + 2) * wob },
        open: [1, closeR],
        settle: rec * 0.85,
      };
    },
  },

  sleepy: {
    duration: Infinity,
    frame({ t }) {
      // маленькая сценка: веки опускаются, глаз пытается открыться, правый сдаётся раньше,
      // последнее медленное моргание, потом почти закрыты и «дышит» свечение
      const lid = (u: number) =>
        Math.min(
          0.93,
          0.25 +
            0.35 * ramp(u, 0, 2.2) -
            0.33 * hold(u, 2.4, 2.6, 2.9, 3.6) +
            0.22 * ramp(u, 3.6, 6) -
            0.3 * hold(u, 6.6, 6.8, 7.0, 7.7) +
            0.25 * ramp(u, 8.2, 9.8),
        );
      const last = slowBlink(t, 8.1, 0.7, 0.5, 0.9);
      const breathe = t > 9.5 ? 0.85 + 0.15 * Math.sin(t * 1.3) : 1;
      return {
        w: 1,
        left: { lid: lid(t) },
        right: { lid: lid(t + 0.9) },
        open: [Math.max(0.35, last), Math.max(0.3, last)],
        gaze: { x: 2 * Math.sin(t * 0.35), y: 2 + 5 * ramp(t, 0, 6) },
        glow: breathe,
        body: { headY: 3 * ramp(t, 3, 9), headTilt: 0.06 * ramp(t, 4, 9) },
      };
    },
  },

  sleep: {
    duration: Infinity,
    frame({ t }) {
      return { glow: 0.8 + 0.3 * Math.sin(t * 1.2) };
    },
  },

  sad: {
    duration: Infinity,
    frame({ t }) {
      // взгляд постепенно опускается, веки тяжелеют, глаза чуть меньше;
      // иногда медленно поднимает взгляд и снова опускает
      const sink = ramp(t, 0, 3.5);
      const up = hold(t % 8, 4.5, 5.6, 6.2, 7.9);
      const s = 1 - 0.08 * sink;
      return {
        w: 1,
        eyes: { lid: 0.16 + 0.17 * sink - 0.1 * up },
        scaleL: [s, s],
        scaleR: [s, s],
        gaze: { x: 3 * Math.sin(t * 0.4), y: 2 + 9 * sink - 9 * up },
        glow: 1 - 0.12 * sink,
        body: { headY: 3 * sink - 2 * up },
      };
    },
  },

  curious: {
    duration: Infinity,
    frame({ t, seed }) {
      // иногда быстро переводит взгляд на что-то ещё и обратно на курсор
      const period = 2.4;
      const i = Math.floor(t / period);
      const local = t - i * period;
      const dart = hold(local, 1.6, 1.64, 1.9, 2.0);
      return {
        gazeAdd: { x: (noise(seed, i) - 0.5) * 44 * dart, y: (noise(seed, i + 50) - 0.5) * 22 * dart },
      };
    },
  },

  annoyed: {
    duration: Infinity,
    frame({ t, cursorX }) {
      // демонстративно отводит взгляд от курсора, иногда косится на него
      const away = -side(cursorX);
      const peek = hold(t % 3.4, 2.4, 2.5, 2.8, 2.95);
      return {
        w: 1,
        gaze: { x: away * 17 * (1 - peek) - away * 10 * peek, y: -3 },
        body: { turn: away * 0.35 * (1 - peek), headTilt: away * 0.05 },
      };
    },
  },

  angry: {
    duration: Infinity,
    frame({ t }) {
      return {
        glow: 1 + 0.15 * Math.sin(t * 6),
        body: { headY: 2, lean: 0.02 },
      };
    },
  },

  confused: {
    duration: Infinity,
    frame({ t }) {
      // взгляд мечется в стороны, голова наклоняется туда-сюда, иногда несинхронно моргает
      const i = Math.floor(t / 0.7);
      const target = i % 2 ? 12 : -12;
      const prev = -target;
      const u = ramp(t - i * 0.7, 0, 0.18);
      const tb = t % 2.6;
      return {
        w: 1,
        gaze: { x: prev + (target - prev) * u, y: -2 },
        open: [blinkAt(tb, 2.0, 0.16), blinkAt(tb, 2.2, 0.16)],
        body: { headTilt: 0.06 * Math.sin(t * 1.5) },
      };
    },
  },

  thinking: {
    duration: Infinity,
    frame({ t }) {
      const b = slowBlink(t % 3.3, 2.3, 0.28, 0.15, 0.4);
      return {
        w: 1,
        gaze: { x: 10 + 4 * Math.sin(t * 0.9), y: -13 + 2 * Math.sin(t * 1.3) },
        open: [b, b],
        body: { armR: 0.9 * ramp(t, 0.2, 0.6) + 0.1 * Math.sin(t * 2) },
        mouth: { kind: 'flat', amount: 0.35 * ramp(t, 0.3, 0.8) },
      };
    },
  },

  proud: {
    duration: Infinity,
    frame({ t }) {
      return {
        glow: 1.05 + 0.05 * Math.sin(t * 2),
        body: { headY: -3, lean: -0.03, armL: 0.45, armR: 0.45 },
        mouth: { kind: 'smile', amount: 0.6 },
      };
    },
  },

  shy: {
    duration: Infinity,
    frame({ t, cursorX }) {
      // смотрит вниз и в сторону, украдкой поглядывает на курсор
      const peek = hold(t % 3, 2.0, 2.1, 2.35, 2.55);
      const s = 0.92;
      return {
        w: 1,
        gaze: { x: -10 * (1 - peek) + 10 * cursorX * peek, y: 10 * (1 - peek) },
        scaleL: [s, s],
        scaleR: [s, s],
        blush: ramp(t, 0, 0.6),
        body: { armL: -0.25, armR: -0.25, turn: -0.25 * (1 - peek) },
      };
    },
  },
};

// ---------- сценки входа в эмоцию ----------

export const ENTRIES: Partial<Record<EmotionName, Expression>> = {
  happy: {
    duration: 1.0,
    frame({ t, intensity }) {
      const k = intensity < 0.8 ? 0.35 : intensity;
      return {
        // глаза быстро сжимаются и раскрываются уже дугами
        open: [blinkAt(t, 0.07, 0.14), blinkAt(t, 0.08, 0.14)],
        body: {
          // подготовка, затем два подпрыгивания
          squash: 0.7 * pulse(t, 0.05, 0.04) + 0.6 * k * pulse(t, 0.41, 0.03) + 0.5 * k * pulse(t, 0.74, 0.03),
          y: hop(t, 0.1, 0.31, 7 * k) + hop(t, 0.45, 0.29, 5 * k),
          armL: 0.8 * k * hold(t, 0.08, 0.15, 0.7, 0.85),
          armR: 0.8 * k * hold(t, 0.08, 0.15, 0.7, 0.85),
        },
      };
    },
  },
  scared: {
    duration: 0.5,
    frame({ t, intensity }) {
      // резкое расширение глаз и короткая фиксация, потом мелкие быстрые движения
      return {
        w: hold(t, 0, 0.02, 0.24, 0.42),
        eyes: { w: 54, h: 70, r: 27 },
        still: hold(t, 0, 0.01, 0.26, 0.36),
        body: { y: hop(t, 0, 0.24, 6 * intensity), lean: -0.05 * hold(t, 0, 0.05, 0.3, 0.5), squash: -0.6 * pulse(t, 0.03, 0.04) },
      };
    },
  },
  surprised: {
    duration: 0.95,
    emit: 'exclaim',
    frame({ t }) {
      // расширение — пауза — моргание
      return {
        still: hold(t, 0, 0.01, 0.45, 0.5),
        open: [blinkAt(t, 0.62, 0.2), blinkAt(t, 0.63, 0.2)],
        body: { y: hop(t, 0, 0.22, 5), headY: -3 * hold(t, 0, 0.05, 0.3, 0.6), armL: 0.9 * hold(t, 0, 0.05, 0.4, 0.7), armR: 0.9 * hold(t, 0, 0.05, 0.4, 0.7) },
        mouth: { kind: 'o', amount: hold(t, 0, 0.04, 0.35, 0.6) },
      };
    },
  },
  curious: {
    duration: 0.5,
    frame({ t }) {
      // короткое удивление: что это там двигается?
      const k = hold(t, 0, 0.05, 0.2, 0.45);
      return { scaleL: [1 + 0.1 * k, 1 + 0.14 * k], scaleR: [1 + 0.1 * k, 1 + 0.14 * k], body: { y: hop(t, 0, 0.2, 3) } };
    },
  },
  angry: {
    duration: 0.6,
    frame({ t }) {
      // подготовка: глаза на миг шире, потом резко сужаются; «топает» корпусом
      return {
        w: hold(t, 0, 0.02, 0.08, 0.16),
        eyes: { h: 62, lid: 0, tilt: 0 },
        body: { headY: -3 * pulse(t, 0.06, 0.05), squash: 0.9 * pulse(t, 0.18, 0.05), tremble: 0.8 * hold(t, 0.15, 0.2, 0.4, 0.6) },
      };
    },
  },
  annoyed: {
    duration: 0.7,
    frame({ t }) {
      // закатывает глаза
      const u = ramp(t, 0.05, 0.55);
      return {
        w: hold(t, 0, 0.05, 0.5, 0.7),
        gaze: { x: -14 * Math.cos(Math.PI * u), y: -12 * Math.sin(Math.PI * u) },
      };
    },
  },
  confused: {
    duration: 0.4,
    emit: 'question',
    frame({ t }) {
      return { body: { headTilt: 0.12 * hold(t, 0, 0.1, 0.25, 0.4) } };
    },
  },
  thinking: { duration: 0.1, emit: 'dots', frame: () => ({}) },
  proud: {
    duration: 0.6,
    frame({ t }) {
      return { body: { y: hop(t, 0.05, 0.3, 4), squash: 0.5 * pulse(t, 0.36, 0.04) } };
    },
  },
  shy: {
    duration: 1.0,
    frame({ t }) {
      // короткое закрывание глаз от смущения
      const c = 1 - 0.9 * hold(t, 0.25, 0.35, 0.75, 0.95);
      return { open: [c, c] };
    },
  },
};

// ---------- короткие реакции ----------

export const REACTION_CLIPS: Record<ReactionName, Expression> = {
  greeting: {
    duration: 2.0,
    frame({ t }) {
      const wave = hold(t, 0.1, 0.25, 1.4, 1.7);
      return {
        w: hold(t, 0.05, 0.2, 1.55, 1.95),
        eyes: { smile: 0.78, h: 46, y: -3 },
        open: [blinkAt(t, 1.75, 0.22), blinkAt(t, 1.77, 0.22)],
        body: {
          y: hop(t, 0.08, 0.3, 6),
          squash: 0.6 * pulse(t, 0.06, 0.03) + 0.5 * pulse(t, 0.38, 0.03),
          armR: wave * (1.35 + 0.35 * Math.sin((t - 0.25) * 13)),
          headTilt: 0.08 * hold(t, 0.2, 0.4, 1.4, 1.8),
        },
        mouth: { kind: 'smile', amount: wave },
      };
    },
  },
  goodbye: {
    duration: 1.9,
    frame({ t }) {
      const wave = hold(t, 0.05, 0.25, 1.1, 1.4);
      const close = 1 - 0.85 * ramp(t, 1.05, 1.6);
      return {
        w: hold(t, 0.05, 0.2, 1.7, 1.9),
        eyes: { smile: 0.5, h: 48 },
        open: [close, close],
        body: { armL: wave * (1.25 + 0.3 * Math.sin(t * 10)), headY: 4 * ramp(t, 1.0, 1.5), headTilt: -0.06 * wave },
        mouth: { kind: 'smile', amount: 0.6 * wave },
      };
    },
  },
  confused_blink: {
    duration: 1.1,
    emit: 'question',
    frame({ t }) {
      return {
        w: hold(t, 0, 0.1, 0.85, 1.1),
        left: { h: 60, w: 50 },
        right: { lid: 0.22, h: 48 },
        // моргает глазами по очереди
        open: [blinkAt(t, 0.18, 0.18), blinkAt(t, 0.42, 0.2)],
        gazeAdd: { x: 6 * Math.sin(t * 9) * hold(t, 0.5, 0.6, 0.9, 1.0), y: -2 },
        body: { headTilt: 0.12 * hold(t, 0.05, 0.25, 0.75, 1.05) },
      };
    },
  },
  giggle: {
    duration: 1.3,
    frame({ t }) {
      const k = hold(t, 0, 0.08, 1.0, 1.3);
      const shake = Math.abs(Math.sin(t * 26));
      return {
        w: k,
        eyes: { smile: 0.86, h: 40, y: -3 },
        open: [0.85 + 0.15 * Math.sin(t * 31), 0.85 + 0.15 * Math.sin(t * 31 + 0.6)],
        body: { y: -2.5 * shake * k, squash: 0.25 * shake * k, headTilt: 0.07 * Math.sin(t * 13) * k, armL: 0.3 * k, armR: 0.3 * k },
        mouth: { kind: 'w', amount: k },
        glow: 1 + 0.15 * k,
      };
    },
  },
  startled: {
    duration: 0.9,
    emit: 'exclaim',
    frame({ t }) {
      // короткий всплеск: прыжок, огромные глаза, пауза, двойное моргание — и всё прошло
      // (в отличие от страха, который длится и дрожит)
      const k = hold(t, 0, 0.02, 0.3, 0.55);
      const b = blinkAt(t, 0.5, 0.14) * blinkAt(t, 0.66, 0.14);
      return {
        w: k,
        eyes: { w: 56, h: 72, r: 28 },
        still: hold(t, 0, 0.01, 0.3, 0.45),
        open: [b, b],
        body: {
          y: hop(t, 0, 0.28, 9),
          squash: -0.8 * hold(t, 0, 0.02, 0.1, 0.2) + 0.9 * pulse(t, 0.3, 0.04),
          headY: -3 * k,
          armL: 1.2 * hold(t, 0, 0.04, 0.3, 0.6),
          armR: 1.2 * hold(t, 0, 0.04, 0.3, 0.6),
        },
        mouth: { kind: 'o', amount: hold(t, 0, 0.03, 0.3, 0.5) },
        glow: 1 + 0.4 * k,
      };
    },
  },
  relaxed: {
    duration: 2.4,
    frame({ t }) {
      // глаза мягко закрываются, «выдох», и снова открываются
      const k = hold(t, 0.3, 1.0, 1.6, 2.3);
      const c = 1 - 0.82 * hold(t, 0.2, 0.8, 1.5, 2.1);
      return {
        w: hold(t, 0.1, 0.4, 1.9, 2.4),
        eyes: { smile: 0.45, lid: 0.12 },
        open: [c, c],
        body: { headY: 3 * k, squash: 0.35 * k, armL: -0.15 * k, armR: -0.15 * k },
        glow: 1 - 0.2 * k,
        mouth: { kind: 'smile', amount: 0.5 * k },
      };
    },
  },
  attention: {
    duration: 1.0,
    frame({ t }) {
      // заметил пользователя: глаза чуть шире, взгляд на курсор, двойное моргание
      const k = hold(t, 0, 0.05, 0.6, 1.0);
      const b = blinkAt(t, 0.25, 0.12) * blinkAt(t, 0.42, 0.12);
      return {
        scaleL: [1 + 0.1 * k, 1 + 0.14 * k],
        scaleR: [1 + 0.1 * k, 1 + 0.14 * k],
        follow: 1,
        open: [b, b],
        body: { y: hop(t, 0.02, 0.2, 3), headY: -2 * k },
      };
    },
  },
  // реакции проказника (life/pranks.ts)
  wink: {
    duration: 1.3,
    frame({ t }) {
      // озорное подмигивание: один глаз жмурится улыбкой, голова набок, подскок
      const k = hold(t, 0, 0.1, 1.0, 1.3);
      const shut = hold(t, 0.12, 0.22, 0.75, 0.95);
      return {
        w: k,
        eyes: { smile: 0.45 },
        right: { smile: 0.9 },
        open: [1, 1 - 0.88 * shut],
        follow: 1,
        body: { headTilt: -0.1 * k, y: hop(t, 0.1, 0.25, 3) },
        mouth: { kind: 'smile', amount: 0.8 * k },
      };
    },
  },
  whistle: {
    duration: 2.8,
    emit: 'note',
    frame({ t, seed }) {
      // «я тебя не вижу»: отвёл глаза, насвистывает и покачивается
      const k = hold(t, 0, 0.2, 2.4, 2.8);
      const dir = noise(seed, 7) < 0.5 ? 1 : -1;
      const sway = Math.sin(t * 4.5);
      return {
        w: k,
        eyes: { lid: 0.3, smile: 0.2 },
        gaze: { x: 24 * dir, y: -14 },
        follow: 0,
        still: 1,
        body: { headTilt: (0.08 * dir + 0.035 * sway) * k, turn: 0.25 * dir * k, y: -1.5 * Math.abs(sway) * k },
        mouth: { kind: 'o', amount: 0.4 * k },
      };
    },
  },
  sly: {
    duration: 1.1,
    frame({ t }) {
      // притворялся спящим: приоткрыл один глаз и подсматривает за тобой
      const k = hold(t, 0, 0.05, 0.9, 1.1);
      return {
        w: k,
        right: { w: 44, h: 46, r: 17, y: 4, lid: 0.35 },
        open: [1, 0.2 + 0.8 * ramp(t, 0.1, 0.3)],
        follow: 1,
        still: 0.6,
      };
    },
  },
};

// ---------- микроанимации спокойствия ----------
// Планировщик в рендерере выбирает их случайно и без повторов подряд,
// поэтому «спокойный» робот не проигрывает один и тот же цикл.

export const IDLE_MICRO: Expression[] = [
  {
    // взгляд в случайную точку и короткая остановка
    duration: 1.8,
    frame({ t, seed }) {
      return {
        w: hold(t, 0, 0.12, 1.3, 1.7),
        gaze: { x: (noise(seed, 1) - 0.5) * 40, y: (noise(seed, 2) - 0.5) * 22 },
        follow: 0,
      };
    },
  },
  {
    // один глаз немного прищуривается
    duration: 1.4,
    frame({ t, seed }) {
      const k = hold(t, 0, 0.2, 0.9, 1.3);
      const l = noise(seed, 3) < 0.5;
      return { open: [l ? 1 - 0.35 * k : 1, l ? 1 : 1 - 0.35 * k] };
    },
  },
  {
    // закрывает глаза на 300–500 мс, словно отдыхает
    duration: 1.0,
    frame({ t, seed }) {
      const c = slowBlink(t, 0.05, 0.14, 0.3 + 0.2 * noise(seed, 4), 0.2);
      return { open: [c, c] };
    },
  },
  {
    // оглядывается по сторонам
    duration: 2.0,
    frame({ t, seed }) {
      const dir = noise(seed, 5) < 0.5 ? 1 : -1;
      const x = -14 * dir * hold(t, 0.1, 0.25, 0.7, 0.85) + 14 * dir * hold(t, 0.85, 1.0, 1.5, 1.7);
      return { w: 1, gaze: { x, y: 0 }, follow: 0, body: { turn: x / 40 } };
    },
  },
  {
    // двойное моргание
    duration: 0.6,
    frame({ t }) {
      const b = blinkAt(t, 0.1, 0.14) * blinkAt(t, 0.32, 0.14);
      return { open: [b, b] };
    },
  },
  {
    // наклон головы с интересом
    duration: 1.8,
    frame({ t, seed }) {
      const dir = noise(seed, 6) < 0.5 ? 1 : -1;
      return { body: { headTilt: 0.09 * dir * hold(t, 0.1, 0.4, 1.2, 1.7) }, gazeAdd: { x: 4 * dir * hold(t, 0.1, 0.4, 1.2, 1.7), y: -2 } };
    },
  },
];
