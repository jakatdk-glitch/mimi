import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { availableMonitors, type Monitor } from '@tauri-apps/api/window';
import { BASE, FEET, FLOOR_Y } from '../renderer';
import type { RobotContext } from '../types';

const POS_KEY = 'mimi.position';
const EDGE_MARGIN = 22; // в базовых единицах
const GRAVITY = 2600; // базовых единиц / с²

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** видимая рамка чужого окна, физические пиксели */
export interface WinRect extends Rect {
  hwnd: number;
}

/** на чём стоит робот: панель задач (низ рабочей области) или заголовок окна */
export interface Surface {
  left: number;
  right: number;
  /** линия, на которой стоят ноги */
  y: number;
  perch: WinRect | null;
  /** рабочая область монитора */
  area: Rect;
}

export interface EdgeControl {
  /** заново приземлить робота (после смены размера и т.п.) */
  resettle(): void;
  /** стоит на опоре: его не держат и он не падает */
  readonly settled: boolean;
  surface(): Surface | null;
  /** встал на окно (после прыжка) или на пол; x — где сейчас левый край окна робота */
  land(perch: WinRect | null, x?: number): void;
  /** переставить робота по опоре (ходьба): x — левый край окна робота, lift — подпрыгнул на столько пикселей */
  place(x: number, lift?: number): void;
  /** упасть с текущего места под действием гравитации */
  fall(): void;
  /** проверить, не стоит ли у края (после прогулки) */
  checkEdge(): void;
  dispose(): void;
}

/**
 * Перенос окна, гравитация с отскоком до панели задач или заголовка окна и «боязнь высоты»:
 * робот пугается, если стоит у края опоры или свисает за него.
 * Если окно, на котором он сидит, закрыли, свернули или загородили — падает.
 */
