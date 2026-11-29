// Мячик для мини-игры: своё маленькое прозрачное окно поверх всех.
// Падает с отскоком до панели задач, катится, отскакивает от краёв экрана.
// Его можно схватить мышью и бросить; робот пинает его событием `ball-kick`.
// Правый клик убирает мячик.
//
// Окно больше мячика (Windows не даёт окну быть совсем узким), мячик — в его центре.
// Вся физика считается для центра мячика в физических пикселях экрана.

import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { availableMonitors, cursorPosition, getCurrentWindow, PhysicalPosition, type Monitor } from '@tauri-apps/api/window';
import type { BallKick, BallState } from './types';

/** диаметр мячика в логических пикселях */
const DIAMETER = 64;
const TAU = Math.PI * 2;

const win = getCurrentWindow();
const canvas = document.getElementById('ball') as HTMLCanvasElement;
const g2 = canvas.getContext('2d')!;

let monitors: Monitor[] = [];
/** физических пикселей на логический */
let scale = 1;
let winW = 144;
let winH = 144;
/** центр мячика */
let x = 0;
let y = 0;
let vx = 0;
let vy = 0;
let angle = 0;
let held = false;
let resting = false;
let grab = { x: 0, y: 0 };
let cursor: { x: number; y: number } | null = null;
let lastEmit = 0;
let ignoring: boolean | null = null;

const radius = () => (DIAMETER / 2) * scale;

const workArea = () => {
  let best: Monitor | null = null;
  let bestD = Infinity;
  for (const m of monitors) {
    const dx = Math.max(m.position.x - x, 0, x - (m.position.x + m.size.width));
    const dy = Math.max(m.position.y - y, 0, y - (m.position.y + m.size.height));
    if (dx * dx + dy * dy < bestD) {
      bestD = dx * dx + dy * dy;
      best = m;
    }
  }
  if (!best) return { x: 0, y: 0, w: 1920, h: 1040 };
  const wa = best.workArea ?? { position: best.position, size: best.size };
  return { x: wa.position.x, y: wa.position.y, w: wa.size.width, h: wa.size.height };
};

const setIgnore = (v: boolean) => {
  if (ignoring === v) return;
  ignoring = v;
  void win.setIgnoreCursorEvents(v);
};

const state = (): BallState => ({ x, y, r: radius(), vx, vy, held, resting });

function draw() {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const r = (DIAMETER / 2 - 1) * dpr;
  g2.setTransform(1, 0, 0, 1, 0, 0);
  g2.clearRect(0, 0, w, h);
  g2.translate(w / 2, h / 2);

  // пляжный мячик: дольки цветов глаз Mimi
  g2.save();
  g2.beginPath();
  g2.arc(0, 0, r, 0, TAU);
  g2.clip();
  g2.fillStyle = '#f4f7fb';
  g2.fillRect(-r, -r, 2 * r, 2 * r);
  g2.rotate(angle);
  const colors = ['#3ef0ff', '#ff7ad9', '#ffd23e'];
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3;
    g2.beginPath();
    g2.moveTo(0, 0);
    g2.arc(0, 0, r, a, a + TAU / 6);
    g2.closePath();
    g2.fillStyle = colors[i];
    g2.fill();
  }
  g2.beginPath();
  g2.arc(0, 0, r * 0.18, 0, TAU);
  g2.fillStyle = '#f4f7fb';
  g2.fill();
  g2.restore();

  // объём: блик сверху слева и тень снизу справа
  const shade = g2.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  shade.addColorStop(0, 'rgba(255,255,255,0.55)');
  shade.addColorStop(0.5, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(20,30,45,0.35)');
  g2.beginPath();
  g2.arc(0, 0, r, 0, TAU);
  g2.fillStyle = shade;
  g2.fill();
  g2.lineWidth = 1.5 * dpr;
  g2.strokeStyle = 'rgba(30,40,55,0.35)';
  g2.stroke();
}

// скорость броска считаем по последним положениям курсора
let trail: { x: number; y: number; t: number }[] = [];
let checkingButton = false;

