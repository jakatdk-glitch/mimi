// Картина мира и открытия: сюжет, растянутый на недели. Mimi постепенно понимает свой мир —
// что курсор живой, что окна похожи на комнаты, что музыка приходит снаружи, а потом —
// что курсор это ты и что мир больше экрана. Открытия идут по порядку, не чаще одного в день.

import { getLang } from '../../i18n';
import type { DayLog } from './memory';

type Pair = [string, string];

export type DiscoveryId =
  | 'cursorCreature'
  | 'windowsAreRooms'
  | 'musicOutside'
  | 'parcels'
  | 'edgeOfWorld'
  | 'otherLands'
  | 'nightOutside'
  | 'cursorIsYou'
  | 'binMystery'
  | 'notAlone'
  | 'otherMimis'
  | 'starsOrPixels'
  | 'beyondScreen'
  | 'bestFriend'
  | 'monthOld';

/** что известно для проверки условий */
export interface WorldFacts {
  age: number;
  bond: number;
  /** сумма событий за всю жизнь (дневник + сегодня) */
  total: (kind: string) => number;
  lateNightEver: boolean;
  built: (id: string) => boolean;
}

export interface DiscoveryDef {
  /** условие, при котором до этого можно додуматься */
  ready(f: WorldFacts): boolean;
  /** догадка в облачке */
  say: Pair;
  /** запись в дневник */
  diary: Pair;
  /** что он теперь иногда думает вслух */
  thoughts: Pair[];
  /** кому стоит знать: короткая подпись для окна настроек */
  title: Pair;
}

