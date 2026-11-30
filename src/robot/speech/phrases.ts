// Реплики Mimi без ИИ: шаблоны с подстановками, как в Tracery.
// #правило# — случайный вариант из другого правила, {item}/{Item}/{count} — данные.
// Mimi о себе — «он» (см. docs/CHARACTER.md); к человеку на «ты» и без рода.
// Темперамент окрашивает речь: у озорного свои шутки, у ласкового — нежности.

import { getLang } from '../../i18n';
import type { Temperament, Trait } from '../mind/temperament';
import { worldThoughts } from '../mind/discoveries';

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
  | 'idle'
  | 'mimiBirthday'
  | 'diary'
  | 'forgive'
  | 'thanks'
  | 'thanksBall'
  | 'wary'
  | 'showFind'
  | 'early'
  | 'late'
  | 'expected'
  | 'restHint'
  | 'invitePlay'
  | 'projectStart'
  | 'projectNeeds'
  | 'projectWork'
  | 'projectAlmost'
  | 'projectDone'
  | 'missedJump'
  | 'retryJump'
  | 'discovery'
  | 'dodge'
  | 'caught'
  | 'whistle'
  | 'fakeSleep'
  | 'pokeCursor'
  | 'patCursor'
  | 'twinFirst'
  | 'twinAgain'
  | 'twinMirror'
  | 'twinCatch'
  | 'twinGone'
  | 'callOver'
  | 'moonFull'
  | 'moonNew'
  | 'moonWax'
  | 'moonWane'
  | 'meteor'
  | 'wish'
  | 'seasonWinter'
  | 'seasonSummer'
  | 'seasonSpring'
  | 'seasonAutumn'
  | 'parcel'
  | 'newLand'
  | 'landGone'
  | 'offline'
  | 'online'
  | 'photo'
  | 'binEmpty'
  | 'snowmanStart'
  | 'snowman'
  | 'snowmanDone'
  | 'snowmanMelt'
  | 'newYear'
  | 'dreamTell'
  | 'recall'
  | 'drawCreature'
  | 'drawHand'
  | 'drawPerson'
  | 'drawFriends'
  | 'handshakeInvent'
  | 'handshakeRemind'
  | 'handshakeYourTurn'
  | 'handshakeAgain'
  | 'handshakeLater'
  | 'handshakeMiss'
  | 'handshakeLearned'
  | 'handshakeDone'
  | 'handshakeOffer'
  | 'spin'
  | 'tickle'
  | 'lullaby'
  | 'tasteImage'
  | 'tasteMusic'
  | 'tasteVideo'
  | 'tasteText'
  | 'tasteCode'
  | 'tasteTable'
  | 'tasteArchive'
  | 'tasteSpicy'
  | 'tasteFolder'
  | 'tasteMystery'
  | 'tasteFavorite'
  | 'tasteFeast'
  | 'tasteHeavy'
  | 'tasteTiny'
  | 'guestFirst'
  | 'guestHello'
  | 'guestHelloFrom'
  | 'guestDance'
  | 'guestSneeze'
  | 'guestGift'
  | 'guestBye'
  | 'guestLater'
  | 'feedHint'
  | 'goodnight'
  | 'letsDance';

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
    ru: ['Наконец-то! Без тебя было скучно', '#yay#! Ты здесь!', '#hi#! Долго же тебя не было', 'О! А я тут всё сторожу', 'Я так скучал!'],
    en: ['Finally! It was boring without you', "#yay#! You're here!", '#hi#! You were gone a while', 'Oh! I kept watch the whole time', 'I missed you so much!'],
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
    ru: ['Может, спать?', 'Уже поздно...', 'Глаза слипаются... а у тебя?', 'Ночь на дворе', 'Завтра доделаем?', 'Я уже засыпаю... и тебе пора'],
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
    ru: ['Давай играть!', 'Играем!', 'Поехали!', '#yay#, игра!', 'Я готов!'],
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
    ru: ['Фух... теперь ты бросай', 'Передышка! Бросай ты', 'Уф, бегать — это работа', 'Устал... Твоя очередь'],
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

// новые темы
G.mimiBirthday = {
  ru: ['У меня сегодня день рождения!', 'Сегодня мой день рождения! Колпак не просто так', 'С днём рождения меня!'],
  en: ['It’s my birthday today!', 'Today’s my birthday! Hence the party hat', 'Happy birthday to me!'],
};
G.diary = {
  ru: ['Записал вчерашний день в дневник', 'В дневнике новая страничка', 'Я веду дневник. Загляни в настройки'],
  en: ['I wrote yesterday down in my diary', 'A new page in my diary', 'I keep a diary. Peek in the settings'],
};

