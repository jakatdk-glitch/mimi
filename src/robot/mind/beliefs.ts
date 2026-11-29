// Что Mimi думает о тебе: убеждения из дневника за последние дни.
// Только то, что он сам видел (когда ты приходишь, засиживаешься ли, играешь ли) —
// ни содержимого окон, ни клавиш. Убеждение появляется, когда примет набралось достаточно.

import { tr } from '../../i18n';
import type { DayLog } from './memory';

export interface Beliefs {
  /** часто засиживаешься допоздна */
  nightOwl: boolean;
  /** садишься за компьютер рано */
  earlyBird: boolean;
  /** обычно приходишь около этого времени, минут от полуночи */
  arrival: number | null;
  /** много работаешь (долгие дни) */
  hardWorker: boolean;
  /** любишь играть с ним */
  player: boolean;
  /** часто гладишь */
  affectionate: boolean;
  /** бывает, трясёшь */
  shaker: boolean;
  /** на скольких днях это основано */
  days: number;
}

const WINDOW = 14;

/** убеждения по последним дням (только те, где мы виделись) */
export function computeBeliefs(days: DayLog[]): Beliefs {
  const recent = days.filter((d) => d.together > 10).slice(-WINDOW);
  const n = recent.length;
  const share = (f: (d: DayLog) => boolean) => (n ? recent.filter(f).length / n : 0);
  const avg = (f: (d: DayLog) => number) => (n ? recent.reduce((s, d) => s + f(d), 0) / n : 0);

  // обычное время прихода: большинство дней — в пределах часа от медианы
  let arrival: number | null = null;
  const firsts = recent.map((d) => d.firstSeen).filter((v): v is number => v !== undefined).sort((a, b) => a - b);
  if (firsts.length >= 3) {
    const median = firsts[Math.floor(firsts.length / 2)];
    const near = firsts.filter((v) => Math.abs(v - median) <= 60).length;
    if (near / firsts.length >= 0.6) arrival = median;
  }

  const enough = n >= 3;
  return {
    nightOwl: enough && share((d) => d.lateNight) >= 0.4,
    earlyBird: enough && firsts.length >= 3 && share((d) => d.firstSeen !== undefined && d.firstSeen < 8 * 60) >= 0.5,
    arrival,
    hardWorker: enough && share((d) => d.together > 6 * 60) >= 0.5,
    player: enough && avg((d) => d.games.length) >= 1,
    affectionate: enough && avg((d) => d.counts.petted ?? 0) >= 3,
    shaker: enough && share((d) => (d.counts.shaken ?? 0) > 0) >= 0.3,
    days: n,
  };
}

export const hhmm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;

/** убеждения словами Mimi (для окна настроек) */
export function describeBeliefs(b: Beliefs): string[] {
  const out: string[] = [];
  if (b.arrival !== null) out.push(tr(`обычно приходишь около ${hhmm(b.arrival)}`, `you usually come around ${hhmm(b.arrival)}`));
  if (b.nightOwl) out.push(tr('ты сова — часто не спишь допоздна', 'you’re a night owl, often up late'));
  if (b.earlyBird) out.push(tr('ты жаворонок — садишься за компьютер рано', 'you’re an early bird'));
  if (b.hardWorker) out.push(tr('ты много работаешь', 'you work a lot'));
  if (b.player) out.push(tr('ты любишь со мной играть', 'you like playing with me'));
  if (b.affectionate) out.push(tr('ты меня часто гладишь', 'you pet me a lot'));
  if (b.shaker) out.push(tr('иногда ты меня трясёшь...', 'sometimes you shake me...'));
  return out;
}