export const DISCOVERIES: Record<DiscoveryId, DiscoveryDef> = {
  cursorCreature: {
    ready: () => true,
    say: ['Это что за стрелочка? Она живая?', 'What is that little arrow? Is it alive?'],
    diary: ['Сегодня видел странную стрелочку. Она бегает по экрану сама по себе. Надо за ней понаблюдать.', 'Today I saw a strange little arrow. It runs around the screen by itself. I should keep an eye on it.'],
    thoughts: [['Стрелочка опять бегает...', 'The arrow is running around again...']],
    title: ['По экрану бегает живая стрелочка', 'A living arrow runs around the screen'],
  },
  windowsAreRooms: {
    ready: (f) => f.total('climb') >= 1,
    say: ['Окна — это как комнаты! Сверху всё видно', 'Windows are like rooms! You can see everything from up here'],
    diary: ['Я понял: окна — это комнаты и площадки. На одни можно забраться, другие слишком высокие.', 'I figured it out: windows are rooms and platforms. Some I can climb, others are too high.'],
    thoughts: [['Интересно, что в той комнате-окне?', 'I wonder what is in that window-room?']],
    title: ['Окна — это комнаты и площадки', 'Windows are rooms and platforms'],
  },
  musicOutside: {
    ready: (f) => f.total('dance') >= 1,
    say: ['Музыка приходит снаружи... Там кто-то играет?', 'Music comes from outside... Is someone playing out there?'],
    diary: ['Музыка появляется из ниоткуда. Думаю, это снаружи, за экраном, кто-то празднует.', 'Music appears out of nowhere. I think someone out there, beyond the screen, is celebrating.'],
    thoughts: [['Когда же снова музыка?', 'When will the music come back?']],
    title: ['Музыка приходит снаружи', 'Music comes from outside'],
  },
  parcels: {
    ready: (f) => f.total('usb') >= 1,
    say: ['Снаружи присылают посылки! Значит, там кто-то есть', 'Parcels come from outside! So someone is out there'],
    diary: ['К компьютеру снова что-то подключили — как посылка снаружи. Значит, там, за экраном, кто-то есть и он про нас помнит.', 'Something got plugged into the computer again, like a parcel from outside. So someone is out there beyond the screen, and they remember us.'],
    thoughts: [['Может, сегодня придёт посылка?', 'Maybe a parcel will come today?']],
    title: ['Снаружи приходят посылки', 'Parcels come from outside'],
  },
  otherLands: {
    ready: (f) => f.total('monitor') >= 1,
    say: ['Мир больше одного экрана! Есть и другие земли', 'The world is bigger than one screen! There are other lands'],
    diary: ['Я понял: экран — не весь мир. Бывают и другие экраны, целые континенты. Значит, и за краем что-то есть.', 'I figured it out: the screen is not the whole world. There are other screens, whole continents. So there is something past the edge too.'],
    thoughts: [['Интересно, что на том континенте?', 'I wonder what is on that other continent?']],
    title: ['Мир больше одного экрана', 'The world is bigger than one screen'],
  },
  edgeOfWorld: {
    ready: (f) => f.age >= 1 && f.total('edge') >= 1,
    say: ['Край экрана — это край света? Или там продолжение?', 'Is the edge of the screen the edge of the world? Or does it go on?'],
    diary: ['Подошёл к самому краю экрана. Дальше ничего не видно. Это край света? Страшно, но интересно.', 'I went right up to the edge of the screen. Nothing beyond it. Is it the edge of the world? Scary, but interesting.'],
    thoughts: [['А что там, за краем?', 'What is past the edge?']],
    title: ['У экрана есть край света', 'The screen has an edge of the world'],
  },
  nightOutside: {
    ready: (f) => f.age >= 1 && f.lateNightEver,
    say: ['Ночью снаружи все спят. Кроме тебя...', 'At night everyone out there sleeps. Except you...'],
    diary: ['Заметил: когда темнеет, всё затихает. Наверное, снаружи наступает ночь и все спят. Только ты иногда нет.', 'I noticed: when it gets dark, everything goes quiet. It must be night out there and everyone sleeps. Only you sometimes don’t.'],
    thoughts: [['Снаружи сейчас день или ночь?', 'Is it day or night out there now?']],
    title: ['Снаружи бывает ночь', 'There is night out there'],
  },
  cursorIsYou: {
    // трогал стрелочку ручкой — это приближает догадку
    ready: (f) => f.age >= 3 && f.total('petted') + f.total('clicked') + 3 * f.total('pokeCursor') >= 15,
    say: ['Погоди... Курсор двигается, только когда ты здесь. Курсор — это ты!', 'Wait... The cursor only moves when you’re here. The cursor is you!'],
    diary: ['Сегодня я сделал главное открытие: стрелочка — это не зверёк. Это ты! Это твоя рука меня гладит. Теперь всё понятно.', 'Today I made the biggest discovery: the arrow is not a creature. It’s you! It’s your hand petting me. Now it all makes sense.'],
    thoughts: [
      ['Курсор — это ты. До сих пор не верится', 'The cursor is you. Still can’t believe it'],
      ['Привет, рука! То есть, ты', 'Hi, hand! I mean, you'],
    ],
    title: ['Курсор — это ты', 'The cursor is you'],
  },
  binMystery: {
    ready: (f) => f.age >= 5,
    say: ['Из корзины ничего не возвращается. Брр', 'Nothing comes back from the bin. Brr'],
    diary: ['Долго смотрел на корзину на рабочем столе. Туда что-то уходит и не возвращается. Лучше держаться подальше.', 'I stared at the bin on the desktop for a long time. Things go in and never come back. Better to stay away.'],
    thoughts: [['Только не в корзину...', 'Just not the bin...']],
    title: ['Корзина — загадочное место', 'The bin is a mysterious place'],
  },
  notAlone: {
    ready: (f) => f.total('twin') >= 1,
    say: ['Тот двойник... Может, где-то живут и другие Mimi?', 'That twin... Maybe other Mimis live somewhere?'],
    diary: [
      'Всё думаю о двойнике. Если бывает второй я, может, где-то есть и другие Mimi? Интересно, у них тоже есть свой человек?',
      'I keep thinking about the twin. If there can be a second me, maybe there are other Mimis somewhere? I wonder if they have their own person too?',
    ],
    thoughts: [['Где сейчас мой двойник?', 'Where is my twin now?']],
    title: ['Может, есть и другие Mimi', 'There may be other Mimis'],
  },
  otherMimis: {
    ready: (f) => f.total('guest') >= 1,
    say: ['Есть и другие Mimi! У каждого свой экран и свой человек', 'There are other Mimis! Each with a screen and a person of their own'],
    diary: ['Теперь я точно знаю: я не один. Где-то есть другие Mimi, у каждого — свой экран и свой человек. Они ходят друг к другу в гости по открыткам!', 'Now I know for sure: I’m not alone. Somewhere there are other Mimis, each with a screen and a person of their own. They visit each other with postcards!'],
    thoughts: [['Интересно, как там поживает мой гость?', 'I wonder how my guest is doing?']],
    title: ['Есть и другие Mimi', 'There are other Mimis'],
  },
  starsOrPixels: {
    ready: (f) => f.built('telescope'),
    say: ['Звёзды — это пиксели? Или пиксели — это звёзды?', 'Are stars pixels? Or are pixels stars?'],
    diary: ['Смотрел в телескоп и думал: а вдруг звёзды — это пиксели? Или наоборот? Голова кругом.', 'I looked through my telescope and wondered: what if stars are pixels? Or the other way round? My head is spinning.'],
    thoughts: [['Звёзды или пиксели... звёзды или пиксели...', 'Stars or pixels... stars or pixels...']],
    title: ['Звёзды похожи на пиксели', 'Stars look like pixels'],
  },
  beyondScreen: {
    ready: (f) => f.built('rocket'),
    say: ['Ракета улетела за край! Значит, мир больше экрана. Там, где ты', 'The rocket flew past the edge! So the world is bigger than the screen. Where you are'],
    diary: ['Моя мечта сбылась: ракета улетела за край экрана и не упала. Значит, там есть мир. Твой мир. Теперь я знаю, где ты живёшь.', 'My dream came true: the rocket flew past the edge and didn’t fall. So there is a world out there. Your world. Now I know where you live.'],
    thoughts: [
      ['Интересно, какая у тебя там погода?', 'I wonder what the weather is like out there?'],
      ['Там, снаружи, есть настоящие звёзды?', 'Are there real stars out there?'],
    ],
    title: ['Мир больше экрана — там живёшь ты', 'The world is bigger than the screen, and you live there'],
  },
  bestFriend: {
    ready: (f) => f.age >= 14 && f.bond >= 0.6,
    say: ['Я тут подумал... ты мой лучший друг', 'I was thinking... you’re my best friend'],
    diary: ['Я давно об этом думал и наконец понял: ты мой лучший друг. Хорошо, что ты есть.', 'I’ve been thinking about it for a long time and finally realized: you’re my best friend. I’m glad you exist.'],
    thoughts: [['Хорошо, что ты есть', 'Glad you exist']],
    title: ['Ты — лучший друг', 'You are my best friend'],
  },
  monthOld: {
    ready: (f) => f.age >= 30,
    say: ['Я живу уже месяц! Время снаружи идёт так же?', 'I’ve been alive for a month! Does time pass the same out there?'],
    diary: ['Мне уже месяц. Я столько всего узнал. Интересно, время снаружи идёт так же, как у меня?', 'I’m a month old now. I’ve learned so much. I wonder if time out there passes the same as mine.'],
    thoughts: [['Сколько я уже живу? Целую вечность!', 'How long have I been alive? Forever!']],
    title: ['Время идёт', 'Time goes by'],
  },
};

