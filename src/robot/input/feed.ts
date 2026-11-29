import { invoke } from '@tauri-apps/api/core';
import { emit } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getLang } from '../../i18n';
import { countTaste, favoriteTaste, TASTE_ICON, TASTE_NAMES, tasteOf, type Taste } from '../life/taste';
import type { Topic } from '../speech/phrases';
import type { RobotContext } from '../types';

/** что съели: вкус по расширению, размер и папка ли — больше ничего */
interface Bite {
  taste: Taste;
  size: number;
}

const TOPIC: Record<Taste, Topic> = {
  image: 'tasteImage',
  music: 'tasteMusic',
  video: 'tasteVideo',
  text: 'tasteText',
  code: 'tasteCode',
  table: 'tasteTable',
  archive: 'tasteArchive',
  spicy: 'tasteSpicy',
  folder: 'tasteFolder',
  mystery: 'tasteMystery',
};

const MB = 1024 * 1024;

/**
 * Кормление: перетащите файл на робота — он откроет рот, а после отпускания «съест» его
 * и распробует. Вкус — по расширению в имени (картинка хрустит, под музыку пританцовывает,
 * программа — «острое!»), сытость — по размеру. Важно: с файлами ничего не делается —
 * содержимое не читается, пути никуда не сохраняются и не передаются.
 */
export function setupFeed(ctx: RobotContext): () => void {
  const { renderer, brain, tracker } = ctx;
  let waiting = false;
  const timers: number[] = [];
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  const over = (isOver: boolean) => {
    if (isOver === waiting) return;
    waiting = isOver;
    if (isOver) {
      brain.activity();
      renderer.playScene('feedReady');
    } else {
      renderer.stopScene('feedReady');
    }
  };

  /** после еды: реакция на вкус, размер и количество */
  const taste = (bites: Bite[]) => {
    const counts = new Map<Taste, number>();
    for (const b of bites) counts.set(b.taste, (counts.get(b.taste) ?? 0) + 1);
    const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'mystery';
    const total = bites.reduce((s, b) => s + b.size, 0);
    const favorite = favoriteTaste(ctx.temperament);
    const name = TASTE_NAMES[favorite][getLang() === 'ru' ? 0 : 1];
    if (counts.has(favorite)) {
      ctx.memory.note('fedFavorite');
      brain.trigger('love', 2600, { intensity: 1.3 });
      for (let i = 0; i < 3; i++) later(i * 220, () => renderer.emitParticle('heart'));
      ctx.say('tasteFavorite', { item: name });
      return;
    }
    // острое чувствуется сильнее всего — даже если программа крошечная
    if (main === 'spicy') {
      brain.trigger('surprised', 900, { then: { emotion: 'happy', ms: 1500 } });
      brain.scene('sweat');
      ctx.say('tasteSpicy');
      return;
    }
    if (bites.length >= 5) {
      brain.trigger('happy', 2400, { intensity: 1.3 });
      ctx.say('tasteFeast');
      return;
    }
    if (total > 500 * MB) {
      brain.trigger('surprised', 900, { then: { emotion: 'happy', ms: 1600 } });
      brain.scene('sweat');
      ctx.say('tasteHeavy');
      return;
    }
    if (main !== 'folder' && total > 0 && total < 2048) {
      brain.trigger('happy', 1400, { intensity: 0.7 });
      ctx.say('tasteTiny');
      return;
    }
    switch (main) {
      case 'music':
        brain.trigger('dance', 2600);
        for (let i = 0; i < 3; i++) later(i * 400, () => renderer.emitParticle('note'));
        break;
      case 'archive':
        brain.trigger('confused', 2000);
        break;
      case 'text':
        brain.trigger('thinking', 1600);
        break;
      case 'code':
        brain.trigger('proud', 2200);
        break;
      case 'folder':
        brain.trigger('surprised', 1200, { then: { emotion: 'happy', ms: 1400 } });
        break;
      case 'mystery':
        brain.trigger('curious', 1800);
        break;
      default:
        brain.trigger('happy', 1800, { intensity: 0.9 });
    }
    ctx.say(TOPIC[main]);
  };

  const eat = async (bites: Bite[]) => {
    waiting = false;
    renderer.stopScene('feedReady');
    const counts = new Map<Taste, number>();
    for (const b of bites) counts.set(b.taste, (counts.get(b.taste) ?? 0) + 1);
    const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'mystery';
    brain.scene('eat', { files: Math.max(1, bites.length), text: TASTE_ICON[main] });
    brain.trigger('happy', 3200, { intensity: 0.6 });
    brain.adjustMood(0.05);
    ctx.memory.note('fed');
    for (const [t, n] of counts) countTaste(t, n);
    // распробовал — после «ик!»
    later(2700, () => taste(bites));
  };

  /** вкус и размер: имя (только расширение) и сведения файловой системы из Rust */
  const bitesOf = async (paths: string[]): Promise<Bite[]> => {
    let info: { size: number; dir: boolean }[] = [];
    try {
      info = await invoke<{ size: number; dir: boolean }[]>('file_info', { paths });
    } catch {
      // нет сведений — распробует только по имени
    }
    return paths.map((p, i) => ({ taste: tasteOf(p, info[i]?.dir ?? false), size: info[i]?.size ?? 0 }));
  };

  if (import.meta.env.DEV) Object.assign(window, { mimiFeed: (names: string[], size = 1000) => eat(names.map((n) => ({ taste: tasteOf(n, false), size }))) });

  if (tracker) {
    const onRobot = (x: number, y: number) => renderer.hitTest(x / tracker.k, y / tracker.k) !== null;
    const un = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'enter' || payload.type === 'over') over(onRobot(payload.position.x, payload.position.y));
      else if (payload.type === 'drop') {
        if (!onRobot(payload.position.x, payload.position.y)) over(false);
        else {
          // открытка другого Mimi — не еда: это приглашение в гости
          const card = payload.paths.find((p) => p.toLowerCase().endsWith('.mimi'));
          if (card) {
            over(false);
            void invoke<string>('read_card', { path: card })
              .then((text) => emit('guest-invite', text))
              .catch(() => brain.trigger('confused', 1500));
          } else void bitesOf(payload.paths).then(eat);
        }
      } else over(false);
    });
    return () => {
      timers.forEach(clearTimeout);
      void un.then((f) => f());
    };
  }

  // браузерный режим: те же события HTML5, файлы не читаются — только имя и размер
  const onOver = (e: DragEvent) => {
    e.preventDefault();
    over(true);
  };
  const onLeave = () => over(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const files = [...(e.dataTransfer?.files ?? [])];
    void eat(files.length ? files.map((f) => ({ taste: tasteOf(f.name, false), size: f.size })) : [{ taste: 'mystery', size: 0 }]);
  };
  window.addEventListener('dragover', onOver);
  window.addEventListener('dragleave', onLeave);
  window.addEventListener('drop', onDrop);
  return () => {
    timers.forEach(clearTimeout);
    window.removeEventListener('dragover', onOver);
    window.removeEventListener('dragleave', onLeave);
    window.removeEventListener('drop', onDrop);
  };
}
