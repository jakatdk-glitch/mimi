import { cursorPosition } from '@tauri-apps/api/window';
import { SURPRISE_SCENES } from '../emotions';
import { BASE, type HitZone } from '../renderer';
import type { RobotContext } from '../types';

const POLL_MS = 50;
const NEAR_RADIUS = 320;
const CURIOUS_HOLD_MS = 1500;
const PET_DELAY_MS = 400;
const DRAG_THRESHOLD = 5;
/** через сколько отсутствия курсора его возвращение замечается */
const ATTENTION_AFTER_MS = 25_000;
/** сколько смотреть в упор без движения, чтобы робот засмущался */
const STARE_MS = 2500;
const WHOOSH_SPEED = 2600;
const DOUBLE_CLICK_MS = 350;

/**
 * Поток положений курсора (базовые координаты) для тех, кто распознаёт жесты.
 * calm — сейчас идёт колыбельная: курсор рядом не будит и не вызывает любопытства.
 */
export const cursorTap = {
  listeners: new Set<(x: number, y: number, t: number) => void>(),
  calm: false,
};

/**
 * Курсор: слежение глазами, любопытство, ласка (удержание на голове или
 * поглаживание), клики, начало перетаскивания и «клики сквозь» прозрачные участки.
 */
function firstToday() {
  const d = new Date();
  const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  try {
    if (localStorage.getItem('mimi.scan') === key) return false;
    localStorage.setItem('mimi.scan', key);
  } catch {
    return false;
  }
  return true;
}