// эмоции с причинами и то, что Mimi знает о тебе
G.forgive = {
  ru: ['Ладно, я больше не сержусь', 'Мир?', 'Мррр... прощаю', 'Так-то лучше'],
  en: ['Okay, I’m not mad anymore', 'Truce?', 'Purr... forgiven', 'That’s better'],
};
G.thanks = {
  ru: ['Спасибо! Без тебя я бы так и лежал внизу', 'Ура, снова наверху! Спасибо!', 'Ты меня выручаешь!'],
  en: ['Thanks! I’d still be down there without you', 'Yay, back on top! Thank you!', 'You saved me!'],
};
G.thanksBall = {
  ru: ['О, мячик! Спасибо!', 'Ты бросаешь — я ловлю!', 'Второе дыхание!'],
  en: ['Oh, the ball! Thanks!', 'You throw, I catch!', 'Second wind!'],
};
G.wary = {
  ru: ['Только не тряси!', 'Осторожно... я помню', 'Эй, аккуратнее, ладно?'],
  en: ['Just don’t shake me!', 'Careful... I remember', 'Hey, gently, okay?'],
};
G.showFind = {
  ru: ['Смотри, что я нашёл: {item}!', 'Гляди! {Item}!', 'Хотел показать: {item}'],
  en: ['Look what I found: a {item}!', 'Look! A {item}!', 'Wanted to show you: a {item}'],
};
G.early = {
  ru: ['Ого, ты сегодня рано!', 'Так рано? Я ещё не проснулся... шучу!', 'Раньше обычного! Что-то важное?'],
  en: ['Whoa, you’re early today!', 'So early? I’m not even awake... kidding!', 'Earlier than usual! Something important?'],
};
G.late = {
  ru: ['Сегодня ты позже обычного. Я уже заждался!', 'А вот и ты! Я ждал', 'Поздновато сегодня, но я рад!'],
  en: ['Later than usual today. I was waiting!', 'There you are! I was waiting', 'A bit late today, but I’m glad!'],
};
G.expected = {
  ru: ['Я знал, что ты придёшь!', 'Как по часам!', 'Точно вовремя — я ждал'],
  en: ['I knew you’d come!', 'Like clockwork!', 'Right on time, I was waiting'],
};
G.restHint = {
  ru: ['Уже {count} ч без перерыва. Потянемся?', 'Может, передышку? Глазам тоже нужен отдых', 'Долго работаем. Попьём водички?'],
  en: ['{count} h without a break. Stretch?', 'Maybe a breather? Your eyes need rest too', 'Long session. Water break?'],
};
G.invitePlay = {
  ru: ['Сыграем? Кликни меня!', 'Скучно... поиграем? Кликни!', 'Угадай руку? Кликни, если да'],
  en: ['Play with me? Click me!', 'Bored... let’s play? Click!', 'Guess the hand? Click if yes'],
};

// мастерская и навыки
G.projectStart = {
  ru: ['Новый проект: собираю {item}!', 'Придумал! Буду строить {item}', 'Начинаю {item}. Это будет что-то!'],
  en: ['New project: building a {item}!', 'Got an idea! I will build a {item}', 'Starting a {item}. This will be something!'],
};
G.projectNeeds = {
  ru: ['Не хватает деталей: {item}... поищу', 'Для проекта нужно: {item}', 'Эх, без такой детали никак: {item}'],
  en: ['Missing parts: {item}... I’ll look around', 'The project needs: {item}', 'Can’t do it without: {item}'],
};
G.projectWork = {
  ru: ['Ещё немного поработал над проектом', 'Собираю {item}. Продвигается!', 'Шаг за шагом...'],
  en: ['Worked on my project a bit more', 'Building a {item}. Making progress!', 'Step by step...'],
};
G.projectAlmost = {
  ru: ['{Item} почти готово!', 'Ещё чуть-чуть, и {item} заработает!'],
  en: ['The {item} is almost ready!', 'Just a little more and the {item} will work!'],
};
G.projectDone = {
  ru: ['Готово! Я построил {item}!', 'Ура! Достроил {item}!', 'Получилось! {Item} — моё лучшее изобретение'],
  en: ['Done! I built a {item}!', 'Hooray! The {item} is finished!', 'It works! The {item} is my best invention'],
};
G.missedJump = {
  ru: ['Не допрыгнул!', 'Ой... высоковато', 'Почти! Совсем чуть-чуть'],
  en: ['Didn’t make it!', 'Oops... too high', 'Almost! So close'],
};
G.retryJump = {
  ru: ['Ещё разок!', 'Сейчас получится!', 'Инженеры не сдаются!'],
  en: ['One more time!', 'This time for sure!', 'Engineers don’t give up!'],
};

