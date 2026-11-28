import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { RobotContext } from '../types';

/** кадр анализа системного звука из Rust (WASAPI loopback), ~каждые 30 мс */
export interface AudioFrame {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
}

export const AUDIO_EVENT = 'audio-frame';

const START_AFTER_MS = 1500;
const STOP_AFTER_MS = 3000;
const BEAT_GAP_MS = 200;

/** порог громкости по чувствительности 0..1 */
export function loudnessThreshold(sensitivity: number) {
  return 0.004 + (1 - sensitivity) ** 2 * 0.12;
}

export interface AudioControl {
  setEnabled(on: boolean): void;
  dispose(): void;
}

/**
 * Музыка: громкость выше порога дольше 1.5 с -> танец; тишина 3 с -> конец.
 * Бит: всплеск энергии низких частот относительно скользящего среднего.
 */
export function setupAudio(ctx: RobotContext): AudioControl {
  const { tracker, brain, renderer } = ctx;
  if (!tracker) return { setEnabled() {}, dispose() {} };

  let enabled = true;
  let loudSince: number | null = null;
  let quietSince: number | null = null;
  let dancing = false;
  let bassAvg = 0;
  let lastBeat = 0;
  let danceStart = 0;
  let quietRms = 0;
  let lastStartle = -Infinity;
  // эквалайзер для тихой музыки: уровни нормируются по недавнему максимуму
  const levels = { bass: 0, mid: 0, treble: 0 };
  const peaks = { bass: 1e-6, mid: 1e-6, treble: 1e-6 };
  let softSince: number | null = null;
  let eqOn = false;
  const stopEq = () => {
    if (!eqOn) return;
    eqOn = false;
    renderer.stopScene('equalizer');
  };

  const stopDance = (natural = false) => {
    // натанцевался вдоволь — доволен собой
    if (natural && dancing && performance.now() - danceStart > 15_000) {
      brain.trigger('proud', 2500);
      brain.scene('confetti');
      window.setTimeout(() => brain.scene('sunglasses'), 2900);
    }
    dancing = false;
    loudSince = null;
    brain.setCondition('music', null);
  };

  const onFrame = (f: AudioFrame) => {
    if (!enabled) return;
    const now = performance.now();
    const thr = loudnessThreshold(ctx.settings().musicSensitivity);

    // резкий громкий звук после тишины — вздрагивает (как Eilik от хлопка по столу)
    if (!dancing && quietRms < thr * 0.4 && f.rms > thr * 4 && now - lastStartle > 10_000) {
      lastStartle = now;
      brain.react('startled');
    }
    quietRms = quietRms * 0.9 + f.rms * 0.1;

    for (const k of ['bass', 'mid', 'treble'] as const) {
      peaks[k] = Math.max(f[k], peaks[k] * 0.995);
      levels[k] = levels[k] * 0.5 + (f[k] / peaks[k]) * 0.5;
    }
    // играет, но тихо — для танца мало, зато можно показать эквалайзер
    const soft = !dancing && f.rms > thr * 0.25 && f.rms <= thr;
    if (soft) {
      softSince ??= now;
      if (!eqOn && now - softSince > 3000) {
        eqOn = true;
        brain.scene('equalizer', { levels });
      }
    } else if (dancing || f.rms < thr * 0.12) {
      softSince = null;
      stopEq();
    }

    if (f.rms > thr) {
      quietSince = null;
      loudSince ??= now;
      if (!dancing && now - loudSince > START_AFTER_MS) {
        dancing = true;
        danceStart = now;
        brain.setCondition('music', 'dance');
      }
    } else {
      quietSince ??= now;
      const quietFor = now - quietSince;
      if (dancing && quietFor > STOP_AFTER_MS) stopDance(true);
      else if (!dancing && quietFor > 400) loudSince = null;
    }

    const rising = bassAvg > 0 && f.bass > bassAvg * 1.35;
    bassAvg = bassAvg === 0 ? f.bass : bassAvg * 0.95 + f.bass * 0.05;
    // удары кормят часы бита ещё до начала танца, чтобы темп был уже известен
    if (rising && f.rms > thr && now - lastBeat > BEAT_GAP_MS) {
      lastBeat = now;
      renderer.onset();
      if (dancing) brain.activity();
    }
  };

  const unlisten = listen<AudioFrame>(AUDIO_EVENT, (e) => onFrame(e.payload));

  return {
    setEnabled(on) {
      if (on === enabled) return;
      enabled = on;
      if (!on) stopDance();
      void invoke('set_audio_enabled', { enabled: on }).catch(() => {});
    },
    dispose() {
      void unlisten.then((un) => un());
      stopDance();
      stopEq();
    },
  };
}