export function setupPointer(ctx: RobotContext): () => void {
  const { renderer, brain, sound, canvas, tracker } = ctx;
  const cleanups: (() => void)[] = [];

  // ----- общая обработка позиции курсора (базовые координаты) -----
  let prev: { x: number; y: number; t: number } | null = null;
  let lastNearMove = -Infinity;
  let lastNear = performance.now();
  let stareSince = -1;
  let stared = false;
  let lastWhoosh = -Infinity;

  const handleCursor = (x: number, y: number) => {
    const now = performance.now();
    renderer.setCursor(ctx.settings().followCursor ? { x, y } : null);
    for (const fn of cursorTap.listeners) fn(x, y, now);
    // колыбельная или уже убаюкан: глаза следят, но курсор не будит
    if (cursorTap.calm || brain.lulled) {
      prev = { x, y, t: now };
      brain.setCondition('cursor', null);
      return;
    }
    const dist = Math.hypot(x - BASE / 2, y - BASE / 2);
    const near = dist < NEAR_RADIUS;
    // притворяется спящим: не выдаёт себя, пока ты не подойдёшь совсем близко
    const pretending = brain.hasCondition('prank');
    if (prev) {
      const dt = Math.max(1, now - prev.t) / 1000;
      const speed = Math.hypot(x - prev.x, y - prev.y) / dt;
      if (near && speed > 40) {
        // курсор вернулся после долгого отсутствия — робот его замечает
        if (now - lastNear > ATTENTION_AFTER_MS && !brain.asleep && !pretending) {
          // в первый раз за день — сканирует, кто это пришёл
          if (firstToday()) brain.scene('scan');
          else brain.react('attention');
        }
        lastNearMove = now;
        brain.activity();
      }
      // резкий взмах прямо перед лицом — вздрагивает
      if (dist < 100 && speed > WHOOSH_SPEED && now - lastWhoosh > 8000) {
        lastWhoosh = now;
        brain.react('startled');
      }
      // смотрят в упор: курсор неподвижно на голове
      const onHead = renderer.hitTest(x, y) === 'head';
      if (onHead && speed < 15 && !down) {
        if (stareSince < 0) stareSince = now;
        if (!stared && now - stareSince > STARE_MS) {
          stared = true;
          brain.trigger('shy', 3200);
        }
      } else if (!onHead || speed > 60) {
        stareSince = -1;
        stared = false;
      }
    }
    if (near) lastNear = now;
    prev = { x, y, t: now };
    brain.setCondition('cursor', now - lastNearMove < CURIOUS_HOLD_MS && !pretending ? 'curious' : null);
  };

  const toLocal = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * BASE, y: ((e.clientY - r.top) / r.height) * BASE };
  };

  // ----- ласка, клики, drag -----
  let down: { sx: number; sy: number; x: number; y: number; zone: HitZone } | null = null;
  let petTimer = 0;
  let petInterval = 0;
  let petting = false;
  let petStart = 0;
  let clicks: number[] = [];
  let lastClick = -Infinity;
  /** все клики за последние 3 с — для «перегрева» */
  let burst: number[] = [];
  let stroke = { dist: 0, t: 0, x: 0, y: 0 };

  const stopPet = () => {
    clearTimeout(petTimer);
    clearInterval(petInterval);
    // после долгой ласки — довольное расслабление
    if (petting && performance.now() - petStart > 1200) window.setTimeout(() => brain.react('relaxed'), 600);
    petTimer = 0;
    petting = false;
  };

  const startPet = () => {
    petting = true;
    ctx.bond.add(0.5);
    ctx.nudge('petted');
    ctx.memory.note('petted');
    petStart = performance.now();
    brain.trigger('love', 3000);
    brain.adjustMood(0.08);
    petInterval = window.setInterval(() => {
      // чем дольше гладят, тем сильнее реакция (каждые 3 с сердечки заново)
      const held = (performance.now() - petStart) / 1000;
      brain.trigger('love', 2500, { intensity: 1 + Math.floor(held / 3) });
      brain.adjustMood(0.02);
    }, 900);
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    sound.unlock();
    const p = toLocal(e);
    const zone = renderer.hitTest(p.x, p.y);
    if (!zone) return;
    // клик будит даже убаюканного
    brain.activity(true);
    down = { sx: e.screenX, sy: e.screenY, x: p.x, y: p.y, zone };
    if (zone === 'head') petTimer = window.setTimeout(startPet, PET_DELAY_MS);
  };

  const onMove = (e: PointerEvent) => {
    const p = toLocal(e);
    if (!tracker) handleCursor(p.x, p.y);

    if (down && e.buttons & 1) {
      if (Math.hypot(e.screenX - down.sx, e.screenY - down.sy) > DRAG_THRESHOLD) {
        stopPet();
        down = null;
        if (tracker) void tracker.win.startDragging();
      }
      return;
    }

    // поглаживание: медленное водение курсора над головой
    const now = performance.now();
    if (renderer.hitTest(p.x, p.y) === 'head') {
      const dt = Math.max(1, now - stroke.t) / 1000;
      const d = Math.hypot(p.x - stroke.x, p.y - stroke.y);
      const speed = d / dt;
      stroke.dist *= Math.exp(-dt / 1.5);
      if (dt < 0.2 && speed > 30 && speed < 700) stroke.dist += d;
      if (stroke.dist > 260) {
        stroke.dist = 0;
        brain.react('giggle');
        brain.trigger('happy', 2200, { intensity: 0.6 });
        brain.adjustMood(0.05);
      }
    } else {
      stroke.dist = 0;
    }
    stroke = { ...stroke, t: now, x: p.x, y: p.y };
  };

  const onUp = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const wasPetting = petting;
    const wasDown = down;
    stopPet();
    down = null;
    if (!wasDown || wasPetting) return;
    // касание для тех, кто следит за последовательностями (секретное рукопожатие)
    window.dispatchEvent(new CustomEvent('mimi-touch', { detail: { x: wasDown.x, y: wasDown.y } }));
    // мини-игра может забрать клик себе (например, выбор ручки)
    if (ctx.game.onClick?.(wasDown.x, wasDown.y) || ctx.clickHook?.(wasDown.x, wasDown.y)) return;
    const now = performance.now();
    const double = now - lastClick < DOUBLE_CLICK_MS;
    lastClick = now;
    clicks = clicks.filter((t) => now - t < 2500);
    clicks.push(now);
    burst = burst.filter((t) => now - t < 3000);
    burst.push(now);
    // совсем закликали (или продолжают тыкать злого робота) — БУМ!
    if (burst.length >= 12 || (brain.emotion === 'angry' && clicks.length >= 4)) {
      burst = [];
      clicks = [];
      brain.scene('explosion');
      brain.adjustMood(-0.1);
      return;
    }
    // много тычков подряд: сначала раздражение, потом злость (если разрешена);
    // чем крепче дружба, тем больше терпения
    const patience = Math.round(4 * ctx.bond.level);
    if (clicks.length >= 8 + patience || (clicks.length >= 3 + patience && brain.emotion === 'annoyed')) {
      clicks = [];
      ctx.nudge('annoyed');
      ctx.memory.note('angry');
      ctx.say('angry');
      brain.trigger('angry', 2600, { then: { emotion: 'annoyed', ms: 1800 } });
      brain.adjustMood(-0.08);
    } else if (clicks.length >= 5 + patience) {
      brain.trigger('annoyed', 2400);
      brain.adjustMood(-0.05);
    } else if (double && wasDown.zone === 'body') {
      // двойной клик по животику — случайная сценка-сюрприз
      brain.scene(SURPRISE_SCENES[Math.floor(Math.random() * SURPRISE_SCENES.length)]);
    } else if (double) {
      brain.react('confused_blink');
    } else {
      brain.trigger('happy', 1100, { intensity: 0.6 });
      ctx.nudge('clicked');
      ctx.memory.note('clicked');
      ctx.say('click');
    }
  };

  const onLeave = () => {
    stroke.dist = 0;
  };

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  cleanups.push(() => {
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointerleave', onLeave);
    stopPet();
  });

  // ----- Tauri: глобальная позиция курсора + клики сквозь прозрачные области -----
  if (tracker) {
    let ignoring: boolean | null = null;
    let busy = false;
    const setIgnore = (v: boolean) => {
      if (ignoring === v) return;
      ignoring = v;
      void tracker.win.setIgnoreCursorEvents(v);
    };
    setIgnore(true);
    const poll = window.setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const c = await cursorPosition();
        ctx.cursor = { x: c.x, y: c.y };
        const p = tracker.toBase(c.x, c.y);
        handleCursor(p.x, p.y);
        const over = renderer.hitTest(p.x, p.y) !== null;
        setIgnore(!over && !down);
      } catch {
        // окно закрывается или курсор недоступен (экран блокировки)
      } finally {
        busy = false;
      }
    }, POLL_MS);
    cleanups.push(() => clearInterval(poll));
  }

  return () => cleanups.forEach((fn) => fn());
}