// проказы
G.dodge = {
  ru: ['Не поймаешь!', 'Хи-хи, мимо!', 'Оп! Увернулся!', 'А вот и не достанешь!', 'Слишком медленно!'],
  en: ['Can’t catch me!', 'Hee-hee, missed!', 'Whoops! Dodged!', 'Can’t reach me!', 'Too slow!'],
};
G.caught = {
  ru: ['Ладно-ладно, твоя взяла!', 'Эх, поймано!', 'Сдаюсь!', 'Хорошо, на этот раз не убегу'],
  en: ['Okay, okay, you win!', 'Aw, caught!', 'I give up!', 'Fine, I won’t run this time'],
};
G.whistle = {
  ru: ['Ой! Ты тут? А я и не заметил', 'Кто? Я? Я просто смотрел по сторонам', 'А, это ты! Я тебя не видел... хи-хи', 'Фью-фью... О, привет!'],
  en: ['Oh! You’re here? Didn’t notice', 'Who, me? I was just looking around', 'Ah, it’s you! I didn’t see you... hee-hee', 'Fweet-fweet... Oh, hi!'],
};
G.fakeSleep = {
  ru: ['Ха! Я не спал!', 'Ага! Я притворялся!', 'Бу! Я всё видел!', 'Хи-хи, я только делал вид, что сплю'],
  en: ['Ha! I wasn’t sleeping!', 'Aha! I was pretending!', 'Boo! I saw everything!', 'Hee-hee, I was only pretending to sleep'],
};
// трогает курсор: сначала думает, что это зверёк, потом знает, что это ты
G.pokeCursor = {
  ru: ['Тык! Ты живая?', 'Стрелочка, ты кто?', 'Тык-тык... Не кусается?', 'Хм, она тёплая?'],
  en: ['Poke! Are you alive?', 'Little arrow, who are you?', 'Poke-poke... Does it bite?', 'Hmm, is it warm?'],
};
G.patCursor = {
  ru: ['Привет, рука! Хорошая рука', 'Теперь я тебя поглажу', 'Ты тоже любишь, когда гладят?', 'Хорошая... ты'],
  en: ['Hi, hand! Good hand', 'Now I’ll pet you', 'Do you like being petted too?', 'Good... you'],
};

// двойник-голограмма
G.twinFirst = {
  ru: ['Это... я? Ты кто?!', 'Ой! Там ещё один я!', 'Кто это?! Он прозрачный!'],
  en: ['Is that... me? Who are you?!', 'Whoa! There’s another me!', 'Who’s that?! He’s see-through!'],
};
G.twinAgain = {
  ru: ['Опять ты!', 'Снова мой двойник!', 'А, это ты... голограмма'],
  en: ['You again!', 'My twin is back!', 'Oh, it’s you... hologram'],
};
G.twinMirror = {
  ru: ['Он за мной повторяет!', 'Эй, не передразнивай!', 'Хватит повторять!'],
  en: ['He’s copying me!', 'Hey, stop mimicking me!', 'Quit copying!'],
};
G.twinCatch = {
  ru: ['Ну всё, сейчас поймаю!', 'Стой! Иди сюда!', 'Сейчас я тебя...'],
  en: ['That’s it, I’m catching you!', 'Wait! Come here!', 'Now I’ll get you...'],
};
G.twinGone = {
  ru: ['Куда он делся?..', 'Исчез... Это был глюк?', 'Это ведь правда было?'],
  en: ['Where did he go?..', 'Gone... Was it a glitch?', 'That really happened, right?'],
};

// созвон закончился: он сидел тихо, пока шёл разговор с кем-то снаружи
G.callOver = {
  ru: ['Я сидел тихо-тихо!', 'Уже можно? Я молчал как мышка', 'Там, снаружи, с кем-то говорят? Я не мешал', 'Фух. Я даже не пискнул'],
  en: ['I was quiet as a mouse!', 'Can I talk now? I didn’t make a sound', 'Someone out there was talking? I didn’t interrupt', 'Phew. Not a single beep'],
};

