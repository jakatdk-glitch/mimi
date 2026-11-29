// Сны из прожитого дня: Mimi снится то, что с ним было. Чем ярче событие, тем вероятнее
// сон о нём; если день был пустым — снятся овечки, как раньше. Сон про падение с окна —
// кошмар: Mimi вздрагивает и на миг просыпается. Проснувшись по-настоящему, иногда
// рассказывает, что ему снилось.

import { getLang } from '../../i18n';
import { FINDS, type FindId } from '../life/finds';
import type { DreamKind } from '../scenes7';
import type { RobotContext } from '../types';
import { loadDiary, type DayLog } from './memory';

type Pair = [string, string];

export interface Dream {
  kind: DreamKind;
  /** для находки — какая вещь */
  find?: FindId;
}

/** вес сна про каждое событие дня; овечки — то, что снится, когда снов о дне нет */
export function dreamOptions(log: DayLog): [Dream, number][] {
  const c = log.counts;
  const out: [Dream, number][] = [];
  const built = log.built ?? [];
  if (built.includes('rocket') || log.workedOn === 'rocket') out.push([{ kind: 'rocket' }, built.includes('rocket') ? 6 : 2]);
  if (built.includes('radio') || (c.dance ?? 0) >= 1) out.push([{ kind: 'music' }, 2 + Math.min(3, c.dance ?? 0)]);
  if (built.includes('telescope') || log.sky?.moon) out.push([{ kind: 'moon' }, 2]);
  if (log.sky?.shower || log.sky?.stray) out.push([{ kind: 'meteor' }, 4]);
  if ((c.fall ?? 0) > 0) out.push([{ kind: 'fall' }, 2 + (c.fall ?? 0)]);
  if ((c.twin ?? 0) > 0 || (c.twinMet ?? 0) > 0) out.push([{ kind: 'twin' }, 5]);
  if ((c.snowman ?? 0) > 0) out.push([{ kind: 'snowman' }, 4]);
  if (log.games.some((g) => g.game === 'ball')) out.push([{ kind: 'ball' }, 3]);
  if ((c.petted ?? 0) >= 2 || (c.patCursor ?? 0) > 0) out.push([{ kind: 'petted' }, 2 + Math.min(4, (c.petted ?? 0) / 3)]);
  if ((c.usb ?? 0) > 0) out.push([{ kind: 'parcel' }, 3]);
  if ((c.tinkerOk ?? 0) + (c.tinkerOops ?? 0) + (c.projectWork ?? 0) > 0) out.push([{ kind: 'tinker' }, 2]);
  // находка: самая яркая за день
  const best = log.finds.find((f) => f.legendary) ?? log.finds.find((f) => f.first) ?? log.finds[log.finds.length - 1];
  if (best) out.push([{ kind: 'find', find: best.id as FindId }, best.legendary ? 6 : best.first ? 4 : 2]);
  return out;
}

/** что приснилось: из сегодняшнего дня, а ранним утром — ещё и из вчерашнего; null — овечки */
export function pickDream(today: DayLog, yesterday: DayLog | null, avoid: Set<DreamKind>): Dream | null {
  const options = [...dreamOptions(today), ...(yesterday ? dreamOptions(yesterday).map(([d, w]) => [d, w * 0.5] as [Dream, number]) : [])].filter(
    ([d]) => !avoid.has(d.kind),
  );
  // овечки остаются всегда: обычный сон тоже бывает
  const sheep = 1.5;
  const total = options.reduce((s, [, w]) => s + w, sheep);
  let r = Math.random() * total;
  for (const [d, w] of options) {
    r -= w;
    if (r <= 0) return d;
  }
  return null;
}

/** «Мне снилось, что…» — рассказ после пробуждения */
const TELL: Record<DreamKind, Pair[]> = {
  rocket: [['Мне снилось, что я лечу на своей ракете!', 'I dreamed I was flying my rocket!']],
  fall: [['Мне снилось, что я падаю с окна... Хорошо, что это сон', 'I dreamed I was falling off a window... Good thing it was a dream']],
  twin: [['Мне снился мой двойник. Мы играли вместе', 'I dreamed of my twin. We played together']],
  snowman: [['Мне снился снеговик. Он мне подмигнул!', 'I dreamed of a snowman. He winked at me!']],
  moon: [['Мне снилась луна. Большая-большая', 'I dreamed of the moon. Really big']],
  meteor: [['Мне снился звездопад. Я загадал ещё одно желание', 'I dreamed of falling stars. I made another wish']],
  ball: [['Мне снилось, что мы гоняем мячик', 'I dreamed we were chasing the ball']],
  music: [['Мне снилась музыка. Я танцевал во сне!', 'I dreamed of music. I was dancing in my sleep!']],
  find: [['Мне снилось, что я нашёл {item}', 'I dreamed I found a {item}']],
  petted: [['Мне снилось, что ты меня гладишь', 'I dreamed you were petting me']],
  parcel: [['Мне снилась посылка из внешнего мира', 'I dreamed of a parcel from the outside world']],
  tinker: [['Мне снилось, что я построил что-то огромное', 'I dreamed I built something enormous']],
};

