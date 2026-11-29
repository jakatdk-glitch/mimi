// Облачко с репликой над головой робота. Текст печатается по буквам, потом облачко
// само прячется. Окно прозрачное и пропускает клики: оно ничему не мешает.

import { emitTo, listen } from '@tauri-apps/api/event';
import { availableMonitors, getCurrentWindow, PhysicalPosition, type Monitor } from '@tauri-apps/api/window';
import type { BubbleSay } from './types';

const win = getCurrentWindow();
const bubble = document.getElementById('bubble')!;
const textEl = document.getElementById('text')!;
let monitors: Monitor[] = [];
let size = { w: 260, h: 130 };
let typing = 0;
let hideTimer = 0;
let shownAt = 0;
let lastAnchor: { x: number; y: number } | null = null;

const place = async (anchor: { x: number; y: number }) => {
  let x = anchor.x - size.w / 2;
  let y = anchor.y - size.h;
  // не вылезать за рабочую область монитора, где стоит робот
  const m = monitors.find(
    (m) => anchor.x >= m.position.x && anchor.x < m.position.x + m.size.width && anchor.y >= m.position.y - size.h && anchor.y < m.position.y + m.size.height,
  );
  if (m) {
    const wa = m.workArea ?? { position: m.position, size: m.size };
    x = Math.max(wa.position.x, Math.min(wa.position.x + wa.size.width - size.w, x));
    y = Math.max(wa.position.y, y);
  }
  await win.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)));
  aimTail(anchor.x - x);
};

/** у края экрана облачко сдвигается — хвостик всё равно показывает на голову */
const aimTail = (anchorPx: number) => {
  const dpr = window.devicePixelRatio || 1;
  const r = bubble.getBoundingClientRect();
  const left = Math.max(16, Math.min(r.width - 16, anchorPx / dpr - r.left));
  bubble.style.setProperty('--tail', `${left}px`);
};

const hide = () => {
  bubble.classList.remove('shown');
  window.setTimeout(async () => {
    if (bubble.classList.contains('shown')) return;
    await win.hide();
    void emitTo('main', 'bubble-done');
  }, 200);
};

async function init() {
  await win.setIgnoreCursorEvents(true);
  monitors = await availableMonitors().catch(() => []);
  const s = await win.outerSize();
  size = { w: s.width, h: s.height };

  await listen<BubbleSay>('bubble-say', async ({ payload }) => {
    clearInterval(typing);
    clearTimeout(hideTimer);
    monitors = await availableMonitors().catch(() => monitors);
    document.documentElement.style.setProperty('--accent', payload.accent);
    textEl.textContent = '';
    lastAnchor = payload.anchor;
    await place(payload.anchor);
    await win.show();
    bubble.classList.add('shown');
    shownAt = performance.now();
    // печатает по буквам, потом держит, чтобы успели прочитать
    const chars = [...payload.text];
    let i = 0;
    typing = window.setInterval(() => {
      i++;
      textEl.textContent = chars.slice(0, i).join('');
      // облачко растёт по мере печати — хвостик пересчитываем
      if (lastAnchor) void place(lastAnchor);
      if (i >= chars.length) {
        clearInterval(typing);
        hideTimer = window.setTimeout(hide, 1600 + 45 * chars.length);
      }
    }, 1000 / payload.cps);
  });

  // робот идёт или едет на окне — облачко следует за ним
  await listen<{ x: number; y: number }>('bubble-anchor', ({ payload }) => {
    lastAnchor = payload;
    if (performance.now() - shownAt < 10_000 && bubble.classList.contains('shown')) void place(payload);
  });

  await listen('bubble-hide', () => {
    clearInterval(typing);
    clearTimeout(hideTimer);
    hide();
  });

  void emitTo('main', 'bubble-ready');
}

void init();