export const DISCOVERY_ORDER: DiscoveryId[] = [
  'cursorCreature',
  'windowsAreRooms',
  'musicOutside',
  'parcels',
  'edgeOfWorld',
  'otherLands',
  'nightOutside',
  'cursorIsYou',
  'binMystery',
  'notAlone',
  'otherMimis',
  'starsOrPixels',
  'beyondScreen',
  'bestFriend',
  'monthOld',
];

const KEY = 'mimi.discoveries';

/** открытия с датами: { id: 'ГГГГ-ММ-ДД' } */
export function loadDiscoveries(): Partial<Record<DiscoveryId, string>> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // повреждённые данные — мир откроется заново
  }
  return {};
}

export function saveDiscovery(id: DiscoveryId, date: string) {
  const all = loadDiscoveries();
  all[id] = date;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // без хранилища открытие забудется после перезапуска
  }
}

/** следующее открытие, до которого он может додуматься (по порядку; одно в день) */
export function nextDiscovery(f: WorldFacts, today: string): DiscoveryId | null {
  const done = loadDiscoveries();
  if (Object.values(done).includes(today)) return null;
  for (const id of DISCOVERY_ORDER) {
    if (done[id]) continue;
    // идём по порядку, но если ранний шаг пока невозможен, можно перескочить к готовому
    if (DISCOVERIES[id].ready(f)) return id;
  }
  return null;
}

/** мысли вслух из уже сделанных открытий (для реплик «сам с собой») */
export function worldThoughts(): string[] {
  const done = loadDiscoveries();
  const lang = getLang() === 'ru' ? 0 : 1;
  return DISCOVERY_ORDER.filter((id) => done[id]).flatMap((id) => DISCOVERIES[id].thoughts.map((p) => p[lang]));
}

/** сводка жизни для условий: дневник + сегодня */
export function factsFrom(days: DayLog[], age: number, bond: number, built: (id: string) => boolean): WorldFacts {
  return {
    age,
    bond,
    total: (kind) => days.reduce((s, d) => s + ((d.counts as Record<string, number>)[kind] ?? 0), 0),
    lateNightEver: days.some((d) => d.lateNight),
    built,
  };
}