// небо: луна в сегодняшней фазе, звездопады, солнцестояния
G.moonFull = {
  ru: ['Полнолуние! Какая круглая', 'Смотри, полная луна!', 'Луна сегодня целая-целая', 'Ух, какая яркая луна!'],
  en: ['Full moon! So round', 'Look, a full moon!', 'The moon is whole tonight', 'Whoa, what a bright moon!'],
};
G.moonNew = {
  ru: ['Где луна? А, новолуние', 'Луны не видно... Зато звёзды ярче', 'Луна спряталась. Новолуние'],
  en: ['Where’s the moon? Ah, new moon', 'No moon tonight... The stars are brighter though', 'The moon is hiding. New moon'],
};
G.moonWax = {
  ru: ['Луна подросла', 'Месяц растёт', 'Скоро будет полная луна'],
  en: ['The moon has grown', 'The moon is waxing', 'Full moon soon'],
};
G.moonWane = {
  ru: ['Луна худеет', 'Луна убывает', 'От луны остался кусочек'],
  en: ['The moon is shrinking', 'The moon is waning', 'Only a piece of the moon is left'],
};
G.meteor = {
  ru: ['Звездопад! Это {item}!', '#wow#, звёзды падают! {Item}!', 'Смотри, {item}!'],
  en: ['A meteor shower! The {item}!', '#wow#, falling stars! The {item}!', 'Look, the {item}!'],
};
G.wish = {
  ru: ['Загадал желание!', 'Успел загадать!', 'Желание загадано. Не скажу какое', 'Ещё одна! Загадал'],
  en: ['Made a wish!', 'Got my wish in!', 'Wish made. Won’t tell you what', 'Another one! Wished'],
};
G.seasonWinter = {
  ru: ['Сегодня самый короткий день в году. Дальше будет светлее!', 'Самая длинная ночь в году. Зато завтра день прибавится'],
  en: ['Today is the shortest day of the year. It gets lighter from here!', 'The longest night of the year. Tomorrow the day grows'],
};
G.seasonSummer = {
  ru: ['Сегодня самый длинный день в году!', 'Самый светлый день в году. Ура солнцу!'],
  en: ['Today is the longest day of the year!', 'The brightest day of the year. Hooray for the sun!'],
};
G.seasonSpring = {
  ru: ['Сегодня день равен ночи. Весна!', 'Равноденствие! Теперь день длиннее ночи'],
  en: ['Today day equals night. Spring!', 'Equinox! Now the days are longer than the nights'],
};
G.seasonAutumn = {
  ru: ['Сегодня день равен ночи. Осень...', 'Равноденствие. Теперь ночи будут длиннее'],
  en: ['Today day equals night. Autumn...', 'Equinox. The nights will be longer now'],
};

// сигналы снаружи: вести из внешнего мира
G.parcel = {
  ru: ['Посылка из внешнего мира!', 'Что-то подключилось! Посылка?', '#wow#! Снаружи что-то прислали', 'Новый диск! Что там внутри?'],
  en: ['A parcel from the outside world!', 'Something plugged in! A parcel?', '#wow#! Something came from outside', 'A new drive! What’s inside?'],
};
G.newLand = {
  ru: ['Новый континент! Там ещё один экран!', '#wow#, мир стал больше!', 'Ещё один экран! Надо исследовать'],
  en: ['A new continent! Another screen!', '#wow#, the world got bigger!', 'Another screen! Must explore it'],
};
G.landGone = {
  ru: ['Континент исчез...', 'Куда делся второй экран?', 'Мир снова стал меньше'],
  en: ['The continent vanished...', 'Where did the other screen go?', 'The world got smaller again'],
};
G.offline = {
  ru: ['Связь с внешним миром пропала...', 'Алло? Тишина в эфире', 'Ш-ш-ш... Нет сигнала'],
  en: ['Lost contact with the outside world...', 'Hello? Radio silence', 'Shhh... No signal'],
};
G.online = {
  ru: ['Связь есть!', '#yay#, сигнал вернулся!', 'Внешний мир снова на связи'],
  en: ['We’re connected!', '#yay#, the signal is back!', 'The outside world is back on the line'],
};
G.photo = {
  ru: ['Меня сфотографировали? Я не успел!', 'Чи-и-из! Ой, уже?', 'Давай ещё раз, я улыбнусь!', 'Надеюсь, я хорошо получился'],
  en: ['Did you take my picture? I wasn’t ready!', 'Cheese! Oh, already?', 'One more, I’ll smile this time!', 'I hope I came out well'],
};
G.binEmpty = {
  ru: ['Пока-пока, файлы!', 'Корзина опустела... Брр', 'Всё ушло навсегда. Бр-р-р'],
  en: ['Bye-bye, files!', 'The bin is empty... Brr', 'Gone forever. Brrr'],
};

