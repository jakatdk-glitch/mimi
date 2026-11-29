// Кормление с распробованием: какой «на вкус» файл, который перетащили на Mimi.
// Только по расширению в имени и размеру — сами файлы не открываются и не читаются,
// пути никуда не сохраняются. У каждого Mimi своя любимая еда (по дню рождения).

import type { Temperament } from '../mind/temperament';

export type Taste = 'image' | 'music' | 'video' | 'text' | 'code' | 'table' | 'archive' | 'spicy' | 'folder' | 'mystery';

const EXT: Record<Exclude<Taste, 'folder' | 'mystery'>, string[]> = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'heic', 'tif', 'tiff', 'ico', 'avif'],
  music: ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus', 'mid', 'midi', 'wma'],
  video: ['mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'm4v', 'flv'],
  text: ['txt', 'md', 'doc', 'docx', 'pdf', 'rtf', 'odt', 'epub', 'log'],
  code: ['js', 'ts', 'tsx', 'jsx', 'rs', 'py', 'c', 'cpp', 'h', 'hpp', 'cs', 'java', 'go', 'kt', 'swift', 'rb', 'php', 'html', 'css', 'json', 'toml', 'yaml', 'yml', 'sql', 'sh', 'lua'],
  table: ['xls', 'xlsx', 'csv', 'ods', 'tsv'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso'],
  spicy: ['exe', 'msi', 'bat', 'cmd', 'ps1', 'dll', 'sys', 'com', 'scr', 'vbs', 'reg'],
};

/** значок на «печеньке», которая летит в рот */
export const TASTE_ICON: Record<Taste, string> = {
  image: '🖼️',
  music: '🎵',
  video: '🎬',
  text: '📄',
  code: '⚙️',
  table: '📊',
  archive: '📦',
  spicy: '🌶️',
  folder: '📁',
  mystery: '❔',
};

export const TASTE_NAMES: Record<Taste, [string, string]> = {
  image: ['картинки', 'pictures'],
  music: ['музыка', 'music'],
  video: ['видео', 'videos'],
  text: ['тексты', 'texts'],
  code: ['код', 'code'],
  table: ['таблицы', 'spreadsheets'],
  archive: ['архивы', 'archives'],
  spicy: ['программы', 'programs'],
  folder: ['папки', 'folders'],
  mystery: ['непонятное', 'mysteries'],
};

/** вкус по имени файла: смотрим только на расширение */
export function tasteOf(path: string, dir: boolean): Taste {
  if (dir) return 'folder';
  const name = path.split(/[\\/]/).pop() ?? '';
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  for (const [taste, list] of Object.entries(EXT) as [Taste, string[]][]) if (list.includes(ext)) return taste;
  return 'mystery';
}

/** любимое — у каждого своё: по дню рождения, из того, что вообще бывает вкусным */
const FAVORITES: Taste[] = ['image', 'music', 'video', 'text', 'code', 'table'];
export function favoriteTaste(t: Temperament | null): Taste {
  if (!t) return 'code';
  let h = 0;
  for (const ch of t.born) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FAVORITES[h % FAVORITES.length];
}

const STATS_KEY = 'mimi.tastes';

/** сколько чего съел — для настроек */
export function loadTastes(): Partial<Record<Taste, number>> {
  try {
    return JSON.parse(localStorage.getItem(STATS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function countTaste(t: Taste, n: number) {
  const all = loadTastes();
  all[t] = (all[t] ?? 0) + n;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(all));
  } catch {
    // не страшно
  }
}
