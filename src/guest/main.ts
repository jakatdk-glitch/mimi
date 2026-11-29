// Гость — другой Mimi, пришедший по открытке. Своё прозрачное окно рядом с Mimi, сквозь
// которое проходят клики; в нём — обычный робот в цветах гостя. Что ему делать, решает
// окно Mimi (robot/life/guest.ts) и присылает командами `guest-cmd`.

import { emitTo, listen } from '@tauri-apps/api/event';
import { RobotRenderer } from '../robot/renderer';
import { loadSettings } from '../settings/settings';
import type { GuestCmd } from './types';

const canvas = document.getElementById('guest') as HTMLCanvasElement;
const renderer = new RobotRenderer(canvas);
const settings = loadSettings();
renderer.setCalm(settings.noFlashes);
renderer.setEmotion('idle');
renderer.start();

/** 0 — нет, 1 — пришёл; появляется и уходит, как при телепортации: вытягивается из полоски */
let shown = 0;
let target = 0;
let leaving = false;
let last = performance.now();
let metronome = 0;

const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  shown += (target - shown) * Math.min(1, dt * 4);
  const sy = Math.max(0.02, Math.min(1, shown * 1.25));
  const sx = 1 + 0.25 * (1 - shown);
  canvas.style.opacity = String(Math.min(1, shown * 1.5));
  canvas.style.transform = `scale(${sx}, ${sy})`;
  if (leaving && shown < 0.03) {
    leaving = false;
    void emitTo('main', 'guest-gone');
  }
  requestAnimationFrame(tick);
};
canvas.style.transformOrigin = '50% 94%';
canvas.style.opacity = '0';
requestAnimationFrame(tick);

const stopDance = () => {
  clearInterval(metronome);
  metronome = 0;
};

void listen<GuestCmd>('guest-cmd', ({ payload: c }) => {
  switch (c.kind) {
    case 'show':
      renderer.setShell(c.card.shell);
      renderer.setEyeColor(c.card.eye);
      renderer.setAccessory(c.card.accessory);
      target = 1;
      break;
    case 'emotion':
      renderer.setEmotion(c.emotion, c.intensity ?? 1);
      break;
    case 'react':
      renderer.play(c.reaction);
      break;
    case 'scene':
      renderer.playScene(c.scene);
      break;
    case 'look':
      renderer.setLookAt(c.at);
      break;
    case 'dance':
      stopDance();
      if (c.bpm) {
        renderer.setEmotion('dance');
        const period = 60_000 / c.bpm;
        renderer.onset();
        metronome = window.setInterval(() => renderer.onset(), period);
      } else renderer.setEmotion('idle');
      break;
    case 'leave':
      stopDance();
      if (shown > 0.05) {
        leaving = true;
        target = 0;
      } else void emitTo('main', 'guest-gone');
      break;
  }
}).then(() => emitTo('main', 'guest-ready'));