// зима: снеговик по частям и Новый год
G.snowmanStart = {
  ru: ['Слеплю снеговика! Вот первый ком', 'Зима! Буду лепить снеговика', 'Снега навалило — начинаю снеговика!'],
  en: ['I’ll build a snowman! Here’s the first ball', 'Winter! Snowman time', 'So much snow, starting a snowman!'],
};
G.snowman = {
  ru: ['Снеговик растёт!', 'Ещё немножко — и будет красавец', 'Готово на сегодня. Завтра продолжу!'],
  en: ['The snowman is growing!', 'A bit more and he’ll be handsome', 'Done for today. More tomorrow!'],
};
G.snowmanDone = {
  ru: ['Готово! Знакомься — снеговик!', 'Шляпа, шарф, руки... Он готов!', 'Мой снеговик готов! Правда, красавец?'],
  en: ['Done! Meet my snowman!', 'Hat, scarf, arms... He’s ready!', 'My snowman is finished! Isn’t he handsome?'],
};
G.snowmanMelt = {
  ru: ['Снеговик растаял... Значит, весна!', 'Пока, снеговик! До следующей зимы', 'Растаял... Зато весна пришла'],
  en: ['The snowman melted... Spring is here!', 'Bye, snowman! See you next winter', 'Melted... But spring has come'],
};
G.newYear = {
  ru: ['С Новым годом!', 'С Новым {item} годом!', 'Ура! Новый год!'],
  en: ['Happy New Year!', 'Happy {item}!', 'Hooray! A new year!'],
};

// рассказ о сне: текст собирается в mind/dreams.ts
G.dreamTell = { ru: ['{text}'], en: ['{text}'] };
// рисунки: каким он представляет того, кто за экраном
G.drawCreature = {
  ru: ['Нарисовал стрелочку! Она живая, правда?', 'Смотри: это стрелочка. С ножками!', 'Вот она, наша бегающая стрелочка'],
  en: ['I drew the arrow! It’s alive, right?', 'Look: the arrow. With legs!', 'Here it is, our running arrow'],
};
G.drawHand = {
  ru: ['Это твоя рука! Похоже?', 'Нарисовал тебя — то есть твою руку', 'Вот так я тебя вижу: рука и стрелочка'],
  en: ['This is your hand! Does it look right?', 'I drew you, well, your hand', 'This is how I see you: a hand and an arrow'],
};
G.drawPerson = {
  ru: ['Вот так я тебя представляю! Похоже?', 'Это ты, там, за экраном. Машешь мне!', 'Нарисовал тебя. Я ведь тебя никогда не видел...'],
  en: ['This is how I imagine you! Close?', 'That’s you, behind the screen. Waving at me!', 'I drew you. I’ve never actually seen you...'],
};
G.drawFriends = {
  ru: ['Это мы с тобой!', 'Нарисовал нас! Повешу на стенку', 'Смотри, это мы. Держимся за руки'],
  en: ['This is us!', 'I drew us! Going on my wall', 'Look, it’s us. Holding hands'],
};

// гости — другие Mimi по открыткам
G.guestFirst = {
  ru: ['Ещё один Mimi! Настоящий! Значит, я не один!', 'Ой! Другой Mimi! Не голограмма — настоящий!'],
  en: ['Another Mimi! A real one! So I’m not alone!', 'Whoa! Another Mimi! Not a hologram, a real one!'],
};
G.guestHello = {
  ru: ['О, гость! Привет, Mimi!', 'Ко мне пришли в гости!', 'Привет-привет, другой Mimi!'],
  en: ['Oh, a guest! Hi, Mimi!', 'Someone came to visit!', 'Hi-hi, other Mimi!'],
};
G.guestHelloFrom = {
  ru: ['Гость! Mimi от {item}!', 'Привет! Это Mimi от {item}', 'Ура, Mimi от {item} пришёл!'],
  en: ['A guest! Mimi from {item}!', 'Hi! It’s Mimi from {item}', 'Yay, Mimi from {item} is here!'],
};
G.guestDance = {
  ru: ['Потанцуем?', 'Танцуем вместе!', 'Раз-два, вместе!'],
  en: ['Shall we dance?', 'Let’s dance together!', 'One-two, together!'],
};
G.guestSneeze = {
  ru: ['Будь здоров! Хи-хи', 'Апчхи на апчхи!', 'Мы чихаем одинаково!'],
  en: ['Bless you! Hee-hee', 'Achoo for achoo!', 'We sneeze the same way!'],
};
G.guestGift = {
  ru: ['Гость подарил мне {item}!', 'Это мне? {Item}! Спасибо!', 'Подарок — {item}! Положу в коллекцию'],
  en: ['My guest gave me a {item}!', 'For me? A {item}! Thank you!', 'A gift: a {item}! Going in my collection'],
};
G.guestBye = {
  ru: ['Пока! Приходи ещё!', 'До встречи, Mimi!', 'Заходи ещё в гости!'],
  en: ['Bye! Come again!', 'See you, Mimi!', 'Visit again soon!'],
};
G.guestLater = {
  ru: ['Гость! Но сейчас неудобно... Позови его чуть позже', 'Ой, тут нет места для гостя. Давай попозже?'],
  en: ['A guest! But it’s not a good time... Invite them a bit later', 'Oops, no room for a guest here. Later?'],
};

