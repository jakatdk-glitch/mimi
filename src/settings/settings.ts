import { emit, listen } from '@tauri-apps/api/event';
import { IS_TAURI } from '../platform/tauri';
import type { AccessoryChoice, ShellName } from '../robot/skins';
import type { LangChoice } from '../i18n';
import type { VoiceStyle } from '../robot/sound';
import type { Chatter } from '../robot/speech/speech';

export interface Settings {
  /** язык интерфейса */
  lang: LangChoice;
  eyeColor: string;
  /** цвет корпуса */
  shell: ShellName;
  /** что на голове: конкретная вещь или «по сезону» */
  accessory: AccessoryChoice;
  /** масштаб окна, 1 = 300x300 */
  size: number;
  followCursor: boolean;
  gravity: boolean;
  /** 0..1 */
  shakeSensitivity: number;
  musicEnabled: boolean;
  /** 0..1 */
  musicSensitivity: number;
  volume: number;
  /** громкость эмоций и реакций, сценок — множители к общей */
  reactionVolume: number;
  sceneVolume: number;
  /** голос: живые фразы из писков или прежние одинаковые звуки */
  voice: VoiceStyle;
  /** реплики в облачке: часто, иногда, никогда */
  chatter: Chatter;
  muted: boolean;
  dnd: boolean;
  sleepAfterMin: number;
  /** может ли злиться (как у настоящего Eilik, отключается) */
  allowAnger: boolean;
  /** день рождения пользователя «ММ-ДД» или пусто */
  birthday: string;
  /** режим «без вспышек» для чувствительных к мерцанию */
  noFlashes: boolean;
  /** прятаться, когда игра или видео на весь экран */
  hideInFullscreen: boolean;
  /** сам гуляет по панели задач и забирается на окна */
  walkAround: boolean;
  /** иногда шалит: уворачивается от курсора, притворяется спящим */
  pranks: boolean;
  /** видео на весь экран: остаётся и жуёт попкорн (иначе прячется, если включено hideInFullscreen) */
  popcorn: boolean;
  /** микрофон или камера заняты (созвон): молчит, не шалит и не гуляет */
  callQuiet: boolean;
  /** помидорка: минуты фокуса и перерыва */
  focusMin: number;
  breakMin: number;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'auto',
  eyeColor: '#3ef0ff',
  shell: 'white',
  accessory: 'auto',
  size: 1,
  followCursor: true,
  gravity: true,
  shakeSensitivity: 0.5,
  musicEnabled: true,
  musicSensitivity: 0.5,
  volume: 0.6,
  reactionVolume: 1,
  sceneVolume: 1,
  voice: 'live',
  chatter: 'sometimes',
  muted: false,
  dnd: false,
  sleepAfterMin: 3,
  allowAnger: true,
  birthday: '',
  noFlashes: false,
  hideInFullscreen: true,
  walkAround: true,
  pranks: true,
  popcorn: true,
  callQuiet: true,
  focusMin: 25,
  breakMin: 5,
};

export const EYE_COLORS = ['#3ef0ff', '#5cffa8', '#ffd23e', '#ff7ad9', '#b48cff', '#ffffff'];

const KEY = 'mimi.settings';
const EVENT = 'settings-changed';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // повреждённые настройки: берём значения по умолчанию
  }
  return { ...DEFAULT_SETTINGS };
}

/** сохранить и разослать всем окнам приложения */
export async function publishSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
  if (IS_TAURI) await emit(EVENT, s);
}

export function onSettingsChanged(fn: (s: Settings) => void): () => void {
  if (IS_TAURI) {
    const p = listen<Settings>(EVENT, (e) => fn({ ...DEFAULT_SETTINGS, ...e.payload }));
    return () => void p.then((un) => un());
  }
  const h = (e: StorageEvent) => {
    if (e.key === KEY) fn(loadSettings());
  };
  window.addEventListener('storage', h);
  return () => window.removeEventListener('storage', h);
}