function step(dt: number, now: number) {
  const u = scale;
  const r = radius();
  const wa = workArea();
  if (held) {
    if (cursor) {
      x = cursor.x - grab.x;
      y = cursor.y - grab.y;
      trail.push({ x, y, t: now });
      trail = trail.filter((p) => now - p.t < 100);
    }
    // отпустили кнопку (даже если курсор успел убежать с мячика)
    if (!checkingButton) {
      checkingButton = true;
      void invoke<boolean>('mouse_down')
        .then((down) => {
          if (!down && held) release();
        })
        .finally(() => (checkingButton = false));
    }
  } else if (!resting) {
    vy += 2600 * u * dt;
    x += vx * dt;
    y += vy * dt;
    const floor = wa.y + wa.h - r;
    let onFloor = false;
    if (y >= floor) {
      y = floor;
      onFloor = true;
      if (vy > 0) {
        vy = -vy * 0.62;
        vx *= 0.9;
        if (Math.abs(vy) < 160 * u) vy = 0;
      }
    }
    if (y < wa.y + r) {
      y = wa.y + r;
      vy = Math.abs(vy) * 0.5;
    }
    if (x < wa.x + r) {
      x = wa.x + r;
      vx = Math.abs(vx) * 0.7;
    }
    if (x > wa.x + wa.w - r) {
      x = wa.x + wa.w - r;
      vx = -Math.abs(vx) * 0.7;
    }
    // катится по полу и понемногу останавливается
    if (onFloor && vy === 0) {
      vx *= Math.exp(-1.4 * dt);
      if (Math.abs(vx) < 10 * u) {
        vx = 0;
        resting = true;
      }
    }
    angle += (vx * dt) / r;
  }
  if (held || !resting) void win.setPosition(new PhysicalPosition(Math.round(x - winW / 2), Math.round(y - winH / 2)));
  draw();
  // роботу — 20 раз в секунду, а когда лежит — раз в полсекунды
  if (now - lastEmit > (resting && !held ? 500 : 50)) {
    lastEmit = now;
    void emitTo('main', 'ball-pos', state());
  }
}

function release() {
  held = false;
  const first = trail[0];
  const last = trail[trail.length - 1];
  const max = 4000 * scale;
  if (first && last && last.t - first.t > 10) {
    const dt = (last.t - first.t) / 1000;
    vx = Math.max(-max, Math.min(max, (last.x - first.x) / dt));
    vy = Math.max(-max, Math.min(max, (last.y - first.y) / dt));
  } else {
    vx = 0;
    vy = 0;
  }
  trail = [];
  resting = false;
  lastEmit = 0;
}

async function init() {
  const [pos, sz, sf] = await Promise.all([win.outerPosition(), win.outerSize(), win.scaleFactor()]);
  scale = sf;
  winW = sz.width;
  winH = sz.height;
  x = pos.x + winW / 2;
  y = pos.y + winH / 2;
  monitors = await availableMonitors().catch(() => []);
  window.setInterval(async () => (monitors = await availableMonitors().catch(() => monitors)), 5000);
  await win.onResized(({ payload }) => {
    winW = payload.width;
    winH = payload.height;
  });
  await win.onScaleChanged(({ payload }) => (scale = payload.scaleFactor));

  // клики сквозь прозрачную часть окна: ловим мышь, только когда курсор на мячике
  setIgnore(true);
  window.setInterval(async () => {
    try {
      const c = await cursorPosition();
      cursor = { x: c.x, y: c.y };
      setIgnore(Math.hypot(c.x - x, c.y - y) >= radius() && !held);
    } catch {
      // курсор недоступен (экран блокировки)
    }
  }, 30);

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    held = true;
    resting = false;
    // за какую точку схватили (курсор опрашивается постоянно)
    grab = cursor ? { x: cursor.x - x, y: cursor.y - y } : { x: 0, y: 0 };
    trail = [];
    lastEmit = 0;
  });
  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    void invoke('close_ball');
  });

  await listen<BallKick>('ball-kick', ({ payload }) => {
    if (held) return;
    vx = payload.vx;
    vy = payload.vy;
    resting = false;
    lastEmit = 0;
  });

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    step(dt, now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void init();
