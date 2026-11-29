// «Помнишь?» — через несколько дней Mimi вспоминает хороший случай из дневника: как твоя
// рука подняла его после падения, редкую находку, достроенную ракету, звездопад, игру. Только
// хорошее, каждый случай — один раз, не чаще раза в два дня и только когда ты рядом.

import { listen } from '@tauri-apps/api/event';
import { getLang } from '../../i18n';
import { FINDS, type FindId } from '../life/finds';
import type { DreamKind } from '../scenes7';
import type { RobotContext } from '../types';
import { DISCOVERIES, type DiscoveryId } from './discoveries';
import { loadDiary, todayStr, type DayLog } from './memory';
import { ageDays } from './temperament';

type Pair = [string, string];

interface Moment {
  /** чтобы не вспоминать дважды: «дата:что» */
  key: string;
  /** насколько ярко помнится */
  weight: number;
  /** {when} — «на прошлой неделе» и т.п. */
  text: Pair;
  /** картинка в облачке воспоминания (как во сне); null — просто лампочка */
  picture: DreamKind | null;
  find?: FindId;
}

const RECALLED_KEY = 'mimi.recalled';
const LAST_KEY = 'mimi.recall.last';
const MIN = 60_000;
const DAY = 86_400_000;
/** не чаще, чем раз в столько дней */
const GAP_DAYS = 2;

const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / DAY);

/** «позавчера», «на прошлой неделе», «в прошлом месяце» */
export function whenAgo(days: number): Pair {
  if (days <= 2) return ['позавчера', 'the day before yesterday'];
  if (days <= 4) return ['на днях', 'the other day'];
  if (days <= 9) return ['на прошлой неделе', 'last week'];
  if (days <= 20) return ['пару недель назад', 'a couple of weeks ago'];
  if (days <= 45) return ['в прошлом месяце', 'last month'];
  if (days <= 100) return ['больше месяца назад', 'over a month ago'];
  return ['давным-давно', 'a long time ago'];
}

const BUILT: Record<string, { text: Pair; picture: DreamKind }> = {
  rocket: { text: ['Помнишь, как {when} моя ракета улетела за край экрана? Вот это был день!', 'Remember {when}, when my rocket flew past the edge of the screen? What a day!'], picture: 'rocket' },
  radio: { text: ['Помнишь, {when} я достроил радио? Моя первая музыка!', 'Remember {when}, when I finished the radio? My very own music!'], picture: 'music' },
  telescope: { text: ['Помнишь, {when} я впервые посмотрел в телескоп?', 'Remember {when}, when I first looked through my telescope?'], picture: 'moon' },
  lamp: { text: ['Помнишь, {when} я собрал ночник? С ним ночью не страшно', 'Remember {when}, when I built the night lamp? Nights aren’t scary with it'], picture: 'tinker' },
};