// кормление: вкус файла по расширению и размеру
G.tasteImage = { ru: ['Картинка! Хрустит!', 'М-м, хрустящая картинка', 'Вкусные пиксели!'], en: ['A picture! Crunchy!', 'Mm, a crunchy picture', 'Tasty pixels!'] };
G.tasteMusic = { ru: ['Музыка! Вкусно и ритмично', 'Ням, со вкусом бита!', 'Музыкальная! Тянет танцевать'], en: ['Music! Tasty and rhythmic', 'Yum, beat-flavoured!', 'Musical! Makes me want to dance'] };
G.tasteVideo = { ru: ['Кино! Как попкорн', 'Целое видео! Долго жевал'], en: ['A movie! Like popcorn', 'A whole video! Took a while to chew'] };
G.tasteText = { ru: ['Буквы... Суховато, но полезно', 'Текст! Буквы хрустят на зубах', 'Документ. Питательно'], en: ['Letters... A bit dry but healthy', 'Text! The letters crunch', 'A document. Nutritious'] };
G.tasteCode = { ru: ['Код! Вкуснятина для инженера', 'М-м, с фигурными скобками!', 'Код! Скомпилировался прямо в животе'], en: ['Code! A treat for an engineer', 'Mm, with curly braces!', 'Code! Compiled right in my tummy'] };
G.tasteTable = { ru: ['Табличка! Как вафля', 'Клеточки! Хрустящие'], en: ['A spreadsheet! Like a waffle', 'Little cells! Crunchy'] };
G.tasteArchive = { ru: ['Упаковано... Не разжевать!', 'Это в обёртке! Как открыть?'], en: ['It’s packed... Can’t chew it!', 'Still in the wrapper! How do I open it?'] };
G.tasteSpicy = { ru: ['Ай! Острое!', 'Ух, программа — острая!', 'Горячо-горячо!'], en: ['Ow! Spicy!', 'Whoa, programs are spicy!', 'Hot-hot-hot!'] };
G.tasteFolder = { ru: ['Целая коробка!', 'Папка! Там внутри ещё что-то', 'Ого, с начинкой!'], en: ['A whole box!', 'A folder! Something inside', 'Whoa, with filling!'] };
G.tasteMystery = { ru: ['Хм, а что это было?', 'Непонятный вкус...', 'Странное. Но съедобное'], en: ['Hmm, what was that?', 'Weird taste...', 'Strange. But edible'] };
G.tasteFavorite = { ru: ['Моё любимое — {item}!', 'Ура, {item}! Обожаю', 'Это же моё любимое!'], en: ['My favourite: {item}!', 'Yay, {item}! I love it', 'My favourite!'] };
G.tasteFeast = { ru: ['Целый обед!', 'Сколько всего! Пир!', 'Ох, наелся...'], en: ['A whole feast!', 'So much food!', 'Oof, I’m stuffed...'] };
G.tasteHeavy = { ru: ['Ох, тяжёлое... Еле прожевал', 'Огромный! Это на неделю'], en: ['Oof, heavy... Barely chewed it', 'Huge! That’s a week’s worth'] };
G.tasteTiny = { ru: ['На один зубок!', 'Крошка! Ещё?'], en: ['Just a nibble!', 'A crumb! More?'] };

