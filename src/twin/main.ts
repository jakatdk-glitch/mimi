// Двойник-голограмма: редкое событие. Своё прозрачное окно рядом с Mimi, сквозь которое
// проходят клики; в нём — полупрозрачная мерцающая копия робота. Что ей делать, решает
// окно робота (robot/life/twin.ts) и присылает командами `twin-cmd`.

import { emitTo, listen } from '@tauri-apps/api/event';
import { BASE, RobotRenderer } from '../robot/renderer';
import { loadSettings } from '../settings/settings';
import type { TwinCmd } from './types';

const canvas = document.getElementById('twin') as HTMLCanvasElement;
const renderer = new RobotRenderer(canvas);
const settings = loadSettings();
renderer.setEyeColor(settings.eyeColor);
renderer.setCalm(settings.noFlashes);
renderer.setHologram(true);
renderer.setEmotion('idle');
renderer.start();

let mirrored = false;
/** видимость: 0 — нет, 1 — проявился */
let shown = 0;
let target = 0;
let glitchUntil = 0;
let vanishing = false;
let vanishStart = 0;
let last = performance.now();

const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  shown += (target - shown) * Math.min(1, dt * 5);
  const glitch = now < glitchUntil && !settings.noFlashes;
  // мерцание: лёгкая неровность яркости и изредка провал
  const flicker = settings.noFlashes ? 1 : 0.88 + 0.12 * Math.sin(now / 37) * Math.sin(now / 91) - (Math.random() < 0.02 ? 0.3 : 0);
  let sx = mirrored ? -1 : 1;
  let sy = 1;
  let dx = 0;
  let opacity = 0.78 * shown * flicker;
  if (glitch) dx = (Math.random() - 0.5) * 14;
  if (vanishing) {
    // схлопывается в светящуюся черту, как выключенный экран
    const u = Math.min(1, (now - vanishStart) / 650);
    sy = Math.max(0.02, 1 - u * 1.4);
    sx *= 1 + 0.25 * u;
    opacity = 0.9 * (1 - Math.max(0, u - 0.7) / 0.3);
    dx = settings.noFlashes ? 0 : (Math.random() - 0.5) * 10 * (1 - u);
    if (u >= 1) {
      vanishing = false;
      void emitTo('main', 'twin-gone');
    }
  }
  canvas.style.opacity = String(Math.max(0, opacity));
  canvas.style.transform = `translateX(${dx}px) scale(${sx}, ${sy})`;
  requestAnimationFrame(tick);
};
canvas.style.transformOrigin = '50% 94%';
canvas.style.opacity = '0';
requestAnimationFrame(tick);

/** команды приходят в координатах «как видит человек»; отражённому двойнику — зеркально */
const flipX = (x: number) => (mirrored ? BASE - x : x);

void listen<TwinCmd>('twin-cmd', ({ payload: c }) => {
  switch (c.kind) {
    case 'show':
      mirrored = c.mirrored;
      target = 1;
      glitchUntil = performance.now() + 500;
      break;
    case 'emotion':
      renderer.setEmotion(c.emotion, c.intensity ?? 1);
      break;
    case 'react':
      renderer.play(c.reaction);
      break;
    case 'look':
      renderer.setLookAt(c.at ? { x: flipX(c.at.x), y: c.at.y } : null);
      break;
    case 'glitch':
      glitchUntil = performance.now() + 350;
      break;
    case 'vanish':
      if (vanishing) break;
      if (shown > 0.05) {
        vanishing = true;
        vanishStart = performance.now();
      } else void emitTo('main', 'twin-gone');
      break;
  }
}).then(() => emitTo('main', 'twin-ready'));
