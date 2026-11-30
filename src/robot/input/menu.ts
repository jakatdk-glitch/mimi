import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { getLang, tr } from '../../i18n';
import type { MenuItemId, MenuOpen } from '../../menu/types';
import type { Settings } from '../../settings/settings';
import type { EmotionName } from '../emotions';
import type { GamesControl } from '../games';
import type { FocusControl } from '../life/focus';
import type { HandshakeControl } from '../life/handshake';
import type { Artist } from '../mind/artist';
import type { GameName, RobotContext } from '../types';

const MIN = 60_000;
/** сколько спит, если уложили из меню (будит клик) */
const NAP_MS = 30 * MIN;

/** «примерка»: как Mimi относится к пункту, на который навели */
const PREVIEW: Partial<Record<MenuItemId, EmotionName>> = {
  play: 'happy',
  dance: 'dance',
  draw: 'thinking',
  handshake: 'happy',
  feed: 'curious',
  focus: 'proud',
  sleep: 'sleepy',
  diary: 'shy',
  settings: 'curious',
  mute: 'sad',
  hide: 'sad',
  'game:hand': 'happy',
  'game:chase': 'happy',
  'game:ball': 'happy',
};

export interface MenuDeps {
  games: GamesControl;
  artist: Artist;
  handshake: HandshakeControl;
  focus: () => FocusControl | null;
  /** потанцевать без музыки — под свой счёт */
  dance(): void;
  update(patch: Partial<Settings>): void;
  /** убрать облачко: оно над головой, там же, где кнопки */
  hush(): void;
}

/**
 * Правый клик по роботу — меню вокруг него (окно menu.html): играть, потанцевать,
 * нарисовать, рукопожатие, покормить, помидорка, спать; мелкие кнопки — дневник,
 * настройки, звук, спрятать. Пока меню открыто, Mimi никуда не уходит и не шалит.
 */
export function setupMenu(ctx: RobotContext, deps: MenuDeps): () => void {
  const { brain, tracker } = ctx;
  const onContext = (e: MouseEvent) => {
    e.preventDefault();
    if (tracker) void toggle();
  };
  window.addEventListener('contextmenu', onContext);
  if (!tracker) return () => window.removeEventListener('contextmenu', onContext);

  let ready: Promise<void> | null = null;
  let open = false;
  /** чем был занят до меню (twin, guest…) — вернуть после */
  let before: RobotContext['game']['active'] = null;
  const timers: number[] = [];

  const ensure = () => {
    if (!ready) {
      ready = new Promise<void>((resolve) => {
        const off = listen('menu-ready', () => {
          void off.then((f) => f());
          resolve();
        });
        void invoke('open_menu').catch(() => resolve());
        window.setTimeout(resolve, 3000);
      });
    }
    return ready;
  };
  // окно меню создаётся заранее, чтобы первый правый клик открывал его сразу
  timers.push(window.setTimeout(() => void ensure(), 4000));

  const state = (): MenuOpen => {
    const s = ctx.settings();
    const off: MenuOpen['off'] = {};
    if (s.dnd) {
      const why = tr('включено «Не беспокоить»', 'do not disturb is on');
      for (const id of ['play', 'dance', 'draw', 'handshake', 'feed', 'sleep'] as const) off[id] = why;
    } else {
      if (brain.quiet) off.dance = off.draw = tr('сейчас тихий режим', 'quiet mode right now');
      if (deps.artist.drewToday()) off.draw = tr('сегодня уже рисовал, новый рисунок завтра', 'already drew today, a new one tomorrow');
    }
    return {
      robot: { x: tracker.x, y: tracker.y, w: tracker.width, h: tracker.height },
      accent: s.eyeColor,
      lang: getLang(),
      on: { focus: deps.focus()?.running() ?? false, mute: s.muted, 'game:ball': ctx.game.active === 'ball' },
      off,
      handshakeLearned: deps.handshake.learned(),
    };
  };

  const toggle = async () => {
    if (open) {
      void emitTo('menu', 'menu-close');
      // окно меню не ответило (перезагрузилось, упало) — не застревать в «открыто»
      timers.push(window.setTimeout(() => open && release(), 600));
      return;
    }
    open = true;
    before = ctx.game.active;
    if (!before) ctx.game.active = 'menu';
    // правый клик — тоже клик: будит, даже убаюканного
    brain.activity(true);
    deps.hush();
    brain.react('attention');
    await ensure();
    void emitTo('menu', 'menu-open', state());
  };

  /** меню закрылось или выбран пункт: Mimi снова свободен */
  const release = () => {
    open = false;
    brain.setPreview(null);
    if (ctx.game.active === 'menu') ctx.game.active = before;
    before = null;
  };

  const act = (id: MenuItemId) => {
    release();
    brain.activity();
    switch (id) {
      case 'game:hand':
      case 'game:chase':
      case 'game:ball':
        deps.games.start(id.slice(5) as GameName);
        break;
      case 'dance':
        deps.dance();
        break;
      case 'draw':
        if (!deps.artist.draw()) brain.react('confused_blink');
        break;
      case 'handshake':
        deps.handshake.ask();
        break;
      case 'feed':
        brain.trigger('happy', 1500);
        ctx.say('feedHint');
        break;
      case 'focus': {
        const focus = deps.focus();
        focus?.set(!focus.running());
        break;
      }
      case 'sleep':
        ctx.say('goodnight');
        brain.scene('yawn');
        timers.push(window.setTimeout(() => brain.lull(NAP_MS), 1600));
        break;
      case 'diary':
        void invoke('open_settings', { section: 'diary' });
        break;
      case 'settings':
        void invoke('open_settings');
        break;
      case 'mute':
        deps.update({ muted: !ctx.settings().muted });
        break;
      case 'hide':
        void invoke('hide_main');
        break;
    }
  };

  const unlisten = [
    listen<MenuItemId | null>('menu-hover', ({ payload }) => {
      if (!open || ctx.settings().dnd) return;
      // выключить звук, когда он и так выключен, — радость, а не грусть
      const e = payload === 'mute' && ctx.settings().muted ? 'happy' : payload ? (PREVIEW[payload] ?? null) : null;
      brain.setPreview(e);
    }),
    listen<MenuItemId>('menu-action', ({ payload }) => act(payload)),
    listen('menu-closed', () => open && release()),
    // окно меню загрузилось заново — прежнее открытое меню пропало вместе со страницей
    listen('menu-ready', () => open && release()),
    // робот спрятался — меню тоже
    listen('farewell', () => open && void emitTo('menu', 'menu-close')),
  ];
  // робот сдвинулся (уронили, унесли) — меню осталось бы висеть в воздухе
  const offMove = tracker.onMove(() => open && void emitTo('menu', 'menu-close'));

  return () => {
    window.removeEventListener('contextmenu', onContext);
    timers.forEach(clearTimeout);
    offMove();
    if (open) void emitTo('menu', 'menu-close');
    for (const u of unlisten) void u.then((f) => f());
  };
}