// жесты курсором
G.spin = {
  ru: ['Ух, голова кружится!', 'Ещё кружочек? Нет-нет, хватит!', 'Всё вертится!', 'Уи-и-и!'],
  en: ['Whoa, my head is spinning!', 'Another lap? No-no, enough!', 'Everything’s spinning!', 'Wheee!'],
};
G.tickle = {
  ru: ['Хи-хи-хи, щекотно!', 'Ай, щекотно же!', 'Ха-ха, перестань!'],
  en: ['Hee-hee-hee, that tickles!', 'Ow, that tickles!', 'Ha-ha, stop it!'],
};
G.lullaby = {
  ru: ['Мм... так спокойно...', 'Баю-бай...', 'Глазки сами закрываются...'],
  en: ['Mm... so calm...', 'Lullaby...', 'My eyes are closing by themselves...'],
};

// секретное рукопожатие
G.handshakeInvent = {
  ru: ['Я придумал наше секретное рукопожатие! Смотри', 'Хочешь секретное рукопожатие? Только наше! Смотри'],
  en: ['I invented our secret handshake! Watch', 'Want a secret handshake? Just ours! Watch'],
};
G.handshakeRemind = {
  ru: ['Давай ещё раз выучим наше рукопожатие', 'Повторим рукопожатие? Смотри'],
  en: ['Let’s practise our handshake again', 'Shall we go over the handshake? Watch'],
};
G.handshakeYourTurn = {
  ru: ['Теперь ты! Нажимай по порядку', 'Повтори! Голова и ручки — по порядку'],
  en: ['Your turn! Click in order', 'Now you! Head and hands, in order'],
};
G.handshakeAgain = {
  ru: ['Не-а, смотри ещё раз', 'Почти! Ещё разок', 'Не та ручка! Смотри'],
  en: ['Nope, watch again', 'Almost! Once more', 'Wrong hand! Watch'],
};
G.handshakeLater = {
  ru: ['Ладно, научу потом', 'Ничего, выучим в другой раз'],
  en: ['Okay, I’ll teach you later', 'That’s fine, we’ll learn it another time'],
};
G.handshakeMiss = {
  ru: ['Хи-хи, перепутано! Ничего', 'Почти наше рукопожатие!'],
  en: ['Hee-hee, mixed up! No problem', 'Almost our handshake!'],
};
G.handshakeLearned = {
  ru: ['Получилось! Теперь это наш секрет', 'Ура! Теперь у нас есть своё рукопожатие'],
  en: ['You got it! Now it’s our secret', 'Hooray! Now we have our own handshake'],
};
G.handshakeDone = {
  ru: ['Наше рукопожатие! Привет-привет!', 'Ты помнишь! Ура!', 'Секретное рукопожатие принято!'],
  en: ['Our handshake! Hi-hi!', 'You remember! Yay!', 'Secret handshake accepted!'],
};
G.handshakeOffer = {
  ru: ['Поздороваемся по-нашему?', 'Наше рукопожатие?', 'А секретное рукопожатие?'],
  en: ['Say hi our way?', 'Our handshake?', 'Secret handshake?'],
};

// «Помнишь?»: текст собирается в mind/recall.ts
G.recall = { ru: ['{text}'], en: ['{text}'] };

// открытие: текст догадки приходит готовым
G.discovery = { ru: ['{text}'], en: ['{text}'] };

