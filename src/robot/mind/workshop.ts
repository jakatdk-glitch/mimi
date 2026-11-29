import { getLang } from '../../i18n';
import { FINDS, type FindId } from '../life/finds';
import type { RobotContext } from '../types';
import { isBuilt, loadProjects, missingParts, nextProject, PROJECTS, saveProjects, type ProjectId } from './projects';

/** сценка, которой отмечается готовый проект */
const CELEBRATE: Record<ProjectId, 'radio' | 'telescope' | 'rocket' | 'confetti'> = {
  radio: 'radio',
  lamp: 'confetti',
  telescope: 'telescope',
  rocket: 'rocket',
};

const partName = (id: FindId) => (getLang() === 'ru' ? FINDS[id].ru.toLowerCase() : FINDS[id].en.toLowerCase());
export const projectName = (id: ProjectId, acc = false) =>
  getLang() === 'ru' ? (acc ? PROJECTS[id].ruAcc : PROJECTS[id].ru.toLowerCase()) : PROJECTS[id].en.toLowerCase();

/**
 * Мастерская: каждый удачный сеанс «мастерит» двигает текущий проект. Не хватает
 * деталей — говорит, что ищет, и нужные находки попадаются чаще. Готово — праздник,
 * запись в дневник, новое занятие, следующий проект.
 */
export class Workshop {
  private state = loadProjects();
  private announced = false;

  constructor(private ctx: RobotContext) {
    // всё построено, а сохранённый current устарел — поправим
    if (this.state.current && isBuilt(this.state, this.state.current)) {
      this.state.current = nextProject(this.state);
      saveProjects(this.state);
    }
  }

  get current(): ProjectId | null {
    return this.state.current;
  }

  built(id: ProjectId) {
    return isBuilt(this.state, id);
  }

  /** какие находки сейчас особенно нужны (для поиска) */
  wanted(): FindId[] {
    return this.state.current ? missingParts(this.state.current) : [];
  }

  /** есть ли смысл идти в мастерскую: проект ждёт работы, а не деталей */
  ready(): boolean {
    return !!this.state.current && missingParts(this.state.current).length === 0;
  }

  /** сеанс в мастерской закончился */
  work(ok: boolean) {
    const id = this.state.current;
    if (!id) return;
    const { ctx } = this;
    const missing = missingParts(id);
    if (!this.announced && this.state.progress === 0) {
      this.announced = true;
      ctx.say('projectStart', { item: projectName(id, true) });
      return;
    }
    if (missing.length) {
      ctx.say('projectNeeds', { item: missing.map(partName).join(', ') });
      return;
    }
    if (!ok) return;
    this.state.progress++;
    ctx.memory.workedOn(id);
    const def = PROJECTS[id];
    if (this.state.progress >= def.sessions) return this.complete(id);
    saveProjects(this.state);
    if (this.state.progress === def.sessions - 1) ctx.say('projectAlmost', { item: projectName(id) });
    else ctx.say('projectWork', { item: projectName(id, true) });
  }

  private complete(id: ProjectId) {
    const { ctx } = this;
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    this.state.built.push({ id, date });
    this.state.current = nextProject(this.state);
    this.state.progress = 0;
    this.announced = false;
    saveProjects(this.state);
    ctx.memory.built(id);
    ctx.bond.add(1);
    // праздник: сценка изобретения, гордость, реплика
    window.setTimeout(() => {
      ctx.brain.scene(CELEBRATE[id]);
      ctx.brain.trigger('proud', 3000, { intensity: 1.4 });
      ctx.say('projectDone', { item: projectName(id, true) });
    }, 1500);
  }
}
