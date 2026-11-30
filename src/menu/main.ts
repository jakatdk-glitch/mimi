// Меню по правому клику: кнопки раскрываются из головы Mimi и встают дугой вокруг неё,
// как спутники на орбите. Сам робот остаётся в центре и «примеряет» каждый пункт:
// навели на «Спать» — зевает, на «Дневник» — смущается. Окно прозрачное, клик мимо
// кнопок, Esc или уход фокуса закрывают меню.

import { emitTo, listen } from '@tauri-apps/api/event';
import { availableMonitors, getCurrentWindow, PhysicalPosition, PhysicalSize, type Monitor } from '@tauri-apps/api/window';
import { setLang, tr } from '../i18n';
import { IS_TAURI } from '../platform/tauri';
import { ICON_MUTED, ICONS } from './icons';
import type { MenuItemId, MenuOpen } from './types';

const stage = document.getElementById('stage')!;
const podsEl = document.getElementById('pods')!;
const labelEl = document.getElementById('label')!;
const arcEl = document.getElementById('arc')!;

const BIG = 50;
const SMALL = 38;
/** зазор между соседними кнопками и между группами, px */
const GAP = 10;
const GROUP_GAP = 18;
/** место под подписи снаружи орбиты */
const LABEL_ROOM = 215;

type Level = 'main' | 'games';

interface Item {
  id: MenuItemId;
  size: number;
  /** номер группы: между группами зазор больше */
  group: number;
}

const LEVELS: Record<Level, Item[]> = {
  main: [
    { id: 'settings', size: SMALL, group: 0 },
    { id: 'diary', size: SMALL, group: 0 },
    { id: 'play', size: BIG, group: 1 },
    { id: 'dance', size: BIG, group: 1 },
    { id: 'draw', size: BIG, group: 1 },
    { id: 'handshake', size: BIG, group: 1 },
    { id: 'feed', size: BIG, group: 1 },
    { id: 'focus', size: BIG, group: 1 },
    { id: 'sleep', size: BIG, group: 1 },
    { id: 'mute', size: SMALL, group: 2 },
    { id: 'hide', size: SMALL, group: 2 },
  ],
  games: [
    { id: 'back', size: SMALL, group: 0 },
    { id: 'game:hand', size: BIG, group: 1 },
    { id: 'game:chase', size: BIG, group: 1 },
    { id: 'game:ball', size: BIG, group: 1 },
  ],
};

let state: MenuOpen | null = null;
let level: Level = 'main';
/** центр орбиты (голова робота) и радиус — CSS-пиксели окна меню */
let center = { x: 0, y: 0 };
let radius = 130;
let view = { w: 600, h: 600 };
let opened = false;
let closing = 0;
let hovered: MenuItemId | null = null;
let hadFocus = false;
let idleTimer = 0;

const win = IS_TAURI ? getCurrentWindow() : null;

function text(id: MenuItemId): { title: string; hint?: string } {
  const on = state?.on[id] ?? false;
  switch (id) {
    case 'play':
      return { title: tr('Играть', 'Play'), hint: tr('рука, курсор, мячик', 'hand, cursor, ball') };
    case 'dance':
      return { title: tr('Потанцуем', 'Let’s dance') };
    case 'draw':
      return { title: tr('Нарисуй меня', 'Draw me') };
    case 'handshake':
      return state?.handshakeLearned
        ? { title: tr('Рукопожатие', 'Handshake'), hint: tr('поздороваться по-нашему', 'our secret greeting') }
        : { title: tr('Научи рукопожатию', 'Teach me a handshake') };
    case 'feed':
      return { title: tr('Покормить', 'Feed'), hint: tr('перетащи на Mimi любой файл', 'drop any file onto Mimi') };
    case 'focus':
      return on
        ? { title: tr('Остановить помидорку', 'Stop pomodoro') }
        : { title: tr('Помидорка', 'Pomodoro'), hint: tr('фокус, потом перерыв', 'focus, then a break') };
    case 'sleep':
      return { title: tr('Спать', 'Sleep'), hint: tr('разбудить — клик по Mimi', 'click Mimi to wake up') };
    case 'diary':
      return { title: tr('Дневник Mimi', 'Mimi’s diary') };
    case 'settings':
      return { title: tr('Настройки', 'Settings') };
    case 'mute':
      return { title: on ? tr('Включить звук', 'Unmute') : tr('Без звука', 'Mute') };
    case 'hide':
      return { title: tr('Спрятать в трей', 'Hide to tray') };
    case 'back':
      return { title: tr('Назад', 'Back') };
    case 'game:hand':
      return { title: tr('Угадай руку', 'Guess the hand') };
    case 'game:chase':
      return { title: tr('Поймай курсор', 'Catch the cursor') };
    case 'game:ball':
      return { title: on ? tr('Убрать мячик', 'Put the ball away') : tr('Мячик', 'Ball') };
  }
}

