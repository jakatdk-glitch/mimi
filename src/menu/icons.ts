// Иконки меню: тонкие линии 24×24, цвет — currentColor (как у экрана-лица Mimi).

import type { MenuItemId } from './types';

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS: Record<MenuItemId, string> = {
  // геймпад
  play: svg(
    '<path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.5 2.4a2.6 2.6 0 0 1-4.5 1.2L14.6 15H9.4l-1.8 2a2.6 2.6 0 0 1-4.5-1.2l-.5-2.4A4.5 4.5 0 0 1 7 8z"/><path d="M8 10.6v2.8M6.6 12h2.8"/><circle cx="15.6" cy="11.2" r=".6" fill="currentColor"/><circle cx="17.2" cy="12.9" r=".6" fill="currentColor"/>',
  ),
  // нота
  dance: svg('<path d="M9 17.5V6l10-2.2v11.4"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.2" r="2.5"/><path d="M9 9.6l10-2.2"/>'),
  // карандаш
  draw: svg('<path d="M4.5 19.5l1-4.2L15.8 5a2.1 2.1 0 0 1 3 3L8.7 18.4z"/><path d="M14 6.8l3.2 3.2"/><path d="M13 19.5h6.5"/>'),
  // ладошка «дай пять»
  handshake: svg(
    '<path d="M8.5 12.5V5.8a1.4 1.4 0 0 1 2.8 0v5"/><path d="M11.3 10.8V4.6a1.4 1.4 0 0 1 2.8 0v6.2"/><path d="M14.1 10.8V6.3a1.4 1.4 0 0 1 2.8 0v7.4a6.3 6.3 0 0 1-6.3 6.3h-.3a5.6 5.6 0 0 1-4.5-2.3l-2.5-3.4a1.5 1.5 0 0 1 2.2-2l2 1.7"/>',
  ),
  // яблоко
  feed: svg(
    '<path d="M12 7.6c-1.6-1.3-5-1.4-6.5 1.3-1.4 2.6-.4 6.9 1.9 9.5 1.3 1.5 2.7 1.7 4.6.8 1.9.9 3.3.7 4.6-.8 2.3-2.6 3.3-6.9 1.9-9.5-1.5-2.7-4.9-2.6-6.5-1.3z"/><path d="M12 7.6c0-2.1.9-3.4 2.6-4"/>',
  ),
  // таймер
  focus: svg('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M12 13.5l2.4 1.6M10 3.5h4M12 3.5v3"/>'),
  // месяц
  sleep: svg('<path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1z"/><path d="M15.5 4.5h3l-3 3.5h3"/>'),
  // тетрадка
  diary: svg('<path d="M6 3.5h11.5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1.5 1.5 0 0 1-1.5-1.5v-14A1.5 1.5 0 0 1 6 3.5z"/><path d="M8 3.5v17M11 8h4.5M11 11h3"/>'),
  // ползунки
  settings: svg('<path d="M4 7h8.5M16.5 7H20M4 17h2.5M10.5 17H20"/><circle cx="14.5" cy="7" r="2"/><circle cx="8.5" cy="17" r="2"/>'),
  // динамик
  mute: svg('<path d="M4.5 9.5v5h3.2l4.8 4v-13l-4.8 4z"/><path d="M16 9.2a4 4 0 0 1 0 5.6M18.6 6.6a7.6 7.6 0 0 1 0 10.8"/>'),
  // стрелка вниз, в трей
  hide: svg('<path d="M12 4v10M7.8 10l4.2 4.2 4.2-4.2M5 19.5h14"/>'),
  back: svg('<path d="M14.5 6l-6 6 6 6"/>'),
  // звёздочка в кулачке
  'game:hand': svg('<path d="M12 4.2l2.3 4.7 5.1.7-3.7 3.6.9 5.1L12 15.9l-4.6 2.4.9-5.1-3.7-3.6 5.1-.7z"/>'),
  // курсор
  'game:chase': svg('<path d="M6 4l12.5 6.2-5.4 1.7-2.4 5.4z"/><path d="M13.6 12.4L18 17"/>'),
  // теннисный мячик
  'game:ball': svg('<circle cx="12" cy="12" r="8"/><path d="M6.3 6.4a8.5 8.5 0 0 1 0 11.2M17.7 6.4a8.5 8.5 0 0 0 0 11.2"/>'),
};

/** звук выключен: динамик с крестиком */
export const ICON_MUTED = svg('<path d="M4.5 9.5v5h3.2l4.8 4v-13l-4.8 4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>');
