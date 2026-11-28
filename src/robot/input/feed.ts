import { getCurrentWebview } from '@tauri-apps/api/webview';
import type { RobotContext } from '../types';

/**
 * Кормление: перетащите файл на робота — он откроет рот, а после отпускания «съест» его.
 * Важно: с файлами ничего не делается. Мы смотрим только, сколько их было, сами пути
 * и содержимое не читаем и никуда не передаём.
 */
export function setupFeed(ctx: RobotContext): () => void {
  const { renderer, brain, tracker } = ctx;
  let waiting = false;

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

  const eat = (files: number) => {
    waiting = false;
    renderer.stopScene('feedReady');
    brain.scene('eat', { files });
    brain.trigger('happy', 3200, { intensity: 0.6 });
    brain.adjustMood(0.05);
  };

  if (tracker) {
    const onRobot = (x: number, y: number) => renderer.hitTest(x / tracker.k, y / tracker.k) !== null;
    const un = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'enter' || payload.type === 'over') over(onRobot(payload.position.x, payload.position.y));
      else if (payload.type === 'drop') {
        if (onRobot(payload.position.x, payload.position.y)) eat(payload.paths.length);
        else over(false);
      } else over(false);
    });
    return () => void un.then((f) => f());
  }

  // браузерный режим: те же события HTML5, файлы не читаются
  const onOver = (e: DragEvent) => {
    e.preventDefault();
    over(true);
  };
  const onLeave = () => over(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    eat(e.dataTransfer?.files.length ?? 1);
  };
  window.addEventListener('dragover', onOver);
  window.addEventListener('dragleave', onLeave);
  window.addEventListener('drop', onDrop);
  return () => {
    window.removeEventListener('dragover', onOver);
    window.removeEventListener('dragleave', onLeave);
    window.removeEventListener('drop', onDrop);
  };
}