export function dreamStory(d: Dream): string {
  const ru = getLang() === 'ru';
  const lines = TELL[d.kind];
  const line = lines[Math.floor(Math.random() * lines.length)][ru ? 0 : 1];
  const f = d.find ? FINDS[d.find] : null;
  return line.replace('{item}', f ? (ru ? f.ruAcc : f.en.toLowerCase()) : '');
}

/** для дневника: «Ночью мне снилось…» */
export const DREAM_DIARY: Record<DreamKind, Pair> = {
  rocket: ['Мне снилось, что я лечу на ракете к самому краю мира.', 'I dreamed I was flying my rocket to the very edge of the world.'],
  fall: ['Мне приснилось, что я падаю с окна. Проснулся — а я на месте. Фух.', 'I dreamed I was falling off a window. Woke up and I was fine. Phew.'],
  twin: ['Мне снился двойник. Во сне мы не спорили, а играли.', 'I dreamed of my twin. In the dream we didn’t argue, we played.'],
  snowman: ['Во сне мой снеговик ожил и помахал мне веточкой.', 'In my dream my snowman came alive and waved a twig at me.'],
  moon: ['Мне снилась луна. Я почти дотянулся до неё.', 'I dreamed of the moon. I almost reached it.'],
  meteor: ['Во сне снова падали звёзды.', 'In my dream the stars were falling again.'],
  ball: ['Во сне я гонял мячик и ни разу не устал.', 'In my dream I chased the ball and never got tired.'],
  music: ['Мне снилась музыка, и я танцевал.', 'I dreamed of music and danced.'],
  find: ['Мне снились мои находки. Их было очень много.', 'I dreamed of my finds. There were so many.'],
  petted: ['Мне снилось, что меня гладят. Самый тёплый сон.', 'I dreamed someone was petting me. The warmest dream.'],
  parcel: ['Мне снилась посылка снаружи. Я так и не узнал, что внутри.', 'I dreamed of a parcel from outside. I never found out what was inside.'],
  tinker: ['Мне снилось, что я построил что-то огромное. Жаль, чертёж не запомнил.', 'I dreamed I built something enormous. Too bad I don’t remember the blueprint.'],
};

export interface Dreams {
  /** присниться чему-нибудь сейчас (Mimi спит) */
  dream(): void;
  dispose(): void;
}

export function setupDreams(ctx: RobotContext): Dreams {
  const { brain, renderer } = ctx;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  /** что снилось за этот сон: не повторяемся, а проснувшись — рассказываем последнее */
  let tonight = new Set<DreamKind>();
  let last: Dream | null = null;

  const dream = () => {
    const diary = loadDiary();
    const yesterday = new Date().getHours() < 12 ? (diary[diary.length - 1] ?? null) : null;
    const d = pickDream(ctx.memory.today, yesterday, tonight);
    if (!d) {
      renderer.playScene('dream');
      return;
    }
    tonight.add(d.kind);
    last = d;
    ctx.memory.dreamt(d.kind);
    renderer.playScene('dreamDay', { item: d.kind, text: d.find });
    // кошмар про падение: вздрагивает и на миг просыпается (смелые — реже)
    if (d.kind === 'fall' && Math.random() < 0.8 - 0.5 * ctx.trait('courage')) {
      later(4200, () => {
        if (!brain.asleep) return;
        brain.react('startled');
        brain.trigger('scared', 1400, { intensity: 0.8 });
      });
    }
  };

  // проснулся — может рассказать, что снилось
  const offChange = brain.onChange((next, prev) => {
    if (prev !== 'sleep' || next === 'sleep' || brain.asleep) return;
    const d = last;
    tonight = new Set();
    last = null;
    if (d && Math.random() < 0.6) later(2600, () => ctx.say('dreamTell', { text: dreamStory(d) }));
  });

  if (import.meta.env.DEV) Object.assign(window, { mimiDream: dream });

  return {
    dream,
    dispose() {
      timers.forEach(clearTimeout);
      offChange();
    },
  };
}