// ----- раскладка по дуге -----

interface Placed extends Item {
  x: number;
  y: number;
  /** угол от центра, рад (0 — вправо, π/2 — вверх) */
  a: number;
}

/** разложить кнопки по дуге с серединой в направлении mid (рад), по часовой — слева направо */
function layout(items: Item[], mid: number): { placed: Placed[]; from: number; to: number } {
  const steps: number[] = [];
  for (let i = 1; i < items.length; i++) {
    const a = items[i - 1];
    const b = items[i];
    const gap = a.group === b.group ? GAP : GROUP_GAP;
    steps.push((a.size / 2 + b.size / 2 + gap) / radius);
  }
  const span = steps.reduce((s, x) => s + x, 0);
  let a = mid + span / 2;
  const placed = items.map((it, i) => {
    if (i > 0) a -= steps[i - 1];
    return { ...it, a, x: center.x + radius * Math.cos(a), y: center.y - radius * Math.sin(a) };
  });
  return { placed, from: mid + span / 2, to: mid - span / 2 };
}

/** сколько кнопок помещается в окне; у края экрана дуга поворачивается туда, где есть место */
function bestLayout(items: Item[]) {
  const deg = [90, 70, 110, 50, 130, 25, 155, 0, 180, -35, 215, -90];
  let best: ReturnType<typeof layout> | null = null;
  let bestFit = -1;
  for (const d of deg) {
    const l = layout(items, (d * Math.PI) / 180);
    const fit = l.placed.filter((p) => p.x - p.size / 2 >= 4 && p.y - p.size / 2 >= 4 && p.x + p.size / 2 <= view.w - 4 && p.y + p.size / 2 <= view.h - 4).length;
    if (fit > bestFit) {
      best = l;
      bestFit = fit;
    }
    if (fit === items.length) break;
  }
  return best!;
}

function drawOrbit(from: number, to: number) {
  // дуга чуть длиннее ряда кнопок
  const pad = 22 / radius;
  const a0 = from + pad;
  const a1 = to - pad;
  const p = (a: number) => `${(center.x + radius * Math.cos(a)).toFixed(1)} ${(center.y - radius * Math.sin(a)).toFixed(1)}`;
  const large = a0 - a1 > Math.PI ? 1 : 0;
  arcEl.setAttribute('d', `M ${p(a0)} A ${radius} ${radius} 0 ${large} 1 ${p(a1)}`);
}

function render() {
  const { placed, from, to } = bestLayout(LEVELS[level]);
  drawOrbit(from, to);
  podsEl.replaceChildren();
  placed.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'pod';
    if (p.size === SMALL) b.classList.add('small');
    if (state?.on[p.id]) b.classList.add('on');
    if (state?.off[p.id]) b.classList.add('off');
    b.innerHTML = p.id === 'mute' && state?.on.mute ? ICON_MUTED : ICONS[p.id];
    b.setAttribute('aria-label', text(p.id).title);
    b.style.setProperty('--size', `${p.size}px`);
    b.style.left = `${center.x}px`;
    b.style.top = `${center.y}px`;
    b.style.setProperty('--dx', `${(p.x - center.x).toFixed(1)}px`);
    b.style.setProperty('--dy', `${(p.y - center.y).toFixed(1)}px`);
    // раскрываются веером слева направо
    b.style.setProperty('--delay', `${i * 22}ms`);
    b.addEventListener('pointerenter', () => hover(p));
    b.addEventListener('focus', () => hover(p));
    b.addEventListener('pointerleave', () => hover(null));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      pick(p.id, b);
    });
    podsEl.append(b);
  });
}