/** реплики с характером: используются, если черта выражена ярко */
const FLAVOR: Partial<Record<Topic, { trait: Trait; high: boolean; ru: string[]; en: string[] }[]>> = {
  click: [
    { trait: 'mischief', high: true, ru: ['Бип-бип! Попался!', 'Хи-хи, а я первый!', 'Ага, щекотка!'], en: ['Beep-beep! Gotcha!', 'Hee-hee, I was first!', 'Aha, tickles!'] },
    { trait: 'warmth', high: true, ru: ['Как хорошо, что ты тут!', 'Ты мне нравишься', 'Привет-привет-привет!'], en: ['So glad you’re here!', 'I like you', 'Hi-hi-hi!'] },
    { trait: 'warmth', high: false, ru: ['М?', 'Чего?', 'Я занят... ладно, слушаю'], en: ['Hm?', 'What?', 'I’m busy... okay, listening'] },
  ],
  welcome: [
    { trait: 'warmth', high: true, ru: ['Ура! Я скучал!', 'Ты здесь! Ура!', 'Наконец-то ты здесь!'], en: ['Yay! I missed you!', 'You’re here! Yay!', 'Finally, you’re here!'] },
    { trait: 'warmth', high: false, ru: ['А, это ты. Привет', 'О. Привет', 'Привет. Я тут кое-что мастерил'], en: ['Oh, it’s you. Hi', 'Oh. Hi', 'Hi. I was building something'] },
  ],
  edge: [
    { trait: 'courage', high: true, ru: ['Ха, высота мне нипочём!', 'Отсюда отличный вид'], en: ['Ha, heights don’t scare me!', 'Great view from here'] },
    { trait: 'courage', high: false, ru: ['Ой-ой, только не вниз...', 'Я боюсь высоты!', 'Можно я отойду?'], en: ['Oh no, not down there...', 'I’m scared of heights!', 'Can I step back?'] },
  ],
  tinkerOops: [
    { trait: 'tidiness', high: false, ru: ['Опять пружинка... Она меня не любит', 'Ой. Ну, почти получилось', 'Кажется, я опять что-то уронил'], en: ['The spring again... It doesn’t like me', 'Oops. Almost worked', 'I think I dropped something again'] },
  ],
  tinkerOk: [
    { trait: 'tidiness', high: true, ru: ['Всё по чертежу!', 'Точность — вежливость инженера', 'Идеально подогнано'], en: ['Exactly to the blueprint!', 'Precision is an engineer’s courtesy', 'A perfect fit'] },
  ],
  idle: [
    { trait: 'curiosity', high: true, ru: ['А что, если за экраном ещё один экран?', 'Хочу заглянуть в каждое окно', 'Откуда берётся музыка?'], en: ['What if there’s another screen behind the screen?', 'I want to peek into every window', 'Where does music come from?'] },
    { trait: 'mischief', high: true, ru: ['Придумал шутку... нет, потом', 'Хе-хе, а если спрятать курсор?'], en: ['Thought of a prank... later', 'Heh, what if I hid the cursor?'] },
  ],
  gameStart: [
    { trait: 'mischief', high: true, ru: ['Ну держись!', 'Сейчас я тебя обыграю!', 'Готовься проиграть, хе-хе'], en: ['Brace yourself!', 'I’m going to beat you!', 'Get ready to lose, heh-heh'] },
  ],
  purr: [
    { trait: 'warmth', high: true, ru: ['Мррр... ещё-ещё', 'Самое лучшее на свете', 'Не останавливайся...'], en: ['Purrr... more-more', 'The best thing in the world', 'Don’t stop...'] },
  ],
};

let temperament: Temperament | null = null;

/** чтобы реплики знали характер этого Mimi */
export function setPhraseTemperament(t: Temperament) {
  temperament = t;
}

/** ярко выраженная черта: high — много, иначе мало */
const strong = (trait: Trait, high: boolean) => {
  const v = temperament?.traits[trait];
  if (v === undefined) return false;
  return high ? v > 0.68 : v < 0.32;
};

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** последние фразы — чтобы не повторяться подряд */
const recent: string[] = [];

export interface PhraseData {
  item?: string;
  count?: number;
  text?: string;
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
  let lines = G[topic][getLang()];
  // половина реплик — с характером, если он ярко выражен
  const flavored = (FLAVOR[topic] ?? []).filter((f) => strong(f.trait, f.high));
  if (flavored.length && Math.random() < 0.5) lines = pick(flavored)[getLang()];
  // мысли вслух опираются на то, что он уже понял о мире
  if (topic === 'idle') {
    const world = worldThoughts();
    if (world.length && Math.random() < 0.5) lines = world;
  }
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
    .replace(/\{count\}/g, String(data.count ?? 0))
    .replace(/\{text\}/g, data.text ?? '');
}

// ----- просьбы из меню -----
G.feedHint = {
  ru: ['Перетащи на меня файл — попробую на вкус!', 'Брось в меня файлик, я голодный!', 'Ням? Перетащи сюда любой файл'],
  en: ['Drop a file on me, I’ll taste it!', 'Toss me a file, I’m hungry!', 'Yum? Drag any file over here'],
};
G.goodnight = {
  ru: ['Спокойной ночи...', 'Посплю немножко', 'Разбуди, если что', 'Ушёл в спящий режим...'],
  en: ['Good night...', 'Just a little nap', 'Wake me if you need me', 'Entering sleep mode...'],
};
G.letsDance = {
  ru: ['Танцуем!', 'Музыка у меня в голове!', 'Смотри, как я умею!', 'Раз-два, раз-два!'],
  en: ['Let’s dance!', 'The music’s in my head!', 'Watch my moves!', 'One-two, one-two!'],
};

/** все фразы языка — словарь для бормотания во сне */
export function corpus(): string[] {
  const lang = getLang();
  return Object.values(G).flatMap((l) => l[lang]);
}
