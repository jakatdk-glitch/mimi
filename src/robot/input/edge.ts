import { invoke } from '@tauri-apps/api/core';
import { availableMonitors, type Monitor } from '@tauri-apps/api/window';
import { BASE, FEET, FLOOR_Y } from '../renderer';
import type { RobotContext } from '../types';

const POS_KEY = 'mimi.position';
const EDGE_MARGIN = 22; // в базовых единицах
const GRAVITY = 2600; // базовых единиц / с²

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeControl {
  /** заново приземлить робота (после смены размера и т.п.) */
  resettle(): void;
  dispose(): void;
}

/**
 * Перенос окна, гравитация с отскоком до панели задач и «боязнь высоты»:
 * робот пугается, если стоит у края рабочей области или свисает за него.
 */
export function setupEdge(ctx: RobotContext): EdgeControl {
  const { tracker, brain, renderer } = ctx;
  if (!tracker) return { resettle() {}, dispose() {} };

  let monitors: Monitor[] = [];
  let dragging = false;
  let dragStart = 0;
  let carryTimer = 0;
  let dropTimer = 0;
  let falling = 0;
  let atEdge = false;
  let edgeTimer = 0;
  let disposed = false;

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

  // ----- край / высота -----
  const checkEdge = () => {
    const c = center();
    const wa = workAreaAt(c.x, c.y);
    if (!wa) return;
    const k = tracker.k;
    const feetL = tracker.x + FEET.left * k;
    const feetR = tracker.x + FEET.right * k;
    const feetY = tracker.y + FLOOR_Y * k;
    const margin = EDGE_MARGIN * k;
    const hanging = feetL < wa.x || feetR > wa.x + wa.w || feetY > wa.y + wa.h + 2;
    const nearSide = feetL - wa.x < margin || wa.x + wa.w - feetR < margin;
    const nearBottom = !ctx.settings().gravity && wa.y + wa.h - feetY < margin * 2;
    const now = hanging || nearSide || nearBottom;

    if (now && !atEdge) {
      brain.trigger('scared', 2500);
      brain.scene('sweat');
      brain.adjustMood(-0.03);
      clearInterval(edgeTimer);
      // пока стоим у края, периодически «посматриваем вниз» и пугаемся снова
      edgeTimer = window.setInterval(() => brain.trigger('scared', 1800), 12_000);
    }
    if (!now && atEdge) clearInterval(edgeTimer);
    atEdge = now;

    if (now) {
      const leftSide = feetL - wa.x < wa.x + wa.w - feetR;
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

  const fall = () => {
    stopFall();
    const c = center();
    const wa = workAreaAt(c.x, c.y);
    if (!wa) return checkEdge();
    const k = tracker.k;

    // не даём уйти за край целиком: центр остаётся внутри рабочей области
    let x = tracker.x;
    const half = (BASE / 2) * k;
    if (x + half < wa.x) x = wa.x - half;
    if (x + half > wa.x + wa.w) x = wa.x + wa.w - half;

    const floor = floorFor(wa);
    let y = tracker.y;
    if (y >= floor - 1) {
      void tracker.moveTo(x, floor).then(() => {
        savePosition();
        checkEdge();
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
          savePosition();
          checkEdge();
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
    if (ctx.settings().gravity) fall();
    else checkEdge();
  };

  const offMove = tracker.onMove((_x, _y, byUser) => {
    if (!byUser) return;
    if (!dragging) {
      // как настоящий Eilik: когда его поднимают, пугается, а если долго держать — плачет
      dragging = true;
      dragStart = performance.now();
      stopFall();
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
    if (ctx.settings().gravity) fall();
    else checkEdge();
  };
  void init();

  let resettleTimer = 0;
  function resettle() {
    clearTimeout(resettleTimer);
    resettleTimer = window.setTimeout(async () => {
      if (dragging) return;
      await refreshMonitors();
      if (ctx.settings().gravity) fall();
      else checkEdge();
    }, 150);
  }

  return {
    resettle,
    dispose() {
      disposed = true;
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