// ----- подпись и «примерка» -----

function hover(p: Placed | null) {
  const id = p?.id ?? null;
  if (id !== hovered) {
    hovered = id;
    void send('menu-hover', id);
  }
  if (!p) {
    labelEl.classList.remove('shown');
    return;
  }
  const t = text(p.id);
  const reason = state?.off[p.id];
  labelEl.textContent = t.title;
  const hint = reason ?? t.hint;
  if (hint) {
    const small = document.createElement('small');
    small.textContent = hint;
    labelEl.append(small);
  }
  // снаружи орбиты, по направлению от центра
  const r = labelEl.getBoundingClientRect();
  const cos = Math.cos(p.a);
  const sin = Math.sin(p.a);
  const off = p.size / 2 + 8;
  let x = p.x + cos * off - r.width / 2 + (cos * r.width) / 2;
  let y = p.y - sin * off - r.height / 2 - (sin * r.height) / 2;
  x = Math.max(4, Math.min(view.w - r.width - 4, x));
  y = Math.max(4, Math.min(view.h - r.height - 4, y));
  labelEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  labelEl.classList.add('shown');
}

// ----- выбор -----

function pick(id: MenuItemId, el: HTMLElement) {
  if (closing) return;
  if (state?.off[id]) {
    el.animate([{ translate: '0' }, { translate: '-3px' }, { translate: '3px' }, { translate: '0' }], { duration: 220 });
    return;
  }
  if (id === 'play' || id === 'back') {
    switchLevel(id === 'play' ? 'games' : 'main');
    return;
  }
  void send('menu-action', id);
  close();
}

function switchLevel(next: Level) {
  stage.classList.remove('open');
  labelEl.classList.remove('shown');
  hovered = null;
  void send('menu-hover', null);
  window.setTimeout(() => {
    level = next;
    render();
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('open')));
  }, 150);
}

// ----- открыть / закрыть -----

async function open(s: MenuOpen) {
  clearTimeout(closing);
  closing = 0;
  state = s;
  level = 'main';
  hovered = null;
  hadFocus = false;
  setLang(s.lang);
  document.documentElement.lang = s.lang;
  document.documentElement.style.setProperty('--accent', s.accent);
  stage.classList.remove('open');
  labelEl.classList.remove('shown');

  const dpr = await place(s);
  const k = s.robot.w / 300 / dpr;
  // голова робота: в базовых координатах центр (150, 134), полуширина 99
  radius = Math.max(122, 99 * k + 14 + BIG / 2);
  render();
  if (win) {
    await win.show();
    await win.setFocus().catch(() => {});
  }
  opened = true;
  armIdle();
  requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('open')));
}

