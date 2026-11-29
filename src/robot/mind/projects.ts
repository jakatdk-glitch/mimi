// Проекты изобретателя: Mimi по очереди строит радио, ночник, телескоп и ракету.
// Нужны детали (находки — достаточно однажды найти, коллекция не тратится) и сеансы
// в мастерской. Не хватает детали — ищет её целенаправленно. Готово — праздник и новое занятие.

import { loadCollection, type FindId } from '../life/finds';

export type ProjectId = 'radio' | 'lamp' | 'telescope' | 'rocket';

export interface ProjectDef {
  ru: string;
  en: string;
  /** винительный падеж: «достроил радио», «собираю ракету» */
  ruAcc: string;
  emoji: string;
  parts: Partial<Record<FindId, number>>;
  /** сколько сеансов в мастерской */
  sessions: number;
}

export const PROJECTS: Record<ProjectId, ProjectDef> = {
  radio: { ru: 'Радио', ruAcc: 'радио', en: 'Radio', emoji: '📻', parts: { bolt: 1, button: 2, gear: 1 }, sessions: 4 },
  lamp: { ru: 'Ночник', ruAcc: 'ночник', en: 'Night lamp', emoji: '💡', parts: { crystal: 1, button: 1, bolt: 1 }, sessions: 4 },
  telescope: { ru: 'Телескоп', ruAcc: 'телескоп', en: 'Telescope', emoji: '🔭', parts: { crystal: 1, gear: 2, shell: 1 }, sessions: 6 },
  rocket: { ru: 'Ракета', ruAcc: 'ракету', en: 'Rocket', emoji: '🚀', parts: { gear: 3, bolt: 3, star: 1, feather: 1 }, sessions: 8 },
};

export const PROJECT_ORDER: ProjectId[] = ['radio', 'lamp', 'telescope', 'rocket'];

const KEY = 'mimi.projects';

export interface ProjectState {
  /** что строит сейчас (null — всё построено) */
  current: ProjectId | null;
  /** сделано сеансов по текущему */
  progress: number;
  /** уже объявил, что начинает текущий проект */
  started?: boolean;
  /** построено, с датами */
  built: { id: ProjectId; date: string }[];
}

export function loadProjects(): ProjectState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as ProjectState;
  } catch {
    // повреждённые данные — начнём с начала
  }
  return { current: 'radio', progress: 0, built: [] };
}

export function saveProjects(s: ProjectState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // без хранилища проект живёт до перезапуска
  }
}

/** каких деталей не хватает для проекта (по коллекции) */
export function missingParts(id: ProjectId): FindId[] {
  const have = loadCollection().counts;
  const out: FindId[] = [];
  for (const [part, n] of Object.entries(PROJECTS[id].parts) as [FindId, number][]) {
    if ((have[part] ?? 0) < n) out.push(part);
  }
  return out;
}

export const isBuilt = (s: ProjectState, id: ProjectId) => s.built.some((b) => b.id === id);

/** следующий проект после построенного */
export function nextProject(s: ProjectState): ProjectId | null {
  return PROJECT_ORDER.find((id) => !isBuilt(s, id)) ?? null;
}
