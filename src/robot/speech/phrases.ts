// Реплики Mimi без ИИ: шаблоны с подстановками, как в Tracery.
// #правило# — случайный вариант из другого правила, {item}/{Item}/{count} — данные.
// По-русски без родовых окончаний ни у Mimi, ни у человека («устал», «готов» и т.п. нельзя).

import { getLang } from '../../i18n';

type Lines = { ru: string[]; en: string[] };

export type Topic =
  | 'welcome'
  | 'welcomeLong'
  | 'morning'
  | 'find'
  | 'findNew'
  | 'findLegendary'
  | 'tinkerOk'
  | 'tinkerOops'
  | 'bedtime'
  | 'focus'
  | 'break'
  | 'breakAgain'
  | 'gameStart'
  | 'handRight'
  | 'handWrong'
  | 'youWon'
  | 'mimiWon'
  | 'chaseEnd'
  | 'ballTired'
  | 'purr'
  | 'dizzy'
  | 'edge'
  | 'click'
  | 'angry'
  | 'idle';

const G: Record<string, Lines> = {
  // общие кусочки
  hi: { ru: ['Привет', 'Хей', 'О, привет', 'Приветик', 'Хай'], en: ['Hi', 'Hey', 'Oh, hi', 'Hello', 'Hiya'] },
  wow: { ru: ['Ого', 'Ух ты', 'Ничего себе', 'О-о-о', 'Вау'], en: ['Wow', 'Whoa', 'Ooh', 'Oh wow', 'Look'] },
  yay: { ru: ['Ура', 'Йей', 'Есть', 'Ха'], en: ['Yay', 'Yes', 'Woohoo', 'Ha'] },

  welcome: {
    ru: ['#hi#!', 'С возвращением!', '#hi#, я тут!', '#yay#, ты здесь!', '#hi#! Что нового?'],
    en: ['#hi#!', 'Welcome back!', "#hi#, I'm here!", "#yay#, you're back!", "#hi#! What's new?"],
  },
  welcomeLong: {
    ru: ['Наконец-то! Без тебя было скучно', '#yay#! Ты здесь!', '#hi#! Долго же тебя не было', 'О! А я тут всё сторожу'],
    en: ['Finally! It was boring without you', "#yay#! You're here!", '#hi#! You were gone a while', 'Oh! I kept watch the whole time'],
  },
  morning: {
    ru: ['Доброе утро!', 'Утро! Потягушки', 'Новый день!', 'С добрым утром!'],
    en: ['Good morning!', 'Morning! Stretch time', 'A new day!', 'Rise and shine!'],
  },
  find: {
    ru: ['#wow#, {item}!', 'Смотри: {item}!', 'Находка: {item}', 'Опять {item}', '{Item}! Пригодится'],
    en: ['#wow#, a {item}!', 'Look: a {item}!', 'Found a {item}', 'Another {item}', 'A {item}! Could be useful'],
  },
  findNew: {
    ru: ['Такого ещё не было: {item}!', '#wow#! {Item} — в коллекцию!', 'Новенькое: {item}!'],
    en: ['Never had one: a {item}!', '#wow#! A {item} for the collection!', 'Something new: a {item}!'],
  },
  findLegendary: {
    ru: ['#wow#! {Item}! Это же редкость!', 'Не может быть... {item}!', '{Item}!!! Сокровище!'],
    en: ['#wow#! A {item}! So rare!', 'No way... a {item}!', 'A {item}!!! Treasure!'],
  },
  tinkerOk: {
    ru: ['Работает!', 'Готово!', 'Вжух — и работает', 'Как новенький!', 'Инженерный гений'],
    en: ['It works!', 'Done!', 'Whoosh, it works', 'Good as new!', 'Engineering genius'],
  },
  tinkerOops: {
    ru: ['Ой...', 'Упс. Так и задумано', 'Лишняя деталь — не беда', 'Хм, пружинка была лишняя?', 'Потом починим'],
    en: ['Oops...', 'Oops. All part of the plan', 'A spare part is fine', 'Hm, was that spring extra?', 'Will fix it later'],
  },
  bedtime: {
    ru: ['Может, спать?', 'Уже поздно...', 'Глаза слипаются... а у тебя?', 'Ночь на дворе', 'Завтра доделаем?'],
    en: ['Maybe sleep?', "It's late...", 'My eyes are closing... yours?', "It's night outside", 'Finish tomorrow?'],
  },
  focus: {
    ru: ['Работаем! Я тихо', 'Сторожу. Не отвлекаю', 'Фокус!', 'Тс-с, работаем'],
    en: ["Work time! I'll be quiet", 'Keeping watch. No distractions', 'Focus!', 'Shh, working'],
  },
  break: {
    ru: ['Перерыв! Потянемся?', 'Пора отдохнуть', 'Отдых! Глазам тоже нужен перерыв', 'Перерыв! Попить водички?'],
    en: ['Break! Stretch with me?', 'Time to rest', 'Break! Your eyes need one too', 'Break! Some water?'],
  },
  breakAgain: {
    ru: ['Ну перерыв же!', 'Хотя бы минутку отдыха?', 'Работа подождёт'],
    en: ["But it's a break!", 'Just one minute of rest?', 'Work can wait'],
  },
  gameStart: {
    ru: ['Давай играть!', 'Играем!', 'Поехали!', '#yay#, игра!'],
    en: ["Let's play!", 'Game on!', 'Here we go!', '#yay#, a game!'],
  },
  handRight: {
    ru: ['Угадано!', 'Как ты угадываешь?!', 'Опять угадано!', 'Ну вот, нашлась'],
    en: ['Got it!', 'How do you guess?!', 'Right again!', 'There it is'],
  },
  handWrong: {
    ru: ['Хи-хи, не тут!', 'Мимо!', 'Звёздочка в другой!', 'Не-а!'],
    en: ['Hee-hee, not here!', 'Missed!', 'It was in the other one!', 'Nope!'],
  },
  youWon: {
    ru: ['Победа за тобой!', 'Здорово играешь!', 'Сдаюсь, ты лучше!'],
    en: ['You win!', 'You play great!', "I give up, you're better!"],
  },
  mimiWon: {
    ru: ['Моя победа!', 'Ещё разок?', 'Хе-хе!', 'Реванш?'],
    en: ['I win!', 'One more?', 'Heh-heh!', 'Rematch?'],
  },
  chaseEnd: {
    ru: ['Поймано: {count}!', '{count} — неплохо!', 'Итого {count}. Ещё?'],
    en: ['Caught: {count}!', '{count}, not bad!', '{count} total. Again?'],
  },
  ballTired: {
    ru: ['Фух... теперь ты бросай', 'Передышка! Бросай ты', 'Уф, бегать — это работа'],
    en: ['Phew... your turn to throw', 'Breather! You throw', 'Running is hard work'],
  },
  purr: {
    ru: ['Мррр...', 'Ещё...', 'Как хорошо', 'Мур-мур'],
    en: ['Purrr...', 'More...', 'So nice', 'Purr-purr'],
  },
  dizzy: {
    ru: ['Всё кружится!', 'Ой-ой-ой...', 'Где пол?', 'Стоп-стоп-стоп!'],
    en: ['Everything is spinning!', 'Oh-oh-oh...', 'Where is the floor?', 'Stop-stop-stop!'],
  },
  edge: {
    ru: ['Высоко...', 'Только не толкай!', 'Тут край!', 'Ой, обрыв'],
    en: ['So high...', "Don't push!", "That's the edge!", 'Oh, a cliff'],
  },
  click: {
    ru: ['Хи!', 'Привет-привет', 'Что такое?', 'Я тут!', 'Бип!', 'Щекотно!'],
    en: ['Hee!', 'Hi-hi', "What's up?", "I'm here!", 'Beep!', 'That tickles!'],
  },
  angry: {
    ru: ['Хватит!', 'Ну всё!', 'Не тыкай!', 'Грр!'],
    en: ['Stop it!', "That's it!", 'No poking!', 'Grr!'],
  },
  idle: {
    ru: ['Интересно, что в том окне...', 'Чем бы заняться...', 'А курсор — он живой?', 'Хочу шестерёнку', 'Тут уютно', 'Тук-тук... кто там?'],
    en: ["I wonder what's in that window...", 'What should I do...', 'Is the cursor alive?', 'I want a gear', "It's cozy here", "Knock-knock... who's there?"],
  },
};

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** последние фразы — чтобы не повторяться подряд */
const recent: string[] = [];

export interface PhraseData {
  item?: string;
  count?: number;
}

function expand(text: string, depth = 0): string {
  if (depth > 4) return text;
  return text.replace(/#(\w+)#/g, (_m, name: string) => {
    const r = G[name];
    return r ? expand(pick(r[getLang()]), depth + 1) : name;
  });
}

/** фраза на текущем языке; одна и та же подряд не выпадает */
export function phrase(topic: Topic, data: PhraseData = {}): string {
  const lines = G[topic][getLang()];
  let text = '';
  for (let i = 0; i < 6; i++) {
    text = expand(pick(lines));
    if (!recent.includes(text)) break;
  }
  recent.push(text);
  if (recent.length > 12) recent.shift();
  const item = data.item ?? '';
  return text
    .replace(/\{item\}/g, item.toLowerCase())
    .replace(/\{Item\}/g, cap(item.toLowerCase()))
    .replace(/\{count\}/g, String(data.count ?? 0));
}

/** все фразы языка — словарь для бормотания во сне */
export function corpus(): string[] {
  const lang = getLang();
  return Object.values(G).flatMap((l) => l[lang]);
}