export function setupEdge(ctx: RobotContext): EdgeControl {
  const { tracker, brain, renderer } = ctx;
  if (!tracker) {
    return { resettle() {}, settled: false, surface: () => null, land() {}, place() {}, fall() {}, checkEdge() {}, dispose() {} };
  }

  let monitors: Monitor[] = [];
  let dragging = false;
  let dragStart = 0;
  let carryTimer = 0;
  let dropTimer = 0;
  let falling = 0;
  let atEdge = false;
  let edgeTimer = 0;
  let disposed = false;
  let perch: WinRect | null = null;
  /** где робот стоит на окне: левый край робота минус левый край окна */
  let offset = 0;
  /** скорость окна под ногами (физ. пикс/с, сглаженная) — для равновесия */
  let perchSpeed = 0;
  let perchMovedAt = 0;
  let wobbling = false;
  /** номер падения: новое падение (или перенос) отменяет ожидание предыдущего */
  let fallSeq = 0;
  /** ждём ответа, есть ли под ногами окно */
  let fallPending = false;
  /** когда в последний раз падал с окна и опустил ли его на место человек — для благодарности */
  let lastFallAt = -Infinity;
  let userDrop = false;

  const refreshMonitors = async () => {
    try {
      monitors = await availableMonitors();
    } catch {
      monitors = [];
    }
  };

  const workAreaAt = (px: number, py: number): Rect | null => {
    let best: Monitor | null = null;
    let bestDist = Infinity;
    for (const m of monitors) {
      const r = { x: m.position.x, y: m.position.y, w: m.size.width, h: m.size.height };
      const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
      const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    if (!best) return null;
    const wa = best.workArea ?? { position: best.position, size: best.size };
    return { x: wa.position.x, y: wa.position.y, w: wa.size.width, h: wa.size.height };
  };

  const center = () => ({ x: tracker.x + (BASE / 2) * tracker.k, y: tracker.y + (BASE / 2) * tracker.k });
  const floorFor = (wa: Rect) => wa.y + wa.h - FLOOR_Y * tracker.k;

  const savePosition = () => {
    localStorage.setItem(POS_KEY, JSON.stringify({ x: tracker.x, y: tracker.y }));
  };

  // x передаём явно: tracker.x могут откатить запоздавшие события о перемещении окна
  const setPerch = (r: WinRect | null, x = tracker.x) => {
    perch = r;
    if (r) offset = x - r.x;
    // точка чуть ниже верхнего края окна под ногами: по ней Rust понимает, что окно загородили
    const spot = r ? { hwnd: r.hwnd, offsetX: Math.round(offset + (BASE / 2) * tracker.k), offsetY: 6 } : null;
    void invoke('watch_perch', { spot }).catch(() => {});
  };

  const surface = (): Surface | null => {
    const c = center();
    const area = workAreaAt(c.x, c.y);
    if (!area) return null;
    if (perch) return { left: perch.x, right: perch.x + perch.w, y: perch.y, perch, area };
    return { left: area.x, right: area.x + area.w, y: area.y + area.h, perch: null, area };
  };

  // ----- край / высота -----
  const checkEdge = () => {
    const sf = surface();
    if (!sf) return;
    const k = tracker.k;
    const feetL = tracker.x + FEET.left * k;
    const feetR = tracker.x + FEET.right * k;
    const feetY = tracker.y + FLOOR_Y * k;
    const margin = EDGE_MARGIN * k;
    const hanging = feetL < sf.left || feetR > sf.right || feetY > sf.y + 2;
    const nearSide = feetL - sf.left < margin || sf.right - feetR < margin;
    const nearBottom = !perch && !ctx.settings().gravity && sf.y - feetY < margin * 2;
    const now = hanging || nearSide || nearBottom;

    if (now && !atEdge) {
      brain.trigger('scared', 2500);
      ctx.say('edge');
      ctx.memory.note('edge');
      brain.scene('sweat');
      brain.adjustMood(-0.03);
      clearInterval(edgeTimer);
      // пока стоим у края, периодически «посматриваем вниз» и пугаемся снова
      // осторожный пугается чаще, смелый — реже
      edgeTimer = window.setInterval(() => brain.trigger('scared', 1800), 6000 + 18_000 * ctx.trait('courage'));
    }
    if (!now && atEdge) clearInterval(edgeTimer);
    atEdge = now;

    if (now) {
      const leftSide = feetL - sf.left < sf.right - feetR;
      renderer.setGazeBias(leftSide ? -12 : 12, 10);
    } else {
      renderer.setGazeBias(0, 0);
    }
  };

  // ----- гравитация -----
  const stopFall = () => {
    cancelAnimationFrame(falling);
    falling = 0;
    brain.setCondition('fall', null);
  };

  const fall = async () => {
    stopFall();
    const seq = ++fallSeq;
    if (perch) setPerch(null);
    const c = center();
    const wa = workAreaAt(c.x, c.y);
    if (!wa) return checkEdge();
    const k = tracker.k;

    // не даём уйти за край целиком: центр остаётся внутри рабочей области
    let x = tracker.x;
    const half = (BASE / 2) * k;
    if (x + half < wa.x) x = wa.x - half;
    if (x + half > wa.x + wa.w) x = wa.x + wa.w - half;

    // может, под ногами чьё-то окно — тогда приземлимся на его заголовок
    let floor = floorFor(wa);
    let target: WinRect | null = null;
    fallPending = true;
    try {
      const feetY = tracker.y + FLOOR_Y * k;
      const below = await invoke<WinRect | null>('surface_below', { x: Math.round(x + half), y: Math.round(feetY - 2) });
      // голова должна помещаться на экране, а заголовок — быть выше панели задач
      const top = below ? below.y - FLOOR_Y * k : 0;
      if (below && top >= wa.y && top < floor) {
        floor = top;
        target = below;
      }
    } catch {
      // без Rust-части падаем на панель задач
    }
    if (seq === fallSeq) fallPending = false;
    if (seq !== fallSeq || disposed || dragging) return;
    // человек поставил его на окно вскоре после падения — это помощь
    const helped = userDrop && target !== null && performance.now() - lastFallAt < 60_000;
    userDrop = false;
    const thank = () => {
      if (!helped) return;
      lastFallAt = -Infinity;
      ctx.memory.note('rescued');
    };

    let y = tracker.y;
    if (y >= floor - 1) {
      void tracker.moveTo(x, floor).then(() => {
        setPerch(target, x);
        savePosition();
        checkEdge();
        thank();
      });
      return;
    }

    const height = (floor - y) / k;
    if (height > 80) brain.setCondition('fall', 'scared');
    let vy = 0;
    let bounces = 0;
    let last = performance.now();
    const step = (now: number) => {
      if (disposed || dragging) return stopFall();
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      vy += GRAVITY * k * dt;
      y += vy * dt;
      if (y >= floor) {
        y = floor;
        const impact = vy / k;
        // очень жёсткое падение — помехи на экране, жёсткое — звёздочки вокруг головы
        if (bounces === 0 && impact > 2300) {
          brain.scene('glitch');
          brain.trigger('dizzy', 1200);
        } else if (bounces === 0 && impact > 1400) {
          brain.scene('stars');
          brain.trigger('dizzy', 1600, { then: { emotion: 'confused', ms: 1200 } });
        }
        // приземлился сам и без головокружения — горд собой
        else if (bounces === 0 && impact > 700) {
          brain.trigger('proud', 1800);
          if (Math.random() < 0.4) brain.scene('sunglasses');
        }
        if (impact > 350 && bounces < 3) {
          vy = -vy * 0.32;
          bounces++;
        } else {
          void tracker.moveTo(x, y);
          stopFall();
          setPerch(target, x);
          savePosition();
          checkEdge();
          thank();
          return;
        }
      }
      void tracker.moveTo(x, y);
      falling = requestAnimationFrame(step);
    };
    falling = requestAnimationFrame(step);
  };

  // ----- перенос пользователем -----
  const checkDrop = async () => {
    let held = false;
    try {
      held = await invoke<boolean>('mouse_down');
    } catch {
      held = false;
    }
    if (disposed) return;
    if (held) {
      dropTimer = window.setTimeout(checkDrop, 120);
      return;
    }
    dragging = false;
    clearTimeout(carryTimer);
    renderer.stopScene('crying');
    brain.setCondition('carry', null);
    // поставили обратно — облегчение
    if (performance.now() - dragStart > 1000) brain.react('relaxed');
    await refreshMonitors();
    savePosition();
    userDrop = true;
    if (ctx.settings().gravity) void fall();
    else checkEdge();
  };

  const offMove = tracker.onMove((_x, _y, byUser) => {
    if (!byUser) return;
    if (!dragging) {
      // как настоящий Eilik: когда его поднимают, пугается, а если долго держать — плачет
      dragging = true;
      dragStart = performance.now();
      fallSeq++;
      fallPending = false;
      stopFall();
      if (perch) setPerch(null);
      ctx.memory.note('pickedUp');
      brain.react('startled');
      brain.setCondition('carry', 'scared', 0.6);
      clearTimeout(carryTimer);
      carryTimer = window.setTimeout(() => {
        if (!dragging) return;
        brain.setCondition('carry', 'scared', 1.6);
        // держат совсем долго — плачет ручьями
        carryTimer = window.setTimeout(function cry() {
          if (!dragging) return;
          brain.scene('crying');
          carryTimer = window.setTimeout(cry, 6000);
        }, 5000);
      }, 5000);
    }
    brain.activity();
    clearTimeout(dropTimer);
    dropTimer = window.setTimeout(checkDrop, 180);
  });

  const offResize = tracker.onResize(() => resettle());

  // окно под роботом сдвинули — едем вместе с ним; закрыли, свернули или загородили — падаем
  const unlisten = [
    listen<WinRect>('perch-moved', ({ payload: r }) => {
      if (!perch || r.hwnd !== perch.hwnd || dragging || falling) return;
      const k = tracker.k;
      // равновесие: окно тащат — балансирует, тащат слишком резко — слетает
      const now = performance.now();
      const dt = Math.max(0.008, (now - perchMovedAt) / 1000);
      const v = dt < 0.25 ? (r.x - perch.x) / dt : 0;
      perchMovedAt = now;
      perchSpeed = perchSpeed * 0.6 + v * 0.4;
      const speed = Math.abs(perchSpeed) / k;
      perch = r;
      if (speed > 3200) {
        brain.trigger('scared', 1200);
        ctx.memory.note('fall');
        lastFallAt = performance.now();
        renderer.setBalance(0);
        void fall();
        return;
      }
      if (speed > 700) {
        renderer.setBalance(Math.sign(perchSpeed) * Math.min(1, (speed - 700) / 1600 + 0.35));
        if (!wobbling) {
          wobbling = true;
          brain.react('startled');
          brain.trigger('scared', 900, { intensity: 0.6 });
          window.setTimeout(() => (wobbling = false), 1500);
        }
      }
      const x = r.x + offset;
      const cx = x + (BASE / 2) * k;
      const area = workAreaAt(cx, r.y);
      // окно развернули на весь экран или сузили так, что робот повис в воздухе
      if (cx < r.x || cx > r.x + r.w || (area && r.y - FLOOR_Y * k < area.y)) {
        brain.react('startled');
        void fall();
        return;
      }
      void tracker.moveTo(x, r.y - FLOOR_Y * k);
    }),
    listen('perch-lost', () => {
      if (!perch || dragging) return;
      perch = null;
      ctx.memory.note('fall');
      lastFallAt = performance.now();
      brain.react('startled');
      void fall();
    }),
  ];

  // ----- старт: восстановить позицию или встать в правый нижний угол -----
  const init = async () => {
    await refreshMonitors();
    let pos: { x: number; y: number } | null = null;
    try {
      const raw = localStorage.getItem(POS_KEY);
      if (raw) pos = JSON.parse(raw);
    } catch {
      pos = null;
    }
    const k = tracker.k;
    const fits =
      pos &&
      monitors.some(
        (m) =>
          pos!.x + (BASE / 2) * k >= m.position.x &&
          pos!.x + (BASE / 2) * k <= m.position.x + m.size.width &&
          pos!.y + (BASE / 2) * k >= m.position.y &&
          pos!.y + (BASE / 2) * k <= m.position.y + m.size.height,
      );
    if (disposed) return;
    if (pos && fits) {
      await tracker.moveTo(pos.x, pos.y);
    } else {
      const primary = monitors[0];
      if (primary) {
        const wa = primary.workArea ?? { position: primary.position, size: primary.size };
        await tracker.moveTo(
          wa.position.x + wa.size.width - (BASE + 60) * k,
          wa.position.y + wa.size.height - FLOOR_Y * k - 200 * k,
        );
      }
    }
    if (disposed) return;
    if (ctx.settings().gravity) void fall();
    else checkEdge();
  };
  void init();

  let resettleTimer = 0;
  function resettle() {
    clearTimeout(resettleTimer);
    resettleTimer = window.setTimeout(async () => {
      if (dragging) return;
      await refreshMonitors();
      if (ctx.settings().gravity) void fall();
      else {
        if (perch) setPerch(null);
        checkEdge();
      }
    }, 150);
  }

  return {
    resettle,
    get settled() {
      return !dragging && !falling && !fallPending && !disposed;
    },
    surface,
    land(r, x) {
      setPerch(r, x);
      savePosition();
      checkEdge();
    },
    place(x, lift = 0) {
      const sf = surface();
      if (!sf) return;
      if (perch) offset = x - perch.x;
      void tracker.moveTo(x, sf.y - FLOOR_Y * tracker.k - lift);
    },
    fall: () => void fall(),
    checkEdge,
    dispose() {
      disposed = true;
      fallSeq++;
      if (perch) setPerch(null);
      for (const p of unlisten) void p.then((un) => un());
      offMove();
      offResize();
      stopFall();
      clearTimeout(dropTimer);
      clearTimeout(carryTimer);
      clearTimeout(resettleTimer);
      clearInterval(edgeTimer);
    },
  };
}
