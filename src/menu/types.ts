import type { Lang } from '../i18n';

/** Пункты меню робота. game:* — мини-игры (второй уровень «Играть»). */
export type MenuItemId =
  | 'play'
  | 'dance'
  | 'draw'
  | 'handshake'
  | 'feed'
  | 'focus'
  | 'sleep'
  | 'diary'
  | 'settings'
  | 'mute'
  | 'hide'
  | 'back'
  | 'game:hand'
  | 'game:chase'
  | 'game:ball';

/** Что робот сообщает меню при открытии (событие `menu-open`). */
export interface MenuOpen {
  /** окно робота, физические пиксели */
  robot: { x: number; y: number; w: number; h: number };
  /** цвет глаз — им подсвечены кнопки */
  accent: string;
  lang: Lang;
  /** включено: помидорка идёт, звук выключен, мячик на экране */
  on: Partial<Record<MenuItemId, boolean>>;
  /** недоступно сейчас — и почему (текст подсказки) */
  off: Partial<Record<MenuItemId, string>>;
  /** рукопожатие уже выучено (иначе пункт — «научи») */
  handshakeLearned: boolean;
}
