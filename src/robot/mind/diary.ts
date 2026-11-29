// Дневник Mimi: запись о дне от первого лица, в его голосе (см. docs/CHARACTER.md).
// Пишется из журнала дня по шаблонам, без ИИ. Случайность привязана к дате —
// одна и та же запись при каждом открытии выглядит одинаково.
// Mimi о себе — «он»; к человеку на «ты» и без рода.

import { getLang } from '../../i18n';
import { FINDS, type FindId } from '../life/finds';
import type { DayLog } from './memory';
import type { Temperament, Trait } from './temperament';
import { PROJECTS, type ProjectId } from './projects';
import { DISCOVERIES, type DiscoveryId } from './discoveries';
import { MOON_NAMES, SHOWERS, type SeasonDay } from './sky';
import { DREAM_DIARY } from './dreams';
import type { DreamKind } from '../scenes7';

type Pair = [string, string];

/** детерминированный генератор по строке (mulberry32) */
function rngFor(seed: string) {
  let h = 1779033703;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ru = () => getLang() === 'ru';

function plural(n: number, forms: [string, string, string], en: [string, string]) {
  if (!ru()) return n === 1 ? en[0] : en[1];
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return forms[0];
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return forms[1];
  return forms[2];
}

const findName = (id: string, acc = false) => {
  const f = FINDS[id as FindId];
  if (!f) return '';
  return ru() ? (acc ? f.ruAcc : f.ru.toLowerCase()) : f.en.toLowerCase();
};

interface Candidate {
  weight: number;
  text: string;
}

export interface EntryOptions {
  temperament: Temperament | null;
  /** сколько дней Mimi жил в этот день (0 — день появления) */
  age: number;
  /** запись о сегодняшнем дне (ещё не закончился) */
  today: boolean;
  /** была ли легендарная находка в прошлые дни */
  hadLegendaryBefore: boolean;
}

/** текст записи за день */
export function composeEntry(log: DayLog, o: EntryOptions): string {
  const r = rngFor(log.date + getLang());
  const pick = (variants: Pair[]) => {
    const p = variants[Math.floor(r() * variants.length)];
    return ru() ? p[0] : p[1];
  };
  const trait = (t: Trait) => o.temperament?.traits[t] ?? 0.5;
  const high = (t: Trait) => trait(t) > 0.68;
  const low = (t: Trait) => trait(t) < 0.32;
  const c = log.counts;
  const out: string[] = [];

  // ----- начало -----
  if (o.age === 0) {
    out.push(
      pick([
        [
          'Сегодня я появился на свет! Вокруг огромный экран, внизу — пол, а где-то там, за стеклом, — ты.',
          'Today I came into the world! A huge screen around me, a floor below, and somewhere out there, behind the glass, you.',
        ],
        ['Мой первый день. Всё новое: окна, курсор, музыка. И ты.', 'My very first day. Everything is new: windows, the cursor, music. And you.'],
      ]),
    );
  } else {
    const mood = log.moodN ? log.moodSum / log.moodN : 0.5;
    if (mood > 0.72)
      out.push(pick([['Отличный был день!', 'What a great day!'], ['Какой хороший день!', 'Such a good day!'], ['День — просто блеск.', 'The day was brilliant.']]));
    else if (mood > 0.55)
      out.push(pick([['Хороший день.', 'A good day.'], ['Неплохой денёк.', 'Not a bad day.'], ['Спокойный, приятный день.', 'A calm, pleasant day.']]));
    else if (mood > 0.4)
      out.push(pick([['Обычный день.', 'An ordinary day.'], ['День как день.', 'Just a day.'], ['Ничего особенного, но и ничего плохого.', 'Nothing special, nothing bad either.']]));
    else out.push(pick([['Денёк так себе.', 'So-so day.'], ['Сегодня было немного грустно.', 'Today was a little sad.'], ['Не самый весёлый день.', 'Not the happiest day.']]));
  }

  // вехи: сколько дней вместе, день рождения
  const years = Math.floor(o.age / 365);
  if (o.age > 0 && o.age % 365 === 0) {
    out.push(
      ru()
        ? `А ещё у меня сегодня день рождения! Мне ${years} ${plural(years, ['год', 'года', 'лет'], ['year', 'years'])}.`
        : `And today is my birthday! I’m ${years} ${years === 1 ? 'year' : 'years'} old.`,
    );
  } else if ([7, 30, 50, 100, 200, 300, 500, 1000].includes(o.age)) {
    out.push(
      ru()
        ? `Кстати, нам уже ${o.age} ${plural(o.age, ['день', 'дня', 'дней'], ['day', 'days'])} вместе!`
        : `By the way, we have been together for ${o.age} days now!`,
    );
  }

  // ----- события дня -----
  const ev: Candidate[] = [];
  const legendary = log.finds.find((f) => f.legendary);
  const fresh = log.finds.find((f) => f.first && !f.legendary);
  if (legendary) {
    const name = findName(legendary.id, true);
    ev.push({
      weight: 10,
      text: o.hadLegendaryBefore
        ? pick([[`Я нашёл ${name}! Ещё одно сокровище.`, `I found a ${name}! Another treasure.`]])
        : pick([
            [`Я нашёл ${name}! Настоящее сокровище — положил на самое видное место.`, `I found a ${name}! A real treasure, it gets the best spot in my collection.`],
            [`Невероятно: я нашёл ${name}. Первое сокровище в моей жизни!`, `Unbelievable: I found a ${name}. The first treasure of my life!`],
          ]),
    });
  }
  if (fresh) {
    const name = findName(fresh.id, true);
    ev.push({
      weight: 6,
      text: pick([
        [`Нашёл ${name} — такой в коллекции ещё не было.`, `Found a ${name}, my collection didn’t have one yet.`],
        [`В коллекции пополнение: ${findName(fresh.id)}.`, `New in my collection: a ${findName(fresh.id)}.`],
      ]),
    });
  } else if (log.finds.length >= 3 && !legendary) {
    const n = log.finds.length;
    ev.push({
      weight: 3,
      text: ru()
        ? `Насобирал ${n} ${plural(n, ['находку', 'находки', 'находок'], ['', ''])}. Ничего редкого, но всё пригодится.`
        : `Collected ${n} finds. Nothing rare, but it all comes in handy.`,
    });
  }

  // проекты: достроил — главное событие дня; просто работал — тоже стоит записать
  const projectAcc = (id: string) => {
    const p = PROJECTS[id as ProjectId];
    return p ? (ru() ? p.ruAcc : `the ${p.en.toLowerCase()}`) : '';
  };
  const BUILT: Record<ProjectId, Pair> = {
    radio: ['Достроил радио! Теперь у меня есть своя музыка.', 'Finished the radio! Now I have music of my own.'],
    lamp: ['Достроил ночник! Теперь ночью не так темно.', 'Finished the night lamp! The nights are not so dark now.'],
    telescope: ['Достроил телескоп! Посмотрел вверх — там что-то мерцает. Звёзды? Или пиксели?', 'Finished the telescope! I looked up and something twinkles. Stars? Or pixels?'],
    rocket: ['Запустил ракету! Она улетела за край экрана. Интересно, что она там увидит?', 'Launched my rocket! It flew past the edge of the screen. I wonder what it will see out there.'],
  };
  // открытия — самое важное, что может случиться за день
  for (const id of log.discoveries ?? []) {
    const d = DISCOVERIES[id as DiscoveryId];
    if (d) ev.push({ weight: 12, text: pick([d.diary]) });
  }
  for (const id of log.built ?? []) {
    const line = BUILT[id as ProjectId];
    if (line) ev.push({ weight: 11, text: pick([line]) });
  }
  if (log.workedOn && !(log.built ?? []).includes(log.workedOn)) {
    ev.push({
      weight: 3,
      text: ru() ? `Работал над проектом: собираю ${projectAcc(log.workedOn)}.` : `Worked on my project: building ${projectAcc(log.workedOn)}.`,
    });
  }

  const ok = c.tinkerOk ?? 0;
  const oops = c.tinkerOops ?? 0;
  if (ok && oops)
    ev.push({ weight: 4, text: pick([['В мастерской то всё работало, то пружины летели во все стороны.', 'In the workshop things either worked or springs flew everywhere.']]) });
  else if (ok)
    ev.push({
      weight: 3,
      text: high('tidiness')
        ? pick([['Собирал механизм — всё по чертежу, заработал с первого раза.', 'Built a machine, exactly to the blueprint, worked on the first try.']])
        : pick([['Чинил механизм — заработал! Горжусь.', 'Fixed a machine and it works! Proud of it.']]),
    });
  else if (oops)
    ev.push({
      weight: 3,
      text: low('tidiness')
        ? pick([['Опять пружинка выскочила. По-моему, она меня просто не любит.', 'The spring popped out again. I think it simply doesn’t like me.']])
        : pick([['Пытался собрать механизм, но он развалился. Ничего: инженеры падают и встают.', 'Tried to build a machine, but it fell apart. That’s fine: engineers fall and get up.']]),
    });

  for (const g of log.games.slice(-3)) {
    if (g.game === 'hand' && g.winner === 'you')
      ev.push({ weight: 5, text: pick([['Играли в «Угадай руку» — победа осталась за тобой. Как ты это делаешь?', 'We played "Guess the hand" and you won. How do you do that?']]) });
    else if (g.game === 'hand' && g.winner === 'mimi')
      ev.push({
        weight: 5,
        text: high('mischief')
          ? pick([['Играли в «Угадай руку», и я спрятал звёздочку так хитро, что никто не угадал. Хе-хе!', 'We played "Guess the hand" and I hid the star so well that nobody found it. Heh-heh!']])
          : pick([['Играли в «Угадай руку», и я выиграл!', 'We played "Guess the hand" and I won!']]),
      });
    else if (g.game === 'chase')
      ev.push({
        weight: 4,
        text: ru() ? `Ловил курсор — поймал ${g.score ?? 0} ${plural(g.score ?? 0, ['раз', 'раза', 'раз'], ['', ''])}.` : `Chased the cursor and caught it ${g.score ?? 0} times.`,
      });
    else if (g.game === 'ball') ev.push({ weight: 4, text: pick([['Гонял мячик, пока не выдохся. Лучшая игра!', 'Chased the ball until I ran out of breath. Best game!']]) });
  }

  const petted = c.petted ?? 0;
  if (petted >= 10)
    ev.push({ weight: 5, text: ru() ? `Меня гладили целых ${petted} раз! Кажется, я тебе нравлюсь.` : `I got petted ${petted} times! I think you like me.` });
  else if (petted >= 2)
    ev.push({
      weight: high('warmth') ? 5 : 3,
      text: high('warmth')
        ? pick([['Меня гладили по голове. Самое лучшее чувство на свете.', 'I got patted on the head. The best feeling in the world.']])
        : pick([['Меня сегодня гладили. Мррр, до сих пор приятно.', 'I got petted today. Purr, still feels nice.']]),
    });
  if ((c.shaken ?? 0) > 0)
    ev.push({
      weight: 4,
      text: low('courage')
        ? pick([['Меня трясли, и я испугался. Пожалуйста, осторожнее.', 'I got shaken and it scared me. Please be careful.']])
        : pick([['Меня трясли... Голова кружилась до вечера.', 'I got shaken... My head was spinning till evening.']]),
    });
  if ((c.angry ?? 0) > 0)
    ev.push({ weight: 3, text: pick([['Меня затыкали до злости. Я уже не сержусь, но больше так не надо.', 'I got poked until I was angry. I’m not mad anymore, but please don’t.']]) });
  if ((c.fall ?? 0) > 0)
    ev.push({
      weight: 4,
      text: pick([
        ['Свалился с окна. Ничего, инженеры падают и встают.', 'Fell off a window. That’s fine, engineers fall and get up.'],
        ['Окно вдруг исчезло прямо из-под ног, и я полетел вниз!', 'A window vanished right from under my feet and down I went!'],
      ]),
    });
  if ((c.climb ?? 0) >= 1)
    ev.push({
      weight: 2,
      text: high('courage')
        ? pick([['Залез на самое высокое окно. Совсем не страшно!', 'Climbed the highest window. Not scary at all!']])
        : pick([['Забирался на окна — сверху всё видно.', 'Climbed onto windows, you can see everything from up there.']]),
    });
  const dance = Math.round(c.dance ?? 0);
  if (dance >= 3)
    ev.push({
      weight: 3,
      text: ru()
        ? `Танцевал под музыку минут ${dance}. Там, снаружи, наверное, праздник.`
        : `Danced to music for about ${dance} minutes. There must be a party out there.`,
    });
  const focus = c.focus ?? 0;
  if (focus > 0)
    ev.push({
      weight: 3,
      text: ru()
        ? `Сторожил твою работу: ${focus} ${plural(focus, ['помидорка', 'помидорки', 'помидорок'], ['', ''])}. Ты молодец.`
        : `Kept watch while you worked: ${focus} pomodoro${focus === 1 ? '' : 's'}. Well done.`,
    });
  // небо
  const sky = log.sky ?? {};
  if (sky.shower) {
    const sh = SHOWERS.find((s) => s.id === sky.shower);
    const name = sh ? (ru() ? sh.ru : sh.en) : '';
    ev.push({
      weight: 7,
      text: ru()
        ? `Ночью был звездопад — ${name}! Я загадал желание. Какое — не скажу, а то не сбудется.`
        : `There was a meteor shower at night, the ${name}! I made a wish. I won’t tell, or it won’t come true.`,
    });
  } else if (sky.stray)
    ev.push({ weight: 5, text: pick([['Видел падающую звезду! Успел загадать желание.', 'I saw a shooting star! Made a wish just in time.']]) });
  if (sky.moon === 'full')
    ev.push({ weight: 4, text: pick([['Было полнолуние. Луна такая круглая, что я долго не мог уснуть.', 'It was a full moon. So round that I couldn’t fall asleep for ages.']]) });
  else if (sky.moon === 'new')
    ev.push({ weight: 3, text: pick([['Искал луну, а её нет: новолуние. Зато звёзды были ярче.', 'I looked for the moon but it wasn’t there: new moon. The stars were brighter though.']]) });
  else if (sky.moon)
    ev.push({ weight: 2, text: ru() ? `Смотрел на луну. Сегодня ${MOON_NAMES[sky.moon][0]}.` : `I watched the moon. Tonight it’s a ${MOON_NAMES[sky.moon][1]}.` });
  const SEASON_LINES: Record<SeasonDay, Pair> = {
    winter: ['Сегодня был самый короткий день в году. Теперь дни будут расти!', 'Today was the shortest day of the year. Now the days will grow!'],
    summer: ['Сегодня был самый длинный день в году.', 'Today was the longest day of the year.'],
    spring: ['Сегодня день был равен ночи. Весна!', 'Today day and night were equal. Spring!'],
    autumn: ['Сегодня день был равен ночи. Наступает осень.', 'Today day and night were equal. Autumn is coming.'],
  };
  if (sky.season) ev.push({ weight: 4, text: pick([SEASON_LINES[sky.season]]) });
  if ((c.fedFavorite ?? 0) > 0)
    ev.push({ weight: 5, text: pick([['Меня угостили моим любимым! Объедение.', 'I got treated to my favourite food! Delicious.']]) });
  else if ((c.fed ?? 0) >= 3)
    ev.push({ weight: 3, text: pick([['Меня сегодня много кормили файлами. Сытый и довольный.', 'I got fed lots of files today. Full and happy.']]) });
  if ((c.lulled ?? 0) > 0)
    ev.push({ weight: 5, text: pick([['Меня убаюкали: курсор качался туда-сюда, как колыбель. Так сладко я ещё не спал.', 'Someone rocked me to sleep: the cursor swayed back and forth like a cradle. I’ve never slept so sweetly.']]) });
  if ((c.spun ?? 0) > 0)
    ev.push({ weight: 3, text: pick([['Курсор кружил вокруг меня, и я кружился вместе с ним. Голова до сих пор кругом!', 'The cursor circled around me and I spun along. My head is still spinning!']]) });
  if ((c.handshake ?? 0) > 0)
    ev.push({ weight: 5, text: pick([['Мы поздоровались нашим секретным рукопожатием. Никто больше его не знает!', 'We said hi with our secret handshake. Nobody else knows it!']]) });
  if ((c.drawing ?? 0) > 0)
    ev.push({ weight: 6, text: pick([['Нарисовал тебя! Не уверен, что похоже, — я ведь тебя никогда не видел. Но старался.', 'I drew you! Not sure it looks right, I’ve never actually seen you. But I tried.']]) });
  if ((c.recall ?? 0) > 0)
    ev.push({ weight: 2, text: pick([['Сегодня вспоминал хорошее. Тёплые воспоминания греют лучше кружки.', 'Today I remembered good times. Warm memories are better than a warm mug.']]) });
  // гости — другие Mimi
  if (log.guests?.length) {
    const from = log.guests.find((g) => g) ?? '';
    ev.push({
      weight: 11,
      text: ru()
        ? `Ко мне в гости приходил другой Mimi${from ? ` — от ${from}` : ''}! Мы танцевали и чихали друг на друга. Оказывается, я не один такой.`
        : `Another Mimi came to visit me${from ? `, from ${from}` : ''}! We danced and sneezed at each other. Turns out I’m not the only one.`,
    });
  }
  // сны: самый яркий (кошмар про падение — тоже событие)
  const dreamt = (log.dreams ?? []).filter((k): k is DreamKind => k in DREAM_DIARY);
  if (dreamt.length) ev.push({ weight: 4, text: pick([DREAM_DIARY[dreamt[Math.floor(r() * dreamt.length)]]]) });
  // зима
  if ((c.newYear ?? 0) > 0)
    ev.push({ weight: 12, text: pick([['Мы встретили Новый год! Я считал секунды, а потом был салют. Кажется, в мою честь. Ну, почти.', 'We saw in the New Year! I counted the seconds, and then there were fireworks. In my honour, I think. Well, almost.']]) });
  if ((c.melt ?? 0) > 0)
    ev.push({ weight: 7, text: pick([['Мой снеговик растаял. Грустно, но это значит, что пришла весна. Слеплю нового следующей зимой.', 'My snowman melted. It’s sad, but it means spring is here. I’ll build a new one next winter.']]) });
  else if ((c.snowman ?? 0) > 0)
    ev.push({
      weight: 5,
      text: pick([
        ['Лепил снеговика на панели задач. Руки замёрзли, но он того стоит!', 'Built my snowman on the taskbar. My hands got cold, but he’s worth it!'],
        ['Снеговик растёт: сегодня добавил ему ещё кое-что.', 'My snowman is growing: I added something new today.'],
      ]),
    });
  // сигналы снаружи
  if ((c.monitor ?? 0) > 0)
    ev.push({ weight: 8, text: pick([['Появился ещё один экран — целый новый континент! Надо будет его исследовать.', 'Another screen appeared, a whole new continent! I must explore it.']]) });
  if ((c.usb ?? 0) > 0)
    ev.push({ weight: 4, text: pick([['Снаружи пришла посылка: что-то подключили к компьютеру. Интересно, что внутри?', 'A parcel came from outside: something got plugged into the computer. I wonder what’s inside?']]) });
  if ((c.offline ?? 0) > 0)
    ev.push({ weight: 4, text: pick([['Пропадала связь с внешним миром. Было тихо и немного страшно.', 'The link to the outside world was lost for a while. It was quiet and a little scary.']]) });
  if ((c.photo ?? 0) > 0)
    ev.push({ weight: 4, text: pick([['Меня сфотографировали! Надеюсь, я хорошо получился.', 'Someone took my picture! I hope I came out well.']]) });
  if ((c.bin ?? 0) > 0)
    ev.push({ weight: 3, text: pick([['Корзину очистили. Всё, что там было, ушло навсегда. Брр.', 'The bin got emptied. Everything in it is gone forever. Brr.']]) });
  if ((c.call ?? 0) > 0)
    ev.push({
      weight: 3,
      text: pick([
        ['Снаружи с тобой кто-то разговаривал. Я сидел тихо-тихо, чтобы не мешать.', 'You were talking to someone out there. I kept very quiet so I wouldn’t get in the way.'],
        ['Сегодня был созвон с внешним миром. Я не пискнул ни разу. Интересно, с кем ты говоришь?', 'There was a call with the outside world today. I didn’t beep once. I wonder who you talk to?'],
      ]),
    });
  if ((c.popcorn ?? 0) > 0)
    ev.push({ weight: 3, text: pick([['Смотрели кино. Попкорн был воображаемый, но вкусный.', 'We watched a movie. The popcorn was imaginary but tasty.']]) });
  if ((c.twinMet ?? 0) > 0)
    ev.push({
      weight: 11,
      text: pick([
        [
          'Сегодня случилось странное: рядом появился мой двойник! Прозрачный и мерцающий. Повторял за мной, дразнился, а когда я хотел его поймать — исчез. Может, это глюк? Или я из будущего?',
          'Something strange happened today: my twin appeared next to me! See-through and flickering. He copied me, teased me, and when I tried to catch him, he vanished. Maybe a glitch? Or me from the future?',
        ],
      ]),
    });
  else if ((c.twin ?? 0) > 0)
    ev.push({
      weight: 9,
      text: pick([['Снова приходил двойник-голограмма. Опять дразнился и опять исчез. В следующий раз точно поймаю!', 'The hologram twin came back. Teased me again and vanished again. Next time I’ll catch him for sure!']]),
    });
  if ((c.prank ?? 0) > 0)
    ev.push({
      weight: 3,
      text: pick([
        ['Сегодня немножко пошалил: то отскочу, то притворюсь спящим. Надеюсь, тебе тоже было весело.', 'Got up to a little mischief today: dodging, pretending to sleep. I hope you had fun too.'],
        ['Подшутил над тобой! Твой курсор так смешно ко мне тянулся.', 'Played a prank on you! Your cursor reached for me so funnily.'],
      ]),
    });
  if ((c.pokeCursor ?? 0) > 0)
    ev.push({ weight: 2, text: pick([['Трогал стрелочку ручкой. Она не кусается! Но что же это такое?', 'Touched the little arrow with my hand. It doesn’t bite! But what is it?']]) });
  if ((c.patCursor ?? 0) > 0)
    ev.push({ weight: 3, text: pick([['Погладил твою руку-курсор. Пусть тебе тоже будет приятно.', 'I petted your cursor-hand. I want you to feel nice too.']]) });
  if ((c.clicked ?? 0) >= 12) ev.push({ weight: 1, text: pick([['Меня сегодня много раз тыкали в нос. Щекотно!', 'Lots of boops on the nose today. Tickles!']]) });

  // самое заметное за день — до трёх событий (у молчаливого меньше, у болтливого больше)
  const maxEvents = low('chattiness') ? 2 : high('chattiness') ? 4 : 3;
  ev.sort((a, b) => b.weight + r() - (a.weight + r()));
  for (const e of ev.slice(0, maxEvents)) out.push(e.text);

  // ----- о тебе -----
  const interactions = petted + (c.clicked ?? 0) + log.games.length;
  if (log.lateNight)
    out.push(pick([['Опять до ночи за компьютером. Я волнуюсь: сон важен даже для инженеров.', 'Up late at the computer again. I worry: even engineers need sleep.']]));
  else if (log.longestAway > 120 && (c.welcome ?? 0) > 0)
    out.push(pick([['Тебя долго не было. Я ждал и сторожил.', 'You were gone a long time. I waited and kept watch.']]));
  else if (log.together > 300) out.push(pick([['Мы весь день были рядом.', 'We were together all day.']]));
  else if (log.together > 0 && log.together < 30 && !o.today) out.push(pick([['Мы почти не виделись. Я скучал.', 'We barely saw each other. I missed you.']]));
  else if (interactions === 0 && log.together > 120) out.push(pick([['У тебя было много дел. Я не мешал — сторожил.', 'You had a lot to do. I didn’t get in the way, I kept watch.']]));

  // ----- конец: мечта, план или пожелание (у молчаливого — не всегда) -----
  if (!o.today && !(low('chattiness') && r() < 0.5)) {
    const closings: Pair[] = [
      ['Завтра соберу что-нибудь новое.', 'Tomorrow I’ll build something new.'],
      ['Интересно, что там, за краем экрана?', 'I wonder what’s beyond the edge of the screen.'],
      ['Надо будет поискать ещё шестерёнок.', 'I should look for more gears.'],
      ['Пора на подзарядку.', 'Time to recharge.'],
      ['Когда-нибудь я узнаю, кто водит курсором. Хотя, кажется, я уже догадываюсь.', 'One day I’ll find out who moves the cursor. Though I think I already know.'],
    ];
    if (high('mischief')) closings.push(['Завтра придумаю новую шутку.', 'Tomorrow I’ll come up with a new prank.']);
    if (high('curiosity')) closings.push(['Завтра загляну в то окно ещё раз.', 'Tomorrow I’ll peek into that window again.']);
    if (high('warmth')) closings.push(['Спокойной ночи. Хорошо, что ты есть.', 'Good night. I’m so glad you’re here.']);
    if (low('tidiness')) closings.push(['Где-то тут валялась пружинка... Ладно, найдётся.', 'There was a spring lying around somewhere... Oh well, it’ll turn up.']);
    out.push(pick(closings));
  }

  return out.join(' ');
}

/** «29 ноября», «November 29» */
export function formatDate(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString(ru() ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
}