/** хорошие случаи одного дня */
function momentsOf(d: DayLog): Moment[] {
  const c = d.counts;
  const out: Moment[] = [];
  const add = (kind: string, weight: number, text: Pair, picture: DreamKind | null, find?: FindId) =>
    out.push({ key: `${d.date}:${kind}`, weight, text, picture, find });

  if ((c.rescued ?? 0) > 0)
    add('rescued', 9, ['Помнишь, {when} я упал с окна, а твоя рука меня подняла? Спасибо ещё раз', 'Remember {when}, when I fell off a window and your hand lifted me back up? Thanks again'], 'petted');
  for (const id of d.built ?? []) {
    const b = BUILT[id];
    if (b) add(`built-${id}`, 10, b.text, b.picture);
  }
  const legendary = d.finds.find((f) => f.legendary);
  const fresh = d.finds.find((f) => f.first && !f.legendary && FINDS[f.id as FindId]?.rarity !== 'common');
  if (legendary)
    add('legendary', 9, ['Помнишь, {when} я нашёл {item}? До сих пор не верится!', 'Remember {when}, when I found a {item}? I still can’t believe it!'], 'find', legendary.id as FindId);
  else if (fresh) add('find', 5, ['А помнишь, {when} я нашёл {item}? Храню в коллекции', 'Remember {when}, when I found a {item}? It’s in my collection'], 'find', fresh.id as FindId);
  for (const id of d.discoveries ?? []) {
    const disc = DISCOVERIES[id as DiscoveryId];
    if (disc) add(`disc-${id}`, 6, [`Помню, как {when} я догадался: ${lower(disc.title[0])}`, `I remember {when}, when I figured it out: ${lower(disc.title[1])}`], null);
  }
  if (d.sky?.shower)
    add('shower', 7, ['Помнишь звездопад {when}? Моё желание пока не сбылось. Но я жду', 'Remember the meteor shower {when}? My wish hasn’t come true yet. But I’m waiting'], 'meteor');
  if ((c.newYear ?? 0) > 0) add('newyear', 9, ['Помнишь, как мы встречали Новый год? Я считал секунды!', 'Remember seeing in the New Year? I counted the seconds!'], 'meteor');
  if ((c.twinMet ?? 0) > 0) add('twin', 6, ['Помнишь, {when} приходил мой двойник? Всё думаю, кто он такой', 'Remember {when}, when my twin showed up? I still wonder who he is'], 'twin');
  if ((c.snowman ?? 0) > 0) add('snowman', 4, ['Помнишь, {when} я лепил снеговика? Руки до сих пор холодные!', 'Remember {when}, when I built the snowman? My hands are still cold!'], 'snowman');
  for (const g of d.games) {
    if (g.game === 'hand' && g.winner === 'you')
      add('handYou', 4, ['Помнишь, {when} мы играли в «Угадай руку» и победа была твоя? Реванш?', 'Remember {when}, when we played "Guess the hand" and you won? Rematch?'], null);
    else if (g.game === 'hand' && g.winner === 'mimi') add('handMimi', 4, ['Помнишь, {when} я выиграл в «Угадай руку»? Хе-хе', 'Remember {when}, when I won "Guess the hand"? Heh-heh'], null);
    else if (g.game === 'ball') add('ball', 4, ['Помнишь, {when} мы гоняли мячик? Было здорово', 'Remember {when}, when we chased the ball? That was great'], 'ball');
  }
  if ((c.petted ?? 0) >= 10) add('petted', 6, ['Помню, {when} меня гладили весь день. Лучший день!', 'I remember {when}, I got petted all day long. Best day ever!'], 'petted');
  if ((c.dance ?? 0) >= 5) add('dance', 3, ['Помнишь, {when} мы танцевали под музыку?', 'Remember {when}, when we danced to music?'], 'music');
  if ((c.popcorn ?? 0) > 0) add('movie', 3, ['Помнишь, {when} мы смотрели кино? Попкорн был что надо', 'Remember {when}, when we watched a movie? The popcorn was great'], null);
  return out;
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function readList(key: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** что вспомнить сегодня: хорошее, не вчерашнее, ещё не вспоминавшееся; свежее помнится лучше */
export function pickMoment(days: DayLog[], today: string, recalled: Set<string>): { m: Moment; ago: number } | null {
  const options: { m: Moment; ago: number; w: number }[] = [];
  for (const d of days) {
    const ago = daysBetween(d.date, today);
    if (ago < 2) continue;
    for (const m of momentsOf(d)) {
      if (recalled.has(m.key)) continue;
      // самое тёплое — в первые недели; давнее вспоминается реже, но вспоминается
      const fade = ago <= 14 ? 1 : ago <= 45 ? 0.6 : 0.35;
      options.push({ m, ago, w: m.weight * fade });
    }
  }
  const total = options.reduce((s, o) => s + o.w, 0);
  let r = Math.random() * total;
  for (const o of options) {
    r -= o.w;
    if (r <= 0) return o;
  }
  return null;
}

export function setupRecall(ctx: RobotContext): () => void {
  const { brain, renderer } = ctx;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  let idle = 0;
  let presentFor = 0;
  let typing = false;

  const free = () =>
    brain.emotion === 'idle' && !brain.quiet && !brain.asleep && !ctx.game.active && !ctx.settings().dnd && !renderer.sceneName && !typing;

  const recall = (force = false) => {
    const today = todayStr();
    if (!force) {
      const last = localStorage.getItem(LAST_KEY);
      if (last && daysBetween(last, today) < GAP_DAYS) return false;
    }
    const recalled = new Set(readList(RECALLED_KEY));
    // первый день вместе — тоже воспоминание, когда прошла хотя бы неделя
    const age = ageDays(ctx.temperament);
    const picked = pickMoment(loadDiary(), today, recalled);
    const firstDay = age >= 7 && !recalled.has('firstDay') && Math.random() < 0.25;
    if (!picked && !firstDay) return false;
    const ru = getLang() === 'ru';
    let text: string;
    let picture: DreamKind | null = null;
    let find: FindId | undefined;
    if (firstDay || !picked) {
      recalled.add('firstDay');
      text = ru ? 'Помнишь наш первый день? Я тогда даже не знал, что такое курсор' : 'Remember our first day? Back then I didn’t even know what a cursor was';
    } else {
      const { m, ago } = picked;
      recalled.add(m.key);
      const f = m.find ? FINDS[m.find] : null;
      text = m.text[ru ? 0 : 1].replace('{when}', whenAgo(ago)[ru ? 0 : 1]).replace('{item}', f ? (ru ? f.ruAcc : f.en.toLowerCase()) : '');
      picture = m.picture;
      find = m.find;
    }
    try {
      localStorage.setItem(RECALLED_KEY, JSON.stringify([...recalled].slice(-300)));
      localStorage.setItem(LAST_KEY, today);
    } catch {
      // без хранилища может вспомнить ещё раз — не беда
    }
    // задумался — над головой облачко воспоминания — улыбается и говорит
    brain.activity();
    brain.trigger('thinking', 1800);
    later(600, () => {
      if (picture) renderer.playScene('dreamDay', { item: picture, text: find });
      else brain.scene('idea');
    });
    later(3800, () => {
      if (renderer.sceneName === 'dreamDay') renderer.stopScene('dreamDay');
      brain.trigger(Math.random() < 0.5 + 0.4 * ctx.trait('warmth') ? 'love' : 'happy', 2600, { intensity: 0.9 });
      ctx.say('recall', { text });
      ctx.memory.note('recall');
    });
    return true;
  };

  // раз в 10 минут: ты рядом, Mimi ничем не занят и ты не печатаешь — небольшой шанс вспомнить
  const tick = () => {
    presentFor = idle < 60 ? presentFor + 1 : 0;
    if (presentFor >= 1 && free() && Math.random() < 0.35) recall();
  };
  const interval = window.setInterval(tick, 10 * MIN);
  const offStats = listen<{ idle: number }>('system-stats', ({ payload }) => (idle = payload.idle));
  const offTyping = listen<boolean>('typing', ({ payload }) => (typing = payload));

  if (import.meta.env.DEV) Object.assign(window, { mimiRecall: () => recall(true) });

  return () => {
    clearInterval(interval);
    timers.forEach(clearTimeout);
    void offStats.then((un) => un());
    void offTyping.then((un) => un());
  };
}