/** поставить окно вокруг головы робота, не вылезая за рабочую область; вернуть масштаб */
async function place(s: MenuOpen): Promise<number> {
  const k = s.robot.w / 300;
  const cx = s.robot.x + 150 * k;
  const cy = s.robot.y + 134 * k;
  if (!win) {
    view = { w: window.innerWidth, h: window.innerHeight };
    center = { x: cx, y: cy };
    return 1;
  }
  const monitors: Monitor[] = await availableMonitors().catch(() => []);
  const m =
    monitors.find((m) => cx >= m.position.x && cx < m.position.x + m.size.width && cy >= m.position.y && cy < m.position.y + m.size.height) ?? monitors[0];
  const dpr = m?.scaleFactor ?? window.devicePixelRatio ?? 1;
  const wa = m ? (m.workArea ?? { position: m.position, size: m.size }) : null;
  const want = Math.round((2 * (Math.max(122, (99 * k) / dpr + 14 + BIG / 2) + BIG / 2 + LABEL_ROOM)) * dpr);
  let w = want;
  let h = want;
  let x = Math.round(cx - w / 2);
  let y = Math.round(cy - h / 2);
  if (wa) {
    w = Math.min(w, wa.size.width);
    h = Math.min(h, wa.size.height);
    x = Math.max(wa.position.x, Math.min(wa.position.x + wa.size.width - w, Math.round(cx - w / 2)));
    y = Math.max(wa.position.y, Math.min(wa.position.y + wa.size.height - h, Math.round(cy - h / 2)));
  }
  await win.setSize(new PhysicalSize(w, h));
  await win.setPosition(new PhysicalPosition(x, y));
  view = { w: w / dpr, h: h / dpr };
  center = { x: (cx - x) / dpr, y: (cy - y) / dpr };
  return dpr;
}

function close() {
  if (!opened || closing) return;
  stage.classList.remove('open');
  labelEl.classList.remove('shown');
  clearTimeout(idleTimer);
  hovered = null;
  closing = window.setTimeout(async () => {
    closing = 0;
    opened = false;
    await win?.hide();
    void send('menu-closed', null);
  }, 170);
}

/** если фокус так и не пришёл (Windows не всегда отдаёт его), меню закроется само, когда курсор уйдёт */
function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!hadFocus && hovered === null) close();
  }, 5000);
}

async function send(event: 'menu-hover' | 'menu-action' | 'menu-closed', payload: MenuItemId | null) {
  if (IS_TAURI) await emitTo('main', event, payload);
  else window.dispatchEvent(new CustomEvent(event, { detail: payload }));
}

// клик мимо кнопок, правый клик, Esc — закрыть
stage.addEventListener('click', () => close());
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  close();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (level === 'games') switchLevel('main');
    else close();
  }
});
document.addEventListener('pointerleave', () => armIdle());

async function init() {
  if (!win) return demo();
  await win.setIgnoreCursorEvents(false);
  await win.onFocusChanged(({ payload: focused }) => {
    if (focused) hadFocus = true;
    else if (hadFocus) close();
  });
  await listen<MenuOpen>('menu-open', ({ payload }) => void open(payload));
  await listen('menu-close', () => close());
  void emitTo('main', 'menu-ready');
}

/** без Tauri (npm run dev → /menu.html): робот посреди страницы и меню вокруг — для проверки дизайна */
async function demo() {
  const { RobotRenderer } = await import('../robot/renderer');
  document.body.style.background = 'linear-gradient(160deg, #3b6ea5, #1d3557)';
  const size = 300;
  const canvas = document.createElement('canvas');
  const x = Math.round(window.innerWidth / 2 - size / 2);
  const y = Math.round(window.innerHeight - size - 40);
  Object.assign(canvas.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
  document.body.prepend(canvas);
  const renderer = new RobotRenderer(canvas);
  renderer.setEyeColor('#3ef0ff');
  renderer.setEmotion('idle');
  renderer.start();
  const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ru';
  const payload: MenuOpen = {
    robot: { x, y, w: size, h: size },
    accent: '#3ef0ff',
    lang,
    on: { focus: true },
    off: {},
    handshakeLearned: false,
  };
  const EMO: Partial<Record<MenuItemId, Parameters<typeof renderer.setEmotion>[0]>> = {
    play: 'happy',
    dance: 'dance',
    draw: 'thinking',
    sleep: 'sleepy',
    diary: 'shy',
    hide: 'sad',
    feed: 'curious',
  };
  window.addEventListener('menu-hover', (e) => renderer.setEmotion(EMO[(e as CustomEvent<MenuItemId | null>).detail ?? 'back'] ?? 'idle'));
  window.addEventListener('menu-closed', () => window.setTimeout(() => void open(payload), 600));
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void open(payload);
  });
  void open(payload);
}

void init();
